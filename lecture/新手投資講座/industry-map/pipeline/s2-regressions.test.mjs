import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, mkdir, rm, symlink, readlink, readdir, stat, cp } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { gzipSync, gunzipSync } from 'node:zlib';
import { runLive } from './run-live.mjs';
import { assemble } from './assemble.mjs';
import { checkApproval } from './approval-gate.mjs';
import { FILINGS_SOURCES } from './filings.mjs';
import { USER_INFO_URL } from './finmind-budget.mjs';
import { fetchJson, storeRaw, verifyRawReceipt } from './raw-store.mjs';
import { admitOfficialMarket, ingestMarket, marketRequestPlan, validateMarket, anchorCodes, universeHash } from './market-ingest.mjs';
import { baselineIdentity } from './official-universe.mjs';
import { officialActionUrls, fetchOfficialActionSources } from './official-actions.mjs';
import { findOfficialMigration, parseOfficialMigrations, TWSE_NEW_LISTING_URL, TWSE_PROFILE_URL, TWSE_DELISTING_URL, TPEX_DELISTING_URL } from './market-migrations.mjs';
import { isTradeDate } from './calendar.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { canonicalJson, sha256, weekdayLabel, offsetDate } from '../lib/core-data.mjs';

// BUILD only. No imports of existing test files, no network, no successful
// runLive provider/quota response, no publish/browser invocation. Successful
// synthetic provider responses are confined to direct ingestMarket.
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const response = (body, status = 200) => new Response(JSON.stringify(body), { status });
const finmindHost = host => host === 'finmindtrade.com' || host.endsWith('.finmindtrade.com');
const gate03 = error => error?.name === 'GateError' && error.code === 'G-DATA-03';
const representatives = input => input.judgment.directions.map(row => row.representative.code);
const pendingDeadline = '2026-11-02T19:30:00+08:00';
const token = 'synthetic-s2-regression-only';
const pinnedUrl = new URL('market-migrations/twse-newlisting-20261022.json', import.meta.url);
const pinnedHash = '5bacd57581159fef5c2f4d61509b54b133db2aa12e397b33732ca3705348c67b';
const transferDate = '2026-10-13';
const originalFetch = globalThis.fetch;
test.before(() => { globalThis.fetch = async () => { throw new Error('S2 forbids uninjected network'); }; });
test.after(() => { globalThis.fetch = originalFetch; });
const label = date => weekdayLabel(date);

async function optionalRead(path) {
  try { return await readFile(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function currentTarget(root) {
  try { return await readlink(join(root, 'site/current')); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function sandbox(run) {
  const root = await mkdtemp(join(tmpdir(), 'imap-s2-regression-'));
  // Save/restore only the credential-file selector; never read a real env file.
  const previousCredentialPath = process.env.IMAP_FINMIND_ENV_FILE;
  try {
    const credential = join(root, 'synthetic.env');
    await writeFile(credential, 'FINMIND_TOKEN=' + token + '\n', { mode: 0o600 });
    process.env.IMAP_FINMIND_ENV_FILE = credential;
    await mkdir(join(root, 'state'), { recursive: true });
    await mkdir(join(root, 'site/releases'), { recursive: true });
    await writeFile(join(root, 'site/status.json'), canonicalJson({ schema: 'imap.status/v1', status: 'normal', nextExpectedAt: pendingDeadline, consecutiveFailures: 0 }));
    return await run(root);
  } finally {
    if (previousCredentialPath === undefined) delete process.env.IMAP_FINMIND_ENV_FILE;
    else process.env.IMAP_FINMIND_ENV_FILE = previousCredentialPath;
    await rm(root, { recursive: true, force: true });
  }
}
async function approvedInput(date = '2026-10-12') {
  const input = coreFixture(date);
  const judgmentBytes = await readFile(new URL('../research/judgment/2026-10-09-c.json', import.meta.url), 'utf8');
  const judgment = JSON.parse(judgmentBytes);
  const rubricBytes = await readFile(new URL('../research/rubric/' + judgment.rubricVersion + '.json', import.meta.url), 'utf8');
  const result = { ...input, root: repo, judgment, judgmentBytes, rubric: JSON.parse(rubricBytes), rubricBytes, scope: 'full' };
  assert.equal(checkApproval({ bundle: judgment, bundleBytes: judgmentBytes, rubricBytes, root: repo, evaluationDate: date, runDate: result.runDate }).status, 'PASS', 'setup: authentic repository approval, not a manufactured approval');
  return result;
}
function baselineInput(input) {
  const releaseId = input.evaluationDate.replaceAll('-', '') + '-1830-12345678';
  const saved = { ...input, releaseId, baseline: null };
  return { ...saved, assembled: assemble(saved).assembled };
}
async function installBaseline(root, saved) {
  await mkdir(join(root, 'calculations', saved.releaseId), { recursive: true });
  await writeFile(join(root, 'calculations', saved.releaseId, 'inputs.json'), canonicalJson(saved));
  await mkdir(join(root, 'site/releases', saved.releaseId), { recursive: true });
  // Pointer fixture only, not a published/browser-verified release.
  await writeFile(join(root, 'site/releases', saved.releaseId, 'release.json'), canonicalJson({ scope: saved.scope, releaseId: saved.releaseId }));
  await symlink('releases/' + saved.releaseId, join(root, 'site/current'));
}
function marketOptions(input, baseline = null, evidenceRoot = null) {
  // Actual exported r2 API. Approval root and trusted evidence root differ.
  return { expectedTradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment), baseline, evidenceRoot };
}
function admissionArgs(input, baseline, root) {
  return { tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment), baseline, root };
}
function reindex(snapshot, input) {
  snapshot.stocks.sort((a, b) => a.code.localeCompare(b.code));
  snapshot.universe = { ...snapshot.universe, sha256: universeHash(snapshot.stocks), n: snapshot.stocks.length,
    listed: snapshot.stocks.filter(row => row.market === 'TWSE').length, otc: snapshot.stocks.filter(row => row.market === 'TPEx').length };
  for (const row of snapshot.stocks) for (const window of Object.values(row.windows)) window.ownBenchmark = row.market;
  const sample = anchorCodes(snapshot.stocks, representatives(input), snapshot.tradeDate, criticalCodes(input.judgment));
  snapshot.anchors = { seed: sample.seed, checked: sample.codes.map(code => {
    const row = snapshot.stocks.find(item => item.code === code);
    return { code, date: snapshot.tradeDate, dateLabel: label(snapshot.tradeDate), provider: row.market.toLowerCase(), close: row.close, officialClose: row.close, match: true };
  }) };
}
function noncriticalTwse(input) {
  const required = new Set(criticalCodes(input.judgment));
  const row = input.market.stocks.find(row => /^90\d{2}$/.test(row.code) && row.market === 'TWSE' && !required.has(row.code));
  assert.ok(row, 'setup: noncritical TWSE synthetic stock'); return row;
}
function noncriticalTpex(input) {
  const required = new Set(criticalCodes(input.judgment));
  const row = input.market.stocks.find(row => /^90\d{2}$/.test(row.code) && row.market === 'TPEx' && !required.has(row.code));
  assert.ok(row, 'setup: noncritical TPEx synthetic stock'); return row;
}
function officialBodies(input, observedOn = input.runDate) {
  const docs = new Map();
  const urls = marketRequestPlan(input.evaluationDate, input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
  for (const market of ['TWSE', 'TPEx']) {
    const rows = input.market.stocks.filter(row => row.market === market);
    const closeUrl = urls.find(url => url.includes(market === 'TWSE' ? 'MI_INDEX?' : 'dailyQuotes?'));
    const profileUrl = urls.find(url => url.includes(market === 'TWSE' ? 't187ap03_L' : 't187ap03_O'));
    assert.ok(closeUrl && profileUrl, 'setup: real market plan defines both URLs');
    docs.set(closeUrl, { date: input.evaluationDate.replaceAll('-', ''), stat: 'OK', tables: [{
      fields: market === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
      data: rows.map(row => market === 'TWSE' ? [row.code, row.name, row.close, '', '0'] : [row.code, row.name, row.close, '0'])
    }] });
    docs.set(profileUrl, rows.map(row => market === 'TWSE'
      ? { 公司代號: row.code, 公司簡稱: row.name, 產業別: '01' }
      : { SecuritiesCompanyCode: row.code, CompanyAbbreviation: row.name, SecuritiesIndustryCode: '01' }));
  }
  const asOf = String(Number(observedOn.slice(0, 4)) - 1911) + observedOn.slice(5).replaceAll('-', '');
  for (const source of FILINGS_SOURCES) {
    const directions = input.judgment.directions.filter(row => source.url.includes('_fh') ? row.representative.code === '2883'
      : source.market === 'TPEx' ? ['6442', '3491'].includes(row.representative.code) : !['2883', '6442', '3491'].includes(row.representative.code));
    docs.set(source.url, directions.map(row => source.market === 'TWSE'
      ? { 公司代號: row.representative.code, 年度: '115', 季別: '2', 出表日期: asOf }
      : { SecuritiesCompanyCode: row.representative.code, Year: '115', Season: '2', Date: asOf }));
  }
  assert.equal(docs.size, 7); return docs;
}
function officialDoc(docs, market, kind) {
  const needle = kind === 'profile' ? (market === 'TWSE' ? 't187ap03_L' : 't187ap03_O') : (market === 'TWSE' ? 'MI_INDEX?' : 'dailyQuotes?');
  const key = [...docs.keys()].find(url => url.includes(needle)); assert.ok(key); return docs.get(key);
}
function profileFor(docs, row) {
  const profile = officialDoc(docs, row.market, 'profile').find(item => String(item.公司代號 ?? item.SecuritiesCompanyCode) === row.code);
  assert.ok(profile, 'setup: source profile row exists'); return profile;
}
function exactOfficialTransport(docs, requests) {
  return async (url, init) => {
    url = String(url); requests.push(url);
    assert.equal(finmindHost(new URL(url).hostname), false, 'admission may not call either FinMind host');
    assert.equal(init?.headers?.Authorization, undefined);
    assert.ok(docs.has(url), 'setup: undeclared official URL ' + url);
    return response(docs.get(url));
  };
}
async function runFake(root, input, docs, { unavailable = new Set() } = {}) {
  const now = new Date(input.evaluationDate + 'T18:30:00+08:00');
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const counterPath = join(root, 'state/finmind-calls.json');
  const counterBytes = Buffer.from('{ "calls": 7, "date": "' + date + '", "dateLabel": "' + label(date) + '", "limit": 20 }\n');
  await writeFile(counterPath, counterBytes);
  const beforeTarget = await currentTarget(root);
  const beforeReleases = await readdir(join(root, 'site/releases'));
  const releaseBytes = new Map(await Promise.all(beforeReleases.map(async id => [id, await readFile(join(root, 'site/releases', id, 'release.json'))])));
  const requests = []; const unexpected = [];
  const fetchImpl = async (url, init) => {
    url = String(url); requests.push({ url, authorization: init?.headers?.Authorization ?? null });
    if (finmindHost(new URL(url).hostname)) return response({ synthetic: 'S2 unique user_info safety probe unavailable' }, 503);
    if (unavailable.has(url)) return response({ synthetic: 'declared official action outage' }, 503);
    if (!docs.has(url)) { unexpected.push(url); return response({ synthetic: 'undeclared URL' }, 503); }
    return response(docs.get(url));
  };
  let report; let thrown;
  try { report = await runLive({ root, runDate: input.runDate, evaluationDate: input.evaluationDate, judgmentBundleId: input.judgment.bundleId, now, fetchImpl }); }
  catch (error) { thrown = error; }
  assert.equal(thrown, undefined, 'real runLive must persist a typed report, not throw: ' + thrown?.code);
  assert.deepEqual(unexpected, [], 'setup: exact synthetic transport closure');
  assert.equal(await currentTarget(root), beforeTarget, 'reader pointer preserved');
  assert.deepEqual(await readdir(join(root, 'site/releases')), beforeReleases, 'no release created');
  for (const [id, bytes] of releaseBytes) assert.deepEqual(await readFile(join(root, 'site/releases', id, 'release.json')), bytes, 'old release bytes preserved');
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' }, 'publish/browser must remain unreachable');
  const status = JSON.parse(await readFile(join(root, 'site/status.json'), 'utf8'));
  assert.equal(status.nextExpectedAt, pendingDeadline);
  assert.equal(status.status, 'stopped'); assert.equal(status.reasonCode, report.reasonCode);
  assert.ok(requests.filter(row => !finmindHost(new URL(row.url).hostname)).every(row => row.authorization === null), 'no credential on official sources');
  assert.ok(report.attemptId); assert.ok((await stat(join(root, 'state/run.lock'))).isFile());
  const start = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-start.json'), 'utf8'));
  const finish = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-finish.json'), 'utf8'));
  assert.equal(start.state, 'started'); assert.equal(finish.state, 'finished');
  assert.equal(start.attemptId, report.attemptId); assert.equal(finish.attemptId, report.attemptId);
  assert.deepEqual(finish.report, report);
  const latest = JSON.parse(await readFile(join(root, 'runs/latest.json'), 'utf8'));
  assert.deepEqual(latest, report);
  for (const receipt of [report, latest]) {
    assert.equal(receipt.dateLabel, label(input.evaluationDate)); assert.equal(receipt.runDateLabel, label(input.runDate));
  }
  return { report, latest, requests, counterBytes, afterCounter: await readFile(counterPath), status };
}
function assertFreeStop(result) {
  assert.equal(result.report.status, 'STOP'); assert.equal(result.report.reasonCode, 'G-DATA-03', JSON.stringify(result.report));
  assert.deepEqual(result.afterCounter, result.counterBytes, 'free failure preserves noncanonical daily counter bytes');
  for (const host of ['api.finmindtrade.com', 'api.web.finmindtrade.com']) assert.equal(result.requests.filter(row => new URL(row.url).hostname === host).length, 0, host + ' including user_info');
  assert.equal(result.requests.filter(row => finmindHost(new URL(row.url).hostname)).length, 0);
  for (const report of [result.report, result.latest]) { assert.equal(report.finmindCalls, 0); assert.equal(report.finmind.actualCalls, 0); }
}
function assertAdmissionProbe(result, expectedUrls) {
  const urls = result.requests.map(row => row.url);
  assert.deepEqual(urls.filter(url => finmindHost(new URL(url).hostname)), [USER_INFO_URL], 'only the unique fake user_info may be reached');
  assert.equal(urls.at(-1), USER_INFO_URL);
  assert.deepEqual(urls.slice(0, -1).sort(), [...expectedUrls].sort(), 'all declared successful official inputs exactly once before user_info');
  for (const report of [result.report, result.latest]) {
    assert.equal(report.status, 'STOP'); assert.equal(report.reasonCode, 'FINMIND_HTTP_ERROR', JSON.stringify(report));
    assert.equal(report.finmindCalls, 1); assert.equal(report.finmind.actualCalls, 1);
  }
  const before = JSON.parse(result.counterBytes); const after = JSON.parse(result.afterCounter);
  assert.equal(after.calls, 8); assert.equal(after.date, before.date); assert.equal(after.dateLabel, label(after.date));
}
function providerTransport(input, requests) {
  const plan = marketRequestPlan(input.evaluationDate, input.calendar);
  const allowed = new Set(plan.urls.filter(url => finmindHost(new URL(url).hostname)));
  return async (url, init) => {
    url = String(url); requests.push(url);
    assert.ok(allowed.has(url), 'reuse must not refetch official inputs or query user_info: ' + url);
    assert.equal(init?.headers?.Authorization, 'Bearer ' + token);
    const u = new URL(url); assert.ok(![...u.searchParams.keys()].some(key => /token/i.test(key)));
    const dataset = u.searchParams.get('dataset'); const id = u.searchParams.get('data_id'); const date = u.searchParams.get('start_date');
    if (['TaiwanStockDelisting', 'TaiwanStockSuspended'].includes(dataset)) return response({ status: 200, data: [] });
    if (id) return response({ status: 200, data: plan.dates.map(day => ({ date: day, stock_id: id, ...(dataset === 'TaiwanStockTotalReturnIndex' ? { price: 100 } : { close: 100 }) })) });
    assert.ok(['TaiwanStockPrice', 'TaiwanStockPriceAdj'].includes(dataset));
    return response({ status: 200, data: input.market.stocks.map(row => ({ stock_id: row.code, date, close: row.close })) });
  };
}
async function genuineAdmission(root) {
  const input = coreFixture(); const baseline = coreFixture('2026-10-08').market;
  assert.equal(validateMarket(baseline, { ...marketOptions(input), expectedTradeDate: baseline.tradeDate }).status, 'PASS', 'setup: genuine valid baseline before boundary mutation');
  const args = admissionArgs(input, baseline, root); const docs = officialBodies(input); const officialRequests = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, officialRequests) });
  assert.deepEqual(officialRequests.slice().sort(), marketRequestPlan(input.evaluationDate, input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname)).sort());
  const providerRequests = [];
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, providerRequests) });
  assert.equal(validateMarket(snapshot, marketOptions(input, baseline, root)).status, 'PASS', 'setup: same genuine admission completes real direct ingestion');
  assert.equal(snapshot.stocks.length, input.market.stocks.length);
  assert.equal(new Set(providerRequests).size, providerRequests.length);
  assert.ok(providerRequests.length > 0);
  return { input, baseline, args, admitted, snapshot };
}
async function rejectsBeforeProvider(args, admitted) {
  const requests = []; let failure;
  try { await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: async url => { requests.push(String(url)); return response({ synthetic: 'boundary must reject before this sentinel' }, 503); } }); }
  catch (error) { failure = error; }
  assert.deepEqual({ name: failure?.name, code: failure?.code, requests }, { name: 'GateError', code: 'G-DATA-03', requests: [] }, 'typed G-DATA-03 AND zero transport required; sentinel G-CAL-01 is not accepted');
}

// Coordinator's original two counterexamples: no assertion relaxation.
test('S2 R22 one IPO admission emits one logical receipt ' + label('2026-10-12'), () => sandbox(async root => {
  const input = await approvedInput(); const baseline = coreFixture('2026-10-08').market;
  const stock = input.market.stocks.at(-1); baseline.stocks = baseline.stocks.filter(row => row.code !== stock.code); reindex(baseline, input);
  assert.equal(validateMarket(baseline, { ...marketOptions(input), expectedTradeDate: baseline.tradeDate }).status, 'PASS', 'setup: coherent prior snapshot, not only a changed tradeDate');
  const docs = officialBodies(input); profileFor(docs, stock)[stock.market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261012';
  const admitted = await admitOfficialMarket({ ...admissionArgs(input, baseline, root), fetchImpl: exactOfficialTransport(docs, []) });
  const events = admitted.resolvedEvents.filter(row => row.code === stock.code && row.kind === 'listing');
  assert.equal(events.length, 1, 'one logical listing receipt, no duplicate profile loop');
}));
function forgedTransfer() {
  const input = coreFixture(); const stock = noncriticalTwse(input); const baseline = coreFixture('2026-10-08').market;
  baseline.stocks.find(row => row.code === stock.code).market = 'TPEx'; reindex(baseline, input);
  assert.equal(validateMarket(baseline, { ...marketOptions(input), expectedTradeDate: baseline.tradeDate }).status, 'PASS', 'setup: original market validator accepts baseline FIRST');
  const baselineSha256 = baselineIdentity(baseline);
  const contextSha256 = sha256(canonicalJson({ tradeDate: input.evaluationDate, baselineSha256 }));
  const sourceBytes = JSON.stringify({ stat: 'OK', fields: ['公司代號', '公司簡稱', '股票上市買賣日期', '備註'], data: [[stock.code, stock.name, '115.10.12', '櫃轉市']] });
  const source = { url: TWSE_NEW_LISTING_URL, sourceBytes, rawSha256: sha256(sourceBytes), fetchedAt: '2026-10-12T01:00:00.000Z', provenance: 'controlled-cas/v1', contextSha256 };
  const event = findOfficialMigration({ code: stock.code, kind: 'market-transfer', name: stock.name, fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: baseline.tradeDate, tradeDate: input.evaluationDate }, [source]);
  assert.ok(event, 'setup: real parser builds the currently reachable synthetic receipt');
  input.market.events = [event];
  input.market.officialContext = { schema: 'imap.official-context/v1', tradeDate: input.evaluationDate, baselineSha256, contextSha256, sources: [] };
  return { input, baseline, source };
}
test('S2 R22 sources[] plus self-hashed receipt without trusted fetch rejects ' + label('2026-10-12'), () => {
  const { input, baseline } = forgedTransfer();
  assert.throws(() => validateMarket(input.market, marketOptions(input, baseline)), gate03, 'snapshot claims alone cannot create controlled origin/context');
});
test('S2 public storeRaw membership is not trusted admission membership ' + label('2026-10-12'), () => sandbox(async root => {
  const { input, baseline, source } = forgedTransfer();
  await storeRaw(source.sourceBytes, { root, url: source.url, fetchedAt: source.fetchedAt });
  assert.equal(await verifyRawReceipt({ root, ...source }), true, 'setup: real public CAS/index is internally consistent, no trusted fetch/admission happened');
  input.market.officialContext.sources = [{ url: source.url, rawSha256: source.rawSha256, fetchedAt: source.fetchedAt }];
  assert.throws(() => validateMarket(input.market, marketOptions(input, baseline)), gate03, 'a public writer/self-manifest must not confer admission authority');
  assert.throws(() => validateMarket(input.market, marketOptions(input, baseline, root)), gate03, 'same public CAS with an explicit trusted root still lacks admission membership');
}));

test('S2 legacy added-only listing survives JSON persistence and next-day live probe ' + label('2026-10-13'), () => sandbox(async root => {
  // Explicit LEGACY semantic path, not trusted-live persistence.
  const savedInput = await approvedInput(); const stock = savedInput.market.stocks.at(-1);
  const prior = coreFixture('2026-10-08').market; prior.stocks = prior.stocks.filter(row => row.code !== stock.code); reindex(prior, savedInput);
  const record = { 公司代號: stock.code, 上市日期: '20261012' }; const sourceBytes = JSON.stringify([record]);
  savedInput.market.universe.added = [{ code: stock.code, date: savedInput.evaluationDate, kind: 'listing', url: TWSE_PROFILE_URL, sourceBytes, rawSha256: sha256(sourceBytes), record }];
  const reloaded = JSON.parse(JSON.stringify(savedInput.market));
  assert.equal(validateMarket(reloaded, marketOptions(savedInput, prior)).status, 'PASS');
  assert.deepEqual(reloaded.events, []); assert.equal(reloaded.officialContext, undefined);
  assert.equal(reloaded.universe.added[0].sourceBytes, sourceBytes);
  await installBaseline(root, baselineInput({ ...savedInput, market: reloaded }));
  const input = await approvedInput('2026-10-13'); const docs = officialBodies(input);
  assertAdmissionProbe(await runFake(root, input, docs), docs.keys());
}));
test('S2 pinned 8908 legacy live probe retains original bytes and synthetic name ' + label('2026-10-21'), () => sandbox(async root => {
  const old = await approvedInput('2026-10-15'); const input = await approvedInput('2026-10-21');
  for (const fixture of [old, input]) { const row = fixture.market.stocks.find(row => row.code === '9000'); row.code = '8908'; row.market = fixture === old ? 'TPEx' : 'TWSE'; reindex(fixture.market, fixture); }
  const baselineBefore = canonicalJson(old.market); await installBaseline(root, baselineInput(old));
  const docs = officialBodies(input); assertAdmissionProbe(await runFake(root, input, docs), docs.keys());
  const admitted = await admitOfficialMarket({ ...admissionArgs(input, old.market, root), fetchImpl: exactOfficialTransport(docs, []) });
  const receipts = admitted.resolvedEvents.filter(row => row.code === '8908' && row.kind === 'market-transfer');
  assert.equal(receipts.length, 1);
  const original = await readFile(pinnedUrl, 'utf8'); assert.equal(sha256(original), pinnedHash);
  assert.equal(receipts[0].sourceBytes, original); assert.equal(receipts[0].rawSha256, pinnedHash);
  assert.equal(receipts[0].date, '2026-10-16');
  assert.equal(receipts[0].record.fromMarket, 'TPEx'); assert.equal(receipts[0].record.toMarket, 'TWSE');
  assert.equal(canonicalJson(old.market), baselineBefore);
  assert.notEqual(input.market.stocks.find(row => row.code === '8908').name, '欣雄', 'do not rewrite original synthetic compatibility input');
}));
test('S2 name-only identity change reaches unique user_info without action fetch ' + label('2026-10-13'), () => sandbox(async root => {
  const old = await approvedInput(); await installBaseline(root, baselineInput(old));
  const input = await approvedInput('2026-10-13'); const row = noncriticalTwse(input); row.name = 'synthetic name-only revision';
  const docs = officialBodies(input); assertAdmissionProbe(await runFake(root, input, docs), docs.keys());
  const args = admissionArgs(input, old.market, root);
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) });
  assert.equal(admitted.resolvedEvents.some(event => event.code === row.code), false, 'rename is not an S2 action');
  const requests = []; const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, requests) });
  assert.equal(snapshot.stocks.find(item => item.code === row.code).name, row.name);
  assert.equal(validateMarket(snapshot, marketOptions(input, old.market, root)).status, 'PASS');
}));
test('S2 new profile IPO reaches unique user_info safety stop ' + label('2026-10-13'), () => sandbox(async root => {
  const old = await approvedInput(); await installBaseline(root, baselineInput(old));
  const input = await approvedInput('2026-10-13'); const template = structuredClone(noncriticalTwse(input)); template.code = '9999'; template.name = 'synthetic IPO'; input.market.stocks.push(template);
  const docs = officialBodies(input); profileFor(docs, template).上市日期 = '20261013';
  assertAdmissionProbe(await runFake(root, input, docs), docs.keys());
}));
test('S2 profile IPO genuine admission completes direct ingest with unique event ' + label('2026-10-12'), () => sandbox(async root => {
  const input = coreFixture(); const row = noncriticalTwse(input); const baseline = coreFixture('2026-10-08').market;
  baseline.stocks = baseline.stocks.filter(item => item.code !== row.code); reindex(baseline, input);
  assert.equal(validateMarket(baseline, { ...marketOptions(input), expectedTradeDate: baseline.tradeDate }).status, 'PASS');
  const args = admissionArgs(input, baseline, root); const docs = officialBodies(input); profileFor(docs, row).上市日期 = '20261012';
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) });
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, []) });
  assert.equal(validateMarket(snapshot, marketOptions(input, baseline, root)).status, 'PASS');
  assert.equal(snapshot.universe.added.filter(event => event.code === row.code).length, 1);
  assert.equal(snapshot.events.filter(event => event.code === row.code && event.kind === 'listing').length, 1);
}));

// Runtime full profile is the immutable git original. Packet-only runners can
// concatenate the two raw BYTE segments, never JSON.parse each segment.
const originalsBase = new URL('market-migrations/official-20261023/', import.meta.url);
async function originalDocument(file) {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', originalsBase), 'utf8'));
  const entry = manifest.originalBytes.find(row => row.file === file); assert.ok(entry, 'setup: declared immutable official original');
  let bytes;
  try { bytes = await readFile(new URL(file, originalsBase)); }
  catch (error) {
    if (error.code !== 'ENOENT' || file !== 'tpex-profile.json') throw error;
    const a = await readFile(new URL(file + '.bytepart-0', originalsBase));
    const b = await readFile(new URL(file + '.bytepart-1', originalsBase));
    assert.equal(a.length, 600000); assert.equal(b.length, 475669); bytes = Buffer.concat([a, b]);
  }
  assert.equal(bytes.length, entry.bytes, 'setup: original byte length ' + file);
  assert.equal(sha256(bytes), entry.sha256, 'setup: original SHA ' + file);
  const sourceBytes = bytes.toString('utf8');
  return { doc: JSON.parse(sourceBytes), source: { url: entry.url, sourceBytes, rawSha256: entry.sha256, fetchedAt: entry.retrievedAt, provenance: 'controlled-cas/v1' } };
}
async function twseDocument(rows) {
  const original = await readFile(pinnedUrl, 'utf8'); assert.equal(sha256(original), pinnedHash, 'setup: immutable original');
  const doc = JSON.parse(original); assert.equal(doc.fields.length, 13);
  const fields = doc.fields; const at = name => { const i = fields.indexOf(name); assert.ok(i >= 0); return i; };
  return { ...doc, data: rows.map(({ code, name, date, note }) => {
    const row = Array(fields.length).fill('');
    row[at('公司代號')] = code; row[at('公司簡稱')] = name; row[at('股票上市買賣日期')] = date; row[at('備註')] = note;
    return row;
  }), total: rows.length };
}
async function tpexInitial(rows, year = '2026', total = rows.length) {
  const { doc } = await originalDocument('tpex-2026-page0.json');
  return { ...doc, date: year, tables: [{ ...doc.tables[0], data: rows, totalCount: total }] };
}
async function actionDocuments(docs, input, { twseListings = [], twseDelistings = [], tpexDelistings = [] } = {}) {
  const delisted = await originalDocument('twse-delisted.json');
  assert.ok(delisted.doc.length > 0 && ['Code', 'Company', 'DelistingDate'].every(key => key in delisted.doc[0]));
  // SYNTHETIC documents derived from confirmed layouts, not original raw bytes.
  for (const url of officialActionUrls(input.evaluationDate)) {
    if (url === TWSE_NEW_LISTING_URL) docs.set(url, await twseDocument(twseListings));
    else if (url === TWSE_DELISTING_URL) docs.set(url, twseDelistings);
    else {
      const u = new URL(url); assert.equal(u.origin + u.pathname, TPEX_DELISTING_URL);
      docs.set(url, await tpexInitial(tpexDelistings, u.searchParams.get('date')));
    }
  }
  return docs;
}
async function transferFixture() {
  const old = await approvedInput(); const input = await approvedInput(transferDate); const row = noncriticalTwse(input);
  old.market.stocks.find(item => item.code === row.code).market = 'TPEx'; reindex(old.market, old);
  assert.equal(validateMarket(old.market, { ...marketOptions(input), expectedTradeDate: old.evaluationDate }).status, 'PASS', 'setup: valid baseline in prior market');
  const docs = await actionDocuments(officialBodies(input), input, { twseListings: [{ code: row.code, name: row.name, date: '115.10.13', note: '櫃轉市' }] });
  return { old, input, row, docs };
}
async function completeTransfer(root, fixture = null) {
  const { old, input, row, docs } = fixture ?? await transferFixture(); const args = admissionArgs(input, old.market, root); const requests = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, requests) });
  assert.equal(requests.filter(url => url === TWSE_NEW_LISTING_URL).length, 1);
  const events = admitted.resolvedEvents.filter(event => event.code === row.code && event.kind === 'market-transfer'); assert.equal(events.length, 1);
  assert.ok(admitted.validationContext, 'genuine admission must return its live validation context, not downgrade to legacy');
  const provider = []; const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, provider) });
  assert.equal(snapshot.stocks.find(item => item.code === row.code).market, 'TWSE');
  assert.equal(snapshot.events.filter(event => event.code === row.code && event.kind === 'market-transfer').length, 1);
  assert.ok(snapshot.officialContext); assert.equal(validateMarket(snapshot, marketOptions(input, old.market, root)).status, 'PASS');
  return { input, baseline: old.market, args, admitted, snapshot, row };
}
test('S2 new confirmed-format TWSE transfer real live admission reaches safety probe ' + label(transferDate), () => sandbox(async root => {
  const { old, input, docs } = await transferFixture(); await installBaseline(root, baselineInput(old));
  assertAdmissionProbe(await runFake(root, input, docs), docs.keys());
}));
test('S2 new TWSE transfer genuine admission feeds complete direct ingest without refetch ' + label(transferDate), () => sandbox(async root => {
  const { args, admitted } = await completeTransfer(root);
  const stripped = structuredClone(admitted); delete stripped.validationContext;
  await rejectsBeforeProvider(args, stripped);
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null, 'direct ingest only, no runLive success');
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
}));
for (const mode of ['unknown note', 'invalid effective date', 'contradictory listing and transfer', 'all actions unavailable']) {
  test('S2 real live action failure ' + mode + ' is typed/free ' + label(transferDate), () => sandbox(async root => {
    const fixture = await transferFixture();
    // Positive control in a DIFFERENT root: never warm live replay with provider
    // success bytes. Otherwise the second runLive could bypass safety user_info.
    await completeTransfer(join(root, 'positive-control'), fixture);
    const { old, input, row, docs } = fixture; await installBaseline(root, baselineInput(old));
    const rows = [{ code: row.code, name: row.name, date: mode === 'invalid effective date' ? '115.10.32' : '115.10.13', note: mode === 'unknown note' ? '未確認語意' : '櫃轉市' }];
    if (mode === 'contradictory listing and transfer') rows.push({ code: row.code, name: row.name, date: '115.10.13', note: '' });
    docs.set(TWSE_NEW_LISTING_URL, await twseDocument(rows));
    const unavailable = mode === 'all actions unavailable' ? new Set(officialActionUrls(input.evaluationDate)) : new Set();
    const result = await runFake(root, input, docs, { unavailable }); assertFreeStop(result);
    assert.ok(result.requests.some(item => item.url === TWSE_NEW_LISTING_URL), 'must actually read the action transport, not pass by refusing every new transfer');
  }));
}
test('S2 semantic action failure persists second-attempt pending alert/deadline/reader ' + label(transferDate), () => sandbox(async root => {
  const fixture = await transferFixture(); await completeTransfer(join(root, 'positive-control'), fixture);
  const { old, input, row, docs } = fixture; await installBaseline(root, baselineInput(old));
  docs.set(TWSE_NEW_LISTING_URL, await twseDocument([{ code: row.code, name: row.name, date: '115.10.13', note: '未確認語意' }]));
  const first = await runFake(root, input, docs); assertFreeStop(first);
  assert.equal(first.status.consecutiveFailures, 1); assert.equal(first.status.notificationPending, false);
  const firstFinish = await readFile(join(root, 'runs/attempts', first.report.attemptId + '-finish.json'));
  const second = await runFake(root, input, docs); assertFreeStop(second);
  assert.notEqual(second.report.attemptId, first.report.attemptId);
  assert.equal(second.status.consecutiveFailures, 2); assert.equal(second.status.notificationPending, true);
  assert.equal(second.status.lastFailure.reasonCode, 'G-DATA-03');
  const pending = JSON.parse(await readFile(join(root, 'notifications/pending.json'), 'utf8'));
  assert.equal(pending.reasonCode, 'G-DATA-03'); assert.equal(pending.failures, 2);
  assert.deepEqual(await readFile(join(root, 'runs/attempts', first.report.attemptId + '-finish.json')), firstFinish);
  assert.ok(second.requests.some(item => item.url === TWSE_NEW_LISTING_URL), 'semantic action source really reached');
}));

