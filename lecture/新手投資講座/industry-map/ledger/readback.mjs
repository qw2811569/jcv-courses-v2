import { isMainModule } from '../lib/is-main-module.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { canonicalJson, sha256, isSha, eventPath, readRegular, checkFile, checkChains, describe, totalBytes, parseArgs, saveReceipt, dateNow } from './intake-files.mjs';
import { assertNonSecret } from './intake-contracts.mjs';

const exec = promisify(execFile);
const run = async (command, args) => (await exec(command, args, { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 })).stdout;
const validDirectory = path => typeof path === 'string' && path.split('/').every(part => part && part !== '.' && part !== '..' && /^[\p{L}\p{N}_.-]+$/u.test(part));

/** Both transports return git blobs at an exact commit; the fixture never claims remote proof. */
async function download({ repo, fixtureRepo, commit, directory }) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit ?? '') || !validDirectory(directory)) throw new Error('invalid_arguments');
  if (Boolean(repo) === Boolean(fixtureRepo)) throw new Error('invalid_arguments');
  const files = new Map();
  if (fixtureRepo) {
    const prefix = ['-C', resolve(fixtureRepo)];
    const actual = (await run('git', [...prefix, 'rev-parse', '--verify', commit + '^{commit}'])).toString().trim();
    if (actual !== commit) throw new Error('commit_mismatch');
    let list;
    try { list = await run('git', [...prefix, 'ls-tree', '-rz', '--full-tree', commit + ':' + directory]); }
    catch { throw new Error('readback_directory_missing'); }
    for (const entry of list.toString('utf8').split('\0').filter(Boolean)) {
      const match = /^(\d+) (\w+) ([a-f0-9]+)\t(.*)$/s.exec(entry);
      if (!match || !['100644', '100755'].includes(match[1]) || match[2] !== 'blob') throw new Error('unsupported_git_entry');
      files.set(match[4], await run('git', [...prefix, 'cat-file', 'blob', match[3]]));
    }
    return files;
  }
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('invalid_arguments');
  const api = async endpoint => JSON.parse((await run('gh', ['api', endpoint])).toString('utf8'));
  if ((await api('repos/' + repo)).private !== true) throw new Error('private_repo_required');
  const revision = await api('repos/' + repo + '/git/commits/' + commit);
  if (revision.sha !== commit || !/^[a-f0-9]{40}$/.test(revision.tree?.sha ?? '')) throw new Error('commit_mismatch');
  const tree = await api('repos/' + repo + '/git/trees/' + revision.tree.sha + '?recursive=1');
  if (tree.sha !== revision.tree.sha || tree.truncated || !Array.isArray(tree.tree)) throw new Error('incomplete_tree');
  if (!tree.tree.some(row => row.path === directory && row.type === 'tree')) throw new Error('readback_directory_missing');
  for (const row of tree.tree.filter(row => row.path.startsWith(directory + '/'))) {
    if (row.type === 'tree') continue;
    if (row.type !== 'blob' || !['100644', '100755'].includes(row.mode)) throw new Error('unsupported_git_entry');
    const blob = await api('repos/' + repo + '/git/blobs/' + row.sha);
    if (blob.sha !== row.sha || blob.encoding !== 'base64') throw new Error('invalid_blob');
    const bytes = Buffer.from(blob.content, 'base64');
    if (bytes.length !== blob.size) throw new Error('invalid_blob');
    files.set(row.path.slice(directory.length + 1), bytes);
  }
  return files;
}

