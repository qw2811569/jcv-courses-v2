// 9/29 lecture handout and projector page, generated from the frozen event study.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = import.meta.dirname;
const study = path.join(root, 'assets/factor-event-study');
const data = JSON.parse(fs.readFileSync(path.join(study, 'event-study-results-929.json'), 'utf8'));
const target = path.join(root, '分享教材/factor-929.html');
const order = ['轉', '缺', '漲', '財'];
const question = {
  轉: '原本靠什麼賺，現在靠什麼賺？',
  缺: '客戶現在想買，供應真的跟得上嗎？',
  漲: '賣給客戶的東西，有沒有真正賣得更貴？',
  財: '前面三件事，最後有沒有留下更多錢？',
};
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const pct = value => `${value >= 0 ? '+' : ''}${Number(value).toFixed(2)}%`;
const pp = value => `${value >= 0 ? '+' : ''}${Number(value).toFixed(2)}`;
const median = values => {const sorted = [...values].sort((a,b)=>a-b); return sorted.length % 2 ? sorted[(sorted.length-1)/2] : (sorted[sorted.length/2-1]+sorted[sorted.length/2])/2;};
const peakToEnd = row => ((100 + row.reference_adjusted_change_pct) / (100 + row.highest_close_change_pct) - 1) * 100;
const cases = data.results.filter(row => row.complete_three_months && row.included_in_summary);
assert.equal(cases.length, data.results.length, '9/29 teaching page requires complete three-month TWSE cases');
assert.ok(cases.every(row => order.includes(row.factor) && row.date.startsWith('2026-')));
assert.ok(order.every(f => cases.filter(row => row.factor === f).length === 5), '9/29 requires five cases per factor');
assert.equal(new Set(cases.map(row => row.id)).size, 20, 'duplicate event ID');
const deepRetreat=cases.filter(row=>peakToEnd(row)<-20);
const roseThenRetreated=deepRetreat.filter(row=>row.highest_close_change_pct>15);
const shallowRetreat=cases.filter(row=>peakToEnd(row)>-5);
assert.deepEqual([deepRetreat.length,roseThenRetreated.length,shallowRetreat.length],[8,7,4]);

