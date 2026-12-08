import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, cp, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ledgerFixture, assertLegacyEngine, purpose, fakeGithub } from './rotation-ledger-fixtures.mjs';
import { runRotationLedger } from '../rotation/ledger-adapter.mjs';
import { canonicalJson, canonicalSha256, sha256, eligiblePublication, validateLedgerEvent, checkLedgerFile, checkLedgerChains } from '../rotation/ledger-contracts.mjs';
import { readLedgerRows, exportLedger, directory, validateArchive, ledgerInventory } from '../rotation/ledger-files.mjs';
import { projectRotationLedger, buildRotationProjection } from '../rotation/ledger-projection.mjs';
import { intakeBatch } from '../../../../scripts/imap/rotation-ledger-export-intake.mjs';
import { readback, verifyReadback } from '../../../../scripts/imap/rotation-ledger-export-readback.mjs';
import { readTree } from '../../../../scripts/imap/ledger-export-common.mjs';
import { readRecords } from '../../industry-map/ledger/store.mjs';
import { reconcilePrediction } from '../../industry-map/ledger/daily.mjs';
import { makeRule } from '../../industry-map/ledger/rules.mjs';
import { rankingAccuracy, rankingParameters } from '../../industry-map/ledger/ranking.mjs';
import { validateEvent } from '../../industry-map/ledger/intake-contracts.mjs';
import { canonicalJson as legacyJson } from '../../industry-map/lib/core-data.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { createTestPublicationRoot, publish } from '../rotation/publish.mjs';
import { carryBindingFixture } from './carry-binding-fixtures.mjs';

test('U7 disabled: no policy reads nothing, no writes; U0 full/early/carry/STOP BYTE_EQUAL and A/F/G SHA identical', async t => {
  assert.deepEqual(await runRotationLedger({ policy: null, get publicationRoot() { throw Error('read'); } }), { status: 'disabled', events: 0 });
  await assertLegacyEngine(t);
  console.log('A/F/G rules', JSON.stringify(Object.fromEntries(['A', 'F', 'G'].map(f => [f, makeRule(f, {}).sha256]))));
});

test('U7 successful full adoption registers v1; retry preserves prediction bytes/window/rule and event count', async t => {
  const f = await ledgerFixture(t), day = await f.commit('2026-11-16'), run = await day.run();
  const first = await ledgerInventory(run.ledgerRoot), rows = await readLedgerRows(run.ledgerRoot);
  assert.ok(rows.some(r => r.kind === 'rotation-link'));
  const p = rows.find(r => r.kind === 'prediction' && r.value.family === 'A' && r.value.subject.code === '9000').value;
  assert.equal(p.window.baselineDate, '2026-11-17'); assert.equal(p.window.targetDate, '2026-12-15');
  assert.equal(p.backfill, 'none');
  assert.throws(() => validateEvent('prediction', { ...p, rotationVersion: 1 }), /schema_invalid/);
  assert.throws(() => validateEvent('rotation-link', rows.find(r => r.kind === 'rotation-link').value), /unknown_kind/);
  await day.run('2026-11-16T12:10:00Z'); const after = await ledgerInventory(run.ledgerRoot);
  assert.deepEqual(after, first);
  const projection = await projectRotationLedger({ ledgerRoot: run.ledgerRoot, asOfDate: '2026-11-16', generatedAt: '2026-11-16T12:11:00Z' });
  assert.equal(projection.ok, true); assert.ok(projection.projection.groups.some(g => g.mode === 'automatic'));
  assert.doesNotMatch(canonicalJson(projection), /internalRef|headlineTemplate|base64|judgmentBytes|TEST author/);
});

