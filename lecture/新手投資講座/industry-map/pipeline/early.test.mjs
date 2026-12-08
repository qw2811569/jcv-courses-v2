import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { coreFixture } from '../test/core-fixtures.mjs';
import { canonicalJson, sha256, weekdayLabel } from '../lib/core-data.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { ingestEarlyMarket, earlyFetch, officialCloseUrls, parseEarlyRows } from './early-market.mjs';
import { assemble } from './assemble.mjs';
import { publish, readStatus, activeRelease, publicFiles } from './publish.mjs';
import { reconcileEarly, findEarlyRelease } from './early-reconcile.mjs';
import { runScope, timedReleaseId } from './run-mode.mjs';
import { runLive } from './run-live.mjs';
import { defaultCalendar } from './calendar.mjs';
import { renderPageV2 } from '../render/page-v2.mjs';
import { marketSummary } from '../render/market-summary.mjs';
const date = '2026-10-12'; const calendar = defaultCalendar();
const deadline = '2026-10-12T19:30:00+08:00';
async function temp(t) { const root = await mkdtemp(join(tmpdir(), 'imap-early-')); t.after(() => rm(root, { recursive: true, force: true })); return root; }
function docs(input) {
  return Object.fromEntries(['TWSE', 'TPEx'].map(m => [m, { date: date.replaceAll('-', ''), stat: 'OK', tables: [{
    fields: m === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
    data: input.market.stocks.filter(r => r.market === m).map(r => m === 'TWSE' ? [r.code, r.name, r.close, '+', '0'] : [r.code, r.name, r.close, '0'])
  }] }]));
}
function transport(documents) {
  const calls = []; let finmind = 0;
  return { calls, get finmind() { return finmind; }, fetch: async url => {
    calls.push(String(url)); if (String(url).includes('finmind')) { finmind++; throw new Error('FINMIND_MUST_NOT_RUN'); }
    return Response.json(documents[String(url).includes('twse.com') ? 'TWSE' : 'TPEx']);
  } };
}
async function earlyInput(t, mutate = () => {}) {
  const root = await temp(t); const input = coreFixture(date); const documents = docs(input); mutate(documents, input);
  const wire = transport(documents); const r = await ingestEarlyMarket({ tradeDate: date, calendar, judgment: input.judgment, root, fetchImpl: wire.fetch });
  return { root, input: { ...input, scope: 'critical-early', fullMarket: input.market, market: r.snapshot, releaseId: '20261012-1510-12345678' }, wire, endpoints: r.endpoints };
}
test('critical set follows adopted representative and peer, without a fixed peer code', () => {
  const input = coreFixture(date); const changed = structuredClone(input.judgment);
  const row = changed.directions.find(r => r.valuation.method === 'pb'); row.valuation.pb.peer.code = '9999';
  assert.ok(criticalCodes(input.judgment).includes('2882'));
  assert.ok(criticalCodes(changed).includes('9999')); assert.ok(!criticalCodes(changed).includes('2882'));
  row.valuation.pb = { mode: 'fixed', value: '1' }; assert.ok(!criticalCodes(changed).includes('9999'));
});
test('early uses exactly two official close requests, full key coverage and zero FinMind', async t => {
  const { input, wire, endpoints } = await earlyInput(t);
  assert.deepEqual(wire.calls, Object.values(officialCloseUrls(date))); assert.equal(wire.finmind, 0); assert.equal(endpoints.length, 2);
  const a = assemble(input); assert.deepEqual(a.assembled.coverage, { directions: 20, repriced: 20, notRepriced: [] });
  assert.equal(input.market.stocks.length, 21);
});
for (const [name, mutate, code] of [
  ['previous day', d => { d.TWSE.date = '20261007'; }, 'IMAP_EARLY_NOT_AVAILABLE_DATE'],
  ['wrong year', d => { d.TPEx.date = '20251008'; }, 'IMAP_EARLY_NOT_AVAILABLE_DATE'],
  ['empty', d => { d.TPEx.tables[0].data = []; }, 'IMAP_EARLY_NOT_AVAILABLE_EMPTY'],
  ['missing representative', (d, i) => { const r = i.market.stocks.find(r => r.code === i.judgment.directions[0].representative.code); d[r.market].tables[0].data = d[r.market].tables[0].data.filter(v => v[0] !== r.code); }, 'IMAP_EARLY_NOT_AVAILABLE_CRITICAL'],
  ['missing peer', d => { for (const doc of Object.values(d)) doc.tables[0].data = doc.tables[0].data.filter(v => v[0] !== '2882'); }, 'IMAP_EARLY_NOT_AVAILABLE_CRITICAL'],
  ['+10% without event', d => { d.TWSE.tables[0].data[0][4] = String(Number(d.TWSE.tables[0].data[0][2]) / 2); }, 'G-DATA-05'],
  ['-10% without event', d => { d.TWSE.tables[0].data[0][3] = '-'; d.TWSE.tables[0].data[0][4] = String(Number(d.TWSE.tables[0].data[0][2])); }, 'G-DATA-05']
]) test('early fails closed: ' + name, async t => { await assert.rejects(earlyInput(t, mutate), e => e.code === code); });
test('a FinMind call is blocked before transport; HTTP empty and network failure wait', async t => {
  const root = await temp(t); let wires = 0;
  await assert.rejects(earlyFetch(async () => { wires++; })( 'https://api.finmindtrade.com/api/v4/data'), /IMAP_EARLY_NETWORK_FORBIDDEN/); assert.equal(wires, 0);
  const input = { tradeDate: date, calendar, judgment: coreFixture(date).judgment, root };
  await assert.rejects(ingestEarlyMarket({ ...input, fetchImpl: async () => new Response('') }), /IMAP_EARLY_NOT_AVAILABLE_EMPTY/);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let attempts = 0;
  const rejected = assert.rejects(ingestEarlyMarket({ ...input, fetchImpl: async () => { attempts++; throw new Error('offline'); } }), /IMAP_EARLY_NOT_AVAILABLE_EMPTY/);
  for (const delay of [0, 1_000, 3_000]) {
    t.mock.timers.tick(delay);
    await new Promise(resolve => setImmediate(resolve));
  }
  await rejected;
  assert.equal(attempts, 3);
});
test('scope cannot bypass full gates, critical missing price and abnormal change still stop', async t => {
  const { input } = await earlyInput(t);
  assert.throws(() => assemble({ ...input, scope: 'full' }), /G-DATA-01/);
  for (const mutate of [i => { i.market.stocks[0].close = '0'; }, i => { i.market.stocks[0].dailyChangePct = NaN; }, i => { i.market.stocks[0].dailyChangePct = 11; }, i => { i.market.anchors.checked = []; }]) {
    const bad = structuredClone(input); mutate(bad); assert.throws(() => assemble(bad));
  }
});
test('unavailable engine/render gate preserves current, writes stopped critical status', async t => {
  const { root, input } = await earlyInput(t); const full = { ...coreFixture(date), releaseId: '20261012-0000-12345678' };
  await publish({ root, input: full, nextExpectedAt: deadline });
  const previous = await activeRelease(root);
  for (const mutate of [i => { i.rubric.effectiveTo = '2026-10-08'; }, i => { i.market.stocks[0].close = '0'; }, i => { i.judgment.directions[0].headlineTemplate = 'HOST_TOKEN'; i.judgmentBytes = canonicalJson(i.judgment); }]) {
    const broken = structuredClone(input); mutate(broken);
    await assert.rejects(publish({ root, input: broken, nextExpectedAt: deadline }));
    assert.equal(await activeRelease(root), previous); assert.equal((await readStatus(root)).status, 'stopped'); assert.equal((await readStatus(root)).scope, 'critical-early');
  }
});
test('full reconciliation checks all peer closes and direction scores; mismatch publishes and queues notification', async t => {
  const { root, input } = await earlyInput(t); const early = { releaseId: input.releaseId, market: input.market, packet: assemble(input).packet.packet };
  const full = { ...coreFixture(date), scope: 'full', releaseId: '20261012-1830-12345678' };
  const packet = assemble(full).packet.packet;
  const confirmed = reconcileEarly(early, full.market, packet);
  assert.equal(confirmed.state, 'earlyConfirmed');
  assert.ok([...confirmed.closes, ...confirmed.scores].every(row => row.dateLabel === weekdayLabel(date)));
  const different = structuredClone(early); different.market.stocks.find(r => r.code === '2882').close = '1';
  assert.equal(reconcileEarly(different, full.market, packet).state, 'earlyMismatch');
  different.market = early.market; different.packet.directions[0].scores.total++;
  const comparison = reconcileEarly(different, full.market, packet); assert.equal(comparison.state, 'earlyMismatch');
  const result = await publish({ root, input: { ...full, earlyComparison: comparison }, nextExpectedAt: deadline });
  assert.equal(await activeRelease(root), result.releaseId); const status = await readStatus(root);
  assert.equal(status.earlyMismatch, true); assert.equal(status.notificationPending, true);
  assert.equal(JSON.parse(await readFile(join(root, 'notifications/pending.json'))).reasonCode, 'earlyMismatch');
  const confirmedRoot = await temp(t);
  await publish({ root: confirmedRoot, input: { ...full, earlyComparison: confirmed }, nextExpectedAt: deadline });
  const confirmedStatus = await readStatus(confirmedRoot);
  assert.equal(confirmedStatus.earlyConfirmed, true); assert.equal(confirmedStatus.earlyMismatch, false); assert.equal(confirmedStatus.notificationPending, false);
});
test('Taipei auto mode, early retries, actual HHMM and next-day full ordering obey isNewer contract', () => {
  for (const hhmm of ['15:10', '15:40', '16:10', '16:40', '17:15']) assert.equal(runScope({ now: new Date(date + 'T' + hhmm + ':00+08:00'), tradeDate: date, calendar }), 'critical-early');
  assert.throws(() => runScope({ now: new Date(date + 'T15:00:00+08:00'), tradeDate: date, calendar }), /IMAP_EARLY_BEFORE_WINDOW/);
  for (const time of ['2026-10-12T18:30:00+08:00', '2026-10-09T15:10:00+08:00', '2026-10-17T10:00:00+08:00']) assert.equal(runScope({ now: new Date(time), tradeDate: date, calendar }), 'full');
  assert.equal(runScope({ now: new Date('2026-10-09T15:10:00+08:00'), tradeDate: '2026-10-08', calendar, scheduled: true }), 'skip');
  assert.equal(runScope({ now: new Date('2026-10-10T10:00:00+08:00'), tradeDate: '2026-10-08', calendar, scheduled: true }), 'full');
  const early = timedReleaseId(date, new Date(date + 'T15:10:00+08:00'), 'fixed');
  const full = timedReleaseId(date, new Date(date + 'T18:30:00+08:00'), 'fixed');
  const saturday = timedReleaseId(date, new Date('2026-10-17T10:00:00+08:00'), 'fixed');
  const isNewer = (a, b) => a.marketTradeDate > b.marketTradeDate || (a.marketTradeDate === b.marketTradeDate && a.releaseId.slice(0, 13) > b.releaseId.slice(0, 13));
  assert.ok(isNewer({ marketTradeDate: date, releaseId: full }, { marketTradeDate: date, releaseId: early }));
  assert.ok(isNewer({ marketTradeDate: date, releaseId: saturday }, { marketTradeDate: date, releaseId: full }));
  assert.equal(full.slice(9, 13), '1830');
});
test('previous full bytes retain their market date; v2 heat, KPI and query explicitly label it', async t => {
  const { input } = await earlyInput(t); const prior = coreFixture('2026-10-08').market;
  const files = publicFiles(assemble(input), input.market, { scope: 'critical-early', fullMarket: prior });
  assert.equal(JSON.parse(files['data/stocks.json']).tradeDate, '2026-10-08');
  assert.equal(JSON.parse(files['release.json']).scope, 'critical-early');
  const rubricBytes = await readFile(new URL('../research/rubric/2026-10-09-negval.json', import.meta.url), 'utf8');
  const rubric = JSON.parse(rubricBytes); const packet = assemble(input).packet.packet;
  packet.rubric = { version: rubric.version, sha256: sha256(rubricBytes) };
  const html = renderPageV2(packet, { rubric, rubricBytes, marketSummary: marketSummary(prior), scope: 'critical-early' });
  assert.equal(html.split('全市場資料截至 2026-10-08(Thu)').length - 1, 3);
  assert.ok(html.includes('2026-10-12(Mon)'));
  assert.throws(() => renderPageV2(packet, { rubric, rubricBytes, marketSummary: marketSummary(prior) }), /G-REND-01/);
});

