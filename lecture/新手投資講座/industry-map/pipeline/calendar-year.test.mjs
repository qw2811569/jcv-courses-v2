import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { defaultCalendar, isTradeDate, validateCalendar, expectedTradeDate, snapshotCalendar, calendarReadiness } from './calendar.mjs';
import { runScope } from './run-mode.mjs';
import { nextDeadline, deadlineAfterTradeDate, trialEnd } from './run-live.mjs';
import { marketRequestPlan } from './market-ingest.mjs';
import { nextSchedule, productionConditions } from '../../../../scripts/imap/production-monitor.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';

const nextYear = () => JSON.parse(readFileSync(new URL('../test/fixtures/calendar/synthetic-2027.json', import.meta.url), 'utf8'));
const combined = () => ({ schema: 'imap.calendar-set/v1', calendars: [defaultCalendar(), nextYear()] });

test('synthetic 2027 calendar verifies its own year, source bytes and official URL', () => {
  const calendar = nextYear();
  assert.equal(validateCalendar(calendar), calendar);
  assert.equal(isTradeDate('2027-01-01', calendar), false);
  assert.equal(isTradeDate('2027-01-04', calendar), true);
});

test('two verified years support December and January run modes without changing windows', () => {
  const calendar = combined();
  for (const date of ['2026-12-30', '2026-12-31', '2027-01-04']) {
    assert.equal(expectedTradeDate(date + 'T15:10:00+08:00', calendar), date);
    assert.equal(runScope({ now: new Date(date + 'T15:10:00+08:00'), tradeDate: date, calendar, scheduled: true }), 'critical-early');
    assert.equal(runScope({ now: new Date(date + 'T18:30:00+08:00'), tradeDate: date, calendar, scheduled: true }), 'full');
  }
  assert.equal(expectedTradeDate('2027-01-04T08:00:00+08:00', calendar), '2026-12-31');
  assert.equal(expectedTradeDate('2026-12-31T23:30:00Z', calendar), '2026-12-31');
  assert.equal(expectedTradeDate('2027-01-01T18:30:00+08:00', calendar), '2026-12-31');
  assert.equal(runScope({ now: new Date('2027-01-01T15:10:00+08:00'), tradeDate: '2026-12-31', calendar, scheduled: true }), 'skip');
  assert.equal(runScope({ now: new Date('2027-01-02T10:00:00+08:00'), tradeDate: '2026-12-31', calendar, scheduled: true }), 'full');
  assert.throws(() => runScope({ now: new Date('2027-01-04T15:09:00+08:00'), tradeDate: '2027-01-04', calendar }), { code: 'IMAP_EARLY_BEFORE_WINDOW' });
});

test('January market request retains sixty prior sessions across the year boundary', () => {
  const plan = marketRequestPlan('2027-01-04', combined());
  assert.equal(plan.dates.length, 61);
  assert.equal(plan.dates.at(-2), '2026-12-31');
  assert.equal(plan.dates.at(-21), '2026-12-03');
  assert.ok(plan.dates[0].startsWith('2026-'));
  assert.ok(!plan.dates.includes('2027-01-01'));
});

test('adding a year can reopen an exact historical single-year snapshot', () => {
  const calendar = defaultCalendar();
  const snapshot = { tradeDate: '2026-12-30', calendarSha256: sha256(canonicalJson(calendar)) };
  assert.deepEqual(snapshotCalendar(snapshot, combined()), calendar);
  const unreviewedHash = { ...snapshot, calendarSha256: 'f'.repeat(64) };
  assert.throws(() => snapshotCalendar(unreviewedHash, combined()), { code: 'G-CAL-01' });
});