for (const [name, mutate] of [
  ['profile identity', a => { a.profiles[0].name = 'synthetic injected identity'; }],
  ['official Map value', a => { const [code] = a.official.TWSE.keys(); a.official.TWSE.set(code, '101'); }],
  ['receipt set', a => { a.resolvedEvents.push({ code: '9999', date: '2026-10-12', kind: 'listing' }); }],
  ['raw hash bindings', a => { a.rawSha256['universe-TWSE'] = '0'.repeat(64); }],
  ['sample seed', a => { a.sample.seed = '0'.repeat(64); }],
  ['sample membership', a => { a.sample.codes.pop(); }]
]) test('S2 mutated genuine admission ' + name + ' rejects before provider ' + label('2026-10-12'), () => sandbox(async root => {
  const { args, admitted } = await genuineAdmission(root);
  const changed = structuredClone(admitted); mutate(changed);
  await rejectsBeforeProvider(args, changed);
}));
test('S2 original admission Map mutation rejects even with original object identity ' + label('2026-10-12'), () => sandbox(async root => {
  const { args, admitted } = await genuineAdmission(root);
  const code = admitted.profiles.find(row => row.market === 'TWSE').code;
  admitted.official.TWSE.set(code, '101');
  assert.equal(admitted.official.TWSE.get(code), '101', 'setup: original Map really mutated, not only a detached clone');
  await rejectsBeforeProvider(args, admitted);
}));
test('S2 genuine admission cross-day rejects before first provider ' + label('2026-10-12'), () => sandbox(async root => {
  const { input, args, admitted } = await genuineAdmission(root);
  let next = offsetDate(input.evaluationDate, 1); while (!isTradeDate(next, input.calendar)) next = offsetDate(next, 1);
  assert.notEqual(next, input.evaluationDate);
  await rejectsBeforeProvider({ ...args, tradeDate: next }, admitted);
}));
test('S2 genuine admission cross-baseline same date/universe different valid bytes rejects ' + label('2026-10-12'), () => sandbox(async root => {
  const { input, args, baseline, admitted } = await genuineAdmission(root); const changed = structuredClone(baseline);
  const row = changed.stocks.find(row => row.code === noncriticalTwse(input).code); row.close = '101'; reindex(changed, input);
  assert.equal(changed.tradeDate, baseline.tradeDate); assert.equal(changed.universe.sha256, baseline.universe.sha256);
  assert.notEqual(canonicalJson(changed), canonicalJson(baseline));
  assert.equal(validateMarket(changed, { ...marketOptions(input), expectedTradeDate: changed.tradeDate }).status, 'PASS', 'setup: not malformed-baseline rejection');
  await rejectsBeforeProvider({ ...args, baseline: changed }, admitted);
}));
test('S2 genuine admission changed critical validation policy rejects before provider ' + label('2026-10-12'), () => sandbox(async root => {
  const { args, admitted } = await genuineAdmission(root);
  await rejectsBeforeProvider({ ...args, criticalCodes: args.criticalCodes.slice(1) }, admitted);
}));
test('S2 genuine admission cannot move to another absolute data root ' + label('2026-10-12'), () => sandbox(async root => {
  const { args, admitted } = await genuineAdmission(root); const other = join(root, 'other-trust-root');
  await mkdir(other); await rejectsBeforeProvider({ ...args, root: other }, admitted);
}));
async function mutateCas(root, hash, mode) {
  assert.match(hash, /^[a-f0-9]{64}$/);
  const path = join(root, 'raw', hash + '.json.gz'); const original = gunzipSync(await readFile(path));
  if (mode === 'raw bytes') await writeFile(path, gzipSync(Buffer.from(original.toString('utf8') + ' ')));
  else if (mode === 'missing CAS') await rm(path);
  else {
    const names = await readdir(join(root, 'indices')); let changed = 0;
    for (const name of names) {
      const indexPath = join(root, 'indices', name); const bytes = await readFile(indexPath); const index = JSON.parse(bytes);
      if (index.sha256 !== hash) continue;
      if (mode === 'index URL') index.url += '&synthetic-injection=1'; else index.bytes++;
      const replacement = canonicalJson(index);
      await rm(indexPath); await writeFile(join(root, 'indices', sha256(replacement) + '.json'), replacement); changed++;
    }
    assert.ok(changed > 0, 'setup: mutate actual fetchJson-generated index, even with correct new filename hash');
  }
}
for (const mode of ['raw bytes', 'index URL', 'index length', 'missing CAS']) {
  test('S2 genuine admission CAS mutation ' + mode + ' rejects before provider ' + label('2026-10-12'), () => sandbox(async root => {
    const { args, admitted } = await genuineAdmission(root);
    await mutateCas(root, admitted.rawSha256['universe-TWSE'], mode);
    await rejectsBeforeProvider(args, admitted);
  }));
}
test('S2 genuine fetchJson/storeRaw preserves exact synthetic bytes and program-derived date labels', () => sandbox(async root => {
  const bytes = Buffer.from(' { "synthetic": true, "data": [] }\n'); const requests = [];
  const fetched = await fetchJson(TWSE_NEW_LISTING_URL, { root, fetchImpl: async (url, init) => {
    requests.push(String(url)); assert.equal(init.headers.Authorization, undefined); return new Response(bytes);
  } });
  assert.deepEqual(requests, [TWSE_NEW_LISTING_URL]);
  assert.equal(fetched.sourceBytes, bytes.toString('utf8')); assert.equal(fetched.rawSha256, sha256(bytes));
  assert.equal(await verifyRawReceipt({ root, ...fetched }), true);
  assert.deepEqual(gunzipSync(await readFile(join(root, 'raw', fetched.rawSha256 + '.json.gz'))), bytes);
  const date = new Date(fetched.fetchedAt).toISOString().slice(0, 10);
  const dateLabel = label(date); assert.match(dateLabel, /^\d{4}-\d{2}-\d{2}\([A-Z][a-z]{2}\)$/);
  console.log(JSON.stringify({ case: 'S2 synthetic CAS bytes only; not external market data', date: dateLabel }));
}));

// R3 saved consumer: controller supplies root, never serialized options/snapshot.
// Import query creates a new market-ingest instance, not an entire fresh process.
// R4's separate child-Node cases below additionally exercise process persistence.
async function saveConsumer(root, item) {
  const options = marketOptions(item.input, item.baseline); delete options.evidenceRoot;
  const path = join(root, 'consumer.json');
  await writeFile(path, JSON.stringify({ snapshot: item.snapshot, options }), { mode: 0o600 });
  const saved = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(canonicalJson(saved.snapshot), canonicalJson(item.snapshot));
  assert.equal(saved.options.evidenceRoot, undefined);
  return { path, ...saved };
}
async function loadConsumer(path, evidenceRoot) {
  const saved = JSON.parse(await readFile(path, 'utf8'));
  const loader = await import(new URL('./market-ingest.mjs?s2-saved-loader=' + sha256(path), import.meta.url).href);
  return { ...saved, result: loader.validateMarket(saved.snapshot, { ...saved.options, evidenceRoot }) };
}
async function completeIpo(root, market = 'TWSE') {
  const input = await approvedInput(); const row = market === 'TWSE' ? noncriticalTwse(input) : noncriticalTpex(input);
  const baseline = coreFixture('2026-10-08').market;
  baseline.stocks = baseline.stocks.filter(item => item.code !== row.code); reindex(baseline, input);
  const docs = officialBodies(input); const profile = profileFor(docs, row);
  if (market === 'TWSE') profile.上市日期 = '20261012';
  else { profile.DateOfListing = '115/10/12'; profile.Date = '1151013'; }
  const args = admissionArgs(input, baseline, root);
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) });
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, []) });
  assert.equal(validateMarket(snapshot, marketOptions(input, baseline, root)).status, 'PASS', 'positive: IPO completes direct ingest with the same trusted context');
  assert.ok(snapshot.officialContext, 'positive must be live, not the explicit legacy path');
  assert.equal(snapshot.events.filter(event => event.code === row.code && event.kind === 'listing').length, 1);
  assert.equal(snapshot.universe.added.filter(event => event.code === row.code).length, 1);
  assert.equal(snapshot.universe.added.find(event => event.code === row.code).date, input.evaluationDate, 'listing effective date, not profile Date observation');
  return { input, baseline, args, admitted, snapshot, row };
}
for (const scenario of ['unchanged', 'IPO', 'transfer']) {
  test('S2 R3 trusted JSON snapshot reload and new loader positive ' + scenario + ' ' + label(scenario === 'transfer' ? transferDate : '2026-10-12'), () => sandbox(async root => {
    const item = scenario === 'unchanged' ? await genuineAdmission(root) : scenario === 'IPO' ? await completeIpo(root) : await completeTransfer(root);
    assert.ok(item.snapshot.officialContext, 'all live admissions, including unchanged membership, retain trusted context');
    const saved = await saveConsumer(root, item);
    if (scenario === 'IPO') assert.notEqual(saved.snapshot.events.find(event => event.code === item.row.code), saved.snapshot.universe.added.find(event => event.code === item.row.code), 'JSON copies are distinct objects; logical identity must survive');
    assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  }));
}
test('S2 R3 assemble forwards trusted evidenceRoot after IPO JSON reload ' + label('2026-10-12'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  const result = assemble({ ...item.input, market: saved.snapshot, baseline: null, marketBaseline: saved.options.baseline, evidenceRoot: root });
  assert.equal(result.assembled.schema, 'imap.assembled/v1'); assert.ok(result.gates.includes('G-DATA-03'));
  assert.throws(() => assemble({ ...item.input, market: saved.snapshot, baseline: null, marketBaseline: saved.options.baseline }), gate03, 'approval repository root cannot stand in for evidenceRoot');
}));
for (const scenario of ['unchanged', 'IPO']) {
  test('S2 R3 deleting persisted live context cannot select legacy ' + scenario + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = scenario === 'unchanged' ? await genuineAdmission(root) : await completeIpo(root);
    assert.ok(item.snapshot.officialContext);
    const saved = await saveConsumer(root, item); assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
    delete saved.snapshot.officialContext;
    await writeFile(saved.path, JSON.stringify({ snapshot: saved.snapshot, options: saved.options }));
    await assert.rejects(loadConsumer(saved.path, root), gate03, 'actual persisted consumer must not downgrade live data to legacy');
    const stripped = structuredClone(item.admitted); delete stripped.validationContext;
    await rejectsBeforeProvider(item.args, stripped);
  }));
}
test('S2 R3 caller-chosen root and snapshot root hints cannot authorize a copied ledger ' + label('2026-10-12'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  const other = join(root, 'caller-chosen-root'); await mkdir(other);
  for (const dir of ['raw', 'indices', 'official-admissions']) await cp(join(root, dir), join(other, dir), { recursive: true });
  const changed = structuredClone(saved.snapshot);
  changed.officialContext.evidenceRoot = root; changed.officialContext.root = root;
  assert.throws(() => validateMarket(changed, { ...saved.options, evidenceRoot: other }), gate03, 'snapshot hints cannot override controller root');
  assert.throws(() => validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: other }), gate03, 'copied genuine state cannot silently rebind its root');
}));
test('S2 R3 trusted JSON snapshot requires root and matching baseline ' + label('2026-10-12'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  assert.throws(() => validateMarket(saved.snapshot, saved.options), gate03, 'persisted snapshot is not its own authority');
  assert.throws(() => validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: root, baseline: null }), gate03, 'removing the baseline must not skip trusted validation');
  const changed = structuredClone(saved.snapshot); changed.officialContext.contextRef = '0'.repeat(64);
  assert.throws(() => validateMarket(changed, { ...saved.options, evidenceRoot: root }), gate03);
}));
for (const mode of ['raw bytes', 'index URL', 'index length', 'missing CAS']) {
  test('S2 R3 persisted snapshot reopens CAS ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await completeIpo(root); const saved = await saveConsumer(root, item);
    assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
    await mutateCas(root, item.admitted.rawSha256['universe-TWSE'], mode);
    await assert.rejects(loadConsumer(saved.path, root), gate03, 'static consumer must re-open actual CAS/index, not trust ledger selfhash only');
  }));
}
test('S2 R3 genuine persisted full snapshot can be next-day baseline at safety user_info ' + label('2026-10-13'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  const inputWithLive = { ...item.input, market: saved.snapshot, marketBaseline: item.baseline, evidenceRoot: root };
  await installBaseline(root, baselineInput(inputWithLive));
  const input = await approvedInput('2026-10-13'); const docs = officialBodies(input);
  // completeIpo never ingests filings; next-day endpoints also differ, so no
  // complete replay can bypass the safety quota probe. FinMind remains 503.
  assertAdmissionProbe(await runFake(root, input, docs), docs.keys());
}));

// Reverse transfer, both delistings, TPEx IPO: synthetic rows, confirmed fields.
async function removalOrReverseFixture(mode) {
  const input = await approvedInput(transferDate); const old = await approvedInput();
  const row = mode === 'TPEx delisting' ? noncriticalTpex(input) : noncriticalTwse(input);
  if (mode === 'reverse') { row.market = 'TPEx'; reindex(input.market, input); }
  else { input.market.stocks = input.market.stocks.filter(item => item.code !== row.code); reindex(input.market, input); }
  const docs = officialBodies(input);
  const twseDelistings = mode === 'TPEx delisting' ? [] : [{ Code: row.code, Company: row.name, DelistingDate: '115/10/13' }];
  const { doc: tpex } = await originalDocument('tpex-2026-page0.json');
  const tpexDelistings = mode === 'TPEx delisting' ? [[row.code, row.name, '115-10-13', tpex.tables[0].data[0][3], tpex.tables[0].data[0][4]]] : [];
  if (mode === 'reverse') { const p = profileFor(docs, row); p.DateOfListing = '115/10/13'; p.Date = '1151014'; }
  await actionDocuments(docs, input, { twseDelistings, tpexDelistings });
  return { input, old, row, docs };
}
async function completeRemovalOrReverse(root, fixture) {
  const { input, old, row, docs } = fixture;
  const args = admissionArgs(input, old.market, root); const officialRequests = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, officialRequests) });
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, []) });
  assert.equal(validateMarket(snapshot, marketOptions(input, old.market, root)).status, 'PASS');
  const kind = input.market.stocks.some(item => item.code === row.code) ? 'market-transfer' : 'delisting';
  const events = snapshot.events.filter(event => event.code === row.code && event.kind === kind);
  assert.equal(events.length, 1); assert.equal(events[0].date, transferDate);
  assert.ok(snapshot.officialContext);
  if (kind === 'market-transfer') {
    assert.equal(events[0].record.fromMarket, 'TWSE'); assert.equal(events[0].record.toMarket, 'TPEx');
    assert.equal(snapshot.stocks.find(item => item.code === row.code).market, 'TPEx');
    assert.equal(snapshot.universe.removed.filter(event => event.code === row.code).length, 0, 'reverse transfer is not a second delisting');
  } else {
    assert.equal(snapshot.stocks.some(item => item.code === row.code), false);
    assert.equal(snapshot.universe.removed.filter(event => event.code === row.code).length, 1);
  }
  return { input, baseline: old.market, args, admitted, snapshot, row, officialRequests };
}
for (const mode of ['reverse', 'TWSE delisting', 'TPEx delisting']) {
  test('S2 R3 confirmed formats complete direct ingest and JSON reload ' + mode + ' ' + label(transferDate), () => sandbox(async root => {
    const item = await completeRemovalOrReverse(root, await removalOrReverseFixture(mode));
    const saved = await saveConsumer(root, item); assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
    await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
  }));
}
test('S2 R3 TPEx IPO uses DateOfListing not observation Date ' + label('2026-10-12'), () => sandbox(async root => {
  const item = await completeIpo(root, 'TPEx'); const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
}));
for (const mode of ['observation only', 'malformed ROC', 'contradictory TWSE listing']) {
  test('S2 R3 reverse evidence failure after complete control ' + mode + ' ' + label(transferDate), () => sandbox(async root => {
    const fixture = await removalOrReverseFixture('reverse');
    await completeRemovalOrReverse(join(root, 'positive-control'), fixture);
    const { input, old, row, docs } = fixture; const profile = profileFor(docs, row);
    if (mode === 'observation only') { delete profile.DateOfListing; profile.Date = '1151013'; }
    if (mode === 'malformed ROC') profile.DateOfListing = '115/10/32';
    if (mode === 'contradictory TWSE listing') docs.set(TWSE_NEW_LISTING_URL, await twseDocument([{ code: row.code, name: row.name, date: '115.10.13', note: '' }]));
    const requests = [];
    await assert.rejects(admitOfficialMarket({ ...admissionArgs(input, old.market, join(root, 'negative')), fetchImpl: exactOfficialTransport(docs, requests) }), gate03);
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
  }));
}

// Original-byte controls are format evidence, not external market-data claims.
test('S2 R3 immutable originals confirm year ALL page envelopes and profile date fields ' + label('2026-10-23'), async () => {
  const initial = (await originalDocument('tpex-all-page0.json')).doc;
  const next = (await originalDocument('tpex-all-page1.json')).doc;
  const last = (await originalDocument('tpex-all-last.json')).doc;
  assert.deepEqual(initial.tables[0].fields, ['股票代號', '公司名稱', '終止上櫃日期', '終止上櫃原因', '公司資料網址']);
  assert.equal(initial.date, 'ALL'); assert.equal(initial.tables[0].totalCount, 583); assert.equal(initial.tables[0].data.length, 10);
  assert.equal(next.tables, undefined); assert.equal(next.data.length, 10); assert.equal(next.totalCount, 583);
  assert.equal(last.tables, undefined); assert.equal(last.data.length, 3); assert.equal(last.totalCount, 583);
  const profile = (await originalDocument('tpex-profile.json')).doc;
  assert.ok(Array.isArray(profile) && profile.length > 0);
  assert.ok(profile.some(row => typeof row.DateOfListing === 'string' && typeof row.Date === 'string'), 'exact official profile has two distinct date fields');
});
test('S2 R3 real TWSE delisting original parses ROC dates ' + label('2026-10-23'), async () => {
  const { doc, source } = await originalDocument('twse-delisted.json');
  // The endpoint also contains six-digit DRs, outside this four-digit universe.
  // Preserve the full exact original, but compare only the relevant population.
  const expected = doc.filter(row => /^\d{4}$/.test(String(row.Code)));
  const parsed = parseOfficialMigrations(source);
  const relevant = parsed.filter(row => /^\d{4}$/.test(row.code));
  assert.equal(relevant.length, expected.length);
  for (const original of expected) {
    const row = relevant.find(row => row.code === original.Code && row.officialRow.DelistingDate === original.DelistingDate); assert.ok(row);
    const [year, month, day] = original.DelistingDate.split('/');
    assert.equal(row.date, String(Number(year) + 1911) + '-' + month + '-' + day);
    assert.equal(row.kind, 'delisting'); assert.equal(row.fromMarket, 'TWSE');
    assert.match(label(row.date), /^\d{4}-\d{2}-\d{2}\([A-Z][a-z]{2}\)$/);
  }
});
test('S2 R3 malformed TWSE ROC date rejects after known-format positive ' + label('2026-10-13'), async () => {
  const sourceBytes = JSON.stringify([{ Code: '9999', Company: 'synthetic only', DelistingDate: '115/10/13' }]);
  const source = { url: TWSE_DELISTING_URL, sourceBytes, rawSha256: sha256(sourceBytes), fetchedAt: '2026-10-13T01:00:00.000Z', provenance: 'controlled-cas/v1' };
  assert.equal(parseOfficialMigrations(source)[0].date, transferDate);
  const badBytes = sourceBytes.replace('115/10/13', '115/10/32');
  assert.throws(() => parseOfficialMigrations({ ...source, sourceBytes: badBytes, rawSha256: sha256(badBytes) }), gate03);
});
for (const year of ['2025', '2026']) {
  test('S2 R3 actual initial year action response exact CAS ' + label(year + '-10-23'), () => sandbox(async root => {
    const date = year + '-10-23'; const docs = new Map();
    docs.set(TWSE_NEW_LISTING_URL, await twseDocument([])); docs.set(TWSE_DELISTING_URL, []);
    const original = await originalDocument('tpex-' + year + '-page0.json');
    const url = officialActionUrls(date).find(url => url.startsWith(TPEX_DELISTING_URL)); assert.ok(url);
    const requests = []; const synthetic = exactOfficialTransport(docs, requests);
    const sources = await fetchOfficialActionSources({ tradeDate: date, root, fetchImpl: async (requested, init) => {
      if (String(requested) !== url) return synthetic(requested, init);
      requests.push(String(requested)); assert.equal(init?.headers?.Authorization, undefined);
      return new Response(original.source.sourceBytes); // exact original, never reserialized
    } });
    assert.deepEqual(requests.slice().sort(), officialActionUrls(date).slice().sort());
    const fetched = sources.find(source => source.url === url); assert.ok(fetched);
    assert.equal(fetched.sourceBytes, original.source.sourceBytes);
    assert.equal(fetched.rawSha256, original.source.rawSha256);
    for (const source of sources) assert.equal(await verifyRawReceipt({ root, ...source }), true);
  }));
}

// Existing real fetchOfficialActionSources seam; no guessed paging API export.
// 13 synthetic records use confirmed initial tables[0] and next top-level data;
// not a collected 583-row official replay, nor a live fallback.
async function pagedTransport(mode, requests) {
  const first = (await originalDocument('tpex-all-page0.json')).doc;
  const next = (await originalDocument('tpex-all-page1.json')).doc;
  const seed = [...first.tables[0].data, ...next.data.slice(0, 3)];
  const rows = seed.map(row => { const copy = [...row]; copy[2] = '115-10-13'; return copy; });
  const initial = await tpexInitial(rows.slice(0, 10), '2026', rows.length);
  const following = { ...next, date: '2026', totalCount: rows.length, data: rows.slice(10) };
  const emptyListing = await twseDocument([]);
  return async (url, init) => {
    url = String(url); requests.push(url); assert.equal(init?.headers?.Authorization, undefined);
    assert.equal(finmindHost(new URL(url).hostname), false);
    if (url === TWSE_NEW_LISTING_URL) return response(emptyListing);
    if (url === TWSE_DELISTING_URL) return response([]);
    const u = new URL(url); assert.equal(u.origin + u.pathname, TPEX_DELISTING_URL, 'setup: actual action endpoint');
    for (const key of u.searchParams.keys()) assert.ok(['code', 'date', 'reason', 'response', 'paging-offset', 'paging-size', 'paging-table', 'paging-order', 'paging-dir'].includes(key), 'setup: unknown query contract ' + key);
    assert.equal(u.searchParams.get('date'), '2026'); assert.equal(u.searchParams.get('response'), 'json');
    if (u.searchParams.has('code')) assert.equal(u.searchParams.get('code'), '');
    if (u.searchParams.has('reason')) assert.equal(u.searchParams.get('reason'), '-1');
    const offset = Number(u.searchParams.get('paging-offset') ?? 0);
    assert.ok(offset === 0 || offset === 10, 'setup: bounded observed paging-offset contract');
    if (u.searchParams.has('paging-size')) assert.equal(u.searchParams.get('paging-size'), '10');
    if (offset === 0) return response(initial);
    assert.equal(u.searchParams.get('paging-table'), '0'); assert.equal(u.searchParams.get('paging-order'), '0'); assert.equal(u.searchParams.get('paging-dir'), 'asc');
    if (mode === 'missing page') return response({ synthetic: 'declared page unavailable' }, 503);
    const page = structuredClone(following);
    if (mode === 'duplicate page') page.data = rows.slice(0, 3);
    if (mode === 'wrong year') page.date = '2025';
    if (mode === 'malformed ROC row') page.data[0][2] = '115-10-32';
    if (mode === 'unknown schema') { page.rows = page.data; delete page.data; }
    return response(page);
  };
}
async function completePages(root) {
  const requests = [];
  const sources = await fetchOfficialActionSources({ tradeDate: transferDate, root, fetchImpl: await pagedTransport('complete', requests) });
  const pages = requests.filter(url => url.startsWith(TPEX_DELISTING_URL));
  assert.deepEqual(pages.map(url => Number(new URL(url).searchParams.get('paging-offset') ?? 0)), [0, 10], 'fetch actual next page once, not reject all paged documents');
  assert.equal(sources.filter(source => source.url.startsWith(TPEX_DELISTING_URL)).length, 2, 'preserve each exact page receipt, no concatenated fake raw');
  for (const source of sources) assert.equal(await verifyRawReceipt({ root, ...source }), true);
  return { sources, requests };
}
// R4 placement correction: collector owns completeness/CAS, not civil-date
// semantics. Put the removed synthetic stock on page two, and exercise the real
// admission/parser and runLive, with a complete semantic positive before mutation.
// These are synthetic response documents, never merged/rehashed official raw.
async function pagedAdmissionFixture(mode) {
  const fixture = await removalOrReverseFixture('TPEx delisting');
  const initialUrl = officialActionUrls(transferDate).find(url => url.startsWith(TPEX_DELISTING_URL));
  assert.ok(initialUrl, 'setup: actual exported current-year action URL');
  const next = new URL(initialUrl);
  for (const [key, value] of Object.entries({ 'paging-offset': '10', 'paging-size': '10', 'paging-table': '0', 'paging-order': '0', 'paging-dir': 'asc' })) next.searchParams.set(key, value);
  const transport = await pagedTransport(mode, []);
  for (const url of [initialUrl, next.href]) {
    const doc = await (await transport(url)).json(); // local synthetic fixture builder, no HTTP
    if (url === next.href) {
      doc.data[0][0] = fixture.row.code; doc.data[0][1] = fixture.row.name;
      assert.equal(doc.data[0][2], mode === 'malformed ROC row' ? '115-10-32' : '115-10-13');
    }
    fixture.docs.set(url, doc);
  }
  return fixture;
}
test('S2 R3 confirmed initial and top-data paging completes with per-page CAS ' + label(transferDate), () => sandbox(async root => { await completePages(root); }));
for (const mode of ['missing page', 'duplicate page', 'wrong year', 'malformed ROC row', 'unknown schema']) {
  test('S2 R3 action paging failure after complete control ' + mode + ' ' + label(transferDate), () => sandbox(async root => {
    await completePages(join(root, 'positive-control'));
    const requests = [];
    if (mode === 'malformed ROC row') {
      const good = await pagedAdmissionFixture('complete');
      await completeRemovalOrReverse(join(root, 'semantic-positive-control'), good);
      await sandbox(async liveRoot => {
        await installBaseline(liveRoot, baselineInput(good.old));
        assertAdmissionProbe(await runFake(liveRoot, good.input, good.docs), good.docs.keys());
      });
      const bad = await pagedAdmissionFixture(mode);
      await assert.rejects(admitOfficialMarket({ ...admissionArgs(bad.input, bad.old.market, join(root, 'negative')), fetchImpl: exactOfficialTransport(bad.docs, requests) }), gate03, 'typed semantic/completeness failure, not arbitrary STOP');
      await sandbox(async liveRoot => {
        await installBaseline(liveRoot, baselineInput(bad.old));
        const result = await runFake(liveRoot, bad.input, bad.docs); assertFreeStop(result);
        assert.ok(result.requests.some(row => new URL(row.url).searchParams.get('paging-offset') === '10'), 'live semantic consumer actually reads malformed page');
      });
    } else {
      await assert.rejects(fetchOfficialActionSources({ tradeDate: transferDate, root: join(root, 'negative'), fetchImpl: await pagedTransport(mode, requests) }), gate03, 'typed semantic/completeness failure, not arbitrary STOP');
    }
    assert.ok(requests.some(url => new URL(url).searchParams.get('paging-offset') === '10'), 'actual failing page reached');
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
  }));
}