test('U7 A→B: A settles on original code/baseline/target raw; B remains prospective; F/G identity_change pending then undetermined', async t => {
  const f = await ledgerFixture(t), first = await f.commit('2026-11-16');
  const run = await first.run(), legacy = join(run.ledgerRoot, 'legacy');
  const original = (await readRecords(legacy, 'snapshot'))[0].value;
  const predictions = await readRecords(legacy, 'prediction');
  const frozen = predictions.find(r => r.value.family === 'A' && r.value.subject.code === '9000');
  await (await f.commit('2026-11-17')).run();
  await (await f.commit('2026-11-23', { overrides: [f.override('2026-11-23')] })).run();
  const afterRotation = await readRecords(legacy, 'prediction');
  const b = afterRotation.find(r => r.value.family === 'A' && r.value.subject.code === '9001').value;
  assert.equal(b.window.baselineDate, '2026-11-24'); assert.equal(b.window.targetDate, '2026-12-22');
  assert.equal(afterRotation.find(r => r.hash === frozen.hash).value.rule.sha256, frozen.value.rule.sha256);
  const switched = (await readRecords(legacy, 'snapshot')).find(r => r.value.input.evaluationDate === '2026-11-23').value;
  for (const family of ['F', 'G']) {
    const p = predictions.find(r => r.value.family === family && r.value.subject.code === '9000').value;
    const pending = await reconcilePrediction({ prediction: p, original, snapshot: switched, asOfDate: '2026-11-23', now: '2026-11-23T12:00:00Z', receipt: switched.receipt });
    assert.equal(pending.phase, 'pending'); assert.ok(pending.reasonCodes.includes('identity_change'));
    const final = await reconcilePrediction({ prediction: p, original, snapshot: switched, asOfDate: '2026-11-23', now: '2026-11-23T16:00:00Z', receipt: switched.receipt });
    assert.equal(final.result, 'undetermined'); assert.ok(final.reasonCodes.includes('identity_change'));
  }
  const end = await f.commit(frozen.value.window.targetDate); await end.run();
  const finals = (await readRecords(legacy, 'reconciliation')).map(r => r.value).filter(r => r.predictionId === frozen.value.id && r.result);
  assert.equal(finals.at(-1).result, 'miss'); // Original A raw stayed flat after it ceased to be representative.
  assert.equal(finals.at(-1).observations[0].dataDate, '2026-12-15');
  assert.equal(finals.at(-1).observations[1].dataDate, '2026-11-17');
  const kept = (await readRecords(legacy, 'prediction')).find(r => r.hash === frozen.hash);
  assert.equal(canonicalJson(kept.value), canonicalJson(frozen.value));
  const target = (await readRecords(legacy, 'snapshot')).find(r => r.value.input.evaluationDate === '2026-12-15').value;
  for (const [label, mutate] of [['missing', s => { s.input.market.stocks = s.input.market.stocks.filter(s => s.code !== '9000'); }],
    ['market-change', s => { s.input.market.stocks.find(s => s.code === '9000').market = 'TPEx'; }]]) {
    const bad = structuredClone(target); mutate(bad);
    const pending = await reconcilePrediction({ prediction: frozen.value, original, snapshot: bad,
      baseline: original, asOfDate: '2026-12-15', now: '2026-12-15T12:00:00Z', receipt: bad.receipt });
    assert.equal(pending.result, null, label); assert.ok(pending.reasonCodes.includes('identity_change'));
    const final = await reconcilePrediction({ prediction: frozen.value, original, snapshot: bad,
      baseline: original, asOfDate: '2026-12-16', now: frozen.value.window.settleBy, receipt: bad.receipt });
    assert.equal(final.result, 'undetermined');
  }
  console.log('A original code=9000 baseline=2026-11-17 target=2026-12-15 miss; B baseline=2026-11-24 target=2026-12-22; F/G identity_change retained');
});

