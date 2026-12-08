import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const workspace = '/mnt/data/worktrees/jcv-courses-gdata05';
const W = '/home/chenkuichen/.local/share/jcv-imap-gdata05-20261024';
const base = workspace + '/lecture/新手投資講座/industry-map/';
const { sha256, canonicalJson, weekdayLabel } = await import(pathToFileURL(base + 'lib/core-data.mjs'));
const { criticalCodes } = await import(pathToFileURL(base + 'pipeline/critical-codes.mjs'));
const fixed = await import(pathToFileURL(base + 'pipeline/market-ingest.mjs'));
const indices = JSON.parse(await readFile(W + '/attempt-indices.json'));
const responses = new Map();
for (const index of indices.sort((a,b) => a.fetchedAt.localeCompare(b.fetchedAt))) {
 const bytes = gunzipSync(await readFile(W + '/saved/raw/' + index.sha256 + '.json.gz'));
 if (sha256(bytes) !== index.sha256 || bytes.length !== index.bytes) throw new Error('RAW_HASH_MISMATCH');
 responses.set(index.url, bytes);
}
const saved = JSON.parse(await readFile(W + '/saved/calculations/20261022-1510-9c72fb63/inputs.json'));
const calendar = JSON.parse(await readFile(base + 'research/calendar/2026.json'));
const root = await mkdtemp(join(tmpdir(), 'imap-gdata05-replay-'));
const originalPath = base + 'pipeline/.r028-gdata05-original.mjs';
const original = execFileSync('git', ['show', '63cf35c:lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs'], {cwd:workspace});
await writeFile(originalPath, original);
const opts = { tradeDate:'2026-10-22', calendar, representativeCodes:saved.judgment.directions.map(r=>r.representative.code),
 criticalCodes:criticalCodes(saved.judgment), baseline:saved.fullMarket, token:'offline-replay-placeholder', root,
 fetchImpl:async url=> { if (!responses.has(String(url))) throw new Error('UNRECORDED_URL'); return new Response(responses.get(String(url))); } };
try {
 const old = await import(pathToFileURL(originalPath));
 let negative;
 try { await old.ingestMarket(opts); throw new Error('UNEXPECTED_ORIGINAL_PASS'); } catch(e) { if(e.code!=='G-DATA-05') throw e; negative={reasonCode:e.code,message:e.message}; }
 const { snapshot } = await fixed.ingestMarket(opts);
 const repeated = await fixed.ingestMarket({...opts,baseline:JSON.parse(canonicalJson(snapshot))});
 const repeatedFullValidation = fixed.validateMarket(repeated.snapshot,{...opts,expectedTradeDate:opts.tradeDate,baseline:snapshot}).status;
 const outliers = snapshot.stocks.filter(s=>Math.abs(s.dailyChangePct)>10).map(s=>({code:s.code,market:s.market,dateLabel:s.dateLabel,dailyChangePct:s.dailyChangePct,close:s.close,
 events:snapshot.events.filter(e=>e.code===s.code).map(e=>({kind:e.kind,dateLabel:weekdayLabel(e.date),url:e.url,rawSha256:e.rawSha256,record:e.record}))}));
 const negatives=[];
 for (const mutation of ['remove-event','ordinary-stock-corrupt','invalid-daily-return']) {
  const copy=structuredClone(snapshot);
  if(mutation==='remove-event') copy.events=copy.events.filter(e=>e.kind!=='price-exception');
  if(mutation==='ordinary-stock-corrupt') copy.stocks.find(s=>s.code==='2330').dailyChangePct=11;
  if(mutation==='invalid-daily-return') copy.stocks.find(s=>s.code==='2249').dailyChangePct=NaN;
  try { fixed.validateMarket(copy,{...opts,expectedTradeDate:opts.tradeDate}); throw new Error('UNEXPECTED_NEGATIVE_PASS'); } catch(e) { if(e.code!=='G-DATA-05') throw e; negatives.push({mutation,reasonCode:e.code}); }
 }
 const report={tradeDateLabel:weekdayLabel(opts.tradeDate),baselineDateLabel:weekdayLabel(saved.fullMarket.tradeDate),original:negative,fixed:{status:'PASS',gates:fixed.validateMarket(snapshot,{...opts,expectedTradeDate:opts.tradeDate}).gates,repeatedFullValidation,standaloneSnapshotValidation:fixed.validateMarket(JSON.parse(canonicalJson(snapshot)),{...opts,expectedTradeDate:opts.tradeDate,baseline:null}).status,stocks:snapshot.stocks.length,market8908:snapshot.stocks.find(s=>s.code==='8908').market,outliers},negativeControls:negatives,networkCalls:0,finmindResearchCalls:0,scope:'offline ingestMarket and validateMarket only; not full publication'};
 await writeFile(W+'/replay-result.json',JSON.stringify(report,null,2)+'\n');
 await writeFile(W+'/replayed-market.json',canonicalJson(snapshot));
 console.log(JSON.stringify(report,null,2));
} finally { await rm(originalPath); await rm(root,{recursive:true,force:true}); }
