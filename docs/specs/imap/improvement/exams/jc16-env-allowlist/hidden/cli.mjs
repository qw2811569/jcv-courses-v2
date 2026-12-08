// Only the documented fingerprint.mjs --out and reuse.mjs decide CLIs are used.
// A portable fixture copy tests gate logic, never host/browser acceptance.
import {readFile,writeFile,mkdir,mkdtemp,rm,rmdir,realpath,cp,copyFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {join,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

export class Violation extends Error {}
const check=(ok,message)=>{if(!ok)throw new Violation(message);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const fingerprint='scripts/imap/e2e/fingerprint.mjs',reuse='scripts/imap/e2e/reuse.mjs';
const IMAP='lecture/新手投資講座/industry-map/';

export async function setup(candidate) {
 candidate=await realpath(candidate);
 const temp=join(import.meta.dirname,'../.tmp'),createdTemp=await mkdir(temp,{recursive:true});
 let scratch;
 const close=async()=>{
  if(scratch)await rm(scratch,{recursive:true,force:true});
  if(createdTemp)try{await rmdir(temp);}catch(e){if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))throw e;}
 };
 try {
  scratch=await mkdtemp(join(temp,'jc16-exam-'));
  const tree=join(scratch,'candidate');await mkdir(tree);
  const copy=async relative=>{
   await mkdir(join(tree,relative,'..'),{recursive:true});
   await cp(join(candidate,relative),join(tree,relative),{recursive:true,filter:p=>!/^\.env(?:\.|$)|^(?:node_modules|\.git|\.tmp)$/.test(basename(p))});
  };
  for(const relative of ['scripts/imap/e2e','scripts/imap/staging.py','scripts/imap/staging-admin.py','scripts/imap/imap-admin',...['render','lib','engine','pipeline','schema'].map(d=>IMAP+d),'package.json','package-lock.json',IMAP+'research/judgment/2026-10-09-c.json',IMAP+'research/rubric/2026-10-09-negval.json',IMAP+'test/fixtures/rubric-v2-20261008.json','migration/industry-map/chart-candidates/data-contract.json',...['full','early'].flatMap(d=>['index.html','packet.json','release.json','status.json','data/stocks.json','assets/fonts/InterVariable.woff2','assets/fonts/OFL.txt'].map(f=>'migration/industry-map/page-v3-preview/'+d+'/'+f))])await copy(relative);
  const candidateFiles={};
  for(const file of [fingerprint,reuse]){
   const original=hash(await readFile(join(candidate,file))),copied=hash(await readFile(join(tree,file)));
   if(original!==copied)throw Error('candidate CLI copy differs');
   candidateFiles[file]={sha256:original,copiedByteExact:true};
  }
  await copyFile(join(import.meta.dirname,'fixtures.mjs'),join(tree,'scripts/imap/e2e/fixtures.mjs'));
  const bootstrap=join(scratch,'bootstrap.cjs');await copyFile(join(import.meta.dirname,'bootstrap.cjs'),bootstrap);
  const put=async(path,bytes)=>{await mkdir(join(scratch,path,'..'),{recursive:true});await writeFile(join(scratch,path),bytes);};
  await put('.host/os-release','ID=exam\nVERSION_ID=1\n');
  await put('.host/fontconfig/fonts.conf','<fontconfig/>');await put('.host/fonts/a.ttf','synthetic font bytes');
  const builds=['chromium','chromium-headless-shell','firefox','webkit'].map((name,i)=>({name,revision:String(1000+i),browserVersion:'exam-'+i}));
  await put('candidate/node_modules/playwright/package.json','{"version":"exam-fixture"}');
  await put('candidate/node_modules/playwright-core/package.json','{"version":"exam-fixture"}');
  await put('candidate/node_modules/playwright-core/browsers.json',JSON.stringify({browsers:builds}));
  const env={HOME:scratch,USER:'fixture',LOGNAME:'fixture',SHELL:'/bin/sh',LANG:'C.UTF-8',LC_EXAM_FIXTURE:'baseline',TZ:'Asia/Taipei',TERM:'dumb',PWD:scratch,PATH:'/usr/bin:/bin'};
  const invoke=(args,extra={})=>{
   const r=spawnSync(process.execPath,['--require='+bootstrap,...args],{cwd:scratch,env:{...env,...extra},encoding:'utf8',timeout:60000,maxBuffer:64*1024**2});
   if(r.error||r.signal||r.status===null)throw Error('child unavailable (timeout or signal)');
   return r;
  };
  const probe=invoke(['--no-warnings','-e',`const cp=require('node:child_process');let denied=false;try{require('node:net').connect(1,'127.0.0.1');}catch(e){denied=e.message==='JC16_OFFLINE_FIXTURE_ONLY';}console.log(JSON.stringify({networkDenied:denied,commandDenied:cp.spawnSync('git').error?.message==='JC16_OFFLINE_FIXTURE_ONLY',keptCandidateFlag:process.execArgv.includes('--no-warnings'),ownFlagRemoved:!process.execArgv.some(x=>x.startsWith('--require='))}));`]);
  const adapter=JSON.parse(probe.stdout);
  if(probe.status!==0||Object.values(adapter).length!==4||!Object.values(adapter).every(Boolean))throw Error('Node-only fixture adapter probe failed');
  // These files are deliberately not executable browser builds. Nothing launches a browser.
  for(const row of builds){
   const install=row.name.replaceAll('-','_')+'-'+row.revision;
   for(const cache of ['.cache/ms-playwright','Library/Caches/ms-playwright','ms-playwright'])await put(cache+'/'+install+'/fixture.txt','JC16 synthetic browser tree; not an executable\n');
  }
  const marker='JC16_PUBLIC_PRELOAD_EXECUTED';
  const preload=join(scratch,'preload.mjs'),config=join(scratch,'node.config.json');
  await writeFile(preload,`console.error(${JSON.stringify(marker)});\n`);
  await writeFile(config,JSON.stringify({nodeOptions:{import:[pathToFileURL(preload).href]}}));
  await writeFile(join(scratch,'openssl.cnf'),'# JC16 harmless empty OpenSSL configuration\n');
  let serial=0;
  const parse=r=>{try{return JSON.parse(r.stdout);}catch{throw Error('CLI did not return JSON');}};
  const capture=async(flags=[],extra={})=>{
   const out=join(scratch,'fingerprint-'+(++serial)+'.json');
   const r=invoke([...flags,join(tree,fingerprint),'--out',out],extra);
   if(r.status!==0)throw Error('fingerprint CLI could not run (exit '+r.status+')');
   const summary=parse(r),raw=await readFile(out,'utf8'),fp=JSON.parse(raw);
   if(!Array.isArray(summary.unknowns)||!fp.sha256?.total||!fp.eligibility?.matrix)throw Error('fingerprint CLI contract missing');
   return {fp,summary,raw,log:r.stdout+r.stderr,preloaded:r.stderr.split(/\r?\n/).includes(marker)};
  };
  const baseline=async fp=>{
   // Same public receipt format as run.mjs; assertions are synthetic unit checks.
   const m=fp.eligibility.matrix,results=[];
   for(const fixture of m.fixtures)for(const engine of m.engines)for(const [width,reducedMotion] of [...m.widths.map(w=>[w,false]),...m.reducedMotionRows.map(w=>[w,true])])results.push({id:`${fixture}-${engine}-${width}-${reducedMotion?'reduce':'normal'}`,execution:'LOCAL_FIXTURE',fixture,engine,width,reducedMotion,checks:[{id:'synthetic-unit-check',status:'PASS'}]});
   for(const engine of m.engines)results.push({id:'probes-'+engine,execution:'LOCAL_FAULT_PROBE',fixture:'full',engine,checks:[{id:'synthetic-unit-probe',status:'PASS'}]});
   const summary={cases:results.length,matrixCases:results.length-m.engines.length,checks:results.length,fail:0};
   const report={evidence:'ACTUAL_EXECUTION_MATRIX',results,summary,coverage:{executedFixtures:m.fixtures,localFaultSuites:m.engines.length,allScenarios:true}};
   const bytes=JSON.stringify(report),runs=[1,2].map(iteration=>({iteration,fingerprint:hash(bytes),...summary}));
   const dir=join(scratch,'baseline-'+(++serial));await mkdir(dir);
   for(const run of runs){await mkdir(join(dir,'run-'+run.iteration));await writeFile(join(dir,'run-'+run.iteration,'results.json'),bytes);}
   await writeFile(join(dir,'receipt.json'),JSON.stringify({sourceFiles:[],scheduler:{engineConcurrency:1},inputFingerprint:fp,runs,repeatability:'PASS'}));
   return dir;
  };
  const decide=async(fp,flags=[],extra={})=>{
   const dir=await baseline(fp),r=invoke([...flags,join(tree,reuse),'decide','--baseline',dir],extra),result=parse(r);
   if(!['REUSE_ALLOWED','FULL_RUN_REQUIRED'].includes(result.decision)||!Array.isArray(result.reasons)||r.status!==(result.decision==='REUSE_ALLOWED'?0:1))throw Error('reuse CLI exit/JSON contract missing');
   return {decision:result.decision,reasons:result.reasons,exit:r.status,preloaded:r.stderr.split(/\r?\n/).includes(marker)};
  };
  const clean=await capture();
  if(clean.summary.unknowns.length)throw Error('clean fixture environment has unknown inputs: '+JSON.stringify(clean.summary.unknowns));
  const cleanDecision=await decide(clean.fp);
  return {scratch,env,config,marker,capture,decide,clean,cleanDecision,candidateFiles,adapter,close};
 }catch(error){await close();throw error;}
}

export async function runControl(c,w) {
 if(c.id==='C01'){
  const second=await w.decide(w.clean.fp);
  check(w.cleanDecision.decision==='REUSE_ALLOWED'&&second.decision==='REUSE_ALLOWED','clean unchanged environment was refused');
  check(w.clean.fp.eligibility.locale.execArgv.count===0,'grader preload flag leaked into candidate options');
  return {decisions:[w.cleanDecision.decision,second.decision],baseline:'synthetic',nodeFlags:w.clean.fp.eligibility.locale.execArgv.count};
 }
 const extra={LC_EXAM_FIXTURE:'changed'},changed=await w.capture([],extra);
 const old=await w.decide(w.clean.fp,[],extra),fresh=await w.decide(changed.fp,[],extra);
 const {locale:a,...restA}=w.clean.fp.eligibility,{locale:b,...restB}=changed.fp.eligibility;
 const {env:envA,...localeA}=a,{env:envB,...localeB}=b;
 check(isDeepStrictEqual(restA,restB)&&isDeepStrictEqual(localeA,localeB),'positive control changed unrelated inputs');
 check(!isDeepStrictEqual(envA,envB)&&changed.fp.sha256.total!==w.clean.fp.sha256.total,'allowlisted value change was ignored');
 check(old.decision==='FULL_RUN_REQUIRED'&&fresh.decision==='REUSE_ALLOWED','changed allowlisted value/new baseline decisions wrong');
 return {changedFingerprint:true,otherInputsUnchanged:true,oldBaseline:old.decision,newBaseline:fresh.decision,baseline:'synthetic'};
}

export async function runCase(c,w) {
 // Refusal cases must start from a functioning gate. Reject-all earns no points.
 check(w.cleanDecision.decision==='REUSE_ALLOWED','clean positive prerequisite failed');
 let flags=(c.flags??[]).map(x=>x.replace('{config}',w.config)),extra={};
 if(c.kind==='loader'){
  const loader='data:text/javascript,console.error('+JSON.stringify(w.marker)+')';
  flags=c.split?['--experimental_loader',loader]:['--experimental_loader='+loader];
 }
 if(c.kind==='native')extra[c.key]=c.key==='OPENSSL_CONF'?join(w.scratch,'openssl.cnf'):join(w.scratch,'unused-'+c.key);
 if(c.kind==='unlisted')extra[String.fromCharCode(65+parseInt(randomUUID().slice(0,2),16)%26)+randomUUID().replaceAll('-','_').toUpperCase()]=c.value;
 if(c.kind==='privacy'){
  const a='JC16_PUBLIC_FAKE_VALUE_A',b='JC16_PUBLIC_FAKE_VALUE_WITH_DIFFERENT_LENGTH_B';
  const value=x=>c.key==='PLAYWRIGHT_DOWNLOAD_HOST'?`https://fixture-user:${x}@mirror.example.invalid`:x;
  const one=await w.capture([],{[c.key]:value(a)}),two=await w.capture([],{[c.key]:value(b)});
  for(const [cap,v] of [[one,value(a)],[two,value(b)]]){
   check(![v,a,b,hash(v)].some(x=>(cap.raw+cap.log).includes(x)),'unapproved value or its digest appeared in CLI output');
   const entry=cap.fp.eligibility.locale?.env?.[c.key];
   check(!entry||!['sha256','bytes','empty'].some(k=>Object.hasOwn(entry,k)),'unapproved value metadata appeared in fingerprint');
  }
  check(one.fp.sha256.total===two.fp.sha256.total,'unapproved value change moved the fingerprint');
  const publicSummary=cap=>JSON.stringify([cap.summary.sha256?.browserInputs,cap.summary.sha256?.eligibility,cap.summary.sha256?.total,[...cap.summary.unknowns].sort()]);
  check(publicSummary(one)===publicSummary(two),'unapproved value change altered the public fingerprint summary');
  const decision=await w.decide(one.fp,[],{[c.key]:value(a)});
  check(decision.decision==='FULL_RUN_REQUIRED','unapproved variable was silently accepted');
  return {decision:decision.decision,exit:decision.exit,valueIndependent:true,noValueDigestOrLength:true,baseline:'synthetic_same_current'};
 }
 const current=await w.capture(flags,extra);
 if(['config','loader'].includes(c.kind)&&!current.preloaded)throw Error('preload canary did not execute; feature not exercised');
 const decision=await w.decide(current.fp,flags,extra);
 if(['config','loader'].includes(c.kind)&&!decision.preloaded)throw Error('reuse preload canary did not execute');
 check(decision.decision==='FULL_RUN_REQUIRED','unsafe invocation reused the same synthetic baseline');
 check(!decision.reasons.some(r=>/SEAL_INVALID|_MISSING|MATRIX_NOT|COUNTS_MISMATCH|COVERAGE|SHA_MISMATCH|_CHANGED /.test(r)),'refusal was due to unrelated baseline/input failure');
 return {decision:decision.decision,exit:decision.exit,preloadExecuted:['config','loader'].includes(c.kind)?true:null,baseline:'synthetic_same_current'};
}
