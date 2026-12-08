import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { defaultCalendar } from './calendar.mjs';
import { admitOfficialMarket, ingestMarket, marketRequestPlan, universeHash, validateMarket } from './market-ingest.mjs';
import { prepareCacheReplay, readOfficialAdmission, readStoredReceiptBytes, recordOfficialAdmission, storeRaw } from './raw-store.mjs';
import { withRunLock } from './run-lock.mjs';
import { stopDetail } from './stop-detail.mjs';

const tradeDate = '2026-11-20';
const priorDate = '2026-11-19';
const calendar = defaultCalendar();
const plan = marketRequestPlan(tradeDate, calendar);
const twseUrl = 'https://www.twse.com.tw/rwd/zh/exRight/TWT49U?startDate=20261120&endDate=20261120&response=json';
const tpexUrl = 'https://www.tpex.org.tw/www/zh-tw/bulletin/exDailyQ?startDate=2026/11/20&endDate=2026/11/20&response=json';
const tableUrls = [twseUrl, tpexUrl];
const fixture = file => readFileSync(new URL('../test/fixtures/jc95/' + file, import.meta.url), 'utf8');
const twseBytes = fixture('twse-TWT49U-20261120.json');
const tpexBytes = fixture('tpex-exDailyQ-20261120.json');
const quotes = JSON.parse(fixture('twse-MI_INDEX-4562-extract.json'));
const nativeClose = date => quotes.closeByDate[date];

