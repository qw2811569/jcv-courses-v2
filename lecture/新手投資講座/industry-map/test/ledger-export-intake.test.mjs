import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile, rename, symlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { fixture, batchName, failure } from '../../../../test/fixtures/imap-ledger-export/batch.mjs';
import { intakeBatch, intakeInbox, readTree, validateArchive, listSha } from '../../../../scripts/imap/ledger-export-intake.mjs';
import { download, verifyReadback, readback } from '../../../../scripts/imap/ledger-export-readback.mjs';
import { canonicalJson, sha256 } from '../ledger/intake-files.mjs';
import { readRecords } from '../ledger/store.mjs';
import { projectionCli } from '../ledger/projection-cli.mjs';

async function tree(path) {
  const value = await readTree(path, { missing: true });
  return [...value.files].map(([name, raw]) => [name, raw.toString('base64')]);
}
async function rejectUnchanged(f, code) {
  const before = await tree(f.dest), sourceBefore = await tree(f.batchDir).catch(() => null);
  await assert.rejects(intakeBatch(f), code ? { message: code } : undefined);
  assert.deepEqual(await tree(f.dest), before, 'rejection must leave all destination bytes unchanged');
  if (sourceBefore) assert.deepEqual(await tree(f.batchDir), sourceBefore, 'inbox stays read-only');
}

test('one event: original bytes, manifest SHA, destination list SHA and batch receipt; rerun is idempotent', async t => {
  const f = await fixture(t), source = await tree(f.batchDir);
  const result = await intakeBatch(f), receipt = result.receipt;
  assert.equal(result.status, 'received'); assert.equal(receipt.eventCount, 1); assert.equal(receipt.added, 1);
  assert.equal(receipt.bytes, f.row.bytes); assert.equal(receipt.manifestSha256, sha256(await readFile(join(f.batchDir, 'manifest.json'))));
  assert.equal(receipt.destinationListSha256, listSha(receipt.files)); assert.equal(receipt.batch, batchName);
  assert.deepEqual(await readFile(join(f.dest, 'events', f.row.path)), await readFile(join(f.batchDir, 'events', f.row.path)));
  const before = await tree(f.dest);
  assert.equal((await intakeBatch(f)).status, 'already_received'); assert.deepEqual(await tree(f.dest), before);
  assert.deepEqual(await tree(f.batchDir), source);
});

test('zero events: distinct batch receipts for identical empty manifests, no event files, rerun unchanged', async t => {
  const f = await fixture(t, { empty: true });
  const result = await intakeBatch(f);
  assert.equal(result.receipt.eventCount, 0); assert.equal(result.receipt.bytes, 0); assert.deepEqual(result.receipt.files, []);
  const second = join(f.inbox, 'batch-20261116T001600+0800-5678abcd');
  await mkdir(join(second, 'events'), { recursive: true });
  for (const name of ['manifest.json', 'receipt.json']) await writeFile(join(second, name), await readFile(join(f.batchDir, name)));
  const all = await intakeInbox({ inbox: f.inbox, dest: f.dest });
  assert.deepEqual(all.batches.map(row => row.status), ['already_received', 'received']);
  const archive = validateArchive((await readTree(f.dest)).files);
  assert.equal(archive.receipts.length, 2); assert.equal(archive.rows.length, 0);
  assert.equal(archive.receipts[0].manifestSha256, archive.receipts[1].manifestSha256);
  assert.equal([...((await readTree(f.dest)).files.keys())].some(name => name.startsWith('events/')), false);
  const before = await tree(f.dest); await intakeInbox({ inbox: f.inbox, dest: f.dest }); assert.deepEqual(await tree(f.dest), before);
});

test('single batch inbox and overlapping paths are handled without modifying inbox', async t => {
  const f = await fixture(t);
  assert.equal((await intakeInbox({ inbox: f.batchDir, dest: f.dest })).batches.length, 1);
  const before = await tree(f.batchDir);
  await assert.rejects(intakeInbox({ inbox: f.inbox, dest: join(f.inbox, 'repo') }), { message: 'overlapping_paths' });
  assert.deepEqual(await tree(f.batchDir), before);
});

