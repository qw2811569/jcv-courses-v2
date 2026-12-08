import { verifyProfileReconciliation } from './profile-reconciliation.mjs';
import { canonicalJson, sha256, weekdayLabel, offsetDate, requireGate, GateError } from '../lib/core-data.mjs';
import { parseDecimal, displayFixed } from '../lib/valuation-math.mjs';
import { isTradeDate } from './calendar.mjs';
import { fetchJson, readOfficialAdmission, readStoredReceiptBytes, recordOfficialAdmission, verifyRawReceipt, verifyStoredReceipt } from './raw-store.mjs';
import { validateCriticalMarket, earlyFetch, officialCloseUrls } from './early-market.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { findOfficialMigration, verifyMigrationReceipt, reviewedMarketTransfer, hasReviewedMarketTransfer, listingPriceException, verifyListingPriceException, meetsMigrationBaselineDate } from './market-migrations.mjs';
import { TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, TPEX_DELISTING_URL } from './market-migrations.mjs';
import { baselineIdentity, resolveOfficialUniverseChanges } from './official-universe.mjs';
import { officialActionUrls } from './official-actions.mjs';
import { exRightsDuplicateCheck, exRightsPriceException, exRightsReceiptCheck, fetchExRights, isExRightsProof } from './ex-rights.mjs';