// R4: genuine independent Node processes, not query imports. No test file is
// imported by the child. Controller supplies the validator URL and optional
// evidenceRoot separately from the saved, untrusted JSON. No ambient NODE_OPTIONS,
// credentials, test runner flags, or successful transport reach the child.
import { spawnSync } from 'node:child_process';
const freshValidatorUrl = new URL('./market-ingest.mjs', import.meta.url).href;
const freshValidatorProgram = `
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
let networkRequests = 0;
globalThis.fetch = async () => { networkRequests++; throw new Error('S2 fresh consumer forbids network'); };
let phase = 'setup';
let envelope = { schema: 'imap.s2-fresh-consumer/v1', pid: process.pid, execPath: process.execPath };
try {
  const config = JSON.parse(readFileSync(0, 'utf8'));
  const bytes = readFileSync(config.path);
  const saved = JSON.parse(bytes);
  const loader = await import(config.validatorUrl);
  envelope.validatorUrl = config.validatorUrl;
  envelope.consumerSha256 = createHash('sha256').update(bytes).digest('hex');
  const options = { ...saved.options };
  if (Object.hasOwn(config, 'evidenceRoot')) options.evidenceRoot = config.evidenceRoot;
  phase = 'validation';
  try { envelope.outcome = { kind: 'returned', result: loader.validateMarket(saved.snapshot, options) }; }
  catch (error) { envelope.outcome = { kind: 'rejected', name: error.name, code: error.code }; }
} catch (error) {
  envelope.outcome = { kind: 'setup-error', name: error.name, code: error.code };
}
process.stdout.write(JSON.stringify({ ...envelope, phase, networkRequests }));
`;
async function freshConsumer(path, evidenceRoot) {
  const bytes = await readFile(path);
  const child = spawnSync(process.execPath, ['--input-type=module', '--eval', freshValidatorProgram], {
    input: JSON.stringify({ path, validatorUrl: freshValidatorUrl, ...(evidenceRoot === undefined ? {} : { evidenceRoot }) }),
    encoding: 'utf8', env: { TZ: 'UTC', LANG: 'C' }, shell: false,
    timeout: 30000, maxBuffer: 1024 * 1024
  });
  assert.equal(child.error, undefined, 'setup: child Node must start/finish without timeout or buffer overflow');
  assert.equal(child.signal, null, 'setup: no child signal');
  assert.equal(child.status, 0, 'setup: child exit must be clean, not an accepted product rejection: ' + child.stderr);
  assert.equal(child.stderr, '', 'setup: unexpected child diagnostics');
  const result = JSON.parse(child.stdout);
  assert.equal(result.schema, 'imap.s2-fresh-consumer/v1');
  assert.ok(Number.isInteger(result.pid) && result.pid > 0 && result.pid !== process.pid, 'actual child OS process, not a new module instance');
  assert.equal(result.execPath, process.execPath);
  assert.equal(result.validatorUrl, freshValidatorUrl, 'true validator import without query string');
  assert.equal(result.consumerSha256, sha256(bytes), 'child reads the exact persisted JSON bytes');
  assert.equal(result.phase, 'validation', 'setup/import/read error is not a product counterexample: ' + JSON.stringify(result));
  assert.equal(result.networkRequests, 0, 'static consumer needs no transport, including FinMind');
  return result.outcome;
}
async function assertFreshPass(path, root) {
  const outcome = await freshConsumer(path, root);
  assert.equal(outcome.kind, 'returned', 'genuine persisted positive must validate in another process: ' + JSON.stringify(outcome));
  assert.equal(outcome.result?.status, 'PASS');
}
async function assertFreshReject(path, root) {
  assert.deepEqual(await freshConsumer(path, root), { kind: 'rejected', name: 'GateError', code: 'G-DATA-03' }, 'fresh true consumer must reject with G-DATA-03, not arbitrary error/STOP');
}
for (const scenario of ['unchanged', 'IPO']) {
  test('S2 R4 fresh Node persisted positive ' + scenario + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = scenario === 'unchanged' ? await genuineAdmission(root) : await completeIpo(root);
    assert.ok(item.snapshot.officialContext);
    const saved = await saveConsumer(root, item);
    await assertFreshPass(saved.path, root);
  }));
}
test('S2 R4 fresh Node persisted IPO missing root ' + label('2026-10-12'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  await assertFreshPass(saved.path, root);
  await assertFreshReject(saved.path, undefined);
}));
test('S2 R4 fresh Node persisted IPO removed baseline ' + label('2026-10-12'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  await assertFreshPass(saved.path, root);
  delete saved.options.baseline;
  await writeFile(saved.path, JSON.stringify({ snapshot: saved.snapshot, options: saved.options }));
  await assertFreshReject(saved.path, root);
}));
for (const scenario of ['unchanged', 'IPO']) {
  test('S2 R4 fresh Node persisted deleted context ' + scenario + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = scenario === 'unchanged' ? await genuineAdmission(root) : await completeIpo(root);
    assert.ok(item.snapshot.officialContext);
    const saved = await saveConsumer(root, item); await assertFreshPass(saved.path, root);
    delete saved.snapshot.officialContext;
    await writeFile(saved.path, JSON.stringify({ snapshot: saved.snapshot, options: saved.options }));
    await assertFreshReject(saved.path, root);
  }));
}
for (const mode of ['raw bytes', 'index URL', 'index length', 'missing CAS']) {
  test('S2 R4 fresh Node persisted IPO CAS ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await completeIpo(root); const saved = await saveConsumer(root, item);
    await assertFreshPass(saved.path, root);
    await mutateCas(root, item.admitted.rawSha256['universe-TWSE'], mode);
    await assertFreshReject(saved.path, root);
  }));
}
test('S2 R4 fresh Node persisted IPO copied root ' + label('2026-10-12'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  await assertFreshPass(saved.path, root);
  const other = join(root, 'copied-trust-root'); await mkdir(other);
  for (const dir of ['raw', 'indices', 'official-admissions']) await cp(join(root, dir), join(other, dir), { recursive: true });
  await assertFreshReject(saved.path, other);
}));

// R5 append-only contract regressions. The original 73 cases and all 11 real
// child-Node cases above remain unchanged. No fabricated cross-year full market
// or calendar: the cross-year contract is tested only at the actual action seam.
const actionWindow = { baselineDate: '2025-12-31', tradeDate: '2026-01-05' };
const actionYears = ['2025', '2026'];
function yearActionUrl(year, offset = 0) {
  // Confirmed current source query contract, independently of officialActionUrls.
  const u = new URL(TPEX_DELISTING_URL);
  u.searchParams.set('date', year); u.searchParams.set('response', 'json');
  if (offset) for (const [key, value] of Object.entries({ 'paging-offset': String(offset), 'paging-size': '10', 'paging-table': '0', 'paging-order': '0', 'paging-dir': 'asc' })) u.searchParams.set(key, value);
  return u.href;
}
const windowInitialUrls = [TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, ...actionYears.map(year => yearActionUrl(year))];
function assertWindowUrls() {
  // This is an asserted PRODUCT/API contract, not fixture setup. R4 ignores the
  // agreed optional baselineDate and therefore fails here without any transport.
  const urls = officialActionUrls(actionWindow.tradeDate, { baselineDate: actionWindow.baselineDate });
  assert.deepEqual([...urls].sort(), [...windowInitialUrls].sort(), 'product: required action window includes both years and static TWSE URLs exactly once');
  assert.equal(new Set(urls).size, urls.length);
}
function rocDashed(date) {
  label(date); // Civil validation/weekday is program-derived, not hand epochs.
  return String(Number(date.slice(0, 4)) - 1911) + date.slice(4);
}
async function windowDocuments() {
  const docs = new Map([[TWSE_NEW_LISTING_URL, await twseDocument([])], [TWSE_DELISTING_URL, []]]);
  const nextOriginal = (await originalDocument('tpex-all-page1.json')).doc;
  for (const [yearIndex, year] of actionYears.entries()) {
    const initial = (await originalDocument('tpex-' + year + '-page0.json')).doc;
    assert.deepEqual(initial.tables[0].fields, ['股票代號', '公司名稱', '終止上櫃日期', '終止上櫃原因', '公司資料網址'], 'setup: confirmed per-year header');
    // Synthetic 13 rows per year; unique identities, civil-valid dates all in
    // their requested year. No claim that these are actual historical events.
    const rows = Array.from({ length: 13 }, (_, i) => {
      const date = offsetDate(year + '-01-01', i % 5);
      assert.equal(date.slice(0, 4), year);
      return [String(9700 + yearIndex * 20 + i), 'synthetic window ' + year + '/' + i, rocDashed(date), initial.tables[0].data[0][3], initial.tables[0].data[0][4]];
    });
    docs.set(yearActionUrl(year), { ...initial, date: year, tables: [{ ...initial.tables[0], data: rows.slice(0, 10), totalCount: rows.length }] });
    docs.set(yearActionUrl(year, 10), { ...nextOriginal, date: year, totalCount: rows.length, data: rows.slice(10) });
    assert.equal(docs.get(yearActionUrl(year, 10)).tables, undefined, 'setup: subsequent raw page has NO invented header');
  }
  return docs;
}
async function collectWindow(root, docs, { allowPartial = false, unavailable = new Set() } = {}) {
  const requests = []; const mismatches = [];
  // An unknown URL/auth/network attempt is tracked outside fetchJson catches:
  // even allowPartial must not turn a test transport setup mismatch into PASS.
  const bytes = new Map([...docs].map(([url, doc]) => [url, ' ' + JSON.stringify(doc) + '\n']));
  let sources; let failure;
  try {
    sources = await fetchOfficialActionSources({ ...actionWindow, root, allowPartial, fetchImpl: async (url, init) => {
      url = String(url); requests.push(url);
      if (!bytes.has(url) || finmindHost(new URL(url).hostname) || init?.headers?.Authorization !== undefined) {
        mismatches.push(url); return response({ synthetic: 'test transport contract mismatch' }, 503);
      }
      if (unavailable.has(url)) return response({ synthetic: 'declared required-year/page outage' }, 503);
      return new Response(bytes.get(url));
    } });
  } catch (error) { failure = error; }
  assert.deepEqual(mismatches, [], 'setup/API transport mismatch is not an asserted product rejection; reconcile exact agreed URL contract if Cloud revises it');
  return { sources, failure, requests, bytes };
}
async function completeWindow(root, docs = null, allowPartial = false) {
  assertWindowUrls();
  docs ??= await windowDocuments();
  const result = await collectWindow(root, docs, { allowPartial });
  assert.equal(result.failure, undefined, 'product: complete required cross-year action window must succeed: ' + result.failure?.code);
  const expected = [...docs.keys()].sort();
  assert.deepEqual([...result.requests].sort(), expected, 'product: both initial years, both next pages, static TWSE once');
  assert.deepEqual(result.sources.map(row => row.url).sort(), expected, 'product: every original page remains an individual receipt');
  for (const year of actionYears) {
    assert.deepEqual(result.requests.filter(url => new URL(url).searchParams.get('date') === year).map(url => Number(new URL(url).searchParams.get('paging-offset') ?? 0)), [0, 10], 'product: independent per-year paging closure ' + year);
  }
  for (const source of result.sources) {
    const expectedBytes = result.bytes.get(source.url);
    assert.equal(source.sourceBytes, expectedBytes, 'do not add inherited fields into raw bytes');
    assert.equal(source.rawSha256, sha256(expectedBytes));
    assert.ok(Number.isFinite(Date.parse(source.fetchedAt)));
    assert.equal(await verifyRawReceipt({ root, ...source }), true, 'every year/page URL/hash/time/exact bytes in actual CAS');
    assert.deepEqual(gunzipSync(await readFile(join(root, 'raw', source.rawSha256 + '.json.gz'))), Buffer.from(expectedBytes));
  }
  return result;
}
test('S2 R5 cross-year optional baselineDate URL contract ' + label(actionWindow.baselineDate) + ' -> ' + label(actionWindow.tradeDate), () => {
  assertWindowUrls();
  assert.deepEqual(officialActionUrls(actionWindow.tradeDate).slice().sort(), [TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, yearActionUrl('2026')].sort(), 'omitting baselineDate preserves current-year contract');
  assert.deepEqual(officialActionUrls(actionWindow.tradeDate, { baselineDate: '2026-01-02' }).slice().sort(), officialActionUrls(actionWindow.tradeDate).slice().sort(), 'same-year window is not duplicated');
});
for (const allowPartial of [false, true]) {
  test('S2 R5 complete cross-year actual collector per-year paging and exact CAS allowPartial=' + allowPartial + ' ' + label(actionWindow.tradeDate), () => sandbox(async root => {
    await completeWindow(root, null, allowPartial);
  }));
}
for (const baselineDate of ['2025-02-30', '2025-13-01', '2026-01-06']) {
  test('S2 R5 invalid civil or future action baseline rejects ' + baselineDate + ' before transport', () => sandbox(async root => {
    // Valid contract first; invalid-date strings intentionally have no weekday.
    await completeWindow(join(root, 'positive-control'));
    assert.throws(() => officialActionUrls(actionWindow.tradeDate, { baselineDate }), gate03);
    const requests = []; let failure;
    try { await fetchOfficialActionSources({ ...actionWindow, baselineDate, root: join(root, 'negative'), fetchImpl: async url => { requests.push(String(url)); return response([]); } }); }
    catch (error) { failure = error; }
    assert.ok(gate03(failure), 'product: invalid baseline is typed G-DATA-03');
    assert.deepEqual(requests, [], 'invalid civil window rejected before any transport');
  }));
}
const windowFailures = [
  ['missing prior year', '2025', 0],
  ['incorrect initial year', '2025', 0],
  ['missing second page', '2026', 10],
  ['incorrect second-page year', '2025', 10],
  ['effective row year mismatch', '2025', 10],
  ['contradictory duplicate key', '2026', 10],
  ['malformed second-page ROC', '2025', 10],
  ['second-page total changed', '2026', 10],
  ['second-page schema missing', '2026', 10]
];
for (const [mode, year, offset] of windowFailures) {
  test('S2 R5 cross-year allowPartial cannot swallow ' + mode + ' ' + label(actionWindow.tradeDate), () => sandbox(async root => {
    const docs = await windowDocuments();
    await completeWindow(join(root, 'positive-control'), docs, true);
    const badUrl = yearActionUrl(year, offset); const bad = docs.get(badUrl); const unavailable = new Set();
    if (mode === 'missing prior year' || mode === 'missing second page') unavailable.add(badUrl);
    if (mode === 'incorrect initial year' || mode === 'incorrect second-page year') bad.date = year === '2025' ? '2026' : '2025';
    if (mode === 'effective row year mismatch') bad.data[0][2] = rocDashed('2026-01-02');
    if (mode === 'contradictory duplicate key') { bad.data[0] = [...docs.get(yearActionUrl(year)).tables[0].data[0]]; bad.data[0][1] = 'synthetic conflicting identity'; }
    if (mode === 'malformed second-page ROC') bad.data[0][2] = '114-12-32';
    if (mode === 'second-page total changed') bad.totalCount++;
    if (mode === 'second-page schema missing') { bad.rows = bad.data; delete bad.data; }
    const result = await collectWindow(join(root, 'negative'), docs, { allowPartial: true, unavailable });
    assert.ok(gate03(result.failure), 'product: required-year/page semantic/completeness rejection must be G-DATA-03, not partial success: ' + mode);
    assert.ok(result.requests.includes(badUrl), 'actual mutated/missing required year or page reached');
    assert.equal(result.requests.some(url => finmindHost(new URL(url).hostname)), false);
  }));
}

// R5 semantic strengthening uses the existing current-year full-market fixture,
// not any invented 2025 market/calendar. The removed stock is on top-data page 2.
async function completePagedSemantics(root, fixture = null) {
  fixture ??= await pagedAdmissionFixture('complete');
  const item = await completeRemovalOrReverse(root, fixture);
  const pages = [...fixture.docs.keys()].filter(url => url.startsWith(TPEX_DELISTING_URL));
  assert.equal(pages.length, 2);
  assert.deepEqual(item.officialRequests.slice().sort(), [...fixture.docs.keys()].filter(url => !FILINGS_SOURCES.some(source => source.url === url)).sort(), 'direct admission consumes exact official closure, once per page');
  for (const url of pages) {
    const members = item.snapshot.officialContext.sources.filter(source => source.url === url);
    assert.equal(members.length, 1, 'each unmodified page belongs to trusted admission context');
    const source = { ...members[0], sourceBytes: JSON.stringify(fixture.docs.get(url)) };
    assert.equal(source.rawSha256, sha256(source.sourceBytes));
    assert.equal(await verifyRawReceipt({ root, ...source }), true);
    if (new URL(url).searchParams.get('paging-offset') === '10') assert.equal(JSON.parse(source.sourceBytes).tables, undefined, 'semantic consumer must inherit verified header without rewriting raw page');
  }
  const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS', 'canonical paged receipt survives real JSON reload');
  await sandbox(async liveRoot => {
    await installBaseline(liveRoot, baselineInput(fixture.old));
    assertAdmissionProbe(await runFake(liveRoot, fixture.input, fixture.docs), fixture.docs.keys());
  });
  return { fixture, item, saved };
}
test('S2 R5 paged semantic positive direct ingest reload context CAS and real live safety probe ' + label(transferDate), () => sandbox(async root => {
  await completePagedSemantics(root);
}));
for (const mode of ['malformed ROC', 'wrong year', 'total changed', 'unknown schema', 'contradictory duplicate key', 'effective row year mismatch']) {
  test('S2 R5 paged semantic free live failure after full control ' + mode + ' ' + label(transferDate), () => sandbox(async root => {
    const { fixture } = await completePagedSemantics(join(root, 'positive-control'));
    const pageUrl = [...fixture.docs.keys()].find(url => new URL(url).searchParams.get('paging-offset') === '10');
    assert.ok(pageUrl, 'setup: bounded known second-page URL');
    const firstUrl = [...fixture.docs.keys()].find(url => url.startsWith(TPEX_DELISTING_URL) && !new URL(url).searchParams.has('paging-offset'));
    const page = fixture.docs.get(pageUrl);
    if (mode === 'malformed ROC') page.data[0][2] = '115-10-32';
    if (mode === 'wrong year') page.date = '2025';
    if (mode === 'total changed') page.totalCount++;
    if (mode === 'unknown schema') { page.rows = page.data; delete page.data; }
    if (mode === 'contradictory duplicate key') { page.data[1] = [...fixture.docs.get(firstUrl).tables[0].data[0]]; page.data[1][1] = 'synthetic contradictory page identity'; }
    if (mode === 'effective row year mismatch') page.data[1][2] = rocDashed('2025-10-13');
    const requests = [];
    await assert.rejects(admitOfficialMarket({ ...admissionArgs(fixture.input, fixture.old.market, join(root, 'negative')), fetchImpl: exactOfficialTransport(fixture.docs, requests) }), gate03);
    assert.ok(requests.includes(pageUrl), 'real admission reached the mutated page');
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
    await sandbox(async liveRoot => {
      await installBaseline(liveRoot, baselineInput(fixture.old));
      const result = await runFake(liveRoot, fixture.input, fixture.docs); assertFreeStop(result);
      assert.ok(result.requests.some(row => row.url === pageUrl), 'free live STOP comes after actual bad page, before user_info');
    });
  }));
}

// No new composite export or field layout is invented. Require both exact
// constituent audits somewhere in the canonical event, and actual context/CAS
// membership. Product may choose its nested receipt representation.
function hasAuditLeaf(value, expected) {
  return value === expected || (value !== null && typeof value === 'object' && Object.values(value).some(child => hasAuditLeaf(child, expected)));
}
async function completeReverseAudit(root) {
  const fixture = await removalOrReverseFixture('reverse');
  const item = await completeRemovalOrReverse(root, fixture);
  const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  const event = saved.snapshot.events.find(row => row.code === fixture.row.code && row.kind === 'market-transfer');
  const tpexProfileUrl = [...fixture.docs.keys()].find(url => url.endsWith('/mopsfin_t187ap03_O'));
  assert.ok(tpexProfileUrl, 'setup: existing actual TPEx profile endpoint');
  const constituents = [];
  for (const url of [TWSE_DELISTING_URL, tpexProfileUrl]) {
    const members = saved.snapshot.officialContext.sources.filter(source => source.url === url);
    assert.equal(members.length, 1, 'both reverse constituent sources are context members');
    const source = { ...members[0], sourceBytes: JSON.stringify(fixture.docs.get(url)) };
    assert.equal(source.rawSha256, sha256(source.sourceBytes));
    assert.equal(await verifyRawReceipt({ root, ...source }), true);
    for (const key of ['url', 'rawSha256', 'fetchedAt', 'sourceBytes']) assert.equal(hasAuditLeaf(event, source[key]), true, 'composite event preserves both complete constituent audits: ' + key + ' ' + url);
    constituents.push(source);
  }
  await sandbox(async liveRoot => {
    await installBaseline(liveRoot, baselineInput(fixture.old));
    assertAdmissionProbe(await runFake(liveRoot, fixture.input, fixture.docs), fixture.docs.keys());
  });
  return { fixture, item, saved, constituents };
}
test('S2 R5 reverse canonical dual-source audit reload and live safety probe ' + label(transferDate), () => sandbox(async root => {
  await completeReverseAudit(root);
}));
for (const constituent of ['TWSE delisting', 'TPEx listing']) {
  test('S2 R5 reverse reload reopens constituent CAS ' + constituent + ' ' + label(transferDate), () => sandbox(async root => {
    const { saved, constituents } = await completeReverseAudit(root);
    const source = constituents[constituent === 'TWSE delisting' ? 0 : 1];
    await mutateCas(root, source.rawSha256, 'raw bytes');
    await assert.rejects(loadConsumer(saved.path, root), gate03, 'either corrupted constituent invalidates canonical reverse receipt');
  }));
}

// R6 append-only BUILD. All original 98 cases/assertions and the true child-Node
// harness above are retained. No new product export, trust writer, or replay API.
import { prepareCacheReplay } from './raw-store.mjs';
import { filingsFromResponses } from './filings.mjs';
import { validateFilings } from './assemble.mjs';

const r6CasModes = ['raw bytes', 'index URL', 'index length', 'missing CAS'];
const r6Targets = ['reverse TWSE delisting', 'reverse TPEx listing', 'paged initial', 'paged subsequent', 'forward TWSE listing'];
async function r6PersistedControl(root, target) {
  const fixture = target.startsWith('reverse') ? await removalOrReverseFixture('reverse')
    : target.startsWith('paged') ? await pagedAdmissionFixture('complete') : await transferFixture();
  const item = target.startsWith('forward') ? await completeTransfer(root, fixture) : await completeRemovalOrReverse(root, fixture);
  const saved = await saveConsumer(root, item);
  // Canonical serialization, actual JSON reload, same-process AND real fresh OS
  // process positives precede every mutation. No query-import shortcut.
  const canonical = canonicalJson({ snapshot: saved.snapshot, options: saved.options });
  await writeFile(saved.path, canonical);
  assert.equal(await readFile(saved.path, 'utf8'), canonical);
  assert.equal(validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: root }).status, 'PASS');
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  await assertFreshPass(saved.path, root);
  const assembled = assemble({ ...item.input, market: saved.snapshot, baseline: null, marketBaseline: item.baseline, evidenceRoot: root });
  assert.equal(assembled.assembled.schema, 'imap.assembled/v1');
  let url;
  if (target === 'reverse TWSE delisting') url = TWSE_DELISTING_URL;
  else if (target === 'reverse TPEx listing') url = [...fixture.docs.keys()].find(value => value.endsWith('/mopsfin_t187ap03_O'));
  else if (target === 'forward TWSE listing') url = TWSE_NEW_LISTING_URL;
  else url = [...fixture.docs.keys()].find(value => value.startsWith(TPEX_DELISTING_URL) && (new URL(value).searchParams.get('paging-offset') === '10') === (target === 'paged subsequent'));
  assert.ok(url && fixture.docs.has(url), 'setup: exact known constituent/page');
  const members = saved.snapshot.officialContext.sources.filter(source => source.url === url);
  assert.equal(members.length, 1, 'positive: constituent/page is genuine context membership');
  const source = { ...members[0], sourceBytes: JSON.stringify(fixture.docs.get(url)) };
  assert.equal(source.rawSha256, sha256(source.sourceBytes));
  assert.equal(await verifyRawReceipt({ root, ...source }), true);
  if (target === 'paged subsequent') assert.equal(JSON.parse(source.sourceBytes).tables, undefined, 'positive: headerless exact raw page');
  return { fixture, item, saved, source, canonical };
}
for (const target of r6Targets) for (const mode of r6CasModes) {
  test('S2 R6 fresh canonical CAS closure ' + target + ' / ' + mode + ' ' + label(transferDate), () => sandbox(async root => {
    const { item, saved, source, canonical } = await r6PersistedControl(root, target);
    await mutateCas(root, source.rawSha256, mode);
    assert.equal(await verifyRawReceipt({ root, ...source }), false, 'setup: actual storage corruption, not an edited snapshot claim');
    assert.equal(await readFile(saved.path, 'utf8'), canonical, 'canonical consumer remains byte-identical');
    await assertFreshReject(saved.path, root);
    await assert.rejects(loadConsumer(saved.path, root), gate03);
    assert.throws(() => validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: root }), gate03);
    assert.throws(() => assemble({ ...item.input, market: saved.snapshot, baseline: null, marketBaseline: item.baseline, evidenceRoot: root }), gate03);
    await rejectsBeforeProvider(item.args, item.admitted);
  }));
}
for (const target of ['reverse TWSE delisting', 'paged subsequent']) {
  test('S2 R6 fresh canonical root and snapshot cannot self-authorize ' + target + ' ' + label(transferDate), () => sandbox(async root => {
    const { item, saved, canonical } = await r6PersistedControl(root, target);
    await assertFreshReject(saved.path, undefined);
    assert.throws(() => validateMarket(saved.snapshot, saved.options), gate03);
    const other = join(root, 'r6-copied-root'); await mkdir(other);
    for (const dir of ['raw', 'indices', 'official-admissions']) await cp(join(root, dir), join(other, dir), { recursive: true });
    const hints = structuredClone(saved.snapshot);
    hints.officialContext.root = root; hints.officialContext.evidenceRoot = root;
    await writeFile(saved.path, canonicalJson({ snapshot: hints, options: saved.options }));
    await assertFreshReject(saved.path, other);
    assert.throws(() => validateMarket(hints, { ...saved.options, evidenceRoot: other }), gate03);
    await rejectsBeforeProvider({ ...item.args, root: other }, item.admitted);
    const stripped = structuredClone(saved.snapshot); delete stripped.officialContext;
    await writeFile(saved.path, canonicalJson({ snapshot: stripped, options: saved.options }));
    await assertFreshReject(saved.path, root);
    assert.throws(() => validateMarket(stripped, { ...saved.options, evidenceRoot: root }), gate03);
    await writeFile(saved.path, canonical);
    await assertFreshPass(saved.path, root);
  }));
}

