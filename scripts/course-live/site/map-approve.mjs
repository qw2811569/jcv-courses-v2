#!/usr/bin/env node
// JC-124: prepare ONE explicitly approved industry-map release as an immutable, flat copy for `install.mapRoot`.
// It never follows the producer's mutable `current`, never edits site-install.json, never restarts anything.
//   approve --release-dir <producer>/site/releases/<id> --status <producer>/site/status.json --approval <file> --dest-root <SSD dir>
//   verify  --map-root <dest-root>/<id>
// Bytes matching release.json only prove integrity; the per-release approval record is what authorises serving.
// Only the student files served by site-config.json map.files are copied (never packet.json / release.json).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadSiteConfig} from './config.mjs';

export const APPROVAL_SCHEMA = 'jcv.imap-map-approval/v1';
const RELEASE_ID = /^[0-9]{8}-[0-9]{4}-[0-9a-f]{8}$/;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
export class MapApprovalError extends Error { constructor(code, message) { super(message); this.code = code; } }
const fail = (code, message) => { throw new MapApprovalError(code, message); };
function regular(file, code) {
  let st; try { st = fs.lstatSync(file); } catch { fail(code, `missing: ${path.basename(file)}`); }
  if (!st.isFile() || st.isSymbolicLink()) fail(code, `not a regular file: ${path.basename(file)}`);
  return fs.readFileSync(file);
}
/** Files the gateway serves for the map, from the trusted site config (route → file). */
export function studentFiles(site = loadSiteConfig()) {
  return [...new Set(Object.values(site.map.files))].sort();
}

export function approve({releaseDir, statusFile, approvalFile, destRoot, site = loadSiteConfig()}, hooks = {}) {
  // hooks: test-only fault injection points (afterWrite/beforeRename/afterRename); production passes none.
  for (const [k, v] of Object.entries({releaseDir, statusFile, approvalFile, destRoot})) if (!v || !path.isAbsolute(v)) fail('MAP_USAGE', `${k} must be absolute`);
  const releaseId = path.basename(releaseDir);
  if (!RELEASE_ID.test(releaseId)) fail('MAP_RELEASE', 'release directory name is not a release id');
  if (fs.realpathSync(releaseDir) !== releaseDir) fail('MAP_RELEASE', 'release dir must be addressed by its real path (never via current)');
  // 1. Approval for exactly this release (bytes of its release.json), by a named approver.
  const approvalBytes = regular(approvalFile, 'MAP_APPROVAL');
  let approval; try { approval = JSON.parse(approvalBytes); } catch { fail('MAP_APPROVAL', 'approval is not JSON'); }
  const releaseBytes = regular(path.join(releaseDir, 'release.json'), 'MAP_RELEASE');
  const release = JSON.parse(releaseBytes);
  if (approval?.schema !== APPROVAL_SCHEMA || approval.scope !== 'industry-map-login') fail('MAP_APPROVAL', 'not an industry-map approval');
  if (typeof approval.approvedBy !== 'string' || !approval.approvedBy.trim() || !Number.isFinite(Date.parse(approval.decidedAt))) fail('MAP_APPROVAL', 'approval needs approvedBy and decidedAt');
  if (approval.releaseId !== releaseId || release.releaseId !== releaseId) fail('MAP_APPROVAL_VERSION', 'approval/release id mismatch');
  if (approval.releaseJsonSha256 !== sha(releaseBytes)) fail('MAP_APPROVAL_VERSION', 'approval is for different release.json bytes');
  // 2. Every manifest file: read ONCE, check length + sha256; these exact verified bytes are what gets copied (M1).
  const files = release.files ?? {};
  const names = Object.keys(files);
  if (!names.length) fail('MAP_MANIFEST', 'empty manifest');
  const verified = new Map();
  for (const name of names) {
    if (name.includes('..') || path.isAbsolute(name)) fail('MAP_MANIFEST', 'bad manifest path');
    const bytes = regular(path.join(releaseDir, name), 'MAP_MANIFEST');
    if (bytes.length !== files[name].bytes || sha(bytes) !== files[name].sha256) fail('MAP_MANIFEST', `manifest mismatch: ${name}`);
    verified.set(name, bytes);
  }
  // 3. status.json checked separately: it must point at this release (same bytes are copied).
  const statusBytes = regular(statusFile, 'MAP_STATUS');
  const status = JSON.parse(statusBytes);
  if (status.activeReleaseId !== releaseId) fail('MAP_STATUS', 'status.json activeReleaseId is not the approved release');
  // 4. Copy only served student files into a new immutable directory; never overwrite. Nothing is offered until
  //    the directory AND the receipt exist and re-verify; a failure only removes/isolates this run's new pieces.
  const wanted = studentFiles(site);
  for (const f of wanted) if (f !== 'status.json' && !verified.has(f)) fail('MAP_MANIFEST', `student file not in manifest: ${f}`);
  if (!fs.existsSync(destRoot) || fs.realpathSync(destRoot) !== destRoot) fail('MAP_DEST', 'dest root must exist as a real path');
  const dest = path.join(destRoot, releaseId);
  if (fs.existsSync(dest) || fs.existsSync(dest + '.receipt.json')) fail('MAP_DEST_EXISTS', 'approved copy already exists (immutable)');
  const expected = Object.fromEntries(wanted.map(f => { const b = f === 'status.json' ? statusBytes : verified.get(f); return [f, {bytes: b.length, sha256: sha(b)}]; }));
  const receipt = {schema: 'jcv.imap-map-approved-copy/v1', releaseId, mapRoot: dest, approvalSha256: sha(approvalBytes), approvedBy: approval.approvedBy, decidedAt: approval.decidedAt,
    releaseJsonSha256: sha(releaseBytes), statusSha256: sha(statusBytes), marketTradeDate: release.marketTradeDate ?? null, fullMarketTradeDate: release.fullMarketTradeDate ?? null, files: expected};
  const staging = fs.mkdtempSync(path.join(destRoot, `.staging-${releaseId}-`));
  let moved = false;
  try {
    for (const f of wanted) {
      fs.mkdirSync(path.dirname(path.join(staging, f)), {recursive: true});
      fs.writeFileSync(path.join(staging, f), f === 'status.json' ? statusBytes : verified.get(f), {flag: 'wx', mode: 0o444});
      hooks.afterWrite?.(f, staging);
    }
    checkCopy(staging, expected); // re-read what landed on disk
    fs.writeFileSync(path.join(staging, '.receipt.tmp'), JSON.stringify(receipt, null, 1) + '\n', {flag: 'wx', mode: 0o444});
    for (const d of dirsUnder(staging).reverse()) fs.chmodSync(d, 0o555);
    hooks.beforeRename?.(staging);
    fs.renameSync(staging, dest); moved = true;
    fs.chmodSync(dest, 0o755); fs.renameSync(path.join(dest, '.receipt.tmp'), dest + '.receipt.json'); fs.chmodSync(dest, 0o555);
    hooks.afterRename?.(dest);
    verify(dest, site);
  } catch (error) {
    // Only this run's new pieces: remove the staging dir, or isolate a moved-but-unverified copy under a
    // distinct name so HA can never point mapRoot at it by accident. Previous approved copies are untouched.
    try {
      if (!moved) { chmodTree(staging, 0o755); fs.rmSync(staging, {recursive: true, force: true}); }
      else { const q = path.join(destRoot, `.failed-${releaseId}-${Date.now()}`); fs.chmodSync(dest, 0o755); fs.renameSync(dest, q); if (fs.existsSync(dest + '.receipt.json')) fs.renameSync(dest + '.receipt.json', q + '.receipt.json'); }
    } catch { /* leave for HA inspection; never touches other copies */ }
    if (error instanceof MapApprovalError) throw error;
    throw new MapApprovalError('MAP_COPY_FAILED', String(error?.message ?? error).slice(0, 200));
  }
  return receipt;
}
function checkCopy(dir, expected) {
  for (const [f, meta] of Object.entries(expected)) { const b = regular(path.join(dir, f), 'MAP_COPY'); if (b.length !== meta.bytes || sha(b) !== meta.sha256) fail('MAP_COPY', `copy differs: ${f}`); }
}
function chmodTree(root, mode) { for (const d of dirsUnder(root)) fs.chmodSync(d, mode); }
function dirsUnder(root) { const out = [root]; for (const e of fs.readdirSync(root, {withFileTypes: true})) if (e.isDirectory()) out.push(...dirsUnder(path.join(root, e.name))); return out; }

