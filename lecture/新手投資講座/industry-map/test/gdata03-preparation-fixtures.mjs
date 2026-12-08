import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { canonicalJson, sha256, weekdayLabel } from '../lib/core-data.mjs';
import { defaultCalendar } from '../pipeline/calendar.mjs';
import { anchorCodes, universeHash, marketRequestPlan, admitOfficialMarket, ingestMarket, validateMarket } from '../pipeline/market-ingest.mjs';
import { fetchOfficialActionSources, officialActionUrls } from '../pipeline/official-actions.mjs';
import { parseOfficialMigrations, findOfficialMigration, listingPriceException, TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, TPEX_DELISTING_URL, TWSE_PROFILE_URL, TPEX_PROFILE_URL } from '../pipeline/market-migrations.mjs';
import { baselineIdentity } from '../pipeline/official-universe.mjs';
import { baselineProfileSources, profileReconciliation, quoteUrl } from '../pipeline/profile-reconciliation.mjs';
import { FILINGS_SOURCES, filingsFromResponses } from '../pipeline/filings.mjs';
import { fetchJson, storeRaw, prepareCacheReplay } from '../pipeline/raw-store.mjs';

// JC-51 preparation only. These invented documents are not production receipts,
// confirmed misblocks, or authority to change a gate. Replace the relevant input
// documents with hash-bound OPS receipts after the actual failure is identified.
export const preparationEvidence = Object.freeze({ source: 'synthetic', productionReceipt: null, confirmedMisblock: false });
const date = '2026-10-22';
const codes = ['1000', '1001'];
const response = body => new Response(JSON.stringify(body));
const profileUrl = market => market === 'TWSE' ? TWSE_PROFILE_URL : TPEX_PROFILE_URL;

export function marketFixture(tradeDate = date) {
  const calendar = defaultCalendar(); const { dates } = marketRequestPlan(tradeDate, calendar);
  const stocks = Array.from({ length: 26 }, (_, index) => {
    const market = index % 2 ? 'TPEx' : 'TWSE';
    return { code: String(1000 + index), name: 'synthetic-' + index, market, industryCode: '01', industry: '01',
      close: '100', date: tradeDate, dateLabel: weekdayLabel(tradeDate), dailyChangePct: 0,
      windows: Object.fromEntries([5, 20, 60].map(w => [w, { start: dates.at(-w - 1), startLabel: weekdayLabel(dates.at(-w - 1)),
        end: tradeDate, endLabel: weekdayLabel(tradeDate), priceReturnPct: 0, totalReturnPct: 0, totalReturnBasis: 'provider-adjusted', ownBenchmark: market }])) };
  });
  const sample = anchorCodes(stocks, codes, tradeDate, codes);
  const snapshot = { schema: 'imap.market/v1', tradeDate, tradeDateLabel: weekdayLabel(tradeDate), calendarSha256: sha256(canonicalJson(calendar)),
    source: { provider: 'synthetic-test-only', status: 'complete', rawSha256: {} }, stocks, events: [],
    universe: { sha256: universeHash(stocks), n: stocks.length, listed: 13, otc: 13, added: [], removed: [], suspended: [] },
    anchors: { seed: sample.seed, checked: sample.codes.map(code => {
      const row = stocks.find(stock => stock.code === code);
      return { code, date: tradeDate, dateLabel: weekdayLabel(tradeDate), provider: row.market.toLowerCase(), close: '100', officialClose: '100', match: true };
    }) },
    benchmarks: Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, Object.fromEntries([5, 20, 60].map(w => [w, {
      start: dates.at(-w - 1), startLabel: weekdayLabel(dates.at(-w - 1)), end: tradeDate, endLabel: weekdayLabel(tradeDate),
      priceReturnPct: 0, totalReturnPct: 0, totalReturnBasis: 'official-total-return-index' }]))])) };
  return { snapshot, options: { expectedTradeDate: tradeDate, calendar, representativeCodes: codes, criticalCodes: codes } };
}

