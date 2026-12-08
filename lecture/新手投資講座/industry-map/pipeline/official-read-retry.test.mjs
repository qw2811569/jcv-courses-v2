// TEST/SYNTHETIC transport only. No credentials, live sources or quota calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { GateError, sha256 } from '../lib/core-data.mjs';
import { defaultCalendar } from './calendar.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { earlyFetch, ingestEarlyMarket, officialCloseUrls } from './early-market.mjs';
import { admitOfficialMarket } from './market-ingest.mjs';
import { ingestFilings } from './filings.mjs';
import { fetchJson } from './raw-store.mjs';
import { stopDetail } from './stop-detail.mjs';
import { stopDetailLabel } from '../../../../scripts/imap/monitor-health.mjs';

const date = '2026-11-18'; const calendar = defaultCalendar();
const judgment = JSON.parse(readFileSync(new URL('../research/judgment/2026-10-09-c.json', import.meta.url)));
const codes = criticalCodes(judgment); const urls = officialCloseUrls(date);
const profiles = { TWSE: 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L', TPEx: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O' };
function documents() {
  const stocks = [...codes, ...Array.from({ length: 20 }, (_, n) => String(9000 + n))]; const result = new Map();
  for (const market of ['TWSE', 'TPEx']) {
    const selected = stocks.filter(code => (code === '3491' ? 'TPEx' : 'TWSE') === market);
    result.set(urls[market], { provenance: 'TEST/SYNTHETIC', stat: 'OK', date: '20261118', tables: [{
      fields: market === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
      data: selected.map(code => market === 'TWSE' ? [code, 'TEST stock', '100', '', '0'] : [code, 'TEST stock', '100', '0']),
    }] });
    result.set(profiles[market], selected.map(code => ({ 公司代號: code, 公司簡稱: 'TEST stock', 公司名稱: 'TEST stock', 產業別: '01' })));
  }
  return result;
}
async function temp(t) {
  const root = await mkdtemp(join(tmpdir(), 'TEST-SYNTHETIC-jc83-retry-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.mock.method(globalThis, 'fetch', () => assert.fail('real HTTP forbidden')); return root;
}
const bodyFailure = () => ({ ok: true, arrayBuffer: async () => { throw Error('TEST/SYNTHETIC unreadable body'); } });
const input = (root, fetchImpl) => ({ tradeDate: date, calendar, root, representativeCodes: codes, fetchImpl });

for (const kind of ['network', 'body', 'mixed']) test(`TEST/SYNTHETIC full admission recovers ${kind} failures with at most three GETs`, async t => {
  const root = await temp(t); const docs = documents(); const calls = []; let failures = 0;
  const advance = fakeTimeouts(t);
  const fetchImpl = async (url, options) => {
    calls.push(url); assert.ok(docs.has(url)); assert.equal(options.headers.Authorization, undefined);
    if (url === urls.TWSE && failures++ < 2) {
      if (kind === 'network' || (kind === 'mixed' && failures === 1)) throw Error('TEST/SYNTHETIC offline');
      return bodyFailure();
    }
    return Response.json(docs.get(url));
  };
  const pending = admitOfficialMarket(input(root, fetchImpl));
  await advanceRetryWaits(advance);
  const admitted = await pending;
  assert.equal(calls.filter(url => url === urls.TWSE).length, 3);
  assert.equal(calls.length, 6); assert.equal(admitted.sourceReceipts.length, 4);
  assert.equal(admitted.official.TWSE.get('2344'), '100');
  assert.equal((await readdir(join(root, 'raw'))).length, 4, 'failed transport bytes never enter CAS');
});

test('TEST/SYNTHETIC nested early wrappers and full admission share a single three-attempt budget', async t => {
  const root = await temp(t); let calls = 0;
  const advance = fakeTimeouts(t);
  const fetchImpl = earlyFetch(async () => { calls++; return bodyFailure(); });
  assert.equal(earlyFetch(fetchImpl), fetchImpl);
  const rejected = assert.rejects(admitOfficialMarket(input(root, earlyFetch(fetchImpl))), error => {
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(error.code, 'G-CAL-01'); assert.equal(detail.code, 'SOURCE_RESPONSE_BODY_UNAVAILABLE');
    assert.equal(detail.category, 'official-source-read-failure');
    assert.deepEqual(detail.sourceRead, { attempts: 3, maxAttempts: 3, lastFailure: 'body' });
    assert.deepEqual(detail.affectedStockCodes, []);
    assert.match(stopDetailLabel(detail), /官方來源讀取失敗/);
    t.diagnostic(JSON.stringify(detail)); return true;
  });
  await advanceRetryWaits(advance);
  await rejected;
  assert.equal(calls, 3); await assert.rejects(readdir(join(root, 'raw')), { code: 'ENOENT' });
});

test('TEST/SYNTHETIC early retry exhaustion retains early gate and read-failure cause', async t => {
  const root = await temp(t); let calls = 0;
  const advance = fakeTimeouts(t);
  const rejected = assert.rejects(ingestEarlyMarket({ tradeDate: date, calendar, judgment, root, fetchImpl: async () => { calls++; return bodyFailure(); } }), error => {
    const detail = stopDetail(error, { step: 'S4' });
    assert.equal(error.code, 'IMAP_EARLY_NOT_AVAILABLE_EMPTY'); assert.equal(detail.code, 'SOURCE_RESPONSE_BODY_UNAVAILABLE');
    assert.equal(detail.sourceRead.attempts, 3); return true;
  });
  await advanceRetryWaits(advance);
  await rejected;
  assert.equal(calls, 3);
});

test('TEST/SYNTHETIC the unchanged filings caller receives the same official read retry', async t => {
  const root = await temp(t); let calls = 0;
  const advance = fakeTimeouts(t);
  const rejected = assert.rejects(ingestFilings({ judgment, observedOn: date, root,
    fetchImpl: earlyFetch(async () => { calls++; return bodyFailure(); }) }), error => {
    assert.equal(stopDetail(error).category, 'official-source-read-failure'); return true;
  });
  await advanceRetryWaits(advance);
  await rejected;
  assert.equal(calls, 3);
});

for (const [name, response] of [
  ['HTTP error', () => new Response('TEST/SYNTHETIC HTTP', { status: 503 })],
  ['empty bytes', () => new Response('')],
  ['invalid JSON', () => new Response('<html>TEST/SYNTHETIC invalid</html>')],
  ['unknown status', () => Response.json({ ...documents().get(urls.TWSE), stat: 'TEST/SYNTHETIC unknown' })],
  ['missing table', () => Response.json({ ...documents().get(urls.TWSE), tables: [] })],
]) test(`TEST/SYNTHETIC ${name} is a content failure and is not retried`, async t => {
  const root = await temp(t); let calls = 0;
  await assert.rejects(admitOfficialMarket(input(root, async () => { calls++; return response(); })), { code: 'G-CAL-01' });
  assert.equal(calls, 1);
});

test('TEST/SYNTHETIC a body error followed by invalid JSON stops on attempt two', async t => {
  const root = await temp(t); let calls = 0;
  const advance = fakeTimeouts(t);
  const rejected = assert.rejects(admitOfficialMarket(input(root, async () => ++calls === 1 ? bodyFailure() : new Response('TEST invalid JSON'))), error => {
    assert.equal(stopDetail(error).code, 'CAL_ENDPOINT_NON_JSON'); return true;
  });
  await advanceRetryWaits(advance);
  await rejected;
  assert.equal(calls, 2);
});

test('TEST/SYNTHETIC cancellation and trusted semantic gate failures never start another attempt', async t => {
  const root = await temp(t); const controller = new AbortController(); let calls = 0;
  const wrapped = earlyFetch(async () => { calls++; controller.abort(); throw Error('TEST cancelled'); });
  await assert.rejects(wrapped(urls.TWSE, { signal: controller.signal }), { code: 'G-CAL-01' }); assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(admitOfficialMarket(input(root, async () => { calls++; throw new GateError('G-DATA-03', 'duplicate official code'); })), { code: 'G-DATA-03' });
  assert.equal(calls, 1);
});

test('TEST/SYNTHETIC retry exhaustion omits reflected error text and nonofficial sources remain forbidden', async t => {
  const root = await temp(t); const canary = 'TEST-private-canary'; let calls = 0;
  const advance = fakeTimeouts(t);
  const wrapped = earlyFetch(async () => { calls++; throw Error('https://example.invalid/?token=' + canary); });
  const rejected = assert.rejects(admitOfficialMarket(input(root, wrapped)), error => {
    const detail = stopDetail(error); assert.ok(!JSON.stringify(detail).includes(canary)); assert.equal(detail.sourceRead.lastFailure, 'network'); return true;
  });
  await advanceRetryWaits(advance);
  await rejected;
  assert.equal(calls, 3);
  await assert.rejects(wrapped('https://api.finmindtrade.com/api/v4/data'), { code: 'IMAP_EARLY_NETWORK_FORBIDDEN' });
  assert.equal(calls, 3);
});

test('TEST/SYNTHETIC buffering preserves exact bytes and response status/headers without another request', async t => {
  await temp(t); let calls = 0; const bytes = new Uint8Array([0, 255, 10, 32]);
  const response = await earlyFetch(async () => { calls++; return new Response(bytes, { status: 206, headers: { 'X-Test': 'SYNTHETIC' } }); })(urls.TWSE);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  assert.equal(response.status, 206); assert.equal(response.headers.get('X-Test'), 'SYNTHETIC'); assert.equal(calls, 1);
});

test('TEST/SYNTHETIC a non-GET request is never replayed', async t => {
  await temp(t); let calls = 0;
  await assert.rejects(earlyFetch(async () => { calls++; throw Error('TEST/SYNTHETIC write failed'); })(urls.TWSE, { method: 'POST' }));
  assert.equal(calls, 1);
});

function fakeTimeouts(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(AbortSignal, 'timeout', ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('TEST deadline expired', 'TimeoutError')), ms);
    return controller.signal;
  });
  return async ms => {
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
  };
}

