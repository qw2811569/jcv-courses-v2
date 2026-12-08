import { lstat, readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { eventKinds, assertNonSecret, validateEvent } from './intake-contracts.mjs';

export { canonicalJson, sha256 };
export const kinds = [...eventKinds, 'runs/ledger-adoptions', 'runs/ledger-failures', 'runs/ledger-module-failure'];
export const isSha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const dateNow = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
export const ignored = path => path.split('/').some(part => part.startsWith('.'));
export function eventPath(path) {
  if (typeof path !== 'string') throw new Error('invalid_path');
  assertNonSecret(path);
  const kind = dirname(path);
  if (!kinds.includes(kind) || !/^[a-f0-9]{64}\.json$/.test(basename(path)) || path !== kind + '/' + basename(path)) throw new Error('invalid_path');
  return kind;
}
export async function noSymlinks(path) {
  const absolute = resolve(path), parts = absolute.split('/').filter(Boolean);
  let current = '/';
  for (const part of parts) {
    current = join(current, part);
    try { if ((await lstat(current)).isSymbolicLink()) throw new Error('symlink_rejected'); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
  }
}
export async function readRegular(path) {
  await noSymlinks(path);
  if (!(await lstat(path)).isFile()) throw new Error('regular_file_required');
  return readFile(path);
}
export async function inventory(root, { exportRoot = false, manifestPath } = {}) {
  await noSymlinks(root);
  const files = new Map();
  async function walk(dir, prefix = '') {
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch (error) { if (error.code === 'ENOENT' && !prefix && !exportRoot) return; throw error; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const path = prefix + entry.name, absolute = join(dir, entry.name);
      if (resolve(absolute) === manifestPath) continue;
      assertNonSecret(path); // .env is rejected even though dot temporaries are otherwise excluded.
      if (ignored(path)) continue;
      if (!exportRoot && path === 'README.md' && entry.isFile()) continue;
      if (entry.isSymbolicLink()) throw new Error('symlink_rejected');
      if (entry.isDirectory()) {
        if (!kinds.some(kind => kind === path || kind.startsWith(path + '/'))) throw new Error('invalid_path');
        await walk(absolute, path + '/');
      } else {
        eventPath(path);
        files.set(path, await readRegular(absolute));
      }
    }
  }
  await walk(resolve(root));
  return files;
}
export function checkFile(path, bytes, expected) {
  const kind = eventPath(path), hash = sha256(bytes);
  if (basename(path) !== hash + '.json' || (expected && expected.sha256 !== hash)) throw new Error('sha_mismatch');
  if (expected && expected.bytes !== bytes.length) throw new Error('bytes_mismatch');
  assertNonSecret(bytes.toString('utf8'));
  let value;
  try { value = JSON.parse(bytes.toString('utf8')); } catch { throw new Error('json_invalid'); }
  assertNonSecret(value);
  validateEvent(kind, value);
  return { path, sha256: hash, bytes: bytes.length, kind, value };
}
export function checkChains(rows) {
  const byPath = new Map(rows.map(row => [row.path, row]));
  for (const row of rows) if (row.value.supersedes != null) {
    if (!isSha(row.value.supersedes)) throw new Error('supersedes_invalid');
    const prior = byPath.get(row.kind + '/' + row.value.supersedes + '.json');
    if (!prior || prior.path === row.path) throw new Error('supersedes_missing');
    if (row.kind === 'reconciliation' && (prior.value.predictionId !== row.value.predictionId || Date.parse(prior.value.createdAt) > Date.parse(row.value.createdAt))) throw new Error('supersedes_invalid');
    if (row.kind === 'coverage' && prior.value.adoptionSha256 !== row.value.adoptionSha256) throw new Error('supersedes_invalid');
  }
}
export const describe = rows => rows.map(({ path, sha256, bytes }) => ({ path, sha256, bytes })).sort((a, b) => a.path.localeCompare(b.path));
export const totalBytes = rows => rows.reduce((sum, row) => sum + row.bytes, 0);
export function parseArgs(argv, allowed) {
  const result = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i]?.replace(/^--/, '');
    if (!argv[i]?.startsWith('--') || !allowed.includes(name) || result[name] !== undefined || !argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error('invalid_arguments');
    result[name] = argv[i + 1];
  }
  return result;
}
export async function saveReceipt(path, receipt) {
  await noSymlinks(path);
  await mkdir(dirname(resolve(path)), { recursive: true });
  await writeFile(path, canonicalJson(receipt), { flag: 'wx', mode: 0o600 });
}
