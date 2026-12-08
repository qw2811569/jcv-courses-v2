import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fsPromises from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { intake } from './intake.mjs';
import { readback } from './readback.mjs';
import { canonicalJson, sha256, inventory } from './intake-files.mjs';
import { ledgerFixture } from './fixtures.mjs';
import { runLedgerDaily } from './daily.mjs';
import { defaultConfig } from './rules.mjs';

const now = '2026-11-14T00:15:00+08:00';
const failure = (asOfDate = '2026-11-13') => ({ schema: 'imap.ledger-failure/v1', asOfDate, generatedAt: now, code: 'ledger_failed' });
const imap = fileURLToPath(new URL('.', import.meta.url));
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'jc49-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const exportDir = join(root, 'export'), dest = join(root, 'repo/docs/data/imap-prediction-ledger');
  await mkdir(exportDir, { recursive: true });
  const options = { exportDir, dest, manifestFile: join(root, 'manifest.json'), receiptFile: join(root, 'intake.json'), now };
  const manifest = { schema: 'imap.ledger-export/v1', date: '2026-11-14', files: [] };
  const add = async (kind, value, sourcePath) => {
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(canonicalJson(value));
    const path = kind + '/' + sha256(bytes) + '.json';
    await mkdir(dirname(join(exportDir, path)), { recursive: true });
    await writeFile(join(exportDir, path), bytes);
    const row = { path, sha256: sha256(bytes), bytes: bytes.length, ...(sourcePath ? { sourcePath } : {}) };
    manifest.files.push(row); return row;
  };
  const save = () => writeFile(options.manifestFile, canonicalJson(manifest));
  const run = async () => { await save(); return (await intake(options)).receipt; };
  return { root, exportDir, dest, options, manifest, add, save, run };
}
const rejected = receipt => { assert.equal(receipt.status, 'rejected'); assert.equal(receipt.added, 0); assert.equal(receipt.backupSuccessful, false); };

test('normal intake preserves original bytes, receipt hashes/counts, then duplicate adds zero', async t => {
  const f = await fixture(t);
  const bytes = Buffer.from(JSON.stringify(failure(), null, 2) + '\n');
  const row = await f.add('failure', bytes);
  const receipt = await f.run();
  assert.equal(receipt.status, 'accepted'); assert.equal(receipt.added, 1); assert.equal(receipt.existing, 0);
  assert.equal(receipt.bytes, bytes.length); assert.equal(receipt.eventCount, 1);
  assert.equal(receipt.manifestSha256, sha256(await readFile(f.options.manifestFile)));
  assert.deepEqual(await readFile(join(f.dest, row.path)), bytes);
  f.options.receiptFile = join(f.root, 'duplicate.json');
  const duplicate = await f.run();
  assert.equal(duplicate.status, 'accepted'); assert.equal(duplicate.added, 0); assert.equal(duplicate.existing, 1);
  assert.equal((await inventory(f.dest)).size, 1);
});

for (const hasHistory of [false, true]) test('empty batch is accepted with zero additions; history=' + hasHistory, async t => {
  const f = await fixture(t);
  let prior;
  if (hasHistory) {
    const row = await f.add('failure', failure());
    prior = await f.run();
    await rm(join(f.exportDir, row.path));
    f.manifest.files = [];
    f.options.receiptFile = join(f.root, 'empty-intake.json');
  }
  const receipt = await f.run();
  assert.equal(receipt.status, 'accepted');
  assert.equal(receipt.added, 0); assert.equal(receipt.existing, 0); assert.equal(receipt.rejected, 0);
  assert.equal(receipt.eventCount, 0); assert.equal(receipt.bytes, 0);
  assert.deepEqual(receipt.files, []); assert.deepEqual(receipt.reasons, []);
  assert.deepEqual(receipt.inventory, prior?.inventory ?? []);
  assert.equal(receipt.manifestSha256, sha256(await readFile(f.options.manifestFile)));
  assert.equal(receipt.backupSuccessful, false); assert.equal(receipt.receivingCommit, null); assert.equal(receipt.remote, null);
  assert.deepEqual(JSON.parse(await readFile(f.options.receiptFile, 'utf8')), receipt);
  assert.equal((await inventory(f.dest)).size, hasHistory ? 1 : 0);
});