export function officialDocuments(fixture) {
  const docs = new Map(); const { snapshot } = fixture;
  for (const market of ['TWSE', 'TPEx']) {
    const stocks = snapshot.stocks.filter(row => row.market === market);
    docs.set(quoteUrl(market, snapshot.tradeDate), { date: snapshot.tradeDate.replaceAll('-', ''), stat: 'OK', tables: [{
      fields: market === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
      data: stocks.map(row => market === 'TWSE' ? [row.code, row.name, row.close, '', '0'] : [row.code, row.name, row.close, '0']) }] });
    docs.set(profileUrl(market), stocks.map(row => market === 'TWSE'
      ? { 公司代號: row.code, 公司簡稱: row.name, 產業別: '01', 上市日期: '20000101' }
      : { SecuritiesCompanyCode: row.code, CompanyAbbreviation: row.name, SecuritiesIndustryCode: '01', DateOfListing: '2000/01/01' }));
  }
  return docs;
}

// Exact-URL injected transport. A missing fixture is an error, never a fallback
// to global fetch. No server, credential loader, runLive, publisher or browser.
export function offlineFetch(docs, requests = []) {
  return async url => {
    const key = String(url); requests.push(key);
    if (!docs.has(key)) throw new Error('JC-51 missing offline response: ' + key);
    return response(docs.get(key));
  };
}
const admissionOptions = (fixture, root, docs, extra = {}) => ({ tradeDate: fixture.snapshot.tradeDate, calendar: fixture.options.calendar,
  representativeCodes: codes, criticalCodes: codes, root, fetchImpl: offlineFetch(docs), ...extra });
const migrationDocument = note => ({ fields: ['公司代號', '公司簡稱', '股票上市買賣日期', '備註'], data: [['1000', 'synthetic-0', '115.10.22', note]] });
function source(url, body, contextSha256 = 'a'.repeat(64)) {
  const sourceBytes = JSON.stringify(body);
  return { url, sourceBytes, rawSha256: sha256(sourceBytes), fetchedAt: '2026-10-22T12:00:00Z', provenance: 'controlled-cas/v1', contextSha256 };
}
function actionDocuments() {
  return new Map([[TWSE_NEW_LISTING_URL, migrationDocument('')], [TWSE_DELISTING_URL, []],
    [`${TPEX_DELISTING_URL}?date=2026&response=json`, { date: '2026', tables: [{ fields: ['股票代號', '公司名稱', '終止上櫃日期'], data: [], totalCount: 0 }] }]]);
}
function providerDocuments(fixture, docs) {
  const { dates, urls } = marketRequestPlan(fixture.snapshot.tradeDate, fixture.options.calendar);
  for (const url of urls) {
    if (docs.has(url)) continue;
    const p = new URL(url).searchParams; const dataset = p.get('dataset'); const index = p.get('data_id');
    const data = index ? dates.filter(day => day >= p.get('start_date') && day <= p.get('end_date')).map(day =>
      ({ stock_id: index, date: day, ...(dataset === 'TaiwanStockTotalReturnIndex' ? { price: '100' } : { close: '100' }) }))
      : ['TaiwanStockPrice', 'TaiwanStockPriceAdj'].includes(dataset)
        ? fixture.snapshot.stocks.map(row => ({ stock_id: row.code, date: p.get('start_date'), close: row.close })) : [];
    docs.set(url, { status: 200, data });
  }
  return docs;
}

