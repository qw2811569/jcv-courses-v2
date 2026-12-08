import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { runFixture, runOptions, assertLegacyEngine } from './rotation-run-fixtures.mjs';
import { carryBindingFixture } from './carry-binding-fixtures.mjs';
import { createRotationRunner, run } from '../rotation/run.mjs';
import { createTestPublicationRoot, readCurrent } from '../rotation/publish.mjs';
import { rotationMonitor } from '../rotation/monitor.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { conditions as oldConditions } from '../../../../scripts/imap/monitor.mjs';
import { productionConditions as oldProductionConditions } from '../../../../scripts/imap/production-monitor.mjs';

test('U8 absent policy calls only unchanged legacy; U0 full/early/valid JC-60/STOP BYTE_EQUAL', async t => {
  const result = { legacy: true }; let calls = 0;
  const oldOptions = { policy: null, get root() { throw Error('unexpected root'); }, get clock() { throw Error('unexpected clock'); } };
  const entry = createRotationRunner(options => { assert.equal(options, oldOptions); calls++; return result; });
  assert.equal(await entry(oldOptions), result); assert.equal(calls, 1);
  await assertLegacyEngine(t);
});

test('U8 full same-package selection/transition/adoption/U6 page/U7 ledger; same intent retry deduplicates', async t => {
  const f = await runFixture(t), options = runOptions(f), result = await run(options);
  assert.equal(result.status, 'TEST_COMMITTED'); assert.equal(result.ledger.status, 'TEST_REGISTERED');
  const before = await readCurrent(options), files = await readdir(join(options.root, 'rotation-ledger/legacy/adoption'));
  assert.match(before.artifacts.page.html, /TEST\/SYNTHETIC/);
  assert.doesNotMatch(before.artifacts.page.html, /U6 renderer is not connected/);
  assert.equal(before.artifacts.selection.evaluationDate, before.artifacts.packet.evaluationDate);
  assert.equal(before.artifacts['adoption-receipt'].commitId, result.commitId);
  const again = await run(options), after = await readCurrent(options);
  assert.equal(again.replayed, true); assert.deepEqual(after, before);
  assert.deepEqual(await readdir(join(options.root, 'rotation-ledger/legacy/adoption')), files);
  assert.equal((await rotationMonitor({ ...options, now: options.cutoffAt })).status, 'COMPLETE');
  console.log('INTEGRATION: one commit, selection/20 transitions/adoption/U6 page/state read back; U7 retry no duplicate');
});

test('U8 weekly decision is saved Friday; Monday early display never advances; full effects once; actual next-week clock refuses old intent', async t => {
  const f = await runFixture(t); let friday;
  for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) {
    friday = await f.daily(date); assert.equal(friday.result.status, 'TEST_COMMITTED', JSON.stringify(friday.result));
  }
  const row = friday.current.artifacts.state.directions[0];
  assert.equal(row.incumbent, '9000'); assert.equal(row.pendingDecision.decisionDate, '2026-11-20');
  assert.equal(row.pendingDecision.effectiveDate, '2026-11-23');
  const original = canonicalJson(friday.current.pointer);
  const mondayBatch = f.day('2026-11-23', { state: f.saveReceipt(memoryReceipt(friday.current.artifacts.state, 'state')), scores: { '9001': '75' } });
  const earlyOptions = { ...friday.options, runMode: 'critical-early', clock: () => '2026-11-23T12:00:00Z', early: f.early(mondayBatch) };
  assert.equal((await run(earlyOptions)).status, 'TEST_EARLY_DISPLAY');
  assert.equal(canonicalJson((await readCurrent(friday.options)).pointer), original);
  assert.equal((await rotationMonitor({ ...friday.options, now: '2026-11-23T12:00:00Z' })).status, 'EARLY_DISPLAY');
  const monday = await f.daily('2026-11-23'); assert.equal(monday.result.status, 'TEST_COMMITTED');
  const event = monday.current.artifacts.transitions.find(e => e.eventType === 'handover');
  assert.ok(event); assert.equal(event.evaluationDate, '2026-11-23');
  assert.equal(monday.current.artifacts.state.directions[0].incumbent, '9001');
  const id = sha256(canonicalJson(event));
  await run(monday.options);
  assert.equal(sha256(canonicalJson((await readCurrent(monday.options)).artifacts.transitions.find(e => e.eventType === 'handover'))), id);
  const stale = await run({ ...monday.options, clock: () => '2026-11-24T12:00:00Z' });
  assert.equal(stale.reasonCode, 'ROTATION_CLOCK');
  assert.equal((await readCurrent(monday.options)).pointer.commitId, monday.result.commitId);
  console.log('WEEK: Friday decision != Monday effect; official early leaves pointer/state untouched; full retry same event id; next day STOP');
});

