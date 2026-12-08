import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildCandidateMarket, readCandidateMarket, validateCandidateMarket } from '../rotation/candidate-market.mjs';
import { canonicalJson, canonicalSha256, decimalExact } from '../rotation/contracts.mjs';
import { candidateMarketFixture, mutatePrice, evaluationDate, assertLegacyEqual } from './candidate-market-fixtures.mjs';
const build = f => buildCandidateMarket(f.options);
const stock = (r, code = '9000') => r.value.stocks.find(s => s.code === code);
const candidate = (r, code = '9000') => r.value.candidates.find(s => s.code === code);

test('TEST/SYNTHETIC full five endpoints: own TWSE/TPEx index, raw/adjusted/exact/readback, original prediction stock survives', async t => {
  const f = await candidateMarketFixture(t), before = readdirSync(f.root), originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw Error('no external requests in U1'); };
  t.after(() => { globalThis.fetch = originalFetch; });
  const result = build(f);
  assert.equal(stock(result).window20.stockReturn.exact, '20/1');
  assert.equal(stock(result).window20.priceReturn.exact, '10/1');
  assert.equal(stock(result).window20.benchmarkReturn.exact, '2/1');
  assert.equal(stock(result).window20.excessReturn.exact, '18/1');
  assert.equal(stock(result, '9002').window60.excessReturn.exact, '15/1');
  assert.equal(stock(result, '9100').window20.endpoints.indexEnd.market, 'TPEx');
  assert.equal(stock(result, '9200').dataAvailability, 'available');
  assert.equal(stock(result, '9200').roles[0].kind, 'prediction');
  assert.ok(result.value.stocks.every(s => s.rawRefs.length > 0 && s.liquidity20 === null));
  assert.equal(result.value.precision.status, 'pending');
  assert.equal(result.value.precision.legacyEightDigits, 'display-only');
  assert.deepEqual(readdirSync(f.root), before); // Consumer never writes or fetches.
  const saved = f.save('TEST-candidate-market.json', result.value);
  assert.equal(readCandidateMarket(saved, { root: f.root }).canonicalSha256, result.canonicalSha256);
  assert.equal(canonicalSha256(JSON.parse(result.bytes)), result.canonicalSha256);
  console.log(`U1 TEST exact TWSE E20=18/1; TPEx E60=15/1; stocks=42; sources=${result.value.sources.length}; SHA=${result.canonicalSha256}`);
});

test('raw numeric JSON lexeme beyond IEEE precision is retained; rounded eight digits never supply exact return', async t => {
  const literal = '117.999999999999999999';
  const f = await candidateMarketFixture(t, f => {
    mutatePrice(f, { dataset: 'TaiwanStockPriceAdj' }, (rows, url) => {
      rows.find(r => r.stock_id === '9000').close = 'TEST-NUMERIC-TOKEN';
      f.documents.set(url, canonicalJson(f.documents.get(url)).replace('"TEST-NUMERIC-TOKEN"', literal));
    });
  });
  const w = stock(build(f)).window20;
  assert.equal(w.endpoints.stockEnd.value, literal);
  assert.equal(w.stockReturn.exact, '17999999999999999999/1000000000000000000');
  assert.equal(w.stockReturn.display, '18.00');
  assert.notEqual(w.stockReturn.exact, decimalExact(String(Number(literal) - 100)));
});

test('20/60 windows use distinct stock and own-index endpoints from the same calendar sessions', async t => {
  const f = await candidateMarketFixture(t, f => {
    const date = f.plan.dates.at(-21);
    for (const dataset of ['TaiwanStockPrice', 'TaiwanStockPriceAdj']) mutatePrice(f, { dataset, date }, rows => { rows.find(r => r.stock_id === '9000').close = '80'; });
    const index = [...f.documents].find(([u]) => u.includes('TotalReturnIndex') && u.includes('data_id=TAIEX'))[1];
    index.data.find(r => r.date === date).price = '90';
  });
  const s = stock(build(f));
  assert.equal(s.window20.start, f.plan.dates.at(-21));
  assert.equal(s.window60.start, f.plan.dates.at(-61));
  assert.equal(s.window20.stockReturn.exact, '50/1');
  assert.equal(s.window20.benchmarkReturn.exact, '40/3');
  assert.equal(s.window20.excessReturn.exact, '110/3');
  assert.equal(s.window20.priceReturn.exact, '75/2');
  assert.equal(s.window60.excessReturn.exact, '18/1');
});

