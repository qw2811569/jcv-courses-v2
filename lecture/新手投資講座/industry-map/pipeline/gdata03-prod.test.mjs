import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256, canonicalJson } from '../lib/core-data.mjs';
import { nativeFixture, materializeNative, nativeOfficialFetch } from '../test/gdata03-native-fixtures.mjs';
import { admitOfficialMarket, validateMarket } from './market-ingest.mjs';
import { admissionLineage } from './market-lineage.mjs';
import { filingsFromResponses } from './filings.mjs';
import { expiredPaths } from './assemble.mjs';
import { stopDetail } from './stop-detail.mjs';

const originalFetch = globalThis.fetch; let unexpectedNetwork = 0;
test.before(() => { globalThis.fetch = async () => { unexpectedNetwork++; throw Error('native fixture forbids network'); }; });
test.after(() => { globalThis.fetch = originalFetch; assert.equal(unexpectedNetwork, 0); });
let loaded;
const fixture = () => loaded ??= nativeFixture();
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'imap-jc51-native-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const f = await fixture(); return { root, f, ...await materializeNative(f, root) };
}
const gate03 = error => error?.name === 'GateError' && error.code === 'G-DATA-03';
const select = x => admissionLineage({ baseline: x.baseline, lineage: x.lineage, tradeDate: '2026-10-30',
  root: x.root, calendar: x.f.options.calendar });

test('JC-51 native same-day lineage: identical original inputs reject before selection and admit after selection', async t => {
  const x = await setup(t); const before = canonicalJson(x.baseline); const requests = [];
  const options = { ...x.f.options, baseline: x.baseline, root: x.root, fetchImpl: nativeOfficialFetch(x.f, requests) };
  await assert.rejects(admitOfficialMarket({ ...options, baselineLineage: x.lineage }), error => {
    const detail = stopDetail(error, { step: 'S3' });
    assert.equal(detail.code, 'C09'); assert.equal(detail.subcase, 'market baseline lineage invalid'); return true;
  });
  const selected = select(x);
  const admitted = await admitOfficialMarket({ ...options, baselineLineage: selected });
  assert.equal(selected.marketBaseline.tradeDate, '2026-10-27');
  assert.equal(canonicalJson(x.baseline), before, 'current native business baseline is not rewritten');
  assert.equal(admitted.baselineLineageBinding.marketBaselineSha256, sha256(canonicalJson(selected.marketBaseline)));
  assert.ok(admitted.resolvedEvents.some(event => event.code === '6825' && event.kind === 'price-exception'), 'same-day IPO exception retained');
  assert.deepEqual(admitted.resolvedEvents.filter(event => ['listing','delisting','market-transfer'].includes(event.kind)), [], 'no invented same-day migration');
  assert.equal(requests.length, 8, 'four original URLs in each pre/post admission');

  // Derived retry state, not a historical production snapshot: retain native
  // prices/windows, and use only the new producer's authenticated selection.
  const retry = structuredClone(x.baseline);
  const identities = retry.stocks.map(({ code, name, officialName, market, industryCode, industry }) =>
    ({ code, name, officialName, market, industryCode, industry }));
  assert.equal(sha256(canonicalJson(identities)), sha256(canonicalJson([...admitted.profiles].sort((a, b) => a.code.localeCompare(b.code)))));
  retry.officialContext = admitted.validationContext;
  retry.source.officialAdmission = admitted.validationContext.contextRef;
  Object.assign(retry.source.rawSha256, admitted.rawSha256);
  retry.events = admitted.resolvedEvents;
  for (const kind of ['added', 'removed', 'suspended']) retry.universe[kind] = [];
  assert.equal(validateMarket(retry, { ...x.f.options, expectedTradeDate: '2026-10-30',
    baseline: x.baseline, evidenceRoot: x.root }).status, 'PASS', 'saved consumer still takes the immediate baseline');
  const next = select({ ...x, baseline: retry, lineage: { marketBaseline: x.baseline, evidenceRoot: x.root } });
  assert.equal(canonicalJson(next.marketBaseline), canonicalJson(selected.marketBaseline), 'third and later retries reopen the same older session');
  const repeated = await admitOfficialMarket({ ...options, baseline: retry, baselineLineage: next });
  assert.ok(repeated.resolvedEvents.some(event => event.code === '6825' && event.kind === 'price-exception'));
  assert.equal(requests.length, 12);
});

