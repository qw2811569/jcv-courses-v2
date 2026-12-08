import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fetchJson, verifyRawReceipt } from './raw-store.mjs';
import { findOfficialMigration, parseOfficialMigrations, TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, TPEX_DELISTING_URL, TWSE_PROFILE_URL } from './market-migrations.mjs';
import { marketRequestPlan } from './market-ingest.mjs';
import { defaultCalendar } from './calendar.mjs';
const response = body => new Response(JSON.stringify(body));
async function sandbox(run) { const root = await mkdtemp(join(tmpdir(), 'imap-s2-')); try { return await run(root); } finally { await rm(root, { recursive: true, force: true }); } }
test('S2 controlled CAS binds exact URL, index, hash, bytes and fetchedAt', () => sandbox(async root => {
  const receipt = await fetchJson(TWSE_NEW_LISTING_URL, { root, fetchImpl: async () => response({ stat: 'OK', fields: [], data: [] }) });
  assert.equal(await verifyRawReceipt({ root, ...receipt }), true);
  assert.equal(await verifyRawReceipt({ root, ...receipt, sourceBytes: receipt.sourceBytes + ' ' }), false);
  assert.equal(await verifyRawReceipt({ root, ...receipt, url: receipt.url + '&injected=1' }), false);
  assert.equal(await verifyRawReceipt({ root, ...receipt, fetchedAt: '2026-10-21T00:00:00.000Z' }), false);
}));
test('S2 parses supported official directions without guessing TPEx reason', () => {
  const sourceBytes = JSON.stringify({ stat: 'OK', fields: ['公司代號','公司簡稱','股票上市買賣日期','備註'], data: [['2000','轉市','115.10.21','櫃轉市'],['4000','IPO','115.10.21','']] });
  const rawSha256 = createHash('sha256').update(sourceBytes).digest('hex');
  assert.deepEqual(parseOfficialMigrations({ url: TWSE_NEW_LISTING_URL, sourceBytes, rawSha256, fetchedAt: '2026-10-22T00:00:00Z', provenance: 'controlled-cas/v1' }).map(x => x.kind), ['market-transfer','listing']);
  const tpex = JSON.stringify({ tables: [{ fields: ['股票代號','公司名稱','終止上櫃日期','終止上櫃原因'], data: [['3000','下市','2026/10/21','轉上市']] }] });
  const digest = createHash('sha256').update(tpex).digest('hex');
  assert.equal(parseOfficialMigrations({ url: `${TPEX_DELISTING_URL}?date=2026&response=json`, sourceBytes: tpex, rawSha256: digest, fetchedAt: '2026-10-22T00:00:00Z', provenance: 'controlled-cas/v1' })[0].kind, 'delisting');
});
test('S2 action URL closure is bounded and opt-in', () => {
  const base = marketRequestPlan('2026-10-22', defaultCalendar()).urls;
  const extended = marketRequestPlan('2026-10-22', defaultCalendar(), { includeOfficialActions: true }).urls;
  assert.equal(extended.length, base.length + 3); assert.equal(new Set(extended).size, extended.length);
});

const source = (url, body) => { const sourceBytes = JSON.stringify(body); return { url, sourceBytes, rawSha256: createHash('sha256').update(sourceBytes).digest('hex'), fetchedAt: '2026-10-13T08:00:00Z', provenance: 'controlled-cas/v1', contextSha256: 'a'.repeat(64) }; };
test('S2 transfer resolution checks corroborating profile effective date before kind selection', () => {
  const action = source(TWSE_NEW_LISTING_URL, { fields: ['公司代號','公司簡稱','股票上市買賣日期','備註'], data: [['2000','轉市','115.10.13','櫃轉市']] });
  const profile = source(TWSE_PROFILE_URL, [{ '公司代號': '2000', '公司簡稱': '轉市', '上市日期': '20261012' }]);
  assert.throws(() => findOfficialMigration({ code: '2000', kind: 'market-transfer', name: '轉市', fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: '2026-10-08', tradeDate: '2026-10-13' }, [action, profile]), /G-DATA-03/);
  profile.sourceBytes = JSON.stringify([{ '公司代號': '2000', '公司簡稱': '轉市', '上市日期': '20261013' }]); profile.rawSha256 = createHash('sha256').update(profile.sourceBytes).digest('hex');
  assert.equal(findOfficialMigration({ code: '2000', kind: 'market-transfer', name: '轉市', fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: '2026-10-08', tradeDate: '2026-10-13' }, [action, profile]).date, '2026-10-13');
});

test('S2 TPEx delisting matches trusted official full name rather than abbreviation', () => {
  const delisting = source(`${TPEX_DELISTING_URL}?date=2026&response=json`, { tables: [{ fields: ['股票代號','公司名稱','終止上櫃日期'], data: [['3000','測試股份有限公司','115.10.13']] }] });
  const receipt = findOfficialMigration({ code: '3000', kind: 'delisting', name: '測試', officialName: '測試股份有限公司', fromMarket: 'TPEx', baselineDate: '2026-10-08', tradeDate: '2026-10-13' }, [delisting]);
  assert.equal(receipt.record.name, '測試股份有限公司');
  assert.equal(findOfficialMigration({ code: '3000', kind: 'delisting', name: '測試', officialName: '別家股份有限公司', fromMarket: 'TPEx', baselineDate: '2026-10-08', tradeDate: '2026-10-13' }, [delisting]), null);
});

test('S2 TWSE delisting matches the official abbreviation rather than the profile full name', () => {
  const delisting = source(TWSE_DELISTING_URL, [{ Code: '3000', Company: '測試', DelistingDate: '115/10/13' }]);
  const receipt = findOfficialMigration({ code: '3000', kind: 'delisting', name: '測試', officialName: '測試股份有限公司', fromMarket: 'TWSE', baselineDate: '2026-10-08', tradeDate: '2026-10-13' }, [delisting]);
  assert.equal(receipt.record.name, '測試');
  assert.equal(findOfficialMigration({ code: '3000', kind: 'delisting', name: '別家', officialName: '測試股份有限公司', fromMarket: 'TWSE', baselineDate: '2026-10-08', tradeDate: '2026-10-13' }, [delisting]), null);
});
