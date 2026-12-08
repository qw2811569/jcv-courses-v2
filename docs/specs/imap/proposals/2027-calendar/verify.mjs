// Offline source verification only. Never installs/adopts a research calendar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalJson, sha256, dateValue } from '../../../../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { validateCalendar, isTradeDate, expectedTradeDate, calendarReadiness } from '../../../../../lecture/新手投資講座/industry-map/pipeline/calendar.mjs';
import { runScope } from '../../../../../lecture/新手投資講座/industry-map/pipeline/run-mode.mjs';
import { marketRequestPlan } from '../../../../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs';

const read = name => readFileSync(new URL(name, import.meta.url));
const raw = read('twse-2027.raw.json');
const proposalBytes = read('2027.json');
const proposal = JSON.parse(proposalBytes);
const receipt = JSON.parse(read('receipt.json'));
const source = JSON.parse(raw);
assert.equal(source.stat, 'ok'); assert.equal(source.queryYear, 2027);
assert.equal(source.data.length, source.total);
assert.equal(source.data.find(row => row[1] === '國曆新年開始交易日')?.[0], '2027-01-04');
assert.equal(receipt.source.http.status, 200);
assert.ok(receipt.source.http.contentType.startsWith('application/json'));
assert.equal(receipt.source.url, proposal.source.url);
for (const row of source.data) { dateValue(row[0]); assert.ok(row[0].startsWith('2027-')); }
assert.equal(Buffer.compare(Buffer.from(proposal.source.bytes, 'utf8'), raw), 0);
assert.equal(sha256(raw), proposal.source.sha256);
assert.equal(receipt.source.sha256, sha256(raw)); assert.equal(receipt.source.bytes, raw.length);
assert.equal(receipt.proposal.sha256, sha256(proposalBytes));
assert.equal(receipt.proposal.bytes, proposalBytes.length);
assert.equal(receipt.response.dataRows, source.data.length);
assert.equal(receipt.response.holidayRows, proposal.holidays.length);
assert.equal(receipt.status, 'open'); assert.equal(receipt.requiredRole, 'owner');
assert.equal(receipt.approval.adopted, false);
assert.ok(Number.isFinite(Date.parse(receipt.source.acquiredAt)));
assert.equal(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(receipt.source.acquiredAt)), proposal.source.acquiredOn);
validateCalendar(proposal);
const old = JSON.parse(readFileSync(new URL('../../../../../lecture/新手投資講座/industry-map/research/calendar/2026.json', import.meta.url)));
const calendar = { schema: 'imap.calendar-set/v1', calendars: [old, proposal] };
validateCalendar(calendar);
assert.equal(isTradeDate('2027-01-01', calendar), false);
assert.equal(isTradeDate('2027-01-04', calendar), true);
assert.equal(expectedTradeDate('2027-01-04T08:00:00+08:00', calendar), '2026-12-31');
for (const date of ['2026-12-30', '2026-12-31', '2027-01-04']) {
  assert.equal(runScope({ now: new Date(date + 'T15:10:00+08:00'), tradeDate: date, calendar, scheduled: true }), 'critical-early');
  assert.equal(runScope({ now: new Date(date + 'T18:30:00+08:00'), tradeDate: date, calendar, scheduled: true }), 'full');
}
assert.equal(marketRequestPlan('2027-01-04', calendar).dates.length, 61);
assert.deepEqual(calendarReadiness('2026-12-01', calendar), []);
console.log(JSON.stringify({ status: 'PASS_SOURCE_PROPOSAL_NOT_ADOPTED', year: proposal.year, officialRows: source.data.length,
  holidays: proposal.holidays.length, firstTradingDay: '2027-01-04', sourceBytes: raw.length, sourceSha256: sha256(raw),
  proposalSha256: sha256(proposalBytes), acquiredAt: receipt.source.acquiredAt, calendarSha256: sha256(canonicalJson(calendar)),
  externalCalls: 0, researchWrites: 0 }, null, 2));
