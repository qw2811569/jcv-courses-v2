#!/usr/bin/env node
// Diagnostic replay only: archived bytes plus explicitly labelled fault fixtures.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, cp, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir, hostname } from 'node:os';
import { execFileSync } from 'node:child_process';
import { canonicalJson, sha256, weekdayLabel } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { prepareCacheReplay, storeRaw } from '../../lecture/新手投資講座/industry-map/pipeline/raw-store.mjs';
import { FILINGS_SOURCES } from '../../lecture/新手投資講座/industry-map/pipeline/filings.mjs';
import { marketRequestPlan } from '../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs';
import { officialCloseUrls } from '../../lecture/新手投資講座/industry-map/pipeline/early-market.mjs';
import { defaultCalendar } from '../../lecture/新手投資講座/industry-map/pipeline/calendar.mjs';
import { runLive } from '../../lecture/新手投資講座/industry-map/pipeline/run-live.mjs';
import { publish, activeRelease } from '../../lecture/新手投資講座/industry-map/pipeline/publish.mjs';
import { assemble } from '../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { createBudgetFetch, USER_INFO_URL } from '../../lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs';
import { readValidation } from '../../lecture/新手投資講座/industry-map/pipeline/cache-validation.mjs';

assert.equal(hostname().split('.')[0], 'jcv-code-dev');
const repo = fileURLToPath(new URL('../../', import.meta.url));
const out = process.argv[2]; assert.ok(out, 'explicit receipt path required');
const share = join(homedir(), '.local/share');
const evidenceRoot = await mkdtemp(join(share, 'jcv-imap-p0-audit-20261013-'));
const historicalDate = '2026-10-08'; const targetDate = '2026-10-14';
const sourceRoot = join(share, 'jcv-imap-v2-release-v32-resume2-20261010/sequence');
const priorBytes = await readFile(join(sourceRoot, 'calculations/20261008-0000-49fc3a4c/inputs.json'));
const prior = JSON.parse(priorBytes);
assert.equal(prior.scope, 'full'); assert.equal(prior.market.tradeDate, historicalDate);
const archivedReceipt = JSON.parse(await readFile(join(repo, '.tmp/imap-v32-resume2-offline-release/dry-run-receipt.json')));
const earlyUrls = [...Object.values(officialCloseUrls(historicalDate)), ...FILINGS_SOURCES.map(r => r.url)];
const earlyCache = await prepareCacheReplay({ root: sourceRoot, urls: earlyUrls });
assert.equal(earlyCache.complete, true);
for (const url of earlyUrls) assert.equal(earlyCache.hashes[url], archivedReceipt.archivedRawSha256[url]);
const fullUrls = [...marketRequestPlan(historicalDate, defaultCalendar()).urls, ...FILINGS_SOURCES.map(r => r.url)];
const fullCache = await prepareCacheReplay({ root: join(share, 'jcv-imap'), urls: fullUrls });
assert.equal(fullCache.complete, true);
const earlyBytes = new Map(); const fullBytes = new Map();
for (const url of earlyUrls) earlyBytes.set(url, await (await earlyCache.fetch(url)).text());
for (const url of fullUrls) fullBytes.set(url, await (await fullCache.fetch(url)).text());
let forbiddenNetworkAttempts = 0;
globalThis.fetch = async () => { forbiddenNetworkAttempts++; throw Error('OFFLINE_NETWORK_FORBIDDEN'); };
const cases = [];
let seedRoot;
async function seed(name) {
  if (seedRoot) {
    const root = join(evidenceRoot, name);
    await cp(seedRoot, root, { recursive: true, verbatimSymlinks: true, errorOnExist: true, force: false });
    return root;
  }
  const root = join(evidenceRoot, name); await mkdir(root);
  const input = { ...prior, root: repo, baseline: null }; input.assembled = assemble(input).assembled;
  await mkdir(join(root, 'calculations', input.releaseId), { recursive: true });
  await writeFile(join(root, 'calculations', input.releaseId, 'inputs.json'), canonicalJson(input), { mode: 0o600 });
  await publish({ root, input, nextExpectedAt: '2026-10-14T19:30:00+08:00' });
  seedRoot = root;
  return root;
}
await seed('baseline');
const summary = r => ({ status: r.status, reasonCode: r.reasonCode ?? null, scope: r.scope, cacheComplete: r.cacheComplete,
  finmindCalls: r.finmindCalls, releaseId: r.releaseId ?? null });
