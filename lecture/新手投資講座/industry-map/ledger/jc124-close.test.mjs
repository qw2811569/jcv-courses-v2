// JC-124 (12/6 close): `written` reflects an actual, verified, lock-held write; market release, calendar
// market day, settlement evidence and file write are reported apart. Synthetic offline fixtures only.
// The same-day / non-carried snapshot acceptance rule is deliberately NOT relaxed: a Saturday full that
// evaluates Friday (runDate != date) is still not a settlement snapshot for Friday, Saturday or Sunday.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile, mkdir, rmdir, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { readRecords, appendRecordResult } from './store.mjs';
import { runLedgerDaily, ledgerSidecar, marketDay, dailyWriteOutcome } from './daily.mjs';
import { readAcceptedSnapshot } from './accepted-snapshot.mjs';
import { ledgerFixture } from './fixtures.mjs';

const count = async (root, kind) => (await readdir(join(root, kind)).catch(() => [])).filter(n => /^[a-f0-9]{64}\.json$/.test(n)).length;
const persisted = async (f, hash) => {
  const bytes = await readFile(join(f.ledgerRoot, 'daily', hash + '.json'), 'utf8');
  assert.equal(sha256(bytes), hash, 'file name is the SHA-256 of its bytes'); return JSON.parse(bytes);
};
// The Saturday 10:00 producer shape seen in production on 12/5: full, market date = Friday, runDate = Saturday.
const saturdayReceipt = f => ({ ...f.receipt, releaseId: '20261205-1000-abcdef12', date: '2026-12-04', runDate: '2026-12-05' });

test('weekday same-day full: accepted from the receipt, written=true only for the created hash-named file', async t => {
  const f = await ledgerFixture({ date: '2026-12-04' }); t.after(f.clean);
  const report = await runLedgerDaily({ ...f, now: '2026-12-05T00:05:04+08:00' });
  assert.equal(report.written, true); assert.equal(report.writeOutcome, 'created');
  assert.equal(report.close.settlementEvidence.accepted, true); assert.equal(report.close.settlementEvidence.source, 'receipt');
  assert.equal(report.close.settlementEvidence.evaluationDate, '2026-12-04');
  assert.deepEqual(report.close.marketDay, { asOfDate: '2026-12-04', calendar: 'ok', isTradeDate: true, lastTradeDateOnOrBefore: '2026-12-04' });
  assert.equal(report.reportStatus, 'complete', 'missing 2027 calendar alone does not interrupt a settled day');
  assert.ok(report.issues.some(i => i.code === 'calendar_unavailable' && i.reason === 'next_year_calendar_missing'));
  // The persisted report keeps its existing schema: no `written`, `writeOutcome`, `close` or `sha256` inside the file.
  const file = await persisted(f, report.sha256);
  for (const key of ['written', 'writeOutcome', 'close', 'sha256']) assert.ok(!(key in file), key);
  const { sha256: _s, written: _w, writeOutcome: _o, close: _c, ...rest } = report;
  assert.equal(canonicalJson(file), canonicalJson(rest));
});

test('Saturday 12/5 and Sunday 12/6 closes: published Friday market is reported, never accepted as a 12/5 or 12/6 snapshot', async t => {
  const f = await ledgerFixture({ date: '2026-12-04' }); t.after(f.clean);
  const friday = await runLedgerDaily({ ...f, now: '2026-12-04T23:59:59+08:00' });
  const predictions = await count(f.ledgerRoot, 'prediction');
  const sat = saturdayReceipt(f);
  // Same 12/5 bytes cannot settle 12/4 either: runDate != date stays stale (no "minus one day" relaxation).
  await assert.rejects(readAcceptedSnapshot(f.root, sat, '2026-12-04'), /stale_snapshot/);
  await assert.rejects(readAcceptedSnapshot(f.root, sat, '2026-12-05'), /stale_snapshot/);
  const saturday = await runLedgerDaily({ ...f, asOfDate: '2026-12-05', now: '2026-12-06T00:05:04+08:00', receipt: sat });
  assert.equal(saturday.written, true); assert.equal(saturday.writeOutcome, 'created');
  assert.equal(saturday.reportStatus, 'interrupted');
  assert.deepEqual(saturday.close.publishedMarket, { status: 'LOCAL_PUBLISHED', scope: 'full', releaseId: '20261205-1000-abcdef12', marketTradeDate: '2026-12-04', runDate: '2026-12-05', historicalReplay: false, receiptSha256: saturday.inputHashes.runReceipt });
  assert.deepEqual(saturday.close.settlementEvidence, { accepted: false, reason: 'stale_snapshot' });
  assert.deepEqual(saturday.close.marketDay, { asOfDate: '2026-12-05', calendar: 'ok', isTradeDate: false, lastTradeDateOnOrBefore: '2026-12-04' });
  assert.equal(saturday.lastSuccessfulFullRunAt, '2026-12-04', 'last accepted snapshot, not the last published market');
  const sunday = await runLedgerDaily({ ...f, asOfDate: '2026-12-06', now: '2026-12-07T00:05:04+08:00', receipt: sat });
  assert.equal(sunday.written, true); assert.equal(sunday.reportStatus, 'interrupted');
  assert.deepEqual(sunday.close.marketDay, { asOfDate: '2026-12-06', calendar: 'ok', isTradeDate: false, lastTradeDateOnOrBefore: '2026-12-04' });
  assert.ok(sunday.issues.some(i => i.code === 'pipeline_stopped'), 'no producer run dated 12/6');
  // Weekend closes add no prediction and no accuracy sample; F/G diagnostics stay per-calendar-day mechanical checks.
  assert.equal(await count(f.ledgerRoot, 'prediction'), predictions);
  assert.equal(saturday.accuracy.n, friday.accuracy.n); assert.equal(sunday.accuracy.n, friday.accuracy.n);
  assert.equal(saturday.independentSamples, friday.independentSamples);
  assert.equal(saturday.diagnostics.undetermined, saturday.diagnostics.registered);
  for (const row of saturday.issues.filter(i => i.code === 'undetermined')) assert.deepEqual(row.reasons, ['missing_snapshot']);
  // The Friday settlement is untouched by the weekend closes (append-only; no prior result rewritten).
  const fridayRows = (await readRecords(f.ledgerRoot, 'reconciliation')).filter(r => r.value.asOfDate === '2026-12-04');
  assert.ok(fridayRows.length > 0 && fridayRows.every(r => r.value.phase !== 'amended'));
});

