import { readdir } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertNonSecret } from '../../lecture/新手投資講座/industry-map/ledger/intake-contracts.mjs';
import { parseManifest } from '../../lecture/新手投資講座/industry-map/ledger/intake.mjs';
import { canonicalJson, sha256, readRegular, noSymlinks, checkFile, checkChains, describe, totalBytes } from '../../lecture/新手投資講座/industry-map/ledger/intake-files.mjs';

export const directory = 'docs/data/imap-prediction-ledger';
export const defaultDest = fileURLToPath(new URL('../../' + directory, import.meta.url));
export const batchPattern = /^batch-\d{8}T\d{6}[+-]\d{4}-[a-f0-9]{8}$/;
const require = (ok, code) => { if (!ok) throw new Error(code); };
export const listSha = files => sha256(canonicalJson(files));

export function parseJson(raw) {
  // Scan original bytes too: duplicate keys must not hide a secret from JSON.parse.
  assertNonSecret(raw.toString('utf8'));
  let value;
  try { value = JSON.parse(raw.toString('utf8')); } catch { throw new Error('json_invalid'); }
  assertNonSecret(value);
  return value;
}

function strictManifest(raw) {
  const original = parseJson(raw), manifest = parseManifest(raw);
  // The older generic intake omitted dot temporaries; batch intake must reject them.
  require(manifest.files.length === original.files.length, 'invalid_manifest');
  return manifest;
}

/** Strict inventories reject dot entries rather than silently skipping them. */
export async function readTree(root, { missing = false } = {}) {
  await noSymlinks(root);
  const files = new Map(), directories = new Set();
  async function walk(path, prefix = '') {
    let entries;
    try { entries = await readdir(path, { withFileTypes: true }); }
    catch (error) { if (missing && !prefix && error.code === 'ENOENT') return; throw error; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      require(!entry.name.startsWith('.'), 'hidden_entry_rejected');
      const name = prefix + entry.name, absolute = join(path, entry.name);
      assertNonSecret(name);
      if (entry.isDirectory()) { directories.add(name); await walk(absolute, name + '/'); }
      else { require(entry.isFile() && !entry.isSymbolicLink(), 'regular_file_required'); files.set(name, await readRegular(absolute)); }
    }
  }
  await walk(resolve(root));
  return { files, directories };
}

export function expectedDirectories(files, extra = []) {
  const result = new Set(extra);
  for (const name of files) for (let parent = dirname(name); parent !== '.'; parent = dirname(parent)) result.add(parent);
  return result;
}
export function sameSet(a, b) { return a.size === b.size && [...a].every(value => b.has(value)); }

export function validateBatch(batch, tree) {
  require(batchPattern.test(batch), 'invalid_batch');
  const { files, directories } = tree;
  require(files.has('manifest.json') && files.has('receipt.json'), 'batch_incomplete');
  const manifestRaw = files.get('manifest.json'), sourceRaw = files.get('receipt.json');
  const manifest = strictManifest(manifestRaw), source = parseJson(sourceRaw);
  const wanted = new Set(['manifest.json', 'receipt.json', ...manifest.files.map(row => 'events/' + row.path)]);
  require(sameSet(new Set(files.keys()), wanted), 'manifest_set_mismatch');
  require(sameSet(directories, expectedDirectories(wanted, ['events'])), 'unexpected_directory');
  const manifestSha256 = sha256(manifestRaw);
  require(source.status === 'EXPORTED_PENDING_P4_GITHUB_READBACK' && source.manifestSha256 === manifestSha256 && source.sourceStable === true
    && source.backupSuccessful === false && source.eventCount === manifest.files.length && source.bytes === totalBytes(manifest.files), 'producer_receipt_mismatch');
  const rows = manifest.files.map(row => checkFile(row.path, files.get('events/' + row.path), row));
  return { batch, manifestRaw, sourceReceiptSha256: sha256(sourceRaw), manifestSha256, manifest, rows };
}

/** Validate every retained event and receipt, including empty batches and exact inventory. */
export function validateArchive(files) {
  const rows = [], receipts = [], wanted = new Set(files.has('README.md') ? ['README.md'] : []);
  for (const [name, raw] of files) if (name.startsWith('events/')) rows.push(checkFile(name.slice(7), raw));
  checkChains(rows);
  const events = new Map(rows.map(row => [row.path, row]));
  for (const [name, raw] of files) if (name.startsWith('receipts/')) {
    const batch = basename(name, '.json');
    require(batchPattern.test(batch) && name === 'receipts/' + batch + '.json', 'invalid_receipt');
    const receipt = parseJson(raw), manifestName = 'manifests/' + batch + '.json', manifestRaw = files.get(manifestName);
    require(manifestRaw, 'manifest_missing');
    const manifest = strictManifest(manifestRaw);
    const listed = describe(manifest.files).map(row => ({ ...row, path: 'events/' + row.path }));
    require(receipt.schema === 'imap.ledger-batch-intake/v1' && receipt.status === 'accepted' && receipt.batch === batch
      && receipt.manifestSha256 === sha256(manifestRaw) && receipt.exportDate === manifest.date
      && /^[a-f0-9]{64}$/.test(receipt.sourceReceiptSha256 ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(receipt.date ?? '')
      && Number.isFinite(Date.parse(receipt.generatedAt)) && receipt.backupSuccessful === false
      && Number.isSafeInteger(receipt.added) && receipt.added >= 0 && Number.isSafeInteger(receipt.existing) && receipt.existing >= 0
      && receipt.added + receipt.existing === listed.length && receipt.eventCount === listed.length && receipt.bytes === totalBytes(listed)
      && canonicalJson(receipt.files) === canonicalJson(listed) && receipt.destinationListSha256 === listSha(listed), 'invalid_receipt');
    for (const row of manifest.files) {
      const event = events.get(row.path);
      require(event && event.sha256 === row.sha256 && event.bytes === row.bytes, 'receipt_event_mismatch');
      wanted.add('events/' + row.path);
    }
    wanted.add(name); wanted.add(manifestName); receipts.push(receipt);
  }
  require(sameSet(new Set(files.keys()), wanted), 'archive_set_mismatch');
  return { rows, receipts: receipts.sort((a, b) => a.batch.localeCompare(b.batch)) };
}
