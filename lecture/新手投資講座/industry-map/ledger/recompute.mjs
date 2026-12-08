// Independent oracle: no producer, score engine, adapter or computeValuation imports.
import { canonicalJson, dateValue } from '../lib/core-data.mjs';

const abs = n => n < 0n ? -n : n;
function fraction(n, d = 1n) {
  if (!d) throw new Error('missing_metric');
  if (d < 0n) { n = -n; d = -d; }
  let a = abs(n), b = d;
  while (b) [a, b] = [b, a % b];
  return { n: n / a, d: d / a };
}
function decimal(text) {
  if (!/^-?\d+(?:\.\d+)?$/.test(String(text))) throw new Error('missing_metric');
  const [whole, digits = ''] = String(text).split('.');
  return fraction(BigInt(whole + digits), 10n ** BigInt(digits.length));
}
const multiply = (a, b) => fraction(a.n * b.n, a.d * b.d);
const divide = (a, b) => fraction(a.n * b.d, a.d * b.n);
const cmp = (a, b) => a.n * b.d - b.n * a.d;
const int = n => ({ n: BigInt(n), d: 1n });
function presented(r) {
  if (r === null) return null;
  const rounded = (abs(r.n) * 100n * 2n + r.d) / (r.d * 2n);
  return { exact: `${r.n}/${r.d}`, display: `${r.n < 0n && rounded ? '-' : ''}${rounded / 100n}.${String(rounded % 100n).padStart(2, '0')}` };
}
export function valuationInput(row, rubric) { return { valuation: row.valuation, rubricVersion: rubric.version }; }
export function recomputeF(input) {
  const { judgment, rubric, market } = input;
  const v2 = rubric.version === '2026-10-09-negval';
  if (!v2 && rubric.version !== '2026-09-27-legacy929') throw new Error('unsupported_rule');
  if (canonicalJson(rubric.factorWeights) !== canonicalJson({ 轉: 20, 缺: 16, 漲: 14, 財: 10 })
      || canonicalJson(rubric.valuationBands) !== canonicalJson([[10, 8], [20, 12], [30, 16], [40, 20]])
      || rubric.researchDeduction !== 4) throw new Error('unsupported_rule');
  const prices = new Map(market.stocks.map(row => [row.code, decimal(row.close)]));
  const rows = judgment.directions.map(row => {
    const v = row.valuation, close = prices.get(row.representative.code);
    if (!close || close.n <= 0n) throw new Error('missing_metric');
    let fair = null;
    if (['pe', 'conditional'].includes(v.method)) fair = multiply(decimal(v.eps.value), decimal(v.multiple.value));
    else if (v.method === 'pb') fair = multiply(decimal(v.bvps.value), v.pb.mode === 'fixed' ? decimal(v.pb.value) : divide(prices.get(v.pb.peer.code), decimal(v.pb.peerBvps.value)));
    else if (v.method !== 'none') throw new Error('missing_metric');
    const upside = fair === null ? null : fraction((fair.n * close.d - close.n * fair.d) * 100n, fair.d * close.n);
    const scorable = v.comparable && fair !== null;
    const score = points => v.quality === 'research' ? Math.max(0, points - 4) : points;
    let bandPct = null, valuationScore = 0;
    if (scorable) {
      for (const [band, points] of rubric.valuationBands) if (cmp(upside, int(band)) >= 0n) { bandPct = band; valuationScore = score(points); }
      if (v2 && bandPct === null) for (const [band, points] of [[-10, -8], [-20, -12], [-30, -16], [-40, -20]]) if (cmp(upside, int(band)) < 0n) { bandPct = band; valuationScore = points; }
    }
    const thresholds = [];
    if (scorable && fair.n > 0n) {
      let previous = 0;
      if (v2) for (const [band, points] of [[-10, -8], [-20, -12], [-30, -16], [-40, -20]]) {
        thresholds.unshift({ bandPct: band, price: presented(divide(fair, fraction(BigInt(100 + band), 100n))), scoreAtOrBelow: previous, scoreAbove: points }); previous = points;
      }
      previous = 0;
      for (const [band, points] of rubric.valuationBands) {
        thresholds.push({ bandPct: band, price: presented(divide(fair, fraction(BigInt(100 + band), 100n))), scoreAtOrBelow: score(points), scoreAbove: previous }); previous = score(points);
      }
    }
    const breakdown = Object.fromEntries(Object.entries(rubric.factorWeights).map(([key, weight]) => [key, row.factors[key].level * weight]));
    breakdown.valuation = valuationScore;
    breakdown.catalyst = (row.catalyst.event ? 8 : 0) + (row.catalyst.dated ? 6 : 0) + (row.catalyst.profitLink ? 6 : 0);
    return { directionId: row.id, code: row.representative.code, close, total: Object.values(breakdown).reduce((a, b) => a + b, 0), breakdown,
      valuation: { fairValue: presented(fair), upsidePct: presented(upside), bandPct, valuationScore, thresholds }, rankingSensitivity: [] };
  });
  for (const row of rows) {
    row.rank = rows.filter(other => other.total > row.total).length + 1;
    const lower = rows.filter(other => other.total < row.total).sort((a, b) => b.total - a.total || a.directionId - b.directionId)[0];
    if (!lower) continue;
    const v = row.valuation;
    const threshold = v2 ? v.thresholds.find(t => t.scoreAtOrBelow === v.valuationScore && cmp(decimalFraction(t.price.exact), row.close) >= 0n) : v.thresholds.find(t => t.bandPct === v.bandPct);
    const candidates = [];
    if (threshold) candidates.push({ d: threshold.scoreAtOrBelow - threshold.scoreAbove, trigger: `股價嚴格高於 ${threshold.price.display} 元（精確門檻 ${threshold.price.exact}）`, hypothetical: false });
    if (judgment.directions.find(d => d.id === row.directionId).valuation.quality === 'anchored' && v.valuationScore > 0) candidates.push({ d: 4, trigger: '若倍數性質由 anchored 改列 research', hypothetical: true });
    for (const c of candidates) if (row.total - c.d <= lower.total) row.rankingSensitivity.push({ versusCode: lower.code, trigger: c.trigger, hypothetical: c.hypothetical, before: row.total, after: row.total - c.d, versusTotal: lower.total, result: row.total - c.d === lower.total ? 'tie' : 'behind' });
  }
  return rows;
}
const decimalFraction = text => { const [n, d] = text.split('/').map(BigInt); return { n, d }; };
export function fComparable(row) {
  const { fairValue, upsidePct, bandPct, valuationScore, thresholds } = row.valuation;
  return { valuation: { fairValue, upsidePct, bandPct, valuationScore, thresholds }, scores: row.scores ?? { total: row.total, rank: row.rank, breakdown: row.breakdown }, rankingSensitivity: row.rankingSensitivity };
}
export function recomputeG(row, assembled, filings, evaluationDate, path, validUntil) {
  dateValue(evaluationDate); dateValue(validUntil);
  if (path === 'valuation.eps') {
    const period = filings.stocks.find(item => item.code === row.representative.code)?.periodEnd;
    if (!period || !row.valuation.eps?.periodEnd) throw new Error('ambiguous_period');
    dateValue(period); dateValue(row.valuation.eps.periodEnd);
    return { expected: String(period > row.valuation.eps.periodEnd), actual: String(assembled.expiry.epsWindowStale) };
  }
  return { expected: String(evaluationDate > validUntil), actual: String(assembled.expiry.expired.includes(path)) };
}