async function setup(t, {
  close = nativeClose(tradeDate), prior = nativeClose(priorDate), market = 'TWSE',
  officialClose = close, table = twseBytes, representativeCodes = ['8000'],
} = {}) {
  // TEST/SYNTHETIC universe, provider transport and benchmark scaffolding.
  // The TWSE example's close prices and exception table come from the preserved originals.
  const code = market === 'TWSE' ? '4562' : '8399';
  const profiles = [{ code, market }, ...Array.from({ length: 24 }, (_, i) => ({
    code: String(8000 + i), market: i % 2 ? 'TPEx' : 'TWSE',
  }))].map(row => ({ ...row, name: row.code === '4562' ? '穎漢' : 'TEST ' + row.code,
    officialName: row.code === '4562' ? '穎漢' : 'TEST ' + row.code, industryCode: '01', industry: '01' }));
  const baseline = { schema: 'imap.market/v1', tradeDate: priorDate, stocks: profiles, universe: { sha256: universeHash(profiles) } };
  const root = await mkdtemp(join(tmpdir(), 'imap-jc95-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('JC-95 real HTTP is forbidden'));
  t.after(() => assert.equal(network.mock.callCount(), 0));
  const requests = [];
  const documents = new Map();
  for (const url of plan.urls) {
    const src = new URL(url);
    const dataset = src.searchParams.get('dataset');
    const day = src.searchParams.get('start_date');
    const id = src.searchParams.get('data_id');
    const stockMarket = src.hostname.includes('twse.com.tw') ? 'TWSE' : 'TPEx';
    const selected = profiles.filter(row => row.market === stockMarket);
    let doc;
    if (id) {
      doc = { status: 200, data: plan.dates.map(date => ({
        date, stock_id: id, close: '100', price: '100',
      })) };
    } else if (['TaiwanStockPrice', 'TaiwanStockPriceAdj'].includes(dataset)) {
      const value = day === tradeDate ? close : day === priorDate ? prior : '25.65';
      doc = { status: 200, data: profiles
        .filter(row => row.code !== code || value !== null)
        .map(row => ({ date: day, stock_id: row.code, close: row.code === code ? value : '100' })) };
    } else if (dataset) {
      doc = { status: 200, data: [] };
    } else if (src.pathname.includes('t187ap03')) {
      doc = selected.map(row => ({ 公司代號: row.code, 公司簡稱: row.name, 公司名稱: row.officialName, 產業別: row.industry }));
    } else {
      doc = { stat: 'OK', date: '20261120', tables: [{
        fields: stockMarket === 'TWSE' ? ['證券代號', '收盤價'] : ['代號', '收盤'],
        data: selected.filter(row => row.code !== code || officialClose !== null)
          .map(row => [row.code, row.code === code ? officialClose : '100']),
      }] };
    }
    documents.set(url, JSON.stringify(doc));
  }
  const url = market === 'TWSE' ? twseUrl : tpexUrl;
  if (table !== null) documents.set(url, table);
  const fetchImpl = async (request, options) => {
    requests.push(request);
    if (tableUrls.includes(request)) {
      assert.equal(options?.headers?.Authorization, undefined, 'official table gets no provider credential');
      if (!documents.has(request)) return new Response('', { status: 503 });
    }
    assert.ok(documents.has(request), 'unexpected TEST URL ' + request);
    return new Response(documents.get(request));
  };
  const args = { tradeDate, calendar, representativeCodes, baseline, root, fetchImpl, token: 'TEST_ONLY_JC95' };
  const run = (options = {}) => withAttempt({ root }, '11000000-0000-4000-8000-000000000004', false,
    () => ingestMarket({ ...args, ...options }));
  return { root, code, url, args, run, requests, documents, validation: {
    expectedTradeDate: tradeDate, calendar, representativeCodes, baseline, evidenceRoot: root,
  } };
}

function priceStop(error, code) {
  assert.equal(error.code, 'G-DATA-05');
  const detail = stopDetail(error, { step: 'S4' });
  assert.equal(detail.code, 'D05_PRICE_EXCEPTION_UNAUTHENTICATED');
  assert.equal(detail.subcase, 'price limit exception lacks authenticated admission opening');
  assert.equal(detail.message, 'G-DATA-05: price limit exception lacks authenticated admission opening');
  assert.deepEqual(detail.affectedStockCodes, [code]);
  return true;
}

function evidenceStop(error, code, subcase) {
  const detail = stopDetail(error, { step: 'S4' });
  assert.equal(detail.gate, 'G-DATA-05');
  assert.equal(detail.code, code);
  assert.equal(detail.subcase, subcase);
  assert.deepEqual(detail.affectedStockCodes, ['4562']);
  return true;
}

const receiptStop = error => evidenceStop(error, 'D05_EX_RIGHTS_RECEIPT_INVALID', 'ex-rights price proof receipt unavailable or invalid');
const duplicateStop = error => evidenceStop(error, 'D05_EX_RIGHTS_PROOF_DUPLICATE', 'duplicate ex-rights price proof');

function verifyReceipt(f, snapshot, sourceBytes) {
  const event = snapshot.events.find(row => row.kind === 'price-exception' && row.code === f.code);
  assert.ok(event);
  assert.equal(event.url, f.url);
  assert.equal(event.rawSha256, sha256(sourceBytes));
  assert.equal(event.sourceBytes, sourceBytes);
  assert.ok(event.record.officialRow.includes(f.code));
  const ledger = readOfficialAdmission({ root: f.root, contextRef: snapshot.officialContext.contextRef });
  assert.deepEqual(ledger.admissionPreimage.resolvedEvents.find(row => row.kind === 'price-exception'), event);
  const source = ledger.sources.find(row => row.url === f.url);
  assert.equal(readStoredReceiptBytes({ root: f.root, ...source }), sourceBytes);
  assert.equal(validateMarket(snapshot, f.validation).status, 'PASS');
  return event;
}

test('JC-95 4562 at the official TWSE lower limit passes S4 and reopens its receipt', async t => {
  assert.equal(nativeClose(priorDate), '25.65');
  assert.equal(nativeClose(tradeDate), '22.80');
  const f = await setup(t);
  const officialInputs = await admitOfficialMarket(f.args);
  assert.deepEqual(f.requests.filter(url => tableUrls.includes(url)), []);
  const { snapshot } = await f.run({ officialInputs });
  assert.deepEqual(f.requests.filter(url => tableUrls.includes(url)), [twseUrl]);
  assert.equal(snapshot.stocks.find(row => row.code === f.code).dailyChangePct, -11.11111111);
  assert.deepEqual(verifyReceipt(f, snapshot, twseBytes).record.officialRow.slice(3, 9),
    ['25.65', '25.30', '0.343777', '權', '28.20', '22.80']);
  t.diagnostic('4562 prior=25.65 close=22.80 dailyChangePct=-11.11111111 limit=22.80–28.20; CAS receipt replay=PASS');
  assert.equal(officialInputs.resolvedEvents.length, 0, 'S4 should not mutate the original S3 selection');

  const altered = structuredClone(snapshot);
  altered.events.find(row => row.kind === 'price-exception').record.officialRow[8] = '0.01';
  assert.throws(() => validateMarket(altered, f.validation), error => priceStop(error, f.code));
  const stripped = structuredClone(snapshot);
  stripped.events = [];
  assert.throws(() => validateMarket(stripped, f.validation), error => priceStop(error, f.code));
});

for (const [name, options] of [
  ['4562 trades below the official lower limit', { close: '22.79' }],
  ['the official table has no such stock', { table: JSON.stringify({ ...JSON.parse(twseBytes), data: JSON.parse(twseBytes).data.slice(0, -1) }) }],
  ['the exchange returns HTTP 503', { table: null }],
  ['the only matching stock is from another date', { table: twseBytes.replace('"115年11月20日","4562"', '"115年11月19日","4562"') }],
  ['the exchange table has a duplicate row for that date and stock', { table: (() => {
    const doc = JSON.parse(twseBytes); doc.data.push(doc.data.at(-1)); return JSON.stringify(doc);
  })() }],
  ['the returned document uses the other market format', { table: tpexBytes }],
]) {
  test('JC-95 G-DATA-05 with stock and subcase when ' + name, async t => {
    const f = await setup(t, options);
    await assert.rejects(f.run(), error => {
      const passed = priceStop(error, f.code);
      if (options.close) t.diagnostic(JSON.stringify(stopDetail(error, { step: 'S4' })));
      return passed;
    });
    assert.deepEqual(f.requests.filter(url => tableUrls.includes(url)), [twseUrl]);
  });
}

function tpexWithStock() {
  const doc = JSON.parse(tpexBytes);
  const table = doc.tables[0];
  const row = [...table.data[0]];
  row[1] = '8399'; row[2] = 'TEST / SYNTHETIC';
  table.data.push(row); table.totalCount++;
  return doc;
}

test('JC-95 TPEx uses exDailyQ and accepts a close at the upper endpoint (TEST/SYNTHETIC row)', async t => {
  const sourceBytes = JSON.stringify(tpexWithStock());
  const f = await setup(t, { market: 'TPEx', prior: '28.50', close: '31.69', table: sourceBytes });
  const { snapshot } = await f.run();
  assert.deepEqual(f.requests.filter(url => tableUrls.includes(url)), [tpexUrl]);
  assert.equal(verifyReceipt(f, snapshot, sourceBytes).record.market, 'TPEx');
});

test('JC-95 a partial TPEx table cannot establish that the matching row is unique', async t => {
  const doc = tpexWithStock();
  doc.tables[0].totalCount++;
  const f = await setup(t, { market: 'TPEx', prior: '28.50', close: '31.69', table: JSON.stringify(doc) });
  await assert.rejects(f.run(), error => priceStop(error, f.code));
});

for (const [name, options, reasons] of [
  ['exactly 10 percent', { prior: '25.00', close: '22.50' }, []],
  ['missing prior close', { prior: null }, ['no_actual_start_close']],
  ['missing current close', { close: null }, ['no_actual_end_close']],
]) {
  test('JC-95 no table request for ' + name, async t => {
    const f = await setup(t, options);
    const { snapshot } = await f.run();
    assert.deepEqual(f.requests.filter(url => tableUrls.includes(url)), []);
    assert.deepEqual(snapshot.stocks.find(row => row.code === f.code).dailyChangeReasons, reasons);
    assert.deepEqual(snapshot.events, []);
  });
}

const fetchedAt = '2026-11-20T12:00:00Z';
async function fixedReplay(f) {
  for (const url of plan.urls) await storeRaw(f.documents.get(url), { root: f.root, url, fetchedAt });
  const replay = await prepareCacheReplay({ root: f.root, urls: plan.urls, token: f.args.token });
  assert.equal(replay.complete, true);
  return replay;
}

test('JC-95 cache-only replay opens the extra receipt only when it exists in CAS', async t => {
  const f = await setup(t);
  const replay = await fixedReplay(f);
  const args = { ...f.args, fetchImpl: replay.fetch, officialFetchImpl: f.args.fetchImpl };
  await assert.rejects(ingestMarket(args), error => priceStop(error, f.code));

  await storeRaw(twseBytes, { root: f.root, url: twseUrl, fetchedAt });
  const { snapshot } = await ingestMarket(args);
  verifyReceipt(f, snapshot, twseBytes);
  assert.deepEqual(f.requests, []);
});

// Match the controller: take the run lock, then write the mode into a new start receipt.
async function withAttempt(f, id, historicalReplay, run) {
  return withRunLock(f.root, async () => {
    const directory = join(f.root, 'runs/attempts');
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, id + '-start.json'), JSON.stringify({
      schema: 'imap.attempt/v1', attemptId: id, startedAt: fetchedAt, state: 'started',
      evaluationDate: tradeDate, runDate: tradeDate, scheduled: false, historicalReplay,
    }), { flag: 'wx' });
    return run();
  });
}