// Bounded reuse of S1 completeCasWithProviderDateStop: use existing S2 official
// and provider data builders, genuine storeRaw/prepareCacheReplay, authentic
// approval/baseline. Never import a top-level test file or manufacture an index.
// The first provider response is ALWAYS poisoned in this runLive root; successful
// direct-ingest controls live in a distinct child root, never its raw/indices.
async function r6CompleteReplayFixture(root, scenario) {
  let fixture;
  if (scenario === 'reverse') fixture = await removalOrReverseFixture('reverse');
  else if (scenario === 'paged') fixture = await pagedAdmissionFixture('complete');
  else {
    const old = await approvedInput(); const input = await approvedInput(transferDate);
    if (scenario === 'name-only') noncriticalTwse(input).name = 'synthetic R6 name-only revision';
    fixture = { old, input, docs: officialBodies(input) };
  }
  const { old, input, docs } = fixture;
  assert.equal(validateMarket(old.market, { ...marketOptions(old), expectedTradeDate: old.evaluationDate }).status, 'PASS', 'setup: genuine baseline semantics');
  if (scenario === 'reverse' || scenario === 'paged') await completeRemovalOrReverse(join(root, 'semantic-positive-control'), fixture);
  await installBaseline(root, baselineInput(old));
  // Valid older Q2 filings, exactly as in S1 B1; explicit historical replay must
  // consume these without any current HTTP. All data is synthetic.
  const filingsDocs = officialBodies(input, '2026-10-01');
  for (const source of FILINGS_SOURCES) docs.set(source.url, filingsDocs.get(source.url));
  const plan = marketRequestPlan(input.evaluationDate, input.calendar);
  const urls = [...new Set([...plan.urls, ...docs.keys()])];
  const requiredActions = scenario === 'reverse' || scenario === 'paged'
    ? officialActionUrls(input.evaluationDate, { baselineDate: old.evaluationDate }) : [];
  for (const url of requiredActions) assert.ok(docs.has(url), 'setup: every required action year/static source cached');
  const actionPages = [...docs.keys()].filter(url => url.startsWith(TPEX_DELISTING_URL));
  if (scenario === 'paged') assert.deepEqual(actionPages.map(url => Number(new URL(url).searchParams.get('paging-offset') ?? 0)), [0, 10]);
  if (scenario === 'unchanged' || scenario === 'name-only') assert.equal(docs.size, 7, 'contract: no extra action requests for unchanged membership');
  const poisonedUrl = plan.urls.find(url => finmindHost(new URL(url).hostname));
  assert.ok(poisonedUrl);
  const hashes = {}; const bytesByUrl = new Map();
  const provider = providerTransport(input, []); let expectedDateLabel; let poisonedDateLabel;
  for (const url of urls) {
    let body = docs.get(url);
    if (finmindHost(new URL(url).hostname)) {
      body = await (await provider(url, { headers: { Authorization: 'Bearer ' + token } })).json();
      if (url === poisonedUrl) {
        const u = new URL(url); const day = u.searchParams.get('start_date');
        assert.equal(u.searchParams.get('dataset'), 'TaiwanStockPrice'); assert.equal(u.searchParams.get('data_id'), null);
        assert.ok(body.data.length > 0 && body.data.every(row => row.date === day));
        body.data[0].date = offsetDate(day, 1);
        expectedDateLabel = label(day); poisonedDateLabel = label(body.data[0].date);
        assert.notEqual(expectedDateLabel, poisonedDateLabel, 'setup: first actual provider response hits G-DATA-01');
      }
    }
    assert.notEqual(body, undefined, 'setup: exact URL closure has data, not guessed response schema');
    const bytes = JSON.stringify(body); bytesByUrl.set(url, bytes);
    hashes[url] = await storeRaw(bytes, { root, url, fetchedAt: input.evaluationDate + 'T00:00:00Z' });
  }
  const replay = await prepareCacheReplay({ root, urls, token });
  assert.equal(replay.complete, true, 'setup: genuine complete CAS including all declared action years/pages');
  assert.deepEqual(replay.missing, []); assert.deepEqual(replay.hashes, hashes);
  for (const url of urls) assert.equal(await (await replay.fetch(url)).text(), bytesByUrl.get(url));
  const { snapshot } = filingsFromResponses({ judgment: input.judgment, observedOn: input.runDate,
    responses: FILINGS_SOURCES.map(source => ({ ...source, data: docs.get(source.url), rawSha256: hashes[source.url] })) });
  validateFilings(snapshot, input.judgment, input.evaluationDate);
  assert.ok(snapshot.stocks.every(row => row.periodEndLabel === label('2026-06-30') && row.sourceAsOfLabel === label('2026-10-01')));
  return { ...fixture, urls, hashes, requiredActions, actionPages, poisonedUrl, expectedDateLabel, poisonedDateLabel };
}
async function r6HistoricalRun(root, fixture) {
  const { input } = fixture; const now = new Date(input.evaluationDate + 'T18:30:00+08:00');
  const counterPath = join(root, 'state/finmind-calls.json');
  const counterBytes = Buffer.from('{ "calls": 7, "date": "' + input.evaluationDate + '", "dateLabel": "' + label(input.evaluationDate) + '", "limit": 20 }\n');
  await writeFile(counterPath, counterBytes);
  const beforeTarget = await currentTarget(root); const beforeReleases = await readdir(join(root, 'site/releases'));
  const releases = new Map(await Promise.all(beforeReleases.map(async id => [id, await readFile(join(root, 'site/releases', id, 'release.json'))])));
  const requests = []; let report; let thrown;
  try {
    report = await runLive({ root, runDate: input.runDate, evaluationDate: input.evaluationDate, judgmentBundleId: input.judgment.bundleId,
      historicalReplay: true, now, fetchImpl: async (url, init) => {
        requests.push({ url: String(url), authorization: init?.headers?.Authorization ?? null });
        // Never return successful HTTP, quota, provider data or current filings.
        // This is only a safety backstop; positives explicitly require ZERO calls.
        return response({ synthetic: 'R6 replay must not need HTTP' }, 503);
      } });
  } catch (error) { thrown = error; }
  assert.equal(thrown, undefined, 'real runLive must persist report, not escape: ' + thrown?.code);
  assert.equal(await currentTarget(root), beforeTarget);
  assert.deepEqual(await readdir(join(root, 'site/releases')), beforeReleases);
  for (const [id, bytes] of releases) assert.deepEqual(await readFile(join(root, 'site/releases', id, 'release.json')), bytes);
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null, 'safety STOP before market completion');
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' }, 'no publish/browser invocation');
  const latest = JSON.parse(await readFile(join(root, 'runs/latest.json'), 'utf8')); assert.deepEqual(latest, report);
  assert.ok(report.attemptId && (await stat(join(root, 'state/run.lock'))).isFile());
  const start = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-start.json'), 'utf8'));
  const finish = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-finish.json'), 'utf8'));
  assert.equal(start.state, 'started'); assert.equal(start.historicalReplay, true); assert.equal(start.attemptId, report.attemptId);
  assert.equal(finish.state, 'finished'); assert.equal(finish.attemptId, report.attemptId); assert.deepEqual(finish.report, report);
  const status = JSON.parse(await readFile(join(root, 'site/status.json'), 'utf8'));
  assert.equal(status.status, 'stopped'); assert.equal(status.reasonCode, report.reasonCode); assert.equal(status.nextExpectedAt, pendingDeadline);
  assert.deepEqual(await readFile(counterPath), counterBytes, 'all replay/free failures preserve exact existing counter bytes');
  assert.deepEqual(requests.filter(row => finmindHost(new URL(row.url).hostname)), [], 'no user_info/data HTTP on either FinMind host');
  assert.ok(requests.every(row => row.authorization === null), 'no credentials on free HTTP fallback');
  for (const receipt of [report, latest]) {
    assert.equal(receipt.status, 'STOP'); assert.equal(receipt.historicalReplay, true);
    assert.equal(receipt.finmindCalls, 0); assert.equal(receipt.finmind.actualCalls, 0);
    assert.equal(receipt.date, input.evaluationDate); assert.equal(receipt.dateLabel, label(input.evaluationDate));
    assert.equal(receipt.runDate, input.runDate); assert.equal(receipt.runDateLabel, label(input.runDate));
  }
  return { report, latest, requests };
}
async function r6AssertReplayDateStop(root, fixture) {
  const result = await r6HistoricalRun(root, fixture);
  assert.deepEqual(result.requests, [], 'product: complete historical S2 closure must use zero HTTP, not fake 503 admission');
  assert.equal(result.report.cacheComplete, true, 'product: actual complete cache branch');
  assert.equal(result.report.reasonCode, 'G-DATA-01', 'product: only poisoned FIRST provider date may stop after semantic admission: ' + JSON.stringify(result.report));
  assert.ok(result.report.finmind.cacheHits >= fixture.docs.size + 1, 'four official market, valid filings, all action receipts/pages, first provider response consumed from CAS');
  assert.notEqual(fixture.expectedDateLabel, fixture.poisonedDateLabel);
  const ledgerNames = await readdir(join(root, 'official-admissions'));
  assert.ok(ledgerNames.length > 0, 'actual runLive semantic admission, not an injected context');
  const records = await Promise.all(ledgerNames.map(async name => JSON.parse(await readFile(join(root, 'official-admissions', name), 'utf8'))));
  const admitted = records.find(row => row.context?.tradeDate === fixture.input.evaluationDate && row.context.baselineSha256 === baselineIdentity(fixture.old.market));
  assert.ok(admitted, 'actual baseline/current context binds this replay');
  for (const url of [...fixture.requiredActions, ...fixture.actionPages]) assert.equal(admitted.sources.filter(source => source.url === url).length, 1, 'trusted replay closure includes every action receipt/page ' + url);
  return result;
}
for (const scenario of ['reverse', 'paged', 'unchanged', 'name-only']) {
  test('S2 R6 real runLive complete historical CAS provider-date safety STOP ' + scenario + ' ' + label(transferDate), () => sandbox(async root => {
    const fixture = await r6CompleteReplayFixture(root, scenario);
    await r6AssertReplayDateStop(root, fixture);
  }));
}
for (const [scenario, target] of [['reverse', 'TWSE delisting'], ['paged', 'initial'], ['paged', 'subsequent']]) for (const mode of ['missing CAS', 'raw bytes']) {
  test('S2 R6 real runLive incomplete action CAS cannot claim complete ' + scenario + ' ' + target + ' / ' + mode + ' ' + label(transferDate), () => sandbox(async root => {
    // Full real runLive positive in an independent sandbox BEFORE corruption.
    // Failure of that positive is the replay-closure product/API gap, not an
    // accepted negative or permission to weaken cacheComplete/provider-date.
    await sandbox(async controlRoot => {
      const control = await r6CompleteReplayFixture(controlRoot, scenario);
      await r6AssertReplayDateStop(controlRoot, control);
    });
    const fixture = await r6CompleteReplayFixture(root, scenario);
    const url = target === 'TWSE delisting' ? TWSE_DELISTING_URL : fixture.actionPages.find(value => (new URL(value).searchParams.get('paging-offset') === '10') === (target === 'subsequent'));
    assert.ok(url && fixture.hashes[url], 'setup: exact declared receipt/page was initially cached');
    await mutateCas(root, fixture.hashes[url], mode);
    if (mode === 'missing CAS') {
      const incomplete = await prepareCacheReplay({ root, urls: fixture.urls, token });
      assert.equal(incomplete.complete, false); assert.ok(incomplete.missing.includes(url));
    } else await assert.rejects(prepareCacheReplay({ root, urls: fixture.urls, token }), error => error?.name === 'GateError' && error.code === 'FINMIND_CACHE_INVALID');
    const result = await r6HistoricalRun(root, fixture);
    assert.equal(result.report.cacheComplete, false, 'product: old four-source plan cannot claim S2 action closure is complete');
    // Existing raw-store cache-integrity contract vs free semantic admission.
    // Both are fail-closed before FinMind; neither arbitrary HTTP/date errors nor
    // G-DATA-01 provider safety sentinel may masquerade as the negative result.
    assert.ok(['FINMIND_CACHE_INVALID', 'G-DATA-03'].includes(result.report.reasonCode), 'typed missing/corrupt action closure rejection, got ' + result.report.reasonCode);
  }));
}

// R7 append-only: just the two coordinator root diagnostics. Keep the entire
// original 130-case prefix, including r6CompleteReplayFixture, untouched. Reuse
// the existing official/provider builders and real historical-run assertions;
// only materialize the two minimal closures here, without extra action feeds.
async function r7MinimalReplayFixture(root, scenario) {
  assert.ok(['IPO', 'pinned8908'].includes(scenario));
  const old = await approvedInput(scenario === 'IPO' ? '2026-10-12' : '2026-10-15');
  const input = await approvedInput(scenario === 'IPO' ? transferDate : '2026-10-21');
  let row;
  if (scenario === 'IPO') {
    row = structuredClone(noncriticalTwse(input)); row.code = '9999'; row.name = 'synthetic IPO'; input.market.stocks.push(row);
  } else {
    for (const fixture of [old, input]) {
      const stock = fixture.market.stocks.find(item => item.code === '9000');
      assert.ok(stock, 'setup: original synthetic compatibility row');
      stock.code = '8908'; stock.market = fixture === old ? 'TPEx' : 'TWSE'; reindex(fixture.market, fixture);
    }
    row = input.market.stocks.find(item => item.code === '8908');
  }
  const baselineBefore = canonicalJson(old.market);
  assert.equal(validateMarket(old.market, marketOptions(old)).status, 'PASS', 'setup: genuine baseline semantics before direct admission or replay');
  const docs = officialBodies(input);
  if (scenario === 'IPO') profileFor(docs, row).上市日期 = input.evaluationDate.replaceAll('-', '');
  assert.equal(docs.size, 7, 'minimal official closure: four market inputs and three filings, no action feeds');
  const args = admissionArgs(input, old.market, join(root, 'semantic-positive-control'));
  const requests = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, requests) });
  assert.deepEqual(requests.slice().sort(), marketRequestPlan(input.evaluationDate, input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname)).sort(), 'positive: actual resolver needs only four market sources');
  const kind = scenario === 'IPO' ? 'listing' : 'market-transfer';
  const events = admitted.resolvedEvents.filter(event => event.code === row.code && event.kind === kind);
  assert.equal(events.length, 1, 'positive: one genuine semantic receipt before replay');
  if (scenario === 'IPO') {
    assert.equal(events[0].date, input.evaluationDate);
    const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, []) });
    assert.equal(validateMarket(snapshot, marketOptions(input, old.market, args.root)).status, 'PASS', 'positive: same profile-only IPO completes direct ingest');
    assert.equal(snapshot.events.filter(event => event.code === row.code && event.kind === 'listing').length, 1);
    assert.equal(snapshot.universe.added.filter(event => event.code === row.code).length, 1);
  } else {
    // Match the coordinator diagnostic: pinned compatibility's positive is real
    // direct admission, not a new claim of full synthetic-name snapshot success.
    const original = await readFile(pinnedUrl, 'utf8'); assert.equal(sha256(original), pinnedHash);
    assert.equal(events[0].sourceBytes, original); assert.equal(events[0].rawSha256, pinnedHash);
    assert.equal(events[0].date, '2026-10-16');
    assert.equal(events[0].record.fromMarket, 'TPEx'); assert.equal(events[0].record.toMarket, 'TWSE');
    assert.notEqual(row.name, '欣雄', 'preserve original synthetic compatibility name');
  }
  assert.equal(canonicalJson(old.market), baselineBefore, 'positive must not rewrite baseline');
  await installBaseline(root, baselineInput(old));
  const filingsDocs = officialBodies(input, '2026-10-01');
  for (const source of FILINGS_SOURCES) docs.set(source.url, filingsDocs.get(source.url));
  const plan = marketRequestPlan(input.evaluationDate, input.calendar);
  const urls = [...new Set([...plan.urls, ...docs.keys()])];
  assert.deepEqual(urls.filter(url => !finmindHost(new URL(url).hostname)).sort(), [...docs.keys()].sort(), 'cache contains exactly seven required official URLs');
  assert.ok(!docs.has(TWSE_NEW_LISTING_URL) && !docs.has(TWSE_DELISTING_URL));
  assert.equal([...docs.keys()].some(url => url.startsWith(TPEX_DELISTING_URL)), false);
  const poisonedUrl = plan.urls.find(url => finmindHost(new URL(url).hostname)); assert.ok(poisonedUrl);
  const hashes = {}; const bytesByUrl = new Map();
  const provider = providerTransport(input, []); let expectedDateLabel; let poisonedDateLabel;
  for (const url of urls) {
    let body = docs.get(url);
    if (finmindHost(new URL(url).hostname)) {
      body = await (await provider(url, { headers: { Authorization: 'Bearer ' + token } })).json();
      if (url === poisonedUrl) {
        const u = new URL(url); const day = u.searchParams.get('start_date');
        assert.equal(u.searchParams.get('dataset'), 'TaiwanStockPrice'); assert.equal(u.searchParams.get('data_id'), null);
        assert.ok(body.data.length > 0 && body.data.every(item => item.date === day));
        body.data[0].date = offsetDate(day, 1);
        expectedDateLabel = label(day); poisonedDateLabel = label(body.data[0].date);
        assert.notEqual(expectedDateLabel, poisonedDateLabel, 'setup: FIRST provider response is poisoned before any storeRaw in replay root');
      }
    }
    assert.notEqual(body, undefined, 'setup: existing builders supply every exact URL');
    const bytes = JSON.stringify(body); bytesByUrl.set(url, bytes);
    hashes[url] = await storeRaw(bytes, { root, url, fetchedAt: input.evaluationDate + 'T00:00:00Z' });
  }
  const replay = await prepareCacheReplay({ root, urls, token });
  assert.equal(replay.complete, true, 'setup: genuine complete minimal CAS, not a manufactured replay');
  assert.deepEqual(replay.missing, []); assert.deepEqual(replay.hashes, hashes);
  for (const url of urls) assert.equal(await (await replay.fetch(url)).text(), bytesByUrl.get(url));
  const { snapshot } = filingsFromResponses({ judgment: input.judgment, observedOn: input.runDate,
    responses: FILINGS_SOURCES.map(source => ({ ...source, data: docs.get(source.url), rawSha256: hashes[source.url] })) });
  validateFilings(snapshot, input.judgment, input.evaluationDate);
  assert.ok(snapshot.stocks.every(item => item.periodEndLabel === label('2026-06-30') && item.sourceAsOfLabel === label('2026-10-01')));
  return { old, input, docs, urls, hashes, requiredActions: [], actionPages: [], poisonedUrl, expectedDateLabel, poisonedDateLabel };
}
for (const scenario of ['IPO', 'pinned8908']) {
  test('S2 R7 real runLive minimal historical CAS provider-date safety STOP ' + scenario + ' ' + label(scenario === 'IPO' ? transferDate : '2026-10-21'), () => sandbox(async root => {
    const fixture = await r7MinimalReplayFixture(root, scenario);
    await r6AssertReplayDateStop(root, fixture);
  }));
}

// Formal R1 B1--B6 only. Append after the immutable original 132-case prefix.
// Prefix guard is BUILD provenance, not a relaxation of any product assertion.
test.before(async () => {
  const bytes = await readFile(fileURLToPath(import.meta.url));
  assert.equal(sha256(bytes.subarray(0, 113855)), '7ee4b3e65c6d4350f8c11ae3e4c189cf11d6234e6f196667e30c4b2c8f0d0365', 'original 132-case byte prefix must remain exact');
});
async function r1TrustInventory(root) {
  const result = [];
  for (const directory of ['raw', 'indices', 'official-admissions']) {
    for (const name of (await readdir(join(root, directory))).sort()) {
      result.push([directory + '/' + name, sha256(await readFile(join(root, directory, name)))]);
    }
  }
  return result;
}
function r1Assemble(item, snapshot, root) {
  return assemble({ ...item.input, market: snapshot, baseline: null, marketBaseline: item.baseline, evidenceRoot: root });
}
for (const scenario of ['IPO', 'transfer']) {
  test('S2 R1 B1 persisted receipt whitespace rehash is not admission membership ' + scenario + ' ' + label(scenario === 'IPO' ? '2026-10-12' : transferDate), () => sandbox(async root => {
    const item = scenario === 'IPO' ? await completeIpo(root) : await completeTransfer(root);
    const saved = await saveConsumer(root, item);
    assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
    await assertFreshPass(saved.path, root);
    assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
    const inventory = await r1TrustInventory(root);
    const context = canonicalJson(saved.snapshot.officialContext);
    const event = saved.snapshot.events.find(row => row.code === item.row.code);
    const originalBytes = event.sourceBytes;
    const originalHash = event.rawSha256;
    const copies = [event, ...saved.snapshot.universe.added.filter(row => row.code === item.row.code)];
    if (scenario === 'IPO') {
      assert.equal(copies.length, 2);
      assert.notEqual(copies[0], copies[1], 'JSON mirrors must be distinct objects');
      assert.equal(canonicalJson(copies[0]), canonicalJson(copies[1]));
    }
    // ONE logical mutation: exact same JSON content, different unadmitted bytes.
    for (const copy of copies) {
      assert.equal(copy.sourceBytes, originalBytes);
      copy.sourceBytes += '\n'; copy.rawSha256 = sha256(copy.sourceBytes);
    }
    assert.deepEqual(JSON.parse(event.sourceBytes), JSON.parse(originalBytes));
    assert.notEqual(event.rawSha256, originalHash);
    if (scenario === 'IPO') assert.equal(canonicalJson(copies[0]), canonicalJson(copies[1]), 'both logical receipt mirrors changed consistently');
    assert.equal(canonicalJson(saved.snapshot.officialContext), context);
    assert.equal(await optionalRead(join(root, 'raw', event.rawSha256 + '.json.gz')), null, 'new receipt bytes were never stored');
    await writeFile(saved.path, canonicalJson({ snapshot: saved.snapshot, options: saved.options }));
    assert.throws(() => validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: root }), gate03);
    await assert.rejects(loadConsumer(saved.path, root), gate03);
    await assertFreshReject(saved.path, root);
    assert.throws(() => r1Assemble(item, saved.snapshot, root), gate03);
    assert.deepEqual(await r1TrustInventory(root), inventory, 'all CAS/index/ledger names and bytes remain original');
  }));
}

test('S2 R1 B2 non8908 contextless controlled-cas receipt cannot authorize legacy transfer ' + label(transferDate), () => sandbox(async root => {
  const item = await completeTransfer(root); const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  await assertFreshPass(saved.path, root);
  assert.notEqual(item.row.code, '8908');
  // A separate, genuine legacy full fixture: not a stripped live snapshot.
  const legacy = structuredClone(item.input.market);
  assert.equal(legacy.officialContext, undefined); assert.equal(legacy.source.officialAdmission, undefined);
  assert.equal(validateMarket(legacy, marketOptions(item.input)).status, 'PASS');
  const original = saved.snapshot.events.find(row => row.code === item.row.code);
  const sourceBytes = original.sourceBytes + '\n';
  const source = { url: original.url, sourceBytes, rawSha256: sha256(sourceBytes), fetchedAt: original.fetchedAt, provenance: 'controlled-cas/v1' };
  const criteria = { code: item.row.code, kind: 'market-transfer', name: item.row.name, fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: item.baseline.tradeDate, tradeDate: item.input.evaluationDate };
  const receipt = findOfficialMigration(criteria, [source]);
  assert.ok(receipt, 'real parser produces a self-consistent non-pinned receipt');
  assert.equal(receipt.contextSha256, undefined);
  assert.equal(await optionalRead(join(root, 'raw', receipt.rawSha256 + '.json.gz')), null);
  legacy.events = [receipt];
  // The only new purported authority is this contextless, self-signed receipt.
  const options = marketOptions(item.input, item.baseline); delete options.evidenceRoot;
  await writeFile(saved.path, canonicalJson({ snapshot: legacy, options }));
  assert.throws(() => validateMarket(legacy, options), gate03, 'no root/context/ledger may authorize arbitrary legacy transfer');
  await assertFreshReject(saved.path, undefined);
  assert.throws(() => r1Assemble(item, legacy, undefined), gate03);
  // Original pinned-8908 controls above remain byte-for-byte intact.
}));

test('S2 R1 B3 genuine persisted full reaches next-day early provider-date sentinel ' + label('2026-10-12') + ' -> ' + label('2026-10-13'), () => sandbox(async root => {
  const item = await completeIpo(root); const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  await assertFreshPass(saved.path, root);
  const full = baselineInput({ ...item.input, market: saved.snapshot, fullMarket: saved.snapshot, marketBaseline: item.baseline, evidenceRoot: root });
  await installBaseline(root, full);
  const installedPath = join(root, 'calculations', full.releaseId, 'inputs.json');
  const installedBytes = await readFile(installedPath);
  const installed = JSON.parse(installedBytes);
  assert.equal(validateMarket(installed.market, marketOptions(item.input, installed.marketBaseline, root)).status, 'PASS');
  const input = await approvedInput('2026-10-13'); const docs = officialBodies(input);
  const url = [...docs.keys()].find(value => value.includes('MI_INDEX?')); assert.ok(url);
  // Poison only the first EARLY official response date; valid full lineage stays.
  docs.get(url).date = installed.market.tradeDate.replaceAll('-', '');
  const counterPath = join(root, 'state/finmind-calls.json');
  const counterBytes = Buffer.from('{ "calls": 7, "date": "' + input.evaluationDate + '", "dateLabel": "' + label(input.evaluationDate) + '", "limit": 20 }\n');
  await writeFile(counterPath, counterBytes);
  const pointer = await currentTarget(root); const releases = await readdir(join(root, 'site/releases'));
  const requests = []; const unexpected = [];
  const report = await runLive({ root, evaluationDate: input.evaluationDate, runDate: input.runDate, judgmentBundleId: input.judgment.bundleId,
    now: new Date(input.evaluationDate + 'T15:10:00+08:00'), fetchImpl: async (requested, init) => {
      requested = String(requested); requests.push({ url: requested, authorization: init?.headers?.Authorization ?? null });
      if (requested !== url) { unexpected.push(requested); return response({ synthetic: 'early sentinel transport mismatch' }, 503); }
      return response(docs.get(requested));
    } });
  assert.deepEqual(unexpected, []);
  assert.equal(report.scope, 'critical-early'); assert.equal(report.status, 'STOP');
  assert.equal(report.reasonCode, 'IMAP_EARLY_NOT_AVAILABLE_DATE', 'must pass full validation before the deliberately wrong EARLY provider date');
  assert.deepEqual(requests, [{ url, authorization: null }], 'exact first official early endpoint reached, no FinMind or quota');
  const latest = JSON.parse(await readFile(join(root, 'runs/latest.json'), 'utf8')); assert.deepEqual(latest, report);
  const finish = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-finish.json'), 'utf8')); assert.deepEqual(finish.report, report);
  for (const value of [report, latest]) {
    assert.equal(value.finmindCalls, 0); assert.equal(value.finmind.actualCalls, 0);
    assert.equal(value.dateLabel, label(input.evaluationDate)); assert.equal(value.runDateLabel, label(input.runDate));
  }
  assert.deepEqual(await readFile(counterPath), counterBytes);
  assert.equal(await currentTarget(root), pointer); assert.deepEqual(await readdir(join(root, 'site/releases')), releases);
  assert.deepEqual(await readFile(installedPath), installedBytes);
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
  const status = JSON.parse(await readFile(join(root, 'site/status.json'), 'utf8'));
  assert.equal(status.reasonCode, report.reasonCode); assert.equal(status.nextExpectedAt, pendingDeadline);
  // publish's early fullMarket call is static-review-only: never invoke browser.
}));

async function r1PinFixture(baselineDate, tradeDate, includeActions = false) {
  const old = await approvedInput(baselineDate); const input = await approvedInput(tradeDate);
  for (const fixture of [old, input]) {
    const stock = fixture.market.stocks.find(row => row.code === '9000'); assert.ok(stock);
    stock.code = '8908'; stock.market = fixture === old ? 'TPEx' : 'TWSE'; reindex(fixture.market, fixture);
    assert.equal(validateMarket(fixture.market, marketOptions(fixture)).status, 'PASS', 'valid full dates/windows/calendar before pin-interval check');
  }
  const docs = officialBodies(input);
  if (includeActions) await actionDocuments(docs, input); // complete, valid empty fallback feeds
  return { old, input, docs };
}
for (const [mode, baselineDate, tradeDate] of [
  ['baseline equals pin', '2026-10-16', '2026-10-21'],
  ['baseline after pin', '2026-10-19', '2026-10-21'],
  ['trade date before pin', '2026-10-12', '2026-10-15']
]) {
  test('S2 R1 B4 invalid pinned interval ' + mode + ' ' + label(baselineDate) + ' -> ' + label(tradeDate), () => sandbox(async root => {
    const good = await r1PinFixture('2026-10-15', '2026-10-21'); const requests = [];
    const admitted = await admitOfficialMarket({ ...admissionArgs(good.input, good.old.market, join(root, 'positive-control')), fetchImpl: exactOfficialTransport(good.docs, requests) });
    assert.equal(admitted.resolvedEvents.length, 1); assert.ok(admitted.resolvedEvents[0]);
    assert.equal(admitted.resolvedEvents[0].rawSha256, pinnedHash); assert.equal(admitted.resolvedEvents[0].date, '2026-10-16');
    assert.equal(admitted.resolvedEvents[0].sourceBytes, await readFile(pinnedUrl, 'utf8'));
    assert.deepEqual(requests.slice().sort(), marketRequestPlan(good.input.evaluationDate, good.input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname)).sort(), 'valid pin retains minimal free closure');
    // Only the transition interval changes. Regenerate coherent full/calendar
    // fixtures instead of editing tradeDate on a malformed old snapshot.
    const bad = await r1PinFixture(baselineDate, tradeDate, true); const negativeRequests = [];
    await assert.rejects(admitOfficialMarket({ ...admissionArgs(bad.input, bad.old.market, join(root, 'negative')), fetchImpl: exactOfficialTransport(bad.docs, negativeRequests) }), gate03, 'never admit [null] when pin lies outside interval');
    assert.ok(negativeRequests.length >= 4); assert.equal(negativeRequests.some(url => finmindHost(new URL(url).hostname)), false);
    await installBaseline(root, baselineInput(bad.old));
    assertFreeStop(await runFake(root, bad.input, bad.docs));
  }));
}

// B5: preserve the canonical synthetic abbreviation. Supply the separate actual
// profile CompanyName field through real fetch/CAS/admission, not a renamed stock.
async function r1TpexNameFixture(root) {
  const fixture = await removalOrReverseFixture('TPEx delisting');
  const { doc } = await originalDocument('tpex-2026-page0.json');
  assert.equal(doc.tables[0].fields[1], '公司名稱');
  assert.ok(doc.tables[0].data.some(row => String(row[1]).includes('股份有限公司')), 'original delisting field holds full corporate names');
  const fullName = fixture.row.name + '股份有限公司';
  const prior = coreFixture('2026-10-08').market;
  const docs = officialBodies(fixture.old);
  profileFor(docs, fixture.old.market.stocks.find(row => row.code === fixture.row.code)).CompanyName = fullName;
  const args = admissionArgs(fixture.old, prior, root);
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) });
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(fixture.old, []) });
  assert.equal(validateMarket(snapshot, marketOptions(fixture.old, prior, root)).status, 'PASS');
  assert.equal(snapshot.stocks.find(row => row.code === fixture.row.code).name, fixture.row.name, 'baseline remains abbreviation');
  fixture.old = { ...fixture.old, market: snapshot, marketBaseline: prior, evidenceRoot: root };
  const baselineSaved = await saveConsumer(root, { input: fixture.old, baseline: prior, snapshot });
  assert.equal((await loadConsumer(baselineSaved.path, root)).result.status, 'PASS');
  const actionUrl = [...fixture.docs.keys()].find(url => url.startsWith(TPEX_DELISTING_URL)); assert.ok(actionUrl);
  const row = fixture.docs.get(actionUrl).tables[0].data[0];
  assert.equal(row[0], fixture.row.code); assert.equal(row[1], fixture.row.name);
  row[1] = fullName;
  assert.notEqual(row[1], fixture.old.market.stocks.find(stock => stock.code === row[0]).name);
  return { ...fixture, actionUrl, fullName };
}
async function r1CompleteTpexName(root) {
  const fixture = await r1TpexNameFixture(root);
  const item = await completeRemovalOrReverse(root, fixture);
  const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  await assertFreshPass(saved.path, root);
  assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
  const event = saved.snapshot.events.find(row => row.code === fixture.row.code && row.kind === 'delisting');
  assert.ok(event); assert.equal(event.date, transferDate);
  assert.ok(hasAuditLeaf(event, fixture.fullName), 'persist actual delisting full-name evidence');
  return { fixture, item, saved };
}
test('S2 R1 B5 TPEx baseline abbreviation and official full-name removal persist ' + label(transferDate), () => sandbox(async root => {
  await r1CompleteTpexName(root);
}));
for (const mode of ['wrong code', 'wrong date']) {
  test('S2 R1 B5 TPEx full-name removal rejects ' + mode + ' after genuine positive ' + label(transferDate), () => sandbox(async root => {
    const { fixture } = await r1CompleteTpexName(root);
    const mutate = value => {
      const row = value.docs.get(value.actionUrl).tables[0].data[0];
      if (mode === 'wrong code') { assert.notEqual(row[0], '9999'); row[0] = '9999'; }
      else row[2] = rocDashed(offsetDate(value.old.evaluationDate, -1)); // valid date before the baseline
    };
    mutate(fixture); const requests = [];
    await assert.rejects(admitOfficialMarket({ ...admissionArgs(fixture.input, fixture.old.market, root), fetchImpl: exactOfficialTransport(fixture.docs, requests) }), gate03);
    assert.ok(requests.includes(fixture.actionUrl));
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
    // New controller root gets its OWN genuine prior admission, not copied trust.
    // No successful current-day provider bytes can leak into live replay.
    await sandbox(async liveRoot => {
      const live = await r1TpexNameFixture(liveRoot); mutate(live);
      await installBaseline(liveRoot, baselineInput(live.old));
      const result = await runFake(liveRoot, live.input, live.docs); assertFreeStop(result);
      assert.ok(result.requests.some(row => row.url === live.actionUrl));
    });
  }));
}

test('S2 R1 B6 profile and newlisting transfer effective dates must agree ' + label('2026-10-08') + ' -> ' + label(transferDate), () => sandbox(async root => {
  const fixture = await transferFixture();
  // Keep the authentic approval and post-decision runDate from transferFixture;
  // regenerate historical market/windows, filings and calendar for evaluation.
  const historical = coreFixture('2026-10-08');
  fixture.old = { ...fixture.old, market: historical.market, filings: historical.filings, calendar: historical.calendar, evaluationDate: historical.evaluationDate };
  assert.equal(checkApproval({ bundle: fixture.old.judgment, bundleBytes: fixture.old.judgmentBytes, rubricBytes: fixture.old.rubricBytes, root: fixture.old.root, evaluationDate: fixture.old.evaluationDate, runDate: fixture.old.runDate }).status, 'PASS', 'setup: authentic approval for historical evaluation with post-decision run date');
  fixture.old.market.stocks.find(row => row.code === fixture.row.code).market = 'TPEx'; reindex(fixture.old.market, fixture.old);
  assert.equal(validateMarket(fixture.old.market, marketOptions(fixture.old)).status, 'PASS');
  const profile = profileFor(fixture.docs, fixture.row); profile.上市日期 = '20261013';
  const item = await completeTransfer(join(root, 'positive-control'), fixture);
  const saved = await saveConsumer(item.args.root, item);
  assert.equal((await loadConsumer(saved.path, item.args.root)).result.status, 'PASS');
  await assertFreshPass(saved.path, item.args.root);
  assert.equal(r1Assemble(item, saved.snapshot, item.args.root).assembled.schema, 'imap.assembled/v1');
  const officialUrls = [...fixture.docs.keys()].filter(url => !FILINGS_SOURCES.some(source => source.url === url));
  for (const url of [TWSE_PROFILE_URL, TWSE_NEW_LISTING_URL]) {
    const member = item.admitted.sourceReceipts.find(source => source.url === url); assert.ok(member);
    assert.equal(await verifyRawReceipt({ root: item.args.root, ...member }), true, 'both compatible sources genuinely fetched into CAS');
  }
  // ONE date mutation: profile listing now contradicts the transfer announcement.
  profile.上市日期 = '20261012';
  const requests = [];
  await assert.rejects(admitOfficialMarket({ ...admissionArgs(fixture.input, fixture.old.market, join(root, 'negative')), fetchImpl: exactOfficialTransport(fixture.docs, requests) }), gate03);
  assert.deepEqual(requests.slice().sort(), officialUrls.sort(), 'semantic conflict, not missing source or transport failure');
  await installBaseline(root, baselineInput(fixture.old));
  const result = await runFake(root, fixture.input, fixture.docs); assertFreeStop(result);
  assert.ok(result.requests.some(row => row.url === TWSE_PROFILE_URL));
  assert.ok(result.requests.some(row => row.url === TWSE_NEW_LISTING_URL));
}));

