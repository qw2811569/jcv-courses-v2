// Build a short on-stage route from the reviewed 70-slide reference deck.
// The source deck and its established page numbers stay untouched.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

const root = import.meta.dirname;
const source = path.join(root, '分享教材/classroom-929.html');
const target = path.join(root, '分享教材/classroom-929-route.html');
const mapping = path.join(root, '9月29日-現場簡報頁碼對照.md');

// Original one-based page numbers. Keep this list legible for live editing.
const order = [
  1, 2, 3, 'stages',
  25, 26, 31, 36, 44, 48,
  'heuristic', 9, 49, 50, 51, 52,
  53,
  4, 5, 7, 8, 14, 16, 17, 19, 22, 'competitors', 23, 24,
  54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 67, 68, 69, 70,
];

const dom = new JSDOM(fs.readFileSync(source, 'utf8'));
const {document} = dom.window;
const original = [...document.querySelectorAll('[data-slide]')];
assert.equal(original.length, 70, 'source deck changed: revisit route order');
// The short route compares a 12–15x range on page 12. Keep its later
// valuation walk-through and the example-only watch list in the same voice.
const watchExampleMeta = original[21].querySelector('.meta');
assert.equal(watchExampleMeta?.textContent, '9/29 臺北場 · 9/16 收盤估值示範（新版研究排序見第 24 頁）');
watchExampleMeta.textContent = '9/29 臺北場 · 估值算例，非研究順位；第 27–29 頁再比較熱門方向';
original[21].classList.add('route-watch');
const watchExampleHead = original[21].querySelector('.watch-table th:first-child');
assert.equal(watchExampleHead?.textContent, '示範個案');
watchExampleHead.textContent = '估值算例（非排名）';
const valuationResultLabel = original[53].querySelector('.vi-result p');
assert.equal(valuationResultLabel?.textContent, '這組假設的合理價格');
valuationResultLabel.textContent = '15 倍上緣情境價';
const valuationCompare = original[53].querySelector('.vi-result span');
assert.equal(valuationCompare?.textContent, '拿來跟現在股價比較');
valuationCompare.textContent = '對 9/24 收盤 184.5 元比較';
const valuationFoot = original[53].querySelector('.slide-copy > p:last-child');
assert.equal(valuationFoot?.textContent, '獲利預估或市場給的倍數改變，合理價格就跟著重算。');
valuationFoot.textContent = '獲利預估或市場給的倍數改變，模型價帶就跟著重算。';
const historical = JSON.parse(fs.readFileSync(path.join(root, 'stock-game-929/v2-mode/ohlc-2615-v2.json'), 'utf8'));
const scenario = JSON.parse(fs.readFileSync(path.join(root, 'stock-game-929/v2-mode/scenario-v2.json'), 'utf8'));
assert.equal(historical.ticker, scenario.ticker);
for (const round of scenario.rounds) {
  for (const row of Object.values(round.cards)) {
    const reference = historical.bars.find(bar => bar.date === row.reference.date);
    const execution = historical.bars.find(bar => bar.date === row.execution.date);
    assert.equal(reference?.close, row.reference.close);
    assert.equal(execution?.open, row.execution.open);
    assert.equal(execution?.close, row.execution.close);
  }
}
const main = original[0].parentElement;
const controls = main.querySelector('.slide-controls');
assert.ok(controls, 'slide controls missing');

// The on-stage QR is the learner handout, while the course hub remains the
// presenter's console. Keep this override in the route so the 70-page archive
// can retain its original source without leaking into the 9/29 handout flow.
const shareQr = fs.readFileSync(path.join(root, 'assets/after-class-929-qr.png')).toString('base64');
const closing = original[69];
assert.equal(closing.querySelector('h2')?.textContent, '課後，從這個入口接著看');
closing.querySelector('h2').textContent = '課後，只帶走兩份資料';
closing.querySelector('.slide-copy').innerHTML = `
  <div class="f929-close-grid">
    <article><b>全市場產業地圖</b><p>回看二十個方向、研究排序與下一步要驗證的事。</p><a href="market-observer-929.html" target="_blank" rel="noopener">打開產業地圖 ↗</a></article>
    <article><b>估值三把尺｜九堂互動課</b><p>把生意故事換成一段價格，再對照當天股價。</p><a href="valuation-ai-ccl.html#lesson-1" target="_blank" rel="noopener">從第一課開始 ↗</a></article>
  </div>
  <div class="f929-close-qr"><img src="data:image/png;base64,${shareQr}" width="150" height="150" alt="掃描開啟 9/29 學員課後分享頁"><div><b>掃碼帶走這兩份資料</b><p><a href="after-class-929.html" target="_blank" rel="noopener">34-80-207-76.sslip.io/invest-class/materials/after-class-929.html</a></p><p>簡報裡 9/16、9/18 的估值價格是歷史示範；重新判斷時，換成當日價格再算。</p></div></div>`;
const agenda = original[0];
const agendaRuler = [...agenda.querySelectorAll('*')].find(node => node.childElementCount === 0 && node.textContent === '三把尺推算空間，再交給分桌老師實作。');
assert.ok(agendaRuler, 'opening valuation promise changed');
agendaRuler.textContent = '本益比實算，另兩把尺先認識，再交給分桌老師實作。';
const handoff = original[68];
assert.equal(handoff.querySelector('h2')?.textContent, '三把尺講完，交給分桌老師實作');
handoff.querySelector('h2').textContent = '本益比算過一遍，交給分桌老師實作';
const tableExercise = original[67].querySelector('.sc-foot');
assert.ok(tableExercise?.textContent.includes('下一個查什麼數字'), 'table exercise changed');
tableExercise.innerHTML = '各選一檔，寫下：賣什麼、哪個因子已發生、用哪把尺、下一份要查的數字，<b>以及哪個數字或收盤價一出現，我就撤掉原本的空間。</b> 分桌老師再幫你找一個反證。';
const factorSummary = original[24];
assert.equal(factorSummary.querySelector('h2')?.textContent, '轉、缺、漲、財：哪一格走得最遠？');
factorSummary.querySelector('h2').textContent = '轉、缺、漲、財：先漲多少，後來留多少？';

// The life-to-industry bridge is a real teaching step, not a sparse pause.
// Give its existing three claims one left-to-right path on the live route.
const humanNeed = original[3];
assert.equal(humanNeed.querySelector('h2')?.textContent, '省下來的時間，比訂閱費更貴');
humanNeed.classList.add('route-human-need');
assert.equal(humanNeed.querySelectorAll('.story-chain .sc-node').length, 3);
assert.equal(humanNeed.querySelectorAll('.story-chain .sc-op').length, 2);
humanNeed.querySelector('.slide-copy').innerHTML = `
  <div class="human-story">
    <div class="hs-friction"><span class="hs-step">01 · 人的摩擦</span><b>菜單看不懂</b><b>幾十封信讀不完</b><small>時間卡在讀懂、整理</small></div>
    <div class="hs-arrow" aria-hidden="true">→</div>
    <div class="hs-tool"><span class="hs-step">02 · AI 接手</span><strong>翻譯<br>摘要</strong><small>做得夠快又夠穩</small></div>
    <div class="hs-arrow" aria-hidden="true">→</div>
    <div class="hs-proof"><span class="hs-step">03 · 付費驗證</span><strong>3,000<span>萬</span></strong><b>Copilot 付費席次</b></div>
  </div>
  <div class="human-outcome"><span>使用越多</span><i aria-hidden="true">→</i><b>後面的機房，就要算得更多</b><small>Microsoft FY2026 Q4</small></div>
  <svg class="human-infra" viewBox="0 0 1040 118" role="img" aria-label="付費席次增加，帶來更多資料中心運算，接著需要擴大機房投資。">
    <g fill="none" stroke="#29231e" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="119" cy="34" r="10"/><circle cx="158" cy="34" r="10"/><circle cx="197" cy="34" r="10"/><path d="M99 76c2-19 37-19 40 0m0 0c2-19 37-19 40 0m0 0c2-19 37-19 40 0"/>
      <path d="M322 55h104m-15-12 15 12-15 12" stroke="#a44b34"/>
      <rect x="463" y="15" width="104" height="82"/><path d="M475 38h80m-80 20h80m-80 20h80"/><circle cx="487" cy="28" r="2.5" fill="#a44b34"/><circle cx="487" cy="48" r="2.5" fill="#a44b34"/><circle cx="487" cy="68" r="2.5" fill="#a44b34"/>
      <path d="M620 55h104m-15-12 15 12-15 12" stroke="#a44b34"/>
      <rect x="762" y="15" width="76" height="82"/><rect x="857" y="15" width="76" height="82"/><path d="M773 38h54m-54 20h54m-54 20h54m15-40h54m-54 20h54m-54 20h54"/><circle cx="782" cy="28" r="2.5" fill="#a44b34"/><circle cx="877" cy="28" r="2.5" fill="#a44b34"/>
    </g>
    <g fill="#29231e" text-anchor="middle" font-family="system-ui,'Noto Sans TC',sans-serif" font-size="16" font-weight="700"><text x="158" y="113">付費席次增加</text><text x="515" y="113">資料中心運算</text><text x="847" y="113">擴大機房投資</text></g>
  </svg>`;

const researchFunnel = original[7];
researchFunnel.classList.add('route-research-funnel');