/** Re-check an approved copy against its receipt before HA points mapRoot at it. */
export function verify(mapRoot, site = loadSiteConfig()) {
  const receipt = JSON.parse(regular(mapRoot + '.receipt.json', 'MAP_RECEIPT'));
  if (receipt.mapRoot !== mapRoot || path.basename(mapRoot) !== receipt.releaseId) fail('MAP_RECEIPT', 'receipt is for another path');
  if (fs.readdirSync(mapRoot).some(n => n.startsWith('.'))) fail('MAP_RECEIPT', 'unexpected hidden entry in approved copy');
  const wanted = studentFiles(site);
  if (Object.keys(receipt.files).sort().join() !== wanted.join()) fail('MAP_RECEIPT', 'copied file set differs from served set');
  for (const f of wanted) { const b = regular(path.join(mapRoot, f), 'MAP_RECEIPT'); if (b.length !== receipt.files[f].bytes || sha(b) !== receipt.files[f].sha256) fail('MAP_RECEIPT', `changed: ${f}`); }
  const status = JSON.parse(fs.readFileSync(path.join(mapRoot, 'status.json')));
  if (status.activeReleaseId !== receipt.releaseId) fail('MAP_RECEIPT', 'status mismatch');
  return {ok: true, releaseId: receipt.releaseId, mapRoot};
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const arg = f => (process.argv.includes(f) ? process.argv[process.argv.indexOf(f) + 1] : undefined);
  try {
    const cmd = process.argv[2];
    const result = cmd === 'approve' ? approve({releaseDir: arg('--release-dir'), statusFile: arg('--status'), approvalFile: arg('--approval'), destRoot: arg('--dest-root')})
      : cmd === 'verify' ? verify(arg('--map-root')) : fail('MAP_USAGE', 'approve|verify');
    console.log(JSON.stringify(result, null, 1));
  } catch (error) { console.log(JSON.stringify({ok: false, error: error.code ?? 'MAP_ERROR', message: error.message})); process.exitCode = 2; }
}
