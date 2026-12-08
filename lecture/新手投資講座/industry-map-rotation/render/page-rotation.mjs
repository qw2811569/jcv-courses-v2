// U6 classroom view over the U5 public packet. No production entry point.
import { readFileSync } from 'node:fs';
import { validatePublication } from '../rotation/publication-contracts.mjs';
import { need } from '../rotation/state.mjs';
import { rotationChartData } from './page-rotation-chart-data.mjs';

const css = readFileSync(new URL('./page-rotation.css', import.meta.url), 'utf8');
const disclosureCss = readFileSync(new URL('./page-rotation-disclosure.css', import.meta.url), 'utf8');
const client = readFileSync(new URL('./page-rotation-client.js', import.meta.url), 'utf8');
const chartClient = readFileSync(new URL('../../industry-map/render/page-v3-charts.js', import.meta.url), 'utf8');
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const scriptJson = v => JSON.stringify(v).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
const names = { active: '今日有效', carried: '沿用上季', pending: '資料待補', 'pin-invalid': '釘選失效，待補' };
const seats = { priority: '優先研究席', watch: '條件追蹤席', none: '暫不列入研究席' };
const factorNames = { 轉: '轉', 缺: '缺', 漲: '漲', 財: '財', valuation: '估值', catalyst: '催化' };
const missing = '<span class="empty-value">待補</span>';
const stamp = value => esc(value.replace('T', ' ').replace('+08:00', '（台北時間）').replace('Z', ' UTC'));

const averagePrice = ['代理值・產品類別均價', '類別均價涵蓋多種規格。同規格的成交價要用該規格的成交資料核對。'];
const leadTime = ['代理值・交期延長', '交期延長說的是等待時間。實際缺量要用未交數量核對。'];
const fullCapacity = ['代理值・產能滿載', '滿載說的是產線利用率。實際缺量要用未交數量核對。'];
const proxyTerms = {
  'asp-change': averagePrice,
  'asp-rise': averagePrice,
  'announced-increase': ['代理值・公司公告調價', '公告列的是調價幅度。實際成交價要用成交資料核對。'],
  'lead-time-delta': leadTime,
  'lead-time-extension': leadTime,
  'full-utilization': fullCapacity,
  'full-capacity': fullCapacity,
  'event-milestone': ['代理值', '交付或驗收日期和財報認列各有依據。認列收入和認列獲利也要分開核對。'],
};
const disclosedFieldNames = { 漲: '漲', 缺: '缺', profitLink: '獲利連結' };
const markets = { TWSE: '上市', TPEx: '上櫃' };

function proxyPeriod({ event, periodStart, periodEnd }) {
  if (!event) return `觀察期間 ${esc(periodStart)} 至 ${esc(periodEnd)}`;
  const phase = { shipment: '交付', acceptance: '驗收',
    recognition: event.recognitionBasis === 'profit' ? '認列獲利' : '認列收入' }[event.milestone];
  return `${event.timing === 'planned' ? '預計' : '已'}${phase} ${esc(event.date)}`;
}

