#!/usr/bin/env node
// JC-124 (12/6 r2): HA helper to switch ONLY tw.jcv.imap.ledger-close between two installed releases, and to
// roll it back from any intermediate state. It never touches producer/watchdog, data, ledger, locks or logs,
// never kickstarts, never kills a running job.
//
//   node close-swap.mjs swap     --old-root <abs> --new-root <abs> --new-config <abs> --old-plist-sha <hex>
//                                --backup <abs plist copy> --new-plist <abs rendered plist> --data-root <abs> --flock <abs>
//   node close-swap.mjs rollback --old-root <abs> --old-plist-sha <hex> --backup <abs plist copy>
//   node close-swap.mjs state
//
// Every irreversible step re-reads the Taipei clock, in-flight processes, run.lock and the ledger .writer
// immediately before it runs (C2). Label state is three-valued: loaded / absent / error (C1); an error or an
// in-flight job stops the script with the current state preserved, it is never treated as success.
// Exit: 0 done (swapped / restored / already old); 2 not swapped, old close job POSITIVELY verified in place (oldVerified:true);
// 3 stop: old not verified (query error, label absent without a verified backup, restore failed) - state reported, HA stops.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { taipeiParts } from './slots.mjs';

export const LABEL = 'tw.jcv.imap.ledger-close';
export const SWAP_WINDOW = { startMinute: 21 * 60, endMinute: 23 * 60 + 50 };
export const WATCHDOG_GUARD_MINUTES = [3, 4, 5, 6, 7, 33, 34, 35, 36, 37];
export const MIN_MINUTES_BEFORE_CLOSE = 15;
export const MIN_SECONDS_BEFORE_CLOSE = MIN_MINUTES_BEFORE_CLOSE * 60;
const LAUNCHCTL_NOT_FOUND = 113;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

/** C2: only 21:00:00–23:50:00 Taipei, never in a watchdog minute, and at least 900 real seconds before the next
 * 00:05:00 (counted with seconds: 23:50:00 leaves exactly 900 s and is the last allowed instant; 23:50:01 is refused). */
export function swapClock(now) {
  const t = taipeiParts(now); const minute = t.hour * 60 + t.minute; const second = minute * 60 + t.second;
  const closeSecond = (24 * 60 + 5) * 60; const day = 24 * 3600;
  const untilCloseSeconds = ((closeSecond - second) % day + day) % day;
  const base = { taipei: t, untilCloseSeconds };
  if (minute < SWAP_WINDOW.startMinute || second > SWAP_WINDOW.endMinute * 60) return { ok: false, reason: 'outside_swap_window', ...base };
  if (WATCHDOG_GUARD_MINUTES.includes(t.minute)) return { ok: false, reason: 'watchdog_minute', ...base };
  if (untilCloseSeconds < MIN_SECONDS_BEFORE_CLOSE) return { ok: false, reason: 'too_close_to_0005', ...base };
  return { ok: true, ...base };
}

/** loaded / absent / error. Only launchctl's explicit "not found" (113) is "absent". */
export function queryLabel(deps) {
  const r = deps.launchctl(['print', `${deps.domain}/${LABEL}`]);
  if (r.status === LAUNCHCTL_NOT_FOUND) return { state: 'absent' };
  if (r.status !== 0) return { state: 'error', status: r.status };
  const out = String(r.stdout ?? '');
  const m = /\n\s*arguments = \{\n([\s\S]*?)\n\s*\}/.exec('\n' + out);
  const args = m ? m[1].split('\n').map(s => s.trim()).filter(Boolean) : null;
  const state = /\n\s*state = ([a-z ]+)/.exec('\n' + out)?.[1]?.trim() ?? null;
  const runs = Number(/\n\s*runs = (\d+)/.exec('\n' + out)?.[1] ?? NaN);
  return { state: 'loaded', jobState: state, running: state === 'running', args, runs };
}
const pointsTo = (q, root) => Array.isArray(q.args) && q.args[1] === path.join(root, 'scripts/imap/macos/production-macos.mjs') && q.args[2] === 'ledger-close';