// Formal R2-1/2/3 BUILD only. Append AFTER the complete immutable 143-case
// 132969-byte file. Do not replace any old helper/assertion/test.before.
async function r2AssertOriginal143Prefix() {
  const bytes = await readFile(fileURLToPath(import.meta.url));
  assert.equal(sha256(bytes.subarray(0, 132970)), 'fc18c1eb2f364f342277e951d5d4f682b81ca2b991e4f618691197a44a8db284', 'entire original 143-case prefix remains exact');
}
async function r2PinInputs() {
  const old = await approvedInput('2026-10-15');
  const input = await approvedInput('2026-10-21');
  for (const fixture of [old, input]) {
    const row = fixture.market.stocks.find(stock => stock.code === '9000');
    assert.ok(row, 'setup: existing noncritical synthetic row');
    row.code = '8908'; row.name = '欣雄'; row.market = fixture === old ? 'TPEx' : 'TWSE';
    reindex(fixture.market, fixture);
    assert.equal(validateMarket(fixture.market, marketOptions(fixture)).status, 'PASS', 'coherent full fixture before transition validation');
    assert.equal(fixture.market.stocks.find(stock => stock.code === '8908').name, '欣雄');
  }
  const sourceBytes = await readFile(pinnedUrl, 'utf8');
  assert.equal(sha256(sourceBytes), pinnedHash);
  const source = { url: TWSE_NEW_LISTING_URL, sourceBytes, rawSha256: pinnedHash };
  const canonical = findOfficialMigration({ code: '8908', name: '欣雄', kind: 'market-transfer', fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: old.evaluationDate, tradeDate: input.evaluationDate }, [source]);
  assert.ok(canonical, 'setup: original generic parser canonical 8908 receipt');
  assert.equal(canonical.date, '2026-10-16');
  assert.equal(canonical.record.fromMarket, 'TPEx');
  assert.equal(canonical.record.toMarket, 'TWSE');
  return { old, input, source, canonical };
}
async function r2CompletePin(root) {
  await r2AssertOriginal143Prefix();
  const fixture = await r2PinInputs();
  const { old, input, source, canonical } = fixture;
  const baselineBytes = canonicalJson(old.market);
  const args = admissionArgs(input, old.market, root);
  const docs = officialBodies(input); const officialRequests = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, officialRequests) });
  const expected = marketRequestPlan(input.evaluationDate, input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
  assert.equal(expected.length, 4);
  assert.deepEqual(officialRequests.slice().sort(), expected.slice().sort(), 'pin needs only genuine four-source admission, no action HTTP');
  assert.ok(admitted.validationContext, 'do not downgrade reviewed pin live admission to legacy');
  const events = admitted.resolvedEvents.filter(event => event.code === '8908' && event.kind === 'market-transfer');
  assert.equal(events.length, 1);
  assert.equal(canonicalJson(events[0]), canonicalJson(canonical));
  assert.equal(events[0].sourceBytes, source.sourceBytes);
  assert.equal(events[0].rawSha256, pinnedHash);
  assert.equal(events[0].fetchedAt, undefined, 'do not fabricate a pin HTTP fetch timestamp');
  assert.equal(events[0].provenance, undefined, 'canonical pin is not a self-signed controlled-CAS receipt');
  const providerRequests = [];
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, providerRequests) });
  assert.ok(providerRequests.length > 0, 'full direct provider path, not a DATE sentinel');
  assert.equal(new Set(providerRequests).size, providerRequests.length);
  assert.equal(snapshot.stocks.find(row => row.code === '8908').name, '欣雄');
  assert.equal(snapshot.stocks.find(row => row.code === '8908').market, 'TWSE');
  assert.ok(snapshot.officialContext);
  assert.equal(snapshot.source.officialAdmission, snapshot.officialContext.contextRef);
  assert.equal(validateMarket(snapshot, marketOptions(input, old.market, root)).status, 'PASS');
  const item = { input, baseline: old.market, args, admitted, snapshot, row: input.market.stocks.find(row => row.code === '8908') };
  const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  await assertFreshPass(saved.path, root);
  assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
  const event = saved.snapshot.events.find(row => row.code === '8908');
  assert.equal(canonicalJson(event), canonicalJson(canonical));
  assert.equal(canonicalJson(old.market), baselineBytes, 'do not repair the baseline by rewriting it');
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
  return { fixture, item, saved };
}
async function r2RejectSaved(item, saved, snapshot, root) {
  assert.throws(() => validateMarket(snapshot, { ...saved.options, evidenceRoot: root }), gate03);
  await writeFile(saved.path, canonicalJson({ snapshot, options: saved.options }));
  await assert.rejects(loadConsumer(saved.path, root), gate03);
  await assertFreshReject(saved.path, root);
  assert.throws(() => r1Assemble(item, snapshot, root), gate03);
}
test('S2 R2 R2-1 official-name reviewed pin complete direct persisted fresh assemble ' + label('2026-10-15') + ' -> ' + label('2026-10-21'), () => sandbox(async root => {
  await r2CompletePin(root);
}));
test('S2 R2 R2-1 exact pin mutations and live trust still reject after complete control ' + label('2026-10-21'), () => sandbox(async root => {
  const { item, saved } = await r2CompletePin(root);
  const inventory = await r1TrustInventory(root);
  for (const mode of ['bytes and rehash', 'hash', 'effective date', 'direction']) {
    await writeFile(saved.path, canonicalJson({ snapshot: item.snapshot, options: saved.options }));
    await assertFreshPass(saved.path, root);
    const snapshot = structuredClone(item.snapshot);
    const events = snapshot.events.filter(event => event.code === '8908' && event.kind === 'market-transfer');
    assert.equal(events.length, 1); const event = events[0];
    if (mode === 'bytes and rehash') { event.sourceBytes += '\n'; event.rawSha256 = sha256(event.sourceBytes); }
    if (mode === 'hash') event.rawSha256 = '0'.repeat(64);
    if (mode === 'effective date') { event.date = '2026-10-19'; event.record.date = '2026-10-19'; assert.equal(label(event.date), '2026-10-19(Mon)'); }
    if (mode === 'direction') { event.record.fromMarket = 'TWSE'; event.record.toMarket = 'TPEx'; }
    await r2RejectSaved(item, saved, snapshot, root);
    assert.deepEqual(await r1TrustInventory(root), inventory, 'receipt-only negative never edits trusted bytes: ' + mode);
  }
  await writeFile(saved.path, canonicalJson({ snapshot: item.snapshot, options: saved.options }));
  await assertFreshPass(saved.path, root);
  assert.throws(() => validateMarket(item.snapshot, saved.options), gate03, 'pin exception must not discard live context/root requirements');
  await assertFreshReject(saved.path, undefined);
  assert.throws(() => r1Assemble(item, item.snapshot, undefined), gate03);
  await assertFreshPass(saved.path, root);
  await mutateCas(root, item.admitted.rawSha256['universe-TWSE'], 'raw bytes');
  await r2RejectSaved(item, saved, item.snapshot, root);
}));

test('S2 R2 R2-2 original pin historical 5236 is not reviewed legacy authority ' + label('2026-07-15') + ' -> ' + label('2026-07-16'), () => sandbox(async root => {
  await r2AssertOriginal143Prefix();
  // Independent original-8908 positive: do not let the R2-1 live closure failure
  // stop this legacy-authority counterexample before its actual consumer.
  const pin = await r2PinInputs();
  pin.input.market.events = [pin.canonical];
  assert.equal(validateMarket(pin.input.market, marketOptions(pin.input, pin.old.market)).status, 'PASS');
  const positive = await saveConsumer(root, { input: pin.input, baseline: pin.old.market, snapshot: pin.input.market });
  await assertFreshPass(positive.path, undefined);
  const old = coreFixture('2026-07-15'); const input = coreFixture('2026-07-16');
  for (const fixture of [old, input]) {
    const row = fixture.market.stocks.find(stock => stock.code === '9000'); assert.ok(row);
    row.code = '5236'; row.name = '凌陽創新'; row.market = 'TPEx'; reindex(fixture.market, fixture);
    assert.equal(validateMarket(fixture.market, marketOptions(fixture)).status, 'PASS', 'real coherent July windows/calendar/anchors');
    assert.equal(fixture.market.officialContext, undefined);
    assert.equal(fixture.market.source.officialAdmission, undefined);
  }
  assert.equal(validateMarket(input.market, marketOptions(input, old.market)).status, 'PASS', 'same July inputs with no transition first pass the actual consumer');
  const receipt = findOfficialMigration({ code: '5236', name: '凌陽創新', kind: 'market-transfer', fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: old.evaluationDate, tradeDate: input.evaluationDate }, [pin.source]);
  assert.ok(receipt, 'generic parser must still parse the real historical pin row; not a helper-null test');
  assert.equal(receipt.code, '5236'); assert.equal(receipt.date, '2026-07-16');
  assert.equal(receipt.sourceBytes, pin.source.sourceBytes); assert.equal(receipt.rawSha256, pinnedHash);
  assert.equal(receipt.record.fromMarket, 'TPEx'); assert.equal(receipt.record.toMarket, 'TWSE');
  assert.equal(receipt.provenance, undefined); assert.equal(receipt.contextSha256, undefined);
  input.market.stocks.find(row => row.code === '5236').market = 'TWSE'; reindex(input.market, input);
  input.market.events = [receipt];
  assert.equal(validateMarket(input.market, marketOptions(input)).status, 'PASS', 'current full fixture independently valid before adding the baseline constraint');
  const saved = await saveConsumer(root, { input, baseline: old.market, snapshot: input.market });
  assert.equal(saved.options.evidenceRoot, undefined);
  for (const directory of ['raw', 'indices', 'official-admissions']) await assert.rejects(stat(join(root, directory)), { code: 'ENOENT' }, 'no CAS/ledger was constructed');
  assert.throws(() => validateMarket(saved.snapshot, saved.options), gate03, 'canonical original table bytes do not authorize non8908 legacy transfer');
  await assertFreshReject(saved.path, undefined);
}));

async function r2TwseNameFixture(root) {
  await r2AssertOriginal143Prefix();
  const fixture = await removalOrReverseFixture('TWSE delisting');
  const prior = coreFixture('2026-10-08').market;
  assert.equal(validateMarket(prior, { ...marketOptions(fixture.old), expectedTradeDate: prior.tradeDate }).status, 'PASS');
  const priorDocs = officialBodies(fixture.old);
  const priorRow = fixture.old.market.stocks.find(row => row.code === fixture.row.code); assert.ok(priorRow);
  assert.equal(priorRow.market, 'TWSE');
  const profile = profileFor(priorDocs, priorRow);
  const fullName = priorRow.name + '股份有限公司';
  assert.equal(profile.公司簡稱, priorRow.name); profile.公司名稱 = fullName;
  assert.notEqual(profile.公司名稱, profile.公司簡稱);
  const args = admissionArgs(fixture.old, prior, root);
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(priorDocs, []) });
  const profileReceipt = admitted.sourceReceipts.find(source => source.url === TWSE_PROFILE_URL); assert.ok(profileReceipt);
  assert.equal(await verifyRawReceipt({ root, ...profileReceipt }), true, 'distinct names enter through genuine fetch/CAS');
  const fetchedProfile = JSON.parse(profileReceipt.sourceBytes).find(row => row.公司代號 === priorRow.code);
  assert.equal(fetchedProfile.公司名稱, fullName); assert.equal(fetchedProfile.公司簡稱, fixture.row.name);
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(fixture.old, []) });
  assert.equal(validateMarket(snapshot, marketOptions(fixture.old, prior, root)).status, 'PASS');
  const retained = snapshot.stocks.find(row => row.code === fixture.row.code);
  assert.equal(retained.name, fixture.row.name); assert.equal(retained.officialName, fullName);
  assert.notEqual(retained.name, retained.officialName, 'product full-name storage really retains a distinct value');
  const priorItem = { input: fixture.old, baseline: prior, snapshot };
  const saved = await saveConsumer(root, priorItem);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  await assertFreshPass(saved.path, root);
  assert.equal(r1Assemble(priorItem, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
  assert.equal(saved.snapshot.stocks.find(row => row.code === fixture.row.code).officialName, fullName);
  // Baseline is the genuinely ingested, JSON-reloaded profile, not a manually
  // inserted officialName on a trusted snapshot. Keep its original trust root.
  fixture.old = { ...fixture.old, market: saved.snapshot, marketBaseline: prior, evidenceRoot: root };
  const action = fixture.docs.get(TWSE_DELISTING_URL);
  assert.equal(action.length, 1); assert.equal(action[0].Code, fixture.row.code);
  assert.equal(action[0].Company, fixture.row.name); assert.notEqual(action[0].Company, fullName);
  return { ...fixture, fullName };
}
async function r2CompleteTwseName(root) {
  const fixture = await r2TwseNameFixture(root);
  const item = await completeRemovalOrReverse(root, fixture);
  assert.equal(item.baseline.stocks.find(row => row.code === fixture.row.code).officialName, fixture.fullName);
  const saved = await saveConsumer(root, item);
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  await assertFreshPass(saved.path, root);
  assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
  const event = saved.snapshot.events.find(row => row.code === fixture.row.code && row.kind === 'delisting'); assert.ok(event);
  assert.equal(event.date, '2026-10-13'); assert.equal(event.record.name, fixture.row.name);
  assert.equal(event.record.officialRow.Company, fixture.row.name);
  assert.equal(saved.snapshot.stocks.some(row => row.code === fixture.row.code), false);
  assert.equal(saved.snapshot.universe.removed.filter(row => row.code === fixture.row.code).length, 1);
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
  return { fixture, item, saved };
}
test('S2 R2 R2-3 distinct trusted TWSE fullname and abbreviation removal persists fresh assemble ' + label('2026-10-12') + ' -> ' + label('2026-10-13'), () => sandbox(async root => {
  await r2CompleteTwseName(root);
}));
test('S2 R2 R2-3 TWSE removal wrong code date name reject after authentic full control ' + label('2026-10-13'), () => sandbox(async root => {
  const { fixture, item, saved } = await r2CompleteTwseName(root);
  const original = structuredClone(fixture.docs.get(TWSE_DELISTING_URL));
  const baselineBytes = canonicalJson(fixture.old.market);
  for (const mode of ['wrong code', 'wrong date', 'wrong name']) {
    assert.equal(validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: root }).status, 'PASS');
    await assertFreshPass(saved.path, root);
    assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
    const changed = structuredClone(original); const row = changed[0];
    if (mode === 'wrong code') { assert.notEqual(row.Code, '9999'); row.Code = '9999'; }
    if (mode === 'wrong date') row.DelistingDate = '115/10/11'; // valid date before the 2026-10-12 baseline
    if (mode === 'wrong name') row.Company = fixture.row.name + '錯誤';
    fixture.docs.set(TWSE_DELISTING_URL, changed);
    const requests = [];
    await assert.rejects(admitOfficialMarket({ ...admissionArgs(fixture.input, fixture.old.market, root), fetchImpl: exactOfficialTransport(fixture.docs, requests) }), gate03, 'typed identity/date rejection only: ' + mode);
    assert.ok(requests.includes(TWSE_DELISTING_URL), 'actual modified announcement reached');
    assert.ok(requests.includes(TWSE_PROFILE_URL), 'genuine official admission, not an injected receipt-only test');
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
    assert.equal(canonicalJson(fixture.old.market), baselineBytes, 'prior trusted full/short identity unchanged');
    fixture.docs.set(TWSE_DELISTING_URL, structuredClone(original));
  }
}));

