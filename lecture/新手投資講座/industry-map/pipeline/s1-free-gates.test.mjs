import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, mkdir, rm, symlink, readlink, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { runLive } from './run-live.mjs';
import { withRunLock } from './run-lock.mjs';
import { assemble, tryAssemble, validateFilings, calculateDirections } from './assemble.mjs';
import { admitBaseline } from './baseline-admission.mjs';
import { checkApproval } from './approval-gate.mjs';
import { ingestEarlyMarket } from './early-market.mjs';
import { FILINGS_SOURCES, filingsFromResponses } from './filings.mjs';
import { USER_INFO_URL } from './finmind-budget.mjs';
import { storeRaw, prepareCacheReplay } from './raw-store.mjs';
import { loadFinmindCredential } from './finmind-credential.mjs';
import { admitOfficialMarket, parseOfficialCloses, marketRequestPlan, validateMarket, anchorCodes, universeHash, stockWindow, marketMetrics } from './market-ingest.mjs';
import { hasReviewedMarketTransfer } from './market-migrations.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
import { canonicalJson, sha256, weekdayLabel, offsetDate } from '../lib/core-data.mjs';

// S1 only: no retry-cache, provider refresh/semantic, or benchmark URL tests.
// Every HTTP response is synthetic. Successful admission probes deliberately
// fail user_info, before provider data, assemble/publish, or any browser gate.
// The unmodified ingest/data-tiers/core success suites remain required in CI.
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const response = (body, status = 200) => new Response(JSON.stringify(body), { status });
const finmindHost = host => host === 'finmindtrade.com' || host.endsWith('.finmindtrade.com');
const gate = code => error => error?.name === 'GateError' && error.code === code;
const representatives = input => input.judgment.directions.map(row => row.representative.code);
const pendingDeadline = '2026-11-02T19:30:00+08:00';
const originalFetch = globalThis.fetch;
test.before(() => { globalThis.fetch = async () => { throw new Error('S1 test forbids uninjected network'); }; });
test.after(() => { globalThis.fetch = originalFetch; });