export async function readback({ receiptFile, repo, fixtureRepo, commit, directory = 'docs/data/imap-prediction-ledger', output, now = new Date().toISOString() }) {
  const result = { schema: 'imap.ledger-readback/v1', status: 'failed', date: dateNow(), generatedAt: now, transport: fixtureRepo ? 'local-git-fixture' : 'github',
    backupSuccessful: false, receivingCommit: null, remote: null, intakeReceiptSha256: null, manifestSha256: null, eventCount: 0, bytes: 0, reasons: [] };
  output ??= join('.tmp/imap-ledger-receipts/readback', randomUUID() + '.json');
  try {
    const receiptBytes = await readRegular(receiptFile);
    result.intakeReceiptSha256 = sha256(receiptBytes);
    const intake = JSON.parse(receiptBytes.toString('utf8'));
    assertNonSecret(intake);
    if (intake.schema !== 'imap.ledger-intake/v1' || intake.status !== 'accepted' || !isSha(intake.manifestSha256) || !Array.isArray(intake.inventory) || !Array.isArray(intake.files)) throw new Error('invalid_intake_receipt');
    const seen = new Set();
    for (const row of intake.inventory) {
      eventPath(row.path);
      if (seen.has(row.path) || !isSha(row.sha256) || !Number.isSafeInteger(row.bytes) || row.bytes < 0) throw new Error('invalid_intake_receipt');
      seen.add(row.path);
    }
    if (new Set(intake.files.map(row => row.path)).size !== intake.files.length || ![intake.added, intake.existing, intake.bytes].every(value => Number.isSafeInteger(value) && value >= 0)
      || intake.eventCount !== intake.files.length || intake.bytes !== totalBytes(intake.files) || intake.added + intake.existing !== intake.eventCount || intake.rejected !== 0 || intake.reasons.length !== 0
      || intake.files.some(row => !intake.inventory.some(prior => canonicalJson(prior) === canonicalJson(row)))) throw new Error('invalid_intake_receipt');
    result.manifestSha256 = intake.manifestSha256;
    const files = await download({ repo, fixtureRepo, commit, directory });
    files.delete('README.md');
    if (intake.inventory.length === 0) throw new Error('readback_empty_inventory');
    if (files.size !== intake.inventory.length || intake.inventory.some(row => !files.has(row.path))) throw new Error('readback_set_mismatch');
    const rows = intake.inventory.map(row => checkFile(row.path, files.get(row.path), row));
    checkChains(rows);
    if (canonicalJson(describe(rows)) !== canonicalJson(describe(intake.inventory))) throw new Error('readback_inventory_mismatch');
    result.eventCount = rows.length; result.bytes = totalBytes(rows);
    result.receivingCommit = commit;
    result.remote = fixtureRepo ? { directory } : { repo, directory, url: 'https://github.com/' + repo + '/tree/' + commit + '/' + directory };
    result.status = 'passed';
    result.backupSuccessful = !fixtureRepo;
  } catch (error) {
    const safe = ['invalid_arguments', 'commit_mismatch', 'unsupported_git_entry', 'private_repo_required', 'incomplete_tree', 'invalid_blob', 'invalid_intake_receipt', 'readback_directory_missing', 'readback_empty_inventory', 'readback_set_mismatch', 'readback_inventory_mismatch', 'invalid_path', 'secret_pattern', 'schema_invalid', 'sha_mismatch', 'bytes_mismatch', 'supersedes_missing', 'supersedes_invalid'];
    result.reasons.push({ code: safe.includes(error.message) ? error.message : 'readback_io_failed' });
  }
  try { await saveReceipt(output, result); }
  catch { result.status = 'failed'; result.backupSuccessful = false; result.reasons.push({ code: 'receipt_write_failed' }); }
  return result;
}

if (isMainModule(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2), ['receipt', 'repo', 'fixture-repo', 'commit', 'directory', 'output']);
    const result = await readback({ receiptFile: args.receipt, repo: args.repo, fixtureRepo: args['fixture-repo'], commit: args.commit, directory: args.directory, output: args.output });
    console.log(canonicalJson(result)); if (result.status !== 'passed') process.exitCode = 1;
  } catch { console.log(canonicalJson({ status: 'failed', backupSuccessful: false, reasons: [{ code: 'invalid_arguments' }] })); process.exitCode = 1; }
}