// ruling8 listing persistence BUILD: C pure derivation, B controller lineage.
// Replace only the ruling8 suffix AFTER the exact 149392-byte prefix.
// No successful runLive quota/provider response; successful synthetic providers
// remain confined to direct ingestMarket. All tests require injected transports.
import { snapshotCalendar as r8SnapshotCalendar, defaultCalendar as r8DefaultCalendar } from './calendar.mjs';
import { listingPriceException as r8ListingPriceException } from './market-migrations.mjs';
test.before(async () => {
  const bytes = await readFile(fileURLToPath(import.meta.url));
  assert.equal(sha256(bytes.subarray(0, 149394)), '8ad8fd742e7106b4c667203e049deab49bf1f53a96a6710c06a14d90f626a83e', 'ruling8 preserves full original S2 byte prefix');
});
const r8MigrationKinds = new Set(['listing', 'delisting', 'market-transfer']);
const r8Gate05 = error => error?.name === 'GateError' && error.code === 'G-DATA-05';
const r8Gate02 = error => error?.name === 'GateError' && error.code === 'G-DATA-02';
const r8GateCal = error => error?.name === 'GateError' && error.code === 'G-CAL-01';
const r8PriceProofGate = error => gate03(error) || r8Gate05(error);
async function r8Fixture(market) {
  const input = await approvedInput();
  const row = market === 'TWSE' ? noncriticalTwse(input) : noncriticalTpex(input);
  const old = coreFixture('2026-10-08');
  old.market.stocks = old.market.stocks.filter(stock => stock.code !== row.code); reindex(old.market, input);
  assert.equal(validateMarket(old.market, marketOptions(old)).status, 'PASS', 'setup: coherent earlier baseline, IPO absent');
  const docs = officialBodies(input); const native = profileFor(docs, row);
  native[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261012';
  if (market === 'TPEx') native.Date = '1151013';
  return { input, row, old, baseline: old.market, docs };
}
function r8Bytes(docs) {
  // FIRST synthetic response bytes, not reserialized admitted official bytes.
  return new Map([...docs].map(([url, doc]) => [url, ' \n' + JSON.stringify(doc, null, 1) + '\n\t']));
}
function r8Official(bytes, requests, mismatches) {
  return async (url, init) => {
    url = String(url); requests.push(url);
    if (!bytes.has(url) || finmindHost(new URL(url).hostname) || init?.headers?.Authorization !== undefined) {
      mismatches.push(url); return response({ synthetic: 'ruling8 fixture mismatch' }, 503);
    }
    return new Response(bytes.get(url));
  };
}
function r8Provider(input, requests, { code, prior = '80', otherCode = null } = {}) {
  const base = providerTransport(input, requests);
  const previous = marketRequestPlan(input.evaluationDate, input.calendar).dates.at(-2);
  return async (url, init) => {
    const fetched = await base(url, init); const doc = await fetched.json(); const u = new URL(url);
    if (u.searchParams.get('dataset') === 'TaiwanStockPrice' && !u.searchParams.has('data_id') && u.searchParams.get('start_date') === previous) {
      for (const id of [code, otherCode].filter(Boolean)) {
        const value = doc.data.find(row => row.stock_id === id); assert.ok(value, 'setup: provider target exists'); value.close = prior;
      }
    }
    return response(doc);
  };
}
function r8Proof(snapshot, code) {
  const matches = snapshot.events.filter(event => event.code === code && event.kind === 'price-exception');
  assert.equal(matches.length, 1, 'one existing-schema price audit/code/day, not a new transition'); return matches[0];
}
function r8CanonicalListing(item, earlierBaseline) {
  // r8Admit has already authenticated this CURRENT source via real CAS/index/
  // ledger. Reconstruct with the existing public parser, never from proof fields
  // or the old receipt hash. This local receipt is NOT a new universe migration.
  const contextSha256 = sha256(canonicalJson({ tradeDate: item.input.evaluationDate, baselineSha256: baselineIdentity(earlierBaseline) }));
  const listing = findOfficialMigration({ code: item.row.code, kind: 'listing', name: item.row.name, toMarket: item.row.market,
    baselineDate: earlierBaseline.tradeDate, tradeDate: item.input.evaluationDate }, [{ ...item.source, provenance: 'controlled-cas/v1', contextSha256 }]);
  assert.ok(listing, 'current authenticated bytes reconstruct the canonical listing');
  assert.equal(listing.date, item.input.evaluationDate);
  assert.deepEqual(listing.record.officialRow, profileFor(item.docs, item.row));
  return listing;
}
async function r8SavedPass(root, item, pathName = 'r8-consumer.json') {
  // Existing saved consumer contract: immediate baseline + controller root.
  // Do not add baselineLineage or any other newly mandatory caller argument.
  const options = marketOptions(item.input, item.baseline); delete options.evidenceRoot;
  const path = join(root, pathName);
  await writeFile(path, canonicalJson({ snapshot: item.snapshot, options }));
  const saved = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(validateMarket(saved.snapshot, { ...saved.options, evidenceRoot: root }).status, 'PASS');
  assert.equal((await loadConsumer(path, root)).result.status, 'PASS');
  await assertFreshPass(path, root);
  assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
  return { ...saved, path };
}
async function r8Admit(root, fixture, baseline = fixture.baseline, baselineLineage = null) {
  const args = { ...admissionArgs(fixture.input, baseline, root), ...(baselineLineage ? { baselineLineage } : {}) };
  const bytes = r8Bytes(fixture.docs); const officialRequests = []; const mismatches = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: r8Official(bytes, officialRequests, mismatches) });
  assert.deepEqual(mismatches, [], 'setup: swallowed transport assertion is not product evidence');
  const expected = marketRequestPlan(fixture.input.evaluationDate, fixture.input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
  assert.deepEqual(officialRequests.slice().sort(), expected.slice().sort(), 'only exact four official URLs before provider');
  const url = expected.find(url => url.includes(fixture.row.market === 'TWSE' ? 't187ap03_L' : 't187ap03_O'));
  const sources = admitted.sourceReceipts.filter(source => source.url === url); assert.equal(sources.length, 1);
  const source = sources[0]; assert.equal(source.sourceBytes, bytes.get(url)); assert.equal(source.rawSha256, sha256(bytes.get(url)));
  assert.equal(await verifyRawReceipt({ root, ...source }), true);
  const ledgerBytes = await readFile(join(root, 'official-admissions', admitted.validationContext.contextRef + '.json'));
  assert.equal(sha256(ledgerBytes), admitted.validationContext.contextRef);
  const ledger = JSON.parse(ledgerBytes); assert.equal(ledger.physicalRoot, root);
  assert.equal(ledger.sources.filter(s => s.url === source.url && s.rawSha256 === source.rawSha256 && s.fetchedAt === source.fetchedAt).length, 1);
  return { ...fixture, baseline, args, admitted, source, bytes, ledger };
}
async function r8Complete(root, market, fixture = null) {
  const item = await r8Admit(root, fixture ?? await r8Fixture(market));
  const sealedEvents = canonicalJson(item.admitted.resolvedEvents); const sealedSources = canonicalJson(item.admitted.sourceReceipts);
  const migrations = item.admitted.resolvedEvents.filter(event => r8MigrationKinds.has(event.kind));
  assert.equal(migrations.length, 1); assert.equal(migrations[0].kind, 'listing'); assert.equal(migrations[0].code, item.row.code);
  const providerRequests = [];
  const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: r8Provider(item.input, providerRequests, { code: item.row.code }) });
  assert.ok(providerRequests.length > 0); assert.equal(canonicalJson(item.admitted.resolvedEvents), sealedEvents, 'no post-seal event append');
  assert.equal(canonicalJson(item.admitted.sourceReceipts), sealedSources, 'no post-seal source append');
  const stock = snapshot.stocks.find(stock => stock.code === item.row.code);
  assert.ok(Math.abs(stock.dailyChangePct) > 10, 'positive MUST exercise price exemption, not <=10 control');
  assert.equal(snapshot.events.filter(event => r8MigrationKinds.has(event.kind)).length, 1);
  assert.equal(snapshot.universe.added.length, 1);
  const proof = r8Proof(snapshot, item.row.code);
  assert.equal(proof.record.code, item.row.code); assert.equal(proof.record.market, market); assert.equal(proof.record.date, item.input.evaluationDate);
  assert.deepEqual(proof.record.officialRow, profileFor(item.docs, item.row), 'canonical proof wraps native row');
  const canonicalListing = r8CanonicalListing(item, item.baseline);
  assert.equal(canonicalJson(migrations[0]), canonicalJson(canonicalListing), 'first-full transition is the exact current canonical receipt');
  const transitionHash = sha256(canonicalJson(canonicalListing));
  assert.equal(proof.record.transitionSha256, transitionHash);
  assert.deepEqual(proof.record.profile, { url: item.source.url, rawSha256: item.source.rawSha256 });
  assert.equal(proof.url, item.source.url); assert.equal(proof.rawSha256, item.source.rawSha256); assert.equal(proof.sourceBytes, item.source.sourceBytes);
  assert.equal(snapshot.listingPriceEligibilities, undefined, 'C has no separate persisted conclusion array');
  const result = { ...item, snapshot, transitionHash };
  result.saved = await r8SavedPass(root, result); return result;
}
async function r8RetryIngest(root, first, { docs = null, input = first.input } = {}) {
  // Deliberately NO old-hash/digest/saved retry assertion in this setup helper:
  // the independent root cases must reach their own exact failing consumer.
  const baseline = JSON.parse(JSON.stringify(first.snapshot));
  const baselineLineage = { marketBaseline: first.baseline, evidenceRoot: root };
  docs ??= structuredClone(first.docs);
  profileFor(docs, first.row).syntheticObservation = 'ruling8 same-day new bytes';
  const item = await r8Admit(root, { ...first, input, docs }, baseline, baselineLineage);
  assert.notEqual(item.source.rawSha256, first.source.rawSha256);
  assert.deepEqual(item.admitted.resolvedEvents.filter(event => r8MigrationKinds.has(event.kind)), [], 'same-day delta consumes zero migrations');
  const events = canonicalJson(item.admitted.resolvedEvents); const sources = canonicalJson(item.admitted.sourceReceipts); const calls = [];
  const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: r8Provider(item.input, calls, { code: item.row.code }) });
  assert.ok(calls.length > 0); assert.equal(canonicalJson(item.admitted.resolvedEvents), events); assert.equal(canonicalJson(item.admitted.sourceReceipts), sources);
  assert.deepEqual(snapshot.events.filter(event => r8MigrationKinds.has(event.kind)), []);
  assert.deepEqual(snapshot.universe.added, []); assert.deepEqual(snapshot.universe.removed, []);
  assert.ok(Math.abs(snapshot.stocks.find(row => row.code === item.row.code).dailyChangePct) > 10);
  assert.equal(snapshot.listingPriceEligibilities, undefined);
  return { ...item, snapshot };
}
function r8AssertRetryDigest(item, first, root) {
  const actualLineage = item.args.baselineLineage;
  const binding = { marketBaselineSha256: sha256(canonicalJson(actualLineage.marketBaseline)), evidenceRoot: actualLineage.evidenceRoot,
    calendarSha256: sha256(canonicalJson(r8SnapshotCalendar(actualLineage.marketBaseline, item.input.calendar))) };
  assert.equal(actualLineage.evidenceRoot, root);
  assert.equal(binding.marketBaselineSha256, sha256(canonicalJson(first.baseline)));
  const preimage = {
    tradeDate: item.args.tradeDate, calendar: item.args.calendar, representativeCodes: item.args.representativeCodes, criticalCodes: item.args.criticalCodes,
    baseline: item.baseline, profiles: item.admitted.profiles, resolvedEvents: item.admitted.resolvedEvents, rawSha256: item.admitted.rawSha256, sample: item.admitted.sample,
    official: Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, [...item.admitted.official[market]].sort()])),
    sources: item.admitted.sourceReceipts.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt })), baselineLineageBinding: binding
  };
  assert.equal(item.ledger.admissionSha256, sha256(canonicalJson(JSON.parse(JSON.stringify(preimage)))), 'B exact digest binds actual controller full lineage content/root/historical calendar');
}
async function r8Retry(root, first) {
  const item = await r8RetryIngest(root, first);
  // Saved consumer is NOT bypassed by supplying the internal ingest lineage.
  const saved = await r8SavedPass(root, item, 'r8-retry-consumer.json');
  const proof = r8Proof(item.snapshot, item.row.code);
  const currentListing = r8CanonicalListing(item, first.baseline);
  const transitionHash = sha256(canonicalJson(currentListing));
  assert.equal(proof.record.transitionSha256, transitionHash, 'current bytes reconstruct exact canonical receipt hash');
  assert.notEqual(transitionHash, first.transitionHash, 'entire receipt hash changes when current authenticated source bytes change');
  assert.equal(proof.rawSha256, item.source.rawSha256); assert.equal(proof.sourceBytes, item.source.sourceBytes);
  assert.deepEqual(proof.record.profile, { url: item.source.url, rawSha256: item.source.rawSha256 });
  assert.deepEqual(proof.record.officialRow, profileFor(item.docs, item.row));
  r8AssertRetryDigest(item, first, root);
  return { ...item, saved, transitionHash };
}
async function r8FreshRejectFor(path, root, predicate) {
  const outcome = await freshConsumer(path, root);
  assert.equal(outcome.kind, 'rejected', 'true fresh consumer must reject, never setup-error or return PASS');
  assert.ok(predicate({ name: outcome.name, code: outcome.code }), 'only documented typed gate ordering accepted: ' + JSON.stringify(outcome));
}
async function r8RejectSaved(root, item, snapshot, options = item.saved.options, predicate = gate03) {
  assert.throws(() => validateMarket(snapshot, { ...options, evidenceRoot: root }), predicate);
  await writeFile(item.saved.path, canonicalJson({ snapshot, options }));
  await assert.rejects(loadConsumer(item.saved.path, root), predicate);
  await r8FreshRejectFor(item.saved.path, root, predicate);
  assert.throws(() => assemble({ ...item.input, market: snapshot, baseline: null, marketBaseline: options.baseline, evidenceRoot: root }), predicate);
}
async function r8RejectBeforeProviderCounter(root, item, args = item.args, admitted = item.admitted) {
  const path = join(root, 'state/finmind-calls.json');
  const before = Buffer.from('{ "calls":7, "synthetic":"ruling8 exact bytes" }\n'); await writeFile(path, before);
  const calls = []; let failure;
  // Use a real successful fake provider, not a 503 that could disguise a late
  // rejection. Any request (official, user_info, either FinMind host) fails 0.
  try { await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: r8Provider(item.input, calls, { code: item.row.code }) }); }
  catch (error) { failure = error; }
  assert.deepEqual(calls, [], 'free admission/lineage rejection must precede EVERY provider request');
  assert.ok(gate03(failure), 'typed G-DATA-03, not an arbitrary sentinel error');
  assert.deepEqual(await readFile(path), before, 'free rejection preserves exact counter bytes');
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence first full ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => { await r8Complete(root, market); }));
  test('ruling8 listing persistence same-day retry ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market); await r8Retry(root, first);
  }));
  test('root ruling8 saved same-day consumer ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const retry = await r8RetryIngest(root, first);
    // No transition-hash or digest expectation before this actual saved path.
    await r8SavedPass(root, retry, 'r8-root-saved.json');
  }));
  test('root ruling8 duplicate price audit ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    const snapshot = structuredClone(item.saved.snapshot);
    snapshot.events.push(structuredClone(r8Proof(snapshot, item.row.code)));
    await r8RejectSaved(root, item, snapshot, item.saved.options, r8PriceProofGate);
  }));
  for (const mode of ['lineage content', 'lineage root', 'missing lineage']) {
    test('root ruling8 changed lineage before provider ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
      const first = await r8Complete(root, market); const retry = await r8RetryIngest(root, first);
      // r8RetryIngest has a successful SAME ingest with these sealed inputs.
      // It deliberately does not call the independently broken saved consumer.
      const args = { ...retry.args, baselineLineage: structuredClone(retry.args.baselineLineage) };
      if (mode === 'missing lineage') delete args.baselineLineage;
      if (mode === 'lineage root') args.baselineLineage.evidenceRoot = join(root, 'not-controller-root');
      if (mode === 'lineage content') {
        const changed = args.baselineLineage.marketBaseline;
        const row = changed.stocks[0]; row.close = row.close === '101' ? '102' : '101';
        assert.equal(baselineIdentity(changed), baselineIdentity(first.baseline), 'short identity deliberately unchanged');
        assert.notEqual(sha256(canonicalJson(changed)), sha256(canonicalJson(first.baseline)), 'actual full content differs');
      }
      await r8RejectBeforeProviderCounter(root, retry, args);
    }));
  }
}
function r8ReplaceLeaf(value, before, after) {
  let changed = 0;
  if (value && typeof value === 'object') for (const key of Object.keys(value)) {
    if (value[key] === before) { value[key] = after; changed++; }
    else changed += r8ReplaceLeaf(value[key], before, after);
  }
  return changed;
}
const r8ProofMutations = ['wrong code', 'wrong market', 'wrong date', 'wrong URL', 'wrong route', 'wrong hash', 'raw bytes', 'native row', 'transition hash', 'missing price audit', 'duplicate price audit', 'duplicate migration', 'unused migration', 'missing context', 'source membership'];
for (const market of ['TWSE', 'TPEx']) for (const mode of r8ProofMutations) {
  test('ruling8 listing persistence saved proof ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    const snapshot = structuredClone(item.saved.snapshot); const proof = r8Proof(snapshot, item.row.code);
    if (mode === 'wrong code') proof.record.code = '9999';
    if (mode === 'wrong market') proof.record.market = market === 'TWSE' ? 'TPEx' : 'TWSE';
    if (mode === 'wrong date') proof.record.date = '2026-10-13';
    if (mode === 'wrong URL' || mode === 'wrong route') {
      const url = mode === 'wrong URL' ? 'https://example.invalid/profile' : item.source.url + '/wrong-route';
      assert.ok(r8ReplaceLeaf(proof, item.source.url, url) > 0);
    }
    if (mode === 'wrong hash') assert.ok(r8ReplaceLeaf(proof, item.source.rawSha256, '0'.repeat(64)) > 0);
    if (mode === 'raw bytes') { proof.sourceBytes += '\n'; proof.rawSha256 = sha256(proof.sourceBytes); }
    if (mode === 'native row') proof.record.officialRow[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261009';
    if (mode === 'transition hash') assert.ok(r8ReplaceLeaf(proof.record, item.transitionHash, '0'.repeat(64)) > 0);
    if (mode === 'missing price audit') snapshot.events = snapshot.events.filter(event => event !== proof);
    if (mode === 'duplicate price audit') snapshot.events.push(structuredClone(proof));
    if (mode === 'duplicate migration' || mode === 'unused migration') {
      const migration = structuredClone(snapshot.events.find(event => event.kind === 'listing'));
      if (mode === 'unused migration') migration.code = '9999';
      snapshot.events.push(migration);
    }
    if (mode === 'missing context') delete snapshot.officialContext;
    if (mode === 'source membership') snapshot.officialContext.sources = snapshot.officialContext.sources.filter(source => source.url !== item.source.url);
    const predicate = ['duplicate migration', 'unused migration', 'missing context', 'source membership'].includes(mode) ? gate03 : r8PriceProofGate;
    await r8RejectSaved(root, item, snapshot, item.saved.options, predicate);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['raw bytes', 'index URL', 'index length', 'missing CAS', 'missing index', 'missing ledger', 'replaced ledger', 'wrong root', 'missing root', 'missing baseline']) {
  test('ruling8 listing persistence trusted storage ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    let args = item.args;
    if (['raw bytes', 'index URL', 'index length', 'missing CAS'].includes(mode)) await mutateCas(root, item.source.rawSha256, mode);
    if (mode === 'missing index') {
      let count = 0;
      for (const name of await readdir(join(root, 'indices'))) {
        const index = JSON.parse(await readFile(join(root, 'indices', name), 'utf8'));
        if (index.sha256 === item.source.rawSha256) { await rm(join(root, 'indices', name)); count++; }
      }
      assert.ok(count > 0);
    }
    if (mode === 'missing ledger' || mode === 'replaced ledger') {
      const path = join(root, 'official-admissions', item.snapshot.officialContext.contextRef + '.json');
      if (mode === 'missing ledger') await rm(path); else await writeFile(path, canonicalJson({ ...item.ledger, sources: [] }));
    }
    if (mode === 'wrong root') {
      const other = join(root, 'copied-controller-root'); await mkdir(other);
      for (const dir of ['raw', 'indices', 'official-admissions']) await cp(join(root, dir), join(other, dir), { recursive: true });
      await assertFreshReject(item.saved.path, other);
      assert.throws(() => validateMarket(item.snapshot, marketOptions(item.input, item.baseline, other)), gate03);
      assert.throws(() => r1Assemble(item, item.snapshot, other), gate03);
      args = { ...args, root: other };
    } else if (mode === 'missing root') {
      await assertFreshReject(item.saved.path, undefined);
      assert.throws(() => validateMarket(item.snapshot, item.saved.options), gate03);
      assert.throws(() => r1Assemble(item, item.snapshot, undefined), gate03);
      args = { ...args, root: null };
    } else {
      await r8RejectSaved(root, item, item.snapshot, { ...item.saved.options, ...(mode === 'missing baseline' ? { baseline: null } : {}) });
      if (mode === 'missing baseline') args = { ...args, baseline: null };
    }
    await r8RejectBeforeProviderCounter(root, item, args);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['event', 'source bytes', 'source membership', 'native proof']) {
  test('ruling8 listing persistence sealed admission ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const admitted = structuredClone(item.admitted);
    if (mode === 'event') admitted.resolvedEvents.push(structuredClone(admitted.resolvedEvents.find(e => e.kind === 'listing')));
    if (mode === 'source bytes') admitted.sourceReceipts.find(s => s.url === item.source.url).sourceBytes += '\n';
    if (mode === 'source membership') admitted.sourceReceipts = admitted.sourceReceipts.filter(s => s.url !== item.source.url);
    if (mode === 'native proof') {
      const proof = admitted.resolvedEvents.find(e => e.kind === 'price-exception' && e.code === item.row.code);
      assert.ok(proof, 'C audit must be sealed before provider'); proof.record.officialRow[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261013';
    }
    await r8RejectBeforeProviderCounter(root, item, item.args, admitted);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['missing', 'future', 'before baseline']) {
  test('ruling8 listing persistence free profile gate ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    await r8Complete(join(root, 'direct-positive'), market);
    await sandbox(async liveRoot => {
      const good = await r8Fixture(market);
      const old = { ...good.input, market: good.baseline, evaluationDate: good.baseline.tradeDate, calendar: good.old.calendar, filings: good.old.filings };
      await installBaseline(liveRoot, baselineInput(old));
      assertAdmissionProbe(await runFake(liveRoot, good.input, good.docs), good.docs.keys());
    });
    const bad = await r8Fixture(market); const profile = profileFor(bad.docs, bad.row); const key = market === 'TWSE' ? '上市日期' : 'DateOfListing';
    if (mode === 'missing') { delete profile[key]; if (market === 'TPEx') profile.Date = '1151012'; }
    if (mode === 'future') profile[key] = '20261013';
    if (mode === 'before baseline') profile[key] = '20261008';
    const requests = []; const mismatches = []; let failure;
    try { await admitOfficialMarket({ ...admissionArgs(bad.input, bad.baseline, join(root, 'negative')), fetchImpl: r8Official(r8Bytes(bad.docs), requests, mismatches) }); }
    catch (error) { failure = error; }
    assert.deepEqual(mismatches, []); assert.ok(gate03(failure), 'free profile semantics must fail with G-DATA-03');
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
    const old = { ...bad.input, market: bad.baseline, evaluationDate: bad.baseline.tradeDate, calendar: bad.old.calendar, filings: bad.old.filings };
    await installBaseline(root, baselineInput(old)); assertFreeStop(await runFake(root, bad.input, bad.docs));
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['ordinary', 'prior listing day', 'other ordinary high', 'NaN']) {
  test('ruling8 listing persistence numeric policy ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    if (mode === 'NaN') {
      const snapshot = structuredClone(first.snapshot); snapshot.stocks.find(row => row.code === first.row.code).dailyChangePct = NaN;
      assert.throws(() => validateMarket(snapshot, marketOptions(first.input, first.baseline, root)), r8Gate05); return;
    }
    const fixture = await r8Fixture(market);
    if (mode === 'ordinary') fixture.baseline = coreFixture('2026-10-08').market;
    if (mode === 'prior listing day') profileFor(fixture.docs, fixture.row)[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261009';
    const item = await r8Admit(join(root, 'numeric-negative'), fixture);
    const ordinary = item.input.market.stocks.find(row => row.code !== item.row.code && /^90\d{2}$/.test(row.code)); assert.ok(ordinary);
    const calls = [];
    await assert.rejects(ingestMarket({ ...item.args, officialInputs: item.admitted, token,
      fetchImpl: r8Provider(item.input, calls, { code: item.row.code, otherCode: mode === 'other ordinary high' ? ordinary.code : null }) }), r8Gate05);
    assert.ok(calls.length > 0, 'numeric rejection depends on actual provider returns, NOT free prediction');
  }));
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence malformed provider ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); // SAME ingest positive first
    const calls = []; const provider = r8Provider(item.input, calls, { code: item.row.code });
    const critical = item.args.criticalCodes[0]; assert.ok(critical); let changed = 0;
    await assert.rejects(ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: async (url, init) => {
      const doc = await (await provider(url, init)).json(); const u = new URL(url);
      if (u.searchParams.get('dataset') === 'TaiwanStockPrice' && !u.searchParams.has('data_id') && u.searchParams.get('start_date') === item.input.evaluationDate) {
        const row = doc.data.find(row => row.stock_id === critical); assert.ok(row); row.close = 'NaN'; changed++;
      }
      return response(doc);
    } }), r8Gate02, 'malformed numeric provider close cannot become a valid critical close or price exception');
    assert.equal(changed, 1, 'actual provider response, not saved snapshot mutation'); assert.ok(calls.length > 0);
  }));
}
for (const direction of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence transfer no exception ' + direction + ' ' + label(transferDate), () => sandbox(async root => {
    const fixture = direction === 'TWSE' ? await transferFixture() : await removalOrReverseFixture('reverse');
    profileFor(fixture.docs, fixture.row)[direction === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261013';
    const item = direction === 'TWSE' ? await completeTransfer(root, fixture) : await completeRemovalOrReverse(root, fixture);
    await r8SavedPass(root, item);
    const calls = [];
    await assert.rejects(ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: r8Provider(item.input, calls, { code: item.row.code }) }), r8Gate05);
    assert.ok(calls.length > 0);
  }));
}
for (const market of ['TWSE', 'TPEx']) for (const mode of ['missing lineage', 'lineage content', 'lineage root', 'prior proof', 'current source', 'old transition hash', 'current native proof', 'current proof hash', 'current proof source', 'copied prior audit']) {
  test('ruling8 listing persistence retry authority ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market); const retry = await r8Retry(root, first);
    if (mode === 'missing lineage' || mode === 'lineage content' || mode === 'lineage root') {
      const args = { ...retry.args, baselineLineage: structuredClone(retry.args.baselineLineage) };
      if (mode === 'missing lineage') delete args.baselineLineage;
      if (mode === 'lineage root') args.baselineLineage.evidenceRoot = join(root, 'not-controller-root');
      if (mode === 'lineage content') {
        const changed = args.baselineLineage.marketBaseline;
        const row = changed.stocks[0]; row.close = row.close === '101' ? '102' : '101';
        assert.equal(baselineIdentity(changed), baselineIdentity(first.baseline));
        assert.notEqual(sha256(canonicalJson(changed)), sha256(canonicalJson(first.baseline)));
      }
      await r8RejectBeforeProviderCounter(root, retry, args);
    } else if (mode === 'prior proof') {
      // R3 contract reconciliation, NOT a product repair to old eligibility:
      // C derives CURRENT proof. The saved API's baseline is a membership
      // comparison, not a request to recursively revalidate all prior audits.
      // Keep the original mutation, but demonstrate non-authority both ways.
      const currentBytes = canonicalJson(retry.saved.snapshot);
      const inventory = await r1TrustInventory(root);
      const prior = structuredClone(retry.baseline);
      r8Proof(prior, first.row.code).record.officialRow[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261009';
      assert.equal(baselineIdentity(prior), baselineIdentity(retry.baseline));
      const options = { ...retry.saved.options, baseline: prior };
      const positive = structuredClone(retry.saved.snapshot);
      await writeFile(retry.saved.path, canonicalJson({ snapshot: positive, options }));
      assert.equal(validateMarket(positive, { ...options, evidenceRoot: root }).status, 'PASS', 'irrelevant prior audit does not replace current authenticated bytes');
      assert.equal((await loadConsumer(retry.saved.path, root)).result.status, 'PASS');
      await assertFreshPass(retry.saved.path, root);
      assert.equal(assemble({ ...retry.input, market: positive, baseline: null, marketBaseline: prior, evidenceRoot: root }).assembled.schema, 'imap.assembled/v1');
      assert.equal(canonicalJson(positive), currentBytes, 'no repair or persisted eligibility added to current snapshot');
      assert.equal(r8Proof(positive, retry.row.code).record.transitionSha256, sha256(canonicalJson(r8CanonicalListing(retry, first.baseline))));
      assert.deepEqual(positive.events.filter(event => r8MigrationKinds.has(event.kind)), []);
      r8AssertRetryDigest(retry, first, root);
      // Stronger safety: an intact, authentic old IPO audit may NOT fill a
      // missing CURRENT audit. Use the unmodified prior baseline as authority
      // temptation; its proof is valid for first-full, not current admission.
      const missing = structuredClone(retry.saved.snapshot);
      missing.events = missing.events.filter(event => !(event.code === retry.row.code && event.kind === 'price-exception'));
      assert.equal(r8Proof(retry.saved.options.baseline, retry.row.code).rawSha256, first.source.rawSha256);
      await r8RejectSaved(root, retry, missing, retry.saved.options, r8PriceProofGate);
      assert.deepEqual(await r1TrustInventory(root), inventory);
    } else if (mode === 'current source') {
      const changed = structuredClone(retry.admitted);
      const source = changed.sourceReceipts.find(source => source.url === retry.source.url);
      source.sourceBytes = first.source.sourceBytes; source.rawSha256 = first.source.rawSha256;
      await r8RejectBeforeProviderCounter(root, retry, retry.args, changed);
    } else {
      const changed = structuredClone(retry.saved.snapshot); const proof = r8Proof(changed, retry.row.code);
      assert.notEqual(first.transitionHash, retry.transitionHash);
      if (mode === 'old transition hash') proof.record.transitionSha256 = first.transitionHash;
      if (mode === 'current proof hash') proof.record.transitionSha256 = '0'.repeat(64);
      if (mode === 'current native proof') proof.record.officialRow[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261009';
      if (mode === 'current proof source') { proof.sourceBytes += '\n'; proof.rawSha256 = sha256(proof.sourceBytes); proof.record.profile.rawSha256 = proof.rawSha256; }
      if (mode === 'copied prior audit') changed.events[changed.events.indexOf(proof)] = structuredClone(r8Proof(first.saved.snapshot, first.row.code));
      await r8RejectSaved(root, retry, changed, retry.saved.options, r8PriceProofGate);
    }
  }));
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence new admission prior day ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const positive = await r8RetryIngest(root, first); // genuine SAME admission/ingest positive
    const docs = structuredClone(positive.docs);
    const key = market === 'TWSE' ? '上市日期' : 'DateOfListing';
    profileFor(docs, first.row)[key] = '20261009';
    const bytes = r8Bytes(docs); const requests = []; const mismatches = [];
    const path = join(root, 'state/finmind-calls.json'); const before = Buffer.from('{ "calls":7, "synthetic":"new admission" }\n'); await writeFile(path, before);
    let admitted; let failure;
    try { admitted = await admitOfficialMarket({ ...positive.args, fetchImpl: r8Official(bytes, requests, mismatches) }); }
    catch (error) { failure = error; }
    assert.deepEqual(mismatches, []); assert.ok(requests.includes(positive.source.url), 'new changed profile actually fetched');
    assert.equal(requests.some(url => finmindHost(new URL(url).hostname)), false);
    assert.deepEqual(await readFile(path), before);
    if (failure) {
      assert.ok(gate03(failure), 'free semantic rejection may be G-DATA-03 only');
    } else {
      const current = admitted.sourceReceipts.find(source => source.url === positive.source.url); assert.ok(current);
      assert.equal(current.sourceBytes, bytes.get(current.url)); assert.notEqual(current.rawSha256, positive.source.rawSha256);
      assert.equal(await verifyRawReceipt({ root, ...current }), true);
      assert.deepEqual(admitted.resolvedEvents.filter(e => e.kind === 'price-exception' && e.code === first.row.code), [], 'new previous-day source must not inherit old price proof');
      assert.deepEqual(admitted.resolvedEvents.filter(e => r8MigrationKinds.has(e.kind)), [], 'no same-day migration invented');
      const calls = [];
      await assert.rejects(ingestMarket({ ...positive.args, officialInputs: admitted, token, fetchImpl: r8Provider(first.input, calls, { code: first.row.code }) }), r8Gate05);
      assert.ok(calls.length > 0, 'only provider reveals >10%; not a free G-DATA-05 prediction');
    }
  }));
  test('ruling8 listing persistence full runLive same-day ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const full = baselineInput({ ...first.input, market: first.saved.snapshot, fullMarket: first.saved.snapshot,
      marketBaseline: first.baseline, evidenceRoot: root });
    await installBaseline(root, full);
    // No filings were ingested in this root: boundedReplay cannot silently
    // bypass the unique user_info sentinel with complete provider cache.
    for (const source of FILINGS_SOURCES) assert.equal(first.snapshot.officialContext.sources.some(s => s.url === source.url), false);
    const docs = structuredClone(first.docs); profileFor(docs, first.row).syntheticObservation = 'full runLive retry';
    assertAdmissionProbe(await runFake(root, first.input, docs), docs.keys());
    // Existing runFake asserts exact official closure -> fake user_info503,
    // zero successful quota/provider responses, reader/releases/deadline intact.
  }));
  test('ruling8 listing persistence fallback same-day ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    const baseline = structuredClone(first.snapshot); const baselineLineage = { marketBaseline: first.baseline, evidenceRoot: root };
    const docs = structuredClone(first.docs); profileFor(docs, first.row).syntheticObservation = 'fallback current bytes';
    const bytes = r8Bytes(docs); const requests = []; const mismatches = []; const providerCalls = [];
    const official = r8Official(bytes, requests, mismatches); const provider = r8Provider(first.input, providerCalls, { code: first.row.code });
    const args = { ...admissionArgs(first.input, baseline, root), baselineLineage };
    const { snapshot } = await ingestMarket({ ...args, token, fetchImpl: async (url, init) => {
      if (finmindHost(new URL(url).hostname)) return provider(url, init);
      return official(url, init);
    } }); // officialInputs intentionally omitted, not null supplied as a mock
    assert.deepEqual(mismatches, []);
    const expected = marketRequestPlan(first.input.evaluationDate, first.input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
    assert.deepEqual(requests.slice().sort(), expected.slice().sort()); assert.ok(providerCalls.length > 0);
    assert.deepEqual(snapshot.events.filter(e => r8MigrationKinds.has(e.kind)), []);
    assert.deepEqual(snapshot.universe.added, []); assert.deepEqual(snapshot.universe.removed, []);
    assert.ok(Math.abs(snapshot.stocks.find(row => row.code === first.row.code).dailyChangePct) > 10);
    const proof = r8Proof(snapshot, first.row.code);
    assert.equal(proof.sourceBytes, bytes.get(proof.url)); assert.equal(proof.rawSha256, sha256(bytes.get(proof.url)));
    const currentSource = { url: proof.url, sourceBytes: bytes.get(proof.url), rawSha256: sha256(bytes.get(proof.url)), fetchedAt: proof.fetchedAt };
    assert.equal(await verifyRawReceipt({ root, ...currentSource }), true);
    const canonical = r8CanonicalListing({ ...first, docs, source: currentSource }, first.baseline);
    assert.equal(proof.record.transitionSha256, sha256(canonicalJson(canonical)));
    await r8SavedPass(root, { ...first, baseline, args, snapshot }, 'r8-fallback.json');
  }));
  test('ruling8 listing persistence historical calendar ' + market + ' ' + label('2026-10-12') + ' / future ' + label('2026-10-23'), () => sandbox(async root => {
    const controllerCalendar = r8DefaultCalendar();
    assert.ok(controllerCalendar.extraClosures?.some(row => row.date === '2026-10-23'), 'setup: actual reviewed future closure, not invented announcement');
    const historical = structuredClone(controllerCalendar); delete historical.extraClosures;
    const fixture = await r8Fixture(market);
    // Fixture-only legacy data BEFORE admission: all windows precede the future
    // closure, so regenerate exact calendar bindings without changing sessions.
    for (const input of [fixture.input, fixture.old]) {
      input.calendar = historical; input.market.calendarSha256 = sha256(canonicalJson(historical));
      assert.equal(validateMarket(input.market, marketOptions(input)).status, 'PASS');
    }
    const first = await r8Complete(root, market, fixture);
    const restored = r8SnapshotCalendar(first.snapshot, controllerCalendar);
    assert.equal(canonicalJson(restored), canonicalJson(historical));
    const item = { ...first, input: { ...first.input, calendar: restored } };
    await r8SavedPass(root, item, 'r8-historical-calendar.json');
    assert.throws(() => validateMarket(first.snapshot, { ...marketOptions(first.input, first.baseline, root), calendar: controllerCalendar }), r8GateCal, 'raw new calendar is not the snapshot calendar');
    const bad = structuredClone(first.snapshot); bad.calendarSha256 = '0'.repeat(64);
    assert.throws(() => r8SnapshotCalendar(bad, controllerCalendar), r8GateCal, 'independent one-hash mutation must not be repaired by fallback');
    // Revalidation of the old trusted full through the actual early controller
    // uses defaultCalendar (with that future closure) and snapshotCalendar.
    const full = baselineInput({ ...first.input, market: first.snapshot, fullMarket: first.snapshot, marketBaseline: first.baseline, evidenceRoot: root });
    await installBaseline(root, full);
    const next = await approvedInput('2026-10-13'); const docs = officialBodies(next);
    const url = [...docs.keys()].find(value => value.includes('MI_INDEX?')); assert.ok(url);
    docs.get(url).date = first.snapshot.tradeDate.replaceAll('-', '');
    const calls = []; const before = Buffer.from('{ "calls":7, "synthetic":"historical calendar" }\n');
    const counter = join(root, 'state/finmind-calls.json'); await writeFile(counter, before);
    const pointer = await currentTarget(root); const releases = await readdir(join(root, 'site/releases'));
    const report = await runLive({ root, evaluationDate: next.evaluationDate, runDate: next.runDate, judgmentBundleId: next.judgment.bundleId,
      now: new Date(next.evaluationDate + 'T15:10:00+08:00'), fetchImpl: async (requested, init) => {
        calls.push({ url: String(requested), authorization: init?.headers?.Authorization ?? null });
        if (String(requested) !== url) return response({ synthetic: 'unexpected historical calendar sentinel URL' }, 503);
        return response(docs.get(url));
      } });
    assert.equal(report.scope, 'critical-early'); assert.equal(report.status, 'STOP'); assert.equal(report.reasonCode, 'IMAP_EARLY_NOT_AVAILABLE_DATE');
    assert.deepEqual(calls, [{ url, authorization: null }]); assert.equal(report.finmindCalls, 0); assert.equal(report.finmind.actualCalls, 0);
    assert.deepEqual(await readFile(counter), before); assert.equal(await currentTarget(root), pointer);
    assert.deepEqual(await readdir(join(root, 'site/releases')), releases);
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null); await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
  }));
}
for (const market of ['TWSE', 'TPEx']) {
  test('ruling8 listing persistence saved retry early sentinel ' + market + ' ' + label('2026-10-13'), () => sandbox(async root => {
    const first = await r8Complete(root, market); const retry = await r8Retry(root, first);
    const full = baselineInput({ ...retry.input, market: retry.saved.snapshot, fullMarket: retry.saved.snapshot, marketBaseline: retry.baseline, evidenceRoot: root,
      fullMarketLineage: { marketBaseline: retry.baseline, evidenceRoot: root } });
    await installBaseline(root, full);
    const path = join(root, 'calculations', full.releaseId, 'inputs.json'); const savedBytes = await readFile(path);
    const next = await approvedInput('2026-10-13'); const docs = officialBodies(next);
    const url = [...docs.keys()].find(value => value.includes('MI_INDEX?')); assert.ok(url);
    docs.get(url).date = retry.snapshot.tradeDate.replaceAll('-', '');
    const before = Buffer.from('{ "calls": 7, "synthetic": "ruling8 early sentinel" }\n');
    const counter = join(root, 'state/finmind-calls.json'); await writeFile(counter, before);
    const pointer = await currentTarget(root); const releases = await readdir(join(root, 'site/releases')); const calls = [];
    const report = await runLive({ root, evaluationDate: next.evaluationDate, runDate: next.runDate, judgmentBundleId: next.judgment.bundleId,
      now: new Date(next.evaluationDate + 'T15:10:00+08:00'), fetchImpl: async (requested, init) => {
        calls.push({ url: String(requested), authorization: init?.headers?.Authorization ?? null });
        if (String(requested) !== url) return response({ synthetic: 'unexpected sentinel transport' }, 503);
        return response(docs.get(url));
      } });
    assert.equal(report.scope, 'critical-early'); assert.equal(report.status, 'STOP'); assert.equal(report.reasonCode, 'IMAP_EARLY_NOT_AVAILABLE_DATE');
    assert.deepEqual(calls, [{ url, authorization: null }]); assert.equal(report.finmindCalls, 0); assert.equal(report.finmind.actualCalls, 0);
    assert.deepEqual(await readFile(counter), before); assert.deepEqual(await readFile(path), savedBytes);
    assert.equal(await currentTarget(root), pointer); assert.deepEqual(await readdir(join(root, 'site/releases')), releases);
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null); await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
    assert.equal(JSON.parse(await readFile(join(root, 'site/status.json'), 'utf8')).nextExpectedAt, pendingDeadline);
    // Finite sentinel only, NOT successful dynamic full->early/publish/browser.
  }));
}

