import { mkdir, readdir, open, unlink, rmdir } from 'node:fs/promises';
import { resolve, join, dirname, basename, relative } from 'node:path';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import { canonicalJson, noSymlinks, checkChains, describe, totalBytes, dateNow, parseArgs } from '../../lecture/新手投資講座/industry-map/ledger/intake-files.mjs';
import { defaultDest, batchPattern, listSha, readTree, validateBatch, validateArchive, expectedDirectories, sameSet } from './ledger-export-common.mjs';

// Keep the existing module API for callers while neither shared code nor readback imports this CLI.
export { directory, defaultDest, batchPattern, listSha, parseJson, readTree, validateBatch, validateArchive } from './ledger-export-common.mjs';

const require = (ok, code) => { if (!ok) throw new Error(code); };
const encode = value => Buffer.from(canonicalJson(value));
const inside = (parent, child) => { const rel = relative(parent, child); return !rel || (rel !== '..' && !rel.startsWith('../') && !rel.startsWith('/')); };
function sameFiles(a, b) { return a.size === b.size && [...a].every(([name, raw]) => b.get(name)?.equals(raw)); }

function planBatch(batch, previous, now) {
  // Conflict detection precedes history validation, including a corrupt existing filename.
  for (const row of batch.rows) {
    const old = previous.get('events/' + row.path);
    require(!old || old.equals(batch.tree.files.get('events/' + row.path)), 'destination_conflict');
  }
  const { rows, receipts } = validateArchive(previous);
  const old = receipts.find(receipt => receipt.batch === batch.batch);
  if (old) {
    require(old.manifestSha256 === batch.manifestSha256 && old.sourceReceiptSha256 === batch.sourceReceiptSha256
      && previous.get('manifests/' + batch.batch + '.json').equals(batch.manifestRaw), 'batch_conflict');
    return { receipt: old, additions: new Map(), status: 'already_received' };
  }
  const additions = new Map();
  for (const row of batch.rows) if (!previous.has('events/' + row.path)) additions.set('events/' + row.path, batch.tree.files.get('events/' + row.path));
  checkChains([...rows, ...batch.rows.filter(row => !previous.has('events/' + row.path))]);
  const files = describe(batch.rows).map(row => ({ ...row, path: 'events/' + row.path }));
  const receipt = { schema: 'imap.ledger-batch-intake/v1', status: 'accepted', date: dateNow(), generatedAt: now,
    batch: batch.batch, exportDate: batch.manifest.date, manifestSha256: batch.manifestSha256, sourceReceiptSha256: batch.sourceReceiptSha256,
    eventCount: files.length, bytes: totalBytes(files), added: additions.size, existing: files.length - additions.size,
    destinationListSha256: listSha(files), files, backupSuccessful: false };
  additions.set('manifests/' + batch.batch + '.json', batch.manifestRaw);
  additions.set('receipts/' + batch.batch + '.json', encode(receipt));
  validateArchive(new Map([...previous, ...additions]));
  return { receipt, additions, status: 'received' };
}

