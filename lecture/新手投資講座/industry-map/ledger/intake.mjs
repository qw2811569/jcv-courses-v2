import { isMainModule } from '../lib/is-main-module.mjs';
import { mkdir, mkdtemp, writeFile, link, unlink, rmdir, rm } from 'node:fs/promises';
import { resolve, dirname, join, relative } from 'node:path';
import { randomUUID } from 'node:crypto';
import { assertNonSecret } from './intake-contracts.mjs';
import { canonicalJson, sha256, isSha, eventPath, ignored, readRegular, inventory, checkFile, checkChains, describe, totalBytes, parseArgs, saveReceipt, noSymlinks, dateNow } from './intake-files.mjs';

const inside = (parent, child) => { const rel = relative(parent, child); return !rel || (!rel.startsWith('..') && !rel.startsWith('/')); };
const reasons = new Set(['invalid_arguments', 'overlapping_paths', 'invalid_manifest', 'invalid_path', 'unknown_kind', 'sha_mismatch', 'bytes_mismatch', 'schema_invalid', 'json_invalid', 'secret_pattern', 'symlink_rejected', 'regular_file_required', 'manifest_set_mismatch', 'supersedes_missing', 'supersedes_invalid', 'destination_conflict', 'intake_busy']);
const reasonOf = error => reasons.has(error.message) ? error.message : 'io_failed';

export function parseManifest(bytes) {
  assertNonSecret(bytes.toString('utf8'));
  let value;
  try { value = JSON.parse(bytes.toString('utf8')); } catch { throw new Error('invalid_manifest'); }
  assertNonSecret(value);
  if (value.schema !== 'imap.ledger-export/v1' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) || !Number.isFinite(Date.parse(value.date)) || new Date(value.date).toISOString().slice(0, 10) !== value.date || !Array.isArray(value.files)) throw new Error('invalid_manifest');
  const files = [], seen = new Set();
  for (const entry of value.files) {
    if (!entry || typeof entry.path !== 'string' || !isSha(entry.sha256) || !Number.isSafeInteger(entry.bytes) || entry.bytes < 0) throw new Error('invalid_manifest');
    assertNonSecret(entry.path);
    if (ignored(entry.path)) continue;
    const kind = eventPath(entry.path);
    if (seen.has(entry.path)) throw new Error('invalid_manifest');
    seen.add(entry.path);
    if (kind.startsWith('runs/')) {
      const source = entry.sourcePath;
      if (typeof source !== 'string' || !(kind === 'runs/ledger-module-failure' ? source === 'runs/ledger-module-failure.json' : new RegExp('^' + kind + '/[a-f0-9]{64}\\.json$').test(source))) throw new Error('invalid_manifest');
    } else if (entry.sourcePath !== undefined && entry.sourcePath !== entry.path) throw new Error('invalid_manifest');
    files.push({ path: entry.path, sha256: entry.sha256, bytes: entry.bytes, ...(entry.sourcePath ? { sourcePath: entry.sourcePath } : {}) });
  }
  return { ...value, files };
}