function candles(row) {
  const byDate = new Map();
  for (const src of row.price_sources) {
    const raw = JSON.parse(fs.readFileSync(path.join(study, src.path), 'utf8'));
    assert.equal(raw.stat, 'OK');
    const i = Object.fromEntries(raw.fields.map((name, index) => [name, index]));
    for (const item of raw.data) {
      const [year, month, day] = item[0].split('/').map(Number);
      const date = `${year+1911}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      const value = name => Number(String(item[i[name]]).replaceAll(',', ''));
      const candle = {date, open:value('開盤價'), high:value('最高價'), low:value('最低價'), close:value('收盤價')};
      if (Object.values(candle).slice(1).every(Number.isFinite) && date >= row.base_date.slice(0,10) && date <= row.end_date.slice(0,10)) byDate.set(date,candle);
    }
  }
  const series = [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  assert.ok(series.length >= 20 && series[0].date === row.base_date.slice(0,10) && series.at(-1).date === row.end_date.slice(0,10), row.id);
  let nextOpen='';
  if (row.time_status==='verified' && row.published_at) {
    const beforeOpen=row.published_at.slice(11,16)<'09:00';
    const first=series.find(c=>beforeOpen ? c.date>=row.date : c.date>row.date);
    if (first) {
      let firstOpen=first, lockedDays=0;
      while (firstOpen) {
        const index=series.findIndex(c=>c.date===firstOpen.date);
        const prior=series[index-1];
        const locked=prior && firstOpen.open===firstOpen.high && firstOpen.high===firstOpen.low && firstOpen.low===firstOpen.close && firstOpen.close/prior.close>=1.095;
        if (!locked) break;
        lockedDays++;
        firstOpen=series[index+1];
      }
      assert.ok(firstOpen,`${row.id} no unlocked trading day in window`);
      const label=lockedDays?`連續 ${lockedDays} 個一字漲停後，首個非一字交易日開盤`:(beforeOpen?'消息日開盤':'消息後下一個完整交易日開盤');
      nextOpen=`<p class="access">${label}：${escape(firstOpen.date)} ${firstOpen.open} 元${lockedDays?'；這是價格參照，實際能否成交還要看委託與量':''}。</p>`;
    }
  }
  const plot=series.map(c=>{
    const factor=(row.corporate_actions||[]).filter(a=>c.date<a.date).reduce((v,a)=>v*a.reference/a.prior_close,1);
    return {...c,open:c.open*factor,high:c.high*factor,low:c.low*factor,close:c.close*factor};
  });
  const W=900,H=230,pad=28, lo=Math.min(...plot.map(c=>c.low)), hi=Math.max(...plot.map(c=>c.high));
  const y=n=>pad+(hi-n)/(hi-lo)*(H-pad*2), step=(W-pad*2)/series.length;
  const eventIndex=series.findIndex(c=>c.date===row.date);
  const eventX=eventIndex<0 ? null : pad+(eventIndex+.5)*step;
  const eventMarker=eventX===null ? '' : `<line x1="${eventX.toFixed(1)}" x2="${eventX.toFixed(1)}" y1="28" y2="202" stroke="#ae503a" stroke-dasharray="4 4" stroke-width="1.5"/><text x="${Math.min(eventX+5,780).toFixed(1)}" y="19" fill="#ae503a" font-size="15">消息日</text>`;
  const shapes=plot.map((c,i)=>{
    const x=pad+(i+.5)*step, color=c.close>=c.open?'#ad503c':'#32675f';
    const top=Math.min(y(c.open),y(c.close)), height=Math.max(2,Math.abs(y(c.open)-y(c.close)));
    return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y(c.high).toFixed(1)}" y2="${y(c.low).toFixed(1)}" stroke="${color}" stroke-width="1.3"/><rect x="${(x-Math.max(1.5,step*.3)).toFixed(1)}" y="${top.toFixed(1)}" width="${Math.max(3,step*.6).toFixed(1)}" height="${height.toFixed(1)}" fill="${color}"/>`;
  }).join('');
  const peakIndex=series.findIndex(c=>c.date===row.highest_close_date.slice(0,10));
  assert.ok(peakIndex>=0,`${row.id} adjusted peak date missing from TWSE candles`);
  const peak=plot[peakIndex], peakX=pad+(peakIndex+.5)*step;
  assert.ok(Math.abs((peak.close/plot[0].close-1)*100-row.highest_close_change_pct)<0.02,`${row.id} adjusted candle/peak mismatch`);
  const peakMarker=`<line x1="${peakX.toFixed(1)}" x2="${peakX.toFixed(1)}" y1="28" y2="202" stroke="#ae503a" stroke-dasharray="3 3" stroke-width="1.5"/><circle cx="${peakX.toFixed(1)}" cy="${y(peak.close).toFixed(1)}" r="4.5" fill="#ae503a"/>`;
  return `<svg class="candles" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escape(row.name)} ${escape(row.base_date)} 到 ${escape(row.end_date)} 的證交所日 K 已按除權息參考價還原，紅色虛線標出 ${escape(row.highest_close_date)} 期間最高調整後收盤漲幅"><line x1="28" x2="872" y1="202" y2="202" stroke="#d7cdbc"/><line x1="28" x2="872" y1="28" y2="28" stroke="#d7cdbc"/>${eventMarker}${shapes}${peakMarker}</svg><div class="axis"><span>${escape(row.base_date)}</span><span>除權息還原 K 線</span><span>${escape(row.end_date)}</span></div>${nextOpen}`;
}
function caseHTML(row){
  const overlap=(row.factors_at_event || [row.factor]).map(f=>`<span class="factor">${escape(f)}</span>`).join('');
  const source=escape(row.url);
  const eventSourceNote = row.id === 'E08' ? '<p class="source-note"><b>舊訊再傳：</b>5/13 是期貨商評析產能滿載；500 億擴產已在 4/10 公告。這張卡追蹤評析後的價格，不把它說成當天公司首次宣布缺貨。</p>' : '';
  const routePeakNote = row.id === 'E01' ? '<p class="source-note">南亞 7/15 最高收盤後，7/29 曾跌 −37.80%；8/26 期末才拉回到距高點 −9.01%。</p>' : row.id === 'E06' ? '<p class="source-note">華邦電 3/18 最高收盤後，4/20 曾跌 −32.70%；5/8 期末距高點 −15.97%。</p>' : row.id === 'E17' ? '<p class="source-note">華邦電 6/22 最高收 222 元後，7/30 曾收 118.5 元、離高點 −46.62%；8/5 期末回到 169 元、仍離高點 −23.87%。</p>' : '';
  const sourceLabel = row.id === 'E08' ? '看 5/13 期貨商市場評析' : '看事件原件';
  const second=row.secondary_url ? `　<a href="${escape(row.secondary_url)}" target="_blank" rel="noreferrer">看當日報導／補充原件</a>` : '';
  assert.ok(Number.isFinite(row.benchmark_change_pct) && Number.isFinite(row.excess_pp), `${row.id} missing benchmark`);
  const baseline = '消息日期當天收盤（當日漲跌不計）';
  const deepestNote = row.id === 'E17' ? '；高點後最深 7/30 收 118.5 元，離高點 -46.62%' : '';
  const accessNote = row.id === 'E17' ? `<p class="access">5/6 開盤 108.5 元是漲停價；消息日收盤起算的三個月漲幅，不能當成隔日開盤買進的報酬。</p>` : '';
  const marketContext = row.id === 'E10' ? `<p class="access">嘉晶在連兩天一字漲停後，首個非一字交易日 2026-05-05(Tue) 開盤 103 元；到期末 77.3 元的原始價差約 −24.95%。期末 2026-07-29(Wed) 也碰上大盤急跌：證交所加權報酬指數從 2026-06-22(Mon) 到該日約跌 15.54%，不能把整段回撤全歸於轉型故事。</p>` : '';
  const benchmarkLinks = (row.benchmark_sources || []).map((item,index)=>`<a href="${escape(item.url)}" target="_blank" rel="noreferrer">大盤${index===0?'起點':'終點'}原件</a>`).join('、');
  return `<article class="case" id="${escape(row.id)}"><div class="case-head"><div><span class="id">${escape(row.id)} · ${escape(row.date_label)}</span><h3>${escape(row.name)} ${escape(row.symbol)}｜${escape(row.headline)}</h3></div><div class="path"><span>消息後最高收盤 <b class="${row.highest_close_change_pct>=0?'up':'down'}">${pct(row.highest_close_change_pct)}</b><small>${escape(row.highest_close_date)}</small></span><span>三個月期末 <b class="${row.reference_adjusted_change_pct>=0?'up':'down'}">${pct(row.reference_adjusted_change_pct)}</b></span><span>高點至期末 <b class="down">${pct(peakToEnd(row))}</b><small>事後回撤</small></span></div></div><p class="story">${escape(row.summary)}</p>${eventSourceNote}${routePeakNote}<p class="tags"><b>當時有：</b>${overlap}<span class="primary">主要教學格：${escape(row.factor)}</span></p><p class="benchmark">同期大盤 ${pct(row.benchmark_change_pct)}　｜　個股減大盤 <b class="${row.excess_pp>=0?'up':'down'}">${pp(row.excess_pp)} <span class="unit">百分點</span></b></p><details><summary>展開真實日 K、起算價與消息原件</summary>${candles(row)}${accessNote}${marketContext}<p>${escape(row.factor_explanation || '')}</p><p class="method">${baseline}：${escape(row.base_date)} ${row.base_close} 元 → 三個月期末 ${escape(row.end_date)} ${row.end_close} 元；原始價變動 ${pct(row.raw_price_change_pct)}，除權息參考調整 ${pct(row.reference_adjusted_change_pct)}。期間最高收盤變動 ${pct(row.highest_close_change_pct)}（${escape(row.highest_close_date)}）；從該高點到期末差距 ${pct(peakToEnd(row))}${deepestNote}；期間最低收盤變動 ${pct(row.lowest_close_change_pct)}。</p><p class="method"><a href="${source}" target="_blank" rel="noreferrer">${sourceLabel}</a>${second}　<a href="${escape(row.price_sources[0]?.url)}" target="_blank" rel="noreferrer">看 TWSE 月行情</a>　${benchmarkLinks}</p></details></article>`;
}
const summaries=order.map(f=>{
  const rows=cases.filter(row=>row.factor===f), values=rows.map(row=>row.reference_adjusted_change_pct);
  return {factor:f, n:rows.length, up:values.filter(v=>v>0).length, median:median(values), benchmark:median(rows.map(row=>row.benchmark_change_pct)), excess:median(rows.map(row=>row.excess_pp)), beat:rows.filter(row=>row.excess_pp>0).length, min:Math.min(...values), max:Math.max(...values)};
});
const fin=cases.filter(row=>row.factor==='財');
const valuationExample=cases.find(row=>row.id==='E17');
assert.equal(valuationExample.key_numbers.eps_2026q1_twd,2.25);
const annualizedExample=valuationExample.key_numbers.eps_2026q1_twd*4;
const summaryRows=summaries.map(s=>`<tr><th>${s.factor}<small>${escape(question[s.factor])}</small></th><td>${s.n}</td><td class="${s.median>=0?'up':'down'}">${pct(s.median)}</td><td>${pct(s.benchmark)}</td><td class="${s.excess>=0?'up':'down'}">${pp(s.excess)} 個百分點<small>${s.beat}/${s.n} 贏大盤</small></td></tr>`).join('');
const mobileStats=summaries.map(s=>`<article class="mini-stat"><strong>${s.factor}</strong><span>個股調整後 ${pct(s.median)}</span><span>同期大盤 ${pct(s.benchmark)}</span><b class="${s.excess>=0?'up':'down'}">個股減大盤 ${pp(s.excess)} 個百分點</b><small>${s.beat}/${s.n} 贏大盤 · ${s.n} 例</small></article>`).join('');
const factorSections=order.map(f=>`<section id="factor-${f}" class="factor-section"><div class="section-label">${f} · ${escape(question[f])}</div><h2>${f}：${{轉:'公司的收入結構換了',缺:'買得到才算數',漲:'成交價進公司',財:'故事寫進成績單'}[f]}</h2><p class="factor-intro">${f==='轉'?'南亞的電子材料原已是獲利主力，現在營收過半、部門利潤率上升；群創、州巧、嘉晶、上銀的新方向仍在驗證。虧損只因舊業務景氣或售價轉盈，先歸漲與財。':'這一組有 '+cases.filter(row=>row.factor===f).length+' 則 2026 年消息；點開每張卡能看到真實日 K、公布日與三個月期末。'}</p><div class="case-grid">${cases.filter(row=>row.factor===f).map(caseHTML).join('')}</div></section>`).join('');
const html=`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>9/29｜轉缺漲財：今年真實事件與三個月後</title><style>
:root{--paper:#f8f4ea;--ink:#24231f;--muted:#6c685f;--line:#d9cfbf;--red:#ae503a;--green:#2d665e}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--paper);color:var(--ink);font-family:system-ui,-apple-system,"Noto Sans TC",sans-serif;line-height:1.62}main{max-width:1200px;margin:auto;padding:36px 30px 90px}h1,h2,h3{line-height:1.18}h1{font-family:serif;font-size:clamp(2.5rem,5vw,5rem);margin:10px 0 18px}h2{font-family:serif;font-size:clamp(2rem,3.6vw,3.6rem);margin:5px 0 14px}h3{font-size:1.35rem;margin:5px 0}.eyebrow,.section-label,.id{color:var(--red);letter-spacing:.08em;font-weight:700;font-size:.8rem}.lead{font-size:1.3rem;max-width:780px}.hero{border-bottom:2px solid var(--ink);padding-bottom:30px}.quick{display:flex;flex-wrap:wrap;gap:10px;margin-top:28px}.quick a{color:var(--ink);text-decoration:none;border:1px solid var(--line);padding:6px 14px;border-radius:100px;background:#fffdf7}.panel{margin-top:40px;padding:26px 28px;border:1px solid var(--line);background:#fffdf8}.stat{overflow:auto}table{border-collapse:collapse;width:100%;min-width:640px}th,td{text-align:left;padding:13px;border-bottom:1px solid var(--line)}th small,td small{display:block;color:var(--muted);font-weight:400}.up{color:var(--red)}.down{color:var(--green)}.takeaway{border-left:4px solid var(--red);padding:12px 20px;background:#f2e8dc;font-size:1.17rem}.factor-section{padding-top:74px}.factor-intro{color:var(--muted)}.case-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(490px,1fr));gap:16px}.case{background:#fffdf8;border:1px solid var(--line);padding:20px;min-width:0}.case-head{display:block}.path{padding:10px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.path{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}.path span{font-size:.75rem;color:var(--muted);line-height:1.25}.path b{display:block;font-size:1.38rem;white-space:nowrap}.path small{display:block;font-size:.66rem}.return{font-size:1.8rem;font-weight:700;white-space:nowrap}.return small{display:block;font-size:.7rem;color:var(--muted);text-align:right}.story{font-size:1.06rem;min-height:3.2em}.factor{display:inline-block;margin:0 5px 0 0;border:1px solid var(--red);color:var(--red);border-radius:50%;width:1.65em;height:1.65em;text-align:center;line-height:1.5}.primary{display:block;color:var(--muted);font-size:.82rem}.tags{margin-bottom:12px}.benchmark{border-top:1px solid var(--line);padding-top:10px;font-size:.9rem}.benchmark .unit{font-size:.7rem}.mobile-stats{display:none}.mini-stat{padding:12px;border:1px solid var(--line);display:grid;gap:2px}.mini-stat strong{font-size:1.6rem}details{border-top:1px solid var(--line);padding-top:12px}summary{cursor:pointer;font-weight:700;color:var(--green)}.candles{display:block;width:100%;margin-top:16px;background:#f8f4ea}.axis{display:flex;justify-content:space-between;color:var(--muted);font-size:.72rem;gap:8px}.method{font-size:.88rem;color:var(--muted)}a{color:#245d73}.footer{margin-top:70px;border-top:1px solid var(--line);padding-top:20px;color:var(--muted);font-size:.86rem}@media(max-width:600px){main{padding:24px 16px 70px}.case-grid{display:block}.case{margin:0 0 14px}.path{grid-template-columns:1fr 1fr;min-width:0}.path b{font-size:1.2rem}.case-head{display:block}.path{margin-top:12px}.return{font-size:1.3rem}.axis{font-size:.6rem}.stat{display:none}.mobile-stats{display:grid;gap:9px}}
</style></head><body><main><header class="hero"><div class="eyebrow">9月29日課堂補充 · 2026 年真實事件</div><h1>轉、缺、漲、財<br>公布日收盤後，股價怎麼走？</h1><p class="lead">一般人從新聞、IG、財報看到消息，也能先用轉、缺、漲、財辨認生意變化。這 20 例把消息後的最高收盤漲幅、三個月期末與高點到期末的差距放在一起：判斷故事只是第一步，還要持續追蹤價格走到哪裡。</p><nav class="quick"><a href="#summary">先看統計</a>${order.map(f=>`<a href="#factor-${f}">${f}</a>`).join('')}<a href="#method">計算口徑</a></nav></header><section class="panel" id="turn-definition"><div class="section-label">先把「轉」說清楚</div><h2>原本靠什麼賺，現在靠什麼賺？</h2><p>一家公司的新產品、新客戶或新用途，開始改變它靠什麼賺錢，這叫轉。故事剛出現就能先追；是否已成主力，要用當時的營收組合和部門數字驗。股價怎麼走是結果，不能拿事後漲幅反推當時一定有轉。</p><p><b>南亞：</b>以前常被當塑化股看，但電子材料在2025年已是主要獲利來源。2026年第一季，電子材料營收占比從去年同期 42.8% 升到 52.8%，部門營益率由 1.7% 升到 13.1%；高階材料認證與放量也有公司說明。占比包含化工縮小、調價影響；南亞科權益法收益的年增額另算。<a href="https://www.npc.com.tw/npcfile/public/report/premat/20260526174059828.pdf" target="_blank" rel="noreferrer">南亞公司法說原件</a>。</p><p class="method">同樣的產品因景氣好轉、漲價而虧轉盈，先歸漲／財；除非另有證據顯示新引擎正在改變公司。股價是否已重估，還要獨立看價格與估值。</p></section><section class="panel" id="exit-reading"><div class="section-label">先辨認故事，再判斷價格</div><h2>消息人人看得到；下車靠持續更新</h2><p>新聞、IG、財報讓我們看見同一件公開事件。先問它是哪一種變化：換了獲利引擎、供不應求、同樣東西賣更貴，還是利潤已經入帳。這能幫你辨認故事，卻不能單靠一則消息決定抱多久。</p><p>每次營收或財報出來，就追三件事：<b>原本的理由還在嗎？股價已反映多少？籌碼有沒有轉弱？</b>本頁先看價格走過的路；課堂後段先用本益比，把新的獲利假設換成一段模型價；PB、PS 的用途留在估值小教室。持續追蹤與重算，月營收和季報出來時再檢查一次。</p><p class="takeaway"><b>華邦電：下車前先更新獲利分母。</b>2026-05-05(Tue) 首季 EPS 2.25 元，單季乘四粗估年 EPS ${annualizedExample.toFixed(0)} 元；當天收盤 98.8 元約 ${(98.8/annualizedExample).toFixed(1)} 倍，作觀察基準；法說下午三點才開始，不能當成知悉財報後的買入價。4 月營收早在 5/8 公布；6/5 公布 5 月營收後，兩月合計 392.46 億元，已超過首季整季 382.53 億元，提醒我們 9 元可能太低。6/22 股價到 222 元，用舊 9 元算約 24.7 倍，<b>不能因此斷言已經過貴</b>；當時第二季 EPS 尚未知。8/5 期末價 169 元，距高點 ${pct(peakToEnd(valuationExample))}；途中 7/30 曾收 118.5 元，離高點 -46.62%。8/6 才公布第二季 EPS 5.40 元；若用新一季乘四的 21.6 元回頭除 222 元，約 ${(222/(5.40*4)).toFixed(1)} 倍，這是<b>事後重算</b>，不可當作 6/22 已知數字。價格回落時獲利可能還在上修，要按當時可得資訊重新推合理價格，再查籌碼和需求。</p><p class="method"><a href="${escape(valuationExample.url)}" target="_blank" rel="noreferrer">首季財報</a>、<a href="https://www.winbond.com/hq/about-winbond/news-and-events/news/news00583.html?__locale=en" target="_blank" rel="noreferrer">4 月營收</a>、<a href="https://www.winbond.com/hq/about-winbond/news-and-events/news/news00584.html?__locale=en" target="_blank" rel="noreferrer">5 月營收</a>、<a href="https://www.winbond.com/hq/about-winbond/news-and-events/news/news00582.html?__locale=en" target="_blank" rel="noreferrer">第二季財報</a>；股價見下方 E17 證交所行情。單季乘四只供教學，非正式獲利預測。</p></section><section class="panel" id="summary"><div class="section-label">01 · 新聞之後三個月</div><h2>四種消息之後，股價走了多少？</h2><div class="stat"><table><thead><tr><th>主要教學格</th><th>案例數</th><th>個股調整後期末中位數</th><th>同期大盤中位數</th><th>個股減大盤中位數</th></tr></thead><tbody>${summaryRows}</tbody></table></div><div class="mobile-stats">${mobileStats}</div><p class="takeaway"><b>20 例消息後最高收盤漲幅中位 ${pct(median(cases.map(row=>row.highest_close_change_pct)))}；高點至三個月期末，${deepRetreat.length}/20 例仍低逾 20%，其中 ${roseThenRetreated.length} 例先漲逾 15%。</b>${shallowRetreat.length}/20 例期末距高點不到 5%；上銀曾先跌逾 30% 再拉回，不能把期末距離當成途中最大跌幅。這是事後選取案例的價格路徑，不是預測最高點的能力。每張卡把高點、期末與回撤並列，接著問：當時的獲利與合理價格，還跟得上股價嗎？</p><p class="method">最右欄是每一例先減掉自己的同期大盤，再取中間那一例，因此不等於左側兩個中位數相減。每一例最高點都是事後才知道的；這裡記錄的是價格路徑，不是當時可取得的報酬。</p><p class="takeaway">南亞案例三個月除權息參考調整 ${pct(cases.find(row=>row.id==='E01').reference_adjusted_change_pct)}；轉組五例中位 ${pct(summaries.find(s=>s.factor==='轉').median)}。南亞是事後挑來示範定義，講者曾在這段期間交易南亞權證；它同時有轉、缺、漲、財，不能把漲幅歸給單一因子。每組都是便利選取的教學案例，不代表全市場勝率。</p><p>「買在故事、賣在實現」的問題是：新消息還能讓公司多賺多少？股價已經先反映多少？這兩題需要在每次營收與財報更新時重算。看完 20 條價格路徑，課堂後段先用本益比把故事換成一段模型價；後續追蹤則要把公開消息、獲利、估值和籌碼一起更新。</p><p class="group-note">鴻海首季營收創同期新高、EPS 3.56 元，2026-05-14(Thu) 公布後三個月調整後約 +9.30%，同期大盤 +10.99%；廣達首季 EPS 5.50 元，調整後 +2.09%（原價 −2.09%），也落後大盤。<a href="https://www.honhai.com/zh-tw/press-center/press-releases/latest-news/2017" target="_blank" rel="noreferrer">鴻海原件</a>、<a href="https://www.quantatw.com/Quanta/chinese/allnews/allnews_open.aspx?CASENO=NEWS003765" target="_blank" rel="noreferrer">廣達原件</a>。這兩例不計入上表五例，提醒我們看到好財報仍要問價格反映了多少。</p><p class="group-note">這份清單有重疊：漲組五例中四例屬台塑集團；台塑與台化同日公告。財組五例中緯穎與緯創同屬緯創集團，消息只差一天。若把這兩例合成一例，財組減大盤中位數從 +22.01 降到約 +8.50 個百分點，這 20 例每格只有五筆，換起算日或拿掉一例，組別結果可能翻轉，不能排四因子強弱。看四格時先讀故事與價格，再判斷它是新變化、已反映，還是同一波行情的不同公司。</p></section>${factorSections}<section class="panel" id="method"><div class="section-label">02 · 讀圖方法</div><h2>從消息當天收盤起算</h2><p>為了讓二十則新聞同口徑比較，全部從消息日期當天收盤起算，不把消息當天的漲跌算進來。盤前或盤中公布的消息，當天反應也因此不計。終點為公布日加三個日曆月，休市取此前最後交易日。</p><p>個股的最高、期末漲幅都用證交所除權息參考價鏈結的收盤變動；「高點至期末回撤」＝期末鏈結價／高點鏈結價－1。最高點是事後標記，不是可預先知道的下車日。同期大盤用證交所加權股價報酬指數。「個股減大盤」是兩者的百分點差，不是因子造成的報酬。股價可能早在消息前走了一段；一字漲停時，畫面上的開盤價也未必買得到。</p><p>同一家公司可同時有多個因子，且同集團、同產業與同日事件會重疊。這二十則是已知後續走勢後挑來教學的正反例，不能當作市場全面回測。研究資料截止 ${escape(data.as_of)}；每張卡可開啟事件原件與證交所日行情。</p></section><footer class="footer">9/29 備課增補｜研究事件數 ${cases.length}｜每則消息與價格原件都能從案例卡開啟。</footer></main></body></html>`;
if (process.argv.includes('--check')) {
  assert.equal(fs.readFileSync(target,'utf8'),html,'factor-929.html stale; rebuild with --write');
} else if (process.argv.includes('--write')) {
  fs.writeFileSync(target,html);
}
console.log(JSON.stringify({cases:cases.length,summaries,target,mode:process.argv.includes('--write')?'write':process.argv.includes('--check')?'check':'preview'},null,2));
