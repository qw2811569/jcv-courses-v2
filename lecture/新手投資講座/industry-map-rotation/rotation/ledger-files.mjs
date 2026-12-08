import { mkdir, writeFile, rename, rm, mkdtemp } from 'node:fs/promises';
import { join, dirname, resolve, relative, basename } from 'node:path';
import { canonicalJson, sha256, parseJson, checkLedgerFile, checkLedgerChains } from './ledger-contracts.mjs';
import { noSymlinks, describe, totalBytes } from '../../industry-map/ledger/intake-files.mjs';
import { assertNonSecret } from '../../industry-map/ledger/intake-contracts.mjs';
import { readTree, sameSet, expectedDirectories, validateBatch as validateLegacyBatch, batchPattern } from '../../../../scripts/imap/ledger-export-common.mjs';
export const directory = 'docs/data/imap-rotation-prediction-ledger';
export const inside = (a, b) => { const rel = relative(resolve(a), resolve(b)); return !rel || rel !== '..' && !rel.startsWith('../') && !rel.startsWith('/'); };
const need = (ok, reason) => { if (!ok) throw new Error(reason); };
const encode = v => Buffer.from(canonicalJson(v));
const json = raw => { assertNonSecret(raw.toString('utf8')); return parseJson(raw); };
const hasKeys = (value, keys) => Object.keys(value).sort().join() === keys.sort().join();

export function validateBatch(batch, tree) {
  const { files, directories } = tree;
  need(batchPattern.test(batch) && files.has('manifest.json') && files.has('receipt.json'), 'invalid_batch');
  const manifestRaw = files.get('manifest.json'), manifest = json(manifestRaw), source = json(files.get('receipt.json'));
  need(manifest.schema === 'imap.rotation-ledger-export/v1' && /^\d{4}-\d{2}-\d{2}$/.test(manifest.date)
    && Number.isFinite(Date.parse(manifest.date)) && new Date(manifest.date).toISOString().slice(0, 10) === manifest.date
    && Array.isArray(manifest.files) && hasKeys(manifest, ['schema', 'date', 'files']), 'invalid_manifest');
  const paths = manifest.files.map(r => r.path), wanted = new Set(['manifest.json', 'receipt.json', ...paths.map(p => 'events/' + p)]);
  need(paths.length === new Set(paths).size && sameSet(new Set(files.keys()), wanted)
    && sameSet(directories, expectedDirectories(wanted)), 'manifest_set_mismatch');
  need(hasKeys(source, ['schema', 'manifestSha256', 'sourceStable', 'backupSuccessful', 'eventCount', 'bytes'])
    && source.schema === 'imap.rotation-ledger-export-receipt/v1' && source.manifestSha256 === sha256(manifestRaw)
    && source.sourceStable === true && source.backupSuccessful === false && source.eventCount === paths.length
    && source.bytes === totalBytes(manifest.files) && manifest.files.every(r => Object.keys(r).sort().join() === 'bytes,path,sha256'), 'producer_receipt_mismatch');
  const rows = manifest.files.map(r => checkLedgerFile(r.path, files.get('events/' + r.path), r));
  checkLedgerChains(rows);
  // The original validator still owns every legacy event and batch contract.
  const legacy = rows.filter(r => r.path.startsWith('legacy/'));
  const legacyManifest = encode({ schema: 'imap.ledger-export/v1', date: manifest.date,
    files: describe(legacy).map(r => ({ ...r, path: r.path.slice(7) })) });
  const legacyFiles = new Map([['manifest.json', legacyManifest], ['receipt.json', encode({
    status: 'EXPORTED_PENDING_P4_GITHUB_READBACK', manifestSha256: sha256(legacyManifest), sourceStable: true,
    backupSuccessful: false, eventCount: legacy.length, bytes: totalBytes(legacy) })],
  ...legacy.map(r => ['events/' + r.path.slice(7), files.get('events/' + r.path)])]);
  validateLegacyBatch(batch, { files: legacyFiles, directories: expectedDirectories(legacyFiles.keys(), ['events']) });
  return { batch, manifest, manifestRaw, sourceReceiptSha256: sha256(files.get('receipt.json')), rows };
}