async function optionalRead(path) {
  try { return await readFile(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function currentTarget(root) {
  try { return await readlink(join(root, 'site/current')); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function sandbox(run) {
  const root = await mkdtemp(join(tmpdir(), 'imap-s1-free-'));
  const previousCredentialPath = process.env.IMAP_FINMIND_ENV_FILE;
  try {
    const credential = join(root, 'synthetic.env');
    await writeFile(credential, 'FINMIND_TOKEN=synthetic-s1-only\n', { mode: 0o600 });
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

// Reuse only the existing synthetic market/calendar fixtures. Authentic b/c
// judgment/rubric bytes and their real repository approval closure are untouched.
// A missing closure is a fixture failure, not permission to invent approval.
async function approvedInput(date = '2026-10-12', bundleId = '2026-10-09-c') {
  const input = coreFixture(date);
  const judgmentBytes = await readFile(new URL('../research/judgment/' + bundleId + '.json', import.meta.url), 'utf8');
  const judgment = JSON.parse(judgmentBytes);
  const rubricBytes = await readFile(new URL('../research/rubric/' + judgment.rubricVersion + '.json', import.meta.url), 'utf8');
  return { ...input, root: repo, judgment, judgmentBytes, rubric: JSON.parse(rubricBytes), rubricBytes, scope: 'full' };
}
function approvalFor(input) {
  return checkApproval({ bundle: input.judgment, bundleBytes: input.judgmentBytes, rubricBytes: input.rubricBytes, root: input.root, evaluationDate: input.evaluationDate, runDate: input.runDate });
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
  // A pointer fixture, not a claimed published/verified release. For same-day
  // full pointers findEarlyRelease only reads scope. Early pointer fixtures below
  // are from an older day; same-day early admission is exercised directly.
  await writeFile(join(root, 'site/releases', saved.releaseId, 'release.json'), canonicalJson({ scope: saved.scope, releaseId: saved.releaseId }));
  await symlink('releases/' + saved.releaseId, join(root, 'site/current'));
}

// A fixed exact-URL official transport; mutations change source documents, never
// an expected-gate model. Profiles have no invented per-row trade-date policy.
function officialBodies(input, observedOn = input.runDate) {
  const docs = new Map();
  const urls = marketRequestPlan(input.evaluationDate, input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
  for (const market of ['TWSE', 'TPEx']) {
    const rows = input.market.stocks.filter(row => row.market === market);
    const closeUrl = urls.find(url => url.includes(market === 'TWSE' ? 'MI_INDEX?' : 'dailyQuotes?'));
    const profileUrl = urls.find(url => url.includes(market === 'TWSE' ? 't187ap03_L' : 't187ap03_O'));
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
  assert.equal(docs.size, 7);
  return docs;
}
function officialDoc(docs, market, kind) {
  const needle = kind === 'profile' ? (market === 'TWSE' ? 't187ap03_L' : 't187ap03_O') : (market === 'TWSE' ? 'MI_INDEX?' : 'dailyQuotes?');
  return docs.get([...docs.keys()].find(url => url.includes(needle)));
}
function removeOfficialCode(docs, code) {
  for (const market of ['TWSE', 'TPEx']) {
    const profiles = officialDoc(docs, market, 'profile');
    const index = profiles.findIndex(row => String(row.公司代號 ?? row.SecuritiesCompanyCode) === code);
    if (index !== -1) profiles.splice(index, 1);
    const rows = officialDoc(docs, market, 'close').tables[0].data;
    const closeIndex = rows.findIndex(row => row[0] === code);
    if (closeIndex !== -1) rows.splice(closeIndex, 1);
  }
}
function addOfficialCode(docs, code, market = 'TWSE', listing = undefined) {
  const profile = market === 'TWSE' ? { 公司代號: code, 公司簡稱: 'synthetic listing', 產業別: '01' }
    : { SecuritiesCompanyCode: code, CompanyAbbreviation: 'synthetic listing', SecuritiesIndustryCode: '01' };
  if (listing !== undefined) profile[market === 'TWSE' ? '上市日期' : 'DateOfListing'] = listing;
  officialDoc(docs, market, 'profile').push(profile);
  officialDoc(docs, market, 'close').tables[0].data.push(market === 'TWSE' ? [code, 'synthetic listing', '100', '', '0'] : [code, 'synthetic listing', '100', '0']);
}

// Only the three removal/transfer fixtures below need S2 action transports.
// Empty SYNTHETIC documents use the confirmed original envelopes/columns; they
// supply no effective announcement and must not authorize the unexplained delta.
// Do not add these URLs globally: original S1 seven-input/CAS probes stay exact.
function emptyTransitionActions(docs, input) {
  docs.set('https://www.twse.com.tw/rwd/zh/company/newlisting?response=json', {
    stat: 'OK', date: null, title: '最近上市公司',
    fields: ['公司代號', '公司簡稱', '申請日期', '董事長', '申請時股本(仟元)', '上市審議委員會審議日期', '交易所董事會通過上市日期', '上市契約報請主管機關備查日期', '證期局核准上市契約日期', '股票上市買賣日期', '承銷商', '承銷價', '備註'],
    data: [], notes: [], total: 0
  });
  docs.set('https://openapi.twse.com.tw/v1/company/suspendListingCsvAndHtml', []);
  docs.set('https://www.tpex.org.tw/www/zh-tw/company/deListed?date=' + input.evaluationDate.slice(0, 4) + '&response=json', {
    tables: [{ fields: ['股票代號', '公司名稱', '終止上櫃日期', '終止上櫃原因', '公司資料網址'], data: [], totalCount: 0, title: '', notes: [] }],
    date: input.evaluationDate.slice(0, 4), stat: 'ok'
  });
}

async function runFake(root, input, docs, options = {}) {
  const now = options.now ?? new Date(input.evaluationDate + 'T18:30:00+08:00');
  // Noncanonical bytes and an existing nonzero same-day count catch replacement,
  // reset, and accidental user_info accounting; comparing numbers is not enough.
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const counterPath = join(root, 'state/finmind-calls.json');
  const counterBytes = Buffer.from('{ "calls": 7, "date": "' + date + '", "dateLabel": "' + weekdayLabel(date) + '", "limit": 20 }\n');
  await writeFile(counterPath, counterBytes);
  const beforeTarget = await currentTarget(root);
  const beforeReleases = await readdir(join(root, 'site/releases'));
  const requests = []; const unexpected = [];
  const fetchImpl = async (url, init) => {
    url = String(url); requests.push({ url, authorization: init?.headers?.Authorization ?? null });
    if (finmindHost(new URL(url).hostname)) {
      // This is also the safety stop if a regression reaches FinMind too early.
      // Never provide a successful quota response, so publish/browser is unreachable.
      return response({ synthetic: 'user_info admission probe intentionally unavailable' }, 503);
    }
    if (!docs.has(url)) { unexpected.push(url); return response({ synthetic: 'unexpected URL' }, 503); }
    return response(docs.get(url));
  };
  let report; let thrown;
  try { report = await runLive({ root, runDate: input.runDate, evaluationDate: input.evaluationDate, judgmentBundleId: input.judgment.bundleId, now, ...options, fetchImpl }); }
  catch (error) { thrown = error; }
  const afterCounter = await readFile(counterPath);
  const latestBytes = await optionalRead(join(root, 'runs/latest.json'));
  const latest = latestBytes && JSON.parse(latestBytes);
  assert.equal(await currentTarget(root), beforeTarget, 'active reader must not switch');
  assert.deepEqual(await readdir(join(root, 'site/releases')), beforeReleases, 'no new release');
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null, 'probe must stop before market completion');
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' }, 'publish must not be entered');
  const status = JSON.parse(await readFile(join(root, 'site/status.json'), 'utf8'));
  assert.equal(status.nextExpectedAt, pendingDeadline, 'failure must not postpone pending full deadline');
  assert.deepEqual(unexpected, [], 'all official HTTP is exact-URL fake transport');
  assert.ok(requests.filter(row => !finmindHost(new URL(row.url).hostname)).every(row => row.authorization === null), 'official HTTP has no Authorization');
  assert.equal(thrown, undefined, 'runLive must return and persist a typed report, not throw: ' + thrown?.code);
  assert.ok(report?.attemptId, 'real runLive attempt id');
  assert.ok((await stat(join(root, 'state/run.lock'))).isFile(), 'persistent real run-lock inode');
  const start = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-start.json'), 'utf8'));
  const finish = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-finish.json'), 'utf8'));
  assert.equal(start.state, 'started'); assert.equal(finish.state, 'finished');
  assert.equal(start.attemptId, report.attemptId); assert.deepEqual(finish.report, report);
  assert.ok(latest, 'calendar/early throws must still write runs/latest.json');
  assert.deepEqual(latest, report, 'returned report and actual latest receipt agree');
  return { report, latest, requests, counterBytes, afterCounter, status };
}
function assertFreeStop(result, reasonCode) {
  const { report, latest, requests, counterBytes, afterCounter, status } = result;
  assert.deepEqual(afterCounter, counterBytes, 'existing daily counter must remain byte-identical');
  for (const host of ['api.finmindtrade.com', 'api.web.finmindtrade.com']) assert.equal(requests.filter(row => new URL(row.url).hostname === host).length, 0, host + ' including user_info must be zero');
  assert.equal(requests.filter(row => finmindHost(new URL(row.url).hostname)).length, 0, 'all FinMind hosts forbidden');
  assert.equal(report.status, 'STOP'); assert.equal(report.reasonCode, reasonCode, JSON.stringify(report));
  assert.equal(report.finmindCalls, 0, 'zero must be explicit even on outer calendar failure');
  assert.equal(report.finmind.actualCalls, 0);
  assert.equal(latest.finmindCalls, 0); assert.equal(latest.finmind.actualCalls, 0);
  assert.equal(status.reasonCode, reasonCode);
}
function assertAdmissionProbe(result, docs) {
  const { report, latest, requests, afterCounter } = result;
  const urls = requests.map(row => row.url);
  const fm = urls.filter(url => finmindHost(new URL(url).hostname));
  assert.deepEqual(fm, [USER_INFO_URL], 'admission must reach exactly the first FinMind request');
  assert.equal(urls.at(-1), USER_INFO_URL);
  assert.deepEqual(urls.slice(0, -1).sort(), [...docs.keys()].sort(), 'four market and three filings sources, exactly once before user_info');
  assert.equal(report.status, 'STOP'); assert.equal(report.reasonCode, 'FINMIND_HTTP_ERROR', JSON.stringify(report));
  assert.equal(report.finmindCalls, 1); assert.equal(report.finmind.actualCalls, 1);
  assert.equal(latest.finmindCalls, 1); assert.equal(latest.finmind.actualCalls, 1);
  const counter = JSON.parse(afterCounter); assert.equal(counter.calls, 8);
  assert.equal(counter.date, JSON.parse(result.counterBytes).date);
  assert.equal(counter.dateLabel, weekdayLabel(counter.date));
}

// Known source gaps are intentionally NOT skipped/todo or accepted as generic
// STOP: invalid calendar/filings civil dates can escape the typed admission,
// and outer reports currently omit finmindCalls. These assertions expose the
// defects to Cloud; they are not a claim that the current source passes.
for (const [name, evaluationDate] of [
  ['closed holiday', '2026-10-09'], ['weekend', '2026-10-11'],
  ['outside calendar year', '2027-01-04'], ['invalid civil date', '2026-02-30'], ['malformed date', 'not-a-date']
]) test('S1 real runLive calendar: ' + name, () => sandbox(async root => {
  const input = await approvedInput();
  const docs = officialBodies(input);
  assertFreeStop(await runFake(root, input, docs, { evaluationDate, now: new Date('2026-10-12T18:30:00+08:00') }), 'G-CAL-01');
}));

for (const [name, options, reason] of [
  ['invalid bundle id', { judgmentBundleId: '../not-a-bundle' }, 'G-ENG-02'],
  ['approval decision later than runDate', { runDate: '2026-10-08' }, 'G-ENG-02'],
  ['rules outside original effective window', { evaluationDate: '2026-09-18' }, 'G-ENG-03'],
  ['scheduled historical replay forbidden', { scheduled: true, historicalReplay: true }, 'IMAP_HISTORICAL_REPLAY_FORBIDDEN']
]) test('S1 real runLive local rule/approval: ' + name, () => sandbox(async root => {
  const input = await approvedInput();
  assertFreeStop(await runFake(root, input, officialBodies(input), { now: new Date('2026-10-12T18:30:00+08:00'), ...options }), reason);
}));

for (const [name, mutate, reason] of [
  ['official wrong year', docs => { officialDoc(docs, 'TWSE', 'close').date = '20251012'; }, 'G-DATA-01'],
  ['official wrong day', docs => { officialDoc(docs, 'TPEx', 'close').date = '20261008'; }, 'G-DATA-01'],
  ['official partial status', docs => { officialDoc(docs, 'TWSE', 'close').stat = 'partial'; }, 'G-CAL-01'],
  ['empty close table', docs => { officialDoc(docs, 'TWSE', 'close').tables[0].data = []; }, 'G-CAL-01'],
  ['missing TPEx close table', docs => { officialDoc(docs, 'TPEx', 'close').tables = []; }, 'G-CAL-01'],
  ['no four-digit close rows', docs => { officialDoc(docs, 'TWSE', 'close').tables[0].data = [['00632R', 'synthetic ETF', '100', '', '0']]; }, 'G-CAL-01'],
  ['empty official profile', docs => { officialDoc(docs, 'TWSE', 'profile').splice(0); }, 'G-CAL-01'],
  ['duplicate official close', docs => { const rows = officialDoc(docs, 'TWSE', 'close').tables[0].data; rows.push(structuredClone(rows[0])); }, 'G-DATA-03'],
  ['duplicate official profile', docs => { const rows = officialDoc(docs, 'TPEx', 'profile'); rows.push(structuredClone(rows[0])); }, 'G-DATA-03'],
  ['cross-market duplicate profile', docs => { const code = officialDoc(docs, 'TWSE', 'profile')[0].公司代號; addOfficialCode(docs, code, 'TPEx'); }, 'G-DATA-03'],
  ['missing critical profile', docs => { for (const market of ['TWSE', 'TPEx']) { const rows = officialDoc(docs, market, 'profile'); const index = rows.findIndex(row => String(row.公司代號 ?? row.SecuritiesCompanyCode) === '3231'); if (index !== -1) rows.splice(index, 1); } }, 'G-DATA-03'],
  ['missing market after identity filtering', docs => { const rows = officialDoc(docs, 'TPEx', 'profile'); rows.splice(0, rows.length, { SecuritiesCompanyCode: '00632R', CompanyAbbreviation: 'synthetic ETF', SecuritiesIndustryCode: '01' }); }, 'G-DATA-03'],
  ['missing profile name', docs => { delete officialDoc(docs, 'TWSE', 'profile')[0].公司簡稱; }, 'G-DATA-03'],
  ['missing profile industry', docs => { delete officialDoc(docs, 'TPEx', 'profile')[0].SecuritiesIndustryCode; }, 'G-DATA-03'],
  ['numeric profile industry', docs => { officialDoc(docs, 'TWSE', 'profile')[0].產業別 = 1; }, 'G-DATA-03']
]) test('S1 real runLive official admission: ' + name, () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input); mutate(docs);
  assertFreeStop(await runFake(root, input, docs), reason);
}));
test('S1 real runLive insufficient noncritical sampling universe is decidable before user_info', () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input);
  const critical = new Set(criticalCodes(input.judgment));
  const noncritical = input.market.stocks.filter(row => !critical.has(row.code));
  assert.ok(noncritical.length >= 20);
  for (const row of noncritical.slice(19)) removeOfficialCode(docs, row.code);
  assertFreeStop(await runFake(root, input, docs), 'G-DATA-04');
}));

for (const [name, mutate] of [
  ['addition without listing evidence', docs => addOfficialCode(docs, '9999')],
  ['addition with stale listing date', docs => addOfficialCode(docs, '9999', 'TWSE', '20261008')],
  ['addition with future listing date', docs => addOfficialCode(docs, '9999', 'TWSE', '20261014')],
  ['unexplained removal', docs => removeOfficialCode(docs, '9000')],
  ['unreviewed transfer', (docs, input) => { const prior = input.market.stocks.find(row => row.code === '9000'); removeOfficialCode(docs, prior.code); addOfficialCode(docs, prior.code, prior.market === 'TWSE' ? 'TPEx' : 'TWSE'); }],
  ['fresh listing field does not authorize a transfer', (docs, input) => { const prior = input.market.stocks.find(row => row.code === '9000'); removeOfficialCode(docs, prior.code); addOfficialCode(docs, prior.code, prior.market === 'TWSE' ? 'TPEx' : 'TWSE', '20261013'); }]
]) test('S1 real runLive deterministic transition: ' + name, () => sandbox(async root => {
  await installBaseline(root, baselineInput(await approvedInput('2026-10-12')));
  const input = await approvedInput('2026-10-13'); const docs = officialBodies(input); mutate(docs, input);
  if (['unexplained removal', 'unreviewed transfer', 'fresh listing field does not authorize a transfer'].includes(name)) emptyTransitionActions(docs, input);
  assertFreeStop(await runFake(root, input, docs), 'G-DATA-03');
}));

for (const [name, mutate] of [
  ['missing assembled', saved => { delete saved.assembled; }],
  ['null rubric object (original direct regression)', saved => { saved.rubric = null; }],
  ['judgment hash mismatch', saved => { saved.assembled.judgment.sha256 = '0'.repeat(64); }],
  ['rubric hash mismatch', saved => { saved.assembled.rubric.sha256 = '0'.repeat(64); }],
  ['null assembled judgment reference', saved => { saved.assembled.judgment = null; }],
  ['null assembled rubric reference (additional malformed admission)', saved => { saved.assembled.rubric = null; }],
  ['invalid judgment JSON with matching byte hash', saved => { saved.judgmentBytes = '{'; saved.assembled.judgment.sha256 = sha256(saved.judgmentBytes); }],
  ['invalid rubric JSON with matching byte hash', saved => { saved.rubricBytes = '{'; saved.assembled.rubric.sha256 = sha256(saved.rubricBytes); }],
  ['judgment bytes/object mismatch', saved => { saved.judgment.bundleId += '-changed'; }],
  ['rubric bytes/object mismatch', saved => { saved.rubric.version += '-changed'; }],
  ['missing tracked direction', saved => { saved.assembled.directions.pop(); }],
  ['null tracked direction', saved => { saved.assembled.directions[0] = null; }],
  ['unreproducible prior scores', saved => { saved.assembled.directions[0].scores.total++; }],
  ['invalid baseline evaluation date', saved => { saved.evaluationDate = '2026-02-30'; }]
]) test('S1 real runLive malformed baseline: ' + name, () => sandbox(async root => {
  const saved = baselineInput(await approvedInput('2026-10-12')); mutate(saved); await installBaseline(root, saved);
  const input = await approvedInput('2026-10-13');
  assertFreeStop(await runFake(root, input, officialBodies(input)), 'G-DIFF-01');
}));

test('S1 real runLive future baseline stops free', () => sandbox(async root => {
  await installBaseline(root, baselineInput(await approvedInput('2026-10-13')));
  const input = await approvedInput('2026-10-12');
  assertFreeStop(await runFake(root, input, officialBodies(input)), 'G-DIFF-01');
}));
test('S1 real runLive active baseline file unavailable stops free', () => sandbox(async root => {
  const saved = baselineInput(await approvedInput()); await installBaseline(root, saved);
  await rm(join(root, 'calculations', saved.releaseId, 'inputs.json'));
  const input = await approvedInput('2026-10-13');
  assertFreeStop(await runFake(root, input, officialBodies(input)), 'G-DIFF-01');
}));
test('S1 real runLive unrelated parent is not an owner-approved rule migration', () => sandbox(async root => {
  // Existing coreFixture is a legitimate *different* baseline, not a forged
  // owner approval. The authentic c.basedOn hash must not match it.
  // coreFixture omits scope; this persisted full pointer requires it explicitly.
  const saved = baselineInput({ ...coreFixture('2026-10-12'), scope: 'full' });
  const input = await approvedInput('2026-10-13');
  assert.notEqual(saved.assembled.judgment.sha256, input.judgment.basedOn.sha256);
  await installBaseline(root, saved);
  assertFreeStop(await runFake(root, input, officialBodies(input)), 'G-DIFF-01');
}));

for (const [name, mutate, reason] of [
  ['missing source', docs => { docs.set(FILINGS_SOURCES[1].url, []); }, 'G-DATA-03'],
  ['missing representative', docs => { const rows = docs.get(FILINGS_SOURCES[0].url); rows.splice(0, 1); }, 'G-DATA-03'],
  ['ambiguous representative', docs => { const rows = docs.get(FILINGS_SOURCES[0].url); rows.push(structuredClone(rows[0])); }, 'G-DATA-03'],
  ['invalid quarter', docs => { docs.get(FILINGS_SOURCES[0].url)[0].季別 = '5'; }, 'G-DATA-03'],
  ['invalid source date format', docs => { docs.get(FILINGS_SOURCES[0].url)[0].出表日期 = 'not-a-date'; }, 'G-DATA-01'],
  ['invalid civil source date', docs => { docs.get(FILINGS_SOURCES[0].url)[0].出表日期 = '1150230'; }, 'G-DATA-01'],
  ['future sourceAsOf', docs => { docs.get(FILINGS_SOURCES[0].url)[0].出表日期 = '1151013'; }, 'G-DATA-01'],
  ['stale sourceAsOf', docs => { docs.get(FILINGS_SOURCES[0].url)[0].出表日期 = '1150930'; }, 'G-DATA-01'],
  ['future period relative to observed date', docs => { docs.get(FILINGS_SOURCES[0].url)[0].季別 = '4'; }, 'G-DATA-01']
]) test('S1 real runLive filings admission: ' + name, () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input); mutate(docs);
  assertFreeStop(await runFake(root, input, docs), reason);
}));
test('S1 real runLive filings observedOn before evaluation is not usable coverage', () => sandbox(async root => {
  const input = await approvedInput(); input.runDate = '2026-10-09';
  // Source dates are valid for the requested observation date, isolating the
  // consumer observedOn/evaluation binding instead of triggering stale/future.
  assertFreeStop(await runFake(root, input, officialBodies(input)), 'G-DATA-03');
}));
test('S1 future filing period relative to D is rejected even when observed later', () => sandbox(async root => {
  const input = await approvedInput(); input.runDate = '2027-01-04';
  const docs = officialBodies(input);
  for (const source of FILINGS_SOURCES) for (const row of docs.get(source.url)) {
    if (source.market === 'TWSE') row.季別 = '4'; else row.Season = '4';
  }
  assertFreeStop(await runFake(root, input, docs), 'G-DATA-03');
}));

