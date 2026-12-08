import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { filingsFromResponses } from '../../industry-map/pipeline/filings.mjs';
import { candidateFilingsFromSources, readCandidateFilings, revalidateCandidateFilings, validateCandidateFilings } from '../rotation/candidate-filings.mjs';
import { candidateFilingsFixture, assertLegacyFilings, observedOn, cutoffAt } from './candidate-filings-fixtures.mjs';

const run = f => candidateFilingsFromSources(f.input());
const stock = (result, code) => result.snapshot.candidates.find(c => c.code === code);
const rejects = (fn, code) => assert.throws(fn, error => error.code === code);

test('TEST/SYNTHETIC available: unique same-stock/same-market period, raw SHA, reviewed slice and cutoff replay', t => {
  const f = candidateFilingsFixture(t), result = run(f), row = stock(result, '9000');
  assert.equal(result.snapshot.candidates.length, 40);
  assert.ok(result.snapshot.candidates.every(c => c.status === 'available' && c.newWinnerEligible && c.streakEligible));
  assert.equal(row.dataDate, observedOn); assert.equal(row.availableAt, '2026-11-17T10:00:00Z');
  assert.equal(row.epsPeriodEnd, '2026-09-30'); assert.equal(row.reasonCode, null);
  assert.equal(row.rawSha256s[0], f.sources()[0].rawRef.sha256);
  assert.equal(revalidateCandidateFilings(result.snapshot, { root: f.root }).bytes, result.bytes);
  assert.equal(result.sha256, sha256(canonicalJson(result.snapshot)));
  assert.deepEqual(result.snapshot.ledgerObservation, { eligible: true, reasonCode: null });
  // The parser supplies filing metadata only. No official-row EPS/BVPS/factor fields.
  for (const key of ['eps', 'bvps', 'multiple', 'factors', 'catalyst']) assert.equal(Object.hasOwn(row, key), false);
  console.log('available: 40/40 metadata + reviewed-slice refs; exact raw/canonical replay PASS');
});

test('TEST/SYNTHETIC absent: official dataset omission isolates one stock, never claims company did not announce', t => {
  const f = candidateFilingsFixture(t); f.remove('9000');
  const result = run(f), row = stock(result, '9000');
  assert.equal(row.status, 'absent'); assert.equal(row.reasonCode, 'G-DATA-03');
  assert.equal(row.message, '官方資料集未列'); assert.equal(row.dataDate, null);
  assert.equal(row.rawSha256s.length, 2); assert.equal(row.availableAt, '2026-11-17T10:00:00Z');
  assert.equal(row.newWinnerEligible, false); assert.equal(row.streakEligible, false);
  assert.equal(result.snapshot.candidates.filter(c => c.status === 'available').length, 39);
  assert.equal(result.snapshot.ledgerObservation.eligible, false);
  console.log('absent: one omitted / other 39 available; G-DATA-03 isolated PASS');
});

test('TEST/SYNTHETIC all candidate rows absent in nonempty trusted sources stays per-stock, not whole-source STOP', t => {
  const f = candidateFilingsFixture(t);
  for (let i = 0; i < f.sourceData.length; i++) f.sourceData[i] = [{ '公司代號': String(9990 + i), '年度': '115', '季別': '3', '出表日期': '1151117', '資料標記': 'TEST/SYNTHETIC sentinel' }];
  const result = run(f);
  assert.ok(result.snapshot.candidates.every(c => c.status === 'absent'));
  assert.equal(result.snapshot.ledgerObservation.eligible, false);
});

