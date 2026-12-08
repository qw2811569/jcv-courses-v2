// U4b: isolated TEST/SYNTHETIC verification only. No runtime authority or writes.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { readRef, parseJson, sha256 } from './contracts.mjs';
import { need, same, sameRef, verifyReceipt, isTimestamp, offsetDay } from './state.mjs';
import { candidateFilingsFromSources } from './candidate-filings.mjs';
import { readCandidateMarket } from './candidate-market.mjs';
import { filingsFromResponses } from '../../industry-map/pipeline/filings.mjs';
import { expiredPaths } from '../../industry-map/pipeline/assemble.mjs';
import { validateJudgment } from '../../industry-map/lib/judgment-validation.mjs';
import { readStoredReceiptBytes } from '../../industry-map/pipeline/raw-store.mjs';
import { carryImplementation } from './carry-implementation.mjs';
import { sealCarry, requireVerifiedCarry } from './carry-state.mjs';

export const CARRY_WHITELIST = Object.freeze([
  Object.freeze({ directionId: 1, code: '3231', market: 'TWSE' }),
  Object.freeze({ directionId: 3, code: '3017', market: 'TWSE' }),
  Object.freeze({ directionId: 11, code: '3037', market: 'TWSE' }),
]);
const contexts = new WeakMap();
const schema = JSON.parse(readFileSync(new URL('../schema/rotation-carry-binding-v1.schema.json', import.meta.url)));
const ajv = new Ajv2020({ strict: true, allErrors: true });
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const taipeiTime = s => isTimestamp(s) && s.endsWith('+08:00');
ajv.addFormat('date', validDate); ajv.addFormat('taipei-time', taipeiTime); ajv.addSchema(schema);
const validate = (kind, value) => need(ajv.getSchema(`${schema.$id}#/$defs/${kind}`)(value),
  'ROTATION_CARRY_SCHEMA', `invalid ${kind}, unknown fields/version or incomplete exact refs`);