test('U7 selection-only, partial/fake full, carry, pin-invalid and expired/production policy refuse all events', async t => {
  const f = await ledgerFixture(t), selection = f.publication();
  await assert.rejects(() => runRotationLedger({ policy: f.policy, purpose, publicationRoot: selection.root,
    admissionRequest: selection.admissionRequest, now: '2026-11-16T12:05:00Z' }), /ADOPTION/);
  const day = await f.commit('2026-11-16'), current = day.current;
  for (const mutate of [c => { delete c.artifacts['adoption-receipt']; }, c => { c.artifacts.assembled.scope = 'rotation-partial'; },
    c => { c.artifacts.assembled.directions[0].availability = 'pending'; },
    c => { c.artifacts.assembled.directions[0].carry = {}; },
    c => { c.artifacts.selection.directions[0].pin.status = 'invalid'; },
    c => { c.artifacts['calculation-filings'].stocks[0].carryForward = {}; }]) {
    const bad = structuredClone(current); mutate(bad); assert.throws(() => eligiblePublication(bad));
  }
  await assert.rejects(() => runRotationLedger({ policy: f.policy, purpose: 'runtime' }), /CLOSED/);
  await assert.rejects(() => day.run('2026-11-17T12:05:00Z'), /TIME/);
  await assert.rejects(() => day.run('2026-11-16T17:00:00Z'), /TIME/); // Taipei is already Nov 17.
  const expired = memoryReceipt({ ...f.policy.value, validUntil: '2026-11-15' }, 'policy');
  await assert.rejects(() => runRotationLedger({ policy: expired, purpose, publicationRoot: day.request.root,
    admissionRequest: { ...day.request.admissionRequest, policy: expired,
      engineOptions: { ...day.request.admissionRequest.engineOptions, policy: expired } }, now: '2026-11-16T12:05:00Z' }));
  const partial = await ledgerFixture(t, { absent: ['9000'] }), p = await partial.commit('2026-11-16');
  await assert.rejects(() => p.run(), /INCOMPLETE/);
  await assert.rejects(() => readTree(join(p.request.root, 'rotation-ledger')), /ENOENT/);
});

