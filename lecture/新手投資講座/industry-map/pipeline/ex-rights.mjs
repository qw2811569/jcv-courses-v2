import { GateError } from '../lib/core-data.mjs';
import { parseDecimal } from '../lib/valuation-math.mjs';
import { earlyFetch } from './early-market.mjs';
import { civilDate } from './market-migrations.mjs';
import { fetchJson, prepareCacheReplay } from './raw-store.mjs';
import { activeRunHistoricalReplay } from './run-lock.mjs';

export const exRightsReceiptCheck = 'ex-rights price proof receipt unavailable or invalid';
export const exRightsDuplicateCheck = 'duplicate ex-rights price proof';
export const isExRightsProof = event => event?.kind === 'price-exception' && event.record?.basis === 'ex-rights';

const reports = {
  TWSE: {
    endpoint: 'https://www.twse.com.tw/rwd/zh/exRight/TWT49U', separator: '',
    fields: ['資料日期', '股票代號', '跌停價格', '漲停價格'],
    datePattern: /^(\d{2,3})年(\d{1,2})月(\d{1,2})日$/,
  },
  TPEx: {
    endpoint: 'https://www.tpex.org.tw/www/zh-tw/bulletin/exDailyQ', separator: '/',
    fields: ['除權息日期', '代號', '跌停價', '漲停價'],
    datePattern: /^(\d{2,3})\/(\d{1,2})\/(\d{1,2})$/,
  },
};

function reportUrl(market, tradeDate) {
  const { endpoint, separator } = reports[market];
  const date = tradeDate.replaceAll('-', separator);
  return `${endpoint}?startDate=${date}&endDate=${date}&response=json`;
}

export async function fetchExRights({ market, tradeDate, root, fetchImpl, officialFetchImpl, affectedStockCodes }) {
  const url = reportUrl(market, tradeDate);
  const historicalReplay = await activeRunHistoricalReplay(root, tradeDate);
  const read = transport => fetchJson(url, { root, fetchImpl: earlyFetch(transport) });
  const cachePlanRejects = error => error instanceof GateError && error.code === 'FINMIND_CACHE_INVALID'
    && error.message === 'FINMIND_CACHE_INVALID: request outside complete cache plan';
  try {
    if (historicalReplay === false && typeof fetchImpl === 'function') {
      try { return await read(fetchImpl); }
      catch (error) { if (!cachePlanRejects(error)) throw error; }
    }
    const replay = await prepareCacheReplay({ root, urls: [url] });
    if (replay.complete) return await read(replay.fetch);
    // A fixed cache plan can only be supplemented by the controller's authorized
    // official transport for an identified ordinary run.
    return historicalReplay === false && typeof officialFetchImpl === 'function' ? await read(officialFetchImpl) : null;
  } catch (error) {
    if (error instanceof GateError && error.code === 'G-CAL-01') return null;
    if (['FINMIND_CACHE_INVALID', 'Z_DATA_ERROR', 'Z_BUF_ERROR'].includes(error?.code)
      || error instanceof SyntaxError || error?.message === 'G-DATA-03: raw CAS corruption') {
      throw new GateError('G-DATA-05', exRightsReceiptCheck, { affectedStockCodes });
    }
    throw error;
  }
}

function quotedDate(value, pattern) {
  const match = String(value ?? '').trim().match(pattern);
  if (!match) return null;
  const [, year, month, day] = match;
  return civilDate(`${year}/${month.padStart(2, '0')}/${day.padStart(2, '0')}`, true);
}

function price(value) {
  const text = String(value).trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) throw new RangeError('invalid quoted price');
  return parseDecimal(text.replaceAll(',', ''));
}

export function exRightsPriceException(source, stock, tradeDate) {
  const { code, market, close } = stock;
  if (!reports[market] || source?.url !== reportUrl(market, tradeDate)) return null;
  try {
    const doc = JSON.parse(source.sourceBytes);
    const report = reports[market];
    if (!['OK', 'ok'].includes(doc.stat)) return null;
    const tables = market === 'TWSE' ? [doc] : doc.tables;
    const matches = tables.filter(table => Array.isArray(table?.fields)
      && report.fields.every(field => table.fields.filter(value => value === field).length === 1));
    if (matches.length !== 1) return null;
    const table = matches[0];
    if (!Array.isArray(table.data) || (market === 'TPEx' && Number(table.totalCount) !== table.data.length)) return null;
    const [dateIndex, codeIndex, lowIndex, highIndex] = report.fields.map(field => table.fields.indexOf(field));
    const rows = table.data.filter(row => Array.isArray(row) && String(row[codeIndex]).trim() === code
      && quotedDate(row[dateIndex], report.datePattern) === tradeDate);
    if (rows.length !== 1) return null;
    const [officialRow] = rows;
    const low = price(officialRow[lowIndex]);
    const high = price(officialRow[highIndex]);
    const actual = price(close);
    if (low.n <= 0n || actual.n * low.d < low.n * actual.d || actual.n * high.d > high.n * actual.d) return null;
    const { url, rawSha256, sourceBytes, fetchedAt } = source;
    return { code, date: tradeDate, kind: 'price-exception', url, rawSha256, sourceBytes, fetchedAt,
      record: { basis: 'ex-rights', code, market, date: tradeDate, officialRow } };
  } catch {
    return null;
  }
}