test('rerun: identical bytes are already_present (written=false); a later rerun is a new file; settlements are not duplicated', async t => {
  const f = await ledgerFixture({ date: '2026-12-04' }); t.after(f.clean);
  await runLedgerDaily({ ...f, now: '2026-12-04T23:59:59+08:00' });
  const opts = { ...f, asOfDate: '2026-12-05', now: '2026-12-06T00:05:04+08:00', receipt: saturdayReceipt(f) };
  const first = await runLedgerDaily(opts);
  const reconciliations = await count(f.ledgerRoot, 'reconciliation'), dailies = await count(f.ledgerRoot, 'daily');
  const same = await runLedgerDaily(opts);
  assert.equal(same.sha256, first.sha256); assert.equal(same.written, false); assert.equal(same.writeOutcome, 'already_present');
  assert.equal(await count(f.ledgerRoot, 'daily'), dailies);
  const later = await runLedgerDaily({ ...opts, now: '2026-12-06T00:05:40+08:00' });
  assert.notEqual(later.sha256, first.sha256); assert.equal(later.written, true);
  assert.equal(await count(f.ledgerRoot, 'reconciliation'), reconciliations, 'rerun reuses the same settlement records');
  assert.equal(later.diagnostics.undetermined, first.diagnostics.undetermined);
});

test('early / historical / failed receipts are not settlement evidence; reasons stay distinct', async t => {
  const f = await ledgerFixture({ date: '2026-12-04' }); t.after(f.clean);
  const run = (receipt, now) => runLedgerDaily({ ...f, asOfDate: '2026-12-07', now, receipt });
  const early = await run({ ...f.receipt, scope: 'critical-early', date: '2026-12-07', runDate: '2026-12-07' }, '2026-12-07T15:11:00+08:00');
  // Existing reason mapping is kept (early_only is its own issue row, the snapshot reason stays missing_snapshot).
  assert.deepEqual(early.close.settlementEvidence, { accepted: false, reason: 'missing_snapshot' });
  assert.ok(early.issues.some(i => i.code === 'early_only')); assert.equal(early.close.publishedMarket.scope, 'critical-early');
  const replay = await run({ ...f.receipt, historicalReplay: true, date: '2026-12-07', runDate: '2026-12-07' }, '2026-12-07T15:12:00+08:00');
  assert.deepEqual(replay.close.settlementEvidence, { accepted: false, reason: 'missing_snapshot' });
  assert.equal(replay.close.publishedMarket.historicalReplay, true);
  const stop = await run({ status: 'STOP', reasonCode: 'FIXTURE_ONLY', runDate: '2026-12-07' }, '2026-12-07T15:13:00+08:00');
  assert.deepEqual(stop.close.settlementEvidence, { accepted: false, reason: 'missing_snapshot' });
  for (const r of [early, replay, stop]) { assert.equal(r.written, true); assert.equal(r.reportStatus, 'interrupted'); }
});