/** Static checks on a rendered close plist (our own launchd.mjs output). */
export function plistOk(bytes, root, config) {
  const x = String(bytes);
  const reasons = [];
  if (!/<key>Label<\/key>\s*<string>tw\.jcv\.imap\.ledger-close<\/string>/.test(x)) reasons.push('label');
  if (!/<key>RunAtLoad<\/key>\s*<false\/>/.test(x)) reasons.push('run_at_load');
  if (/<key>KeepAlive<\/key>/.test(x) || /<key>WatchPaths<\/key>/.test(x)) reasons.push('extra_trigger');
  const cal = /<key>StartCalendarInterval<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(x)?.[1] ?? '';
  if ((cal.match(/<dict>/g) ?? []).length !== 1 || !/<key>Hour<\/key>\s*<integer>0<\/integer>/.test(cal) || !/<key>Minute<\/key>\s*<integer>5<\/integer>/.test(cal)) reasons.push('calendar');
  if (!x.includes(`<string>${path.join(root, 'scripts/imap/macos/production-macos.mjs')}</string>`)) reasons.push('entry');
  if (config && !x.includes(`<string>${config}</string>`)) reasons.push('config');
  return reasons;
}
function install(deps, src, expectSha) {
  const bytes = deps.fs.readFileSync(src);
  if (expectSha && sha(bytes) !== expectSha) throw Object.assign(new Error('source plist sha mismatch'), { code: 'PLIST_SHA' });
  const tmp = deps.agentsPlist + '.jc124-' + crypto.randomUUID();
  deps.fs.writeFileSync(tmp, bytes, { flag: 'wx', mode: 0o600 });
  deps.fs.renameSync(tmp, deps.agentsPlist);
  if (sha(deps.fs.readFileSync(deps.agentsPlist)) !== sha(bytes)) throw Object.assign(new Error('installed plist differs'), { code: 'PLIST_READBACK' });
}
function journal(deps, step, value = {}) {
  const row = { at: new Date().toISOString(), step, ...value }; // wall clock for the journal; gating uses deps.now()
  deps.log.push(row);
  if (deps.journalFile) try { deps.fs.appendFileSync(deps.journalFile, JSON.stringify(row) + '\n', { mode: 0o600 }); } catch { row.journalWritten = false; }
  return row;
}

/** C1: restore the backed-up old plist from whatever state the label is in. */
export function rollback(opts, deps) {
  const q = queryLabel(deps); journal(deps, 'rollback:query', { state: q.state, running: q.running ?? null, status: q.status ?? null, args: q.args ?? null });
  if (q.state === 'error') return { code: 3, result: 'stop_query_error', state: q };
  if (q.state === 'loaded' && q.running) return { code: 3, result: 'stop_job_running', state: q };
  if (q.state === 'loaded') {
    let installedSha = null; try { installedSha = sha(deps.fs.readFileSync(deps.agentsPlist)); } catch { /* missing */ }
    if (pointsTo(q, opts.oldRoot) && installedSha === opts.oldPlistSha) return { code: 0, result: 'already_old', state: q };
    const r = deps.launchctl(['bootout', `${deps.domain}/${LABEL}`]); journal(deps, 'rollback:bootout', { status: r.status });
    const q2 = queryLabel(deps); journal(deps, 'rollback:query-after-bootout', { state: q2.state });
    if (q2.state !== 'absent') return { code: 3, result: q2.state === 'loaded' ? 'stop_cannot_unload' : 'stop_query_error', state: q2 };
  }
  try { install(deps, opts.backup, opts.oldPlistSha); journal(deps, 'rollback:installed-backup'); }
  catch (error) { journal(deps, 'rollback:install-failed', { code: error.code ?? 'ERROR' }); return { code: 3, result: 'stop_restore_install_failed', error: error.code ?? 'ERROR' }; }
  const b = deps.launchctl(['bootstrap', deps.domain, deps.agentsPlist]); journal(deps, 'rollback:bootstrap', { status: b.status });
  const q3 = queryLabel(deps); journal(deps, 'rollback:query-after-bootstrap', { state: q3.state, args: q3.args ?? null, running: q3.running ?? null });
  const plist = plistOk(deps.fs.readFileSync(deps.agentsPlist), opts.oldRoot);
  if (q3.state === 'loaded' && pointsTo(q3, opts.oldRoot) && !q3.running && plist.length === 0) return { code: 0, result: 'restored_old', state: q3 };
  return { code: 3, result: 'stop_restore_unverified', state: q3, plist };
}