// Positive controls: these must reach the first fake user_info request. STOP at
// a free gate is NOT success. This does not claim full calculation/publication.
test('S1 live official/filings admission reaches user_info once, after all seven sources', () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input);
  assertAdmissionProbe(await runFake(root, input, docs), docs);
}));
for (const [name, baselineDate, currentDate, parentId] of [
  ['same rubric different date', '2026-10-12', '2026-10-13', '2026-10-09-c'],
  ['same rubric same-date rerun', '2026-10-12', '2026-10-12', '2026-10-09-c'],
  ['authentic owner-approved parent migration', '2026-10-12', '2026-10-13', '2026-10-09-b']
]) test('S1 real runLive admits ' + name, () => sandbox(async root => {
  const saved = baselineInput(await approvedInput(baselineDate, parentId));
  const input = await approvedInput(currentDate);
  const approval = approvalFor(input); assert.equal(approval.status, 'PASS');
  if (parentId.endsWith('-b')) {
    assert.equal(input.judgment.basedOn.sha256, saved.assembled.judgment.sha256);
    assert.deepEqual(input.judgment.directions, saved.judgment.directions);
    assert.equal(approval.approval.role, 'owner');
    assert.notEqual(sha256(input.rubricBytes), saved.assembled.rubric.sha256);
  }
  await installBaseline(root, saved);
  const docs = officialBodies(input); assertAdmissionProbe(await runFake(root, input, docs), docs);
}));
test('S1 real runLive permits runDate different from D when filings observation is valid', () => sandbox(async root => {
  const input = await approvedInput('2026-10-12'); input.runDate = '2026-10-13';
  const docs = officialBodies(input); assertAdmissionProbe(await runFake(root, input, docs), docs);
}));
test('S1 real runLive accepts dated official listing evidence', () => sandbox(async root => {
  await installBaseline(root, baselineInput(await approvedInput('2026-10-12')));
  const input = await approvedInput('2026-10-13'); const docs = officialBodies(input);
  addOfficialCode(docs, '9999', 'TWSE', '20261013');
  assertAdmissionProbe(await runFake(root, input, docs), docs);
}));