test('same destination name with different bytes rejects the whole batch without overwriting', async t => {
  const f = await fixture(t), row = await f.add('failure', failure());
  const original = Buffer.from('previous corrupt history; preserve it');
  await mkdir(dirname(join(f.dest, row.path)), { recursive: true }); await writeFile(join(f.dest, row.path), original);
  await f.add('failure', failure('2026-11-12'));
  const receipt = await f.run(); rejected(receipt);
  assert.equal(receipt.reasons[0].code, 'destination_conflict');
  assert.deepEqual(await readFile(join(f.dest, row.path)), original);
  assert.equal((await readdir(join(f.dest, 'failure'))).length, 1);
});

for (const kind of ['sha_manifest', 'sha_filename', 'bytes', 'schema', 'extra_file', 'missing_file', 'duplicate_manifest']) test(kind + ' rejects without any destination event', async t => {
  const f = await fixture(t), row = await f.add('failure', failure());
  await f.add('failure', failure('2026-11-12')); // valid sibling must not be partially accepted
  if (kind === 'sha_manifest') row.sha256 = 'a'.repeat(64);
  if (kind === 'sha_filename') await writeFile(join(f.exportDir, row.path), canonicalJson(failure('2026-11-11')));
  if (kind === 'bytes') row.bytes++;
  if (kind === 'schema') { const bad = await f.add('failure', { schema: 'imap.ledger-failure/v1' }); assert.ok(bad); }
  if (kind === 'extra_file') { await f.add('failure', failure('2026-11-11')); f.manifest.files.pop(); }
  if (kind === 'missing_file') await rm(join(f.exportDir, row.path));
  if (kind === 'duplicate_manifest') f.manifest.files.push(row);
  const receipt = await f.run(); rejected(receipt); assert.equal((await inventory(f.dest)).size, 0);
});

for (const marker of ['api_key', 'token', 'password', '/etc/jcv-imap.env', '/home/offline/.ssh/id_ed25519', 'ghp_' + 'x'.repeat(30), '.env', '%2Fhome%2Foffline%2F.ssh%2Fid_rsa']) test('secret pattern rejects and is never echoed: ' + marker.split('/').at(-1), async t => {
  const f = await fixture(t);
  await f.add('failure', { ...failure(), details: { [marker]: 'synthetic-only' } });
  const receipt = await f.run(); rejected(receipt);
  assert.equal(receipt.reasons[0].code, 'secret_pattern'); assert.equal((await inventory(f.dest)).size, 0);
  assert.ok(!canonicalJson(receipt).includes(marker));
});

test('.env filenames reject; writer and dot temporaries are excluded, including manifest entries', async t => {
  const f = await fixture(t); await f.add('failure', failure());
  await mkdir(join(f.exportDir, '.writer')); await writeFile(join(f.exportDir, '.writer/owner'), 'ignore writer metadata');
  await writeFile(join(f.exportDir, '.temporary'), 'not json');
  f.manifest.files.push({ path: '.temporary', sha256: 'a'.repeat(64), bytes: 8 });
  let receipt = await f.run(); assert.equal(receipt.status, 'accepted'); assert.equal(receipt.eventCount, 1);
  f.options.receiptFile = join(f.root, 'env.json');
  await writeFile(join(f.exportDir, '.env'), 'offline test data');
  receipt = await f.run(); rejected(receipt); assert.equal(receipt.reasons[0].code, 'secret_pattern');
});

test('missing supersedes rejects; same-batch and previously accepted correction parents pass', async t => {
  const f = await fixture(t);
  const coverage = { schema: 'imap.coverage/v1', adoptionSha256: 'b'.repeat(64), supersedes: null, coverage: [] };
  await f.add('coverage', { ...coverage, supersedes: 'a'.repeat(64) });
  rejected(await f.run());
  await rm(f.exportDir, { recursive: true }); await mkdir(f.exportDir); f.manifest.files = [];
  const parent = await f.add('coverage', coverage);
  await f.add('coverage', { ...coverage, supersedes: parent.sha256 });
  f.options.receiptFile = join(f.root, 'valid-chain.json'); assert.equal((await f.run()).status, 'accepted');
  await rm(f.exportDir, { recursive: true }); await mkdir(f.exportDir); f.manifest.files = [];
  await f.add('coverage', { ...coverage, supersedes: parent.sha256, note: 'later correction' });
  f.options.receiptFile = join(f.root, 'later-chain.json'); assert.equal((await f.run()).status, 'accepted');
});

