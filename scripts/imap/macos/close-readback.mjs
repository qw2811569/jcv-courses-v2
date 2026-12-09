#!/usr/bin/env node
// JC-124 (12/6 r2): read-only next-day readback for ONE natural ledger-close slot. Writes nothing.
//   node close-readback.mjs --logs <abs> --ledger <abs> --code-root <abs> --commit <40hex> --close-date <YYYY-MM-DD Taipei>
//                           --approved <rel>=<sha256> (exactly the four CLOSE_SOURCES, from the reviewed card)
// C4: candidates are chosen by FILE NAME first (this slot's UTC minute + "-ledger-close-<pid>.json"); only those are
//     parsed. Another date's or a watchdog's damaged record is never opened; a damaged/missing/duplicate record for
//     THIS slot is a stop, never skipped.
// C3: success needs approved SHA == launch.loadedSources == bytes now in the trusted code root, for all four files.
// P1: written must be exactly true and writeChecks.bornInLaunch exactly true; "unknown" and "confirmed not written"
//     are reported apart. Exit 0 only for a verified write by the approved code.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const CLOSE_SOURCES = ['scripts/imap/macos/production-macos.mjs', 'lecture/新手投資講座/industry-map/ledger/daily.mjs',
  'lecture/新手投資講座/industry-map/ledger/store.mjs', 'lecture/新手投資講座/industry-map/ledger/accepted-snapshot.mjs'];
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const previousDate = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };

export function readback({ logsDir, ledgerRoot, codeRoot, commit, closeDate, approved }) {
  const reasons = [];
  const stop = (state, extra = {}) => ({ ok: false, state, reasons: [...reasons, ...(extra.reasons ?? [])], ...extra });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(closeDate ?? '')) return stop('usage', { reasons: ['bad_close_date'] });
  if (!approved || CLOSE_SOURCES.some(rel => !/^[a-f0-9]{64}$/.test(approved[rel] ?? '')) || Object.keys(approved).length !== CLOSE_SOURCES.length) return stop('usage', { reasons: ['approved_sha_set_incomplete'] });
  const asOfDate = previousDate(closeDate);
  const slotStart = Date.parse(`${closeDate}T00:05:00+08:00`);
  const utc = new Date(slotStart).toISOString(); // e.g. 2026-12-06T16:05:00.000Z
  const prefix = utc.slice(0, 16).replace(':', '-'); // 2026-12-06T16-05
  const nameRe = new RegExp(`^${prefix}-\\d{2}-\\d{3}Z-ledger-close-\\d+\\.json$`);
  let names;
  try { names = fs.readdirSync(path.join(logsDir, 'launches')); } catch (error) { return stop('unknown', { reasons: ['launches_dir_unreadable:' + (error.code ?? 'ERROR')] }); }
  const candidates = names.filter(n => nameRe.test(n));
  if (candidates.length === 0) return stop('no_record', { reasons: ['no_launch_record_for_slot'] });
  if (candidates.length > 1) return stop('ambiguous', { reasons: ['multiple_launch_records_for_slot'], candidates });
  let L;
  try { L = JSON.parse(fs.readFileSync(path.join(logsDir, 'launches', candidates[0]))); }
  catch (error) { return stop('unknown', { reasons: ['launch_record_unreadable:' + (error.code ?? error.name)], record: candidates[0] }); }
  const t = Date.parse(L.startedAt ?? '');
  if (L.schema !== 'imap.macos-launch/v1' || L.mode !== 'ledger-close') reasons.push('not_a_ledger_close_record');
  if (!(t >= slotStart && t < slotStart + 60000)) reasons.push('started_outside_slot');
  if (!(Date.parse(L.finishedAt ?? '') >= t)) reasons.push('no_finish_time');
  if (L.exitCode !== 0) reasons.push('exit_' + L.exitCode);
  if (L.asOfDate !== asOfDate || L.expectedAsOfDate !== asOfDate) reasons.push('as_of_date_mismatch');
  if (L.codeCommit !== commit) reasons.push('code_commit_mismatch');
  let realRoot = null; try { realRoot = fs.realpathSync(codeRoot); } catch { /* missing */ }
  if (!realRoot || realRoot !== codeRoot || L.codeRoot !== codeRoot) reasons.push('code_root_mismatch');
  const sources = {};
  for (const rel of CLOSE_SOURCES) {
    let disk = null; try { disk = sha(fs.readFileSync(path.join(codeRoot, rel))); } catch { /* missing */ }
    const loaded = L.loadedSources?.[rel] ?? null;
    sources[rel] = { approved: approved[rel], loaded, disk, ok: loaded === approved[rel] && disk === approved[rel] };
    if (!sources[rel].ok) reasons.push('source_not_approved:' + rel);
  }
  if (Object.keys(L.loadedSources ?? {}).length !== CLOSE_SOURCES.length) reasons.push('loaded_sources_set_mismatch');
  // Write state, three ways.
  let writeState;
  if (L.written === true && L.writeOutcome === 'created' && L.writeChecks?.bornInLaunch === true) writeState = 'written';
  else if (L.written === false) writeState = 'confirmed_not_written';
  else writeState = 'unknown';
  if (writeState !== 'written') reasons.push('write_' + writeState + (L.writeReasons?.length ? ':' + L.writeReasons.join('+') : ''));
  let file = null;
  if (writeState === 'written') {
    try {
      const p = path.join(ledgerRoot, 'daily', L.sha256 + '.json'); const st = fs.lstatSync(p);
      if (!st.isFile() || st.isSymbolicLink()) throw Object.assign(new Error('not regular'), { code: 'NOT_REGULAR' });
      const b = fs.readFileSync(p); const d = JSON.parse(b); const g = Date.parse(d.generatedAt ?? '');
      file = { shaOk: sha(b) === L.sha256, schemaOk: d.schema === 'imap.daily-blindspot/v1', asOfDate: d.asOfDate, generatedInLaunch: g >= t && g <= Date.parse(L.finishedAt), reportStatus: d.reportStatus };
      if (!file.shaOk || !file.schemaOk || file.asOfDate !== asOfDate || !file.generatedInLaunch) reasons.push('daily_file_mismatch');
    } catch (error) { reasons.push('daily_file_unreadable:' + (error.code ?? error.name)); }
  }
  return { ok: reasons.length === 0, state: reasons.length === 0 ? 'verified_write_by_approved_code' : writeState === 'written' ? 'stop' : writeState, reasons,
    record: candidates[0], asOfDate, writeState, written: L.written ?? null, writeOutcome: L.writeOutcome ?? null, writeReasons: L.writeReasons ?? null,
    reportStatus: L.reportStatus ?? null, settlementEvidence: L.settlementEvidence ?? null, marketDay: L.marketDay ?? null,
    publishedMarket: L.publishedMarket ? { releaseId: L.publishedMarket.releaseId, marketTradeDate: L.publishedMarket.marketTradeDate, runDate: L.publishedMarket.runDate } : null,
    otherReportsSameAsOfDate: Array.isArray(L.otherReportsSameAsOfDate) ? L.otherReportsSameAsOfDate.length : null, sources, file };
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2); const arg = f => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : undefined);
  const approved = {}; argv.forEach((a, i) => { if (a === '--approved') { const [rel, h] = String(argv[i + 1]).split('='); approved[rel] = h; } });
  const r = readback({ logsDir: arg('--logs'), ledgerRoot: arg('--ledger'), codeRoot: arg('--code-root'), commit: arg('--commit'), closeDate: arg('--close-date'), approved });
  console.log(JSON.stringify(r, null, 1)); process.exitCode = r.ok ? 0 : 2;
}