test('a double-dot prefix child is still inside the inbox and must never receive files', async t => {
  const f = await fixture(t), before = await tree(f.batchDir);
  await assert.rejects(intakeInbox({ inbox: f.batchDir, dest: join(f.batchDir, '..candidate') }), { message: 'overlapping_paths' });
  assert.deepEqual(await tree(f.batchDir), before);
});

test('existing ledger reader sees batch events and deduplicates identical legacy flat events', async t => {
  const f = await fixture(t); await intakeBatch(f);
  assert.equal((await readRecords(f.dest, 'failure')).length, 1);
  await mkdir(dirname(join(f.dest, f.row.path)), { recursive: true });
  await writeFile(join(f.dest, f.row.path), await readFile(join(f.dest, 'events', f.row.path)));
  assert.equal((await readRecords(f.dest, 'failure')).length, 1);
  await writeFile(join(f.dest, 'events', f.row.path), 'corrupted');
  await assert.rejects(readRecords(f.dest, 'failure'), { message: 'ledger record hash mismatch' });
});

test('existing projection CLI builds a daily report from a received batch at the ledger root', async t => {
  const f = await fixture(t, { empty: true });
  const daily = JSON.parse(await readFile(new URL('../../../../test/fixtures/imap-ledger-export/daily.json', import.meta.url)));
  await f.add('daily', daily); await f.save(); await intakeBatch(f);
  const result = await projectionCli(['build', '--ledger-root', f.dest, '--as-of-date', '2026-11-16'], { save: async ({ result }) => result });
  assert.equal(result.ok, true); assert.equal(result.projection.daily?.asOfDate, daily.asOfDate);
  assert.equal(result.projection.blindspots.some(row => row.code === 'missing_daily'), false);
});

for (const [label, mutate, code] of [
  ['manifest self SHA mismatch', async f => { await writeFile(join(f.batchDir, 'manifest.json'), JSON.stringify(f.manifest, null, 4)); }, 'producer_receipt_mismatch'],
  ['event SHA mismatch', async f => { await writeFile(join(f.batchDir, 'events', f.row.path), 'changed'); }, 'sha_mismatch'],
  ['event bytes mismatch', async f => { f.row.bytes++; await f.save(); }, 'bytes_mismatch'],
  ['filename differs from content SHA', async f => { const old = f.row.path; f.row.path = 'failure/' + 'a'.repeat(64) + '.json'; await rename(join(f.batchDir, 'events', old), join(f.batchDir, 'events', f.row.path)); await f.save(); }, 'sha_mismatch'],
  ['invalid event schema', async f => { await f.add('failure', { ...failure, code: 'wrong' }); await f.save(); }, 'schema_invalid'],
  ['unlisted event', async f => { await f.add('failure', { ...failure, asOfDate: '2026-11-14' }); }, 'manifest_set_mismatch'],
  ['unknown event kind', async f => { await f.add('not-approved', failure); await f.save(); }, 'invalid_path'],
  ['missing correction reference', async f => { await f.add('coverage', { schema: 'imap.coverage/v1', adoptionSha256: 'b'.repeat(64), supersedes: 'c'.repeat(64), coverage: [] }); await f.save(); }, 'supersedes_missing'],
  ['manifest duplicate path', async f => { f.manifest.files.push(f.row); await f.save(); }, 'invalid_manifest'],
  ['producer claims unstable source', async f => { const path = join(f.batchDir, 'receipt.json'); const receipt = JSON.parse(await readFile(path)); receipt.sourceStable = false; await writeFile(path, canonicalJson(receipt)); }, 'producer_receipt_mismatch'],
]) test('reject entire batch without writes: ' + label, async t => {
  const f = await fixture(t); await mutate(f); await rejectUnchanged(f, code);
});

for (const name of ['.writer', '.temporary', '.env', 'events/.writer', 'events/failure/.tmp']) test('reject entire batch without writes: forbidden entry ' + name, async t => {
  const f = await fixture(t); await mkdir(dirname(join(f.batchDir, name)), { recursive: true }); await writeFile(join(f.batchDir, name), 'synthetic');
  await rejectUnchanged(f, 'hidden_entry_rejected');
});

test('reject entire batch without writes: symlink', async t => {
  const f = await fixture(t); await symlink(join(f.batchDir, 'manifest.json'), join(f.batchDir, 'alias.json')); await rejectUnchanged(f, 'regular_file_required');
});

