// Synthetic fixtures only. No production event is copied into tests.
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { canonicalJson, sha256 } from '../../../lecture/新手投資講座/industry-map/ledger/intake-files.mjs';
export const batchName = 'batch-20261116T001500+0800-1234abcd';
export const failure = JSON.parse(await readFile(new URL('./failure.json', import.meta.url)));
export async function fixture(t, { name = batchName, empty = false } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'jc63-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const inbox = join(root, 'inbox'), batchDir = join(inbox, name), dest = join(root, 'repo/docs/data/imap-prediction-ledger');
  await mkdir(join(batchDir, 'events'), { recursive: true });
  const manifest = { schema: 'imap.ledger-export/v1', date: '2026-11-16', files: [] };
  async function add(kind, value) {
    const raw = Buffer.isBuffer(value) ? value : Buffer.from(canonicalJson(value));
    const row = { path: kind + '/' + sha256(raw) + '.json', sha256: sha256(raw), bytes: raw.length };
    const path = join(batchDir, 'events', row.path);
    await mkdir(dirname(path), { recursive: true }); await writeFile(path, raw);
    manifest.files.push(row); return row;
  }
  async function save() {
    const raw = Buffer.from(canonicalJson(manifest));
    await writeFile(join(batchDir, 'manifest.json'), raw);
    await writeFile(join(batchDir, 'receipt.json'), canonicalJson({
      status: 'EXPORTED_PENDING_P4_GITHUB_READBACK', manifestSha256: sha256(raw),
      eventCount: manifest.files.length, bytes: manifest.files.reduce((n, row) => n + row.bytes, 0), sourceStable: true, backupSuccessful: false,
    }));
  }
  const row = empty ? null : await add('failure', failure);
  await save();
  return { root, inbox, batchDir, dest, row, manifest, add, save };
}
