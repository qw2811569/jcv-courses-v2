import test from 'node:test';
import assert from 'node:assert/strict';
import { ingestFilings, filingsFromResponses } from './filings.mjs';
import { carryFixture } from '../test/filing-carry-fixtures.mjs';
import { stopDetail } from './stop-detail.mjs';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { carryDeadline } from './filing-carry-policy.mjs';
import { validateFilings, calculateDirections } from './assemble.mjs';
import { policyPath } from '../test/filing-carry-fixtures.mjs';
import { gzipSync } from 'node:zlib';

const originalFetch = globalThis.fetch;
let unexpectedNetwork = 0;
test.before(() => { globalThis.fetch = async () => { unexpectedNetwork++; throw Error('JC-60 forbids external transport'); }; });
test.after(() => { globalThis.fetch = originalFetch; assert.equal(unexpectedNetwork, 0); });

const missing = error => {
  const detail = stopDetail(error, { step: 'S3' });
  assert.equal(error.code, 'G-DATA-03'); assert.equal(detail.code, 'C11');
  assert.equal(detail.subcase, 'filing missing/ambiguous representative'); return true;
};
test('(a) JC-60 native 11/14 without policy retains C11 STOP; 10/30 bytes unchanged', async t => {
  const f = await carryFixture(t);
  assert.equal(f.accepted.sha256, '51e6b0006f94ac6975144654c09b9420ab1a478a0fd52717f9c23ee52dfa816b');
  const absent = f.judgment.directions.filter(d => !f.responses.some(r => r.data.some(row => String(row['公司代號'] ?? row.SecuritiesCompanyCode) === d.representative.code))).map(d => d.representative.code);
  assert.deepEqual(absent, ['6781', '2327', '2883']);
  await assert.rejects(ingestFilings({ ...f, observedOn: '2026-11-14' }), missing);
});
test('(b) JC-60 TEST/CANDIDATE assumed signed policy carries three prior-quarter originals with visible label', async t => {
  const f = await carryFixture(t); await f.savePolicy();
  const { snapshot } = await ingestFilings({ ...f, observedOn: '2026-11-14' });
  assert.equal(snapshot.stocks.length, 20);
  const carried = snapshot.stocks.filter(row => row.carryForward);
  assert.deepEqual(carried.map(row => row.code).sort(), ['2327', '2883', '6781']);
  for (const row of carried) {
    assert.equal(row.periodEnd, '2026-06-30');
    assert.equal(row.carryForward.label, '財報：上季（新季尚未公布）');
    assert.deepEqual(row.source, f.accepted.snapshot.stocks.find(old => old.code === row.code).source);
  }
  assert.equal(carried.find(row => row.code === '6781').carryForward.legalDeadline, '2026-11-16');
  assert.equal(carried.find(row => row.code === '6781').carryForward.carryUntil, '2026-11-19');
  assert.equal(carried.find(row => row.code === '2883').carryForward.legalDeadline, '2026-11-30');
  assert.equal(carried.find(row => row.code === '2883').carryForward.carryUntil, '2026-12-03');
  assert.equal(validateFilings(snapshot, f.judgment, '2026-11-13', f.root), undefined);
  // Status is additive; valuation and scores still use the exact approved judgment.
  const rubric = JSON.parse(await readFile(new URL('../research/rubric/' + f.judgment.rubricVersion + '.json', import.meta.url)));
  const before = calculateDirections({ judgment: f.judgment, rubric, market: f.f.baseline, filings: f.accepted.snapshot, evaluationDate: '2026-11-13' });
  const after = calculateDirections({ judgment: f.judgment, rubric, market: f.f.baseline, filings: snapshot, evaluationDate: '2026-11-13' });
  for (const row of after.filter(row => row.filingStatus)) {
    const old = before.find(old => old.directionId === row.directionId);
    assert.deepEqual(row.valuation, old.valuation); assert.deepEqual(row.scores, old.scores);
  }
  assert.equal(filingsFromResponses({ judgment: f.judgment, responses: f.f.responses(f.f.manifest.acceptedFilings), observedOn: '2026-10-30' }).sha256, f.accepted.sha256);
});