// Real official admission writes its own CAS and opening. The extra stock has
// an old quote but is absent from the old profile, matching the reconciliation
// contract rather than fabricating an admission record in the test.
async function reconciliationFixture(root, invalid) {
  const fixture = marketFixture('2026-10-21'); const docs = officialDocuments(fixture);
  docs.get(quoteUrl('TWSE', '2026-10-21')).tables[0].data.push(['9000', 'synthetic-omission', '100', '', '0']);
  const prior = marketFixture('2026-10-20').snapshot;
  const admitted = await admitOfficialMarket(admissionOptions(fixture, root, docs, { baseline: prior }));
  const baseline = { ...fixture.snapshot,
    stocks: fixture.snapshot.stocks.map(row => ({ ...row, ...admitted.profiles.find(profile => profile.code === row.code) })),
    source: { ...fixture.snapshot.source, rawSha256: admitted.rawSha256, officialAdmission: admitted.validationContext.contextRef },
    officialContext: admitted.validationContext };
  const contextSha256 = sha256(canonicalJson({ tradeDate: date, baselineSha256: baselineIdentity(baseline) }));
  const wrap = receipt => ({ ...receipt, provenance: 'controlled-cas/v1', contextSha256 });
  const current = { code: '9000', name: 'synthetic-omission', market: 'TWSE' };
  const currentDocs = new Map([[TWSE_PROFILE_URL, [{ 公司代號: current.code, 公司簡稱: current.name, 上市日期: '20000101' }]],
    [quoteUrl('TWSE', date), { date: date.replaceAll('-', ''), stat: 'OK', tables: [{ fields: ['證券代號', '證券名稱', '收盤價'], data: [[current.code, invalid ? 'different-synthetic-name' : current.name, '100']] }] }]]);
  const fetchImpl = offlineFetch(currentDocs);
  const profile = wrap(await fetchJson(TWSE_PROFILE_URL, { root, fetchImpl }));
  const currentQuote = wrap(await fetchJson(quoteUrl('TWSE', date), { root, fetchImpl }));
  return { baseline, current, tradeDate: date, profile,
    sources: [...baselineProfileSources({ baseline, market: 'TWSE', root }).map(wrap), currentQuote], contextSha256, evidenceRoot: root };
}