async function runtimeFixture(t, mutate = () => {}) {
  const root = await temp(t); const base = new URL('../', import.meta.url);
  const repo = new URL('../../../../', import.meta.url).pathname;
  const judgmentBytes = await readFile(new URL('research/judgment/2026-10-09-c.json', base), 'utf8');
  const rubricBytes = await readFile(new URL('research/rubric/2026-10-09-negval.json', base), 'utf8');
  const prior = { ...coreFixture('2026-10-08'), root: repo, judgment: JSON.parse(judgmentBytes), judgmentBytes,
    rubric: JSON.parse(rubricBytes), rubricBytes, runDate: '2026-10-09', releaseId: '20261008-1830-12345678', scope: 'full' };
  const assembled = assemble(prior);
  await mkdir(join(root, 'calculations', prior.releaseId), { recursive: true });
  await writeFile(join(root, 'calculations', prior.releaseId, 'inputs.json'), canonicalJson({ ...prior, baseline: null, assembled: assembled.assembled }));
  await publish({ root, input: prior, nextExpectedAt: deadline });
  const documents = docs(coreFixture(date)); mutate(documents);
  const calls = []; let finmind = 0;
  const fetchImpl = async (url, options) => {
    calls.push(url); assert.equal(options.headers.Authorization, undefined);
    if (url.includes('finmind')) { finmind++; throw new Error('FORBIDDEN'); }
    if (url.includes('t187ap06')) {
      const codes = url.includes('tpex.org') ? ['9999'] : url.endsWith('_ci') ? prior.judgment.directions.filter(r => r.representative.code !== '2883').map(r => r.representative.code)
        : url.endsWith('_fh') ? ['2883'] : ['9999'];
      return Response.json(codes.map(code => ({ '公司代號': code, '年度': '115', '季別': '2', '出表日期': '1151012' })));
    }
    return Response.json(documents[url.includes('twse.com') ? 'TWSE' : 'TPEx']);
  };
  return { root, prior, calls, get finmind() { return finmind; }, options: { root, runDate: date, evaluationDate: date,
    now: new Date(date + 'T15:10:00+08:00'), judgmentBundleId: '2026-10-09-c', fetchImpl } };
}
test('real runner path publishes early, saves peer and scope, and every same-day retry makes zero requests', async t => {
  const f = await runtimeFixture(t); const first = await runLive(f.options);
  assert.equal(first.status, 'LOCAL_PUBLISHED', canonicalJson(first)); assert.equal(first.scope, 'critical-early'); assert.equal(first.finmindCalls, 0); assert.equal(f.finmind, 0);
  assert.equal(f.calls.filter(url => url.includes('MI_INDEX') || url.includes('dailyQuotes')).length, 2);
  assert.equal(f.calls.length, 5); assert.equal((await readStatus(f.root)).scope, 'critical-early');
  const saved = await findEarlyRelease(f.root, date); assert.equal(saved.market.stocks.length, 21); assert.equal(saved.packet.coverage.notRepriced.length, 0);
  const count = f.calls.length;
  for (const time of ['15:40', '16:10', '16:40']) {
    const result = await runLive({ ...f.options, now: new Date(date + 'T' + time + ':00+08:00') });
    assert.equal(result.status, 'EARLY_ALREADY_PUBLISHED'); assert.equal(result.releaseId, first.releaseId); assert.equal(f.calls.length, count);
  }
});
for (const [name, mutate, reason] of [
  ['previous-date', d => { d.TWSE.date = '20261008'; }, 'IMAP_EARLY_NOT_AVAILABLE_DATE'],
  ['empty-response', d => { d.TPEx.tables[0].data = []; }, 'IMAP_EARLY_NOT_AVAILABLE_EMPTY'],
  ['missing-representative', d => { d.TWSE.tables[0].data.shift(); }, 'IMAP_EARLY_NOT_AVAILABLE_CRITICAL']
]) test('runner waiting receipt preserves current and never treats ' + name + ' as holiday', async t => {
  const f = await runtimeFixture(t, mutate); const result = await runLive(f.options);
  assert.equal(result.status, 'STOP'); assert.equal(result.reasonCode, reason); assert.equal(result.finmindCalls, 0); assert.equal(f.finmind, 0);
  assert.equal(await activeRelease(f.root), f.prior.releaseId);
  const status = await readStatus(f.root); assert.equal(status.waitingReason, reason); assert.equal(status.scope, 'critical-early'); assert.equal(status.status, 'stopped');
});
test('runner refuses early when fresh official filings cannot be checked; no partial publication', async t => {
  const f = await runtimeFixture(t); const fetchImpl = async (url, opts) => url.includes('t187ap06') ? Response.json([]) : f.options.fetchImpl(url, opts);
  const result = await runLive({ ...f.options, fetchImpl }); assert.equal(result.status, 'STOP'); assert.equal(result.reasonCode, 'G-DATA-03');
  assert.equal(await activeRelease(f.root), f.prior.releaseId); assert.equal(result.finmindCalls, 0);
});
test('scheduled holiday early triggers skip without credentials, HTTP or public status mutation', async t => {
  const root = await temp(t); const result = await runLive({ root, scheduled: true, runDate: '2026-10-09',
    now: new Date('2026-10-09T15:10:00+08:00'), judgmentBundleId: '2026-10-09-c', fetchImpl: async () => assert.fail('holiday early must not fetch') });
  assert.equal(result.status, 'NO_EARLY_SESSION'); assert.equal(result.finmindCalls, 0); assert.equal(await readStatus(root), null);
});
test('early success never postpones a missed full-market deadline', async t => {
  const f = await runtimeFixture(t); const { writeRunStatus } = await import('./publish.mjs'); const { watchdog } = await import('./watchdog.mjs');
  // Thursday's full release never landed; Monday's early page must not hide that.
  await writeRunStatus(f.root, { status: 'stopped', reasonCode: 'IMAP_RUNTIME_ERROR', nextExpectedAt: '2026-10-08T19:30:00+08:00' });
  const result = await runLive(f.options); assert.equal(result.status, 'LOCAL_PUBLISHED'); assert.equal(result.scope, 'critical-early');
  const status = await readStatus(f.root); assert.equal(status.status, 'normal'); assert.equal(status.nextExpectedAt, '2026-10-08T19:30:00+08:00');
  assert.equal((await watchdog({ root: f.root, now: new Date(date + 'T15:35:00+08:00') })).status, 'stale');
});