// Keep the four real case pages intact while making the case's named factor
// the first place the presenter and audience look.
const routeFactorCases = [original[25], original[30], original[35], original[43]];
for (const slide of routeFactorCases) {
  assert.ok(slide.matches('.factor929.case'));
  const focus = slide.querySelector('h2')?.textContent.trim().slice(0, 1);
  const primary = [...slide.querySelectorAll('.f929-factor-line')].find(row => row.querySelector('.f929-factor-mark')?.textContent.trim() === focus);
  assert.ok(primary, `primary factor row missing for ${focus}`);
  primary.classList.add('route-focus-factor');
  assert.equal(slide.querySelectorAll('.route-focus-factor').length, 1);
}
const winbondBridge = original[47].querySelector('.f929-bridge-next');
assert.ok(winbondBridge?.textContent.includes('再用三把尺重算價格區間'), 'Winbond bridge changed');
winbondBridge.innerHTML = '<b>更新分母只回答價格還合不合理。</b>6/22 到 8/5 的回撤發生在新 EPS 公布前；進出還要另外寫價格失效線。接著用心法排順序、用本益比算價帶，再看我的交易與籌碼。';
const observerText = fs.readFileSync(path.join(root, '分享教材/market-observer-929.html'), 'utf8')
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// Every score on the route reads the published industry map (9/27 轉 and
// 9/29 漲 overlays already applied there), never a copy typed into this file.
const mapRankingText = observerText.slice(observerText.indexOf('排名／方向 代表股 總分 轉 缺 漲 財 估值 催化'));
const mapRanking = [...mapRankingText.slice(0, 4000).matchAll(/#(\d+) (\S+) (\d{4}) (\S+) (\d+) \/100 (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)/g)]
  .map(m => ({rank: +m[1], direction: m[2], code: m[3], name: m[4], total: +m[5], 轉: +m[6], 缺: +m[7], 漲: +m[8], 財: +m[9]}));
assert.equal(mapRanking.length, 20, 'industry map ranking table changed shape');
const mapScore = code => { const row = mapRanking.find(r => r.code === code); assert.ok(row, `map ranking missing ${code}`); return row; };
const lookbacks929 = [...observerText.matchAll(/研究分 (\d+) → (\d+)/g)];
assert.equal(lookbacks929.length, 1, 'industry map 9/24 look-back score changed shape');
const lmLookback = {from: +lookbacks929[0][1], to: +lookbacks929[0][2]};
assert.equal(lmLookback.from, mapScore('6213').total, '9/24 look-back does not start from the 聯茂 map score');
const lmTotal = mapScore('6213').total;
assert.equal(mapScore('1303').total, lmTotal, '聯茂 and 南亞 are no longer tied on the map; rewrite the tie wording');
const funnel = original[7].querySelector('.slide-copy > p.calc');
assert.ok(funnel?.textContent.includes('這是研究順序'), 'market funnel note changed');
funnel.innerHTML = `9/18 估值價、9/27 重判「轉」、9/29 重判「漲」後：聯茂、南亞 ${lmTotal} 分，緯創 ${mapScore('3231').total}，中砂 ${mapScore('1560').total}，奇鋐 ${mapScore('3017').total}。<b>這是代表股研究順序，不是產業勝率；買前還要核價差、具名事件與獲利傳導。截至 9/24 收盤，沒有一檔三關全過。</b>`;

for (const slide of original) slide.remove();
const heuristic = document.createElement('section');
heuristic.className = 'slide route-heuristic';
heuristic.setAttribute('data-slide', '');
heuristic.innerHTML = `
  <div class="meta">選股的順序 · 授課心法</div>
  <h2 tabindex="-1">先找會變的生意，再算價格，最後等進出</h2>
  <div class="route-h-intro">講課的重點比重，不是資金配置。案例回看三個月、估值用未來四季獲利；兩三個月是追蹤事件的窗口，不是到價期限。</div>
  <div class="route-h-bar" aria-hidden="true"><span>50%</span><span>30%</span><span>20%</span></div>
  <div class="route-h-grid">
    <article><b class="route-h-num">50</b><div class="route-h-label">產業面</div><h3>生意為什麼會變好？</h3><p>用「轉、缺、漲、財」看消息：新業務有沒有成形？客戶真的買不到？售價真的上去？最後留下多少獲利？</p><strong>先決定研究哪一群</strong></article>
    <article><b class="route-h-num">30</b><div class="route-h-label">估值三把尺</div><h3>現在還剩多少空間？</h3><p>先用適合這門生意的尺，把營收與獲利換成一段價格；再對照今天的股價，找出假設最容易錯的地方。</p><strong>再決定價格能不能追</strong></article>
    <article><b class="route-h-num">20</b><div class="route-h-label">K 線與籌碼</div><h3>何時分批進出？</h3><p>我用南亞、群創示範吸籌與派籌的判讀；彥愷老師下半場再帶他的上下車方法。</p><strong>兩種做法，對照著看</strong></article>
  </div>
  <div class="route-h-example"><span>緯創這一例</span><b>整櫃交付是否擴大</b><i>→</i><b>獲利能換出什麼價帶</b><i>→</i><b>等 K 線與籌碼的進出訊號</b></div>`;

const competitors = document.createElement('section');
competitors.className = 'slide route-competitors';
competitors.setAttribute('data-slide', '');
const challengerRows = [
  {name:'散熱／奇鋐',score:mapScore('3017').total,focus:'Q4 液冷量產展望',next:'看交貨變毛利；缺、漲尚未得分'},
  {name:'記憶體／華邦電',score:mapScore('2344').total,focus:'報價、供給與獲利改善',next:'看具名 Q4 催化與股數稀釋'},
  {name:'光通訊／光聖',score:mapScore('6442').total,focus:'公司稱年底訂單在手',next:'看料源、出貨與毛利'},
  {name:'ASIC／世芯-KY',score:mapScore('3661').total,focus:'量產轉型已有進度',next:'9/18 價差 +8.11%；等新事件'},
  {name:'先進封裝／台積電',score:mapScore('2330').total,focus:'產業鏈核心',next:'本輪等具名短波段催化'},
];
competitors.innerHTML = `
  <div class="meta">十到十二月 · 2026-09-18(Fri) 價格截面 · 9/27 轉、9/29 漲因子重判</div>
  <h2 tabindex="-1">同樣熱門，下一季的條件差在哪？</h2>
  <div class="route-c-intro"><b>四因子 60</b><span>＋</span><b>估值 20</b><span>＋</span><b>Q4 催化 20</b><small>滿分 100；完整 20 方向見第 29 頁</small></div>
  <div class="route-c-body">
    <div class="route-c-leaders"><div class="route-c-head">9/18 截面：先研究</div>
      <article><div><strong>聯茂</strong><b>${lmTotal}</b></div><p>材料升級；漲價未拆同規格價只算半分。9/18 情境價差 <em>+36.47%</em>。</p></article>
      <article><div><strong>緯創</strong><b>${mapScore('3231').total}</b></div><p>整櫃交付有進度；9/18 價差：<em>15 倍 +44.29%</em>，12 倍 +15.44%。</p></article>
      <div class="route-c-counter"><div class="route-c-counter-head"><b>同分 ${lmTotal}</b><span>價差不同</span></div><div class="route-c-spread"><div><strong>聯茂 <em>+36.47%</em></strong><i><u style="width:91%"></u></i></div><div><strong>南亞 <em>+0.95%</em></strong><i><u style="width:2.6%"></u></i></div></div><small>9/18 基準價差｜研究分數高，不代表當下空間大</small></div>
    </div>
    <div class="route-c-challengers"><div class="route-c-head">熱門方向：接下來看哪一格</div>
      ${challengerRows.map(row=>`<article><div class="route-c-name">${row.name}<span>${row.score}</span></div><div class="route-c-bar"><i style="width:${row.score}%"></i></div><div class="route-c-story"><strong>${row.focus}</strong><span>${row.next}</span></div></article>`).join('')}
    </div>
  </div>
  <p class="route-c-foot">先有需求，還要把新獲利、當時價格與十到十二月的時點接起來。中砂 47 分見下一頁；研究順位不是勝率。</p>`;

const realK = document.createElement('section');
realK.className = 'slide route-real-k';
realK.setAttribute('data-slide', '');
const chartBars = historical.bars.filter(bar => bar.date >= scenario.initialMark.date && bar.date <= scenario.finalMark.date);
const vw = 1220, vh = 535, left = 60, right = 15, top = 25, plotBottom = 405, volumeBottom = 495;
const chartW = vw - left - right;
const step = chartW / chartBars.length;
const ymax = Math.ceil(Math.max(...chartBars.map(bar => bar.high)) / 50) * 50;
const vmax = Math.max(...chartBars.map(bar => bar.volumeShares));
const px = index => left + (index + .5) * step;
const py = price => plotBottom - price / ymax * (plotBottom - top);
const broadMarks = [
  {date:'2021-05-11',label:'5月｜財報',order:0},
  {date:'2021-06-23',label:'6月｜急跌收回',order:1},
  {date:'2021-07-01',label:'7月｜高位大量',order:2},
  {date:'2021-07-20',label:'7月｜運價傳聞',order:3},
];
const marks = broadMarks.map(({date,label,order}) => {
  const n = chartBars.findIndex(bar => bar.date === date);
  assert.ok(n >= 0, `missing history date ${date}`);
  return `<g class="route-event-mark" style="--event-order:${order}"><line x1="${px(n).toFixed(1)}" x2="${px(n).toFixed(1)}" y1="${top + 13}" y2="${volumeBottom}" stroke="#b25a43" stroke-width="1.1" stroke-dasharray="4 5"/><circle cx="${px(n).toFixed(1)}" cy="${py(chartBars[n].close).toFixed(1)}" r="5" fill="#b25a43"/><text x="${px(n).toFixed(1)}" y="17" text-anchor="middle" font-size="14" font-weight="700" fill="#a94e38">${label}</text></g>`;
}).join('');
const sticks = chartBars.map((bar, i) => {
  const x = px(i), color = bar.close >= bar.open ? '#ad513b' : '#31665d';
  const bodyTop = Math.min(py(bar.open), py(bar.close));
  const bodyHeight = Math.max(1.5, Math.abs(py(bar.open) - py(bar.close)));
  const barHeight = bar.volumeShares / vmax * 68;
  return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${py(bar.high).toFixed(1)}" y2="${py(bar.low).toFixed(1)}" stroke="${color}" stroke-width="1.15"/><rect x="${(x - Math.max(1, step * .27)).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${Math.max(1.8, step * .54).toFixed(1)}" height="${bodyHeight.toFixed(1)}" fill="${color}"/><rect x="${(x - Math.max(1, step * .27)).toFixed(1)}" y="${(volumeBottom - barHeight).toFixed(1)}" width="${Math.max(1.8, step * .54).toFixed(1)}" height="${barHeight.toFixed(1)}" fill="${color}" opacity=".65"/>`;
}).join('');
const grid = [0, 100, 200, 300, ymax].filter((x, i, a) => a.indexOf(x) === i).map(value => `<line x1="${left}" x2="${vw - right}" y1="${py(value).toFixed(1)}" y2="${py(value).toFixed(1)}" stroke="#d6caba" stroke-width="1"/><text x="${left - 12}" y="${(py(value) + 5).toFixed(1)}" text-anchor="end" font-size="16" fill="#6c6257">${value}</text>`).join('');
const dateLabels = [chartBars[0], chartBars[Math.floor(chartBars.length / 3)], chartBars[Math.floor(chartBars.length * 2 / 3)], chartBars.at(-1)].map(bar => {
  const n = chartBars.indexOf(bar);
  return `<text x="${px(n).toFixed(1)}" y="${vh - 4}" text-anchor="middle" font-size="15" fill="#6c6257">${bar.date}</text>`;
}).join('');
realK.innerHTML = `<div class="meta">十輪揭曉 · 證交所日 K 與成交量</div><h2 tabindex="-1">剛才跳過的日子，股價走了哪一段？</h2><div class="route-k-head"><b>萬海 2615｜2021-05-07(Fri) → 2021-08-09(Mon)</b><span>紅：收高於開盤　綠：收低於開盤　下方：成交量</span></div><svg class="route-k-chart" viewBox="0 0 ${vw} ${vh}" role="img" aria-label="萬海 2615 從 2021 年 5 月至 8 月的證交所真實日 K 與成交量；標出五月財報、六月急跌收回、七月高位大量與運價傳聞的時間窗">${grid}<line x1="${left}" x2="${vw-right}" y1="${volumeBottom}" y2="${volumeBottom}" stroke="#857b6d"/>${sticks}${marks}${dateLabels}</svg><div class="route-k-events"><span>十輪各有兩個歷史時間點</span><span>現場選到的日期、成交和未選消息，到投影揭曉看</span><a href="https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/projection.html" target="_blank" rel="noopener">開啟現場揭曉 ↗</a></div><p class="route-k-bottom">市場不會等消息查清楚才交易：傳聞、片面消息與真消息，都可能讓人下單。揭曉後看真實價量，再核對消息原文。</p><small class="route-k-src">資料：臺灣證券交易所 STOCK_DAY 未還原日線與成交股數。圖上是四個市場觀察窗口，不是預設的十輪選卡結果。</small>`;

// Immediately after the game reveal, zoom into two actual market sequences.
// The stage names from the owner's book are hypotheses; OHLC never identifies
// the actor behind a trade. This keeps the book's useful question on the chart.
const stages = document.createElement('section');
stages.className = 'slide route-market-stages';
stages.setAttribute('data-slide', '');
const stageWindows = [
  {from:'2021-06-21',to:'2021-06-28',title:'跌停後，賣壓真的贏了嗎？',accent:'6/23 跌停 −9.96%',follow:'兩日後收 273，收回跌幅',note:'上漲途中急跌後收回：轉弱判斷失效。',mark:'2021-06-23'},
  {from:'2021-06-29',to:'2021-07-07',title:'漲停後，誰還在接？',accent:'7/1 觸漲停 353，收 336',follow:'量 2.99 億股，7/7 收 276.5',note:'高位上探留不住；7/8 起到 7/30 最高收 304。',mark:'2021-07-01'},
];
function stagePanel(info) {
  const bars = historical.bars.filter(bar => bar.date >= info.from && bar.date <= info.to);
  assert.ok(bars.length >= 6, `stage history missing ${info.from}`);
  const w=560,h=350, left=37,right=16,top=25,bottom=244,volTop=270,volBottom=315;
  const min=Math.floor(Math.min(...bars.map(b=>b.low))/20)*20;
  const max=Math.ceil(Math.max(...bars.map(b=>b.high))/20)*20;
  const vmax=Math.max(...bars.map(b=>b.volumeShares));
  const sx=i=>left+(i+.5)*(w-left-right)/bars.length;
  const sy=v=>bottom-(v-min)/(max-min)*(bottom-top);
  const candles=bars.map((bar,i)=>{const x=sx(i), c=bar.close>=bar.open?'#ac5038':'#31665d';const y1=sy(Math.max(bar.open,bar.close)), y2=sy(Math.min(bar.open,bar.close));return `<g class="route-stage-candle" style="--candle-order:${i}"><line x1="${x}" x2="${x}" y1="${sy(bar.high)}" y2="${sy(bar.low)}" stroke="${c}" stroke-width="2"/><rect x="${x-13}" y="${y1}" width="26" height="${Math.max(2,y2-y1)}" fill="${c}"/><rect x="${x-13}" y="${volBottom-(bar.volumeShares/vmax)*(volBottom-volTop)}" width="26" height="${(bar.volumeShares/vmax)*(volBottom-volTop)}" fill="${c}" opacity=".68"/><title>${bar.date}　開 ${bar.open}・高 ${bar.high}・低 ${bar.low}・收 ${bar.close}・量 ${Math.round(bar.volumeShares/10000)} 萬股</title></g>`;}).join('');
  const markIndex=bars.findIndex(b=>b.date===info.mark);
  assert.ok(markIndex>=0);
  const marker=bars[markIndex];
  const labels=[bars[0],bars[markIndex],bars.at(-1)].map(bar=>{const i=bars.indexOf(bar);return `<text x="${sx(i)}" y="${h-8}" text-anchor="middle" font-size="14" fill="#6c6257">${bar.date.slice(5)}</text>`}).join('');
  return `<article class="stage-panel"><h3>${info.title}</h3><div class="stage-stat"><b>${info.accent}</b><span>${info.follow}</span></div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="萬海 ${info.from} 至 ${info.to} 的真實日 K 和成交量"><line x1="${left}" x2="${w-right}" y1="${volBottom}" y2="${volBottom}" stroke="#9b8f80"/><line x1="${left}" x2="${w-right}" y1="${bottom}" y2="${bottom}" stroke="#d2c5b5"/><text x="${left-7}" y="${top+7}" text-anchor="end" font-size="14" fill="#6c6257">${max}</text><text x="${left-7}" y="${bottom+5}" text-anchor="end" font-size="14" fill="#6c6257">${min}</text>${candles}<line x1="${sx(markIndex)}" x2="${sx(markIndex)}" y1="${top}" y2="${volBottom}" stroke="#ad513b" stroke-dasharray="5 5"/><circle cx="${sx(markIndex)}" cy="${sy(marker.close)}" r="6" fill="#ad513b"/>${labels}</svg><p>${info.note}</p></article>`;
}
stages.innerHTML = `<div class="meta">遊戲揭曉後 · 2021 年萬海 2615 的真實價量</div><h2 tabindex="-1">跌停後收回，漲停後卻留不住高點</h2><div class="stage-grid">${stageWindows.map(stagePanel).join('')}</div><div class="stage-book-line"><strong>書裡的讀法</strong><span>吸籌要看低位反覆測試與量縮；派籌要看高位上攻反覆失敗、量增卻沒進展。這張日 K 不能指認交易者。</span></div><small>證交所日 K、成交量；2021-07-01(Thu) 量為前 20 日均量 3.02 倍。左圖是漲途中急跌後收回，不當作吸籌證據；右圖是高位轉弱的候選，仍須搭配後續價格與籌碼。</small>`;

const first = original[0];
first.querySelector('.f929-agenda-grid').innerHTML = `
  <article><span>01</span><strong>先做一次選擇</strong><p>十輪遊戲 → 四因子 → 真實案例。</p></article>
  <article><span>02</span><strong>找到值得研究的生意</strong><p>50／30／20 心法 → 十到十二月產業與個股。</p></article>
  <article><span>03</span><strong>自己算一段價格</strong><p>PE 實算；PB、PS 認得用途 → 分桌實作。</p></article>`;

// Put one dated price range next to the factor cases, before the long
// valuation walk-through. The values are the same Wistron teaching scenario
// used again on route page 38; the 2026-09-24 close is official market data.
const priceTeaser = original[8];
priceTeaser.classList.add('route-price-teaser');
priceTeaser.querySelector('.meta').textContent = '四因子案例之後 · 2026-09-24(Thu) 收盤與估值情境';
priceTeaser.querySelector('h2').textContent = '基準價與上緣差在哪？';
priceTeaser.querySelector('.slide-copy').innerHTML = `
  <div class="route-p-setup"><strong>緯創 3231</strong><span>假設四季 EPS 17.94 元</span><span>用本益比換成價格</span></div>
  <div class="route-p-chart" role="img" aria-label="緯創 9 月 24 日實際收盤 184.5 元；以預估四季 EPS 17.94 元估算，12 倍本益比為 215.29 元，15 倍為約 269 元。">
    <div class="route-p-axis"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="route-p-fill"></div>
    <div class="route-p-marker route-p-now"><b>184.5</b><span>當天股價</span></div>
    <div class="route-p-marker route-p-base"><b>215</b><span>12 倍基準情境</span></div>
    <div class="route-p-marker route-p-high"><b>269</b><span>15 倍上緣情境</span></div>
  </div>
  <div class="route-p-answers"><article><b>先看生意</b><span>AI 伺服器整櫃交付，獲利有沒有跟上？</span></article><article><b>再看價差</b><span>184.5 → 215：約 +16.7%<br>184.5 → 269：約 +45.9%</span></article><article><b>最後問</b><span>獲利與市場願給的倍數，各要成立什麼？</span></article></div>
  <p class="route-p-foot">15 倍是媒體轉述美銀的樂觀錨（265 元未載期限）；269 元是我們算的上緣，不是券商目標。</p>
  <div class="route-p-threshold"><b>三關未齊，尚無合格個股</b><span>12 倍基準：<strong>+16.7%，未達四成</strong></span><span>15 倍上緣：<strong>+45.9%，還要獲利做到、倍數重估</strong></span></div>`;

competitors.querySelector('.route-c-intro small').textContent = '研究排序用；第 11 頁 50／30／20 是授課心法';
competitors.querySelector('.route-c-foot').textContent = '截至 9/24 收盤，沒有一檔完整過關。20／16／14／10 是我決定先查哪一格的研究偏好，不是報酬排序；第 5 頁每格只有五例，不能排四因子強弱。';
const scoreCounter = competitors.querySelector('.route-c-counter');
competitors.insertBefore(scoreCounter, competitors.querySelector('.route-c-foot'));
const mapSlide = original[23];
const mapFoot = mapSlide.querySelector('.slide-copy > p.calc:last-of-type');
assert.ok(mapFoot, 'sector map source footnote missing');
mapFoot.classList.add('route-map-link');
mapFoot.innerHTML = '底稿 9/15、估值價 9/18；其餘 18 方向是初分。課後帶走 <a href="market-observer-929.html" target="_blank" rel="noopener">完整全市場產業地圖 ↗</a>';
const closeSlide = original[69];
assert.ok(closeSlide.querySelector('a[href="after-class-929.html"]'), 'closing learner handout link missing');
assert.ok(!closeSlide.querySelector('a[href="course-hub-929.html"]'), 'closing still links presenter hub');
const closeDateNote = [...closeSlide.querySelectorAll('p')].find(p => p.textContent?.includes('簡報裡 9/16、9/18'));
assert.ok(closeDateNote, 'closing price-date note missing');
closeDateNote.textContent = '簡報估值案例分別用 9/16、9/18、9/24 的歷史價格；重新判斷時，換成當日價格再算。';

// The two transition pages need an image the lecturer can point at, not an
// isolated line of vocabulary followed by blank canvas.
const rulerChoice = original[54];
rulerChoice.classList.add('route-ruler-choice');
rulerChoice.querySelector('.slide-copy').innerHTML = `
  <div class="route-ruler-flow" role="img" aria-label="一門生意從客戶付錢形成營收，扣掉成本留下獲利；公司過去留下的資產扣負債形成淨值。PS 看營收，PE 看獲利，PB 看淨值。">
    <article><span class="route-ruler-step">01 · 客戶付進來</span><strong>營收</strong><b>PS</b><p>先看生意做到多大</p></article>
    <i aria-hidden="true">→</i>
    <article><span class="route-ruler-step">02 · 扣掉成本</span><strong>獲利</strong><b>PE</b><p>再看每股留下多少</p></article>
    <i aria-hidden="true">→</i>
    <article><span class="route-ruler-step">03 · 歷年累積</span><strong>淨值</strong><b>PB</b><p>最後看股東的家當</p></article>
  </div><div class="route-ruler-reading"><span>台燿：先看賣出的規模</span><span>緯創：用每股獲利算價格</span><span>凱基金：看淨值與資產品質</span></div><p class="route-ruler-choice-foot">一把尺回答一個問題。先認清你量的是生意、獲利，還是家當；下一頁先拿本益比實算。</p>`;
const peBridge = original[55];
peBridge.classList.add('route-pe-bridge');
peBridge.querySelector('.slide-copy').innerHTML = `
  <div class="route-pe-equation"><article><span>這門生意一年</span><strong>每股賺 17.94 元</strong><small>緯創的四季預估情境</small></article><i>×</i><article><span>假設的倍數</span><strong>12～15 倍</strong><small>15 倍有來源，12 倍是 8 折壓測</small></article><i>＝</i><article class="result"><span>模型價帶</span><strong>215～269 元</strong><small>與 9/24 收盤 184.5 元比</small></article></div>
  <div class="route-pe-questions"><b>17.94 從哪裡來？</b><span>接著由營收一路算到每股獲利。</span><b>12～15 倍怎麼挑？</b><span>15 倍有具名來源（媒體轉述美銀），12 倍是我們打 8 折的壓測；第 38 頁拆開看。</span></div>`;
const pbExample = original[63];
pbExample.querySelector('h2').textContent = '凱基金：家當 25.28 元，股價值幾倍？';
// Page 40: the three-line PB chain on one 0–45 元 ruler, so the net-worth
// share, what the market pays on top and the peer-multiple price keep scale.
const pbNav = 25.28, pbPeer = 1.59, pbPrice = 38.15, pbModel = 40.20, pbMax = 45;
assert.ok(pbExample.textContent.includes('每股參考淨值 25.28 元') && pbExample.textContent.includes('40.20 元，對 38.15 元約 +5%'), 'PB example numbers changed');
assert.equal((pbNav * pbPeer).toFixed(2), '40.20');
assert.equal(Math.round((pbModel / pbPrice - 1) * 100), 5);
const pbPct = v => `${(v / pbMax * 100).toFixed(2)}%`;
const pbRow = (label, note, price, cls, extra = '') => `<div class="pb-row ${cls}"><span>${label}<small>${note}</small></span><i><u class="pb-nav" style="width:${pbPct(pbNav)}"></u>${price > pbNav ? `<u class="pb-prem" style="left:${pbPct(pbNav)};width:${pbPct(price - pbNav)}"></u>` : ''}${extra}</i><b>${price.toFixed(2)} 元</b></div>`;
pbExample.classList.add('route-pb');
pbExample.querySelector('.story-chain').insertAdjacentHTML('afterend', `<div class="route-pb-bridge" role="img" aria-label="同一把 0 到 45 元的尺：每股淨值 25.28 元；教學基準價 38.15 元約是淨值的 ${(pbPrice / pbNav).toFixed(2)} 倍；乘同業 1.59 倍得 40.20 元，比 38.15 元多 ${(pbModel - pbPrice).toFixed(2)} 元、約 +5%。">
<div class="pb-axis">${[0, 10, 20, 30, 40].map(v => `<span style="left:${pbPct(v)}">${v}</span>`).join('')}<em>元</em></div>
${pbRow('每股淨值', '股東的家當＝1 倍', pbNav, 'pb-base')}
${pbRow(`市場給 ${(pbPrice / pbNav).toFixed(2)} 倍`, `38.15 ÷ 25.28・教學基準價`, pbPrice, 'pb-market')}
${pbRow('照同業 1.59 倍', '25.28 × 1.59', pbModel, 'pb-model', `<s class="pb-line" style="left:${pbPct(pbPrice)}"></s><s class="pb-gap" style="left:${pbPct(pbPrice)};width:${pbPct(pbModel - pbPrice)}"><b>多 ${(pbModel - pbPrice).toFixed(2)} 元・約 +5%</b></s>`)}
<p class="pb-key"><i class="pb-nav"></i><span>淨值那 1 倍</span><i class="pb-prem"></i><span>市場願意多付的部分</span><i class="pb-prem pb-prem-model"></i><span>照同業倍數算的部分</span></p>
</div>`);
const psSlide = original[66];
const psNegativeReturn = [...psSlide.querySelectorAll('.ps-price strong')].find(node => node.textContent.includes('−3.02%'));
assert.ok(psNegativeReturn?.textContent.includes('−3.02%'), 'PS example negative return changed');
psNegativeReturn.classList.add('route-negative-return');
const prioritySlide = original[22];
for (const node of prioritySlide.querySelectorAll('.f929-prior-window strong')) {
  if (/^[−-]\s*\d/.test(node.textContent.trim())) node.classList.add('route-negative-return');
}
const priorityCodes = {聯茂: '6213', 南亞: '1303', 緯創: '3231', 中砂: '1560', 奇鋐: '3017'};
const priorityRows = [...prioritySlide.querySelectorAll('tbody tr')];
assert.equal(priorityRows.length, 5, 'priority table rows changed');
for (const row of priorityRows) {
  const name = row.children[1].textContent.split('／').pop().trim();
  const [total, turn] = row.children[2].textContent.trim().split('／').map(Number);
  const expected = mapScore(priorityCodes[name]);
  assert.deepEqual([total, turn], [expected.total, expected.轉], `priority table ${name} differs from the industry map`);
}
const kinikRow = [...prioritySlide.querySelectorAll('tbody tr')].find(row => row.textContent.includes('中砂'));
assert.ok(kinikRow, 'Q4 priority row for Kinik missing');
kinikRow.lastElementChild.textContent = 'Q4 擴產有目標；9/18 模型價 538 對收盤 896，空間 −39.95%。先追產能能否變利潤。';
assert.equal(prioritySlide.querySelector('h2')?.textContent, '先研究誰？分數和價格分開看');
prioritySlide.querySelector('h2').textContent = '先研究誰？分數已含估值，股價一動就要重算';
const priorityNote = prioritySlide.querySelector('.f929-lm-foot');
assert.ok(priorityNote?.textContent.includes('9/20 台上'), 'Liamao review note changed');
priorityNote.textContent = '四家從 9/21 開盤到 9/24 收盤平均約 +3.16%，同期大盤 +1.73%；四個交易日只是中途回看。聯茂 9/20 台上模型空間 +25.30%，當時未過四成；價格漲後空間剩 +15.83%。';
const liamaoModelLabel = prioritySlide.querySelector('.f929-lm-review > div:last-child b');
assert.equal(liamaoModelLabel?.textContent, '三把尺重算');
liamaoModelLabel.textContent = '同一 PE 模型重算';

// Slide 28: four names from the same 9/21-open start, drawn on one zero-based
// axis next to the index. The row of four numbers read like a leaderboard;
// the bars show that one name carried the average and two fell.
const priorWindow = prioritySlide.querySelector('.f929-prior-window');
const priorRow = priorWindow?.querySelector(':scope > div');
assert.equal(priorRow?.textContent.replace(/\s+/g, ''), '聯茂+15.53%智邦+2.99%緯創−2.12%光聖−3.77%', 'four-name window values changed; recheck the chart scale');
const windowRows = [['聯茂', 15.53], ['智邦', 2.99], ['緯創', -2.12], ['光聖', -3.77]];
const windowMin = -5, windowMax = 17, windowSpan = windowMax - windowMin;
const windowPos = v => ((v - windowMin) / windowSpan * 100).toFixed(2);
const signed = v => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`;
// An empty p.calc between this block and the cards drew a stray brick tick
// once the cards moved up; it carries no text, so drop it.
const emptyPriorityCalc = [...prioritySlide.querySelectorAll('p.calc')].filter(p => !p.textContent.trim());
assert.equal(emptyPriorityCalc.length, 1, 'expected one empty p.calc on the priority slide');
emptyPriorityCalc[0].remove();
priorRow.className = 'route-window-bars';
priorRow.setAttribute('role', 'img');
priorRow.setAttribute('aria-label', '9/21 開盤到 9/24 收盤：聯茂 +15.53%、智邦 +2.99%、緯創 −2.12%、光聖 −3.77%；同期加權指數 +1.73%。');
priorRow.innerHTML = windowRows.map(([name, v]) => {
  const from = windowPos(Math.min(0, v)), to = windowPos(Math.max(0, v));
  return `<div class="rwb-row"><span class="rwb-name">${name}</span><span class="rwb-track"><i class="rwb-bar ${v >= 0 ? 'rwb-up' : 'rwb-down'}" style="left:${from}%;width:${(to - from).toFixed(2)}%"></i></span><strong class="${v < 0 ? 'route-negative-return' : ''}">${signed(v)}</strong></div>`;
}).join('') + `<div class="rwb-ref" style="--zero:${windowPos(0)}%;--mkt:${windowPos(1.73)}%"><span class="rwb-ref-label">大盤 +1.73%</span></div>`;
priorRow.insertAdjacentHTML('beforebegin', '<small class="rwb-caption">同一刻度 −5%～+17%；虛線＝同期大盤</small>');

// Slide 29: the score column keeps its printed numbers; a 0–100 bar under each
// makes the drop after the top three visible, and the dark segment is the
// 轉 score inside the same total. The scale is fixed at 100, never fitted.
const rankingSlide = original[23];
let rankingRows = 0;
for (const cell of rankingSlide.querySelectorAll('tbody tr td:last-child')) {
  const match = cell.textContent.trim().match(/^(\d+)／(\d+)$/);
  assert.ok(match, `ranking score cell changed: ${cell.textContent}`);
  const [total, turn] = [Number(match[1]), Number(match[2])];
  assert.ok(turn <= total && total <= 100, `ranking score out of range: ${cell.textContent}`);
  // The deck's ranking is computed by build-classroom-929.mjs; it must list the
  // same companies, order, totals and 轉 as the published map.
  const expected = mapRanking[rankingRows];
  assert.deepEqual([cell.parentElement.children[2].textContent.trim(), total, turn], [expected.name, expected.total, expected.轉], `deck ranking row ${rankingRows + 1} differs from the industry map`);
  cell.innerHTML = `<span class="rk-num">${total}／${turn}</span><span class="rk-bar" aria-hidden="true"><i style="width:${total}%"><u style="width:${(turn / total * 100).toFixed(2)}%"></u></i></span>`;
  rankingRows++;
}
assert.equal(rankingRows, 20, 'ranking slide must still list 20 directions');
const rankingNote = rankingSlide.querySelector('.f929-ranking-note');
assert.ok(rankingNote, 'ranking note missing');
rankingNote.insertAdjacentHTML('beforeend', '<small class="rk-legend"><i></i>條長＝總分（滿分 100）<i class="rk-legend-turn"></i>深色＝其中的「轉」分</small>');

// Slide 39: the two assumptions from slide 38 crossed in a 2×2 grid. Only
// 14.35 × 15 is a new combination of existing inputs; it is labelled as such.
const assumptionSlide = original[62];
assert.equal(assumptionSlide.querySelector('h2')?.textContent.trim(), '價格不是答案');
const assumptionFoot = assumptionSlide.querySelector('.sc-foot');
assert.ok(assumptionFoot?.textContent.includes('藏起來的假設不會消失'), 'assumption slide copy changed');
const close924 = 184.5;
const gridCell = (eps, pe, price, same = false) => {
  const spread = (price / close924 - 1) * 100;
  return `<td${same ? ' class="rs-same"' : ''}><b>${price.toFixed(2)} 元</b><small class="${spread < 0 ? 'route-negative-return' : 'rs-up'}">${spread < 0 ? '−' : '+'}${Math.abs(spread).toFixed(2)}%</small></td>`;
};
assert.equal((14.35 * 12).toFixed(2), '172.20');
assert.equal((17.9406 * 12).toFixed(2), '215.29');
assert.equal((17.9406 * 15).toFixed(2), '269.11');
assert.equal((14.35 * 15).toFixed(2), '215.25');
assert.equal((17.9406 * 0.8).toFixed(2), '14.35');
assert.equal((17.9406 * 0.8 * 15).toFixed(4), (17.9406 * 12).toFixed(4));
assumptionFoot.insertAdjacentHTML('afterend', `<div class="route-sens">
<div class="rs-table" role="img" aria-label="每股獲利 17.94 元或打 8 折的 14.35 元，乘 15 倍或打 8 折的 12 倍：172.20、215.25、215.29、269.11 元，百分比是對 9/24 收盤 184.5 元的差距。">
<table><thead><tr><th>每股獲利＼倍數</th><th>12 倍<small>15 打 8 折</small></th><th>15 倍<small>媒體轉述美銀</small></th></tr></thead><tbody>
<tr><th>打 8 折 14.35 元</th>${gridCell(14.35, 12, 14.35 * 12)}${gridCell(14.35, 15, 14.35 * 15, true)}</tr>
<tr><th>模型 17.94 元</th>${gridCell(17.9406, 12, 17.9406 * 12, true)}${gridCell(17.9406, 15, 17.9406 * 15)}</tr>
</tbody></table>
<p class="rs-note">百分比對 9/24 收盤 184.5 元。模型價以未捨入 EPS 17.9406 計算，表面顯示 17.94。</p>
</div>
<div class="rs-read">
<b>兩格其實同價</b>
<p><span>獲利打 8 折 × 15 倍</span><strong>14.35 × 15 ＝ 215.25</strong></p>
<p><span>17.94 × 倍數打 8 折</span><strong>17.9406 × 12 ≈ 215.29</strong></p>
<em>17.9406 × 0.8 × 15 和 17.9406 × 12 完全相等；差 0.04 元只因 14.35 取到小數兩位。折扣打在獲利或倍數，價格一樣，要驗的東西不同。</em>
<small>14.35 ＝ 17.9406 × 0.8、12 ＝ 15 × 0.8，兩個 8 折都是教學壓測；14.35 × 15 是交叉代入的組合。</small>
</div></div>`);
const norSlide = original[16];
norSlide.classList.add('route-nor-diagram');
norSlide.querySelector('h2').textContent = '華邦電的 NOR：機器開機先讀它';
norSlide.querySelector('figure').innerHTML = `<svg viewBox="0 0 1100 420" role="img" aria-label="NOR 快閃記憶體在設備開機時保存韌體，電源開啟後由控制器讀取，設備才進入工作；這是功能示意，不是華邦電特定封裝規格。">
  <g fill="none" stroke="#29231e" stroke-width="3"><path d="M75 42h200v235H75zM92 72h166v176H92z"/><path d="M48 75h27m-27 32h27m-27 32h27m-27 32h27m-27 32h27m-27 32h27m200-160h28m-28 32h28m-28 32h28m-28 32h28m-28 32h28m-28 32h28"/><path d="M454 70h195v210H454zM478 100h147v135H478zM488 245h126"/><path d="M811 70h209v205H811zM835 97h160v119H835zM842 238h145"/></g>
  <g fill="#a44b34"><rect x="119" y="115" width="112" height="93" rx="2"/><circle cx="833" cy="242" r="9"/></g><g fill="none" stroke="#a44b34" stroke-width="3"><path d="M301 175h128m-18-15 18 15-18 15M659 175h131m-18-15 18 15-18 15"/></g>
  <g font-family="system-ui,'Noto Sans TC',sans-serif" fill="#29231e" text-anchor="middle"><text x="175" y="157" font-size="25" fill="#fff" font-weight="700">NOR</text><text x="175" y="330" font-size="27" font-weight="700">先存好開機程式</text><text x="552" y="170" font-size="28" font-weight="700">控制器讀取</text><text x="552" y="330" font-size="27" font-weight="700">通電後先讀這段碼</text><text x="915" y="170" font-size="28" font-weight="700">設備啟動</text><text x="915" y="330" font-size="27" font-weight="700">再進入正常工作</text></g><text x="32" y="397" font-size="18" fill="#6c6257" font-family="system-ui,'Noto Sans TC',sans-serif">功能示意｜畫的是 NOR 保存韌體的角色；外形不代表特定公司產品封裝。</text>
</svg><figcaption>NOR 保存開機程式；這一頁只追華邦電的 NOR 生意、報價、獲利與股數。</figcaption>`;

const wistronIntroPrice = original[13].querySelector('.story-chain .sc-node.out .sc-val');
assert.equal(wistronIntroPrice?.textContent, '≈269 元 對 183 元 +47.05%');
wistronIntroPrice.textContent = '15 倍上緣 ≈269 元；對 9/24 收盤 +45.86%';
const wistronIntroKey = original[13].querySelector('.story-chain .sc-node.out .sc-key');
assert.equal(wistronIntroKey?.textContent, '17.94×15');
wistronIntroKey.textContent = '17.94×15｜上緣情境';
const wistronIntroFoot = original[13].querySelector('.sc-foot');
assert.ok(wistronIntroFoot?.textContent.includes('一張單的金額就變大'));
wistronIntroFoot.textContent += ' 12 倍基準約 215 元，對 9/24 收盤只多 +16.7%，未達四成；上緣仍待獲利與倍數驗證。';
const wistronIntroMeta = original[13].querySelector('.meta');
assert.ok(wistronIntroMeta?.textContent.includes('9/16 收盤估值示範'));
wistronIntroMeta.textContent = '9/29 臺北場 · 9/24 收盤估值示範（研究排序見第 27–29 頁）';

const gameIntro = original[1];
gameIntro.className = 'slide route-game-intro';
gameIntro.querySelector('h2').textContent = '主力選一則消息，你要買、賣，還是等？';
const gameQr = fs.readFileSync(path.join(root, 'stock-game-929/v2-mode/join-qr.png')).toString('base64');
gameIntro.querySelector('.slide-body').innerHTML = `
  <div class="route-game-board">
    <div class="route-game-setup"><span class="route-game-number">十輪消息交易</span><div class="route-game-split"><b>一位祕密主力</b><b>其他人都是股民</b></div></div>
  <div class="route-game-roles"><article><b>一位主力，現場抽出</b><p>每輪從好、壞兩種印象中選一張消息，選前不知日期與股價；老師平板控流程。</p></article><article><b>其他人都是股民</b><p>每輪都可買、賣或觀望；可用四分之一資金買進，或賣出四分之一持股。</p></article></div>
    <div class="route-game-price"><span>①　②　③　④　⑤　⑥　⑦　⑧　⑨　⑩</span><b>十輪跳到不同真實交易日</b><small>盤後消息用次一交易日開盤價；盤中消息回看當日開盤價（不是盤中即時成交）。每輪下單前先看到開盤價，結算後看到收盤價；十輪結束才揭曉新聞日期、沒選的消息與完整走勢。</small></div>
    <div class="route-game-loop"><span>主力選消息</span><i>→</i><span>股民下單</span><i>→</i><span>歷史開盤價結算</span><i>→</i><span>十輪後揭曉</span></div>
  </div><div class="route-game-join"><img src="data:image/png;base64,${gameQr}" width="245" height="245" alt="掃碼加入十輪雙消息卡遊戲"><strong>掃碼加入</strong><span>掃碼加入，即時查看自己的持股與現金</span><a href="https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/projection.html" target="_blank" rel="noopener">開啟現場投影 ↗</a></div>`;

const breakSlide = original[52];
breakSlide.querySelector('.meta').textContent = '9/29 臺北場 · 休息後先看產業，再算價格';
breakSlide.querySelector('h2').textContent = '休息一下，回來追錢流向哪個產業';
breakSlide.querySelector('.slide-copy').innerHTML = `<div class="story-chain"><div class="sc-node"><b class="sc-key">剛才</b><span class="sc-val">用消息與價量找線索</span></div><span class="sc-op">→</span><div class="sc-node"><b class="sc-key">接下來</b><span class="sc-val">找需求落在哪個零件</span></div><span class="sc-op">→</span><div class="sc-node out"><b class="sc-key">最後</b><span class="sc-val">本益比先算一段價格</span></div></div><p class="sc-foot">故事從生活需求開始，沿產業分工追到公司的收入與獲利，最後才問：<b>今天的股價還剩多少空間？</b></p>`;

// The owner's three actual trades make the Obsidian「位、價、量、驗」method
// tangible. Price and volume come from TWSE; branch/concentration observations
// are explicitly the owner's contemporaneous recollection, not OHLC facts.
const tradeStudy = JSON.parse(fs.readFileSync(path.join(root, 'assets/market-charts/daily-ohlc.json'), 'utf8'));
const ownerTrades = JSON.parse(fs.readFileSync(path.join(root, 'assets/market-charts/owner-trades.json'), 'utf8'));
function tradeDay(symbol, date) {
  assert.ok(ownerTrades.trades.some(row => row.symbol === symbol && [...row.buy, ...row.sell].includes(date)), `owner date missing: ${symbol} ${date}`);
  const stock = tradeStudy.stocks.find(row => row.symbol === symbol);
  assert.ok(stock, `TWSE series missing: ${symbol}`);
  const i = stock.rows.findIndex(row => row.date === date);
  assert.ok(i >= 20, `TWSE day or prior 20 days missing: ${symbol} ${date}`);
  const day = stock.rows[i];
  const prior = stock.rows.slice(i - 20, i);
  return {day, volumeRatio: day.volume / (prior.reduce((sum, row) => sum + row.volume, 0) / 20), priorHigh: Math.max(...prior.map(row => row.high))};
}
const nanyaIn = tradeDay('1303', '2026-06-02');
const nanyaTrim = tradeDay('1303', '2026-06-22');
const nanyaOut = tradeDay('1303', '2026-07-01');
const innoluxIn = tradeDay('3481', '2026-05-26');
const innoluxOut = tradeDay('3481', '2026-06-01');
const winbondAdd = tradeDay('2344', '2026-06-08');
const winbondOut = tradeDay('2344', '2026-06-15');
assert.equal(nanyaIn.day.close, 112.5);
assert.equal(nanyaTrim.day.close, 152.5);
assert.equal(nanyaOut.day.close, 183);
assert.equal(innoluxIn.day.close, 45.7);
assert.equal(innoluxOut.day.close, 56.1);
assert.equal(winbondAdd.day.close, 154);
assert.equal(winbondOut.day.close, 189);
function readTradeSlide(n, callouts, foot, note, markers = []) {
  const slide = original[n - 1];
  const img = slide.querySelector('figure img');
  assert.ok(img?.src.startsWith('data:image/jpeg;base64,'), `slide ${n} source chart missing`);
  const annotations = callouts.map(({key, lines, x, y, w, ax, ay}) => {
    const h = lines.length === 1 ? 58 : 79;
    const anchorX = x + w / 2, anchorY = y + h / 2;
    return `<g class="route-chart-note"><path d="M${anchorX} ${anchorY} L${ax} ${ay}" fill="none" stroke="#a44b34" stroke-width="1.7"/><circle cx="${ax}" cy="${ay}" r="4.5" fill="#a44b34"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#faf7ef" fill-opacity=".96" stroke="#a44b34" stroke-width="1.4"/><text x="${x + 12}" y="${y + 22}" font-size="17" font-weight="700" fill="#a44b34">${key}</text>${lines.map((line, i) => `<text x="${x + 12}" y="${y + 45 + i * 20}" font-size="17" font-weight="600" fill="#24201b">${line}</text>`).join('')}</g>`;
  }).join('');
  const figure = slide.querySelector('figure');
  const extra = markers.map(({label,x,y,w,ax,ay}) => `<g class="route-trade-marker"><path d="M${x+w/2} ${y} L${ax} ${ay}" fill="none" stroke="#a44b34" stroke-width="1.4"/><circle cx="${ax}" cy="${ay}" r="4.5" fill="#a44b34"/><rect x="${x}" y="${y}" width="${w}" height="35" fill="#faf7ef" stroke="#a44b34" stroke-width="1.2"/><text x="${x+9}" y="${y+23}" font-size="17" font-weight="650" fill="#a44b34">${label}</text></g>`).join('');
  figure.innerHTML = `<svg viewBox="0 0 1100 536" role="img" aria-label="真實日 K、成交量、本人買賣日期，並在圖上標出位價量驗"><image href="${img.src}" x="0" y="0" width="1100" height="536"/>${extra}${annotations}</svg><figcaption><b>${foot}</b><span>${note}</span></figcaption>`;
  slide.querySelector('.slide-copy').remove();
  slide.classList.add('route-owner-trade');
}
readTradeSlide(49, [
  {key:'位', lines:[`過 20 日高 ${nanyaIn.priorHigh}`], x:75, y:105, w:228, ax:363, ay:253},
  {key:'價', lines:[`${nanyaIn.day.high} → 收 ${nanyaIn.day.close}`], x:160, y:345, w:208, ax:363, ay:253},
  {key:'量', lines:[`均量 ${nanyaIn.volumeRatio.toFixed(2)} 倍`], x:835, y:335, w:190, ax:363, ay:425},
  {key:'驗', lines:['守 107.5？','6/5 收 104.5 跌回'], x:510, y:340, w:220, ax:430, ay:277},
], '富邦新店買盤 → 查電子材料轉機 → 權證分段鎖利', `6/2 買權證；6/5 觸發重查，我當時沒減碼；後來上漲不代表可以忽略規則。6/22 賣九成、7/1 清尾倉。三筆是挑來示範判讀，不是全部交易，也不代表勝率。圖為南亞現股。`, [
  {label:'2026-06-22(Mon) 賣九成',x:660,y:265,w:235,ax:695,ay:171},
]);
readTradeSlide(50, [
  {key:'位', lines:['連三漲停後急跌'], x:70, y:100, w:205, ax:642, ay:150},
  {key:'價', lines:[`${innoluxIn.day.high} → 收 ${innoluxIn.day.close}`], x:305, y:320, w:205, ax:642, ay:150},
  {key:'量', lines:[`均量 ${innoluxIn.volumeRatio.toFixed(2)} 倍`], x:525, y:340, w:195, ax:642, ay:410},
  {key:'驗', lines:['守 5/26 低 44.65？','5/27 收 50.2 未跌破'], x:790, y:260, w:228, ax:675, ay:185},
], '我當時看籌碼集中、散戶減少 → 5/26 買、6/1 賣', '圖是日 K 與總量；集中度與散戶變化是我當時在籌碼 K 線的觀察。');
readTradeSlide(51, [
  {key:'位', lines:['5/18 首筆、6/8 回檔'], x:70, y:100, w:238, ax:739, ay:213},
  {key:'價', lines:[`6/8 開 ${winbondAdd.day.open} → 收 ${winbondAdd.day.close}`], x:470, y:315, w:230, ax:739, ay:213},
  {key:'量', lines:[`均量 ${winbondAdd.volumeRatio.toFixed(2)} 倍`], x:245, y:340, w:195, ax:739, ay:415},
  {key:'驗', lines:['首筆破 119 已重查','第二筆看守 146'], x:840, y:315, w:224, ax:739, ay:213},
], '記憶體需求故事仍在 → 回檔量縮、價格收回，才做第二筆', '5/18、6/8 買，6/15 賣。5/21 收 114 已破首筆低 119；圖為現股收盤。');

