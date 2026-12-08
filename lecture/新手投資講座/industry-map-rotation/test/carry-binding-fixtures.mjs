// Every value is fabricated. Real codes test the signed scope only; no R1 data.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { admissionFixture, assertLegacyEngine } from './rotation-admission-fixtures.mjs';
import { admitRotation } from '../rotation/admission.mjs';
import { carryImplementation } from '../rotation/carry-implementation.mjs';
import { CARRY_WHITELIST, readCarryBinding } from '../rotation/carry-binding.mjs';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { FILINGS_SOURCES, filingsFromResponses } from '../../industry-map/pipeline/filings.mjs';
export { assertLegacyEngine };
const mapping = { '9000': '3231', '9001': '2382', '9004': '3017', '9005': '3324', '9020': '3037', '9021': '8046' };
const carryCodes = CARRY_WHITELIST.map(w => w.code);
export function carryBindingFixture(t, { change = () => {}, prepare = () => {}, oldAEnd = null, date = '2026-11-16', dayOptions = {},
  filingSourceChange = () => {}, storeFilingsReceipts = true } = {}) {
  const f = admissionFixture(t, f => {
    for (const rows of f.sourceData) for (let i = rows.length - 1; i >= 0; i--)
      if (carryCodes.includes(rows[i]['公司代號'])) rows.splice(i, 1);
    change(f);
  }, f => {
    for (const d of f.pool.directions) {
      d.initialSeed = mapping[d.initialSeed] ?? d.initialSeed;
      d.seed.code = d.initialSeed;
      for (const c of d.candidates) {
        c.code = mapping[c.code] ?? c.code;
        if (carryCodes.includes(c.code)) c.validity.periodEnd = '2026-06-30';
        if (c.code === '3324') c.market = 'TPEx';
        for (const e of c.research.fieldEvidence) { e.candidateCode = c.code; e.dataPeriod = c.validity.periodEnd; }
      }
    }
    const moved = [];
    for (const rows of f.sourceData) for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i]; r['公司代號'] = mapping[r['公司代號']] ?? r['公司代號'];
      if (r['公司代號'] === '3324') moved.push(...rows.splice(i, 1));
    }
    f.sourceData[2].push(...moved);
    prepare(f);
  }, filingSourceChange, storeFilingsReceipts);
  const batch = f.day(date, dayOptions), request = f.request(batch), proposed = admitRotation(request);
  const exact = ref => ({ repo: 'TEST/SYNTHETIC', commit: '1'.repeat(40), path: ref.path, sha256: ref.sha256 });
  const store = (path, value) => exact(f.save(path, value));
  const trusted = new Map();
  const trust = (kind, ref) => { trusted.set(kind + ':' + ref.path, ref.sha256); return ref; };
  const verifyTestAuthority = ({ ref }, kind) => trusted.get(kind + ':' + ref.path) === ref.sha256;
  const priorDate = '2026-11-13';
  const sourceJudgment = store('TEST-source-judgment.json', f.priorJudgment.value);
  const sourceRows = market => f.pool.value.directions.filter(d => d.seed.market === market).map(d => ({
    公司代號: d.initialSeed, 年度: '115', 季別: carryCodes.includes(d.initialSeed) ? '2' : '3', 出表日期: '1151113' }));
  const rawSources = FILINGS_SOURCES.map((source, i) => ({ ...source, fetchedAt: `${priorDate}T20:00:00+08:00`,
    rawRef: store(`TEST-source-raw-${i}.json`, i === 1 ? [{ 公司代號: '9998', 年度: '115', 季別: '3', 出表日期: '1151113' }] : sourceRows(source.market)) }));
  const sourceFilings = filingsFromResponses({ judgment: f.priorJudgment.value, observedOn: priorDate,
    responses: rawSources.map(s => ({ ...s, data: JSON.parse(readFileSync(join(f.root, s.rawRef.path))), rawSha256: s.rawRef.sha256 })) }).snapshot;
  const filingsRef = store('TEST-source-filings.json', sourceFilings);
  const packetRef = store('TEST-source-packet.json', { schema: 'imap.rotation-source-packet/TEST-v1', provenance: 'TEST/SYNTHETIC',
    date: priorDate, availableAt: `${priorDate}T20:01:00+08:00`, carriedCount: 0, judgmentRef: sourceJudgment, filingsRef });
  const acceptedFullRef = trust('accepted-full', store('TEST-accepted-full.json', { schema: 'imap.rotation-accepted-full/TEST-v1', provenance: 'TEST/SYNTHETIC',
    status: 'accepted', scope: 'full', carriedCount: 0, date: priorDate, availableAt: `${priorDate}T20:02:00+08:00`,
    judgmentRef: sourceJudgment, filingsRef, packetRef, rawSources }));
  const parentRefs = Object.fromEntries(Object.entries({ policy: f.policy.ref, pool: f.pool.ref, selection: batch.result.selection.ref,
    delegation: request.delegation.ref, seed: f.seed.ref, state: batch.options.state.ref, baseline: request.previous.baseline.ref,
    calendar: f.calendar.ref, implementation: f.policy.value.implementationRef }).map(([k, ref]) => [k, exact(ref)]));
  const engineeringRef = store('TEST-engineering.json', carryImplementation());
  const oldRefs = new Map(), legal = new Map();
  const basisRef = store('TEST-legal-basis.json', { provenance: 'TEST/SYNTHETIC', warning: 'invented deadline; not an official rule or calendar' });
  for (const w of CARRY_WHITELIST) {
    legal.set(w.code, trust('legal-deadline', store(`TEST-deadline-${w.code}.json`, { schema: 'imap.rotation-legal-deadline/TEST-v1',
      provenance: 'TEST/SYNTHETIC', ...w, expectedQuarter: '2026Q3', deadlineDate: '2026-11-15', category: 'TEST fictional category',
      calendarRef: exact(f.calendar.ref), basisRef })));
    if (oldAEnd) oldRefs.set(w.code, trust('old-A-end', store(`TEST-old-A-${w.code}.json`, { provenance: 'TEST/SYNTHETIC',
      ...w, expectedQuarter: '2026Q3', effectiveUntil: oldAEnd })));
  }
  const eventRegisterRef = trust('same-event-register', store('TEST-events.json', { schema: 'imap.rotation-carry-event-register/TEST-v1',
    provenance: 'TEST/SYNTHETIC', complete: true, events: CARRY_WHITELIST.filter(w => oldRefs.has(w.code))
      .map(w => ({ ...w, expectedQuarter: '2026Q3', ref: oldRefs.get(w.code) })) }));
  const r9 = { schema: 'imap.rotation-r9/TEST-v1', provenance: 'TEST/SYNTHETIC', mode: 'simulation', authorization: 'R9',
    availableAt: '2026-11-16T11:00:00+08:00', validUntil: '2026-12-31T23:59:59.999+08:00', parentRefs, engineeringRef, eventRegisterRef };
  const manifest = { schema: 'imap.rotation-carry-binding/TEST-v1', version: 1, provenance: 'TEST/SYNTHETIC', status: 'test-simulation',
    timeZone: 'Asia/Taipei', parentRefs, whitelist: structuredClone(CARRY_WHITELIST),
    limits: { perDirection: 1, total: 3, adjacentQuarterOnly: true, calendarDays: 3 },
    targets: CARRY_WHITELIST.map(w => {
      const c = f.pool.value.directions.find(d => d.directionId === w.directionId).candidates.find(c => c.code === w.code);
      return { ...w, judgmentRef: exact(proposed.judgment.ref), bundleId: proposed.judgment.value.bundleId,
        researchRef: exact(c.researchSliceRef), reviewRefs: c.reviewRefs.map(exact), expectedQuarter: '2026Q3', carriedFromQuarter: '2026Q2',
        source: { judgmentRef: sourceJudgment, bundleId: f.priorJudgment.value.bundleId, acceptedFullRef, packetRef, filingsRef, date: priorDate, rawSources },
        legalDeadlineRef: legal.get(w.code), oldARef: oldRefs.get(w.code) ?? null,
        effectiveFrom: '2026-11-16T11:00:00.000+08:00', effectiveUntil: oldAEnd ?? '2026-11-18T23:59:59.999+08:00' };
    }) };
  f.saveReceipt(proposed.judgment);
  const decision = { schema: 'imap.rotation-carry-decision/TEST-v1', version: 1, provenance: 'TEST/SYNTHETIC', mode: 'simulation',
    purpose: 'Q7-B-rotation-carry', ownerRef: basisRef, manifestRef: null, r9Ref: null,
    availableAt: '2026-11-16T10:00:00+08:00', validFrom: '2026-11-16T00:00:00+08:00', validUntil: '2026-12-31T23:59:59.999+08:00' };
  function input() {
    decision.r9Ref = trust('R9', store('TEST-R9.json', r9));
    decision.manifestRef = store('TEST-binding.json', manifest);
    const decisionRef = trust('Q7-B', store('TEST-decision.json', decision));
    return { purpose: 'synthetic-test', root: f.root, policy: f.policy, pool: f.pool, selection: batch.result.selection,
      state: batch.options.state, seedRef: f.seed.ref, baselineRef: request.previous.baseline.ref, calendar: f.calendar,
      delegationRef: request.delegation.ref, targetJudgment: proposed.judgment, market: batch.options.market, filings: batch.options.filings,
      cutoffAt: batch.options.cutoffAt, decisionRef, verifyTestAuthority };
  }
  const replace = (ref, changeValue) => {
    const value = JSON.parse(readFileSync(join(f.root, ref.path))); changeValue(value);
    const bytes = canonicalJson(value); writeFileSync(join(f.root, ref.path), bytes); return { ...ref, sha256: sha256(bytes) };
  };
  return { ...f, exact, store, trust, trusted, verifyTestAuthority, batch, request, proposed, manifest, decision, r9, input, replace,
    read: overrides => readCarryBinding({ ...input(), ...overrides }) };
}
