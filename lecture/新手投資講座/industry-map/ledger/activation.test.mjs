import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { ledgerFixture } from './fixtures.mjs';
import { defaultConfig } from './rules.mjs';
import { captureAdoption } from './registration.mjs';
import { runLedgerDaily } from './daily.mjs';
import { readRecords, appendRecord } from './store.mjs';
import { rankingAccuracy } from './ranking.mjs';

const prospective = { date: '2026-11-16', approvalDate: '2026-11-14' };
async function fixture(t, options = {}) {
  const f = await ledgerFixture({ ...prospective, ...options }); t.after(f.clean); return f;
}
const aPredictions = async root => (await readRecords(root, 'prediction')).filter(row => row.value.family === 'A');
const assertNeutral = output => assert.doesNotMatch(JSON.stringify(output), /勝率|買點|賣點|買賣訊號/);
const enabledConfig = () => ({ ...defaultConfig(), enableA: true });

test('JC-45 default on: new adopted bundles register A with the pinned approved contract', async t => {
  const config = defaultConfig(); assert.equal(config.enableA, true);
  const f = await fixture(t); const report = await runLedgerDaily(f);
  const predictions = await aPredictions(f.ledgerRoot); assert.equal(predictions.length, 20);
  const measurements = await readRecords(f.ledgerRoot, 'measurement');
  for (const { value: p } of predictions) {
    assert.equal(p.backfill, 'none'); assert.equal(p.window.baselineDate, '2026-11-17');
    const original = measurements.find(row => row.value.sha256 === p.measurementApprovalSha256)?.value;
    assert.ok(original); assert.equal(sha256(original.bytes), p.measurementApprovalSha256);
    const source = JSON.parse(original.bytes).source;
    assert.equal(source.path, 'research/docs/harness-evolution/v2-final-design.md');
    assert.equal(source.commit, '432ab0319febbb7e694d94996896b7dd66113ca7');
    assert.equal(source.ownerApprovedOn, '2026-11-14');
  }
  assert.equal(report.accuracy.status, '尚無樣本'); assert.equal(report.conclusion, '尚無樣本');
  assertNeutral(report); t.diagnostic(JSON.stringify({ newPredictions: predictions.length, accuracy: report.accuracy, externalCalls: report.externalCalls }));
});

test('JC-45 old approval first seen after activation is excluded from formal A', async t => {
  const f = await fixture(t, { approvalDate: '2026-10-09', config: enabledConfig() });
  await runLedgerDaily({ ...f, config: enabledConfig() }); assert.equal((await aPredictions(f.ledgerRoot)).length, 0);
});

test('JC-45 disabled, missing or altered measurement approval cannot register A', async t => {
  for (const config of [{ ...defaultConfig(), enableA: false }, { enableA: true }, { ...defaultConfig(), aApprovalBytes: '{}' }]) {
    const f = await fixture(t, { config });
    const report = await runLedgerDaily({ ...f, config });
    assert.equal((await aPredictions(f.ledgerRoot)).length, 0);
    assert.ok(report.diagnostics.registered > 0); assertNeutral(report);
  }
});

test('JC-45 adoption while disabled stays excluded after enabling and daily reruns', async t => {
  const f = await fixture(t, { config: { ...defaultConfig(), enableA: false } });
  await runLedgerDaily({ ...f, config: { ...defaultConfig(), enableA: false } });
  for (const now of [f.now, '2026-11-17T00:05:00+08:00']) {
    await captureAdoption({ ...f, now, repositoryRoot: f.input.root });
    const report = await runLedgerDaily({ ...f, now, config: enabledConfig() }); assertNeutral(report);
    assert.equal((await aPredictions(f.ledgerRoot)).length, 0);
  }
});

test('JC-45 legacy adoption and pre-activation pending retry never become formal A', async t => {
  const f = await fixture(t);
  const adoption = structuredClone((await readRecords(f.ledgerRoot, 'adoption'))[0].value);
  delete adoption.aMeasurementApprovalSha256;
  const ledgerRoot = join(f.root, 'legacy-ledger');
  await appendRecord(ledgerRoot, 'adoption', adoption);
  const legacyReport = await runLedgerDaily({ ...f, ledgerRoot, config: enabledConfig() });
  assert.equal((await aPredictions(ledgerRoot)).length, 0);
  assert.ok(legacyReport.issues.some(row => row.code === 'a_registration_unknown'));
  assert.equal(legacyReport.reportStatus, 'interrupted');
  const pendingRoot = join(f.root, 'pending-ledger');
  const dir = join(f.root, 'runs/ledger-adoptions'); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'd'.repeat(64) + '.json'), canonicalJson({ input: f.input, repositoryRoot: f.input.root, now: '2026-11-13T23:59:59+08:00' }));
  const report = await runLedgerDaily({ ...f, ledgerRoot: pendingRoot, config: enabledConfig() });
  assert.equal((await aPredictions(pendingRoot)).length, 0); assertNeutral(report);
  assert.ok(report.issues.some(row => row.code === 'a_registration_unknown'));
  const unknownSwitchRoot = join(f.root, 'unknown-switch-ledger');
  await writeFile(join(dir, 'd'.repeat(64) + '.json'), canonicalJson({ input: f.input, repositoryRoot: f.input.root, now: f.now }));
  await runLedgerDaily({ ...f, ledgerRoot: unknownSwitchRoot, config: enabledConfig() });
  assert.equal((await aPredictions(unknownSwitchRoot)).length, 0);
});