/** Pre-irreversible-step gate (re-run, never reused): clock, in-flight, run.lock, .writer. */
function gate(deps) {
  const clock = swapClock(deps.now());
  if (!clock.ok) return { ok: false, reason: clock.reason, taipei: clock.taipei };
  const busy = deps.inflight();
  if (!busy.ok) return { ok: false, reason: busy.reason };
  return { ok: true, taipei: clock.taipei };
}

/** Positive check that the OLD close job is what launchd has: loaded, entry under oldRoot, installed plist == old SHA
 * and statically valid (RunAtLoad=false, 00:05 only). */
export function verifyOld(opts, deps) {
  const q = queryLabel(deps);
  let installed = null; try { installed = deps.fs.readFileSync(deps.agentsPlist); } catch { /* missing */ }
  const ok = q.state === 'loaded' && pointsTo(q, opts.oldRoot) && !!installed && sha(installed) === opts.oldPlistSha && plistOk(installed, opts.oldRoot).length === 0;
  return { ok, state: q.state, args: q.args ?? null, running: q.running ?? null };
}
/** ①: "this run changed nothing" is not "old is in place". Every non-swapped outcome ends with a positive
 * old-label check. Verified old => exit 2 kept_current (oldVerified:true). Label absent with a SHA-verified backup
 * => restore via rollback(). Query error / anything else => exit 3 stop, state reported, nothing guessed. */
export function swap(opts, deps) {
  const r = swapInner(opts, deps);
  if (r.result === 'swapped') return r;
  if (r.rollback) return { ...r, oldVerified: r.rollback.result === 'restored_old' || r.rollback.result === 'already_old', code: r.rollback.code === 0 ? (r.code === 3 ? 3 : 2) : 3 };
  const v = verifyOld(opts, deps); journal(deps, 'swap:verify-old-after-no-change', v);
  if (v.ok) return { ...r, code: 2, result: 'kept_current', oldVerified: true, labelState: v };
  let backupSha = null; try { backupSha = sha(deps.fs.readFileSync(opts.backup)); } catch { /* missing */ }
  if (v.state === 'absent' && backupSha === opts.oldPlistSha) {
    const rb = rollback(opts, deps);
    return { ...r, code: rb.code === 0 ? 2 : 3, result: rb.code === 0 ? 'restored_old_from_absent' : 'stop_restore_from_absent_failed', oldVerified: rb.code === 0, labelState: v, rollback: rb };
  }
  return { ...r, code: 3, result: 'stop_old_not_verified', oldVerified: false, labelState: v };
}
function swapInner(opts, deps) {
  // Static preconditions (do not change anything).
  let backupSha = null, installedSha = null;
  try { backupSha = sha(deps.fs.readFileSync(opts.backup)); } catch { /* missing */ }
  try { installedSha = sha(deps.fs.readFileSync(deps.agentsPlist)); } catch { /* missing */ }
  if (backupSha !== opts.oldPlistSha) return { code: 2, result: 'kept_current', reason: 'backup_sha_mismatch' };
  if (installedSha !== opts.oldPlistSha) return { code: 2, result: 'kept_current', reason: 'installed_plist_not_old' };
  const planned = plistOk(deps.fs.readFileSync(opts.newPlist), opts.newRoot, opts.newConfig);
  if (planned.length) return { code: 2, result: 'kept_current', reason: 'new_plist_invalid', plist: planned };
  const q0 = queryLabel(deps); journal(deps, 'swap:query', { state: q0.state, args: q0.args ?? null });
  if (q0.state !== 'loaded' || q0.running || !pointsTo(q0, opts.oldRoot)) return { code: 2, result: 'kept_current', reason: q0.state === 'error' ? 'query_error' : q0.running ? 'job_running' : 'label_not_old', state: q0 };
  // C2: re-check immediately before the first irreversible step.
  const g1 = gate(deps); journal(deps, 'swap:gate-before-bootout', g1);
  if (!g1.ok) return { code: 2, result: 'kept_current', reason: g1.reason };
  const r = deps.launchctl(['bootout', `${deps.domain}/${LABEL}`]); journal(deps, 'swap:bootout', { status: r.status });
  const q1 = queryLabel(deps); journal(deps, 'swap:query-after-bootout', { state: q1.state });
  if (q1.state === 'loaded' && pointsTo(q1, opts.oldRoot)) return { code: 2, result: 'kept_current', reason: 'bootout_did_not_unload' };
  if (q1.state !== 'absent') return { code: 3, result: 'rolled_back_after_unknown_unload', rollback: rollback(opts, deps) };
  // Still safe to proceed? Otherwise restore the old job now (the current state is "only old unloaded").
  const g2 = gate(deps); journal(deps, 'swap:gate-before-install', g2);
  if (!g2.ok) { const rb = rollback(opts, deps); return { code: rb.code === 0 ? 2 : 3, result: 'kept_current_after_restore', reason: g2.reason, rollback: rb }; }
  try { install(deps, opts.newPlist, null); journal(deps, 'swap:installed-new'); }
  catch (error) { journal(deps, 'swap:install-failed', { code: error.code ?? 'ERROR' }); const rb = rollback(opts, deps); return { code: 3, result: 'rolled_back_install_failed', rollback: rb }; }
  const b = deps.launchctl(['bootstrap', deps.domain, deps.agentsPlist]); journal(deps, 'swap:bootstrap', { status: b.status });
  const q2 = queryLabel(deps); journal(deps, 'swap:query-after-bootstrap', { state: q2.state, args: q2.args ?? null, runs: q2.runs ?? null });
  if (q2.state === 'loaded' && pointsTo(q2, opts.newRoot) && !q2.running && q2.args?.at(-1) === opts.newConfig) return { code: 0, result: 'swapped', state: q2 };
  const rb = rollback(opts, deps); return { code: 3, result: 'rolled_back_new_not_verified', state: q2, rollback: rb };
}

