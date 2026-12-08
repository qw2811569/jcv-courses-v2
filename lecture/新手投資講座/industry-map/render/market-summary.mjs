import { requireGate } from '../lib/core-data.mjs';
import { industryLabel } from './industry-names.mjs';
// Equal weight excess total returns; each stock uses its own TWSE/TPEx benchmark.
export function marketSummary(market) {
  const valid = market.stocks.filter(r => r.close !== null && r.close !== undefined && Number.isFinite(Number(r.close)) && Number(r.close) > 0).length;
  const grouped = new Map();
  for (const stock of market.stocks) {
    const name = `${stock.market === 'TWSE' ? '上市' : '上櫃'} · 產業別 ${stock.industry}`; if (!grouped.has(name)) grouped.set(name, []); grouped.get(name).push(stock);
  }
  const all = [...grouped].map(([name, stocks]) => ({ name, cells: Object.fromEntries([5, 20, 60].map(w => {
    const values = stocks.map(stock => {
      const ownWindow = stock.windows?.[w]; const benchmark = market.benchmarks[stock.market]?.[w];
      requireGate(ownWindow?.end === market.tradeDate && benchmark?.end === market.tradeDate && ownWindow.start === benchmark.start, 'G-REND-01', 'stock/benchmark session mismatch');
      const own = ownWindow.totalReturnPct; const base = benchmark.totalReturnPct;
      return own === null || own === undefined || base === null || base === undefined ? null : Number(own) - Number(base);
    }).filter(v => v !== null);
    requireGate(values.every(Number.isFinite), 'G-REND-01', 'invalid industry return');
    return [w, values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)) : null];
  })) })).filter(r => r.cells[20] !== null).sort((a, b) => b.cells[20] - a.cells[20] || a.name.localeCompare(b.name, 'zh-Hant'));
  const chosen = [...all.slice(0, 6), ...all.slice(-6)];
  // Keep the original group keys and ordering; only the presentation label changes.
  const rows = chosen.filter((r, i) => chosen.findIndex(s => s.name === r.name) === i).map(row => {
    const stocks = grouped.get(row.name);
    return { ...row, name: industryLabel(stocks[0].market, stocks[0].industry) };
  });
  return { tradeDate: market.tradeDate, valid, population: market.universe.n, heat: { windows: [5, 20, 60], rows }, heatNote: '報酬採供應商調整後總報酬；缺值顯示「—」。' };
}
