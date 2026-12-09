#!/usr/bin/env node
// JC-124: macOS producer entry (replaces the Linux-only run-production.sh on mac-mini; that file stays for jcv-dev).
// Usage (launchd ProgramArguments): <node> <codeRoot>/scripts/imap/macos/production-macos.mjs live|watchdog|ledger-close|check-config --config <abs path>
// - live: only inside a scheduled slot (slots.mjs); then exactly the old production invocation:
//   run-live.mjs --scheduled --run-date <Taipei date> --root <dataRoot> --ledger-root <ledgerRoot> --judgment-bundle-id <id>
//   (--ledger-root pinned from the verified production wrapper in /Volumes/jcv-prod-snapshot/opt-jcv-imap/bin/run-production.sh).
// - watchdog: run.lock (nonblock) + pipeline/watchdog.mjs only; never fetches market data.
// - check-config: validate and print a path summary (no secret values), exit 0.
// Exit codes: engine's own code for live (0 ok / 2 STOP); 3 trigger refused (outside slot); 4 config refused.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadProducerConfig, ConfigError, RUN_LIVE_REL } from './producer-config.mjs';
import { liveSlot, ledgerCloseSlot, hostTimeZoneOk, taipeiParts } from './slots.mjs';

const launcherFile = fileURLToPath(import.meta.url);
const out = value => process.stdout.write(JSON.stringify({ schema: 'imap.macos-launch/v1', ...value }) + '\n');
// JC-124 P4: every launch that got past config validation leaves one immutable launch record, so a handoff can
// bind "this launch" (slot, exit, SHA, attempt, release) instead of trusting runs/latest.json.
function record(c, value) {
  const full = { schema: 'imap.macos-launch/v1', pid: process.pid, ...value };
  try {
    const dir = path.join(c.logsDir, 'launches'); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, `${String(full.startedAt ?? full.at ?? new Date().toISOString()).replace(/[:.]/g, '-')}-${full.mode}-${process.pid}.json`);
    fs.writeFileSync(file, JSON.stringify(full, null, 1) + '\n', { flag: 'wx', mode: 0o600 });
    full.launchRecord = file; full.launchRecordWritten = true;
  } catch (error) { full.launchRecord = null; full.launchRecordWritten = false; full.launchRecordError = typeof error?.code === 'string' ? error.code : 'ERROR'; }
  process.stdout.write(JSON.stringify(full) + '\n');
}

function childEnv(c) {
  return { PATH: `${path.dirname(c.flock)}:/usr/bin:/bin`, HOME: process.env.HOME ?? '/var/empty', TZ: 'Asia/Taipei', LANG: 'en_US.UTF-8',
    IMAP_DATA_ROOT: c.dataRoot, IMAP_LEDGER_ROOT: c.ledgerRoot, IMAP_FINMIND_ENV_FILE: c.finmindEnvFile, PLAYWRIGHT_BROWSERS_PATH: c.browsersPath };
}

async function runChild(c, args, env) {
  const child = spawn(c.node, args, { cwd: c.codeRoot, env, stdio: ['ignore', 'pipe', 'inherit'] });
  let stdout = ''; child.stdout.on('data', b => { stdout += b; process.stdout.write(b); });
  const code = await new Promise(resolve => { child.once('error', () => resolve(127)); child.once('close', (c2, signal) => resolve(signal ? 1 : c2)); });
  let report = null; try { report = JSON.parse(stdout); } catch { /* engine printed nothing parseable */ }
  return { code, report };
}

async function engineLock(c) {
  process.env.PATH = `${path.dirname(c.flock)}:/usr/bin:/bin`;
  const base = path.join(c.codeRoot, 'lecture/新手投資講座/industry-map/pipeline');
  const { withRunLock } = await import(pathToFileURL(path.join(base, 'run-lock.mjs')).href);
  const { safeFailure } = await import(pathToFileURL(path.join(base, 'finmind-credential.mjs')).href);
  return { withRunLock, safeFailure };
}
const writerPresent = c => { try { fs.lstatSync(path.join(c.ledgerRoot, '.writer')); return true; } catch { return false; } };

