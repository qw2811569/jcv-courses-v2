// Offline receipt accounting only. No fetch, clock, writer, authorization or live runner.
import { need, isTimestamp, same } from './state.mjs';
import { canonicalSha256 } from './contracts.mjs';

const sha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const fixedDirections = [1, 3, 11];
export function shadowWindow({ sessions, firstShadowDate }) {
  need(Array.isArray(sessions) && sessions.every((d, i) => typeof d === 'string' && isTimestamp(`${d}T00:00:00Z`)
    && (!i || sessions[i - 1] < d)), 'ROTATION_SHADOW_CALENDAR', 'ordered unique calendar sessions required');
  const start = sessions.indexOf(firstShadowDate);
  // One additional price endpoint precedes sixty warm-up sessions.
  need(start >= 61 && start + 20 <= sessions.length, 'ROTATION_SHADOW_WINDOW', '61 prior endpoints and fixed 20 sessions required');
  return { calendarSha256: canonicalSha256(sessions), priceBaseline: sessions[start - 61], warmup: sessions.slice(start - 60, start),
    shadow: sessions.slice(start, start + 20), denominator: { candidateDays: 120, directionDays: 60, fullMapDirectionDays: 400 } };
}
export function shadowReport({ purpose, window, calendarSessions, candidates, receipts, versions, pendingRatioLimit = null }) {
  need(purpose === 'synthetic-test', 'ROTATION_SHADOW_CLOSED', 'real shadow requires a separate authorized task');
  const rebuiltWindow = shadowWindow({ sessions: calendarSessions, firstShadowDate: window?.shadow?.[0] });
  need(same(window, rebuiltWindow) && versions.calendar === rebuiltWindow.calendarSha256,
    'ROTATION_SHADOW_WINDOW', 'window must match the exact frozen calendar and its version');
  need(window.shadow.length === 20 && window.warmup.length === 60
    && candidates.length === 6 && new Set(candidates.map(c => c.code)).size === 6
    && fixedDirections.every(id => candidates.filter(c => c.directionId === id).length === 2),
  'ROTATION_SHADOW_SCOPE', 'fixed three directions / six candidates required');
  need(['policy', 'pool', 'seed', 'research', 'calendar', 'implementation'].every(k => sha(versions[k])),
    'ROTATION_SHADOW_VERSION', 'all point-in-time version hashes required');
  need(pendingRatioLimit === null || (typeof pendingRatioLimit === 'number' && pendingRatioLimit >= 0 && pendingRatioLimit <= 1),
    'ROTATION_SHADOW_THRESHOLD', 'explicit pending limit or pending signoff required');
  const failures = [], turnover = [], keys = new Map(), intents = new Map(), unverifiedCarryDays = [];
  for (const r of receipts) {
    need(window.shadow.includes(r.date) && isTimestamp(r.cutoffAt)
      && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(r.cutoffAt)) === r.date
      && sha(r.intentSha)
      && sha(r.priorStateSha) && sha(r.nextStateSha), 'ROTATION_SHADOW_RECEIPT', 'dated immutable receipt required');
    const key = r.date;
    if (keys.has(key)) {
      need(canonicalSha256(keys.get(key)) === canonicalSha256(r), 'ROTATION_SHADOW_RETRY', 'same daily intent must be byte-identical');
      continue;
    }
    need(!intents.has(r.intentSha), 'ROTATION_SHADOW_RETRY', 'an intent cannot be reused for another date');
    intents.set(r.intentSha, r.date);
    keys.set(key, r);
    need(Array.isArray(r.inputs) && r.inputs.length > 0 && r.inputs.every(input => sha(input.sha256) && isTimestamp(input.availableAt)
      && Date.parse(input.availableAt) <= Date.parse(r.cutoffAt)), 'ROTATION_SHADOW_PIT', 'future/unversioned evidence refused');
    need(r.versions && Object.keys(versions).every(k => r.versions[k] === versions[k]),
      'ROTATION_SHADOW_VERSION', 'changing versions requires a new frozen window');
    need(r.candidates.length === 6 && candidates.every(c => r.candidates.filter(x => x.code === c.code
      && x.directionId === c.directionId && ['active', 'pending', 'carried'].includes(x.status)).length === 1)
      && r.directions.length === 3 && fixedDirections.every(id => r.directions.filter(d => d.directionId === id
      && ['active', 'pending', 'carried'].includes(d.status)).length === 1),
    'ROTATION_SHADOW_SCOPE', 'missing candidates/directions cannot shrink denominator');
    // This accounting tool never opens Q7-B originals or completed run records.
    // Summary strings/refs therefore cannot certify either carry or recovery.
    if (r.candidates.some(c => c.status === 'carried') || r.directions.some(d => d.status === 'carried'))
      unverifiedCarryDays.push(r.date);
    if (r.failure) failures.push({ date: r.date, intentSha: r.intentSha, reasonCode: r.failure,
      recoveredBy: r.recoveredBy ?? null, recoveryStatus: 'requires-original-readback' });
    for (const event of r.turnover) {
      const sessions = [...window.warmup, ...window.shadow], decision = sessions.indexOf(event.decisionDate);
      need(fixedDirections.includes(event.directionId) && sha(event.eventSha) && sha(event.decisionSelectionSha)
        && decision >= 0 && sessions[decision + 1] === r.date && event.effectiveDate === r.date,
      'ROTATION_SHADOW_TURNOVER', 'weekly decision and next-session effect stay separate');
      turnover.push({ ...event, intentSha: r.intentSha });
    }
  }
  const missingDays = window.shadow.filter(d => !keys.has(d));
  const counted = [...keys.values()];
  const ordered = [...counted].sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < ordered.length; i++) need(ordered[i].priorStateSha === ordered[i - 1].nextStateSha,
    'ROTATION_SHADOW_STATE', 'daily receipts must retain one continuous prior/next chain');
  const pendingCandidateDays = missingDays.length * 6 + counted.reduce((n, r) => n + r.candidates.filter(c => c.status === 'pending').length, 0);
  const pendingDirectionDays = missingDays.length * 3 + counted.reduce((n, r) => n + r.directions.filter(d => d.status === 'pending').length, 0);
  const carriedDirectionDays = counted.reduce((n, r) => n + r.directions.filter(d => d.status === 'carried').length, 0);
  const ratio = pendingDirectionDays / 60;
  return { schema: 'imap.rotation-shadow-report/TEST-v1', provenance: 'TEST/SYNTHETIC', realShadow: false,
    window, versions, receiptDays: keys.size, missingDays, turnover, failures, unverifiedCarryDays,
    denominator: { candidateDays: 120, directionDays: 60 }, pendingCandidateDays, pendingDirectionDays,
    pendingDirectionRatio: ratio, carriedDirectionDays,
    returnGate: missingDays.length || failures.length || unverifiedCarryDays.length
      || pendingRatioLimit === null || ratio > pendingRatioLimit ? 'RETURN' : 'TEST_ACCOUNTED',
    activationApproved: false };
}