export const preparationCases = [
  { group: 'C01', boundary: 'official profile', message: 'official profile identity invalid', async probe(root, invalid) {
    const fixture = marketFixture(); const docs = officialDocuments(fixture);
    if (invalid) docs.get(TWSE_PROFILE_URL)[0].產業別 = 1;
    return admitOfficialMarket(admissionOptions(fixture, root, docs));
  } },
  { group: 'C02', boundary: 'required official action transport', message: 'required official action source unavailable', async probe(root, invalid) {
    const docs = actionDocuments(); const injected = offlineFetch(docs);
    const fetchImpl = async url => invalid && String(url) === TWSE_NEW_LISTING_URL
      ? new Response('synthetic source unavailable', { status: 503 }) : injected(url);
    return fetchOfficialActionSources({ tradeDate: date, baselineDate: '2026-10-21', root, fetchImpl });
  } },
  { group: 'C03', boundary: 'official action year', message: 'TPEx delisting response incomplete', async probe(root, invalid) {
    const docs = actionDocuments();
    if (invalid) docs.get(`${TPEX_DELISTING_URL}?date=2026&response=json`).date = '2025';
    return fetchOfficialActionSources({ tradeDate: date, baselineDate: '2026-10-21', root, fetchImpl: offlineFetch(docs) });
  } },
  { group: 'C04', boundary: 'official migration semantics', message: 'unknown official migration semantics', async probe(root, invalid) {
    return parseOfficialMigrations(source(TWSE_NEW_LISTING_URL, migrationDocument(invalid ? 'synthetic-unreviewed-note' : '')));
  } },
  { group: 'C05', boundary: 'unexplained universe addition', message: 'unexplained addition', async probe(root, invalid) {
    const { snapshot, options } = marketFixture(); const baseline = structuredClone(snapshot); baseline.tradeDate = '2026-10-21';
    if (invalid) baseline.stocks.pop();
    return validateMarket(snapshot, { ...options, baseline });
  } },
  { group: 'C06', boundary: 'snapshot count', message: 'universe identity/count mismatch', async probe(root, invalid) {
    const { snapshot, options } = marketFixture();
    if (invalid) snapshot.universe.n--;
    return validateMarket(snapshot, options);
  } },
  { group: 'C07', boundary: 'listing price proof constructor', message: 'listing price proof invalid', async probe(root, invalid) {
    const listing = findOfficialMigration({ code: '1000', name: 'synthetic-0', kind: 'listing', toMarket: 'TWSE', baselineDate: '2026-10-21', tradeDate: date },
      [source(TWSE_NEW_LISTING_URL, migrationDocument(''))]);
    return listingPriceException(listing, invalid ? 'OTHER' : 'TWSE');
  } },
  { group: 'C08', boundary: 'profile reconciliation quote identity', message: 'profile reconciliation quote identity/close mismatch', async probe(root, invalid) {
    const input = await reconciliationFixture(root, invalid);
    return profileReconciliation(input);
  } },
  { group: 'C09', boundary: 'admission selected input binding', message: 'official inputs absent from trusted admission', async probe(root, invalid) {
    const fixture = marketFixture(); const docs = providerDocuments(fixture, officialDocuments(fixture));
    const baseline = marketFixture('2026-10-21').snapshot;
    const options = admissionOptions(fixture, root, docs, { baseline });
    const officialInputs = await admitOfficialMarket(options);
    if (invalid) officialInputs.profiles[0].industry = 'changed-synthetic-selection';
    return ingestMarket({ ...options, officialInputs, token: 'synthetic-jc51-only' });
  } },
  { group: 'C10', boundary: 'temporary raw CAS corruption', message: 'raw CAS corruption', async probe(root, invalid) {
    const bytes = '{"synthetic":"jc51"}';
    const options = { root, url: 'imap:jc51-synthetic-only', fetchedAt: '2026-10-22T12:00:00Z' };
    const hash = await storeRaw(bytes, options);
    if (invalid) await writeFile(join(root, 'raw', hash + '.json.gz'), gzipSync('different-synthetic-bytes'));
    return storeRaw(bytes, options);
  } },
  { group: 'C11', boundary: 'representative filing periods', message: 'filing missing/ambiguous representative', async probe(root, invalid) {
    const judgment = { directions: [{ representative: { code: '1000' }, valuation: {} }] };
    const responses = FILINGS_SOURCES.map((item, index) => ({ url: item.url, rawSha256: 'a'.repeat(64), data: [
      { 公司代號: index ? '9999' : '1000', 年度: '115', 季別: '2', 出表日期: '1151022' }] }));
    if (invalid) responses[0].data.push({ ...responses[0].data[0], 季別: '3' });
    return filingsFromResponses({ responses, judgment, observedOn: date });
  } },
  { group: 'C13', boundary: 'provider duplicate identity', message: 'provider duplicate stock', async probe(root, invalid) {
    const fixture = marketFixture(); const docs = providerDocuments(fixture, officialDocuments(fixture));
    if (invalid) {
      const url = [...docs.keys()].find(value => new URL(value).searchParams.get('dataset') === 'TaiwanStockPrice' && !new URL(value).searchParams.has('data_id'));
      docs.get(url).data.push(structuredClone(docs.get(url).data[0]));
    }
    return ingestMarket({ ...admissionOptions(fixture, root, docs), token: 'synthetic-jc51-only' });
  } },
  { group: 'C14', boundary: 'complete replay transport to action consumer (not boundedReplay)', message: 'TPEx delisting response incomplete', async probe(root, invalid) {
    const docs = actionDocuments();
    if (invalid) docs.get(`${TPEX_DELISTING_URL}?date=2026&response=json`).date = '2025';
    for (const url of docs.keys()) await fetchJson(url, { root, fetchImpl: offlineFetch(docs) });
    const replay = await prepareCacheReplay({ root, urls: officialActionUrls(date, { baselineDate: '2026-10-21' }) });
    if (!replay.complete) throw new Error('JC-51 cache fixture is incomplete');
    return fetchOfficialActionSources({ tradeDate: date, baselineDate: '2026-10-21', root, fetchImpl: replay.fetch });
  } },
];
