import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coreFixture } from '../test/core-fixtures.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { defaultCalendar } from './calendar.mjs';
import { ingestEarlyMarket } from './early-market.mjs';
import { assemble } from './assemble.mjs';
import { publish } from './publish.mjs';

const date = '2026-10-12'; // 2026-10-12(Mon), synthetic/frozen fixture date.
const deadline = '2026-10-12T19:30:00+08:00';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'imap-publish-calendar-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const base = coreFixture(date); const calendar = defaultCalendar();
  const historical = structuredClone(calendar); delete historical.extraClosures;
  const fullMarket = structuredClone(base.market);
  fullMarket.calendarSha256 = sha256(canonicalJson(historical));
  const oldBytes = canonicalJson(fullMarket);
  const documents = Object.fromEntries(['TWSE', 'TPEx'].map(market => [market, {
    date: date.replaceAll('-', ''), stat: 'OK', tables: [{
      fields: market === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
      data: base.market.stocks.filter(row => row.market === market).map(row => market === 'TWSE'
        ? [row.code, row.name, row.close, '+', '0'] : [row.code, row.name, row.close, '0'])
    }]
  }]));
  let officialRequests = 0; let finmindRequests = 0;
  const { snapshot } = await ingestEarlyMarket({ tradeDate: date, calendar, judgment: base.judgment, root, fetchImpl: async url => {
    if (String(url).includes('finmind')) { finmindRequests++; throw new Error('FINMIND_FORBIDDEN'); }
    officialRequests++; return Response.json(documents[String(url).includes('twse.com') ? 'TWSE' : 'TPEx']);
  } });
  const priorInput = { ...base, calendar: historical, market: fullMarket, scope: 'full', releaseId: '20261012-1830-87654321' };
  const baseline = { ...priorInput, assembled: assemble(priorInput).assembled };
  const input = { ...base, calendar, scope: 'critical-early', fullMarket, market: snapshot, baseline, releaseId: '20261012-1510-12345678' };
  return { root, input, oldBytes, counts: () => ({ officialRequests, finmindRequests }) };
}

async function stopped(root, input, code) {
  await assert.rejects(publish({ root, input, nextExpectedAt: deadline }), error => error.code === code && error.message === `${code}: publication stopped`);
}

test('real publish accepts an old-full historical calendar and reaches a deliberate post-validation sentinel', async t => {
  const f = await fixture(t); const sentinel = structuredClone(f.input);
  sentinel.market.stocks[0].close = '0';
  await stopped(f.root, sentinel, 'G-DATA-02');
  assert.deepEqual(f.counts(), { officialRequests: 2, finmindRequests: 0 });
  assert.equal(canonicalJson(f.input.fullMarket), f.oldBytes);
  await assert.rejects(stat(join(f.root, 'staging')), { code: 'ENOENT' });
});

test('publish preserves current-release calendar hash enforcement for full and early snapshots', async t => {
  const full = await fixture(t); const badFull = coreFixture(date);
  badFull.market.calendarSha256 = '0'.repeat(64);
  await stopped(full.root, badFull, 'G-CAL-01');

  const early = await fixture(t); early.input.market.calendarSha256 = '0'.repeat(64);
  await stopped(early.root, early.input, 'G-CAL-01');
});

test('publish rejects mismatched old-full hashes and a closure that is not strictly future', async t => {
  const mismatch = await fixture(t); mismatch.input.fullMarket.calendarSha256 = '0'.repeat(64);
  await stopped(mismatch.root, mismatch.input, 'G-CAL-01');

  const closure = await fixture(t); closure.input.fullMarket.tradeDate = '2026-10-23'; // 2026-10-23(Fri).
  closure.input.evaluationDate = '2026-10-23';
  await stopped(closure.root, closure.input, 'G-CAL-01');
});

test('old-full bytes and baseline, filings, and approval gates remain enforced', async t => {
  const cases = [
    input => { input.baseline = null; },
    input => { input.filings.status = 'partial'; },
    input => { input.judgmentBytes = '{}'; }
  ];
  for (const mutate of cases) {
    const f = await fixture(t); mutate(f.input);
    await assert.rejects(publish({ root: f.root, input: f.input, nextExpectedAt: deadline }));
    assert.equal(canonicalJson(f.input.fullMarket), f.oldBytes);
  }
});