// Use the latest completed trading day's official close on the live route;
// the 70-page reference remains a dated 9/16 teaching snapshot.
const liveRuler = original[61];
assert.equal(liveRuler.querySelector('.mark-real .mark-num')?.textContent, '183元');
liveRuler.classList.add('route-current-mark');
liveRuler.querySelector('.mark-real .mark-num').textContent = '184.5元';
liveRuler.querySelector('.mark-real .mark-why').textContent = '9月24日收盤・已成交。';
const comparison = liveRuler.querySelector('.story-keys span:nth-child(2)');
assert.equal(comparison?.textContent, '對 183 元 +47.05%');
comparison.textContent = '對 184.5 元 +45.86%';

// Slide 38 becomes the multiple derivation. Sources:
// wistron-forward-model.md §5 (10/15/17 scenario multiples; 15× is a media
// summary of BofA on the same 2026H2–2027H1 window, full report not obtained),
// §5 TTM table (TWSE BWIBBU_ALL 2026-09-15, trailing, different period),
// §7–§8 (what would keep or drop the high multiple), JSON sensitivity
// (−0.5pp operating margin → EPS ×0.841). 12× = 15× × 0.8 is our teaching
// stress, not a market figure; the slide says so.
const modelEps = 17.9406, liveClose = 184.5;
const impliedPe = liveClose / modelEps;
const pe40 = liveClose * 1.4 / modelEps;
assert.equal(impliedPe.toFixed(2), '10.28');
assert.equal(pe40.toFixed(2), '14.40');
assert.equal((modelEps * 12).toFixed(2), '215.29');
assert.equal((modelEps * 15).toFixed(2), '269.11');
assert.equal((15 * 0.8).toFixed(2), '12.00');
const marginCut = 16.183311376929947 / 19.236766353709182;
assert.equal(((1 - marginCut) * 100).toFixed(0), '16');
const peAxisMax = 20;
const pePos = v => (v / peAxisMax * 100).toFixed(2);
const ownMarks = [
  {pe: 10, name: '10 倍', note: '4/20 報導單點・熊', side: 'below', cls: 'rm-hist'},
  {pe: impliedPe, name: `${impliedPe.toFixed(2)} 倍`, note: '今天 184.5 元 ÷ 17.94', side: 'above2', cls: 'rm-now'},
  {pe: 12, name: '12 倍', note: '215.29 元・+16.69%', side: 'above', cls: 'rm-stress'},
  {pe: pe40, name: `${pe40.toFixed(2)} 倍`, note: '+40% 需要', side: 'below', cls: 'rm-need'},
  {pe: 15, name: '15 倍', note: '269.11 元・+45.86%', side: 'above2', cls: 'rm-source'},
];
const peerMarks = [
  {pe: 7.42, name: '緯穎 7.42', side: 'above'},
  {pe: 12.84, name: '技嘉 12.84', side: 'below'},
  {pe: 14.505, name: '緯創 14.50／廣達 14.51', side: 'above'},
  {pe: 16.25, name: '鴻海 16.25', side: 'below'},
  {pe: 19.52, name: '英業達 19.52', side: 'above'},
];
const markHtml = (m, lane) => `<span class="rm-mark ${m.cls || 'rm-peer'} rm-${m.side}${m.pe >= 17 ? ' rm-end' : ''}" style="left:${pePos(m.pe)}%"><i></i><b>${m.name}</b>${m.note ? `<small>${m.note}</small>` : ''}</span>`;
liveRuler.classList.add('route-multiple');
liveRuler.querySelector('h2').textContent = '第六步：倍數怎麼選？先寫來源，再打折，再看價格';
liveRuler.querySelector('.slide-body').innerHTML = `<div class="slide-copy">
<div class="rm-chain">
<article><span>① 來源</span><strong>15 倍</strong><small>2026-09-10 媒體轉述美銀，同一窗口 2026H2–2027H1；未取得券商全文</small></article><i>→</i>
<article class="rm-assume"><span>② 打 8 折・我們的教學假設</span><strong>15 × 0.8 ＝ 12 倍</strong><small>一半獲利落在 2027 上半年、營益率只有 3.6%；8 折不是市場共識，就是前面說的「12 倍基準」</small></article><i>→</i>
<article><span>③ 價格敏感度</span><strong>每 1 倍 ≈ 17.94 元</strong><small>倍數差 1，模型價就差一年每股獲利</small></article>
</div>
<div class="rm-ruler" role="img" aria-label="本益比刻度 0 到 20 倍。緯創同一前瞻窗口：10 倍歷史單點、9/24 收盤相當於 ${impliedPe.toFixed(2)} 倍、12 倍 215.29 元、漲四成需要 ${pe40.toFixed(2)} 倍、15 倍 269.11 元。同業 9/15 官方 TTM：緯穎 7.42、技嘉 12.84、緯創 14.50、廣達 14.51、鴻海 16.25、英業達 19.52 倍，屬過去四季獲利。">
<div class="rm-lane rm-lane-own"><em>緯創・未來四季每股 17.94 元</em><div class="rm-track">${ownMarks.map(m => markHtml(m)).join('')}</div></div>
<div class="rm-lane rm-lane-peer"><em>同業 9/15 官方 TTM<br>過去四季・不同期間</em><div class="rm-track">${peerMarks.map(m => markHtml(m)).join('')}</div></div>
<div class="rm-axis"><em></em><div>${[0, 5, 10, 15, 20].map(v => `<span style="left:${pePos(v)}%">${v} 倍</span>`).join('')}</div></div>
</div>
<div class="rm-rules">
<div class="rm-keep"><b>④ 維持 15 倍，要看到</b><span>九月營收約 370 十億元；Q3 營益率約 3.6%、歸母約 58.6%；Q4 整櫃交貨照展望</span></div>
<div class="rm-drop"><b>撤回到 12 倍以下的訊號</b><span>營益率少 0.5 個百分點（每股獲利約少 16%）；收入達標但 Q3 歸母淨利低於 159.69 億；Q4 交期下修</span></div>
</div>
<p class="rm-foot">同業是 9/15 官方 TTM，分母是過去四季獲利；緯創用的是未來四季，期間不同，不能平均後直接套用。緯穎 7.42 倍也說明：同樣做 AI 伺服器，市場不一定給 15 倍。</p>
</div>`;

