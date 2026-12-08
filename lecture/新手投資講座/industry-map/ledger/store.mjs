import { mkdir, readFile, readdir, writeFile, link, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';

const kinds = new Set(['adoption', 'adoption-intent', 'prediction', 'reconciliation', 'coverage', 'daily', 'failure', 'adoption-link', 'snapshot', 'outbox-completed', 'measurement']);
export const defaultLedgerRoot = runtimeRoot => runtimeRoot ? join(runtimeRoot, 'prediction-ledger') : fileURLToPath(new URL('../../../../docs/data/imap-prediction-ledger/', import.meta.url));
/** A single writer covers registration, settlement and report publication. No stale-lock takeover. */
export async function withLedgerWriter(root, action) {
  await mkdir(root, { recursive: true });
  const lock = join(root, '.writer');
  await mkdir(lock); // EEXIST fails closed; the main pipeline still completes.
  try { return await action(); } finally { await rmdir(lock); }
}
export async function appendRecord(root, kind, value) {
  if (!kinds.has(kind)) throw new TypeError('unknown ledger record kind');
  const bytes = canonicalJson(value); const hash = sha256(bytes);
  const dir = join(root, kind); await mkdir(dir, { recursive: true });
  const path = join(dir, hash + '.json'); const temporary = join(dir, '.' + randomUUID());
  await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
  try {
    try { await link(temporary, path); }
    catch (error) { if (error.code !== 'EEXIST' || (await readFile(path, 'utf8')) !== bytes) throw error; }
  } finally { await unlink(temporary); }
  return hash;
}
export async function readRecords(root, kind) {
  if (!kinds.has(kind)) throw new TypeError('unknown ledger record kind');
  // Runtime/legacy records are flat; received export batches keep them under events/.
  // Read both without moving files or changing the writer, and deduplicate by verified hash.
  const rows = [];
  for (const dir of [join(root, kind), join(root, 'events', kind)]) {
    let names;
    try { names = await readdir(dir); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    rows.push(...await Promise.all(names.filter(name => /^[a-f0-9]{64}\.json$/.test(name)).sort().map(async name => {
      const bytes = await readFile(join(dir, name), 'utf8');
      if (sha256(bytes) + '.json' !== name) throw new Error('ledger record hash mismatch');
      return { hash: name.slice(0, -5), value: JSON.parse(bytes) };
    })));
  }
  return [...new Map(rows.map(row => [row.hash, row])).values()].sort((a, b) => a.hash.localeCompare(b.hash));
}
export async function readPrediction(root, id) {
  return (await readRecords(root, 'prediction')).find(row => row.value.id === id)?.value ?? null;
}
