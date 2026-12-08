import { catalystLabel } from '../lib/rubric-contract.mjs';
import { readFileSync } from 'node:fs';
import { projectPacket, canonicalJson, weekdayLabel } from '../lib/packet-projector.mjs';
import { validatePacket } from '../lib/packet-validation.mjs';
import { sha256, requireGate } from '../lib/core-data.mjs';
import * as charts from './charts.mjs';
import { industryNames } from './industry-names.mjs';
const css = readFileSync(new URL('./page-v2.css', import.meta.url), 'utf8');
const client = readFileSync(new URL('./page-v2-client.js', import.meta.url), 'utf8');
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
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
  const textMap = object => Object.entries(object).map(([key, value]) => `<li>${esc(key)}：${esc(value)}</li>`).join('');
  const bands = rubric.valuation.bands.map(([space, score]) => `<li>估值空間 ≥ ${esc(space)}%：${esc(score)} 分</li>`).join('');
  const negatives = (rubric.valuation.negativeBands ?? []).map(([space, score]) => `<li>估值空間 &lt; ${esc(space)}%：${esc(score)} 分</li>`).join('');
  const p = rubric.seatRule.priority;
  return `<div class="rule-section"><h3>四因子與催化</h3><p>${Object.entries(rubric.factorWeights).map(([key, value]) => `${esc(key)} ${esc(value)} 分`).join(' · ')}；${Object.entries(rubric.catalyst).map(([key, value]) => `${esc({ event: '事件', dated: '具名日期', profitLink: '獲利傳導' }[key])} ${esc(value)} 分`).join(' · ')}。</p><ul>${textMap(rubric.levels)}</ul><h3>轉與財的認定</h3><ul>${textMap(rubric.turnLevels)}</ul><p>${esc(rubric.financialFactor.nonFinancial)}</p><p>${esc(rubric.financialFactor.financial)}</p><p>比較期間：${esc(rubric.financialFactor.periods.from)} → ${esc(rubric.financialFactor.periods.to)}</p><h3>估值級距</h3><ul>${bands}${negatives}</ul><p>研究倍數扣 ${esc(rubric.researchDeduction)} 分；未採用估值 ${esc(rubric.valuation.missing)} 分。${esc(rubric.valuation.negativeRule ?? '')}</p><p>${esc(rubric.valuation.basis)}</p><ul>${textMap(rubric.valuation.multipleQuality)}</ul><p>${esc(rubric.majorGapRule ?? '')}</p><p>重大缺口：${rubric.majorGaps.map(esc).join('、')}。</p><h3>席位與到期</h3><p>優先研究席：總分 ≥ ${esc(p.minTotal)}、估值空間 ≥ ${esc(p.minUpsidePct)}%、估值可比、重大缺口 ≤ ${esc(p.maxMajorGaps)}；${p.excludeIf.map(k => esc(exclusions[k] ?? k)).join('／')}時排除。條件追蹤席：總分 ≥ ${esc(rubric.seatRule.watch.minTotal)}；其餘${esc(rubric.seatRule.else)}。</p><p>同分同名次，依方向原始順序顯示。有效期 ${esc(weekdayLabel(rubric.effectiveFrom))} 至 ${esc(weekdayLabel(rubric.effectiveTo))}；催化窗口 ${esc(rubric.catalystQuarter)}。證據到期或新財報使估值窗口過時時，退出優先研究席；規則到期時停止更新。</p><p>${rubric.totalRange ? `總分範圍 ${rubric.totalRange.map(esc).join('～')}；` : ''}精確有理數計算，只在顯示時四捨五入，門檻價等號仍歸較好一級。</p><p>${esc(rubric.interpretation)}</p></div>`;
}
function detail(row, allRows, { mobile = false } = {}) {
  const v = row.valuation;
  const thresholds = v.thresholds.map(t => `<li>股價 &gt; ${esc(t.price.display)} 元：估值 ${valueHtml(t.scoreAtOrBelow)} → ${valueHtml(t.scoreAbove)}（空間邊界 ${esc(t.bandPct)}%）</li>`).join('');
  const sensitivity = row.rankingSensitivity.map(s => `<li>${esc(s.trigger)}；${valueHtml(s.before)} → ${valueHtml(s.after)}，${esc(s.result === 'tie' ? '追平' : '落後')}${esc(allRows.find(r => r.representative.code === s.versusCode)?.representative.name ?? s.versusCode)}（${valueHtml(s.versusTotal)} 分）${s.hypothetical ? '；假設情境' : ''}</li>`).join('');
  const sources = row.sources.filter(s => !s.internalRef && publicUrl(s.url)).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.scope)} · ${esc(s.label)}</a></li>`).join('');
  const extra = mobile ? `<h3>六分項</h3><p class="factor-values">${factorKeys.map((key, i) => `<span>${esc(factorNames[i])} ${valueHtml(row.scores.breakdown[key])}</span>`).join(' · ')}</p><h3>缺口標籤</h3><p>${gapLabels(row).map(g => `<span class="badge">${esc(g)}</span>`).join('') || '無'}</p>` : '';
  return `<details><summary>${mobile ? '六分項、缺口與研究明細' : `展開研究明細 · ${esc(row.representative.name)}`}</summary><div class="expanded">${extra}<p>${esc(row.headline)}</p><div class="expanded-grid"><div><h3>估值口徑</h3><p>${v.method === 'none' ? '未採用' : `${esc(v.method)}／${esc(v.window ?? '未採用')}／${esc(v.quality)}`}；${v.comparable ? '可比' : '不可比'}。</p><p>收盤 ${esc(row.close.value)} 元 · ${esc(weekdayLabel(row.close.date))}${v.fairValue ? `；合理價 ${esc(v.fairValue.display)} 元` : ''}。</p><p>到期狀態：${row.seatExclusions.map(k => esc(exclusions[k] ?? k)).join('、') || '無排除原因'}。</p><h3>門檻價清單</h3>${thresholds ? `<ul>${thresholds}</ul>` : '<p>未採用估值，無門檻價。</p>'}</div><div><h3>名次翻轉條件</h3>${sensitivity ? `<ul>${sensitivity}</ul>` : '<p>本版無名次翻轉條件。</p>'}<h3>公開來源</h3>${sources ? `<ul>${sources}</ul>` : '<p>本版沒有可公開連結。</p>'}</div></div></div></details>`;
}
export function renderPageV2(input, { releaseId, rubric, rubricBytes, marketSummary, scope = 'full', fullMarketTradeDate = marketSummary?.tradeDate, chartRenderers = charts } = {}) {
  const projected = input.schema === 'imap.assembled/v1' ? projectPacket(input, { releaseId }) : { packet: input, bytes: canonicalJson(input) };
  const packet = validatePacket(projected.packet);
  requireGate(rubric?.version === packet.rubric.version && sha256(rubricBytes ?? canonicalJson(rubric)) === packet.rubric.sha256 && (!rubricBytes || canonicalJson(JSON.parse(String(rubricBytes))) === canonicalJson(rubric)), 'G-REND-01', 'rubric identity mismatch');
  requireGate((marketSummary?.tradeDate === packet.marketTradeDate || (scope === 'critical-early' && marketSummary?.tradeDate < packet.marketTradeDate)) && marketSummary.valid > 0 && marketSummary.population >= marketSummary.valid, 'G-REND-01', 'market summary mismatch');
  requireGate(fullMarketTradeDate === marketSummary.tradeDate, 'G-REND-01', 'full market date mismatch');
  const fullMarketLabel = `全市場資料截至 ${weekdayLabel(marketSummary.tradeDate)}`;
  const rows = [...packet.directions].sort((a, b) => a.scores.rank - b.scores.rank || a.directionId - b.directionId);
  const priority = rows.filter(r => r.seat === 'priority'); const first = priority[0] ?? rows[0];
  const n = rows.length;
  const [, month, day] = packet.marketTradeDate.split('-');
  const closeDate = `${Number(month)}/${Number(day)}`;
  const titleOutcome = priority.length === 1 ? `只有<span class="stock-name">${esc(first.representative.name)}</span>同時過三關` : priority.length ? `${priority.length} 個方向同時過三關` : '沒有方向同時過三關';
  const title = `${esc(closeDate)} 收盤：<br><span class="hero-outcome">${titleOutcome}</span>`;
  const thresholdInput = { name: first.representative.name, code: first.representative.code, close: { ...first.close, display: first.close.value }, fairValue: first.valuation.fairValue, thresholds: first.valuation.thresholds, currentScore: first.valuation.valuationScore };
  const chartInputs = {
    thresholdLine: thresholdInput,
    scoreValueScatter: { refX: rubric.seatRule.priority.minUpsidePct, refY: rubric.seatRule.priority.minTotal, points: rows.map(r => ({ code: r.representative.code, name: r.representative.name, total: r.scores.total, upsidePct: r.valuation.upsidePct, seat: r.seat })) },
    topTickRows: { pointsPerTick: 2, limit: 8, rows: rows.map(r => ({ rank: r.scores.rank, name: r.representative.name, total: r.scores.total, valuationScore: r.scores.breakdown.valuation })) },
    scoreWaterfall: { name: rows[0].representative.name, total: rows[0].scores.total, breakdown: rows[0].scores.breakdown },
    industryDotHeat: marketSummary.heat
  };
  const chart = (key, opts) => key === 'thresholdLine' && first.valuation.method === 'none' ? '<p>未採用估值，無門檻價。</p>' : chartRenderers[key](chartInputs[key], opts);
  const legend = key => charts[`${key}Legend`].map(line => `<p${key === 'thresholdLine' && line.startsWith('手機版') ? ' class="narrow-note"' : ''}>${esc(line.replaceAll('{pointsPerTick}', String(chartInputs.topTickRows.pointsPerTick)))}</p>`).join('');
  const chartCells = [
    ['scoreValueScatter', '生意好，價格也合理嗎', `橫軸：估值空間；縱軸：總分 · ${rows.filter(r => r.valuation.upsidePct === null).length} 個方向未採用估值`],
    ['topTickRows', '總分前 8 名', '依本版名次排列'],
    ['scoreWaterfall', `${rows[0].representative.name}的分數怎麼來`, '轉 → 缺 → 漲 → 財 → 估值 → 催化'],
    ['industryDotHeat', '哪些產業這段時間最熱', `${fullMarketLabel} · 相對所屬市場大盤 · 20 日超額報酬最高與最低各六群`]
  ].map(([key, claim, micro]) => `<section class="cell"><h3 class="claim">${esc(claim)}</h3><p class="micro">${esc(micro)}</p><div class="panel"><div class="fig chart-scroll" role="region" aria-label="${esc(claim)}">${chart(key)}</div></div><div class="srcline">${legend(key)}</div></section>`).join('');
  const kpis = [
    ['優先研究席', priority.length, priority.length / n, `三關都過／${n} 個方向`],
    ['條件追蹤席', rows.filter(r => r.seat === 'watch').length, rows.filter(r => r.seat === 'watch').length / n, '總分達條件追蹤門檻'],
    ['今日換級的方向', rows.filter(r => r.diff.reasons.includes('price')).length, rows.filter(r => r.diff.reasons.includes('price')).length / n, '價格換級'],
    ['估值低於現價', rows.filter(r => r.majorGaps.includes('基準估值低於現價')).length, rows.filter(r => r.majorGaps.includes('基準估值低於現價')).length / n, '基準估值低於現價'],
    ['全市場有效收盤', `${marketSummary.valid}/${marketSummary.population}`, marketSummary.valid / marketSummary.population, fullMarketLabel + ' · 有效收盤／母體'],
    ['估值資料過期', rows.filter(r => r.seatExclusions.length).length, rows.filter(r => r.seatExclusions.length).length / n, '證據到期或窗口待更新']
  ].map(([h, v, fraction, d]) => `<section class="kpi"><h3 class="h">${esc(h)}</h3><p class="d">${esc(d)}</p><div class="box"><div class="v">${esc(v)}</div><div class="bar"><i style="width:${fraction * 100}%;background:var(--data)"></i><i style="width:${(1 - fraction) * 100}%;background:var(--faintdata)"></i></div></div></section>`).join('');
  const headers = ['名次', '方向', '代表股', '收盤（元）', '總分', '六分項', '估值空間', '席位', '缺口標籤', '研究明細'];
  const td = (label, value) => `<td data-label="${esc(label)}"><span class="cell-value">${value}</span></td>`;
  const table = rows.map(r => `<tr>${td(headers[0], esc(r.scores.rank))}${td(headers[1], esc(r.direction))}${td(headers[2], `${esc(r.representative.code)}<br>${esc(r.representative.name)}`)}${td(headers[3], esc(r.close.value))}${td(headers[4], `<b>${valueHtml(r.scores.total)}</b>`)}${td(headers[5], factorKeys.map((k, i) => `${esc(factorNames[i])} ${valueHtml(r.scores.breakdown[k])}`).join(' · '))}${td(headers[6], r.valuation.upsidePct === null ? '未採用' : valueHtml(r.valuation.upsidePct.display + '%'))}${td(headers[7], esc(seats[r.seat]))}${td(headers[8], gapLabels(r).map(g => `<span class="badge">${esc(g)}</span>`).join('') || '無')}${td(headers[9], `<a href="#detail-${r.directionId}">查看明細</a>`)}</tr><tr id="detail-${r.directionId}"><td colspan="${headers.length}">${detail(r, rows)}</td></tr>`).join('');
  const mobileCards = rows.map(r => {
    const values = [esc(r.scores.rank), esc(r.direction), `${esc(r.representative.code)} ${esc(r.representative.name)}`, esc(r.close.value), valueHtml(r.scores.total), r.valuation.upsidePct === null ? '未採用' : valueHtml(r.valuation.upsidePct.display + '%'), esc(seats[r.seat])];
    const labels = [headers[0], headers[1], headers[2], headers[3], headers[4], headers[6], headers[7]];
    return `<article class="direction-card"><dl>${labels.map((label, i) => `<div><dt>${esc(label)}</dt><dd><span class="cell-value">${values[i]}</span></dd></div>`).join('')}</dl>${detail(r, rows, { mobile: true })}</article>`;
  }).join('');
  const changed = rows.filter(r => r.diff.reasons.length);
  const changes = changed.length ? Object.entries(reasons).map(([reason, label]) => {
    const items = rows.filter(r => r.diff.reasons.includes(reason));
    return items.length ? `<h3>${esc(label)}</h3>${items.map(r => `<p>${esc(r.direction)} · ${esc(r.representative.name)}：${r.diff.before ? `${esc(r.diff.before.total)} → ${esc(r.scores.total)} 分；名次 ${esc(r.diff.before.rank)} → ${esc(r.scores.rank)}；${esc(seats[r.diff.before.seat])} → ${esc(seats[r.seat])}` : '本版首次列入'}。</p>`).join('')}` : '';
  }).join('') : '<p>今天沒有名次或席位變化</p>';
  const config = JSON.stringify({ releaseId: packet.releaseId, tradeDate: marketSummary.tradeDate, industryNames: industryNames.markets, directions: rows.map(r => ({ name: r.direction, members: [r.representative.code] })) }).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'"><title>產業地圖｜每日研究評分</title><style>${css}</style></head><body><main class="sheet"><header class="topbar"><span class="l">產業地圖 / 每日研究評分</span><span class="r">行情截至 ${esc(packet.marketTradeDateLabel)} · 判斷截至 ${esc(weekdayLabel(packet.judgment.approvedAt))}<br><span id="status" class="status" role="status">狀態不明：尚未讀回狀態</span></span></header><section class="hero"><div><h1>${title}</h1><p class="dek">總分、估值空間、重大缺口三關都過，才進優先研究席。<br>研究優先序，不是買點。</p><div class="meta"><div class="n">${n} 個方向</div><p class="d">規則 ${esc(packet.rubric.version)}<br>判斷包 ${esc(packet.judgment.bundleId)}</p></div></div><div class="hero-chart"><h2 style="font-size:16px;margin-bottom:14px">${esc(first.representative.name)}：股價越過哪條線，分數會變</h2><div class="fig chart-scroll threshold-chart threshold-wide" role="region" aria-label="門檻價圖">${chart('thresholdLine', { layout: 'wide' })}</div><div class="fig chart-scroll threshold-chart threshold-narrow" role="region" aria-label="門檻價圖">${chart('thresholdLine', { layout: 'narrow' })}</div><div class="srcline">${legend('thresholdLine')}</div><p class="source-note">收盤 ${esc(first.close.value)} 元 · 合理價 ${esc(first.valuation.fairValue?.display ?? '未採用')} · 目前估值分 ${valueHtml(first.valuation.valuationScore)}<br>顯示價僅供閱讀；計分採精確門檻。</p></div></section><div class="dotrule"></div><div class="main"><section class="glance"><div class="ttl"><div><p class="eyebrow">AT A GLANCE</p><h2>一眼看懂</h2></div><p class="ex">先看研究優先序，再看價格與缺口。</p></div><div class="g2">${chartCells}</div></section><aside class="rail"><h2>今日席位</h2><p class="intro">${esc(closeDate)} 收盤後的席位與資料狀態。</p><div class="legend"><span class="it"><i class="sw primary"></i>通過門檻</span><span class="it"><i class="sw aux"></i>條件追蹤</span><span class="it"><i class="sw empty"></i>例外或負值</span><span class="it"><i class="sw ideal"></i>參考線</span></div><div class="kgrid">${kpis}</div></aside></div><section class="details"><h2>${n} 方向明細表</h2><p class="source-note">收盤日 ${esc(packet.marketTradeDateLabel)} · 六分項依序：轉、缺、漲、財、估值、催化。${packet.coverage.notRepriced.length ? `本版沿用前值：${packet.coverage.notRepriced.map(esc).join('、')}。` : ''}</p><div class="direction-cards">${mobileCards}</div><div class="table-wrap direction-table"><table><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div></section><section class="details changes"><h2>今日變化</h2>${changes}</section><section class="details"><h2>個股查詢</h2><p class="source-note">${esc(fullMarketLabel)} · 5／20／60 日欄為個股調整後總報酬；產業熱度另扣所屬市場大盤。按下查詢才載入資料。</p><button id="load-stocks" type="button">載入個股查詢</button><div id="query-controls" class="query-controls" hidden><label>代號或名稱<input id="stock-search" type="search" placeholder="輸入代號或名稱"></label><label>產業群<select id="industry-filter"><option value="">全部產業</option></select></label><label>研究方向（代表股）<select id="direction-filter"><option value="">全部方向</option></select></label></div><p id="query-status" role="status">個股資料尚未載入</p><div id="query-result"></div></section><section class="details"><h2>方法與限制</h2><p>研究倍數與缺 ${esc(catalystLabel(rubric.catalystQuarter))} 事件的數字不能當成已實現漲幅</p><p class="source-note">熱度：各產業群有效個股相對其所屬市場大盤的總報酬超額值，取等權平均；上市／上櫃產業別分開計算。${esc(marketSummary.heatNote)}</p>${ruleText(rubric)}<p class="source-note">資料來源：TWSE、TPEx、FinMind。外連僅供查閱來源，頁面資源均由本站載入。</p></section><footer class="foot"><p class="warn">研究優先序，不是買點。本頁不構成投資建議。</p><p class="src">release ${esc(packet.releaseId)} · packet ${sha256(projected.bytes).slice(0, 12)}</p></footer></main><script>const CONFIG=${config};\n${client}</script></body></html>\n`;
}