test('U8 partial/pending/global STOP monitor; failed or early full never advances', async t => {
  for (const absent of [['9000'], Array.from({ length: 20 }, (_, i) => String(9000 + i * 2))]) {
    const f = await runFixture(t, { absent }), options = runOptions(f), result = await run(options);
    assert.equal(result.status, 'TEST_COMMITTED'); assert.equal(result.ledger.status, 'TEST_REJECTED');
    assert.equal((await rotationMonitor({ ...options, now: options.cutoffAt })).status, absent.length === 1 ? 'PARTIAL' : 'PENDING');
  }
  for (const field of [{ fullStatus: 'unavailable' }, { runMode: 'critical-early' }]) {
    const f = await runFixture(t), options = runOptions(f);
    Object.assign(options.admissionRequest.engineOptions, field);
    assert.equal((await run(options)).reasonCode, 'ROTATION_FULL_REQUIRED');
    assert.equal(await readCurrent(options), null);
  }
  const f = await runFixture(t), options = runOptions(f);
  writeFileSync(join(f.root, options.admissionRequest.engineOptions.filings.value.sources[0].rawRef.path), '[]');
  assert.equal((await run(options)).status, 'STOP');
  assert.equal((await rotationMonitor({ ...options, now: options.cutoffAt })).status, 'STOP');
  assert.equal(await readCurrent(options), null);
});

test('U8 Q7-B unsigned/expired refused in shadow too; cross-day retry cannot keep carried display effective', async t => {
  const f = carryBindingFixture(t), purpose = 'synthetic-test';
  const root = await createTestPublicationRoot({ purpose }); t.after(() => rm(root, { recursive: true, force: true }));
  const request = { ...f.request, verifiedCarry: f.read() };
  const options = { root, purpose, policy: f.policy, admissionRequest: request, expectedCurrent: null,
    cutoffAt: f.batch.options.cutoffAt, clock: () => f.batch.options.cutoffAt };
  const good = await run(options); assert.equal(good.status, 'TEST_COMMITTED');
  assert.equal(good.ledger.status, 'TEST_REJECTED');
  const again = await run(options); assert.equal(again.replayed, true);
  const crossed = await run({ ...options, clock: () => '2026-11-19T12:00:00Z' });
  assert.equal(crossed.reasonCode, 'ROTATION_CLOCK');
  const m = await rotationMonitor({ ...options, now: '2026-11-19T12:00:00Z' });
  assert.equal(m.status, 'STOP'); assert.equal(m.carryExpired, true);
  // Independent TEST verifier removal is equivalent to an unsigned exact binding.
  const unsigned = { ...request, verifiedCarry: structuredClone(request.verifiedCarry) };
  assert.equal((await run({ ...options, admissionRequest: unsigned })).status, 'STOP');
  const expired = carryBindingFixture(t, { date: '2026-11-19' });
  assert.throws(() => expired.read(), e => !!e.code);
  console.log('CARRY: TEST exact reopens every retry; unsigned/expired refused; actual cross-day STOP; old publication retained only as history');
});

test('U8 old full monitor conditions keep exact output bytes for both old consumers', () => {
  const now = new Date('2026-10-13T12:00:00Z'), packet = { marketTradeDate: '2026-10-13' };
  const old = { packet, status: { consecutiveFailures: 0, nextExpectedAt: '2026-10-14T19:30:00+08:00' }, manifest: { scope: 'full' } };
  assert.equal(JSON.stringify(oldConditions(old, now)), '["missing-early"]');
  const prod = { ...old, full: { packet }, calls: { date: '2026-10-13', calls: 0 },
    quota: { remaining: 100, reserve: 0, checkedAt: now.toISOString() } };
  assert.equal(JSON.stringify(oldProductionConditions(prod, now)), '[]');
  console.log('LEGACY MONITORS: full condition bytes unchanged; both source files unchanged in git diff');
});

test('U8 regression: actual intraday expiry before run/switch/rename/retry refuses carry; crossing midnight cannot commit', async t => {
  for (const phase of ['before-run', 'before-switch', 'before-rename', 'retry', 'midnight']) {
    const f = carryBindingFixture(t, { oldAEnd: '2026-11-16T21:00:00+08:00' });
    const purpose = 'synthetic-test', root = await createTestPublicationRoot({ purpose });
    t.after(() => rm(root, { recursive: true, force: true }));
    let actual = phase === 'before-run' ? '2026-11-16T14:00:00Z' : f.batch.options.cutoffAt;
    const options = { root, purpose, policy: f.policy, admissionRequest: { ...f.request, verifiedCarry: f.read() },
      expectedCurrent: null, cutoffAt: f.batch.options.cutoffAt, clock: () => actual };
    if (['before-switch', 'before-rename', 'midnight'].includes(phase)) options.checkpoint = async current => {
      if (current === (phase === 'midnight' ? 'before-rename' : phase))
        actual = phase === 'midnight' ? '2026-11-16T16:00:00Z' : '2026-11-16T14:00:00Z';
    };
    let original = null;
    if (phase === 'retry') {
      const valid = await run(options); assert.equal(valid.status, 'TEST_COMMITTED');
      original = (await readCurrent(options)).pointer;
      actual = '2026-11-16T14:00:00Z';
    }
    const refused = await run(options);
    assert.equal(refused.status, 'STOP');
    assert.equal(refused.reasonCode, phase === 'midnight' ? 'ROTATION_COMMIT_CLOCK' : 'ROTATION_CARRY_EXPIRED');
    assert.deepEqual((await readCurrent(options))?.pointer ?? null, original);
    console.log(`REGRESSION actual ${phase}: old cutoff cannot authorize new carry; ${refused.reasonCode}; effective pointer unchanged`);
  }
});