for (const [label, raw] of [
  ['secret pattern', JSON.stringify({ ...failure, api_key: 'synthetic-only' })],
  ['duplicate key hiding escaped secret', '{"note":"\\u0074oken=synthetic-only","note":"safe",' + JSON.stringify(failure).slice(1)],
  ['nested encoded credential', JSON.stringify({ ...failure, note: JSON.stringify({ note: 'password=synthetic-only' }) })],
]) test('reject entire batch without writes: ' + label, async t => {
  const f = await fixture(t); await f.add('failure', Buffer.from(raw)); await f.save(); await rejectUnchanged(f, 'secret_pattern');
});

test('reject entire batch without writes: secret hidden in original manifest or producer receipt bytes', async t => {
  for (const name of ['manifest.json', 'receipt.json']) {
    const f = await fixture(t), path = join(f.batchDir, name);
    const raw = await readFile(path, 'utf8');
    await writeFile(path, '{"note":"\\u0074oken=synthetic-only","note":"safe",' + raw.slice(1));
    await rejectUnchanged(f, 'secret_pattern');
  }
});

test('same filename with different destination bytes rejects the whole batch and preserves corrupt history', async t => {
  const f = await fixture(t), path = join(f.dest, 'events', f.row.path);
  await mkdir(dirname(path), { recursive: true }); await writeFile(path, 'old immutable bytes');
  await rejectUnchanged(f, 'destination_conflict');
});

test('same batch name with different manifest bytes is rejected without replacing receipt', async t => {
  const f = await fixture(t); await intakeBatch(f);
  await f.add('failure', { ...failure, asOfDate: '2026-11-14' }); await f.save();
  await rejectUnchanged(f, 'batch_conflict');
});

test('correction reference may resolve to an event received in a previous batch', async t => {
  const f = await fixture(t, { empty: true });
  const value = { schema: 'imap.coverage/v1', adoptionSha256: 'b'.repeat(64), supersedes: null, coverage: [] };
  const prior = await f.add('coverage', value); await f.save(); await intakeBatch(f);
  const next = join(f.inbox, 'batch-20261116T001700+0800-5678abcd');
  await rename(f.batchDir, next); f.batchDir = next;
  const raw = Buffer.from(canonicalJson({ ...value, supersedes: prior.sha256 }));
  const row = { path: 'coverage/' + sha256(raw) + '.json', sha256: sha256(raw), bytes: raw.length };
  await writeFile(join(next, 'events', row.path), raw);
  // Include both events, as a real cumulative export may do.
  f.manifest.files.push(row);
  const manifestRaw = canonicalJson(f.manifest);
  await writeFile(join(next, 'manifest.json'), manifestRaw);
  await writeFile(join(next, 'receipt.json'), canonicalJson({ status: 'EXPORTED_PENDING_P4_GITHUB_READBACK', manifestSha256: sha256(manifestRaw), sourceStable: true, backupSuccessful: false, eventCount: 2, bytes: prior.bytes + row.bytes }));
  const result = await intakeBatch(f); assert.equal(result.receipt.added, 1); assert.equal(result.receipt.existing, 1);
});

test('write I/O failure rolls back newly created files and releases lock; retry succeeds', async t => {
  const f = await fixture(t), originalOpen = fs.open;
  let writes = 0;
  fs.open = async (...args) => {
    const handle = await originalOpen(...args);
    if (++writes === 2) handle.writeFile = async () => { throw new Error('synthetic_io_failure'); };
    return handle;
  };
  syncBuiltinESMExports();
  try { await rejectUnchanged(f, 'synthetic_io_failure'); }
  finally { fs.open = originalOpen; syncBuiltinESMExports(); }
  assert.equal((await intakeBatch(f)).status, 'received');
});

