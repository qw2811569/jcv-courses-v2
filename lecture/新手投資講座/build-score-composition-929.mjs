#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(ROOT, '分享教材/market-observer-929.html');
const OUTPUT = path.join(ROOT, '分享教材/score-composition-929.html');
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');

function fail(message) {
  throw new Error(message);
}

function readRows() {
  const source = fs.readFileSync(SOURCE, 'utf8');
  const dom = new JSDOM(source);
  const document = dom.window.document;
  const section = document.querySelector('#score-overview');
  const table = section?.querySelector('table.score-table');
  if (!section || !table) fail('找不到 market-observer-929.html 的 #score-overview 評分表');

  const headers = [...table.tHead.rows[0].cells].map(cell => cell.textContent.trim());
  const indexes = Object.fromEntries(headers.map((header, index) => [header, index]));
  for (const header of ['排名／方向', '代表股', '總分', '轉', '缺', '漲', '財', '估值', '催化']) {
    if (indexes[header] === undefined) fail(`評分表缺少欄位：${header}`);
  }

  if (!section.textContent.includes('20／16／14／10') || !section.textContent.includes('2026-09-18(Fri)')) {
    fail('評分權重或估值價格基準與預期不符，請先核對來源頁版本');
  }

  const rows = [...table.tBodies[0].rows].map((tr, index) => {
    const cells = [...tr.cells].map(cell => cell.textContent.replace(/\s+/g, ' ').trim());
    const score = label => Number(cells[indexes[label]]);
    const stockMatch = cells[indexes['代表股']].match(/^(\d{4})\s+(.+)$/);
    const totalMatch = cells[indexes['總分']].match(/^(\d+)\s*\/\s*100$/);
    if (!stockMatch || !totalMatch) fail(`第 ${index + 1} 列的代表股或總分格式無法辨識`);
    const factors = ['轉', '缺', '漲', '財'].map(score);
    const factorTotal = factors.reduce((sum, value) => sum + value, 0);
    const valuation = score('估值');
    const catalyst = score('催化');
    const total = Number(totalMatch[1]);
    if (factorTotal > 60 || valuation > 20 || catalyst > 20 || factorTotal + valuation + catalyst !== total) {
      fail(`第 ${index + 1} 列分數不符合 60＋20＋20 架構：${cells[indexes['代表股']]}`);
    }
    return {
      direction: cells[indexes['排名／方向']],
      code: stockMatch[1],
      name: stockMatch[2],
      factors,
      factorTotal,
      valuation,
      catalyst,
      total,
    };
  });
  dom.window.close();
  if (rows.length !== 20) fail(`預期 20 個方向，來源實際有 ${rows.length} 列`);
  const directionNames = rows.map(row => row.direction.replace(/^.*?#\d+\s+/, ''));
  if (new Set(directionNames).size !== rows.length || new Set(rows.map(row => row.code)).size !== rows.length) {
    fail('20 個方向出現重複名稱或代表股');
  }
  for (const [index, row] of rows.entries()) {
    if (index > 0 && row.total > rows[index - 1].total) fail(`第 ${index + 1} 列分數高於上一列，排序錯誤`);
    const actualRank = Number(row.direction.match(/#(\d+)/)?.[1]);
    const expectedRank = rows.findIndex(previous => previous.total === row.total) + 1;
    if (actualRank !== expectedRank) fail(`第 ${index + 1} 列名次應為 #${expectedRank}：${row.direction}`);
  }
  return { rows, source };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function rowHtml(row, index) {
  const isKey = ['6213', '1303'].includes(row.code);
  const factorsPercent = row.factorTotal;
  const valuationPercent = row.valuation;
  const catalystPercent = row.catalyst;
  const factorDetails = ['轉', '缺', '漲', '財'].map((label, i) => `${label}${row.factors[i]}`).join('、');
  const aria = `${row.direction}，${row.code} ${row.name}；${factorDetails}，四因子合計 ${row.factorTotal}／60；估值 ${row.valuation}／20；Q4 催化 ${row.catalyst}／20；總分 ${row.total}／100`;
  return `<li class="score-row${isKey ? ' score-row--focus' : ''}" style="--row-delay:${Math.min(index * 28, 532)}ms" aria-label="${escapeHtml(aria)}">
    <div class="score-row__identity"><span class="score-row__direction">${escapeHtml(row.direction)}</span><strong>${row.code} ${escapeHtml(row.name)}</strong></div>
    <div class="score-row__bar" role="img" aria-label="${escapeHtml(aria)}">
      <span class="segment segment--factors" style="--segment:${factorsPercent}%"></span>
      <span class="segment segment--valuation" style="--segment:${valuationPercent}%"></span>
      <span class="segment segment--catalyst" style="--segment:${catalystPercent}%"></span>
    </div>
    <div class="score-row__parts"><span>${row.factorTotal}</span><span>${row.valuation}</span><span>${row.catalyst}</span></div>
    <strong class="score-row__total">${row.total}</strong>
  </li>`;
}

function buildHtml(rows) {
  const linmao = rows.find(row => row.code === '6213');
  const nanya = rows.find(row => row.code === '1303');
  const yageo = rows.find(row => row.code === '2327');
  if (!linmao || !nanya || !yageo ||
      linmao.total !== 59 || nanya.total !== 59 || yageo.total !== 17 ||
      [linmao, nanya, yageo].some(row => row.factors[2] !== 7)) {
    fail('9/29 漲因子重審後，聯茂／南亞／國巨的分數或比較條件已變，請重新核對頁面文案');
  }
  const verdictText = new JSDOM(fs.readFileSync(SOURCE, 'utf8')).window.document
    .querySelector('#selection-verdict')?.textContent.replace(/\s+/g, ' ') ?? '';
  const linmaoSpace = verdictText.match(/6213\s*聯茂.{0,80}?([+＋]\d+(?:\.\d+)?%)/)?.[1];
  const nanyaSpace = verdictText.match(/1303\s*南亞.{0,80}?([+＋]\d+(?:\.\d+)?%)/)?.[1];
  if (!linmaoSpace || !nanyaSpace || !verdictText.includes('估值空間不足10%')) {
    fail('找不到聯茂／南亞的估值空間或 10% 優先席門檻');
  }

  const rowsHtml = rows.map(rowHtml).join('\n');
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="9/18 價格快照、9/27 轉因子與 9/29 漲因子覆核：比較 20 個研究方向的四因子、估值、Q4 催化分數構成。">
<title>20 個方向，分數差在哪裡？｜9/29 課後研究室</title>
<style>
:root{--paper:#fffefa;--bg:#f5f3eb;--ink:#283d39;--muted:#63716a;--line:#d5dbd0;--tint:#edf1e8;--wine:#804f43;--brick:#a64e30;--soft-brick:#dfb19e;--olive:#9b9b78}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Noto Sans TC","PingFang TC",sans-serif;line-height:1.55}
main{width:min(1180px,calc(100% - 36px));margin:0 auto;padding:34px 0 46px}.eyebrow{color:var(--muted);font-size:13px;letter-spacing:.06em;margin:0 0 8px}.hero{border-bottom:1px solid var(--line);padding-bottom:24px}.hero h1{font-size:clamp(30px,4vw,48px);letter-spacing:-.035em;line-height:1.16;margin:0 0 12px}.hero p{max-width:800px;margin:0;color:var(--muted);font-size:16px}.date-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:15px}.date-pills span{padding:5px 10px;background:var(--tint);border:1px solid var(--line);border-radius:999px;font-size:12px;color:var(--ink)}
.comparison{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:24px 0}.comparison article{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:17px 19px;min-width:0}.comparison article:first-child{border-top:3px solid var(--wine)}.comparison article:last-child{border-top:3px solid var(--olive)}.comparison h2{font-size:19px;margin:0 0 8px}.equation{font-size:15px;margin:0 0 5px;font-variant-numeric:tabular-nums}.equation strong{font-size:19px}.comparison p:last-child{font-size:13px;color:var(--muted);margin:0}
.chart-shell{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:21px 22px 16px;box-shadow:0 5px 16px #283d3908}.chart-heading{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;margin-bottom:12px}.chart-heading h2{font-size:23px;margin:0}.chart-heading p{font-size:13px;color:var(--muted);margin:0}.legend{display:flex;flex-wrap:wrap;gap:14px 20px;margin:12px 0 15px;font-size:13px}.legend span{display:inline-flex;align-items:center;gap:7px}.swatch{width:12px;height:12px;border-radius:2px;display:inline-block}.swatch--factors{background:var(--wine)}.swatch--valuation{background:var(--olive)}.swatch--catalyst{background:var(--soft-brick);border:1px solid #ba866f}
.axis,.score-row{display:grid;grid-template-columns:minmax(190px,240px) minmax(230px,1fr) 126px 48px;gap:12px;align-items:center}.axis{font-size:11px;color:var(--muted);margin:0 0 4px}.axis__scale{display:flex;justify-content:space-between;padding:0 1px}.axis__parts{display:grid;grid-template-columns:repeat(3,1fr);text-align:center}.axis__parts span{white-space:nowrap}.score-rows{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}.score-row{min-height:30px;border-bottom:1px solid #e4e5dd;padding:3px 0;animation:row-in .42s both;animation-delay:var(--row-delay)}.score-row--focus{background:linear-gradient(90deg,#f8f1ed 0,#f8f1ed 100%);border-left:3px solid var(--wine);padding-left:7px}.score-row__identity{display:flex;align-items:baseline;gap:7px;min-width:0}.score-row__direction{color:var(--muted);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.score-row__identity strong{font-size:12px;white-space:nowrap}.score-row__bar{height:12px;display:flex;background:#f0eee6;border:1px solid #d8d7cd;overflow:hidden;position:relative}.segment{width:var(--segment);transform:scaleX(0);animation:segment-in .72s cubic-bezier(.2,.75,.18,1) both;animation-delay:calc(var(--row-delay) + 110ms)}.segment--factors{background:var(--wine);transform-origin:left}.segment--valuation{background:var(--olive);transform-origin:left}.segment--catalyst{background:var(--soft-brick);transform-origin:left}.score-row__parts{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;font-size:12px;font-variant-numeric:tabular-nums}.score-row__parts span+span{border-left:1px solid var(--line)}.score-row__total{text-align:right;font-size:15px;font-variant-numeric:tabular-nums}.score-row--focus .score-row__total{color:var(--wine);font-size:17px}.axis__total{text-align:right}.footnote{font-size:12px;color:var(--muted);margin:12px 0 0}.source{margin-top:18px;padding-top:12px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:14px;align-items:center;font-size:13px;color:var(--muted)}a{color:var(--wine);text-underline-offset:3px}.source a{font-weight:650}
@keyframes row-in{from{opacity:.35}to{opacity:1}}@keyframes segment-in{to{transform:scaleX(1)}}
@media(max-width:820px){main{width:min(100% - 24px,660px);padding-top:24px}.comparison{grid-template-columns:1fr}.chart-shell{padding:16px 13px}.chart-heading{display:block}.chart-heading p{margin-top:4px}.axis{display:grid;grid-template-columns:1fr;margin-bottom:0}.axis>span:first-child,.axis__parts,.axis__total{display:none}.axis__scale{margin:0 58px 5px 0;font-size:10px}.score-row{grid-template-columns:minmax(0,1fr) 48px;gap:5px 10px;padding:8px 0}.score-row__identity{grid-column:1}.score-row__total{grid-column:2;grid-row:1}.score-row__bar{grid-column:1/-1;grid-row:2}.score-row__parts{grid-column:1/-1;grid-row:3;display:flex;justify-content:flex-start;gap:12px;text-align:left;font-size:11px;color:var(--muted)}.score-row__parts span+span{border:0}.score-row__parts span:nth-child(1)::before{content:"四因子 ";}.score-row__parts span:nth-child(2)::before{content:"估值 ";}.score-row__parts span:nth-child(3)::before{content:"Q4 ";}.source{align-items:flex-start;flex-direction:column}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important}.segment{transform:none}}
@media print{body{background:#fff;color:#111}main{width:100%;padding:0}.hero,.comparison,.chart-shell{break-inside:avoid}.comparison article,.chart-shell{box-shadow:none;background:#fff}.score-row,.segment{animation:none!important;transform:none!important}.score-row{min-height:25px}.segment--factors{background:#777}.segment--valuation{background:#bbb}.segment--catalyst{background:#eee;border-left:1px solid #777}.source a{color:#111}}
</style>
</head>
<body><main>
<header class="hero">
  <p class="eyebrow">9/29 臺北場・課後研究室・20 個方向評分拆解</p>
  <h1>同樣 59 分，估值空間拉開研究席位</h1>
  <p>把總分拆成「四因子、估值、Q4 催化」三段。先看生意變化，再看價格空間；分數排的是研究順序，不是預測報酬。</p>
  <div class="date-pills"><span>估值價格：2026-09-18(Fri)</span><span>轉因子重審：2026-09-27(Sun)</span><span>漲因子重審：2026-09-29(Tue)</span><span>本頁為歷史研究快照</span></div>
</header>
<section class="comparison" aria-label="聯茂與南亞同分比較">
  <article><h2>6213 聯茂・CCL</h2><p class="equation">${linmao.factorTotal}/60 ＋ ${linmao.valuation}/20 ＋ ${linmao.catalyst}/20 ＝ <strong>${linmao.total}/100</strong></p><p>估值空間 ${escapeHtml(linmaoSpace)}（研究模型）；超過 10% 空間門檻，列優先研究席。</p></article>
  <article><h2>1303 南亞・塑化／電子材料</h2><p class="equation">${nanya.factorTotal}/60 ＋ ${nanya.valuation}/20 ＋ ${nanya.catalyst}/20 ＝ <strong>${nanya.total}/100</strong></p><p>估值空間 ${escapeHtml(nanyaSpace)}；低於 10% 門檻，列條件追蹤。</p></article>
</section>
<section class="chart-shell" aria-labelledby="chart-title">
  <div class="chart-heading"><h2 id="chart-title">20 個方向，分數由哪幾段組成？</h2><p>分數點數・滿分 100・依觀察器排序</p></div>
  <div class="legend" aria-label="分數圖例"><span><i class="swatch swatch--factors"></i>轉＋缺＋漲＋財，合計 60 分</span><span><i class="swatch swatch--valuation"></i>估值，20 分</span><span><i class="swatch swatch--catalyst"></i>Q4 催化，20 分</span></div>
  <div class="axis" aria-hidden="true"><span>研究方向／代表股</span><span class="axis__scale"><i>0</i><i>20</i><i>40</i><i>60</i><i>80</i><i>100</i></span><span class="axis__parts"><span>因子</span><span>估值</span><span>Q4</span></span><strong class="axis__total">總分</strong></div>
  <ol class="score-rows">${rowsHtml}</ol>
  <p class="footnote">分數構成依序為四因子合計／60、估值／20、Q4 催化／20；每列右側顯示三段分數，末欄為總分。聯茂、南亞、國巨的「漲」依現有證據列 7／14；同規格成交價變化與原料成本轉嫁尚未拆清。降分是證據等級調整，不代表三家公司沒有調價；細項與待驗缺口見來源頁。</p>
</section>
<footer class="source"><span>來源：全市場觀察器「20 個方向，先看分數與缺口」；價格以 2026-09-18(Fri) 收盤為估值基準。</span><a href="market-observer-929.html#score-overview">查看完整評分、因子缺口與來源 ↗</a></footer>
</main></body></html>`;
}

const { rows } = readRows();
const output = buildHtml(rows);
if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUTPUT) || fs.readFileSync(OUTPUT, 'utf8') !== output) {
    console.error('score-composition-929.html 與來源評分表不同步；執行 node build-score-composition-929.mjs 更新。');
    process.exit(1);
  }
  console.log(`PASS: ${rows.length} rows match source table; output is deterministic.`);
} else {
  fs.writeFileSync(OUTPUT, output);
  console.log(`Wrote ${path.relative(ROOT, OUTPUT)} from ${path.relative(ROOT, SOURCE)} (${rows.length} rows).`);
}
