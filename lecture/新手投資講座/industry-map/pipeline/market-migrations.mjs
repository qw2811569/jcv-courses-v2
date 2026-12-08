import { readFileSync } from 'node:fs';
import { canonicalJson, sha256, requireGate, weekdayLabel } from '../lib/core-data.mjs';

export const TWSE_NEW_LISTING_URL = 'https://www.twse.com.tw/rwd/zh/company/newlisting?response=json';
export const TWSE_DELISTING_URL = 'https://openapi.twse.com.tw/v1/company/suspendListingCsvAndHtml';
export const TWSE_PROFILE_URL = 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L';
export const TPEX_PROFILE_URL = 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O';
export const TPEX_DELISTING_URL = 'https://www.tpex.org.tw/www/zh-tw/company/deListed';
const pin = { url: TWSE_NEW_LISTING_URL, path: new URL('market-migrations/twse-newlisting-20261022.json', import.meta.url), rawSha256: '5bacd57581159fef5c2f4d61509b54b133db2aa12e397b33732ca3705348c67b' };
const exact = new Set([TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, TWSE_PROFILE_URL, TPEX_PROFILE_URL]);
function knownUrl(value) { try { const u = new URL(value); return exact.has(value) || (u.origin + u.pathname === TPEX_DELISTING_URL && /^\d{4}$/.test(u.searchParams.get('date') ?? '') && u.searchParams.get('response') === 'json'); } catch { return false; } }
export function civilDate(value, roc = false) {
  const text = String(value ?? '').trim();
  const m = text.match(roc ? /^(\d{2,3})(?:[.\/-]?(\d{2})[.\/-]?(\d{2}))$/ : /^(\d{4})(?:[.\/-]?(\d{2})[.\/-]?(\d{2}))$/); if (!m) return null;
  const y = Number(m[1]) + (roc ? 1911 : 0); const result = `${String(y).padStart(4, '0')}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`;
  try { weekdayLabel(result); } catch { return null; } const d = new Date(result + 'T00:00:00Z');
  return d.getUTCFullYear() === y && d.getUTCMonth() + 1 === Number(m[2]) && d.getUTCDate() === Number(m[3]) ? result : null;
}
function document(source) {
  requireGate(knownUrl(source?.url), 'G-DATA-03', 'migration source endpoint invalid');
  requireGate(typeof source.sourceBytes === 'string' && sha256(source.sourceBytes) === source.rawSha256, 'G-DATA-03', 'migration source bytes changed');
  if (source.url === pin.url && source.provenance === undefined) requireGate(source.rawSha256 === pin.rawSha256 && source.fetchedAt === undefined, 'G-DATA-03', 'migration pinned digest mismatch');
  if (source.provenance !== undefined) requireGate(source.provenance === 'controlled-cas/v1' && Number.isFinite(Date.parse(source.fetchedAt)), 'G-DATA-03', 'migration provenance invalid');
  try { return JSON.parse(source.sourceBytes); } catch { requireGate(false, 'G-DATA-03', 'migration source JSON invalid'); }
}
function table(doc, fields, source) { const candidates = doc.tables ?? (Array.isArray(doc.data) && Array.isArray(source?.tableFields) ? [{ fields: source.tableFields, data: doc.data }] : [doc]); const t = candidates.find(x => fields.every(f => x.fields?.includes(f))); requireGate(t && Array.isArray(t.data), 'G-DATA-03', 'migration official columns missing'); return t; }
function event(x) { requireGate(/^\d{4}$/.test(x.code) && x.date, 'G-DATA-03', 'official migration identity/date invalid', () => ({ affectedStockCodes: [x.code] })); return x; }
function profileRows(doc, market) { requireGate(Array.isArray(doc), 'G-DATA-03', 'profile migration schema invalid'); return doc.flatMap(row => { const code = String(row['公司代號'] ?? row.SecuritiesCompanyCode ?? ''); const raw = row['上市日期'] ?? row['上櫃日期'] ?? row.DateOfListing; const date = civilDate(raw, /^\d{2,3}[.\/-]/.test(String(raw ?? ''))); return /^\d{4}$/.test(code) && date ? [event({ code, date, kind: 'listing', name: row['公司簡稱'] ?? row.CompanyAbbreviation, toMarket: market, officialRow: row })] : []; }); }
export function parseOfficialMigrations(source) {
  const doc = document(source);
  if (source.url === TWSE_PROFILE_URL) return profileRows(doc, 'TWSE');
  if (source.url === TPEX_PROFILE_URL) return profileRows(doc, 'TPEx');
  if (source.url === TWSE_DELISTING_URL) { requireGate(Array.isArray(doc), 'G-DATA-03', 'TWSE delisting schema invalid'); return doc.filter(row => /^\d{4}$/.test(String(row.Code))).map(row => event({ code: String(row.Code), date: civilDate(row.DelistingDate, true), kind: 'delisting', name: row.Company, fromMarket: 'TWSE', officialRow: row })); }
  if (source.url.startsWith(TPEX_DELISTING_URL + '?')) { const t = table(doc, ['股票代號', '公司名稱', '終止上櫃日期'], source); const at = Object.fromEntries(t.fields.map((f, i) => [f, i])); return t.data.map(row => event({ code: String(row[at['股票代號']]), date: civilDate(row[at['終止上櫃日期']], /^\d{2,3}[.\/-]/.test(String(row[at['終止上櫃日期']]))), kind: 'delisting', name: row[at['公司名稱']], fromMarket: 'TPEx', officialRow: row })); }
  const t = table(doc, ['公司代號', '公司簡稱', '股票上市買賣日期', '備註']); const at = Object.fromEntries(t.fields.map((f, i) => [f, i]));
  return t.data.flatMap(row => { const code = String(row[at['公司代號']]); if (!/^\d{4}$/.test(code)) return []; const date = civilDate(row[at['股票上市買賣日期']], true); requireGate(date, 'G-DATA-03', 'official migration date invalid', () => ({ affectedStockCodes: [code] })); const note = String(row[at['備註']] ?? '').trim(); const tokens = note.split(/[、，,]/).map(x => x.trim()).filter(Boolean); const transfer = tokens.includes('櫃轉市'); requireGate(transfer ? tokens.every(x => ['櫃轉市', '科技事業'].includes(x)) : note === '' || /^(?:科技事業|文創事業|創新板(?:第一上市|，採無面額發行)?|股份轉換|轉換股份|轉金融控股|原名.+|\d{3}\.\d{2}\.\d{2}董事會決議重新審議|.+(?:於當日)?下市，?.+上市|科技事業\(原.+\))$/.test(note), 'G-DATA-03', 'unknown official migration semantics', () => ({ affectedStockCodes: [code] })); return [event({ code, date, kind: transfer ? 'market-transfer' : 'listing', name: row[at['公司簡稱']], fromMarket: transfer ? 'TPEx' : undefined, toMarket: 'TWSE', officialRow: row })]; });
}
export function pinnedOfficialMigrationSources() { const sourceBytes = readFileSync(pin.path, 'utf8'); requireGate(sha256(sourceBytes) === pin.rawSha256, 'G-DATA-03', 'migration source bytes changed'); return [{ url: pin.url, rawSha256: pin.rawSha256, sourceBytes }]; }
function sourceReceipt(source) { return Object.fromEntries(Object.entries({ url: source.url, rawSha256: source.rawSha256, sourceBytes: source.sourceBytes, fetchedAt: source.fetchedAt, provenance: source.provenance, contextSha256: source.contextSha256, tableFields: source.tableFields }).filter(([, value]) => value !== undefined)); }
function receipt(row, source, criteria) {
  const match = migrationMatchChecks(row, criteria);
  const nameMatch = match.legacyName ? undefined : match.nameMatch;
  return { code: row.code, date: row.date, kind: row.kind, ...sourceReceipt(source), record: Object.fromEntries(Object.entries({ code: row.code, date: row.date, kind: row.kind, name: row.name, fromMarket: row.fromMarket, toMarket: row.toMarket, officialRow: row.officialRow, nameMatch }).filter(([, value]) => value !== undefined)) };
}
const normalizedName = value => typeof value === 'string' ? value.normalize('NFKC').trim() : '';
export function meetsMigrationBaselineDate(date, { kind, baselineDate }) {
  // The effective-day profile snapshot may still list the stock, so a same-day delisting can explain its later removal.
  return kind === 'delisting' ? date >= baselineDate : date > baselineDate;
}
export function migrationMatchChecks(row, c) {
  const expectedName = c.kind === 'delisting' && c.fromMarket === 'TPEx' && c.officialName !== undefined ? c.officialName : c.name;
  const legacyName = expectedName === undefined || row.name === expectedName;
  let nameMatch = legacyName ? 'legacy' : null;
  if (!legacyName && c.kind === 'delisting' && c.fromMarket === 'TWSE' && row.kind === 'delisting' && row.fromMarket === 'TWSE') {
    const actual = normalizedName(row.name);
    // Only abbreviations get Unicode normalization. Full names are exact.
    if (actual && actual === normalizedName(expectedName)) nameMatch = 'baseline-name-normalized';
    else if (actual && row.name === c.officialName) nameMatch = 'baseline-official-name';
  }
  return { code: row.code === c.code, kind: row.kind === c.kind,
    meetsBaselineDate: meetsMigrationBaselineDate(row.date, c), onOrBeforeTradeDate: row.date <= c.tradeDate,
    fromMarket: c.fromMarket === undefined || row.fromMarket === c.fromMarket,
    toMarket: c.toMarket === undefined || row.toMarket === c.toMarket,
    legacyName, name: nameMatch !== null, nameMatch };
}
function matches(row, criteria) {
  const { code, kind, meetsBaselineDate, onOrBeforeTradeDate, fromMarket, toMarket, name } = migrationMatchChecks(row, criteria);
  return code && kind && meetsBaselineDate && onOrBeforeTradeDate && fromMarket && toMarket && name;
}
function matchingRows(entries, criteria) {
  let candidates = entries.filter(({ row }) => matches(row, criteria));
  if (criteria.kind === 'delisting') {
    // Preserve the original selection and receipts whenever a later row matches.
    const later = candidates.filter(({ row }) => row.date > criteria.baselineDate);
    if (later.length) candidates = later;
  }
  // Previously accepted exact matches and their receipts must still replay.
  const legacy = candidates.filter(({ row }) => migrationMatchChecks(row, criteria).legacyName);
  return legacy.length ? legacy : candidates;
}
function identity(row) { return canonicalJson(Object.fromEntries(['code','date','kind','name','fromMarket','toMarket'].filter(k => row[k] !== undefined).map(k => [k,row[k]]))); }
export function findOfficialMigration(criteria, sources = pinnedOfficialMigrationSources()) {
  const all = sources.flatMap(source => parseOfficialMigrations(source).map(row => ({ row, source })))
    .filter(({ row }) => row.code === criteria.code && meetsMigrationBaselineDate(row.date, criteria) && row.date <= criteria.tradeDate);
  const found = matchingRows(all, criteria);
  requireGate(new Set(found.map(x => identity(x.row))).size <= 1, 'G-DATA-03', 'conflicting official migrations', () => ({ affectedStockCodes: [criteria.code] }));
  if (criteria.kind === 'market-transfer' && found.length) {
    const corroborating = all.filter(x => (x.row.kind === 'market-transfer' && x.row.fromMarket === criteria.fromMarket && x.row.toMarket === criteria.toMarket) || (x.row.kind === 'listing' && x.row.toMarket === criteria.toMarket));
    requireGate(corroborating.every(x => x.row.date === found[0].row.date), 'G-DATA-03', 'conflicting official migrations', () => ({ affectedStockCodes: [criteria.code] }));
  }
  if (found.length) requireGate(!all.some(x => x.source.url === TWSE_NEW_LISTING_URL && x.row.date === found[0].row.date && x.row.kind !== found[0].row.kind), 'G-DATA-03', 'conflicting official migrations', () => ({ affectedStockCodes: [criteria.code] })); if (found.length) return receipt(found[0].row, found[0].source, criteria);
  if (criteria.kind === 'market-transfer' && criteria.fromMarket === 'TWSE' && criteria.toMarket === 'TPEx') {
    const left = all.filter(x => x.row.kind === 'delisting' && x.row.fromMarket === 'TWSE'); const right = all.filter(x => x.row.kind === 'listing' && x.row.toMarket === 'TPEx');
    const pairs = left.flatMap(a => right.filter(b => b.row.date === a.row.date && b.row.name === a.row.name).map(b => [a, b]));
    requireGate(pairs.length <= 1, 'G-DATA-03', 'conflicting official migrations', () => ({ affectedStockCodes: [criteria.code] }));
    if (pairs.length === 1) { const [a, b] = pairs[0]; requireGate(!all.some(x => x.source.url === TWSE_NEW_LISTING_URL && x.row.kind === 'listing' && x.row.date === a.row.date), 'G-DATA-03', 'conflicting official migrations', () => ({ affectedStockCodes: [criteria.code] })); const row = { code: criteria.code, date: a.row.date, kind: 'market-transfer', name: a.row.name, fromMarket: 'TWSE', toMarket: 'TPEx', officialRow: { delisting: a.row.officialRow, listing: b.row.officialRow } }; return { code: row.code, date: row.date, kind: row.kind, sources: [sourceReceipt(a.source), sourceReceipt(b.source)], record: row }; }
  }
  return null; }
