import { canonicalJson, requireGate, sha256 } from '../lib/core-data.mjs';
import { parseOfficialMigrations, TWSE_PROFILE_URL, TPEX_PROFILE_URL } from './market-migrations.mjs';
import { parseOfficialCloses, validClose } from './market-ingest.mjs';
import { readOfficialAdmission, readStoredReceiptBytes } from './raw-store.mjs';
import { baselineIdentity } from './official-universe.mjs';

export function quoteUrl(market, date) {
  return market === 'TWSE'
    ? `https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date=${date.replaceAll('-', '')}&type=ALLBUT0999`
    : `https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=${date.replaceAll('-', '/')}&response=json`;
}
const profileUrl = market => market === 'TWSE' ? TWSE_PROFILE_URL : TPEX_PROFILE_URL;
const codeOf = row => String(row['公司代號'] ?? row.SecuritiesCompanyCode);
const nameOf = row => row['公司簡稱'] ?? row.CompanyAbbreviation;
function quoteRow(source, market, date, code, name) {
  requireGate(source.url === quoteUrl(market, date), 'G-DATA-03', 'profile reconciliation quote endpoint mismatch', () => ({ affectedStockCodes: [code] }));
  const doc = JSON.parse(source.sourceBytes);
  const closes = parseOfficialCloses(doc, market, date);
  const field = market === 'TWSE' ? '證券代號' : '代號';
  const nameField = market === 'TWSE' ? '證券名稱' : '名稱';
  const table = doc.tables.find(t => t.fields?.includes(field) && t.fields.some(f => /^收盤/.test(f)));
  const rows = table.data.filter(row => row[table.fields.indexOf(field)] === code);
  requireGate(rows.length === 1 && rows[0][table.fields.indexOf(nameField)] === name && validClose(closes.get(code)),
    'G-DATA-03', 'profile reconciliation quote identity/close mismatch', () => ({ affectedStockCodes: [code] }));
}

/** Reopen the historical selection, not merely any same-day receipt. */
export function baselineProfileSources({ baseline, market, root }) {
  const context = baseline.officialContext;
  const admission = readOfficialAdmission({ root, contextRef: context?.contextRef });
  const { contextRef, ...unreferenced } = context ?? {};
  const opening = admission?.admissionPreimage;
  const selectedProfiles = baseline.stocks.map(({ code, name, officialName, market, industryCode, industry }) => ({ code, name, officialName, market, industryCode, industry }));
  requireGate(opening && context.tradeDate === baseline.tradeDate && opening.tradeDate === baseline.tradeDate
    && baseline.source?.officialAdmission === contextRef
    && canonicalJson(admission.context) === canonicalJson(unreferenced)
    && context.baselineSha256 === baselineIdentity(opening.baseline)
    && context.contextSha256 === sha256(canonicalJson({ tradeDate: baseline.tradeDate, baselineSha256: context.baselineSha256 }))
    && baseline.calendarSha256 === sha256(canonicalJson(opening.calendar))
    && canonicalJson(opening.sources) === canonicalJson(admission.sources)
    && Array.isArray(opening.profiles) && canonicalJson([...opening.profiles].sort((a, b) => a.code.localeCompare(b.code))) === canonicalJson(selectedProfiles)
    && Object.entries(opening.rawSha256).every(([key, value]) => baseline.source.rawSha256[key] === value),
  'G-DATA-03', 'profile reconciliation baseline selection mismatch');
  return ['universe-', 'official-'].map(key => {
    const selected = admission.sources.filter(source => source.rawSha256 === opening.rawSha256[key + market]
      && source.url === (key === 'universe-' ? profileUrl(market) : quoteUrl(market, baseline.tradeDate)));
    requireGate(selected.length === 1, 'G-DATA-03', 'profile reconciliation baseline receipt ambiguous');
    const sourceBytes = readStoredReceiptBytes({ root, ...selected[0] });
    requireGate(sourceBytes !== null, 'G-DATA-03', 'profile reconciliation baseline CAS unavailable');
    return { ...selected[0], sourceBytes };
  });
}

/** Explain a profile omission with immutable evidence, without changing the
 * listing date or treating an already-traded stock as a new IPO exemption. */
export function profileReconciliation({ baseline, current, tradeDate, profile, sources, contextSha256, evidenceRoot }) {
  const { code, name, market } = current;
  requireGate(['TWSE', 'TPEx'].includes(market) && baseline.tradeDate < tradeDate
    && !baseline.stocks.some(row => row.code === code), 'G-DATA-03', 'profile reconciliation is addition-only', () => ({ affectedStockCodes: [code] }));
  const selected = baselineProfileSources({ baseline, market, root: evidenceRoot });
  const [oldProfile, oldQuote, currentQuote] = sources;
  requireGate(selected.every((source, index) => ['url', 'rawSha256', 'fetchedAt', 'sourceBytes'].every(key => source[key] === sources[index]?.[key])),
    'G-DATA-03', 'profile reconciliation historical selection changed', () => ({ affectedStockCodes: [code] }));
  requireGate(sources.length === 3 && profile.url === profileUrl(market) && oldProfile.url === profile.url
    && oldProfile.rawSha256 === baseline.source?.rawSha256?.['universe-' + market]
    && oldQuote.rawSha256 === baseline.source?.rawSha256?.['official-' + market],
  'G-DATA-03', 'profile reconciliation baseline source mismatch', () => ({ affectedStockCodes: [code] }));
  const oldRows = JSON.parse(oldProfile.sourceBytes); const currentRows = JSON.parse(profile.sourceBytes);
  requireGate(Array.isArray(oldRows) && !oldRows.some(row => codeOf(row) === code)
    && Array.isArray(currentRows) && currentRows.filter(row => codeOf(row) === code && nameOf(row) === name).length === 1,
  'G-DATA-03', 'profile reconciliation profile identity/absence mismatch', () => ({ affectedStockCodes: [code] }));
  const listings = parseOfficialMigrations(profile).filter(row => row.code === code && row.name === name
    && row.kind === 'listing' && row.toMarket === market && row.date <= baseline.tradeDate);
  requireGate(listings.length === 1, 'G-DATA-03', 'profile reconciliation listing date ambiguous/future', () => ({ affectedStockCodes: [code] }));
  for (const source of [profile, ...sources]) requireGate(source.provenance === 'controlled-cas/v1'
    && source.contextSha256 === contextSha256, 'G-DATA-03', 'profile reconciliation context mismatch', () => ({ affectedStockCodes: [code] }));
  quoteRow(oldQuote, market, baseline.tradeDate, code, name);
  quoteRow(currentQuote, market, tradeDate, code, name);
  const row = listings[0];
  return { code, date: row.date, kind: 'listing', ...profile,
    record: { code, date: row.date, kind: 'listing', name, toMarket: market, officialRow: row.officialRow,
      reconciliation: { schema: 'imap.profile-reconciliation/v1', baselineDate: baseline.tradeDate, tradeDate,
        baselineSha256: baselineIdentity(baseline), sources } } };
}
export function verifyProfileReconciliation(event, options) {
  try {
    const { record, ...profile } = event;
    const { code, date, kind, ...source } = profile;
    return record?.reconciliation?.schema === 'imap.profile-reconciliation/v1'
      && canonicalJson(event) === canonicalJson(profileReconciliation({ ...options, profile: source, sources: record.reconciliation.sources }));
  } catch { return false; }
}