async function earlyBaseline(root) {
  const input = await approvedInput('2026-10-12'); const docs = officialBodies(input);
  const { snapshot } = await ingestEarlyMarket({ tradeDate: input.evaluationDate, judgment: input.judgment, calendar: input.calendar, root,
    fetchImpl: async url => { assert.ok(docs.has(String(url))); return response(docs.get(String(url))); } });
  return baselineInput({ ...input, scope: 'critical-early', market: snapshot, fullMarket: (await approvedInput('2026-10-08')).market });
}
test('S1 real runLive early calculation baseline uses older fullMarket, not critical universe', () => sandbox(async root => {
  const saved = await earlyBaseline(root); assert.ok(saved.market.stocks.length < saved.fullMarket.stocks.length);
  await installBaseline(root, saved);
  const input = await approvedInput('2026-10-13'); const docs = officialBodies(input);
  assertAdmissionProbe(await runFake(root, input, docs), docs);
}));
test('S1 same-day early-to-full local admission preserves the older full-market baseline', () => sandbox(async root => {
  const saved = await earlyBaseline(root); const input = await approvedInput('2026-10-12');
  const before = canonicalJson(saved);
  assert.doesNotThrow(() => admitBaseline({ ...input, baseline: saved, approval: approvalFor(input) }));
  const docs = officialBodies(input);
  const admitted = await admitOfficialMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment), baseline: saved.fullMarket, root,
    fetchImpl: async url => { assert.ok(docs.has(String(url))); return response(docs.get(String(url))); } });
  assert.equal(admitted.profiles.length, input.market.stocks.length);
  const assembled = assemble({ ...input, baseline: saved, marketBaseline: saved.fullMarket });
  assert.equal(assembled.assembled.baseline.releaseId, saved.releaseId);
  assert.equal(canonicalJson(saved), before);
  // No fabricated same-day public early manifest: findEarlyRelease verification
  // and full publication remain covered by the existing success suites.
}));
test('S1 real runLive early baseline without fullMarket must not silently become no baseline', () => sandbox(async root => {
  const saved = await earlyBaseline(root); delete saved.fullMarket; await installBaseline(root, saved);
  const input = await approvedInput('2026-10-13');
  assertFreeStop(await runFake(root, input, officialBodies(input)), 'G-PROV-01');
}));

for (const sampled of [true, false]) test('S1 real runLive permits noncritical absent official close (' + (sampled ? 'sampled' : 'not sampled') + ')', () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input);
  const anchors = new Set(anchorCodes(input.market.stocks, representatives(input), input.evaluationDate, criticalCodes(input.judgment)).codes);
  const stock = input.market.stocks.find(row => row.code.startsWith('90') && anchors.has(row.code) === sampled);
  assert.ok(stock, 'synthetic noncritical fixture exists');
  const rows = officialDoc(docs, stock.market, 'close').tables[0].data;
  rows.splice(rows.findIndex(row => row[0] === stock.code), 1);
  // A null close is provider-dependent. Missing one official noncritical row
  // alone must not invent a 100%-official-close policy before user_info.
  assertAdmissionProbe(await runFake(root, input, docs), docs);
}));