export function validateArchive(files) {
  const events = new Map([...files].filter(([p]) => p.startsWith('events/')).map(([p, raw]) => [p.slice(7), raw]));
  const rows = [...events].map(([p, raw]) => checkLedgerFile(p, raw)); checkLedgerChains(rows);
  const wanted = new Set(), receipts = [];
  for (const [path, raw] of files) if (path.startsWith('receipts/')) {
    const batch = basename(path, '.json'), receipt = json(raw), manifestPath = 'manifests/' + batch + '.json';
    const manifestRaw = files.get(manifestPath);
    need(path === 'receipts/' + batch + '.json' && batchPattern.test(batch) && manifestRaw, 'invalid_receipt');
    const manifest = json(manifestRaw), exported = new Map([['manifest.json', manifestRaw], ['receipt.json', encode(receipt.source)]]);
    for (const row of manifest.files ?? []) { need(events.has(row.path), 'receipt_event_missing'); exported.set('events/' + row.path, events.get(row.path)); wanted.add('events/' + row.path); }
    const checked = validateBatch(batch, { files: exported, directories: expectedDirectories(exported.keys()) });
    need(hasKeys(receipt, ['schema', 'status', 'batch', 'manifestSha256', 'sourceReceiptSha256', 'source', 'files', 'added', 'existing', 'backupSuccessful'])
      && receipt.schema === 'imap.rotation-ledger-intake/v1' && receipt.status === 'accepted'
      && receipt.batch === batch && receipt.manifestSha256 === sha256(manifestRaw)
      && receipt.sourceReceiptSha256 === checked.sourceReceiptSha256 && receipt.backupSuccessful === false
      && canonicalJson(receipt.files) === canonicalJson(describe(checked.rows))
      && Number.isSafeInteger(receipt.added) && receipt.added >= 0 && Number.isSafeInteger(receipt.existing) && receipt.existing >= 0
      && receipt.added + receipt.existing === checked.rows.length, 'invalid_receipt');
    wanted.add(path); wanted.add(manifestPath); receipts.push(receipt);
  }
  need(sameSet(wanted, new Set(files.keys())), 'archive_set_mismatch');
  return { rows, receipts };
}

