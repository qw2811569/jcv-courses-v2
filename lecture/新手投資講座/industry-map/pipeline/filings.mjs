import { canonicalJson, dateValue, sha256, weekdayLabel, requireGate } from '../lib/core-data.mjs';
import { fetchJson } from './raw-store.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { filingCarryContext, carriedFiling, readFilingRaw } from './filing-carry-policy.mjs';

export const FILINGS_SOURCES = [
  { market: 'TWSE', url: 'https://openapi.twse.com.tw/v1/opendata/t187ap06_L_ci' },
  { market: 'TWSE', url: 'https://openapi.twse.com.tw/v1/opendata/t187ap06_L_fh' },
  { market: 'TPEx', url: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap06_O_ci' },
];
function rocDate(text) {
  const value = String(text);
  requireGate(/^\d{7}$/.test(value), 'G-DATA-01', 'filings output date invalid');
  const date = `${Number(value.slice(0, 3)) + 1911}-${value.slice(3, 5)}-${value.slice(5)}`;
  try { dateValue(date); } catch { requireGate(false, 'G-DATA-01', 'filings output date invalid'); }
  return date;
}
export function filingsFromResponses({ responses, judgment, observedOn, root }) {
  dateValue(observedOn);
  requireGate(responses.length === FILINGS_SOURCES.length, 'G-DATA-03', 'filings market coverage unknown');
  const records = [];
  for (const source of FILINGS_SOURCES) {
    const response = responses.find(row => row.url === source.url);
    requireGate(Array.isArray(response?.data) && response.data.length > 0, 'G-DATA-03', 'filings source missing/empty');
    for (const row of response.data) {
      const code = String(row['公司代號'] ?? row.SecuritiesCompanyCode);
      if (!judgment.directions.some(d => d.representative.code === code)) continue;
      const year = Number(row['年度'] ?? row.Year) + 1911; const quarter = Number(row['季別'] ?? row.Season);
      requireGate(Number.isInteger(year) && year >= 2000 && Number.isInteger(quarter) && quarter >= 1 && quarter <= 4, 'G-DATA-03', 'filing period unknown', { affectedStockCodes: [code] });
      const periodEnd = `${year}-${['03-31', '06-30', '09-30', '12-31'][quarter - 1]}`;
      const sourceAsOf = rocDate(row['出表日期'] ?? row.Date);
      requireGate(periodEnd <= sourceAsOf && sourceAsOf <= observedOn && sourceAsOf >= observedOn.slice(0, 7) + '-01', 'G-DATA-01', 'filing stale/future source');
      records.push({ code, market: source.market, periodEnd, periodEndLabel: weekdayLabel(periodEnd), period: `${year}Q${quarter}`, sourceAsOf, sourceAsOfLabel: weekdayLabel(sourceAsOf), source: { url: source.url, rawSha256: response.rawSha256 } });
    }
  }
  let carryContext;
  const stocks = judgment.directions.map(direction => {
    const found = records.filter(row => row.code === direction.representative.code).sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
    if (found.length === 0) {
      if (carryContext === undefined) carryContext = filingCarryContext({ root, judgment, observedOn, reparse: filingsFromResponses });
      const carried = carriedFiling(carryContext, direction.representative.code, observedOn);
      if (carried) found.push(carried);
    }
    requireGate(found.length === 1, 'G-DATA-03', 'filing missing/ambiguous representative', { affectedStockCodes: [direction.representative.code] });
    requireGate(!direction.valuation.eps || !!direction.valuation.eps.periodEnd, 'G-DATA-03', 'EPS periodEnd unknown; filing comparison unavailable', { affectedStockCodes: [direction.representative.code] });
    return { ...found[0], epsWindowStale: !!direction.valuation.eps?.periodEnd && found[0].periodEnd > direction.valuation.eps.periodEnd };
  }).sort((a, b) => a.code.localeCompare(b.code));
  const snapshot = { schema: 'imap.filings/v1', observedOn, observedOnLabel: weekdayLabel(observedOn), status: 'complete', sources: responses.map(row => ({ url: row.url, rawSha256: row.rawSha256 })), stocks };
  for (const row of stocks.filter(row => row.carryForward)) {
    if (!snapshot.sources.some(source => canonicalJson(source) === canonicalJson(row.source))) snapshot.sources.push(row.source);
  }
  validateSnapshot('filings', snapshot, 'G-DATA-03');
  return { snapshot, sha256: sha256(canonicalJson(snapshot)) };
}
export async function ingestFilings({ judgment, observedOn, root, fetchImpl }) {
  const responses = [];
  for (const source of FILINGS_SOURCES) responses.push(await fetchJson(source.url, { root, fetchImpl }));
  return { ...filingsFromResponses({ responses, judgment, observedOn, root }), fetchReceipts: responses.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt })) };
}

/** Reopen the signed policy and originals at the consumer boundary as well. */
export function validateCarriedFilings(filings, judgment, root) {
  if (!filings.stocks.some(row => row.carryForward)) return;
  let rebuilt;
  try {
    const responses = FILINGS_SOURCES.map((source, index) => {
      const saved = filings.sources[index];
      if (saved.url !== source.url) throw Error('source order invalid');
      return readFilingRaw(root, saved);
    });
    rebuilt = filingsFromResponses({ responses, judgment, observedOn: filings.observedOn, root }).snapshot;
  } catch { /* reject unauthenticated carry metadata with the existing data gate */ }
  requireGate(rebuilt && canonicalJson(rebuilt) === canonicalJson(filings), 'G-DATA-03', 'filing missing/ambiguous representative');
}
