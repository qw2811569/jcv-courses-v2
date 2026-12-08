// U1: offline, TEST/SYNTHETIC-only consumer of existing whole-market receipts.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { canonicalJson, canonicalSha256, sha256, parseJson, readPolicy, readRef, verifyReferences } from './contracts.mjs';
import { decimalExact, compareExact, windowMetrics } from './exact.mjs';
import { priceDependencies, priceKey, readMarketJson, requireMarket as need } from './price-dependencies.mjs';
import { marketRequestPlan, parseOfficialCloses, equalDecimal } from '../../industry-map/pipeline/market-ingest.mjs';
import { readStoredReceiptBytes } from '../../industry-map/pipeline/raw-store.mjs';
import { isTradeDate } from '../../industry-map/pipeline/calendar.mjs';

const schema = JSON.parse(readFileSync(new URL('../schema/rotation-candidate-market-v1.schema.json', import.meta.url)));
const ajv = new Ajv2020({ strict: true, allErrors: true });
ajv.addFormat('date', s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);
ajv.addFormat('date-time', s => /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s)
  && Number.isFinite(Date.parse(s)) && new Date(s.slice(0, 10)).toISOString().slice(0, 10) === s.slice(0, 10));
ajv.addSchema(JSON.parse(readFileSync(new URL('../schema/rotation-policy-v1.schema.json', import.meta.url))));
ajv.addSchema(schema);
const validate = (kind, value) => {
  const check = ajv.getSchema(`${schema.$id}${kind === 'output' ? '' : '#/$defs/' + kind}`);
  need(check(value), 'ROTATION_MARKET_SCHEMA', JSON.stringify(check.errors)); return value;
};
const markets = ['TWSE', 'TPEx'];
const finitePrice = value => { try { return compareExact(decimalExact(value), '0/1') > 0; } catch { return false; } };
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const businessDate = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));

/** Retain JSON numeric lexemes before JSON.parse can round provider endpoints.
 * All JSON numbers become decimal strings. Quoted strings/escapes are untouched.
 * A numeric exponent is unsupported, so that instrument cannot silently round.
 */
function losslessRows(bytes) {
  const text = bytes.toString('utf8'); let quoted = false, escaped = false, out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { out += c; if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') quoted = false; }
    else if (c === '"') { quoted = true; out += c; }
    else if (c === '-' || /[0-9]/.test(c)) {
      const token = text.slice(i).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/)[0];
      out += JSON.stringify(token); i += token.length - 1;
    } else out += c;
  }
  return parseJson(out);
}

// Keep the legacy parser's whole-document/date gates, but an identifiable
// duplicate quote belongs to that stock. Never pick the first/last quotation.
function candidateOfficialCloses(doc, market, tradeDate) {
  const field = market === 'TWSE' ? '證券代號' : '代號';
  const table = doc.tables?.find(t => t.fields?.includes(field) && t.fields.some(f => /^收盤/.test(f)));
  const counts = new Map(), ambiguous = new Set();
  if (Array.isArray(table?.data)) {
    const index = table.fields.indexOf(field);
    for (const row of table.data) if (/^\d{4}$/.test(row[index])) counts.set(row[index], (counts.get(row[index]) ?? 0) + 1);
    for (const [code, count] of counts) if (count > 1) ambiguous.add(code);
  }
  const filtered = table && ambiguous.size ? { ...doc, tables: doc.tables.map(t => t === table
    ? { ...t, data: t.data.filter(row => !ambiguous.has(row[t.fields.indexOf(field)])) } : t) } : doc;
  return { values: parseOfficialCloses(filtered, market, tradeDate), ambiguous };
}

/** Default runtime probe. Missing policy does no candidate/raw IO. Even a signed
 * policy cannot activate this preparation slice; U4/U8 must add admission later.
 */
export function candidateMarket(options) {
  if (readPolicy(options) === null) return null;
  need(false, 'ROTATION_U1_SYNTHETIC_ONLY', 'runtime activation is outside U1');
}