const localRef = ref => ({ path: ref.path, sha256: ref.sha256 });
const open = (ref, root) => parseJson(readRef(localRef(ref), { root }));
const instant = v => Date.parse(validDate(v) ? `${v}T23:59:59.999+08:00` : v);
const timestamp = v => new Date(v + 8 * 3600000).toISOString().replace('Z', '+08:00');
const key = v => `${v.directionId}:${v.code}:${v.market}`;
const businessDate = v => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(v));
const quarter = q => Number(q.slice(0, 4)) * 4 + Number(q.at(-1)) - 1;
const periodEnd = q => `${q.slice(0, 4)}-${['03-31', '06-30', '09-30', '12-31'][Number(q.at(-1)) - 1]}`;
function authority(ref, root, verify, kind) {
  const value = open(ref, root);
  need(verify({ ref, value }, kind) === true, 'ROTATION_CARRY_AUTHORITY', `${kind} independent TEST evidence missing`);
  return value;
}
function currentFetchReceipts(sources, root, date, cutoff) {
  const urls = new Set(sources.map(s => s.url)), latest = new Map();
  for (const name of readdirSync(join(root, 'indices'))) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    const bytes = readFileSync(join(root, 'indices', name)), index = parseJson(bytes);
    if (!urls.has(index.url)) continue;
    need(index.schema === 'imap.raw-index/v1' && sha256(bytes) + '.json' === name && isTimestamp(index.fetchedAt),
      'ROTATION_CARRY_RECEIPT', 'controlled fetch index is unverifiable');
    const at = instant(index.fetchedAt);
    if (at > cutoff) continue;
    const prior = latest.get(index.url);
    if (!prior || at > prior.at) latest.set(index.url, { at, hashes: new Set([index.sha256]) });
    else if (at === prior.at) prior.hashes.add(index.sha256);
  }
  for (const s of sources) {
    const stored = latest.get(s.url), bytes = readRef(s.rawRef, { root });
    need(isTimestamp(s.fetchedAt) && businessDate(s.fetchedAt) === date && instant(s.fetchedAt) <= cutoff
      && stored?.at === instant(s.fetchedAt) && stored.hashes.size === 1 && stored.hashes.has(s.rawRef.sha256)
      && readStoredReceiptBytes({ root, url: s.url, rawSha256: s.rawRef.sha256, fetchedAt: s.fetchedAt }) === bytes.toString('utf8'),
    'ROTATION_CARRY_RECEIPT', 'carry requires latest same-day controlled fetch receipts, never restamped old raw');
  }
}
function unambiguousSourceRows(rows) {
  need(Array.isArray(rows) && rows.length > 0, 'ROTATION_CARRY_SOURCE', 'nonempty prior raw required');
  for (const row of rows) for (const [a, b] of [['公司代號', 'SecuritiesCompanyCode'], ['年度', 'Year'], ['季別', 'Season'], ['出表日期', 'Date']]) {
    const values = [row[a], row[b]].filter(v => v !== undefined && v !== null).map(String);
    need(values.length > 0 && new Set(values).size === 1, 'ROTATION_CARRY_SOURCE', 'prior raw has missing or contradictory aliases');
  }
}
function research(candidate, direction, target, root, cutoff, date) {
  const r = candidate.research, v = candidate.validity;
  const ends = [v.validUntil, ...r.fieldEvidence.map(e => e.validUntil)].map(instant);
  need(r.status === 'complete' && candidate.ownerPoolRuling.status === 'approved'
    && r.missingFields.length === 0 && v.validFrom <= date
    && [r.producedAt, r.reviewAvailableAt, r.availableAt, r.approvedAt, r.effectiveFrom, v.availableAt].every(t => isTimestamp(t) && instant(t) <= cutoff)
    && [r.invalidatedAt, v.invalidatedAt].every(t => t === null || cutoff < instant(t))
    && ends.every(t => Number.isFinite(t) && cutoff <= t)
    && r.fieldEvidence.every(e => isTimestamp(e.sourceAvailableAt) && instant(e.sourceAvailableAt) <= cutoff
      && isTimestamp(e.validFrom) && instant(e.validFrom) <= cutoff && (e.invalidatedAt === null || cutoff < instant(e.invalidatedAt))),
  'ROTATION_CARRY_RESEARCH', 'independent research/evidence validity cannot be repaired by carry');
  const slice = open(target.researchRef, root), fields = ['factors', 'valuation', 'catalyst', 'headlineTemplate'];
  need(sameRef(target.researchRef, candidate.researchSliceRef) && sameRef(r.locator?.artifactRef, candidate.researchSliceRef)
    && r.locator.jsonPointer === '' && r.researchVersionSha === target.researchRef.sha256
    && slice.schema === 'imap.rotation-research-slice/TEST-v1' && slice.provenance === 'TEST/SYNTHETIC'
    && slice.directionId === target.directionId && slice.code === target.code && slice.market === target.market
    && slice.periodEnd === periodEnd(target.carriedFromQuarter) && v.periodEnd === slice.periodEnd
    && slice.direction.id === direction.directionId && slice.direction.direction === direction.name
    && slice.direction.representative.code === candidate.code
    && same([...slice.direction.members].sort(), direction.candidates.map(c => c.code).sort())
    && fields.every(f => same(slice[f], slice.direction[f])
      && sameRef(r[({ factors: 'factorsRef', valuation: 'valuationInputsRef', catalyst: 'catalystRef', headlineTemplate: 'headlineTemplateRef' })[f]], target.researchRef))
    && expiredPaths(slice.direction, date).length === 0,
  'ROTATION_CARRY_RESEARCH', 'exact complete prior-quarter research required');
  const eps = slice.valuation.eps;
  need(!Object.hasOwn(slice.valuation, 'eps') || (eps && validDate(eps.periodEnd) && eps.periodEnd === slice.periodEnd),
    'ROTATION_CARRY_RESEARCH', 'EPS window must match the reviewed prior quarter, never future or stale');
  need(same(target.reviewRefs.map(localRef), candidate.reviewRefs) && target.reviewRefs.length > 0,
    'ROTATION_CARRY_REVIEW', 'exact independent review set required');
  for (const ref of target.reviewRefs) {
    const review = open(ref, root);
    need(review.schema === 'imap.rotation-research-review/TEST-v1' && review.provenance === 'TEST/SYNTHETIC'
      && typeof slice.author === 'string' && slice.author.trim() && typeof review.reviewer === 'string'
      && review.reviewer.trim() && review.reviewer.trim().toLowerCase() !== slice.author.trim().toLowerCase()
      && review.result === 'pass' && sameRef(review.researchRef, target.researchRef)
      && isTimestamp(review.availableAt) && instant(review.availableAt) <= instant(r.reviewAvailableAt)
      && same([...review.fields].sort(), [...fields].sort())
      && fields.every(f => r.fieldEvidence.some(e => e.jsonPointer === `/${f}` && sameRef(e.valueRef, target.researchRef) && sameRef(e.reviewRef, ref))),
    'ROTATION_CARRY_REVIEW', 'missing, future, self or mismatched review');
  }
  const evidenceEnds = value => value && typeof value === 'object'
    ? [...(Object.hasOwn(value, 'validUntil') ? [instant(value.validUntil)] : []), ...Object.values(value).flatMap(evidenceEnds)] : [];
  return { slice, end: Math.min(...ends, ...evidenceEnds(slice.direction),
    ...candidate.peerDependencies.peers.map(p => instant(p.validity.validUntil))) };
}

