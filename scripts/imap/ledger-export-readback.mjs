import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';
import { canonicalJson, sha256, noSymlinks } from '../../lecture/新手投資講座/industry-map/ledger/intake-files.mjs';
import { directory, defaultDest, readTree, validateArchive } from './ledger-export-common.mjs';

const exec = promisify(execFile);
const require = (ok, code) => { if (!ok) throw new Error(code); };
export const githubApi = async endpoint => {
  const { stdout } = await exec('gh', ['api', endpoint], { maxBuffer: 256 * 1024 * 1024, timeout: 120000 });
  return JSON.parse(stdout);
};

/** Fetch actual GitHub blobs at an exact commit, with no checkout or local-object fallback. */
export async function download({ repo, commit, request = githubApi }) {
  require(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) && /^[a-f0-9]{40}$/.test(commit), 'invalid_arguments');
  const base = 'repos/' + repo;
  require((await request(base)).private === true, 'private_repo_required');
  const revision = await request(base + '/git/commits/' + commit);
  require(revision.sha === commit && /^[a-f0-9]{40}$/.test(revision.tree?.sha ?? ''), 'commit_mismatch');
  let treeSha = revision.tree.sha;
  for (const part of directory.split('/')) {
    const tree = await request(base + '/git/trees/' + treeSha);
    require(tree.sha === treeSha && !tree.truncated && Array.isArray(tree.tree), 'incomplete_tree');
    const node = tree.tree.find(row => row.path === part);
    require(node?.type === 'tree' && node.mode === '040000' && /^[a-f0-9]{40}$/.test(node.sha), 'readback_directory_missing');
    treeSha = node.sha;
  }
  const tree = await request(base + '/git/trees/' + treeSha + '?recursive=1');
  require(tree.sha === treeSha && !tree.truncated && Array.isArray(tree.tree), 'incomplete_tree');
  const files = new Map();
  for (const row of tree.tree) {
    require(typeof row.path === 'string' && row.path.split('/').every(part => part && !part.startsWith('.')), 'invalid_path');
    if (row.type === 'tree') { require(row.mode === '040000', 'unsupported_git_entry'); continue; }
    require(row.type === 'blob' && row.mode === '100644' && /^[a-f0-9]{40}$/.test(row.sha) && !files.has(row.path), 'unsupported_git_entry');
    const blob = await request(base + '/git/blobs/' + row.sha);
    require(blob.sha === row.sha && blob.encoding === 'base64' && Number.isSafeInteger(blob.size), 'invalid_blob');
    const raw = Buffer.from(blob.content, 'base64');
    const gitSha = createHash('sha1').update(Buffer.from('blob ' + raw.length + '\0')).update(raw).digest('hex');
    require(raw.length === blob.size && raw.length === row.size && gitSha === row.sha, 'invalid_blob');
    files.set(row.path, raw);
  }
  return files;
}

export function verifyReadback(remote, local) {
  const archive = validateArchive(remote);
  require(archive.receipts.length > 0, 'readback_empty_receipts');
  validateArchive(local);
  require(remote.size === local.size && [...local].every(([name, raw]) => remote.get(name)?.equals(raw)), 'readback_set_mismatch');
  return { eventCount: archive.rows.length, bytes: archive.rows.reduce((sum, row) => sum + row.bytes, 0),
    batches: archive.receipts.map(receipt => ({ batch: receipt.batch, manifestSha256: receipt.manifestSha256,
      eventCount: receipt.eventCount, bytes: receipt.bytes, destinationListSha256: receipt.destinationListSha256,
      receiptSha256: sha256(remote.get('receipts/' + receipt.batch + '.json')) })) };
}

export async function readback({ commit, repo = 'qw2811569/jcv-courses', dest = defaultDest, output, request }) {
  dest = resolve(dest);
  output ??= '.tmp/jc63/readback-' + commit + '.json';
  const rel = relative(dest, resolve(output));
  require(rel === '..' || rel.startsWith('../'), 'overlapping_paths');
  // Local expectations are frozen before downloading. A local fixture never substitutes for GitHub.
  const local = (await readTree(dest)).files;
  const remote = await download({ repo, commit, request });
  const facts = verifyReadback(remote, local);
  const result = { schema: 'imap.ledger-batch-readback/v1', status: 'passed', generatedAt: new Date().toISOString(),
    transport: request ? 'mock-github-api' : 'github', backupSuccessful: !request, receivingCommit: commit,
    remote: { repo, directory, url: 'https://github.com/' + repo + '/tree/' + commit + '/' + directory }, ...facts };
  await noSymlinks(output); await mkdir(dirname(resolve(output)), { recursive: true });
  await writeFile(output, canonicalJson(result), { flag: 'wx', mode: 0o600 });
  return result;
}