test('projection refuses in-progress intake before a write failure rolls the visible event back', async t => {
  const f = await fixture(t, { empty: true });
  const daily = JSON.parse(await readFile(new URL('../../../../test/fixtures/imap-ledger-export/daily.json', import.meta.url)));
  await f.add('daily', daily); await f.save();
  const originalOpen = fs.open;
  let observed;
  fs.open = async (...args) => {
    if (String(args[0]).includes('/manifests/')) {
      // The event is physically visible, but the batch is not accepted yet.
      observed = await projectionCli(['build', '--ledger-root', f.dest, '--as-of-date', '2026-11-16'], { save: async ({ result }) => result });
      throw new Error('synthetic_io_failure');
    }
    return originalOpen(...args);
  };
  syncBuiltinESMExports();
  try { await assert.rejects(intakeBatch(f), { message: 'synthetic_io_failure' }); }
  finally { fs.open = originalOpen; syncBuiltinESMExports(); }
  assert.deepEqual(observed, { ok: false, blindspots: [{ code: 'projection_blocked' }] });
  assert.deepEqual(await tree(f.dest), []);
  assert.equal((await intakeBatch(f)).status, 'received');
});

test('projection remains blocked during rollback when the intake lock release fails', async t => {
  const f = await fixture(t, { empty: true });
  const daily = JSON.parse(await readFile(new URL('../../../../test/fixtures/imap-ledger-export/daily.json', import.meta.url)));
  await f.add('daily', daily); await f.save();
  const originalRmdir = fs.rmdir, originalUnlink = fs.unlink, observed = [];
  let failed = false;
  fs.rmdir = async (...args) => {
    if (!failed && String(args[0]).endsWith('.intake-lock')) { failed = true; throw new Error('synthetic_lock_release_failure'); }
    return originalRmdir(...args);
  };
  fs.unlink = async (...args) => {
    observed.push(await projectionCli(['build', '--ledger-root', f.dest, '--as-of-date', '2026-11-16'], { save: async ({ result }) => result }));
    return originalUnlink(...args);
  };
  syncBuiltinESMExports();
  try { await assert.rejects(intakeBatch(f), { message: 'synthetic_lock_release_failure' }); }
  finally { fs.rmdir = originalRmdir; fs.unlink = originalUnlink; syncBuiltinESMExports(); }
  assert.ok(observed.length > 0);
  for (const result of observed) assert.deepEqual(result, { ok: false, blindspots: [{ code: 'projection_blocked' }] });
  assert.deepEqual(await tree(f.dest), []);
  assert.equal((await intakeBatch(f)).status, 'received');
});

test('a rollback I/O failure preserves both barriers and never exposes the stranded event to projection', async t => {
  const f = await fixture(t, { empty: true });
  const daily = JSON.parse(await readFile(new URL('../../../../test/fixtures/imap-ledger-export/daily.json', import.meta.url)));
  await f.add('daily', daily); await f.save();
  const originalOpen = fs.open, originalUnlink = fs.unlink;
  fs.open = async (...args) => {
    if (String(args[0]).includes('/manifests/')) throw new Error('synthetic_io_failure');
    return originalOpen(...args);
  };
  fs.unlink = async () => { throw new Error('synthetic_rollback_failure'); };
  syncBuiltinESMExports();
  try { await assert.rejects(intakeBatch(f), { message: 'synthetic_rollback_failure' }); }
  finally { fs.open = originalOpen; fs.unlink = originalUnlink; syncBuiltinESMExports(); }
  assert.equal((await fs.stat(join(f.dest, '.writer'))).isDirectory(), true);
  assert.equal((await fs.stat(f.dest + '.intake-lock')).isDirectory(), true);
  const result = await projectionCli(['build', '--ledger-root', f.dest, '--as-of-date', '2026-11-16'], { save: async ({ result }) => result });
  assert.deepEqual(result, { ok: false, blindspots: [{ code: 'projection_blocked' }] });
  await assert.rejects(intakeBatch(f), { message: 'hidden_entry_rejected' });
});

