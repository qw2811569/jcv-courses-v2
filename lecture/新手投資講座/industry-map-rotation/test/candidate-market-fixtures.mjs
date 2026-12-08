// TEST/SYNTHETIC only. Native-shaped responses are fabricated, never fetched.
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';
import { storeRaw } from '../../industry-map/pipeline/raw-store.mjs';
import { marketRequestPlan } from '../../industry-map/pipeline/market-ingest.mjs';
import { syntheticFixture } from './synthetic-fixtures.mjs';
import { legacyOutputs } from './legacy-fixtures.mjs';

export const evaluationDate = '2026-11-17', asOf = '2026-11-17T12:00:00Z';
export async function candidateMarketFixture(t, mutate = () => {}) {
  const f = syntheticFixture(t); // Reuse pending U0 contracts; never assumeSigned().
  for (const d of f.pool.directions) for (const c of d.candidates) c.peerDependencies = { status: 'none', reason: 'TEST no PB peer', contractRef: f.evidence, peers: [] };
  const candidate = f.pool.directions[0].candidates[0];
  candidate.peerDependencies = { status: 'complete', reason: 'TEST PB peer', contractRef: f.evidence, peers: [{
    code: '9100', market: 'TPEx', bvpsRef: f.evidence, sameWindowPriceRef: f.evidence, sourceRefs: [f.evidence], validity: candidate.validity }] };
  const poolRef = f.save('candidate-library.json', f.pool);
  const sourceBytes = canonicalJson({ stat: 'ok', queryYear: 2026, title: 'TEST/SYNTHETIC NOT OFFICIAL', data: [['2026-01-01', 'TEST holiday']] });
  const calendar = { schema: 'imap.calendar/v1', year: 2026, status: 'source-verified', source: {
    url: 'https://www.twse.com.tw/rwd/zh/holidaySchedule/holidaySchedule?response=json&queryYear=115', acquiredOn: evaluationDate,
    sha256: sha256(sourceBytes), bytes: sourceBytes }, holidays: [{ date: '2026-01-01', label: '2026-01-01(Thu)', name: 'TEST holiday' }] };
  const calendarRef = f.save('TEST-calendar.json', calendar), plan = marketRequestPlan(evaluationDate, calendar);
  const prediction = { schema: 'imap.prediction/v1', id: 'TEST-original-9200', subject: { code: '9200' }, dataSelector: { benchmark: 'TWSE' }, window: { targetDate: '2026-11-18' }, provenance: 'TEST/SYNTHETIC' };
  const predictionRef = f.save('TEST-original-prediction.json', prediction);
  const obligations = { schema: 'imap.rotation-price-obligations/v1', provenance: 'TEST/SYNTHETIC', evaluationDate,
    predictions: [{ predictionId: prediction.id, code: '9200', market: 'TWSE', targetDate: prediction.window.targetDate, status: 'pending', predictionRef }] };
  const profiles = [...f.pool.directions.flatMap(d => d.candidates.map(c => ({ code: c.code, market: c.market }))), { code: '9100', market: 'TPEx' }, { code: '9200', market: 'TWSE' },
    ...Array.from({ length: 58 }, (_, i) => ({ code: String(9300 + i), market: i % 2 ? 'TPEx' : 'TWSE' }))];
  const lineage = { schema: 'imap.rotation-market-lineage/v1', provenance: 'TEST/SYNTHETIC', tradeDate: evaluationDate,
    stocks: profiles.map(p => ({ ...p, start: plan.dates[0], end: evaluationDate, marketStatus: 'stable', corporateActionStatus: 'verified', suspended: false, availableAt: asOf, refs: [f.evidence] })) };
  const documents = new Map();
  for (const url of plan.urls) {
    const u = new URL(url), dataset = u.searchParams.get('dataset'), day = u.searchParams.get('start_date'), id = u.searchParams.get('data_id');
    let data;
    if (dataset && id) data = { status: 200, data: plan.dates.map(date => ({ date, stock_id: id,
      [dataset === 'TaiwanStockTotalReturnIndex' ? 'price' : 'close']: date === evaluationDate ? (id === 'TAIEX' ? '102' : '105') : '100' })) };
    else if (['TaiwanStockPrice', 'TaiwanStockPriceAdj'].includes(dataset)) data = { status: 200, data: profiles.map(p => ({ date: day, stock_id: p.code,
      close: day === evaluationDate ? (dataset === 'TaiwanStockPriceAdj' ? '120' : '110') : '100', Trading_Volume: 12345 })) };
    else if (dataset) data = { status: 200, data: [] };
    else if (url.endsWith('/t187ap03_L') || url.endsWith('/mopsfin_t187ap03_O')) data = profiles.filter(p => p.market === (url.endsWith('/t187ap03_L') ? 'TWSE' : 'TPEx')).map(p => ({ '公司代號': p.code, '公司簡稱': 'TEST/SYNTHETIC company' }));
    else {
      const market = url.includes('twse.com.tw') ? 'TWSE' : 'TPEx';
      data = { date: evaluationDate.replaceAll('-', ''), stat: 'OK', tables: [{ fields: market === 'TWSE' ? ['證券代號', '收盤價'] : ['代號', '收盤'], data: profiles.filter(p => p.market === market).map(p => [p.code, '110']) }] };
    }
    documents.set(url, data);
  }
  const input = { schema: 'imap.rotation-market-input/v1', version: 1, provenance: 'TEST/SYNTHETIC', runMode: 'full', tradeDate: evaluationDate,
    calendarRef, obligationsRef: null, lineageRef: null, sources: [], pendingRefs: Object.fromEntries(['R1', 'R2', 'R5', 'R7'].map(k => [k, [f.evidence]])) };
  const ctx = { ...f, poolRef, calendar, plan, profiles, documents, lineage, obligations, input, prediction, predictionRef };
  await mutate(ctx);
  input.obligationsRef = f.save('TEST-obligations.json', obligations);
  input.lineageRef = f.save('TEST-market-lineage.json', lineage);
  input.calendarRef = f.save('TEST-calendar.json', calendar);
  for (const [url, data] of documents) {
    // Numeric raw lexeme test may pass literal bytes, bypassing JS Number.
    const bytes = typeof data === 'string' ? data : canonicalJson(data);
    const rawSha256 = await storeRaw(bytes, { root: f.root, url, fetchedAt: asOf });
    const path = `TEST-raw-${rawSha256}.json`;
    writeFileSync(join(f.root, path), bytes);
    input.sources.push({ url, rawSha256, fetchedAt: asOf, rawRef: { path, sha256: rawSha256 } });
  }
  const inputRef = f.save('TEST-market-input.json', input);
  return { ...ctx, inputRef, options: { root: f.root, poolRef, inputRef, evaluationDate, asOf, purpose: 'synthetic-test' },
    resaveInput: () => f.save('TEST-market-input.json', input) };
}