test('U7 export→intake→download hash readback; private projection; flat/events dedup; reject unknown/orphan/corrupt/missing files', async t => {
  const f = await ledgerFixture(t), day = await f.commit('2026-11-16'), run = await day.run();
  const temp = await mkdtemp(join(tmpdir(), 'imap-U7-TEST-export-')); t.after(() => rm(temp, { recursive: true, force: true }));
  const batchDir = join(temp, 'batch-20261116T201000+0800-12345678'), dest = join(temp, 'received');
  const prediction = (await readRecords(join(run.ledgerRoot, 'legacy'), 'prediction'))[0];
  const duplicate = join(run.ledgerRoot, 'legacy/events/prediction'); await mkdir(duplicate, { recursive: true });
  await cp(join(run.ledgerRoot, 'legacy/prediction', prediction.hash + '.json'), join(duplicate, prediction.hash + '.json'));
  assert.equal((await readRecords(join(run.ledgerRoot, 'legacy'), 'prediction')).filter(r => r.hash === prediction.hash).length, 1);
  const exported = await exportLedger({ ledgerRoot: run.ledgerRoot, batchDir, date: '2026-11-16' });
  const received = await intakeBatch({ batchDir, dest }); assert.equal(received.status, 'received');
  assert.equal((await intakeBatch({ batchDir, dest })).status, 'already_received');
  const files = (await readTree(dest)).files;
  const result = await readback({ repo: 'TEST/SYNTHETIC', commit: 'a'.repeat(40), dest, output: join(temp, 'readback.json'), request: fakeGithub(files, directory) });
  assert.equal(result.status, 'passed'); assert.equal(result.transport, 'mock-github-api'); assert.equal(result.backupSuccessful, false);
  assert.equal(result.eventCount, exported.eventCount);
  for (const row of result.files) console.log('READBACK', row.path, row.sha256, row.bytes);
  const projection = await projectRotationLedger({ ledgerRoot: dest, asOfDate: '2026-11-16', generatedAt: '2026-11-16T12:11:00Z' });
  assert.equal(projection.ok, true);
  const missing = new Map(files); missing.delete([...files.keys()][0]); assert.throws(() => verifyReadback(missing, files));
  const corrupt = new Map(files); corrupt.set([...files.keys()][0], Buffer.from('{}')); assert.throws(() => validateArchive(corrupt));
  assert.throws(() => checkLedgerFile('unknown/' + 'a'.repeat(64) + '.json', Buffer.from('{}')));
  const rows = await readLedgerRows(dest), orphan = rows.filter(r => r.kind !== 'prediction');
  assert.equal(buildRotationProjection({ rows: orphan, asOfDate: '2026-11-16', generatedAt: '2026-11-16T12:11:00Z' }).ok, false);
  const link = structuredClone(rows.find(r => r.kind === 'rotation-link').value); link.extra = true;
  assert.throws(() => validateLedgerEvent('rotation-link', link));
  const wrongMode = structuredClone(rows.find(r => r.kind === 'rotation-link')); wrongMode.value.mode = 'pin';
  wrongMode.sha256 = canonicalSha256(wrongMode.value);
  assert.throws(() => checkLedgerChains([...rows.filter(r => r.kind !== 'rotation-link'), wrongMode]), /LINK/);
  const badRaw = structuredClone(rows.find(r => r.kind === 'rotation-snapshot').value);
  badRaw.rawFiles[0].base64 = Buffer.from('TEST-CORRUPT').toString('base64');
  assert.throws(() => validateLedgerEvent('rotation-snapshot', badRaw), /RAW/);
  const legacyBatch = join(temp, 'batch-20261116T201100+0800-87654321'), legacyDest = join(temp, 'legacy-received');
  const raw = Buffer.from(legacyJson(prediction.value)), path = 'prediction/' + prediction.hash + '.json';
  const manifestRaw = Buffer.from(legacyJson({ schema: 'imap.ledger-export/v1', date: '2026-11-16', files: [{ path, sha256: prediction.hash, bytes: raw.length }] }));
  await mkdir(join(legacyBatch, 'events/prediction'), { recursive: true });
  await writeFile(join(legacyBatch, 'events', path), raw); await writeFile(join(legacyBatch, 'manifest.json'), manifestRaw);
  await writeFile(join(legacyBatch, 'receipt.json'), legacyJson({ status: 'EXPORTED_PENDING_P4_GITHUB_READBACK', sourceStable: true,
    backupSuccessful: false, manifestSha256: sha256(manifestRaw), eventCount: 1, bytes: raw.length }));
  assert.equal((await intakeBatch({ batchDir: legacyBatch, dest, legacyDest })).status, 'received');
  assert.equal((await readRecords(legacyDest, 'prediction')).length, 1);
  const oldFiles = (await readTree(legacyDest)).files;
  const oldReadback = await readback({ contract: 'legacy', repo: 'TEST/SYNTHETIC', commit: 'a'.repeat(40), dest: legacyDest,
    output: join(temp, 'legacy-readback.json'), request: fakeGithub(oldFiles, 'docs/data/imap-prediction-ledger') });
  assert.equal(oldReadback.status, 'passed'); assert.equal(oldReadback.backupSuccessful, false);
});