test('auxiliary exports keep original bytes and source paths in the source manifest', async t => {
  const f = await fixture(t);
  await f.add('runs/ledger-failures', failure(), 'runs/ledger-failures/' + sha256(canonicalJson(failure())) + '.json');
  await f.add('runs/ledger-module-failure', { asOfDate: '2026-11-13', reportStatus: 'ledger_failed', issues: [{ code: 'ledger_failed' }] }, 'runs/ledger-module-failure.json');
  assert.equal((await f.run()).status, 'accepted');
});

for (const name of ['token', '\\u0074oken']) test('shadowed JSON secret string is rejected: ' + name, async t => {
  const f = await fixture(t);
  const bytes = Buffer.from('{"schema":"imap.ledger-failure/v1","asOfDate":"2026-11-13","generatedAt":"2026-11-14T00:15:00+08:00","code":"ledger_failed","details":{"' + name + '":"synthetic-only"},"details":{}}');
  await f.add('failure', bytes);
  let receipt = await f.run(); rejected(receipt); assert.equal(receipt.reasons[0].code, 'secret_pattern');
  f.options.receiptFile = join(f.root, 'shadowed-manifest.json');
  await writeFile(f.options.manifestFile, '{"schema":"imap.ledger-export/v1","date":"2026-11-14","files":[],"details":{"' + name + '":"synthetic-only"},"details":{}}');
  receipt = (await intake(f.options)).receipt; rejected(receipt); assert.equal(receipt.reasons[0].code, 'secret_pattern');
  assert.equal((await inventory(f.dest)).size, 0);
});

for (const operation of ['rm', 'rmdir']) test('cleanup I/O failure rolls back events and success receipt: ' + operation, async t => {
  const f = await fixture(t); await f.add('failure', failure()); await f.save();
  const original = fsPromises[operation]; let injected = false;
  const mocked = t.mock.method(fsPromises, operation, async function(path, ...args) {
    if (!injected && (operation === 'rm' ? String(path).includes('.intake-stage-') : String(path).endsWith('.intake-lock'))) {
      injected = true; throw Object.assign(new Error('offline fault injection'), { code: 'EIO' });
    }
    return original.call(this, path, ...args);
  });
  syncBuiltinESMExports();
  let receipt;
  try { receipt = (await intake(f.options)).receipt; }
  finally { mocked.mock.restore(); syncBuiltinESMExports(); }
  assert.equal(injected, true); rejected(receipt);
  assert.equal((await inventory(f.dest)).size, 0);
  assert.equal(JSON.parse(await readFile(f.options.receiptFile, 'utf8')).status, 'rejected');
  assert.ok(!(await readdir(dirname(f.dest))).some(name => name.endsWith('.intake-lock')));
});

test('legacy adoption and actual measurement bytes are accepted without rewriting', async t => {
  const f = await fixture(t), h = 'a'.repeat(64), config = defaultConfig();
  const adoption = { schema: 'imap.adoption/v1', key: h, adoptedAt: now, source: { bundleSha256: h, approvalSha256: h, approvalDecidedAt: now, approvalBytes: '{}', lineageSha256: [] }, judgmentBytes: '{}', rubricBytes: '{}' };
  const old = await f.add('adoption', adoption);
  await f.add('measurement', { sha256: config.aApprovalSha256, bytes: config.aApprovalBytes });
  assert.equal((await f.run()).status, 'accepted');
  const read = JSON.parse(await readFile(join(f.dest, old.path), 'utf8'));
  assert.equal(Object.hasOwn(read, 'aMeasurementApprovalSha256'), false);
  assert.equal(Object.hasOwn(read, 'aEligibilityUnknown'), false);
});

for (const kind of ['traversal', 'export_symlink', 'destination_symlink', 'receipt_failure']) test(kind + ' fails closed and preserves destination', async t => {
  const f = await fixture(t), row = await f.add('failure', failure());
  if (kind === 'traversal') row.path = '../' + row.path;
  if (kind === 'export_symlink') { await rm(join(f.exportDir, row.path)); await symlink(f.options.manifestFile, join(f.exportDir, row.path)); }
  if (kind === 'destination_symlink') { await mkdir(dirname(f.dest), { recursive: true }); await symlink(f.exportDir, f.dest); }
  if (kind === 'receipt_failure') { await mkdir(f.options.receiptFile); }
  const receipt = await f.run(); rejected(receipt);
  if (kind !== 'destination_symlink') assert.equal((await inventory(f.dest)).size, 0);
});