export function mutatePrice(f, { dataset = 'TaiwanStockPrice', date = evaluationDate, code = '9000' } = {}, mutate) {
  const entry = [...f.documents].find(([url]) => {
    const u = new URL(url); return u.searchParams.get('dataset') === dataset && !u.searchParams.has('data_id') && u.searchParams.get('start_date') === date;
  });
  mutate(entry[1].data, entry[0]);
}

/** Each U1 test file calls this U0 group; never update its golden here. */
export async function assertLegacyEqual(t) {
  const fetch = globalThis.fetch; let requests = 0;
  globalThis.fetch = () => { requests++; throw Error('external network forbidden'); };
  t.after(() => { globalThis.fetch = fetch; });
  const expected = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/legacy-bytes.json.gz', import.meta.url))));
  const actual = await legacyOutputs(t);
  for (const kind of ['full', 'early', 'carry']) {
    assert.equal(actual[kind].assembled, expected[kind].assembled);
    assert.equal(actual[kind].packet, expected[kind].packet);
    assert.deepEqual(actual[kind].files, expected[kind].files);
    console.log(`LEGACY ${kind}: assembled=${sha256(actual[kind].assembled)} packet=${sha256(actual[kind].packet)} render=${sha256(Buffer.from(actual[kind].files['index.html'], 'base64'))} BYTE_EQUAL`);
  }
  assert.deepEqual(actual.stop, expected.stop); assert.deepEqual(actual.fingerprints, expected.fingerprints);
  assert.equal(requests, 0);
  console.log(`LEGACY STOP=${actual.stop.reasonCode}; approval/carry/A/F/G/codeClosure BYTE_EQUAL; external requests=0`);
}
