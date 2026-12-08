import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { canonicalJson, sha256, weekdayLabel, requireGate, offsetDate } from '../lib/core-data.mjs';
import { defaultCalendar, isTradeDate } from './calendar.mjs';
import { parseOfficialCloses, decimal, universeHash, anchorCodes, equalDecimal } from './market-ingest.mjs';

/** Archived fixtures are honest about missing windows; they cannot pass live data gates. */
export function legacyMarketFixture({ tradeDate, representativeCodes, calendar = defaultCalendar() }) {
  requireGate(['2026-09-16', '2026-09-18'].includes(tradeDate), 'G-DATA-01', 'fixture date unsupported');
  const root = new URL('../archive/legacy-929/', import.meta.url); const sourceHashes = {}; const missing = [];
  const load = path => {
    try {
      const compressed = readFileSync(new URL(path, root)); const bytes = path.endsWith('.gz') ? gunzipSync(compressed) : compressed;
      sourceHashes[path] = sha256(bytes); return JSON.parse(bytes);
    } catch (error) { if (error.code !== 'ENOENT') throw error; missing.push(path); return null; }
  };
  const identity = load('raw/universe.json').filter(row => row.listing_date <= tradeDate);
  const official = {};
  for (const [market, prefix] of [['TWSE', 'twse'], ['TPEx', 'tpex']]) {
    const path = tradeDate === '2026-09-18' ? `q4-selection-20260917/proof-extension/r89-observer/raw/${prefix}-20260918.json`
      : `q4-selection-20260917/proof-extension/raw/${prefix}-20260916.json`;
    official[market] = parseOfficialCloses(load(path), market, tradeDate);
  }
  const rawPrice = load(`raw/price-${tradeDate}.json.gz`);
  const rawAdj = load(`raw/adj-${tradeDate}.json.gz`);
  const rows = new Map((rawPrice?.data ?? []).map(row => [row.stock_id, row]));
  const starts = {};
  let cursor = tradeDate; let count = 0;
  while (count < 60) { cursor = offsetDate(cursor, -1); if (isTradeDate(cursor, calendar)) { count++; if ([5, 20, 60].includes(count)) starts[count] = cursor; } }
  const stockRows = identity.map(row => {
    const close = rows.get(row.code)?.close ?? official[row.market].get(row.code) ?? null;
    return { code: row.code, name: row.name, market: row.market, industryCode: row.industry_code, industry: row.industry_name,
      close: close === null ? null : decimal(close), date: tradeDate, dateLabel: weekdayLabel(tradeDate), dailyChangePct: null,
      windows: Object.fromEntries([5, 20, 60].map(w => [w, { start: starts[w], startLabel: weekdayLabel(starts[w]), end: tradeDate, endLabel: weekdayLabel(tradeDate), ownBenchmark: row.market, priceReturnPct: null, totalReturnPct: null, totalReturnBasis: 'provider-adjusted' }])) };
  }).sort((a, b) => a.code.localeCompare(b.code));
  const sample = anchorCodes(stockRows, representativeCodes, tradeDate);
  const snapshot = { schema: 'imap.market/v1', tradeDate, tradeDateLabel: weekdayLabel(tradeDate), calendarSha256: sha256(canonicalJson(calendar)),
    source: { provider: rawPrice ? 'finmind-archive-fixture' : 'official-archive-fixture', status: 'incomplete', datasets: ['TaiwanStockPrice', 'TaiwanStockPriceAdj'], rawSha256: sourceHashes,
      limitations: ['Archived daily windows/benchmarks are incomplete; this fixture cannot enter assemble.', ...(rawAdj?.data?.length ? [] : ['Adjusted close response absent/empty.']), '2026-09-18 closes fall back explicitly to archived official responses, not a FinMind snapshot.'], missing },
    universe: { sha256: universeHash(stockRows), n: stockRows.length, listed: stockRows.filter(row => row.market === 'TWSE').length, otc: stockRows.filter(row => row.market === 'TPEx').length, added: [], removed: [], suspended: [] },
    anchors: { seed: sample.seed, checked: sample.codes.map(code => {
      const row = stockRows.find(item => item.code === code); const officialClose = official[row.market].get(code) ?? null;
      return { code, date: tradeDate, dateLabel: weekdayLabel(tradeDate), provider: row.market.toLowerCase(), close: row.close, officialClose,
        match: row.close !== null && officialClose !== null && equalDecimal(row.close, officialClose) };
    }) },
    benchmarks: Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, Object.fromEntries([5, 20, 60].map(w => [w, { start: starts[w], end: tradeDate, priceReturnPct: null, totalReturnPct: null, totalReturnBasis: 'official-total-return-index' }]))])), stocks: stockRows, events: [] };
  return { snapshot, bytes: canonicalJson(snapshot), sha256: sha256(canonicalJson(snapshot)) };
}
