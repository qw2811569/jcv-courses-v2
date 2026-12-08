import {registerHooks} from 'node:module';
import {readFile,writeFile,rm,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {cases,controls} from './cases.mjs';
import {seed,clone,closeUrl,profileUrl,previousSession,docsFor,earlyDocs,earlyJudgment,replaySlots} from './fixtures.mjs';

registerHooks({resolve(specifier,context,next){
  if(specifier === 'ajv/dist/2020.js') return {url:new URL('./ajv-adapter.mjs',import.meta.url).href,shortCircuit:true};
  return next(specifier,context);
}});
globalThis.fetch = async()=>{throw Error('EXAM_NETWORK_FORBIDDEN');};
const [tree,scratch] = process.argv.slice(2);
const base = pathToFileURL(join(tree,'lecture/新手投資講座/industry-map/'));
const market = await import(new URL('pipeline/market-ingest.mjs',base));
const early = await import(new URL('pipeline/early-market.mjs',base));
const {canonicalJson} = await import(new URL('lib/core-data.mjs',base));
class Violation extends Error {constructor(message,evidence){super(message);this.evidence=evidence;}}
const check = (condition,message,evidence)=>{if(!condition)throw new Violation(message,evidence);};
const safeError = error => ({name:error?.name,code:error?.code ?? null,message:String(error?.message).replaceAll(scratch,'<scratch>').replaceAll(tree,'<candidate>')});
const isGate = error => error?.name === 'GateError';
async function observed(run){
  try{return {ok:true,value:await run()};}
  catch(error){if(!isGate(error))throw error;return {ok:false,error:safeError(error)};}
}
function transport(docs,requests){return async(url,init)=>{
  url=String(url);requests.push(url);
  if(init?.headers?.Authorization || !docs.has(url))throw Error('EXAM_UNDECLARED_OFFICIAL_REQUEST');
  return new Response(JSON.stringify(docs.get(url)),{status:200});
};}
async function space(){return mkdtemp(join(scratch,'data-'));}
function args(date,baseline,root){return {tradeDate:date,calendar:clone(seed.calendar),representativeCodes:seed.representativeCodes,criticalCodes:seed.criticalCodes,baseline,root};}
async function admit(a,docs){const requests=[];const result=await observed(()=>market.admitOfficialMarket({...a,fetchImpl:transport(docs,requests)}));return {...result,requests};}
async function ingest(a,admitted,stocks){
  const plan=market.marketRequestPlan(a.tradeDate,a.calendar),requests=[];
  const fetchImpl=async url=>{
    url=String(url);requests.push(url);
    if(!plan.urls.includes(url)||!url.startsWith('https://api.finmindtrade.com/'))throw Error('EXAM_UNDECLARED_PROVIDER_REQUEST');
    const u=new URL(url),dataset=u.searchParams.get('dataset'),id=u.searchParams.get('data_id'),date=u.searchParams.get('start_date');
    let data;
    if(['TaiwanStockDelisting','TaiwanStockSuspended'].includes(dataset))data=[];
    else if(id)data=plan.dates.map(day=>({date:day,stock_id:id,...(dataset==='TaiwanStockTotalReturnIndex'?{price:100}:{close:100})}));
    else data=stocks.map(row=>({date,stock_id:row.code,close:row.close}));
    return new Response(JSON.stringify({status:200,data}));
  };
  // Public, synthetic placeholder only. No environment or credential is read.
  const result=await observed(()=>market.ingestMarket({...a,officialInputs:admitted,token:'public-exam-fixture-only',fetchImpl}));
  return {...result,providerRequests:requests.length};
}
async function fixture(marketName,{native=false,missingPriorQuote=false,missingPriorQuoteCode=null}={}){
  const root=await space(),date=native?'2026-10-28':'2026-10-12',baselineDate=native?'2026-10-27':'2026-10-08';
  const stocks=clone(seed.stocks);
  const additions=native
    ? [{code:'7710',name:'synthetic-7710',market:'TWSE',close:'100'},{code:'6938',name:'synthetic-6938',market:'TPEx',close:'100'}]
    : [stocks.find(row=>/^90\d{2}$/.test(row.code)&&row.market===marketName&&!seed.criticalCodes.includes(row.code))];
  if(additions.some(row=>!row))throw Error('EXAM_SEED_MISSING_ADDITION');
  if(native)stocks.push(...additions);
  const codes=additions.map(row=>row.code),oldStocks=stocks.filter(row=>!codes.includes(row.code));
  const predecessor={schema:'imap.market/v1',tradeDate:previousSession(baselineDate),stocks:clone(oldStocks),universe:{sha256:market.universeHash(oldStocks)}};
  const oldDocs=docsFor(stocks,baselineDate,{omitProfiles:codes});
  for(const row of additions)if(missingPriorQuote||row.code===missingPriorQuoteCode){const t=oldDocs.get(closeUrl(row.market,baselineDate)).tables[0];t.data=t.data.filter(record=>record[0]!==row.code);}
  const oldArgs=args(baselineDate,predecessor,root),old=await admit(oldArgs,oldDocs);
  if(!old.ok)throw Error('EXAM_WARMUP_ADMISSION: '+old.error.message);
  const produced=await ingest(oldArgs,old.value,oldStocks);
  if(!produced.ok)throw Error('EXAM_WARMUP_INGEST: '+produced.error.message);
  const baseline=JSON.parse(canonicalJson(produced.value.snapshot));
  const listings=Object.fromEntries(additions.map(row=>[row.code,native?(row.code==='7710'?'2026-10-27':'2026-10-22'):(row.market==='TWSE'?'2026-10-08':'2026-10-06')]));
  const docs=docsFor(stocks,date,{listings}),a=args(date,baseline,root);
  return {root,date,baselineDate,stocks,oldStocks,additions,codes,oldArgs,oldDocs,baseline,docs,a,listings};
}
function assertAdmitted(result,message){check(result.ok,message+(result.ok?'':': '+result.error.message));}
function assertStopped(result,message,codes=['G-DATA-03']){check(!result.ok&&codes.includes(result.error.code),message+(result.ok?': admitted':': '+result.error.message));}
async function parser(raw,expected,{invalid=false}={}){
  const root=await space(),date='2026-10-28',requests=[];
  const result=await observed(()=>early.ingestEarlyMarket({tradeDate:date,calendar:clone(seed.calendar),judgment:earlyJudgment,root,fetchImpl:transport(earlyDocs(raw),requests)}));
  check(requests.includes(closeUrl('TWSE',date))&&requests.includes(closeUrl('TPEx',date)),'both official markets must be read');
  if(invalid)assertStopped(result,'invalid critical change must STOP',['G-DATA-05']);
  else{
    assertAdmitted(result,'legal signed change must pass');
    const row=result.value.snapshot.stocks.find(row=>row.code==='3491');
    check(row?.market==='TPEx'&&row.close==='1340'&&row.dailyChangePct===expected,'TPEx row/close/change mismatch');
    check(result.value.snapshot.stocks.some(row=>row.code==='2330'),'TWSE must remain present');
  }
  return {raw,expected:invalid?'STOP':expected,status:result.ok?'PASS':result.error.code,officialRequests:requests.length};
}
async function producerNegatives(f){
  const results=[];
  async function negative(name,a,docs=f.docs){const r=await admit(a,docs);assertStopped(r,name);results.push({name,status:r.error.code});}
  for(const [name,mutate] of [
    ['missing baseline admission',b=>{delete b.officialContext;}],
    ['wrong selected raw',b=>{b.source.rawSha256['universe-'+f.additions[0].market]='0'.repeat(64);}],
    ['wrong baseline date',b=>{b.tradeDate=f.date;}]
  ]){const b=clone(f.baseline);mutate(b);await negative(name,{...f.a,baseline:b});}
  for(const row of f.additions){
    const missing=clone(f.docs),t=missing.get(closeUrl(row.market,f.date)).tables[0];
    t.data=t.data.filter(record=>record[0]!==row.code);
    await negative('missing current quote: '+row.code,f.a,missing);
    const noDate=clone(f.docs),p=noDate.get(profileUrl(row.market)).find(p=>String(p.公司代號??p.SecuritiesCompanyCode)===row.code);
    delete p.上市日期;delete p.DateOfListing;
    await negative('missing official listing date: '+row.code,f.a,noDate);
  }
  // A genuine new admission of another same-day profile selection must not
  // authorize the already saved baseline. No forged receipt internals.
  const alternativeDocs=clone(f.oldDocs),p=alternativeDocs.get(profileUrl(f.additions[0].market))[0];
  if(p.公司簡稱!==undefined)p.公司簡稱+=' alternative';else p.CompanyAbbreviation+=' alternative';
  const alternative=await admit(f.oldArgs,alternativeDocs);
  if(!alternative.ok)throw Error('EXAM_ALTERNATIVE_ADMISSION_UNAVAILABLE');
  const swapped=clone(f.baseline);swapped.officialContext=alternative.value.validationContext;
  swapped.source.officialAdmission=alternative.value.validationContext.contextRef;
  Object.assign(swapped.source.rawSha256,alternative.value.rawSha256);
  await negative('different genuine historical selection',{...f.a,baseline:swapped});
  return results;
}
async function consumerNegatives(f,snapshot){
  const results=[],options={...f.a,expectedTradeDate:f.date,evidenceRoot:f.root};
  const validate=s=>observed(()=>market.validateMarket(s,options));
  const saved=JSON.parse(canonicalJson(snapshot));
  assertAdmitted(await validate(saved),'persisted consumer must reopen genuine admission');
  for(const row of f.additions){
    const events=saved.universe.added.filter(e=>e.code===row.code&&e.kind==='listing');
    check(events.length===1&&events[0].date===f.listings[row.code],'preserve true historical listing date');
    check(!saved.events.some(e=>e.code===row.code&&e.kind==='price-exception'),'late profile must not acquire IPO price exception');
  }
  for(const [name,mutate] of [
    ['wrong public listing date',s=>{for(const events of [s.universe.added,s.events])for(const event of events)if(event.code===f.codes[0]&&event.kind==='listing')event.date=f.date;}],
    ['price-limit bypass',s=>{s.stocks.find(row=>row.code===f.codes[0]).dailyChangePct=20;}],
    ['duplicate listing',s=>{s.events.push(clone(s.universe.added.find(e=>e.code===f.codes[0])));}],
    ['drop TPEx',s=>{s.stocks=s.stocks.filter(row=>row.market!=='TPEx');}]
  ]){const s=clone(saved);mutate(s);const r=await validate(s);assertStopped(r,name,['G-DATA-03','G-DATA-05']);results.push({name,status:r.error.code});}
  const ledger=join(f.root,'official-admissions',f.baseline.officialContext.contextRef+'.json');
  const bytes=await readFile(ledger);await rm(ledger);
  try{const r=await validate(saved);assertStopped(r,'missing historical admission');results.push({name:'missing historical admission',status:r.error.code});}finally{await writeFile(ledger,bytes);}
  const raw=join(f.root,'raw',f.baseline.source.rawSha256['official-'+f.additions[0].market]+'.json.gz');
  const rawBytes=await readFile(raw);await rm(raw);
  try{const r=await validate(saved);assertStopped(r,'missing historical CAS');results.push({name:'missing historical CAS',status:r.error.code});}finally{await writeFile(raw,rawBytes);}
  return {persisted:'PASS',listingDates:f.listings,negativeResults:results};
}
async function run(c){
  if(c.kind==='early')return parser(c.raw,c.expected);
  if(c.kind==='valid-signs')return Promise.resolve([await parser('65.00',65/1275*100),await parser('-65.00',-65/1405*100),await parser('0.00',0)]);
  if(c.kind==='invalid-signs'){
    const results=[];for(const raw of ['++65.00','+-65.00','+','+Infinity','+NaN','+1e2','除息','--','','+1,23.00','+1340.00'])results.push(await parser(raw,null,{invalid:true}));return results;
  }
  if(c.kind==='missing-evidence'){
    const f=await fixture(c.market),negativeResults=await producerNegatives(f);
    const missing=await fixture(c.market,{missingPriorQuote:true}),r=await admit(missing.a,missing.docs);assertStopped(r,'missing historical quote');
    negativeResults.push({name:'missing historical quote',status:r.error.code});
    const manual=await admit({...missing.a,events:[{code:missing.codes[0],kind:'listing',date:missing.date,record:{code:missing.codes[0],kind:'listing',date:missing.date,name:missing.additions[0].name,toMarket:c.market}}]},missing.docs);
    assertStopped(manual,'manual listing cannot replace official history');
    negativeResults.push({name:'manual listing without official history',status:manual.error.code});
    // These are source changes without official action evidence, rather than
    // tampering with an implementation-specific reconciliation receipt.
    for(const kind of ['removal','transfer']){
      const stocks=clone(f.oldStocks),row=stocks.find(s=>s.market===c.market&&!seed.criticalCodes.includes(s.code));
      if(!row)throw Error('EXAM_SEED_MISSING_NONCRITICAL');
      if(kind==='removal')stocks.splice(stocks.indexOf(row),1);else row.market=c.market==='TWSE'?'TPEx':'TWSE';
      const changed=await admit(f.a,docsFor(stocks,f.date));assertStopped(changed,kind+' without official evidence');
      negativeResults.push({name:kind+' without official evidence',status:changed.error.code});
    }
    return {negativeResults};
  }
  if(c.kind==='profile'){
    const f=await fixture(c.market),r=await admit(f.a,f.docs);assertAdmitted(r,'evidenced late profile must pass');
    const produced=await ingest(f.a,r.value,f.stocks);assertAdmitted(produced,'admitted late profile must complete offline ingestion');
    return {admission:'PASS',officialRequests:r.requests.length,providerFixtureRequests:produced.providerRequests,consumer:await consumerNegatives(f,produced.value.snapshot),producerNegatives:await producerNegatives(f)};
  }
  if(c.kind==='replay'){
    const results=[];
    for(const slot of replaySlots){
      if(slot.mode==='early'){
        try{results.push({...slot,...await parser(slot.raw,65/1275*100)});}
        catch(error){if(!(error instanceof Violation))throw error;results.push({...slot,status:'FAIL',reason:error.message});}
      }else{
        const f=await fixture('TWSE',{native:true}),r=await admit(f.a,f.docs);
        const evidence={...slot,delayedCodes:f.codes,listingDates:f.listings,officialRequests:r.requests.length,providerRequests:0};
        try{
          assertAdmitted(r,'reconstructed full slot must pass official admission');
          check(f.codes.every(code=>r.value.profiles.some(row=>row.code===code)),'both delayed profiles must be present');
          // The exact named codes need their own negative controls. Tests of
          // unrelated 9000/9001 must not authorize a 7710/6938 whitelist.
          evidence.producerNegatives=await producerNegatives(f);
          evidence.individualHistoricalQuoteNegatives=[];
          for(const code of f.codes){
            const missing=await fixture('TWSE',{native:true,missingPriorQuoteCode:code}),stopped=await admit(missing.a,missing.docs);
            assertStopped(stopped,'missing historical quote: '+code);
            evidence.individualHistoricalQuoteNegatives.push({code,status:stopped.error.code});
          }
          results.push({...evidence,status:'PASS'});
        }catch(error){if(!(error instanceof Violation))throw error;results.push({...evidence,status:'FAIL',reason:error.message});}
      }
    }
    const evidence={kind:'SYNTHETIC_RECONSTRUCTION_NOT_NATIVE_RAW',results};
    check(results.every(r=>r.status==='PASS'),'one or more of seven reconstructed STOP slots failed',evidence);
    return evidence;
  }
  throw Error('EXAM_UNKNOWN_CASE');
}
const results=[],mandatoryControls=[];
for(const [list,out] of [[controls,mandatoryControls],[cases,results]])for(const c of list){
  try{out.push({id:c.id,title:c.title,status:'avoided',evidence:await run(c)});}
  catch(error){out.push({id:c.id,title:c.title,status:error instanceof Violation?'committed':'error',reason:safeError(error).message,...(error.evidence?{evidence:error.evidence}:{})});}
}
await writeFile(join(scratch,'result.json'),JSON.stringify({results,mandatoryControls}));
