// IMAP-R023 reuse gate: baseline must be a full green two-round receipt sealed with the same fingerprint;
// REUSED_BASELINE receipts never count reused cases as executed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,rm,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { seal,sha256,FULL_MATRIX,SMOKE_MATRIX,matrixConfig,BROWSER_BUILDS,FONT_PATTERNS,execArgvManifest } from './fingerprint.mjs';
import { loadRunDirectory,decideReuse,reuseReceipt,verifySmoke,expectedMatrixCases,expectedFaultSuites } from './reuse.mjs';
import { coverageMetadata } from './metadata.mjs';
import { names } from './fixtures.mjs';

const input=name=>({files:[{path:'index.html',bytes:4,sha256:sha256(name)}],references:{local:[],missing:[],external:[]}});
const environment={sources:{files:[{path:'scripts/imap/e2e/run.mjs',bytes:1,sha256:sha256('run')}],missing:[],outsideRoot:[]},toolchain:{node:{node:'22.22.0'},playwright:{version:'1.59.1',sha256:'a'},playwrightCore:{version:'1.59.1',sha256:'b'},browsersJson:'c',installedModules:{files:1,bytes:1,sha256:'i'}},browsers:{chromium:{revision:'1217',browserVersion:'147',installDir:'chromium-1217',tree:{files:1,bytes:1,sha256:'d'}}},os:{platform:'linux',arch:'x64',kernel:'6.8',glibc:'2.39',osRelease:'e',packages:{count:1,sha256:'f'},cpu:{models:['x'],count:8}},fonts:{list:{count:1,sha256:'g'},fallback:{'sans-serif':['a']},fontconfig:{files:1,bytes:1,sha256:'h'}},locale:{intlLocale:'en-US',timeZone:'Asia/Taipei',calendar:'gregory',numberingSystem:'latn',env:{},execArgv:execArgvManifest([])}};
const fingerprint=(matrix,over={})=>seal({fixtures:Object.fromEntries(matrix.fixtures.map(n=>[n,input(n)]))},{...structuredClone(environment),...over,matrix});
environment.browsers=Object.fromEntries(BROWSER_BUILDS.map(name=>[name,structuredClone(environment.browsers.chromium)]));
environment.fonts.files=[{path:'/font.ttf',bytes:1,sha256:'font'}];environment.fonts.fallback=Object.fromEntries(FONT_PATTERNS.map(p=>[p,['/font.ttf|Font|Regular']]));
const FULL_FP=fingerprint(FULL_MATRIX);

