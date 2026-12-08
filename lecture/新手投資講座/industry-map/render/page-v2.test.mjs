import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPageV2 } from './page-v2.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { scanPageV2Bytes, PAGE_V2_FILES } from './output-gates-v2.mjs';
const repo = new URL('../../../../', import.meta.url);
const packet = JSON.parse(readFileSync(new URL('migration/industry-map/rubric-v2-native-readback-final.json', repo))).packet;
const rubricBytes = readFileSync(new URL('../research/rubric/2026-10-09-negval.json', import.meta.url));
const options = { rubricBytes, rubric: JSON.parse(rubricBytes), marketSummary: { tradeDate: packet.marketTradeDate, valid: 1, population: 1, heat: { windows: [5, 20, 60], rows: [] }, heatNote: '' } };
test('native packet binds all rows and supports deterministic chart injection', () => {
  const calls = {}; const chartRenderers = Object.fromEntries(['thresholdLine', 'scoreValueScatter', 'topTickRows', 'scoreWaterfall', 'industryDotHeat'].map(key => [key, input => { calls[key] = input; return '<svg viewBox="0 0 400 320"><title>已注入</title></svg>'; }]));
  const html = renderPageV2(packet, { ...options, chartRenderers });
  assert.equal(html, renderPageV2(packet, { ...options, chartRenderers }));
  assert.equal(calls.thresholdLine.thresholds.length, 8); assert.equal(calls.thresholdLine.name, '緯創');
  assert.equal(calls.scoreValueScatter.points.length, 20); assert.equal(calls.topTickRows.rows[1].valuationScore, -12);
  assert.deepEqual(calls.scoreWaterfall.breakdown, packet.directions[0].scores.breakdown);
  for (const row of packet.directions) {
    assert.ok(html.includes(row.representative.code)); assert.ok(html.includes(row.headline));
    assert.ok(html.includes(`id="detail-${row.directionId}"`));
  }
  assert.ok(html.includes('class="negative">-22.50%')); assert.ok(html.includes('未採用'));
  assert.ok(html.includes('2026-10-08(Thu)')); assert.ok(html.includes('2026-10-09(Fri)'));
  assert.ok(html.includes('6be166798e40')); assert.ok(!html.includes('[object Object]'));
});
test('one/zero/multiple priority use market trade date and unspaced stock names', () => {
  const html = renderPageV2(packet, options);
  assert.match(html, /<h1>10\/8 收盤：<br><span class="hero-outcome">只有<span class="stock-name">緯創<\/span>同時過三關<\/span><\/h1>/);
  assert.match(html, /<h2>一眼看懂<\/h2>/);
  assert.match(html, /<h2>今日席位<\/h2><p class="intro">10\/8 收盤後的席位與資料狀態。<\/p>/);
  assert.ok(html.includes('緯創的分數怎麼來'));
  for (const row of packet.directions) assert.ok(!html.includes(row.representative.name + ' 的'));
  assert.ok(!html.includes('圖表待整合'));
  assert.equal((html.match(/<svg /g) ?? []).length, 6);
  const none = structuredClone(packet); for (const row of none.directions) row.seat = 'none';
  assert.match(renderPageV2(none, options), /<h1>10\/8 收盤：<br><span class="hero-outcome">沒有方向同時過三關<\/span><\/h1>/);
  const multi = structuredClone(packet); multi.directions[1].seat = 'priority';
  assert.match(renderPageV2(multi, options), /<h1>10\/8 收盤：<br><span class="hero-outcome">2 個方向同時過三關<\/span><\/h1>/);
  const noValue = structuredClone(none); noValue.directions[0].valuation = structuredClone(packet.directions.find(r => r.valuation.method === 'none').valuation);
  assert.match(renderPageV2(noValue, options), /未採用估值，無門檻價/);
});
test('private source canary is excluded and public text is escaped', () => {
  const data = structuredClone(packet); data.directions[0].sources.push({ scope: '轉', internalRef: 'research/secret', label: 'IMAP_PAGE_V2_PRIVATE_CANARY' });
  data.directions[0].headline = '含 <&>" 測試';
  assert.throws(() => renderPageV2(data, options), /packet schema invalid/);
  const assembled = { schema: 'imap.assembled/v1', marketTradeDate: data.marketTradeDate, evaluationDate: data.evaluationDate, judgment: data.judgment, rubric: data.rubric, baseline: data.baselineRef, coverage: data.coverage, directions: data.directions };
  const html = renderPageV2(assembled, { ...options, releaseId: data.releaseId });
  assert.ok(!html.includes('IMAP_PAGE_V2_PRIVATE_CANARY')); assert.ok(html.includes('含 &lt;&amp;&gt;&quot; 測試'));
  assert.throws(() => renderPageV2(packet, { ...options, rubric: { ...options.rubric, interpretation: 'changed' } }), /rubric identity mismatch/);
});
test('served bytes reject private canaries, unsafe sources/assets and oversize payloads', () => {
  const dir = new URL('migration/industry-map/page-v2-preview/', repo);
  const files = Object.fromEntries(PAGE_V2_FILES.map(name => [name, readFileSync(new URL(name, dir))]));
  assert.ok(scanPageV2Bytes(files).includes('G-REND-02'));
  for (const name of ['index.html', 'packet.json', 'release.json', 'status.json', 'assets/fonts/OFL.txt']) {
    assert.throws(() => scanPageV2Bytes({ ...files, [name]: Buffer.concat([Buffer.from(files[name]), Buffer.from('IMAP_PAGE_V2_PRIVATE_CANARY')]) }, { canaries: ['IMAP_PAGE_V2_PRIVATE_CANARY'] }), /G-REND-02/);
  }
  assert.throws(() => scanPageV2Bytes({ ...files, 'index.html': String(files['index.html']).replace('</head>', '<script src="https://example.com/a.js"></script></head>') }), /G-REND-03/);
  assert.throws(() => scanPageV2Bytes({ ...files, 'index.html': String(files['index.html']) + 'x'.repeat(400000) }), /G-REND-04/);
  const unsafe = structuredClone(packet); unsafe.directions[0].sources[0].url = 'https://example.com/?api_key=blocked';
  assert.throws(() => scanPageV2Bytes({ ...files, 'packet.json': canonicalJson(unsafe) }), /G-REND-03/);
  assert.throws(() => scanPageV2Bytes({ ...files, 'unexpected.json': '{}' }), /G-PROV-01/);
});
test('heat separates exchanges and checks benchmark dates instead of merging sector codes', async () => {
  const { marketSummary } = await import('./market-summary.mjs');
  const window = totalReturnPct => ({ start: '2026-09-08', end: '2026-10-08', totalReturnPct });
  const market = { tradeDate: '2026-10-08', universe: { n: 2 }, benchmarks: Object.fromEntries(['TWSE', 'TPEx'].map((name, i) => [name, Object.fromEntries([5, 20, 60].map(w => [w, window(i ? 5 : 3)]))])), stocks: ['TWSE', 'TPEx'].map(name => ({ market: name, industry: '01', close: '10', windows: Object.fromEntries([5, 20, 60].map(w => [w, window(10)])) })) };
  const summary = marketSummary(market);
  assert.equal(summary.heat.rows.length, 2); assert.deepEqual(summary.heat.rows.map(r => r.cells[20]), [7, 5]);
  market.stocks[0].windows[20].end = '2025-10-08'; assert.throws(() => marketSummary(market), /session mismatch/);
});

test('official industry names stay market-specific and unknown codes have a visible fallback', async () => {
  const { industryLabel, industryNames } = await import('./industry-names.mjs');
  assert.equal(industryLabel('TWSE', '24'), '半導體業 · 上市');
  assert.equal(industryLabel('TPEx', '24'), '半導體業 · 上櫃');
  assert.equal(industryLabel('TWSE', '17'), '金融保險業 · 上市');
  assert.equal(industryLabel('TPEx', '17'), '金融業 · 上櫃');
  assert.equal(industryLabel('TWSE', 1), '水泥工業 · 上市');
  assert.equal(industryLabel('TPEx', '99'), '其他（代碼 99） · 上櫃');
  for (const market of ['TWSE', 'TPEx']) {
    assert.match(industryNames.sources[market].url, /^https:\/\//);
    assert.equal(Object.keys(industryNames.markets[market]).length, industryNames.sources[market].entries);
  }
});
