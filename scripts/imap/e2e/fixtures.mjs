import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { renderPageV3 } from '../../../lecture/新手投資講座/industry-map/render/page-v3.mjs';
import { calculateDirections, validateScores } from '../../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
import { projectPacket, canonicalJson } from '../../../lecture/新手投資講座/industry-map/lib/packet-projector.mjs';
import { validatePacket } from '../../../lecture/新手投資講座/industry-map/lib/packet-validation.mjs';
import { marketSummary } from '../../../lecture/新手投資講座/industry-map/render/market-summary.mjs';
export const repo = new URL('../../../', import.meta.url);
const base='lecture/新手投資講座/industry-map/';
export const names = ['full','early-snapshot','zero-priority','multiple-priority','tie','signed-top','all-negative','cross-zero','all-zero','null-value','long-name','heat-0','heat-1','heat-5','heat-8','heat-11','early-previous-day','early-mismatch'];
const files = ['index.html','packet.json','release.json','status.json','data/stocks.json','assets/fonts/InterVariable.woff2','assets/fonts/OFL.txt'];
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export function dateLabel(date) {
 const d=new Date(date+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)throw Error('Invalid fixture date');
 return `${date}(${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()]})`;
}
// Test-only semantic gate. Synthetic calculation does not fabricate research approvals.
export function verifyConsistency(packet) {
 validatePacket(packet);
 const rows=[...packet.directions].sort((a,b)=>b.scores.total-a.scores.total||a.directionId-b.directionId);
 validateScores(rows.map(r=>({total:r.scores.total,breakdown:r.scores.breakdown})),true);
 rows.forEach((r,i)=>{assert.equal(r.scores.rank,rows.findIndex(x=>x.scores.total===r.scores.total)+1);assert.equal(r.scores.breakdown.valuation,r.valuation.valuationScore);if(r.valuation.method==='none')assert.equal(r.valuation.upsidePct,null);});
 return true;
}
export async function loadFixture(name) {
 if(!names.includes(name))throw Error('Unknown fixture');
 const dir=`migration/industry-map/page-v3-preview/${name==='early-snapshot'?'early':'full'}/`;
 const result=Object.fromEntries(await Promise.all(files.map(async f=>[f,await readFile(new URL(dir+f,repo))])));
 const original=JSON.parse(result['packet.json']);
 const rubricBytes=await readFile(new URL(base+'research/rubric/2026-10-09-negval.json',repo));
 const judgment=JSON.parse(await readFile(new URL(base+'research/judgment/2026-10-09-c.json',repo)));
 const cached=JSON.parse(await readFile(new URL(base+'test/fixtures/rubric-v2-20261008.json',repo)));
 const rubric=JSON.parse(rubricBytes),market=cached.market,filings=cached.filings;
 const synthetic=!['full','early-snapshot'].includes(name);
 const blank=r=>{Object.values(r.factors).forEach(f=>{f.level=0;delete f.gapStatus;});Object.assign(r.catalyst,{event:false,dated:false,profitLink:false});};
 const valuation=(r,upside)=>{r.valuation=structuredClone(judgment.directions[0].valuation);r.valuation.method='pe';delete r.valuation.scenario;r.valuation.quality='anchored';r.valuation.eps.value=String(100+upside);r.valuation.multiple.value='1';r.valuation.comparable=true;market.stocks.find(s=>s.code===r.representative.code).close='100';};
 if(name==='zero-priority')judgment.directions.forEach(r=>r.valuation.comparable=false);
 if(name==='multiple-priority'||name==='tie'){
  const a=judgment.directions[0],b=judgment.directions[1];
  b.factors=structuredClone(a.factors);b.catalyst=structuredClone(a.catalyst);valuation(a,40);valuation(b,40);
  if(name==='multiple-priority')valuation(b,30);
 }
 if(['signed-top','all-negative','cross-zero','all-zero'].includes(name))judgment.directions.forEach((r,i)=>{
  blank(r);valuation(r,name==='all-zero'?0:-50);
  if(name==='signed-top'&&i<3)valuation(r,i===0?40:i===1?10:0);
  if(name==='cross-zero') {r.factors['轉'].level=.5;r.catalyst.event=true;}
 });
 if(name==='null-value')judgment.directions[0].valuation=structuredClone(judgment.directions.find(r=>r.valuation.method==='none').valuation);
 if(name==='long-name')judgment.directions.forEach(r=>{r.representative.name='超長代表股名稱測試'+r.id+'股份有限公司';r.direction='超長研究方向名稱測試'+r.id+'／完整產業鏈條';});
 // Full valuation -> frozen factor engine -> v2 adjustment -> rank/seat/gaps/sensitivity -> public projector.
 // Full/early preserve adopted packet/diffs; synthetic never touches canonical inputs or approvals.
 let packet=original;
 if(synthetic){
  const directions=calculateDirections({judgment,rubric,market,filings,evaluationDate:'2026-10-08'});
  const assembled={schema:'imap.assembled/v1',marketTradeDate:'2026-10-08',evaluationDate:'2026-10-08',judgment:original.judgment,rubric:original.rubric,baseline:null,coverage:{directions:20,repriced:20,notRepriced:[]},directions};
  packet=projectPacket(assembled,{releaseId:original.releaseId}).packet;
 }
 verifyConsistency(packet);
 const candidate=JSON.parse(await readFile(new URL('migration/industry-map/chart-candidates/data-contract.json',repo)));
 let summary={tradeDate:packet.marketTradeDate,population:JSON.parse(result['data/stocks.json']).stocks.length,valid:JSON.parse(result['data/stocks.json']).stocks.filter(r=>r.close!==null&&r.close!==undefined&&Number(r.close)>0).length,heat:{windows:[5,20,60],rows:candidate.heat.map(r=>({name:r.name,cells:r.cells}))},heatNote:'封存資料重播；邊界情境為 synthetic，非新行情。'};
 if(name.startsWith('heat-')){
  const count=Number(name.slice(5)),stocks=structuredClone(market.stocks.slice(0,count||1));
  stocks.forEach((s,i)=>{s.market='TWSE';s.industry=String(i+1).padStart(2,'0');for(const w of [5,20,60])s.windows[w].totalReturnPct=count?count-i:null;});
  const first=stocks[0];const benchmarks=Object.fromEntries(['TWSE','TPEx'].map(m=>[m,Object.fromEntries([5,20,60].map(w=>[w,{...first.windows[w],totalReturnPct:0}]))]));
  summary=marketSummary({tradeDate:market.tradeDate,stocks,benchmarks,universe:{n:stocks.length}});
 }
 const options={rubric,rubricBytes,marketSummary:summary};
 if(name.startsWith('early-')&&name!=='early-mismatch'||name==='early-mismatch')options.scope='critical-early';
 if(name==='early-previous-day'){
  options.fullMarketTradeDate=summary.tradeDate='2026-10-07';
  const stocks=JSON.parse(result['data/stocks.json']);stocks.tradeDate=summary.tradeDate;stocks.stocks.forEach(r=>r.date=summary.tradeDate);result['data/stocks.json']=Buffer.from(JSON.stringify(stocks));
 }
 result['index.html']=Buffer.from(renderPageV3(packet,options));result['packet.json']=Buffer.from(canonicalJson(packet));
 const release=JSON.parse(result['release.json']);release.scope=options.scope??'full';release.fullMarketTradeDate=summary.tradeDate;
 for(const [f,bytes] of Object.entries(result))if(!['release.json','status.json'].includes(f))release.files[f]={bytes:bytes.length,sha256:hash(bytes)};
 result['release.json']=Buffer.from(JSON.stringify(release));
 const status=JSON.parse(result['status.json']);status.activeReleaseId=packet.releaseId;status.nextExpectedAt='2099-01-01T00:00:00Z';status.status='normal';status.reasonCode='OK';
 if(name==='early-mismatch'){status.earlyMismatch=true;status.earlyConfirmed=false;status.earlyComparison={state:'earlyMismatch'};}
 result['status.json']=Buffer.from(JSON.stringify(status));
 return {name,synthetic,files:result,packet,release,marketDate:dateLabel(packet.marketTradeDate),fullMarketDate:dateLabel(release.fullMarketTradeDate),hashes:Object.fromEntries(Object.entries(result).map(([f,b])=>[f,hash(b)]))};
}