test('JC-51 native lineage keeps earlier-session caller unchanged', async () => {
  const f = await fixture(); const expected = { marketBaseline: f.records.get('de5db4da31864aaa95addf75103bebdb8cf8888d0090dbd05a3a4c96b1a6f47e').admissionPreimage.baseline, evidenceRoot: '/unused-root' };
  assert.strictEqual(admissionLineage({ lineage: expected, tradeDate: '2026-10-30' }), expected);
});

for (const mode of ['wrong root', 'changed immediate baseline', 'future parent', 'missing admission', 'missing context', 'corrupt original raw']) {
  test('JC-51 native lineage rejects ' + mode, async t => {
    const x = await setup(t);
    if (mode === 'wrong root') x.lineage.evidenceRoot = join(x.root, 'different-root');
    if (mode === 'changed immediate baseline') x.lineage.marketBaseline.stocks[0].close = '999999';
    if (mode === 'future parent') x.lineage.marketBaseline.tradeDate = '2026-10-31';
    if (mode === 'missing admission') await writeFile(join(x.root, 'official-admissions', x.baseline.officialContext.contextRef + '.json'), '{}');
    if (mode === 'missing context') delete x.baseline.officialContext;
    if (mode === 'corrupt original raw') {
      const source = x.f.records.get(x.f.baseline.officialContext.contextRef).sources[0];
      await writeFile(join(x.root, 'raw', source.rawSha256 + '.json.gz'), 'broken local test copy');
    }
    assert.throws(() => select(x), gate03);
  });
}

test('JC-51 native November filings still STOP for AES-KY; October complete control passes', async () => {
  const f = await fixture(); const bytes = await readFile(new URL('../research/judgment/' + f.manifest.judgmentBundleId + '.json', import.meta.url));
  assert.equal(sha256(bytes), f.manifest.judgmentSha256); const judgment = JSON.parse(bytes);
  const accepted = filingsFromResponses({ responses: f.responses(f.manifest.acceptedFilings), judgment, observedOn: '2026-10-30' });
  assert.equal(accepted.snapshot.stocks.length, 20);
  const responses = f.responses(f.manifest.latestFilings);
  const absent = judgment.directions.filter(direction => !responses.some(response => response.data.some(row =>
    String(row['公司代號'] ?? row.SecuritiesCompanyCode) === direction.representative.code))).map(direction => direction.representative.code);
  assert.deepEqual(absent, ['6781', '2327', '2883']);
  assert.throws(() => filingsFromResponses({ responses, judgment, observedOn: '2026-11-14' }), error => {
    const detail = stopDetail(error, { step: 'S3' }); assert.equal(detail.code, 'C11');
    assert.equal(detail.subcase, 'filing missing/ambiguous representative'); assert.deepEqual(detail.affectedStockCodes, ['6781']); return true;
  });
});

test('JC-51 evidence expiry is separate from the November 13 data gate', async () => {
  for (const id of ['2026-10-08-legacy929','2026-10-09-a','2026-10-09-b','2026-10-09-c']) {
    const judgment = JSON.parse(await readFile(new URL('../research/judgment/' + id + '.json', import.meta.url)));
    const expired = date => judgment.directions.reduce((n, direction) => n + expiredPaths(direction, date).length, 0);
    assert.equal(expired('2026-11-13'), 0); assert.equal(expired('2026-11-14'), 0); assert.equal(expired('2026-11-16'), 100);
  }
});
