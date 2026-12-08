import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalJson, sha256, weekdayLabel } from '../lib/core-data.mjs';
import { defaultCalendar } from '../pipeline/calendar.mjs';
import { registerRanking } from './ranking.mjs';
import { defaultConfig } from './rules.mjs';
import { runLedgerDaily, reconcilePrediction } from './daily.mjs';
import { ledgerFixture } from './fixtures.mjs';
import { readRecords } from './store.mjs';
import { readAcceptedSnapshot, hashObject } from './accepted-snapshot.mjs';
import { buildProjection } from './projection.mjs';

const nextYear = () => JSON.parse(readFileSync(new URL('../test/fixtures/calendar/synthetic-2027.json', import.meta.url), 'utf8'));
const combined = () => ({ schema: 'imap.calendar-set/v1', calendars: [defaultCalendar(), nextYear()] });

test('synthetic twenty-session forecast windows keep baseline, due and settlement across years', async t => {
  const calendar = combined();
  const f = await ledgerFixture({ date: '2026-12-30', approvalDate: '2026-11-14' }); t.after(f.clean);
  f.input.calendar = calendar;
  f.input.market.calendarSha256 = hashObject(calendar); f.manifest.inputs.calendarSha256 = hashObject(calendar); await f.save();
  await runLedgerDaily({ ...f, calendar });
  const source = (await readRecords(f.ledgerRoot, 'prediction')).find(row => row.value.family === 'A').value.source;
  const adoption = (await readRecords(f.ledgerRoot, 'adoption'))[0].value;
  const snapshot = await readAcceptedSnapshot(f.root, f.receipt, f.asOfDate);
  for (const [registration, baseline, target, settlement] of [
    ['2026-12-30', '2026-12-31', '2027-01-29', '2027-02-01'],
    ['2026-12-31', '2027-01-04', '2027-02-01', '2027-02-02'],
    ['2027-01-04', '2027-01-05', '2027-02-02', '2027-02-03'],
  ]) {
    const ledgerRoot = join(f.root, registration);
    await registerRanking({ ledgerRoot, adoption, snapshot, source, now: registration + 'T23:59:59+08:00', asOfDate: registration, config: defaultConfig(), existing: [] });
    const records = await readRecords(ledgerRoot, 'prediction'); assert.equal(records.length, 20);
    const window = records[0].value.window;
    assert.equal(window.baselineDate, baseline); assert.equal(window.targetDate, target);
    assert.equal(window.dueAt, target + 'T14:00:00+08:00');
    assert.equal(window.settleBy, settlement + 'T19:30:00+08:00');
    assert.equal(window.horizonSessions, 20); assert.equal(window.calendarSha256, hashObject(calendar));
    tlog(registration, window);
  }
  snapshot.input.calendar = defaultCalendar();
  await assert.rejects(registerRanking({ ledgerRoot: join(f.root, 'missing'), adoption, snapshot, source, now: f.now, asOfDate: f.asOfDate, config: defaultConfig(), existing: [] }), { code: 'G-CAL-01' });
});
const tlog = (registration, window) => console.log(JSON.stringify({ synthetic: true, registration, ...window }));

test('daily blindspot warns from December even without an accepted snapshot or enabled A', async t => {
  const root = await mkdtemp(join(tmpdir(), 'jc54-readiness-')); t.after(() => rm(root, { recursive: true, force: true }));
  for (const calendar of [defaultCalendar(), combined()]) {
    const report = await runLedgerDaily({ root, asOfDate: '2026-12-01', now: '2026-12-01T23:00:00+08:00', calendar, config: { enableA: false } });
    const warnings = report.issues.filter(row => row.reason === 'next_year_calendar_missing');
    assert.equal(warnings.length, calendar.schema === 'imap.calendar/v1' ? 1 : 0);
    assert.equal(report.externalCalls.finmind, 0);
    const projection = buildProjection({ daily: [report], asOfDate: report.asOfDate, generatedAt: report.generatedAt });
    assert.equal(projection.ok, true);
    if (warnings.length) assert.ok(projection.projection.daily.issues.some(row => row.code === 'calendar_unavailable'));
  }
});