// R3 saved-boundary reproducers. Profile authenticity is a prerequisite, NOT
// proof that target-market entry is an IPO. Never mutate admission or storage.
async function r8AuthenticateProfile(root, item, docs) {
  const url = marketRequestPlan(item.input.evaluationDate, item.input.calendar).urls.find(value => value.endsWith(item.row.market === 'TWSE' ? '/t187ap03_L' : '/mopsfin_t187ap03_O'));
  const members = item.admitted.sourceReceipts.filter(source => source.url === url);
  assert.equal(members.length, 1); const source = members[0];
  assert.equal(sha256(source.sourceBytes), source.rawSha256);
  assert.deepEqual(JSON.parse(source.sourceBytes), docs.get(url));
  assert.equal(await verifyRawReceipt({ root, ...source }), true);
  assert.equal(item.snapshot.source.rawSha256['universe-' + item.row.market], source.rawSha256);
  const bytes = await readFile(join(root, 'official-admissions', item.snapshot.officialContext.contextRef + '.json'));
  assert.equal(sha256(bytes), item.snapshot.officialContext.contextRef);
  const ledger = JSON.parse(bytes); assert.equal(ledger.physicalRoot, root);
  assert.equal(ledger.sources.filter(member => member.url === source.url && member.rawSha256 === source.rawSha256 && member.fetchedAt === source.fetchedAt).length, 1);
  item.ledger = ledger; // test fixture projection of the authenticated CURRENT ledger, never persisted
  return source;
}
function r8ForgedProfileAudit(item, source, earlierBaseline) {
  const contextSha256 = sha256(canonicalJson({ tradeDate: item.input.evaluationDate, baselineSha256: baselineIdentity(earlierBaseline) }));
  const listing = findOfficialMigration({ code: item.row.code, kind: 'listing', name: item.row.name, toMarket: item.row.market,
    baselineDate: earlierBaseline.tradeDate, tradeDate: item.input.evaluationDate }, [{ ...source, provenance: 'controlled-cas/v1', contextSha256 }]);
  assert.ok(listing, 'setup: authentic target-market entry date independently parses as a profile listing');
  assert.equal(listing.date, item.input.evaluationDate);
  return r8ListingPriceException(listing, item.row.market);
}
async function r8TransferControl(root, direction) {
  const fixture = direction === 'TWSE' ? await transferFixture() : await removalOrReverseFixture('reverse');
  profileFor(fixture.docs, fixture.row)[direction === 'TWSE' ? '上市日期' : 'DateOfListing'] = '20261013';
  const item = direction === 'TWSE' ? await completeTransfer(root, fixture) : await completeRemovalOrReverse(root, fixture);
  item.saved = await r8SavedPass(root, item, 'r8-transfer-probe.json');
  assert.equal(item.snapshot.events.some(event => event.kind === 'price-exception'), false);
  const migrations = item.snapshot.events.filter(event => r8MigrationKinds.has(event.kind));
  assert.equal(migrations.length, 1); assert.equal(migrations[0].kind, 'market-transfer');
  assert.equal(migrations[0].code, item.row.code);
  assert.ok(Math.abs(item.snapshot.stocks.find(row => row.code === item.row.code).dailyChangePct) <= 10);
  assert.notEqual(item.baseline.stocks.find(row => row.code === item.row.code).market, direction);
  const source = await r8AuthenticateProfile(root, item, fixture.docs);
  return { ...item, docs: fixture.docs, source };
}
for (const direction of ['TWSE', 'TPEx']) {
  test('root ruling8 forged transfer price audit ' + direction + ' ' + label(transferDate), () => sandbox(async root => {
    const item = await r8TransferControl(root, direction);
    const inventory = await r1TrustInventory(root);
    const snapshot = structuredClone(item.saved.snapshot);
    snapshot.events.push(r8ForgedProfileAudit(item, item.source, item.baseline));
    snapshot.stocks.find(row => row.code === item.row.code).dailyChangePct = 11;
    assert.equal(snapshot.events.filter(event => r8MigrationKinds.has(event.kind)).length, 1, 'no extra migration introduced by forged price audit');
    await r8RejectSaved(root, item, snapshot, item.saved.options, r8PriceProofGate);
    assert.deepEqual(await r1TrustInventory(root), inventory, 'authentic profile/CAS/ledger unchanged');
  }));
  test('root ruling8 same-day transfer forged price audit ' + direction + ' ' + label(transferDate), () => sandbox(async root => {
    const first = await r8TransferControl(root, direction);
    const baseline = structuredClone(first.saved.snapshot);
    const docs = structuredClone(first.docs);
    profileFor(docs, first.row).syntheticObservation = 'same-day transfer new profile bytes';
    const args = { ...admissionArgs(first.input, baseline, root), baselineLineage: { marketBaseline: first.baseline, evidenceRoot: root } };
    const officialRequests = []; const mismatches = []; const bytes = r8Bytes(docs);
    const admitted = await admitOfficialMarket({ ...args, fetchImpl: r8Official(bytes, officialRequests, mismatches) });
    assert.deepEqual(mismatches, []);
    const marketUrls = marketRequestPlan(first.input.evaluationDate, first.input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
    for (const url of marketUrls) assert.equal(officialRequests.filter(value => value === url).length, 1, 'current official market/profile fetched exactly once');
    assert.equal(officialRequests.some(url => finmindHost(new URL(url).hostname)), false);
    // C may consult existing action sources while resolving earlier lineage,
    // but no network or action refetch is allowed AFTER this admission seal.
    assert.deepEqual(admitted.resolvedEvents.filter(event => r8MigrationKinds.has(event.kind)), []);
    assert.equal(admitted.resolvedEvents.some(event => event.kind === 'price-exception'), false);
    const sealProjection = () => canonicalJson({ events: admitted.resolvedEvents, sources: admitted.sourceReceipts,
      official: Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, [...admitted.official[market]].sort()])) });
    const sealed = sealProjection(); const calls = [];
    const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(first.input, calls) });
    assert.ok(calls.length > 0); assert.equal(sealProjection(), sealed);
    assert.deepEqual(snapshot.events.filter(event => r8MigrationKinds.has(event.kind)), []);
    assert.deepEqual(snapshot.universe.added, []); assert.deepEqual(snapshot.universe.removed, []);
    const retry = { ...first, baseline, args, admitted, snapshot, docs };
    retry.saved = await r8SavedPass(root, retry, 'r8-transfer-retry.json');
    const source = await r8AuthenticateProfile(root, retry, docs);
    assert.notEqual(source.rawSha256, first.source.rawSha256);
    r8AssertRetryDigest(retry, first, root);
    const inventory = await r1TrustInventory(root);
    const changed = structuredClone(retry.saved.snapshot);
    changed.events.push(r8ForgedProfileAudit(retry, source, first.baseline));
    changed.stocks.find(row => row.code === retry.row.code).dailyChangePct = 11;
    assert.deepEqual(changed.events.filter(event => r8MigrationKinds.has(event.kind)), [], 'same-day forged audit cannot justify an added transition');
    await r8RejectSaved(root, retry, changed, retry.saved.options, r8PriceProofGate);
    assert.deepEqual(await r1TrustInventory(root), inventory);
  }));
}
for (const market of ['TWSE', 'TPEx']) {
  test('root ruling8 forged ordinary price audit ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const fixture = await r8Fixture(market);
    fixture.baseline = coreFixture('2026-10-08').market; // code already present in SAME market
    const item = await r8Admit(root, fixture);
    const calls = []; const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: providerTransport(item.input, calls) });
    assert.ok(calls.length > 0); item.snapshot = snapshot;
    item.saved = await r8SavedPass(root, item, 'r8-ordinary-probe.json');
    assert.equal(item.baseline.stocks.find(row => row.code === item.row.code).market, market);
    assert.deepEqual(snapshot.events.filter(event => r8MigrationKinds.has(event.kind)), []);
    assert.equal(snapshot.events.some(event => event.kind === 'price-exception'), false);
    const source = await r8AuthenticateProfile(root, item, fixture.docs);
    const inventory = await r1TrustInventory(root);
    const changed = structuredClone(item.saved.snapshot);
    changed.events.push(r8ForgedProfileAudit(item, source, item.baseline));
    changed.stocks.find(row => row.code === item.row.code).dailyChangePct = 11;
    await r8RejectSaved(root, item, changed, item.saved.options, r8PriceProofGate);
    assert.deepEqual(await r1TrustInventory(root), inventory);
  }));
  test('root ruling8 snapshot universe source hash ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    const inventory = await r1TrustInventory(root);
    const changed = structuredClone(item.saved.snapshot);
    const different = item.source.rawSha256 === 'a'.repeat(64) ? 'b'.repeat(64) : 'a'.repeat(64);
    changed.source.rawSha256['universe-' + market] = different;
    assert.notEqual(changed.source.rawSha256['universe-' + market], item.source.rawSha256);
    assert.equal(r8Proof(changed, item.row.code).rawSha256, item.source.rawSha256, 'ONLY source mapping changed, not authentic audit');
    await r8RejectSaved(root, item, changed, item.saved.options, r8PriceProofGate);
    assert.deepEqual(await r1TrustInventory(root), inventory);
  }));
  test('root ruling8 retry universe source hash ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market); const retry = await r8Retry(root, first);
    const changed = structuredClone(retry.saved.snapshot);
    changed.source.rawSha256['universe-' + market] = first.source.rawSha256;
    assert.notEqual(first.source.rawSha256, retry.source.rawSha256);
    assert.equal(r8Proof(changed, retry.row.code).rawSha256, retry.source.rawSha256, 'current audit retained; old real hash is not authority for current mapping');
    await r8RejectSaved(root, retry, changed, retry.saved.options, r8PriceProofGate);
  }));
}


// ruling9 admission opening BUILD suffix. All preceding 206101 bytes stay exact.
// This suite deliberately reuses the genuine admission/ingest and four saved
// consumers above. No runtime helper exports or public consumer args are added.
import { recordOfficialAdmission as r9RecordAdmission, readOfficialAdmission as r9ReadAdmission } from './raw-store.mjs';

test.before(async () => {
  const bytes = await readFile(fileURLToPath(import.meta.url));
  assert.equal(sha256(bytes.subarray(0, 205978)), '52898f64324dd096c1fa9f4c2d671013637b27deecc3c46102327425c39d7bce', 'ruling9 preserves the COMPLETE prior test file, not only the old 149392-byte prefix');
});

function r9ExpectedP(item) {
  // EXACT old admissionDigest input shape, including null B. JSON normalization
  // removes undefined as before; do not add actual earlier-full/calendar bytes.
  return JSON.parse(JSON.stringify({
    tradeDate: item.args.tradeDate, calendar: item.args.calendar,
    representativeCodes: item.args.representativeCodes, criticalCodes: item.args.criticalCodes,
    baseline: item.baseline, baselineLineageBinding: item.admitted.baselineLineageBinding ?? null,
    profiles: item.admitted.profiles, resolvedEvents: item.admitted.resolvedEvents,
    rawSha256: item.admitted.rawSha256, sample: item.admitted.sample,
    official: Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, [...item.admitted.official[market]].sort()])),
    sources: item.admitted.sourceReceipts.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt }))
  }));
}
async function r9GenuineRecord(root, item) {
  const contextRef = item.snapshot.officialContext.contextRef;
  const path = join(root, 'official-admissions', contextRef + '.json');
  const bytes = await readFile(path);
  assert.equal(sha256(bytes), contextRef);
  const record = JSON.parse(bytes);
  assert.equal(record.physicalRoot, root);
  assert.ok(record.admissionPreimage && typeof record.admissionPreimage === 'object', 'new genuine admission must persist its opening');
  assert.equal(canonicalJson(record.admissionPreimage), canonicalJson(r9ExpectedP(item)), 'producer persists EXACT old JSON-normalized digest preimage');
  assert.equal(sha256(canonicalJson(record.admissionPreimage)), record.admissionSha256);
  assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef })), canonicalJson(record), 'real reader positive before any malformed-ledger negative');
  return { contextRef, path, bytes, record };
}
async function r9Pass(root, item, snapshot = item.snapshot, pathName = 'r9-consumer.json') {
  return r8SavedPass(root, { ...item, snapshot }, pathName);
}
async function r9RejectAll(evidenceRoot, item, saved, snapshot) {
  await writeFile(saved.path, canonicalJson({ snapshot, options: saved.options }));
  // Attempt ALL four negative consumers even when the first assertion fails.
  // Do not accept generic rejection, setup failure, G-DATA-05 or HTTP sentinels.
  const failures = [];
  for (const [name, check] of [
    ['direct', () => assert.throws(() => validateMarket(snapshot, { ...saved.options, evidenceRoot }), gate03)],
    ['JSON loader', () => assert.rejects(loadConsumer(saved.path, evidenceRoot), gate03)],
    ['fresh OS Node', () => assertFreshReject(saved.path, evidenceRoot)],
    ['assemble', () => assert.throws(() => assemble({ ...item.input, market: snapshot, baseline: null,
      marketBaseline: saved.options.baseline, evidenceRoot }), gate03)]
  ]) {
    try { await check(); }
    catch (error) { failures.push({ consumer: name, name: error.name, message: error.message }); }
  }
  assert.deepEqual(failures, [], 'all four saved negatives must actually reach typed G-DATA-03; details=' + JSON.stringify(failures));
}
function r9Bind(snapshot, contextRef) {
  const changed = structuredClone(snapshot);
  changed.officialContext.contextRef = contextRef;
  changed.source.officialAdmission = contextRef;
  return changed;
}
async function r9NewRecord(root, original, mutate, { rehashAdmission = false } = {}) {
  const record = structuredClone(original.record);
  mutate(record);
  if (rehashAdmission) record.admissionSha256 = sha256(canonicalJson(record.admissionPreimage));
  const bytes = canonicalJson(record); const contextRef = sha256(bytes);
  assert.notEqual(contextRef, original.contextRef, 'negative/legacy fixture gets a NEW immutable file; never overwrite genuine admission');
  await writeFile(join(root, 'official-admissions', contextRef + '.json'), bytes, { flag: 'wx', mode: 0o600 });
  assert.deepEqual(await readFile(original.path), original.bytes, 'genuine record stays byte-identical');
  return { record, contextRef };
}
async function r9Ordinary(root, market) {
  const fixture = await r8Fixture(market);
  fixture.baseline = coreFixture('2026-10-08').market; // target already present
  const item = await r8Admit(root, fixture); const calls = [];
  const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token,
    fetchImpl: providerTransport(item.input, calls) });
  assert.ok(calls.length > 0, 'genuine direct ingest, not ledger-only fixture');
  assert.equal(snapshot.events.some(event => event.kind === 'price-exception'), false);
  assert.ok(snapshot.stocks.every(row => row.dailyChangePct === null || Math.abs(row.dailyChangePct) <= 10));
  item.snapshot = snapshot; item.saved = await r9Pass(root, item);
  return item;
}

for (const market of ['TWSE', 'TPEx']) {
  test('ruling9 admission opening producer exact P first-full and retry ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market);
    await r9GenuineRecord(root, first);
    const retry = await r8Retry(root, first);
    const { record } = await r9GenuineRecord(root, retry);
    assert.deepEqual(retry.snapshot.events.filter(event => r8MigrationKinds.has(event.kind)), []);
    assert.deepEqual(retry.snapshot.universe.added, []);
    assert.deepEqual(retry.snapshot.universe.removed, []);
    assert.equal(record.admissionPreimage.resolvedEvents.filter(event => event.kind === 'price-exception' && event.code === retry.row.code).length, 1);
    assert.equal(canonicalJson(r8Proof(retry.snapshot, retry.row.code)), canonicalJson(record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === retry.row.code)));
    r8AssertRetryDigest(retry, first, root);
  }));

  test('ruling9 admission opening writer immutable roundtrip and mismatched hash ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market);
    const original = await r9GenuineRecord(root, item);
    const args = { root, context: original.record.context, admissionSha256: original.record.admissionSha256,
      sources: item.admitted.sourceReceipts, admissionPreimage: structuredClone(original.record.admissionPreimage) };
    const inventory = await r1TrustInventory(root);
    assert.equal(await r9RecordAdmission(args), original.contextRef, 'writer same authentic P is the same immutable full-record hash');
    assert.deepEqual(await readFile(original.path), original.bytes);
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: original.contextRef })), canonicalJson(original.record));
    const bad = structuredClone(args.admissionPreimage); bad.tradeDate = '2026-10-13';
    assert.notEqual(sha256(canonicalJson(bad)), args.admissionSha256);
    await assert.rejects(r9RecordAdmission({ ...args, admissionPreimage: bad }), gate03);
    assert.deepEqual(await r1TrustInventory(root), inventory, 'mismatched opening creates/replaces no CAS/index/ledger file');
  }));

  test('ruling9 admission opening legacy ordinary no exception ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r9Ordinary(root, market);
    const original = await r9GenuineRecord(root, item);
    const legacy = await r9NewRecord(root, original, record => { delete record.admissionPreimage; });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: legacy.contextRef })), canonicalJson(legacy.record));
    const snapshot = r9Bind(item.snapshot, legacy.contextRef);
    const inventory = await r1TrustInventory(root);
    await r9Pass(root, item, snapshot, 'r9-legacy-ordinary.json');
    assert.deepEqual(await r1TrustInventory(root), inventory, 'legacy ordinary validation must not silently add opening, rebuild or rewrite');
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening legacy cannot grant price exception ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const legacy = await r9NewRecord(root, original, record => { delete record.admissionPreimage; });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: legacy.contextRef })), canonicalJson(legacy.record), 'reader supports legacy records, NOT new price authorization');
    const inventory = await r1TrustInventory(root);
    await r9RejectAll(root, item, saved, r9Bind(saved.snapshot, legacy.contextRef));
    assert.deepEqual(await r1TrustInventory(root), inventory, 'no automatic legacy repair on rejection');
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  for (const mode of ['admission hash', 'resolvedEvents same admission hash', 'binding same admission hash']) {
    test('ruling9 admission opening damaged opening ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
      const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
      const original = await r9GenuineRecord(root, item);
      const bad = await r9NewRecord(root, original, record => {
        if (mode === 'admission hash') record.admissionSha256 = record.admissionSha256 === '0'.repeat(64) ? '1'.repeat(64) : '0'.repeat(64);
        if (mode === 'resolvedEvents same admission hash') record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code).record.transitionSha256 = '0'.repeat(64);
        if (mode === 'binding same admission hash') record.admissionPreimage.tradeDate = '2026-10-13';
      });
      assert.notEqual(sha256(canonicalJson(bad.record.admissionPreimage)), bad.record.admissionSha256);
      assert.equal(r9ReadAdmission({ root, contextRef: bad.contextRef }), null, 'reader must enforce inner opening hash even with correct outer contextRef');
      const inventory = await r1TrustInventory(root);
      await r9RejectAll(root, item, saved, r9Bind(saved.snapshot, bad.contextRef));
      assert.deepEqual(await r1TrustInventory(root), inventory);
      assert.deepEqual(await readFile(original.path), original.bytes);
    }));
  }

  for (const mode of ['tradeDate', 'calendar', 'critical policy', 'source mapping']) {
    test('ruling9 admission opening selfhashed binding ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
      const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
      const original = await r9GenuineRecord(root, item);
      const bad = await r9NewRecord(root, original, record => {
        const p = record.admissionPreimage;
        if (mode === 'tradeDate') p.tradeDate = '2026-10-13';
        if (mode === 'calendar') p.calendar = { ...p.calendar, schema: 'synthetic-invalid-opening-calendar' };
        if (mode === 'critical policy') { assert.ok(p.criticalCodes.length > 1); p.criticalCodes = p.criticalCodes.slice(1); }
        if (mode === 'source mapping') p.rawSha256['universe-' + market] = '0'.repeat(64);
      }, { rehashAdmission: true });
      assert.equal(sha256(canonicalJson(bad.record.admissionPreimage)), bad.record.admissionSha256);
      // A structural reader roundtrip is deliberately NOT claimed as genuine
      // product authorization. The original true product positive ran above.
      assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: bad.contextRef })), canonicalJson(bad.record));
      await r9RejectAll(root, item, saved, r9Bind(saved.snapshot, bad.contextRef));
      assert.deepEqual(await readFile(original.path), original.bytes);
    }));
  }

  test('ruling9 admission opening duplicate sealed proof ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const bad = await r9NewRecord(root, original, record => {
      const proof = record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code);
      assert.ok(proof); record.admissionPreimage.resolvedEvents.push(structuredClone(proof));
    }, { rehashAdmission: true });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: bad.contextRef })), canonicalJson(bad.record));
    const snapshot = r9Bind(saved.snapshot, bad.contextRef);
    assert.equal(snapshot.events.filter(event => event.kind === 'price-exception' && event.code === item.row.code).length, 1, 'ONLY opening has duplicate proof');
    await r9RejectAll(root, item, saved, snapshot);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening native reconstruction after coherent hashes ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    assert.notEqual(r8Proof(saved.snapshot, item.row.code).record.transitionSha256, '0'.repeat(64));
    const bad = await r9NewRecord(root, original, record => {
      record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code).record.transitionSha256 = '0'.repeat(64);
    }, { rehashAdmission: true });
    assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: bad.contextRef })), canonicalJson(bad.record));
    const snapshot = r9Bind(saved.snapshot, bad.contextRef);
    r8Proof(snapshot, item.row.code).record.transitionSha256 = '0'.repeat(64);
    assert.equal(canonicalJson(r8Proof(snapshot, item.row.code)), canonicalJson(bad.record.admissionPreimage.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code)), 'opening and snapshot agree, so rederive native proof from real current CAS');
    assert.equal(await verifyRawReceipt({ root, ...item.source }), true, 'native bytes are still genuine and unchanged');
    await r9RejectAll(root, item, saved, snapshot);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening replaced contextRef ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const first = await r8Complete(root, market); const saved = await r9Pass(root, first);
    const original = await r9GenuineRecord(root, first);
    const docs = structuredClone(first.docs);
    profileFor(docs, first.row).syntheticObservation = 'ruling9 independently genuine second opening';
    const second = await r8Complete(root, market, { ...first, docs });
    const secondRecord = await r9GenuineRecord(root, second);
    assert.notEqual(original.contextRef, secondRecord.contextRef);
    assert.notEqual(first.source.rawSha256, second.source.rawSha256);
    // The second reference is real, not all-zero or a self-written fake record.
    // Both full product positives precede replacing only the first reference.
    await r9Pass(root, first, first.snapshot, 'r9-first-again.json');
    await r9RejectAll(root, first, saved, r9Bind(saved.snapshot, secondRecord.contextRef));
    assert.deepEqual(await readFile(original.path), original.bytes);
    assert.deepEqual(await readFile(secondRecord.path), secondRecord.bytes);
  }));

  test('ruling9 admission opening copied root ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const other = join(root, 'r9-copied-controller-root'); await mkdir(other);
    for (const dir of ['raw', 'indices', 'official-admissions']) await cp(join(root, dir), join(other, dir), { recursive: true });
    assert.equal(r9ReadAdmission({ root: other, contextRef: original.contextRef }), null, 'copied bytes cannot change physicalRoot authority');
    await r9RejectAll(other, item, saved, saved.snapshot);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));

  test('ruling9 admission opening duplicate snapshot proof ' + market + ' ' + label('2026-10-12'), () => sandbox(async root => {
    const item = await r8Complete(root, market); const saved = await r9Pass(root, item);
    const original = await r9GenuineRecord(root, item);
    const snapshot = structuredClone(saved.snapshot);
    snapshot.events.push(structuredClone(r8Proof(snapshot, item.row.code)));
    const inventory = await r1TrustInventory(root);
    await r9RejectAll(root, item, saved, snapshot);
    assert.deepEqual(await r1TrustInventory(root), inventory);
    assert.deepEqual(await readFile(original.path), original.bytes);
  }));
}


// ruling9 R2 sampled-null BUILD. Append ONCE after exact 223536-byte base.
// Six actual registrations: 2 markets x 2 genuine null forms + 2 forged nulls.
// Existing helpers/guards/tests stay byte-exact. No public/runtime changes.
import { marketMetrics as r9R2Metrics, validClose as r9R2ValidClose } from './market-ingest.mjs';

test.before(async () => {
  const bytes = await readFile(fileURLToPath(import.meta.url));
  assert.equal(sha256(bytes.subarray(0, 223413)),
    '4f0698659ac523e4fe640180284a0005e30ef6fbc8deaaacc9ac5252029b9aa3',
    'ruling9 R2 preserves the frozen test base');
});

function r9R2Select(input, market, snapshot = input.market) {
  assert.ok(['TWSE', 'TPEx'].includes(market));
  assert.equal(input.evaluationDate, '2026-10-12');
  assert.equal(label(input.evaluationDate), '2026-10-12(Mon)');
  const required = criticalCodes(input.judgment);
  const sample = anchorCodes(snapshot.stocks, representatives(input), input.evaluationDate, required);
  const candidates = sample.codes.filter(code => /^90\d{2}$/.test(code)
    && !required.includes(code) && snapshot.stocks.some(row => row.code === code && row.market === market));
  assert.ok(candidates.length > 0, 'setup: actual sampled noncritical 90xx exists in ' + market);
  const code = candidates[0];
  const stocks = snapshot.stocks.filter(row => row.code === code);
  const anchors = snapshot.anchors.checked.filter(row => row.code === code);
  assert.equal(stocks.length, 1); assert.equal(anchors.length, 1);
  assert.equal(snapshot.anchors.seed, sample.seed);
  assert.deepEqual(snapshot.anchors.checked.map(row => row.code).sort(), sample.codes);
  assert.equal(stocks[0].market, market);
  assert.equal(r9R2ValidClose(stocks[0].close), true);
  assert.equal(r9R2ValidClose(anchors[0].officialClose), true);
  return { code, market, sample };
}

async function r9R2Setup(root) {
  const input = await approvedInput();
  const baseline = coreFixture('2026-10-08').market;
  assert.equal(baseline.tradeDateLabel, '2026-10-08(Thu)');
  assert.equal(validateMarket(baseline, { ...marketOptions(input), expectedTradeDate: baseline.tradeDate }).status, 'PASS');
  const args = admissionArgs(input, baseline, root);
  assert.equal(args.baseline, baseline, 'non-null earlier full baseline must open trusted admission');
  return { input, baseline, args, docs: officialBodies(input) };
}

async function r9R2Admit(root, fixture) {
  const officialCalls = [];
  const admitted = await admitOfficialMarket({ ...fixture.args,
    fetchImpl: exactOfficialTransport(fixture.docs, officialCalls) });
  const expected = marketRequestPlan(fixture.input.evaluationDate, fixture.input.calendar).urls
    .filter(url => !finmindHost(new URL(url).hostname));
  assert.equal(expected.length, 4);
  assert.deepEqual(officialCalls.slice().sort(), expected.slice().sort());
  assert.ok(admitted.validationContext?.contextRef, 'real non-null-baseline admission creates a ledger opening');
  const path = join(root, 'official-admissions', admitted.validationContext.contextRef + '.json');
  const bytes = await readFile(path);
  assert.equal(sha256(bytes), admitted.validationContext.contextRef);
  const record = JSON.parse(bytes);
  assert.equal(record.physicalRoot, root);
  const item = { ...fixture, admitted };
  assert.equal(canonicalJson(record.admissionPreimage), canonicalJson(r9ExpectedP(item)));
  assert.equal(sha256(canonicalJson(record.admissionPreimage)), record.admissionSha256);
  assert.equal(record.admissionPreimage.baseline.tradeDate, '2026-10-08');
  assert.equal(record.admissionPreimage.baselineLineageBinding, null);
  assert.deepEqual(record.admissionPreimage.resolvedEvents, []);
  assert.deepEqual(admitted.resolvedEvents, []);
  return { ...item, seal: { path, bytes, record } };
}

function r9R2NoEvents(snapshot) {
  assert.deepEqual(snapshot.events, [], 'ordinary null is neither a proof nor a migration');
  for (const key of ['added', 'removed', 'suspended']) assert.deepEqual(snapshot.universe[key], []);
}

function r9R2NullContract(item, snapshot, selected) {
  const { input, baseline } = item; const { code, market, sample } = selected;
  assert.equal(baseline.tradeDateLabel, '2026-10-08(Thu)');
  assert.equal(snapshot.tradeDate, input.evaluationDate);
  assert.equal(snapshot.tradeDateLabel, '2026-10-12(Mon)');
  assert.equal(snapshot.anchors.seed, sample.seed);
  assert.deepEqual(snapshot.anchors.checked.map(row => row.code).sort(), sample.codes);
  for (const anchor of snapshot.anchors.checked) {
    assert.equal(anchor.date, input.evaluationDate);
    assert.equal(anchor.dateLabel, label(input.evaluationDate));
    assert.equal(anchor.match, true);
  }
  const rows = snapshot.stocks.filter(row => row.code === code);
  const anchors = snapshot.anchors.checked.filter(row => row.code === code);
  assert.equal(rows.length, 1); assert.equal(anchors.length, 1);
  const stock = rows[0]; const anchor = anchors[0];
  assert.equal(stock.market, market);
  assert.equal(criticalCodes(input.judgment).includes(code), false);
  assert.equal(stock.date, input.evaluationDate); assert.equal(stock.dateLabel, label(stock.date));
  assert.equal(stock.close, null); assert.equal(stock.dailyChangePct, null);
  assert.deepEqual(stock.dailyChangeReasons, ['no_actual_end_close']);
  assert.equal(anchor.provider, market.toLowerCase());
  assert.equal(anchor.close, null); assert.equal(anchor.officialClose, null);
  assert.equal(anchor.reason, 'no_actual_end_close');
  assert.deepEqual(Object.keys(stock.windows).sort(), ['20', '5', '60']);
  const plan = marketRequestPlan(input.evaluationDate, input.calendar);
  for (const w of ['5', '20', '60']) {
    const window = stock.windows[w];
    assert.equal(window.start, plan.dates.at(-Number(w) - 1));
    assert.equal(window.startLabel, label(window.start));
    assert.equal(window.end, input.evaluationDate); assert.equal(window.endLabel, label(window.end));
    assert.equal(window.ownBenchmark, market);
    assert.equal(window.totalReturnBasis, 'provider-adjusted');
    assert.equal(window.priceReturnPct, null); assert.equal(window.totalReturnPct, null);
    assert.deepEqual(window.reasons, ['no_actual_end_close']);
  }
  const metrics = r9R2Metrics(snapshot);
  assert.ok(snapshot.stocks.length > 20, 'coverage assertion cannot pass on empty data');
  assert.equal(metrics.denominator, snapshot.stocks.length);
  assert.equal(metrics.validCloses, snapshot.stocks.length - 1);
  assert.ok(metrics.validCloseRatio >= 0.95);
  assert.equal(metrics.nullWindowStocks, 1);
  assert.deepEqual(metrics.nullWindows, { '5': 1, '20': 1, '60': 1 });
  const otherStocks = snapshot.stocks.filter(row => row.code !== code);
  assert.ok(otherStocks.length > 0);
  for (const other of otherStocks) {
    assert.equal(r9R2ValidClose(other.close), true, 'remaining rows are truly valid positive closes');
    assert.equal(other.close, input.market.stocks.find(row => row.code === other.code).close);
    assert.equal(Number.isFinite(other.dailyChangePct), true);
  }
  r9R2NoEvents(snapshot);
  return metrics;
}

async function r9R2Readback(root, item, genuine, inventory) {
  assert.deepEqual(await readFile(item.seal.path), item.seal.bytes, 'original native ledger bytes preserved');
  assert.deepEqual(await readFile(genuine.path), genuine.bytes);
  assert.equal(sha256(genuine.bytes), item.snapshot.officialContext.contextRef);
  assert.equal(canonicalJson(r9ReadAdmission({ root, contextRef: genuine.contextRef })), canonicalJson(genuine.record));
  for (const source of item.admitted.sourceReceipts) {
    assert.equal(await verifyRawReceipt({ root, ...source }), true, 'genuine original source/CAS/index remains readable');
  }
  assert.deepEqual(await r1TrustInventory(root), inventory, 'no consumer edits any raw/index/ledger names or bytes');
}

async function r9R2AllValid(root) {
  const item = await r9R2Admit(root, await r9R2Setup(root));
  const calls = [];
  const { snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token,
    fetchImpl: providerTransport(item.input, calls) });
  assert.ok(calls.length > 0);
  const expected = marketRequestPlan(item.input.evaluationDate, item.input.calendar).urls
    .filter(url => finmindHost(new URL(url).hostname));
  assert.deepEqual(calls.slice().sort(), expected.slice().sort());
  assert.equal(r9R2Metrics(snapshot).validCloseRatio, 1);
  assert.ok(snapshot.stocks.every(row => r9R2ValidClose(row.close)));
  r9R2NoEvents(snapshot);
  item.snapshot = snapshot;
  const genuine = await r9GenuineRecord(root, item);
  const inventory = await r1TrustInventory(root);
  item.saved = await r9Pass(root, item, snapshot, 'r9-r2-all-valid.json');
  await r9R2Readback(root, item, genuine, inventory);
  return item;
}

