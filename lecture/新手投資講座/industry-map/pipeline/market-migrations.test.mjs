import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { validateMarket, anchorCodes, universeHash } from './market-ingest.mjs';
import { reviewedMarketTransfer, hasReviewedMarketTransfer } from './market-migrations.mjs';
import { runScope } from './run-mode.mjs';

function fixture() {
  const input = coreFixture('2026-10-21');
  const stock = input.market.stocks.find(row => row.code === '9000'); stock.code = '8908'; stock.market = 'TWSE';
  for (const window of Object.values(stock.windows)) window.ownBenchmark = 'TWSE';
  input.market.stocks.sort((a, b) => a.code.localeCompare(b.code));
  input.market.universe.sha256 = universeHash(input.market.stocks);
  input.market.universe.listed = input.market.stocks.filter(row => row.market === 'TWSE').length;
  input.market.universe.otc = input.market.stocks.filter(row => row.market === 'TPEx').length;
  const representatives = input.judgment.directions.map(row => row.representative.code);
  const sample = anchorCodes(input.market.stocks, representatives, input.evaluationDate, criticalCodes(input.judgment));
  input.market.anchors = { seed: sample.seed, checked: sample.codes.map(code => {
    const row = input.market.stocks.find(stock => stock.code === code);
    return { code, date: row.date, dateLabel: row.dateLabel, provider: row.market.toLowerCase(), close: row.close, officialClose: row.close, match: true };
  }) };
  const baseline = structuredClone(input.market); baseline.tradeDate = '2026-10-15';
  const prior = baseline.stocks.find(row => row.code === '8908'); prior.market = 'TPEx';
  input.market.events = [reviewedMarketTransfer(prior, stock, baseline.tradeDate, input.evaluationDate)];
  return { snapshot: input.market, options: { expectedTradeDate: input.evaluationDate, calendar: input.calendar,
    representativeCodes: representatives, criticalCodes: criticalCodes(input.judgment), baseline } };
}

test('G-DATA-03 explicit 8908 TPEx to TWSE migration passes and preserves baseline', () => {
  const { snapshot, options } = fixture(); const before = canonicalJson(options.baseline);
  assert.equal(validateMarket(snapshot, options).status, 'PASS');
  assert.equal(canonicalJson(options.baseline), before);
  const event = snapshot.events[0]; const doc = JSON.parse(event.sourceBytes);
  assert.equal(sha256(event.sourceBytes), event.rawSha256);
  assert.ok(doc.data.some(row => canonicalJson(row) === canonicalJson(event.record.officialRow)));
});

for (const [name, mutate] of [
  ['missing event', (s) => { s.events = []; }],
  ['source bytes changed', s => { s.events[0].sourceBytes += ' '; }],
  ['rehashed forged source', s => { s.events[0].sourceBytes += ' '; s.events[0].rawSha256 = sha256(s.events[0].sourceBytes); }],
  ['wrong effective date', s => { s.events[0].date = '2026-10-20'; }],
  ['wrong prior market', (s, o) => { o.baseline.stocks.find(row => row.code === '8908').market = 'OTHER'; }],
  ['wrong destination', s => { s.events[0].record.toMarket = 'TPEx'; }],
  ['wrong URL', s => { s.events[0].url = 'https://example.com/'; }],
  ['wrong official row', s => { s.events[0].record.officialRow[0] = '9999'; }],
  ['duplicate receipt', s => { s.events.push(structuredClone(s.events[0])); }],
  ['baseline already past migration', (s, o) => { o.baseline.tradeDate = '2026-10-16'; }],
  ['another transfer remains blocked', (s, o) => { const row = o.baseline.stocks.find(row => row.code === '9001'); row.market = row.market === 'TWSE' ? 'TPEx' : 'TWSE'; }],
]) test('G-DATA-03 transfer rejects ' + name, () => {
  const { snapshot, options } = fixture(); mutate(snapshot, options);
  assert.throws(() => validateMarket(snapshot, options), /G-DATA-03/);
});

test('migration cannot apply early, in reverse, to a different code, or a repeated transition', () => {
  const prior = { code: '8908', market: 'TPEx' }; const current = { code: '8908', market: 'TWSE' };
  assert.equal(reviewedMarketTransfer(prior, current, '2026-10-14', '2026-10-15'), null);
  assert.equal(reviewedMarketTransfer(current, prior, '2026-10-15', '2026-10-21'), null);
  assert.equal(reviewedMarketTransfer({ ...prior, code: '9999' }, { ...current, code: '9999' }, '2026-10-15', '2026-10-21'), null);
  assert.equal(reviewedMarketTransfer(prior, current, '2026-10-16', '2026-10-21'), null);
  assert.equal(hasReviewedMarketTransfer([], prior, current, '2026-10-15', '2026-10-21'), false);
});

test('legacy reviewed authority does not admit another transfer row from the pinned document', () => {
  const prior = { code: '5236', market: 'TPEx' }; const current = { code: '5236', market: 'TWSE' };
  assert.equal(reviewedMarketTransfer(prior, current, '2026-07-15', '2026-07-16'), null);
  assert.equal(hasReviewedMarketTransfer([], prior, current, '2026-07-15', '2026-07-16'), false);
});

test('2026-10-22(Thu) schedule chooses critical early and three full slots', () => {
  const { options } = fixture();
  for (const [time, scope] of [['15:10', 'critical-early'], ['18:30', 'full'], ['20:00', 'full'], ['22:40', 'full']]) {
    assert.equal(runScope({ now: new Date('2026-10-22T' + time + ':00+08:00'), tradeDate: '2026-10-22', calendar: options.calendar, scheduled: true }), scope);
  }
});

test('pinned official source bytes have no local normalization', () => {
  const { snapshot } = fixture();
  assert.equal(snapshot.events[0].sourceBytes, readFileSync(new URL('market-migrations/twse-newlisting-20261022.json', import.meta.url), 'utf8'));
});