test('market day comes from the approved calendar only: holiday skipped, 2027 not fabricated', () => {
  assert.deepEqual(marketDay('2026-10-11'), { asOfDate: '2026-10-11', calendar: 'ok', isTradeDate: false, lastTradeDateOnOrBefore: '2026-10-08' }, '10-09 and 10-10 are closed');
  assert.deepEqual(marketDay('2026-12-07'), { asOfDate: '2026-12-07', calendar: 'ok', isTradeDate: true, lastTradeDateOnOrBefore: '2026-12-07' });
  assert.deepEqual(marketDay('2027-01-02'), { asOfDate: '2027-01-02', calendar: 'unavailable', isTradeDate: null, lastTradeDateOnOrBefore: null });
});

test('2027 asOfDate without an adopted calendar: report written, no session fabricated', async t => {
  const f = await ledgerFixture({ date: '2026-12-04' }); t.after(f.clean);
  const report = await runLedgerDaily({ ...f, asOfDate: '2027-01-02', now: '2027-01-03T00:05:04+08:00', receipt: saturdayReceipt(f) });
  assert.equal(report.written, true); assert.equal(report.close.marketDay.calendar, 'unavailable');
  assert.equal(report.close.marketDay.lastTradeDateOnOrBefore, null); assert.equal(report.reportStatus, 'interrupted');
});

test('fallback and busy paths: written only for a lock-held, verified failure report; busy/unavailable write nothing', async t => {
  const f = await ledgerFixture({ date: '2026-12-04' }); t.after(f.clean);
  const opts = { ...f, asOfDate: '2026-12-05', now: '2026-12-06T00:05:04+08:00' };
  const failed = await ledgerSidecar(opts, async () => { throw new Error('synthetic ledger failure'); });
  assert.equal(failed.reportStatus, 'ledger_failed'); assert.equal(failed.written, true); assert.equal(failed.writeOutcome, 'created');
  assert.equal((await persisted(f, failed.sha256)).reportStatus, 'ledger_failed');
  const again = await ledgerSidecar(opts, async () => { throw new Error('synthetic ledger failure'); });
  assert.equal(again.written, false); assert.equal(again.writeOutcome, 'already_present');
  await mkdir(join(f.ledgerRoot, '.writer'));
  const busy = await ledgerSidecar(opts); assert.equal(busy.written, false); assert.equal(busy.writeOutcome, 'ledger_busy');
  await rmdir(join(f.ledgerRoot, '.writer'));
  const blocked = join(f.root, 'not-a-dir'); await writeFile(blocked, 'x'); await chmod(blocked, 0o400);
  const unavailable = await ledgerSidecar({ ...opts, ledgerRoot: join(blocked, 'ledger') }, async () => { throw new Error('synthetic'); });
  assert.equal(unavailable.written, false); assert.equal(unavailable.writeOutcome, 'ledger_unavailable');
});

test('r2 P3: final file linked but temp cleanup fails => outcome from the re-verified final file, cleanup error kept', async t => {
  const f = await ledgerFixture({ date: '2026-12-04' }); t.after(f.clean);
  const eio = async () => { throw Object.assign(new Error('synthetic unlink'), { code: 'EIO' }); };
  const value = { schema: 'imap.daily-blindspot/v1', asOfDate: '2026-12-06', generatedAt: '2026-12-07T00:05:04.000+08:00', reportStatus: 'interrupted' };
  const r = await appendRecordResult(f.ledgerRoot, 'daily', value, { unlink: eio });
  assert.equal(r.created, true); assert.equal(r.cleanupError.code, 'EIO');
  assert.equal(sha256(await readFile(join(f.ledgerRoot, 'daily', r.hash + '.json'))), r.hash, 'final file kept, not deleted');
  // A real link failure is still thrown (nothing claimed written).
  await assert.rejects(appendRecordResult(f.ledgerRoot, 'daily', { ...value, generatedAt: 'x' }, { link: async () => { throw Object.assign(new Error('l'), { code: 'EIO' }); } }), /l/);
  // Mapping used by both the normal path and the fallback.
  assert.deepEqual(dailyWriteOutcome({ created: true, verified: true, cleanupError: r.cleanupError }), { written: true, writeOutcome: 'created', tempCleanupError: 'EIO' });
  assert.deepEqual(dailyWriteOutcome({ created: true, verified: false, cleanupError: r.cleanupError }), { written: null, writeOutcome: 'unverified', tempCleanupError: 'EIO' });
  assert.deepEqual(dailyWriteOutcome({ created: false, verified: true }), { written: false, writeOutcome: 'already_present' });
  assert.deepEqual(dailyWriteOutcome({ error: Object.assign(new Error('/p'), { code: 'EIO' }), finalVerified: true }), { written: null, writeOutcome: 'unverified', writeError: 'EIO' });
  assert.deepEqual(dailyWriteOutcome({ error: Object.assign(new Error('/p'), { code: 'ENOSPC' }), finalVerified: false }), { written: false, writeOutcome: 'write_failed', writeError: 'ENOSPC' });
  assert.equal(dailyWriteOutcome({ error: new Error('no code'), finalVerified: false }).writeError, 'ERROR');
});

