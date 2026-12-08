import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync, gzipSync } from 'node:zlib';
import { storeRaw, fetchJson } from './raw-store.mjs';
import { ingestMarket, FINMIND_URL, marketRequestPlan } from './market-ingest.mjs';
import { ingestFilings, filingsFromResponses, FILINGS_SOURCES } from './filings.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { offsetDate, weekdayLabel } from '../lib/core-data.mjs';
import { isTradeDate } from './calendar.mjs';

const response = data => new Response(JSON.stringify(data), { status: 200 });
async function withRoot(run) {
  const root = await mkdtemp(join(tmpdir(), 'imap-ingest-'));
  try { return await run(root); } finally { await rm(root, { recursive: true, force: true }); }
}
test('raw content addressing: fixed gzip mtime, repeat identity, corruption blocks overwrite', () => withRoot(async root => {
  const bytes = Buffer.from('{"data":[]}');
  const hash = await storeRaw(bytes, { root, url: 'https://example.test/fixture', fetchedAt: '2026-10-12T10:00:00Z' });
  const compressed = await readFile(join(root, 'raw', hash + '.json.gz'));
  assert.equal(compressed.readUInt32LE(4), 0); assert.deepEqual(gunzipSync(compressed), bytes);
  await storeRaw(bytes, { root, url: 'https://example.test/fixture', fetchedAt: '2026-10-12T10:00:00Z' });
  assert.deepEqual(await readFile(join(root, 'raw', hash + '.json.gz')), compressed);
  assert.equal((await readdir(join(root, 'indices'))).length, 1);
  const damaged = gzipSync(Buffer.from('{"corrupt":true}'));
  await writeFile(join(root, 'raw', hash + '.json.gz'), damaged);
  await assert.rejects(storeRaw(bytes, { root, url: 'https://example.test/fixture', fetchedAt: '2026-10-12T10:00:00Z' }), /raw CAS corruption/);
  assert.deepEqual(await readFile(join(root, 'raw', hash + '.json.gz')), damaged);
}));
test('raw cannot be stored inside the worktree', async () => {
  const root = new URL('../raw-test-must-not-exist', import.meta.url).pathname;
  await assert.rejects(storeRaw('{}', { root, url: 'imap:test', fetchedAt: '2026-10-12T10:00:00Z' }), /outside repository/);
});
test('SECRET_IN_RESPONSE blocks reflected credential before raw/index write, even HTTP error', () => withRoot(async root => {
  const canary = 'synthetic-test-secret-constant';
  let options;
  await assert.rejects(fetchJson('https://example.test/fixture', { root, token: canary, fetchImpl: async (url, init) => {
    options = init; assert.ok(!url.includes(canary)); return new Response(JSON.stringify({ echo: canary }), { status: 403 });
  } }), /SECRET_IN_RESPONSE/);
  assert.equal(options.headers.Authorization, 'Bearer ' + canary); assert.deepEqual(await readdir(root), []);
}));
test('SECRET_IN_RESPONSE also checks decoded JSON strings', () => withRoot(async root => {
  const canary = 'synthetic-reflected-secret';
  const body = '{"echo":"' + canary.replace('s', '\\u0073') + '"}';
  await assert.rejects(fetchJson('https://example.test/fixture', { root, token: canary, fetchImpl: async () => new Response(body) }), /SECRET_IN_RESPONSE/);
  assert.deepEqual(await readdir(root), []);
}));
for (const mode of ['timeout', 'http-error', 'empty', 'html']) test('G-CAL-01 network ' + mode + ' stays unknown', () => withRoot(async root => {
  const fetchImpl = async () => {
    if (mode === 'timeout') throw new Error('private endpoint error detail must not escape');
    if (mode === 'http-error') return new Response('{}', { status: 500 });
    return new Response(mode === 'html' ? '<html>login</html>' : '', { status: 200 });
  };
  await assert.rejects(fetchJson('https://example.test/fixture', { root, fetchImpl }), /G-CAL-01/);
  assert.deepEqual(await readdir(root), []);
}));
function marketFetch(input, mutation) {
  const sessions = []; let day = input.evaluationDate;
  while (sessions.length < 61) { if (isTradeDate(day, input.calendar)) sessions.unshift(day); day = offsetDate(day, -1); }
  return async (url, options) => {
    const u = new URL(url);
    if (u.origin === new URL(FINMIND_URL).origin) {
      assert.ok(options.headers.Authorization.startsWith('Bearer '));
      assert.ok(![...u.searchParams.keys()].some(key => /token/i.test(key)));
      const dataset = u.searchParams.get('dataset'); const date = u.searchParams.get('start_date'); const id = u.searchParams.get('data_id');
      if (dataset === 'TaiwanStockDelisting' || dataset === 'TaiwanStockSuspended') return response({ status: 200, data: [] });
      if (id) return response({ status: 200, data: sessions.map(day => ({ date: day, stock_id: id, ...(dataset === 'TaiwanStockTotalReturnIndex' ? { price: 100 } : { close: 100 }) })) });
      const rows = input.market.stocks.map(row => ({ stock_id: row.code, date, close: row.close }));
      if (mutation === 'year') rows[0].date = '2025-10-12';
      if (mutation === 'empty') return response({ status: 200, data: [] });
      return response({ status: 200, data: rows });
    }
    const market = u.hostname.includes('tpex') ? 'TPEx' : 'TWSE';
    const rows = input.market.stocks.filter(row => row.market === market);
    if (u.pathname.includes('t187ap03')) return response(rows.map(row => market === 'TWSE' ? { 公司代號: row.code, 公司簡稱: row.name, 產業別: '01' } : { SecuritiesCompanyCode: row.code, CompanyAbbreviation: row.name, SecuritiesIndustryCode: '01' }));
    const fields = market === 'TWSE' ? ['證券代號', '收盤價'] : ['代號', '收盤'];
    const data = rows.map(row => [row.code, mutation === 'mismatch' ? String(Number(row.close) + 1) : row.close]);
    return response({ date: input.evaluationDate.replaceAll('-', ''), stat: 'OK', tables: [{ fields, data: mutation === 'partial' && market === 'TPEx' ? [] : data }] });
  };
}
test('FinMind live adapter contract with synthetic endpoints: full windows, deterministic anchors, CAS', () => withRoot(async root => {
  const old = process.env.FINMIND_TOKEN; process.env.FINMIND_TOKEN = 'synthetic-test-only';
  try {
    const input = coreFixture(); const result = await ingestMarket({ tradeDate: input.evaluationDate, calendar: input.calendar,
      criticalCodes: criticalCodes(input.judgment), representativeCodes: input.judgment.directions.map(row => row.representative.code), root, fetchImpl: marketFetch(input) });
    assert.equal(result.snapshot.stocks.length, input.market.stocks.length);
    assert.equal(result.snapshot.anchors.checked.length, 41); assert.ok(result.snapshot.anchors.checked.every(row => row.match));
    assert.equal(result.snapshot.tradeDateLabel, weekdayLabel(input.evaluationDate));
    assert.equal(result.snapshot.stocks[0].windows['60'].totalReturnBasis, 'provider-adjusted');
    assert.ok((await readdir(join(root, 'raw'))).length > 0);
  } finally { if (old === undefined) delete process.env.FINMIND_TOKEN; else process.env.FINMIND_TOKEN = old; }
}));
for (const [mutation, gate] of [['year', 'G-DATA-01'], ['empty', 'G-CAL-01'], ['partial', 'G-CAL-01'], ['mismatch', 'G-DATA-04']]) test('ingest failure ' + mutation + ' returns no market snapshot', () => withRoot(async root => {
  const old = process.env.FINMIND_TOKEN; process.env.FINMIND_TOKEN = 'synthetic-test-only';
  try {
    const input = coreFixture();
    await assert.rejects(ingestMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, criticalCodes: criticalCodes(input.judgment), representativeCodes: input.judgment.directions.map(row => row.representative.code), root, fetchImpl: marketFetch(input, mutation) }), new RegExp(gate));
  } finally { if (old === undefined) delete process.env.FINMIND_TOKEN; else process.env.FINMIND_TOKEN = old; }
}));
function filingResponses(input) {
  return FILINGS_SOURCES.map(source => ({ ...source, rawSha256: 'a'.repeat(64), data: input.judgment.directions.filter(row =>
    source.url.includes('_fh') ? row.representative.code === '2883' : source.market === 'TPEx' ? ['6442', '3491'].includes(row.representative.code) : !['2883', '6442', '3491'].includes(row.representative.code))
    .map(row => source.market === 'TWSE' ? { 公司代號: row.representative.code, 年度: '115', 季別: '2', 出表日期: '1151012' }
      : { SecuritiesCompanyCode: row.representative.code, Year: '115', Season: '2', Date: '1151012' }) }));
}
test('official filings adapter supports ROC year, English TPEx keys and newer quarter', () => {
  const input = coreFixture(); const responses = filingResponses(input);
  const row = responses[0].data.find(row => row.公司代號 === '3231'); row.季別 = '3';
  const result = filingsFromResponses({ responses, judgment: input.judgment, observedOn: input.evaluationDate });
  assert.equal(result.snapshot.stocks.length, 20);
  assert.equal(result.snapshot.stocks.find(row => row.code === '3231').epsWindowStale, true);
  assert.equal(result.snapshot.stocks.find(row => row.code === '3491').periodEndLabel, '2026-06-30(Tue)');
});
for (const [name, mutate] of [
  ['empty market', r => { r[2].data = []; }],
  ['missing representative', r => { r[0].data = r[0].data.filter(row => row.公司代號 !== '3231'); }],
  ['invalid quarter', r => { r[0].data[0].季別 = '0'; }],
  ['future year', r => { r[0].data[0].年度 = '116'; }],
]) test('filings unknown ' + name + ' blocks whole snapshot', () => {
  const input = coreFixture(); const responses = filingResponses(input); mutate(responses);
  assert.throws(() => filingsFromResponses({ responses, judgment: input.judgment, observedOn: input.evaluationDate }));
});
test('missing canonical EPS periodEnd fails rather than defaulting to no new filing', () => {
  const input = coreFixture(); const responses = filingResponses(input); delete input.judgment.directions[0].valuation.eps.periodEnd;
  assert.throws(() => filingsFromResponses({ responses, judgment: input.judgment, observedOn: input.evaluationDate }), /EPS periodEnd unknown/);
});
test('filings endpoint failure rejects; it does not produce unchanged-quarter fallback', () => withRoot(async root => {
  const input = coreFixture(); await assert.rejects(ingestFilings({ judgment: input.judgment, observedOn: input.evaluationDate, root, fetchImpl: async () => { throw new Error('offline'); } }), /G-CAL-01/);
}));