// Direct producer/validator regressions supplement, not replace, real runLive.
for (const [name, mutate] of [
  ['missing assembled', saved => { delete saved.assembled; }],
  ['baseline.rubric null with original bytes', saved => { saved.rubric = null; }]
]) test('S1 direct assemble preserves G-DIFF-01: ' + name, async () => {
  const saved = baselineInput(await approvedInput('2026-10-12')); mutate(saved);
  const input = { ...await approvedInput('2026-10-13'), baseline: saved };
  assert.throws(() => assemble(input), gate('G-DIFF-01'));
  assert.deepEqual(tryAssemble(input), { status: 'STOP', reasonCode: 'G-DIFF-01' });
});
test('S1 direct assemble retains G-ENG-02 for unadopted rubric bytes', async () => {
  const input = await approvedInput(); input.rubric.effectiveTo = '2026-12-30'; input.rubricBytes = canonicalJson(input.rubric);
  assert.throws(() => assemble(input), gate('G-ENG-02'));
  assert.deepEqual(tryAssemble(input), { status: 'STOP', reasonCode: 'G-ENG-02' });
});
test('S1 direct assemble accepts same-rubric same-date and different-date baselines', async () => {
  const saved = baselineInput(await approvedInput('2026-10-12'));
  for (const date of ['2026-10-12', '2026-10-13']) {
    const input = { ...await approvedInput(date), baseline: saved };
    const result = assemble(input);
    assert.equal(result.assembled.baseline.releaseId, saved.releaseId);
    assert.ok(result.gates.includes('G-DIFF-01'));
  }
});
test('S1 filings consumer retains original observedOn policy (later is permitted)', async () => {
  const input = await approvedInput(); const filings = structuredClone(input.filings);
  filings.observedOn = '2026-10-13';
  assert.doesNotThrow(() => validateFilings(filings, input.judgment, input.evaluationDate));
  filings.observedOn = '2026-10-08';
  assert.throws(() => validateFilings(filings, input.judgment, input.evaluationDate), gate('G-DATA-03'));
});
test('S1 filings consumer keeps missing EPS periodEnd as G-DATA-03', async () => {
  const input = await approvedInput();
  delete input.judgment.directions.find(row => row.valuation.eps).valuation.eps.periodEnd;
  assert.throws(() => validateFilings(input.filings, input.judgment, input.evaluationDate), gate('G-DATA-03'));
});
// Live mapping assigns market from the official endpoint, not a row.market
// field. Do not invent an injectable illegal-market path or mutate source files.
test('S1 official close parser rejects illegal market identity', () => {
  const doc = { date: '20261012', stat: 'OK', tables: [{ fields: ['證券代號', '收盤價'], data: [['3231', '100']] }] };
  assert.throws(() => parseOfficialCloses(doc, 'OTC', '2026-10-12'), gate('G-DATA-03'));
});
test('S1 final market validator rejects illegal market identity', async () => {
  const input = await approvedInput(); input.market.stocks[0].market = 'OTC';
  assert.throws(() => validateFixtureMarket(input), gate('G-DATA-03'));
});
test('S1 official identity admission preserves string profile fields', () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input);
  // The market schema requires strings; preserve the official string verbatim.
  // Numeric industry input is a real runLive free-stop regression above, not
  // permission to normalize a number into a newly accepted string identity.
  const admitted = await admitOfficialMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment), root,
    fetchImpl: async url => { assert.ok(docs.has(String(url))); return response(docs.get(String(url))); } });
  const code = officialDoc(docs, 'TWSE', 'profile')[0].公司代號;
  const row = admitted.profiles.find(row => row.code === code);
  assert.equal(row.industryCode, '01'); assert.equal(row.industry, '01');
}));
test('S1 exact existing 8908 reviewed transfer is admitted with immutable pinned evidence', () => sandbox(async root => {
  const input = await approvedInput('2026-10-21');
  const row = input.market.stocks.find(row => row.code === '9000'); row.code = '8908'; row.market = 'TWSE';
  const prior = structuredClone(input.market); prior.tradeDate = '2026-10-15';
  prior.stocks.find(row => row.code === '8908').market = 'TPEx';
  const before = canonicalJson(prior); const docs = officialBodies(input);
  const admitted = await admitOfficialMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment), baseline: prior, root,
    fetchImpl: async url => { assert.ok(docs.has(String(url))); return response(docs.get(String(url))); } });
  const event = admitted.resolvedEvents.find(row => row.code === '8908');
  assert.ok(event); assert.equal(event.date, '2026-10-16');
  assert.equal(event.record.fromMarket, 'TPEx'); assert.equal(event.record.toMarket, 'TWSE');
  assert.equal(event.sourceBytes, await readFile(new URL('market-migrations/twse-newlisting-20261022.json', import.meta.url), 'utf8'));
  assert.equal(event.rawSha256, '5bacd57581159fef5c2f4d61509b54b133db2aa12e397b33732ca3705348c67b');
  assert.equal(sha256(event.sourceBytes), event.rawSha256);
  assert.equal(hasReviewedMarketTransfer(admitted.resolvedEvents, prior.stocks.find(row => row.code === '8908'), row, prior.tradeDate, input.evaluationDate), true);
  assert.equal(canonicalJson(prior), before);
}));

function nullClose(input, code) {
  const stock = input.market.stocks.find(row => row.code === code);
  stock.close = null; stock.dailyChangePct = null; stock.dailyChangeReasons = ['no_actual_end_close'];
  for (const window of Object.values(stock.windows)) Object.assign(window, stockWindow({ startClose: '100', endClose: null, adjustedStart: '100', adjustedEnd: '100' }));
  const anchor = input.market.anchors.checked.find(row => row.code === code);
  if (anchor) Object.assign(anchor, { close: null, officialClose: null, match: true, reason: 'no_actual_end_close' });
}
function validateFixtureMarket(input) {
  return validateMarket(input.market, { expectedTradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment) });
}
test('S1 full validator still permits a reasoned sampled null; critical/peer nulls still fail', async () => {
  const input = await approvedInput();
  const code = input.market.anchors.checked.find(row => row.code.startsWith('90')).code;
  nullClose(input, code); assert.equal(validateFixtureMarket(input).status, 'PASS');
  assert.equal(marketMetrics(input.market).nullWindowStocks, 1);
  for (const critical of ['3231', '2882']) {
    const broken = await approvedInput(); nullClose(broken, critical);
    assert.throws(() => validateFixtureMarket(broken), gate('G-DATA-02'));
  }
});
test('S1 existing 95% provider-close boundary is not replaced by 100% official coverage', async () => {
  const input = await approvedInput(); const template = input.market.stocks.find(row => row.code.startsWith('90'));
  while (input.market.stocks.length < 100) input.market.stocks.push({ ...structuredClone(template), code: String(9100 + input.market.stocks.length) });
  const stocks = input.market.stocks;
  input.market.universe = { ...input.market.universe, sha256: universeHash(stocks), n: 100, listed: stocks.filter(row => row.market === 'TWSE').length, otc: stocks.filter(row => row.market === 'TPEx').length };
  const sample = anchorCodes(stocks, representatives(input), input.evaluationDate, criticalCodes(input.judgment));
  input.market.anchors = { seed: sample.seed, checked: sample.codes.map(code => { const row = stocks.find(row => row.code === code); return { code, date: row.date, dateLabel: row.dateLabel, provider: row.market.toLowerCase(), close: row.close, officialClose: row.close, match: true }; }) };
  const missing = stocks.filter(row => row.code.startsWith('9')).slice(0, 6).map(row => row.code);
  for (const code of missing.slice(0, 5)) nullClose(input, code);
  assert.equal(marketMetrics(input.market).validCloseRatio, 0.95); assert.equal(validateFixtureMarket(input).status, 'PASS');
  nullClose(input, missing[5]); assert.equal(marketMetrics(input.market).validCloseRatio, 0.94);
  assert.throws(() => validateFixtureMarket(input), gate('G-DATA-02'));
});
test('S1 real runLive respects an already-held run lock without transport/counter/latest writes', () => sandbox(async root => {
  const counter = Buffer.from('{"calls":7,"date":"2026-10-12"}\n'); const latest = Buffer.from('{"synthetic":"previous receipt"}\n');
  await writeFile(join(root, 'state/finmind-calls.json'), counter);
  await mkdir(join(root, 'runs'), { recursive: true }); await writeFile(join(root, 'runs/latest.json'), latest);
  const requests = [];
  const result = await withRunLock(root, () => runLive({ root, runDate: '2026-10-12', evaluationDate: '2026-10-12', judgmentBundleId: '2026-10-09-c', now: new Date('2026-10-12T18:30:00+08:00'), fetchImpl: async url => { requests.push(String(url)); return response({}, 503); } }));
  assert.equal(result.reasonCode, 'IMAP_RUN_BUSY'); assert.equal(result.state, 'lock-busy-not-started');
  assert.deepEqual(requests, []); assert.deepEqual(await readFile(join(root, 'state/finmind-calls.json')), counter);
  assert.deepEqual(await readFile(join(root, 'runs/latest.json')), latest);
  const receipt = JSON.parse(await readFile(join(root, 'runs/attempts', result.attemptId + '-busy.json'), 'utf8'));
  assert.equal(receipt.reasonCode, 'IMAP_RUN_BUSY');
}));