test('existing daily producer output, snapshots, prediction and reconciliation pass admission unchanged', async t => {
  const f = await fixture(t), live = await ledgerFixture({ date: '2026-11-16', approvalDate: '2026-11-14' }); t.after(live.clean);
  await runLedgerDaily({ root: live.root, ledgerRoot: live.ledgerRoot, asOfDate: live.asOfDate, now: live.now, receipt: live.receipt });
  const files = await inventory(live.ledgerRoot);
  assert.ok([...files.keys()].some(path => path.startsWith('prediction/')));
  assert.ok([...files.keys()].some(path => path.startsWith('reconciliation/')));
  assert.ok([...files.keys()].some(path => path.startsWith('daily/')));
  assert.ok([...files.keys()].some(path => path.startsWith('measurement/')));
  assert.ok([...files].some(([path, bytes]) => path.startsWith('prediction/') && JSON.parse(bytes).family === 'A'));
  for (const [path, bytes] of files) await f.add(dirname(path), bytes);
  const receipt = await f.run(); assert.deepEqual(receipt.reasons, []); assert.equal(receipt.status, 'accepted');
  assert.equal(receipt.eventCount, files.size);
  for (const kind of ['prediction', 'reconciliation', 'daily']) {
    const [, bytes] = [...files].find(([path]) => path.startsWith(kind + '/'));
    const value = JSON.parse(bytes); delete value.schema;
    await rm(f.exportDir, { recursive: true }); await mkdir(f.exportDir); f.manifest.files = [];
    await f.add(kind, value);
    f.options.dest = join(f.root, 'invalid-' + kind); f.options.receiptFile = join(f.root, 'invalid-' + kind + '.json');
    const invalid = await f.run(); rejected(invalid); assert.equal(invalid.reasons[0].code, 'schema_invalid');
  }
});

function git(repo, ...args) {
  return execFileSync('git', ['-c', 'user.name=Offline Fixture', '-c', 'user.email=offline@example.invalid', '-c', 'commit.gpgsign=false', '-C', repo, ...args], { encoding: 'utf8' }).trim();
}

for (const emptyInventory of [false, true]) test('readback rejects a commit without the ledger directory; empty inventory=' + emptyInventory, async t => {
  const f = await fixture(t);
  if (!emptyInventory) await f.add('failure', failure());
  assert.equal((await f.run()).status, 'accepted');
  await rm(f.dest, { recursive: true, force: true });
  const repo = join(f.root, 'repo');
  await writeFile(join(repo, 'fixture.txt'), 'commit without ledger directory');
  git(repo, 'init', '-q'); git(repo, 'add', 'fixture.txt'); git(repo, 'commit', '-qm', 'directory missing fixture');
  const commit = git(repo, 'rev-parse', 'HEAD'), output = join(f.root, 'missing-directory.json');
  const result = await readback({ receiptFile: f.options.receiptFile, fixtureRepo: repo, commit, output });
  assert.equal(result.status, 'failed'); assert.equal(result.backupSuccessful, false);
  assert.deepEqual(result.reasons, [{ code: 'readback_directory_missing' }]);
  assert.deepEqual(JSON.parse(await readFile(output, 'utf8')), result);
  const cli = spawnSync(process.execPath, [join(imap, 'readback.mjs'), '--receipt', f.options.receiptFile, '--fixture-repo', repo, '--commit', commit, '--output', join(f.root, 'cli-missing-directory.json')], { encoding: 'utf8' });
  assert.equal(cli.status, 1, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout).reasons, result.reasons);
});