/** No policy/decision: return before inspecting root or other arguments. A present
 * runtime request is refused before opening any decision/manifest/raw file.
 * TEST verification is deliberately not an owner signature implementation.
 */
export function readCarryBinding(options) {
  if (options.policy === null || options.policy === undefined) return null;
  if (options.decisionRef === null || options.decisionRef === undefined) return null;
  need(options.purpose === 'synthetic-test', 'ROTATION_CARRY_RUNTIME_CLOSED', 'formal carry awaits signed Q7-B and R9 and runtime integration');
  const { root, policy, pool, selection, state, seedRef, baselineRef, calendar, delegationRef,
    targetJudgment, market, filings, cutoffAt, decisionRef, verifyTestAuthority } = options;
  const p = verifyReceipt(policy, 'policy'), pl = verifyReceipt(pool, 'pool'), s = verifyReceipt(selection, 'selection');
  verifyReceipt(state, 'state'); verifyReceipt(calendar); verifyReceipt(targetJudgment);
  need(p.provenance === 'TEST/SYNTHETIC' && p.status === 'pending' && p.ownerRuling === null
    && pl.provenance === p.provenance && typeof verifyTestAuthority === 'function', 'ROTATION_CARRY_AUTHORITY', 'TEST-only parent authority required');
  need(isTimestamp(cutoffAt) && cutoffAt === s.cutoffAt && sameRef(p.poolRef, pool.ref)
    && sameRef(s.policyRef, policy.ref) && sameRef(s.poolRef, pool.ref) && sameRef(s.priorStateRef, state.ref)
    && sameRef(s.calendarRef, calendar.ref), 'ROTATION_CARRY_BINDING', 'parent policy/pool/selection/state/calendar mismatch');
  const decision = open(decisionRef, root); validate('decision', decision);
  authority(decisionRef, root, verifyTestAuthority, 'Q7-B');
  open(decision.ownerRef, root);
  const r9 = authority(decision.r9Ref, root, verifyTestAuthority, 'R9');
  need(r9.schema === 'imap.rotation-r9/TEST-v1' && r9.provenance === 'TEST/SYNTHETIC' && r9.mode === 'simulation'
    && r9.authorization === 'R9' && taipeiTime(r9.availableAt) && taipeiTime(r9.validUntil),
  'ROTATION_CARRY_AUTHORITY', 'parent R9 not independently admitted');
  const m = open(decision.manifestRef, root); validate('manifest', m);
  const expected = { policy: policy.ref, pool: pool.ref, selection: selection.ref, delegation: delegationRef,
    seed: seedRef, state: state.ref, baseline: baselineRef, calendar: calendar.ref, implementation: p.implementationRef };
  need(Object.entries(expected).every(([k, ref]) => sameRef(m.parentRefs[k], ref) && sameRef(r9.parentRefs?.[k], ref)),
    'ROTATION_CARRY_BINDING', 'manifest/R9 exact parent chain differs');
  for (const ref of Object.values(m.parentRefs)) open(ref, root);
  need(same(m.whitelist, CARRY_WHITELIST) && new Set(m.targets.map(t => t.directionId)).size === m.targets.length,
    'ROTATION_CARRY_WHITELIST', 'only original three incumbents, one per direction and three total');
  const implementation = open(r9.engineeringRef, root);
  need(same(implementation, carryImplementation()), 'ROTATION_CARRY_IMPLEMENTATION', 'complete engineering/schema closure drift');
  // Pinned parent event register prevents omission of an earlier same-event A end.
  const register = authority(r9.eventRegisterRef, root, verifyTestAuthority, 'same-event-register');
  need(register.schema === 'imap.rotation-carry-event-register/TEST-v1' && register.provenance === 'TEST/SYNTHETIC'
    && register.complete === true && Array.isArray(register.events), 'ROTATION_CARRY_AUTHORITY', 'same-event history unknown');
  const cutoff = instant(cutoffAt), date = s.evaluationDate;
  need(date >= p.validFrom && date <= p.validUntil && cutoff >= instant(decision.availableAt)
    && cutoff >= instant(decision.validFrom) && cutoff >= instant(r9.availableAt)
    && cutoff <= instant(decision.validUntil) && cutoff <= instant(r9.validUntil), 'ROTATION_CARRY_EXPIRED', 'approval unavailable or expired');
  // Reopen full current raw. U2 diagnostic fields and caller-mutated status grant nothing.
  const f = verifyReceipt(filings), marketValue = verifyReceipt(market);
  need(f.observedOn === date && f.cutoffAt === cutoffAt && sameRef(f.poolRef, pool.ref)
    && marketValue.tradeDate === date && marketValue.cutoffAt === cutoffAt && sameRef(marketValue.poolRef, pool.ref)
    && sameRef(marketValue.calendarRef, calendar.ref) && s.inputRefs.some(r => sameRef(r, market.ref))
    && s.inputRefs.some(r => sameRef(r, filings.ref)), 'ROTATION_CARRY_BINDING', 'current daily inputs differ from selection');
  const rebuilt = candidateFilingsFromSources({ root, poolRef: pool.ref, sources: f.sources, observedOn: date, cutoffAt }).snapshot;
  need(same(rebuilt, f), 'ROTATION_CARRY_RAW', 'current U2/raw readback differs');
  currentFetchReceipts(f.sources, root, date, cutoff);
  need(same(readCandidateMarket(market.ref, { root }).value, marketValue), 'ROTATION_CARRY_RAW', 'current price/peer raw readback differs');
  validateJudgment(targetJudgment.value);
  const directions = m.targets.map(t => {
    need(CARRY_WHITELIST.some(w => key(w) === key(t)), 'ROTATION_CARRY_WHITELIST', 'challenger or fourth stock cannot borrow permission');
    need(quarter(t.expectedQuarter) === quarter(t.carriedFromQuarter) + 1, 'ROTATION_CARRY_QUARTER', 'only immediately previous quarter');
    const target = open(t.judgmentRef, root);
    need(sameRef(t.judgmentRef, targetJudgment.ref) && target.bundleId === t.bundleId && same(target, targetJudgment.value),
      'ROTATION_CARRY_TARGET', 'target judgment not in finite exact list');
    const row = target.directions.find(d => d.id === t.directionId), oldState = state.value.directions.find(d => d.directionId === t.directionId);
    const chosen = s.directions.find(d => d.directionId === t.directionId), direction = pl.directions.find(d => d.directionId === t.directionId);
    const candidate = direction?.candidates.find(c => c.code === t.code && c.market === t.market);
    need(candidate && oldState?.incumbent === t.code && row?.representative.code === t.code
      && chosen?.availability === 'pending' && chosen.selectedCode === null && chosen.pin.status === 'none'
      && !chosen.candidates.find(c => c.code === t.code)?.newWinnerEligible,
    'ROTATION_CARRY_TARGET', 'carry is restricted to the unchanged absent incumbent');
    const report = rebuilt.candidates.find(c => key(c) === key(t));
    need(report?.status === 'absent' && report.evidence.length === 0,
      'ROTATION_CARRY_ABSENT', 'only trustworthy latest zero rows, never multiple/contradictory/stale');
    need(report.researchStatus === 'valid', 'ROTATION_CARRY_RESEARCH', 'replayed research eligibility, including EPS window, must remain valid');
    const priorResearch = research(candidate, direction, t, root, cutoff, date);
    need(same(row, priorResearch.slice.direction), 'ROTATION_CARRY_RESEARCH', 'target must preserve the reviewed prior values');
    const dependencies = [candidate, ...candidate.peerDependencies.peers];
    need(candidate.peerDependencies.status !== 'pending' && dependencies.every(c => {
      const prices = marketValue.stocks.filter(q => q.code === c.code && q.market === c.market);
      return c.validity && c.validity.validFrom <= date && cutoff <= instant(c.validity.validUntil)
        && isTimestamp(c.validity.availableAt) && instant(c.validity.availableAt) <= cutoff
        && (c.validity.invalidatedAt === null || (isTimestamp(c.validity.invalidatedAt) && cutoff < instant(c.validity.invalidatedAt)))
        && prices.length === 1 && prices[0].dataAvailability === 'available' && prices[0].dataDate === date
        && instant(prices[0].availableAt) <= cutoff && Number(prices[0].window20?.rawPrices?.end?.value) > 0;
    }), 'ROTATION_CARRY_PRICE', 'same-day stock and all required peer prices required');
    if (row.valuation.method === 'pb' && row.valuation.pb.mode !== 'fixed')
      need(candidate.peerDependencies.peers.some(p => p.code === row.valuation.pb.peer.code), 'ROTATION_CARRY_PRICE', 'PB peer must be declared');
    const source = t.source, j = open(source.judgmentRef, root), saved = open(source.filingsRef, root);
    const receipt = authority(source.acceptedFullRef, root, verifyTestAuthority, 'accepted-full');
    const packet = open(source.packetRef, root);
    need(j.bundleId === source.bundleId && source.date < date && saved.observedOn === source.date
      && receipt.schema === 'imap.rotation-accepted-full/TEST-v1' && receipt.provenance === 'TEST/SYNTHETIC'
      && receipt.status === 'accepted' && receipt.scope === 'full' && receipt.carriedCount === 0
      && taipeiTime(receipt.availableAt) && instant(receipt.availableAt) <= cutoff
      && receipt.date === source.date && sameRef(receipt.judgmentRef, source.judgmentRef)
      && sameRef(receipt.packetRef, source.packetRef) && sameRef(receipt.filingsRef, source.filingsRef)
      && same(receipt.rawSources, source.rawSources) && packet.schema === 'imap.rotation-source-packet/TEST-v1'
      && packet.provenance === 'TEST/SYNTHETIC' && packet.carriedCount === 0 && packet.date === source.date
      && taipeiTime(packet.availableAt) && instant(packet.availableAt) <= instant(receipt.availableAt)
      && sameRef(packet.judgmentRef, source.judgmentRef) && sameRef(packet.filingsRef, source.filingsRef)
      && !saved.stocks.some(c => c.carryForward), 'ROTATION_CARRY_SOURCE', 'source must be an independently accepted non-carried full');
    validateJudgment(j);
    const sourceRow = j.directions.find(d => d.id === t.directionId);
    need(sourceRow?.representative.code === t.code && same(sourceRow, row), 'ROTATION_CARRY_SOURCE', 'source/target same-stock prior values differ');
    const responses = source.rawSources.map(r => {
      need(taipeiTime(r.fetchedAt) && r.fetchedAt.slice(0, 10) === source.date
        && instant(r.fetchedAt) <= instant(packet.availableAt), 'ROTATION_CARRY_SOURCE', 'source date unavailable');
      const data = open(r.rawRef, root); unambiguousSourceRows(data);
      return { ...r, data, rawSha256: r.rawRef.sha256 };
    });
    const parsed = filingsFromResponses({ responses, judgment: j, observedOn: source.date }).snapshot;
    need(same(parsed, saved), 'ROTATION_CARRY_SOURCE', 'source filings/raw cannot be reproduced');
    const filing = parsed.stocks.find(c => c.code === t.code && c.market === t.market);
    need(filing?.periodEnd === periodEnd(t.carriedFromQuarter) && !filing.epsWindowStale,
      'ROTATION_CARRY_QUARTER', 'source raw must prove the adjacent prior quarter');
    const legal = authority(t.legalDeadlineRef, root, verifyTestAuthority, 'legal-deadline');
    need(legal.schema === 'imap.rotation-legal-deadline/TEST-v1' && legal.provenance === 'TEST/SYNTHETIC'
      && key(legal) === key(t) && legal.expectedQuarter === t.expectedQuarter && validDate(legal.deadlineDate)
      && sameRef(legal.calendarRef, calendar.ref) && legal.basisRef && legal.category,
    'ROTATION_CARRY_DEADLINE', 'per-stock legal basis/calendar/deadline unknown');
    open(legal.basisRef, root);
    const events = register.events.filter(e => key(e) === key(t) && e.expectedQuarter === t.expectedQuarter);
    need(events.length <= 1 && (events.length === 0 ? t.oldARef === null : sameRef(t.oldARef, events[0].ref)),
      'ROTATION_CARRY_DEADLINE', 'same-event old A end cannot be omitted or reopened');
    let oldEnd = Infinity;
    if (t.oldARef) {
      const a = authority(t.oldARef, root, verifyTestAuthority, 'old-A-end');
      need(a.provenance === 'TEST/SYNTHETIC' && key(a) === key(t) && a.expectedQuarter === t.expectedQuarter
        && taipeiTime(a.effectiveUntil), 'ROTATION_CARRY_DEADLINE', 'same-event signed A end invalid');
      oldEnd = instant(a.effectiveUntil);
    }
    const from = Math.max(instant(`${offsetDay(legal.deadlineDate, 1)}T00:00:00+08:00`), instant(decision.availableAt),
      instant(decision.validFrom), instant(r9.availableAt), instant(`${p.validFrom}T00:00:00+08:00`));
    const until = Math.min(instant(`${offsetDay(legal.deadlineDate, 3)}T23:59:59.999+08:00`), instant(decision.validUntil),
      instant(r9.validUntil), instant(p.validUntil), priorResearch.end, oldEnd);
    need(Number.isFinite(from) && Number.isFinite(until) && from <= until
      && instant(t.effectiveFrom) === from && instant(t.effectiveUntil) === until
      && from <= cutoff && cutoff <= until, 'ROTATION_CARRY_EXPIRED', 'absolute interval unclear, drifted, expired or empty');
    return { directionId: t.directionId, code: t.code, market: t.market, sourceRef: source.judgmentRef,
      sourceDate: source.date, expectedQuarter: t.expectedQuarter, carriedFromQuarter: t.carriedFromQuarter,
      effectiveFrom: timestamp(from), effectiveUntil: timestamp(until), filing, priorValues: sourceRow,
      absenceReason: '官方資料集未列新季', active: false, rank: null, currentScore: null, gap: null,
      newWinnerEligible: false, streakEligible: false };
  });
  const result = sealCarry({ schema: 'imap.rotation-verified-carry/TEST-v1', provenance: 'TEST/SYNTHETIC',
    decisionRef, manifestRef: decision.manifestRef, selectionRef: selection.ref, targetRef: targetJudgment.ref,
    stateRef: state.ref, cutoffAt, directions });
  contexts.set(result, { ...options });
  return result;
}

/** Reopen originals at adoption; an earlier in-memory PASS never survives drift. */
export function revalidateCarryBinding(value, expected) {
  requireVerifiedCarry(value);
  need(contexts.has(value), 'ROTATION_CARRY_BLOCKED', 'carry was not produced by the reader');
  const original = contexts.get(value);
  need(['policy', 'pool', 'selection', 'state', 'calendar', 'market', 'filings', 'targetJudgment'].every(k => sameRef(original[k].ref, expected[k].ref))
    && original.root === expected.root && original.cutoffAt === expected.cutoffAt
    && sameRef(original.delegationRef, expected.delegationRef) && sameRef(original.baselineRef, expected.baselineRef),
  'ROTATION_CARRY_BINDING', 'adoption differs from verified carry context');
  const again = readCarryBinding(original);
  need(same(again, value), 'ROTATION_CARRY_BINDING', 'verified carry readback changed');
  return value;
}