/** Preflight the entire batch before creating any destination event. */
export async function intake({ exportDir, manifestFile, dest, receiptFile, now = new Date().toISOString() }) {
  const receipt = { schema: 'imap.ledger-intake/v1', status: 'rejected', date: dateNow(), generatedAt: now,
    exportDate: null, manifestSha256: null, eventCount: 0, bytes: 0, added: 0, existing: 0, rejected: 0, reasons: [], files: [], inventory: [],
    receivingCommit: null, remote: null, backupSuccessful: false };
  let lock, staging, locked = false, receiptSaved = false;
  const created = [], directories = [];
  const output = receiptFile ?? join('.tmp/imap-ledger-receipts/intake', randomUUID() + '.json');
  try {
    if (!exportDir || !manifestFile || !dest) throw new Error('invalid_arguments');
    exportDir = resolve(exportDir); manifestFile = resolve(manifestFile); dest = resolve(dest);
    if (inside(exportDir, dest) || inside(dest, exportDir) || inside(dest, resolve(output)) || inside(exportDir, resolve(output))) throw new Error('overlapping_paths');
    const manifestBytes = await readRegular(manifestFile);
    receipt.manifestSha256 = sha256(manifestBytes);
    const manifest = parseManifest(manifestBytes);
    receipt.exportDate = manifest.date;
    receipt.eventCount = manifest.files.length;
    receipt.bytes = totalBytes(manifest.files);
    if (!Number.isSafeInteger(receipt.bytes)) throw new Error('invalid_manifest');
    receipt.exportManifest = { schema: manifest.schema, date: manifest.date, files: manifest.files };
    const exported = await inventory(exportDir, { exportRoot: true, manifestPath: manifestFile });
    if (exported.size !== manifest.files.length || manifest.files.some(row => !exported.has(row.path))) throw new Error('manifest_set_mismatch');
    const incoming = [];
    for (let i = 0; i < manifest.files.length; i++) {
      const file = manifest.files[i];
      try { incoming.push(checkFile(file.path, exported.get(file.path), file)); }
      catch (error) { receipt.reasons.push({ entry: i + 1, code: reasonOf(error) }); }
    }
    if (receipt.reasons.length) throw new Error('batch_rejected');
    await noSymlinks(dest);
    await noSymlinks(output);
    await mkdir(dirname(dest), { recursive: true });
    lock = dest + '.intake-lock';
    try { await mkdir(lock, { mode: 0o700 }); locked = true; } catch (error) { if (error.code === 'EEXIST') throw new Error('intake_busy'); throw error; }
    const previous = await inventory(dest);
    // Check conflicting bytes before validating the old filename: never overwrite even corrupt history.
    for (const row of incoming) if (previous.has(row.path) && !previous.get(row.path).equals(exported.get(row.path))) throw new Error('destination_conflict');
    const oldRows = [...previous].map(([path, bytes]) => checkFile(path, bytes));
    const additions = incoming.filter(row => !previous.has(row.path));
    const all = [...oldRows, ...additions];
    checkChains(all);
    receipt.files = describe(incoming);
    receipt.inventory = describe(all);
    receipt.added = additions.length;
    receipt.existing = incoming.length - additions.length;
    receipt.status = 'accepted';
    // Stage verified, in-memory bytes. A changed export cannot slip in between check and copy.
    staging = await mkdtemp(dest + '.intake-stage-');
    for (const [index, row] of additions.entries()) await writeFile(join(staging, String(index)), exported.get(row.path), { flag: 'wx', mode: 0o600 });
    async function ensureDir(path) {
      try { await mkdir(path, { mode: 0o700 }); directories.push(path); }
      catch (error) { if (error.code === 'ENOENT') { await ensureDir(dirname(path)); await ensureDir(path); } else if (error.code !== 'EEXIST') throw error; }
    }
    for (const [index, row] of additions.entries()) {
      await ensureDir(dirname(join(dest, row.path)));
      await link(join(staging, String(index)), join(dest, row.path));
      created.push(join(dest, row.path));
    }
    // Cleanup is part of the transaction: failures must enter the same rollback path.
    await rm(staging, { recursive: true, force: true }); staging = null;
    await saveReceipt(output, receipt); receiptSaved = true;
    await rmdir(lock); locked = false;
    return { receipt, receiptFile: output };
  } catch (error) {
    if (receiptSaved) await unlink(output);
    for (const path of created.reverse()) await unlink(path);
    for (const dir of directories.reverse()) await rmdir(dir);
    receipt.status = 'rejected'; receipt.added = 0; receipt.existing = 0;
    receipt.rejected = receipt.eventCount;
    receipt.inventory = []; receipt.files = [];
    if (error.message !== 'batch_rejected') receipt.reasons.push({ code: reasonOf(error) });
    // Rejected receipts never contain an offending name, value, or exception message.
    // An invalid/overlapping output path is not used, even for a failure receipt.
    if (exportDir && dest && !inside(resolve(dest), resolve(output)) && !inside(resolve(exportDir), resolve(output))) {
      try { await saveReceipt(output, receipt); } catch { /* stdout still carries the failure receipt */ }
    }
    return { receipt, receiptFile: output };
  } finally {
    // Independent cleanup attempts cannot bypass rollback or hide the rejection receipt.
    if (staging) await rm(staging, { recursive: true, force: true }).catch(() => {});
    if (locked) await rmdir(lock).catch(() => {});
  }
}

if (isMainModule(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2), ['export', 'manifest', 'dest', 'receipt']);
    const result = await intake({ exportDir: args.export, manifestFile: args.manifest, dest: args.dest, receiptFile: args.receipt });
    console.log(canonicalJson({ ...result.receipt, receiptFile: result.receiptFile }));
    if (result.receipt.status !== 'accepted') process.exitCode = 1;
  } catch { console.log(canonicalJson({ status: 'rejected', reasons: [{ code: 'invalid_arguments' }] })); process.exitCode = 1; }
}
