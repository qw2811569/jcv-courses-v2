// TEST/SYNTHETIC: invented quotes and transport failures, never live market evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GateError, sha256 } from '../lib/core-data.mjs';
import { defaultCalendar, expectedTradeDate, isTradeDate, snapshotCalendar } from './calendar.mjs';
import { criticalCodes } from './critical-codes.mjs';
import { ingestEarlyMarket, officialCloseUrls, parseEarlyRows } from './early-market.mjs';
import { admitOfficialMarket } from './market-ingest.mjs';
import { ingestFilings } from './filings.mjs';
import { stopDetail } from './stop-detail.mjs';
import { stopDetailLabel } from '../../../../scripts/imap/monitor-health.mjs';

const tradeDate = '2026-11-18';
const judgment = JSON.parse(readFileSync(new URL('../research/judgment/2026-10-09-c.json', import.meta.url)));
const codes = criticalCodes(judgment);
const calendar = defaultCalendar();
const urls = officialCloseUrls(tradeDate);
function documents() {
  return Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, {
    provenance: 'TEST/SYNTHETIC', stat: 'OK', date: '20261118', tables: [{
      fields: market === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
      data: codes.filter(code => (code === '3491' ? 'TPEx' : 'TWSE') === market)
        .map(code => market === 'TWSE' ? [code, 'TEST stock', '100.00', '<p> </p>', '0.00'] : [code, 'TEST stock', '100.00', '0.00']),
    }],
  }]));
}
async function temp(t) {
  const root = await mkdtemp(join(tmpdir(), 'TEST-SYNTHETIC-jc83-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.mock.method(globalThis, 'fetch', () => assert.fail('external HTTP forbidden'));
  return root;
}
async function early(t, docs) {
  const root = await temp(t);
  return ingestEarlyMarket({ tradeDate, calendar, judgment, root, fetchImpl: async url => {
    assert.ok(Object.values(urls).includes(url), 'only injected official quote URLs');
    return Response.json(docs[url === urls.TWSE ? 'TWSE' : 'TPEx']);
  } });
}

for (const [market, sign, change, subcase, diagnosticCode] of [
  ['TWSE', '<p>X</p>', '--', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TWSE', '', '1.00', 'official change sign missing', 'D05_SIGN_MISSING'],
  ['TWSE', '+', '--', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TWSE', '＋', '1.00', 'official change sign unknown', 'D05_SIGN_UNKNOWN'],
  ['TWSE', '+', '-1.00', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TWSE', '-', '1,,000', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TPEx', null, '除息 ', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TPEx', null, '除權 ', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TPEx', null, '--', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TPEx', null, '', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TPEx', null, '－1.00', 'official change invalid', 'D05_CHANGE_INVALID'],
  ['TPEx', null, '<p>+1.00</p>', 'official change invalid', 'D05_CHANGE_INVALID'],
]) test(`TEST/SYNTHETIC ${market} ${sign ?? ''}/${change}: STOP keeps the exact check and quote summary`, async t => {
  const docs = documents(); const row = docs[market].tables[0].data[0];
  if (market === 'TWSE') { row[3] = sign; row[4] = change; } else row[3] = change;
  await assert.rejects(early(t, docs), error => {
    assert.equal(error.code, 'G-DATA-05');
    const detail = stopDetail(error, { step: 'S4' });
    assert.equal(detail.code, diagnosticCode); assert.equal(detail.subcase, subcase);
    assert.deepEqual(detail.affectedStockCodes, [row[0]]);
    assert.equal(detail.rawSummary.market, market); assert.equal(detail.rawSummary.tradeDate, tradeDate);
    assert.match(detail.rawSummary.rawSha256, /^[a-f0-9]{64}$/);
    assert.equal(detail.rawSummary.fields.change.sha256, sha256(change));
    assert.equal(detail.rawSummary.fields.change.length, change.length);
    const label = stopDetailLabel(detail);
    assert.ok(label.includes(diagnosticCode)); assert.ok(label.includes(row[0])); assert.ok(label.includes(subcase));
    t.diagnostic(JSON.stringify(detail));
    return true;
  });
});

test('TEST/SYNTHETIC HTML +/- and signed TPEx decimals retain existing exact row shape and arithmetic', async t => {
  const docs = documents();
  const twse = docs.TWSE.tables[0].data[0]; twse[3] = '<p style= color:green>-</p>'; twse[4] = '1.00';
  const tpex = docs.TPEx.tables[0].data[0]; tpex[3] = ' +1.00 ';
  const { snapshot } = await early(t, docs);
  assert.equal(snapshot.stocks.find(row => row.code === twse[0]).dailyChangePct, -100 / 101);
  assert.equal(snapshot.stocks.find(row => row.code === tpex[0]).dailyChangePct, 100 / 99);
  assert.deepEqual(Object.keys(snapshot.stocks[0]).sort(), ['close', 'code', 'dailyChangePct', 'date', 'dateLabel', 'market', 'name']);
  assert.equal(snapshot.stocks.length, 21);
});

test('TEST/SYNTHETIC out-of-limit quote still needs official proof and identifies the stock', async t => {
  const docs = documents(); const row = docs.TWSE.tables[0].data[0]; row[3] = '+'; row[4] = '50.00';
  await assert.rejects(early(t, docs), error => {
    const detail = stopDetail(error, { step: 'S4' });
    assert.equal(detail.gate, 'G-DATA-05'); assert.equal(detail.code, 'D05_PRICE_EXCEPTION_MISSING');
    assert.deepEqual(detail.affectedStockCodes, [row[0]]); assert.equal(detail.rawSummary.fields.change.value, '50.00');
    return true;
  });
});

for (const [name, transport, subcase, code] of [
  ['network unavailable', async () => { throw Error('TEST/SYNTHETIC offline'); }, 'endpoint unavailable; market status unknown', 'SOURCE_ENDPOINT_UNAVAILABLE'],
  ['empty', async () => new Response(''), 'endpoint error/empty; market status unknown', 'CAL_ENDPOINT_EMPTY_OR_ERROR'],
  ['HTTP error', async () => new Response('TEST/SYNTHETIC error', { status: 503 }), 'endpoint error/empty; market status unknown', 'CAL_ENDPOINT_EMPTY_OR_ERROR'],
  ['not JSON', async () => new Response('<html>TEST/SYNTHETIC unavailable</html>'), 'endpoint non-JSON; market status unknown', 'CAL_ENDPOINT_NON_JSON'],
  ['unreadable body', async () => ({ ok: true, arrayBuffer: async () => { throw Error('TEST/SYNTHETIC body'); } }), 'response body unavailable', 'SOURCE_RESPONSE_BODY_UNAVAILABLE'],
  ['status unknown', async () => Response.json({ ...documents().TWSE, stat: 'TEST/SYNTHETIC unknown' }), 'official market unknown', 'CAL_MARKET_STATUS'],
  ['rows empty', async () => Response.json({ ...documents().TWSE, tables: [] }), 'official market empty/partial', 'CAL_MARKET_ROWS'],
]) test(`TEST/SYNTHETIC full S3 ${name}: Wednesday still STOP with a safe reason`, async t => {
  const root = await temp(t); const calls = [];
  assert.equal(isTradeDate(tradeDate, calendar), true);
  await assert.rejects(admitOfficialMarket({ tradeDate, calendar, root, representativeCodes: codes,
    fetchImpl: async url => { calls.push(url); return transport(url); } }), error => {
    assert.equal(error.code, 'G-CAL-01');
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(detail.code, code); assert.equal(detail.subcase, subcase);
    assert.deepEqual(detail.affectedStockCodes, []);
    assert.equal(detail.message, 'G-CAL-01: ' + subcase);
    assert.ok(stopDetailLabel(detail).includes(code));
    t.diagnostic(JSON.stringify(detail)); return true;
  });
  const attempts = ['SOURCE_ENDPOINT_UNAVAILABLE', 'SOURCE_RESPONSE_BODY_UNAVAILABLE'].includes(code) ? 3 : 1;
  assert.deepEqual(calls, Array(attempts).fill(urls.TWSE));
});

test('TEST/SYNTHETIC full S3 empty profile is a market-wide failure, not a missing stock list', async t => {
  const root = await temp(t); const calls = [];
  await assert.rejects(admitOfficialMarket({ tradeDate, calendar, root, representativeCodes: codes,
    fetchImpl: async url => { calls.push(url); return Response.json(url === urls.TWSE ? documents().TWSE : []); } }), error => {
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(detail.code, 'CAL_UNIVERSE_MISSING'); assert.deepEqual(detail.affectedStockCodes, []); return true;
  });
  assert.equal(calls.length, 2);
});

test('TEST/SYNTHETIC 11/18 calendar passes; explicit unknown status remains unknown without a source request', () => {
  assert.equal(expectedTradeDate('2026-11-18T18:30:00+08:00', calendar), tradeDate);
  assert.equal(expectedTradeDate('2026-11-18T18:30:00+08:00', calendar, { marketStatus: 'unknown' }), 'unknown');
});

test('TEST/SYNTHETIC S3 filing transport also stays STOP before parsing any filing', async t => {
  const root = await temp(t);
  await assert.rejects(ingestFilings({ judgment, observedOn: tradeDate, root,
    fetchImpl: async () => { throw Error('TEST/SYNTHETIC offline filing'); } }), error => {
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(detail.gate, 'G-CAL-01'); assert.equal(detail.code, 'SOURCE_ENDPOINT_UNAVAILABLE'); return true;
  });
});

test('TEST/SYNTHETIC historical lineage calendar hash cannot be guessed from a Wednesday date', () => {
  assert.throws(() => snapshotCalendar({ tradeDate, calendarSha256: '0'.repeat(64) }, calendar), error => {
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(detail.code, 'CAL_CALENDAR_BINDING'); assert.equal(detail.subcase, 'historical calendar hash mismatch'); return true;
  });
});

test('TEST/SYNTHETIC invalid noncritical change does not stop a complete critical set', async t => {
  const docs = documents(); docs.TWSE.tables[0].data.push(['9999', 'TEST noncritical', '100', 'X', '--']);
  const { snapshot } = await early(t, docs);
  assert.equal(snapshot.stocks.length, 21); assert.ok(!snapshot.stocks.some(row => row.code === '9999'));
  assert.equal(parseEarlyRows(docs.TWSE, 'TWSE', tradeDate).find(row => row.code === '9999').dailyChangePct, null);
});

test('TEST/SYNTHETIC raw diagnostics never project free-form secrets, URLs, or unreviewed keys', async t => {
  const canary = 'TEST-synthetic-private-canary'; const docs = documents();
  const row = docs.TWSE.tables[0].data[0]; row[3] = `https://example.invalid/${canary}`;
  await assert.rejects(early(t, docs), error => {
    const detail = stopDetail(error, { step: 'S4' });
    assert.equal(detail.rawSummary.fields.sign.value, null);
    assert.equal(detail.rawSummary.fields.sign.sha256, sha256(row[3]));
    assert.ok(!JSON.stringify(detail).includes(canary)); assert.ok(!JSON.stringify(detail).includes('https://'));
    return true;
  });
  assert.equal(stopDetail(new GateError('G-DATA-05', canary)).message, null);
});

for (const change of ['0.00', '1.00', '-1.00']) test(`TEST/SYNTHETIC 2344 official sign X with ${change} is accepted with persisted provenance`, async t => {
  const docs = documents(); const row = docs.TWSE.tables[0].data.find(row => row[0] === '2344');
  for (const other of docs.TWSE.tables[0].data) {
    other[3] = Number(other[0]) % 2 ? '<p style= color:red>+</p>' : '<p style= color:green>-</p>'; other[4] = '1.00';
  }
  const tpex = docs.TPEx.tables[0].data[0]; tpex[2] = '1300.00'; tpex[3] = '+65.00';
  row[3] = '<p>X</p>'; row[4] = change;
  const { snapshot } = await early(t, docs);
  assert.equal(snapshot.stocks.find(row => row.code === '2344').dailyChangePct, Number(change) * 100 / (100 - Number(change)));
  assert.deepEqual(snapshot.source.limitations, ['official sign X: 2344']);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)).source.limitations, snapshot.source.limitations);
  assert.match(snapshot.source.rawSha256['official-TWSE'], /^[a-f0-9]{64}$/);
  assert.equal(snapshot.stocks.find(row => row.code === '3491').dailyChangePct, 6500 / 1235);
});
for (const change of ['--', 'TEST/SYNTHETIC unknown', '']) test(`TEST/SYNTHETIC 2344 X with unparseable ${change} remains STOP with quote evidence`, async t => {
  const docs = documents(); const row = docs.TWSE.tables[0].data.find(row => row[0] === '2344');
  row[3] = '<p>X</p>'; row[4] = change;
  await assert.rejects(early(t, docs), error => {
    const detail = stopDetail(error, { step: 'S4' });
    assert.equal(detail.code, 'D05_CHANGE_INVALID'); assert.deepEqual(detail.affectedStockCodes, ['2344']);
    assert.equal(detail.rawSummary.fields.sign.value, '<p>X</p>');
    assert.equal(detail.rawSummary.fields.change.sha256, sha256(change)); return true;
  });
});