// R1 B1/B2 additions only. No successful provider completion/publication here.
// These are real runLive regressions, not stubs for admission or cache helpers.
async function completeCasWithProviderDateStop(root, input) {
  const plan = marketRequestPlan(input.evaluationDate, input.calendar);
  // Old Q2 bytes are valid for this month, so their presence must not silently
  // replace today's ordinary live filings. All dates/data are synthetic.
  const docs = officialBodies(input, '2026-10-01');
  const urls = [...plan.urls, ...FILINGS_SOURCES.map(source => source.url)];
  assert.equal(new Set(urls).size, urls.length, 'setup: exact plan has unique URLs');
  const poisonedUrl = plan.urls.find(url => finmindHost(new URL(url).hostname));
  assert.ok(poisonedUrl, 'setup: provider request exists');
  const hashes = {}; const bytesByUrl = new Map();
  let poisonedDate;
  for (const url of urls) {
    const u = new URL(url); let body = docs.get(url);
    if (finmindHost(u.hostname)) {
      const dataset = u.searchParams.get('dataset'); const id = u.searchParams.get('data_id');
      const day = u.searchParams.get('start_date');
      let rows;
      if (['TaiwanStockDelisting', 'TaiwanStockSuspended'].includes(dataset)) rows = [];
      else if (id) rows = plan.dates.map(date => ({ date, stock_id: id, ...(dataset === 'TaiwanStockTotalReturnIndex' ? { price: 100 } : { close: 100 }) }));
      else rows = input.market.stocks.map(row => ({ date: day, stock_id: row.code, close: row.close }));
      if (url === poisonedUrl) {
        assert.equal(dataset, 'TaiwanStockPrice'); assert.equal(id, null);
        poisonedDate = offsetDate(day, 1);
        rows[0].date = poisonedDate;
        assert.notEqual(rows[0].date, day, 'setup: first provider row must hit the existing date gate');
      }
      body = { status: 200, data: rows };
    }
    assert.notEqual(body, undefined, 'setup: every market and filings URL has bytes');
    const bytes = JSON.stringify(body); bytesByUrl.set(url, bytes);
    hashes[url] = await storeRaw(bytes, { root, url, fetchedAt: '2026-10-12T00:00:00Z' });
  }
  // Use only the sandbox-created synthetic credential. No handcrafted index,
  // cache record, validation sidecar, tokenHash, or real credential lookup.
  const token = loadFinmindCredential({ envFile: join(root, 'synthetic.env') });
  assert.equal(token, 'synthetic-s1-only');
  const replay = await prepareCacheReplay({ root, urls, token });
  assert.equal(replay.complete, true, 'setup: genuine full raw-store CAS');
  assert.deepEqual(replay.missing, []); assert.deepEqual(replay.hashes, hashes);
  for (const url of urls) assert.equal(await (await replay.fetch(url)).text(), bytesByUrl.get(url), 'setup: exact-URL replay bytes');
  const { snapshot } = filingsFromResponses({ judgment: input.judgment, observedOn: input.runDate,
    responses: FILINGS_SOURCES.map(source => ({ ...source, data: docs.get(source.url), rawSha256: hashes[source.url] })) });
  validateFilings(snapshot, input.judgment, input.evaluationDate);
  assert.ok(snapshot.stocks.every(row => row.periodEndLabel === '2026-06-30(Tue)' && row.sourceAsOfLabel === '2026-10-01(Thu)'));
  return { urls, poisonedUrl, expectedDateLabel: weekdayLabel(new URL(poisonedUrl).searchParams.get('start_date')), poisonedDateLabel: weekdayLabel(poisonedDate) };
}
function assertSyntheticReceiptDates(result, input) {
  for (const receipt of [result.report, result.latest]) {
    assert.equal(receipt.date, input.evaluationDate);
    assert.equal(receipt.dateLabel, weekdayLabel(input.evaluationDate));
    assert.equal(receipt.runDate, input.runDate);
    assert.equal(receipt.runDateLabel, weekdayLabel(input.runDate));
    assert.match(receipt.dateLabel, /^2026-\d{2}-\d{2}\([A-Z][a-z]{2}\)$/);
  }
}

test('S1 B1 real runLive complete CAS live filings stay current 2026-10-12(Mon)', () => sandbox(async root => {
  const input = await approvedInput(); assert.equal(approvalFor(input).status, 'PASS', 'setup: authentic current approval');
  await completeCasWithProviderDateStop(root, input);
  const docs = officialBodies(input);
  const rows = docs.get(FILINGS_SOURCES[0].url);
  const index = rows.findIndex(row => row.公司代號 === '3231');
  assert.ok(index >= 0, 'setup: current representative filing exists before removal'); rows.splice(index, 1);
  assert.ok(rows.length > 0, 'setup: missing representative, not an empty source');
  const result = await runFake(root, input, docs, { historicalReplay: false });
  assertFreeStop(result, 'G-DATA-03');
  assert.equal(result.report.cacheComplete, true, 'must exercise the complete-CAS branch');
  assert.equal(result.report.historicalReplay, false);
  assert.deepEqual(result.requests.map(row => row.url), FILINGS_SOURCES.map(source => source.url), 'all three current official filings exactly once; market remains CAS');
  assertSyntheticReceiptDates(result, input);
}));

test('S1 B1 real runLive explicit historical complete CAS is zero HTTP with safe provider date STOP 2026-10-12(Mon)', () => sandbox(async root => {
  const input = await approvedInput(); const fixture = await completeCasWithProviderDateStop(root, input);
  assert.notEqual(fixture.expectedDateLabel, fixture.poisonedDateLabel);
  // Empty transport rejects any HTTP. Cached filings are valid; only the
  // deliberately wrong first provider row may stop this explicit replay.
  const result = await runFake(root, input, new Map(), { historicalReplay: true });
  assertFreeStop(result, 'G-DATA-01');
  assert.equal(result.report.cacheComplete, true); assert.equal(result.report.historicalReplay, true);
  assert.deepEqual(result.requests, [], 'no official HTTP or either FinMind host, including user_info');
  assert.equal(result.report.finmind.cacheHits, 4 + FILINGS_SOURCES.length + 1, 'four official market, three filings, first provider response only');
  assertSyntheticReceiptDates(result, input);
}));