// Slides 22–25: each company gets the same four-step read — life need,
// physical product, the company's place, then which factors are established,
// only hinted, or absent. Factor scores are read from the published map (the
// 9/27 rule learners take home); the Q1→Q2 operating-profit pair is read from
// the corpus quarterly table. Nothing is filled that the map scores 0.
const corpusStocks = JSON.parse(fs.readFileSync(path.join(root, '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/derived/stocks.json'), 'utf8'));
const corpusList = Array.isArray(corpusStocks) ? corpusStocks : (corpusStocks.stocks || Object.values(corpusStocks).find(Array.isArray));
const factorMax = {轉: 20, 缺: 16, 漲: 14, 財: 10};
function mapFactors(code, name) {
  const match = observerText.match(new RegExp(`${code} ${name}[^轉]{0,200}轉 (\\d+) .{0,160}? 缺 (\\d+) .{0,160}? 漲 (\\d+) .{0,160}? 財 (\\d+) `));
  assert.ok(match, `map factor card missing for ${code}`);
  return {轉: +match[1], 缺: +match[2], 漲: +match[3], 財: +match[4]};
}
const companyCards = [
  {slide: original[13], code: '3231', name: '緯創',
    path: [['需求', '你問 AI 一句'], ['產品', '整櫃 AI 伺服器'], ['公司', '系統廠組櫃交貨', '接單量？']],
    reasons: {轉: '新業務利潤未拆', 缺: '沒有供不應求數據', 漲: '沒有同規格調價', 財: '營益率 3.44%→3.74%'},
    need: `<div class="rc-need rc-seat" role="img" aria-label="Microsoft 2026 年 7 月 29 日法說：Microsoft 365 Copilot 付費席位逾 3,000 萬。這是使用端需求，不代表緯創接單。"><em>使用端需求・Microsoft 官方</em><p><strong>逾 3,000 萬</strong><span>Microsoft 365 Copilot<br>付費席位</span></p><small>FY26 Q4 法說（2026-07-29）。用的人變多，不等於緯創接到單。</small></div>`},
  {slide: original[15], code: '3017', name: '奇鋐',
    path: [['需求', '晶片太熱會降速'], ['產品', '冷板＋液冷管路'], ['公司', '散熱模組廠', '拿到多少？']],
    reasons: {轉: '液冷獲利占比未拆', 缺: '沒有缺貨數據', 漲: '反向：客戶壓價', 財: '營益率 24.51%→27.44%'},
    need: `<div class="rc-need rc-scale" role="img" aria-label="NVIDIA 官方文件：H100 SuperPOD 範例每櫃耗電逾 40 kW；GB200 NVL72 每櫃需散熱約 120 kW，採直接液冷。兩者機型不同，也不是奇鋐營收。"><em>一櫃的熱・NVIDIA 官方（同一刻度 0–120 kW）</em><div class="rc-row"><span>H100 SuperPOD 範例</span><i><u style="width:${(40 / 120 * 100).toFixed(1)}%"></u></i><b>逾 40 kW</b></div><div class="rc-row rc-hot"><span>GB200 NVL72</span><i><u style="width:100%"></u></i><b>約 120 kW・液冷</b></div><small>兩份文件、機型不同：只說明熱更集中，不是奇鋐營收倍數。</small></div>`},
  {slide: original[16], code: '2344', name: '華邦電',
    path: [['需求', '設備開機先讀韌體'], ['產品', 'NOR 快閃記憶體'], ['公司', '記憶體廠自產自賣', '報價撐多久？']],
    reasons: {轉: '舊產品報價，非新引擎', 缺: 'TrendForce 稱吃緊', 漲: 'TrendForce 預估', 財: '營益率 32.81%→48.43%'},
    need: `<div class="rc-need rc-nodata"><em>需求量</em><strong>沒有可核的跨期 NOR 需求數字</strong><small>所以這裡不畫需求趨勢；營收變化不能拿來冒充需求量。</small></div>`},
  {slide: original[18], code: '6213', name: '聯茂',
    path: [['需求', 'AI 伺服器訊號更快'], ['產品', '覆銅板 CCL'], ['公司', '材料廠賣給 PCB 廠', '高階賣多少？']],
    reasons: {轉: '升級已見，占比未拆', 缺: '原料風險≠CCL 缺貨', 漲: '自述漲價，未拆同規格', 財: '營益率 4.64%→16.03%'},
    need: null},
];
// 聯茂 2025Q4 法說簡報（2026-03）第 14 頁 Intel 列；同規格的相鄰平台合併，2026 在原表虛線框內＝公司列的預期。
const iteqLayers = [['2017', 'PCIe 3.0', 'Mid', 8, 12], ['2021', 'PCIe 4.0', 'Low', 12, 16], ['2023', 'PCIe 5.0', 'Very Low', 16, 20], ['2024', 'PCIe 5.0', 'VLL／ULL', 18, 22], ['2026 預期', 'PCIe 6.0', 'Ultra Low', 20, 24]];
companyCards[3].need = `<div class="rc-need rc-layers" role="img" aria-label="聯茂 2025 年第四季法說簡報第 14 頁，Intel 伺服器平台：${iteqLayers.map(([y, g, m, lo, hi]) => `${y} ${g}，${m} Loss 材料，${lo} 到 ${hi} 層`).join('；')}。這是平台規格，不是聯茂出貨量。"><em>板層數・聯茂法說 p14（Intel 平台，同一刻度 0–24 層）</em><div class="rc-cols">${iteqLayers.map(([y, g, m, lo, hi]) => `<div class="rc-col${y.includes('預期') ? ' rc-exp' : ''}"><i><u style="bottom:${(lo / 24 * 100).toFixed(1)}%;height:${((hi - lo) / 24 * 100).toFixed(1)}%"></u><b style="bottom:${(hi / 24 * 100).toFixed(1)}%">${lo}–${hi}</b></i><span>${y}<br>${g}<br>${m}</span></div>`).join('')}</div><small>第三行＝材料損耗等級（越低越高階）；平台規格，非聯茂出貨量；2026 為預期。</small></div>`;
const expectedScores = {'3231': {轉: 10, 缺: 0, 漲: 0, 財: 10}, '3017': {轉: 10, 缺: 0, 漲: 0, 財: 10}, '2344': {轉: 0, 缺: 8, 漲: 7, 財: 10}, '6213': {轉: 10, 缺: 0, 漲: 7, 財: 10}};
// 財 on slides 22–25: lieflat-charts F12 Dumbbell Queue, ported from the
// C8 "dumbbell queue" block of templates/basics-gallery.html (hairline track,
// hollow-before / ink-after dots, beads strung between them, values above the
// dots on their outer sides). One row per page at projection size — the
// page's own company only. Each page gets its own zero-based margin axis
// (the pages compare adjacent quarters, not companies), so the chart and its
// legend say the scale differs by page; the change itself is set in large
// type. One bead ≈ one percentage point gained. Static port: no reveal
// animation.
const f12Rows = companyCards.map(card => {
  const q = corpusList.find(s => String(s.code) === card.code)?.quarterly_financials;
  assert.ok(q?.q1 && q?.q2, `quarterly data missing for ${card.code}`);
  return [card.code, card.name, q.q1.operating_margin_pct, q.q2.operating_margin_pct];
});
const f12Rnd = (i, k) => Math.abs(((i * 73856093) ^ (k * 19349663)) % 1000) / 1000;
const f12AxisMax = {'3231': 5, '3017': 35, '2344': 55, '6213': 20};
function dumbbellQueue(current) {
  const INK = '#29231e', PAPER = '#f4eee1', MUTED = '#8f857a', FAINT = '#a89e92', X0 = 50, X1 = 250, y = 44;
  const max = f12AxisMax[current];
  const mapX = v => X0 + v / max * (X1 - X0);
  const i = f12Rows.findIndex(r => r[0] === current);
  const [, name, was, now] = f12Rows[i];
  assert.ok(was >= 0 && now < max && now >= was, 'F12 axis/direction assumption broken');
  const delta = (Number(now.toFixed(2)) - Number(was.toFixed(2))).toFixed(2);
  assert.ok(Math.abs(delta - (now - was)) < 0.011, 'F12 delta rounding drifted');
  const xa = mapX(was), xb = mapX(now), n = Math.round(now - was);
  const parts = [`<line x1="${X0 - 8}" y1="${y}" x2="${X1 + 8}" y2="${y}" stroke="#d9cfc0" stroke-width="1.2"/>`,
    ...[X0, X1].map(x => `<line x1="${x}" y1="${y - 5}" x2="${x}" y2="${y + 5}" stroke="#c9bca9" stroke-width="1"/>`)];
  for (let k = 0; k < n; k++) {
    const t = (k + .5) / n;
    parts.push(`<circle cx="${(xa + t * (xb - xa)).toFixed(1)}" cy="${(y + (f12Rnd(k + 1, i + 3) - .5) * 5).toFixed(1)}" r="${(2.2 + f12Rnd(k + 2, i + 4) * 1.2).toFixed(2)}" fill="${MUTED}" opacity=".85"/>`);
  }
  parts.push(`<circle cx="${xa.toFixed(1)}" cy="${y}" r="7" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>`, `<circle cx="${xb.toFixed(1)}" cy="${y}" r="7.5" fill="${INK}"/>`);
  parts.push(`<text x="${(xa - 11).toFixed(1)}" y="${y - 12}" font-size="17" font-weight="700" fill="${FAINT}" text-anchor="end">${was.toFixed(2)}%</text>`);
  parts.push(`<text x="${(xb + 11).toFixed(1)}" y="${y - 12}" font-size="24" font-weight="800" fill="${INK}">${now.toFixed(2)}%</text>`);
  parts.push(`<text x="${X0}" y="${y + 24}" font-size="15" font-weight="600" fill="${MUTED}" text-anchor="middle">0%</text><text x="${X1}" y="${y + 24}" font-size="15" font-weight="600" fill="${MUTED}" text-anchor="middle">${max}%</text>`);
  parts.push(`<text x="${(X0 + X1) / 2}" y="${y + 47}" font-size="15" font-weight="600" fill="${MUTED}" text-anchor="middle">空心 Q1・實心 Q2・一珠≈1 百分點</text><text x="${(X0 + X1) / 2}" y="${y + 67}" font-size="14" font-weight="600" fill="${MUTED}" text-anchor="middle">本頁刻度 0–${max}%，各頁不同，不跨頁比長短</text>`);
  return `<div class="rc-f12"><p class="rc-f12-head"><em>財・營益率 2026 Q1→Q2</em><strong>+${delta} 個百分點</strong></p><svg viewBox="0 0 340 118" role="img" aria-label="${name} 2026 年營業利益率：第一季 ${was.toFixed(2)}%、第二季 ${now.toFixed(2)}%，增加 ${delta} 個百分點。本頁刻度 0 到 ${max}%，四家公司頁刻度不同，不能跨頁比長短。">${parts.join('')}</svg></div>`;
}
for (const card of companyCards) {
  const scores = mapFactors(card.code, card.name);
  assert.deepEqual(scores, expectedScores[card.code], `map scores changed for ${card.code}; recheck the panel wording`);
  const stock = corpusList.find(s => String(s.code) === card.code);
  const [q1, q2] = [stock?.quarterly_financials?.q1, stock?.quarterly_financials?.q2];
  assert.ok(q1 && q2, `quarterly data missing for ${card.code}`);
  assert.equal(`營益率 ${q1.operating_margin_pct.toFixed(2)}%→${q2.operating_margin_pct.toFixed(2)}%`, card.reasons.財, `margin text drifted for ${card.code}`);
  const state = f => scores[f] === factorMax[f] ? ['rc-full', '已成立'] : scores[f] > 0 ? ['rc-part', '待驗'] : ['rc-none', '無證'];
  const factorHtml = ['轉', '缺', '漲', '財'].map(f => {
    const [cls, word] = state(f);
    return `<div class="rc-f ${cls}"><b>${f}</b><i><u style="width:${(scores[f] / factorMax[f] * 100).toFixed(0)}%"></u></i><span>${word} ${scores[f]}／${factorMax[f]}</span><small>${card.reasons[f]}</small></div>`;
  }).join('');
  const left = `<div class="route-co-left"><ol class="rc-path">${card.path.map(([k, v, q]) => `<li><b>${k}</b><span>${v}${q ? `<em>${q}待驗</em>` : ''}</span></li>`).join('')}</ol>
<div class="rc-factors" role="img" aria-label="${card.name}四因子：${['轉', '缺', '漲', '財'].map(f => `${f} ${scores[f]}／${factorMax[f]} ${state(f)[1]}，${card.reasons[f]}`).join('；')}（產業地圖 9/27 規則）。">${factorHtml}</div>${card.code === '3231' ? '<p class="rc-legend">已成立＝已公布數字證實；待驗＝有展望還沒證實；無證＝目前找不到證據（地圖記 0 分）。</p>' : ''}</div>`;
  const f12 = dumbbellQueue(card.code);
  const evidence = `<div class="rc-evidence${card.code === '2344' ? ' rc-need-only' : ''}">${card.need}${card.code === '2344' ? '' : f12}</div>`;
  card.slide.classList.add('route-co-slide', `route-co-${card.code}`);
  const figure = card.slide.querySelector('figure');
  figure.querySelector('figcaption').insertAdjacentHTML('beforebegin', evidence);
  if (card.code === '2344') {
    const row = document.createElement('div');
    row.className = 'rc-nor-row';
    row.innerHTML = left;
    row.firstElementChild.insertAdjacentHTML('beforeend', f12);
    figure.before(row);
    row.append(figure);
  } else {
    card.slide.querySelector('.slide-copy').insertAdjacentHTML('beforeend', left);
  }
}