test('only adopted numeric year files are loaded, and each filename must match its bytes', t => {
  const directory = mkdtempSync(join(tmpdir(), 'jc54-calendar-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const calendar = defaultCalendar();
  writeFileSync(join(directory, '2026.json'), canonicalJson(calendar));
  writeFileSync(join(directory, '2027.proposal.json'), canonicalJson(nextYear()));
  assert.deepEqual(defaultCalendar({ directory }), calendar);
  writeFileSync(join(directory, '2027.json'), canonicalJson(nextYear()));
  assert.deepEqual(defaultCalendar({ directory }), combined());
  writeFileSync(join(directory, '2027.json'), canonicalJson(calendar));
  assert.throws(() => defaultCalendar({ directory }), { code: 'G-CAL-01' });
});

test('missing years, unverified status, wrong year, URL or SHA retain G-CAL-01', () => {
  const old = defaultCalendar();
  assert.throws(() => isTradeDate('2027-01-04', old), { code: 'G-CAL-01' });
  assert.equal(expectedTradeDate('2027-01-04T15:10:00+08:00', old), 'unknown');
  assert.throws(() => deadlineAfterTradeDate('2026-12-31', old), { code: 'G-CAL-01' });
  assert.throws(() => marketRequestPlan('2027-01-04', nextYear()), { code: 'G-CAL-01' });
  for (const change of [
    c => { c.status = 'unverified'; },
    c => { c.source.sha256 = '0'.repeat(64); },
    c => { c.source.bytes = 'not JSON'; c.source.sha256 = sha256(c.source.bytes); },
    c => { c.source.url = c.source.url.replace('116', '115'); },
    c => { const source = JSON.parse(c.source.bytes); source.queryYear = 2026; c.source.bytes = JSON.stringify(source); c.source.sha256 = sha256(c.source.bytes); },
    c => { c.holidays[0].date = '2026-01-01'; },
    c => { c.extraClosures = [{ date: '2027-01-05', label: '2027-01-05(Tue)', name: 'unreviewed', source: c.source }]; },
  ]) {
    const calendar = nextYear(); change(calendar);
    assert.throws(() => validateCalendar(calendar), { code: 'G-CAL-01' });
    assert.throws(() => validateCalendar({ schema: 'imap.calendar-set/v1', calendars: [old, calendar] }), { code: 'G-CAL-01' });
  }
  assert.throws(() => validateCalendar({ schema: 'imap.calendar-set/v1', calendars: [old, old] }), { code: 'G-CAL-01' });
  assert.throws(() => validateCalendar({ schema: 'imap.calendar-set/v1', calendars: [nextYear(), old] }), { code: 'G-CAL-01' });
});

test('December deadlines and the existing five-session trial can cross into January', () => {
  const calendar = combined();
  assert.equal(deadlineAfterTradeDate('2026-12-30', calendar), '2026-12-31T19:30:00+08:00');
  assert.equal(deadlineAfterTradeDate('2026-12-31', calendar), '2027-01-04T19:30:00+08:00');
  assert.equal(nextDeadline(new Date('2026-12-31T19:31:00+08:00'), calendar), '2027-01-04T19:30:00+08:00');
  // Existing trial includes its starting session; do not change that contract.
  assert.equal(trialEnd('2026-12-30', calendar), '2027-01-06');
});

test('December readiness warns before January, even with no predictions', () => {
  const old = defaultCalendar();
  assert.deepEqual(calendarReadiness('2026-11-30', old), []);
  for (const date of ['2026-12-01', '2026-12-30', '2026-12-31']) {
    const [warning] = calendarReadiness(date, old);
    assert.equal(warning.code, 'calendar_unavailable');
    assert.equal(warning.year, 2027);
    assert.match(warning.message, /下一年日曆缺：2027/);
    assert.deepEqual(calendarReadiness(date, combined()), []);
  }
});

test('monitor schedule and stale-session counting use both verified years', () => {
  const calendar = combined();
  const schedule = nextSchedule(new Date('2026-12-31T23:00:00+08:00'), calendar);
  assert.equal(schedule.at, '2027-01-01T18:30:00+08:00');
  assert.equal(schedule.tradeDate, '2026-12-31');
  const now = new Date('2027-01-04T20:00:00+08:00');
  const snapshot = { packet: { marketTradeDate: '2027-01-04' }, full: { packet: { marketTradeDate: '2026-12-31' } },
    status: { consecutiveFailures: 0, status: 'normal', nextExpectedAt: '2027-01-05T19:30:00+08:00' },
    calls: { date: '2027-01-04', calls: 0 }, quota: { remaining: 1000, reserve: 0, checkedAt: now.toISOString() } };
  const active = productionConditions(snapshot, now, { calendar, fullEstimate: 1 });
  assert.ok(active.includes('missing-full'));
  assert.ok(!active.includes('stale-full'));
  assert.throws(() => nextSchedule(new Date('2026-12-31T23:00:00+08:00'), defaultCalendar()), { code: 'G-CAL-01' });
});