test('U7 valid pin has its own private group; real U5 17-active/3-carried snapshot writes no ledger events', async t => {
  const f = await ledgerFixture(t), pin = f.saveReceipt(memoryReceipt({ schema: 'imap.rotation-pin/TEST-v1', provenance: 'TEST/SYNTHETIC',
    directionId: 1, code: '9000', action: 'pin', policySha: f.policy.sha256, poolSha: f.pool.sha256,
    startsOn: '2026-11-16', endsOn: '2026-12-11', availableAt: '2026-11-16T10:00:00Z' }, 'pin'));
  const pinned = await f.commit('2026-11-16', { pins: [pin] }), result = await pinned.run();
  const projection = await projectRotationLedger({ ledgerRoot: result.ledgerRoot, asOfDate: '2026-11-16', generatedAt: '2026-11-16T12:11:00Z' });
  assert.equal(projection.ok, true); assert.ok(projection.projection.groups.some(g => g.mode === 'pin'));
  const carry = carryBindingFixture(t), verifiedCarry = carry.read(), root = await createTestPublicationRoot({ purpose });
  t.after(() => rm(root, { recursive: true, force: true }));
  const admissionRequest = { ...carry.request, verifiedCarry };
  await publish({ root, purpose, admissionRequest, expectedCurrent: null, cutoffAt: carry.batch.options.cutoffAt });
  await assert.rejects(() => runRotationLedger({ policy: carry.policy, purpose, publicationRoot: root, admissionRequest,
    now: carry.batch.options.cutoffAt }), /INCOMPLETE/);
  await assert.rejects(() => readTree(join(root, 'rotation-ledger')), /ENOENT/);
});

test('U7 repeated/overlapping/cross-direction same stock never inflate independent common-window samples', () => {
  const make = (id, directionId, baselineDate, targetDate) => ({ id, family: 'A', subject: { code: '9000', directionId },
    registeredAt: baselineDate + 'T00:00:00Z', window: { baselineDate, targetDate }, clusterKey: baselineDate + targetDate,
    backfill: 'none', evaluationRole: 'primary' });
  const predictions = [make('a', 1, '2026-11-17', '2026-12-15'), make('b', 2, '2026-11-17', '2026-12-15'),
    make('c', 1, '2026-11-24', '2026-12-22')];
  const results = predictions.map(p => ({ predictionId: p.id, result: 'hit' }));
  assert.equal(rankingAccuracy(predictions, results, { enableA: true }).n, 1);
});

test('U7 regression: adapter closes prior-day F/G after Taipei midnight without registering a new day', async t => {
  const f = await ledgerFixture(t), first = await f.commit('2026-11-16'), result = await first.run();
  const legacy = join(result.ledgerRoot, 'legacy');
  const ids = (await readRecords(legacy, 'prediction')).filter(r => ['F', 'G'].includes(r.value.family) && r.value.subject.code === '9000').map(r => r.value.id);
  const switched = await f.commit('2026-11-17', { overrides: [f.override('2026-11-17')] }); await switched.run();
  const before = await readLedgerRows(result.ledgerRoot);
  const pending = (await readRecords(legacy, 'reconciliation')).filter(r => ids.includes(r.value.predictionId) && r.value.asOfDate === '2026-11-17');
  assert.ok(pending.every(r => r.value.phase === 'pending' && r.value.reasonCodes.includes('identity_change')));
  assert.equal((await switched.run('2026-11-17T16:00:00Z')).status, 'TEST_RECONCILED');
  let after = await readLedgerRows(result.ledgerRoot);
  assert.deepEqual(after.filter(r => r.kind !== 'reconciliation'), before.filter(r => r.kind !== 'reconciliation'));
  const closed = after.filter(r => r.kind === 'reconciliation' && ids.includes(r.value.predictionId)
    && r.value.asOfDate === '2026-11-17' && r.value.phase === 'final');
  assert.equal(closed.length, ids.length); assert.ok(closed.every(r => r.value.result === 'undetermined' && r.value.reasonCodes.includes('identity_change')));
  f.remove('9001');
  const newer = await f.commit('2026-11-18'); // A newer partial current is not a new ledger observation.
  await runRotationLedger({ policy: f.policy, purpose, publicationRoot: newer.request.root, admissionRequest: newer.request.admissionRequest,
    asOfDate: '2026-11-17', now: '2026-11-18T12:05:00Z', config: f.config });
  assert.deepEqual(await readLedgerRows(result.ledgerRoot), after);
  console.log('CROSS_DAY adapter asOf=2026-11-17 now=2026-11-17T16:00:00Z F/G=undetermined; no new registration/observation snapshot; newer current cannot change settlement day');
});