const localCases = [
  ['missing candidate', f => mutatePrice(f, {}, rows => rows.splice(rows.findIndex(r => r.stock_id === '9000'), 1)), 'stock_endpoint_absent'],
  ['duplicate candidate', f => mutatePrice(f, {}, rows => rows.push({ ...rows.find(r => r.stock_id === '9000') })), 'duplicate_stock'],
  ['suspended', f => { f.lineage.stocks[0].suspended = true; }, 'suspended'],
  ['cross-market history', f => { f.lineage.stocks[0].marketStatus = 'cross-market'; }, 'market_history_unknown_or_changed'],
  ['cross-market endpoint', f => mutatePrice(f, {}, rows => { rows.find(r => r.stock_id === '9000').market = 'TPEx'; }), 'market_changed'],
  ['short window', f => mutatePrice(f, { dataset: 'TaiwanStockPriceAdj', date: f.plan.dates[0] }, rows => rows.splice(rows.findIndex(r => r.stock_id === '9000'), 1)), 'stock_endpoint_absent'],
  ['NaN stock', f => mutatePrice(f, {}, rows => { rows.find(r => r.stock_id === '9000').close = 'NaN'; }), 'non_finite_or_nonpositive_price'],
  ['unknown company action', f => { f.lineage.stocks[0].corporateActionStatus = 'unknown'; }, 'corporate_action_unknown'],
  ['official quote missing', f => { const doc = [...f.documents].find(([u]) => u.includes('/MI_INDEX?'))[1]; doc.tables[0].data = doc.tables[0].data.filter(r => r[0] !== '9000'); }, 'official_close_absent'],
  ['official quote duplicate', f => { const doc = [...f.documents].find(([u]) => u.includes('/MI_INDEX?'))[1]; doc.tables[0].data.push([...doc.tables[0].data.find(r => r[0] === '9000')]); }, 'official_close_ambiguous'],
  ['official candidate missing', f => { const doc = [...f.documents].find(([u]) => u.endsWith('/t187ap03_L'))[1]; doc.splice(doc.findIndex(r => r['公司代號'] === '9000'), 1); }, 'official_stock_absent'],
  ['official profile duplicate', f => { const doc = [...f.documents].find(([u]) => u.endsWith('/t187ap03_L'))[1]; doc.push({ ...doc.find(r => r['公司代號'] === '9000') }); }, 'official_profile_ambiguous'],
  ['cross-market official duplicate', f => { [...f.documents].find(([u]) => u.endsWith('/mopsfin_t187ap03_O'))[1].push({ '公司代號': '9000', '公司簡稱': 'TEST conflicting identity' }); }, 'official_profile_ambiguous'],
  ['lineage duplicate', f => { f.lineage.stocks.push({ ...f.lineage.stocks.find(r => r.code === '9000') }); }, 'market_lineage_ambiguous'],
  ['lineage not yet available', f => { f.lineage.stocks.find(r => r.code === '9000').availableAt = '2026-11-17T12:00:01Z'; }, 'lineage_not_available_at_cutoff'],
  ['official close mismatch', f => { const doc = [...f.documents].find(([u]) => u.includes('/MI_INDEX?'))[1]; doc.tables[0].data.find(r => r[0] === '9000')[1] = '111'; }, 'official_close_mismatch'],
];
for (const [label, mutate, reason] of localCases) test(`local isolation: ${label} affects that stock only`, async t => {
  const f = await candidateMarketFixture(t, mutate), result = build(f);
  assert.equal(stock(result).dataAvailability, 'unavailable');
  assert.ok(stock(result).reasonCodes.includes(reason));
  assert.equal(candidate(result).dataAvailability, 'unavailable');
  assert.equal(stock(result, '9001').dataAvailability, 'available');
  assert.equal(candidate(result, '9001').dataAvailability, 'available');
});

test('missing PB peer quarantines its dependent candidate and keeps independent candidates updating', async t => {
  const f = await candidateMarketFixture(t, f => mutatePrice(f, { code: '9100' }, rows => rows.splice(rows.findIndex(r => r.stock_id === '9100'), 1)));
  const result = build(f);
  assert.equal(stock(result).dataAvailability, 'available'); // Its own arithmetic is retained.
  assert.ok(candidate(result).reasonCodes.includes('pb_peer_unavailable'));
  assert.equal(candidate(result, '9001').dataAvailability, 'available');
});