async function live(c) {
  const now = new Date(); const at = now.toISOString();
  if (!hostTimeZoneOk()) { record(c, { mode: 'live', status: 'REFUSED', reasonCode: 'IMAP_MACOS_HOST_TZ', at, codeCommit: c.codeCommit, exitCode: 3 }); return 3; }
  const slot = liveSlot(now);
  if (!slot.ok) { record(c, { mode: 'live', status: 'REFUSED', reasonCode: slot.reasonCode, taipei: slot.taipei, at, codeCommit: c.codeCommit, exitCode: 3 }); return 3; }
  // JC-124 mac isolation (does not change JC-45): every mac ledger writer (this producer, ledger-close) is
  // serialised by dataRoot/state/run.lock, so a present ledger .writer can only be stale or foreign. Refuse to
  // start rather than let the JC-45 pre-lock adoption-intent append next to it. The lock is never removed.
  if (writerPresent(c)) { record(c, { mode: 'live', status: 'REFUSED', reasonCode: 'IMAP_MACOS_LEDGER_WRITER_PRESENT', slot: slot.slot, runDate: slot.taipei.date, startedAt: at, at, codeCommit: c.codeCommit, dataRoot: c.dataRoot, exitCode: 3 }); return 3; }
  const runDate = slot.taipei.date;
  const args = [path.join(c.codeRoot, RUN_LIVE_REL), '--scheduled', '--run-date', runDate, '--root', c.dataRoot,
    '--ledger-root', c.ledgerRoot, '--judgment-bundle-id', c.judgmentBundleId];
  const { code, report } = await runChild(c, args, childEnv(c));
  record(c, { mode: 'live', status: report?.status ?? 'NO_REPORT', reasonCode: report?.reasonCode ?? null, state: report?.state ?? null, slot: slot.slot, runDate,
    codeCommit: c.codeCommit, codeRoot: c.codeRoot, dataRoot: c.dataRoot, releaseId: report?.releaseId ?? null, attemptId: report?.attemptId ?? null, scope: report?.scope ?? null,
    marketTradeDate: report?.date ?? null, startedAt: at, finishedAt: new Date().toISOString(), exitCode: code });
  return code;
}

// Old jcv-imap-ledger.timer (00:05 every civil day): closes the previous civil day's daily blindspot report,
// which is what the Ops 00:15 export looks for. Unlike the old Persistent=true unit, a late (wake) trigger is
// refused: no back-filled report. No credential is passed (the old unit made /etc/jcv-imap.env inaccessible).
// The ledger store's .writer lock serialises it with the producer's sidecar; if busy, nothing is written.
const DAILY_REL = 'lecture/新手投資講座/industry-map/ledger/daily.mjs';
const CLOSE_SOURCES = ['scripts/imap/macos/production-macos.mjs', DAILY_REL, 'lecture/新手投資講座/industry-map/ledger/store.mjs', 'lecture/新手投資講座/industry-map/ledger/accepted-snapshot.mjs'];
const sha256File = file => { try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); } catch { return null; } };
/** SHA of the exact files this launch loads from codeRoot (proves which code ran, not just which commit was configured). */
const loadedSources = c => Object.fromEntries(CLOSE_SOURCES.map(rel => [rel, sha256File(path.join(c.codeRoot, rel))]));

/** JC-124 close: decide `written` from the child's claim AND an independent re-read of the hash-named file.
 * true  = the child created it under its own writer lock (writeOutcome 'created'), and the file is a regular,
 *         hash-matching imap.daily-blindspot/v1 for the expected asOfDate, generated and born inside this launch;
 * false = the child positively reports nothing new was written (already_present, ledger_busy, unavailable, failed);
 * null  = cannot be confirmed (no/unknown report, abnormal exit, missing/mismatched file, wrong date, outside window). */
