// U3 in-memory state only. These functions never open a file or consult a clock.
import { ContractError, canonicalJson, canonicalSha256, sha256, validateContract } from './contracts.mjs';
import { isTradeDate, validateCalendar } from '../../industry-map/pipeline/calendar.mjs';

export const need = (ok, code, detail) => { if (!ok) throw new ContractError(code, detail); };
export const same = (a, b) => canonicalJson(a) === canonicalJson(b);
export const sameRef = (a, b) => !!a && !!b && a.path === b.path && a.sha256 === b.sha256;
export const header = kind => ({ schema: `imap.rotation-${kind}/v1`, version: 1, provenance: 'TEST/SYNTHETIC' });
export const isTimestamp = value => typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value.slice(0, 10)).toISOString().slice(0, 10) === value.slice(0, 10);

/** Content-addressed *proposed* artifact; persistence belongs to U8. */
export function memoryReceipt(value, kind = 'input') {
  const bytes = canonicalJson(value), hash = sha256(bytes);
  return { value, bytes, sha256: hash, ref: { path: `rotation/${kind}/${hash}.json`, sha256: hash } };
}

export function verifyReceipt(receipt, kind = null) {
  need(receipt?.value && typeof receipt.bytes === 'string' && receipt.ref?.path
    && receipt.bytes === canonicalJson(receipt.value) && sha256(receipt.bytes) === receipt.sha256
    && receipt.ref.sha256 === receipt.sha256, 'ROTATION_SHA', 'canonical in-memory receipt required');
  if (kind) validateContract(kind, receipt.value);
  return receipt.value;
}

/** No production dispatch exists in U3, even with a signed policy. */
export function syntheticContext(policy, pool, purpose) {
  need(purpose === 'synthetic-test', 'ROTATION_U3_SYNTHETIC_ONLY', 'explicit synthetic-test purpose required');
  const p = verifyReceipt(policy, 'policy'), candidates = verifyReceipt(pool, 'pool');
  need(p.provenance === 'TEST/SYNTHETIC' && candidates.provenance === p.provenance
    && p.status === 'pending' && p.ownerRuling === null, 'ROTATION_U3_SYNTHETIC_ONLY', 'pending synthetic policy only');
  need(sameRef(p.poolRef, pool.ref), 'ROTATION_SHA', 'policy must bind this exact pool, including seeds');
  return { policy: p, pool: candidates, parameters: p.parameters };
}

export const offsetDay = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export function sessionContext(calendarReceipt, date, lookback) {
  const calendar = verifyReceipt(calendarReceipt);
  validateCalendar(calendar);
  need(isTradeDate(date, calendar), 'ROTATION_CALENDAR', 'evaluation date must be a trading session');
  const before = [];
  for (let day = offsetDay(date, -1); before.length < lookback; day = offsetDay(day, -1)) {
    if (isTradeDate(day, calendar)) before.unshift(day);
  }
  let next = offsetDay(date, 1);
  while (!isTradeDate(next, calendar)) next = offsetDay(next, 1);
  const monday = day => offsetDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return { previous: before.at(-1), next, dates: [...before, date], lastOfWeek: monday(date) !== monday(next) };
}

export function holdingSessions(calendarReceipt, selectedAt, date) {
  const calendar = verifyReceipt(calendarReceipt);
  need(selectedAt <= date && isTradeDate(selectedAt, calendar), 'ROTATION_STATE', 'holding start must be an earlier session');
  let count = 0;
  for (let day = offsetDay(selectedAt, 1); day <= date; day = offsetDay(day, 1)) if (isTradeDate(day, calendar)) count++;
  return count;
}

/** Explicit initialization API. selectRotation never calls this to repair state. */
export function createSeedState({ policy, pool, calendar, date, purpose }) {
  const { policy: p, pool: library } = syntheticContext(policy, pool, purpose);
  sessionContext(calendar, date, 1);
  need(date >= p.validFrom && date <= p.validUntil, 'ROTATION_VALIDITY', 'seed date outside policy');
  const value = { ...header('state'), policySha: policy.sha256, poolSha: pool.sha256,
    priorStateSha: null, priorStateRef: null, seedRef: pool.ref, calendarRef: calendar.ref,
    canonicalInputRef: pool.ref, inputRefs: [policy.ref, pool.ref, calendar.ref], selectionRef: null,
    directions: [...library.directions].sort((a, b) => a.directionId - b.directionId).map(d => {
      need(d.seed.effectiveFrom && d.seed.code === d.initialSeed, 'ROTATION_SEED_REQUIRED', 'policy-bound explicit seed date/code required');
      return { directionId: d.directionId, incumbent: d.seed.code, selectedAt: d.seed.effectiveFrom,
        eligibleHoldingSessions: holdingSessions(calendar, d.seed.effectiveFrom, date), lastEvaluatedDate: date,
        route: 'none', challenger: null, streak: 0, streakKey: null, streakKeySha: null,
        pinRef: null, pendingDecision: null, pendingDecisionRef: null };
    }) };
  validateContract('state', value);
  return memoryReceipt(value, 'state');
}

export function verifyPriorState(state, { policy, pool, calendar, date }) {
  need(state !== null && state !== undefined, 'ROTATION_STATE_REQUIRED', 'missing state cannot choose a new champion');
  const value = verifyReceipt(state, 'state');
  need(value.provenance === 'TEST/SYNTHETIC' && value.policySha === policy.sha256 && value.poolSha === pool.sha256
    && sameRef(value.calendarRef, calendar.ref), 'ROTATION_STATE_BINDING', 'state policy/pool/calendar mismatch; explicit migration required');
  const rows = pool.value.directions;
  for (const row of value.directions) {
    const direction = rows.find(d => d.directionId === row.directionId);
    need(direction?.candidates.some(c => c.code === row.incumbent)
      && row.lastEvaluatedDate <= date, 'ROTATION_STATE', 'invalid incumbent or future state');
    need(row.eligibleHoldingSessions === holdingSessions(calendar, row.selectedAt, row.lastEvaluatedDate),
      'ROTATION_STATE', 'holding counter must match the trading calendar');
    if (row.pendingDecision) {
      need(direction.candidates.some(c => c.code === row.pendingDecision.toCode), 'ROTATION_STATE', 'pending candidate outside pool');
      need(row.pendingDecision.status !== 'pending' || canonicalSha256(row.pendingDecision) === row.pendingDecisionRef.sha256,
        'ROTATION_SHA', 'frozen pending content differs from its reference');
    }
  }
  need(new Set(value.directions.map(r => r.lastEvaluatedDate)).size === 1, 'ROTATION_STATE', 'state must represent one canonical full');
  return value;
}

export function streakIdentity({ policy, pool, directionId, incumbentCode, toCode, route, researchRefs }) {
  const key = { policySha: policy.sha256, poolSha: pool.sha256, directionId, incumbentCode, toCode, route,
    researchRefsSha: canonicalSha256([...researchRefs].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) };
  return { streakKey: key, streakKeySha: canonicalSha256(key) };
}