// Recompute, do not fake tracked scores/ranks. These persisted baseline
// mutations are failure-injection/control fixtures, not new research approval.
// Existing market and filings evidence stays untouched, as in R1's construction.
function recomputeSavedJudgment(saved) {
  saved.judgmentBytes = canonicalJson(saved.judgment);
  saved.assembled.judgment.sha256 = sha256(saved.judgmentBytes);
  saved.assembled.directions = calculateDirections(saved);
  saved.assembled.coverage = { directions: saved.assembled.directions.length, repriced: saved.assembled.directions.length, notRepriced: [] };
  assert.deepEqual(JSON.parse(saved.judgmentBytes), saved.judgment, 'setup: baseline bytes/object match');
  assert.equal(sha256(saved.judgmentBytes), saved.assembled.judgment.sha256);
  assert.equal(sha256(saved.rubricBytes), saved.assembled.rubric.sha256, 'setup: same original rubric');
  assert.deepEqual(calculateDirections(saved), saved.assembled.directions, 'setup: prior calculation fully reproducible');
}

test('S1 B2 real runLive reproducible baseline19 vs current20 stops free 2026-10-12(Mon) to 2026-10-13(Tue)', () => sandbox(async root => {
  const saved = baselineInput(await approvedInput('2026-10-12'));
  const input = await approvedInput('2026-10-13');
  assert.equal(saved.scope, 'full'); assert.equal(saved.market.tradeDateLabel, '2026-10-12(Mon)');
  assert.equal(input.market.tradeDateLabel, '2026-10-13(Tue)');
  assert.ok(saved.evaluationDate < input.evaluationDate);
  assert.equal(saved.judgment.directions.length, 20); assert.equal(input.judgment.directions.length, 20);
  const marketBefore = canonicalJson(saved.market); const filingsBefore = canonicalJson(saved.filings);
  saved.judgment.directions.pop(); recomputeSavedJudgment(saved);
  assert.equal(saved.assembled.directions.length, 19); assert.equal(saved.assembled.coverage.directions, 19);
  assert.equal(canonicalJson(saved.market), marketBefore); assert.equal(canonicalJson(saved.filings), filingsBefore);
  assert.equal(saved.rubricBytes, input.rubricBytes);
  // Establish the real pre-existing late predicate before installing the
  // pointer/runLive test. An unrelated setup/hash/approval failure is not RED.
  assert.throws(() => assemble({ ...input, baseline: saved }), error => gate('G-DIFF-01')(error) && /population changed without migration baseline/.test(error.message));
  await installBaseline(root, saved);
  const result = await runFake(root, input, officialBodies(input));
  assertFreeStop(result, 'G-DIFF-01');
  assertSyntheticReceiptDates(result, input);
}));

test('S1 B2 real runLive admits same representative set with changed judgment 2026-10-12(Mon) to 2026-10-13(Tue)', () => sandbox(async root => {
  const saved = baselineInput(await approvedInput('2026-10-12'));
  const input = await approvedInput('2026-10-13');
  const row = saved.judgment.directions.find(row => row.representative.code === '3231');
  assert.equal(row.factors['財'].level, 1, 'setup: original full factor');
  row.factors['財'].level = 0.5; row.factors['財'].gapStatus = 'pending';
  recomputeSavedJudgment(saved);
  assert.deepEqual(representatives(saved), representatives(input)); assert.equal(saved.assembled.directions.length, 20);
  assert.notEqual(saved.assembled.judgment.sha256, sha256(input.judgmentBytes));
  assert.equal(saved.rubricBytes, input.rubricBytes);
  const direct = assemble({ ...input, baseline: saved });
  assert.equal(direct.assembled.baseline.releaseId, saved.releaseId);
  assert.ok(direct.assembled.directions.find(row => row.representative.code === '3231').diff.reasons.includes('judgment'), 'real scoring change still gets judgment attribution');
  await installBaseline(root, saved);
  const docs = officialBodies(input); const result = await runFake(root, input, docs);
  assertAdmissionProbe(result, docs); assertSyntheticReceiptDates(result, input);
}));

// B3 BUILD additions. All prior tests/helpers above are retained unchanged.
// runLive probes still stop at the fake user_info sentinel. Only direct
// ingestMarket positive controls below complete synthetic ingestion; that
// producer has no assemble/publish/browser call path.
import { ingestMarket, validClose } from './market-ingest.mjs';

function b3Stock(input, sampled = true) {
  const critical = new Set(criticalCodes(input.judgment));
  const sample = anchorCodes(input.market.stocks, representatives(input), input.evaluationDate, [...critical]);
  const stock = input.market.stocks.find(row => /^90\d{2}$/.test(row.code) && !critical.has(row.code) && sample.codes.includes(row.code) === sampled);
  assert.ok(stock, 'setup: deterministic noncritical 90xx ' + (sampled ? 'sampled' : 'nonsampled') + ' stock exists');
  assert.equal(input.market.anchors.seed, sample.seed, 'setup: coreFixture uses the same deterministic sample');
  assert.equal(input.market.anchors.checked.some(row => row.code === stock.code), sampled);
  return stock;
}
function b3CloseRow(docs, stock) {
  const table = officialDoc(docs, stock.market, 'close').tables[0];
  const row = table.data.find(row => row[0] === stock.code);
  const index = table.fields.findIndex(field => /^收盤/.test(field));
  assert.ok(row && index >= 0, 'setup: actual official close cell exists');
  return { table, row, index };
}
function b3SetClose(docs, stock, value) {
  const { row, index } = b3CloseRow(docs, stock); row[index] = value;
  const parsed = parseOfficialCloses(officialDoc(docs, stock.market, 'close'), stock.market, '2026-10-12');
  assert.equal(parsed.get(stock.code), value, 'setup: operand is retained verbatim, not absent/null');
}
const b3BadOperands = [
  ['rounded-zero', '0.001'],
  ['Number-overflow', '1' + '0'.repeat(309)]
];

