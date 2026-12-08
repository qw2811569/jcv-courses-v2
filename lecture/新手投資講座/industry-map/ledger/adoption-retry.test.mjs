// TEST / SYNTHETIC only: producer-shaped pending files in an isolated temp root.
// No production pending, live inputs, external calls or formal adoption evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, cp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coreFixture } from '../test/core-fixtures.mjs';
import { checkApproval } from '../pipeline/approval-gate.mjs';
import { canonicalJson, sha256, GateError } from '../lib/core-data.mjs';
import { approvalEvidence, captureAdoption } from './registration.mjs';
import { runLedgerDaily } from './daily.mjs';
import { readRecords } from './store.mjs';
import { validateEvent } from './intake-contracts.mjs';
import { adoptionRetryError, adoptionRetryReasonCodes, adoptionRetryExceptionClasses } from './adoption-retry-errors.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'TEST-SYNTHETIC-jc71-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = coreFixture('2026-10-12');
  const repositoryRoot = join(root, 'SYNTHETIC-repository');
  await cp(source.root, repositoryRoot, { recursive: true });
  const fixtures = join(repositoryRoot, 'lecture/新手投資講座/industry-map/test/fixtures');
  await mkdir(fixtures, { recursive: true });
  await copyFile(new URL('../test/fixtures/legacy-929-assembled-input.json', import.meta.url), join(fixtures, 'legacy-929-assembled-input.json'));
  const { judgment, judgmentBytes, rubric, rubricBytes, evaluationDate, runDate } = source;
  // Exact run-live pending envelope and key algorithm; no market/manifest needed.
  const pending = { schema: 'imap.ledger-adoption-pending/v1', asOfDate: runDate,
    now: runDate + 'T23:59:59.000Z', input: { judgment, judgmentBytes, rubric, rubricBytes, evaluationDate, runDate }, repositoryRoot };
  const evidence = approvalEvidence(pending.input, repositoryRoot);
  const outboxKey = sha256(judgmentBytes + canonicalJson(JSON.parse(evidence.approvalBytes)));
  const path = join(root, 'runs/ledger-adoptions', outboxKey + '.json');
  await mkdir(join(root, 'runs/ledger-adoptions'), { recursive: true });
  const save = async () => { const bytes = canonicalJson(pending); await writeFile(path, bytes); return bytes; };
  const options = { root, ledgerRoot: join(root, 'ledger'), asOfDate: '2026-11-17', now: '2026-11-17T12:00:00Z',
    config: { enableA: false }, receipt: { status: 'STOPPED', reasonCode: 'G-DATA-03' } };
  const capture = () => captureAdoption({ ...options, ...pending, retry: true });
  return { ...options, options, pending, outboxKey, path, save, capture, evidence };
}
async function assertNoAdoption(f) {
  for (const kind of ['adoption-intent', 'adoption', 'outbox-completed', 'prediction']) assert.equal((await readRecords(f.ledgerRoot, kind)).length, 0, kind);
}
function retryIssue(report, outboxKey, reasonCode, exceptionClass) {
  assert.equal(report.reportStatus, 'ledger_failed');
  const issue = report.issues.find(row => row.stage === 'adoption-retry');
  assert.deepEqual(issue, { code: 'ledger_failed', stage: 'adoption-retry', outboxKey, reasonCode, exceptionClass });
  assert.equal(report.independentSamples, 0);
  assert.deepEqual(report.externalCalls, { finmind: 0, other: 0, ai: 0 });
  validateEvent('daily', report);
  return issue;
}

test('TEST/SYNTHETIC producer pending without intent retries with unknown eligibility, even without a snapshot', async t => {
  const f = await fixture(t); const bytes = await f.save();
  validateEvent('runs/ledger-adoptions', f.pending);
  assert.notEqual(sha256(bytes), f.outboxKey, 'producer key is not the pending content hash');
  await assertNoAdoption(f);
  const report = await runLedgerDaily(f.options);
  assert.equal(report.issues.some(row => row.stage === 'adoption-retry'), false);
  assert.ok(report.issues.some(row => row.code === 'missing_snapshot'));
  const adoption = (await readRecords(f.ledgerRoot, 'adoption'))[0].value;
  assert.equal(adoption.aEligibilityUnknown, true);
  assert.equal(adoption.aMeasurementApprovalSha256, null);
  assert.equal(adoption.adoptedAt, f.pending.now, 'uses original instant rather than current daily clock');
  assert.equal((await readRecords(f.ledgerRoot, 'adoption-intent')).length, 0);
  assert.equal((await readRecords(f.ledgerRoot, 'outbox-completed'))[0].value.outboxKey, f.outboxKey);
  assert.equal((await readRecords(f.ledgerRoot, 'prediction')).length, 0);
  assert.equal(await readFile(f.path, 'utf8'), bytes);
  await runLedgerDaily(f.options);
  assert.equal((await readRecords(f.ledgerRoot, 'adoption')).length, 1);
});