const affectedUrl = fullUrls.find(url => new URL(url).searchParams.get('dataset') === 'TaiwanStockPrice' && new URL(url).searchParams.get('start_date') === historicalDate && !new URL(url).searchParams.has('data_id'));
const partial = JSON.parse(fullBytes.get(affectedUrl));
const originalRows = partial.data.length;
partial.data = partial.data.filter(r => r.stock_id !== '3231');
assert.equal(partial.data.length, originalRows - 1);
assert.ok(partial.data.length > 0);
// B14 provider-cache admission and retry: only an injected in-memory transport.
{
  const root = join(evidenceRoot, 'b14-budget'); await mkdir(root);
  let mockDataRequests = 0; let providerComplete = false;
  const budget = await createBudgetFetch({ root, token: 'OFFLINE_DUMMY_NOT_A_CREDENTIAL', now: () => new Date('2026-10-08T18:30:00+08:00'), fetchImpl: async url => {
    if (String(url).includes('/user_info')) return Response.json({ user_count: 0, api_request_limit: 1000 });
    assert.equal(String(url), affectedUrl); mockDataRequests++;
    return new Response(providerComplete ? fullBytes.get(affectedUrl) : canonicalJson(partial));
  } });
  await budget.checkQuota();
  const first = await (await budget.fetch(affectedUrl)).json(); providerComplete = true;
  await budget.recordValidation('unverified', 'G-DATA-02');
  const second = await (await budget.fetch(affectedUrl)).json();
  assert.deepEqual(first, partial); assert.deepEqual(second, JSON.parse(fullBytes.get(affectedUrl))); assert.equal(mockDataRequests, 2);
  await budget.recordValidation('verified', 'OK');
  assert.equal((await readValidation(root, affectedUrl)).status, 'verified');
  cases.push({ name: 'B14-budget-semantic-failure-refreshes-and-verifies', passes: true, originalRows, partialRows: partial.data.length,
    secondRows: second.data.length, mockDataRequests, cacheHits: budget.stats().cacheHits, externalFinmindCalls: 0 });
}
// B14 true runner: a complete URL plan containing one partial document.
{
  const root = await seed('b14-full-runner');
  for (const [url, bytes] of fullBytes) await storeRaw(url === affectedUrl ? canonicalJson(partial) : bytes, { root, url, fetchedAt: '2026-10-09T00:00:00Z' });
  const envFile = join(root, 'offline-dummy.env'); await writeFile(envFile, 'FINMIND_TOKEN=OFFLINE_DUMMY_NOT_A_CREDENTIAL\n', { mode: 0o600 });
  process.env.IMAP_FINMIND_ENV_FILE = envFile;
  let attemptsToRefresh = 0; const results = [];
  for (const time of ['18:30', '20:00']) {
    const result = await runLive({ historicalReplay: true, root, runDate: '2026-10-09', evaluationDate: historicalDate, now: new Date(historicalDate + 'T' + time + ':00+08:00'),
      judgmentBundleId: '2026-10-09-c', fetchImpl: async url => { attemptsToRefresh++; if (String(url) === USER_INFO_URL) return Response.json({ user_count: 0, api_request_limit: 1000 }); assert.ok(fullBytes.has(String(url))); return new Response(fullBytes.get(String(url))); } });
    if (time === '18:30') {
      assert.equal(result.status, 'STOP'); assert.equal(result.reasonCode, 'G-DATA-02'); assert.equal(result.cacheComplete, true);
      assert.equal(await activeRelease(root), prior.releaseId);
    } else { assert.equal(result.status, 'LOCAL_PUBLISHED'); assert.equal(result.cacheComplete, false); assert.ok(result.finmindCalls > 0 && result.finmindCalls <= 20); }
    results.push(summary(result));
  }
  assert.ok(attemptsToRefresh > 0);
  assert.ok(results[1].finmindCalls <= 20);
  cases.push({ name: 'B14-full-runner-recovers-after-provider-recovers', passes: true, dateLabel: weekdayLabel(historicalDate), results, attemptsToRefresh, rawRetained: true });
}
// Fresh partial first attempt consumes its own daily budget; no same-evening recovery promise.
{
  const root = await seed('b14-fresh-first-attempt');
  const envFile = join(root, 'offline-dummy.env'); await writeFile(envFile, 'FINMIND_TOKEN=OFFLINE_DUMMY_NOT_A_CREDENTIAL\n', { mode: 0o600 }); process.env.IMAP_FINMIND_ENV_FILE = envFile;
  let providerComplete = false; let mockRequests = 0; const results = [];
  for (const time of ['18:30', '20:00']) {
    const result = await runLive({ root, runDate: '2026-10-09', evaluationDate: historicalDate, now: new Date(historicalDate + 'T' + time + ':00+08:00'), judgmentBundleId: '2026-10-09-c', fetchImpl: async url => {
      mockRequests++;
      if (String(url) === USER_INFO_URL) return Response.json({ user_count: 0, api_request_limit: 1000 });
      assert.ok(fullBytes.has(String(url)));
      return new Response(String(url) === affectedUrl && !providerComplete ? canonicalJson(partial) : fullBytes.get(String(url)));
    } });
    assert.equal(result.status, 'STOP'); assert.equal(result.reasonCode, time === '18:30' ? 'G-DATA-02' : 'FINMIND_DAILY_LIMIT');
    assert.equal(await activeRelease(root), prior.releaseId); results.push(summary(result)); providerComplete = true;
  }
  assert.equal(JSON.parse(await readFile(join(root, 'state/finmind-calls.json'))).calls, 20);
  cases.push({ name: 'B14-fresh-first-attempt-hits-daily-limit-on-retry', passes: true, dateLabel: weekdayLabel(historicalDate), results, mockRequests,
    note: 'isolated mock fresh-start budget; full cache zero-call recovery case above is not a production same-evening promise', externalFinmindCalls: 0 });
}
// Fresh early transport failures must not use the archived filings as fallback.
for (const mode of ['timeout', 'http-error', 'empty', 'wrong-date', 'previous-month']) {
  const root = await seed('pb3-early-' + mode); let calls = 0;
  const result = await runLive({ root, scheduled: true, runDate: '2026-10-09', evaluationDate: historicalDate,
    now: new Date(historicalDate + 'T15:10:00+08:00'), judgmentBundleId: '2026-10-09-c', fetchImpl: async url => {
      calls++; assert.ok(earlyBytes.has(String(url)));
      if (FILINGS_SOURCES.some(r => r.url === url)) {
        if (mode === 'timeout') throw Error('INJECTED_TIMEOUT');
        if (mode === 'http-error') return new Response('{}', { status: 503 });
        if (mode === 'empty') return Response.json([]);
        const rows = JSON.parse(earlyBytes.get(url));
        for (const row of rows) { const key = row.出表日期 !== undefined ? '出表日期' : 'Date'; row[key] = mode === 'wrong-date' ? '1161008' : '1150930'; }
        return Response.json(rows);
      }
      return new Response(earlyBytes.get(url));
    } });
  assert.equal(result.status, 'STOP'); assert.equal(await activeRelease(root), prior.releaseId);
  assert.equal(result.reasonCode, ['timeout', 'http-error'].includes(mode) ? 'G-CAL-01' : mode === 'empty' ? 'G-DATA-03' : 'G-DATA-01');
  assert.ok(calls >= 3, 'must reach the filings adapter rather than fail at approval');
  cases.push({ name: 'P-B3-early-' + mode, failsClosed: true, dateLabel: weekdayLabel(historicalDate), ...summary(result), mockedRequests: calls, currentUnchanged: true });
}
// Same-month stale filings: market date ONLY is shifted as a labelled synthetic fixture.
// All prices and filing raw bytes remain archived; this is not tomorrow's market.
{
  const root = await seed('pb3-early-same-month-stale'); let calls = 0;
  const result = await runLive({ root, scheduled: true, runDate: targetDate, evaluationDate: targetDate,
    now: new Date(targetDate + 'T15:10:00+08:00'), judgmentBundleId: '2026-10-09-c', fetchImpl: async url => {
      calls++;
      if (FILINGS_SOURCES.some(r => r.url === url)) return new Response(earlyBytes.get(url));
      const market = url.includes('twse.com') ? 'TWSE' : 'TPEx';
      assert.equal(url, officialCloseUrls(targetDate)[market]);
      const doc = JSON.parse(earlyBytes.get(officialCloseUrls(historicalDate)[market])); doc.date = targetDate.replaceAll('-', '');
      return Response.json(doc);
    } });
  assert.equal(result.status, 'LOCAL_PUBLISHED'); assert.equal(result.scope, 'critical-early');
  assert.equal(result.filingsFetches.length, 3); assert.ok(result.filingsFetches.every(r => Number.isFinite(Date.parse(r.fetchedAt))));
  const input = JSON.parse(await readFile(join(root, 'calculations', result.releaseId, 'inputs.json')));
  const sourceDates = [...new Set(input.filings.stocks.map(r => r.sourceAsOf))].sort();
  assert.ok(sourceDates.every(date => date < targetDate));
  cases.push({ name: 'P-B3-early-accepts-same-month-source-fetched-this-attempt', passes: true, dateLabel: weekdayLabel(targetDate),
    fixture: 'synthetic official market date; archived prices and unchanged filing bytes; not live data',
    ...summary(result), mockedRequests: calls, filingsObservedOnLabel: input.filings.observedOnLabel,
    sourceDateLabels: sourceDates.map(weekdayLabel), archivedFilingHashes: Object.fromEntries(FILINGS_SOURCES.map(r => [r.url, earlyCache.hashes[r.url]])) });
}
// Full mode bypasses a failed fresh filings source when exact-URL CAS is complete.
{
  const root = await seed('pb3-full-cached-filings');
  for (const [url, bytes] of fullBytes) await storeRaw(FILINGS_SOURCES.some(r => r.url === url) ? earlyBytes.get(url) : bytes, { root, url, fetchedAt: '2026-10-09T00:00:00Z' });
  const envFile = join(root, 'offline-dummy.env'); await writeFile(envFile, 'FINMIND_TOKEN=OFFLINE_DUMMY_NOT_A_CREDENTIAL\n', { mode: 0o600 }); process.env.IMAP_FINMIND_ENV_FILE = envFile;
  let attemptedFreshRequests = 0;
  const result = await runLive({ root, runDate: '2026-10-14', evaluationDate: historicalDate, now: new Date('2026-10-09T18:30:00+08:00'),
    judgmentBundleId: '2026-10-09-c', fetchImpl: async () => { attemptedFreshRequests++; throw Error('INJECTED_FRESH_SOURCE_UNAVAILABLE'); } });
  assert.equal(result.status, 'STOP'); assert.equal(result.reasonCode, 'G-CAL-01'); assert.equal(result.cacheComplete, true); assert.equal(attemptedFreshRequests, 1); assert.equal(await activeRelease(root), prior.releaseId);
  cases.push({ name: 'P-B3-full-publishes-with-old-cache-and-unavailable-fresh-source', reproduced: true, dateLabel: weekdayLabel(historicalDate),
    observedOnLabel: weekdayLabel('2026-10-14'), fixture: 'historical evaluation with synthetic later observedOn', ...summary(result), attemptedFreshRequests });
}
// True scheduled runner beyond the removed trial cutoff; dates only are synthetic.
for (const date of ['2026-10-15', '2026-10-16', '2026-11-16']) {
  const root = await seed('continuous-' + date); let requests = 0;
  const result = await runLive({ root, scheduled: true, runDate: date, evaluationDate: date,
    now: new Date(date + 'T15:10:00+08:00'), judgmentBundleId: '2026-10-09-c', fetchImpl: async url => {
      requests++;
      if (FILINGS_SOURCES.some(r => r.url === url)) {
        const rows = JSON.parse(earlyBytes.get(url));
        if (date === '2026-11-16') for (const row of rows) {
          if (row.出表日期 !== undefined) row.出表日期 = '1151116'; else row.Date = '1151116';
          if (row.季別 !== undefined) row.季別 = '3'; else row.Season = '3';
        }
        return Response.json(rows);
      }
      const market = url.includes('twse.com') ? 'TWSE' : 'TPEx';
      assert.equal(url, officialCloseUrls(date)[market]);
      const doc = JSON.parse(earlyBytes.get(officialCloseUrls(historicalDate)[market])); doc.date = date.replaceAll('-', '');
      return Response.json(doc);
    } });
  assert.equal(result.status, 'LOCAL_PUBLISHED'); assert.equal(result.scope, 'critical-early');
  assert.equal(result.finmindCalls, 0); assert.equal(requests, 5);
  if (date === '2026-11-16') {
    const expired = result.directions.filter(row => row.seatExclusions.includes('expiredEvidence'));
    const stale = result.directions.filter(row => row.seatExclusions.includes('epsWindowStale'));
    assert.ok(expired.length > 0); assert.ok(stale.length > 0);
    assert.ok([...expired, ...stale].every(row => row.seat !== 'priority'));
  }
  cases.push({ name: 'continuous-runner-' + date, dateLabel: weekdayLabel(date), passes: true, ...summary(result),
    excludedDirections: result.directions.filter(row => row.seatExclusions.length).map(({ direction, seat, seatExclusions }) => ({ direction, seat, seatExclusions })),
    fixture: 'synthetic dates/filing period, immutable archived market values; not actual market data', externalFinmindCalls: 0 });
}
assert.equal(forbiddenNetworkAttempts, 0);
const pipelinePath = join(repo, 'lecture/新手投資講座/industry-map/pipeline');
const sourceFiles = Object.fromEntries(await Promise.all((await readdir(pipelinePath)).filter(n => n.endsWith('.mjs') && !n.endsWith('.test.mjs')).sort().map(async n => [n, sha256(await readFile(join(pipelinePath, n)))])));
const receipt = { sourceFiles, schema: 'imap.p0-audit/v1', status: 'P0_FIXES_PASS', sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(),
  executionDateLabel: weekdayLabel(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())),
  evidenceRoot, baselineInputSha256: sha256(priorBytes), archivedEarlyRawSha256: earlyCache.hashes, archivedFullRawSha256: fullCache.hashes,
  cases, verifiedCases: cases.length, externalNetworkCalls: 0, externalFinmindCalls: 0, forbiddenNetworkAttempts,
  limitation: 'Offline failure and recovery verification; mock transports only, not actual market data; immutable raw retained.' };
await writeFile(out, canonicalJson(receipt), { flag: 'wx', mode: 0o600 });
console.log(canonicalJson({ status: receipt.status, verifiedCases: cases.length, receiptSha256: sha256(canonicalJson(receipt)), out, evidenceRoot, externalNetworkCalls: 0 }));
