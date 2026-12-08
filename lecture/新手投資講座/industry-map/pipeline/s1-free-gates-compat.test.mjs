import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ingestMarket, FINMIND_URL, anchorCodes } from './market-ingest.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { offsetDate } from '../lib/core-data.mjs';
import { isTradeDate } from './calendar.mjs';

const response = data => new Response(JSON.stringify(data), { status: 200 });
async function withRoot(run) {
  const root = await mkdtemp(join(tmpdir(), 'imap-free-gates-'));
  try { return await run(root); } finally { await rm(root, { recursive: true, force: true }); }
}
function marketFetch(input, { onFinMind } = {}) {
  const sessions = []; let day = input.evaluationDate;
  while (sessions.length < 61) { if (isTradeDate(day, input.calendar)) sessions.unshift(day); day = offsetDate(day, -1); }
  return async (url, options) => {
    const parsed = new URL(url);
    if (parsed.origin === new URL(FINMIND_URL).origin) {
      onFinMind?.();
      const dataset = parsed.searchParams.get('dataset'); const date = parsed.searchParams.get('start_date'); const id = parsed.searchParams.get('data_id');
      assert.match(options.headers.Authorization, /^Bearer /);
      if (dataset === 'TaiwanStockDelisting' || dataset === 'TaiwanStockSuspended') return response({ status: 200, data: [] });
      if (id) return response({ status: 200, data: sessions.map(session => ({ date: session, stock_id: id, ...(dataset === 'TaiwanStockTotalReturnIndex' ? { price: 100 } : { close: 100 }) })) });
      return response({ status: 200, data: input.market.stocks.map(row => ({ stock_id: row.code, date, close: row.close })) });
    }
    const market = parsed.hostname.includes('tpex') ? 'TPEx' : 'TWSE';
    const rows = input.market.stocks.filter(row => row.market === market);
    if (parsed.pathname.includes('t187ap03') || parsed.pathname.includes('mopsfin')) return response(rows.map(row => market === 'TWSE'
      ? { 公司代號: row.code, 公司簡稱: row.name, 產業別: '01' }
      : { SecuritiesCompanyCode: row.code, CompanyAbbreviation: row.name, SecuritiesIndustryCode: '01' }));
    const fields = market === 'TWSE' ? ['證券代號', '收盤價'] : ['代號', '收盤'];
    return response({ date: input.evaluationDate.replaceAll('-', ''), stat: 'OK', tables: [{ fields, data: rows.filter(row => row.close !== null).map(row => [row.code, row.close]) }] });
  };
}

test('noncritical sampled missing official/provider close retains consumer null semantics', () => withRoot(async root => {
  const input = coreFixture(); const critical = criticalCodes(input.judgment);
  const code = anchorCodes(input.market.stocks, input.judgment.directions.map(row => row.representative.code), input.evaluationDate, critical).codes.find(value => value.startsWith('90'));
  assert.ok(code); input.market.stocks.find(row => row.code === code).close = null;
  const result = await ingestMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: input.judgment.directions.map(row => row.representative.code), criticalCodes: critical, root, token: 'synthetic-test-only', fetchImpl: marketFetch(input) });
  const stock = result.snapshot.stocks.find(row => row.code === code); const anchor = result.snapshot.anchors.checked.find(row => row.code === code);
  assert.equal(stock.close, null); assert.equal(anchor.officialClose, null); assert.equal(anchor.match, true);
}));

test('same-day market baseline passes free admission before the first provider request', () => withRoot(async root => {
  const input = coreFixture(); let calls = 0;
  await assert.rejects(ingestMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: input.judgment.directions.map(row => row.representative.code), criticalCodes: criticalCodes(input.judgment), baseline: input.market, root, token: 'synthetic-test-only', fetchImpl: marketFetch(input, { onFinMind: () => { calls++; throw new Error('provider sentinel'); } }) }), /G-CAL-01/);
  assert.equal(calls, 1);
}));
