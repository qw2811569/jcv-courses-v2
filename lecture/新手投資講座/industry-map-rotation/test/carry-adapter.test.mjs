import test from 'node:test';
import assert from 'node:assert/strict';
import { unlinkSync, writeFileSync, readFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { candidateFilingsFromSources, readCandidateFilings, revalidateCandidateFilings } from '../rotation/candidate-filings.mjs';
import { candidateCarry, inspectLegacyCarryEvidence, filingObservationEligibility } from '../rotation/carry-adapter.mjs';
import { filingPolicyBindings } from '../../industry-map/pipeline/filing-carry-policy.mjs';
import { canonicalJson, sha256 } from '../../industry-map/lib/core-data.mjs';
import { assertLegacyFilings, syntheticCandidateCarryFixture, cutoffAt } from './candidate-filings-fixtures.mjs';

const run = f => candidateFilingsFromSources({ ...f.input(), carry: f.carry });
const row = result => result.snapshot.candidates.find(c => c.code === '9000');
const inspect = (f, result = run(f)) => {
  const c = row(result);
  return inspectLegacyCarryEvidence({ root: f.carry.root, judgment: f.carry.judgment,
    observedOn: result.snapshot.observedOn, cutoffAt: result.snapshot.cutoffAt,
    subject: { code: c.code, market: c.market, periodEnd: f.candidate(c.code).validity.periodEnd },
    status: c.status, researchValid: c.researchStatus === 'valid' });
};

test('TEST/SYNTHETIC Q7-B: valid JC-60 evidence alone cannot authorize rotation carry', async t => {
  const f = await syntheticCandidateCarryFixture(t), c = row(run(f));
  assert.equal(c.status, 'absent'); assert.equal(c.researchStatus, 'valid');
  assert.equal(c.carry, null); assert.equal(c.newWinnerEligible, false); assert.equal(c.streakEligible, false);
});

test('TEST/SYNTHETIC Q7-B: signed parent rotation policy plus valid JC-60 still lacks independent carry-binding', async t => {
  const f = await syntheticCandidateCarryFixture(t), input = f.input();
  f.assumeSigned();
  const parentPolicy = JSON.parse(readFileSync(join(f.root, 'rotation-policy.json')));
  parentPolicy.poolRef = input.poolRef; f.save('rotation-policy.json', parentPolicy);
  const result = readCandidateFilings({ ...input, carry: f.carry, asOf: cutoffAt, purpose: 'synthetic-test', verifyOwnerEvidence: () => true });
  assert.equal(row(result).carry, null);
  assert.equal(result.snapshot.candidates.filter(c => c.status === 'available').length, 39);
});

test('TEST/SYNTHETIC valid exact JC-60 evidence is diagnostic only; any pasted carry blocks observations and fails recomputation', async t => {
  const f = await syntheticCandidateCarryFixture(t), bindings = filingPolicyBindings(), result = run(f), c = row(result);
  const evidence = inspect(f, result);
  assert.equal(c.status, 'absent'); assert.equal(c.reasonCode, 'G-DATA-03'); assert.equal(c.message, '官方資料集未列');
  assert.equal(c.carry, null);
  assert.equal(evidence.label, '財報：上季（官方資料集未列新季）');
  assert.equal(evidence.filing.periodEnd, '2026-06-30');
  assert.equal(evidence.filing.carryForward.carryUntil, '2026-11-19');
  assert.equal(evidence.filing.carryForward.policySha256.length, 64);
  assert.equal(evidence.newWinnerEligible, false); assert.equal(evidence.streakEligible, false);
  assert.equal(c.newWinnerEligible, false); assert.equal(c.streakEligible, false);
  const fake = structuredClone(result.snapshot); row({ snapshot: fake }).carry = evidence;
  fake.ledgerObservation = filingObservationEligibility(fake.candidates);
  assert.deepEqual(fake.ledgerObservation, { eligible: false, reasonCode: 'ROTATION_CARRY_OBSERVATION_BLOCKED' });
  assert.throws(() => revalidateCandidateFilings(fake, { root: f.root }), e => e.code === 'ROTATION_FILINGS');
  assert.equal(result.snapshot.candidates.filter(c => c.status === 'available').length, 39);
  assert.equal(revalidateCandidateFilings(result.snapshot, { root: f.root }).bytes, result.bytes);
  assert.deepEqual(filingPolicyBindings(), bindings);
  console.log('JC-60 diagnostic positive PASS; rotation carry REJECTED without independent Q7-B binding; pasted carry blocks whole-snapshot observation');
});

test('TEST/SYNTHETIC Q7-B: disabled adapter does not inspect legacy context or accept enable callbacks', () => {
  assert.equal(candidateCarry(new Proxy({}, { get() { throw Error('legacy context must not be read'); } })), null);
  assert.equal(candidateCarry({ verifyCarryBinding: () => true }), null);
});

for (const [label, mutate] of [
  ['new judgment', f => { f.carry.judgment = { ...f.judgment, changed: 'TEST new judgment' }; }],
  ['new stock not in approved representatives', f => { f.policy.decision.representatives[0].code = '9002'; f.savePolicy(); }],
  ['wrong implementation SHA', f => { f.policy.implementationSha256 = '0'.repeat(64); f.savePolicy(); }],
  ['wrong judgment SHA', f => { f.policy.judgmentSha256 = '0'.repeat(64); f.savePolicy(); }],
  ['wrong prior receipt SHA', f => { f.policy.decision.prior.receiptSha256 = '0'.repeat(64); f.savePolicy(); }],
  ['expired policy', f => { f.policy.validUntil = '2026-11-16'; f.savePolicy(); }],
  ['not yet active policy', f => { f.policy.validFrom = '2026-11-18'; f.savePolicy(); }],
  ['approval after cutoff', f => { f.policy.decidedAt = '2026-11-17T23:00:00+08:00'; f.savePolicy(); }],
  ['missing original raw', f => { unlinkSync(join(f.root, 'raw', f.priorResponses[0].rawSha256 + '.json.gz')); }],
  ['unverifiable original raw', f => { writeFileSync(join(f.root, 'raw', f.priorResponses[0].rawSha256 + '.json.gz'), 'TEST corrupt'); }],
  ['wrong market in exact judgment', f => { f.carry.judgment = structuredClone(f.judgment); f.carry.judgment.directions[0].representative.market = 'TPEx'; }],
  ['stale reviewed prior-quarter research', f => { f.candidate('9000').validity.validUntil = '2026-11-16'; }],
  ['EPS older than carried quarter', f => { f.refreshResearch('9000', s => { s.valuation.eps.periodEnd = '2026-03-31'; }); }],
]) test(`TEST/SYNTHETIC carry refuses ${label} without stopping other stocks`, async t => {
  const f = await syntheticCandidateCarryFixture(t); mutate(f);
  const result = run(f), c = row(result);
  assert.equal(c.status, 'absent'); assert.equal(c.carry, null);
  assert.equal(inspect(f, result), null);
  assert.equal(c.newWinnerEligible, false); assert.equal(c.streakEligible, false);
  assert.equal(result.snapshot.candidates.find(c => c.code === '9002').status, 'available');
  console.log(`carry negative: ${label} REJECTED; other stock available`);
});

test('TEST/SYNTHETIC carry deadline expiry refuses a still date-valid policy', async t => {
  const f = await syntheticCandidateCarryFixture(t);
  const input = { ...f.input(), observedOn: '2026-11-20', cutoffAt: '2026-11-20T12:00:00Z', carry: f.carry };
  const result = candidateFilingsFromSources(input);
  assert.equal(row(result).carry, null); assert.equal(inspect(f, result), null);
});

test('TEST/SYNTHETIC review regression: stale missing-row sources cannot authorize carry', async t => {
  const f = await syntheticCandidateCarryFixture(t), input = { ...f.input(), carry: f.carry };
  assert.ok(inspect(f));
  for (const source of input.sources.filter(s => s.market === 'TWSE')) source.fetchedAt = '2026-10-30T12:00:00Z';
  const result = candidateFilingsFromSources(input), c = row(result);
  assert.equal(c.status, 'stale'); assert.equal(c.reasonCode, 'G-DATA-01'); assert.equal(c.carry, null);
  assert.equal(inspect(f, result), null);
  assert.equal(result.snapshot.candidates.find(s => s.code === '9002').status, 'available');
});

test('TEST/SYNTHETIC round2 regression: current fetch with wholly old output dates cannot authorize carry', async t => {
  const f = await syntheticCandidateCarryFixture(t);
  assert.ok(inspect(f));
  for (const rows of f.sourceData.slice(0, 2)) for (const r of rows) r['出表日期'] = '1151030';
  const result = run(f), c = row(result);
  assert.equal(c.status, 'stale'); assert.equal(c.carry, null); assert.equal(inspect(f, result), null);
  assert.equal(result.snapshot.candidates.find(s => s.code === '9002').status, 'available');
});

test('TEST/SYNTHETIC legacy diagnostic preserves decision time without granting rotation carry', async t => {
  const f = await syntheticCandidateCarryFixture(t);
  t.mock.method(Date, 'now', () => Date.parse(cutoffAt)); // Fixed TEST clock, not live authority.
  f.policy.decidedAt = '2026-11-17T19:00:00+08:00'; f.policy.validFrom = '2026-11-17'; f.savePolicy();
  const result = run(f), c = row(result), evidence = inspect(f, result);
  assert.ok(evidence); assert.equal(Date.parse(evidence.availableAt), Date.parse(f.policy.decidedAt));
  assert.equal(c.carry, null); assert.equal(c.availableAt, '2026-11-17T10:00:00Z');
});

test('TEST/SYNTHETIC existing/ambiguous/stale official row never uses carry to hide its status', async t => {
  for (const [expected, rows] of [
    ['stale', [{ '公司代號': '9000', '年度': '115', '季別': '3', '出表日期': '1151117' }]],
    ['ambiguous', Array.from({ length: 2 }, () => ({ '公司代號': '9000', '年度': '115', '季別': '3', '出表日期': '1151117' }))],
    ['stale', [{ '公司代號': '9000', '年度': '115', '季別': '2', '出表日期': '1151030' }]],
  ]) {
    const f = await syntheticCandidateCarryFixture(t); f.sourceData[0].push(...rows);
    const result = run(f), c = row(result);
    assert.equal(c.status, expected); assert.equal(c.carry, null); assert.equal(inspect(f, result), null);
  }
});

test('TEST/SYNTHETIC carry cannot slide back after active origin advances', async t => {
  const f = await syntheticCandidateCarryFixture(t), priorId = f.policy.decision.prior.releaseId;
  assert.ok(inspect(f));
  const activeId = '20261116-2000-abcdef70';
  const input = JSON.parse(readFileSync(join(f.root, `calculations/${priorId}/inputs.json`)));
  const manifest = JSON.parse(readFileSync(join(f.root, `manifests/${priorId}.json`)));
  input.releaseId = activeId; input.runDate = '2026-11-16';
  input.filings.stocks.find(s => s.code === '9000').periodEnd = '2026-09-30';
  manifest.releaseId = activeId; manifest.inputs.filingsSha256 = sha256(canonicalJson(input.filings));
  mkdirSync(join(f.root, `calculations/${activeId}`));
  f.save(`calculations/${activeId}/inputs.json`, input); f.save(`manifests/${activeId}.json`, manifest);
  unlinkSync(join(f.root, 'site/current')); symlinkSync(`releases/${activeId}`, join(f.root, 'site/current'));
  assert.equal(row(run(f)).carry, null); assert.equal(inspect(f), null);
});

test('TEST/SYNTHETIC consumer refuses pasted legacy carry; diagnostic reopens exact policy', async t => {
  const f = await syntheticCandidateCarryFixture(t), snapshot = run(f).snapshot;
  const evidence = inspect(f); assert.ok(evidence);
  const fake = structuredClone(snapshot); row({ snapshot: fake }).carry = evidence;
  fake.ledgerObservation = filingObservationEligibility(fake.candidates);
  assert.throws(() => revalidateCandidateFilings(fake, { root: f.root }), e => e.code === 'ROTATION_FILINGS');
  f.policy.implementationSha256 = '0'.repeat(64); f.savePolicy();
  assert.equal(inspect(f), null);
  assert.throws(() => revalidateCandidateFilings(fake, { root: f.root }), e => e.code === 'ROTATION_FILINGS');
});

test('TEST/SYNTHETIC JC-60 alone does not load U2 candidates without a signed rotation policy', async t => {
  const f = await syntheticCandidateCarryFixture(t); unlinkSync(join(f.root, 'rotation-policy.json'));
  assert.equal(readCandidateFilings({ root: f.root, asOf: cutoffAt, carry: f.carry }), null);
});

test('TEST/SYNTHETIC carry test file reruns U0 no-policy full / early / effective carry / STOP byte equivalence', async t => {
  await assertLegacyFilings(t);
});
