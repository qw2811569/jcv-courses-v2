// TEST/SYNTHETIC replay only. Reuse existing fixtures; no live entry or writer.
import { readdir, readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { coreFixture } from '../../industry-map/test/core-fixtures.mjs';
import { carryRenderFixture } from '../../industry-map/test/filing-carry-render-fixtures.mjs';
import { assemble, tryAssemble } from '../../industry-map/pipeline/assemble.mjs';
import { ingestEarlyMarket } from '../../industry-map/pipeline/early-market.mjs';
import { publicFiles } from '../../industry-map/pipeline/publish.mjs';
import { canonicalJson, sha256 } from '../../industry-map/lib/core-data.mjs';
import { makeRule } from '../../industry-map/ledger/rules.mjs';
import { checkApproval } from '../../industry-map/pipeline/approval-gate.mjs';
import { filingPolicyBindings } from '../../industry-map/pipeline/filing-carry-policy.mjs';

export async function legacyOutputs(t) {
  const full = { ...coreFixture(), releaseId: '20261012-2000-12345678' };
  const result = assemble(full);
  const prior = { ...full, assembled: result.assembled };
  const current = coreFixture('2026-10-13');
  const root = await mkdtemp(join(tmpdir(), 'jc66-TEST-early-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const documents = Object.fromEntries(['TWSE', 'TPEx'].map(m => [m, {
    date: '20261013', stat: 'OK', tables: [{
      fields: m === 'TWSE' ? ['證券代號', '證券名稱', '收盤價', '漲跌(+/-)', '漲跌價差'] : ['代號', '名稱', '收盤', '漲跌'],
      data: current.market.stocks.filter(r => r.market === m).map(r => m === 'TWSE' ? [r.code, r.name, r.close, '+', '0'] : [r.code, r.name, r.close, '0']),
    }],
  }]));
  const earlyMarket = await ingestEarlyMarket({ tradeDate: current.market.tradeDate, calendar: current.calendar,
    judgment: current.judgment, root, fetchImpl: async url => {
      if (!['www.twse.com.tw', 'www.tpex.org.tw'].includes(new URL(url).hostname)) throw Error('TEST unexpected transport');
      return Response.json(documents[String(url).includes('twse.com') ? 'TWSE' : 'TPEx']);
    } });
  const early = { ...current, scope: 'critical-early', market: earlyMarket.snapshot, fullMarket: full.market,
    marketBaseline: full.market, baseline: prior, releaseId: '20261013-1510-12345678' };
  const collect = (input, output = assemble(input)) => ({ assembled: output.bytes, packet: output.packet.bytes,
    files: Object.fromEntries(Object.entries(publicFiles(output, input.market, input)).map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')])) });
  const carry = await carryRenderFixture(t); // Existing TEST assumed signed carry, never owner evidence.
  const carryResult = { assembled: carry.after, bytes: canonicalJson(carry.after), packet: carry.packet };
  const broken = { ...coreFixture(), filings: { ...full.filings, stocks: [] } };
  const stop = tryAssemble(broken);
  const closure = {};
  const base = new URL('../../industry-map/', import.meta.url);
  async function walk(url, prefix = '') {
    for (const entry of await readdir(url, { withFileTypes: true })) {
      if (['archive', 'test'].includes(entry.name)) continue;
      const path = prefix + entry.name;
      if (entry.isDirectory()) await walk(new URL(entry.name + '/', url), path + '/');
      else if ((entry.name.endsWith('.mjs') && !entry.name.endsWith('.test.mjs')) || /\.(json|jsonl|css|js|cjs|txt|woff2)$/.test(entry.name)) closure[path] = sha256(await readFile(new URL(entry.name, url)));
    }
  }
  await walk(base);
  const evidence = checkApproval({ bundle: full.judgment, bundleBytes: full.judgmentBytes, rubricBytes: full.rubricBytes, root: full.root, evaluationDate: full.evaluationDate, runDate: full.runDate });
  return { provenance: 'TEST/SYNTHETIC; existing carry assumption is not owner approval',
    full: collect(full, result), early: collect(early),
    carry: collect({ ...carry.options, market: carry.f.baseline }, carryResult),
    stop: { status: stop.status, reasonCode: stop.reasonCode, assembled: null, packet: null, render: null },
    fingerprints: { approvalSha256: sha256(canonicalJson(evidence.approval)), bundleSha256: evidence.bundleSha256,
      rules: Object.fromEntries(['A', 'F', 'G'].map(f => [f, makeRule(f, {}).sha256])), carry: filingPolicyBindings(), closure } };
}