test('missing next year keeps F/G diagnostics and exposes unregistered A instead of ledger failure', async t => {
  const f = await ledgerFixture({ date: '2026-12-30', approvalDate: '2026-11-14' }); t.after(f.clean);
  const report = await runLedgerDaily(f);
  const predictions = await readRecords(f.ledgerRoot, 'prediction');
  assert.equal(predictions.filter(row => row.value.family === 'A').length, 0);
  assert.ok(predictions.some(row => row.value.family === 'F'));
  assert.ok(predictions.some(row => row.value.family === 'G'));
  assert.ok(report.issues.some(row => row.reason === 'next_year_calendar_missing' && row.year === 2027));
  assert.ok(report.issues.some(row => row.reason === 'ranking_window'));
  assert.equal(report.issues.some(row => row.code === 'ledger_failed'), false);
  assert.equal(report.reportStatus, 'complete');
});

test('cross-year A registration, pending cutoff, settlement and exact calendar hashes stay intact', async t => {
  const f = await ledgerFixture({ date: '2026-12-30', approvalDate: '2026-11-14' }); t.after(f.clean);
  const calendar = combined(); f.input.calendar = calendar;
  f.input.market.calendarSha256 = hashObject(calendar); f.manifest.inputs.calendarSha256 = hashObject(calendar); await f.save();
  await runLedgerDaily({ ...f, calendar });
  const predictions = (await readRecords(f.ledgerRoot, 'prediction')).filter(row => row.value.family === 'A');
  assert.equal(predictions.length, 20);
  const p = predictions[0].value;
  assert.equal(p.window.baselineDate, '2026-12-31'); assert.equal(p.window.targetDate, '2027-01-29');
  const original = await readAcceptedSnapshot(f.root, f.receipt, f.asOfDate);
  const snapshot = structuredClone(original), baseline = structuredClone(original);
  for (const row of snapshot.input.market.stocks) {
    row.windows[20].start = p.window.baselineDate; row.windows[20].end = p.window.targetDate;
  }
  for (const market of Object.values(snapshot.input.market.benchmarks)) {
    market[20].start = p.window.baselineDate; market[20].end = p.window.targetDate;
  }
  const args = { prediction: p, snapshot, baseline, original, asOfDate: p.window.targetDate, receipt: f.receipt };
  const pending = await reconcilePrediction({ ...args, now: '2027-01-29T13:59:59+08:00' });
  assert.equal(pending.phase, 'pending'); assert.deepEqual(pending.reasonCodes, ['awaiting_data']);
  const final = await reconcilePrediction({ ...args, now: p.window.dueAt });
  assert.equal(final.phase, 'final'); assert.equal(final.result, 'miss');
  const future = nextYear(); future.year = 2028;
  const source = JSON.parse(future.source.bytes); source.queryYear = 2028;
  source.data = source.data.map(([date, ...rest]) => [date.replace('2027', '2028'), ...rest]);
  future.source.url = future.source.url.replace('116', '117'); future.source.bytes = JSON.stringify(source); future.source.sha256 = sha256(future.source.bytes);
  future.holidays = future.holidays.map(row => ({ ...row, date: row.date.replace('2027', '2028'), label: weekdayLabel(row.date.replace('2027', '2028')) }));
  snapshot.input.calendar = { ...calendar, calendars: [...calendar.calendars, future] };
  assert.equal((await reconcilePrediction({ ...args, now: p.window.dueAt })).result, 'miss');
  snapshot.input.calendar = defaultCalendar();
  const unavailable = await reconcilePrediction({ ...args, now: p.window.settleBy });
  assert.equal(unavailable.result, 'undetermined'); assert.deepEqual(unavailable.reasonCodes, ['calendar_unavailable']);
});