function realDeps({ dataRoot, flock } = {}) {
  const uid = process.getuid();
  return {
    domain: `gui/${uid}`, agentsPlist: path.join(os.homedir(), 'Library/LaunchAgents', LABEL + '.plist'), fs, log: [], now: () => new Date(),
    launchctl: args => { const r = spawnSync('/bin/launchctl', args, { encoding: 'utf8' }); return { status: r.status ?? 1, stdout: r.stdout ?? '' }; },
    inflight: () => {
      const p = spawnSync('/usr/bin/pgrep', ['-f', 'production-macos|ledger/daily.mjs|run-live.mjs'], { encoding: 'utf8' });
      if (p.status === 0) return { ok: false, reason: 'process_in_flight' };
      if (p.status !== 1) return { ok: false, reason: 'pgrep_error' };
      const l = spawnSync(flock, ['-n', '-E', '75', path.join(dataRoot, 'state/run.lock'), '/usr/bin/true']);
      if (l.status !== 0) return { ok: false, reason: l.status === 75 ? 'run_lock_held' : 'run_lock_unknown' };
      try { fs.lstatSync(path.join(dataRoot, 'prediction-ledger/.writer')); return { ok: false, reason: 'ledger_writer_present' }; }
      catch (error) { if (error.code !== 'ENOENT') return { ok: false, reason: 'ledger_writer_unknown' }; }
      return { ok: true };
    }
  };
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2); const arg = f => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : undefined);
  const opts = { oldRoot: arg('--old-root'), newRoot: arg('--new-root'), newConfig: arg('--new-config'), oldPlistSha: arg('--old-plist-sha'), backup: arg('--backup'), newPlist: arg('--new-plist') };
  const deps = realDeps({ dataRoot: arg('--data-root'), flock: arg('--flock') });
  if (opts.backup) deps.journalFile = path.join(path.dirname(opts.backup), 'close-swap-journal.jsonl');
  let result;
  if (argv[0] === 'state') result = { code: 0, state: queryLabel(deps), clock: swapClock(new Date()) };
  else if (argv[0] === 'rollback' && opts.oldRoot && opts.oldPlistSha && opts.backup) result = rollback(opts, deps);
  else if (argv[0] === 'swap' && Object.values(opts).every(Boolean) && arg('--data-root') && arg('--flock')) result = swap(opts, deps);
  else result = { code: 4, result: 'usage' };
  console.log(JSON.stringify({ ...result, journal: deps.log }, null, 1)); process.exitCode = result.code;
}