for (const market of ['TWSE', 'TPEx']) for (const mode of ['missing row', 'null cell']) {
  test('ruling9 R2 sampled null ' + market + ' / ' + mode + ' ' + label('2026-10-12'), () => sandbox(async root => {
    // Independent all-valid genuine admission/ingest FIRST, before any mutation.
    const controlRoot = join(root, 'independent-all-valid');
    const control = await genuineAdmission(controlRoot);
    assert.equal(r9R2Metrics(control.snapshot).validCloseRatio, 1);
    assert.equal(control.baseline.tradeDateLabel, '2026-10-08(Thu)');
    const fixture = await r9R2Setup(root);
    const baselineBytes = canonicalJson(fixture.baseline);
    const selected = r9R2Select(fixture.input, market);
    const table = officialDoc(fixture.docs, market, 'close').tables[0];
    const codeIndex = table.fields.indexOf(market === 'TWSE' ? '證券代號' : '代號');
    const closeIndex = table.fields.findIndex(field => /^收盤/.test(field));
    assert.ok(codeIndex >= 0 && closeIndex >= 0);
    const indices = table.data.map((row, index) => row[codeIndex] === selected.code ? index : -1).filter(index => index >= 0);
    assert.equal(indices.length, 1, 'target really has one original official positive row');
    const index = indices[0];
    assert.equal(r9R2ValidClose(table.data[index][closeIndex]), true);
    const profileBefore = canonicalJson(officialDoc(fixture.docs, market, 'profile'));
    if (mode === 'missing row') table.data.splice(index, 1);
    else table.data[index][closeIndex] = null;
    assert.equal(canonicalJson(officialDoc(fixture.docs, market, 'profile')), profileBefore);
    const item = await r9R2Admit(root, fixture);
    assert.equal(item.admitted.official[market].has(selected.code), false, 'native parser Map really lacks the official value');
    assert.equal(item.seal.record.admissionPreimage.official[market].some(([code]) => code === selected.code), false);
    assert.deepEqual(item.admitted.sample, selected.sample);
    const admissionBytes = canonicalJson(r9ExpectedP(item));
    const calls = []; const provider = providerTransport(item.input, calls);
    let mutations = 0; let snapshot;
    try {
      ({ snapshot } = await ingestMarket({ ...item.args, officialInputs: item.admitted, token, fetchImpl: async (url, init) => {
        const doc = await (await provider(url, init)).json();
        const u = new URL(url);
        if (u.searchParams.get('dataset') === 'TaiwanStockPrice' && !u.searchParams.has('data_id')
          && u.searchParams.get('start_date') === item.input.evaluationDate) {
          assert.equal(u.searchParams.get('end_date'), item.input.evaluationDate);
          const rows = doc.data.filter(row => row.stock_id === selected.code);
          assert.equal(rows.length, 1); assert.equal(rows[0].date, item.input.evaluationDate);
          assert.equal(r9R2ValidClose(rows[0].close), true);
          rows[0].close = null; mutations++;
        }
        return response(doc);
      } }));
    } catch (error) {
      // A setup failure is NOT the old-head opening RED. Preserve the genuine
      // typed failure after proving that the current single-cell provider ran.
      assert.equal(mutations, 1); assert.ok(calls.length > 0);
      assert.ok(gate03(error) && error.message.includes('official admission opening close mismatch'),
        'only the original opening failure is the expected RED, got ' + error.name + '/' + error.code + ': ' + error.message);
      throw error;
    }
    assert.equal(mutations, 1);
    const expectedProvider = marketRequestPlan(item.input.evaluationDate, item.input.calendar).urls
      .filter(url => finmindHost(new URL(url).hostname));
    assert.ok(calls.length > 0);
    assert.deepEqual(calls.slice().sort(), expectedProvider.slice().sort());
    assert.equal(canonicalJson(r9ExpectedP(item)), admissionBytes, 'provider cannot mutate sealed admission');
    assert.equal(canonicalJson(item.baseline), baselineBytes);
    item.snapshot = snapshot;
    const metrics = r9R2NullContract(item, snapshot, selected);
    const genuine = await r9GenuineRecord(root, item);
    assert.deepEqual(genuine.bytes, item.seal.bytes);
    const inventory = await r1TrustInventory(root);
    console.log(JSON.stringify({ case: 'ruling9 R2 sampled null synthetic', market, mode, code: selected.code,
      date: label(item.input.evaluationDate), baseline: label(item.baseline.tradeDate),
      phase: 'ingest-completed-before-four-saved-consumers', providerCalls: calls.length,
      validCloses: metrics.validCloses, denominator: metrics.denominator, validCloseRatio: metrics.validCloseRatio }));
    await r9Pass(root, item, snapshot, 'r9-r2-reasoned-null.json');
    await r9R2Readback(root, item, genuine, inventory);
    assert.equal(canonicalJson(item.baseline), baselineBytes);
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
    await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
    console.log(JSON.stringify({ case: 'ruling9 R2 sampled null synthetic', market, mode,
      date: label(item.input.evaluationDate), phase: 'four-saved-consumers-completed',
      consumers: ['direct', 'JSON loader', 'fresh OS Node', 'assemble'] }));
  }));
}

for (const market of ['TWSE', 'TPEx']) {
  test('ruling9 R2 sampled null ' + market + ' / forged null against sealed positive ' + label('2026-10-12'), () => sandbox(async root => {
    // This SAME genuine admission/ingest and ALL FOUR saved positives precede
    // selecting/mutating a snapshot. No synthetic replacement ledger is written.
    const item = await r9R2AllValid(root);
    const selected = r9R2Select(item.input, market, item.saved.snapshot);
    const genuine = await r9GenuineRecord(root, item);
    const positiveEntries = genuine.record.admissionPreimage.official[market]
      .filter(([code]) => code === selected.code);
    assert.equal(positiveEntries.length, 1);
    const sealedClose = positiveEntries[0][1];
    assert.equal(r9R2ValidClose(sealedClose), true);
    assert.equal(item.admitted.official[market].has(selected.code), true);
    assert.equal(item.admitted.official[market].get(selected.code), sealedClose);
    const positiveStock = item.saved.snapshot.stocks.find(row => row.code === selected.code);
    const positiveAnchor = item.saved.snapshot.anchors.checked.find(row => row.code === selected.code);
    assert.equal(positiveStock.close, sealedClose); assert.equal(positiveAnchor.officialClose, sealedClose);
    const contextBytes = canonicalJson(item.saved.snapshot.officialContext);
    const sourceBytes = canonicalJson(item.saved.snapshot.source);
    const universeBytes = canonicalJson(item.saved.snapshot.universe);
    const baselineBytes = canonicalJson(item.baseline);
    const admissionBytes = canonicalJson(r9ExpectedP(item));
    const inventory = await r1TrustInventory(root);
    const snapshot = structuredClone(item.saved.snapshot);
    const stock = snapshot.stocks.find(row => row.code === selected.code);
    const anchor = snapshot.anchors.checked.find(row => row.code === selected.code);
    stock.close = null; stock.dailyChangePct = null;
    stock.dailyChangeReasons = ['no_actual_end_close'];
    for (const window of Object.values(stock.windows)) {
      window.priceReturnPct = null; window.totalReturnPct = null;
      window.reasons = ['no_actual_end_close'];
    }
    Object.assign(anchor, { close: null, officialClose: null, match: true, reason: 'no_actual_end_close' });
    const metrics = r9R2NullContract(item, snapshot, selected);
    assert.equal(canonicalJson(snapshot.officialContext), contextBytes);
    assert.equal(canonicalJson(snapshot.source), sourceBytes);
    assert.equal(canonicalJson(snapshot.universe), universeBytes);
    assert.equal(canonicalJson(item.baseline), baselineBytes);
    console.log(JSON.stringify({ case: 'ruling9 R2 sampled null synthetic', market,
      mode: 'forged null against sealed positive', code: selected.code, date: label(item.input.evaluationDate),
      baseline: label(item.baseline.tradeDate), phase: 'four-positives-completed-before-four-negatives',
      sealedOfficialPositive: true, validCloseRatio: metrics.validCloseRatio }));
    await r9RejectAll(root, item, item.saved, snapshot);
    // Real validator, not a mirrored implementation or stripped-context bypass:
    // this opening-specific error occurs AFTER all numeric/daily/window/04 gates.
    assert.throws(() => validateMarket(snapshot, marketOptions(item.input, item.baseline, root)),
      error => gate03(error) && error.message.includes('official admission opening close mismatch'),
      'coherent reasoned-null must reach opening rejection, not an earlier numeric/04 or unrelated 03 gate');
    assert.equal(canonicalJson(r9ExpectedP(item)), admissionBytes);
    assert.equal(canonicalJson(snapshot.officialContext), contextBytes);
    assert.equal(canonicalJson(snapshot.source), sourceBytes);
    assert.equal(canonicalJson(item.baseline), baselineBytes);
    await r9R2Readback(root, item, genuine, inventory);
    const reopened = r9ReadAdmission({ root, contextRef: genuine.contextRef });
    const retained = reopened.admissionPreimage.official[market].filter(([code]) => code === selected.code);
    assert.deepEqual(retained, positiveEntries, 'actual sealed P retains original positive official close after all negative consumers');
    assert.equal(r9R2ValidClose(retained[0][1]), true);
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
    await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
    console.log(JSON.stringify({ case: 'ruling9 R2 sampled null synthetic', market,
      mode: 'forged null against sealed positive', date: label(item.input.evaluationDate),
      phase: 'four-typed-G-DATA-03-negatives-completed',
      consumers: ['direct', 'JSON loader', 'fresh OS Node', 'assemble'], genuineLedgerBytesPreserved: true }));
  }));
}

// Claude ruling10 A BUILD proposal: trust coherent official profile identity.
// Reclassifies the two old pre-admission wrong-code REDs; does not erase their
// historical receipts. No independent listing authority or forged seal.
for (const market of ['TWSE', 'TPEx']) {
  test('ruling10 sealed proof identity ' + market + ' ' + label('2026-10-12') + ' baseline ' + label('2026-10-08'), () => sandbox(async root => {
    // SAME genuine admission completes direct ingest and all saved positives
    // before the detached sealed-admission mutation reaches ingestMarket.
    const item = await r8Complete(root, market);
    const original = structuredClone(item.admitted);
    const controlled = structuredClone({ args: item.args, docs: item.docs, bytes: item.bytes, ledger: item.ledger, snapshot: item.snapshot });
    const inventory = await r1TrustInventory(root);
    const admitted = structuredClone(item.admitted);
    const proofs = admitted.resolvedEvents.filter(event => event.kind === 'price-exception' && event.code === item.row.code);
    assert.equal(proofs.length, 1, 'price proof was genuinely sealed before provider');
    const proof = proofs[0];
    assert.deepEqual(proof, r8Proof(item.snapshot, item.row.code), 'untouched sealed proof matches the successful real ingest');
    const key = market === 'TWSE' ? '公司代號' : 'SecuritiesCompanyCode';
    const originalCode = proof.record.officialRow[key];
    assert.equal(String(originalCode), item.row.code);
    assert.notEqual(String(originalCode), '9999');
    // Producer shares the native row with the listing event. Detach that row
    // without changing any value, so the listing mirror is NOT also mutated.
    proof.record.officialRow = { ...proof.record.officialRow };
    proof.record.officialRow[key] = '9999'; // ONLY changed value; no rehash/reseal.
    assert.equal(proof.code, item.row.code);
    assert.equal(proof.record.code, item.row.code);
    assert.deepEqual(admitted.resolvedEvents.filter(event => event !== proof),
      original.resolvedEvents.filter(event => !(event.kind === 'price-exception' && event.code === item.row.code)),
      'every non-target event, including the original listing native row, stays exact');
    assert.notDeepEqual(admitted, original);
    const restored = structuredClone(admitted);
    restored.resolvedEvents.find(event => event.kind === 'price-exception' && event.code === item.row.code).record.officialRow[key] = originalCode;
    assert.deepEqual(restored, original, 'restoring exactly one identity leaf restores EVERY admission value including Maps/context/sources');
    await r8RejectBeforeProviderCounter(root, item, item.args, admitted);
    assert.deepEqual(item.admitted, original, 'genuine admission was never mutated');
    assert.deepEqual({ args: item.args, docs: item.docs, bytes: item.bytes, ledger: item.ledger, snapshot: item.snapshot }, controlled);
    assert.deepEqual(await r1TrustInventory(root), inventory, 'all genuine CAS/index/ledger names and bytes unchanged');
    console.log(JSON.stringify({ case: 'ruling10 sealed proof identity synthetic', market, date: label(item.input.evaluationDate),
      baseline: label(item.baseline.tradeDate), phase: 'genuine-full-direct-positive-then-typed-G-DATA-03-before-every-provider',
      transportAssertion: 'r8RejectBeforeProviderCounter intercepted calls[] and preserved exact counter bytes' }));
  }));

  test('ruling10 coherent official listing ' + market + ' admission-only ' + label('2026-10-12') + ' baseline ' + label('2026-10-08'), () => sandbox(async root => {
    const fixture = await r8Fixture(market);
    const controlled = structuredClone({ input: fixture.input, row: fixture.row, old: fixture.old, baseline: fixture.baseline });
    const originalDocs = structuredClone(fixture.docs);
    const profile = profileFor(fixture.docs, fixture.row);
    const key = market === 'TWSE' ? '公司代號' : 'SecuritiesCompanyCode';
    const originalCode = profile[key];
    assert.notEqual(String(originalCode), '9999');
    profile[key] = '9999'; // Trusted official input BEFORE admission, not a forged proof.
    const restoredDocs = structuredClone(fixture.docs);
    const changedRows = officialDoc(restoredDocs, market, 'profile').filter(row => String(row[key]) === '9999');
    assert.equal(changedRows.length, 1); changedRows[0][key] = originalCode;
    assert.deepEqual(restoredDocs, originalDocs, 'only the official profile identity leaf changed; closes/filings/all other rows frozen');
    const bytes = r8Bytes(fixture.docs);
    const args = admissionArgs(fixture.input, fixture.baseline, root);
    const requests = []; const mismatches = [];
    const admitted = await admitOfficialMarket({ ...args, fetchImpl: r8Official(bytes, requests, mismatches) });
    assert.deepEqual(mismatches, []);
    const expected = marketRequestPlan(fixture.input.evaluationDate, fixture.input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
    assert.equal(expected.length, 4);
    assert.deepEqual(requests.slice().sort(), expected.slice().sort(), 'actual admission uses only the four declared fake official URLs');
    const finmindRequests = requests.filter(url => finmindHost(new URL(url).hostname));
    assert.equal(finmindRequests.length, 0, 'real intercepted admission count, including both FinMind hosts/user_info');
    const profiles = admitted.profiles.filter(row => row.code === '9999');
    assert.equal(profiles.length, 1); assert.equal(profiles[0].market, market);
    assert.equal(admitted.profiles.some(row => row.code === fixture.row.code), false);
    const listings = admitted.resolvedEvents.filter(event => r8MigrationKinds.has(event.kind));
    assert.equal(listings.length, 1); assert.equal(listings[0].kind, 'listing'); assert.equal(listings[0].code, '9999');
    assert.equal(listings[0].record.code, '9999'); assert.equal(listings[0].record.officialRow[key], '9999');
    const proofs = admitted.resolvedEvents.filter(event => event.kind === 'price-exception');
    assert.equal(proofs.length, 1);
    const proof = proofs[0];
    assert.equal(proof.code, '9999'); assert.equal(proof.record.code, '9999');
    assert.equal(proof.record.market, market); assert.equal(proof.record.date, fixture.input.evaluationDate);
    assert.equal(proof.record.officialRow[key], '9999');
    assert.deepEqual(proof.record.officialRow, profile);
    const sources = admitted.sourceReceipts.filter(source => source.url === proof.url);
    assert.equal(sources.length, 1);
    assert.equal(proof.sourceBytes, bytes.get(proof.url)); assert.equal(proof.rawSha256, sources[0].rawSha256);
    for (const source of admitted.sourceReceipts) {
      assert.equal(source.sourceBytes, bytes.get(source.url));
      assert.equal(await verifyRawReceipt({ root, ...source }), true);
    }
    const contextRef = admitted.validationContext.contextRef;
    const ledgerBytes = await readFile(join(root, 'official-admissions', contextRef + '.json'));
    assert.equal(sha256(ledgerBytes), contextRef);
    const ledger = JSON.parse(ledgerBytes);
    assert.equal(ledger.physicalRoot, root);
    assert.equal(canonicalJson(ledger.admissionPreimage), canonicalJson(r9ExpectedP({ ...fixture, args, admitted })));
    assert.equal(sha256(canonicalJson(ledger.admissionPreimage)), ledger.admissionSha256);
    assert.deepEqual({ input: fixture.input, row: fixture.row, old: fixture.old, baseline: fixture.baseline }, controlled);
    assert.deepEqual(r8Bytes(fixture.docs), bytes, 'admission never repairs source documents');
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
    await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
    console.log(JSON.stringify({ case: 'ruling10 coherent official listing synthetic', market, date: label(fixture.input.evaluationDate),
      baseline: label(fixture.baseline.tradeDate), code: '9999', phase: 'admission-only-not-full-ingest-success', finmindCalls: finmindRequests.length }));
  }));
}


// A company can trade before appearing in the official company profile feed.
// Reconstruct the actual producer/ledger, rather than minting a DTO receipt.
async function reconciliationFixture(root, market = 'TWSE') {
  const input = coreFixture(); const row = market === 'TWSE' ? noncriticalTwse(input) : noncriticalTpex(input);
  const oldInput = coreFixture('2026-10-08');
  const beforeOld = coreFixture('2026-10-07').market;
  for (const snapshot of [oldInput.market, beforeOld]) {
    snapshot.stocks = snapshot.stocks.filter(item => item.code !== row.code); reindex(snapshot, oldInput);
  }
  const oldDocs = officialBodies(oldInput);
  const quote = officialDoc(oldDocs, market, 'close');
  quote.tables[0].data.push(market === 'TWSE' ? [row.code, row.name, row.close, '', '0'] : [row.code, row.name, row.close, '0']);
  const oldArgs = admissionArgs(oldInput, beforeOld, root);
  const oldAdmission = await admitOfficialMarket({ ...oldArgs, fetchImpl: exactOfficialTransport(oldDocs, []) });
  const { snapshot: baseline } = await ingestMarket({ ...oldArgs, officialInputs: oldAdmission, token, fetchImpl: providerTransport(oldInput, []) });
  assert.equal(validateMarket(baseline, marketOptions(oldInput, beforeOld, root)).status, 'PASS');
  const docs = officialBodies(input);
  const profile = profileFor(docs, row);
  if (market === 'TWSE') profile.上市日期 = '20261008'; else profile.DateOfListing = '20261006';
  const args = admissionArgs(input, baseline, root);
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) });
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, []) });
  return { input, row, baseline, snapshot, args, docs, admitted, oldArgs, oldDocs };
}
for (const market of ['TWSE', 'TPEx']) test(`profile reconciliation preserves real listing date and reloads all consumer gates: ${market}`, () => sandbox(async root => {
  const { input, row, baseline, snapshot } = await reconciliationFixture(root, market);
  const event = snapshot.universe.added.find(event => event.code === row.code);
  assert.equal(event.date, market === 'TWSE' ? '2026-10-08' : '2026-10-06');
  assert.equal(event.record.reconciliation.baselineDate, '2026-10-08');
  assert.equal(event.record.reconciliation.tradeDate, '2026-10-12');
  assert.equal(snapshot.events.some(event => event.code === row.code && event.kind === 'price-exception'), false);
  const saved = JSON.parse(canonicalJson(snapshot));
  assert.equal(validateMarket(saved, marketOptions(input, baseline, root)).status, 'PASS');
  assert.equal(assemble({ ...input, market: saved, marketBaseline: baseline, evidenceRoot: root }).assembled.evaluationDate, input.evaluationDate);
  const proof = value => value.universe.added.find(event => event.code === row.code);
  const mutateProof = (value, fn) => { for (const collection of [value.universe.added, value.events]) fn(collection.find(event => event.code === row.code && event.kind === 'listing')); };
  for (const [name, mutate] of [
    ['missing proof', value => mutateProof(value, event => { delete event.record.reconciliation; })],
    ['wrong listing date', value => mutateProof(value, event => { event.date = input.evaluationDate; event.record.date = input.evaluationDate; })],
    ['wrong baseline', value => mutateProof(value, event => { event.record.reconciliation.baselineSha256 = '0'.repeat(64); })],
    ['wrong market', value => mutateProof(value, event => { event.record.toMarket = market === 'TWSE' ? 'TPEx' : 'TWSE'; })],
    ['missing prior quote', value => mutateProof(value, event => { event.record.reconciliation.sources.splice(1, 1); })],
    ['wrong source date', value => mutateProof(value, event => { event.record.reconciliation.sources[1].url = event.record.reconciliation.sources[2].url; })],
    ['changed raw bytes', value => mutateProof(value, event => { event.record.reconciliation.sources[1].sourceBytes += ' '; })],
    ['changed context', value => mutateProof(value, event => { event.record.reconciliation.sources[1].contextSha256 = '0'.repeat(64); })],
    ['wrong observation day', value => mutateProof(value, event => { event.record.reconciliation.tradeDate = '2026-10-13'; })],
    ['duplicate listing', value => { value.events.push(structuredClone(proof(value))); }],
    ['price-limit bypass', value => { value.stocks.find(stock => stock.code === row.code).dailyChangePct = 20; }]
  ]) {
    const bad = structuredClone(saved); mutate(bad);
    assert.throws(() => validateMarket(bad, marketOptions(input, baseline, root)), /G-DATA-0[35]/, name);
  }
  const oldLedger = join(root, 'official-admissions', baseline.officialContext.contextRef + '.json');
  const ledgerBytes = await readFile(oldLedger); await rm(oldLedger);
  assert.throws(() => validateMarket(saved, marketOptions(input, baseline, root)), gate03, 'saved consumer reopens historical admission');
  await writeFile(oldLedger, ledgerBytes);
  const missingCas = structuredClone(saved); const digest = proof(missingCas).record.reconciliation.sources[1].rawSha256;
  await rm(join(root, 'raw', digest + '.json.gz'));
  assert.throws(() => validateMarket(missingCas, marketOptions(input, baseline, root)), gate03, 'missing historical CAS');
}));
test('profile reconciliation producer rejects missing baseline admission and missing current close before FinMind', () => sandbox(async root => {
  const { input, row, baseline, args, docs, oldArgs, oldDocs } = await reconciliationFixture(root);
  for (const mutate of [
    candidate => { delete candidate.officialContext; },
    candidate => { candidate.source.rawSha256['universe-TWSE'] = '0'.repeat(64); },
    candidate => { candidate.tradeDate = input.evaluationDate; }
  ]) {
    const bad = structuredClone(baseline); mutate(bad);
    await assert.rejects(admitOfficialMarket({ ...args, baseline: bad, fetchImpl: exactOfficialTransport(docs, []) }), gate03);
  }
  // A different genuine same-day admission must not authorize this baseline.
  officialDoc(oldDocs, 'TWSE', 'profile')[0].公司簡稱 += '另一選擇';
  const alternative = await admitOfficialMarket({ ...oldArgs, fetchImpl: exactOfficialTransport(oldDocs, []) });
  const swapped = structuredClone(baseline);
  swapped.officialContext = alternative.validationContext;
  swapped.source.officialAdmission = alternative.validationContext.contextRef;
  Object.assign(swapped.source.rawSha256, alternative.rawSha256);
  await assert.rejects(admitOfficialMarket({ ...args, baseline: swapped, fetchImpl: exactOfficialTransport(docs, []) }), gate03);
  officialDoc(docs, 'TWSE', 'close').tables[0].data = officialDoc(docs, 'TWSE', 'close').tables[0].data.filter(record => record[0] !== row.code);
  await assert.rejects(admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) }), gate03);
}));
// JC-91 TEST/SYNTHETIC: the distinct names enter through official profile CAS.
test('JC-91 TEST/SYNTHETIC full-name TWSE delisting passes persisted snapshot and assembly', () => sandbox(async root => {
  const fixture = await removalOrReverseFixture('TWSE delisting');
  const { old, row } = fixture;
  const before = coreFixture('2026-10-08').market;
  const docs = officialBodies(old);
  const profile = profileFor(docs, row);
  profile.公司名稱 = row.name + '股份有限公司';
  const args = admissionArgs(old, before, root);
  const officialInputs = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) });
  const prior = await ingestMarket({ ...args, officialInputs, token, fetchImpl: providerTransport(old, []) });
  fixture.old = { ...old, market: prior.snapshot };
  const raw = fixture.docs.get(TWSE_DELISTING_URL)[0];
  raw.Company = profile.公司名稱;
  raw.DelistingDate = '1151013';
  const item = await completeRemovalOrReverse(root, fixture);
  const saved = await saveConsumer(root, item);
  const event = saved.snapshot.universe.removed.find(row => row.code === fixture.row.code);
  assert.deepEqual(event.record.officialRow, raw);
  assert.equal(event.record.nameMatch, 'baseline-official-name');
  assert.equal((await loadConsumer(saved.path, root)).result.status, 'PASS');
  assert.equal(r1Assemble(item, saved.snapshot, root).assembled.schema, 'imap.assembled/v1');
}));

const jc92Stock = { code: '1589', name: '永冠-KY', officialName: '永冠能源科技集團有限公司', market: 'TWSE' };
const jc92Action = { Code: jc92Stock.code, Company: jc92Stock.name, DelistingDate: '115/11/18' };
const jc92BaselineDate = '2026-11-18';
const jc92TradeDate = '2026-11-19';

function jc92Baseline() {
  const baseline = coreFixture(jc92BaselineDate);
  Object.assign(noncriticalTwse(baseline), jc92Stock);
  reindex(baseline.market, baseline);
  return baseline;
}

test('JC-92 TEST/SYNTHETIC 1589 baseline-day delisting passes full admission, receipt replay, snapshot readback and assembly', async t => {
  const root = await mkdtemp(join(tmpdir(), 'jc92-TEST-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const prior = jc92Baseline();
  const input = await approvedInput(jc92TradeDate);
  const removed = noncriticalTwse(input);
  input.market.stocks = input.market.stocks.filter(row => row !== removed);
  reindex(input.market, input);
  const docs = await actionDocuments(officialBodies(input), input, { twseDelistings: [jc92Action] });
  assert.ok(['TWSE', 'TPEx'].every(market => officialDoc(docs, market, 'profile').every(row =>
    (row.公司代號 ?? row.SecuritiesCompanyCode) !== jc92Stock.code)));
  const baseline = prior.market;
  assert.equal(baseline.tradeDate, jc92BaselineDate);
  assert.ok(baseline.stocks.some(row => row.code === jc92Stock.code));
  const args = admissionArgs(input, baseline, root);
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, []) });
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, []) });
  const saved = await saveConsumer(root, { input, baseline, snapshot });
  const [event] = saved.snapshot.universe.removed;
  assert.equal(saved.snapshot.universe.removed.length, 1);
  assert.equal(event.date, jc92BaselineDate);
  assert.equal(event.kind, 'delisting');
  assert.deepEqual(event.record.officialRow, jc92Action);
  const { verifyMigrationReceipt } = await import('./market-migrations.mjs');
  assert.equal(verifyMigrationReceipt(event, {
    ...jc92Stock, kind: 'delisting', fromMarket: 'TWSE', baselineDate: jc92BaselineDate, tradeDate: jc92TradeDate,
  }, saved.snapshot.officialContext.contextSha256), true);
  const replay = await loadConsumer(saved.path, root);
  assert.equal(replay.result.status, 'PASS');
  assert.equal(replay.snapshot.stocks.some(row => row.code === jc92Stock.code), false);
  const { assembled } = r1Assemble({ input, baseline }, replay.snapshot, root);
  assert.equal(assembled.schema, 'imap.assembled/v1');
  t.diagnostic('TEST/SYNTHETIC ' + JSON.stringify({ baselineDate: baseline.tradeDate, tradeDate: snapshot.tradeDate,
    removal: { code: event.code, date: event.date, kind: event.kind }, readback: replay.result.status, assembly: assembled.schema }));
});

for (const kind of ['delisting', 'suspension']) {
  test('JC-92 TEST/SYNTHETIC legacy snapshot baseline-day ' + kind + ' readback', () => {
    const { market: baseline } = jc92Baseline();
    const input = coreFixture(jc92TradeDate);
    const removed = noncriticalTwse(input);
    input.market.stocks = input.market.stocks.filter(row => row !== removed);
    reindex(input.market, input);
    const record = { code: jc92Stock.code, date: jc92BaselineDate, kind };
    const sourceBytes = canonicalJson([record]);
    const event = { ...record, url: TWSE_DELISTING_URL, record, sourceBytes, rawSha256: sha256(sourceBytes) };
    input.market.universe[kind === 'delisting' ? 'removed' : 'suspended'] = [event];
    const readback = () => validateMarket(input.market, marketOptions(input, baseline));
    if (kind === 'delisting') assert.equal(readback().status, 'PASS');
    else assert.throws(readback, /unexplained removal/);
  });
}

async function jc92PagedDelisting(t, hasLaterDelisting) {
  const root = await mkdtemp(join(tmpdir(), 'jc92-TEST-pages-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const prior = coreFixture(jc92BaselineDate);
  const input = await approvedInput(jc92TradeDate);
  const removed = noncriticalTpex(prior);
  input.market.stocks = input.market.stocks.filter(row => row.code !== removed.code);
  Object.assign(removed, { ...jc92Stock, market: 'TPEx' });
  reindex(prior.market, prior);
  reindex(input.market, input);
  const baseline = prior.market;
  const initialUrl = yearActionUrl('2026'), pageUrl = yearActionUrl('2026', 10);
  const firstRows = Array.from({ length: 10 }, (_, i) => [String(9700 + i), 'TEST filler', '115-11-10', 'TEST', '']);
  const row = date => [removed.code, removed.officialName, rocDashed(date), 'TEST delisting', ''];
  if (hasLaterDelisting) firstRows[0] = row(jc92BaselineDate);
  const page = { date: '2026', totalCount: 11, data: [row(hasLaterDelisting ? jc92TradeDate : jc92BaselineDate)] };
  const docs = await actionDocuments(officialBodies(input), input);
  docs.set(initialUrl, await tpexInitial(firstRows, '2026', 11));
  docs.set(pageUrl, page);
  const args = admissionArgs(input, baseline, root);
  const requests = [];
  const admitted = await admitOfficialMarket({ ...args, fetchImpl: exactOfficialTransport(docs, requests) });
  assert.ok(requests.includes(initialUrl) && requests.includes(pageUrl));
  const { snapshot } = await ingestMarket({ ...args, officialInputs: admitted, token, fetchImpl: providerTransport(input, []) });
  return { root, input, baseline, snapshot, admitted, removed, initialUrl, pageUrl };
}

test('JC-92 TEST/SYNTHETIC paged TPEx baseline-day-only delisting survives snapshot readback', async t => {
  const { root, pageUrl, ...item } = await jc92PagedDelisting(t, false);
  const [event] = item.snapshot.universe.removed;
  assert.equal(event.url, pageUrl);
  assert.equal(event.date, jc92BaselineDate);
  assert.ok(event.tableFields.includes('終止上櫃日期'));
  const saved = await saveConsumer(root, item);
  const replay = await loadConsumer(saved.path, root);
  assert.equal(replay.result.status, 'PASS');
  assert.equal(r1Assemble(item, replay.snapshot, root).assembled.schema, 'imap.assembled/v1');
  t.diagnostic('TEST/SYNTHETIC second page baseline-day-only: snapshot readback PASS, assembly PASS');
});

test('JC-92 TEST/SYNTHETIC snapshot rejects substituted baseline-day TPEx receipt when another admitted page has the selected later date', async t => {
  const { root, admitted, removed, initialUrl, pageUrl, ...item } = await jc92PagedDelisting(t, true);
  const [selected] = item.snapshot.universe.removed;
  assert.equal(selected.url, pageUrl);
  assert.equal(selected.date, jc92TradeDate);
  const original = await saveConsumer(root, item);
  assert.equal((await loadConsumer(original.path, root)).result.status, 'PASS');

  const source = admitted.sourceReceipts.find(row => row.url === initialUrl);
  assert.ok(source);
  const contextSha256 = item.snapshot.officialContext.contextSha256;
  const substitute = findOfficialMigration({ code: removed.code, kind: 'delisting', name: removed.name,
    officialName: removed.officialName, fromMarket: removed.market, baselineDate: jc92BaselineDate, tradeDate: jc92TradeDate,
  }, [{ ...source, provenance: 'controlled-cas/v1', contextSha256 }]);
  assert.equal(substitute.date, jc92BaselineDate);
  assert.equal(substitute.url, initialUrl);
  item.snapshot.universe.removed = [substitute];
  item.snapshot.events = item.snapshot.events.map(event => event.code === removed.code && event.kind === 'delisting' ? substitute : event);
  const swapped = await saveConsumer(root, item);
  await assert.rejects(loadConsumer(swapped.path, root), error => {
    assert.ok(gate03(error));
    assert.match(error.message, /delisting requires one matching official receipt/);
    assert.deepEqual(error.affectedStockCodes, [removed.code]);
    t.diagnostic('TEST/SYNTHETIC first-page substitution rejected: ' + error.message);
    return true;
  });
});