test('readback validates remote receipts including empty batches; changed, missing, extra blobs and forged receipts fail', async t => {
  const f = await fixture(t); await intakeBatch(f);
  const files = (await readTree(f.dest)).files;
  const result = verifyReadback(files, files); assert.equal(result.eventCount, 1); assert.equal(result.batches.length, 1);
  const name = 'events/' + f.row.path;
  for (const mutate of [
    copy => copy.set(name, Buffer.from('changed')),
    copy => copy.delete(name),
    copy => copy.set('extra.json', Buffer.from('{}')),
    copy => { const name = 'receipts/' + batchName + '.json'; const receipt = JSON.parse(copy.get(name)); receipt.eventCount = 99; copy.set(name, Buffer.from(canonicalJson(receipt))); },
    copy => { copy.delete('receipts/' + batchName + '.json'); copy.delete('manifests/' + batchName + '.json'); },
  ]) { const copy = new Map(files); mutate(copy); assert.throws(() => verifyReadback(copy, files)); }
  const empty = await fixture(t, { empty: true }); await intakeBatch(empty);
  const emptyFiles = (await readTree(empty.dest)).files;
  assert.equal(verifyReadback(emptyFiles, emptyFiles).eventCount, 0);
});

function mockGithub(files) {
  const commit = '1'.repeat(40), shas = ['2', '3', '4', '5'].map(x => x.repeat(40));
  const blobs = new Map(), entries = [];
  for (const [path, raw] of files) {
    const sha = createHash('sha1').update(Buffer.from('blob ' + raw.length + '\0')).update(raw).digest('hex');
    entries.push({ path, mode: '100644', type: 'blob', sha, size: raw.length });
    blobs.set(sha, { sha, encoding: 'base64', size: raw.length, content: raw.toString('base64') });
  }
  const request = async endpoint => {
    if (endpoint === 'repos/fixture/private') return { private: true };
    if (endpoint.endsWith('/git/commits/' + commit)) return { sha: commit, tree: { sha: shas[0] } };
    const index = shas.indexOf(endpoint.split('/').at(-1));
    if (index >= 0 && index < 3) return { sha: shas[index], tree: [{ path: ['docs', 'data', 'imap-prediction-ledger'][index], mode: '040000', type: 'tree', sha: shas[index + 1] }] };
    if (endpoint.endsWith(shas[3] + '?recursive=1')) return { sha: shas[3], tree: entries };
    const blob = blobs.get(endpoint.split('/').at(-1)); if (blob) return blob;
    throw new Error('unexpected_mock_request');
  };
  return { commit, request, entries, blobs, treeSha: shas[3] };
}

test('GitHub API transport downloads exact commit blobs; mock never claims a successful backup', async t => {
  const f = await fixture(t); await intakeBatch(f);
  const files = (await readTree(f.dest)).files, mock = mockGithub(files);
  assert.deepEqual(await download({ repo: 'fixture/private', ...mock }), files);
  const output = join(f.root, 'readback.json');
  const result = await readback({ repo: 'fixture/private', dest: f.dest, output, ...mock });
  assert.equal(result.status, 'passed'); assert.equal(result.backupSuccessful, false); assert.equal(result.transport, 'mock-github-api');
  assert.equal(JSON.parse(await readFile(output)).receivingCommit, mock.commit);
});

test('readback refuses a double-dot prefix output child inside the immutable archive', async t => {
  const f = await fixture(t); await intakeBatch(f);
  const files = (await readTree(f.dest)).files, mock = mockGithub(files), before = await tree(f.dest);
  await assert.rejects(readback({ repo: 'fixture/private', dest: f.dest, output: join(f.dest, '..proof/readback.json'), ...mock }), { message: 'overlapping_paths' });
  assert.deepEqual(await tree(f.dest), before);
});

for (const defect of ['public repo', 'wrong commit', 'truncated tree', 'symlink', 'corrupt blob']) test('GitHub transport rejects ' + defect, async t => {
  const f = await fixture(t); await intakeBatch(f);
  const mock = mockGithub((await readTree(f.dest)).files), original = mock.request;
  mock.request = async endpoint => {
    const value = structuredClone(await original(endpoint));
    if (defect === 'public repo' && endpoint === 'repos/fixture/private') value.private = false;
    if (defect === 'wrong commit' && endpoint.includes('/git/commits/')) value.sha = '0'.repeat(40);
    if (defect === 'truncated tree' && endpoint.endsWith('?recursive=1')) value.truncated = true;
    if (defect === 'symlink' && endpoint.endsWith('?recursive=1')) value.tree[0].mode = '120000';
    if (defect === 'corrupt blob' && endpoint.includes('/git/blobs/')) value.content = Buffer.from('tampered').toString('base64');
    return value;
  };
  await assert.rejects(download({ repo: 'fixture/private', ...mock }));
});