/** Runtime flat + events/ and legacy flat + events/ are hash-deduplicated. */
export async function ledgerInventory(root) {
  const { files } = await readTree(root), events = new Map();
  if ([...files.keys()].some(p => p.startsWith('receipts/') || p.startsWith('manifests/'))) validateArchive(files);
  for (const [path, raw] of files) {
    if (path.startsWith('receipts/') || path.startsWith('manifests/')) continue;
    let name = path.replace(/^events\//, '').replace(/^legacy\/events\//, 'legacy/');
    checkLedgerFile(name, raw);
    need(!events.has(name) || events.get(name).equals(raw), 'destination_conflict'); events.set(name, raw);
  }
  checkLedgerChains([...events].map(([p, raw]) => checkLedgerFile(p, raw)));
  return new Map([...events].sort(([a], [b]) => a.localeCompare(b)));
}
export async function readLedgerRows(root) {
  return [...await ledgerInventory(root)].map(([path, raw]) => checkLedgerFile(path, raw));
}

export async function exportLedger({ ledgerRoot, batchDir, date }) {
  need(!inside(ledgerRoot, batchDir) && !inside(batchDir, ledgerRoot), 'overlapping_paths');
  const before = await ledgerInventory(ledgerRoot);
  const manifest = { schema: 'imap.rotation-ledger-export/v1', date,
    files: [...before].map(([path, raw]) => ({ path, sha256: sha256(raw), bytes: raw.length })) };
  const manifestRaw = encode(manifest), receipt = { schema: 'imap.rotation-ledger-export-receipt/v1',
    manifestSha256: sha256(manifestRaw), sourceStable: true, eventCount: before.size, bytes: totalBytes(manifest.files), backupSuccessful: false };
  const after = await ledgerInventory(ledgerRoot);
  need(before.size === after.size && [...before].every(([p, raw]) => after.get(p)?.equals(raw)), 'source_changed');
  const files = new Map([['manifest.json', manifestRaw], ['receipt.json', encode(receipt)], ...[...before].map(([p, raw]) => ['events/' + p, raw])]);
  validateBatch(basename(batchDir), { files, directories: expectedDirectories(files.keys()) });
  await noSymlinks(batchDir); await mkdir(batchDir, { mode: 0o700 });
  try { for (const [p, raw] of files) { await mkdir(dirname(join(batchDir, p)), { recursive: true, mode: 0o700 }); await writeFile(join(batchDir, p), raw, { flag: 'wx', mode: 0o600 }); } }
  catch (error) { await rm(batchDir, { recursive: true, force: true }); throw error; }
  return receipt;
}

/** All validation precedes mutation; receipt last, rollback only this intake's files. */
export async function intakeRotationBatch({ batchDir, dest }) {
  batchDir = resolve(batchDir); dest = resolve(dest);
  need(!inside(batchDir, dest) && !inside(dest, batchDir), 'overlapping_paths');
  const tree = await readTree(batchDir), batch = validateBatch(basename(batchDir), tree);
  await noSymlinks(dest); await mkdir(dirname(dest), { recursive: true });
  const lock = dest + '.intake-lock'; await mkdir(lock, { mode: 0o700 });
  let stage, writer = null, rollbackFailed = false;
  try {
    const before = await readTree(dest, { missing: true }); validateArchive(before.files);
    need(sameSet(before.directories, expectedDirectories(before.files.keys())), 'unexpected_directory');
    const receiptName = 'receipts/' + batch.batch + '.json';
    if (before.files.has(receiptName)) {
      const receipt = parseJson(before.files.get(receiptName));
      need(receipt.manifestSha256 === sha256(batch.manifestRaw) && receipt.sourceReceiptSha256 === batch.sourceReceiptSha256, 'batch_conflict');
      return { status: 'already_received', receipt };
    }
    const merged = new Map(before.files); let added = 0;
    for (const row of batch.rows) {
      const p = 'events/' + row.path, raw = tree.files.get(p);
      need(!merged.has(p) || merged.get(p).equals(raw), 'destination_conflict');
      if (!merged.has(p)) { merged.set(p, raw); added++; }
    }
    const receipt = { schema: 'imap.rotation-ledger-intake/v1', status: 'accepted', batch: batch.batch,
      manifestSha256: sha256(batch.manifestRaw), sourceReceiptSha256: batch.sourceReceiptSha256,
      source: parseJson(tree.files.get('receipt.json')), files: describe(batch.rows),
      added, existing: batch.rows.length - added, backupSuccessful: false };
    merged.set('manifests/' + batch.batch + '.json', batch.manifestRaw); merged.set(receiptName, encode(receipt));
    validateArchive(merged);
    // Whole archive generation is staged. Existing destination is never replaced.
    // A second batch uses immutable per-file adds under the intake barrier.
    stage = await mkdtemp(dest + '.stage-');
    for (const [p, raw] of merged) { await mkdir(dirname(join(stage, p)), { recursive: true, mode: 0o700 }); await writeFile(join(stage, p), raw, { flag: 'wx', mode: 0o600 }); }
    if (before.files.size === 0) { await rename(stage, dest); stage = null; }
    else {
      const barrier = join(dest, '.writer'); await mkdir(barrier, { mode: 0o700 }); writer = barrier;
      const created = [];
      try { for (const [p, raw] of merged) if (!before.files.has(p)) {
        const path = join(dest, p); await noSymlinks(path); await mkdir(dirname(path), { recursive: true, mode: 0o700 });
        await writeFile(path, raw, { flag: 'wx', mode: 0o600 }); created.push(path);
      } } catch (error) {
        try { for (const p of created.reverse()) await rm(p); }
        catch (rollbackError) { rollbackFailed = true; throw rollbackError; }
        throw error;
      }
    }
    return { status: 'received', receipt };
  } finally {
    if (stage) await rm(stage, { recursive: true, force: true });
    if (!rollbackFailed) { if (writer) await rm(writer, { recursive: true }); await rm(lock, { recursive: true }); }
  }
}