// Native TPEx 2026-10-28(Wed): 3491 close=1340, delta=+65, reference=1275.
for (const [raw, expected] of [['+65.00', 65 / 1275 * 100], ['65.00', 65 / 1275 * 100], ['-65.00', -65 / 1405 * 100], ['+0.00', 0]]) {
  test(`TPEx early accepts a single official decimal sign: ${raw}`, () => {
    const doc = { date: '20261028', tables: [{ fields: ['代號', '名稱', '收盤', '漲跌'], data: [['3491', '昇達科', '1340.00', raw]] }] };
    assert.equal(parseEarlyRows(doc, 'TPEx', '2026-10-28')[0].dailyChangePct, expected);
  });
}
for (const raw of ['++65.00', '+-65.00', '+', '+Infinity', '+NaN', '+1e2', '除息', '--', '', '+1,23.00', '+1340.00']) {
  test(`TPEx early keeps malformed/nonpositive reference fail-closed: ${raw}`, () => {
    const doc = { date: '20261028', tables: [{ fields: ['代號', '名稱', '收盤', '漲跌'], data: [['3491', '昇達科', '1340.00', raw]] }] };
    assert.equal(parseEarlyRows(doc, 'TPEx', '2026-10-28')[0].dailyChangePct, null);
  });
}