test('runLive explicit historical replay publishes complete CAS with zero HTTP and no quota preflight', () => withRoot(async root => {
  const { runLive } = await import('./run-live.mjs');
  const input = coreFixture('2026-10-08'); const plan = [...marketRequestPlan(input.evaluationDate, input.calendar).urls, ...FILINGS_SOURCES.map(row => row.url)];
  const mock = marketFetch(input); const filings = filingResponses(input);
  for (const response of filings) for (const row of response.data) { if (row.出表日期) row.出表日期 = '1151008'; else row.Date = '1151008'; }
  for (const url of plan) {
    const filing = filings.find(row => row.url === url);
    const bytes = filing ? JSON.stringify(filing.data) : await (await mock(url, { headers: { Authorization: 'Bearer synthetic-only' } })).text();
    await storeRaw(bytes, { root, url, fetchedAt: '2026-10-09T00:00:00Z' });
  }
  const envFile = join(root, 'synthetic.env'); await writeFile(envFile, 'FINMIND_TOKEN=synthetic-only\n');
  const oldEnv = process.env.IMAP_FINMIND_ENV_FILE; const oldFetch = globalThis.fetch;
  process.env.IMAP_FINMIND_ENV_FILE = envFile;
  globalThis.fetch = async () => { assert.fail('complete CAS must never call HTTP, including quota'); };
  try {
    const result = await runLive({ historicalReplay: true, root, runDate: '2026-10-09', evaluationDate: '2026-10-08' });
    assert.equal(result.status, 'LOCAL_PUBLISHED'); assert.equal(result.cacheComplete, true); assert.equal(result.finmindCalls, 0); assert.equal(result.finmind.cacheHits, plan.length);
    await assert.rejects(readFile(join(root, 'state/finmind-calls.json')), { code: 'ENOENT' });
  } finally { globalThis.fetch = oldFetch; if (oldEnv === undefined) delete process.env.IMAP_FINMIND_ENV_FILE; else process.env.IMAP_FINMIND_ENV_FILE = oldEnv; }
}));
test('partial CAS re-fetches four official market URLs and admits the fresh universe (F1)', () => withRoot(async root => {
  const { runLive } = await import('./run-live.mjs'); const { USER_INFO_URL } = await import('./finmind-budget.mjs');
  const input = coreFixture('2026-10-08'); const plan = marketRequestPlan(input.evaluationDate, input.calendar).urls;
  const mock = marketFetch(input); const filings = filingResponses(input);
  for (const f of filings) for (const row of f.data) { if (row.出表日期) row.出表日期 = '1151008'; else row.Date = '1151008'; }
  const missing = plan.find(url => url.startsWith(FINMIND_URL));
  for (const url of plan.filter(url => url !== missing)) {
    const data = await (await mock(url, { headers: { Authorization: 'Bearer synthetic-only' } })).json();
    if (new URL(url).pathname.includes('t187ap03')) data.pop();
    await storeRaw(JSON.stringify(data), { root, url, fetchedAt: '2026-09-01T00:00:00Z' });
  }
  for (const f of filings) await storeRaw(JSON.stringify(f.data), { root, url: f.url, fetchedAt: '2026-09-01T00:00:00Z' });
  const envFile = join(root, 'synthetic.env'); await writeFile(envFile, 'FINMIND_TOKEN=synthetic-only\n');
  const oldEnv = process.env.IMAP_FINMIND_ENV_FILE; const oldFetch = globalThis.fetch; const requested = [];
  process.env.IMAP_FINMIND_ENV_FILE = envFile; globalThis.fetch = async () => { assert.fail('real network forbidden'); };
  try {
    const result = await runLive({ root, runDate:'2026-10-09', evaluationDate:'2026-10-08', now:new Date('2026-10-08T18:30:00+08:00'), fetchImpl: async (url, opts) => {
      requested.push(String(url));
      if (url === USER_INFO_URL) return response({ user_count:0,api_request_limit:6000 });
      const f=filings.find(f=>f.url===url);return f?response(f.data):mock(url,opts);
    } });
    assert.equal(result.status,'LOCAL_PUBLISHED'); assert.equal(result.cacheComplete,false);
    const official = plan.filter(url=>!url.startsWith(FINMIND_URL));assert.equal(official.length,4);
    for(const url of official)assert.equal(requested.filter(u=>u===url).length,1);
    const market=JSON.parse(await readFile(join(root,'runs/market.json')));
    assert.equal(market.universe.n,input.market.stocks.filter(r=>/^\d{4}$/.test(r.code)).length);
    assert.equal(result.finmindCalls,17);assert.equal(result.filingsFetches.length,3);
  } finally { globalThis.fetch=oldFetch;if(oldEnv===undefined)delete process.env.IMAP_FINMIND_ENV_FILE;else process.env.IMAP_FINMIND_ENV_FILE=oldEnv; }
}));

