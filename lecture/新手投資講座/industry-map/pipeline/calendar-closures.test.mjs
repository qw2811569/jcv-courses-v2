import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultCalendar, expectedTradeDate, isTradeDate, validateCalendar } from './calendar.mjs';
import { runScope } from './run-mode.mjs';
import { runLive, nextDeadline, deadlineAfterTradeDate } from './run-live.mjs';
import { marketRequestPlan } from './market-ingest.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { validateMarket } from './market-ingest.mjs';
import { criticalCodes } from './critical-codes.mjs';

test('2026-10-23(Fri) reviewed typhoon closure changes the session and deadline', () => {
  const calendar = defaultCalendar();
  assert.equal(isTradeDate('2026-10-23', calendar), false);
  assert.equal(expectedTradeDate('2026-10-23T18:30:00+08:00', calendar), '2026-10-22');
  assert.equal(expectedTradeDate('2026-10-24T10:00:00+08:00', calendar), '2026-10-22');
  assert.equal(deadlineAfterTradeDate('2026-10-22', calendar), '2026-10-27T19:30:00+08:00');
  assert.equal(nextDeadline(new Date('2026-10-23T10:00:00+08:00'), calendar), '2026-10-27T19:30:00+08:00');
  const plan = marketRequestPlan('2026-10-27', calendar);
  assert.equal(plan.dates.includes('2026-10-23'), false);
  assert.equal(plan.dates.at(-2), '2026-10-22');
  for (const time of ['15:10', '15:40', '16:10', '16:40']) {
    assert.equal(runScope({ now: new Date('2026-10-23T' + time + ':00+08:00'), tradeDate: '2026-10-22', calendar, scheduled: true }), 'skip');
  }
  // Existing evening/weekend full retries still target the last actual session.
  for (const instant of ['2026-10-23T22:40:00+08:00', '2026-10-24T10:00:00+08:00']) {
    assert.equal(runScope({ now: new Date(instant), tradeDate: '2026-10-22', calendar, scheduled: true }), 'full');
  }
});

test('scheduled early run on the closure skips with zero HTTP and saves the actual session', async t => {
  const root = await mkdtemp(join(tmpdir(), 'imap-closure-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  let calls = 0;
  const report = await runLive({ root, runDate: '2026-10-23', now: new Date('2026-10-23T15:10:00+08:00'), scheduled: true,
    fetchImpl: async () => { calls++; throw new Error('unexpected HTTP'); } });
  assert.equal(report.status, 'NO_EARLY_SESSION');
  assert.equal(report.date, '2026-10-22');
  assert.equal(report.finmindCalls, 0);
  assert.equal(calls, 0);
  const manifest = JSON.parse(await readFile(join(root, 'runs/input-manifest.json'), 'utf8'));
  assert.equal(manifest.marketTradeDate, '2026-10-22');
});

test('closure is exact reviewed evidence, never inferred from an empty endpoint', () => {
  const calendar = defaultCalendar();
  assert.equal(calendar.extraClosures.length, 1);
  assert.equal(calendar.extraClosures[0].date, '2026-10-23');
  for (const mutate of [
    row => { row.date = '2026-10-22'; },
    row => { row.label = '2026-10-23(Thu)'; },
    row => { row.source.url = 'https://example.com/closure'; },
    row => { row.source.bytes += 'tampered'; },
    row => { row.source.sha256 = '0'.repeat(64); },
    row => { row.source.bytes = 'no data'; row.source.sha256 = sha256(row.source.bytes); },
    row => { row.name = 'invented closure'; },
  ]) {
    const invalid = structuredClone(calendar); mutate(invalid.extraClosures[0]);
    assert.throws(() => validateCalendar(invalid), /G-CAL-01/);
  }
  const duplicate = structuredClone(calendar); duplicate.extraClosures.push(duplicate.extraClosures[0]);
  assert.throws(() => validateCalendar(duplicate), /G-CAL-01/);
  // Historical inputs retain their original calendar bytes/hash.
  const historical = structuredClone(calendar); delete historical.extraClosures;
  assert.equal(isTradeDate('2026-10-23', historical), true);
  assert.equal(canonicalJson(validateCalendar(historical)), canonicalJson(historical));
});

test('future closure does not invalidate the immutable prior full market inherited by early', async () => {
  const { snapshotCalendar } = await import('./calendar.mjs');
  const input = coreFixture('2026-10-15');
  delete input.calendar.extraClosures;
  input.market.calendarSha256 = sha256(canonicalJson(input.calendar));
  const bytes = canonicalJson(input.market);
  const calendar = snapshotCalendar(input.market, defaultCalendar());
  validateMarket(input.market, { expectedTradeDate: input.market.tradeDate, calendar,
    representativeCodes: input.judgment.directions.map(row => row.representative.code), criticalCodes: criticalCodes(input.judgment) });
  assert.equal(canonicalJson(input.market), bytes);
  assert.equal(sha256(canonicalJson(calendar)), input.market.calendarSha256);
  assert.throws(() => snapshotCalendar({ ...input.market, calendarSha256: '0'.repeat(64) }, defaultCalendar()), /G-CAL-01/);
  assert.throws(() => snapshotCalendar({ ...input.market, tradeDate: '2026-10-27' }, defaultCalendar()), /G-CAL-01/);
});
