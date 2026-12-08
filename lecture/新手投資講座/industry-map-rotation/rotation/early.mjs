// Official early prices are display-only; never construct a selection or state.
import { parseOfficialCloses } from '../../industry-map/pipeline/market-ingest.mjs';
import { readRef, sha256 } from './contracts.mjs';
import { need, isTimestamp } from './state.mjs';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function earlyDisplay({ root, date, cutoffAt, sources }) {
  need(Array.isArray(sources) && sources.length === 2 && new Set(sources.map(s => s.market)).size === 2,
    'ROTATION_EARLY_SOURCE', 'both official markets required');
  const rows = sources.flatMap(s => {
    need(['TWSE', 'TPEx'].includes(s.market) && isTimestamp(s.fetchedAt)
      && s.fetchedAt.slice(0, 10) === date && Date.parse(s.fetchedAt) <= Date.parse(cutoffAt),
    'ROTATION_EARLY_SOURCE', 'same-day available official raw required');
    const bytes = readRef(s.rawRef, { root });
    return [...parseOfficialCloses(JSON.parse(bytes), s.market, date)].map(([code, close]) => ({ code, close, market: s.market }));
  });
  const html = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TEST/SYNTHETIC 官方早版</title><body><h1>TEST/SYNTHETIC 官方早版</h1><p>${esc(date)}，只展示官方收盤，不計勝日、不採用換手。</p><table><thead><tr><th>市場</th><th>代號</th><th>收盤</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.market)}</td><td>${esc(r.code)}</td><td>${esc(r.close)}</td></tr>`).join('')}</tbody></table></body></html>\n`;
  return { schema: 'imap.rotation-early-display/TEST-v1', provenance: 'TEST/SYNTHETIC', date, cutoffAt,
    sources, rows, html, pageSha256: sha256(html), stateAdvanced: false };
}
