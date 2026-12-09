#!/usr/bin/env node
// JC-124: read-only P4→Ops handoff receipt for ONE producer launch. It never writes, never exports, never fills
// Ops batch fields. Success is reported only when this launch's own record (slot, exit, SHA, attemptId, releaseId)
// links to the engine's attempt receipt, runs/latest.json, release.json manifest, site/current and status.json.
// Anything unlinked is 'unconfirmed'; a held lock or a changed source means 'retry_later' — never "published".
// The daily ledger report is a separate state. Ops rule mirrored for comparison only (jcv-ops 54bfafc6
// imap-ledger/export-events.py::daily_ready): schema imap.daily-blindspot/v1, file name == sha256(bytes) and
// asOfDate == Taipei(T) - 1 civil day. Ops remains the authority and fills the real batch id / manifest.
// Usage: node handoff.mjs --config <abs> --expect-slot <YYYY-MM-DDTHH:MM Taipei> --export-at <ISO instant>
//   The launch record is selected by the expected slot (never "newest file"): exactly one live record whose
//   runDate/slot match and whose startedAt lies inside that slot's window; none or several => stop (unconfirmed).
//   Optional --launch <file> must then be that same record.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadProducerConfig, RELEASE_MARKER } from './producer-config.mjs';
import { taipeiParts, SLOT_TOLERANCE_SECONDS } from './slots.mjs';

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const readJson = p => { try { const b = fs.readFileSync(p); return { bytes: b, value: JSON.parse(b) }; } catch { return null; } };
export function previousCalendarDate(instant) {
  const d = taipeiParts(instant).date; const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10);
}
/** Non-blocking probe of the engine's run.lock (opens the existing file read-only via flock; writes nothing). */
function runLockHeld(c) {
  const lock = path.join(c.dataRoot, 'state/run.lock');
  if (!fs.existsSync(lock)) return false;
  const r = spawnSync(c.flock, ['--nonblock', '--conflict-exit-code', '75', lock, '/usr/bin/true'], { encoding: 'utf8' });
  return r.status === 75 ? true : r.status === 0 ? false : null;
}

/** Select the single live launch record for an expected Taipei slot "YYYY-MM-DDTHH:MM". */
export function launchForSlot(c, expectSlot) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(expectSlot ?? '');
  if (!m) return { file: null, reason: 'bad_expect_slot' };
  const start = Date.parse(`${m[1]}T${m[2]}:00+08:00`);
  const dir = path.join(c.logsDir, 'launches');
  const hits = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(n => n.endsWith('.json')).map(n => ({ file: path.join(dir, n), v: readJson(path.join(dir, n))?.value }))
    .filter(x => x.v?.schema === 'imap.macos-launch/v1' && x.v.mode === 'live' && x.v.runDate === m[1] && x.v.slot === m[2]
      && Date.parse(x.v.startedAt) >= start && Date.parse(x.v.startedAt) < start + SLOT_TOLERANCE_SECONDS * 1000);
  if (hits.length === 0) return { file: null, reason: 'no_launch_record_for_slot' };
  if (hits.length > 1) return { file: null, reason: 'multiple_launch_records_for_slot' };
  return { file: hits[0].file, reason: null };
}