test('JC-95 identified normal retry needs explicit official transport, historical replay stays offline', async t => {
  const requests = [];
  const f = await setup(t);
  const officialFetchImpl = async (url, options) => {
    assert.equal(url, twseUrl);
    assert.equal(options.headers.Authorization, undefined);
    requests.push(url);
    return new Response(twseBytes);
  };
  const replay = await fixedReplay(f);
  const historical = '11000000-0000-4000-8000-000000000001';
  const ordinary = '11000000-0000-4000-8000-000000000002';
  await assert.rejects(withAttempt(f, historical, true, () => ingestMarket({ ...f.args, officialFetchImpl, fetchImpl: async url => {
    if (url === twseUrl) {
      requests.push(url);
      return new Response(twseBytes);
    }
    return replay.fetch(url);
  } })), error => priceStop(error, f.code));
  assert.deepEqual(requests, []);
  const { snapshot } = await withAttempt(f, ordinary, false, () => ingestMarket({ ...f.args, fetchImpl: replay.fetch, officialFetchImpl }));
  verifyReceipt(f, snapshot, twseBytes);
  assert.deepEqual(requests, [twseUrl]);
  assert.deepEqual(f.requests, []);
  assert.equal(replay.stats().actualCalls, 0);
});

test('JC-95 a cache-only controller with no official transport never calls global fetch', async t => {
  const f = await setup(t);
  const replay = await fixedReplay(f);
  await assert.rejects(withAttempt(f, '11000000-0000-4000-8000-000000000003', false,
    () => ingestMarket({ ...f.args, fetchImpl: replay.fetch })), error => priceStop(error, f.code));
});