test('duplicate official PB peer quote isolates only that peer and its dependent candidate', async t => {
  const f = await candidateMarketFixture(t, f => {
    const doc = [...f.documents].find(([u]) => u.includes('/dailyQuotes?'))[1];
    doc.tables[0].data.push([...doc.tables[0].data.find(r => r[0] === '9100')]);
  });
  const result = build(f);
  assert.ok(stock(result, '9100').reasonCodes.includes('official_close_ambiguous'));
  assert.equal(stock(result).dataAvailability, 'available');
  assert.ok(candidate(result).reasonCodes.includes('pb_peer_unavailable'));
  assert.equal(candidate(result, '9001').dataAvailability, 'available');
});

for (const code of ['9000', '9100']) test(`official leading-zero quote for ${code} compares exactly without stopping other stocks`, async t => {
  const f = await candidateMarketFixture(t, f => {
    const doc = [...f.documents].find(([u]) => code === '9000' ? u.includes('/MI_INDEX?') : u.includes('/dailyQuotes?'))[1];
    doc.tables[0].data.find(r => r[0] === code)[1] = '0110';
  });
  const result = build(f);
  assert.equal(stock(result, code).dataAvailability, 'available');
  assert.equal(candidate(result).dataAvailability, 'available');
  assert.equal(candidate(result, '9001').dataAvailability, 'available');
});

test('future PB peer lineage is isolated and cannot shrink the coverage denominator', async t => {
  const f = await candidateMarketFixture(t, f => {
    Object.assign(f.lineage.stocks.find(r => r.code === '9100'), { availableAt: '2026-11-17T12:00:01Z', suspended: true });
  });
  const result = build(f);
  assert.equal(result.value.coverage.denominator, 100);
  assert.ok(stock(result, '9100').reasonCodes.includes('lineage_not_available_at_cutoff'));
  assert.equal(stock(result, '9100').lineageAvailableAt, '2026-11-17T12:00:01Z');
  assert.equal(stock(result, '9100').availableAt, f.options.asOf);
  assert.equal(result.value.availableAt, f.options.asOf);
  assert.equal(stock(result).dataAvailability, 'available');
  assert.ok(candidate(result).reasonCodes.includes('pb_peer_unavailable'));
  assert.equal(candidate(result, '9001').dataAvailability, 'available');
});

for (const kind of ['profile', 'lineage']) test(`ambiguous PB peer ${kind} isolates only that peer and its dependent candidate`, async t => {
  const f = await candidateMarketFixture(t, f => {
    if (kind === 'profile') {
      const doc = [...f.documents].find(([u]) => u.endsWith('/mopsfin_t187ap03_O'))[1];
      doc.push({ ...doc.find(r => r['公司代號'] === '9100') });
    } else f.lineage.stocks.push({ ...f.lineage.stocks.find(r => r.code === '9100') });
  });
  const result = build(f);
  assert.equal(stock(result, '9100').dataAvailability, 'unavailable');
  assert.equal(stock(result).dataAvailability, 'available');
  assert.ok(candidate(result).reasonCodes.includes('pb_peer_unavailable'));
  assert.equal(candidate(result, '9001').dataAvailability, 'available');
});

const globalCases = [
  ['wrong global date', f => { f.input.tradeDate = '2026-11-16'; }, 'ROTATION_MARKET_DATE'],
  ['wrong raw date', f => mutatePrice(f, {}, rows => { rows[0].date = '2026-11-16'; }), 'ROTATION_MARKET_DATE'],
  ['bad calendar hash', f => { f.calendar.source.sha256 = '0'.repeat(64); }, 'G-CAL-01'],
  ['calendar holiday drift', f => { f.calendar.holidays.push({ date: evaluationDate, label: '2026-11-17(Tue)', name: 'TEST wrong closure' }); }, 'G-CAL-01'],
  ['official whole-market wrong date', f => { [...f.documents].find(([u]) => u.includes('/MI_INDEX?'))[1].date = '20261116'; }, 'G-DATA-01'],
  ['whole provider empty', f => mutatePrice(f, {}, rows => rows.splice(0)), 'ROTATION_MARKET_PROVIDER'],
  ['whole provider error', f => { const [u, d] = [...f.documents].find(([u]) => u.includes('TaiwanStockPrice&')); d.status = 500; }, 'ROTATION_MARKET_PROVIDER'],
  ['below 95 percent', f => mutatePrice(f, {}, rows => rows.splice(0, 6)), 'ROTATION_MARKET_COVERAGE'],
  ['ambiguous identities below 95 percent', f => { const doc = [...f.documents].find(([u]) => u.endsWith('/t187ap03_L'))[1]; doc.push(...doc.slice(0, 6).map(r => ({ ...r }))); }, 'ROTATION_MARKET_COVERAGE'],
  ['wrong benchmark', f => { const d = [...f.documents].find(([u]) => u.includes('data_id=TPEx') && u.includes('TotalReturnIndex'))[1]; d.data[0].stock_id = 'TAIEX'; }, 'ROTATION_MARKET_DATE'],
  ['incomplete benchmark window', f => { const d = [...f.documents].find(([u]) => u.includes('data_id=TAIEX') && u.includes('TotalReturnIndex'))[1]; d.data.pop(); }, 'ROTATION_MARKET_DATE'],
  ['NaN benchmark', f => { const d = [...f.documents].find(([u]) => u.includes('data_id=TAIEX') && u.includes('TotalReturnIndex'))[1]; d.data[0].price = 'NaN'; }, 'ROTATION_MARKET_PROVIDER'],
];
for (const [label, mutate, reason] of globalCases) test(`global STOP: ${label}`, async t => {
  const f = await candidateMarketFixture(t, mutate);
  assert.throws(() => build(f), { code: reason });
});

