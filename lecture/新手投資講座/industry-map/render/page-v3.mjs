import { catalystLabel } from '../lib/rubric-contract.mjs';
import { readFileSync } from 'node:fs';
import { projectPacket, canonicalJson, weekdayLabel } from '../lib/packet-projector.mjs';
import { validatePacket } from '../lib/packet-validation.mjs';
import { sha256, requireGate } from '../lib/core-data.mjs';
import * as charts from './charts.mjs';
import { chartData, chartTitles, divergingSvg } from './page-v3-chart-data.mjs';
import { industryNames } from './industry-names.mjs';
import { factorNotesHtml, seatNotesHtml, factorSummaryHtml, valuationNoteHtml, VALUATION_EXPLAINER } from './page-v3-notes.mjs';
const css = readFileSync(new URL('./page-v2.css', import.meta.url), 'utf8');
const chartClient = readFileSync(new URL('./page-v3-charts.js', import.meta.url), 'utf8');
const chartCss = readFileSync(new URL('./page-v3.css', import.meta.url), 'utf8');
const client = readFileSync(new URL('./page-v3-client.js', import.meta.url), 'utf8');
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const scriptJson = value => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
const seats = { priority: '優先研究席', watch: '條件追蹤席', none: '暫不列入' };
const exclusions = { expiredEvidence: '證據到期', epsWindowStale: '估值窗口待更新' };
const reasons = { price: '價格換級', judgment: '新簽核判斷', expiry: '證據到期', 'new-filing': '新財報待更新', rule: '規則改版' };
const factorKeys = ['轉', '缺', '漲', '財', 'valuation', 'catalyst'];
const factorNames = ['轉', '缺', '漲', '財', '估值', '催化'];
const valueHtml = value => `<span${Number.parseFloat(value) < 0 ? ' class="negative"' : ''}>${esc(value)}</span>`;
function publicUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && ![...u.searchParams.keys()].some(k => /(^|[_.-])(access_?token|token|api_?key|key|secret|sig|signature|auth|session|session_?id|password|pwd)($|[_.-])/i.test(k));
  } catch { return false; }
}
function gapLabels(row) {
  return [...row.majorGaps, ...row.factorGaps.map(g => typeof g === 'string' ? g : g.label), ...row.seatExclusions.map(k => exclusions[k] ?? k)];
}
function ruleText(rubric) {
  const textMap = object => Object.entries(object).sort(([a],[b])=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))?Number(a)-Number(b):0).map(([key, value]) => `<li>${esc({anchored:'外部定價',research:'研究假設'}[key]??key)}：${esc(value)}</li>`).join('');
  const bands = rubric.valuation.bands.map(([space, score]) => `<li>估值空間 ≥ ${esc(space)}%：${esc(score)} 分</li>`).join('');
  const negatives = (rubric.valuation.negativeBands ?? []).map(([space, score]) => `<li>估值空間 &lt; ${esc(space)}%：${esc(score)} 分</li>`).join('');
  const p = rubric.seatRule.priority;
  return `<div class="rule-section"><h3>四因子與催化</h3><p>${Object.entries(rubric.factorWeights).map(([key, value]) => `${esc(key)} ${esc(value)} 分`).join(' · ')}；${Object.entries(rubric.catalyst).map(([key, value]) => `${esc({ event: '事件', dated: '具名日期', profitLink: '獲利傳導' }[key])} ${esc(value)} 分`).join(' · ')}。</p><ul>${textMap(rubric.levels)}</ul><h3>轉與財的認定</h3><ul>${textMap(rubric.turnLevels)}</ul><p>${esc(rubric.financialFactor.nonFinancial)}</p><p>${esc(rubric.financialFactor.financial)}</p><p>比較期間：${esc(rubric.financialFactor.periods.from)} → ${esc(rubric.financialFactor.periods.to)}</p><h3>估值級距</h3><ul>${bands}${negatives}</ul><p>研究倍數扣 ${esc(rubric.researchDeduction)} 分；未採用估值 ${esc(rubric.valuation.missing)} 分。負估值空間會扣分。</p><p>估值空間以合理價相對收盤價計算；未採用估值的方向不計估值分。</p><ul>${textMap(rubric.valuation.multipleQuality)}</ul><p></p><p>重大缺口：${rubric.majorGaps.map(esc).join('、')}。</p><h3>席位與到期</h3><p>優先研究席：總分 ≥ ${esc(p.minTotal)}、估值空間 ≥ ${esc(p.minUpsidePct)}%、估值可比、${p.maxMajorGaps===0?'沒有重大缺口':`重大缺口 ≤ ${esc(p.maxMajorGaps)}`}；${p.excludeIf.map(k => esc(exclusions[k] ?? k)).join('／')}時排除。條件追蹤席：總分 ≥ ${esc(rubric.seatRule.watch.minTotal)}；其餘${esc(rubric.seatRule.else)}。</p><p>同分同名次，依方向原始順序顯示。有效期 ${esc(weekdayLabel(rubric.effectiveFrom))} 至 ${esc(weekdayLabel(rubric.effectiveTo))}；催化窗口 ${esc(rubric.catalystQuarter)}。證據到期或新財報使估值窗口過時時，退出優先研究席；規則到期時停止更新。</p><p>${rubric.totalRange ? `總分範圍 ${rubric.totalRange.map(esc).join('～')}；` : ''}精確有理數計算，只在顯示時四捨五入，門檻價等號仍歸較好一級。</p><p>${esc(rubric.interpretation.replace(/（IMAP-R\d+）/g, ''))}</p><details class="technical"><summary>技術附註</summary><p>${esc(rubric.interpretation)} ${esc(rubric.valuation.negativeRule ?? '')} ${esc(rubric.valuation.basis)} ${esc(rubric.majorGapRule ?? '')}</p></details></div>`;
}
function valuationLabel(v) {
  const methods = {pe:'本益比',pb:'股價淨值比',conditional:'條件估值',none:'未採用'};
  let window = {'four-quarter':'近四季',normalized:'正常化獲利','core-same-window':'本業同期間'}[v.window];
  const scenario = /^(\d{4})H2-(\d{4})H1-scenario$/.exec(v.window ?? '');
  if (scenario) window = `${scenario[1]} 下半年至 ${scenario[2]} 上半年情境`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v.window ?? '')) window = `${weekdayLabel(v.window)} 財報`;
  return v.method === 'none' ? '未採用' : `${methods[v.method]} · ${window ?? v.window ?? '未採用'} · ${{anchored:'外部定價',research:'研究假設'}[v.quality]}`;
}
function filingNote(row) {
  const status = row.filingStatus;
  return status ? `<strong class="filing-carry" style="display:block;background:#fff1ca;color:#563b00;padding:6px 8px;margin-top:6px;font-size:14px;line-height:1.5">${esc(status.label)}<br><span style="white-space:nowrap">季末 ${esc(status.periodEnd)}</span> · <span style="white-space:nowrap">沿用至 ${esc(status.carryUntil)}</span></strong>` : '';
}
function detail(row, allRows, { mobile = false, rubric } = {}) {
  const v = row.valuation;
  const thresholds = v.thresholds.map(t => `<li>股價 &gt; ${esc(t.price.display)} 元：估值 ${valueHtml(t.scoreAtOrBelow)} → ${valueHtml(t.scoreAbove)}（空間邊界 ${esc(t.bandPct)}%）</li>`).join('');
  const sensitivity = row.rankingSensitivity.map(s => `<li>${esc(s.trigger.replace(/股價嚴格高於 ([\d.]+) 元（精確門檻 [^)]+）/, '股價高於 $1 元時').replace('若倍數性質由 anchored 改列 research','若倍數性質由外部定價改列研究假設'))}：總分 ${valueHtml(s.before)} → ${valueHtml(s.after)}，${esc(s.result === 'tie' ? '追平' : '落後')}${esc(allRows.find(r => r.representative.code === s.versusCode)?.representative.name ?? s.versusCode)}（${valueHtml(s.versusTotal)} 分）${s.hypothetical ? '；假設情境' : ''}</li>`).join('');
  const sources = row.sources.filter(s => !s.internalRef && publicUrl(s.url)).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.scope)} · ${esc(s.label)}</a></li>`).join('');
  const extra = mobile ? `<h3>六分項</h3><p class="factor-values">${factorKeys.map((key, i) => `<span>${esc(factorNames[i])} ${valueHtml(row.scores.breakdown[key])}</span>`).join(' · ')}</p><h3>缺口標籤</h3><p>${gapLabels(row).map(g => `<span class="badge">${esc(g)}</span>`).join('') || '無'}</p>` : '';
  return `<details><summary>${mobile ? '六分項、缺口與研究明細' : `展開研究明細 · ${esc(row.representative.name)}`}</summary><div class="expanded">${extra}<p>${esc(row.headline)}</p><div class="evidence-notes">${factorNotesHtml(row, rubric)}${seatNotesHtml(row, rubric)}</div><div class="expanded-grid"><div><h3>估值口徑</h3><p>${esc(valuationLabel(v))}；${v.comparable ? '可比' : '不可比'}。</p>${valuationNoteHtml(row)}<p>收盤 ${esc(row.close.value)} 元 · ${esc(weekdayLabel(row.close.date))}${v.fairValue ? `；合理價 ${esc(v.fairValue.display)} 元` : ''}。</p><p>到期狀態：${row.seatExclusions.map(k => esc(exclusions[k] ?? k)).join('、') || '無排除原因'}。</p><h3>門檻價清單</h3>${thresholds ? `<ul>${thresholds}</ul>` : '<p>未採用估值，無門檻價。</p>'}</div><div><h3>名次翻轉條件</h3>${sensitivity ? `<ul>${sensitivity}</ul>` : '<p>本版無名次翻轉條件。</p>'}${row.rankingSensitivity.length ? `<details class="technical"><summary>技術附註</summary>${row.rankingSensitivity.map(s => `<p>${esc(s.trigger)}</p>`).join('')}</details>` : ''}<h3>公開來源</h3>${sources ? `<ul>${sources}</ul>` : '<p>本版沒有可公開連結。</p>'}</div></div></div></details>`;
}
export function renderPageV3(input, { releaseId, rubric, rubricBytes, marketSummary, scope = 'full', fullMarketTradeDate = marketSummary?.tradeDate, chartRenderers = charts } = {}) {
  const projected = input.schema === 'imap.assembled/v1' ? projectPacket(input, { releaseId }) : { packet: input, bytes: canonicalJson(input) };
  const packet = validatePacket(projected.packet);
  requireGate(rubric?.version === packet.rubric.version && sha256(rubricBytes ?? canonicalJson(rubric)) === packet.rubric.sha256 && (!rubricBytes || canonicalJson(JSON.parse(String(rubricBytes))) === canonicalJson(rubric)), 'G-REND-01', 'rubric identity mismatch');
  requireGate((marketSummary?.tradeDate === packet.marketTradeDate || (scope === 'critical-early' && marketSummary?.tradeDate < packet.marketTradeDate)) && marketSummary.valid > 0 && marketSummary.population >= marketSummary.valid, 'G-REND-01', 'market summary mismatch');
  requireGate(fullMarketTradeDate === marketSummary.tradeDate, 'G-REND-01', 'full market date mismatch');
  const fullMarketLabel = `全市場資料截至 ${weekdayLabel(marketSummary.tradeDate)}`;
  const rows = [...packet.directions].sort((a, b) => a.scores.rank - b.scores.rank || a.directionId - b.directionId);
  const priority = rows.filter(r => r.seat === 'priority'); const first = priority[0] ?? rows[0];
  const carried = rows.filter(row => row.filingStatus);
  const carryNotice = carried.length ? `<aside class="filing-carry-summary" style="border:2px solid #9a6b00;background:#fff1ca;padding:14px;margin:16px 0" role="note"><strong>財報：上季（新季尚未公布）</strong><p>${carried.map(row => esc(row.representative.name) + '（' + esc(row.representative.code) + '）').join('、')}沿用已採用的上季原件；個別期限見代表股旁標籤。這表示官方資料集尚無新季列，不代表公司尚未公告。本版不作準確度帳本的新預測或新觀察依據。</p></aside>` : '';
  const n = rows.length;
  const [, month, day] = packet.marketTradeDate.split('-');
  const closeDate = `${Number(month)}/${Number(day)}`;
  const titleOutcome = priority.length === 1 ? `只有<span class="stock-name">${esc(first.representative.name)}</span>同時過三關` : priority.length ? `${priority.length} 個方向同時過三關` : '沒有方向同時過三關';
  const title = `${esc(closeDate)} 收盤：<br><span class="hero-outcome">${titleOutcome}</span>`;
  const thresholdInput = { name: first.representative.name, code: first.representative.code, close: { ...first.close, display: first.close.value }, fairValue: first.valuation.fairValue, thresholds: first.valuation.thresholds, currentScore: first.valuation.valuationScore };
  const data = chartData(rows, marketSummary);
  const titles = chartTitles(rows, data);
  const textRows = { B1: data.scatter.map(r=>[r[0],r[1]+' 分',r[2]+'%']), C1: data.top.map(r=>[r.name,r.total+' 分']), D1: [...data.waterfall.map((r,i)=>[r[0],r[1]+' 分','累計 '+data.waterfallLevels[i+1]+' 分']),['總分',data.firstTotal+' 分']], E1:data.parallel.map(r=>[r[0],...r.slice(1).map((v,i)=>factorNames[i]+' '+v+' 分')]), F3:data.heat.length?data.heat.map(r=>[r[0],r[1]+' 個百分點',fullMarketLabel]):[['本版沒有可用產業群資料。',fullMarketLabel]],G2:data.seats.map(r=>[r[0],r[1]+' 個方向']) };
  const textTable = id => `<div id="${id}-text" class="chart-text"><table><caption>${esc(titles[id])}文字表 · ${esc(id==='F3'?weekdayLabel(marketSummary.tradeDate):weekdayLabel(packet.marketTradeDate))}</caption><tbody>${textRows[id].map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><noscript><style>.chart-text{position:static!important;width:auto!important;height:auto!important;clip-path:none!important}</style><p>圖表互動需啟用 JavaScript；完整數值可讀本圖文字表。</p></noscript>`;
  const card = (id, sub, note, { wide = false, dark = false, contents } = {}) => `<section id="${id}" class="cell chart-card${dark ? ' dark' : ''}${wide ? ' wide' : ''}"><h3 class="claim">${esc(titles[id])}</h3><p class="micro">${esc(sub)}</p><div class="chart-body">${contents ?? `<svg id="${id}-chart" viewBox="0 0 400 ${id === 'B1' ? 300 : id === 'C1' ? 380 : id === 'E1' ? 240 : id === 'G2' ? 340 : 340}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(titles[id])}" aria-describedby="${id}-text"></svg>`}</div>${id==='B1'?`<div class="scatter-key-list"><span>標示：</span>${data.scatterGroups.flatMap(g=>g.key?g.names.filter(n=>data.scatterLabels.includes(n)).map(n=>`<button type="button" data-scatter-key="${g.key}" data-scatter-name="${esc(n)}">${g.key} ${esc(n)}</button>`):[]).join('')}</div>`:''}<p class="srcline">${esc(note)}</p>${['B1','C1','D1'].includes(id)?`<p id="${id}-readout" class="chart-readout" role="status">點選圖上的點（或柱）看數值。</p>`:''}<button type="button" class="chart-replay" data-chart="${id}-chart" aria-label="重播 ${id} 圖表">重播</button>${textTable(id)}</section>`;
  let f3;
  try { f3 = divergingSvg(data).replace('role="img"', 'role="img" aria-describedby="F3-text"'); } catch { f3 = '<p class="chart-error" role="alert">圖表無法顯示，數字請見本圖文字表</p>'; }
  const chartCells = [
    card('B1', `橫軸總分（分） · 縱軸估值空間（%） · ${rows.filter(r => r.valuation.upsidePct === null).length} 個方向未採用估值`, '同座標方向合併為一點；點選可讀完整成員。數字對應下方標示；空心表示負估值空間。參考線：總分 50、估值空間 10%；優先席另需可比、無重大缺口。'),
    card('C1', `一點＝1 分 · 前 ${data.top.length} 名由左至右遞增 · 總分已含估值扣分`, '零分用零標記；負分從零基線往下畫空心點。' + rows.filter(r=>data.top.some(t=>t.name===r.representative.name)&&r.scores.breakdown.valuation<0).map(r => `${r.representative.name}：估值 ${r.scores.breakdown.valuation}`).join('；') || '零分用零標記；負分從零基線往下畫空心點。', { dark: true }),
    card('D1', '一檔＝1 分 · 轉 → 缺 → 漲 → 財 → 估值 → 催化', '實檔加分、虛檔扣分；零分保留步驟與連接線。'),
    card('F3', `${fullMarketLabel} · 相對所屬市場大盤`, `條長＝20 日超額報酬（百分點）；零線向右為正、向左為負。上市對加權、上櫃對櫃買，各取有效個股等權平均；${data.heat.length < 12 ? `全部 ${data.heat.length} 個有效產業群。` : '最高與最低各六群。'}`, { contents: `<div id="F3-chart">${f3}</div>` })
  ].join('');
  const donut = card('G2', '一刻＝1 個方向 · 共 20 刻', '從十二點鐘起順時針讀；深至淺為優先、條件追蹤、暫不列入。');
  const parallel = card('E1', '一線＝一方向 · 六軸同用 0～20 分刻度（估值 −20～20） · 深藍＝總分第一（同分為並列第一）', '各項滿分：轉 20、缺 16、漲 14、財 10、催化 20、估值 ±20；線的高低是分數，不是達成率。', { wide: true });
  const picker = `<label>查看單一方向<select id="parallel-picker"><option value="">全部方向</option>${rows.map(r => `<option value="${esc(r.direction)}">${esc(r.direction)}</option>`).join('')}</select></label><p id="parallel-readout" role="status">點選線或用下拉選單，看單一方向的六項分數。</p>`;
  let threshold;
  try { threshold = first.valuation.method === 'none' ? '<p>未採用估值，無門檻價。</p>' : chartRenderers.thresholdLine(thresholdInput, { layout: 'narrow' }); } catch { threshold = '<p class="chart-error" role="alert">圖表無法顯示，數字請見本圖文字表</p>'; }
  const a3Title = first.valuation.method === 'none' ? `${first.representative.name}本版未採用估值` : first.valuation.thresholds.length ? `${first.representative.name}越過門檻，估值分會變` : `${first.representative.name}的估值與股價位置`;
  const thresholdLegend = ['實心大點＝收盤價；虛線＝合理價；方框＝股價越過該價格後的估值分（空心＝負分）。','由高到低等距排列，列距不代表價差；價格顯示到小數兩位，計分用完整數字。'].map(line => `<p>${esc(line)}</p>`).join('');
  const kpis = [
    ['優先研究席', priority.length, priority.length / n, `三關都過的方向數（共 ${n} 個方向）`],
    ['條件追蹤席', rows.filter(r => r.seat === 'watch').length, rows.filter(r => r.seat === 'watch').length / n, '總分 40 分以上、但還沒過三關'],
    ['今天因股價換級', rows.filter(r => r.diff.reasons.includes('price')).length, rows.filter(r => r.diff.reasons.includes('price')).length / n, '股價變動讓估值分數跳級的方向數'],
    ['股價已高於合理價', rows.filter(r => r.majorGaps.includes('基準估值低於現價')).length, rows.filter(r => r.majorGaps.includes('基準估值低於現價')).length / n, '合理價低於目前股價的方向數'],
    ['全市場有效收盤', `${marketSummary.valid}/${marketSummary.population}`, marketSummary.valid / marketSummary.population, (marketSummary.tradeDate!==packet.marketTradeDate?'該日有收盤價的股票數／全部股票數':'今天有收盤價的股票數／全部股票數') + (marketSummary.tradeDate!==packet.marketTradeDate?' · '+fullMarketLabel:'')],
    ['估值資料待更新', rows.filter(r => r.seatExclusions.length).length, rows.filter(r => r.seatExclusions.length).length / n, '研究證據過期或財報期間待更新的方向數']
  ].map(([h, v, fraction, d]) => `<section class="kpi"><h3 class="h">${esc(h)}</h3><p class="d">${esc(d)}</p><div class="box"><div class="v">${esc(v)}</div><div class="bar"><i style="width:${fraction * 100}%;background:var(--data)"></i><i style="width:${(1 - fraction) * 100}%;background:var(--faintdata)"></i></div></div></section>`).join('');
  const headers = ['名次', '方向', '代表股', '收盤（元）', '總分', '六分項', '估值空間', '席位', '缺口標籤', '研究明細'];
  const td = (label, value) => `<td data-label="${esc(label)}"><span class="cell-value">${value}</span></td>`;
  const table = rows.map(r => `<tr>${td(headers[0], esc(r.scores.rank))}${td(headers[1], esc(r.direction))}${td(headers[2], `${esc(r.representative.code)}<br>${esc(r.representative.name)}${r.filingStatus ? '<br><span class="badge">上季財報</span>' : ''}`)}${td(headers[3], esc(r.close.value))}${td(headers[4], `<b>${valueHtml(r.scores.total)}</b>`)}${td(headers[5], factorKeys.map((k, i) => `${esc(factorNames[i])} ${valueHtml(r.scores.breakdown[k])}`).join(' · '))}${td(headers[6], r.valuation.upsidePct === null ? '未採用' : valueHtml(r.valuation.upsidePct.display + '%'))}${td(headers[7], esc(seats[r.seat]))}${td(headers[8], gapLabels(r).map(g => `<span class="badge">${esc(g)}</span>`).join('') || '無')}${td(headers[9], `<a href="#detail-${r.directionId}">查看明細</a>`)}</tr>${r.filingStatus ? `<tr class="filing-carry-row" data-direction-id="${r.directionId}"><td colspan="${headers.length}"><span style="display:block;padding:4px 8px">${esc(r.representative.code)} ${esc(r.representative.name)}${filingNote(r)}</span></td></tr>` : ''}<tr id="detail-${r.directionId}"><td colspan="${headers.length}">${detail(r, rows, { rubric })}</td></tr>`).join('');
  const mobileCards = rows.map(r => {
    const values = [esc(r.scores.rank), esc(r.direction), `${esc(r.representative.code)} ${esc(r.representative.name)}${filingNote(r)}`, esc(r.close.value), valueHtml(r.scores.total), r.valuation.upsidePct === null ? '未採用' : valueHtml(r.valuation.upsidePct.display + '%'), esc(seats[r.seat])];
    const labels = [headers[0], headers[1], headers[2], headers[3], headers[4], headers[6], headers[7]];
    return `<article class="direction-card" data-direction-id="${r.directionId}"><dl>${labels.map((label, i) => `<div><dt>${esc(label)}</dt><dd><span class="cell-value">${values[i]}</span></dd></div>`).join('')}</dl>${detail(r, rows, { mobile: true, rubric })}</article>`;
  }).join('');
  const changed = rows.filter(r => r.diff.reasons.length);
  const changes = changed.length ? Object.entries(reasons).map(([reason, label]) => {
    const items = rows.filter(r => r.diff.reasons.includes(reason));
    return items.length ? `<h3>${esc(label)}</h3>${items.map(r => `<p>${esc(r.direction)} · ${esc(r.representative.name)}：${r.diff.before ? `${esc(r.diff.before.total)} → ${esc(r.scores.total)} 分；名次 ${esc(r.diff.before.rank)} → ${esc(r.scores.rank)}；${esc(seats[r.diff.before.seat])} → ${esc(seats[r.seat])}` : '本版首次列入'}。</p>`).join('')}` : '';
  }).join('') : '<p>今天沒有名次或席位變化</p>';
  const config = scriptJson({ releaseId: packet.releaseId, tradeDate: marketSummary.tradeDate, industryNames: industryNames.markets, directions: rows.map(r => ({ name: r.direction, members: [r.representative.code] })) });
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'"><title>產業地圖｜每日研究評分</title><style>${css}\n${chartCss}</style></head><body><main class="sheet"><header class="topbar"><span class="l">產業地圖 / 每日研究評分</span><span class="r">行情截至 ${esc(packet.marketTradeDateLabel)} · 判斷截至 ${esc(weekdayLabel(packet.judgment.approvedAt))}<br><span id="status" class="status" role="status">狀態不明：尚未讀回狀態</span></span></header>${carryNotice}<section class="hero"><div><h1>${title}</h1><p class="dek">總分、估值空間、重大缺口三關都過，才進優先研究席。<br>研究優先序，不是買點。</p>${factorSummaryHtml(rows, rubric)}<div class="meta"><div class="n">${n} 個方向</div><p class="d">判斷截至 ${esc(weekdayLabel(packet.judgment.approvedAt))}</p></div></div><div class="hero-chart"><h2 style="font-size:16px;margin-bottom:14px">${esc(a3Title)}</h2><div id="A3" class="fig chart-scroll threshold-chart threshold-narrow" role="region" aria-label="門檻價圖" aria-describedby="A3-text">${threshold}</div><div class="srcline">${thresholdLegend}</div><button type="button" class="chart-replay" data-chart="A3" aria-label="重播 A3 圖表">重播</button><div class="chart-text" id="A3-text"><p>${esc(first.representative.name)} · ${esc(weekdayLabel(packet.marketTradeDate))} · 收盤 ${esc(first.close.value)} 元 · 合理價 ${esc(first.valuation.fairValue?.display ?? '未採用')} 元 · 估值 ${valueHtml(first.valuation.valuationScore)} 分</p><ul>${first.valuation.thresholds.map(t=>`<li>${esc(t.price.display)} 元 → ${esc(t.scoreAbove)} 分</li>`).join('')}</ul></div></div></section><div class="dotrule"></div><div class="main"><section class="glance"><div class="ttl"><div><p class="eyebrow">AT A GLANCE</p><h2>一眼看懂</h2></div><p class="ex">先看研究優先序，再看價格與缺口。</p></div><div class="g2">${chartCells}</div></section><aside class="rail"><h2>今日席位</h2><p class="intro">${esc(closeDate)} 收盤後的席位與資料狀態。</p>${donut}<div class="kgrid">${kpis}</div></aside></div><section class="parallel-row">${parallel}${picker}</section><section class="details"><h2>${n} 方向明細表</h2><p class="source-note">收盤日 ${esc(packet.marketTradeDateLabel)} · 六分項依序：轉、缺、漲、財、估值、催化。${packet.coverage.notRepriced.length ? `本版沿用前值：${packet.coverage.notRepriced.map(esc).join('、')}。` : ''}</p><div class="direction-cards">${mobileCards}</div><div class="table-wrap direction-table"><table><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div></section><section class="details changes"><h2>今日變化</h2>${changes}</section><section class="details"><h2>個股查詢</h2><p class="source-note">${esc(fullMarketLabel)} · 5／20／60 日欄為個股調整後總報酬；產業熱度另扣所屬市場大盤。按下查詢才載入資料。</p><button id="load-stocks" type="button">載入個股查詢</button><div id="query-controls" class="query-controls" hidden><label>代號或名稱<input id="stock-search" type="search" placeholder="輸入代號或名稱"></label><label>產業群<select id="industry-filter"><option value="">全部產業</option></select></label><label>研究方向（代表股）<select id="direction-filter"><option value="">全部方向</option></select></label></div><p id="query-status" role="status">個股資料尚未載入</p><div id="query-result"></div></section><section class="details"><h2>方法與限制</h2><p>規則 ${esc(packet.rubric.version)}</p><p>研究倍數與缺 ${esc(catalystLabel(rubric.catalystQuarter))} 事件的數字不能當成已實現漲幅</p><p>${esc(VALUATION_EXPLAINER)}</p><p class="source-note">熱度：各產業群有效個股相對其所屬市場大盤的總報酬超額值，取等權平均；上市／上櫃產業別分開計算。${esc(marketSummary.heatNote)}</p>${ruleText(rubric)}<p class="source-note">資料來源：TWSE、TPEx、FinMind。外連僅供查閱來源，頁面資源均由本站載入。</p></section><p class="page-source">資料：${esc(weekdayLabel(packet.marketTradeDate))} 收盤；研究判斷：${esc(weekdayLabel(packet.judgment.approvedAt))} 版。</p><footer class="foot"><p class="warn">研究優先序，不是買點。本頁不構成投資建議。</p><p class="src">release ${esc(packet.releaseId)} · packet ${sha256(projected.bytes).slice(0, 12)}</p></footer></main><script>const CONFIG=${config};\n${client}</script><script>const DATA=${scriptJson(data)};const DATE_LABEL=${scriptJson(weekdayLabel(packet.marketTradeDate))};\n${chartClient}</script></body></html>\n`;
}