function sourceLinks({ originals, hasUnlinkedOriginals }) {
  const links = originals.map((url, index) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">官方原件${originals.length > 1 ? ` ${index + 1}` : ''}</a>`).join('');
  return links + (hasUnlinkedOriginals ? `<p>${originals.length ? '其他' : ''}官方原件請向課程團隊查閱。</p>` : '');
}

function benchmarkDetails(benchmark, valuation) {
  if (!benchmark) return '';
  const { multiple, peerMarket, peerCode, observationDate, epsPeriodEnd } = benchmark;
  const label = multiple === null ? '估值待驗・缺同窗估值' : `研究基準・同業本益比 ${esc(multiple)} 倍`;
  const sample = multiple === null ? '可用同業樣本 0 家' : '同業樣本 1 家';
  const period = epsPeriodEnd ? `近四季 EPS 截至 ${esc(epsPeriodEnd)}` : '近四季 EPS 期間待補';
  const price = multiple === null ? '' : ` · 基準價 ${esc(valuation.fairValue.display)} 元`;
  const note = multiple === null ? '<p>同窗資料齊全後才會計算基準價。</p>'
    : '<p>倍數取自交易所日表，由研究選定同業。基準價用每股盈餘乘上該倍數算出。公司對估值的說法請以公司公告原文為準。</p>';
  return `<p><strong>${label}</strong></p><p>觀察日 ${esc(observationDate)} · ${sample}（比對 ${markets[peerMarket]} ${esc(peerCode)}）<br>${period}${price}</p>${note}${sourceLinks(benchmark)}`;
}

function disclosureDetails(row) {
  if (!row.researchDisclosure) return '';
  const { fields, benchmark } = row.researchDisclosure;
  const items = fields.map(item => {
    const { field, points, proxy, checkedWindow } = item;
    const [label, explanation] = proxy ? proxyTerms[proxy.kind] : ['已查官方原件，未見所需資訊', ''];
    const note = proxy ? `<p>${proxyPeriod(proxy)}。 ${explanation}</p>`
      : `<p>各入口都查過 ${esc(checkedWindow.from)} 至 ${esc(checkedWindow.through)}。</p>`;
    return `<li><strong>${disclosedFieldNames[field]} · ${label} · ${points} 分</strong>${note}${sourceLinks(item)}</li>`;
  }).join('');
  const valuation = benchmarkDetails(benchmark, row.valuation);
  return items || valuation ? `<div class="research-disclosure">${items ? `<ul>${items}</ul>` : ''}${valuation}</div>` : '';
}

export function pendingReasons(row) {
  const reasons = [];
  const codes = row.reasonCodes;
  if (codes.some(c => /peer|dependencies/i.test(c))) reasons.push('估值比較用的同業缺少有效價格，所以本方向暫不排名。');
  if (codes.some(c => /FILINGS_ABSENT/.test(c))) reasons.push('官方資料集尚無本季財報列，資料補齊後再評分。');
  if (codes.some(c => /STALE|EXPIRED/i.test(c))) reasons.push('研究或財報資料已過期，須更新後才能評分。');
  if (codes.some(c => /MULTIPLE|CONTRADICT|AMBIGU/i.test(c))) reasons.push('來源資料重複或互相矛盾，確認前暫不評分。');
  if (codes.some(c => c === 'ROTATION_WINDOW_MISSING' || /price|close|stock_absent|suspend/i.test(c))) reasons.push('代表股缺少當日有效價格或必要的價格區間，暫不排名。');
  if (row.availability === 'pin-invalid') reasons.unshift('釘選仍保留，但資料不合格；不會自行換成別家公司。');
  if (!reasons.length) reasons.push('代表股的必要資料尚未齊全，暫不計算今日價格、分數與名次。');
  return reasons;
}

function history(label) {
  const pin = label.pin ? `<span class="badge pin">${label.pin.status === 'active' ? '釘選' : '釘選資料失效'}</span><span class="history">${label.pin.startsOn ? `${esc(label.pin.startsOn)} 至 ${esc(label.pin.endsOn)}（含首尾）` : '釘選期限資料待補'}</span>` : '';
  return pin + (label.previousCode ? `<p class="history">前任 ${esc(label.previousCode)} · 換手日 ${esc(label.switchedOn)}</p>` : '');
}

function carryHtml(row) {
  const c = row.carry;
  if (!c) return '';
  const v = c.priorValues.valuation;
  const fields = [
    ...Object.entries(c.priorValues.factors).map(([key, value]) => [`${factorNames[key] ?? key}因子原值`, String(value)]),
    ['估值方法', { pe: '本益比', pb: '股價淨值比', conditional: '條件估值', none: '未採用' }[v.method] ?? v.method],
    ['估值品質', { anchored: '已有估值依據', conditional: '附條件', incomplete: '資料不完整' }[v.quality] ?? v.quality], ['可比較性', v.comparable ? '可比' : '不可比'],
    ['每股盈餘', v.eps ? `${v.eps.value} 元；期間截至 ${v.eps.periodEnd}` : '未採用'],
    ['每股淨值', v.bvps ? `${v.bvps.value} 元；期間截至 ${v.bvps.periodEnd}` : '未採用'],
    ['估值倍數', v.multiple ?? '未採用'],
  ];
  return `<aside class="carry-box" data-carry-until="${esc(c.effectiveUntil)}"><strong data-carry-state>沿用上季原值，未列入今日有效排名</strong><p>本季 ${esc(c.expectedQuarter)} 待補；下列為 ${esc(c.carriedFromQuarter)} 的已留存原值。</p><div class="carry-values">${fields.map(([key, value]) => `<div class="carry-field"><b>${esc(key)}：${esc(value)}</b><span>來源 ${esc(c.sourceDate)} · ${esc(c.carriedFromQuarter)}</span><span>有效期間 ${stamp(c.effectiveFrom)} 至 ${stamp(c.effectiveUntil)}</span></div>`).join('')}</div><p>今日價格、分數、名次及估值均待補。到期後須取得新版資料。</p></aside>`;
}

function details(row) {
  if (!row.details) return '';
  const d = row.details;
  // Display only the public calculation fields. Internal counts and raw
  // authority/review/source objects are never serialized into this page.
  return `<details class="detail"><summary>六分項與缺口</summary><div class="detail-body"><p class="factor-values">${Object.entries(factorNames).map(([key, name]) => `<span>${name} ${esc(row.scores.breakdown[key] ?? '待補')} 分</span>`).join('')}</p><p>${esc(seats[d.seat])}</p><p>${d.majorGaps.length ? d.majorGaps.map(esc).join('；') : '無重大缺口'}</p>${d.factorGaps.map(g => `<p>${esc(g.factor)}：${esc(g.label)}</p>`).join('')}<p>估值口徑：${esc({ pe: '本益比', pb: '股價淨值比', conditional: '條件估值', none: '未採用' }[row.valuation.method])}；${row.valuation.comparable ? '可比' : '不可比'}。</p>${disclosureDetails(row)}</div></details>`;
}

function chartsHtml(packet, chart) {
  const intro = `<section class="charts"><h2>有效方向的研究分數</h2><p class="legend">${esc(packet.evaluationDate)} · 只使用 ${packet.coverage.active} 個今日有效方向；沿用與待補均不入圖、不入文字表。</p>`;
  if (!chart) return intro + '<p class="chart-empty">目前沒有可排名方向，圖表與文字表留空。下方仍保留全部方向的待補原因。</p></section>';
  const { data, titles, rows } = chart;
  const text = {
    B1: data.scatter.map(r => [r[0], r[1] + ' 分', r[2] + '%']),
    C1: data.top.map(r => [r.name, r.total + ' 分']),
    D1: data.waterfall.map((r, i) => [r[0], r[1] + ' 分', '累計 ' + data.waterfallLevels[i + 1] + ' 分']),
    E1: data.parallel.map(r => [r[0], ...r.slice(1).map((v, i) => data.factorNames[i] + ' ' + v + ' 分')]),
    G2: data.seats.map(r => [r[0], r[1] + ' 個方向']),
  };
  const notes = {
    B1: '橫軸為總分，縱軸為估值空間。虛線為 50 分與 10%；優先席另需可比且無重大缺口。',
    C1: '一點為 1 分，含估值扣分；零分與負分沿用原圖標記。',
    D1: `${rows[0].representative.name}的六項加減分；實檔加分、虛檔扣分。`,
    E1: '六軸為分數；轉、缺、漲、財、估值、催化。深藍為總分第一，含並列。',
    G2: `一刻為 1 個有效方向，分母為 ${rows.length}，不包含沿用與待補。`,
  };
  return intro + `<div class="chart-grid">${['B1', 'C1', 'D1', 'E1', 'G2'].map(id => `<section id="${id}" class="chart-card${id === 'C1' ? ' dark' : ''}"><h3>${esc(titles[id])}</h3><p class="micro">${esc(notes[id])}</p><div class="chart-body"><svg id="${id}-chart" viewBox="0 0 400 ${id === 'C1' ? 380 : id === 'E1' ? 340 : 350}" role="img" aria-label="${esc(titles[id])}" aria-describedby="${id}-text"></svg></div>${['B1', 'C1', 'D1'].includes(id) ? `<p id="${id}-readout" class="chart-readout" role="status">點選圖上標記可讀數值。</p>` : ''}<button type="button" class="chart-replay" data-chart="${id}-chart">重播圖表</button><details id="${id}-text" class="chart-text"><summary>查看本圖文字表</summary><table><caption>${esc(titles[id])} · ${esc(packet.evaluationDate)}</caption><tbody>${text[id].map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>${id === 'E1' ? `<label class="filter">查看單一方向<select id="parallel-picker"><option value="">全部有效方向</option>${rows.map(r => `<option value="${esc(r.direction)}">${esc(r.direction)}</option>`).join('')}</select></label><p id="parallel-readout" class="micro" role="status">選擇方向可讀六項分數。</p>` : ''}</section>`).join('')}</div><noscript><p>圖表互動需啟用 JavaScript；各圖文字表仍可展開閱讀。</p></noscript></section>`;
}

export function renderPageRotation(input, { labels } = {}) {
  const packet = validatePublication('packet', input);
  need(Array.isArray(labels) && labels.length === 20 && new Set(labels.map(r => r.directionId)).size === 20
    && packet.directions.every(r => labels.some(l => l.directionId === r.directionId)),
  'ROTATION_PAGE_BINDING', 'twenty labels from rotationLabels required');
  const c = packet.coverage, chart = rotationChartData(packet);
  const hasDisclosure = packet.directions.some(row => row.researchDisclosure);
  const bonuses = new Map(packet.directions.map(row => [row.directionId,
    row.researchDisclosure?.fields.reduce((total, item) => total + item.points, 0) ?? 0]));
  const priority = packet.directions.filter(r => r.availability === 'active' && r.details.seat === 'priority');
  const priorityWithBonus = priority.filter(row => bonuses.get(row.directionId) > 0).length;
  const headline = c.active === 0 ? '目前沒有可排名方向' : priority.length ? `優先研究席<br>${priority.length} 個方向` : '今天沒有優先研究席';
  const prioritySummary = hasDisclosure
    ? `<p class="priority-proxy-count" id="priority-proxy-count">其中 ${priorityWithBonus} 席含代理加分</p>` : '';
  const bonus = row => {
    const points = bonuses.get(row.directionId);
    return points ? ` <span class="proxy-bonus">含代理加分 +${points} 分</span>` : '';
  };
  const badge = row => `<span class="badge ${row.availability}">${names[row.availability]}</span>`;
  const date = row => `<span class="row-date" data-date="${esc(packet.evaluationDate)}" data-coverage="${c.active}/20">本版 ${esc(packet.evaluationDate)} · 有效 ${c.active}/20${row.availability !== 'active' ? `<br>上次完整資料：${esc(row.lastCompleteDate ?? '尚無可確認日期')}` : ''}</span>`;
  const rows = [...packet.directions].sort((a, b) => a.directionId - b.directionId);
  const info = row => row.availability === 'active' ? `<p class="reason"${hasDisclosure ? ` data-seat="${row.details.seat}"` : ''}>${esc(seats[row.details.seat])}${row.details.seat === 'none' ? '' : bonus(row)}</p>`
    : row.availability === 'carried' ? '' : pendingReasons(row).map(s => `<p class="reason">${esc(s)}</p>`).join('');
  const close = row => row.close ? `${esc(row.close.value)}<small> 元</small>` : missing;
  const total = row => row.scores ? `${esc(row.scores.total)}<small> 分</small>${bonus(row)}` : missing;
  const rank = row => row.rank === null ? missing : `第 ${row.rank} 名`;
  const upside = row => row.valuation?.upsidePct ? `${esc(row.valuation.upsidePct.display)}%` : row.availability === 'active' ? '<span class="empty-value">未採用</span>' : missing;
  const label = row => labels.find(l => l.directionId === row.directionId);
  const cards = rows.map(row => `<article class="direction-card" data-direction-id="${row.directionId}" data-availability="${row.availability}"><div class="card-head"><div>${badge(row)}<h3>${esc(row.direction)}</h3></div><span class="number">${String(row.directionId).padStart(2, '0')}</span></div><p class="card-stock">${esc(row.representative.code)} ${esc(row.representative.name)}</p>${history(label(row))}${date(row)}${info(row)}<dl class="metrics"><div><dt>${esc(packet.evaluationDate)} 收盤</dt><dd class="numeric" data-metric="close">${close(row)}</dd></div><div><dt>今日名次</dt><dd data-metric="rank">${rank(row)}</dd></div><div><dt>研究總分</dt><dd class="numeric" data-metric="score">${total(row)}</dd></div><div><dt>估值空間</dt><dd class="numeric" data-metric="upside">${upside(row)}</dd></div></dl>${carryHtml(row)}${details(row)}</article>`).join('');
  const table = rows.map(row => `<tr data-direction-row data-direction-id="${row.directionId}" data-availability="${row.availability}"><td class="direction-name"><strong>${esc(row.direction)}</strong>${date(row)}</td><td class="stock"><strong>${esc(row.representative.name)}</strong><br>${esc(row.representative.code)}<br>${history(label(row))}</td><td>${badge(row)}</td><td class="metric numeric" data-metric="close">${close(row)}</td><td class="metric" data-metric="rank">${rank(row)}</td><td class="metric numeric" data-metric="score">${total(row)}</td><td class="metric numeric" data-metric="upside">${upside(row)}</td><td class="why">${info(row)}${carryHtml(row)}${details(row)}</td></tr>`).join('');
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'"><title>產業地圖｜TEST/SYNTHETIC</title><style>${css}${hasDisclosure ? disclosureCss : ''}</style></head><body><main class="sheet"><header class="topbar"><span>產業地圖 / 課堂研究</span><span class="test-tag">TEST/SYNTHETIC<br>合成資料 · 預設關閉</span></header><aside id="snapshot-age" class="notice" data-evaluation-date="${esc(packet.evaluationDate)}" hidden>這是 ${esc(packet.evaluationDate)} 的快照，請勿當成今天的價格與排名。</aside><noscript><p class="source-note">請核對資料日；本頁不會自動更新日期或價格。</p></noscript><section class="hero"><div><p class="eyebrow">每日研究評分</p><h1>${headline}</h1>${prioritySummary}<p class="dek">先看方向的資料是否有效，再看分數與缺口。研究優先序，不是買點。</p><p class="date-note">本版資料日 <time id="evaluation-date">${esc(packet.evaluationDate)}</time><br>計算截止 ${stamp(packet.cutoffAt)}</p></div><aside class="coverage" aria-label="本版覆蓋"><span>今日有效方向</span><strong id="active-coverage">${c.active}/20</strong><div class="counts"><span>沿用上季 <b id="carried-count">${c.carried}</b></span><span>其他待補 <b id="pending-count">${c.pending}</b></span></div><small>三類合計 20，不重複計數。釘選失效列在其他待補。</small></aside></section>${c.carried ? '<aside class="notice"><strong>上季原值另列，不參加今日排名</strong><p>每個原值旁都有來源日、來源季與期限。今日價格、分數與名次仍留空。</p></aside>' : ''}<section aria-labelledby="directions-title"><div class="section-head"><div><h2 id="directions-title">20 個方向，逐一查看</h2><p class="legend">有效方向才有今日名次；缺件方向保留卡片。</p></div><label class="filter">資料狀態<select id="availability-filter"><option value="">全部方向</option><option value="active">今日有效</option><option value="carried">沿用上季</option><option value="waiting">其他待補</option><option value="pin-invalid">釘選失效</option></select></label></div><p id="filter-status" class="filter-status" role="status">顯示 20 個方向；全圖覆蓋不變。</p><div class="direction-cards">${cards}</div><div class="table-wrap direction-table"><table><caption class="source-note">${esc(packet.evaluationDate)} · 有效 ${c.active}/20 · 沿用 ${c.carried} · 其他待補 ${c.pending}</caption><thead><tr>${['方向／資料日', '代表公司／換手', '資料狀態', '收盤（元）', '今日名次', '總分', '估值空間', '席位／待補原因與原值'].map(s => `<th scope="col">${s}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div></section>${chartsHtml(packet, chart)}<p class="page-source">本頁為 ${esc(packet.evaluationDate)} 的合成快照。資料日不同於今天時，價格與排名均屬該資料日。局部資料、沿用上季或釘選失效的整份快照，不用來新增預測或觀察。</p><footer class="foot">TEST/SYNTHETIC · 合成測試不代表正式名單、政策批准或啟用。正式呈現仍等後續整合與簽核。</footer></main><script>${client}</script>${chart ? `<script>const DATA=${scriptJson(chart.data)};const DATE_LABEL=${scriptJson(packet.evaluationDate)};${chartClient}</script>` : ''}</body></html>\n`;
}
