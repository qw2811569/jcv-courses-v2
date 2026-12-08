import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criticalCodes } from './critical-codes.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { validateMarket, stockWindow, marketMetrics, anchorCodes } from './market-ingest.mjs';
import { prepareCacheReplay, storeRaw } from './raw-store.mjs';
import { createBudgetFetch } from './finmind-budget.mjs';
const validate = input => validateMarket(input.market, { expectedTradeDate: input.evaluationDate, calendar: input.calendar, criticalCodes: criticalCodes(input.judgment), representativeCodes: input.judgment.directions.map(row => row.representative.code) });
function missingClose(input, code) {
  const row = input.market.stocks.find(row => row.code === code);
  row.close = null; row.dailyChangePct = null; row.dailyChangeReasons = ['no_actual_end_close'];
  for (const window of Object.values(row.windows)) Object.assign(window, stockWindow({ startClose: 100, endClose: null, adjustedStart: 100, adjustedEnd: 100 }));
  const anchor = input.market.anchors.checked.find(a => a.code === code);
  if (anchor) Object.assign(anchor, { close: null, officialClose: null, match: true, reason: 'no_actual_end_close' });
}
test('critical representative or valuation peer missing close stops', () => {
  for (const code of ['3231', '2882']) { const input = coreFixture(); missingClose(input, code); assert.throws(() => validate(input), /G-DATA-02/); }
});
test('noncritical no-trade stock passes with null endpoint reasons, including sampled stock', () => {
  const input = coreFixture(); const code = anchorCodes(input.market.stocks, input.judgment.directions.map(r => r.representative.code), input.evaluationDate, criticalCodes(input.judgment)).codes.find(code => code.startsWith('90'));
  missingClose(input, code); assert.equal(validate(input).status, 'PASS');
  assert.deepEqual(input.market.stocks.find(r => r.code === code).windows['5'].reasons, ['no_actual_end_close']);
  assert.equal(marketMetrics(input.market).nullWindowStocks, 1);
});
test('94% coverage stops; 95% boundary passes', () => {
  const input = coreFixture();
  // Expand only synthetic noncritical rows to exactly 100; refresh universe and sample.
  const template = input.market.stocks.find(r => r.code.startsWith('90'));
  while (input.market.stocks.length < 100) input.market.stocks.push({ ...structuredClone(template), code: String(9100 + input.market.stocks.length) });
  return import('./market-ingest.mjs').then(({ universeHash }) => {
    const stocks = input.market.stocks; input.market.universe = { ...input.market.universe, sha256: universeHash(stocks), n: 100, listed: stocks.filter(r => r.market === 'TWSE').length, otc: stocks.filter(r => r.market === 'TPEx').length };
    const sample = anchorCodes(stocks, input.judgment.directions.map(r => r.representative.code), input.evaluationDate, criticalCodes(input.judgment));
    input.market.anchors = { seed: sample.seed, checked: sample.codes.map(code => { const row = stocks.find(r => r.code === code); return { code, date: row.date, dateLabel: row.dateLabel, provider: row.market.toLowerCase(), close: row.close, officialClose: row.close, match: true }; }) };
    const codes = stocks.filter(r => r.code.startsWith('9')).slice(0, 6).map(r => r.code);
    for (const code of codes.slice(0, 5)) missingClose(input, code);
    assert.equal(validate(input).status, 'PASS');
    missingClose(input, codes[5]); assert.equal(marketMetrics(input.market).validCloseRatio, 0.94);
    assert.throws(() => validate(input), /coverage below 95%/);
  });
});
test('null without reason and invalid benchmark still stop', () => {
  const input = coreFixture(); input.market.stocks.find(r => r.code.startsWith('9')).windows['5'].priceReturnPct = null;
  assert.throws(() => validate(input), /G-DATA-02/);
  input.market.benchmarks.TWSE['5'].totalReturnPct = null; assert.throws(() => validate(input), /G-DATA-02/);
});
test('invalid raw start cannot become adjusted return; adjusted-only gaps carry exact reason', () => {
  assert.deepEqual(stockWindow({ startClose: 0, endClose: 100, adjustedStart: 90, adjustedEnd: 100 }), { priceReturnPct: null, totalReturnPct: null, reasons: ['no_actual_start_close'] });
  const adjustedGap = stockWindow({ startClose: 90, endClose: 100, adjustedStart: null, adjustedEnd: 100 });
  assert.deepEqual(adjustedGap.reasons, ['no_adjusted_start_close']); assert.equal(adjustedGap.priceReturnPct, 11.11111111); assert.equal(adjustedGap.totalReturnPct, null);
});
test('complete CAS replay never contacts network or changes exhausted budget; missing input needs preflight', async t => {
  const root = await mkdtemp(join(tmpdir(), 'imap-cas-tier-')); t.after(() => rm(root, { recursive: true, force: true }));
  const url = 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&start_date=2026-10-08&end_date=2026-10-08';
  const body = JSON.stringify({ status: 200, data: [{ date: '2026-10-08', close: 100 }] });
  await storeRaw(body, { root, url, fetchedAt: '2026-10-09T00:00:00Z' });
  const b = await createBudgetFetch({ root, token: 'test-canary', fetchImpl: async () => { throw Error('network must not be called'); } });
  await writeFile(join(root, 'state/finmind-calls.json'), JSON.stringify({ date: '2026-10-09', calls: 40 }));
  const counter = await readFile(join(root, 'state/finmind-calls.json'));
  const replay = await prepareCacheReplay({ root, urls: [url] }); assert.equal(replay.complete, true);
  assert.equal(await (await replay.fetch(url)).text(), body); assert.equal(replay.stats().actualCalls, 0);
  assert.deepEqual(await readFile(join(root, 'state/finmind-calls.json')), counter);
  const incomplete = await prepareCacheReplay({ root, urls: [url, url + '&data_id=missing'] }); assert.equal(incomplete.complete, false);
  await assert.rejects(incomplete.fetch(url), /FINMIND_CACHE_INVALID/);
  await assert.rejects(b.fetch(url), /FINMIND_QUOTA_UNKNOWN/);
  const index = JSON.parse(await readFile(join(root, 'indices', (await readdir(join(root, 'indices')))[0])));
  await writeFile(join(root, 'raw', index.sha256 + '.json.gz'), 'corrupt');
  await assert.rejects(prepareCacheReplay({ root, urls: [url] }), /FINMIND_CACHE_INVALID/);
  await rm(join(root, 'raw', index.sha256 + '.json.gz'));
  assert.equal((await prepareCacheReplay({ root, urls: [url] })).complete, false);
});