export const FINMIND_URL = 'https://api.finmindtrade.com/api/v4/data';
const markets = ['TWSE', 'TPEx'];
export function decimal(value) {
  const text = String(value).replaceAll(',', '').trim();
  parseDecimal(text); return text;
}
export function validClose(value) {
  try { return positive(value) && Number.isFinite(Number(decimal(value))) && Number(displayFixed(parseDecimal(decimal(value)))) > 0; }
  catch { return false; }
}
const windowReasons = ['no_actual_start_close', 'no_actual_end_close', 'no_adjusted_start_close', 'no_adjusted_end_close'];
export function stockWindow({ startClose, endClose, adjustedStart, adjustedEnd }) {
  const reasons = windowReasons.filter((_, index) => !validClose([startClose, endClose, adjustedStart, adjustedEnd][index]));
  const actualMissing = reasons.some(reason => reason.startsWith('no_actual_'));
  return { priceReturnPct: actualMissing ? null : percent(startClose, endClose),
    totalReturnPct: reasons.length ? null : percent(adjustedStart, adjustedEnd), reasons };
}
export function marketMetrics(snapshot) {
  const suspended = new Set((snapshot.universe.suspended ?? []).filter(event => officialEvent(event, event.code, snapshot.tradeDate, 'suspension')).map(event => event.code));
  const eligible = snapshot.stocks.filter(row => !suspended.has(row.code));
  const valid = eligible.filter(row => validClose(row.close)).length;
  const nullWindows = Object.fromEntries(['5', '20', '60'].map(w => [w, snapshot.stocks.filter(row => row.windows[w].priceReturnPct === null || row.windows[w].totalReturnPct === null).length]));
  return { universe: snapshot.stocks.length, officialSuspended: snapshot.stocks.length - eligible.length, denominator: eligible.length,
    validCloses: valid, validCloseRatio: eligible.length ? valid / eligible.length : 0, nullWindows,
    nullWindowStocks: snapshot.stocks.filter(row => Object.values(row.windows).some(w => w.priceReturnPct === null || w.totalReturnPct === null)).length };
}
function positive(value) { const parsed = parseDecimal(decimal(value)); return parsed.n > 0n; }
export function equalDecimal(a, b) {
  const x = parseDecimal(decimal(a)); const y = parseDecimal(decimal(b)); return x.n * y.d === y.n * x.d;
}
function percent(a, b) {
  let start; let end;
  try { start = parseDecimal(decimal(a)); end = parseDecimal(decimal(b)); }
  catch { throw new GateError('G-DATA-02', 'window endpoint missing/non-finite'); }
  requireGate(start.n > 0n && end.n > 0n, 'G-DATA-02', 'window endpoint nonpositive');
  return Number(displayFixed({ n: (end.n * start.d - start.n * end.d) * 100n, d: end.d * start.n }, 8));
}
export function universeHash(stocks) {
  return sha256(canonicalJson(stocks.map(({ code, market }) => ({ code, market })).sort((a, b) => a.code.localeCompare(b.code))));
}
export function anchorCodes(stocks, representativeCodes, tradeDate, criticalCodes = representativeCodes) {
  const seed = sha256(universeHash(stocks) + tradeDate);
  const required = new Set(criticalCodes);
  const sample = stocks.filter(row => !required.has(row.code)).map(row => ({ code: row.code, hash: sha256(seed + row.code) }))
    .sort((a, b) => a.hash.localeCompare(b.hash) || a.code.localeCompare(b.code)).slice(0, 20).map(row => row.code);
  requireGate(sample.length === 20, 'G-DATA-04', 'insufficient sampling universe');
  return { seed, codes: [...required, ...sample].sort() };
}
export function parseOfficialCloses(doc, market, tradeDate) {
  requireGate(markets.includes(market), 'G-DATA-03', 'official market invalid');
  const date = String(doc.date ?? '').replaceAll('/', '');
  requireGate(date === tradeDate.replaceAll('-', ''), 'G-DATA-01', 'official returned year/trade date mismatch');
  const tables = doc.tables ?? [];
  const table = tables.find(row => row.fields?.includes(market === 'TWSE' ? '證券代號' : '代號') && row.fields?.some(field => /^收盤/.test(field)));
  requireGate(doc.stat === undefined || doc.stat === 'OK' || doc.stat === 'ok', 'G-CAL-01', 'official market unknown');
  requireGate(table?.data?.length > 0, 'G-CAL-01', 'official market empty/partial');
  const codeIndex = table.fields.indexOf(market === 'TWSE' ? '證券代號' : '代號');
  const closeIndex = table.fields.findIndex(field => /^收盤/.test(field));
  const result = new Map();
  for (const row of table.data) {
    const code = row[codeIndex];
    if (!/^\d{4}$/.test(code)) continue;
    let close;
    try { close = decimal(row[closeIndex]); } catch { continue; }
    if (!positive(close)) continue;
    requireGate(!result.has(code), 'G-DATA-03', 'duplicate official code', { affectedStockCodes: [code] }); result.set(code, close);
  }
  requireGate(result.size > 0, 'G-CAL-01', 'official stock market missing');
  return result;
}
function listingDate(value) {
  const digits = String(value ?? '').replaceAll('/', '').replaceAll('-', '');
  const date = /^\d{7}$/.test(digits) ? `${Number(digits.slice(0, 3)) + 1911}-${digits.slice(3, 5)}-${digits.slice(5)}`
    : /^\d{8}$/.test(digits) ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}` : null;
  if (date) weekdayLabel(date);
  return date;
}
export function officialEvent(event, code, date, kind) {
  if (!(event?.code === code && event.date === date && event.kind === kind
    && /^https:\/\/(?:(?:www|openapi)\.)?(?:twse\.com\.tw|tpex\.org\.tw)\//.test(event.url ?? '')
    && typeof event.sourceBytes === 'string' && sha256(event.sourceBytes) === event.rawSha256 && event.record)) return false;
  try {
    const source = JSON.parse(event.sourceBytes); const records = Array.isArray(source) ? source : source.data;
    const nativeRecord = kind === 'price-exception' ? event.record.officialRow : event.record;
    if (!Array.isArray(records) || !records.some(row => canonicalJson(row) === canonicalJson(nativeRecord))) return false;
    if (kind === 'price-exception') return event.record.code === code && event.record.date === date
      && markets.includes(event.record.market) && event.record.profile?.url === event.url
      && event.record.profile?.rawSha256 === event.rawSha256 && typeof event.record.transitionSha256 === 'string';
    if (kind === 'listing' && /\/t187ap03_L$|\/mopsfin_t187ap03_O$/.test(event.url)) {
      return String(event.record['公司代號'] ?? event.record.SecuritiesCompanyCode) === code
        && listingDate(event.record['上市日期'] ?? event.record.DateOfListing) === date;
    }
    return event.record.code === code && event.record.date === date && event.record.kind === kind;
  } catch { return false; }
}

/** Fetch and admit the official market inputs which do not consume FinMind quota. */
export async function admitOfficialMarket({ tradeDate, calendar, representativeCodes, criticalCodes = representativeCodes, baseline = null, baselineLineage = null, root, fetchImpl, events = [] }) {
  fetchImpl = earlyFetch(fetchImpl);
  requireGate(isTradeDate(tradeDate, calendar), 'G-CAL-01', 'requested day closed');
  if (baseline) requireGate(baseline?.schema === 'imap.market/v1' && Array.isArray(baseline.stocks)
    && typeof baseline.tradeDate === 'string' && baseline.tradeDate <= tradeDate, 'G-DIFF-01', 'market baseline invalid/future');
  const official = {}; const profiles = []; const resolvedEvents = [...events]; const rawSha256 = {}; const profileSources = {}; const closeSources = {}; const admissionSources = [];
  const closeUrls = officialCloseUrls(tradeDate);
  for (const market of markets) {
    const url = closeUrls[market];
    const response = await fetchJson(url, { fetchImpl, root });
    admissionSources.push(response);
    closeSources[market] = { url, sourceBytes: response.sourceBytes, rawSha256: response.rawSha256, fetchedAt: response.fetchedAt };
    official[market] = parseOfficialCloses(response.data, market, tradeDate); rawSha256['official-' + market] = response.rawSha256;
    const profileUrl = market === 'TWSE' ? 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L' : 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O';
    const profile = await fetchJson(profileUrl, { fetchImpl, root }); profileSources[market] = { url: profileUrl, sourceBytes: profile.sourceBytes, rawSha256: profile.rawSha256, fetchedAt: profile.fetchedAt }; rawSha256['universe-' + market] = profile.rawSha256;
    admissionSources.push(profile);
    requireGate(Array.isArray(profile.data) && profile.data.length > 0, 'G-CAL-01', 'official universe missing');
    for (const row of profile.data) {
      const code = String(row['公司代號'] ?? row.SecuritiesCompanyCode);
      if (!/^\d{4}$/.test(code)) continue;
      profiles.push({ code, name: row['公司簡稱'] ?? row.CompanyAbbreviation, officialName: row['公司名稱'] ?? row.CompanyName ?? row['公司簡稱'] ?? row.CompanyAbbreviation, market, industryCode: String(row['產業別'] ?? row.SecuritiesIndustryCode), industry: row['產業別'] ?? row.SecuritiesIndustryCode });
    }
  }
  requireGate(profiles.length > 0 && new Set(profiles.map(row => row.code)).size === profiles.length, 'G-DATA-03', 'empty/duplicate official universe', () => ({ affectedStockCodes: profiles.filter((row, i) => profiles.findIndex(other => other.code === row.code) !== i).map(row => row.code) }));
  requireGate(markets.every(market => profiles.some(row => row.market === market)), 'G-DATA-03', 'missing official market');
  requireGate(profiles.every(row => typeof row.name === 'string' && row.name.length > 0
    && typeof row.industryCode === 'string' && row.industryCode.length > 0
    && typeof row.industry === 'string'), 'G-DATA-03', 'official profile identity invalid', () => ({ affectedStockCodes: profiles.filter(row => !(typeof row.name === 'string' && row.name.length > 0 && typeof row.industryCode === 'string' && row.industryCode.length > 0 && typeof row.industry === 'string')).map(row => row.code) }));
  // Sampling identity and size are known from the official universe.  Admit them
  // before any metered provider request; close coverage remains a consumer gate.
  const sample = anchorCodes(profiles, representativeCodes, tradeDate, criticalCodes);
  for (const code of sample.codes) {
    const row = profiles.find(item => item.code === code);
    if (row && official[row.market].has(code)) requireGate(validClose(official[row.market].get(code)), 'G-DATA-04', 'official close mismatch');
  }
  for (const code of criticalCodes) {
    const row = profiles.find(item => item.code === code);
    requireGate(row && official[row.market].has(code), 'G-DATA-03', 'missing critical official profile/close', { affectedStockCodes: [code] });
  }
  let validationContext = null;
  if (baseline) {
    const resolved = await resolveOfficialUniverseChanges({ tradeDate, baseline, profiles, profileSources, closeSources, root, fetchImpl });
    resolvedEvents.push(...resolved.events); validationContext = resolved.context;
    // The admission ledger is the trust root for every receipt used to resolve
    // the transition, including paged actions and both reverse-transfer
    // constituents.  Profile receipts already collected above are de-duplicated
    // by their immutable fetch identity.
    for (const source of resolved.sources ?? []) if (!admissionSources.some(item => item.url === source.url && item.rawSha256 === source.rawSha256 && item.fetchedAt === source.fetchedAt)) admissionSources.push(source);
  }
  let lineageBinding = null;
  if (baselineLineage?.marketBaseline && baselineLineage.evidenceRoot) {
    requireGate(baseline && baselineLineage.marketBaseline.schema === 'imap.market/v1'
      && baselineLineage.marketBaseline.tradeDate < tradeDate, 'G-DATA-03', 'market baseline lineage invalid');
    lineageBinding = { marketBaselineSha256: sha256(canonicalJson(baselineLineage.marketBaseline)), evidenceRoot: baselineLineage.evidenceRoot,
      calendarSha256: baselineLineage.marketBaseline.calendarSha256 };
  }
  const listingEvents = resolvedEvents.filter(event => event.kind === 'listing' && event.date === tradeDate);
  const hasSameDayProfile = Object.values(profileSources).some(source => {
    try { return JSON.parse(source.sourceBytes).some(row => listingDate(row['上市日期'] ?? row['上櫃日期'] ?? row.DateOfListing) === tradeDate); }
    catch { return false; }
  });
  if (baseline?.tradeDate === tradeDate && hasSameDayProfile) {
    requireGate(lineageBinding && baselineLineage.marketBaseline?.schema === 'imap.market/v1', 'G-DATA-03', 'same-day listing eligibility requires controller lineage');
    const derived = await resolveOfficialUniverseChanges({ tradeDate, baseline: baselineLineage.marketBaseline, profiles, profileSources, closeSources, root, fetchImpl });
    listingEvents.push(...derived.events.filter(event => event.kind === 'listing' && event.date === tradeDate));
  }
  for (const listing of listingEvents) {
    const market = profiles.find(row => row.code === listing.code)?.market;
    requireGate(market, 'G-DATA-03', 'listing price proof market missing');
    resolvedEvents.push(listingPriceException(listing, market));
  }
  if (baseline) {
    const sourceReceipts = admissionSources.map(fetchReceipt);
    const baseContext = validationContext ?? { schema: 'imap.official-context/v1', tradeDate, baselineSha256: baselineIdentity(baseline), contextSha256: sha256(canonicalJson({ tradeDate, baselineSha256: baselineIdentity(baseline) })), sources: [] };
    validationContext = await sealAdmission(baseContext, { root, tradeDate, calendar, representativeCodes, criticalCodes, baseline,
      baselineLineageBinding: lineageBinding, official, profiles, resolvedEvents, rawSha256, sample, sourceReceipts });
    return { official, profiles, resolvedEvents, rawSha256, sample, validationContext, sourceReceipts, baselineLineageBinding: lineageBinding };
  }
  return { official, profiles, resolvedEvents, rawSha256, sample, validationContext, sourceReceipts: admissionSources };
}

const fetchReceipt = ({ url, rawSha256, fetchedAt, sourceBytes }) => ({ url, rawSha256, fetchedAt, sourceBytes });
const sameReceipt = (a, b) => a.url === b.url && a.rawSha256 === b.rawSha256 && a.fetchedAt === b.fetchedAt;

function admissionOpening({ tradeDate, calendar, representativeCodes, criticalCodes, baseline, baselineLineageBinding = null, official, profiles, resolvedEvents, rawSha256, sample, sourceReceipts }) {
  const jsonValue = value => JSON.parse(JSON.stringify(value));
  return jsonValue({ tradeDate, calendar, representativeCodes, criticalCodes, baseline, baselineLineageBinding, profiles, resolvedEvents, rawSha256, sample,
    official: Object.fromEntries(markets.map(market => [market, [...official[market]].sort()])),
    sources: sourceReceipts.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt })) });
}
function admissionDigest(input) {
  return sha256(canonicalJson(admissionOpening(input)));
}

async function sealAdmission(context, input) {
  const admissionPreimage = admissionOpening(input);
  const admissionSha256 = sha256(canonicalJson(admissionPreimage));
  const contextRef = await recordOfficialAdmission({ root: input.root, context, admissionSha256, admissionPreimage, sources: input.sourceReceipts });
  return { ...context, contextRef };
}

async function admitExRights(stocks, admitted, { root, fetchImpl, officialFetchImpl, tradeDate, calendar, representativeCodes, criticalCodes, baseline, sample }) {
  if (!admitted.validationContext) return admitted;
  const existing = new Set(admitted.resolvedEvents.filter(event => event.kind === 'price-exception').map(event => event.code));
  const candidates = stocks.filter(stock => Math.abs(stock.dailyChangePct) > 10 && !existing.has(stock.code));
  if (!candidates.length) return admitted;
  const resolvedEvents = [...admitted.resolvedEvents];
  const sourceReceipts = [...admitted.sourceReceipts];
  const rawSha256 = { ...admitted.rawSha256 };
  for (const market of markets) {
    const affected = candidates.filter(stock => stock.market === market);
    if (!affected.length) continue;
    const source = await fetchExRights({ root, fetchImpl, officialFetchImpl, market, tradeDate, affectedStockCodes: affected.map(stock => stock.code) });
    if (!source) continue;
    const proofs = affected.flatMap(stock => {
      const officialClose = admitted.official[market].get(stock.code);
      if (!validClose(officialClose) || !validClose(stock.close) || !equalDecimal(stock.close, officialClose)) return [];
      const proof = exRightsPriceException(source, stock, tradeDate);
      return proof ? [proof] : [];
    });
    if (!proofs.length) continue;
    resolvedEvents.push(...proofs);
    sourceReceipts.push(fetchReceipt(source));
    rawSha256['ex-rights-' + market] = source.rawSha256;
  }
  if (resolvedEvents.length === admitted.resolvedEvents.length) return admitted;
  const { contextRef, ...baseContext } = admitted.validationContext;
  const selection = { ...admitted, resolvedEvents, sourceReceipts, rawSha256, sample };
  selection.validationContext = await sealAdmission(baseContext, {
    ...selection, root, tradeDate, calendar, representativeCodes, criticalCodes, baseline,
  });
  return selection;
}

const priceProofCheck = 'price limit exception lacks authenticated admission opening';

export function validateMarket(snapshot, { expectedTradeDate, calendar, representativeCodes, criticalCodes = representativeCodes, baseline = null, baselineLineage = null, scope = 'full', evidenceRoot = null } = {}) {
  if (scope === 'critical-early') return validateCriticalMarket(snapshot, { expectedTradeDate, calendar, criticalCodes, scope });
  requireGate(scope === 'full', 'G-DATA-03', 'invalid market scope');
  try {
    requireGate(expectedTradeDate !== 'unknown' && isTradeDate(expectedTradeDate, calendar), 'G-CAL-01', 'trade date unknown/closed');
    requireGate(snapshot?.schema === 'imap.market/v1' && snapshot.tradeDate === expectedTradeDate
      && snapshot.tradeDateLabel === weekdayLabel(expectedTradeDate), 'G-DATA-01', 'snapshot trade year/weekday mismatch');
    requireGate(snapshot.calendarSha256 === sha256(canonicalJson(calendar)), 'G-CAL-01', 'calendar hash mismatch');
    requireGate(snapshot.source?.status === 'complete', 'G-CAL-01', 'source coverage unknown');
    const stocks = snapshot.stocks;
    requireGate(Array.isArray(stocks) && stocks.length > 0 && new Set(stocks.map(row => row.code)).size === stocks.length, 'G-DATA-03', 'empty/duplicate universe', () => ({ affectedStockCodes: stocks.filter((row, i) => stocks.findIndex(other => other.code === row.code) !== i).map(row => row.code) }));
    requireGate(stocks.every(row => markets.includes(row.market)) && markets.every(market => stocks.some(row => row.market === market)), 'G-DATA-03', 'missing/illegal market');
    requireGate(snapshot.universe?.sha256 === universeHash(stocks) && snapshot.universe.n === stocks.length
      && snapshot.universe.listed === stocks.filter(row => row.market === 'TWSE').length
      && snapshot.universe.otc === stocks.filter(row => row.market === 'TPEx').length, 'G-DATA-03', 'universe identity/count mismatch');
    for (const code of criticalCodes) requireGate(stocks.some(row => row.code === code), 'G-DATA-03', 'missing representative/peer', { affectedStockCodes: [code] });
    const checkWindow = (window, allowNull = false) => {
      requireGate(window && window.end === expectedTradeDate && window.start < window.end
        && isTradeDate(window.start, calendar) && isTradeDate(window.end, calendar), 'G-DATA-02', 'window dates invalid');
      requireGate(window.startLabel === weekdayLabel(window.start) && window.endLabel === weekdayLabel(window.end), 'G-DATA-01', 'window year/weekday label mismatch');
      const missing = window.priceReturnPct === null || window.totalReturnPct === null;
      if (missing) {
        requireGate(allowNull && Array.isArray(window.reasons) && window.reasons.length > 0 && window.reasons.every(reason => windowReasons.includes(reason)), 'G-DATA-02', 'null window lacks endpoint reason');
        const actualMissing = window.reasons.some(reason => reason.startsWith('no_actual_'));
        requireGate(window.totalReturnPct === null && (actualMissing ? window.priceReturnPct === null : typeof window.priceReturnPct === 'number' && Number.isFinite(window.priceReturnPct)), 'G-DATA-02', 'null window reason/return mismatch');
      } else for (const field of ['priceReturnPct', 'totalReturnPct']) requireGate(typeof window[field] === 'number' && Number.isFinite(window[field]), 'G-DATA-02', 'window non-finite/missing');
      requireGate(window.totalReturnBasis === 'provider-adjusted' || window.totalReturnBasis === 'official-total-return-index', 'G-DATA-02', 'return basis unknown');
    };
    const critical = new Set(criticalCodes);
    const metrics = marketMetrics(snapshot);
    requireGate(metrics.denominator > 0 && metrics.validCloses * 100 >= metrics.denominator * 95, 'G-DATA-02', 'valid close coverage below 95%');
    const authenticatedPriceExceptions = new Set();
    for (const stock of stocks) {
      requireGate(stock.date === expectedTradeDate && stock.dateLabel === weekdayLabel(stock.date), 'G-DATA-01', 'stock year/date/weekday mismatch');
      requireGate(validClose(stock.close) || (!critical.has(stock.code) && stock.close === null), 'G-DATA-02', 'critical close nonpositive/non-finite');
      requireGate((typeof stock.dailyChangePct === 'number' && Number.isFinite(stock.dailyChangePct)) || (stock.dailyChangePct === null && stock.dailyChangeReasons?.length > 0 && stock.dailyChangeReasons.every(reason => ['no_actual_start_close', 'no_actual_end_close'].includes(reason))), 'G-DATA-05', 'daily change unknown');
      for (const w of ['5', '20', '60']) {
        checkWindow(stock.windows?.[w], true);
        requireGate(stock.windows[w].ownBenchmark === stock.market && stock.windows[w].totalReturnBasis === 'provider-adjusted', 'G-DATA-02', 'stock return basis mismatch');
        requireGate(stock.windows[w].start === snapshot.benchmarks?.[stock.market]?.[w]?.start, 'G-DATA-02', 'stock/benchmark window mismatch');
      }
    }
    for (const market of markets) for (const w of ['5', '20', '60']) {
      checkWindow(snapshot.benchmarks?.[market]?.[w]);
      requireGate(snapshot.benchmarks[market][w].totalReturnBasis === 'official-total-return-index', 'G-DATA-02', 'benchmark basis mismatch');
      // Exactly w calendar sessions, not a vendor-derived period.
      let date = expectedTradeDate; let count = 0;
      while (date > snapshot.benchmarks[market][w].start) {
        if (isTradeDate(date, calendar)) count++;
        const value = new Date(date + 'T00:00:00Z'); value.setUTCDate(value.getUTCDate() - 1); date = value.toISOString().slice(0, 10);
      }
      requireGate(count === Number(w), 'G-DATA-02', 'window session count mismatch');
    }
    const expected = anchorCodes(stocks, representativeCodes, expectedTradeDate, criticalCodes);
    requireGate(snapshot.anchors?.seed === expected.seed && snapshot.anchors.checked?.length === expected.codes.length
      && canonicalJson(snapshot.anchors.checked.map(row => row.code).sort()) === canonicalJson(expected.codes), 'G-DATA-04', 'anchor sample identity mismatch/empty');
    for (const anchor of snapshot.anchors.checked) {
      const stock = stocks.find(row => row.code === anchor.code);
      requireGate(anchor.provider === stock.market.toLowerCase() && anchor.date === expectedTradeDate && anchor.match === true
        && anchor.dateLabel === weekdayLabel(expectedTradeDate)
        && (validClose(stock.close) ? equalDecimal(anchor.close, stock.close) && equalDecimal(anchor.officialClose, stock.close)
          : !critical.has(stock.code) && anchor.close === null && anchor.officialClose === null && anchor.reason === 'no_actual_end_close'), 'G-DATA-04', 'official close mismatch');
    }
    const priceExceptions = (snapshot.events ?? []).filter(event => event.kind === 'price-exception');
    const exRightsProofs = priceExceptions.filter(isExRightsProof);
    const exRightsCodes = exRightsProofs.map(event => event.code);
    requireGate(!snapshot.officialContext || baseline, 'G-DATA-03', 'live market baseline required');
    requireGate(snapshot.officialContext || !exRightsCodes.length, 'G-DATA-05', exRightsReceiptCheck, { affectedStockCodes: exRightsCodes });
    requireGate(snapshot.source?.officialAdmission === undefined || snapshot.officialContext, 'G-DATA-03', 'live market context stripped');
    if (baseline) {
      const prior = new Map(baseline.stocks.map(row => [row.code, row])); const current = new Map(stocks.map(row => [row.code, row]));
      const context = snapshot.officialContext;
      if (!context) {
        for (const [code, row] of current) {
          requireGate(!prior.has(code) || prior.get(code).market === row.market || hasReviewedMarketTransfer(snapshot.events, prior.get(code), row, baseline.tradeDate, expectedTradeDate), 'G-DATA-03', 'market transfer requires explicit migration', { affectedStockCodes: [code] });
          if (!prior.has(code)) requireGate(snapshot.universe.added.some(event => event.date > baseline.tradeDate && event.date <= expectedTradeDate && officialEvent(event, code, event.date, 'listing')), 'G-DATA-03', 'unexplained addition', { affectedStockCodes: [code] });
        }
        for (const code of prior.keys()) if (!current.has(code)) {
          const explained = [...snapshot.universe.removed, ...snapshot.universe.suspended].some(event =>
            meetsMigrationBaselineDate(event.date, { kind: event.kind, baselineDate: baseline.tradeDate })
            && event.date <= expectedTradeDate && ['delisting', 'suspension'].some(kind => officialEvent(event, code, event.date, kind)));
          requireGate(explained, 'G-DATA-03', 'unexplained removal', { affectedStockCodes: [code] });
        }
      } else {
      requireGate(context?.schema === 'imap.official-context/v1' && context.tradeDate === expectedTradeDate
        && context.baselineSha256 === baselineIdentity(baseline)
        && context.contextSha256 === sha256(canonicalJson({ tradeDate: expectedTradeDate, baselineSha256: context.baselineSha256 })), 'G-DATA-03', 'official validation context mismatch');
      requireGate(evidenceRoot, 'G-DATA-03', 'live market evidence root required');
      const trusted = readOfficialAdmission({ root: evidenceRoot, contextRef: context.contextRef });
      const { contextRef, ...unreferencedContext } = context;
      requireGate(trusted || !exRightsCodes.length, 'G-DATA-05', exRightsReceiptCheck, { affectedStockCodes: exRightsCodes });
      requireGate(trusted && canonicalJson(trusted.context) === canonicalJson(unreferencedContext), 'G-DATA-03', 'official context absent from trusted admission ledger');
      const opening = trusted.admissionPreimage;
      const expectedExRightsProofs = [...exRightsProofs, ...(opening?.resolvedEvents ?? []).filter(isExRightsProof)];
      const missingSources = trusted.sources.filter(source => !verifyStoredReceipt({ root: evidenceRoot, ...source }));
      const affected = expectedExRightsProofs.filter(proof => missingSources.some(source => sameReceipt(proof, source))).map(proof => proof.code);
      requireGate(!affected.length, 'G-DATA-05', exRightsReceiptCheck, { affectedStockCodes: affected });
      requireGate(!missingSources.length, 'G-DATA-03', 'official context absent from trusted admission ledger');
      if (opening !== undefined) {
      requireGate(opening.tradeDate === expectedTradeDate
        && canonicalJson(opening.calendar) === canonicalJson(calendar)
        && canonicalJson(opening.representativeCodes) === canonicalJson(representativeCodes)
        && canonicalJson(opening.criticalCodes) === canonicalJson(criticalCodes)
        && opening.baseline?.schema === 'imap.market/v1'
        && baselineIdentity(opening.baseline) === baselineIdentity(baseline)
        && (opening.baselineLineageBinding === null || (['marketBaselineSha256', 'calendarSha256'].every(key => /^[a-f0-9]{64}$/.test(opening.baselineLineageBinding?.[key] ?? ''))
          && typeof opening.baselineLineageBinding.evidenceRoot === 'string'))
        && canonicalJson(opening.sources) === canonicalJson(trusted.sources), 'G-DATA-03', 'official admission opening binding mismatch');
      requireGate(Object.entries(opening.rawSha256 ?? {}).every(([key, value]) => snapshot.source?.rawSha256?.[key] === value)
        && canonicalJson(opening.sample) === canonicalJson({ seed: snapshot.anchors.seed, codes: snapshot.anchors.checked.map(row => row.code).sort() }),
      'G-DATA-03', 'official admission opening selection mismatch');
      const currentProfiles = stocks.map(({ code, name, officialName, market, industryCode, industry }) => ({ code, name, officialName, market, industryCode, industry }));
      requireGate(Array.isArray(opening.profiles)
        && canonicalJson([...opening.profiles].sort((a, b) => String(a.code).localeCompare(String(b.code)))) === canonicalJson(currentProfiles),
      'G-DATA-03', 'official admission opening profile mismatch');
      for (const anchor of snapshot.anchors.checked) {
        const stock = current.get(anchor.code);
        const sealedOfficial = opening.official?.[stock.market] ?? [];
        requireGate(validClose(stock.close)
          ? sealedOfficial.some(([code, close]) => code === anchor.code && validClose(close) && equalDecimal(close, anchor.officialClose))
          : !critical.has(stock.code) && stock.close === null && anchor.close === null && anchor.officialClose === null
            && anchor.reason === 'no_actual_end_close' && !sealedOfficial.some(([code]) => code === anchor.code),
          'G-DATA-03', 'official admission opening close mismatch', { affectedStockCodes: [anchor.code] });
      }
      }
      const admitted = new Map(trusted.sources.map(source => [`${source.url}\0${source.rawSha256}\0${source.fetchedAt}`, source]));
      const initialActionFields = value => {
        try {
          const url = new URL(value); const year = url.searchParams.get('date');
          const initial = trusted.sources.find(item => item.url === `${url.origin}${url.pathname}?date=${year}&response=json`);
          const bytes = initial && readStoredReceiptBytes({ root: evidenceRoot, ...initial });
          return bytes && JSON.parse(bytes).tables?.[0]?.fields;
        } catch { return null; }
      };
      const authenticateSource = source => {
        const member = admitted.get(`${source?.url}\0${source?.rawSha256}\0${source?.fetchedAt}`);
        if (!member) return null;
        const sourceBytes = readStoredReceiptBytes({ root: evidenceRoot, ...member });
        if (sourceBytes === null || source.sourceBytes !== sourceBytes) return null;
        if (source.tableFields !== undefined) {
          const fields = initialActionFields(source.url);
          if (!fields || canonicalJson(fields) !== canonicalJson(source.tableFields)) return null;
        }
        return source;
      };
      const receiptInClosure = value => Array.isArray(value?.sources)
        ? value.sources.length === 2 && value.sources.every(authenticateSource)
        : Boolean(authenticateSource(value)) && (!value.record?.reconciliation || (Array.isArray(value.record.reconciliation.sources)
          && value.record.reconciliation.sources.every(authenticateSource)));
      const priceExceptionKeys = priceExceptions.map(event => `${event.code}\0${event.date}`);
      const repeats = exRightsProofs.filter(event => {
        const key = `${event.code}\0${event.date}`;
        return priceExceptionKeys.indexOf(key) !== priceExceptionKeys.lastIndexOf(key);
      });
      requireGate(!repeats.length, 'G-DATA-05', exRightsDuplicateCheck, () => ({ affectedStockCodes: repeats.map(event => event.code) }));
      requireGate(new Set(priceExceptionKeys).size === priceExceptionKeys.length, 'G-DATA-03', 'duplicate listing price proof', () => ({ affectedStockCodes: priceExceptions.filter((row, i) => priceExceptionKeys.indexOf(priceExceptionKeys[i]) !== i).map(row => row.code) }));
      const exRightsCloses = new Map();
      const officialExRightsClose = ({ code, market }) => {
        if (!exRightsCloses.has(market)) {
          const url = officialCloseUrls(expectedTradeDate)[market];
          const source = trusted.sources.find(row => row.url === url && row.rawSha256 === opening?.rawSha256?.['official-' + market]);
          const bytes = source && readStoredReceiptBytes({ root: evidenceRoot, ...source });
          let closes = new Map();
          try { if (bytes) closes = parseOfficialCloses(JSON.parse(bytes), market, expectedTradeDate); }
          catch { /* unverified close reaches the typed price exception gate */ }
          exRightsCloses.set(market, closes);
        }
        return exRightsCloses.get(market).get(code);
      };
      for (const exception of priceExceptions) {
        const stock = current.get(exception.code);
        if (isExRightsProof(exception)) {
          const selected = stock && officialExRightsClose(stock);
          const sealed = opening?.resolvedEvents?.filter(event => event.kind === 'price-exception'
            && event.code === exception.code && event.date === exception.date) ?? [];
          const receipts = trusted.sources.filter(source => sameReceipt(exception, source));
          requireGate(sealed.length <= 1 && receipts.length <= 1, 'G-DATA-05', exRightsDuplicateCheck, { affectedStockCodes: [exception.code] });
          requireGate(opening && receiptInClosure(exception), 'G-DATA-05', exRightsReceiptCheck, { affectedStockCodes: [exception.code] });
          requireGate(stock && exception.date === expectedTradeDate && Math.abs(stock.dailyChangePct) > 10
            && validClose(stock.close) && validClose(selected) && equalDecimal(stock.close, selected)
            && snapshot.source.rawSha256?.['ex-rights-' + stock.market] === exception.rawSha256
            && sealed.length === 1 && canonicalJson(sealed[0]) === canonicalJson(exception)
            && canonicalJson(exRightsPriceException(exception, stock, expectedTradeDate)) === canonicalJson(exception),
          'G-DATA-05', priceProofCheck, { affectedStockCodes: [exception.code] });
          authenticatedPriceExceptions.add(canonicalJson(exception));
          continue;
        }
        requireGate(opening, 'G-DATA-03', 'listing price proof requires admission opening', { affectedStockCodes: [exception.code] });
        requireGate(stock && exception.date === expectedTradeDate && receiptInClosure(exception), 'G-DATA-03', 'listing price proof outside admission closure', { affectedStockCodes: [exception.code] });
        // The snapshot's universe mapping is part of the authenticated selection,
        // rather than an informational copy of the receipt.  In particular, a
        // caller cannot retain a valid ledger/CAS proof while rebinding the
        // selected market profile to unrelated bytes in source.rawSha256.
        requireGate(snapshot.source?.rawSha256?.['universe-' + stock.market] === exception.rawSha256,
          'G-DATA-03', 'listing price proof disagrees with selected universe source', { affectedStockCodes: [exception.code] });
        // A profile's entry date can also be the destination-market date of a
        // transfer.  Such a row is not an IPO price-limit exemption.  Enforce
        // this at the saved-snapshot consumer boundary even though the producer
        // intentionally emits no price proof for transfers.
        requireGate(!(snapshot.events ?? []).some(event => event.code === stock.code && event.kind === 'market-transfer'),
          'G-DATA-03', 'market transfer cannot claim listing price exception', { affectedStockCodes: [stock.code] });
        const listing = findOfficialMigration({ code: stock.code, kind: 'listing', name: stock.name, toMarket: stock.market,
          baselineDate: offsetDate(expectedTradeDate, -1), tradeDate: expectedTradeDate }, [exception]);
        requireGate(listing && verifyListingPriceException(exception, listing, stock.market), 'G-DATA-03', 'listing price proof mismatch', { affectedStockCodes: [stock.code] });
        const sealed = (opening.resolvedEvents ?? []).filter(event => canonicalJson(event) === canonicalJson(exception));
        requireGate(sealed.length === 1, 'G-DATA-03', 'listing price proof absent or duplicate in admission opening', { affectedStockCodes: [stock.code] });
        const profileSource = trusted.sources.find(source => source.rawSha256 === exception.rawSha256 && source.url === exception.url);
        const profileBytes = profileSource && readStoredReceiptBytes({ root: evidenceRoot, ...profileSource });
        let profileRows = null;
        try { profileRows = JSON.parse(profileBytes); } catch { /* typed gate below */ }
        requireGate(Array.isArray(profileRows) && profileRows.some(row => canonicalJson(row) === canonicalJson(exception.record.officialRow))
          && listingDate(exception.record.officialRow['上市日期'] ?? exception.record.officialRow['上櫃日期'] ?? exception.record.officialRow.DateOfListing) === expectedTradeDate,
        'G-DATA-03', 'listing price proof current profile/date mismatch', { affectedStockCodes: [stock.code] });
        if (officialEvent(exception, stock.code, expectedTradeDate, 'price-exception')) authenticatedPriceExceptions.add(canonicalJson(exception));
      }
      const consumed = new Set();
      let actionSources;
      const verifyClaim = (event, criteria) => {
        if (criteria.kind !== 'delisting' || event.date !== criteria.baselineDate) {
          return verifyMigrationReceipt(event, criteria, context.contextSha256);
        }
        // A baseline-day fallback must be the selected receipt across all admitted action pages.
        actionSources ??= trusted.sources
          .filter(({ url }) => url === TWSE_NEW_LISTING_URL || url === TWSE_DELISTING_URL || url.startsWith(TPEX_DELISTING_URL + '?'))
          .map(source => {
            const action = { ...source, sourceBytes: readStoredReceiptBytes({ root: evidenceRoot, ...source }),
              provenance: 'controlled-cas/v1', contextSha256: context.contextSha256 };
            if (source.url.startsWith(TPEX_DELISTING_URL + '?') && new URL(source.url).searchParams.has('paging-offset')) {
              action.tableFields = initialActionFields(source.url);
              requireGate(Array.isArray(action.tableFields), 'G-DATA-03', 'delisting requires one matching official receipt', { affectedStockCodes: [criteria.code] });
            }
            return action;
          });
        return canonicalJson(event) === canonicalJson(findOfficialMigration(criteria, actionSources));
      };
      const claim = (kind, code, criteria, pool = snapshot.events ?? []) => {
        const candidates = pool.filter(event => event.code === code && event.kind === kind);
        const reconciled = kind === 'listing' && candidates.length === 1 && opening
          && canonicalJson(opening.baseline) === canonicalJson(baseline)
          && (opening.resolvedEvents ?? []).filter(event => canonicalJson(event) === canonicalJson(candidates[0])).length === 1
          && verifyProfileReconciliation(candidates[0], { baseline, current: current.get(code), tradeDate: expectedTradeDate,
            contextSha256: context.contextSha256, evidenceRoot });
        const reviewedPin = kind === 'market-transfer'
          && hasReviewedMarketTransfer(candidates, prior.get(code), current.get(code), baseline.tradeDate, expectedTradeDate);
        requireGate(candidates.length === 1 && (reviewedPin || (receiptInClosure(candidates[0])
          && (reconciled || verifyClaim(candidates[0], criteria)))),
        'G-DATA-03', `${kind} requires one matching official receipt`, { affectedStockCodes: [code] });
        consumed.add(canonicalJson(candidates[0]));
      };
      for (const [code, row] of current) { const old = prior.get(code); if (old && old.market !== row.market) claim('market-transfer', code, { code, kind: 'market-transfer', name: row.name, fromMarket: old.market, toMarket: row.market, baselineDate: baseline.tradeDate, tradeDate: expectedTradeDate }); if (!old) claim('listing', code, { code, kind: 'listing', name: row.name, toMarket: row.market, baselineDate: baseline.tradeDate, tradeDate: expectedTradeDate }, snapshot.universe.added); }
      for (const [code, row] of prior) if (!current.has(code)) claim('delisting', code, { code, kind: 'delisting', name: row.name, officialName: row.officialName, fromMarket: row.market, baselineDate: baseline.tradeDate, tradeDate: expectedTradeDate }, snapshot.universe.removed);
      const migrations = (snapshot.events ?? []).filter(event => ['listing','delisting','market-transfer'].includes(event.kind)); requireGate(migrations.length === consumed.size && migrations.every(event => consumed.has(canonicalJson(event))), 'G-DATA-03', 'unmatched or duplicate migration receipt');
      }
    }
    for (const stock of stocks) if (Math.abs(stock.dailyChangePct) > 10) {
      const proofs = (snapshot.events ?? []).filter(event => event.code === stock.code && event.date === expectedTradeDate && event.kind === 'price-exception');
      requireGate(proofs.length === 1 && authenticatedPriceExceptions.has(canonicalJson(proofs[0])),
        'G-DATA-05', priceProofCheck, { affectedStockCodes: [stock.code] });
    }
    validateSnapshot('market', snapshot, 'G-DATA-03');
    return { status: 'PASS', gates: ['G-CAL-01', 'G-DATA-01', 'G-DATA-02', 'G-DATA-03', 'G-DATA-04', 'G-DATA-05'] };
  } catch (error) {
    if (error instanceof GateError) throw error;
    throw new GateError('G-DATA-02', 'invalid market number/date');
  }
}

/** Full-market endpoints at each calendar-selected window endpoint. No price fallback. */
export async function ingestMarket({ tradeDate, calendar, representativeCodes, criticalCodes = representativeCodes, baseline = null, baselineLineage = null, root, fetchImpl, officialFetchImpl, events = [], officialInputs = null, token = process.env.FINMIND_TOKEN }) {
  requireGate(isTradeDate(tradeDate, calendar), 'G-CAL-01', 'requested day closed');
  requireGate(typeof token === 'string' && token.length > 0, 'FINMIND_TOKEN_REQUIRED', 'caller must supply environment');
  const admitted = officialInputs ?? await admitOfficialMarket({ tradeDate, calendar, representativeCodes, criticalCodes, baseline, baselineLineage, root, fetchImpl, events });
  const { official, profiles } = admitted;
  const sample = admitted.sample ?? anchorCodes(profiles, representativeCodes, tradeDate, criticalCodes);
  requireGate(!baseline || !(admitted.sourceReceipts?.length > 0) || admitted.validationContext, 'G-DATA-03', 'controlled official admission context missing');
  if (admitted.validationContext) {
    const actualLineageBinding = baselineLineage?.marketBaseline && baselineLineage.evidenceRoot
      ? { marketBaselineSha256: sha256(canonicalJson(baselineLineage.marketBaseline)), evidenceRoot: baselineLineage.evidenceRoot,
          calendarSha256: baselineLineage.marketBaseline.calendarSha256 }
      : null;
    requireGate(canonicalJson(admitted.baselineLineageBinding ?? null) === canonicalJson(actualLineageBinding),
      'G-DATA-03', 'official admission lineage binding mismatch');
    const trusted = readOfficialAdmission({ root, contextRef: admitted.validationContext.contextRef });
    const digest = admissionDigest({ ...admitted, tradeDate, calendar, representativeCodes, criticalCodes, baseline, sample, sourceReceipts: admitted.sourceReceipts ?? [] });
    const { contextRef, ...unreferencedContext } = admitted.validationContext;
    requireGate(trusted && trusted.admissionSha256 === digest && canonicalJson(trusted.context) === canonicalJson(unreferencedContext), 'G-DATA-03', 'official inputs absent from trusted admission');
    requireGate((admitted.sourceReceipts ?? []).length > 0, 'G-DATA-03', 'official source membership missing');
    for (const source of admitted.sourceReceipts) requireGate(await verifyRawReceipt({ root, ...source }), 'G-DATA-03', 'official source absent from controlled CAS');
  }
  const fm = async (dataset, params = {}) => {
    const url = new URL(FINMIND_URL); url.search = new URLSearchParams({ dataset, ...params }).toString();
    const result = await fetchJson(url.toString(), { token, fetchImpl, root });
    requireGate(result.data.status === 200 && Array.isArray(result.data.data), 'G-CAL-01', 'FinMind error/unknown');
    return { ...result, rows: result.data.data };
  };
  const { dates, days } = marketRequestPlan(tradeDate, calendar);
  const price = new Map(); const adj = new Map(); const rawSha256 = {};
  for (const day of days) {
    for (const [dataset, target, key] of [['TaiwanStockPrice', price, 'price'], ['TaiwanStockPriceAdj', adj, 'adj']]) {
      const result = await fm(dataset, { start_date: day, end_date: day });
      requireGate(result.rows.length > 0, 'G-CAL-01', 'market endpoint empty; unknown');
      requireGate(result.rows.every(row => row.date === day), 'G-DATA-01', 'provider row year/date mismatch');
      requireGate(new Set(result.rows.map(row => row.stock_id)).size === result.rows.length, 'G-DATA-03', 'provider duplicate stock', () => ({ affectedStockCodes: result.rows.filter((row, i) => result.rows.findIndex(other => other.stock_id === row.stock_id) !== i).map(row => String(row.stock_id)) }));
      target.set(day, new Map(result.rows.map(row => [row.stock_id, row]))); rawSha256[key + '-' + day] = result.rawSha256;
    }
  }
  for (const dataset of ['TaiwanStockDelisting', 'TaiwanStockSuspended']) {
    const result = await fm(dataset, { start_date: days[0], end_date: tradeDate }); rawSha256[dataset] = result.rawSha256;
    requireGate(result.rows.every(row => typeof row.date === 'string' && row.date >= days[0] && row.date <= tradeDate), 'G-DATA-01', 'event dataset returned year/date outside request');
    // Provider records are retained as evidence, never promoted to official events.
  }
  const benchmarks = {};
  for (const market of markets) {
    const id = market === 'TWSE' ? 'TAIEX' : 'TPEx';
    const p = await fm('TaiwanStockPrice', { data_id: id, start_date: dates[0], end_date: tradeDate });
    const t = await fm('TaiwanStockTotalReturnIndex', { data_id: id, start_date: dates[0], end_date: tradeDate });
    rawSha256['benchmark-price-' + market] = p.rawSha256; rawSha256['benchmark-total-' + market] = t.rawSha256;
    const priceMap = new Map(p.rows.map(row => [row.date, row.close])); const totalMap = new Map(t.rows.map(row => [row.date, row.price]));
    requireGate(p.rows.every(row => row.stock_id === id && dates.includes(row.date)) && t.rows.every(row => row.stock_id === id && dates.includes(row.date))
      && priceMap.size === p.rows.length && totalMap.size === t.rows.length, 'G-DATA-01', 'benchmark identity/year/session mismatch');
    benchmarks[market] = Object.fromEntries([5, 20, 60].map(w => {
      const start = dates.at(-w - 1);
      return [w, { start, startLabel: weekdayLabel(start), end: tradeDate, endLabel: weekdayLabel(tradeDate), priceReturnPct: percent(priceMap.get(start), priceMap.get(tradeDate)), totalReturnPct: percent(totalMap.get(start), totalMap.get(tradeDate)), totalReturnBasis: 'official-total-return-index' }];
    }));
  }
  const stocks = profiles.filter(row => /^\d{4}$/.test(row.code)).map(row => {
    const end = price.get(tradeDate).get(row.code);
    const close = validClose(end?.close) ? decimal(end.close) : null;
    const priorClose = price.get(dates.at(-2)).get(row.code)?.close;
    const dailyChangeReasons = [...(!validClose(priorClose) ? ['no_actual_start_close'] : []), ...(!close ? ['no_actual_end_close'] : [])];
    return { ...row, date: tradeDate, dateLabel: weekdayLabel(tradeDate), close, dailyChangePct: dailyChangeReasons.length ? null : percent(priorClose, close), dailyChangeReasons, windows: Object.fromEntries([5, 20, 60].map(w => {
      const start = dates.at(-w - 1);
      return [w, { start, startLabel: weekdayLabel(start), end: tradeDate, endLabel: weekdayLabel(tradeDate), ownBenchmark: row.market,
        ...stockWindow({ startClose: price.get(start).get(row.code)?.close, endClose: close, adjustedStart: adj.get(start).get(row.code)?.close, adjustedEnd: adj.get(tradeDate).get(row.code)?.close }), totalReturnBasis: 'provider-adjusted' }];
    })) };
  }).sort((a, b) => a.code.localeCompare(b.code));
  const { resolvedEvents, validationContext, rawSha256: officialHashes } = await admitExRights(stocks, admitted, {
    root, fetchImpl, officialFetchImpl, tradeDate, calendar, representativeCodes, criticalCodes, baseline, sample,
  });
  Object.assign(rawSha256, officialHashes);
  const snapshot = { schema: 'imap.market/v1', tradeDate, tradeDateLabel: weekdayLabel(tradeDate), calendarSha256: sha256(canonicalJson(calendar)),
    source: { provider: 'finmind', status: 'complete', datasets: ['TaiwanStockPrice', 'TaiwanStockPriceAdj', 'TaiwanStockTotalReturnIndex', 'TaiwanStockDelisting', 'TaiwanStockSuspended'], rawSha256, ...(validationContext ? { officialAdmission: validationContext.contextRef } : {}) },
    universe: { sha256: universeHash(stocks), n: stocks.length, listed: stocks.filter(row => row.market === 'TWSE').length, otc: stocks.filter(row => row.market === 'TPEx').length,
      added: resolvedEvents.filter(row => row.kind === 'listing'), removed: resolvedEvents.filter(row => row.kind === 'delisting'), suspended: resolvedEvents.filter(row => row.kind === 'suspension') },
    anchors: { seed: sample.seed, checked: sample.codes.map(code => { const stock = stocks.find(row => row.code === code); const officialClose = official[stock.market].get(code) ?? null; return { code, date: tradeDate, dateLabel: weekdayLabel(tradeDate), provider: stock.market.toLowerCase(), close: stock.close, officialClose, match: stock.close === null ? officialClose === null : validClose(officialClose) && equalDecimal(stock.close, officialClose), ...(stock.close === null ? { reason: 'no_actual_end_close' } : {}) }; }) }, benchmarks, stocks, events: resolvedEvents, ...(validationContext ? { officialContext: validationContext } : {}) };
  validateMarket(snapshot, { expectedTradeDate: tradeDate, calendar, representativeCodes, criticalCodes, baseline, baselineLineage, evidenceRoot: root });
  return { snapshot, sha256: sha256(canonicalJson(snapshot)) };
}

export function marketRequestPlan(tradeDate, calendar, { includeOfficialActions = false } = {}) {
  const dates = [tradeDate]; let cursor = tradeDate;
  while (dates.length < 61) { cursor = offsetDate(cursor, -1); if (isTradeDate(cursor, calendar)) dates.unshift(cursor); }
  const days = [...new Set([tradeDate, dates.at(-2), dates.at(-6), dates.at(-21), dates.at(-61)])].sort();
  const fm = (dataset, params) => FINMIND_URL + '?' + new URLSearchParams({ dataset, ...params });
  const urls = days.flatMap(day => ['TaiwanStockPrice', 'TaiwanStockPriceAdj'].map(dataset => fm(dataset, { start_date: day, end_date: day })));
  for (const market of markets) urls.push(market === 'TWSE' ? `https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date=${tradeDate.replaceAll('-', '')}&type=ALLBUT0999` : `https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=${tradeDate.replaceAll('-', '/')}&response=json`,
    market === 'TWSE' ? 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L' : 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O');
  if (includeOfficialActions) urls.push(...officialActionUrls(tradeDate));
  for (const dataset of ['TaiwanStockDelisting', 'TaiwanStockSuspended']) urls.push(fm(dataset, { start_date: days[0], end_date: tradeDate }));
  for (const data_id of ['TAIEX', 'TPEx']) for (const dataset of ['TaiwanStockPrice', 'TaiwanStockTotalReturnIndex']) urls.push(fm(dataset, { data_id, start_date: dates[0], end_date: tradeDate }));
  return { dates, days, urls };
}