test('readback rejects zero inventory even when the committed ledger contains README', async t => {
  const f = await fixture(t);
  assert.equal((await f.run()).status, 'accepted');
  await mkdir(f.dest, { recursive: true }); await writeFile(join(f.dest, 'README.md'), 'private ledger');
  const repo = join(f.root, 'repo');
  git(repo, 'init', '-q'); git(repo, 'add', 'docs'); git(repo, 'commit', '-qm', 'README-only fixture');
  const commit = git(repo, 'rev-parse', 'HEAD'), output = join(f.root, 'empty-inventory.json');
  const result = await readback({ receiptFile: f.options.receiptFile, fixtureRepo: repo, commit, output });
  assert.equal(result.status, 'failed'); assert.equal(result.backupSuccessful, false);
  assert.deepEqual(result.reasons, [{ code: 'readback_empty_inventory' }]);
  assert.deepEqual(JSON.parse(await readFile(output, 'utf8')), result);
  const cli = spawnSync(process.execPath, [join(imap, 'readback.mjs'), '--receipt', f.options.receiptFile, '--fixture-repo', repo, '--commit', commit, '--output', join(f.root, 'cli-empty-inventory.json')], { encoding: 'utf8' });
  assert.equal(cli.status, 1, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout).reasons, result.reasons);
});

test('exact local git commit readback succeeds; changed, missing and extra files fail', async t => {
  const f = await fixture(t), row = await f.add('failure', failure());
  assert.equal((await f.run()).status, 'accepted');
  const repo = join(f.root, 'repo');
  git(repo, 'init', '-q'); git(repo, 'add', 'docs'); git(repo, 'commit', '-qm', 'offline fixture');
  const commit = git(repo, 'rev-parse', 'HEAD');
  const options = { receiptFile: f.options.receiptFile, fixtureRepo: repo, commit, output: join(f.root, 'readback.json') };
  let result = await readback(options);
  assert.equal(result.status, 'passed'); assert.equal(result.eventCount, 1); assert.equal(result.backupSuccessful, false);
  assert.equal(result.transport, 'local-git-fixture'); assert.equal(result.receivingCommit, commit);
  // Working-tree tampering cannot replace committed bytes during an exact-commit readback.
  await writeFile(join(f.dest, row.path), 'changed');
  result = await readback({ ...options, output: join(f.root, 'still-commit.json') }); assert.equal(result.status, 'passed');
  git(repo, 'add', 'docs'); git(repo, 'commit', '-qm', 'corrupt fixture');
  result = await readback({ ...options, commit: git(repo, 'rev-parse', 'HEAD'), output: join(f.root, 'changed.json') }); assert.equal(result.status, 'failed');
  await rm(join(f.dest, row.path)); await writeFile(join(f.dest, 'README.md'), 'private ledger');
  git(repo, 'add', '-A', 'docs'); git(repo, 'commit', '-qm', 'missing fixture');
  result = await readback({ ...options, commit: git(repo, 'rev-parse', 'HEAD'), output: join(f.root, 'missing.json') }); assert.equal(result.status, 'failed');
  await writeFile(join(f.dest, row.path), canonicalJson(failure())); await writeFile(join(f.dest, 'extra.json'), '{}');
  git(repo, 'add', 'docs'); git(repo, 'commit', '-qm', 'extra fixture');
  result = await readback({ ...options, commit: git(repo, 'rev-parse', 'HEAD'), output: join(f.root, 'extra.json') }); assert.equal(result.status, 'failed');
  result = await readback({ ...options, commit: 'HEAD', output: join(f.root, 'ref.json') }); assert.equal(result.status, 'failed');
});

test('CLI emits machine-readable receipts and exits nonzero on rejection', async t => {
  const f = await fixture(t); await f.add('failure', failure()); await f.save();
  const args = [join(imap, 'intake.mjs'), '--export', f.exportDir, '--manifest', f.options.manifestFile, '--dest', f.dest, '--receipt', f.options.receiptFile];
  let result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(result.stdout).status, 'accepted');
  result = spawnSync(process.execPath, [join(imap, 'intake.mjs'), '--unknown', 'value'], { encoding: 'utf8' });
  assert.equal(result.status, 1); assert.equal(JSON.parse(result.stdout).status, 'rejected');
  result = spawnSync(process.execPath, [join(imap, 'readback.mjs'), '--receipt', f.options.receiptFile, '--fixture-repo', join(f.root, 'repo'), '--commit', 'HEAD', '--output', join(f.root, 'cli-readback.json')], { encoding: 'utf8' });
  assert.equal(result.status, 1); assert.equal(JSON.parse(result.stdout).backupSuccessful, false);
});
