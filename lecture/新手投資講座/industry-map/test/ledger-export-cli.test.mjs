import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, writeFile, readFile, stat, symlink, open } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from '../../../../test/fixtures/imap-ledger-export/batch.mjs';
import { intakeBatch, readTree } from '../../../../scripts/imap/ledger-export-intake.mjs';

const entry = fileURLToPath(new URL('../../../../scripts/imap/ledger-export-intake.mjs', import.meta.url));
const commit = '1'.repeat(40);

async function cliFixture(t, { corruptBlob = false } = {}) {
  const f = await fixture(t); await intakeBatch(f);
  const files = (await readTree(f.dest)).files;
  const base = 'repos/fixture/private', shas = ['2', '3', '4', '5'].map(x => x.repeat(40));
  const replies = { [base]: { private: true }, [base + '/git/commits/' + commit]: { sha: commit, tree: { sha: shas[0] } } };
  for (const [index, path] of ['docs', 'data', 'imap-prediction-ledger'].entries()) {
    replies[base + '/git/trees/' + shas[index]] = { sha: shas[index], tree: [{ path, type: 'tree', mode: '040000', sha: shas[index + 1] }] };
  }
  const tree = [];
  for (const [path, raw] of files) {
    const sha = createHash('sha1').update(Buffer.from('blob ' + raw.length + '\0')).update(raw).digest('hex');
    tree.push({ path, type: 'blob', mode: '100644', sha, size: raw.length });
    replies[base + '/git/blobs/' + sha] = { sha, encoding: 'base64', size: raw.length, content: (corruptBlob ? Buffer.from('changed mock blob') : raw).toString('base64') };
  }
  replies[base + '/git/trees/' + shas[3] + '?recursive=1'] = { sha: shas[3], tree };
  const bin = join(f.root, 'bin'), responses = join(f.root, 'mock-github-api.json'), calls = join(f.root, 'mock-gh-calls.jsonl');
  await mkdir(bin); await writeFile(responses, JSON.stringify(replies));
  // This fake gh has no network fallback. Every API response is synthetic.
  await writeFile(join(bin, 'gh'), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
const replies = JSON.parse(fs.readFileSync(process.env.MOCK_GITHUB_REPLIES, 'utf8'));
if (args.length !== 2 || args[0] !== 'api' || !Object.hasOwn(replies, args[1])) process.exit(2);
fs.appendFileSync(process.env.MOCK_GITHUB_CALLS, JSON.stringify(args) + '\\n');
fs.writeSync(1, JSON.stringify(replies[args[1]]));
`, { mode: 0o700 });
  const output = join(f.root, 'mock-readback.json');
  const env = { ...process.env, PATH: bin + ':' + process.env.PATH, IMAP_READBACK_MOCK_GITHUB_API: '1', MOCK_GITHUB_REPLIES: responses, MOCK_GITHUB_CALLS: calls };
  let runNumber = 0;
  const run = async (args, path = entry) => {
    const prefix = join(f.root, 'cli-' + ++runNumber), stdoutPath = prefix + '.stdout', stderrPath = prefix + '.stderr';
    // Regular files preserve the real CLI output even where async pipe writes are unavailable.
    const stdout = await open(stdoutPath, 'wx'), stderr = await open(stderrPath, 'wx');
    let code;
    try {
      code = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [path, ...args], { cwd: f.root, env, timeout: 15000, stdio: ['ignore', stdout.fd, stderr.fd] });
        child.once('error', reject);
        child.once('close', (status, signal) => resolve(signal ?? status));
      });
    } finally { await stdout.close(); await stderr.close(); }
    return { code, stdout: await readFile(stdoutPath, 'utf8'), stderr: await readFile(stderrPath, 'utf8') };
  };
  return { ...f, files, calls, output, run, args: ['--readback', commit, '--repo', 'fixture/private', '--dest', f.dest, '--output', output] };
}

test('CLI --readback starts a fresh process and writes mock-github-api proof without backup success', async t => {
  const f = await cliFixture(t), result = await f.run(f.args);
  const exists = await stat(f.output).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
  t.diagnostic(JSON.stringify({ exitCode: result.code, outputExists: exists, stderr: result.stderr.trim() }));
  assert.equal(result.code, 0, result.stderr);
  assert.equal(exists, true);
  const receipt = JSON.parse(await readFile(f.output));
  assert.deepEqual(JSON.parse(result.stdout), receipt);
  assert.equal(receipt.status, 'passed'); assert.equal(receipt.transport, 'mock-github-api');
  assert.equal(receipt.backupSuccessful, false); assert.equal(receipt.receivingCommit, commit);
  assert.equal(receipt.eventCount, 1); assert.equal(receipt.batches.length, 1);
  const calls = (await readFile(f.calls, 'utf8')).trim().split('\n').map(row => JSON.parse(row)[1]);
  assert.equal(calls.length, 6 + f.files.size);
  assert.ok(calls.includes('repos/fixture/private/git/commits/' + commit));
  t.diagnostic(JSON.stringify({ transport: receipt.transport, backupSuccessful: receipt.backupSuccessful, mockApiCalls: calls.length }));
  const before = await readFile(f.output);
  const retry = await f.run(f.args);
  assert.equal(retry.code, 1);
  assert.deepEqual(JSON.parse(retry.stdout), { status: 'rejected', backupSuccessful: false, code: 'io_failed' });
  assert.deepEqual(await readFile(f.output), before, 'an existing proof must never be overwritten');
});

test('CLI --readback rejects a corrupt mock GitHub blob without writing proof', async t => {
  const f = await cliFixture(t, { corruptBlob: true }), result = await f.run(f.args);
  assert.equal(result.code, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { status: 'rejected', backupSuccessful: false, code: 'invalid_blob' });
  await assert.rejects(readFile(f.output), { code: 'ENOENT' });
});

for (const argument of ['--help', '--unknown-argument']) test('CLI absolute symlink enters argument rejection for ' + argument, async t => {
  const f = await cliFixture(t), link = join(f.root, '入口 with spaces.mjs');
  await symlink(entry, link);
  const result = await f.run([argument], link);
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.code, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { status: 'rejected', backupSuccessful: false, code: 'invalid_arguments' });
  assert.equal(result.stderr, '');
  await assert.rejects(readFile(f.calls), { code: 'ENOENT' });
});