/** Filesystem clock reading (birth time of a just-created private temp file in logsDir), so the report's birth
 * time is compared on the same clock that stamped it. null when unavailable. */
function fsClock(c) {
  const file = path.join(c.logsDir, `.fsclock-${process.pid}-${crypto.randomUUID()}`);
  try { fs.writeFileSync(file, '', { flag: 'wx', mode: 0o600 }); const st = fs.statSync(file); return st.birthtimeMs > 0 ? st.birthtimeMs : null; }
  catch { return null; } finally { try { fs.unlinkSync(file); } catch { /* not created */ } }
}
const ioCode = error => (typeof error?.code === 'string' && /^[A-Z0-9_]{1,32}$/.test(error.code) ? error.code : 'ERROR');
/** P1: an unprovable birth time is never a pass (`bornInLaunch` must be exactly true for written=true).
 * P2: any lstat/read/parse failure while re-verifying becomes written=null with an identifiable code only
 *     (no report body, no path); it never escapes and never skips the launch record. `io` is a test seam. */
export function verifyCloseWrite(args) {
  try { return verifyCloseWriteUnsafe(args); }
  catch (error) { return { written: null, writeOutcome: 'unverified', writeReasons: ['verify_io_error'], writeError: ioCode(error), writeChecks: {} }; }
}
function verifyCloseWriteUnsafe({ report, code, ledgerRoot, expectedAsOfDate, startedAt, finishedAt, fsStart = null, fsEnd = null, io = fs }) {
  const reasons = []; const checks = {};
  if (!report || typeof report !== 'object') return { written: null, writeOutcome: 'unverified', writeReasons: ['no_parseable_report'], writeChecks: checks };
  const claimed = report.writeOutcome ?? null;
  if (report.written === false && ['already_present', 'ledger_busy', 'ledger_unavailable', 'write_failed'].includes(claimed)) {
    return { written: false, writeOutcome: claimed, writeReasons: [], writeChecks: checks };
  }
  if (report.written !== true || claimed !== 'created') reasons.push('child_did_not_confirm_creation');
  if (!(code === 0 || (code === 1 && report.reportStatus === 'ledger_failed'))) reasons.push('child_exit_abnormal');
  checks.asOfDateMatches = report.asOfDate === expectedAsOfDate; if (!checks.asOfDateMatches) reasons.push('as_of_date_mismatch');
  const sha = /^[a-f0-9]{64}$/.test(report.sha256 ?? '') ? report.sha256 : null; if (!sha) reasons.push('no_sha256');
  if (sha) {
    const file = path.join(ledgerRoot, 'daily', sha + '.json');
    let st = null;
    try { st = io.lstatSync(file); }
    catch (error) { if (error?.code !== 'ENOENT') { checks.lstatError = ioCode(error); reasons.push('verify_io_error'); } }
    checks.regularFile = !!st && st.isFile() && !st.isSymbolicLink(); if (!checks.regularFile && !checks.lstatError) reasons.push('file_missing_or_not_regular');
    if (checks.regularFile) {
      let bytes;
      try { bytes = io.readFileSync(file); }
      catch (error) { return { written: null, writeOutcome: 'unverified', writeReasons: [...reasons, 'verify_io_error'], writeError: ioCode(error), writeChecks: checks }; } checks.fileSha256Matches = crypto.createHash('sha256').update(bytes).digest('hex') === sha;
      if (!checks.fileSha256Matches) reasons.push('file_hash_mismatch');
      let value = null; try { value = JSON.parse(bytes); } catch { /* unreadable */ }
      checks.schemaOk = value?.schema === 'imap.daily-blindspot/v1'; if (!checks.schemaOk) reasons.push('schema_mismatch');
      checks.fileAsOfDateMatches = value?.asOfDate === expectedAsOfDate; if (!checks.fileAsOfDateMatches) reasons.push('file_as_of_date_mismatch');
      const t0 = Date.parse(startedAt), t1 = Date.parse(finishedAt), g = Date.parse(value?.generatedAt ?? '');
      checks.generatedInLaunch = Number.isFinite(g) && g >= t0 && g <= t1; if (!checks.generatedInLaunch) reasons.push('generated_outside_launch');
      // Birth time must be provable on the filesystem clock (APFS has it). Unknown is NOT a pass (P1).
      const born = st.birthtimeMs > 0 ? st.birthtimeMs : null;
      checks.bornInLaunch = born === null || fsStart === null || fsEnd === null ? null : born >= fsStart - 1000 && born <= fsEnd + 1000;
      if (checks.bornInLaunch === false) reasons.push('file_born_outside_launch');
      if (checks.bornInLaunch === null) reasons.push(born === null ? 'birth_time_unknown' : 'fs_clock_unavailable');
    }
  }
  return reasons.length ? { written: null, writeOutcome: 'unverified', writeReasons: reasons, writeChecks: checks } : { written: true, writeOutcome: 'created', writeReasons: [], writeChecks: checks };
}
/** Other hash-named reports for the same asOfDate already in the ledger (rerun / producer-sidecar history).
 * Listed so a reader can tell a first close from a rerun; they never make this launch's `written` true. */