for (const [label, mutate, detail, reason = 'G-DATA-03'] of [
  ['duplicate cannot select first', f => f.sourceData[0].push({ ...f.sourceData[0][0] }), 'FILINGS_MULTIPLE_OR_MARKET_CONFLICT'],
  ['wrong market', f => { const row = f.sourceData[0].shift(); f.sourceData[2].push(row); }, 'FILINGS_MULTIPLE_OR_MARKET_CONFLICT'],
  ['conflicting code aliases', f => { f.sourceData[0][0].SecuritiesCompanyCode = '9001'; }, 'FILINGS_ROW_CONTRADICTORY'],
  ['conflicting period aliases', f => { f.sourceData[0][0].Season = '2'; }, 'FILINGS_ROW_CONTRADICTORY'],
  ['unknown period', f => { delete f.sourceData[0][0]['年度']; }, 'FILINGS_ROW_CONTRADICTORY'],
  ['invalid source date', f => { f.sourceData[0][0]['出表日期'] = '1151131'; }, 'FILINGS_SOURCE_DATE_INVALID', 'G-DATA-01'],
  ['future source date', f => { f.sourceData[0][0]['出表日期'] = '1151118'; }, 'FILINGS_SOURCE_DATE_CONTRADICTORY', 'G-DATA-01'],
]) test(`TEST/SYNTHETIC ambiguous: ${label}`, t => {
  const f = candidateFilingsFixture(t); mutate(f);
  const result = run(f), row = stock(result, '9000');
  assert.equal(row.status, 'ambiguous'); assert.equal(row.detailCode, detail); assert.equal(row.reasonCode, reason);
  assert.equal(row.newWinnerEligible, false); assert.equal(row.carry, null);
  assert.equal(stock(result, '9002').status, 'available');
});

for (const [label, mutate, detail, reason] of [
  ['old output date', f => { f.sourceData[0][0]['出表日期'] = '1151030'; }, 'FILINGS_SOURCE_STALE', 'G-DATA-01'],
  ['old filing period', f => { f.sourceData[0][0]['季別'] = '2'; }, 'FILINGS_EPS_OR_PERIOD_STALE', 'G-DATA-03'],
  ['research expiry', f => { f.candidate('9000').validity.validUntil = '2026-11-16'; }, 'FILINGS_RESEARCH_STALE', 'G-DATA-01'],
  ['research invalidation', f => { f.candidate('9000').research.invalidatedAt = cutoffAt; }, 'FILINGS_RESEARCH_STALE', 'G-DATA-01'],
  ['field evidence expiry', f => { f.candidate('9000').research.fieldEvidence[0].validUntil = '2026-11-16'; }, 'FILINGS_RESEARCH_STALE', 'G-DATA-01'],
  ['EPS older than new filing', f => { f.refreshResearch('9000', s => { s.valuation.eps.periodEnd = '2026-06-30'; }); }, 'FILINGS_EPS_OR_PERIOD_STALE', 'G-DATA-03'],
  ['unadopted research', f => { f.candidate('9000').research.approvedAt = null; }, 'FILINGS_RESEARCH_NOT_ADOPTED', 'G-DATA-03'],
]) test(`TEST/SYNTHETIC stale: ${label}`, t => {
  const f = candidateFilingsFixture(t); mutate(f);
  const result = run(f), row = stock(result, '9000');
  assert.equal(row.status, 'stale'); assert.equal(row.detailCode, detail); assert.equal(row.reasonCode, reason);
  assert.equal(row.newWinnerEligible, false); assert.equal(stock(result, '9002').status, 'available');
});

test('TEST/SYNTHETIC research never crosses stocks or markets; missing EPS window cannot qualify', t => {
  for (const change of [s => { s.code = '9001'; }, s => { s.market = 'TPEx'; }, s => { delete s.valuation.eps.periodEnd; }]) {
    const f = candidateFilingsFixture(t); f.refreshResearch('9000', change);
    const result = run(f); assert.equal(stock(result, '9000').status, 'ambiguous');
    assert.equal(stock(result, '9002').status, 'available');
  }
});

test('TEST/SYNTHETIC cutoff includes independent review and approval; date-only validity ends in Taipei', t => {
  const f = candidateFilingsFixture(t), c = f.candidate('9000');
  c.validity.validUntil = '2026-11-17';
  assert.equal(stock(run(f), '9000').status, 'available');
  c.research.approvedAt = '2026-11-17T12:00:01Z';
  assert.equal(stock(run(f), '9000').status, 'stale');
  c.research.approvedAt = '2026-11-16T03:00:00Z';
  c.research.reviewAvailableAt = '2026-11-17T12:00:01Z'; c.research.availableAt = c.research.reviewAvailableAt;
  assert.equal(stock(run(f), '9000').status, 'stale');
});

