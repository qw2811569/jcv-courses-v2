#!/usr/bin/env node
// Same-source paired low/stress full checkPage cases, with the original two-page batches.
import { webkit } from 'playwright';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile,writeFile,mkdir,statfs } from 'node:fs/promises';
import { loadavg,availableParallelism } from 'node:os';
import { resolve,join } from 'node:path';
import { loadFixture,hash } from './fixtures.mjs';
import { startServer } from './server.mjs';
import { setAuditClock,checkPage } from './checks.mjs';
import { observeCase,closeObservations,observationClock } from './observation.mjs';
import { startPressure } from './pressure.mjs';
import { abortControl,resourceAdmission,boundedTask,RESOURCE_POLICY } from './workers.mjs';
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=='--out')throw Error('Usage: --out NEW_DIRECTORY');
const out=resolve(args[1]),cases=[],admissions=[],pressureRecords=[],control=abortControl();
await mkdir(out);await writeFile(join(out,'observations.jsonl'),'',{flag:'wx'});
const paths=['reveal-diagnostic.mjs','checks.mjs','observation.mjs','pressure.mjs','workers.mjs','fixtures.mjs','server.mjs','geometry.mjs','v32-checks.mjs','new-discoveries.mjs','near-point.mjs','replay-mutation.mjs'];
const sourceFiles=await Promise.all(paths.map(async path=>({path,sha256:hash(await readFile(new URL(path,import.meta.url)))})));
const candidate='/home/chenkuichen/.local/share/jcv-imap-v33-candidate-r2-20261013/code.tar',candidateSha256=hash(await readFile(candidate));
if(candidateSha256!=='b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59')throw Error('FROZEN_CANDIDATE_DRIFT');
const manifestBytes=execFileSync('tar',['-xOf',candidate,'bundle-manifest.json']),manifest=JSON.parse(manifestBytes);
const runtimeFiles=manifest.files.filter(r=>r.path.startsWith('lecture/新手投資講座/industry-map/')||r.path.endsWith('/score-engine.mjs'));
const verifyRuntime=async()=>{for(const row of runtimeFiles){const bytes=await readFile(row.path);if(bytes.length!==row.bytes||hash(bytes)!==row.sha256)throw Error('RUNTIME_SOURCE_DRIFT: '+row.path);}};
await verifyRuntime();
const gitHead=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const fixtures={};for(const name of ['early-snapshot','full'])fixtures[name]=await loadFixture(name);
let caseWrite=Promise.resolve();
const saveCases=()=>{const bytes=JSON.stringify(cases,null,2)+'\n';return caseWrite=caseWrite.then(()=>writeFile(join(out,'cases.json'),bytes));};
const fixtureFiles=Object.fromEntries(Object.entries(fixtures).map(([name,f])=>[name,Object.entries(f.files).map(([path,bytes])=>({path,bytes:bytes.length,sha256:hash(bytes)}))]));
let server,browser,pressure,lowSince=loadavg()[0]<8?performance.now():null;
const lowSamples=[],lowBegan=performance.now(),lowTimer=setInterval(()=>{const now=performance.now(),load1=loadavg()[0];if(load1>=8)lowSince=null;else lowSince??=now;lowSamples.push({clockUTC:observationClock(),elapsedMs:now-lowBegan,load1,belowLimitMs:lowSince===null?0:now-lowSince});},100);lowTimer.unref();
const sample=async()=>{
 const mem=(await readFile('/proc/meminfo','utf8')).match(/^MemAvailable:\s+(\d+) kB$/m),disk=await statfs('/');
 if(!mem||disk.bavail*disk.bsize<20*1024**3)throw Error('RESOURCE_EVIDENCE_OR_DISK_GATE_FAILED');
 return {availableBytes:Number(mem[1])*1024,load:loadavg()[0],cpuCount:availableParallelism(),clockUTC:observationClock(),lowLoadContinuousMs:lowSince===null?0:performance.now()-lowSince};
};
const admit=async(mode)=>{const row=await resourceAdmission(control,sample,2,{eligible:s=>mode==='stress'||s.load<8&&s.lowLoadContinuousMs>=60000,onWait:s=>console.log('RESOURCE_WAIT '+JSON.stringify(s))});admissions.push({mode,...row});return row;};
const contexts=new Set();
const stopPressure=async()=>{if(pressure){const current=pressure;pressure=null;pressureRecords.push(...await current.stop());}};
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{control.fail(Error(signal));stopPressure().catch(error=>control.fail(error));});
let fatal,version;
try{
 server=await startServer(fixtures.full);await admit('low');browser=await webkit.launch({headless:true});version=browser.version();
 for(let pair=1;pair<=20;pair++)for(const mode of pair%2?['low','stress']:['stress','low'])for(const [fixture,widths] of [['early-snapshot',[1280,1440]],['full',[768,1024]]]){
  control.check();server.setFixture(fixtures[fixture]);const admission=await admit(mode);
  // The two-page original batches are mandatory for comparison; do not silently reduce concurrency.
  if(admission.capacity!==2)throw Error('TWO_PAGE_COMPARISON_NOT_ADMITTED');
  let pressureFailure;
  const pressureReady=mode==='stress'?(async()=>{try{pressure=await startPressure(28);await new Promise(r=>setTimeout(r,5000));pressure.verify();}catch(error){pressureFailure=error;throw error;}})():Promise.resolve();
  pressureReady.catch(()=>{});
  try{
   await Promise.allSettled(widths.map(async width=>{
    const id=`${mode}-${pair}-${fixture}-webkit-${width}-normal`,row={id,mode,pair,fixture,width,clockUTC:observationClock(),status:'PASS',checks:[]};let context,observer,page,error;
    try{
     await boundedTask(async()=>{
      context=await browser.newContext({viewport:{width,height:900},reducedMotion:'no-preference'});contexts.add(context);
      page=await context.newPage();page.setDefaultTimeout(3000);page.setDefaultNavigationTimeout(15000);
      await setAuditClock(page,new Date('2026-10-10T04:00:00Z'));
      const errors=[],consoleMessages=[],badRequests=[],external=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))consoleMessages.push({type:m.type(),text:m.text()});});
      page.on('requestfailed',r=>badRequests.push({path:new URL(r.url()).pathname,error:r.failure()?.errorText}));
      page.on('response',r=>{if(r.status()>=400)badRequests.push({path:new URL(r.url()).pathname,status:r.status()});});
      await context.route('**/*',r=>{if(new URL(r.request().url()).origin===new URL(server.url).origin)return r.continue();external.push(new URL(r.request().url()).pathname);return r.abort('blockedbyclient');});
      observer=await observeCase(page,{id,path:join(out,'observations.jsonl')});observer.phase('pressure-warmup');await pressureReady;
      observer.phase('goto');await page.goto(server.url,{waitUntil:'load'});observer.phase('status');await page.waitForFunction(()=>!document.getElementById('status').textContent.includes('尚未讀回'));
      await checkPage(page,fixtures[fixture],(id,pass,evidence,steps)=>row.checks.push({id,status:pass?'PASS':'FAIL',evidence,steps}),{width,reducedMotion:false});
      row.runtime={errors,consoleMessages,badRequests,external};if(errors.length||consoleMessages.length||badRequests.length||external.length)row.checks.push({id:'runtime-or-network',status:'FAIL',evidence:row.runtime});
     },RESOURCE_POLICY.caseTimeoutMs,id);
    }catch(failure){error=failure;if(pressureFailure===failure&&pressureFailure){row.status='HARNESS_ERROR';row.harnessError=String(failure.message);}else{row.status='FAIL';row.error=String(failure?.message??failure);}}
    finally{
     if(row.checks.some(c=>c.status==='FAIL'))row.status='FAIL';
     if(row.status==='FAIL'&&page)try{observer?.phase('capture');await page.screenshot({path:join(out,id+'.png'),timeout:3000});}catch(capture){row.captureError=String(capture.message);}
     // Preserve the case even if observation serialization fails.
     cases.push(row);await saveCases();
     await context?.close();contexts.delete(context);
     if(observer){const observed=await observer.stop(error);row.revealFailures=observed.reveals.filter(r=>r.status==='FAIL'||r.status==='IN_FLIGHT');row.observationValid=observed.samplingErrors.length===0;row.lowLoadValid=mode!=='low'||observed.samples.every(s=>s.load1<8);if(!row.observationValid)throw Error('OBSERVATION_INVALID:'+id);}
     await saveCases();console.log(JSON.stringify({id,status:row.status,error:row.error??null,checkFailures:row.checks.filter(c=>c.status==='FAIL').length,revealFailures:row.revealFailures??[]}));
    }
   })).then(results=>{const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;});
  }finally{try{await pressureReady;pressure?.verify();}finally{await stopPressure();}await writeFile(join(out,'pressure-workers.json'),JSON.stringify(pressureRecords,null,2)+'\n');}
 }
}catch(error){fatal=String(error?.message??error);console.error(fatal);process.exitCode=2;}
finally{
 clearInterval(lowTimer);await stopPressure();await writeFile(join(out,'pressure-workers.json'),JSON.stringify(pressureRecords,null,2)+'\n');await Promise.all([...contexts].map(context=>context.close()));await browser?.close();await server?.close();await closeObservations(Error('diagnostic ended'));
 try{if(hash(await readFile(candidate))!==candidateSha256)throw Error('FROZEN_CANDIDATE_DRIFT');await verifyRuntime();for(const source of sourceFiles)if(hash(await readFile(new URL(source.path,import.meta.url)))!==source.sha256)throw Error('HARNESS_SOURCE_DRIFT');for(const [name,rows] of Object.entries(fixtureFiles)){const current=await loadFixture(name);for(const row of rows)if(hash(current.files[row.path])!==row.sha256)throw Error('FIXTURE_DRIFT');}}catch(error){fatal=String(error.message);process.exitCode=2;}
 await writeFile(join(out,'low-load-observations.jsonl'),lowSamples.map(s=>JSON.stringify(s)).join('\n')+'\n');
 const fail=cases.filter(c=>c.status==='FAIL').length,harnessErrors=cases.filter(c=>c.status==='HARNESS_ERROR').length;
 const groups=Object.fromEntries(['low','stress'].map(mode=>{const rows=cases.filter(c=>c.mode===mode);return [mode,{cases:rows.length,pageFailures:rows.filter(c=>c.status==='FAIL').length,harnessErrors:rows.filter(c=>c.status==='HARNESS_ERROR').length,lowLoadInvalid:rows.filter(c=>c.lowLoadValid===false).length}];}));
 const receipt={scope:'LOCAL_WEBKIT_FULL_CHECKPAGE_PAIRED_LOW_STRESS',clockUTC:observationClock(),gitHead,gitHeadEnd:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),nodeVersion:process.version,ajvVersion:createRequire(import.meta.url)('ajv/package.json').version,webkitVersion:version,playwrightVersion:createRequire(import.meta.url)('playwright/package.json').version,candidate,candidateSha256,manifestSha256:hash(manifestBytes),runtimeFiles,sourceFiles,fixtureFiles,pressure:{workersPerBatch:28,warmupMs:5000,lifecycle:'after original admission; both case deadlines include warmup; all child exits awaited; Linux parent-death SIGKILL; TERM then KILL fallback',workerReceipts:'pressure-workers.json'},lowGate:{load1Below:8,continuousSeconds:60},comparison:{pairs:20,engine:'webkit',pageConcurrency:2,earlyBatch:[1280,1440],fullBatch:[768,1024],targetCasesPerMode:60,controlCasesPerMode:20,localHTTP:true,tlsBasicAuth:'remote verification is a separate required gate'},policy:RESOURCE_POLICY,admissions,cases:cases.length,fail,harnessErrors,groups,completed:cases.length===160&&!fatal&&!harnessErrors,fatal};
 await writeFile(join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');if(fail&&!process.exitCode)process.exitCode=1;
}
