const statusElement = document.getElementById('status');
async function refreshStatus() {
  statusElement.className = 'status';
  try {
    const path = location.pathname.includes('/releases/') ? '../../status.json' : location.pathname.includes('/current/') ? '../status.json' : 'status.json';
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const state = await response.json();
    const deadline = Date.parse(state.nextExpectedAt);
    if (state.activeReleaseId !== CONFIG.releaseId || !Number.isFinite(deadline)) {
      statusElement.textContent = '狀態不明：狀態與版本不符'; return;
    }
    if (Date.now() > deadline || ['stale', 'stopped'].includes(state.status)) {
      const message = state.status === 'stopped' && state.lastFailure?.reasonCode === state.reasonCode && typeof state.lastFailure?.message === 'string' && [...state.lastFailure.message].length <= 160 ? state.lastFailure.message : '更新未完成';
      statusElement.classList.add('stopped'); statusElement.textContent = '停更：' + (['OK', 'IMAP_DEADLINE_MISSED'].includes(state.reasonCode) ? '超過預期更新期限' : message); return;
    }
    if (['delayed', 'data-delayed'].includes(state.status)) {
      statusElement.textContent = '資料延遲：等待來源更新'; return;
    }
    if (state.status !== 'normal') { statusElement.textContent = '狀態不明：無法確認更新狀態'; return; }
    statusElement.classList.add('ok'); statusElement.textContent = state.earlyMismatch || state.earlyComparison?.state === 'earlyMismatch' ? '正常（早版與全市場版數字不一致，待核對）' : state.earlyConfirmed || state.earlyComparison?.state === 'earlyConfirmed' ? '正常：早版已核對' : '正常：狀態已讀回';
  } catch { statusElement.textContent = '狀態不明：無法讀回狀態'; }
}
refreshStatus(); setInterval(refreshStatus, 30000);
const queryStatus = document.getElementById('query-status');
const loadButton = document.getElementById('load-stocks');
const controls = document.getElementById('query-controls');
const search = document.getElementById('stock-search');
const industry = document.getElementById('industry-filter');
const direction = document.getElementById('direction-filter');
const result = document.getElementById('query-result');
let stocks = []; let shown = 100; let invalidValues = 0;
function numeric(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))) return null;
  const n = Number(value); return Number.isFinite(n) ? n : null;
}
function displayDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new Error();
  const parsed = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw new Error();
  return date + '(' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][parsed.getUTCDay()] + ')';
}
function cell(value, label, tag = 'td') {
  const element = document.createElement(tag); element.textContent = value;
  if (tag === 'th') element.scope = 'col'; else element.dataset.label = label;
  return element;
}
function industryLabel(stock) {
  const code = String(stock.industry).padStart(2, '0');
  const name = CONFIG.industryNames[stock.market]?.[code] ?? ('其他（代碼 ' + code + '）');
  return name + ' · ' + ({ TWSE: '上市', TPEx: '上櫃' }[stock.market] ?? stock.market);
}
function renderStocks() {
  const term = search.value.trim().toLocaleLowerCase();
  const members = direction.value === '' ? null : CONFIG.directions[Number(direction.value)].members;
  const filtered = stocks.filter(r => (!term || (r.code + r.name).toLocaleLowerCase().includes(term)) && (!industry.value || r.market + ' · ' + r.industry === industry.value) && (!members || members.includes(r.code)));
  queryStatus.textContent = '符合 ' + filtered.length + ' 檔；目前顯示 ' + Math.min(shown, filtered.length) + ' 檔。行情截至 ' + displayDate(CONFIG.tradeDate) + '。' + (invalidValues ? ' 警示：' + invalidValues + ' 格數值無效，顯示 —。' : '');
  const table = document.createElement('table'); const head = document.createElement('thead'); const hr = document.createElement('tr');
  const labels = ['代號／名稱', '產業群', '收盤（元）', '行情日期', '5 日報酬', '20 日報酬', '60 日報酬'];
  for (const label of labels) hr.append(cell(label, label, 'th'));
  head.append(hr); table.append(head); const body = document.createElement('tbody');
  for (const stock of filtered.slice(0, shown)) {
    const row = document.createElement('tr');
    const values = [stock.code + ' ' + stock.name, industryLabel(stock), stock.close === null || stock.close === undefined ? '無有效收盤' : numeric(stock.close) > 0 ? stock.close : '—', displayDate(stock.date), ...['5', '20', '60'].map(w => {
      const value = stock.windows?.[w]?.totalReturnPct;
      return value === null || value === undefined || numeric(value) === null ? '—' : numeric(value).toFixed(2) + '%';
    })];
    values.forEach((value, i) => row.append(cell(value, labels[i]))); body.append(row);
  }
  table.append(body); result.replaceChildren(table);
  if (filtered.length > shown) {
    const more = document.createElement('button'); more.type = 'button'; more.textContent = '顯示更多';
    more.addEventListener('click', () => { shown += 100; renderStocks(); }); result.append(more);
  }
}
loadButton.addEventListener('click', async () => {
  loadButton.disabled = true; queryStatus.textContent = '正在載入個股資料…';
  try {
    const response = await fetch('data/stocks.json'); if (!response.ok) throw new Error();
    const data = await response.json();
    if (data.tradeDate !== CONFIG.tradeDate || !Array.isArray(data.stocks) || !data.stocks.length) throw new Error();
    invalidValues = 0;
    for (const row of data.stocks) {
      if (typeof row.code !== 'string' || typeof row.name !== 'string' || typeof row.industry !== 'string' || row.date !== CONFIG.tradeDate) throw new Error();
      displayDate(row.date);
      if (row.close !== null && row.close !== undefined && !(numeric(row.close) > 0)) invalidValues++;
      for (const window of Object.values(row.windows ?? {})) {
        if (window.totalReturnPct !== null && window.totalReturnPct !== undefined && numeric(window.totalReturnPct) === null) invalidValues++;
      }
    }
    stocks = data.stocks;
    for (const name of [...new Set(stocks.map(r => r.market + ' · ' + r.industry))].sort()) { const option = document.createElement('option'); option.value = name; const [market, code] = name.split(' · '); option.textContent = industryLabel({ market, industry: code }); industry.append(option); }
    CONFIG.directions.forEach((d, i) => { const option = document.createElement('option'); option.value = i; option.textContent = d.name; direction.append(option); });
    controls.hidden = false; loadButton.hidden = true; renderStocks();
  } catch {
    queryStatus.textContent = '個股資料載入失敗，請稍後重試。上方研究評分仍可閱讀。'; loadButton.disabled = false; loadButton.textContent = '重試載入個股資料';
  }
});
for (const control of [search, industry, direction]) control.addEventListener('input', () => { shown = 100; renderStocks(); });

function expandAnchor(hash=location.hash) {
  if (!/^#detail-\d+$/.test(hash)) return;
  const id=hash.slice('#detail-'.length);
  const row=document.getElementById(hash.slice(1));
  const mobile=document.querySelector('.direction-card[data-direction-id="'+id+'"]');
  for(const holder of [row,mobile]){const d=holder?.querySelector('details');if(d)d.open=true;}
  const visible=mobile&&getComputedStyle(mobile.parentElement).display!=='none'?mobile:row;
  visible?.scrollIntoView({block:'start'});
}
addEventListener('hashchange',()=>expandAnchor());
document.querySelectorAll('a[href^="#detail-"]').forEach(a=>a.addEventListener('click',()=>expandAnchor(a.hash)));
expandAnchor();
