import { readFile, mkdir, writeFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson, weekdayLabel, sha256 } from '../lib/core-data.mjs';
import { defaultCalendar } from '../pipeline/calendar.mjs';
import { criticalCodes } from '../pipeline/critical-codes.mjs';
import { anchorCodes, universeHash, marketRequestPlan } from '../pipeline/market-ingest.mjs';
import { officialCloseUrls } from '../pipeline/early-market.mjs';
import { FILINGS_SOURCES } from '../pipeline/filings.mjs';

// Invented market/filing documents only; canonical judgment is read unchanged.
// No publisher, browser, credential loader, .env, server or external transport.
export async function stopReceiptFixture(root) {
  const judgment = JSON.parse(await readFile(new URL('../research/judgment/2026-10-09-c.json', import.meta.url)));
  const calendar = defaultCalendar(); const priorDate = '2026-10-08'; const date = '2026-10-12';
  const codes = criticalCodes(judgment);
  const { dates } = marketRequestPlan(priorDate, calendar);
  const stocks = [...codes, ...Array.from({ length: 24 }, (_, i) => String(9000 + i))].sort().map((code, i) => ({
    code, name: 'synthetic-' + code, market: i % 2 ? 'TPEx' : 'TWSE', industry: '01', industryCode: '01',
    close: '100', date: priorDate, dateLabel: weekdayLabel(priorDate), dailyChangePct: 0,
    windows: Object.fromEntries([5, 20, 60].map(w => [w, { start: dates.at(-w - 1), startLabel: weekdayLabel(dates.at(-w - 1)),
      end: priorDate, endLabel: weekdayLabel(priorDate), priceReturnPct: 0, totalReturnPct: 0, reasons: [],
      totalReturnBasis: 'provider-adjusted', ownBenchmark: i % 2 ? 'TPEx' : 'TWSE' }]))
  }));
  const sample = anchorCodes(stocks, judgment.directions.map(row => row.representative.code), priorDate, codes);
  const market = { schema: 'imap.market/v1', tradeDate: priorDate, tradeDateLabel: weekdayLabel(priorDate),
    calendarSha256: sha256(canonicalJson(calendar)), source: { status: 'complete', provider: 'synthetic-test-only', rawSha256: {} },
    stocks, events: [], universe: { sha256: universeHash(stocks), n: stocks.length, listed: stocks.filter(r => r.market === 'TWSE').length,
      otc: stocks.filter(r => r.market === 'TPEx').length, added: [], removed: [], suspended: [] },
    anchors: { seed: sample.seed, checked: sample.codes.map(code => { const stock = stocks.find(r => r.code === code);
      return { code, date: priorDate, dateLabel: weekdayLabel(priorDate), provider: stock.market.toLowerCase(), close: '100', officialClose: '100', match: true }; }) },
    benchmarks: Object.fromEntries(['TWSE', 'TPEx'].map(m => [m, Object.fromEntries([5, 20, 60].map(w => [w, {
      start: dates.at(-w - 1), startLabel: weekdayLabel(dates.at(-w - 1)), end: priorDate, endLabel: weekdayLabel(priorDate),
      priceReturnPct: 0, totalReturnPct: 0, totalReturnBasis: 'official-total-return-index' }]))])) };
  const releaseId = '20261008-1830-12345678';
  await mkdir(join(root, 'site/releases', releaseId), { recursive: true });
  await symlink('releases/' + releaseId, join(root, 'site/current'));
  await mkdir(join(root, 'calculations', releaseId), { recursive: true });
  await writeFile(join(root, 'calculations', releaseId, 'inputs.json'), canonicalJson({ market }));
  const documents = new Map(Object.entries(officialCloseUrls(date)).map(([m, url]) => [url, {
    date: date.replaceAll('-', ''), stat: 'OK', tables: [{ fields: m === 'TWSE'
      ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
    data: stocks.filter(r => r.market === m).map(r => m === 'TWSE' ? [r.code, r.name, '100', '', '0'] : [r.code, r.name, '100', '0']) }] }
  ]));
  for (const [index, source] of FILINGS_SOURCES.entries()) documents.set(source.url, (index === 0
    ? judgment.directions.map(row => row.representative.code) : ['9999']).map(code => ({ 公司代號: code, 年度: '115', 季別: '2', 出表日期: '1151012' })));
  const calls = [];
  const fetchImpl = async url => {
    assertFixtureUrl(url); calls.push(url);
    if (!documents.has(url)) throw new Error('missing offline fixture');
    return Response.json(documents.get(url));
  };
  const baselinePath = join(root, 'calculations', releaseId, 'inputs.json');
  return { judgment, market, documents, calls, baselinePath, releaseId,
    options: { root, preview: true, runDate: date, evaluationDate: date, now: new Date(date + 'T15:10:00+08:00'),
      judgmentBundleId: '2026-10-09-c', fetchImpl } };
}
function assertFixtureUrl(url) {
  if (!/^https:\/\/(?:www\.twse\.com\.tw|openapi\.twse\.com\.tw|www\.tpex\.org\.tw)\//.test(url)) throw new Error('offline fixture forbids endpoint');
}