test('TEST/SYNTHETIC review regression: falsy/malformed EPS is ambiguous, never eligible', t => {
  for (const eps of [0, false, '', null, [], {}, '2']) {
    const f = candidateFilingsFixture(t); f.refreshResearch('9000', s => { s.valuation.eps = eps; });
    const result = run(f), row = stock(result, '9000');
    assert.equal(row.status, 'ambiguous', `EPS=${JSON.stringify(eps)}`);
    assert.equal(row.detailCode, 'FILINGS_EPS_WINDOW_INVALID');
    assert.equal(row.newWinnerEligible, false); assert.equal(row.streakEligible, false);
    assert.equal(stock(result, '9002').status, 'available');
  }
});

test('TEST/SYNTHETIC review regression: old relevant source cannot establish current absence', t => {
  const f = candidateFilingsFixture(t); f.remove('9000');
  const input = f.input(); input.sources[1].fetchedAt = '2026-10-30T12:00:00Z';
  const result = candidateFilingsFromSources(input), row = stock(result, '9000');
  assert.equal(row.status, 'stale'); assert.equal(row.reasonCode, 'G-DATA-01');
  assert.equal(row.detailCode, 'FILINGS_SOURCE_STALE'); assert.equal(row.carry, null);
  assert.equal(stock(result, '9004').status, 'stale'); // A fresh match cannot prove uniqueness against a stale sibling source.
  assert.equal(stock(result, '9002').status, 'available');
});

test('TEST/SYNTHETIC round2 regression: fresh fetch of wholly old contents cannot prove absence or uniqueness', t => {
  const absent = candidateFilingsFixture(t); absent.remove('9000');
  for (const rows of absent.sourceData.slice(0, 2)) for (const row of rows) row['出表日期'] = '1151030';
  let result = run(absent);
  assert.equal(stock(result, '9000').status, 'stale');
  assert.equal(stock(result, '9002').status, 'available');
  const unique = candidateFilingsFixture(t); unique.sourceData[1][0]['出表日期'] = '1151030';
  result = run(unique);
  assert.equal(stock(result, '9000').status, 'stale');
  // A locatable stale row in an otherwise current source remains isolated.
  const mixed = candidateFilingsFixture(t); mixed.sourceData[0][0]['出表日期'] = '1151030';
  result = run(mixed);
  assert.equal(stock(result, '9000').status, 'stale');
  assert.equal(stock(result, '9004').status, 'available');
});

test('TEST/SYNTHETIC review regression: availableAt includes approval, effectivity and candidate availability', t => {
  for (const change of [c => { c.research.approvedAt = '2026-11-17T11:00:00Z'; },
    c => { c.research.effectiveFrom = '2026-11-17T11:00:00Z'; },
    c => { c.validity.availableAt = '2026-11-17T11:00:00Z'; }]) {
    const f = candidateFilingsFixture(t); change(f.candidate('9000'));
    const row = stock(run(f), '9000');
    assert.equal(row.status, 'available'); assert.equal(row.availableAt, '2026-11-17T11:00:00Z');
  }
});

for (const [label, mutate, code] of [
  ['one whole source empty', (f, input) => { input.sources[1].rawRef = f.save('TEST-empty.json', []); }, 'G-DATA-03'],
  ['missing source', (f, input) => { input.sources.pop(); }, 'G-DATA-03'],
  ['duplicate source', (f, input) => { input.sources[2] = input.sources[0]; }, 'G-DATA-03'],
  ['wrong raw SHA', (f, input) => { input.sources[0].rawRef.sha256 = '0'.repeat(64); }, 'G-DATA-03'],
  ['raw bytes drift', (f, input) => { writeFileSync(join(f.root, input.sources[0].rawRef.path), '[]'); }, 'G-DATA-03'],
  ['unlocatable malformed row', (f, input) => { input.sources[0].rawRef = f.save('TEST-bad-row.json', [null]); }, 'G-DATA-03'],
  ['duplicate JSON keys', (f, input) => { input.sources[0].rawRef = f.save('TEST-duplicate.json', '[{"公司代號":"9000","公司代號":"9001"}]'); }, 'G-DATA-03'],
  ['future fetch time', (f, input) => { input.sources[0].fetchedAt = '2026-11-18T00:00:00Z'; }, 'G-DATA-01'],
  ['wrong observed date', (f, input) => { input.observedOn = '2026-11-18'; }, 'G-DATA-01'],
]) test(`TEST/SYNTHETIC whole-snapshot STOP: ${label}`, t => {
  const f = candidateFilingsFixture(t), input = f.input(); mutate(f, input);
  rejects(() => candidateFilingsFromSources(input), code);
});