/** No fetch, cache, quota, file write or environment credentials in this API. */
export function buildCandidateMarket({ root, poolRef, inputRef, evaluationDate, asOf, purpose }) {
  need(purpose === 'synthetic-test', 'ROTATION_U1_SYNTHETIC_ONLY', 'explicit synthetic-test purpose required');
  const input = validate('input', readMarketJson(inputRef, { root }));
  verifyReferences(input, { root });
  need(input.tradeDate === evaluationDate, 'ROTATION_MARKET_DATE', 'input date differs from requested date');
  need(ajv.getSchema('https://schemas.jcv.invalid/imap/rotation-policy/v1#/$defs/timestamp')(asOf), 'ROTATION_MARKET_TIME', 'explicit cutoff required');
  const cutoff = Date.parse(asOf);
  const calendar = readMarketJson(input.calendarRef, { root });
  need(isTradeDate(evaluationDate, calendar), 'ROTATION_MARKET_DATE', 'requested day is not a session');
  // marketRequestPlan validates the official calendar and exact 61 sessions.
  const plan = marketRequestPlan(evaluationDate, calendar);
  need(plan.dates.at(-1) === evaluationDate, 'ROTATION_MARKET_DATE', 'invalid requested session');
  const dependencies = priceDependencies({ root, poolRef, obligationsRef: input.obligationsRef, evaluationDate, purpose });
  const lineage = validate('lineage', readMarketJson(input.lineageRef, { root }));
  need(lineage.tradeDate === evaluationDate, 'ROTATION_MARKET_DATE', 'lineage date mismatch');
  verifyReferences(lineage, { root });
  const sources = new Map();
  need(input.sources.length === plan.urls.length, 'ROTATION_MARKET_SOURCE', 'complete existing request set required');
  for (const receipt of input.sources) {
    need(plan.urls.includes(receipt.url) && !sources.has(receipt.url), 'ROTATION_MARKET_SOURCE', 'unknown/duplicate source URL');
    need(Date.parse(receipt.fetchedAt) <= cutoff, 'ROTATION_MARKET_TIME', 'source not available at cutoff');
    need(businessDate(receipt.fetchedAt) === evaluationDate, 'ROTATION_MARKET_TIME', 'all receipts must belong to the same full-session acquisition');
    const bytes = readRef(receipt.rawRef, { root });
    need(receipt.rawRef.sha256 === receipt.rawSha256 && sha256(bytes) === receipt.rawSha256
      && readStoredReceiptBytes({ root, ...receipt }) === bytes.toString('utf8'), 'ROTATION_MARKET_CAS', 'source absent/corrupt in controlled CAS');
    sources.set(receipt.url, { receipt, data: losslessRows(bytes) });
  }
  const fm = (dataset, params) => {
    const url = 'https://api.finmindtrade.com/api/v4/data?' + new URLSearchParams({ dataset, ...params });
    const source = sources.get(url);
    need(source && source.data.status === '200' && Array.isArray(source.data.data), 'ROTATION_MARKET_PROVIDER', 'provider incomplete/error');
    return { ...source, rows: source.data.data };
  };
  const price = new Map(), adjusted = new Map();
  for (const day of plan.days) for (const [dataset, target] of [['TaiwanStockPrice', price], ['TaiwanStockPriceAdj', adjusted]]) {
    const source = fm(dataset, { start_date: day, end_date: day });
    need(source.rows.length > 0, 'ROTATION_MARKET_PROVIDER', 'whole-market endpoint empty');
    need(source.rows.every(r => r.date === day && typeof r.stock_id === 'string'), 'ROTATION_MARKET_DATE', 'whole-market row outside requested endpoint');
    target.set(day, source);
  }
  const providerSuspended = new Set();
  for (const dataset of ['TaiwanStockDelisting', 'TaiwanStockSuspended']) {
    const source = fm(dataset, { start_date: plan.days[0], end_date: evaluationDate });
    need(source.rows.every(r => typeof r.date === 'string' && r.date >= plan.days[0] && r.date <= evaluationDate), 'ROTATION_MARKET_DATE', 'provider event outside requested range');
    if (dataset === 'TaiwanStockSuspended') for (const row of source.rows) if (row.date === evaluationDate) providerSuspended.add(row.stock_id);
  }
  const rawProfiles = [], closes = {};
  for (const market of markets) {
    const profileUrl = plan.urls.find(u => market === 'TWSE' ? u.endsWith('/t187ap03_L') : u.endsWith('/mopsfin_t187ap03_O'));
    const profile = sources.get(profileUrl);
    need(Array.isArray(profile?.data) && profile.data.length > 0, 'ROTATION_MARKET_SOURCE', 'official profile dataset unavailable');
    for (const row of profile.data) {
      const code = String(row['公司代號'] ?? row.SecuritiesCompanyCode);
      if (/^\d{4}$/.test(code)) rawProfiles.push({ code, market, source: profile });
    }
    const closeUrl = plan.urls.find(u => market === 'TWSE' ? u.includes('/MI_INDEX?') : u.includes('/dailyQuotes?'));
    closes[market] = { ...candidateOfficialCloses(sources.get(closeUrl).data, market, evaluationDate), source: sources.get(closeUrl) };
  }
  // A disputed identity stays in the unique-code denominator. Keep all source
  // refs and quarantine the code; do not pick a first/last company row.
  const profileGroups = new Map();
  for (const p of rawProfiles) profileGroups.set(p.code, [...(profileGroups.get(p.code) ?? []), p]);
  const profiles = [...profileGroups].map(([code, rows]) => {
    const declaredMarkets = [...new Set(rows.map(p => p.market))];
    return { code, market: declaredMarkets.length === 1 ? declaredMarkets[0] : null,
      sources: [...new Set(rows.map(p => p.source))], ambiguous: rows.length !== 1 };
  });
  need(profiles.length > 0 && markets.every(m => profiles.some(p => p.market === m)), 'ROTATION_MARKET_SOURCE', 'official universe empty/missing market');
  const benchmark = {};
  for (const market of markets) {
    const id = market === 'TWSE' ? 'TAIEX' : 'TPEx';
    for (const dataset of ['TaiwanStockPrice', 'TaiwanStockTotalReturnIndex']) {
      const source = fm(dataset, { data_id: id, start_date: plan.dates[0], end_date: evaluationDate });
      need(source.rows.length === 61 && source.rows.every(r => r.stock_id === id && plan.dates.includes(r.date))
        && new Set(source.rows.map(r => r.date)).size === 61, 'ROTATION_MARKET_DATE', 'same-market benchmark must cover identical 61 sessions');
      need(source.rows.every(r => finitePrice(dataset === 'TaiwanStockPrice' ? r.close : r.price)), 'ROTATION_MARKET_PROVIDER', 'benchmark non-finite/nonpositive');
      if (dataset === 'TaiwanStockTotalReturnIndex') benchmark[market] = source;
    }
  }
  const current = price.get(evaluationDate);
  const identityRows = new Map(), ambiguousLineage = new Set();
  for (const row of lineage.stocks) {
    if (identityRows.has(row.code)) { identityRows.set(row.code, null); ambiguousLineage.add(row.code); }
    else identityRows.set(row.code, row);
  }
  const lineageAvailable = row => row != null && Date.parse(row.availableAt) <= cutoff;
  const officialSuspended = p => {
    const row = identityRows.get(p.code);
    return !p.ambiguous && lineageAvailable(row) && row.suspended === true && row.market === p.market && row.start <= plan.dates[0] && row.end === evaluationDate;
  };
  const eligible = profiles.filter(p => !officialSuspended(p));
  const validCloses = eligible.filter(p => {
    const rows = current.rows.filter(r => r.stock_id === p.code); return !p.ambiguous && rows.length === 1 && finitePrice(rows[0].close);
  }).length;
  need(eligible.length > 0 && validCloses * 100 >= eligible.length * 95, 'ROTATION_MARKET_COVERAGE', 'valid whole-market closes below 95%');
  const endpoint = (source, row, field, market, basis) => ({ value: row[field], date: row.date, market, basis, rawRef: source.receipt.rawRef });
  const stocks = dependencies.instruments.map(instrument => {
    const { code, market } = instrument, reasons = [], rawRefs = [];
    const profile = profiles.find(p => p.code === code), declaredIdentity = identityRows.get(code);
    const identity = lineageAvailable(declaredIdentity) ? declaredIdentity : null;
    if (!profile) reasons.push('official_stock_absent');
    else if (profile.ambiguous) reasons.push('official_profile_ambiguous');
    else if (profile.market !== market) reasons.push('market_changed');
    if (ambiguousLineage.has(code)) reasons.push('market_lineage_ambiguous');
    if (declaredIdentity && !identity) reasons.push('lineage_not_available_at_cutoff');
    if (!identity || identity.marketStatus !== 'stable' || identity.market !== market) reasons.push('market_history_unknown_or_changed');
    if (identity?.suspended || providerSuspended.has(code)) reasons.push('suspended');
    if (!identity || identity.corporateActionStatus !== 'verified') reasons.push('corporate_action_unknown');
    if (identity && (identity.start > plan.dates[0] || identity.end !== evaluationDate)) reasons.push('incomplete_history');
    if (profile) rawRefs.push(...profile.sources.map(s => s.receipt.rawRef), closes[market].source.receipt.rawRef);
    const readStock = source => {
      rawRefs.push(source.receipt.rawRef);
      const rows = source.rows.filter(r => r.stock_id === code);
      if (rows.length !== 1) { reasons.push(rows.length ? 'duplicate_stock' : 'stock_endpoint_absent'); return null; }
      if (rows[0].market !== undefined && rows[0].market !== market) { reasons.push('market_changed'); return null; }
      if (!finitePrice(rows[0].close)) { reasons.push('non_finite_or_nonpositive_price'); return null; }
      return rows[0];
    };
    const endPrice = readStock(current);
    if (closes[market].ambiguous.has(code)) reasons.push('official_close_ambiguous');
    else if (!profile || !endPrice || !closes[market].values.has(code)) reasons.push('official_close_absent');
    // Both values already passed their decimal parsers. Legacy official
    // formatting can retain leading zeros; compare exact fractions, not text.
    else if (!equalDecimal(closes[market].values.get(code), endPrice.close)) reasons.push('official_close_mismatch');
    const blocked = reasons.length > 0;
    const windows = {};
    for (const w of [20, 60]) {
      const start = plan.dates.at(-w - 1), before = reasons.length;
      const p0 = price.get(start), a0 = adjusted.get(start), a1 = adjusted.get(evaluationDate);
      const startPrice = readStock(p0), adjustedStart = readStock(a0), adjustedEnd = readStock(a1);
      const b = benchmark[market], b0 = b.rows.find(r => r.date === start), b1 = b.rows.find(r => r.date === evaluationDate);
      rawRefs.push(b.receipt.rawRef);
      if (blocked || reasons.length > before) { windows[w] = null; continue; }
      const endpoints = {
        stockStart: endpoint(a0, adjustedStart, 'close', market, 'provider-adjusted'), stockEnd: endpoint(a1, adjustedEnd, 'close', market, 'provider-adjusted'),
        indexStart: endpoint(b, b0, 'price', market, 'official-total-return-index'), indexEnd: endpoint(b, b1, 'price', market, 'official-total-return-index') };
      windows[w] = { start, end: evaluationDate, stockBasis: 'provider-adjusted', benchmarkBasis: 'official-total-return-index', endpoints,
        rawPrices: { start: endpoint(p0, startPrice, 'close', market, 'unadjusted'), end: endpoint(current, endPrice, 'close', market, 'unadjusted') },
        priceReturn: windowMetrics({ stockStart: startPrice.close, stockEnd: endPrice.close, indexStart: '1', indexEnd: '1' }).stockReturn,
        ...windowMetrics(Object.fromEntries(Object.entries(endpoints).map(([k, v]) => [k, v.value]))) };
    }
    const uniqueRefs = [...new Map(rawRefs.map(r => [r.path + r.sha256, r])).values()];
    return { ...instrument, dataAvailability: reasons.length ? 'unavailable' : 'available', reasonCodes: [...new Set(reasons)].sort(),
      window20: windows[20], window60: windows[60], rawRefs: uniqueRefs, lineageRef: input.lineageRef,
      lineageAvailableAt: declaredIdentity?.availableAt ?? null,
      dataDate: evaluationDate, availableAt: input.sources.map(s => s.fetchedAt).concat(identity?.availableAt ?? []).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1),
      liquidity20: null, liquidityReason: 'five_endpoints_are_not_daily_volume' };
  });
  const stockMap = new Map(stocks.map(s => [priceKey(s), s]));
  const candidates = dependencies.candidates.map(c => {
    const own = stockMap.get(priceKey(c)), reasonCodes = [...own.reasonCodes];
    if (c.peerStatus === 'pending') reasonCodes.push('pb_dependencies_pending');
    if (c.peerKeys.some(k => stockMap.get(k)?.dataAvailability !== 'available')) reasonCodes.push('pb_peer_unavailable');
    return { ...c, dataAvailability: reasonCodes.length ? 'unavailable' : 'available', reasonCodes: [...new Set(reasonCodes)].sort() };
  });
  const value = { schema: 'imap.rotation-candidate-market/v1', version: 1, provenance: 'TEST/SYNTHETIC', runMode: 'full',
    tradeDate: evaluationDate, availableAt: stocks.map(s => s.availableAt).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1), cutoffAt: asOf,
    poolRef, inputRef, calendarRef: input.calendarRef, obligationsRef: input.obligationsRef, lineageRef: input.lineageRef, sources: input.sources,
    precision: { status: 'pending', inputSource: 'raw-endpoints', arithmetic: 'reduced-rational', displayDigits: 2, legacyEightDigits: 'display-only', refs: input.pendingRefs.R2 },
    pendingRefs: input.pendingRefs, coverage: { universe: profiles.length, suspended: profiles.length - eligible.length, denominator: eligible.length, validCloses }, stocks, candidates };
  validateCandidateMarket(value);
  const bytes = canonicalJson(value);
  return { value, bytes, sha256: sha256(bytes), canonicalSha256: canonicalSha256(value) };
}