export function otherReportsForDate(ledgerRoot, asOfDate, ownSha) {
  const dir = path.join(ledgerRoot, 'daily'); const out = [];
  let names = []; try { names = fs.readdirSync(dir).filter(n => /^[a-f0-9]{64}\.json$/.test(n)); } catch { return null; }
  for (const name of names) {
    if (name === ownSha + '.json') continue;
    let v = null; try { v = JSON.parse(fs.readFileSync(path.join(dir, name))); } catch { continue; }
    if (v?.schema === 'imap.daily-blindspot/v1' && v.asOfDate === asOfDate) out.push({ sha256: name.slice(0, -5), generatedAt: v.generatedAt ?? null, reportStatus: v.reportStatus ?? null });
  }
  return out.sort((a, b) => String(a.generatedAt).localeCompare(String(b.generatedAt)));
}

async function ledgerClose(c) {
  const now = new Date(); const at = now.toISOString();
  if (!hostTimeZoneOk()) { record(c, { mode: 'ledger-close', status: 'REFUSED', reasonCode: 'IMAP_MACOS_HOST_TZ', at, codeCommit: c.codeCommit, exitCode: 3 }); return 3; }
  const slot = ledgerCloseSlot(now);
  if (!slot.ok) { record(c, { mode: 'ledger-close', status: 'REFUSED', reasonCode: slot.reasonCode, taipei: slot.taipei, at, codeCommit: c.codeCommit, exitCode: 3 }); return 3; }
  const env = childEnv(c); delete env.IMAP_FINMIND_ENV_FILE; delete env.PLAYWRIGHT_BROWSERS_PATH;
  // Explicit previous civil day from the slot (not recomputed later by the child).
  const args = [path.join(c.codeRoot, DAILY_REL), '--as-of-date', slot.asOfDate, '--root', c.dataRoot, '--ledger-root', c.ledgerRoot];
  const sources = loadedSources(c);
  // Same run.lock as the producer (nonblock): ledger-close never overlaps a producer run on this host.
  const { withRunLock, safeFailure } = await engineLock(c);
  let code, report, fsStart = null;
  try { ({ code, report } = await withRunLock(c.dataRoot, () => { fsStart = fsClock(c); return runChild(c, args, env); })); }
  catch (error) { record(c, { ...safeFailure(error), mode: 'ledger-close', expectedAsOfDate: slot.asOfDate, written: false, writeOutcome: error?.code === 'IMAP_RUN_BUSY' ? 'run_lock_busy' : 'not_started', codeCommit: c.codeCommit, codeRoot: c.codeRoot, loadedSources: sources, startedAt: at, exitCode: 2 }); return 2; }
  const finishedAt = new Date().toISOString();
  const write = verifyCloseWrite({ report, code, ledgerRoot: c.ledgerRoot, expectedAsOfDate: slot.asOfDate, startedAt: at, finishedAt, fsStart, fsEnd: fsClock(c) });
  const ctx = report?.close ?? null;
  let others = null; try { others = otherReportsForDate(c.ledgerRoot, slot.asOfDate, report?.sha256); } catch { others = null; }
  record(c, { mode: 'ledger-close', status: report?.reportStatus ?? 'NO_REPORT', asOfDate: report?.asOfDate ?? null, expectedAsOfDate: slot.asOfDate, sha256: report?.sha256 ?? null,
    ...write, reportStatus: report?.reportStatus ?? null, otherReportsSameAsOfDate: others, childWriteOutcome: report?.writeOutcome ?? null, tempCleanupError: report?.tempCleanupError ?? null,
    // Four facts kept apart (JC-124 12/6): last published market, calendar view of asOfDate, settlement evidence, file write.
    publishedMarket: ctx?.publishedMarket ?? null, marketDay: ctx?.marketDay ?? null, settlementEvidence: ctx?.settlementEvidence ?? null,
    lastSuccessfulFullRunAt: report?.lastSuccessfulFullRunAt ?? null,
    codeCommit: c.codeCommit, codeRoot: c.codeRoot, loadedSources: sources, startedAt: at, finishedAt, exitCode: code });
  return code;
}