test('(c) JC-60 last grace day passes, following day retains C11 STOP', async t => {
  const f = await carryFixture(t); await f.savePolicy();
  const { snapshot } = await ingestFilings({ ...f, observedOn: '2026-11-19' });
  assert.equal(snapshot.stocks.filter(row => row.carryForward).length, 3);
  await assert.rejects(ingestFilings({ ...f, observedOn: '2026-11-20' }), missing);
});
test('JC-60 administrative holiday, weekend rollover, calendar gaps and annual exclusion', async t => {
  const f = await carryFixture(t), decision = f.policy.decision;
  assert.equal(carryDeadline(decision, 'financial-holding').carryUntil, '2026-12-03');
  const holiday = structuredClone(decision); holiday.calendar.holidays = ['2026-11-16'];
  assert.equal(carryDeadline(holiday, 'general').legalDeadline, '2026-11-17');
  assert.equal(carryDeadline(decision, 'first-listed').legalDeadline, '2026-11-16');
  const noGrace = structuredClone(decision); noGrace.graceDays = 0;
  assert.equal(carryDeadline(noGrace, 'general').carryUntil, '2026-11-16');
  assert.throws(() => carryDeadline({ ...decision, targetPeriodEnd: '2026-12-31' }, 'general'), /unsupported/);
  assert.throws(() => carryDeadline({ ...decision, calendar: { ...decision.calendar, through: '2026-11-15' } }, 'general'), /coverage/);
  assert.throws(() => carryDeadline(decision, 'unknown'), /unknown/);
});

for (const mode of ['ambiguous', 'empty source', 'missing source', 'bad period', 'bad date', 'stale source', 'fetch failure']) {
  test('(d) JC-60 signed candidate still STOP for ' + mode, async t => {
    const f = await carryFixture(t); await f.savePolicy();
    const representative = f.responses[0].data.find(row => String(row['公司代號']) === '2330');
    if (mode === 'ambiguous') f.responses[0].data.push(structuredClone(representative));
    if (mode === 'empty source') f.responses[0].data = [];
    if (mode === 'missing source') f.responses.splice(0, 1);
    if (mode === 'bad period') representative['季別'] = '?';
    if (mode === 'bad date') representative['出表日期'] = 'bad';
    if (mode === 'stale source') representative['出表日期'] = '1151030';
    const fetchImpl = mode === 'fetch failure' ? async () => { throw Error('offline transport failure'); } : f.fetchImpl;
    await assert.rejects(ingestFilings({ ...f, observedOn: '2026-11-14', fetchImpl }), error => {
      assert.match(error.code, /^G-(DATA-0[13]|CAL-01)$/); return true;
    });
  });
}

for (const mode of ['missing raw', 'corrupt raw', 'raw SHA', 'missing index', 'missing receipt', 'receipt SHA', 'input SHA', 'manifest SHA']) {
  test('(e) JC-60 prior admission unavailable or SHA mismatch STOP: ' + mode, async t => {
    const f = await carryFixture(t); await f.savePolicy();
    const source = f.f.manifest.acceptedFilings[0];
    const raw = join(f.root, 'raw', source.rawSha256 + '.json.gz');
    if (mode === 'missing raw') await rm(raw);
    if (mode === 'corrupt raw') await writeFile(raw, 'corrupt TEST/CANDIDATE copy');
    if (mode === 'raw SHA') await writeFile(raw, gzipSync('{}'));
    if (mode === 'missing index') await rm(join(f.root, 'indices'), { recursive: true });
    if (mode === 'missing receipt') await rm(join(f.root, f.policy.decision.prior.receiptPath));
    if (mode === 'receipt SHA') await writeFile(join(f.root, f.policy.decision.prior.receiptPath), '{}');
    if (mode === 'input SHA') await writeFile(join(f.root, 'calculations', f.input.releaseId, 'inputs.json'), '{}');
    if (mode === 'manifest SHA') await writeFile(join(f.root, 'manifests', f.input.releaseId + '.json'), '{}');
    await assert.rejects(ingestFilings({ ...f, observedOn: '2026-11-14' }), missing);
  });
}

for (const mode of ['unsigned', 'expired', 'future decision', 'proposal SHA', 'implementation SHA', 'judgment SHA', 'decision SHA', 'TEST wrapper']) {
  test('(a) JC-60 inactive policy retains exact missing reason: ' + mode, async t => {
    const f = await carryFixture(t);
    if (mode === 'unsigned') f.policy.status = 'candidate';
    if (mode === 'expired') f.policy.validUntil = '2026-11-13';
    if (mode === 'future decision') f.policy.decidedAt = '2026-11-15T00:00:00+08:00';
    for (const [label, key] of [['proposal SHA','proposalSha256'], ['implementation SHA','implementationSha256'], ['judgment SHA','judgmentSha256']]) {
      if (mode === label) f.policy[key] = '0'.repeat(64);
    }
    await f.savePolicy();
    if (mode === 'decision SHA') { f.policy.decision.graceDays = 7; await writeFile(policyPath(f.root), canonicalJson(f.policy)); }
    if (mode === 'TEST wrapper') await writeFile(policyPath(f.root), await readFile(new URL('../test/fixtures/filing-season-carry-forward/TEST-CANDIDATE.json', import.meta.url)));
    await assert.rejects(ingestFilings({ ...f, observedOn: '2026-11-14' }), missing);
    // An inactive policy must not even change an otherwise complete snapshot.
    assert.equal(filingsFromResponses({ root: f.root, judgment: f.judgment, responses: f.f.responses(f.f.manifest.acceptedFilings), observedOn: '2026-10-30' }).sha256, f.accepted.sha256);
  });
}