test('TEST/SYNTHETIC consumer recomputes statuses and rejects rehashed false claims / unknown schema fields', t => {
  const f = candidateFilingsFixture(t), result = run(f), fake = structuredClone(result.snapshot);
  fake.candidates[0].dataDate = '2026-11-16';
  rejects(() => revalidateCandidateFilings(fake, { root: f.root }), 'ROTATION_FILINGS');
  rejects(() => validateCandidateFilings({ ...result.snapshot, unknown: true }), 'ROTATION_SCHEMA');
  rejects(() => validateCandidateFilings({ ...result.snapshot, version: 2 }), 'ROTATION_SCHEMA');
});

test('TEST/SYNTHETIC default off: absent policy reads no pool/raw/carry; JC-60 alone is not rotation permission', t => {
  const f = candidateFilingsFixture(t); unlinkSync(join(f.root, 'rotation-policy.json'));
  const before = readdirSync(f.root);
  const options = { root: f.root, asOf: cutoffAt, get sources() { throw Error('candidate raw read without authority'); },
    get carry() { throw Error('carry read without authority'); } };
  // Destructuring arguments must not force lazy sources before checking policy.
  assert.equal(readCandidateFilings(options), null);
  assert.deepEqual(readdirSync(f.root), before);
});

test('TEST/SYNTHETIC explicitly assumed rotation authority can read exact synthetic inputs only', t => {
  const f = candidateFilingsFixture(t), input = f.input();
  f.policy.poolRef = input.poolRef; f.assumeSigned();
  const result = readCandidateFilings({ ...input, asOf: cutoffAt, purpose: 'synthetic-test', verifyOwnerEvidence: () => true });
  assert.equal(result.snapshot.provenance, 'TEST/SYNTHETIC');
  assert.equal(stock(result, '9000').status, 'available');
  f.policy.approvedAt = '2026-11-17T13:00:00Z'; f.save('rotation-policy.json', f.policy);
  rejects(() => readCandidateFilings({ ...input, asOf: '2026-11-17T14:00:00Z', purpose: 'synthetic-test', verifyOwnerEvidence: () => true }), 'ROTATION_VALIDITY');
});

test('TEST/SYNTHETIC no-policy legacy zero/multiple filing rows retain G-DATA-03 STOP', t => {
  const f = candidateFilingsFixture(t);
  const judgment = { directions: [{ representative: { code: '9000', market: 'TWSE' }, valuation: { eps: { periodEnd: '2026-09-30' } } }] };
  const responses = () => f.sources().map((s, i) => ({ ...s, rawSha256: s.rawRef.sha256, data: f.sourceData[i] }));
  f.remove('9000');
  rejects(() => filingsFromResponses({ responses: responses(), judgment, observedOn }), 'G-DATA-03');
  const row = { '公司代號': '9000', '年度': '115', '季別': '3', '出表日期': '1151117' };
  f.sourceData[0].push(row, { ...row });
  rejects(() => filingsFromResponses({ responses: responses(), judgment, observedOn }), 'G-DATA-03');
});

test('TEST/SYNTHETIC pending/fake/runtime TEST rotation policies reject before candidate inputs', t => {
  const f = candidateFilingsFixture(t), options = { root: f.root, asOf: cutoffAt, purpose: 'synthetic-test', verifyOwnerEvidence: () => true };
  rejects(() => readCandidateFilings(options), 'ROTATION_AUTHORIZATION');
  f.assumeSigned();
  rejects(() => readCandidateFilings({ ...options, verifyOwnerEvidence: () => false }), 'ROTATION_AUTHORIZATION');
  rejects(() => readCandidateFilings({ ...options, purpose: 'runtime' }), 'ROTATION_AUTHORIZATION');
});

test('TEST/SYNTHETIC U2 new test file reruns U0 no-policy full / early / effective carry / STOP byte equivalence', async t => {
  await assertLegacyFilings(t);
});