// v3.4 scheduling: complete CAS + synthetic credential, so a full run publishes with zero FinMind calls.
async function withFullRun(root, run) {
  const input = coreFixture('2026-10-08'); const plan = marketRequestPlan(input.evaluationDate, input.calendar).urls;
  const mock = marketFetch(input); const filings = filingResponses(input);
  for (const f of filings) for (const row of f.data) { if (row.出表日期) row.出表日期 = '1151008'; else row.Date = '1151008'; }
  for (const url of plan) await storeRaw(await (await mock(url, { headers: { Authorization: 'Bearer synthetic-only' } })).text(), { root, url, fetchedAt: '2026-10-09T00:00:00Z' });
  for (const f of filings) await storeRaw(JSON.stringify(f.data), { root, url: f.url, fetchedAt: '2026-10-09T00:00:00Z' });
  const envFile = join(root, 'synthetic.env'); await writeFile(envFile, 'FINMIND_TOKEN=synthetic-only\n');
  const oldEnv = process.env.IMAP_FINMIND_ENV_FILE; const oldFetch = globalThis.fetch;
  process.env.IMAP_FINMIND_ENV_FILE = envFile; globalThis.fetch = async () => { assert.fail('real network forbidden'); };
  const fetchImpl = async url => { const f = filings.find(f => f.url === url); if (f) return response(f.data); assert.fail('only filings may be fetched: ' + url); };
  const { runLive } = await import('./run-live.mjs');
  const options = time => ({ root, scheduled: true, runDate: '2026-10-09', evaluationDate: '2026-10-08', now: new Date('2026-10-08T' + time + ':00+08:00'), fetchImpl });
  try { return await run({ runLive, options }); }
  finally { globalThis.fetch = oldFetch; if (oldEnv === undefined) delete process.env.IMAP_FINMIND_ENV_FILE; else process.env.IMAP_FINMIND_ENV_FILE = oldEnv; }
}
// A separate process holds run.lock exactly like production-maintenance.mjs (watchdog, nonblock).
async function holdRunLock(root, ms) {
  const { spawn } = await import('node:child_process');
  const moduleUrl = new URL('./run-lock.mjs', import.meta.url).href;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `import { withRunLock } from ${JSON.stringify(moduleUrl)}; await withRunLock(process.argv[1], async () => { process.stdout.write('HELD'); await new Promise(r => setTimeout(r, Number(process.argv[2]))); });`, root, String(ms)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = new Promise(resolve => child.once('close', resolve));
  await new Promise((resolve, reject) => { child.stdout.once('data', b => String(b) === 'HELD' ? resolve() : reject(new Error('holder'))); child.once('close', () => reject(new Error('holder exited early'))); });
  return { exited };
}
test('scheduled publisher waits for a watchdog holding run.lock 2s, then publishes', () => withRoot(root => withFullRun(root, async ({ runLive, options }) => {
  const { exited: watchdogDone } = await holdRunLock(root, 2000); const started = Date.now();
  const result = await runLive({ ...options('18:30'), runLockWaitSeconds: 5 });
  assert.equal(result.status, 'LOCAL_PUBLISHED', JSON.stringify(result)); assert.equal(result.finmindCalls, 0);
  assert.ok(Date.now() - started >= 1500, 'publisher must actually have waited');
  assert.equal(await watchdogDone, 0);
  const attempts = await readdir(join(root, 'runs/attempts'));
  assert.deepEqual(attempts.map(n => n.replace(/^.*-(start|finish|busy)\.json$/, '$1')).sort(), ['finish', 'start']);
})));
test('scheduled publisher records busy only after the wait limit, without touching status', () => withRoot(root => withFullRun(root, async ({ runLive, options }) => {
  const { exited: watchdogDone } = await holdRunLock(root, 4000); const started = Date.now();
  const result = await runLive({ ...options('18:30'), runLockWaitSeconds: 1 });
  const waited = Date.now() - started;
  assert.equal(result.state, 'lock-busy-not-started'); assert.equal(result.reasonCode, 'IMAP_RUN_BUSY');
  assert.ok(waited >= 900 && waited < 3500, 'waited ' + waited + 'ms');
  const attempts = await readdir(join(root, 'runs/attempts')); assert.equal(attempts.length, 1); assert.match(attempts[0], /-busy\.json$/);
  await assert.rejects(readFile(join(root, 'site/status.json')), { code: 'ENOENT' });
  await watchdogDone;
})));
test('lock wait: scheduled defaults to 300s, env override, manual/preview/watchdog stay nonblock', async () => {
  const { runLockWaitSeconds } = await import('./run-live.mjs');
  assert.equal(runLockWaitSeconds({ scheduled: true, env: {} }), 300);
  assert.equal(runLockWaitSeconds({ scheduled: true, env: { IMAP_RUN_LOCK_WAIT_SECONDS: '45' } }), 45);
  assert.equal(runLockWaitSeconds({ scheduled: true, env: { IMAP_RUN_LOCK_WAIT_SECONDS: '0' } }), 0);
  assert.equal(runLockWaitSeconds({ scheduled: false, env: {} }), 0);
  assert.equal(runLockWaitSeconds({ scheduled: true, preview: true, env: {} }), 0);
  for (const bad of ['-1', '1.5', 'abc', '3601']) assert.throws(() => runLockWaitSeconds({ scheduled: true, env: { IMAP_RUN_LOCK_WAIT_SECONDS: bad } }), /IMAP_LOCK_UNAVAILABLE/);
  const { withRunLock } = await import('./run-lock.mjs'); const started = Date.now();
  await withRoot(root => withRunLock(root, () => assert.rejects(withRunLock(root, () => assert.fail('MUST_NOT_RUN')), /IMAP_RUN_BUSY/)));
  assert.ok(Date.now() - started < 2000, 'default (watchdog/rollback/monitor) must not wait');
});
for (const time of ['18:30', '20:00']) test('full release of D at ' + time + ' sets next deadline from D (holiday+weekend), watchdog stays normal', () => withRoot(root => withFullRun(root, async ({ runLive, options }) => {
  const { writeRunStatus, readStatus } = await import('./publish.mjs'); const { watchdog } = await import('./watchdog.mjs');
  await writeRunStatus(root, { status: 'normal', reasonCode: 'OK', success: true, nextExpectedAt: '2026-10-08T19:30:00+08:00' });
  const result = await runLive(options(time)); assert.equal(result.status, 'LOCAL_PUBLISHED', JSON.stringify(result));
  // 2026-10-08 Thu -> 10-09 Fri national holiday -> weekend -> Mon 10-12.
  assert.equal((await readStatus(root)).nextExpectedAt, '2026-10-12T19:30:00+08:00');
  for (const at of ['2026-10-08T19:35:00+08:00', '2026-10-08T20:05:00+08:00', '2026-10-12T19:29:00+08:00']) assert.equal((await watchdog({ root, now: new Date(at) })).status, 'normal');
  assert.equal((await watchdog({ root, now: new Date('2026-10-12T19:35:00+08:00') })).status, 'stale');
})));
test('failed full run keeps the pending deadline instead of recomputing from now', () => withRoot(root => withFullRun(root, async ({ runLive, options }) => {
  const { writeRunStatus, readStatus } = await import('./publish.mjs');
  await writeRunStatus(root, { status: 'normal', reasonCode: 'OK', success: true, nextExpectedAt: '2026-10-08T19:30:00+08:00' });
  const result = await runLive({ ...options('20:00'), fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(result.status, 'STOP');
  const status = await readStatus(root); assert.equal(status.status, 'stopped'); assert.equal(status.nextExpectedAt, '2026-10-08T19:30:00+08:00');
})));
test('deadlineAfterTradeDate skips weekends and holidays; publish failure uses the pending deadline', () => withRoot(async root => {
  const { deadlineAfterTradeDate } = await import('./run-live.mjs'); const { publish, readStatus } = await import('./publish.mjs');
  const input = coreFixture('2026-10-12');
  for (const [d, next] of [['2026-10-08', '2026-10-12'], ['2026-10-12', '2026-10-13'], ['2026-10-16', '2026-10-19']]) assert.equal(deadlineAfterTradeDate(d, input.calendar), next + 'T19:30:00+08:00');
  const broken = coreFixture('2026-10-12'); broken.market.stocks[0].close = '-1';
  await assert.rejects(publish({ root, input: broken, nextExpectedAt: '2026-10-13T19:30:00+08:00', failedNextExpectedAt: '2026-10-12T19:30:00+08:00' }));
  assert.equal((await readStatus(root)).nextExpectedAt, '2026-10-12T19:30:00+08:00');
}));
