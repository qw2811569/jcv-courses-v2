// TEST/SYNTHETIC only. All runtime modules/data load from the selected-only root.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import assert from 'node:assert/strict';
import { syncBuiltinESMExports } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const [repositoryRoot, runtimeRoot, mode, oldRepositoryRoot] = process.argv.slice(2);
const reads = new Set();
const oldAccesses = new Set();
const recordOld = name => {
  if (oldRepositoryRoot && (name === oldRepositoryRoot || name.startsWith(oldRepositoryRoot + '/'))) oldAccesses.add(name);
};
const record = path => {
  const name = resolve(path instanceof URL ? fileURLToPath(path) : String(path));
  recordOld(name);
  const rel = relative(repositoryRoot, name);
  if (!rel.startsWith('..') && rel !== '') reads.add(rel);
};
const syncRead = fs.readFileSync, asyncRead = fsp.readFile;
const syncDir = fs.readdirSync, asyncDir = fsp.readdir;
fs.readFileSync = function (path, ...args) { record(path); return syncRead.call(this, path, ...args); };
fsp.readFile = async function (path, ...args) { record(path); return asyncRead.call(this, path, ...args); };
fs.readdirSync = function (path, ...args) { recordOld(resolve(String(path))); return syncDir.call(this, path, ...args); };
fsp.readdir = async function (path, ...args) { recordOld(resolve(String(path))); return asyncDir.call(this, path, ...args); };
syncBuiltinESMExports();

