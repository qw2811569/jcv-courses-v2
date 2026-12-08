// Reuse the classroom deck, replacing its old factor chapter with individual cases.
// Usage: node build-classroom-929.mjs --write | --check
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {parse} from 'parse5';
import {buildReviewedScores} from '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r91-q4-audit/build-reviewed-scores.mjs';
import {applyCurrentValuationPolicy} from '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r96-valuation-adoption/apply-current-valuations.mjs';
import {applyFinancialPb} from '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r103-financial-pb/observer-policy.mjs';
import {applyNanyaConditional} from '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r113-nanya-valuation-decision/observer-policy.mjs';
import {applyViscoConditional} from '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r115-visco-policy-audit/observer-policy.mjs';
import {scoreDirections} from '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';

const root = import.meta.dirname;
const baseFile = path.join(root, '分享教材/classroom.html');
const target = path.join(root, '分享教材/classroom-929.html');
const studyDir = path.join(root, 'assets/factor-event-study');
const study = JSON.parse(fs.readFileSync(path.join(studyDir, 'event-study-results-929.json'), 'utf8'));
const gameDir = path.join(root, 'stock-game-929');
const gameScenario = JSON.parse(fs.readFileSync(path.join(gameDir, 'scenario.json'), 'utf8'));
const gameQr = fs.readFileSync(path.join(gameDir, 'live-mode/join-qr.png')).toString('base64');
const realGameBridgeChart = fs.readFileSync(path.join(root, 'assets/industry-ink/display/candles-w-bottom.jpg')).toString('base64');
const hubQr = fs.readFileSync(path.join(root, 'assets/course-hub-929-qr.png')).toString('base64');
const base = fs.readFileSync(baseFile, 'utf8');
const marketRoot = path.resolve(root, '../../stock-reports/2026-09-15-wave-candidates/corpus/market-wide');
const turnReview = JSON.parse(fs.readFileSync(path.join(marketRoot,'pipeline/turn-factor-overlay-20260927.json'),'utf8'));
const turnByCode = new Map(turnReview.cases.map(item => [item.code,item]));
const {observer: marketBase} = buildReviewedScores();
const marketInput = structuredClone(marketBase);
for (const row of marketInput.directions) for (const factor of Object.values(row.factors)) delete factor.gapStatus;
const marketPolicy = applyViscoConditional(applyNanyaConditional(applyFinancialPb(applyCurrentValuationPolicy(marketInput))));
for (const row of marketPolicy.directions) {
  const review=turnByCode.get(String(row.representative.code));
  assert.ok(review && [0,0.5,1].includes(review.level),`missing turn review for ${row.representative.code}`);
  row.factors['轉']={...row.factors['轉'],level:review.level,reason:review.reason};
}
// 9/29: 漲 needs the same-spec price to rise with cost pass-through and product
// upgrade told apart; a company's own "price effect" only earns half. Same
// overlay file and checks as build-observer-929.mjs, so deck and map agree.
const priceReview = JSON.parse(fs.readFileSync(path.join(marketRoot,'pipeline/price-factor-overlay-20260929.json'),'utf8'));
assert.equal(priceReview.cases.length,3,'9/29 price overlay must list three companies');
const priceByCode = new Map(priceReview.cases.map(item => [item.code,item]));
assert.equal(priceByCode.size,3,'9/29 price overlay repeats a company');
let priceRegraded=0;
for (const row of marketPolicy.directions) {
  const review=priceByCode.get(String(row.representative.code));
  if(!review) continue;
  assert.ok(row.factors['漲'].level===1 && review.level===0.5 && review.reason,`price regrade baseline changed for ${review.code}`);
  row.factors['漲']={...row.factors['漲'],level:review.level,reason:review.reason};
  priceRegraded++;
}
assert.equal(priceRegraded,3,'9/29 price overlay did not reach all three companies');
const marketRanking=scoreDirections(marketPolicy);
assert.equal(marketRanking.length,20);
const marketRow=code=>{const row=marketRanking.find(item=>String(item.representative.code)===code);assert.ok(row,`ranking row missing ${code}`);return row};
const scoreCell=code=>`${marketRow(code).total}／${marketRow(code).breakdown['轉']}`;
const lmScore=marketRow('6213').total;
assert.equal(marketRow('1303').total,lmScore,'聯茂 and 南亞 are no longer tied; rewrite the tie wording');
// 聯茂 re-priced at the 9/24 close (595) inside the same model: computed by
// build-observer-929.mjs; build-classroom-929-route.mjs checks it against the map.
const lmLookbackScore=51;
const rows = study.results.filter(x => x.complete_three_months && x.included_in_summary);
const factors = ['轉', '缺', '漲', '財'];
assert.equal(rows.length, 20);
for (const f of factors) assert.equal(rows.filter(x => x.factor === f).length, 5);
const byId = Object.fromEntries(rows.map(x => [x.id, x]));
const esc = x => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const pct = x => `${x >= 0 ? '+' : ''}${Number(x).toFixed(2)}%`;
const pp = x => `${x >= 0 ? '+' : ''}${Number(x).toFixed(2)}`;
const median = values => { const a = [...values].sort((x,y) => x-y); const mid=Math.floor(a.length/2); return a.length%2?a[mid]:(a[mid-1]+a[mid])/2; };
const peakToEnd = row => ((100 + row.reference_adjusted_change_pct) / (100 + row.highest_close_change_pct) - 1) * 100;