async function advanceRetryWaits(advance) {
  await advance(0);
  await advance(1_000);
  await advance(3_000);
}

function stalledBody(signal) {
  return {
    ok: true,
    arrayBuffer: () => new Promise((_, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  };
}

for (const [bodyDelay, stopCode] of [
  [10_000, 'CAL_ENDPOINT_EMPTY_OR_ERROR'],
  [40_000, 'SOURCE_RESPONSE_BODY_UNAVAILABLE'],
]) test(`TEST/SYNTHETIC a streamed 503 due at ${bodyDelay}ms retains ${stopCode}`, async t => {
  const root = await temp(t);
  const advance = fakeTimeouts(t);
  let calls = 0;
  let cancelReason;
  const fetchImpl = earlyFetch(async () => {
    calls++;
    let timer;
    const body = new ReadableStream({
      start(controller) {
        timer = setTimeout(() => {
          controller.enqueue(new TextEncoder().encode('TEST unavailable'));
          controller.close();
        }, bodyDelay);
      },
      cancel(reason) {
        clearTimeout(timer);
        cancelReason = reason;
      },
    });
    return new Response(body, { status: 503 });
  });
  const outcome = fetchJson(urls.TPEx, { root, fetchImpl }).then(
    () => assert.fail('a 503 cannot be admitted'),
    error => stopDetail(error, { step: 'S3' }).code,
  );
  await advance(0);
  await advance(Math.min(bodyDelay, 35_000));
  await advance(Math.max(bodyDelay - 35_000, 0));
  assert.equal(await outcome, stopCode);
  assert.equal(calls, 1);
  assert.equal(cancelReason?.name, bodyDelay > 35_000 ? 'TimeoutError' : undefined);
  await assert.rejects(readdir(join(root, 'raw')), { code: 'ENOENT' });
});

test('TEST/SYNTHETIC an already-locked 503 stream is still a body-read failure', async t => {
  const root = await temp(t);
  const response = new Response('TEST unavailable', { status: 503 });
  const reader = response.body.getReader();
  t.after(() => reader.releaseLock());
  await assert.rejects(fetchJson(urls.TPEx, { root, fetchImpl: earlyFetch(async () => response) }), error => {
    assert.equal(stopDetail(error, { step: 'S3' }).code, 'SOURCE_RESPONSE_BODY_UNAVAILABLE');
    return true;
  });
});

for (const status of [503, 200]) test(`TEST/SYNTHETIC fetchJson classifies ${status} headers arriving at 40 seconds`, async t => {
  const root = await temp(t);
  const advance = fakeTimeouts(t);
  let calls = 0;
  let attemptSignal;
  const fetchImpl = earlyFetch(async (_, { signal }) => {
    calls++;
    attemptSignal = signal;
    await new Promise(resolve => setTimeout(resolve, 40_000));
    return Response.json({ source: 'TEST/SYNTHETIC' }, { status });
  });
  const outcome = fetchJson(urls.TPEx, { root, fetchImpl }).then(result => ({ result }), error => ({ error }));
  await advance(0);
  await advance(35_000);
  assert.equal(attemptSignal.aborted, false);
  await advance(5_000);
  const { result, error } = await outcome;
  assert.equal(calls, 1);
  if (status === 503) {
    assert.equal(error?.code, 'G-CAL-01');
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(detail.code, 'SOURCE_ENDPOINT_UNAVAILABLE');
    assert.deepEqual(detail.sourceRead, { attempts: 1, maxAttempts: 3, lastFailure: 'network' });
    assert.equal(attemptSignal.reason.name, 'TimeoutError');
    await assert.rejects(readdir(join(root, 'raw')), { code: 'ENOENT' });
  } else {
    if (error) throw error;
    assert.deepEqual(result.data, { source: 'TEST/SYNTHETIC' });
  }
});

test('TEST/SYNTHETIC a stalled official body times out and retries with a fresh deadline', async t => {
  const advance = fakeTimeouts(t);
  const signals = [];
  const bytes = new Uint8Array([0, 255, 10, 32]);
  const pending = earlyFetch(async (_, { signal } = {}) => {
    signals.push(signal);
    if (signals.length === 1) {
      await new Promise(resolve => setTimeout(resolve, 40_000));
      return { ok: true, arrayBuffer: () => new Promise(() => {}) };
    }
    return new Response(bytes);
  })(urls.TPEx);
  await advance(0);
  await advance(40_000);
  await advance(4_999);
  assert.equal(signals.length, 1);
  assert.equal(signals[0]?.aborted, false);
  await advance(1);
  assert.equal(signals[0].reason.name, 'TimeoutError');
  await advance(999);
  assert.equal(signals.length, 1);
  await advance(1);
  assert.equal(signals.length, 2);
  assert.notEqual(signals[0], signals[1]);
  assert.equal(signals[1].aborted, false);
  assert.deepEqual(new Uint8Array(await (await pending).arrayBuffer()), bytes);
});

test('TEST/SYNTHETIC a non-OK response is returned unread and still receives caller cancellation', async t => {
  await temp(t);
  const controller = new AbortController();
  let cancelReason;
  const unavailable = new Response(new ReadableStream({ cancel(reason) { cancelReason = reason; } }),
    { status: 503, statusText: 'TEST unavailable', headers: { 'X-Test': 'SYNTHETIC' } });
  let calls = 0;
  const response = await earlyFetch(async () => {
    calls++;
    return unavailable;
  })(urls.TPEx, { signal: controller.signal });
  assert.equal(response.status, 503);
  assert.equal(response.statusText, unavailable.statusText);
  assert.equal(response.headers.get('X-Test'), 'SYNTHETIC');
  assert.equal(response.bodyUsed, false);
  assert.equal(calls, 1);
  const rejected = assert.rejects(response.arrayBuffer(), { name: 'AbortError' });
  controller.abort();
  await rejected;
  assert.equal(cancelReason, controller.signal.reason);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
});

test('TEST/SYNTHETIC completed HTTP error streams release a shared caller signal', async t => {
  const advance = fakeTimeouts(t);
  const { signal } = new AbortController();
  const attemptSignals = [];
  const fetchImpl = earlyFetch(async (_, options) => {
    attemptSignals.push(options.signal);
    return new Response('TEST unavailable', { status: 503 });
  });
  for (let i = 0; i < 11; i++) {
    const response = await fetchImpl(urls.TPEx, { signal });
    assert.equal(await response.text(), 'TEST unavailable');
    await advance(0);
    assert.equal(getEventListeners(signal, 'abort').length, 0);
  }
  await advance(45_000);
  assert.equal(attemptSignals.length, 11);
  assert.ok(attemptSignals.every(attempt => !attempt.aborted));
});

for (const status of ['success', 'gate failure']) test(`TEST/SYNTHETIC an immediate ${status} clears its attempt timer`, async t => {
  const advance = fakeTimeouts(t);
  let attemptSignal;
  const pending = earlyFetch(async (_, { signal }) => {
    attemptSignal = signal;
    if (status === 'gate failure') throw new GateError('G-DATA-03', 'TEST trusted gate');
    return new Response('TEST success');
  })(urls.TPEx);
  if (status === 'success') assert.equal(await (await pending).text(), 'TEST success');
  else await assert.rejects(pending, { code: 'G-DATA-03' });
  await advance(45_000);
  assert.equal(attemptSignal.aborted, false);
});

test('TEST/SYNTHETIC an already-expired caller timeout does not prevent attempt two', async t => {
  const advance = fakeTimeouts(t);
  const signal = AbortSignal.timeout(35_000);
  await advance(35_000);
  assert.equal(signal.reason.name, 'TimeoutError');
  let calls = 0;
  const pending = earlyFetch(async (_, options) => {
    calls++;
    if (calls === 1) return bodyFailure();
    options.signal.throwIfAborted();
    return new Response('TEST recovered');
  })(urls.TPEx, { signal });
  pending.catch(() => {});
  await advance(0);
  await advance(1_000);
  assert.equal(calls, 2);
  assert.equal(await (await pending).text(), 'TEST recovered');
});

for (const cancelDuring of ['body', 'retry wait']) test(`TEST/SYNTHETIC caller cancellation during ${cancelDuring} stops official retries`, async t => {
  const advance = fakeTimeouts(t);
  const controller = new AbortController();
  let calls = 0;
  let attemptSignal;
  const pending = earlyFetch(async (_, { signal }) => {
    calls++;
    attemptSignal = signal;
    return cancelDuring === 'body' ? stalledBody(signal) : bodyFailure();
  })(urls.TPEx, { signal: controller.signal });
  const rejected = assert.rejects(pending, error => {
    assert.equal(error.message, 'G-CAL-01: official source read failed');
    assert.deepEqual(error.officialSourceRead, { attempts: 1, maxAttempts: 3, lastFailure: 'body' });
    return true;
  });
  await advance(0);
  const reason = new Error('TEST caller cancelled');
  controller.abort(reason);
  await advance(0);
  if (cancelDuring === 'body') assert.equal(attemptSignal.reason, reason);
  assert.equal(calls, 1);
  await rejected;
});

test('TEST/SYNTHETIC three stalled bodies retain the S3 body-unavailable stop', async t => {
  const advance = fakeTimeouts(t);
  const signals = [];
  const pending = earlyFetch(async (_, { signal } = {}) => {
    signals.push(signal);
    return stalledBody(signal);
  })(urls.TPEx);
  const rejected = assert.rejects(pending, error => {
    assert.equal(error.message, 'G-CAL-01: official source read failed');
    assert.equal(error.cause.message, 'G-CAL-01: response body unavailable');
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(detail.code, 'SOURCE_RESPONSE_BODY_UNAVAILABLE');
    assert.deepEqual(detail.sourceRead, { attempts: 3, maxAttempts: 3, lastFailure: 'body' });
    return true;
  });
  await advance(0);
  await advance(45_000);
  await advance(1_000);
  await advance(45_000);
  await advance(2_999);
  assert.equal(signals.length, 2);
  await advance(1);
  assert.equal(signals.length, 3);
  await advance(45_000);
  await rejected;
});

test('TEST/SYNTHETIC fetchJson stores exact raw bytes after its 35-second signal expires', async t => {
  const root = await temp(t);
  const advance = fakeTimeouts(t);
  let callerSignal;
  let firstSignal;
  let calls = 0;
  const bytes = Buffer.from('{ "source": "TEST/SYNTHETIC", "value": 42 }\n');
  const fetchImpl = earlyFetch(async (_, { signal }) => {
    calls++;
    if (calls === 1) {
      firstSignal = signal;
      return stalledBody(signal);
    }
    assert.equal(callerSignal.reason.name, 'TimeoutError');
    signal.throwIfAborted();
    return new Response(bytes);
  });
  const pending = fetchJson(urls.TPEx, { root, fetchImpl: (url, options) => {
    callerSignal = options.signal;
    return fetchImpl(url, options);
  } });
  pending.catch(() => {});
  await advance(0);
  await advance(35_000);
  assert.equal(callerSignal.reason.name, 'TimeoutError');
  assert.equal(firstSignal.aborted, false);
  await advance(10_000);
  await advance(1_000);
  assert.equal(calls, 2);
  const result = await pending;
  assert.equal(result.sourceBytes, bytes.toString());
  assert.deepEqual(result.data, { source: 'TEST/SYNTHETIC', value: 42 });
  assert.equal(result.rawSha256, sha256(bytes));
  assert.deepEqual(gunzipSync(await readFile(join(root, 'raw', result.rawSha256 + '.json.gz'))), bytes);
  assert.deepEqual(await readdir(join(root, 'raw')), [result.rawSha256 + '.json.gz']);
});
