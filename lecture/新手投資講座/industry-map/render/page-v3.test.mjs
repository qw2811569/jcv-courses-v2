import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { writeRunStatus, readStatus } from '../pipeline/publish.mjs';
import { watchdog } from '../pipeline/watchdog.mjs';
import { renderPageV3 } from './page-v3.mjs';
import { chartData, chartTitles, divergingSvg } from './page-v3-chart-data.mjs';
import { marketSummary } from './market-summary.mjs';
import { canonicalJson } from '../lib/core-data.mjs';
import { PAGE_V2_FILES, scanPageV2Bytes } from './output-gates-v2.mjs';
import { verifyPageV3Files } from './verify-page-v3-preview.mjs';
const root = new URL('../../../../', import.meta.url);
const original = Object.fromEntries(PAGE_V2_FILES.map(name => [name, readFileSync(new URL('migration/industry-map/v2-release/full/' + name, root))]));
const packet = JSON.parse(original['packet.json']);
const rubricBytes = readFileSync(new URL('../research/rubric/2026-10-09-negval.json', import.meta.url));
// Frozen candidate data is accepted 2026-10-08 release material, no external fetch.
const data = JSON.parse(readFileSync(new URL('migration/industry-map/chart-candidates/data-contract.json', root)));
const summary = { tradeDate: packet.marketTradeDate, population: 20, valid: 20, heat: { windows: [5, 20, 60], rows: data.heat.map(r => ({ name: r.name, cells: r.cells })) }, heatNote: 'fixture from accepted candidate data' };
const options = { rubric: JSON.parse(rubricBytes), rubricBytes, marketSummary: summary };
const sorted = p => [...p.directions].sort((a, b) => a.scores.rank - b.scores.rank || a.directionId - b.directionId);
function fixture(kind) {
  const p = structuredClone(packet); const o = { ...options, marketSummary: structuredClone(summary) };
  if (kind === 'zero-priority') p.directions.forEach(r => { r.seat = 'none'; });
  if (kind === 'all-negative') p.directions.forEach(r => { if(r.valuation.method === 'none') r.valuation=structuredClone(packet.directions[0].valuation); r.valuation.upsidePct = { exact: '-1/2', display: '-50.00' }; r.scores.breakdown.valuation = -20; r.valuation.valuationScore = -20; r.scores.total = Object.values(r.scores.breakdown).reduce((a, b) => a + b, 0); r.seat = 'none'; });
  if (kind === 'null-value') p.directions[0].valuation = structuredClone(p.directions.find(r => r.valuation.method === 'none').valuation);
  if (kind === 'tie') { p.directions[1].scores.total = p.directions[0].scores.total; p.directions[1].scores.rank = 1; }
  if (kind === 'early') { o.scope = 'critical-early'; o.marketSummary.tradeDate = '2026-10-07'; o.fullMarketTradeDate = '2026-10-07'; }
  return { p, o };
}
function filesFor(p, o) { const stocks=JSON.parse(original['data/stocks.json']);stocks.tradeDate=o.marketSummary.tradeDate;stocks.stocks.forEach(r=>{r.date=stocks.tradeDate;});return { ...original, 'data/stocks.json':canonicalJson(stocks), 'packet.json': canonicalJson(p), 'index.html': renderPageV3(p, o), 'status.json': canonicalJson({ activeReleaseId: p.releaseId, status: 'normal', reasonCode: 'OK', nextExpectedAt: '2099-01-01T00:00:00Z' }) }; }
test('v3 keeps all data/details, selected template mapping and deterministic SSR after intervening renders', () => {
  const a = renderPageV3(packet, options); renderPageV3(fixture('all-negative').p, options); const b = renderPageV3(packet, options);
  assert.equal(a, b); assert.ok(Buffer.byteLength(a) <= 400000);
  for (const id of ['B1', 'C1', 'D1', 'E1', 'F3', 'G2']) assert.match(a, new RegExp('id="' + id + '-chart"'));
  assert.equal((a.match(/threshold-narrow"/g) ?? []).length, 1); assert.ok(!a.includes('threshold-wide"'));
  assert.ok(!/lieflat|候選 B1|躺在廢墟|Plumb Scatter/i.test(a));
  for (const r of packet.directions) assert.ok(a.includes('id="detail-' + r.directionId + '"'));
  assert.ok(a.includes('估值 -12'));
  assert.ok(a.includes('["估值",-20,20]')); assert.ok(a.includes('imapf3-grow'));
  assert.ok(scanPageV2Bytes(filesFor(packet, options)).includes('G-REND-03'));
});
test('data-dependent conclusions fall back at real condition boundaries', () => {
  const rows = sorted(packet); const d = chartData(rows, summary); const titles = chartTitles(rows, d);
  assert.equal(titles.B1, '1 個方向通過優先研究門檻'); assert.match(titles.C1, /54 分領先/);
  assert.equal(titles.D1, '緯創的 54 分來自 4 個得分項目');
  assert.equal(titles.E1, '8 個方向被估值扣分');
  assert.match(renderPageV3(packet, options), /價格顯示到小數兩位，計分用完整數字。/);
  const tie = fixture('tie').p; assert.equal(chartTitles(sorted(tie), chartData(sorted(tie), summary)).C1, '前 8 名分數接近');
  const none = fixture('zero-priority').p; assert.equal(chartTitles(sorted(none), chartData(sorted(none), summary)).B1, '總分與估值空間的分布');
  const minus = fixture('all-negative').p; assert.match(chartTitles(sorted(minus), chartData(sorted(minus), summary)).D1, /含估值扣分/);
  assert.equal(chartTitles(rows, { ...d, heat: [['單一群', 1]] }).F3, '近 20 日各產業相對大盤的表現');
  const nullRows = sorted(fixture('null-value').p); assert.equal(chartData(nullRows, summary).scatter.length, 18);
});
test('SSR preserves 12 signed bars, rounded paths and source animation timing without runtime engine loading', () => {
  const d = chartData(sorted(packet), summary); const a = divergingSvg(d), b = divergingSvg(d);
  assert.equal(a, b); assert.equal((a.match(/animation:imapf3-grow/g) ?? []).length, 12);
  assert.match(a, /900ms/); assert.match(a, /880ms/); assert.match(a, /ecmeta_data_index="11"/); assert.match(a, /A8 8/);
  assert.match(divergingSvg({ heat: [] }), /本版沒有可用產業群資料/);
});
for (const kind of ['zero-priority', 'all-negative', 'null-value', 'tie', 'early']) test('v3 browser boundary: ' + kind, async t => {
  const receiptDir = await mkdtemp(join(tmpdir(), 'imap-v3-boundary-'));
  t.after(() => rm(receiptDir, { recursive: true, force: true }));
  const { p, o } = fixture(kind); const files = filesFor(p, o);
  if (kind === 'early') assert.match(files['index.html'], /全市場資料截至 2026-10-07\(Wed\)/);
  const receipt = await verifyPageV3Files(files); assert.equal(receipt.jsErrors.length, 0); assert.equal(receipt.externalRequests.length, 0);
  await writeFile(join(receiptDir, 'boundary-'+kind+'-receipt.json'), canonicalJson({ fixture:kind, synthetic:true, ...receipt }));
});
test('v3.2 safe script serialization and verified date; Chinese copy and collapsed technical notes',async()=>{
 const p=structuredClone(packet);p.marketTradeDateLabel='</script><img src=x onerror="window.__canary=1">';p.directions[0].representative.name='</script><script>window.__canary=1</script>';
 assert.throws(()=>renderPageV3(p,options),/packet schema invalid/);p.marketTradeDateLabel=packet.marketTradeDateLabel;
 const html=renderPageV3(p,options);assert.ok(!html.includes('const DATE_LABEL="</script>'));assert.match(html,/const DATE_LABEL="2026-10-08\(Thu\)"/);assert.ok(!html.includes('const DATA={"count":20,"scatter":[["</script>'));
 assert.ok(html.includes('\\u003c/script>'));assert.match(html,/本益比 · 近四季 · 外部定價/);assert.match(html,/技術附註/);assert.ok(!html.includes('通過門檻</span>'));
 for(const id of ['A3','B1','C1','D1','E1','F3','G2'])assert.ok(html.includes('id="'+id+'-text"'));
});
test('status failure copy uses textContent and never embeds runtime detail in HTML',()=>{
 const html=renderPageV3(packet,options);const client=readFileSync(new URL('./page-v3-client.js',import.meta.url),'utf8');
 assert.ok(!html.includes('hunter2'));assert.match(client,/lastFailure\?\.message/);assert.match(client,/statusElement\.textContent/);assert.ok(!/statusElement\.innerHTML/.test(client));
});
test('current stop reason replaces historical failure after success and watchdog expiry',async t=>{
 const root=await mkdtemp(join(tmpdir(),'imap-v3-status-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const client=readFileSync(new URL('./page-v3-client.js',import.meta.url),'utf8');
 const refresh=client.slice(0,client.indexOf('refreshStatus(); setInterval'))+'refreshStatus();';
 async function displayed(state){
  const element={textContent:'',className:'',classList:{add(){}}};
  await runInNewContext(refresh,{document:{getElementById:()=>element},location:{pathname:'/current/'},CONFIG:{releaseId:state.activeReleaseId},fetch:async()=>({ok:true,json:async()=>state})});
  return element.textContent;
 }
 await writeRunStatus(root,{status:'stopped',reasonCode:'G-DATA-02',nextExpectedAt:'2099-01-01T00:00:00Z'});
 assert.equal(await displayed(await readStatus(root)),'停更：來源尚未提供當日完整資料');
 await writeRunStatus(root,{status:'normal',reasonCode:'OK',success:true,nextExpectedAt:'2099-01-01T00:00:00Z'});
 const normal=await readStatus(root);assert.equal(normal.lastFailure.reasonCode,'G-DATA-02');
 assert.equal(await displayed(normal),'正常：狀態已讀回');
 // rollback.mjs preserves lastFailure while replacing the current reason.
 const rolledBack={...normal,status:'stopped',reasonCode:'IMAP_ROLLED_BACK'};
 assert.equal(await displayed(rolledBack),'停更：更新未完成');
 assert.equal(await displayed({...normal,status:'stopped',reasonCode:'G-CAL-01'}),'停更：更新未完成');
 assert.equal(await displayed({...normal,status:'stale',reasonCode:'G-DATA-02'}),'停更：更新未完成');
 const stale=await watchdog({root,now:new Date('2100-01-01T00:00:00Z')});
 assert.equal(stale.reasonCode,'IMAP_DEADLINE_MISSED');
 assert.equal(await displayed(stale),'停更：超過預期更新期限');
});

test('v3.2 A3 renderer failure is isolated and keeps its text alternative',()=>{
 const html=renderPageV3(packet,{...options,chartRenderers:{thresholdLine(){throw Error('injected A3')}}});
 assert.match(html,/圖表無法顯示，數字請見本圖文字表/);assert.ok(html.includes('id="A3-text"'));
 for(const id of ['B1','C1','D1','E1','F3','G2'])assert.ok(html.includes('id="'+id+'-chart"'));
});


test('v3.2 finalized public copy, single footer source and old legend retirement',()=>{
 const html=renderPageV3(packet,options);
 const expected=[
  '實心大點＝收盤價；虛線＝合理價；方框＝股價越過該價格後的估值分（空心＝負分）。',
  '由高到低等距排列，列距不代表價差；價格顯示到小數兩位，計分用完整數字。',
  '點選線或用下拉選單，看單一方向的六項分數。',
  '三關都過的方向數（共 20 個方向）',
  '總分 40 分以上、但還沒過三關',
  '股價變動讓估值分數跳級的方向數',
  '合理價低於目前股價的方向數',
  '今天有收盤價的股票數／全部股票數',
  '研究證據過期或財報期間待更新的方向數'
 ];
 for(const text of expected)assert.ok(html.includes(text),text);
 assert.equal((html.match(/class="page-source"/g)??[]).length,1);
 assert.match(html,/<p class="page-source">資料：2026-10-08\(Thu\) 收盤；研究判斷：2026-10-09\(Fri\) 版。<\/p>/);
 assert.ok(!html.includes('通過門檻</span>'));assert.ok(!html.includes('例外或負值</span>'));
 assert.equal((html.match(/class="chart-readout"[^>]*>點選圖上的點（或柱）看數值。/g)??[]).length,3);
 const titles=chartTitles(sorted(packet),chartData(sorted(packet),summary));
 assert.equal(titles.F3,'近 20 日：上櫃電器電纜最強，上櫃塑膠工業最弱');
});
