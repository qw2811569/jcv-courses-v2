import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { readback as legacyReadback, githubApi } from './ledger-export-readback.mjs';
import { readTree } from './ledger-export-common.mjs';
import { parseArgs, noSymlinks } from '../../lecture/新手投資講座/industry-map/ledger/intake-files.mjs';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import { canonicalJson, sha256 } from '../../lecture/新手投資講座/industry-map-rotation/rotation/ledger-contracts.mjs';
import { directory, validateArchive, inside } from '../../lecture/新手投資講座/industry-map-rotation/rotation/ledger-files.mjs';
import { defaultDest } from './rotation-ledger-export-intake.mjs';
const need = (ok, code) => { if (!ok) throw Error(code); };

/** Download the separate private rotation tree, exact commit and verified Git blobs. */
export async function download({ repo, commit, request = githubApi }) {
  need(/^[\w.-]+\/[\w.-]+$/.test(repo) && /^[a-f0-9]{40}$/.test(commit), 'invalid_arguments');
  const base = 'repos/' + repo;
  need((await request(base)).private === true, 'private_repo_required');
  const revision = await request(base + '/git/commits/' + commit);
  need(revision.sha === commit && /^[a-f0-9]{40}$/.test(revision.tree?.sha), 'commit_mismatch');
  let treeSha = revision.tree.sha;
  for (const part of directory.split('/')) {
    const tree = await request(base + '/git/trees/' + treeSha);
    need(tree.sha === treeSha && !tree.truncated && Array.isArray(tree.tree), 'incomplete_tree');
    const node = tree.tree.find(r => r.path === part);
    need(node?.type === 'tree' && node.mode === '040000' && /^[a-f0-9]{40}$/.test(node.sha), 'directory_missing'); treeSha = node.sha;
  }
  const tree = await request(base + '/git/trees/' + treeSha + '?recursive=1');
  need(tree.sha === treeSha && !tree.truncated && Array.isArray(tree.tree), 'incomplete_tree');
  const files = new Map();
  for (const row of tree.tree) {
    need(typeof row.path === 'string' && row.path.split('/').every(p => p && !p.startsWith('.')), 'invalid_path');
    if (row.type === 'tree') { need(row.mode === '040000', 'invalid_git_entry'); continue; }
    need(row.type === 'blob' && row.mode === '100644' && /^[a-f0-9]{40}$/.test(row.sha) && !files.has(row.path), 'invalid_git_entry');
    const blob = await request(base + '/git/blobs/' + row.sha), raw = Buffer.from(blob.content ?? '', 'base64');
    need(blob.sha === row.sha && blob.encoding === 'base64' && Number.isSafeInteger(blob.size)
      && raw.length === blob.size && raw.length === row.size
      && createHash('sha1').update(Buffer.from('blob ' + raw.length + '\0')).update(raw).digest('hex') === row.sha, 'invalid_blob');
    files.set(row.path, raw);
  }
  return files;
}
export function verifyReadback(remote, local) {
  const archive = validateArchive(remote); validateArchive(local);
  need(archive.receipts.length > 0 && remote.size === local.size
    && [...local].every(([p, raw]) => remote.get(p)?.equals(raw)), 'readback_set_mismatch');
  return { eventCount: archive.rows.length, files: [...remote].sort(([a], [b]) => a.localeCompare(b))
    .map(([path, raw]) => ({ path, sha256: sha256(raw), bytes: raw.length })) };
}
export async function readback({ contract = 'rotation', commit, repo = 'qw2811569/jcv-courses', dest, output, request }) {
  if (contract === 'legacy') return legacyReadback({ commit, repo, ...(dest ? { dest } : {}), output, request });
  dest ??= defaultDest;
  need(contract === 'rotation' && output && !inside(dest, output), 'invalid_arguments');
  const local = (await readTree(dest)).files, remote = await download({ repo, commit, request });
  const result = { schema: 'imap.rotation-ledger-readback/v1', status: 'passed', receivingCommit: commit,
    transport: request ? 'mock-github-api' : 'github', backupSuccessful: !request, directory, ...verifyReadback(remote, local) };
  await noSymlinks(output); await mkdir(dirname(resolve(output)), { recursive: true });
  await writeFile(output, canonicalJson(result), { flag: 'wx', mode: 0o600 }); return result;
}
if (isMainModule(import.meta.url)) {
  try { const args = parseArgs(process.argv.slice(2), ['contract', 'commit', 'repo', 'dest', 'output']); console.log(canonicalJson(await readback(args))); }
  catch { console.log(canonicalJson({ status: 'rejected', code: 'rotation_readback_rejected', backupSuccessful: false })); process.exitCode = 1; }
}