test('95 percent boundary passes; five missing rows stay isolated', async t => {
  const f = await candidateMarketFixture(t, f => mutatePrice(f, {}, rows => rows.splice(0, 5)));
  const r = build(f); assert.equal(r.value.coverage.validCloses, 95); assert.equal(r.value.coverage.denominator, 100);
});

test('an ambiguous official identity stays in the denominator even when a lineage row declares suspension', async t => {
  const f = await candidateMarketFixture(t, f => {
    const doc = [...f.documents].find(([u]) => u.endsWith('/t187ap03_L'))[1];
    doc.push({ ...doc.find(r => r['公司代號'] === '9000') });
    f.lineage.stocks.find(r => r.code === '9000').suspended = true;
  });
  const r = build(f);
  assert.equal(r.value.coverage.universe, 100);
  assert.equal(r.value.coverage.denominator, 100);
  assert.equal(r.value.coverage.validCloses, 99);
});

for (const kind of ['CAS bytes', 'CAS index', 'wrong raw ref', 'missing endpoint', 'duplicate endpoint', 'future fetch']) test(`global STOP: ${kind}`, async t => {
  const f = await candidateMarketFixture(t), receipt = f.input.sources[0];
  if (kind === 'CAS bytes') writeFileSync(join(f.root, 'raw', receipt.rawSha256 + '.json.gz'), 'corrupt');
  if (kind === 'CAS index') for (const p of readdirSync(join(f.root, 'indices'))) unlinkSync(join(f.root, 'indices', p));
  if (kind === 'wrong raw ref') receipt.rawRef.sha256 = '0'.repeat(64);
  if (kind === 'missing endpoint') f.input.sources.pop();
  if (kind === 'duplicate endpoint') f.input.sources[1] = receipt;
  if (kind === 'future fetch') receipt.fetchedAt = '2026-11-18T00:00:00Z';
  const inputRef = f.resaveInput();
  assert.throws(() => buildCandidateMarket({ ...f.options, inputRef }));
});

test('schema/readback rejects unknown fields, missing pending refs, forged metrics and unbound raw endpoint', async t => {
  const f = await candidateMarketFixture(t), result = build(f);
  for (const mutate of [
    v => { v.extra = true; }, v => { delete v.pendingRefs.R2; }, v => { v.precision.status = 'resolved'; },
    v => { v.stocks[0].window20.excessReturn.exact = '19/1'; },
    v => { v.stocks[0].lineageAvailableAt = '2026-11-17T12:00:01Z'; },
  ]) {
    const value = structuredClone(result.value); mutate(value); assert.throws(() => validateCandidateMarket(value));
  }
  const forged = structuredClone(result.value); forged.stocks[0].availableAt = '2026-11-17T11:00:00Z';
  const ref = f.save('TEST-forged.json', forged);
  assert.throws(() => readCandidateMarket(ref, { root: f.root }), { code: 'ROTATION_MARKET_INPUT' });
});

test('runtime and real/candidate input cannot activate U1; no 20-day liquidity inferred', async t => {
  const f = await candidateMarketFixture(t);
  assert.equal(stock(build(f)).liquidity20, null);
  assert.throws(() => buildCandidateMarket({ ...f.options, purpose: 'runtime' }), { code: 'ROTATION_U1_SYNTHETIC_ONLY' });
  f.input.provenance = 'PRODUCTION';
  assert.throws(() => buildCandidateMarket({ ...f.options, inputRef: f.resaveInput() }), { code: 'ROTATION_MARKET_SCHEMA' });
});

test('no-policy U0 full / early / valid carry / STOP bytes and fingerprints remain identical', assertLegacyEqual);
