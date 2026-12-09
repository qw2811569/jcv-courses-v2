// JC-124 test-only synthetic data source. Same shapes as industry-map/pipeline/ingest.test.mjs
// (marketFetch / filingResponses) so the real engine runs end to end with zero real network.
import { coreFixture } from '../../../../lecture/新手投資講座/industry-map/test/core-fixtures.mjs';
import { offsetDate } from '../../../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { isTradeDate } from '../../../../lecture/新手投資講座/industry-map/pipeline/calendar.mjs';
import { FINMIND_URL } from '../../../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs';
import { FILINGS_SOURCES } from '../../../../lecture/新手投資講座/industry-map/pipeline/filings.mjs';
import { USER_INFO_URL } from '../../../../lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

/** mode: 'ok' | 'unavailable' (every request fails) | 'wrong-date' (official close tables report another day) */
export function fixtureFetch({ tradeDate, mode = 'ok', calls = [] }) {
  const input = coreFixture(tradeDate);
  const sessions = []; let day = tradeDate;
  while (sessions.length < 61) { if (isTradeDate(day, input.calendar)) sessions.unshift(day); day = offsetDate(day, -1); }
  const roc = String(Number(tradeDate.slice(0, 4)) - 1911) + tradeDate.slice(5, 7) + tradeDate.slice(8, 10);
  const filings = FILINGS_SOURCES.map(source => ({ url: source.url, data: input.judgment.directions.filter(row =>
    source.url.includes('_fh') ? row.representative.code === '2883' : source.market === 'TPEx' ? ['6442', '3491'].includes(row.representative.code) : !['2883', '6442', '3491'].includes(row.representative.code))
    .map(row => source.market === 'TWSE' ? { 公司代號: row.representative.code, 年度: '115', 季別: '2', 出表日期: roc }
      : { SecuritiesCompanyCode: row.representative.code, Year: '115', Season: '2', Date: roc }) }));
  return async (url, options = {}) => {
    url = String(url); calls.push(url);
    if (mode === 'unavailable') throw new Error('synthetic source unavailable');
    if (url === USER_INFO_URL) return json({ user_count: 0, api_request_limit: 6000 });
    const filing = filings.find(f => f.url === url); if (filing) return json(filing.data);
    const u = new URL(url);
    if (u.origin === new URL(FINMIND_URL).origin) {
      if (!String(options.headers?.Authorization ?? '').startsWith('Bearer ')) return json({ status: 401 }, 401);
      const dataset = u.searchParams.get('dataset'); const date = u.searchParams.get('start_date'); const id = u.searchParams.get('data_id');
      if (dataset === 'TaiwanStockDelisting' || dataset === 'TaiwanStockSuspended') return json({ status: 200, data: [] });
      if (id) return json({ status: 200, data: sessions.map(d => ({ date: d, stock_id: id, ...(dataset === 'TaiwanStockTotalReturnIndex' ? { price: 100 } : { close: 100 }) })) });
      return json({ status: 200, data: input.market.stocks.map(row => ({ stock_id: row.code, date, close: row.close })) });
    }
    const market = u.hostname.includes('tpex') ? 'TPEx' : 'TWSE';
    const rows = input.market.stocks.filter(row => row.market === market);
    if (u.pathname.includes('t187ap03')) return json(rows.map(row => market === 'TWSE' ? { 公司代號: row.code, 公司簡稱: row.name, 產業別: '01' } : { SecuritiesCompanyCode: row.code, CompanyAbbreviation: row.name, SecuritiesIndustryCode: '01' }));
    const fields = market === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'];
    const data = rows.map(row => market === 'TWSE' ? [row.code, row.name, row.close, '+', '0'] : [row.code, row.name, row.close, '0']);
    const reported = mode === 'wrong-date' ? offsetDate(tradeDate, -1) : tradeDate;
    return json({ date: reported.replaceAll('-', ''), stat: 'OK', tables: [{ fields, data }] });
  };
}
