import { scoreDirections as scoreFrozen } from '../../../../frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';
import { catalystLabel } from '../lib/rubric-contract.mjs';

// Keep the frozen factor, catalyst, gap and deduction rules. The adapter supplies
// the exact RUBRIC_V2 result; never classify negative boundaries with binary64.
export function scoreDirections(input, { catalystQuarter = '2026Q4' } = {}) {
  const eventGap = `缺${catalystLabel(catalystQuarter)}事件`;
  const directions = Array.isArray(input) ? input : input?.directions;
  const results = scoreFrozen(directions).map(row => {
    const value = row.valuation.exactValuation;
    if (!value || !Number.isInteger(value.valuationScore) || value.valuationScore < -20 || value.valuationScore > 20
        || !Array.isArray(value.majorGaps)) throw new TypeError('v2 requires exact valuation result');
    const valuation = value.valuationScore;
    if (valuation !== 0 && !row.valuation.sources?.length) throw new Error(`${row.id}.valuation nonzero score requires sources`);
    const total = row.total - row.breakdown.valuation + valuation;
    const deductions = row.deductions.filter(item => item.key !== 'valuation').map(item => item.key === 'catalyst.event' ? { ...item, reason: eventGap } : item);
    const firstCatalyst = deductions.findIndex(item => item.key.startsWith('catalyst.'));
    if (valuation < 20) deductions.splice(firstCatalyst < 0 ? deductions.length : firstCatalyst, 0, {
      key: 'valuation', points: 20 - valuation,
      reason: value.majorGaps.includes('缺同窗估值') ? '缺同窗估值'
        : value.majorGaps.includes('基準估值低於現價') ? '基準估值已低於現價'
          : value.majorGaps.includes('估值空間不足10%') ? '基準空間不足10%' : '基準空間級距／研究倍數扣分',
    });
    const majorGaps = [
      ...value.majorGaps.filter(gap => gap === '缺同窗估值'),
      ...(row.catalyst.event !== true ? [eventGap] : []),
      ...value.majorGaps.filter(gap => gap !== '缺同窗估值'),
    ];
    return { ...row, score: total, total, breakdown: { ...row.breakdown, valuation }, deductions, majorGaps };
  }).sort((a, b) => b.total - a.total || Number(a.id) - Number(b.id));
  let rank = 0;
  return results.map((row, index) => {
    if (index === 0 || row.total !== results[index - 1].total) rank = index + 1;
    return { ...row, rank };
  });
}