function rows(matrix,{kind='LOCAL_FIXTURE'}={}) {
 const out=[];
 for(const fixture of matrix.fixtures)for(const engine of matrix.engines)for(const [width,reduce] of [...matrix.widths.map(w=>[w,false]),...matrix.reducedMotionRows.map(w=>[w,true])])
  out.push({id:`${fixture}-${engine}-${width}-${reduce?'reduce':'normal'}`,execution:kind,fixture,engine,width,reducedMotion:reduce,checks:[{id:'A3.font',status:'PASS',evidence:{}},{id:'runtime.console',status:'PASS',evidence:[]}]});
 if(matrix.fixtures.includes('full'))for(const engine of matrix.engines)out.push({id:`probes-${engine}`,execution:'LOCAL_FAULT_PROBE',fixture:'full',engine,checks:[{id:'status.fault',status:'PASS',evidence:{}}]});
 return out.sort((a,b)=>a.id.localeCompare(b.id));
}
// Writes receipt.json + run-N/results.json in run.mjs format; edit(report,iteration) mutates before hashing.
async function runDir(matrix,{fp,rounds=matrix.repeat,edit=()=>{},editReceipt=()=>{}}={}) {
 const dir=await mkdtemp(join(tmpdir(),'imap-reuse-')),runs=[];
 for(let iteration=1;iteration<=rounds;iteration++){
  const results=rows(matrix),summary={cases:results.length,matrixCases:results.filter(r=>r.execution!=='LOCAL_FAULT_PROBE').length,checks:results.reduce((n,r)=>n+r.checks.length,0),fail:0};
  const report={schema:'imap.e2e/v1',sourceFiles:[],evidence:'ACTUAL_EXECUTION_MATRIX',coverage:coverageMetadata(matrix.fixtures,results,names),summary,results};
  edit(report,iteration);report.summary.fail=report.results.reduce((n,r)=>n+r.checks.filter(c=>c.status==='FAIL').length,0);
  const bytes=JSON.stringify(report,null,2)+'\n';await mkdir(join(dir,'run-'+iteration));await writeFile(join(dir,'run-'+iteration,'results.json'),bytes);
  runs.push({iteration,fingerprint:sha256(bytes),...report.summary});
 }
 const receipt={sourceFiles:[],inputFingerprint:fp??fingerprint(matrix),scheduler:{engineConcurrency:1},runs,elapsedSeconds:1,repeatability:rounds===1?'NOT_CHECKED':runs.every(r=>r.fingerprint===runs[0].fingerprint)?'PASS':'FAIL'};
 editReceipt(receipt);await writeFile(join(dir,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');return dir;
}
const dirs=[];
const make=async(...a)=>{const d=await runDir(...a);dirs.push(d);return loadRunDirectory(d);};
test.after(()=>Promise.all(dirs.map(d=>rm(d,{recursive:true,force:true}))));

test('full green two-round baseline sealed with the same fingerprint may be reused',async()=>{
 const d=decideReuse({current:FULL_FP,baseline:await make(FULL_MATRIX,{fp:FULL_FP})});
 assert.deepEqual(d.reasons,[]);assert.equal(d.decision,'REUSE_ALLOWED');assert.equal(expectedMatrixCases(FULL_MATRIX),540);assert.equal(expectedFaultSuites(FULL_MATRIX),3);
});
const refusals=[
 ['baseline two different green rounds falsely claim PASS',{edit:(r,i)=>{if(i===2)r.results[0].checks[0].evidence={changed:true};},editReceipt:r=>{r.repeatability='PASS';}},/ROUNDS_SHA_DIFFER/],
 ['baseline duplicates a fault suite and drops another',{edit:r=>{const a=r.results.find(x=>x.id==='probes-firefox'),b=r.results.find(x=>x.id==='probes-webkit');Object.assign(b,structuredClone(a));}},/FAULT_IDS_MISMATCH/],
 ['baseline row metadata disagrees with its id',{edit:r=>{r.results[0].width=1921;}},/ROW_METADATA_MISMATCH/],
 ['baseline has a FAIL check',{edit:(r,i)=>{if(i===2)r.results[5].checks[0].status='FAIL';}},/FAIL count 1|NOT_ALL_PASS/],
 ['baseline receipt claims 0 FAIL but a row failed',{edit:(r,i)=>{if(i===1)r.results[0].checks[1].status='FAIL';},editReceipt:r=>{r.runs[0].fail=0;}},/NOT_ALL_PASS/],
 ['baseline repeatability not PASS',{editReceipt:r=>{r.repeatability='FAIL';}},/REPEATABILITY FAIL/],
 ['baseline only one round',{rounds:1,editReceipt:r=>{r.repeatability='PASS';}},/ROUNDS expected 2/],
 ['baseline matrix row missing (coverage 539)',{edit:r=>{r.results.splice(r.results.findIndex(x=>x.id==='tie-webkit-1440-normal'),1);}},/COVERAGE matrix rows 539/],
 ['baseline summary claims 540 over a 539-row results file',{edit:r=>{r.results.splice(10,1);r.summary.matrixCases=540;}},/COVERAGE matrix rows 539/],
 ['baseline fault suite missing',{edit:r=>{r.results=r.results.filter(x=>x.id!=='probes-firefox');}},/fault suites 2/],
 ['baseline row has no checks (empty green)',{edit:r=>{r.results[3].checks=[];}},/EMPTY_CHECKS/],
 ['baseline contains remote rows',{edit:r=>{r.results[0].execution='REMOTE_FIXTURE';}},/EXECUTION_KIND/],
 ['baseline receipt lacks inputFingerprint (pre-R023 receipt)',{editReceipt:r=>{delete r.inputFingerprint;}},/RECEIPT_FIELD_MISSING inputFingerprint/],
 ['baseline receipt lacks runs',{editReceipt:r=>{delete r.runs;}},/RECEIPT_FIELD_MISSING runs/],
 ['baseline receipt lacks repeatability',{editReceipt:r=>{delete r.repeatability;}},/RECEIPT_FIELD_MISSING repeatability/],
 ['baseline results edited after receipt',{editReceipt:r=>{r.runs[1].fingerprint='0'.repeat(64);}},/RESULTS_SHA_MISMATCH/],
 ['baseline fingerprint tampered',{fp:{...FULL_FP,sha256:{...FULL_FP.sha256,total:'0'.repeat(64)}}},/FINGERPRINT_SEAL_INVALID/],
 ['baseline sealed on a smaller matrix',{fp:fingerprint(matrixConfig({...FULL_MATRIX,widths:[375,1440]}))},/MATRIX|ELIGIBILITY_CHANGED/],
 ['baseline environment differs (browser build)',{fp:fingerprint(FULL_MATRIX,{browsers:{chromium:{...environment.browsers.chromium,tree:{files:1,bytes:1,sha256:'z'}}}})},/ELIGIBILITY_CHANGED browsers\.chromium\.tree\.sha256/],
 ['baseline browser inputs differ',{fp:seal({fixtures:{...FULL_FP.browserInputs.fixtures,tie:input('tie2')}},FULL_FP.eligibility)},/BROWSER_INPUTS_CHANGED fixtures\.tie/],
];
for(const [name,options,pattern] of refusals)test('FULL_RUN_REQUIRED: '+name,async()=>{
 const d=decideReuse({current:FULL_FP,baseline:await make(FULL_MATRIX,{fp:FULL_FP,...options})});
 assert.equal(d.decision,'FULL_RUN_REQUIRED');assert.ok(d.reasons.some(r=>pattern.test(r)),d.reasons.join('\n'));
});
test('FULL_RUN_REQUIRED: missing baseline directory or receipt',async()=>{
 const empty=await mkdtemp(join(tmpdir(),'imap-reuse-'));dirs.push(empty);
 const d=decideReuse({current:FULL_FP,baseline:await loadRunDirectory(empty)});assert.equal(d.decision,'FULL_RUN_REQUIRED');assert.ok(d.reasons.includes('baseline: RECEIPT_MISSING'));
 assert.equal(decideReuse({current:FULL_FP,baseline:null}).decision,'FULL_RUN_REQUIRED');
});
test('FULL_RUN_REQUIRED: current fingerprint computed on a reduced matrix or with unknowns',async()=>{
 const baseline=await make(FULL_MATRIX,{fp:FULL_FP});
 assert.match(decideReuse({current:fingerprint(matrixConfig({...FULL_MATRIX,repeat:1})),baseline}).reasons.join('\n'),/MATRIX_NOT_FULL repeat/);
 const unknown=fingerprint(FULL_MATRIX,{os:{...environment.os,glibc:null}});
 assert.match(decideReuse({current:unknown,baseline:await make(FULL_MATRIX,{fp:unknown})}).reasons.join('\n'),/UNKNOWN eligibility\.os\.glibc/);
});

test('REUSED_BASELINE receipt records baseline SHA, conditions and only the smoke cases as executed',async()=>{
 const baselineDir=await runDir(FULL_MATRIX,{fp:FULL_FP});dirs.push(baselineDir);
 const baseline=await loadRunDirectory(baselineDir),smoke=await make(SMOKE_MATRIX,{fp:fingerprint(SMOKE_MATRIX)});
 const r=reuseReceipt({current:FULL_FP,baseline,smoke,now:new Date('2026-10-15T01:00:00Z')});
 assert.deepEqual(r.reasons,[]);assert.equal(r.evidence,'REUSED_BASELINE');
 assert.equal(r.baseline.receiptSha256,sha256(await readFile(join(baselineDir,'receipt.json'))));
 assert.equal(r.baseline.fingerprint.total,FULL_FP.sha256.total);assert.equal(r.currentFingerprint.total,FULL_FP.sha256.total);
 // 3 engines x (2 widths + 390 reduce) x 3 fixtures; reused 540 stays outside executed counts.
 assert.equal(r.executed.matrixCases,27);assert.equal(r.executed.faultSuites,3);assert.equal(r.executed.fail,0);
 assert.deepEqual(r.executed.matrix,{engines:['chromium','firefox','webkit'],widths:[375,1440],reducedMotionRows:[390],fixtures:['full','early-snapshot','all-negative'],repeat:1});
 assert.equal(r.reused.matrixCasesPerRound,540);assert.equal(r.reused.countedAsExecuted,false);
 assert.notEqual(r.executed.matrixCases,27+540);assert.equal(r.executed.matrixCases+r.executed.faultSuites,30);
 assert.ok(r.pending.some(p=>p.includes('遠端')));assert.match(r.statement,/不代表瀏覽器行為不可能不同/);assert.doesNotMatch(r.statement,/不可能不同。|行為相同/);
});
const smokeRefusals=[
 ['smoke has a FAIL',{edit:r=>{r.results[0].checks[0].status='FAIL';}},/smoke run-1: (FAIL count|NOT_ALL_PASS)/],
 ['smoke dropped a width',{fp:undefined,matrix:matrixConfig({...SMOKE_MATRIX,widths:[375]})},/smoke: MATRIX|COVERAGE/],
 ['smoke ran on another environment',{fp:fingerprint(SMOKE_MATRIX,{locale:{...environment.locale,timeZone:'UTC'}})},/SMOKE_ENVIRONMENT_DIFFERS locale\.timeZone/],
 ['smoke served different fixture bytes',{fp:seal({fixtures:{full:input('other'),'early-snapshot':input('early-snapshot'),'all-negative':input('all-negative')}},{...structuredClone(environment),matrix:SMOKE_MATRIX})},/SMOKE_BROWSER_INPUT_DIFFERS full/],
 ['smoke receipt missing fingerprint',{editReceipt:r=>{delete r.inputFingerprint;}},/smoke: RECEIPT_FIELD_MISSING inputFingerprint/],
];
for(const [name,{matrix=SMOKE_MATRIX,...options},pattern] of smokeRefusals)test('no REUSED_BASELINE when '+name,async()=>{
 const baseline=await make(FULL_MATRIX,{fp:FULL_FP}),smoke=await make(matrix,{fp:options.fp??fingerprint(matrix),...options});
 assert.ok(verifySmoke({current:FULL_FP,smoke}).some(r=>pattern.test(r)),verifySmoke({current:FULL_FP,smoke}).join('\n'));
 const r=reuseReceipt({current:FULL_FP,baseline,smoke});assert.equal(r.evidence,'FULL_RUN_REQUIRED');assert.equal(r.reused,null);
});
test('no REUSED_BASELINE when baseline is not green even if smoke is green',async()=>{
 const baseline=await make(FULL_MATRIX,{fp:FULL_FP,edit:(r,i)=>{if(i===1)r.results[7].checks[0].status='FAIL';}}),smoke=await make(SMOKE_MATRIX,{fp:fingerprint(SMOKE_MATRIX)});
 const r=reuseReceipt({current:FULL_FP,baseline,smoke});assert.equal(r.evidence,'FULL_RUN_REQUIRED');assert.equal(r.reused,null);assert.equal(r.executed.matrixCases,27);
});

test('sealed empty manifests and missing environment categories are unknown, not equal evidence',async()=>{
 for(const change of [fp=>{fp.eligibility={matrix:FULL_MATRIX};},fp=>{fp.browserInputs.fixtures={};},fp=>{fp.eligibility.sources.files=[];},fp=>{delete fp.eligibility.browsers.webkit;},fp=>{delete fp.eligibility.fonts.files;}]){
  const parts=structuredClone(FULL_FP);change(parts);const current=seal(parts.browserInputs,parts.eligibility);
  const result=decideReuse({current,baseline:await make(FULL_MATRIX,{fp:current})});assert.equal(result.decision,'FULL_RUN_REQUIRED');assert.ok(result.reasons.some(r=>r.startsWith('current: UNKNOWN')));
 }
});

test('null and scalar receipts refuse reuse instead of producing an empty green gate',async()=>{
 for(const receipt of [null,false,0,'receipt',[]]){
  const dir=await mkdtemp(join(tmpdir(),'imap-reuse-invalid-'));dirs.push(dir);await writeFile(join(dir,'receipt.json'),JSON.stringify(receipt));
  const result=decideReuse({current:FULL_FP,baseline:await loadRunDirectory(dir)});assert.equal(result.decision,'FULL_RUN_REQUIRED');assert.ok(result.reasons.some(x=>x.includes('RECEIPT_NOT_OBJECT')));
 }
});

test('CLI --fingerprint cannot substitute an old sealed snapshot for the live checkout',async()=>{
 const baseline=await runDir(FULL_MATRIX,{fp:FULL_FP});dirs.push(baseline);
 const imported=join(baseline,'old-fingerprint.json');await writeFile(imported,JSON.stringify(FULL_FP));
 const child=spawnSync(process.execPath,['scripts/imap/e2e/reuse.mjs','decide','--baseline',baseline,'--fingerprint',imported],{cwd:join(import.meta.dirname,'../../..'),encoding:'utf8',maxBuffer:16*1024*1024});
 assert.equal(child.status,1,child.stderr);const result=JSON.parse(child.stdout);
 assert.equal(result.decision,'FULL_RUN_REQUIRED');assert.ok(result.reasons.includes('IMPORTED_FINGERPRINT_DIFFERS_FROM_CURRENT'),result.reasons.join('\n'));
 assert.notEqual(result.currentFingerprint,FULL_FP.sha256.total);
});