for (const [name, value] of b3BadOperands) {
  test('S1 B3 real runLive sampled ' + name + ' official operand stops free 2026-10-12(Mon)', () => sandbox(async root => {
    const input = await approvedInput(); const docs = officialBodies(input);
    assert.equal(approvalFor(input).status, 'PASS', 'setup: authentic approval closure');
    assert.equal(validateFixtureMarket(input).status, 'PASS', 'setup: unmutated market passes the real consumer');
    const stock = b3Stock(input); b3SetClose(docs, stock, value);
    assert.equal(validClose(value), false, 'setup: existing necessary close predicate rejects retained operand');
    if (name === 'Number-overflow') assert.equal(Number.isFinite(Number(value)), false);
    const result = await runFake(root, input, docs);
    assertFreeStop(result, 'G-DATA-04');
    assert.equal(result.report.cacheComplete, false, 'no complete CAS or baseline shortcut');
    assertSyntheticReceiptDates(result, input);
  }));

  test('S1 B3 direct ingestMarket sampled ' + name + ' official operand rejects before provider 2026-10-12(Mon)', () => sandbox(async root => {
    const input = await approvedInput(); const docs = officialBodies(input);
    const stock = b3Stock(input); b3SetClose(docs, stock, value);
    assert.equal(validClose(value), false);
    const officialRequests = []; const providerRequests = []; const unexpected = [];
    let failure;
    try {
      await ingestMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment), root, token: 'synthetic-s1-only',
        fetchImpl: async (url, init) => {
          url = String(url);
          if (finmindHost(new URL(url).hostname)) {
            providerRequests.push(url);
            // On unpatched source, terminate safely at the FIRST data request.
            // An unrelated G-CAL-01 from this sentinel is not accepted as RED's
            // expected gate; the assertions below require provider zero AND 04.
            return response({ synthetic: 'B3 provider must not be reached' }, 503);
          }
          officialRequests.push(url);
          assert.equal(init?.headers?.Authorization, undefined);
          if (!docs.has(url)) { unexpected.push(url); return response({}, 503); }
          return response(docs.get(url));
        } });
    } catch (error) { failure = error; }
    assert.deepEqual(unexpected, [], 'exact synthetic official URLs only');
    const expectedOfficial = marketRequestPlan(input.evaluationDate, input.calendar).urls.filter(url => !finmindHost(new URL(url).hostname));
    assert.deepEqual(officialRequests.slice().sort(), expectedOfficial.slice().sort(), 'four official market inputs really fetched');
    assert.deepEqual(providerRequests, [], 'both FinMind hosts including user_info/data must remain untouched');
    assert.ok(gate('G-DATA-04')(failure), 'must reject with the real early G-DATA-04, got ' + failure?.code);
    assert.equal(await optionalRead(join(root, 'state/finmind-calls.json')), null, 'direct producer does not create a quota counter');
    assert.equal(await optionalRead(join(root, 'runs/market.json')), null);
    await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
  }));

  test('S1 B3 real validateMarket retains late G-DATA-04 for ' + name + ' official anchor 2026-10-12(Mon)', () => {
    // Establish the actual OLD downstream predicate, independently of the new
    // admission. No invented helper model and no need to complete a runLive.
    const input = coreFixture();
    assert.equal(validateFixtureMarket(input).status, 'PASS', 'setup: original coreFixture passes');
    const stock = b3Stock(input);
    const anchor = input.market.anchors.checked.find(row => row.code === stock.code);
    const stocksBefore = canonicalJson(input.market.stocks);
    anchor.officialClose = value; anchor.match = false;
    assert.equal(canonicalJson(input.market.stocks), stocksBefore, 'provider operands stay valid and untouched');
    assert.throws(() => validateFixtureMarket(input), error => gate('G-DATA-04')(error) && /official close mismatch/.test(error.message));
  });
}

for (const [name, sampled, value] of [
  ['nonsampled rounded-zero remains admissible', false, '0.001'],
  ['sampled finite valid official value remains admissible', true, '100.01']
]) test('S1 B3 real runLive control: ' + name + ' 2026-10-12(Mon)', () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input);
  const stock = b3Stock(input, sampled); b3SetClose(docs, stock, value);
  assert.equal(validClose(value), sampled);
  if (sampled) assert.notEqual(value, stock.close, 'validity admission must NOT pre-compare provider equality');
  const result = await runFake(root, input, docs);
  assertAdmissionProbe(result, docs); assertSyntheticReceiptDates(result, input);
}));

// Same synthetic provider response contract as ingest.test.mjs::marketFetch:
// full-market close rows at each selected day, 61-session benchmark series,
// empty provider event evidence. This is transport data, NOT a gate model.
function b3NullProviderFetch(input, docs, nullCode, requests) {
  const plan = marketRequestPlan(input.evaluationDate, input.calendar);
  const allowed = new Set(plan.urls);
  return async (url, init) => {
    url = String(url); requests.push(url);
    assert.ok(allowed.has(url), 'only exact direct-ingestion plan URLs; never user_info or browser');
    const u = new URL(url);
    if (!finmindHost(u.hostname)) {
      assert.equal(init?.headers?.Authorization, undefined);
      assert.ok(docs.has(url)); return response(docs.get(url));
    }
    assert.equal(init?.headers?.Authorization, 'Bearer synthetic-s1-only');
    assert.ok(![...u.searchParams.keys()].some(key => /token/i.test(key)));
    const dataset = u.searchParams.get('dataset'); const id = u.searchParams.get('data_id'); const date = u.searchParams.get('start_date');
    if (['TaiwanStockDelisting', 'TaiwanStockSuspended'].includes(dataset)) return response({ status: 200, data: [] });
    if (id) return response({ status: 200, data: plan.dates.map(day => ({ date: day, stock_id: id, ...(dataset === 'TaiwanStockTotalReturnIndex' ? { price: 100 } : { close: 100 }) })) });
    assert.ok(['TaiwanStockPrice', 'TaiwanStockPriceAdj'].includes(dataset));
    return response({ status: 200, data: input.market.stocks.map(row => ({ stock_id: row.code, date,
      close: row.code === nullCode && dataset === 'TaiwanStockPrice' && date === input.evaluationDate ? null : row.close })) });
  };
}
for (const mode of ['missing row', 'null cell']) test('S1 B3 direct ingestMarket admits sampled official ' + mode + ' with provider reasoned null 2026-10-12(Mon)', () => sandbox(async root => {
  const input = await approvedInput(); const docs = officialBodies(input); const stock = b3Stock(input);
  const { table, row, index } = b3CloseRow(docs, stock);
  if (mode === 'missing row') table.data.splice(table.data.indexOf(row), 1);
  else row[index] = null;
  assert.equal(parseOfficialCloses(officialDoc(docs, stock.market, 'close'), stock.market, input.evaluationDate).has(stock.code), false, 'setup: true missing official value, unlike retained bad operands');
  // Real runLive must admit either source form to the same safe sentinel.
  const probe = await runFake(root, input, docs);
  assertAdmissionProbe(probe, docs); assertSyntheticReceiptDates(probe, input);
  const counterBefore = await readFile(join(root, 'state/finmind-calls.json'));
  const requests = [];
  const { snapshot } = await ingestMarket({ tradeDate: input.evaluationDate, calendar: input.calendar, representativeCodes: representatives(input), criticalCodes: criticalCodes(input.judgment), root, token: 'synthetic-s1-only',
    fetchImpl: b3NullProviderFetch(input, docs, stock.code, requests) });
  assert.deepEqual(requests.slice().sort(), marketRequestPlan(input.evaluationDate, input.calendar).urls.slice().sort(), 'real producer consumed each exact synthetic input once');
  const produced = snapshot.stocks.find(row => row.code === stock.code);
  assert.equal(produced.close, null); assert.equal(produced.dailyChangePct, null);
  assert.deepEqual(produced.dailyChangeReasons, ['no_actual_end_close']);
  for (const window of Object.values(produced.windows)) {
    assert.equal(window.priceReturnPct, null); assert.equal(window.totalReturnPct, null);
    assert.deepEqual(window.reasons, ['no_actual_end_close']);
  }
  const anchor = snapshot.anchors.checked.find(row => row.code === stock.code);
  assert.ok(anchor); assert.equal(anchor.close, null); assert.equal(anchor.officialClose, null);
  assert.equal(anchor.match, true); assert.equal(anchor.reason, 'no_actual_end_close');
  assert.equal(validateFixtureMarket({ ...input, market: snapshot }).status, 'PASS');
  assert.equal(marketMetrics(snapshot).nullWindowStocks, 1);
  assert.ok(marketMetrics(snapshot).validCloseRatio >= 0.95);
  assert.deepEqual(await readFile(join(root, 'state/finmind-calls.json')), counterBefore, 'direct synthetic producer does not consume quota accounting');
  assert.equal(await optionalRead(join(root, 'runs/market.json')), null, 'direct producer returns only; runLive never completed market');
  await assert.rejects(stat(join(root, 'staging')), { code: 'ENOENT' });
}));
