// Adapt the existing chart geometry/data helper; never send pending/carry to it.
import { chartData, chartTitles } from '../../industry-map/render/page-v3-chart-data.mjs';
import { validatePublication } from '../rotation/publication-contracts.mjs';

export function rotationChartData(packet) {
  validatePublication('packet', packet);
  const rows = packet.directions.filter(r => r.availability === 'active')
    .sort((a, b) => a.rank - b.rank || a.directionId - b.directionId)
    .map(r => ({ ...r, seat: r.details.seat }));
  if (!rows.length) return null; // The legacy helper requires a first row.
  const data = chartData(rows, { heat: { rows: [] } });
  const titles = chartTitles(rows, data);
  // Old titles have a fixed twenty-direction label; this view has a variable base.
  titles.E1 = `${rows.length} 個有效方向的六項分數`;
  titles.G2 = `${rows.length} 個有效方向的研究席位`;
  return { data, titles, directionIds: rows.map(r => r.directionId), rows };
}