// Slides 23–25 keep the 9/16 valuation demo, but a bare 9/16 gap reads like
// room still open on 9/29. The out node shows the same model price against the
// 9/16 and 9/24 official closes (TWSE STOCK_DAY), labelled demo vs look-back.
const gapPct = (model, close) => `+${((model / close - 1) * 100).toFixed(2)}%`;
const lookbacks = [
  {slide: original[15], oldVal: '+28.24%', model: 4071.49, closes: [3175, 3555],
    foot: [' 收盤 9/16 為 3,175 元、9/24 為 3,555 元，同一模型價 4,071.49 元。', 'append']},
  {slide: original[16], oldVal: '39.30–40.41%', model: 241.408, diluted: [235.42, 237.29], closes: [169, 171.5],
    modelNode: ['241.41 元／+42.84%', '模型價 241.41 元'],
    foot: [' 未稀釋空間 9/16 +42.84%、9/24 +40.76%（收 169→171.50 元）。', 'append']},
  {slide: original[18], oldVal: '+25.30%', model: 689.17, closes: [550, 595],
    modelNode: ['689 元 對 550 元', '模型價 689.17 元'],
    foot: ['；9/24 收盤 595 元時需重新算估值分。', `；9/16 收 550、9/24 收 595，研究分 ${lmLookback.from}→${lmLookback.to}。`]},
];
for (const lb of lookbacks) {
  const meta = lb.slide.querySelector('.meta');
  assert.equal(meta.textContent, '9/29 臺北場 · 9/16 收盤估值示範（新版研究排序見第 24 頁）');
  meta.textContent = '9/29 臺北場 · 9/16 估值示範＋9/24 收盤回看（研究排序見第 27–29 頁）';
  const out = lb.slide.querySelector('.story-chain .sc-node.out .sc-val');
  assert.equal(out?.textContent, lb.oldVal, 'look-back target moved');
  const [c16, c24] = lb.closes;
  const range = close => lb.diluted.map(v => ((v / close - 1) * 100).toFixed(2)).join('–') + '%';
  const then = lb.diluted ? range(c16) : gapPct(lb.model, c16);
  const now = lb.diluted ? range(c24) : gapPct(lb.model, c24);
  assert.equal(then, lb.oldVal.replace(/^\+?/, lb.diluted ? '' : '+'), `9/16 gap no longer reproduces for ${lb.oldVal}`);
  out.innerHTML = `<span class="lb-then">9/16 示範 ${then}</span><span class="lb-now">9/24 回看 ${now}</span>`;
  if (lb.modelNode) {
    const node = [...lb.slide.querySelectorAll('.story-chain .sc-val')].find(n => n.textContent === lb.modelNode[0]);
    assert.ok(node, `model node missing: ${lb.modelNode[0]}`);
    node.textContent = lb.modelNode[1];
  }
  const foot = lb.slide.querySelector('.sc-foot');
  if (lb.foot[1] === 'append') foot.insertAdjacentText('beforeend', lb.foot[0]);
  else {
    assert.ok(foot.innerHTML.includes(lb.foot[0]), 'foot clause moved');
    foot.innerHTML = foot.innerHTML.replace(lb.foot[0], () => lb.foot[1]);
  }
}
assert.equal(gapPct(241.408, 169), '+42.84%');
assert.equal(gapPct(241.408, 171.5), '+40.76%');

for (const item of order) {
  const slide = item === 'heuristic' ? heuristic : item === 'competitors' ? competitors : item === 'stages' ? stages : item === 3 ? realK : original[item - 1];
  assert.ok(slide, `missing slide ${item}`);
  slide.dataset.routeSource = String(item);
  slide.hidden = true;
  slide.inert = true;
  main.insertBefore(slide, controls);
}

// Source-deck page numbers are not the shorter on-stage page numbers.
const routeSlides = [...main.querySelectorAll('[data-slide]')];
let fixedReferences = 0;
for (const slide of routeSlides) {
  const walker = document.createTreeWalker(slide, dom.window.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const [oldText, newText] of [
      ['新版研究排序見第 24 頁', '新版研究排序見第 29 頁'],
      ['同股 5 月新公告，見第 40 頁', '同股 5 月財報更新；第 10 頁再看獲利分母'],
      ['同股 4 月獲利公告見第 41 頁', '同股 4 月才公布獲利；這則漲價先反映了多少？'],
    ]) if (node.nodeValue.includes(oldText)) { node.nodeValue = node.nodeValue.replace(oldText, newText); fixedReferences++; }
    node.nodeValue = node.nodeValue.replace('這則漲價先反映了多少？。', '這則漲價先反映了多少？');
  }
}
// Five former references are now set explicitly (the example-only meta, the
// live Wistron intro and the three 9/24 look-back metas on slides 23–25), so
// the remaining source references total two.
assert.ok(fixedReferences >= 2, `expected route page references to update, got ${fixedReferences}`);

