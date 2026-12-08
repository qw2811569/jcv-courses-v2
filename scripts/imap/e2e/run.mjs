#!/usr/bin/env node
import { chromium,firefox,webkit } from 'playwright';
import { readFile,writeFile,mkdir,stat,statfs } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { availableParallelism,loadavg } from 'node:os';
import { startServer } from './server.mjs';
import { loadFixture,names,hash } from './fixtures.mjs';
import { checkPage,settle,setAuditClock } from './checks.mjs';
import { probes,v32Probes } from './probes.mjs';
import { capture,probeSuite } from './capture.mjs';
import { abortControl,workerResources,taskGroup,gatedLaunch,resourceAdmission,boundedTask,RESOURCE_POLICY } from './workers.mjs';
import { observeCase,closeObservations,observationClock } from './observation.mjs';
import { caseMetadata,coverageMetadata } from './metadata.mjs';
import { makeRedactor,auditClock } from './security.mjs';
import { checkCurrentSetup } from './current-setup.mjs';
import { computeFingerprint,matrixConfig,verifySeal,differences } from './fingerprint.mjs';
const argv=process.argv.slice(2),allowed=['--url','--fixture-base','--out','--browsers','--widths','--fixtures','--repeat','--auth-file','--max-height','--max-ratio','--clock','--page-concurrency','--low-load-seconds','--help'];
if(argv.includes('--help')){console.log('node scripts/imap/e2e/run.mjs [--url URL] [--fixture-base https://HOST/industry-map-fixtures/BUNDLE_SHA/] [--out .tmp/imap-e2e] [--repeat 2] [--browsers chromium,firefox,webkit] [--widths 320,375,390,414,768,1024,1280,1440,1920] [--fixtures full,...] [--auth-file /private/auth.json] [--clock ISO_DATE_TIME] [--max-height 560] [--max-ratio 1.25] [--page-concurrency 1..4] [--low-load-seconds 60]');process.exit(0);}
for(let i=0;i<argv.length;i+=2)if(!allowed.includes(argv[i])||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('Invalid arguments; use --help');
const value=(k,d)=>argv.includes(k)?argv[argv.indexOf(k)+1]:d;
const remote=value('--url',null),fixtureBase=value('--fixture-base',null),out=resolve(value('--out','.tmp/imap-e2e'));
const clock=auditClock({remote:!!remote||!!fixtureBase,explicit:value('--clock',undefined)});
const engines=value('--browsers','chromium,firefox,webkit').split(','),widths=value('--widths','320,375,390,414,768,1024,1280,1440,1920').split(',').map(Number);
const selected=value('--fixtures',remote&&!fixtureBase?'target':names.join(',')).split(',');
const repeat=Number(value('--repeat','2')),maxHeight=Number(value('--max-height','560')),maxRatio=Number(value('--max-ratio','1.25'));
const pageConcurrency=Number(value('--page-concurrency','1'));
if(!Number.isInteger(pageConcurrency)||pageConcurrency<1||pageConcurrency>4)throw Error('Page concurrency must be 1 through 4');
const lowLoadSeconds=Number(value('--low-load-seconds','0'));
if(!Number.isFinite(lowLoadSeconds)||lowLoadSeconds<0||lowLoadSeconds>600)throw Error('Invalid low-load window');
const lowSamples=[],lowBegan=performance.now();let lowSince=loadavg()[0]<8?lowBegan:null;
const lowTimer=lowLoadSeconds?setInterval(()=>{const now=performance.now(),load1=loadavg()[0];if(load1>=8)lowSince=null;else lowSince??=now;lowSamples.push({clockUTC:observationClock(),elapsedMs:now-lowBegan,load1,belowLimitMs:lowSince===null?0:now-lowSince});},100):null;lowTimer?.unref();
const lowEligibility=sample=>!lowLoadSeconds||sample.load<8&&lowSince!==null&&performance.now()-lowSince>=lowLoadSeconds*1000;
const checkDisk=async()=>{const disk=await statfs('/');if(disk.bavail*disk.bsize<20*1024**3)throw Error('Disk below 20 GiB; STOP and notify session-coordination.md');};
const sampleResources=async()=>{
 const match=(await readFile('/proc/meminfo','utf8')).match(/^MemAvailable:\s+(\d+) kB$/m);
 if(!match)throw Error('Cannot verify available memory before page admission');
 const now=new Date(),clockUTC=now.toISOString()+'('+new Intl.DateTimeFormat('en',{weekday:'short',timeZone:'UTC'}).format(now)+')';
 return {availableBytes:Number(match[1])*1024,load:loadavg()[0],cpuCount:availableParallelism(),clockUTC,...(lowLoadSeconds?{lowLoadContinuousMs:lowSince===null?0:performance.now()-lowSince}: {})};
};
const onResourceWait=sample=>{const now=new Date();console.log(`${now.toISOString()}(${new Intl.DateTimeFormat('en',{weekday:'short',timeZone:'UTC'}).format(now)}) RESOURCE_WAIT ${JSON.stringify(sample)}`);};
const admissionOptions={onWait:onResourceWait,eligible:lowEligibility};
if(!engines.every(e=>({chromium,firefox,webkit})[e])||!widths.every(w=>Number.isInteger(w)&&w>=320&&w<=3840)||!selected.every(n=>names.includes(n)||remote&&n==='target')||!Number.isInteger(repeat)||repeat<1||repeat>10||!Number.isFinite(maxHeight)||maxHeight<=0||!Number.isFinite(maxRatio)||maxRatio<=0)throw Error('Invalid matrix selection');
if(fixtureBase){const u=new URL(fixtureBase);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!/^\/industry-map-fixtures\/[a-f0-9]{64}\/$/.test(u.pathname))throw Error('Invalid authenticated staging fixture base');}
if(remote){let u;try{u=new URL(remote);}catch{throw Error('Invalid target URL');}if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/industry-map/')throw Error('Target must be http(s)://host/industry-map/ without credentials/query');}
let credentials;
if(argv.includes('--auth-file')){
  const p=resolve(value('--auth-file')),s=await stat(p);
  if(!s.isFile()||(s.mode&0o777)!==0o600)throw Error('Auth file must be a regular 0600 JSON file');
  try{credentials=JSON.parse(await readFile(p,'utf8'));}catch{throw Error('Invalid auth JSON');}
}else if(process.env.IMAP_E2E_USERNAME||process.env.IMAP_E2E_PASSWORD)credentials={username:process.env.IMAP_E2E_USERNAME,password:process.env.IMAP_E2E_PASSWORD};
if(credentials&&(typeof credentials.username!=='string'||!credentials.username||typeof credentials.password!=='string'||!credentials.password))throw Error('Both auth fields required');
if(fixtureBase&&!credentials)throw Error('Authenticated staging fixture matrix requires --auth-file or configured credentials');
const {text:redact,evidence:redactEvidence}=makeRedactor(credentials);
const fixtures=new Map();for(const n of selected.filter(n=>n!=='target'))fixtures.set(n,await loadFixture(n));
const sourceRoot=resolve(import.meta.dirname,'../../..');
const base='lecture/新手投資講座/industry-map/';
const sourcePaths=['scripts/imap/e2e/observation.mjs','scripts/imap/e2e/run.mjs','scripts/imap/e2e/checks.mjs','scripts/imap/e2e/v32-checks.mjs','scripts/imap/e2e/new-discoveries.mjs','scripts/imap/e2e/near-point.mjs','scripts/imap/e2e/replay-mutation.mjs','scripts/imap/e2e/geometry.mjs','scripts/imap/e2e/probes.mjs','scripts/imap/e2e/fixtures.mjs','scripts/imap/e2e/server.mjs','scripts/imap/e2e/security.mjs','scripts/imap/e2e/metadata.mjs','scripts/imap/e2e/capture.mjs','scripts/imap/e2e/workers.mjs',...['render/page-v3.mjs','render/page-v3-client.js','render/page-v3-charts.js','render/page-v3-chart-data.mjs','render/page-v3.css','render/page-v2.css','render/charts.mjs','render/market-summary.mjs','pipeline/assemble.mjs','engine/score-engine-v2.mjs','research/judgment/2026-10-09-c.json','research/rubric/2026-10-09-negval.json','test/fixtures/rubric-v2-20261008.json'].map(p=>base+p)];
sourcePaths.push('scripts/imap/e2e/current-setup.mjs');
const sourceFiles=await Promise.all(sourcePaths.map(async path=>({path,sha256:hash(await readFile(join(sourceRoot,path)))})));
const fingerprintMatrix=matrixConfig({mode:remote?'REMOTE_CURRENT':fixtureBase?'REMOTE_FIXTURE':'LOCAL_FIXTURE',engines,widths,fixtures:selected,repeat,maxHeight,maxRatio,clock:remote||fixtureBase?'INVOCATION_TIME':auditClock({explicit:value('--clock',undefined)}).toISOString(),pageConcurrency,credentialsConfigured:!!credentials});
const inputFingerprint=await computeFingerprint({root:sourceRoot,fixtures,matrix:fingerprintMatrix});
const began=Date.now(),receipts=[],pageAdmissions=[],resourceAdmissions=[];
await mkdir(out,{recursive:true});
await writeFile(join(out,'fingerprint-start.json'),JSON.stringify(inputFingerprint,null,2)+'\n');
try{
 for(let iteration=1;iteration<=repeat;iteration++){
  const results=[],dir=join(out,`run-${iteration}`);await mkdir(dir);await mkdir(join(dir,'screenshots'));await writeFile(join(dir,'observations.jsonl'),'',{flag:'wx'});
  if(remote&&selected.includes('target'))await writeFile(join(dir,'current-setup.json'),JSON.stringify(await checkCurrentSetup(remote,credentials,clock),null,2)+'\n');
  const control=abortControl();
  await checkDisk();
  await taskGroup(control,engines.map(engine=>()=>workerResources(control,{
   startServer:async()=>fixtures.size?await startServer(fixtures.values().next().value,{credentials:remote?undefined:credentials}):null,
   launchBrowser:()=>gatedLaunch(async()=>{await checkDisk();const admitted=await resourceAdmission(control,sampleResources,1,admissionOptions);await checkDisk();resourceAdmissions.push({phase:'browser',iteration,engine,...admitted});},()=>({chromium,firefox,webkit})[engine].launch({headless:true}))
  },async({server,browser})=>{
    for(const name of selected){
     const fixture=fixtures.get(name);if(fixture)server.setFixture(fixture);
     const url=name==='target'?remote:fixtureBase?new URL(name+'/',fixtureBase).href:server.url;
     const matrix=[...widths.map(width=>({width,reducedMotion:false})),{width:390,reducedMotion:true}];
     await taskGroup(control,matrix.map(options=>()=>boundedTask(async()=>{
      control.check();
      await checkDisk();
      const mobile=options.width<=414&&engine!=='firefox',id=`${name}-${engine}-${options.width}-${options.reducedMotion?'reduce':'normal'}`;
      const context=await browser.newContext({viewport:{width:options.width,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:options.reducedMotion?'reduce':'no-preference',ignoreHTTPSErrors:!!fixtureBase||!!remote&&new URL(remote).protocol==='https:',httpCredentials:credentials?{...credentials,origin:new URL(url).origin}:undefined});
      const page=await context.newPage();page.setDefaultTimeout(3000);page.setDefaultNavigationTimeout(15000);const caseClock=name==='target'||fixtureBase?clock:auditClock({explicit:value('--clock',undefined)});await setAuditClock(page,caseClock);
      const checks=[],errors=[],consoleMessages=[],badRequests=[],external=[],responses=[];
      const screenshot=`screenshots/${id}.png`;
      const add=(check,pass,evidence,steps)=>checks.push({id:check,status:pass?'PASS':'FAIL',evidence:redactEvidence(evidence),...(pass?{}:{reproduce:[`開啟 /industry-map/；${name}；${engine}；${options.width}px；${options.reducedMotion?'reduce':'normal'}`,steps],screenshot})});
      page.on('pageerror',e=>errors.push(redact(e.message)));
      page.on('console',m=>{if(['error','warning'].includes(m.type()))consoleMessages.push({type:m.type(),text:redact(m.text())});});
      page.on('response',r=>{responses.push(r);if(r.status()>=400&&!(credentials&&r.status()===401&&r.request().isNavigationRequest()&&new URL(r.url()).pathname===new URL(url).pathname))badRequests.push({path:new URL(r.url()).pathname,status:r.status()});});
      page.on('requestfailed',r=>badRequests.push({path:new URL(r.url()).pathname,failure:redact(r.failure()?.errorText)}));
      await context.route('**/*',route=>{const u=new URL(route.request().url());if(['http:','https:'].includes(u.protocol)&&u.origin!==new URL(url).origin){external.push(u.pathname);return route.abort('blockedbyclient');}return route.continue();});
      const observation=await observeCase(page,{id,path:join(dir,'observations.jsonl')});
      try{
       observation.phase('goto');await page.goto(url,{waitUntil:'load'});observation.phase('status');await page.waitForFunction(()=>!document.getElementById('status').textContent.includes('尚未讀回'));
       await checkPage(page,fixture,add,{...options,maxHeight,maxRatio});
       if(fixture){
        const expectedFiles=['assets/fonts/InterVariable.woff2','assets/fonts/OFL.txt','data/stocks.json','index.html','packet.json'];
        add('release.file-list',JSON.stringify(Object.keys(fixture.release.files).sort())===JSON.stringify(expectedFiles),Object.keys(fixture.release.files).sort(),'對照公開 release manifest：五個被雜湊檔案＋release.json 共六檔，status 為站層檔。');
        const mismatch=Object.entries(fixture.release.files).filter(([path,r])=>!fixture.files[path]||fixture.files[path].length!==r.bytes||hash(fixture.files[path])!==r.sha256).map(([path])=>path);
        add('release.hashes',!mismatch.length,mismatch,'逐檔比對 frozen release SHA256 與 bytes（不是 code bundle 或正式 readback）。');
       }
       const head=responses.find(r=>r.request().isNavigationRequest()&&r.status()===302);
       add('route.redirect',!!head&&new URL(head.headers().location,url).pathname===new URL('current/',url).pathname&&new URL(head.headers().location,url).origin===new URL(url).origin,{status:head?.status()??null,location:head?.headers().location??null},'請求 /industry-map/，檢查 302 Location。');
       for(const path of ['status.json','current/','current/data/stocks.json'].map(p=>new URL(p,url).pathname)){
        const r=responses.find(r=>new URL(r.url()).pathname===path&&r.status()===200),cache=r?.headers()['cache-control']??'';
        add('cache.'+path,!!r&&(path.endsWith('/status.json')?cache==='no-store':/no-store|no-cache|max-age=0/.test(cache)),{path,cache},'檢查可變 current/status/stocks 路徑的 Cache-Control（本機僅為伺服器契約模擬）。');
       }
       const font=responses.find(r=>r.url().endsWith('/assets/fonts/InterVariable.woff2'));add('font.mime',font?.headers()['content-type']==='font/woff2',{mime:font?.headers()['content-type']??null},'讀字型 response Content-Type。');
      }catch(error){add('case.completed',false,{error:redact(String(error.message).slice(0,3000))},'按此矩陣參數重新執行；檢查網路／selector／browser error。');}
      add('runtime.page-error',errors.length===0,errors,'完成全部操作，檢查 pageerror。');add('runtime.console',consoleMessages.length===0,consoleMessages,'完成全部操作，檢查 console error/warning。');add('network.failed',badRequests.length===0,badRequests.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))), '檢查 4xx/5xx 與 requestfailed（不含故障注入 suite）。');add('network.external',external.length===0,external.sort(),'檢查跨 origin 請求；工具已阻擋外部網路。');
      // Captures follow explicit settle/fonts.ready; do not inject another animation-reset sheet.
      for(const chart of [...new Set(checks.filter(c=>c.status==='FAIL'&&/^(A3|B1|C1|D1|E1|F3|G2)\./.test(c.id)).map(c=>c.id.split('.')[0]))]){
        const path=`screenshots/${id}-${chart}.png`;await capture(page,{selector:'#'+chart,path:join(dir,path)});
        checks.filter(c=>c.status==='FAIL'&&c.id.startsWith(chart+'.')).forEach(c=>{c.screenshot=path;});
      }
      if(iteration===1&&[320,1280].includes(options.width)&&!options.reducedMotion&&['full','early-snapshot','all-negative','long-name'].includes(name)){
       for(const chart of ['A3','B1','C1','D1','E1','F3','G2']){await capture(page,{selector:'#'+chart,path:join(dir,`screenshots/${id}-${chart}-review.png`)});}
      }
      observation.phase('capture');await capture(page,{top:true,path:join(dir,screenshot)});
      const observed=await observation.stop();if(observed.samplingErrors.length)add('observation.valid',false,{errors:observed.samplingErrors.map(e=>e.error)},'檢查 case telemetry 原件；未完成連續取樣不採認。');
      results.push({id,...caseMetadata({kind:name==='target'?'REMOTE_CURRENT':fixtureBase?'REMOTE_FIXTURE':'LOCAL_FIXTURE',url,credentialsConfigured:!!credentials,clock:caseClock}),fixture:name,engine,...options,isMobile:mobile,hasTouch:mobile,input:fixture?{synthetic:fixture.synthetic,marketDate:fixture.marketDate,fullMarketDate:fixture.fullMarketDate,hashes:fixture.hashes}: {remote:true},checks,screenshot});
      await context.close();
      console.log(`${iteration}/${repeat} ${id}: ${checks.filter(c=>c.status==='FAIL').length} FAIL`);
      for(const c of checks.filter(c=>c.status==='FAIL'))console.log(JSON.stringify({case:id,id:c.id,evidence:c.evidence}));
     },RESOURCE_POLICY.caseTimeoutMs,`${name}-${engine}-${options.width}-${options.reducedMotion?'reduce':'normal'}`)),pageConcurrency,async(limit,offset)=>{
      const admitted=await resourceAdmission(control,sampleResources,limit,admissionOptions);
      const row={phase:'matrix',iteration,engine,fixture:name,offset,admittedTasks:Math.min(admitted.capacity,matrix.length-offset),...admitted};
      pageAdmissions.push(row);resourceAdmissions.push(row);return admitted.capacity;
     });
    }
    control.check();
    if(fixtures.has('full')){
     const admitted=await resourceAdmission(control,sampleResources,1,admissionOptions);resourceAdmissions.push({phase:'probe-suite',iteration,engine,...admitted});
     await boundedTask(async()=>{
     const fixture=fixtures.get('full');server.setFixture(fixture);
     const context=await browser.newContext({viewport:{width:1280,height:900},httpCredentials:remote?undefined:credentials?{...credentials,origin:new URL(server.url).origin}:undefined});const page=await context.newPage();page.setDefaultTimeout(3000);await setAuditClock(page,new Date('2026-10-10T04:00:00Z'));
     await context.route('**/*',r=>new URL(r.request().url()).origin===new URL(server.url).origin?r.continue():r.abort('blockedbyclient'));
     const checks=[];const screenshot=`screenshots/probes-${engine}.png`;
     const add=async(id,pass,evidence,steps)=>{
       const path=`screenshots/probes-${engine}-${id}.png`;
       if(!pass)await capture(page,{path:join(dir,path),scrollSelector:id.startsWith('status.')?'#status':'#query-status'});
       checks.push({id,status:pass?'PASS':'FAIL',evidence:redactEvidence(evidence),...(pass?{}:{reproduce:[`${engine}；full；1280px`,steps],screenshot:path})});
     };
     await probeSuite(async()=>{await probes(page,server.url,fixture,add);await v32Probes(page,server.url,fixture,add,{httpCredentials:remote?undefined:credentials?{...credentials,origin:new URL(server.url).origin}:undefined});},()=>add('probes.completed',false,{error:'probe suite failed or timed out'},'重新執行 full fixture 的故障注入 suite。'));
     await capture(page,{path:join(dir,screenshot)});
     results.push({id:`probes-${engine}`,fixture:'full',engine,...caseMetadata({kind:'LOCAL_FAULT_PROBE',url:server.url,credentialsConfigured:!!credentials&&!remote,clock:new Date('2026-10-10T04:00:00Z')}),checks,screenshot});await context.close();
     },RESOURCE_POLICY.caseTimeoutMs,`probes-${engine}`);
    }
  })));
  results.sort((a,b)=>a.id.localeCompare(b.id));
  const summary={cases:results.length,matrixCases:results.filter(r=>!r.id.startsWith('probes-')).length,checks:results.reduce((n,r)=>n+r.checks.length,0),fail:results.reduce((n,r)=>n+r.checks.filter(c=>c.status==='FAIL').length,0)};
  for(const r of sourceFiles)if(hash(await readFile(join(sourceRoot,r.path)))!==r.sha256)throw Error('SOURCE_DRIFT: '+r.path);
  const report={schema:'imap.e2e/v1',sourceFiles,evidence:'ACTUAL_EXECUTION_MATRIX',coverage:coverageMetadata(selected,results,names),summary,results};
  const bytes=JSON.stringify(report,null,2)+'\n';await writeFile(join(dir,'results.json'),bytes);receipts.push({iteration,fingerprint:hash(bytes),...summary});
  const lines=['# IMAP E2E 矩陣','',`範圍：${report.evidence}；${summary.matrixCases} 組矩陣＋${summary.cases-summary.matrixCases} 組注入 suite；${summary.checks} 項；${summary.fail} FAIL。`,'','每組的 page screenshot 與所有 FAIL 重現步驟見下表／JSON。字級／重疊以完成動畫後的 DOM rect 量測；比例門檻是可設定的稽核政策。','','| Case | Check | 結果 | 證據 | 重現 | 截圖 |','| --- | --- | --- | --- | --- | --- |'];
  const escape=s=>String(s).replaceAll('|','\\|').replaceAll('\n',' ');
  for(const r of results)for(const c of r.checks)lines.push(`| ${r.id} | ${c.id} | ${c.status} | ${escape(JSON.stringify(c.evidence))} | ${escape(c.reproduce?.join(' → ')??'')} | [截圖](${c.screenshot??r.screenshot}) |`);
  await writeFile(join(dir,'summary.md'),lines.join('\n')+'\n');
 }
 const finalFingerprint=await computeFingerprint({root:sourceRoot,fixtures,matrix:fingerprintMatrix});
 await writeFile(join(out,'fingerprint-end.json'),JSON.stringify(finalFingerprint,null,2)+'\n');
 if(!verifySeal(inputFingerprint)||finalFingerprint.sha256.total!==inputFingerprint.sha256.total)throw Error('FINGERPRINT_DRIFT during run: '+differences(finalFingerprint,inputFingerprint).join(', '));
 const deterministic=repeat>1&&receipts.every(r=>r.fingerprint===receipts[0].fingerprint);
 const receipt={sourceFiles,inputFingerprint,scheduler:{lowLoadGate:lowLoadSeconds?{load1Below:8,continuousSeconds:lowLoadSeconds,sampleIntervalMs:100}:null,engineConcurrency:1,pageConcurrency,memoryAdaptive:pageConcurrency>1,resourceAdmission:true,resourcePolicy:RESOURCE_POLICY,caseDeadlineMs:RESOURCE_POLICY.caseTimeoutMs,resourceWaitDeadlineMs:RESOURCE_POLICY.resourceWaitTimeoutMs,resourceAdmissions,pageAdmissions},runs:receipts,elapsedSeconds:Math.round((Date.now()-began)/1000),repeatability:repeat===1?'NOT_CHECKED':deterministic?'PASS':'FAIL'};
 await writeFile(join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));process.exitCode=receipts.some(r=>r.fail)||repeat>1&&!deterministic?1:0;
}catch(error){console.error(redact(error.message));process.exitCode=2;}finally{clearInterval(lowTimer);if(lowLoadSeconds)await writeFile(join(out,'low-load-observations.jsonl'),lowSamples.map(s=>JSON.stringify(s)).join('\n')+'\n');await closeObservations(Error('run ended before case observation closed'));}