function candles(row) {
  const found = new Map();
  for (const source of row.price_sources) {
    const raw = JSON.parse(fs.readFileSync(path.join(studyDir, source.path), 'utf8'));
    assert.equal(raw.stat, 'OK', `${row.id} TWSE source`);
    const field = Object.fromEntries(raw.fields.map((s,i) => [s,i]));
    for (const item of raw.data) {
      const [y,m,d] = item[0].split('/').map(Number);
      const date = `${y+1911}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const num = name => Number(String(item[field[name]]).replaceAll(',', ''));
      const c = {date,open:num('開盤價'),high:num('最高價'),low:num('最低價'),close:num('收盤價')};
      if (date >= row.base_date.slice(0,10) && date <= row.end_date.slice(0,10) && [c.open,c.high,c.low,c.close].every(Number.isFinite)) found.set(date,c);
    }
  }
  const series = [...found.values()].sort((a,b) => a.date.localeCompare(b.date));
  assert.ok(series.length >= 20 && series[0].date === row.base_date.slice(0,10) && series.at(-1).date === row.end_date.slice(0,10), `${row.id} candle window`);
  // Put candles and percentage labels on the same ex-rights reference basis.
  // Earlier OHLC values are restated by each later TWSE reference/prior-close ratio.
  return series.map(c=>{
    const factor=(row.corporate_actions||[]).filter(a=>c.date<a.date).reduce((v,a)=>v*a.reference/a.prior_close,1);
    return {...c,open:c.open*factor,high:c.high*factor,low:c.low*factor,close:c.close*factor};
  });
}
const series = Object.fromEntries(rows.map(row => [row.id, candles(row)]));
const worstAfterPeak = row => {
  const path = series[row.id];
  const peak = path.findIndex(day => day.date === row.highest_close_date.slice(0, 10));
  assert.ok(peak >= 0, `missing peak for ${row.id}`);
  const later = path.slice(peak + 1);
  if (!later.length) return null;
  const lowest = later.reduce((a, b) => b.close < a.close ? b : a);
  return {pct: (lowest.close / path[peak].close - 1) * 100, date: lowest.date};
};
const deepAfterPeak = rows.filter(row => (worstAfterPeak(row)?.pct ?? 0) < -20);
assert.equal(deepAfterPeak.length, 12, 'post-peak worst-drawdown count changed');
assert.ok(Math.abs(worstAfterPeak(byId.E01).pct + 37.8022) < .02);
assert.ok(Math.abs(worstAfterPeak(byId.E06).pct + 32.6963) < .02);
assert.equal(worstAfterPeak(byId.E17).date, '2026-07-30');
assert.ok(Math.abs(worstAfterPeak(byId.E17).pct + 46.6216) < .02);

function sparkline(row) {
  const a = series[row.id]; const lo = Math.min(...a.map(x => x.close)); const hi = Math.max(...a.map(x => x.close));
  const width = 210, height = 54, span = Math.max(hi-lo, 1);
  const points = a.map((c,i) => `${(5+i*200/(a.length-1)).toFixed(1)},${(47-(c.close-lo)/span*40).toFixed(1)}`).join(' ');
  const color = row.raw_price_change_pct >= 0 ? '#a6533b' : '#2e625b';
  return `<svg class="f929-spark" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(row.name)}消息日至三個月期末真實收盤走勢"><line x1="5" x2="205" y1="47" y2="47" stroke="#d9cdbb"/><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="205" cy="${(47-(a.at(-1).close-lo)/span*40).toFixed(1)}" r="3.3" fill="${color}"/></svg>`;
}

function candleChart(row) {
  const a = series[row.id]; const low = Math.min(...a.map(x => x.low)); const high = Math.max(...a.map(x => x.high));
  const W=530,H=235,pad=15,range=Math.max(high-low,1),step=(W-pad*2)/a.length;
  const y=x=>12+(high-x)/range*(H-29);
  const bars=a.map((c,i)=>{const x=pad+(i+.5)*step, color=c.close>=c.open?'#aa503a':'#31635b';return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y(c.high).toFixed(1)}" y2="${y(c.low).toFixed(1)}" stroke="${color}" stroke-width="1.3"/><rect x="${(x-Math.max(1,step*.3)).toFixed(1)}" y="${Math.min(y(c.open),y(c.close)).toFixed(1)}" width="${Math.max(2.5,step*.6).toFixed(1)}" height="${Math.max(1.5,Math.abs(y(c.open)-y(c.close))).toFixed(1)}" fill="${color}"/>`;}).join('');
  const peakIndex=a.findIndex(c=>c.date===row.highest_close_date.slice(0,10));
  assert.ok(peakIndex>=0,`${row.id} adjusted peak missing from TWSE candles`);
  assert.ok(Math.abs((a[peakIndex].close/a[0].close-1)*100-row.highest_close_change_pct)<0.02,`${row.id} adjusted candle/peak mismatch`);
  const peak=a[peakIndex], peakX=pad+(peakIndex+.5)*step;
  const peakMark=`<line x1="${peakX.toFixed(1)}" x2="${peakX.toFixed(1)}" y1="12" y2="${H-17}" stroke="#a6533b" stroke-width="1.3" stroke-dasharray="4 4"/><circle cx="${peakX.toFixed(1)}" cy="${y(peak.close).toFixed(1)}" r="4" fill="#a6533b"/>`;
  return `<svg class="f929-candle" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(row.name)}證交所日K依除權息參考價還原，${esc(row.base_date)}到${esc(row.end_date)}；紅色虛線標出${esc(row.highest_close_date)}期間最高調整後收盤漲幅"><line x1="15" x2="515" y1="${H-17}" y2="${H-17}" stroke="#d9cdbb"/>${bars}${peakMark}</svg>`;
}

function section(title, eyebrow, content, kind) {
  return `<section class="slide factor929 ${kind}" data-slide hidden inert><div class="meta">9/29 臺北場 · ${esc(eyebrow)}</div><h2 tabindex="-1">${esc(title)}</h2><div class="slide-body"><div class="slide-copy">${content}</div></div></section>`;
}

const factorQuestion = {轉:'靠什麼賺錢，真的換了？',缺:'客戶想買，真的拿不到？',漲:'同樣東西真的賣更貴？',財:'最後真的多賺錢了嗎？'};
// These short lines are event-specific readings of the linked source receipts.
// A factor absent from factors_at_event must remain unconfirmed on the slide.
const factorEvidence = {
  E01:{轉:'電子材料營收占比 42.8%→52.8%、部門營益率 1.7%→13.1%；中高階材料放量。',缺:'市場中高階電子材料供給偏緊；南亞自身未交訂單與交期尚未公布。',漲:'公司揭露電子材料調價效應；同規格成交價未拆，價差也含產品升級。',財:'電子材料營益年增 43.1 億，全公司本業增 37.0 億；南亞科權益法收益另算。'},
  E02:{漲:'DRAM 平均售價季增逾七成。',財:'首季每股賺 8.41 元、毛利率 67.9%。'},
  E03:{財:'首季淨利年增 44.1%；毛利率 7.6%，低於去年同期 8.7%。'},
  E04:{漲:'DRAM 季平均售價提高三成以上；含產品組合變化。',財:'同次公告揭露毛利率 49%。'},
  E05:{轉:'面板玻璃加工切進封裝，已有客戶出貨。'},
  E06:{缺:'管理層稱 2026、2027 年產能已售罄。',漲:'客製化記憶體（CMS）均價季增 34%–36%。',財:'上季每股賺 0.76 元；毛利率 41.9%，比前季少 5 個百分點。'},
  E07:{漲:'主要產品均價月增 9%–24%；也有原料成本推升。'},
  E08:{缺:'新 GPU 測試時間多 70%–80%；產能滿載，4 月已把資本支出由 393 億上修至 500 億元。'},
  E09:{轉:'伺服器機櫃業務起步；公司預期 2026 年會躍升第 1 或 2 大營收來源。'},
  E10:{轉:'光通訊新材料完成驗證，開始小量生產。',財:'首季營業利益 1.12 億元，去年同期仍虧損。'},
  E11:{轉:'機器人營收占比由去年同期 9% 升至 12%。',財:'首季營業利益 6.31 億元，年增約五成。'},
  E12:{轉:'高階設備訂單占比由 10%–20% 提高到 30%。',缺:'訂單已排到 9–10 月。',財:'2025 年每股賺 8.13 元，淨利年增 4.75 倍。'},
  E13:{轉:'AI 應用占比從初期 5% 到雙位數，今年目標 13%–15%。',缺:'高階石英元件供不應求；公司正突破後段封裝瓶頸拉高產出。'},
  E14:{缺:'公司稱 12 吋矽晶圓產能已被預約完售。'},
  E15:{缺:'高階電子材料供不應求。',漲:'公司分次調價；二月對去年同月價差增 9.1 億元。'},
  E16:{漲:'三月對二月售價差增 60.4 億元；多數產品均價仍低於去年同期。',財:'首季每股賺 1.07 元，上季約虧 0.05 元。'},
  E17:{缺:'DDR4／LPDDR4 結構性缺口延續至 2028 年以後。',漲:'客製化記憶體（CMS）第一季均價季增五成出頭。',財:'首季每股賺 2.25 元、毛利率 53.4%。'},
  E18:{財:'首季每股賺 22.08 元，淨利年增 58.3%。'},
  E19:{財:'首季淨利 96.31 億元，年增 80.7%；每股賺 3.06 元。'},
  E20:{財:'首季淨利 20.98 億元，年增 12.65%。'},
};
const pendingEvidence = {
  轉:'業務或獲利引擎改變：本則未見證據。',
  缺:'交期、庫存或產能缺口：本則未見證據。',
  漲:'公司實際成交售價：本則未見證據。',
  財:'新增獲利落進財報：本則未見證據。',
};
const specialPending = {
  E02:{缺:'客戶入股保供，不能據此認定當時買不到。'},
  E05:{財:'已有出貨，但新業務獲利尚未單獨揭露。'},
  E09:{財:'越南廠仍虧損，去年 EPS −2.24 元。'},
  E13:{漲:'一般型價格止跌回升；高階同規格成交價尚無數字。'},
  E14:{漲:'現貨價上行，長約價當時仍未調整。',財:'首季本業營業淨損 1.05 億元。'},
  E15:{財:'已調價，後續能留下多少毛利仍要驗收。'},
  E16:{轉:'既有石化業務因售價與庫存轉盈，沒有新獲利引擎。'},
  E17:{轉:'記憶體供需改善與漲價已見，新獲利引擎未另證。'},
};
const specialPendingState = {E02:{缺:'未成立'},E05:{財:'線索'},E09:{財:'未成立'},E13:{漲:'線索'},E14:{漲:'未成立',財:'未成立'},E15:{財:'線索'},E16:{轉:'未成立'},E17:{轉:'未成立'}};
const caseTakeaway = {
  E01:'南亞是看過結果後挑的定義例，不是「轉一定漲」的證明。我本人 6/2–7/1 做過南亞權證；這段股價還同時受缺、漲、財影響。高點後 7/29 曾跌 −37.80%，期末才收回。',
  E04:'1/2 到 1/19 已漲約 33%，隔日開盤跌停；同股 4 月獲利公告見第 41 頁。漲價故事不等於公布後才發動。',
  E02:'四大客戶 4/8 已出資 787.2 億元；4/13 公告首季均價與毛利。本季數字是公司自結。',
  E06:'缺、漲、財三格同時亮，三個月仍落後大盤 22.13 個百分點。高點後 4/20 曾跌 −32.70%。同股 5 月新公告，見第 40 頁。',
  E10:'2026-04-30(Thu)、2026-05-04(Mon) 連兩天一字漲停；首個非一字交易日 5/5 開盤 103 元，已比起點高 26%。7/29 期末也遇大盤急跌。',
  E12:'3/12 一字漲停；+162.23% 是事後觀察，消息日 323 元不是消息後可成交價。',
  E14:'2026-05-29(Fri)、2026-06-01(Mon) 連兩天一字漲停；首個非一字交易日 6/2 開盤 324.5 元。',
  E17:'上季已轉盈；5/6 開盤漲停價 108.5 元，消息日收盤起算的 +71.05% 不是隔日可得報酬。同股 2 月見第 31 頁。',
};
for (const row of rows) {
  assert.deepEqual(Object.keys(factorEvidence[row.id] || {}).sort(),[...row.factors_at_event].sort(),`${row.id} factor evidence must match reviewed event tags`);
}
const stats = factors.map(f => {const group=rows.filter(x=>x.factor===f);return {f,median:median(group.map(x=>x.reference_adjusted_change_pct)),excess:median(group.map(x=>x.excess_pp)),beat:group.filter(x=>x.excess_pp>0).length};});
const deepRetreat=rows.filter(x=>peakToEnd(x)<-20);
const roseThenRetreated=deepRetreat.filter(x=>x.highest_close_change_pct>15);
assert.equal(deepRetreat.length,8);
assert.equal(roseThenRetreated.length,7);
const statsHTML = `<p class="f929-lede"><b>新聞、IG、財報，大家都看得到。</b>先用轉、缺、漲、財判斷消息說的是哪一種生意變化；接下來更難的是：股價漲過後，還剩多少空間？</p><div class="f929-stats">${stats.map(s=>`<div class="f929-stat"><b class="f929-factor">${s.f}</b><span class="f929-question">${factorQuestion[s.f]}</span><span class="f929-median ${s.median>=0?'pos':'neg'}">${pct(s.median)}<small>個股三個月期末中位</small></span><span class="f929-excess ${s.excess>=0?'pos':'neg'}">${pp(s.excess)}<small>減大盤，百分點</small></span></div>`).join('')}</div><p class="f929-bottom"><b>20 例期間最高收盤中位 ${pct(median(rows.map(x=>x.highest_close_change_pct)))}；${deepAfterPeak.length} 例高點後曾跌逾 20%，其中 ${deepRetreat.length} 例到期末仍低於高點逾 20%。</b> 高點是事後標記；是否續抱，要在每次新數字出來後重算價格。</p><p class="f929-foot">每格只有 5 個事後挑選案例，還有同股、同集團重疊；拿掉一例，缺組期末中位數可從 +1.42% 變成 +20.90%，不能排四因子強弱。從消息日收盤算到三個月末，依除權息參考價還原；右欄逐例減加權股價報酬指數再取中位，不是實際買進報酬。</p>`;
const slides=[section('轉、缺、漲、財：哪一格走得最遠？','今年上半年 · 20 則消息',statsHTML,'summary')];

for (const f of factors) {
  const group=rows.filter(x=>x.factor===f);
  for (const [index,row] of group.entries()) {
    const evidence=factorEvidence[row.id];
    const lines=factors.map(key=>{
      const present=row.factors_at_event.includes(key);
      const copy=present?evidence[key]:(specialPending[row.id]?.[key] || pendingEvidence[key]);
      const earlyTurn=present && key==='轉' && row.id!=='E01';
      const state=present?(earlyTurn?'早期線索':key==='轉'?'已成形':'已見'):(specialPendingState[row.id]?.[key] || '本則未提');
      return `<li class="f929-factor-line ${earlyTurn?'pending':present?'confirmed':state==='本則未提'?'absent':state==='未成立'?'not-met':'pending'}"><span class="f929-factor-mark">${key}</span><span class="f929-factor-body"><b>${state}</b>${esc(copy)}</span></li>`;
    }).join('');
    const rawNote=Math.abs(row.raw_price_change_pct-row.reference_adjusted_change_pct)>.01?`<small class="f929-result-raw">原價 ${pct(row.raw_price_change_pct)}；除權息口徑不同</small>`:'';
    const mainLabel=['E12','E14'].includes(row.id)?'公司簡報 ↗':['E18','E19'].includes(row.id)?'公司頁（可能受限）↗':'查看消息原件 ↗';
    const mainLink=`<a href="${esc(row.url)}" target="_blank" rel="noopener">${mainLabel}</a>`;
    const secondLabel=['E12','E14'].includes(row.id)?'當日採訪（主證據）↗':'查看同日報導 ↗';
    const secondLink=row.secondary_url?`<a href="${esc(row.secondary_url)}" target="_blank" rel="noopener">${secondLabel}</a>`:'';
    const sourceLinks=['E12','E14','E18','E19'].includes(row.id)?secondLink+mainLink:mainLink+secondLink;
    const content=`<p class="f929-case-story">${esc(row.summary)}</p><div class="f929-case-grid"><div class="f929-case-evidence"><h3>當時四格，哪一格亮了？</h3><ul>${lines}</ul></div><div class="f929-case-market"><div class="f929-case-result"><div><small>最高收盤</small><strong class="${row.highest_close_change_pct>=0?'pos':'neg'}">${pct(row.highest_close_change_pct)}</strong><small>${esc(row.highest_close_date)}</small></div><div><small>三個月末</small><strong class="${row.reference_adjusted_change_pct>=0?'pos':'neg'}">${pct(row.reference_adjusted_change_pct)}</strong>${rawNote}</div><div><small>高點到期末</small><strong class="neg">${pct(peakToEnd(row))}</strong></div></div><div class="f929-case-chart">${candleChart(row)}<div class="f929-axis"><span>${esc(row.base_date)}</span><span>${esc(row.end_date)}</span></div></div><p class="f929-case-price">證交所日 K 已按除權息參考價還原；紅線是期間最高收盤。同期大盤 ${pct(row.benchmark_change_pct)}，期末減大盤 ${pp(row.excess_pp)} 個百分點。</p></div></div><div class="f929-case-takeaway"><b>這一例要記住</b><span>${esc(caseTakeaway[row.id] || row.factor_explanation)}</span></div><p class="f929-case-source"><span>${esc(row.id)} · ${esc(row.date_label)} · ${esc(row.source_kind)}</span>${sourceLinks}</p>`;
    slides.push(section(`${f}｜${row.name}：${row.headline}`,`${f} ${index+1}/5 · ${row.symbol} · ${row.date_label}`,content,'case'));
  }
}

function compare(aId,bId,title,eyebrow,closing) {
  const cards=[byId[aId],byId[bId]].map(row=>`<article class="f929-compare-card"><div class="f929-compare-top"><strong>${esc(row.name)} <small>${esc(row.symbol)}</small></strong><b class="${row.reference_adjusted_change_pct>=0?'pos':'neg'}">${pct(row.reference_adjusted_change_pct)}${Math.sign(row.raw_price_change_pct)!==Math.sign(row.reference_adjusted_change_pct)?`<small>原價 ${pct(row.raw_price_change_pct)}</small>`:''}</b></div><p>${esc(row.summary)}</p>${candleChart(row)}<div class="f929-axis"><span>${esc(row.base_date)}</span><span>${esc(row.end_date)}</span></div><div class="f929-compare-tail">還原後最高收盤 ${pct(row.highest_close_change_pct)}（${esc(row.highest_close_date)}）→ 期末 ${pct(row.reference_adjusted_change_pct)}；高點至期末 ${pct(peakToEnd(row))}。當時有 ${[...(row.factors_at_event||[row.factor])].sort((a,b)=>factors.indexOf(a)-factors.indexOf(b)).join('＋')}。</div></article>`).join('');
  return section(title,eyebrow,`<div class="f929-compare">${cards}</div><p class="f929-bottom">${closing}</p><p class="f929-foot">證交所日 K 已按除權息參考價還原；兩圖各自縮放，幅度看大數字。</p>`,'comparison');
}
slides.push(compare('E09','E11','同樣有新故事，差在什麼證據？','州巧 × 上銀','州巧新業務剛起步、原本獲利仍虧；上銀機器人占比提高，但機器人利潤未單獨拆出。兩者都要追新業務何時成為獲利引擎。'));
slides.push(compare('E02','E20','財報公布，市場還有多少意外？','南亞科 × 台灣高鐵','南亞科的漲價已寫進獲利，市場繼續重估；高鐵含除息參考約 +2%，原價約 −2%。財報好，要再問價格事先相信多少；接下來先看本人交易與籌碼，再用三把尺換成合理價格。'));
const valuationExample=byId.E17;
const illustrativeAnnualEps=valuationExample.key_numbers.eps_2026q1_twd*4;
const peakPrice=series.E17.find(c=>c.date===valuationExample.highest_close_date.slice(0,10)).close;
assert.equal(illustrativeAnnualEps,9);
assert.equal(peakPrice,222);
const winbondAprMayRevenueYi=(19245022+20001444)/100000;
const winbondQ1RevenueYi=38253064/100000;
const winbondQ2Eps=5.40;
assert.equal(winbondAprMayRevenueYi.toFixed(2),'392.46');
assert.equal(winbondQ1RevenueYi.toFixed(2),'382.53');
const valuationBridge=`<div class="f929-bridge-layout"><div><p class="f929-bridge-setup">同一檔股票，<b>價格變了，獲利分母也要更新。</b>首季 EPS 2.25 元，乘 4 粗估年 EPS 9 元；這個數字不能一路用到八月。</p><div class="f929-bridge-prices"><article><small>5/5 首季財報</small><b>98.8 元</b><strong>11.0 倍</strong><em>5/5 收盤作觀察基準；法說 15:00 才開始</em></article><article><small>6/5 月營收<br>6/22 高點 222 元</small><b>${winbondAprMayRevenueYi.toFixed(2)} 億</b><strong>舊算 24.7 倍</strong><em>222 ÷ 9；兩月營收已超首季，Q2 獲利仍未知</em></article><article><small>8/6 第二季財報</small><b>EPS ${winbondQ2Eps.toFixed(2)} 元</b><strong>回看 10.3 倍</strong><em>222 ÷ (5.40 × 4)；事後才算得出</em></article></div></div><div class="f929-bridge-chart">${candleChart(valuationExample)}<p>6/22 高點 222 元 → 7/30 最低 118.5 元（${pct(worstAfterPeak(valuationExample).pct)}）→ 8/5 期末 169 元（距高點 ${pct(peakToEnd(valuationExample))}）；8/6 才公布新 EPS。</p></div></div><p class="f929-bridge-next"><b>下車前先更新分母。</b>6/5 的營收已提醒我們：9 元可能太低；當時還不知道第二季賺 5.40 元。股價回落不等於故事結束，接著看本人交易與籌碼，再用三把尺重算價格區間。</p><div class="f929-bridge-checks"><article><b>營收｜6/5</b><span>4–5 月 ${winbondAprMayRevenueYi.toFixed(2)} 億，超過首季 ${winbondQ1RevenueYi.toFixed(2)} 億</span></article><article><b>獲利｜8/6</b><span>第二季 EPS ${winbondQ2Eps.toFixed(2)} 元；此前未知</span></article><article><b>價格／籌碼</b><span>高點 222、7/30 最低 118.5、期末 169 元；問新估值與失效線</span></article></div><p class="f929-bridge-source"><a href="${esc(valuationExample.url)}" target="_blank" rel="noopener">首季財報 ↗</a>　<a href="https://www.winbond.com/hq/about-winbond/news-and-events/news/news00583.html?__locale=en" target="_blank" rel="noopener">4 月營收 ↗</a>　<a href="https://www.winbond.com/hq/about-winbond/news-and-events/news/news00584.html?__locale=en" target="_blank" rel="noopener">5 月營收 ↗</a>　<a href="https://www.winbond.com/hq/about-winbond/news-and-events/news/news00582.html?__locale=en" target="_blank" rel="noopener">第二季財報 ↗</a>　<a href="${esc(valuationExample.price_sources[1].url)}" target="_blank" rel="noopener">5 月股價 ↗</a>　<a href="${esc(valuationExample.price_sources[2].url)}" target="_blank" rel="noopener">6 月股價 ↗</a>　<a href="${esc(valuationExample.price_sources[4].url)}" target="_blank" rel="noopener">8 月股價 ↗</a>　單季乘 4 只是教學粗估。</p>`;
slides.push(section('華邦電：股價漲了，獲利分母也變了','價格與財報要同步更新',valuationBridge,'valuation-bridge'));

const parsed=parse(base,{sourceCodeLocationInfo:true});
const deck=[];
function visit(node){if(node.tagName==='section' && (node.attrs||[]).some(a=>a.name==='data-slide')) deck.push(node);for(const child of node.childNodes||[])visit(child);}
visit(parsed);
assert.equal(deck.length,55,'9/20 base deck changed; inspect the new boundary');
const factorDeck=deck.slice(24,33);
assert.equal(factorDeck.length,9);
assert.ok(factorDeck.every(node=>base.slice(node.sourceCodeLocation.startOffset,node.sourceCodeLocation.endOffset).includes('14:28–14:35')),'factor chapter boundary changed');
assert.ok(base.slice(deck[33].sourceCodeLocation.startOffset,deck[33].sourceCodeLocation.endOffset).includes('南亞：先看到買盤'));
let html=base.slice(0,factorDeck[0].sourceCodeLocation.startOffset)+slides.join('')+base.slice(factorDeck.at(-1).sourceCodeLocation.endOffset);
const firstStart=deck[0].sourceCodeLocation.startOffset;
const firstEnd=deck[0].sourceCodeLocation.endOffset;
// The old timetable belongs to the 9/20 venue; the 9/29 start time has not
// been supplied, so the Taipei deck shows sequence without invented clocks.
const agenda=`<section class="slide lay-agenda factor929-agenda" data-slide><div class="meta">9/29 臺北場 · 上半場與分桌實作</div><h2 tabindex="-1">今天怎麼走</h2><div class="slide-body"><div class="slide-copy"><div class="f929-agenda-grid"><article><span>01</span><strong>先找到故事</strong><p>五輪遊戲 → AI 跟生活 → 產業 → 四因子二十例</p></article><article><span>02</span><strong>接著看進出</strong><p>本人交易、籌碼線索與價格走過的路。</p></article><article><span>03</span><strong>最後算價格</strong><p>三把尺推算空間，再交給分桌老師實作。</p></article></div><p class="f929-agenda-line">今天帶走一個問題：故事成真後，這個價格還剩多少空間？</p></div></div></section>`;
html=html.slice(0,firstStart)+agenda+html.slice(firstEnd);
function replaceSlideAt(markup,index,replacement) {
  const nodes=[];
  function collect(node){if(node.tagName==='section' && (node.attrs||[]).some(a=>a.name==='data-slide')) nodes.push(node);for(const c of node.childNodes||[]) collect(c);}
  collect(parse(markup,{sourceCodeLocationInfo:true}));
  assert.equal(nodes.length,70);
  const pos=nodes[index].sourceCodeLocation;
  return markup.slice(0,pos.startOffset)+replacement+markup.slice(pos.endOffset);
}
const gameProjection='https://34-80-207-76.sslip.io/invest-class/game-929/live/projection.html';
const gamePlayer='https://34-80-207-76.sslip.io/invest-class/game-929/live/player.html';
const gameIntro=`<section class="slide factor929-game" data-slide hidden inert><div class="meta">9/29 臺北場 · 開場遊戲</div><h2 tabindex="-1">一支筆，五則消息，你會怎麼交易？</h2><div class="slide-body"><div class="slide-copy"><div class="f929-game-grid"><div><p class="f929-game-lede">每人 <b>100 萬元</b>模擬資金，開場價 <b>1,000 元</b>。老師每輪公布一則消息和本輪課堂模擬成交價；你看見價格後再決定。</p><div class="f929-game-choices"><b>剩餘現金全買</b><b>25 萬試單</b><b>賣 ¼ 持股</b><b>全部賣出</b><b>觀望</b></div><p class="f929-game-note">五輪合計<b>四次買賣</b>；觀望不扣。最後揭曉老師選了哪則、哪則沒選。</p><a class="f929-game-open" href="${gameProjection}" target="_blank" rel="noopener">開啟現場投影 ↗</a></div><div class="f929-game-join"><img src="data:image/png;base64,${gameQr}" width="245" height="245" alt="掃描加入五輪市場遊戲"><b>學員掃碼加入</b><small>${gamePlayer}</small></div></div></div></div></section>`;
const gameBridge=`<section class="slide factor929-game factor929-real-k" data-slide hidden inert><div class="meta">9/29 臺北場 · 遊戲後看一張真的日 K</div><h2 tabindex="-1">剛才是模擬；現在看群創真實走勢</h2><div class="slide-body"><div class="slide-copy"><figure class="f929-real-chart"><img src="data:image/jpeg;base64,${realGameBridgeChart}" alt="群創 3481，2026 年 3 月至 5 月真實日 K 與成交量；兩次回落、突破頸線及其後上漲"><figcaption>群創 3481｜證交所真實日 K；兩隻腳與 5/7 突破已在圖上標出。</figcaption></figure><div class="f929-stage-rail"><span><b>低位承接</b>吸籌的線索</span><span><b>第二隻腳</b>像在測試賣壓</span><span><b>站上頸線</b>價格開始發動</span><span><b>高位量增</b>回查有無派籌</span></div><p class="f929-real-note">5/5 有<a href="https://news.tvbs.com.tw/money/3195607" target="_blank" rel="noopener">外資買盤新聞</a>；新聞與價量同時出現，不能只靠 K 線判定誰在買賣。接著看分點、營收和財報。</p></div></div></section>`;
html=replaceSlideAt(html,1,gameIntro);
html=replaceSlideAt(html,2,gameBridge);
const rankingTables=[marketRanking.slice(0,10),marketRanking.slice(10)].map(group=>`<table><thead><tr><th>名次</th><th>方向</th><th>代表公司</th><th>總分／轉</th></tr></thead><tbody>${group.map(row=>`<tr><td>${row.rank<3?row.rank:row.rank===3?'暫3':'初分'}</td><td>${esc(row.direction)}</td><td>${esc(row.representative.name)}</td><td>${row.total}／${row.breakdown['轉']}</td></tr>`).join('')}</tbody></table>`).join('');
const rankingSlide=`<section class="slide lay-matrix factor929-ranking" data-slide hidden inert><div class="meta">9/29 臺北場 · 9/18 估值價 × 9/27 轉、9/29 漲因子覆核</div><h2 tabindex="-1">20 個方向：9/18 歷史初分</h2><div class="slide-body"><div class="slide-copy"><p class="calc">轉：已改變收入與本業獲利 20 分；方向已見、利潤未拆 10 分；只有舊業務漲價或訂單 0 分。漲：只有公司自述、未拆同規格價 7 分。</p><div class="table-wrap"><div class="score-two-col">${rankingTables}</div></div><div class="f929-ranking-note"><b>9/18 聯茂、南亞同分</b><span>9/24 聯茂漲後重算 ${lmLookbackScore} 分；買價變，估值分就變。</span></div><p class="calc">全市場底稿 9/15；估值價 9/18。這是固定快照，9/29 上課請看當日價格。</p></div></div></section>`;
html=replaceSlideAt(html,23,rankingSlide.replace('全市場底稿 9/15；估值價 9/18。這是固定快照，9/29 上課請看當日價格。','底稿 9/15、估值價 9/18；南亞、聯茂已雙向核原件；其餘 18 方向是初分，緯創暫列第三。'));
// The inherited 9/20 deck used an earlier ranking. Keep every on-screen score
// consistent with the reviewed 9/27 turn-factor overlay above.
const funnel929=`<section class="slide lay-note factor929-funnel" data-slide hidden inert><div class="meta">9/29 臺北場 · 全市場底稿到研究順位</div><h2 tabindex="-1">1,975 檔，先整理成 20 個研究方向</h2><div class="slide-body"><div class="slide-copy"><div class="funnel-rail"><div class="fn-row"><b class="fn-num">1,975</b><span class="fn-name">上市櫃普通股</span><span class="fn-desc">先看全市場，不從熟悉的股票倒推故事。</span></div><div class="fn-row"><b class="fn-num">60／34</b><span class="fn-name">分類組／產業名稱</span><span class="fn-desc">把做同一段生意的公司放在一起。</span></div><div class="fn-row"><b class="fn-num">20</b><span class="fn-name">研究方向</span><span class="fn-desc">逐一對照轉、缺、漲、財、估值與第四季事件。</span></div><div class="fn-row"><b class="fn-num">100</b><span class="fn-name">同一把尺評分</span><span class="fn-desc">轉缺漲財 60 分＋估值 20 分＋Q4 催化 20 分。</span></div></div><p class="calc">9/27 重判「轉」、9/29 重判「漲」後：聯茂、南亞同為 ${lmScore} 分，緯創 ${marketRow('3231').total}，中砂 ${marketRow('1560').total}，奇鋐 ${marketRow('3017').total}。<b>這是研究順序；能否買，要再看當日價格。</b></p></div></div></section>`;
html=replaceSlideAt(html,7,funnel929.replace('9/27 重新判定「轉」後：','9/18 估值價、9/27 重新判定「轉」後：'));
const priority929=`<section class="slide lay-matrix factor929-priority" data-slide hidden inert><div class="meta">9/29 臺北場 · 產業地圖</div><h2 tabindex="-1">先研究誰？分數和價格分開看</h2><div class="slide-body"><div class="slide-copy"><table><thead><tr><th>研究順位</th><th>方向／代表公司</th><th>總分／轉</th><th>我上台要問的一句話</th></tr></thead><tbody><tr><td>1</td><td>CCL／聯茂</td><td>${scoreCell('6213')}</td><td>轉：低損耗材料升級；漲：公司稱調價，未拆同規格價只算半分；財：Q2 營益率升至 16.03%。</td></tr><tr><td>1</td><td>塑化與電子材料／南亞</td><td>${scoreCell('1303')}</td><td>電子材料已改變獲利結構；9/18 估值空間約 +0.95%，價格還值得追嗎？</td></tr><tr><td>暫3</td><td>ODM／緯創</td><td>${scoreCell('3231')}</td><td>新平台整櫃交貨，後續毛利與每股獲利能留多少？</td></tr><tr><td>初分</td><td>製程耗材／中砂</td><td>${scoreCell('1560')}</td><td>需求與產能能否變成可驗證的季度獲利？</td></tr><tr><td>初分</td><td>散熱／奇鋐</td><td>${scoreCell('3017')}</td><td>ASIC 液冷出貨放大後，利潤率能否跟上？</td></tr></tbody></table><div class="f929-prior-window"><b>9/20 高雄場四家優先研究｜9/21 開盤到 9/24 收盤</b><div><span>聯茂 <strong>+15.53%</strong></span><span>智邦 <strong>+2.99%</strong></span><span>緯創 <strong>−2.12%</strong></span><span>光聖 <strong>−3.77%</strong></span></div></div><p class="calc">目標若是 2–3 個月有 40–50% 空間，仍須逐檔用當日價格重算；下一頁先看完整 20 個方向。</p></div></div></section>`;
html=replaceSlideAt(html,22,priority929.replace('9/29 臺北場 · 產業地圖','9/29 臺北場 · 9/18 估值排序快照').replace('目標若是 2–3 個月有 40–50% 空間，仍須逐檔用當日價格重算；下一頁先看完整 20 個方向。','<div class="f929-lm-review"><div><b>課後可買起點</b><small>9/21 開盤</small><strong>515 元</strong></div><em>→</em><div><b>臺北場回頭看</b><small>9/24 官方收盤</small><strong>595 元 <mark>+15.53%</mark></strong></div><div><b>三把尺重算</b><small>模型價 689.17 元</small><strong>空間 36.47% → 15.83%</strong><small>同一規則（9/27 轉＋9/29 漲）：研究分 '+lmScore+' → '+lmLookbackScore+'</small></div></div><p class="f929-lm-foot">9/20 台上：550 元、估值空間 +25.30%；9/18 課前收盤 505→9/24 595 元是 +17.82%，不是學員課後可買的漲幅。聯茂「漲、財」已有原件，「轉」仍待新材料利潤；價格漲後重算空間。</p>'));
function reviseSlide(index, from, to) {
  const nodes=[];function collect(node){if(node.tagName==='section' && node.attrs?.some(a=>a.name==='data-slide'))nodes.push(node);for(const c of node.childNodes||[])collect(c)}
  collect(parse(html,{sourceCodeLocationInfo:true}));
  const node=nodes[index],loc=node.sourceCodeLocation,old=html.slice(loc.startOffset,loc.endOffset);
  assert.ok(old.includes(from),`missing old copy on slide ${index+1}: ${from}`);
  html=html.slice(0,loc.startOffset)+old.replace(from,to)+html.slice(loc.endOffset);
}
reviseSlide(9,'五家候選：先看兩家，怎麼把生意變成價格','9/16 估值示範：兩家怎麼把生意變成價格');
reviseSlide(10,'另外三家：哪個條件，會把空間推上去？','9/16 估值示範：另外三家的條件');
reviseSlide(9,'緯創為本輪基準','緯創是 9/16 估值示範的基準');
reviseSlide(10,'五家是研究候選','這五家是 9/16 估值比較例');
reviseSlide(14,'評分 56 分，在合格優先名單內。','9/27 重判後 32 分；先看出貨與獲利，再用現價重算。');
reviseSlide(15,'獲利傳導不給分——42 分。','獲利傳導尚待驗收；9/27 重判後 44 分。');
reviseSlide(16,'57 分全場第二，但缺 Q4 具名事件，不進名單。','9/27 重判後 37 分；舊業務漲價不算新獲利引擎，還要確認稀釋與現價。');
reviseSlide(17,'42 分——Q2 已改善是已發生，下一個可查的第四季事件還沒出現。','9/27 重判後 32 分；Q2 已改善，下一個第四季事件仍待驗證。');
reviseSlide(18,'66 分全場最高；Q4 擴產是法人推估不是公司承諾，獲利傳導不給分。',`9/18 估值價、9/27 轉與 9/29 漲重判後與南亞同為 ${lmScore} 分；9/24 收盤 595 元時需重新算估值分。`);
reviseSlide(18,'漲價漲在便宜那一層，受惠的是<b>做量</b>的人。','公司已提漲價效應；法人研判一般材料調價較明顯。低損耗材料升級另給轉 10 分，利潤占比待拆。');
reviseSlide(18,'漲的是低階料','一般材料調價');
reviseSlide(18,'不是高階升級','高階升級另追');
reviseSlide(19,'評分 54 分，在合格優先名單內。','9/27 重判後 34 分；缺的是原料而非產品，出貨仍待驗證。');
reviseSlide(20,'中砂 47 分不低，被擋下來的原因只有一個：','中砂 47 分，目前列條件追蹤；9/16 模型價低於現價：');
reviseSlide(21,'十到十二月，要看到哪些進展？','五個估值例子：十到十二月驗什麼？');
reviseSlide(21,'追哪一家','示範個案');
reviseSlide(67,'三個步驟都要留字。','兩人一組，各選一檔；四分鐘填：賣什麼／誰付錢、哪個因子已發生、用哪把尺、下一個查什麼數字。同伴再問一個反證。');
for(let index=8;index<=21;index++) {
  const nodes=[];function collect(node){if(node.tagName==='section'&&node.attrs?.some(a=>a.name==='data-slide'))nodes.push(node);for(const c of node.childNodes||[])collect(c)}
  collect(parse(html,{sourceCodeLocationInfo:true}));
  const loc=nodes[index].sourceCodeLocation,old=html.slice(loc.startOffset,loc.endOffset);
  const updated=old.replace(/<div class="meta">[^<]*<\/div>/,`<div class="meta">9/29 臺北場 · 9/16 收盤估值示範（新版研究排序見第 24 頁）</div>`);
  assert.notEqual(updated,old,`slide ${index+1} missing meta`);
  html=html.slice(0,loc.startOffset)+updated+html.slice(loc.endOffset);
}
const close=`<section class="slide lay-note factor929-close" data-slide hidden inert><div class="meta">9/29 臺北場 · 課後連結</div><h2 tabindex="-1">課後，從這個入口接著看</h2><div class="slide-body"><div class="slide-copy"><div class="f929-close-grid"><article><b>課程總入口</b><p>9/29 簡報、四因子案例、產業地圖與估值小教室。</p><a href="course-hub-929.html" target="_blank" rel="noopener">34-80-207-76.sslip.io/invest-class/materials/course-hub-929.html</a></article><article><b>全市場產業地圖</b><p>20 個方向重新判定「轉」，按同一套分數排序。</p><a href="market-observer-929.html" target="_blank" rel="noopener">34-80-207-76.sslip.io/invest-class/materials/market-observer-929.html</a></article></div><div class="f929-close-qr"><img src="data:image/png;base64,${hubQr}" width="150" height="150" alt="掃描開啟 9/29 課程總入口"><div><b>掃碼帶走課程總入口</b><p>簡報裡 9/16、9/18 的估值價格是歷史示範；重新判斷時，換成當日價格再算。</p></div></div></div></div></section>`;
html=replaceSlideAt(html,69,close);
// The 9/20 hand-off clock and closing price are historical, not Taipei logistics.
html=html.replace('<h2 tabindex="-1">15:25休息，15:35接分桌實作</h2>','<h2 tabindex="-1">三把尺講完，交給分桌老師實作</h2>')
  .replace('<b class="sc-key">15:25</b>','<b class="sc-key">先休息</b>')
  .replace('<b class="sc-key">15:35</b>','<b class="sc-key">再分桌</b>')
  .replace('<b class="sc-key">先休息</b><span class="sc-val">休息</span>','<b class="sc-key">休息</b><span class="sc-val">整理一個最想問的價格</span>')
  .replace('<b class="sc-key">再分桌</b><span class="sc-val">接分桌實作</span>','<b class="sc-key">分桌</b><span class="sc-val">帶上手邊持股與當前價格</span>')
  .replace('今天的比較價是2026-09-16（三）收盤。','簡報中的估值示範價取自 2026-09-16（三）收盤，並非 9/29 即時價。');
html=html.replace('<div class="meta">上半場結束後｜休息10分鐘</div>','<div class="meta">9/29 臺北場 · 休息後接三把尺</div>')
  .replace('塑化有什麼轉機','電子材料占比與獲利怎麼變')
  .replace('<b>轉20</b>＝以前不好、現在變好','<b>轉20</b>＝公司的收入結構正在改變')
  .replace('9 月 20 日・課堂投影','9 月 29 日・課堂投影')
  .replace('研究與講稿更新 2026-09-20','四因子研究更新 2026-09-26');
html=html.replace(/<div class="meta">(?:14|15):\d{2}[^<]*<\/div>/g,match=>`<div class="meta">9/29 臺北場 · ${esc(match.replace(/<[^>]+>/g,'').replace(/^(?:14|15):\d{2}(?:–(?:14|15):\d{2})?\s*(?:·\s*)?/,''))||'課堂投影'}</div>`);
const style=`\n/* 9/29 Taipei factor chapter: data first, projector legible. */
body.deck .slide.factor929-agenda .slide-body{display:block!important;justify-content:flex-start!important;align-items:stretch!important}.factor929-agenda .slide-copy{width:100%;max-width:none}.f929-agenda-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:30px}.f929-agenda-grid article{min-height:270px;border-top:5px solid #a6533b;background:#fffdf8;padding:22px 25px;display:flex;flex-direction:column}.f929-agenda-grid span{font:700 55px serif;color:#a6533b}.f929-agenda-grid strong{font-size:29px}.f929-agenda-grid p{font-size:21px;line-height:1.45}.f929-agenda-line{font-size:26px;border-left:4px solid #a6533b;padding:18px 22px;margin-top:28px;background:#f2e9dd}body.deck .slide.factor929 .slide-body{display:block!important;max-width:none!important}body.deck .slide.factor929 .slide-copy{width:100%;max-width:none;font-size:20px;line-height:1.35}body.deck .slide.factor929 h2{font-size:clamp(34px,3.1vw,47px);margin:0 0 12px}body.deck .factor929 .f929-lede{font-size:25px;margin:8px 0 25px}.f929-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.f929-stat{background:#fffdf8;border:1px solid #d8cdbb;border-top:4px solid #a6533b;padding:20px 17px;min-height:315px;display:flex;flex-direction:column}.f929-factor{font:700 54px/1.1 serif;color:#a6533b}.f929-question{font-size:21px;min-height:58px}.f929-median{font-weight:800;font-size:37px;margin-top:16px}.f929-excess{font-weight:750;font-size:27px;margin-top:12px}.f929-stat small{display:block;font-size:15px;font-weight:500;color:#6a665d}.factor929 .pos{color:#a6533b}.factor929 .neg{color:#2e625b}.factor929 .f929-bottom{font-size:24px;border-left:4px solid #a6533b;background:#f2e9dd;padding:13px 18px;margin:18px 0 8px}.factor929 .f929-foot{font-size:15px;line-height:1.35;color:#615f59;margin:12px 0 0}.f929-rows{display:grid;gap:5px}.f929-row{display:grid;grid-template-columns:minmax(0,1fr) 215px 165px;align-items:center;gap:14px;background:#fffdf8;border-bottom:1px solid #d8cdbb;padding:7px 14px;min-height:103px}.f929-person{display:grid;grid-template-columns:245px minmax(0,1fr);gap:0 9px;align-items:start}.f929-person strong{font-size:24px;line-height:1.2}.f929-person strong small{font:500 15px system-ui;color:#68645e}.f929-headline{font-size:19px;font-weight:700;line-height:1.2}.f929-story{grid-column:1/-1;color:#3c3a35;font-size:17px;line-height:1.3;margin-top:3px}.f929-tags{display:inline-flex;gap:3px;grid-column:1;grid-row:2}.f929-tags i{font-style:normal;border:1px solid #a6533b;border-radius:50%;width:20px;height:20px;line-height:18px;text-align:center;font-size:13px;color:#a6533b}.f929-trend{text-align:center}.f929-spark{display:block;width:100%;height:56px}.f929-trend small{font-size:12px;color:#66635c}.f929-return{text-align:right;line-height:1.1}.f929-return b{display:block;font-size:30px}.f929-return small{display:block;font-size:13px;color:#5e5b54;margin-top:5px}.f929-compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.f929-compare-card{background:#fffdf8;border:1px solid #d8cdbb;padding:12px 17px;min-width:0}.f929-compare-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px}.f929-compare-top strong{font-size:29px}.f929-compare-top strong small{font-size:17px;font-weight:400}.f929-compare-top b{font-size:32px;text-align:right}.f929-compare-top b small{display:block;font-size:14px;font-weight:500;color:#68645e}.f929-compare-card p{font-size:17px;line-height:1.35;min-height:70px;margin:7px 0}.f929-candle{display:block;width:100%;height:auto;max-height:215px}.f929-axis{display:flex;justify-content:space-between;font-size:13px;color:#68645e}.f929-compare-tail{font-size:17px;border-top:1px solid #d8cdbb;margin-top:8px;padding-top:7px}@media(max-height:800px){body.deck .slide.factor929 h2{font-size:33px;margin:0 0 7px}.f929-row{grid-template-columns:minmax(0,1fr) 180px 145px;gap:8px;min-height:82px;padding:4px 10px}.f929-person{grid-template-columns:225px minmax(0,1fr);gap:0 5px}.f929-person strong{font-size:21px}.f929-headline{font-size:17px}.f929-story{font-size:15px;line-height:1.2;margin-top:1px}.f929-spark{height:42px}.f929-trend small{font-size:10px}.f929-return b{font-size:25px}.f929-return small{font-size:11px;margin-top:2px}.factor929 .f929-foot{font-size:12px;margin-top:5px}.factor929 .f929-bottom{font-size:21px;margin:10px 0 5px;padding:9px 14px}.f929-compare-card p{min-height:52px}.f929-candle{max-height:165px}.f929-stats .f929-stat{min-height:275px;padding:14px}.factor929 .f929-lede{font-size:21px;margin:5px 0 14px}}@media(max-width:900px){.f929-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.f929-stat{min-height:0}.f929-row{grid-template-columns:minmax(0,1fr) 120px}.f929-trend{display:none}.f929-person{grid-template-columns:1fr}.f929-story{grid-column:1}.f929-compare{grid-template-columns:1fr}}\n`;
assert.ok(html.includes('</style>'));
const finishingStyle=`
.f929-person strong small{display:block;font-size:13px;margin-top:2px}.f929-return small{font-size:15px}.f929-game-grid{display:grid;grid-template-columns:minmax(0,1fr) 285px;gap:28px;align-items:start}.f929-game-lede{font-size:28px;line-height:1.45;margin:8px 0 24px}.f929-game-choices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.f929-game-choices b{font-size:24px;text-align:center;border:1px solid #b9aa96;background:#fffdf8;padding:10px}.f929-game-note{font-size:22px}.f929-game-open{display:inline-block;background:#211f1b;color:#fff;padding:14px 24px;font-size:24px;text-decoration:none}.f929-game-join{display:flex;flex-direction:column;align-items:center;background:#fffdf8;border:1px solid #d8cdbb;padding:18px;text-align:center}.f929-game-join b{font-size:22px}.f929-game-join small{font-size:11px;overflow-wrap:anywhere}.f929-game-candle{display:block;width:100%;max-height:330px;background:#fffdf8;border:1px solid #d8cdbb}.f929-game-legend{display:flex;justify-content:space-between;gap:5px;font-size:17px;margin:9px 0}.f929-game-bridge-line{font-size:24px;margin:14px 0;border-left:4px solid #a6533b;padding:9px 16px;background:#f2e9dd}.f929-close-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.f929-close-grid article{background:#fffdf8;border-top:5px solid #a6533b;padding:27px;min-height:250px}.f929-close-grid b{font-size:30px}.f929-close-grid p{font-size:22px}.f929-close-grid a{font-size:17px;overflow-wrap:anywhere}.f929-close-note{font-size:23px;margin-top:30px}.factor929-close .slide-copy,.factor929-game .slide-copy{width:100%;max-width:none}@media(max-height:800px){.f929-game-lede{font-size:22px;margin:4px 0 14px}.f929-game-choices b{font-size:20px;padding:7px}.f929-game-note{font-size:18px}.f929-game-join img{width:205px;height:205px}.f929-game-candle{max-height:290px}.f929-game-legend{font-size:14px}.f929-game-bridge-line{font-size:20px}.f929-close-grid article{min-height:220px}.f929-close-grid b{font-size:25px}.f929-close-grid p{font-size:18px}.f929-close-grid a{font-size:14px}.factor929 .f929-foot{font-size:13px}}
`;
const recapStyle=`.f929-game-recap{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin:12px 0 22px}.f929-game-recap article{background:#fffdf8;border-top:5px solid #a6533b;padding:20px;min-height:245px}.f929-game-recap span{font:700 48px serif;color:#a6533b}.f929-game-recap b{display:block;font-size:27px}.f929-game-recap p{font-size:22px;line-height:1.4}.f929-close-qr{display:flex;gap:22px;align-items:center;margin-top:16px}.f929-close-qr img{width:150px;height:150px;border:8px solid #fff;background:#fff}.f929-close-qr b{font-size:26px}.f929-close-qr p{font-size:21px;max-width:750px}@media(max-height:800px){.f929-game-recap article{min-height:205px;padding:15px}.f929-game-recap span{font-size:37px}.f929-game-recap b{font-size:24px}.f929-game-recap p{font-size:18px}.f929-game-bridge-line{margin:10px 0}.f929-close-qr img{width:125px;height:125px}.f929-close-qr b{font-size:21px}.f929-close-qr p{font-size:18px}}`;
const caseStyle=`
body.deck .slide.factor929.case{padding-top:34px}body.deck .slide.factor929.case h2{font-size:clamp(31px,2.85vw,43px);margin:3px 0 9px}.factor929.case .f929-case-story{font-size:24px;line-height:1.36;margin:0 0 17px;max-width:1130px}.f929-case-grid{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:22px;align-items:stretch}.f929-case-evidence,.f929-case-market{background:#fffdf8;border:1px solid #d8cdbb}.f929-case-evidence{padding:12px 17px 14px}.f929-case-evidence h3{font-size:19px;letter-spacing:.04em;margin:0 0 7px;color:#665c4e}.f929-case-evidence ul{list-style:none;padding:0;margin:0}.f929-factor-line{display:flex;gap:11px;align-items:flex-start;border-top:1px solid #e2d8ca;padding:10px 0;min-height:70px;font-size:18px;line-height:1.35}.f929-factor-mark{flex:none;display:flex;align-items:center;justify-content:center;width:42px;height:42px;border:1.5px solid #a6533b;border-radius:50%;color:#a6533b;font:700 25px/1 serif}.f929-factor-line.pending .f929-factor-mark{border-color:#aaa39a;color:#77726b}.f929-factor-body{display:block}.f929-factor-body b{display:inline-block;font-size:13px;line-height:1.2;background:#a6533b;color:white;padding:4px 7px;margin-right:8px;vertical-align:2px;letter-spacing:.06em}.f929-factor-line.pending .f929-factor-body b{background:#e7e2d9;color:#69645d}.f929-case-market{padding:13px 16px;display:flex;flex-direction:column}.f929-case-result{display:grid;grid-template-columns:1.1fr 1fr;gap:12px;border-bottom:1px solid #dfd3c1;padding-bottom:8px}.f929-case-result small{font-size:14px;color:#5d5b54;display:block}.f929-case-result strong{font-size:38px;line-height:1.16;white-space:nowrap}.f929-case-result em{font-size:15px;font-weight:500;font-style:normal;margin-left:4px;color:#5d5b54}.f929-case-chart{margin-top:auto}.f929-case-chart .f929-candle{max-height:none;width:100%;height:auto}.f929-case-chart .f929-axis{font-size:14px}.f929-case-price{font-size:13px;color:#666159;line-height:1.3;margin:4px 0 0}.f929-case-price span{display:block}.f929-case-takeaway{display:flex;gap:17px;align-items:flex-start;background:#f2e9dd;border-left:5px solid #a6533b;padding:11px 15px;margin:15px 0 7px;font-size:19px;line-height:1.35}.f929-case-takeaway b{white-space:nowrap;color:#a6533b}.f929-case-source{display:flex;gap:13px;flex-wrap:wrap;align-items:center;margin:0;font-size:13px;color:#666159}.f929-case-source a{color:#9c4935}@media(max-height:800px){body.deck .slide.factor929.case{padding-top:20px}body.deck .slide.factor929.case h2{font-size:29px;margin:0 0 5px}.factor929.case .f929-case-story{font-size:19px;margin:0 0 10px}.f929-case-grid{gap:14px}.f929-case-evidence{padding:7px 12px}.f929-case-evidence h3{font-size:16px;margin:0 0 4px}.f929-factor-line{font-size:17px;min-height:54px;padding:6px 0;gap:8px}.f929-factor-mark{width:33px;height:33px;font-size:20px}.f929-factor-body b{font-size:11px;padding:3px 5px;margin-right:5px}.f929-case-market{padding:8px 12px}.f929-case-result strong{font-size:30px}.f929-case-result small{font-size:12px}.f929-case-chart .f929-candle{max-height:230px}.f929-case-chart .f929-axis{font-size:11px}.f929-case-price{font-size:11px}.f929-case-takeaway{font-size:17px;padding:7px 11px;margin:9px 0 4px}.f929-case-source{font-size:11px}}@media(max-width:900px){.f929-case-grid{grid-template-columns:1fr}.f929-case-chart .f929-candle{max-height:130px}.f929-case-result strong{font-size:29px}}
`;
const caseFillStyle=`.f929-result-raw{display:block!important;margin-top:2px;color:#665c4e;font-size:13px!important}.f929-case-chart{margin-top:12px}.factor929.case .f929-factor-line.confirmed{font-size:20px}.factor929.case .f929-factor-line.absent{font-size:15px;color:#77736c}.factor929.case .f929-factor-line.absent .f929-factor-mark{border-color:#aaa39a;color:#77726b}.factor929.case .f929-factor-line.absent .f929-factor-body b{background:#e7e2d9;color:#69645d}@media(min-height:700px) and (min-width:1000px){.f929-case-grid{min-height:385px}.f929-factor-line{min-height:79px}}@media(max-height:800px){.factor929.case .f929-factor-line.confirmed{font-size:18px}}`;
const caseStateStyle=`.factor929.case .f929-factor-body b{font-size:14px;vertical-align:1px}.factor929.case .f929-factor-line.not-met .f929-factor-mark{border-color:#77726b;color:#77726b}.factor929.case .f929-factor-line.not-met .f929-factor-body b{background:#fffdf8;color:#595650;border:1px solid #aaa39a}.factor929.case .f929-factor-line.not-met{background:repeating-linear-gradient(135deg,transparent,transparent 8px,#f4f0e8 8px,#f4f0e8 9px)}`;
const bridgeStyle=`.f929-bridge-layout{display:grid;grid-template-columns:1.08fr 0.92fr;gap:24px}.f929-bridge-setup{font-size:25px;margin:5px 0 22px;line-height:1.45}.f929-bridge-prices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.f929-bridge-prices article{border-top:4px solid #a6533b;background:#fffdf8;padding:17px 12px;min-height:215px}.f929-bridge-prices small{display:block;font-size:16px;line-height:1.35;min-height:48px}.f929-bridge-prices b,.f929-bridge-prices strong{display:block;white-space:nowrap}.f929-bridge-prices b{font-size:25px;margin:16px 0 6px}.f929-bridge-prices strong{font-size:35px;color:#a6533b}.f929-bridge-chart{background:#fffdf8;border:1px solid #d8cdbb;padding:13px}.f929-bridge-chart p{font-size:20px;margin:8px 2px}.f929-bridge-next{font-size:23px;line-height:1.42;border-left:5px solid #a6533b;background:#f2e9dd;padding:13px 18px;margin:20px 0 8px}.f929-bridge-checks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.f929-bridge-checks article{background:#fffdf8;border:1px solid #d8cdbb;padding:12px 15px;min-height:92px}.f929-bridge-checks b{display:block;color:#a6533b;font-size:20px}.f929-bridge-checks span{font-size:17px}.f929-bridge-source{font-size:15px;color:#615f59}.f929-bridge-source a{color:#9c4935}@media(max-height:800px){.f929-bridge-setup{font-size:20px;margin:0 0 12px}.f929-bridge-prices article{min-height:160px;padding:10px}.f929-bridge-prices small{font-size:13px;min-height:38px}.f929-bridge-prices b{font-size:21px;margin:10px 0 4px}.f929-bridge-prices strong{font-size:28px}.f929-bridge-chart .f929-candle{max-height:205px}.f929-bridge-chart p{font-size:16px}.f929-bridge-next{font-size:19px;margin:12px 0 5px;padding:9px 13px}.f929-bridge-checks article{min-height:70px;padding:8px 11px}.f929-bridge-checks b{font-size:17px}.f929-bridge-checks span{font-size:14px}.f929-bridge-source{font-size:12px}}@media(max-width:900px){.f929-bridge-layout{grid-template-columns:1fr}}`;
const peakStyle=`.factor929.case .f929-case-result{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.factor929.case .f929-case-result>div{min-width:0}.factor929.case .f929-case-result strong{font-size:clamp(24px,2.45vw,34px)}.factor929.case .f929-case-result small{font-size:14px;line-height:1.2}.factor929.case .f929-case-result>div>small:first-child{font-size:18px;font-weight:700;white-space:nowrap}.factor929.case .f929-case-price{font-size:13px;line-height:1.3}.factor929.summary .f929-bottom{font-size:22px}@media(max-height:800px){.factor929.case .f929-case-result strong{font-size:clamp(21px,2.2vw,29px)}.factor929.case .f929-case-result small{font-size:12px}.factor929.case .f929-case-result>div>small:first-child{font-size:17px}.factor929.case .f929-case-price{font-size:11px}.factor929.summary .f929-bottom{font-size:19px}}`;
const rankingStyle=`body.deck .slide-controls{padding-top:0}.factor929-ranking .score-two-col td{font-size:22px;padding:7px 9px}.factor929-ranking .score-two-col th{font-size:18px;padding:6px 9px}.factor929-ranking .f929-ranking-note{display:flex;gap:18px;align-items:baseline;background:#f2e9dd;border-left:4px solid #a6533b;padding:13px 18px;margin-top:16px;font-size:23px}.factor929-ranking .f929-ranking-note b{white-space:nowrap}.f929-priority-route{display:flex;align-items:stretch;gap:12px;margin-top:22px}.f929-priority-route div{flex:1;border-top:4px solid #a6533b;background:#fffdf8;padding:13px 17px}.f929-priority-route b{display:block;font-size:23px}.f929-priority-route span{display:block;font-size:17px}.f929-priority-route em{align-self:center;font-size:34px;font-style:normal;color:#a6533b}.factor929-priority .calc{margin-top:14px}@media(max-height:800px){.factor929-ranking .score-two-col td{font-size:16px;padding:1px 7px}.factor929-ranking .score-two-col th{font-size:16px;padding:3px 7px}.factor929-ranking .f929-ranking-note{font-size:17px;padding:7px;margin-top:10px}.f929-priority-route{margin-top:10px}.f929-priority-route div{padding:8px 13px}.f929-priority-route b{font-size:20px}.f929-priority-route span{font-size:15px}.factor929-priority .calc{font-size:19px;margin-top:8px}}`;
const liveGameStyle=`.factor929-real-k .slide-copy{width:100%;max-width:none}.f929-real-chart{margin:0;background:#fffdf8;border:1px solid #d8cdbb;padding:5px 10px}.f929-real-chart img{display:block;width:100%;height:min(49vh,410px);object-fit:contain}.f929-real-chart figcaption{font-size:14px;color:#665f55;margin:0 8px}.f929-stage-rail{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:9px}.f929-stage-rail span{border-top:3px solid #a6533b;background:#fffdf8;padding:5px 9px;font-size:17px}.f929-stage-rail b{display:block;font-size:19px;color:#a6533b}.f929-real-note{font-size:17px;margin:8px 0 0}.f929-real-note a{color:#a6533b}@media(max-height:800px){.f929-real-chart img{height:min(44vh,335px)}.f929-stage-rail span{font-size:14px}.f929-stage-rail b{font-size:16px}.f929-real-note{font-size:14px}}`;
const lmReviewStyle=`.f929-prior-window{margin-top:10px;border-top:3px solid #a6533b;background:#fffdf8;padding:7px 12px}.f929-prior-window>b{font-size:16px}.f929-prior-window>div{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:4px}.f929-prior-window span{font-size:16px;border-right:1px solid #d9cebe}.f929-prior-window span:last-child{border:0}.f929-prior-window strong{font-size:19px;color:#a6533b} .f929-lm-review{display:grid;grid-template-columns:1fr 30px 1fr 1.25fr;gap:14px;align-items:stretch;margin-top:12px}.f929-lm-review>div{border-top:4px solid #ad563a;background:#fffdf8;padding:10px 15px}.f929-lm-review b,.f929-lm-review small,.f929-lm-review strong{display:block}.f929-lm-review b{font-size:17px}.f929-lm-review small{font-size:13px;color:#665f55}.f929-lm-review strong{font-size:27px;margin-top:3px;white-space:nowrap}.f929-lm-review em{font-size:28px;align-self:center;text-align:center;font-style:normal}.f929-lm-review mark{background:#ad563a;color:white;font-size:21px;padding:1px 6px}.f929-lm-foot{font-size:16px;line-height:1.36;margin-top:9px}`;
html=html.replace('</style>',style+lmReviewStyle+finishingStyle+recapStyle+caseStyle+caseFillStyle+caseStateStyle+peakStyle+bridgeStyle+rankingStyle+liveGameStyle+'</style>');
html=html.replace('<title>','<title>9/29 臺北場｜');
// The live route skips detailed research examples. G lets the speaker jump
// directly to a numbered slide while keeping the ordinary arrow controls.
const deckEnd='show(0,false);})();</script></body></html>';
assert.ok(html.includes(deckEnd),'base deck navigation changed');
html=html.replace(deckEnd,`document.addEventListener('keydown',e=>{if(e.key.toLowerCase()!=='g'||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.closest('input,textarea,select,[contenteditable=true]'))return;e.preventDefault();const asked=window.prompt('跳到第幾頁？（1–'+slides.length+'）');if(asked===null)return;const n=Number(asked);if(Number.isInteger(n)&&n>=1&&n<=slides.length)show(n-1);});show(0,false);})();</script></body></html>`);
assert.equal((html.match(/<section class="slide(?: [^"]*)?" data-slide/g)||[]).length,70);
assert.ok(!html.includes('三個月期末 -4.92%'),'old factor baseline leaked');
assert.ok(!html.includes('合格優先名單') && !html.includes('57 分全場第二') && !html.includes('66 分全場最高'),'pre-9/27 ranking leaked');
assert.ok(html.includes(`聯茂、南亞同為 ${lmScore} 分`) && html.includes('9/27 重判後 37 分'),'reviewed turn-factor ranking missing');
for(const stale of ['同為 66 分','研究分 66 →','66／10','66／20','重算 58 分','9/27 轉因子重判後'])assert.ok(!html.includes(stale),`pre-9/29 price-factor score leaked: ${stale}`);
assert.ok(!html.includes('${'),'uninterpolated template placeholder in classroom-929.html');
assert.ok(html.includes('game-929/live/projection.html') && html.includes('game-929/live/player.html') && html.includes('course-hub-929.html') && html.includes('market-observer-929.html'),'9/29 live and after-class links missing');
assert.ok(!html.includes('pen-market-game.html') && !html.includes('after-class.html'),'9/20 game or factor handout leaked into Taipei deck');
assert.ok(!html.includes(gameScenario.name),'game answer must not be printed in the pre-class deck');
if(process.argv.includes('--check')) assert.equal(fs.readFileSync(target,'utf8'),html,'classroom-929.html stale; run --write');
else if(process.argv.includes('--write')) fs.writeFileSync(target,html);
else throw Error('Usage: node build-classroom-929.mjs --write | --check');
console.log(JSON.stringify({target,slides:70,events:rows.length,groups:stats.map(x=>({factor:x.f,median:x.median,excess:x.excess})),mode:process.argv.includes('--write')?'write':'check'},null,2));
