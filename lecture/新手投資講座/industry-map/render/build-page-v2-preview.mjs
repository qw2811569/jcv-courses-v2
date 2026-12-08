#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { canonicalJson, sha256, requireGate } from '../lib/core-data.mjs';
import { renderPageV2 } from './page-v2.mjs';
import { marketSummary } from './market-summary.mjs';
import { scanPageV2Bytes } from './output-gates-v2.mjs';
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const mainRoot = repo;
export async function reviewedCharts(root = mainRoot) {
  const reviewPath = join(root, 'docs/specs/imap/reviews/2026-10-09-pi-d3-claude-review.md');
  let review;
  try { review = await readFile(reviewPath, 'utf8'); }
  catch (e) { requireGate(false, 'G-PROV-01', 'Claude chart review unavailable'); }
  // Only an explicit verdict is accepted; mentions of test PASS are insufficient.
  requireGate(/^(?:-\s*)?(?:整體)?(?:結論|Verdict|判定|結果)\s*[:：]?\s*PASS\b/im.test(review.replace(/[*#`]/g, '').trim()), 'G-PROV-01', 'Claude chart verdict is not PASS');
  const files = {};
  for (const name of ['charts.mjs', 'charts.test.mjs']) {
    const adopted = review.split('## 採用的檔案（主工作樹已套用）')[1]?.split('## 驗證')[0];
    requireGate(adopted, 'G-PROV-01', 'review lacks adopted chart section');
    const candidates = adopted.split('\n').filter(line => line.includes(name)).map(line => line.match(/\b[a-f0-9]{64}\b/)?.[0]).filter(Boolean);
    requireGate(new Set(candidates).size === 1, 'G-PROV-01', 'review lacks unique chart sha256');
    const source = await readFile(join(root, 'lecture/新手投資講座/industry-map/render', name));
    requireGate(sha256(source) === candidates[0], 'G-PROV-01', 'reviewed chart hash mismatch'); files[name] = source;
  }
  for (const [name, bytes] of Object.entries(files)) requireGate(sha256(await readFile(new URL(name, import.meta.url))) === sha256(bytes), 'G-PROV-01', 'local reviewed chart hash mismatch');
  const chartRenderers = await import(new URL('charts.mjs', import.meta.url));
  for (const name of ['thresholdLine', 'scoreValueScatter', 'topTickRows', 'scoreWaterfall', 'industryDotHeat']) requireGate(typeof chartRenderers[name] === 'function', 'G-PROV-01', 'chart export missing');
  return { mode: 'pi-d3', chartRenderers, reviewSha256: sha256(review), files: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, sha256(bytes)])) };
}
export async function buildPageV2Preview({ readbackPath, marketInputPath, out, chartsRoot = mainRoot }) {
  const readbackBytes = await readFile(readbackPath); const readback = JSON.parse(readbackBytes);
  const packet = readback.packet; const packetBytes = canonicalJson(packet);
  requireGate(sha256(packetBytes) === readback.packetSha256, 'G-PROV-01', 'native packet receipt mismatch');
  const inputBytes = await readFile(marketInputPath); const { market } = JSON.parse(inputBytes);
  requireGate(packet.marketTradeDate === market.tradeDate && market.stocks.every(r => r.date === market.tradeDate), 'G-REND-01', 'market year/session mismatch');
  for (const direction of packet.directions) requireGate(market.stocks.find(s => s.code === direction.representative.code)?.close === direction.close.value, 'G-REND-01', 'native/local close mismatch');
  const rubricBytes = await readFile(new URL('../research/rubric/' + packet.rubric.version + '.json', import.meta.url));
  requireGate(sha256(rubricBytes) === packet.rubric.sha256, 'G-PROV-01', 'rubric byte hash mismatch');
  const stocks = market.stocks.map(row => Object.fromEntries(['code', 'name', 'market', 'industryCode', 'industry', 'date', 'dateLabel', 'close', 'dailyChangePct', 'dailyChangeReasons', 'windows'].map(key => [key, key === 'dailyChangeReasons' ? row[key] ?? [] : row[key]])));
  const stockBytes = canonicalJson({ tradeDate: market.tradeDate, stocks });
  requireGate(sha256(stockBytes) === readback.releaseManifest.files['data/stocks.json'].sha256, 'G-PROV-01', 'native/local full stock payload mismatch');
  const charts = await reviewedCharts(chartsRoot); const summary = marketSummary(market);
  const options = { rubric: JSON.parse(rubricBytes), rubricBytes, marketSummary: summary, ...(charts.chartRenderers ? { chartRenderers: charts.chartRenderers } : {}) };
  const html = renderPageV2(packet, options);
  requireGate(html === renderPageV2(packet, options), 'G-PROV-01', 'nondeterministic render');
  const files = { 'index.html': html, 'packet.json': packetBytes, 'data/stocks.json': stockBytes, 'status.json': canonicalJson(readback.siteStatus) };
  for (const name of ['InterVariable.woff2', 'OFL.txt']) files['assets/fonts/' + name] = await readFile(new URL('assets/fonts/' + name, import.meta.url));
  files['release.json'] = canonicalJson({ schema: 'imap.page-v2-preview/v1', releaseId: packet.releaseId, marketTradeDate: packet.marketTradeDate, rubric: packet.rubric, judgment: packet.judgment, coverage: packet.coverage, files: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, { sha256: sha256(bytes), bytes: Buffer.byteLength(bytes) }])) });
  const gates = scanPageV2Bytes(files, { canaries: ['IMAP_PAGE_V2_PRIVATE_CANARY'], privateNames: ['課堂主稿.json'] });
  const root = resolve(out); await mkdir(root, { recursive: true });
  for (const [name, bytes] of Object.entries(files)) { const target = join(root, name); await mkdir(dirname(target), { recursive: true }); await writeFile(target, bytes); }
  const receipt = { status: 'PASS_STATIC_LOCAL_PREVIEW', nativeReadback: { path: resolve(readbackPath), sha256: sha256(readbackBytes), packetSha256: readback.packetSha256 }, marketInput: { path: resolve(marketInputPath), sha256: sha256(inputBytes), publicStockSha256: sha256(stockBytes), matchesNativeRelease: true }, rubricSha256: sha256(rubricBytes), releaseId: packet.releaseId, marketTradeDateLabel: packet.marketTradeDateLabel, charts: Object.fromEntries(Object.entries(charts).filter(([key]) => key !== 'chartRenderers')), chartData: summary, deterministic: true, staticGates: gates, servedFiles: Object.keys(files), htmlBytes: Buffer.byteLength(html), fontSource: 'https://github.com/rsms/inter/tree/v4.1/docs/font-files', fontLicense: 'SIL OFL 1.1', publicManifestSha256: sha256(files['release.json']) };
  await writeFile(join(root, 'input-receipt.json'), canonicalJson(receipt));
  return receipt;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2); const value = flag => args[args.indexOf(flag) + 1];
  const receipt = await buildPageV2Preview({ readbackPath: args.includes('--readback') ? value('--readback') : join(repo, 'migration/industry-map/rubric-v2-native-readback-final.json'), marketInputPath: args.includes('--market-input') ? value('--market-input') : '/home/chenkuichen/.local/share/jcv-imap/calculations/20261008-0000-989c3048/inputs.json', out: args.includes('--out') ? value('--out') : join(repo, 'migration/industry-map/page-v2-preview') });
  console.log(canonicalJson({ status: receipt.status, charts: receipt.charts, htmlBytes: receipt.htmlBytes, gates: receipt.staticGates, releaseId: receipt.releaseId }));
}
