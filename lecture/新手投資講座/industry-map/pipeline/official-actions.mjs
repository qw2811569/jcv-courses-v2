import { requireGate, GateError, weekdayLabel } from '../lib/core-data.mjs';
import { fetchJson } from './raw-store.mjs';
import { TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, TPEX_DELISTING_URL, civilDate } from './market-migrations.mjs';
const wrap = (r, url, extra = {}) => ({ url, sourceBytes: r.sourceBytes, rawSha256: r.rawSha256, fetchedAt: r.fetchedAt, ...extra });
function years(tradeDate, baselineDate) {
  requireGate(/^\d{4}-\d{2}-\d{2}$/.test(tradeDate ?? ''), 'G-DATA-03', 'official action trade date invalid');
  requireGate(baselineDate === undefined || (/^\d{4}-\d{2}-\d{2}$/.test(baselineDate) && baselineDate <= tradeDate), 'G-DATA-03', 'official action baseline date invalid');
  try { weekdayLabel(tradeDate); if (baselineDate !== undefined) weekdayLabel(baselineDate); } catch { throw new GateError('G-DATA-03', 'official action civil date invalid'); }
  const first = Number((baselineDate ?? tradeDate).slice(0, 4)); const last = Number(tradeDate.slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, index) => String(first + index));
}
export function officialActionUrls(tradeDate, { baselineDate } = {}) { return [TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, ...years(tradeDate, baselineDate).map(year => `${TPEX_DELISTING_URL}?date=${year}&response=json`)]; }
export async function fetchOfficialActionSources({ tradeDate, baselineDate, fetchImpl, root, allowPartial = false } = {}) {
  const urls = officialActionUrls(tradeDate, { baselineDate }); const out = [];
  for (const url of urls) {
    try { out.push(wrap(await fetchJson(url, { fetchImpl, root }), url)); }
    catch (error) {
      // A declared TPEx year is part of the requested action window, rather
      // than an optional corroborating endpoint.  Partial collection may omit
      // one of the other action feeds, but never a requested year.
      if (!allowPartial || url.startsWith(TPEX_DELISTING_URL + '?')) throw new GateError('G-DATA-03', 'required official action source unavailable');
    }
  }
  requireGate(out.length > 0, 'G-DATA-03', 'all official action sources unavailable');
  for (const tpex of out.filter(row => row.url.startsWith(TPEX_DELISTING_URL + '?'))) {
    const doc = JSON.parse(tpex.sourceBytes); const t = doc.tables?.[0]; const requestedYear = new URL(tpex.url).searchParams.get('date');
    requireGate(t && Array.isArray(t.fields) && Array.isArray(t.data), 'G-DATA-03', 'TPEx delisting schema invalid');
    const total = Number(t.totalCount);
    requireGate(Number.isInteger(total) && total >= t.data.length && doc.date === requestedYear, 'G-DATA-03', 'TPEx delisting response incomplete');
    const codeAt = t.fields.indexOf('股票代號'); const dateAt = t.fields.indexOf('終止上櫃日期');
    requireGate(codeAt >= 0 && dateAt >= 0, 'G-DATA-03', 'TPEx delisting official columns missing');
    const seen = new Set();
    const validateRow = row => {
      requireGate(Array.isArray(row) && row.length >= t.fields.length && /^\d{4}$/.test(String(row[codeAt] ?? '')), 'G-DATA-03', 'TPEx delisting row malformed');
      const date = civilDate(row[dateAt], true);
      requireGate(date && date.slice(0, 4) === requestedYear, 'G-DATA-03', 'TPEx delisting effective year invalid');
      const key = `${row[codeAt]}\0${date}`;
      requireGate(!seen.has(key), 'G-DATA-03', 'TPEx delisting duplicate identity');
      seen.add(key);
    };
    for (const row of t.data) validateRow(row);
    for (let offset = t.data.length; offset < total; offset += 10) {
      const u = new URL(TPEX_DELISTING_URL);
      for (const [key, value] of Object.entries({ date: doc.date, response: 'json', 'paging-offset': String(offset), 'paging-size': '10', 'paging-table': '0', 'paging-order': '0', 'paging-dir': 'asc' })) u.searchParams.set(key, value);
      let fetched;
      try { fetched = await fetchJson(String(u), { fetchImpl, root }); }
      catch { throw new GateError('G-DATA-03', 'TPEx delisting page unavailable'); }
      const page = wrap(fetched, String(u), { tableFields: t.fields });
      const body = JSON.parse(page.sourceBytes);
      requireGate(body.date === doc.date && Number(body.totalCount) === total && Array.isArray(body.data) && !body.tables, 'G-DATA-03', 'TPEx delisting page schema/year invalid');
      requireGate(body.data.length === Math.min(10, total - offset), 'G-DATA-03', 'TPEx delisting page incomplete');
      for (const row of body.data) validateRow(row);
      out.push(page);
    }
  }
  return out;
}