test('U7 regression: future amendments cannot change earlier as-of independent samples', () => {
  const h = sha256('TEST/SYNTHETIC projection regression');
  const p = { schema: 'imap.prediction/v1', id: h, createdAt: '2026-11-16T12:00:00Z', registeredAt: '2026-11-16T12:00:00Z',
    source: { bundleId: '2026-11-16-test-synthetic', bundleSha256: h, rubricSha256: h, approvalSha256: h,
      approvalDecidedAt: '2026-11-16T01:00:00Z', adoptionReceiptSha256: h, lineageSha256: [], measurementContextSha256: h },
    measurementApprovalSha256: h, purpose: 'forecast', family: 'A', subject: { directionId: 1, code: '9000', factor: null },
    window: { baselineDate: '2026-11-17', targetDate: '2026-12-15', dueAt: '2026-12-15T14:00:00+08:00',
      settleBy: '2026-12-16T19:30:00+08:00', periodStart: null, periodEnd: null, horizonSessions: 20, calendarSha256: h },
    dataSelector: { snapshotSchema: 'imap.market/v1', metric: 'relativeTotalReturnPct', benchmark: 'TWSE', basis: rankingParameters.returnBasis },
    rule: makeRule('A', rankingParameters), confidence: null, cohortKey: h, independenceKey: h, backfill: 'none', evaluationRole: 'primary', claimKey: h, clusterKey: h };
  const pHash = sha256(legacyJson(p));
  const original = { schema: 'imap.reconciliation/v1', id: sha256('TEST original'), predictionId: p.id, createdAt: '2026-12-15T12:05:00Z',
    predictionSha256: pHash, asOfDate: '2026-12-15', observations: [{ snapshotSchema: 'imap.market/v1', snapshotSha256: h,
      rawSha256: [h], dataDate: '2026-12-15', availableAt: '2026-12-15T12:05:00Z', metric: 'relativeTotalReturnPct',
      value: 'TEST/SYNTHETIC observation', basis: rankingParameters.returnBasis }], ruleSha256: p.rule.sha256, result: 'hit', reasonCodes: [],
    runReceiptSha256: h, phase: 'final', supersedes: null };
  const row = (kind, value) => ({ path: 'legacy/' + kind + '/' + sha256(legacyJson(value)) + '.json',
    kind, sha256: sha256(legacyJson(value)), bytes: Buffer.byteLength(legacyJson(value)), value });
  const initial = [row('prediction', p), row('reconciliation', original)];
  const options = { asOfDate: '2026-12-15', generatedAt: '2026-12-15T13:00:00Z' };
  const before = buildRotationProjection({ ...options, rows: initial });
  validateEvent('prediction', p); validateEvent('reconciliation', original);
  assert.equal(before.ok, true); assert.equal(before.projection.accuracy.n, 1);
  for (const change of [{ asOfDate: '2026-12-16', createdAt: '2026-12-16T12:00:00Z' },
    { asOfDate: '2026-12-15', createdAt: '2026-12-16T12:00:00Z' }, { asOfDate: '2026-12-16', createdAt: '2026-12-15T13:00:00Z' }]) {
    const future = { ...original, ...change, id: sha256(canonicalJson(change)), phase: 'amended', result: 'undetermined',
      reasonCodes: ['source_revision'], supersedes: sha256(legacyJson(original)) };
    validateEvent('reconciliation', future);
    const after = buildRotationProjection({ ...options, rows: [...initial, row('reconciliation', future)] });
    assert.equal(after.ok, true); assert.equal(after.projection.accuracy.n, 1);
    assert.deepEqual(after.projection.accuracy, before.projection.accuracy);
  }
  console.log('AS_OF future amendment excluded before supersession: independent samples remain 1 → 1');
});