export async function intakeBatch({ batchDir, dest = defaultDest, now = new Date().toISOString() }) {
  batchDir = resolve(batchDir); dest = resolve(dest);
  require(!inside(batchDir, dest) && !inside(dest, batchDir), 'overlapping_paths');
  const tree = await readTree(batchDir), batch = { ...validateBatch(basename(batchDir), tree), tree };
  await noSymlinks(dest);
  const previous = await readTree(dest, { missing: true });
  require(sameSet(previous.directories, expectedDirectories(previous.files.keys())), 'unexpected_directory');
  const plan = planBatch(batch, previous.files, now);
  if (!plan.additions.size) return { status: plan.status, receipt: plan.receipt };
  const created = [], dirs = [], lock = dest + '.intake-lock', writer = join(dest, '.writer');
  let locked = false, writerLocked = false, preserveLocks = false;
  async function ensureDir(path) {
    try { await mkdir(path, { mode: 0o700 }); dirs.push(path); }
    catch (error) {
      if (error.code === 'ENOENT') { await ensureDir(dirname(path)); await ensureDir(path); }
      else if (error.code !== 'EEXIST') throw error;
    }
  }
  try {
    await ensureDir(dirname(dest));
    try { await mkdir(lock, { mode: 0o700 }); locked = true; }
    catch (error) { if (error.code === 'EEXIST') throw new Error('intake_busy'); throw error; }
    const current = await readTree(dest, { missing: true });
    require(sameFiles(current.files, previous.files) && sameSet(current.directories, previous.directories), 'destination_changed');
    await ensureDir(dest);
    // Share the existing projection barrier. Its parent stamp also detects a complete
    // intake/rollback that starts and finishes between the projection's lock checks.
    try { await mkdir(writer, { mode: 0o700 }); writerLocked = true; }
    catch (error) { if (error.code === 'EEXIST') throw new Error('intake_busy'); throw error; }
    // Exclusive creation never overwrites history. Receipt is written last; rollback only our new files.
    for (const [name, raw] of plan.additions) {
      const target = join(dest, name);
      await noSymlinks(target); await ensureDir(dirname(target));
      const handle = await open(target, 'wx', 0o600); created.push(target);
      try { await handle.writeFile(raw); await handle.sync(); } finally { await handle.close(); }
    }
    await rmdir(lock); locked = false;
    await rmdir(writer); writerLocked = false;
    return { status: plan.status, receipt: plan.receipt };
  } catch (error) {
    try { for (const path of created.reverse()) await unlink(path); }
    catch (rollbackError) {
      // Incomplete rollback must remain quarantined from projections and later intakes.
      preserveLocks = true; throw rollbackError;
    }
    if (writerLocked) { await rmdir(writer); writerLocked = false; }
    if (locked) { await rmdir(lock); locked = false; }
    for (const path of dirs.reverse()) await rmdir(path);
    throw error;
  } finally {
    if (!preserveLocks) {
      try { if (writerLocked) await rmdir(writer); }
      finally { if (locked) await rmdir(lock); }
    }
  }
}

export async function intakeInbox({ inbox, dest = defaultDest }) {
  require(inbox, 'invalid_arguments');
  inbox = resolve(inbox); dest = resolve(dest);
  require(!inside(inbox, dest) && !inside(dest, inbox), 'overlapping_paths');
  await noSymlinks(inbox);
  const names = batchPattern.test(basename(inbox)) ? [inbox] : (await readdir(inbox)).filter(name => batchPattern.test(name)).sort().map(name => join(inbox, name));
  const batches = [];
  for (const batchDir of names) batches.push(await intakeBatch({ batchDir, dest }));
  return { status: 'accepted', batches };
}

if (isMainModule(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2), ['inbox', 'dest', 'readback', 'repo', 'output']);
    let result;
    if (args.readback) {
      require(!args.inbox, 'invalid_arguments');
      const { readback, githubApi } = await import('./ledger-export-readback.mjs');
      // Offline CLI tests still invoke gh; this marker only downgrades their proof to mock.
      const request = process.env.IMAP_READBACK_MOCK_GITHUB_API === '1' ? githubApi : undefined;
      result = await readback({ commit: args.readback, repo: args.repo, dest: args.dest, output: args.output, request });
    } else {
      require(!args.repo && !args.output, 'invalid_arguments');
      result = await intakeInbox({ inbox: args.inbox, dest: args.dest });
    }
    console.log(canonicalJson(result));
  } catch (error) {
    // Never echo offending input, private paths or subprocess stderr (which may contain secrets).
    const known = /^(?:invalid_[a-z_]+|[a-z_]+_(?:mismatch|missing|rejected|conflict|changed|required|busy)|overlapping_paths|secret_pattern|schema_invalid|json_invalid|unknown_kind|batch_incomplete|unexpected_directory|readback_failed)$/;
    console.log(canonicalJson({ status: 'rejected', backupSuccessful: false, code: known.test(error.message) ? error.message : 'io_failed' }));
    process.exitCode = 1;
  }
}