/** Shape plus arithmetic readback; exact refs must also be reopened by reader. */
export function validateCandidateMarket(value) {
  validate('output', value); canonicalJson(value);
  need(Date.parse(value.availableAt) <= Date.parse(value.cutoffAt), 'ROTATION_MARKET_TIME', 'output available after cutoff');
  need(new Set(value.stocks.map(priceKey)).size === value.stocks.length, 'ROTATION_MARKET_IDENTITY', 'duplicate output stock');
  for (const stock of value.stocks) {
    need(Date.parse(stock.availableAt) <= Date.parse(value.cutoffAt), 'ROTATION_MARKET_TIME', 'market input available after cutoff');
    need(stock.dataAvailability !== 'available' || (stock.lineageAvailableAt !== null && Date.parse(stock.lineageAvailableAt) <= Date.parse(value.cutoffAt)), 'ROTATION_MARKET_TIME', 'available stock needs lineage at cutoff');
    need((stock.dataAvailability === 'available') === (stock.reasonCodes.length === 0 && stock.window20 !== null && stock.window60 !== null), 'ROTATION_MARKET_IDENTITY', 'status/metrics mismatch');
    for (const w of [20, 60]) {
      const row = stock[`window${w}`]; if (row === null) continue;
      const endpoints = row.endpoints;
      need(Object.values(endpoints).every(e => e.market === stock.market && e.date === (e === endpoints.stockStart || e === endpoints.indexStart ? row.start : row.end)), 'ROTATION_MARKET_IDENTITY', 'cross-market/window endpoint');
      need(row.end === value.tradeDate && stock.dataDate === value.tradeDate
        && [endpoints.stockStart, endpoints.stockEnd].every(e => e.basis === 'provider-adjusted')
        && [endpoints.indexStart, endpoints.indexEnd].every(e => e.basis === 'official-total-return-index'), 'ROTATION_MARKET_IDENTITY', 'endpoint basis/date mismatch');
      const metrics = windowMetrics(Object.fromEntries(Object.entries(endpoints).map(([k, e]) => [k, e.value])));
      need(Object.entries(metrics).every(([key, metric]) => same(row[key], metric)), 'ROTATION_MARKET_PRECISION', 'exact/display arithmetic drift');
      const raw = row.rawPrices;
      need([raw.start, raw.end].every(e => e.market === stock.market && e.basis === 'unadjusted') && raw.start.date === row.start && raw.end.date === row.end, 'ROTATION_MARKET_IDENTITY', 'raw price identity mismatch');
      need(same(row.priceReturn, windowMetrics({ stockStart: raw.start.value, stockEnd: raw.end.value, indexStart: '1', indexEnd: '1' }).stockReturn), 'ROTATION_MARKET_PRECISION', 'raw price return drift');
    }
  }
  return value;
}

export function readCandidateMarket(ref, { root }) {
  const bytes = readRef(ref, { root }), value = validateCandidateMarket(parseJson(bytes));
  verifyReferences(value, { root });
  const rebuilt = buildCandidateMarket({ root, poolRef: value.poolRef, inputRef: value.inputRef, evaluationDate: value.tradeDate, asOf: value.cutoffAt, purpose: 'synthetic-test' });
  need(same(value, rebuilt.value), 'ROTATION_MARKET_INPUT', 'output differs from exact raw reconstruction');
  return { value, bytes, sha256: sha256(bytes), canonicalSha256: canonicalSha256(value) };
}