test('JC-45 new enabled adoption survives writer failure and recovers its original A eligibility', async t => {
  const f = await fixture(t); const ledgerRoot = join(f.root, 'recover-enabled');
  await mkdir(join(ledgerRoot, '.writer'), { recursive: true });
  await assert.rejects(captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root }), /EEXIST/);
  const intent = (await readRecords(ledgerRoot, 'adoption-intent'))[0].value;
  assert.equal(intent.aMeasurementApprovalSha256, defaultConfig().aApprovalSha256);
  const dir = join(f.root, 'runs/ledger-adoptions'); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, intent.outboxKey + '.json'), canonicalJson({ input: f.input, repositoryRoot: f.input.root, now: f.now }));
  await rmdir(join(ledgerRoot, '.writer'));
  await captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root });
  const report = await runLedgerDaily({ ...f, ledgerRoot });
  assert.equal((await aPredictions(ledgerRoot)).length, 20);
  assert.equal(report.reportStatus, 'complete');
  assert.equal(report.issues.some(row => row.code === 'a_registration_unknown'), false);
  const before = await aPredictions(ledgerRoot); await runLedgerDaily({ ...f, ledgerRoot });
  assert.deepEqual(await aPredictions(ledgerRoot), before); assertNeutral(report);
});

test('JC-45 normal capture cannot promote an existing unknown pending before daily recovery', async t => {
  for (const renamed of [false, true]) {
    const f = await fixture(t); const ledgerRoot = join(f.root, 'normal-after-legacy');
    const prior = (await readRecords(f.ledgerRoot, 'adoption-intent'))[0].value;
    const dir = join(f.root, 'runs/ledger-adoptions'); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, (renamed ? 'e'.repeat(64) : prior.outboxKey) + '.json'), canonicalJson({
      input: f.input, repositoryRoot: f.input.root, now: '2026-11-16T12:00:00+08:00'
    }));
    // Same normal entry and explicit runtime root used by the pipeline, with a custom ledger root.
    await captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root });
    const report = await runLedgerDaily({ ...f, ledgerRoot });
    assert.equal((await aPredictions(ledgerRoot)).length, 0);
    assert.ok(report.issues.some(row => row.code === 'a_registration_unknown'));
    assert.equal(report.reportStatus, 'interrupted');
    const adoption = (await readRecords(ledgerRoot, 'adoption'))[0].value;
    assert.equal(adoption.aMeasurementApprovalSha256, null); assert.equal(adoption.aEligibilityUnknown, true);
    await captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root, now: '2026-11-17T00:05:00+08:00' });
    await runLedgerDaily({ ...f, ledgerRoot, now: '2026-11-17T00:05:00+08:00' });
    assert.equal((await aPredictions(ledgerRoot)).length, 0); assertNeutral(report);
  }
});

test('JC-45 failed disabled adoption cannot be upgraded by a later enabled retry', async t => {
  const f = await fixture(t); const ledgerRoot = join(f.root, 'recover-disabled');
  await mkdir(join(ledgerRoot, '.writer'), { recursive: true });
  const before = new Date(Date.parse(f.now) - 1000).toISOString();
  await assert.rejects(captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root, now: before, config: { ...defaultConfig(), enableA: false } }), /EEXIST/);
  await assert.rejects(captureAdoption({ ...f, ledgerRoot, repositoryRoot: f.input.root }), /EEXIST/);
  await rmdir(join(ledgerRoot, '.writer'));
  const report = await runLedgerDaily({ ...f, ledgerRoot });
  assert.equal((await aPredictions(ledgerRoot)).length, 0);
  const adoption = (await readRecords(ledgerRoot, 'adoption'))[0].value;
  assert.equal(adoption.aMeasurementApprovalSha256, null); assert.equal(adoption.adoptedAt, before);
  assert.equal(adoption.aEligibilityUnknown, false); assertNeutral(report);
});

test('JC-45 stored historical shadows are visibly labelled and excluded from accuracy', async t => {
  const f = await fixture(t); await runLedgerDaily(f);
  const p = (await aPredictions(f.ledgerRoot))[0].value;
  await appendRecord(f.ledgerRoot, 'prediction', { ...p, id: sha256('historical shadow'), backfill: 'historical-shadow', evaluationRole: 'historical-shadow' });
  const report = await runLedgerDaily(f);
  assert.deepEqual(report.historicalShadow, { status: '影子，不計入準確度', rows: 1 });
  assert.equal(report.accuracy.n, 0); assertNeutral(report);
});

test('JC-45 accuracy uses neutral text at n=0, 1, 9, 10 and excludes historical shadows', () => {
  const predictions = Array.from({ length: 10 }, (_, i) => ({ family: 'A', backfill: 'none', id: String(i),
    subject: { directionId: 1 }, evaluationRole: 'primary', registeredAt: `${2027 + i}-01-01T12:00:00+08:00`,
    window: { baselineDate: `${2027 + i}-01-02`, targetDate: `${2027 + i}-02-02` }, clusterKey: String(i) }));
  const results = predictions.map(p => ({ predictionId: p.id, result: 'hit' }));
  for (const n of [0, 1, 9, 10]) {
    const result = rankingAccuracy(predictions.slice(0, n), results, defaultConfig());
    assert.equal(result.n, n); assert.equal(result.status, n === 0 ? '尚無樣本' : n < 10 ? '樣本不足，不下結論' : '描述性對照');
    if (n < 10) assert.equal(result.value, null);
    assertNeutral(result);
  }
  const shadows = predictions.map(p => ({ ...p, backfill: 'historical-shadow', evaluationRole: 'historical-shadow' }));
  assert.equal(rankingAccuracy(shadows, results, defaultConfig()).n, 0);
});