export function verifyMigrationReceipt(value, criteria, contextSha256) {
  try {
    if (Array.isArray(value.sources)) {
      if (value.sources.length !== 2 || value.sources.some(source => source.contextSha256 !== contextSha256)) return false;
      return canonicalJson(value) === canonicalJson(findOfficialMigration(criteria, value.sources));
    }
    if (value.provenance !== undefined && value.contextSha256 !== contextSha256) return false;
    const rows = matchingRows(parseOfficialMigrations(value).map(row => ({ row })), criteria);
    return rows.length === 1 && canonicalJson(value) === canonicalJson(receipt(rows[0].row, value, criteria));
  } catch { return false; }
}
export function listingPriceException(listing, market) {
  requireGate(listing?.kind === 'listing' && listing.record?.officialRow && ['TWSE', 'TPEx'].includes(market), 'G-DATA-03', 'listing price proof invalid', () => ({ affectedStockCodes: [listing?.code] }));
  return { code: listing.code, date: listing.date, kind: 'price-exception', url: listing.url, rawSha256: listing.rawSha256,
    sourceBytes: listing.sourceBytes, fetchedAt: listing.fetchedAt, provenance: listing.provenance, contextSha256: listing.contextSha256,
    record: { code: listing.code, market, date: listing.date, profile: { url: listing.url, rawSha256: listing.rawSha256 },
      transitionSha256: sha256(canonicalJson(listing)), officialRow: listing.record.officialRow } };
}
export function verifyListingPriceException(value, listing, market) {
  try { return canonicalJson(value) === canonicalJson(listingPriceException(listing, market)); } catch { return false; }
}
export function reviewedMarketTransfer(prior, current, baselineDate, tradeDate, sources) { return prior?.code === '8908' && current?.code === '8908' && prior.market === 'TPEx' && current.market === 'TWSE' ? findOfficialMigration({ code: '8908', kind: 'market-transfer', fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate, tradeDate }, sources) : null; }
export function hasReviewedMarketTransfer(events, prior, current, baselineDate, tradeDate, contextSha256) { const c = events?.filter(e => e.kind === 'market-transfer' && e.code === current.code) ?? []; const criteria = { code: current.code, kind: 'market-transfer', fromMarket: prior.market, toMarket: current.market, baselineDate, tradeDate }; if (c.length !== 1) return false; if (contextSha256 !== undefined) return verifyMigrationReceipt(c[0], criteria, contextSha256); try { return canonicalJson(c[0]) === canonicalJson(reviewedMarketTransfer(prior, current, baselineDate, tradeDate)); } catch { return false; } }
