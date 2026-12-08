import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { sha256 } from '../lib/core-data.mjs';
const require = createRequire(import.meta.url);
const enginePath = new URL('./vendor/echarts/echarts.min.cjs', import.meta.url);
if (sha256(readFileSync(enginePath)) !== 'b66b25aeb4df84e33199dc21694014d336d222cbd9deb0e5a7c14bd6aa0d0fd0') throw new Error('ECharts pinned bytes mismatch');
const echarts = require('./vendor/echarts/echarts.min.cjs');
if (echarts.version !== '6.1.0') throw new Error('ECharts version mismatch');
const names = ['轉', '缺', '漲', '財', '估值', '催化'];
const keys = ['轉', '缺', '漲', '財', 'valuation', 'catalyst'];
export function chartData(rows, summary) {
  const scatter = rows.filter(r => r.valuation.upsidePct !== null).map(r => [r.representative.name, r.scores.total, Number(r.valuation.upsidePct.display)]);
  const upsideMin = Math.min(-60, ...scatter.map(r => Math.floor(r[2] / 20) * 20));
  const upsideMax = Math.max(50, ...scatter.map(r => Math.ceil(r[2] / 20) * 20));
  const scatterLabels=rows.filter((r,i)=>r.seat!=='none'||i<5).map(r=>r.representative.name);
  const scatterGroups=[];
  for(const [name,total,upside] of scatter){let group=scatterGroups.find(g=>g.total===total&&g.upside===upside);if(!group){group={names:[],total,upside,key:null};scatterGroups.push(group);}group.names.push(name);}
  let key=0;for(const group of scatterGroups)if(group.names.some(n=>scatterLabels.includes(n)))group.key=++key;
  const first = rows[0]; let running = 0;
  return { count: rows.length, scatter, scoreMin: Math.min(0, ...rows.map(r => Math.floor(r.scores.total / 10) * 10)), scoreMax: Math.max(60, ...rows.map(r => Math.ceil(r.scores.total / 10) * 10)), upsideMin, upsideMax,
    upsideTicks: Array.from({ length: Math.floor((upsideMax - upsideMin) / 20) + 1 }, (_, i) => upsideMin + i * 20),
    scatterLabels, scatterGroups,
    top: rows.filter((r, i) => i < 8 || r.scores.total === rows[7]?.scores.total).slice(0, 10).sort((a,b) => a.scores.total-b.scores.total || a.directionId-b.directionId).map(r => ({ name: r.representative.name, total: r.scores.total })),
    waterfall: keys.map((key, i) => [names[i], first.scores.breakdown[key], null]),
    waterfallLevels: [0, ...keys.map(key => running += first.scores.breakdown[key])], firstTotal: first.scores.total,
    parallel: rows.map(r => [r.direction, ...keys.map(k => r.scores.breakdown[k])]), factorNames: names,
    seats: [['優先研究', rows.filter(r => r.seat === 'priority').length, '#081F5C'], ['條件追蹤', rows.filter(r => r.seat === 'watch').length, '#526DAF'], ['暫不列入', rows.filter(r => r.seat === 'none').length, '#8B99B5']],
    heat: summary.heat.rows.map(r => [r.name, r.cells[20]]) };
}
export function chartTitles(rows, data) {
  const first = rows[0]; const priority = rows.filter(r => r.seat === 'priority').length;
  const lead = rows.length > 1 && first.scores.total - rows[1].scores.total >= 5;
  const negatives = rows.filter(r => r.scores.breakdown.valuation < 0).length;
  const best = data.heat.reduce((a, b) => !a || b[1] > a[1] ? b : a, null);
  const worst = data.heat.reduce((a, b) => !a || b[1] < a[1] ? b : a, null);
  const heatName = name => name.replace(/^(.*) · (上市|上櫃)$/, '$2$1');
  const topN = data.top.length;
  const positiveFactors = Object.values(first.scores.breakdown).filter(v => v > 0).length;
  return {
    B1: priority ? `${priority} 個方向通過優先研究門檻` : '總分與估值空間的分布',
    C1: lead ? `${first.representative.name}以 ${first.scores.total} 分領先前 ${topN} 名` : `前 ${topN} 名分數接近`,
    D1: Object.values(first.scores.breakdown).every(v=>v===0) ? `${first.representative.name}的六項都沒有得分（0 分）` : Object.values(first.scores.breakdown).every(v => v >= 0) ? `${first.representative.name}的 ${first.scores.total} 分來自 ${positiveFactors} 個得分項目` : `${first.representative.name}的總分含估值扣分`,
    E1: negatives ? `${negatives} 個方向被估值扣分` : '20 個方向的六項分數分布',
    F3: best?.[1] > 0 && worst?.[1] < 0 ? `近 20 日：${heatName(best[0])}最強，${heatName(worst[0])}最弱` : '近 20 日各產業相對大盤的表現',
    G2: data.seats[2][1] > rows.length / 2 ? `${data.seats[2][1]} 個方向暫不列入研究席` : '20 個方向的研究席位分布'
  };
}
// G10 option skeleton adopted from the frozen candidate, rendered with fixed ECharts.
export function divergingSvg(data) {
  if (!data.heat.length) return '<p class="chart-error">本版沒有可用產業群資料。</p>';
  const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 560, height: 440 });
  try {
    chart.setOption({ animation: true, animationDuration: 900, animationEasing: 'quarticOut', animationDelay: i => i * 80,
      grid: { left: 240, right: 90, top: 12, bottom: 12 },
      xAxis: { type: 'value', splitLine: { lineStyle: { color: 'rgba(8,31,92,.16)' } }, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false } },
      yAxis: { type: 'category', data: data.heat.map(d => d[0]), inverse: true, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#334EAC', fontFamily: 'Inter', fontSize: 17, fontWeight: 600 } },
      series: [{ type: 'bar', barWidth: 16, data: data.heat.map(([name, value]) => ({ name, value, itemStyle: { color: value > 20 ? '#081F5C' : value > 0 ? '#334EAC' : '#BAD6EB', borderRadius: value > 0 ? [0, 9, 9, 0] : [9, 0, 0, 9] } })),
        label: { show: true, fontFamily: 'Inter', fontSize: 17, fontWeight: 700, position: 'right', formatter: p => (p.value > 0 ? '+' : '') + p.value, color: '#081F5C' },
        markLine: { symbol: 'none', silent: true, label: { show: false }, lineStyle: { color: '#7096D1', width: 1.5 }, data: [{ xAxis: 0 }] } }] });
    // ECharts instance/style counters are process-global. Normalize emitted names only;
    // retain the SVG geometry, original delays, easing and generated keyframes.
    const ids = new Map();
    const svg = chart.renderToSVGString().replace(/zr\d+(?:-cls-\d+|-ani-\d+)?/g, id => {
      if (!ids.has(id)) ids.set(id, 'imapf3-' + ids.size);
      return ids.get(id);
    });
    const zero = Number(svg.match(/<path d="M([\d.]+) 12L[\d.]+ 428" fill="none" pointer-events="visible" stroke="#7096D1"/)?.[1]);
    if (!Number.isFinite(zero)) throw new Error('SSR zero line missing');
    const animated = svg.replace(/(<path [^>]*ecmeta_data_index="(\d+)"[^>]*)(><\/path>)/g, (all, attrs, index, close) => attrs.includes('ecmeta_silent') ? all : attrs + ` style="transform-origin:${zero}px 0;animation:imapf3-grow 900ms cubic-bezier(.165,.84,.44,1) ${Number(index) * 80}ms both"` + close).replace('</svg>', '<style>@keyframes imapf3-grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}</style></svg>');
    return animated.replace(/<svg /, '<svg role="img" aria-label="產業群 20 日超額報酬" ');
  } finally { chart.dispose(); }
}
