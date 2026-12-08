import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runLive } from './run-live.mjs';
import { GateError, canonicalJson } from '../lib/core-data.mjs';
import { stopDetail, redactStopMessage, STOP_MESSAGE_LIMIT } from './stop-detail.mjs';
import { stopReceiptFixture } from '../test/stop-receipt-fixtures.mjs';
import { officialCloseUrls } from './early-market.mjs';
import { FILINGS_SOURCES } from './filings.mjs';
import { activeRelease, readStatus, publish } from './publish.mjs';
import { validateRun, createLocalReader, readAttemptLifecycle } from '../../../../scripts/imap/production-monitor.mjs';

async function temp(t) {
  const root = await mkdtemp(join(tmpdir(), 'imap-stop-detail-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // No un-injected network request is permitted, including on unexpected paths.
  t.mock.method(globalThis, 'fetch', async () => assert.fail('external transport forbidden'));
  return root;
}
async function receipts(root, report) {
  const latest = JSON.parse(await readFile(join(root, 'runs/latest.json')));
  const finish = JSON.parse(await readFile(join(root, 'runs/attempts', report.attemptId + '-finish.json')));
  assert.equal(finish.schema, 'imap.attempt/v1');
  assert.deepEqual(latest, report); assert.deepEqual(finish.report, latest);
  assert.equal(validateRun(latest), latest);
  const lifecycle = await readAttemptLifecycle(createLocalReader({ root }));
  assert.deepEqual(lifecycle.unfinished, []);
  const legacy = { ...latest }; delete legacy.stopDetail;
  assert.equal(validateRun(legacy), legacy);
  return latest;
}

test('calendar STOP persists the same diagnostic in latest and finish before HTTP', async t => {
  const root = await temp(t);
  const report = await runLive({ root, runDate: '2026-10-09', evaluationDate: '2026-10-09',
    preview: true, fetchImpl: async () => assert.fail('fixture must not use HTTP') });
  assert.equal(report.status, 'STOP');
  assert.equal(report.reasonCode, 'G-CAL-01');
  assert.equal(report.stopDetail?.gate, 'G-CAL-01');
  assert.equal(report.stopDetail.subcase, 'evaluation date unavailable');
  assert.equal(report.stopDetail.step, 'S1');
  assert.deepEqual(report.stopDetail.affectedStockCodes, []);
  assert.equal(report.stopDetail.code, 'CAL_TRADE_DATE');
  await receipts(root, report);
  t.diagnostic(canonicalJson(report.stopDetail));
});

for (const [name, mutate, gate, group, subcase] of [
  ['C01 duplicate official quote', f => {
    const doc = f.documents.get(officialCloseUrls('2026-10-12').TWSE);
    doc.tables[0].data.push([...doc.tables[0].data[0]]);
    return [doc.tables[0].data[0][0]];
  }, 'IMAP_EARLY_NOT_AVAILABLE_EMPTY', 'C01', 'duplicate official code'],
  ['C06 missing baseline critical stock', async f => {
    const code = f.judgment.directions[0].representative.code;
    f.market.stocks = f.market.stocks.filter(row => row.code !== code);
    const { universeHash } = await import('./market-ingest.mjs');
    f.market.universe.sha256 = universeHash(f.market.stocks); f.market.universe.n--;
    f.market.universe.listed = f.market.stocks.filter(r => r.market === 'TWSE').length;
    f.market.universe.otc = f.market.stocks.filter(r => r.market === 'TPEx').length;
    await writeFile(f.baselinePath, canonicalJson({ market: f.market })); return [code];
  }, 'G-DATA-03', 'C06', 'missing representative/peer'],
  ['C11 missing representative filing', f => {
    const code = f.judgment.directions[0].representative.code;
    f.documents.set(FILINGS_SOURCES[0].url, f.documents.get(FILINGS_SOURCES[0].url).filter(row => row.公司代號 !== code));
    return [code];
  }, 'G-DATA-03', 'C11', 'filing missing/ambiguous representative'],
  ['early official source empty', f => {
    f.documents.get(officialCloseUrls('2026-10-12').TPEx).tables[0].data = [];
    return [];
  }, 'IMAP_EARLY_NOT_AVAILABLE_EMPTY', 'CAL_MARKET_ROWS', 'official market empty/partial'],
  ['early unknown change sign', f => {
    const row = f.documents.get(officialCloseUrls('2026-10-12').TWSE).tables[0].data[0];
    row[3] = '<p>?</p>'; return [row[0]];
  }, 'G-DATA-05', 'D05_SIGN_UNKNOWN', 'official change sign unknown'],
]) test('runner receipts retain ' + name, async t => {
  const root = await temp(t); const f = await stopReceiptFixture(root); const stocks = await mutate(f);
  const report = await runLive(f.options);
  assert.equal(report.status, 'STOP', canonicalJson(report));
  assert.equal(report.reasonCode, gate); assert.equal(report.finmindCalls, 0);
  assert.equal(report.stopDetail.gate, gate); assert.equal(report.stopDetail.code, group);
  assert.equal(report.stopDetail.subcase, subcase); assert.equal(report.stopDetail.step, 'S4');
  assert.deepEqual(report.stopDetail.affectedStockCodes, stocks);
  assert.equal(report.stopDetail.affectedStockCount, stocks?.length ?? null);
  assert.equal(await activeRelease(root), f.releaseId);
  // Preview leaves the public status contract untouched.
  assert.equal(await readStatus(root), null);
  await receipts(root, report);
  t.diagnostic(canonicalJson(report.stopDetail));
});

test('publication wrapper preserves the exact consumer gate without reaching a browser', async t => {
  const root = await temp(t); const f = await stopReceiptFixture(root);
  const missing = f.judgment.directions[0].representative.code;
  let caught;
  try { await publish({ root, preview: true, nextExpectedAt: '2026-10-13T19:30:00+08:00', input: {
    scope: 'critical-early', baseline: { assembled: {} }, fullMarket: f.market, evaluationDate: '2026-10-12',
    calendar: (await import('./calendar.mjs')).defaultCalendar(),
    judgment: { directions: [{ representative: { code: '8999' }, valuation: {} }] }
  } }); } catch (error) { caught = error; }
  assert.equal(caught?.code, 'G-DATA-03'); assert.equal(caught.message, 'G-DATA-03: publication stopped');
  const detail = stopDetail(caught, { step: 'S6' });
  assert.equal(detail.code, 'C06'); assert.equal(detail.subcase, 'missing representative/peer');
  assert.deepEqual(detail.affectedStockCodes, ['8999']); assert.equal(detail.step, 'S6');
  assert.ok(!detail.affectedStockCodes.includes(missing));
});

test('diagnostic collection failure cannot replace a gate or change a passing gate', async () => {
  const { requireGate } = await import('../lib/core-data.mjs');
  let calls = 0; const diagnostics = () => { calls++; throw new Error('synthetic diagnostic error'); };
  requireGate(true, 'G-DATA-03', 'duplicate official code', diagnostics);
  assert.equal(calls, 0);
  assert.throws(() => requireGate(false, 'G-DATA-03', 'duplicate official code', diagnostics), { code: 'G-DATA-03', message: 'G-DATA-03: duplicate official code' });
  assert.equal(calls, 1);
});

test('mask URL queries, bearer credentials, env values and local credential paths before limits', () => {
  const secret = 'synthetic-secret-canary';
  const input = `Bearer ${secret} FINMIND_TOKEN=${secret} https://example.invalid/?api%5fkey=${secret} /etc/private.env ${secret}`;
  const masked = redactStopMessage(input, [secret]);
  assert.ok(!masked.includes(secret)); assert.ok(!masked.includes('/etc/')); assert.ok(!masked.includes('https://'));
  assert.ok(masked.includes('[REDACTED]')); assert.ok(masked.includes('[PATH]'));
  for (const value of [`Bearer ${secret}`, `FINMIND_TOKEN=${secret}`, `"token":"${secret}"`,
    `https://user:${secret}@example.invalid/?api%5fkey=${secret}`, '/home/synthetic/.config/private-credential.json']) {
    const withoutCanaries = redactStopMessage(value);
    assert.ok(!withoutCanaries.includes(secret)); assert.ok(!withoutCanaries.includes('/home/'));
  }
  for (const error of [new Error(secret), new GateError('G-DATA-03', input), new GateError('G-CAL-01', 'unknown ' + secret)]) {
    const detail = stopDetail(error, { step: 'S3', canaries: [secret] });
    assert.equal(detail.message, null); assert.equal(detail.subcase, null);
    assert.equal(detail.missingReason.message, 'UNRECOGNIZED_FREE_FORM_TEXT_OMITTED');
    assert.ok(!JSON.stringify(detail).includes(secret));
  }
  const known = stopDetail(new GateError('G-DATA-03', 'duplicate official code'), { step: 'S3' });
  assert.equal(known.message, 'G-DATA-03: duplicate official code'); assert.ok(known.message.length <= STOP_MESSAGE_LIMIT);
});

test('stock identities are bounded, deduplicated, counted and invalid values omitted', () => {
  const codes = Array.from({ length: 55 }, (_, i) => String(1000 + i));
  const detail = stopDetail(new GateError('G-DATA-03', 'duplicate official code', { affectedStockCodes: [...codes, codes[0]] }), { step: 'S3' });
  assert.equal(detail.affectedStockCodes.length, 50); assert.equal(detail.affectedStockCount, 55); assert.equal(detail.affectedStockCodesTruncated, true);
  for (const affectedStockCodes of [undefined, ['bad-secret'], ['2330', 2330]]) {
    const invalid = stopDetail(new GateError('G-DATA-03', 'duplicate official code', { affectedStockCodes }));
    assert.equal(invalid.affectedStockCodes, null); assert.equal(invalid.affectedStockCount, null);
    assert.ok(invalid.missingReason.affectedStockCodes); assert.ok(invalid.missingReason.step);
  }
});
