// Semantic validation is a sidecar; immutable provider raw bytes are retained.
import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { canonicalJson, sha256, requireGate } from '../lib/core-data.mjs';
export const validationPath = (root, url) => join(root, 'state', 'provider-validation-' + sha256(String(url)) + '.json');
export async function readValidation(root, url) {
  try {
    const row = JSON.parse(await readFile(validationPath(root, url), 'utf8'));
    requireGate(row.url === String(url) && /^[a-f0-9]{64}$/.test(row.sha256) && ['verified', 'unverified'].includes(row.status) && Number.isInteger(row.refreshes) && row.refreshes >= 0 && row.refreshes <= 2, 'FINMIND_CACHE_INVALID', 'validation state invalid');
    return row;
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
export async function writeValidation(root, url, row) {
  await mkdir(join(root, 'state'), { recursive: true, mode: 0o700 });
  const path = validationPath(root, url); const temp = path + '.' + randomUUID() + '.tmp';
  try { await writeFile(temp, canonicalJson({ ...row, url: String(url) }), { flag: 'wx', mode: 0o600 }); await rename(temp, path); }
  finally { await rm(temp, { force: true }); }
}
export async function recordValidation(root, used, status, reasonCode, now = new Date()) {
  for (const [url, hash] of used) {
    const previous = await readValidation(root, url);
    await writeValidation(root, url, { ...previous, sha256: hash, status, reasonCode, checkedAt: now.toISOString(), refreshDate: previous?.refreshDate ?? null, refreshes: previous?.refreshes ?? 0 });
  }
}