test('TEST/SYNTHETIC missing stored repository reproduces approval failure and preserves its reason on repeated days', async t => {
  const f = await fixture(t);
  f.pending.repositoryRoot = join(f.root, 'SYNTHETIC-deleted-release');
  const bytes = await f.save();
  await assert.rejects(f.capture, { name: 'GateError', code: 'G-ENG-02' });
  for (const day of ['2026-11-17', '2026-11-18']) {
    const report = await runLedgerDaily({ ...f.options, asOfDate: day, now: day + 'T12:00:00Z' });
    retryIssue(report, f.outboxKey, 'approval_reference_unavailable', 'GateError');
    await assertNoAdoption(f);
    assert.equal(await readFile(f.path, 'utf8'), bytes);
    assert.equal(JSON.stringify(report).includes('SYNTHETIC-deleted-release'), false);
  }
});

test('TEST/SYNTHETIC changed hash-bound review leaves an explicit reference hash failure', async t => {
  const f = await fixture(t); const bytes = await f.save();
  const ref = JSON.parse(f.evidence.approvalBytes).reviews[0];
  const path = join(f.pending.repositoryRoot, ref.path);
  await writeFile(path, await readFile(path, 'utf8') + '\nTEST/SYNTHETIC changed after original admission\n');
  await assert.rejects(f.capture, { name: 'GateError', code: 'G-ENG-02' });
  retryIssue(await runLedgerDaily(f.options), f.outboxKey, 'approval_reference_hash_mismatch', 'GateError');
  await assertNoAdoption(f);
  assert.equal(await readFile(f.path, 'utf8'), bytes);
});

test('TEST/SYNTHETIC omitted terminal lineage passes producer approval but fails capture before intent', async t => {
  const f = await fixture(t); const bytes = await f.save();
  await rm(join(f.pending.repositoryRoot, 'lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json'));
  const { input, repositoryRoot } = f.pending;
  assert.equal(checkApproval({ bundle: input.judgment, bundleBytes: input.judgmentBytes, rubricBytes: input.rubricBytes,
    root: repositoryRoot, evaluationDate: input.evaluationDate, runDate: input.runDate }).status, 'PASS');
  await assert.rejects(captureAdoption({ ...f.options, ...f.pending }), { code: 'ENOENT' });
  await assert.rejects(f.capture, { code: 'ENOENT' });
  retryIssue(await runLedgerDaily(f.options), f.outboxKey, 'ENOENT', 'Error');
  await assertNoAdoption(f);
  assert.equal(await readFile(f.path, 'utf8'), bytes);
});

test('TEST/SYNTHETIC malformed JSON records only a safe parser classification', async t => {
  const f = await fixture(t);
  const bytes = '{"TEST_SYNTHETIC_PRIVATE_CANARY": BROKEN';
  await writeFile(f.path, bytes);
  const report = await runLedgerDaily(f.options);
  retryIssue(report, f.outboxKey, 'invalid_json', 'SyntaxError');
  assert.equal(JSON.stringify(report).includes('TEST_SYNTHETIC_PRIVATE_CANARY'), false);
  await assertNoAdoption(f);
  assert.equal(await readFile(f.path, 'utf8'), bytes);
});

test('TEST/SYNTHETIC pending without input records a safe TypeError classification', async t => {
  const f = await fixture(t); delete f.pending.input; await f.save();
  retryIssue(await runLedgerDaily(f.options), f.outboxKey, 'invalid_input', 'TypeError');
  await assertNoAdoption(f);
});