const style = document.createElement('style');
style.textContent = `
.route-heuristic{background:#f5f0e4;color:#211d19}
.route-watch .watch-table{font-size:clamp(18px,1.5vw,21px)!important}.route-watch .watch-table td{padding-top:12px!important;padding-bottom:12px!important}.route-watch .watch-table th{font-size:16px!important}.route-watch .wr-flow span{font-size:18px!important}
.route-price-teaser .slide-copy{width:100%;max-width:none}.route-p-setup{display:flex;gap:18px;align-items:baseline;font-size:clamp(19px,2vw,27px);border-bottom:1px solid #b9a997;padding-bottom:10px}.route-p-setup strong{font-size:clamp(27px,3vw,40px);color:#a44b34}.route-p-setup span:last-child{margin-left:auto;color:#6c6257}.route-p-chart{position:relative;height:clamp(145px,19vh,205px);margin:22px 22px 7px;border-bottom:3px solid #433a30}.route-p-axis{position:absolute;left:0;right:0;bottom:-5px;display:flex;justify-content:space-between}.route-p-axis i{height:12px;border-left:2px solid #786b5d}.route-p-fill{position:absolute;left:20.4%;width:70.4%;bottom:0;height:27px;background:linear-gradient(90deg,#e5d0bc,#aa5039);opacity:.85}.route-p-marker{position:absolute;bottom:34px;transform:translateX(-50%);text-align:center;min-width:160px}.route-p-marker:after{content:'';display:block;height:30px;width:2px;background:#a44b34;margin:6px auto -34px}.route-p-marker b{display:block;font:700 clamp(31px,3.7vw,53px)/1 Georgia,serif}.route-p-marker span{display:block;font-size:clamp(14px,1.2vw,18px);white-space:nowrap}.route-p-now{left:20.4%;color:#302821}.route-p-base{left:46.1%;color:#8c4938}.route-p-high{left:90.8%;color:#a44b34}.route-p-answers{display:grid;grid-template-columns:1fr 1.18fr 1fr;gap:16px;margin-top:13px}.route-p-answers article{border-top:4px solid #a44b34;background:#faf7ef;padding:13px 18px;min-height:117px}.route-p-answers b{display:block;color:#a44b34;font-size:clamp(17px,1.7vw,23px)}.route-p-answers span{font-size:clamp(17px,1.5vw,21px);line-height:1.42}.route-p-foot{font-size:clamp(16px,1.35vw,19px);margin:14px 0 0;color:#5d544b}.route-p-threshold{display:grid;grid-template-columns:1.2fr .8fr 1.2fr;gap:12px;align-items:center;margin-top:12px;background:#29231e;color:#fff;padding:12px 18px;font-size:clamp(16px,1.5vw,21px)}.route-p-threshold b{font-size:clamp(19px,2vw,27px)}.route-p-threshold span{border-left:1px solid #b39b89;padding-left:16px}.route-p-threshold strong{display:block;color:#f0b99c}.route-map-link{font-size:18px;margin:3px 0 0;border-top:1px solid #a6533b;padding-top:5px}.route-map-link a,.route-ruler-link{color:#a44b34;font-weight:700}.route-ruler-link{display:block;margin-top:12px}
@media(max-width:1100px){.route-p-threshold{grid-template-columns:1.35fr .85fr 1.2fr;gap:7px;padding:10px 12px}.route-p-threshold b{font-size:18px}.route-p-threshold span{padding-left:9px}.route-p-threshold strong{font-size:16px}}
.route-ruler-choice .slide-copy,.route-pe-bridge .slide-copy{width:100%;max-width:none}.route-ruler-flow{display:grid;grid-template-columns:1fr 45px 1fr 45px 1fr;gap:13px;align-items:stretch;margin-top:36px}.route-ruler-flow article{background:#faf7ef;border-top:6px solid #a44b34;min-height:315px;padding:22px 26px;display:flex;flex-direction:column}.route-ruler-flow article:nth-of-type(3){border-color:#315f56}.route-ruler-flow i{align-self:center;font-size:48px;color:#a44b34;font-style:normal}.route-ruler-step{font-size:19px;color:#6c6257}.route-ruler-flow strong{font:700 clamp(39px,4.5vw,62px)/1.2 Georgia,'Noto Serif TC',serif;margin-top:25px}.route-ruler-flow b{font:700 34px/1.2 Georgia,serif;color:#a44b34;margin-top:auto}.route-ruler-flow article:nth-of-type(3) b{color:#315f56}.route-ruler-flow p{font-size:21px;margin:7px 0 0}.route-ruler-reading{display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px;margin:18px 0}.route-ruler-reading span{font-size:19px;border-bottom:1px solid #b9a997;padding:8px}.route-ruler-choice-foot{font-size:23px;margin:22px 0}.route-pe-equation{display:grid;grid-template-columns:1fr 43px 1fr 43px 1.12fr;gap:13px;align-items:stretch;margin-top:45px}.route-pe-equation article{background:#faf7ef;border-top:6px solid #a44b34;padding:25px 24px;min-height:290px;display:flex;flex-direction:column}.route-pe-equation article.result{background:#29231e;color:#fff}.route-pe-equation article>span{font-size:22px}.route-pe-equation strong{font:700 clamp(34px,3.6vw,51px)/1.24 Georgia,'Noto Serif TC',serif;margin:auto 0}.route-pe-equation small{font-size:18px;color:#6c6257}.route-pe-equation .result small{color:#ebd4c6}.route-pe-equation i{align-self:center;font:700 48px/1 Georgia,serif;color:#a44b34}.route-pe-questions{display:grid;grid-template-columns:auto 1fr;gap:15px 20px;border-top:1px solid #b9a997;margin-top:27px;padding-top:18px;font-size:22px}.route-pe-questions b{color:#a44b34}.route-pe-questions span{border-bottom:1px solid #d8cdbd}
.route-nor-diagram figure.ink{max-width:1200px;margin:12px auto}.route-nor-diagram figure.ink svg{display:block;width:100%;max-height:min(470px,calc(100vh - 380px));background:#fbfaf5;border-top:1px solid #b9a997;border-bottom:1px solid #b9a997}.route-nor-diagram figure.ink figcaption{font-size:17px;color:#675c50;padding-top:6px}
.route-competitors{background:#f5f0e4;color:#211d19}.route-c-intro{display:flex;align-items:center;gap:9px;margin:8px 0 14px;font:600 18px/1.2 system-ui,sans-serif}.route-c-intro b{background:#e4d4bf;padding:6px 10px}.route-c-intro span{color:#a94e38}.route-c-intro small{margin-left:auto;font-size:14px;color:#675c50}.route-c-body{display:grid;grid-template-columns:38% 1fr;gap:25px}.route-c-head{font:700 17px/1.2 system-ui,sans-serif;color:#6b5a4b;letter-spacing:.06em;border-bottom:2px solid #ad513b;padding-bottom:7px;margin-bottom:8px}.route-c-leaders article{background:#faf7ef;border-left:5px solid #ad513b;padding:11px 13px;margin-bottom:9px}.route-c-leaders article div{display:flex;justify-content:space-between;align-items:baseline}.route-c-leaders article strong{font-size:26px}.route-c-leaders article b{font:700 39px/1 Georgia,serif;color:#a94e38}.route-c-leaders article p{font-size:16px;line-height:1.4;margin:4px 0 0}.route-c-leaders em{font-style:normal;font-weight:750;color:#a94e38}.route-c-counter{font-size:16px;line-height:1.4;border-top:1px solid #b9a997;padding-top:10px;margin:11px 0 0}.route-c-challengers article{display:grid;grid-template-columns:170px 80px 1fr;align-items:center;gap:11px;border-bottom:1px solid #d1c3b2;min-height:64px}.route-c-name{font-size:17px;font-weight:700}.route-c-name span{float:right;color:#a94e38;font:700 22px/1 Georgia,serif}.route-c-bar{height:10px;background:#e0d7cb}.route-c-bar i{display:block;height:100%;background:#aa513a}.route-c-story{display:flex;flex-direction:column;gap:2px;font-size:15px;line-height:1.25}.route-c-story strong{font-weight:700}.route-c-story span{color:#665b50}.route-c-foot{font-size:18px;margin:13px 0 0;padding-top:10px;border-top:1px solid #b9a997}
.route-heuristic .slide-body{display:block}
.route-h-intro{font-size:clamp(19px,1.9vw,26px);margin:10px 0 22px;color:#6c6257}
.route-h-bar{display:flex;width:100%;height:39px;border:1px solid #b9a997;margin-bottom:9px;font:700 18px/39px system-ui,sans-serif;text-align:center}
.route-h-bar span:nth-child(1){width:50%;background:#ac5038;color:#fff}
.route-h-bar span:nth-child(2){width:30%;background:#dfb396;color:#231d18;border-left:2px solid #f5f0e4}
.route-h-bar span:nth-child(3){width:20%;background:#e9dfcf;border-left:2px solid #f5f0e4}
.route-h-grid{display:grid;grid-template-columns:5fr 3fr 2fr;border-top:1px solid #a99b8a;border-bottom:1px solid #a99b8a}
.route-h-grid article{padding:20px 22px 22px 0;min-width:0;display:flex;flex-direction:column}
.route-h-grid article+article{padding-left:22px;border-left:1px solid #b9a997}
.route-h-num{font:600 clamp(34px,4vw,58px)/1 Georgia,serif;color:#a84e36}
.route-h-label{font:700 17px/1.3 system-ui,sans-serif;color:#855d4c;margin-top:4px}
.route-h-grid h3{font:700 clamp(23px,2.3vw,31px)/1.28 Georgia,'Noto Serif TC',serif;margin:16px 0 9px}
.route-h-grid p{font-size:clamp(17px,1.6vw,22px);line-height:1.6;margin:0 0 17px}
.route-h-grid strong{margin-top:auto;font-size:17px;color:#a34d36;border-top:2px solid #a34d36;padding-top:10px}
.route-h-example{display:flex;gap:13px;align-items:center;flex-wrap:wrap;font-size:clamp(16px,1.55vw,21px);padding:20px 0 0}
.route-h-example span{background:#231d18;color:#fff;padding:5px 10px}
.route-h-example b{font-weight:600}.route-h-example i{font-style:normal;color:#a84e36}
.route-game-intro .slide-body{display:grid;grid-template-columns:minmax(0,1fr) 285px;gap:28px;align-items:stretch}.route-game-board{display:flex;flex-direction:column;gap:20px}.route-game-setup{background:#f9f7ef;border:1px solid #cdbfac;padding:24px 28px}.route-game-number{font:700 clamp(45px,5vw,72px)/1 Georgia,serif;color:#a44b34}.route-game-split{display:flex;height:58px;margin-top:18px;color:#fff;font-size:20px}.route-game-split b{width:50%;display:flex;align-items:center;padding:0 20px}.route-game-split b:first-child{background:#a44b34}.route-game-split b:last-child{background:#315f56}.route-game-roles{display:grid;grid-template-columns:1fr 1fr;gap:17px}.route-game-roles article{border-top:3px solid #a44b34;padding:12px 6px 4px}.route-game-roles article+article{border-color:#315f56}.route-game-roles b{font-size:25px}.route-game-roles p{font-size:20px;line-height:1.45;margin:9px 0}.route-game-roles strong{color:#a44b34}.route-game-price{border-left:5px solid #a44b34;background:#ece2d5;padding:14px 19px;display:flex;flex-direction:column;gap:4px}.route-game-price span{font-size:24px;letter-spacing:.18em;color:#a44b34}.route-game-price b{font-size:22px}.route-game-price small{font-size:16px;color:#655a4d}.route-game-loop{margin-top:auto;display:flex;align-items:center;gap:8px;border-top:1px solid #cdbfac;padding-top:18px}.route-game-loop span{flex:1;text-align:center;border:1px solid #bda996;padding:11px 4px;font-size:18px;font-weight:650}.route-game-loop i{font-style:normal;font-size:24px;color:#a44b34}.route-game-join{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;border:1px solid #cdbfac;background:#f9f7ef;padding:20px}.route-game-join img{width:235px;height:235px;image-rendering:pixelated}.route-game-join strong{font-size:27px}.route-game-join span{font-size:18px}.route-game-join a{color:#fff;background:#24201b;text-decoration:none;font-size:17px;padding:10px 13px}
.route-real-k{background:#f5f0e4;color:#211d19}.route-k-head{display:flex;justify-content:space-between;gap:18px;font-size:18px;margin:4px 0 7px}.route-k-head span{color:#6c6257}.route-k-chart{display:block;width:100%;max-height:min(520px,calc(100vh - 370px));background:#fbfaf5;border-top:1px solid #b9a997;border-bottom:1px solid #b9a997}.route-k-events{display:flex;gap:7px;margin-top:10px;align-items:center}.route-k-events span{flex:1;border-right:1px solid #b9a997;padding:0 8px;font-size:17px}.route-k-events span:first-child{padding-left:0}.route-k-events a{background:#a84e36;color:#fff;padding:8px 12px;text-decoration:none;font-size:17px;white-space:nowrap}.route-k-bottom{font-size:20px;margin:12px 0 4px}.route-k-src{display:block;font-size:12px;color:#71665a}
.route-heuristic .route-h-grid article{padding-top:12px;padding-bottom:14px}.route-heuristic .route-h-grid h3{margin:8px 0 5px}.route-heuristic .route-h-grid p{line-height:1.45;margin-bottom:11px}.route-heuristic .route-h-example{padding-top:10px}
.route-c-body{height:clamp(390px,calc(100vh - 350px),650px)}.route-c-leaders,.route-c-challengers{display:flex;flex-direction:column}.route-c-leaders article{flex:1;display:flex;flex-direction:column;justify-content:center}.route-c-leaders article p,.route-c-counter{font-size:clamp(17px,1.05vw,21px)}.route-c-challengers article{flex:1;min-height:0}.route-c-name{font-size:clamp(17px,1.05vw,21px)}.route-c-story{font-size:clamp(16px,.95vw,19px)}.route-c-bar{height:14px}
.route-owner-trade .slide-body.has-figure{display:block}.route-owner-trade figure.ink{width:100%;max-width:none;margin:0!important}.route-owner-trade figure.ink svg{display:block;width:100%;max-height:min(650px,calc(100vh - 245px));margin:auto}.route-owner-trade figure.ink figcaption{display:flex;gap:8px;flex-wrap:wrap;align-items:baseline;border-top:1px solid #cfc3b2;padding-top:6px;margin-top:2px;font-size:16px;color:#5c534a}.route-owner-trade figure.ink figcaption b{font-size:20px;color:#a44b34;font-weight:650}.route-owner-trade figure.ink figcaption span{font-size:15px}
.route-market-stages{background:#f5f0e4;color:#211d19}.stage-grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:12px}.stage-panel{border-top:3px solid #ae563d;background:#faf7ef;padding:11px 17px 13px}.stage-panel h3{font:700 clamp(20px,2vw,28px)/1.25 Georgia,'Noto Serif TC',serif;margin:0 0 6px}.stage-stat{display:flex;gap:8px;justify-content:space-between;align-items:baseline;flex-wrap:wrap}.stage-stat b{font-size:19px;color:#a44b34}.stage-stat span{font-size:17px;color:#315f56}.stage-panel svg{display:block;width:100%;max-height:min(340px,calc(100vh - 410px));margin:5px auto 0}.stage-panel p{font-size:18px;margin:2px 0 0}.stage-book-line{display:flex;gap:16px;align-items:center;border-top:1px solid #b9a997;margin:12px 0 7px;padding-top:10px;font-size:18px}.stage-book-line strong{background:#231d18;color:#fff;white-space:nowrap;padding:6px 10px}.route-market-stages small{font-size:13px;color:#6c6257}
.route-real-k:not([hidden]) .route-event-mark{animation:routeMarkIn .42s ease-out both;animation-delay:calc(.12s + var(--event-order)*.16s)}
.route-market-stages:not([hidden]) .route-stage-candle{animation:routeCandleIn .38s ease-out both;animation-delay:calc(.08s + var(--candle-order)*.07s)}
@keyframes routeMarkIn{from{opacity:0}to{opacity:1}}
@keyframes routeCandleIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
body.deck .route-current-mark .mark-real{left:61.5%}
@media(max-height:800px){.route-game-board{gap:11px;justify-content:space-around}.route-game-loop{margin-top:0}.route-game-setup{padding:10px 18px}.route-game-number{font-size:clamp(39px,4.2vw,60px)}.route-game-split{height:46px;margin-top:10px;font-size:18px}.route-game-roles{gap:12px}.route-game-roles article{padding:8px 5px 2px}.route-game-roles b{font-size:22px}.route-game-roles p{font-size:17px;line-height:1.3;margin:5px 0}.route-game-price{padding:10px 15px}.route-game-price span{font-size:20px}.route-game-price b{font-size:20px}.route-game-price small{font-size:15px}.route-game-loop{padding-top:9px}.route-game-loop span{padding:5px 3px;font-size:16px}.route-game-join{gap:9px;padding:15px}.route-game-join img{width:205px;height:205px}}
@media(max-height:780px){body.deck .route-heuristic .route-h-intro{font-size:19px;line-height:1.32;margin:5px 0 8px}body.deck .route-heuristic .route-h-grid article{padding-top:7px;padding-bottom:8px}body.deck .route-heuristic .route-h-grid h3{margin:5px 0 3px}body.deck .route-heuristic .route-h-grid p{line-height:1.34;margin-bottom:6px}body.deck .route-heuristic .route-h-grid strong{padding-top:6px}body.deck .route-heuristic .route-h-example{padding-top:5px}}
@media(max-height:740px){body.deck .factor929.case .f929-case-takeaway{margin:4px 0 2px;padding:4px 9px;font-size:16px;line-height:1.32}body.deck .factor929.case .f929-case-source{margin-bottom:0}}
@media(max-width:800px){.route-h-grid{grid-template-columns:1fr}.route-h-grid article,.route-h-grid article+article{padding:14px 0;border-left:0}.route-h-grid article+article{border-top:1px solid #b9a997}.route-h-bar{height:30px;line-height:30px;font-size:14px}.route-h-grid h3{margin:8px 0}.route-h-example{padding-top:10px}.route-game-intro .slide-body{grid-template-columns:1fr}.route-game-roles{grid-template-columns:1fr}.route-game-join{display:none}.route-c-body{grid-template-columns:1fr}.route-c-intro{flex-wrap:wrap}.route-c-intro small{margin-left:0}.route-c-challengers article{grid-template-columns:155px 70px 1fr}}
@media(max-width:600px){
 body.deck .factor929-ranking .score-two-col{display:flex;flex-direction:column;gap:8px}
 body.deck .factor929-ranking .score-two-col table{display:block;width:100%;min-width:0;border-collapse:separate;border-spacing:0 7px}
 body.deck .factor929-ranking .score-two-col thead{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
 body.deck .factor929-ranking .score-two-col tbody{display:grid;gap:7px}
 body.deck .factor929-ranking .score-two-col tr{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'direction rank' 'company score';align-items:baseline;column-gap:10px;padding:8px 10px;background:#faf7ef;border:1px solid #d8cdbb;border-left:3px solid #a6533b}
 body.deck .factor929-ranking .score-two-col td{display:block;min-width:0;padding:2px 0!important;border:0;font-size:16px!important;line-height:1.3;overflow-wrap:anywhere}
 body.deck .factor929-ranking .score-two-col td:nth-child(1){grid-area:rank;text-align:right;color:#675c50;font-size:13px!important;white-space:nowrap}
 body.deck .factor929-ranking .score-two-col td:nth-child(1)::before{content:'名次 ';color:#786b5d;font-weight:400}
 body.deck .factor929-ranking .score-two-col td:nth-child(2){grid-area:direction;font-weight:700}
 body.deck .factor929-ranking .score-two-col td:nth-child(2)::before{content:'方向　';color:#786b5d;font-size:12px;font-weight:500}
 body.deck .factor929-ranking .score-two-col td:nth-child(3){grid-area:company;color:#675c50;font-size:14px!important}
 body.deck .factor929-ranking .score-two-col td:nth-child(3)::before{content:'代表公司　';color:#786b5d;font-size:12px}
 body.deck .factor929-ranking .score-two-col td:nth-child(4){grid-area:score;text-align:right;color:#315f56;font-weight:750;white-space:nowrap}
 body.deck .factor929-ranking .score-two-col td:nth-child(4)::before{content:'總分／轉　';color:#786b5d;font-size:12px;font-weight:500}
 body.deck .factor929-ranking .f929-ranking-note{display:block;font-size:15px;line-height:1.4;padding:10px;margin-top:10px}
 body.deck .factor929-ranking .f929-ranking-note b{display:block;white-space:normal;margin-bottom:3px}
 body.deck .factor929-ranking .slide-copy>p.calc{font-size:14px;line-height:1.45}
 body.deck .factor929-close .f929-close-grid{grid-template-columns:minmax(0,1fr);gap:10px}
 body.deck .factor929-close .f929-close-grid article{min-height:0;padding:13px 15px}
 body.deck .factor929-close .f929-close-grid b{font-size:22px}
 body.deck .factor929-close .f929-close-grid p{font-size:15px;line-height:1.4;margin:5px 0 8px}
 body.deck .factor929-close .f929-close-grid a{display:inline-block;font-size:15px;line-height:1.35;overflow-wrap:anywhere}
 body.deck .factor929-close .f929-close-qr{display:grid;grid-template-columns:88px minmax(0,1fr);gap:11px;align-items:start;margin-top:12px}
 body.deck .factor929-close .f929-close-qr img{width:88px;height:88px;object-fit:contain}
 body.deck .factor929-close .f929-close-qr>div{min-width:0;font-size:14px;line-height:1.4;overflow-wrap:anywhere}
 body.deck .factor929-close .f929-close-qr>div>b{font-size:17px}
body.deck .factor929-close .f929-close-qr>div>p{font-size:13px;line-height:1.4;margin:5px 0;overflow-wrap:anywhere}
}
/* One concrete human need → AI handoff → payment proof. The horizontal chain
   uses its real arrows as connectors; it avoids the vertical staircase's
   oversized gaps on this three-step page. */
body.deck .route-human-need .slide-copy:has(.story-chain){display:flex;flex-direction:column;justify-content:center;max-width:none;columns:auto;min-height:0}
body.deck .route-human-need .story-chain{display:grid;grid-template-columns:minmax(0,1fr) 42px minmax(0,1fr) 42px minmax(0,1fr);gap:10px;align-items:stretch;flex:none;margin:24px 0 20px}
body.deck .route-human-need .story-chain .sc-node{display:flex;flex-direction:column;justify-content:center;gap:12px;min-width:0;min-height:150px;padding:18px 20px;border:1px solid #c9bca9;border-left:4px solid #756c60;background:#faf7ef}
body.deck .route-human-need .story-chain .sc-key{font-size:clamp(16px,1.2vw,21px);line-height:1.25;color:#6b6257}
body.deck .route-human-need .story-chain .sc-val{font-size:clamp(22px,2vw,29px);line-height:1.3;overflow-wrap:anywhere}
body.deck .route-human-need .story-chain .sc-node.out{border-color:#24201b;background:#24201b;color:#f4eee1}
body.deck .route-human-need .story-chain .sc-node.out .sc-key{color:#dfcdb8}
body.deck .route-human-need .story-chain .sc-op{display:flex;align-items:center;justify-content:center;color:#a44b34;font-size:34px;line-height:1}
body.deck .route-human-need .sc-foot{max-width:none;margin:0;border-left:4px solid #a44b34;padding:9px 14px;font-size:clamp(18px,1.45vw,23px);line-height:1.45}
body.deck .route-human-need .slide-copy:has(.story-chain) .note{margin-top:12px}
/* Turn the life-to-payment bridge into a spoken sequence with one evidence
   anchor; the thin rules and one dark proof field replace three equal cards. */
body.deck .route-human-need .slide-copy:has(.human-story){display:flex;flex-direction:column;justify-content:flex-start;max-width:none;columns:auto;min-height:0;gap:20px;margin-top:30px}
body.deck .human-story{display:grid;grid-template-columns:1.08fr 42px .82fr 42px 1.08fr;align-items:stretch;min-height:270px;border-top:1px solid #b9a997;border-bottom:1px solid #b9a997;padding:18px 0}
body.deck .hs-friction,body.deck .hs-tool{display:flex;flex-direction:column;justify-content:center;gap:10px;padding:10px 22px}
body.deck .hs-friction{border-left:4px solid #a44b34}
body.deck .hs-step{font-size:clamp(15px,1.15vw,19px);font-weight:700;letter-spacing:.04em;color:#75695d}
body.deck .hs-friction>b{font-size:clamp(23px,2vw,30px);line-height:1.2}
body.deck .hs-friction small,body.deck .hs-tool small{font-size:clamp(15px,1.25vw,19px);color:#6c6257}
body.deck .hs-arrow{display:flex;align-items:center;justify-content:center;color:#a44b34;font-size:34px}
body.deck .hs-tool{border-left:1px solid #b9a997}
body.deck .hs-tool strong{font-size:clamp(29px,3.1vw,46px);line-height:1.15;color:#a44b34}
body.deck .hs-proof{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:17px 24px;background:#24201b;color:#f4eee1}
body.deck .hs-proof .hs-step{color:#d5c3ae}
body.deck .hs-proof>strong{font:700 clamp(46px,5vw,68px)/.95 Georgia,'Noto Serif TC',serif;letter-spacing:-.04em;color:#f4eee1}
body.deck .hs-proof>strong span{font-size:.48em;margin-left:4px}
body.deck .hs-proof>b{font-size:clamp(18px,1.5vw,22px)}
body.deck .human-outcome{display:grid;grid-template-columns:auto 34px 1fr auto;align-items:center;gap:10px;border-left:4px solid #a44b34;padding:3px 12px;font-size:clamp(17px,1.45vw,22px)}
body.deck .human-outcome i{font-style:normal;color:#a44b34;font-size:27px}
body.deck .human-outcome>b{font-size:clamp(20px,1.8vw,27px)}
body.deck .human-outcome small{font-size:14px;color:#75695d}
body.deck .human-infra{display:block;width:min(100%,1040px);height:118px;margin:12px auto 0;flex:none}
body.deck .route-negative-return{color:#315f56!important}
/* Show market research as a narrowing path from universe to a testable list. */
body.deck .route-research-funnel .slide-copy{width:100%;max-width:none;columns:auto}
body.deck .route-research-funnel .funnel-rail{display:flex;flex:0 0 clamp(410px,calc(100vh - 310px),458px);width:min(100%,1040px);height:clamp(410px,calc(100vh - 310px),458px);flex-direction:column;justify-content:space-evenly;align-items:center;gap:6px;margin:12px auto 14px}
body.deck .route-research-funnel .fn-row{width:100%;display:grid;grid-template-columns:minmax(150px,20%) minmax(190px,24%) 1fr;align-items:center;min-height:74px;padding:10px 22px;border:0;border-top:1px solid #b9a997;background:linear-gradient(90deg,#f8f4eb,#f3ecdf);position:relative}
body.deck .route-research-funnel .fn-row:nth-child(2){width:96%}
body.deck .route-research-funnel .fn-row:nth-child(3){width:92%}
body.deck .route-research-funnel .fn-row:nth-child(4){width:88%;border-bottom:1px solid #b9a997;background:linear-gradient(90deg,#eee3d4,#e9d9c5)}
body.deck .route-research-funnel .fn-num{font:700 clamp(38px,3.3vw,46px)/1 Georgia,'Noto Serif TC',serif;color:#a44b34}
body.deck .route-research-funnel .fn-name{font-size:clamp(20px,1.7vw,22px);font-weight:700}
body.deck .route-research-funnel .fn-desc{font-size:clamp(19px,1.6vw,21px);line-height:1.35}
body.deck .route-research-funnel .slide-copy>p.calc{max-width:none;margin:0 auto;width:min(96%,1040px);padding:10px 0 0;border-top:2px solid #a44b34;font-size:clamp(18px,1.45vw,20px);line-height:1.4}
/* A score tie becomes a visible counterexample to ranking by score alone. */
body.deck .route-c-counter{display:grid;grid-template-columns:210px 1fr 250px;gap:12px;align-items:center;flex:none;margin:8px 0 6px;padding:7px 12px;background:#f1e9dd;border-left:4px solid #a44b34}
body.deck .route-c-counter-head{display:flex;align-items:baseline;gap:11px}
body.deck .route-c-counter-head>b{font:700 clamp(20px,1.8vw,26px)/1 Georgia,'Noto Serif TC',serif;color:#a44b34}
body.deck .route-c-counter-head>span{font-size:clamp(15px,1.2vw,18px);font-weight:700}
body.deck .route-c-spread{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:0}
body.deck .route-c-spread>div{min-width:0}
body.deck .route-c-spread strong{display:flex;justify-content:space-between;gap:4px;font-size:clamp(13px,.95vw,16px)}
body.deck .route-c-spread em{font-style:normal;color:#a44b34}
body.deck .route-c-spread i{display:block;height:7px;margin-top:3px;background:#ded4c6}
body.deck .route-c-spread u{display:block;height:100%;background:#a44b34;text-decoration:none}
body.deck .route-c-counter>small{font-size:clamp(12px,.83vw,14px);line-height:1.25;color:#655a4d}
body.deck .route-competitors .route-c-body{height:clamp(300px,calc(100vh - 390px),560px)}
@media(max-width:1100px){body.deck .route-c-counter{grid-template-columns:180px 1fr 190px;gap:8px;padding:7px 9px}.route-competitors .route-c-body{height:clamp(330px,calc(100vh - 390px),560px)}}
@media(max-width:800px){body.deck .route-c-counter{grid-template-columns:1fr}.route-competitors .route-c-body{height:auto}}
/* A single highlighted factor creates a spoken entry point without hiding
   the other three evidence rows or shrinking their projection text. */
body.deck .factor929.case .f929-factor-line.route-focus-factor{border-left:4px solid #a6533b;padding-left:8px;background:#f4ece1}
body.deck .factor929.case .f929-factor-line.route-focus-factor .f929-factor-mark{background:#a6533b;color:#fff}
@media(max-width:1100px){body.deck .route-human-need .story-chain{grid-template-columns:minmax(0,1fr) 30px minmax(0,1fr) 30px minmax(0,1fr);gap:7px}body.deck .route-human-need .story-chain .sc-node{padding:15px 13px;min-height:145px}}
@media(max-width:1100px){body.deck .human-story{grid-template-columns:1fr 30px .82fr 30px 1fr}.route-human-need .hs-friction,.route-human-need .hs-tool{padding-left:14px;padding-right:12px}.route-research-funnel .fn-row{min-height:74px}}
@media(max-width:800px){body.deck .route-human-need .story-chain{grid-template-columns:1fr;gap:7px;margin:10px 0}.route-human-need .story-chain .sc-node{min-height:0}.route-human-need .story-chain .sc-op{transform:rotate(90deg);height:24px}.route-human-need .slide-copy:has(.story-chain){justify-content:flex-start}}
@media(max-width:800px){body.deck .human-story{grid-template-columns:1fr;gap:4px;padding:8px 0}.route-human-need .hs-friction,.route-human-need .hs-tool,.route-human-need .hs-proof{padding:10px 14px}.route-human-need .hs-arrow{height:25px;transform:rotate(90deg)}.route-human-need .human-outcome{grid-template-columns:auto 24px 1fr}.route-human-need .human-outcome small{grid-column:3}.route-research-funnel .fn-row,.route-research-funnel .fn-row:nth-child(n){width:100%;grid-template-columns:100px 1fr}.route-research-funnel .fn-desc{grid-column:2}}
/* Slide 28: one fixed −5%…+17% axis for all four names, zero drawn, index as a
   dashed reference. Up is red and down is green (Taiwan convention); the sign
   and the printed number carry the same meaning without colour. Static. */
body.deck .factor929-priority .f929-prior-window{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);column-gap:24px;align-items:center;padding-top:5px;padding-bottom:5px}
body.deck .factor929-priority .f929-prior-window>b{grid-column:1}
body.deck .factor929-priority .f929-prior-window>.rwb-caption{grid-column:1;font-size:15px;line-height:1.35;color:#655a4d;margin-top:4px}
body.deck .f929-prior-window .route-window-bars{display:grid;grid-template-columns:1fr;grid-column:2;grid-row:1 / span 2;gap:2px;position:relative;margin-top:0;padding-top:21px}
body.deck .route-window-bars span{border:0}
body.deck .route-window-bars .rwb-row{display:grid;grid-template-columns:56px minmax(0,1fr) 84px;align-items:center;gap:10px;line-height:1.25}
@media(min-width:601px) and (max-height:820px){body.deck .factor929-priority table td,body.deck .factor929-priority table th{padding-top:4px;padding-bottom:4px}body.deck .factor929-priority .f929-lm-review{margin-top:6px}}
body.deck .route-window-bars .rwb-name{font-size:clamp(15px,1.15vw,18px);font-weight:700}
body.deck .route-window-bars .rwb-track{position:relative;height:15px;background:linear-gradient(90deg,transparent calc(22.73% - .5px),#29231e calc(22.73% - .5px),#29231e calc(22.73% + .5px),transparent calc(22.73% + .5px))}
body.deck .route-window-bars .rwb-bar{position:absolute;top:2px;bottom:2px}
body.deck .route-window-bars .rwb-up{background:#ac5038}
body.deck .route-window-bars .rwb-down{background:#31665d}
body.deck .route-window-bars strong{font-size:clamp(15px,1.15vw,18px);text-align:right;color:#ac5038}
body.deck .route-window-bars .rwb-ref{position:absolute;top:0;bottom:0;left:calc(56px + 10px);right:calc(84px + 10px);pointer-events:none}
body.deck .route-window-bars .rwb-ref::before{content:"";position:absolute;left:var(--mkt);top:20px;bottom:0;border-left:1.5px dashed #29231e}
body.deck .route-window-bars .rwb-ref-label{position:absolute;left:var(--mkt);top:0;transform:translateX(-50%);font-size:16px;font-weight:600;line-height:1;white-space:nowrap;color:#29231e}
/* Slide 38: multiple derivation. One 0–20× axis shared by two lanes: our
   forward-window anchors (filled) and peers' trailing PE (hollow, different
   period). Brick marks the one sourced anchor (15×); nothing encodes up/down,
   so no red/green. Static. */
body.deck .route-multiple .slide-copy{max-width:none;width:100%;display:flex;flex-direction:column;gap:12px}
body.deck .route-multiple .rm-chain{display:grid;grid-template-columns:minmax(0,1fr) 30px minmax(0,1.1fr) 30px minmax(0,1fr);align-items:stretch;gap:8px}
body.deck .route-multiple .rm-chain article{display:flex;flex-direction:column;gap:3px;padding:9px 14px;border-top:3px solid #29231e;background:#faf7ef;min-width:0}
body.deck .route-multiple .rm-chain article.rm-assume{border-top-color:#a44b34;background:#f4ece1}
body.deck .route-multiple .rm-chain span{font-size:clamp(15px,1.2vw,17px);color:#6b6257;font-weight:600}
body.deck .route-multiple .rm-chain strong{font-size:clamp(22px,2vw,28px);line-height:1.15}
body.deck .route-multiple .rm-chain small{font-size:clamp(15px,1.15vw,17px);line-height:1.35;color:#4f463c}
body.deck .route-multiple .rm-chain>i{display:flex;align-items:center;justify-content:center;font-style:normal;color:#a44b34;font-size:26px}
body.deck .route-multiple .rm-ruler{display:grid;gap:0;padding:4px 0 0;border-top:1px solid #c9bca9}
body.deck .route-multiple .rm-lane,body.deck .route-multiple .rm-axis{display:grid;grid-template-columns:190px minmax(0,1fr);align-items:center}
body.deck .route-multiple .rm-lane>em,body.deck .route-multiple .rm-axis>em{font-style:normal;font-size:clamp(14px,1.1vw,16px);line-height:1.3;font-weight:600;color:#4f463c}
body.deck .route-multiple .rm-track{position:relative;height:74px;margin:0 30px 0 14px;background:linear-gradient(#29231e,#29231e) 0 50%/100% 1.5px no-repeat}
body.deck .route-multiple .rm-lane-peer .rm-track{height:66px;background-image:linear-gradient(#9d9284,#9d9284)}
body.deck .route-multiple .rm-mark{position:absolute;top:50%;width:0}
body.deck .route-multiple .rm-mark i{position:absolute;left:-7px;top:-7px;width:14px;height:14px;border-radius:50%;background:#29231e;border:2px solid #29231e}
body.deck .route-multiple .rm-mark.rm-peer i{background:#f4eee1;border-color:#7b7063}
body.deck .route-multiple .rm-mark.rm-source i{background:#a44b34;border-color:#a44b34}
body.deck .route-multiple .rm-mark.rm-now i{background:#f4eee1;border-color:#29231e;border-width:3px}
body.deck .route-multiple .rm-mark.rm-hist i{background:#b3a898;border-color:#b3a898}
body.deck .route-multiple .rm-mark b,body.deck .route-multiple .rm-mark small{position:absolute;left:0;transform:translateX(-50%);white-space:nowrap;line-height:1.15}
body.deck .route-multiple .rm-mark b{font-size:clamp(15px,1.15vw,17px)}
body.deck .route-multiple .rm-mark small{font-size:clamp(14px,1vw,15px);color:#5c5247}
body.deck .route-multiple .rm-mark.rm-above b{bottom:25px}
body.deck .route-multiple .rm-mark.rm-above small{bottom:9px}
body.deck .route-multiple .rm-lane-own .rm-track{height:164px}
body.deck .route-multiple .rm-mark.rm-above2 b{bottom:62px}
body.deck .route-multiple .rm-mark.rm-above2 small{bottom:46px}
body.deck .route-multiple .rm-mark.rm-above2::before{content:"";position:absolute;left:-.5px;bottom:8px;height:36px;border-left:1px solid #b3a898}
body.deck .route-multiple .rm-mark.rm-below b{top:10px}
body.deck .route-multiple .rm-mark.rm-below small{top:28px}
body.deck .route-multiple .rm-mark.rm-peer.rm-above b{bottom:10px}
body.deck .route-multiple .rm-mark.rm-peer.rm-below b{top:10px}
body.deck .route-multiple .rm-mark.rm-source b{color:#a44b34}
body.deck .route-multiple .rm-axis>div{position:relative;height:20px;margin:0 30px 0 14px;border-top:1px solid #c9bca9}
body.deck .route-multiple .rm-axis span{position:absolute;top:2px;transform:translateX(-50%);font-size:14px;color:#6b6257;white-space:nowrap}
body.deck .route-multiple .rm-rules{display:grid;grid-template-columns:1fr 1fr;gap:14px}
body.deck .route-multiple .rm-rules>div{display:flex;flex-direction:column;gap:3px;padding:8px 14px;border-left:4px solid #29231e;background:#faf7ef}
body.deck .route-multiple .rm-rules>div.rm-drop{border-left-color:#a44b34}
body.deck .route-multiple .rm-rules b{font-size:clamp(16px,1.25vw,18px)}
body.deck .route-multiple .rm-rules span{font-size:clamp(15px,1.15vw,17px);line-height:1.4}
body.deck .route-multiple .rm-foot{margin:0;font-size:clamp(14px,1.05vw,16px);line-height:1.4;color:#4f463c}
@media(max-width:800px){body.deck .route-multiple .rm-chain,body.deck .route-multiple .rm-rules{grid-template-columns:1fr}body.deck .route-multiple .rm-chain>i{transform:rotate(90deg)}body.deck .route-multiple .rm-lane,body.deck .route-multiple .rm-axis{grid-template-columns:1fr}body.deck .route-multiple .rm-mark.rm-end b,body.deck .route-multiple .rm-mark.rm-end small{transform:translateX(calc(-100% + 8px))}}
/* Slide 29: score bars on a fixed 0–100 scale; darker segment = 轉 share. */
body.deck .factor929-ranking td:last-child{white-space:nowrap}
body.deck .factor929-ranking .rk-num{display:inline-block;min-width:4.3em;font-variant-numeric:tabular-nums}
body.deck .factor929-ranking .rk-bar{display:inline-block;width:62px;height:8px;margin-left:4px;vertical-align:middle;background:#e6ddd0}
body.deck .factor929-ranking .rk-bar i{display:block;height:100%;background:#c9a58f}
body.deck .factor929-ranking .rk-bar u{display:block;height:100%;background:#29231e;text-decoration:none}
@media(max-width:1100px){body.deck .factor929-ranking .rk-num{min-width:3.7em}body.deck .factor929-ranking .rk-bar{width:26px;margin-left:2px}}
body.deck .factor929-ranking .rk-legend{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin-top:6px;font-size:12px;line-height:1.3;color:#655a4d}
body.deck .factor929-ranking .rk-legend i{display:inline-block;width:18px;height:6px;background:#c9a58f}
body.deck .factor929-ranking .rk-legend i.rk-legend-turn{background:#29231e;margin-left:6px}
/* Slide 39: the same two inputs crossed; each cell states price and spread to
   the 9/24 close. Table, not colour, carries the comparison. */
body.deck .lay-note .slide-copy:has(.route-sens){max-width:none}
body.deck .route-sens{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:clamp(18px,2.4vw,36px);align-items:stretch;margin-top:22px;width:100%}
body.deck .route-sens .rs-table{min-width:0}
body.deck .route-sens table{width:100%;border-collapse:collapse;font-size:clamp(18px,1.5vw,22px);line-height:1.35}
body.deck .route-sens td.rs-same{outline:3px solid #29231e;outline-offset:-3px}
body.deck .route-sens .rs-note{margin:8px 0 0;font-size:clamp(15px,1.2vw,17px);line-height:1.4;color:#4f463c}
body.deck .route-sens .rs-read{display:flex;flex-direction:column;justify-content:center;gap:10px;padding:14px 20px;border-left:4px solid #29231e;background:#f4efe4}
body.deck .route-sens .rs-read>b{font-size:clamp(21px,1.8vw,26px)}
body.deck .route-sens .rs-read p{display:flex;flex-direction:column;margin:0}
body.deck .route-sens .rs-read p span{font-size:clamp(15px,1.2vw,17px);color:#655a4d}
body.deck .route-sens .rs-read p strong{font-size:clamp(19px,1.6vw,23px);font-variant-numeric:tabular-nums}
body.deck .route-sens .rs-read em{font-style:normal;font-size:clamp(16px,1.3vw,19px);line-height:1.45;border-top:1px solid #c9bca9;padding-top:8px}
body.deck .route-sens .rs-read small{font-size:clamp(14px,1vw,15px);line-height:1.4;color:#655a4d}
body.deck .route-sens table tr>*:nth-child(n){padding:10px 14px;border:1px solid #c9bca9;text-align:center;vertical-align:middle}
body.deck .route-sens table tbody tr>th:first-child{text-align:left}
body.deck .route-sens thead th{background:#ece5d5;font-weight:600}
body.deck .route-sens thead th small{display:block;font-size:.72em;font-weight:500;letter-spacing:0;color:#6b6257}
body.deck .route-sens tbody th{background:#f4efe4;text-align:left;font-weight:600}
body.deck .route-sens td b{display:block;font-size:1.12em}
body.deck .route-sens td small{display:block;font-size:.8em}
body.deck .route-sens .rs-up{color:#ac5038}
@media(max-width:800px){body.deck .route-sens{grid-template-columns:minmax(0,1fr)}body.deck .route-window-bars .rwb-row{grid-template-columns:44px minmax(0,1fr) 70px;gap:6px}body.deck .route-window-bars .rwb-ref{left:calc(44px + 6px);right:calc(70px + 6px)}body.deck .route-sens th,body.deck .route-sens td{padding:7px 8px}}
.route-co-left{display:flex;flex-direction:column;gap:9px;margin-top:10px}
.route-co-slide .rc-path{list-style:none;margin:0;padding:0;display:grid;gap:3px;font:600 17px/1.3 system-ui,sans-serif;color:#29231e}
.route-co-slide .rc-path li{margin:0;padding:0;display:grid;grid-template-columns:3.5em minmax(0,1fr);align-items:baseline}
.route-co-slide .rc-path li::before{content:none}
.route-co-slide .rc-path li+li b::before{content:'↓ ';color:#a44b34}.route-co-slide .rc-path em{font-style:normal;color:#a44b34;margin-left:.5em;white-space:nowrap}
.route-co-slide .rc-path b{font-size:15px;color:#6b5a4b;font-weight:700;white-space:nowrap}
.route-co-slide .rc-factors{display:grid;gap:5px;border-top:1px solid #b9a997;padding-top:8px}
.route-co-slide .rc-f{display:grid;grid-template-columns:22px 36px 126px minmax(0,1fr);align-items:center;gap:8px;font:17px/1.25 system-ui,sans-serif}
.route-co-slide .rc-f>b{font:700 21px/1 'Noto Serif TC',Georgia,serif;color:#29231e}
.route-co-slide .rc-f i{display:block;height:10px;background:#e6dccd;position:relative}
.route-co-slide .rc-f u{position:absolute;left:0;top:0;bottom:0;background:#29231e;text-decoration:none}
.route-co-slide .rc-f span{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.route-co-slide .rc-f small{font-size:15px;line-height:1.3;color:#4f463d}
.route-co-slide .rc-part u{background:#a44b34}.route-co-slide .rc-part span{color:#a44b34}
.route-co-slide .rc-none i{background:transparent;border:1px dashed #a39584;box-sizing:border-box}.route-co-slide .rc-none span{color:#7a6e62;font-weight:600}
.route-co-slide .rc-legend{font-size:14px;line-height:1.35;color:#675c50;margin:0}
.route-co-slide .rc-evidence{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:20px;margin:8px 0 0;padding-top:8px;border-top:1px solid #b9a997;font:15px/1.3 system-ui,sans-serif;color:#29231e;text-align:left}
.route-co-slide .rc-evidence em{display:block;overflow-wrap:anywhere;font-style:normal;font-size:15px;font-weight:700;color:#4f463d;margin-bottom:5px}
.route-co-slide .rc-evidence small{display:block;font-size:14px;line-height:1.3;color:#5f554b;margin-top:4px}
.route-co-slide .rc-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;margin:4px 0}
.route-co-slide .rc-row i{display:block;height:12px;background:#ebe3d6;position:relative}
.route-co-slide .rc-row u{position:absolute;left:0;top:0;bottom:0;background:#29231e;text-decoration:none}
.route-co-slide .rc-row b{font-weight:800;font-size:17px;font-variant-numeric:tabular-nums;white-space:nowrap}
.route-co-slide .rc-scale .rc-hot u{background:#a44b34}
.route-co-slide .rc-f12 svg{display:block;width:100%;height:auto;overflow:visible}.route-co-slide .rc-f12 text{font-family:system-ui,'Noto Sans TC',sans-serif;font-variant-numeric:tabular-nums}
.route-co-slide .rc-evidence.rc-need-only{grid-template-columns:minmax(0,1fr)}
.route-co-slide .rc-f12-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 2px}.route-co-slide .rc-f12-head em{margin:0}.route-co-slide .rc-f12-head strong{font:800 22px/1.1 system-ui,sans-serif;color:#ac5038;white-space:nowrap}
.route-co-slide .rc-nor-row .rc-f12{max-width:360px;margin-top:4px;border-top:1px solid #b9a997;padding-top:8px}.route-co-slide .rc-nor-row .rc-f12 em{display:block;font-style:normal;font-size:15px;font-weight:700;color:#4f463d}
.route-co-slide .rc-scale .rc-row{grid-template-columns:10.4em minmax(0,1fr) 8.4em}.route-co-slide .rc-scale .rc-row span{white-space:nowrap}
.route-co-slide .rc-seat p{display:flex;align-items:center;gap:12px;margin:0}.route-co-slide .rc-seat strong{font:800 29px/1 system-ui,sans-serif;color:#a44b34;white-space:nowrap}.route-co-slide .rc-seat span{font-size:15px;line-height:1.25}
.route-co-slide .rc-nodata strong{display:block;font-size:17px;line-height:1.3;border:1px dashed #a39584;padding:6px 9px}
.route-co-slide .rc-cols{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.route-co-slide .rc-col i{display:block;height:60px;position:relative;border-bottom:1px solid #29231e;margin-top:18px;font-style:normal}
.route-co-slide .rc-col u{position:absolute;left:28%;right:28%;background:#29231e;text-decoration:none}
.route-co-slide .rc-col.rc-exp u{background:transparent;border:2px dashed #a44b34;box-sizing:border-box}
.route-co-slide .rc-col b{position:absolute;left:0;right:0;margin-bottom:2px;text-align:center;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
.route-co-slide .rc-col span{display:block;font-size:14px;line-height:1.2;text-align:center;margin-top:4px;color:#3d352e}
body.deck .route-co-slide .slide-body.has-figure figure.figure-deck-wide img{max-height:min(calc(100dvh - 405px),360px)!important;object-fit:contain}
body.deck .route-co-6213 .slide-body.has-figure figure.figure-deck-wide img{max-height:min(calc(100dvh - 430px),330px)!important}
@media(max-width:1100px){body.deck .route-co-6213 .slide-body.has-figure figure.figure-deck-wide img{max-height:min(calc(100dvh - 480px),290px)!important}}
body.deck .route-co-slide.route-nor-diagram .slide-body{gap:6px;justify-content:flex-start}body.deck .route-co-slide.route-nor-diagram .slide-copy{flex:0 0 auto}
body.deck .route-co-slide .rc-nor-row{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:26px;align-items:start;margin-top:6px}
body.deck .route-co-slide .rc-nor-row .route-co-left{margin-top:0}
body.deck .route-co-slide.route-nor-diagram figure.ink{margin:0;max-width:none}
body.deck .route-co-slide.route-nor-diagram figure.ink svg{max-height:min(calc(100vh - 505px),265px)}
body.deck .route-co-slide.route-nor-diagram figure.ink figcaption{font-size:14px;padding-top:4px}
@media(max-width:900px){body.deck .route-co-slide .rc-nor-row{grid-template-columns:minmax(0,1fr);gap:14px}.route-co-slide .rc-evidence{grid-template-columns:minmax(0,1fr);gap:12px}.route-co-slide .rc-scale .rc-row{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"l v" "t t";row-gap:3px}.route-co-slide .rc-scale .rc-row span{grid-area:l}.route-co-slide .rc-scale .rc-row i{grid-area:t}.route-co-slide .rc-scale .rc-row b{grid-area:v}}
@media(max-width:700px){body.deck .route-co-slide .slide-body.has-figure .story-chain .sc-node{grid-template-columns:minmax(0,6em) minmax(0,1fr)}body.deck .route-co-slide .slide-body.has-figure{display:flex!important;flex-direction:column;gap:14px}body.deck .route-co-slide .slide-body.has-figure>*{width:100%;max-width:none;min-width:0}body.deck .route-co-slide .rc-nor-row{grid-template-columns:minmax(0,1fr);gap:14px}.route-co-slide .rc-evidence{grid-template-columns:minmax(0,1fr);gap:12px}.route-co-slide .rc-scale .rc-row{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"l v" "t t";row-gap:3px}.route-co-slide .rc-row span{grid-area:l}.route-co-slide .rc-row i{grid-area:t}.route-co-slide .rc-row b{grid-area:v}.route-co-slide .rc-seat p{flex-wrap:wrap}.route-co-slide .rc-cols{gap:3px}}
@media(max-width:1100px){.route-co-slide .rc-path{font-size:16px}.route-co-slide .rc-f{grid-template-columns:22px 112px minmax(0,1fr);gap:6px;font-size:16px}.route-co-slide .rc-f i{display:none}.route-co-slide .rc-evidence{gap:14px}}
body.deck .route-pb .slide-body{display:flex;flex-direction:column;min-height:0}
body.deck .route-pb .slide-copy .story-chain{flex:0 0 auto;justify-content:flex-start;gap:0}
body.deck .route-pb .slide-copy .story-chain .sc-node{min-height:0}
.route-pb-bridge{position:relative;margin:22px 0 10px;padding:26px 0 0;font:16px/1.3 system-ui,sans-serif;color:#29231e}
.route-pb-bridge .pb-axis{position:absolute;left:230px;right:120px;top:0;height:20px;border-bottom:1px solid #b9a997}
.route-pb-bridge .pb-axis span{position:absolute;top:0;transform:translateX(-50%);font-size:14px;color:#675c50;font-variant-numeric:tabular-nums}
.route-pb-bridge .pb-axis em{position:absolute;right:-26px;top:0;font-style:normal;font-size:14px;color:#675c50}
.route-pb-bridge .pb-row{display:grid;grid-template-columns:220px minmax(0,1fr) 110px;align-items:center;gap:10px;margin:16px 0}
.route-pb-bridge .pb-row span{font-weight:700;font-size:17px}.route-pb-bridge .pb-row small{display:block;font-weight:400;font-size:14px;color:#675c50}
.route-pb-bridge .pb-row i{display:block;height:30px;position:relative;background:repeating-linear-gradient(90deg,transparent 0 calc(22.222% - 1px),#ddd2c3 calc(22.222% - 1px) 22.222%)}
.route-pb-bridge u{position:absolute;top:0;bottom:0;left:0;text-decoration:none}
.route-pb-bridge .pb-nav{background:#29231e}.route-pb-bridge .pb-prem{background:#c9b8a3}
.route-pb-bridge .pb-model .pb-prem{background:#a44b34}
.route-pb-bridge .pb-row b{font:800 20px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.route-pb-bridge .pb-model b{color:#a44b34}
.route-pb-bridge .pb-line{position:absolute;top:-52px;bottom:0;width:0;border-left:2px dashed #29231e;text-decoration:none}
.route-pb-bridge .pb-gap{position:absolute;bottom:-9px;height:6px;border:2px solid #ac5038;border-top:0;box-sizing:border-box;text-decoration:none}
.route-pb-bridge .pb-gap b{position:absolute;left:50%;top:10px;transform:translateX(-50%);white-space:nowrap;font:700 15px/1.2 system-ui,sans-serif;color:#ac5038}
.route-pb-bridge .pb-model{margin-bottom:34px}
.route-pb-bridge .pb-key{display:flex;align-items:center;gap:8px;margin:4px 0 0 230px;font-size:14px;color:#675c50}
@media(max-width:700px){.route-pb-bridge{padding-top:0}.route-pb-bridge .pb-axis{position:relative;left:0;right:auto;width:calc(100% - 26px);margin-bottom:4px}.route-pb-bridge .pb-row{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"l v" "t t";row-gap:4px;margin:10px 0}.route-pb-bridge .pb-row span{grid-area:l}.route-pb-bridge .pb-row i{grid-area:t;margin-right:26px}.route-pb-bridge .pb-row b{grid-area:v}.route-pb-bridge .pb-model{margin-bottom:40px}.route-pb-bridge .pb-line{top:-30px}.route-pb-bridge .pb-gap b{left:auto;right:0;transform:none}.route-pb-bridge .pb-key{margin-left:0;flex-wrap:wrap}}
.route-pb-bridge .pb-key i{display:inline-block;width:14px;height:14px}.route-pb-bridge .pb-key span{margin-right:14px}.route-pb-bridge .pb-key .pb-prem-model{background:#a44b34}
.route-co-slide .sc-node.out .lb-then,.route-co-slide .sc-node.out .lb-now{display:block}
.route-co-slide .sc-node.out .lb-then{font-size:.72em;font-weight:500;color:#bdb2a4}
.route-co-slide .sc-node.out .lb-now{font-weight:700;color:#fff}
@media(max-height:760px){body.deck .factor929-ranking .slide-copy > p.calc:first-child{font-size:19px;line-height:1.5}}
@media(prefers-reduced-motion:reduce){.route-heuristic *,.route-real-k *,.route-market-stages *{animation:none!important;transition:none!important}}
`;
document.head.append(style);
document.title = '9/29 臺北場｜現場路線版簡報';
const html = '<!doctype html>\n' + dom.serialize().replace(/^<!DOCTYPE html>\n?/i, '');
assert.ok(!html.includes('${'), 'uninterpolated template placeholder in the route');
for (const stale of ['同分 66', '南亞 66 分', '研究分 66', '66→58', '<b>66</b>', '9/27 轉因子重判</div>'])
  assert.ok(!html.includes(stale), `pre-9/29 price-factor score leaked into the route: ${stale}`);