async function watchdog(c) {
  process.env.PATH = `${path.dirname(c.flock)}:/usr/bin:/bin`;
  const base = path.join(c.codeRoot, 'lecture/新手投資講座/industry-map/pipeline');
  const { withRunLock } = await import(pathToFileURL(path.join(base, 'run-lock.mjs')).href);
  const { watchdog: run } = await import(pathToFileURL(path.join(base, 'watchdog.mjs')).href);
  const { safeFailure } = await import(pathToFileURL(path.join(base, 'finmind-credential.mjs')).href);
  const at = new Date().toISOString();
  try { const report = await withRunLock(c.dataRoot, () => run({ root: c.dataRoot })); record(c, { ...report, mode: 'watchdog', startedAt: at, exitCode: 0 }); return 0; }
  catch (error) { record(c, { ...safeFailure(error), mode: 'watchdog', startedAt: at, exitCode: 2 }); return 2; }
}

async function main(argv) {
  const mode = argv[0]; const i = argv.indexOf('--config');
  if (!['live', 'watchdog', 'ledger-close', 'check-config'].includes(mode) || i < 0 || !argv[i + 1]) { out({ status: 'REFUSED', reasonCode: 'IMAP_MACOS_USAGE' }); return 4; }
  let c;
  try { c = loadProducerConfig(argv[i + 1], { launcherFile }); }
  catch (error) { out({ mode, status: 'REFUSED', reasonCode: error instanceof ConfigError ? error.code : 'IMAP_MACOS_CONFIG', message: error.message }); return 4; }
  if (mode === 'check-config') {
    out({ mode, status: 'OK', codeRoot: c.codeRoot, codeCommit: c.codeCommit, dataRoot: c.dataRoot, ledgerRoot: c.ledgerRoot, judgmentBundleId: c.judgmentBundleId,
      credential: 'present-0600 (not read)', taipeiNow: taipeiParts(new Date()) });
    return 0;
  }
  return mode === 'live' ? live(c) : mode === 'ledger-close' ? ledgerClose(c) : watchdog(c);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(launcherFile)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => { out({ status: 'REFUSED', reasonCode: 'IMAP_MACOS_INTERNAL', message: String(error?.message ?? error).slice(0, 200) }); process.exitCode = 4; });
}
export { main };