test('TEST/SYNTHETIC intent retry reports the same reason and leaves both original records intact', async t => {
  const f = await fixture(t);
  await mkdir(f.ledgerRoot, { recursive: true });
  await mkdir(join(f.ledgerRoot, '.writer'));
  await assert.rejects(captureAdoption({ ...f.options, ...f.pending }), { code: 'EEXIST' });
  await rm(join(f.ledgerRoot, '.writer'), { recursive: true });
  const intents = await readRecords(f.ledgerRoot, 'adoption-intent');
  assert.equal(intents.length, 1);
  const ref = JSON.parse(f.evidence.approvalBytes).reviews[0];
  await writeFile(join(f.pending.repositoryRoot, ref.path), 'TEST/SYNTHETIC invalidated review');
  retryIssue(await runLedgerDaily(f.options), f.outboxKey, 'approval_reference_hash_mismatch', 'GateError');
  assert.deepEqual(await readRecords(f.ledgerRoot, 'adoption-intent'), intents);
  assert.equal((await readRecords(f.ledgerRoot, 'adoption')).length, 0);
  assert.equal((await readRecords(f.ledgerRoot, 'outbox-completed')).length, 0);
});

test('daily intake accepts old issues and validates the new optional diagnostic fields', async t => {
  const f = await fixture(t); f.pending.repositoryRoot = join(f.root, 'SYNTHETIC-missing'); await f.save();
  const report = await runLedgerDaily(f.options);
  const issue = report.issues.find(row => row.stage === 'adoption-retry');
  delete issue.reasonCode; delete issue.exceptionClass;
  validateEvent('daily', report);
  for (const invalid of [{ reasonCode: 1 }, { exceptionClass: {} }, { reasonCode: 'PRIVATE_CANARY' }, { exceptionClass: 'PRIVATE_CANARY' }]) {
    const changed = structuredClone(report); Object.assign(changed.issues[0], invalid);
    assert.throws(() => validateEvent('daily', changed), /schema_invalid/);
  }
});

test('retry classifications use constants and withhold exception text, names, paths, causes and stacks', () => {
  const canary = 'TEST_SYNTHETIC_PRIVATE_CANARY';
  const cases = [
    [new GateError('G-ENG-02', 'approval outside validity window'), 'approval_outside_validity_window', 'GateError'],
    [new GateError('G-ENG-02', 'approval decision after run date'), 'approval_decision_after_run_date', 'GateError'],
    [new GateError('G-ENG-02', 'missing or ambiguous adopted approval'), 'approval_missing_or_ambiguous', 'GateError'],
    [new GateError('G-ENG-02', canary), 'G-ENG-02', 'GateError'],
    ...['ENOENT', 'EACCES', 'EPERM', 'EEXIST', 'ENOTDIR', 'EISDIR', 'EROFS', 'ENOSPC', 'EDQUOT', 'EIO', 'EMFILE', 'ENFILE', 'ELOOP', 'ENAMETOOLONG']
      .map(code => [Object.assign(new Error(canary), { code, path: '/TEST/' + canary, cause: new Error(canary) }), code, 'Error']),
    ...[['approval unavailable', 'approval_unavailable'], ['lineage invalid', 'lineage_invalid'], ['lineage hash mismatch', 'lineage_hash_mismatch'], ['ledger record hash mismatch', 'ledger_record_hash_mismatch']]
      .map(([message, code]) => [new Error(message), code, 'Error']),
    [new SyntaxError(canary), 'invalid_json', 'SyntaxError'],
    [new TypeError(canary), 'invalid_input', 'TypeError'],
    [new RangeError(canary), 'invalid_value', 'RangeError'],
    [Object.assign(new Error(canary), { name: canary, code: canary, stack: canary }), 'adoption_retry_failed', 'Error'],
    [{ name: canary, code: 'ENOENT', message: canary }, 'adoption_retry_failed', 'UnknownError'],
    [null, 'adoption_retry_failed', 'UnknownError'],
  ];
  for (const [error, reasonCode, exceptionClass] of cases) {
    const result = adoptionRetryError(error);
    assert.deepEqual(result, { reasonCode, exceptionClass });
    assert.ok(adoptionRetryReasonCodes.includes(result.reasonCode));
    assert.ok(adoptionRetryExceptionClasses.includes(result.exceptionClass));
    assert.equal(JSON.stringify(result).includes(canary), false);
  }
});