test('JC-60 consumer rejects tampered carry metadata or removed policy', async t => {
  const f = await carryFixture(t); await f.savePolicy();
  const { snapshot } = await ingestFilings({ ...f, observedOn: '2026-11-14' });
  const changed = structuredClone(snapshot);
  changed.stocks.find(row => row.carryForward).carryForward.carryUntil = '2026-12-31';
  assert.throws(() => validateFilings(changed, f.judgment, '2026-11-13', f.root), /G-DATA-03/);
  await rm(policyPath(f.root));
  assert.throws(() => validateFilings(snapshot, f.judgment, '2026-11-13', f.root), /G-DATA-03/);
});

test('JC-60 shorter policy validity caps the visible carry deadline', async t => {
  const f = await carryFixture(t); f.policy.validUntil = '2026-11-15'; await f.savePolicy();
  const { snapshot } = await ingestFilings({ ...f, observedOn: '2026-11-14' });
  assert.ok(snapshot.stocks.filter(row => row.carryForward).every(row => row.carryForward.carryUntil === '2026-11-15'));
  await assert.rejects(ingestFilings({ ...f, observedOn: '2026-11-16' }), missing);
});

test('JC-60 newly present quarter uses original EPS gate and removes that stock carry label', async t => {
  const f = await carryFixture(t); await f.savePolicy();
  const row = structuredClone(f.f.responses(f.f.manifest.acceptedFilings)[0].data.find(row => String(row['公司代號']) === '6781'));
  row['季別'] = '3'; row['出表日期'] = '1151114'; f.responses[0].data.push(row);
  const { snapshot } = await ingestFilings({ ...f, observedOn: '2026-11-14' });
  const restored = snapshot.stocks.find(row => row.code === '6781');
  assert.equal(restored.periodEnd, '2026-09-30'); assert.equal(restored.epsWindowStale, true);
  assert.equal(restored.carryForward, undefined);
  assert.equal(snapshot.stocks.filter(row => row.carryForward).length, 2);
});

test('JC-60 newer adopted quarter prevents fallback; same-day repeated carry does not roll expiry', async t => {
  const f = await carryFixture(t); await f.savePolicy();
  const { snapshot } = await ingestFilings({ ...f, observedOn: '2026-11-14' });
  const repeated = { ...f.input, runDate: '2026-11-14', filings: snapshot };
  const path = join(f.root, 'calculations', f.input.releaseId, 'inputs.json');
  // Test-only active version, separate from the signed origin release.
  const id = '20261114-1510-abcdef12'; repeated.releaseId = id;
  const { mkdir, symlink } = await import('node:fs/promises');
  await mkdir(join(f.root, 'calculations', id), { recursive: true });
  await writeFile(join(f.root, 'calculations', id, 'inputs.json'), canonicalJson(repeated));
  const manifest = { ...f.manifest, releaseId: id, inputs: { filingsSha256: sha256(canonicalJson(snapshot)) } };
  await writeFile(join(f.root, 'manifests', id + '.json'), canonicalJson(manifest));
  await rm(join(f.root, 'site/current')); await symlink('releases/' + id, join(f.root, 'site/current'));
  const retried = await ingestFilings({ ...f, observedOn: '2026-11-14' });
  assert.deepEqual(retried.snapshot, snapshot);
  repeated.filings.stocks.find(row => row.code === '6781').periodEnd = '2026-09-30';
  manifest.inputs.filingsSha256 = sha256(canonicalJson(repeated.filings));
  await writeFile(join(f.root, 'calculations', id, 'inputs.json'), canonicalJson(repeated));
  await writeFile(join(f.root, 'manifests', id + '.json'), canonicalJson(manifest));
  assert.ok((await readFile(path)).length);
  await assert.rejects(ingestFilings({ ...f, observedOn: '2026-11-14' }), missing);
});