const base = 'lecture/新手投資講座/industry-map/';
const load = name => import(pathToFileURL(join(repositoryRoot, base, name)));
const { checkApproval } = await load('pipeline/approval-gate.mjs');
const { approvalEvidence, captureAdoption } = await load('ledger/registration.mjs');
const { readRecords } = await load('ledger/store.mjs');
const results = [];
if (mode === 'natural-recovery') {
  const { canonicalJson, sha256 } = await load('lib/core-data.mjs');
  const { runLedgerDaily } = await load('ledger/daily.mjs');
  const judgmentBytes = fs.readFileSync(join(repositoryRoot, base, 'research/judgment/2026-10-09-c.json'), 'utf8');
  const judgment = JSON.parse(judgmentBytes);
  const rubricBytes = fs.readFileSync(join(repositoryRoot, base, 'research/rubric/' + judgment.rubricVersion + '.json'), 'utf8');
  const pendingInput = { judgment, judgmentBytes, rubric: JSON.parse(rubricBytes), rubricBytes, evaluationDate: '2026-11-17', runDate: '2026-11-17' };
  const input = { ...pendingInput, evaluationDate: '2026-11-18', runDate: '2026-11-18' };
  const approval = checkApproval({ bundle: judgment, bundleBytes: judgmentBytes, rubricBytes, root: repositoryRoot,
    evaluationDate: input.evaluationDate, runDate: input.runDate });
  const outboxKey = sha256(judgmentBytes + canonicalJson(approval.approval));
  assert.equal(outboxKey, '09bdde42227931eefdc706311d49099fe1333ee94fc003c22ed58229c1b2ab76');
  const pending = { schema: 'imap.ledger-adoption-pending/v1', asOfDate: '2026-11-17', now: '2026-11-17T07:10:01.491Z', input: pendingInput, repositoryRoot: oldRepositoryRoot };
  const pendingBytes = canonicalJson(pending);
  const pendingPath = join(runtimeRoot, 'runs/ledger-adoptions', outboxKey + '.json');
  await fsp.mkdir(join(runtimeRoot, 'runs/ledger-adoptions'), { recursive: true });
  await fsp.writeFile(pendingPath, pendingBytes, { flag: 'wx' });
  const ledgerRoot = join(runtimeRoot, 'TEST-SYNTHETIC-shared-ledger');
  const daily = asOfDate => runLedgerDaily({ root: runtimeRoot, ledgerRoot, asOfDate, now: asOfDate + 'T12:00:00Z',
    receipt: { status: 'STOPPED', reasonCode: 'G-DATA-03' }, config: { enableA: false } });
  const before = await daily('2026-11-17');
  assert.equal(before.issues.find(row => row.stage === 'adoption-retry')?.reasonCode, 'ENOENT');
  assert.equal((await readRecords(ledgerRoot, 'adoption')).length, 0);
  oldAccesses.clear();
  // Producer-shaped call immediately after approval; retry defaults to false.
  await captureAdoption({ root: runtimeRoot, ledgerRoot, input, repositoryRoot, now: '2026-11-18T07:10:01.491Z' });
  const completed = await readRecords(ledgerRoot, 'outbox-completed');
  assert.equal(completed.length, 1);
  assert.equal(completed[0].value.outboxKey, outboxKey);
  const after = await daily('2026-11-18');
  const repeated = await daily('2026-11-19');
  for (const report of [after, repeated]) assert.equal(report.issues.some(row => row.stage === 'adoption-retry'), false);
  assert.equal(oldAccesses.size, 0, 'new capture/daily never traverses the stale repositoryRoot');
  const adoptions = await readRecords(ledgerRoot, 'adoption');
  assert.equal(adoptions.length, 1);
  assert.equal(adoptions[0].value.aEligibilityUnknown, true);
  assert.equal((await readRecords(ledgerRoot, 'outbox-completed')).length, 1);
  assert.equal((await readRecords(ledgerRoot, 'adoption-intent')).length, 1);
  assert.equal(await fsp.readFile(pendingPath, 'utf8'), pendingBytes);
  assert.equal(JSON.parse(await fsp.readFile(pendingPath, 'utf8')).repositoryRoot, oldRepositoryRoot);
  assert.equal(fs.existsSync(join(oldRepositoryRoot, base, 'test/fixtures/legacy-929-assembled-input.json')), false);
  results.push({ case: 'new producer capture completes old pending', outboxKey, oldEvaluationDate: pendingInput.evaluationDate, newEvaluationDate: input.evaluationDate, oldRootStillMissing: true,
    beforeDailyReason: 'ENOENT', newCapture: 'PASS', afterDailyRetries: 0, repeatedDailyRetries: 0,
    adoption: 1, intent: 1, completed: 1, aEligibilityUnknown: true, pendingBytesUnchanged: true, staleRootReadsAfterCapture: 0 });
}
for (const selector of mode === 'natural-recovery' ? [] : mode === 'after' ? ['2026-10-09-a', '2026-10-09-b', '2026-10-09-c'] : ['2026-10-09-c']) {
  const judgmentBytes = fs.readFileSync(join(repositoryRoot, base, 'research/judgment/' + selector + '.json'), 'utf8');
  const judgment = JSON.parse(judgmentBytes);
  const rubricBytes = fs.readFileSync(join(repositoryRoot, base, 'research/rubric/' + judgment.rubricVersion + '.json'), 'utf8');
  const input = { judgment, judgmentBytes, rubricBytes, evaluationDate: '2026-11-17', runDate: '2026-11-17' };
  const ledgerRoot = join(runtimeRoot, selector, 'TEST-SYNTHETIC-ledger');
  const options = { root: runtimeRoot, ledgerRoot, input, repositoryRoot, now: '2026-11-17T12:00:00Z', retry: true };
  assert.equal(checkApproval({ bundle: judgment, bundleBytes: judgmentBytes, rubricBytes, root: repositoryRoot,
    evaluationDate: input.evaluationDate, runDate: input.runDate }).status, 'PASS');
  if (mode !== 'after') {
    let failure;
    assert.throws(() => approvalEvidence(input, repositoryRoot), error => { failure = error; return error.code === 'ENOENT'; });
    await assert.rejects(captureAdoption(options), { code: 'ENOENT' });
    for (const kind of ['adoption-intent', 'adoption', 'outbox-completed', 'prediction']) assert.equal((await readRecords(ledgerRoot, kind)).length, 0, kind);
    results.push({ selector, checkApproval: 'PASS', approvalEvidence: failure.code, captureAdoptionRetry: 'ENOENT',
      missing: relative(repositoryRoot, failure.path), adoption: 0, completed: 0, intent: 0 });
  } else {
    const evidence = approvalEvidence(input, repositoryRoot);
    await captureAdoption(options);
    await captureAdoption(options);
    const adoptions = await readRecords(ledgerRoot, 'adoption');
    assert.equal(adoptions.length, 1);
    assert.equal((await readRecords(ledgerRoot, 'outbox-completed')).length, 1);
    assert.equal((await readRecords(ledgerRoot, 'adoption-intent')).length, 0);
    assert.equal(adoptions[0].value.aEligibilityUnknown, true);
    assert.equal(adoptions[0].value.aMeasurementApprovalSha256, null);
    assert.deepEqual(adoptions[0].value.source.lineageSha256, evidence.lineageSha256);
    results.push({ selector, checkApproval: 'PASS', approvalEvidence: 'PASS', captureAdoptionRetry: 'PASS', lineage: evidence.lineageSha256.length,
      adoption: adoptions.length, completed: 1, intent: 0, aEligibilityUnknown: true });
  }
}
process.stdout.write(JSON.stringify({ classification: 'TEST/SYNTHETIC selected-only root; no formal ledger', mode, results, reads: [...reads].sort() }) + '\n');