export function handoff(c, launchFile, exportAt, { expectSlot } = {}) {
  const why = [];
  if (expectSlot !== undefined) {
    const pick = launchForSlot(c, expectSlot);
    if (pick.reason) why.push(pick.reason);
    if (launchFile && pick.file && fs.realpathSync(launchFile) !== fs.realpathSync(pick.file)) why.push('launch_record_not_the_expected_slot');
    launchFile = launchFile ?? pick.file;
  }
  const launchRec = launchFile ? readJson(launchFile) : null; const L = launchRec?.value ?? null;
  const lockHeld = runLockHeld(c); const writer = fs.existsSync(path.join(c.ledgerRoot, '.writer'));
  if (lockHeld !== false) why.push(lockHeld ? 'run_lock_held' : 'run_lock_unknown');
  if (writer) why.push('ledger_writer_present');
  if (!L || L.schema !== 'imap.macos-launch/v1' || L.mode !== 'live') why.push('no_live_launch_record');
  if (L && (L.exitCode !== 0 || L.status !== 'LOCAL_PUBLISHED')) why.push('launch_not_published');
  if (L && (L.codeCommit !== c.codeCommit || L.dataRoot !== c.dataRoot)) why.push('config_changed_since_launch');
  const marker = readJson(path.join(c.codeRoot, RELEASE_MARKER));
  if (L && marker?.value?.commit !== L.codeCommit) why.push('code_root_commit_mismatch');
  const releaseId = L?.releaseId ?? null; const attemptId = L?.attemptId ?? null;
  const finish = attemptId ? readJson(path.join(c.dataRoot, 'runs/attempts', attemptId + '-finish.json')) : null;
  if (!finish || finish.value?.report?.releaseId !== releaseId || finish.value?.report?.status !== 'LOCAL_PUBLISHED') why.push('attempt_receipt_mismatch');
  const latest = readJson(path.join(c.dataRoot, 'runs/latest.json'));
  if (latest?.value?.attemptId !== attemptId) why.push('latest_is_another_attempt');
  const status = readJson(path.join(c.dataRoot, 'site/status.json'));
  let current = null; try { current = fs.readlinkSync(path.join(c.dataRoot, 'site/current')).replace(/^releases\//, ''); } catch { /* none */ }
  if (current !== releaseId) why.push('site_current_differs');
  if (status?.value?.activeReleaseId !== releaseId || status?.value?.status !== 'normal') why.push('status_differs');
  const release = releaseId ? readJson(path.join(c.dataRoot, 'site/releases', releaseId, 'release.json')) : null;
  if (!release || release.value.releaseId !== releaseId) why.push('release_json_missing_or_mismatch');
  const manifest = release ? Object.entries(release.value.files ?? {}).map(([file, meta]) => {
    let actual = null; try { const b = fs.readFileSync(path.join(c.dataRoot, 'site/releases', releaseId, file)); actual = { bytes: b.length, sha256: sha(b) }; } catch { /* missing */ }
    return { file, expectedBytes: meta.bytes, expectedSha256: meta.sha256, match: !!actual && actual.bytes === meta.bytes && actual.sha256 === meta.sha256 };
  }) : [];
  if (!manifest.length || !manifest.every(r => r.match)) why.push('manifest_mismatch');
  const retry = why.some(w => ['run_lock_held', 'run_lock_unknown', 'ledger_writer_present'].includes(w));
  const marketState = why.length === 0 ? 'published_this_launch' : retry ? 'retry_later' : 'unconfirmed';

  // Daily report for THIS launch: hash-named file, same run date, generated inside this launch's window.
  const dailyDir = path.join(c.ledgerRoot, 'daily');
  const dailies = (fs.existsSync(dailyDir) ? fs.readdirSync(dailyDir) : []).filter(n => n.endsWith('.json') && !n.startsWith('.')).map(name => {
    const b = fs.readFileSync(path.join(dailyDir, name)); let v = {}; try { v = JSON.parse(b); } catch { /* unreadable */ }
    return { file: name, sha256: sha(b), nameMatchesHash: name === sha(b) + '.json', schema: v.schema ?? null, asOfDate: v.asOfDate ?? null, reportStatus: v.reportStatus ?? null, generatedAt: v.generatedAt ?? null };
  });
  const inWindow = d => L && Date.parse(d.generatedAt) >= Date.parse(L.startedAt) && Date.parse(d.generatedAt) <= Date.parse(L.finishedAt);
  const forThisLaunch = dailies.filter(d => d.schema === 'imap.daily-blindspot/v1' && d.nameMatchesHash && L && d.asOfDate === L.runDate && inWindow(d));
  // JC-45 adoption-intent events (the single HA-approved pre-lock exception) are counted separately: they are
  // neither a daily report nor an export batch.
  const intentDir = path.join(c.ledgerRoot, 'adoption-intent');
  const intents = (fs.existsSync(intentDir) ? fs.readdirSync(intentDir) : []).filter(n => n.endsWith('.json') && !n.startsWith('.')).map(name => {
    const b = fs.readFileSync(path.join(intentDir, name)); let v = {}; try { v = JSON.parse(b); } catch { /* unreadable */ }
    return { file: name, sha256: sha(b), nameMatchesHash: name === sha(b) + '.json', requestedAt: v.requestedAt ?? null };
  });
  const intentsThisLaunch = intents.filter(d => L && Date.parse(d.requestedAt) >= Date.parse(L.startedAt) && Date.parse(d.requestedAt) <= Date.parse(L.finishedAt));
  const required = previousCalendarDate(exportAt);
  const qualifying = dailies.filter(d => d.schema === 'imap.daily-blindspot/v1' && d.nameMatchesHash && d.asOfDate === required);
  return {
    schema: 'imap.macos-handoff/v2', kind: 'read-only receipt (not an export)',
    expectSlot: expectSlot ?? null,
    launch: L ? { record: launchFile, slot: L.slot ?? null, runDate: L.runDate ?? null, exitCode: L.exitCode, status: L.status, codeCommit: L.codeCommit, attemptId, releaseId, startedAt: L.startedAt ?? null, finishedAt: L.finishedAt ?? null } : null,
    market: {
      state: marketState, reasons: why,
      runStatus: latest?.value?.status ?? null, latestAttemptId: latest?.value?.attemptId ?? null, scope: L?.scope ?? null,
      fullMarketTradeDate: release?.value?.fullMarketTradeDate ?? null, marketTradeDate: release?.value?.marketTradeDate ?? null,
      releaseJsonSha256: release ? sha(release.bytes) : null, manifest, siteCurrent: current,
      statusActiveReleaseId: status?.value?.activeReleaseId ?? null, statusSha256: status ? sha(status.bytes) : null
    },
    dailyReport: {
      state: forThisLaunch.length ? 'written_by_this_launch' : 'not_found_for_this_launch',
      forThisLaunch, sameDateOther: dailies.filter(d => L && d.asOfDate === L.runDate && !forThisLaunch.includes(d))
    },
    adoptionIntents: { thisLaunch: intentsThisLaunch, totalInLedger: intents.length, note: 'JC-45 pre-lock intent events (HA 12/5 02:0x exception); not a daily report, not an export batch' },
    opsExport: {
      exportAt: exportAt.toISOString(), requiredAsOfDate: required,
      p4Comparison: writer ? 'ledger_busy' : qualifying.length ? 'input_present' : 'no_matching_daily_report',
      qualifyingDaily: qualifying.map(d => ({ file: d.file, sha256: d.sha256, reportStatus: d.reportStatus })),
      batchId: null, manifestSha256: null, exportedBatchCount: null, filledBy: 'Ops (P4 never fills batch fields or counts)'
    },
    locks: { runLockHeld: lockHeld, ledgerWriterMarkerPresent: writer,
      rule: 'producer holds dataRoot/state/run.lock for the whole run including the ledger sidecar; every ledger write holds ledgerRoot/.writer (busy => nothing written); Ops collect refuses while .writer exists and must not run inside a producer or ledger-close slot' }
  };
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const arg = f => (process.argv.includes(f) ? process.argv[process.argv.indexOf(f) + 1] : undefined);
  try {
    const at = new Date(arg('--export-at')); if (!Number.isFinite(at.getTime()) || !arg('--expect-slot')) throw Object.assign(new Error('--expect-slot and --export-at required'), { code: 'IMAP_MACOS_USAGE' });
    const result = handoff(loadProducerConfig(arg('--config')), arg('--launch'), at, { expectSlot: arg('--expect-slot') });
    console.log(JSON.stringify(result, null, 1)); if (result.market.state !== 'published_this_launch') process.exitCode = 2;
  } catch (error) { console.log(JSON.stringify({ status: 'REFUSED', reasonCode: error.code ?? 'IMAP_MACOS_HANDOFF', message: error.message })); process.exitCode = 4; }
}