const entries = order.map((item, i) => {
  const title = item === 'heuristic' ? heuristic.querySelector('h2').textContent.trim() : item === 'competitors' ? competitors.querySelector('h2').textContent.trim() : item === 'stages' ? stages.querySelector('h2').textContent.trim() : item === 3 ? realK.querySelector('h2').textContent.trim() : original[item - 1].querySelector('h2')?.textContent.trim();
  return `| ${i + 1} | ${item === 'heuristic' || item === 'competitors' ? '新' : item === 'stages' ? '書本圖解' : item === 3 ? '真實K' : item} | ${title} |`;
});
const mapText = `# 9/29 臺北場｜現場簡報頁碼對照\n\n由 \`build-classroom-929-route.mjs\` 從 70 頁母版抽出。現場版目前 ${order.length} 頁；講稿若仍寫母版頁碼，以右欄對照。第 2 頁接十輪雙消息卡遊戲，第 3 頁是萬海完整歷史 K 線；實際選到的十則消息發布日在遊戲投影頁揭曉。現場版另有 50／30／20 心法頁、熱門方向比較，以及三筆本人交易圖上的「位價量驗」標註。第 22 頁與第 38 頁的比較價用 9/24 官方收盤；第 23–25 頁沿用 9/16 產業示範，第 26 頁是估值算例而非排名；第 27 頁是 9/18 價格及 9/27 轉因子重判，第 28 頁含 9/24 回看。\n\n| 現場版頁碼 | 母版頁碼 | 標題 |\n| ---: | ---: | --- |\n${entries.join('\n')}\n`;

const mode = process.argv[2];
if (mode === '--write') {
  fs.writeFileSync(target, html);
  fs.writeFileSync(mapping, mapText);
  console.log(`wrote ${target} (${order.length} slides) and ${mapping}`);
} else if (mode === '--check') {
  assert.equal(fs.readFileSync(target, 'utf8'), html, 'route HTML is stale');
  assert.equal(fs.readFileSync(mapping, 'utf8'), mapText, 'route map is stale');
  console.log(`PASS: ${order.length} slide route matches source`);
} else {
  console.error('Usage: node build-classroom-929-route.mjs --write | --check');
  process.exitCode = 2;
}