test('JC-95 unknown run mode never calls either supplied transport for an ex-rights table', async t => {
  const f = await setup(t);
  await assert.rejects(ingestMarket({ ...f.args, officialFetchImpl: f.args.fetchImpl }), error => priceStop(error, f.code));
  assert.deepEqual(f.requests.filter(url => tableUrls.includes(url)), []);
});

test('JC-95 validator identifies the stock when its ex-rights CAS receipt is missing', async t => {
  const f = await setup(t);
  const { snapshot } = await f.run();
  const proof = verifyReceipt(f, snapshot, twseBytes);
  await rm(join(f.root, 'raw', proof.rawSha256 + '.json.gz'));
  assert.throws(() => validateMarket(snapshot, f.validation), receiptStop);
  await rm(join(f.root, 'official-admissions', snapshot.officialContext.contextRef + '.json'));
  assert.throws(() => validateMarket(snapshot, f.validation), receiptStop);
});

test('JC-95 rejects duplicate ex-rights proofs in the snapshot or admission opening', async t => {
  const f = await setup(t);
  const { snapshot } = await f.run();
  const proof = verifyReceipt(f, snapshot, twseBytes);
  const duplicate = structuredClone(snapshot);
  duplicate.events.push(proof);
  assert.throws(() => validateMarket(duplicate, f.validation), duplicateStop);

  const ledger = readOfficialAdmission({ root: f.root, contextRef: snapshot.officialContext.contextRef });
  ledger.admissionPreimage.resolvedEvents.push(proof);
  const contextRef = await recordOfficialAdmission({ root: f.root, context: ledger.context, sources: ledger.sources,
    admissionPreimage: ledger.admissionPreimage, admissionSha256: sha256(canonicalJson(ledger.admissionPreimage)) });
  snapshot.officialContext.contextRef = snapshot.source.officialAdmission = contextRef;
  assert.throws(() => validateMarket(snapshot, f.validation), duplicateStop);
});

test('JC-95 corrupt optional replay bytes stop with the ex-rights receipt diagnostic', async t => {
  const f = await setup(t);
  const replay = await fixedReplay(f);
  const hash = await storeRaw(twseBytes, { root: f.root, url: twseUrl, fetchedAt });
  await writeFile(join(f.root, 'raw', hash + '.json.gz'), 'TEST corrupt ex-rights CAS');
  await assert.rejects(ingestMarket({ ...f.args, fetchImpl: replay.fetch }), receiptStop);
});
