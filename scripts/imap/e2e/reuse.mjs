#!/usr/bin/env node
// IMAP-R023 reuse gate. A full two-round PASS baseline may stand in for the full matrix only when the
// current fingerprint equals the one sealed in that baseline receipt. Reused cases are never executed cases;
// smoke + remote staging acceptance still run. Equal fingerprints do not prove identical browser behaviour.
import { readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha256,verifySeal,unknowns,differences,stable,computeFingerprint,FULL_MATRIX,SMOKE_MATRIX,FULL_FIXTURES } from './fingerprint.mjs';

export const REUSE_SCHEMA='imap.e2e-reuse/v1';
export const REQUIRED_RECEIPT_FIELDS=['sourceFiles','scheduler','runs','repeatability','inputFingerprint'];
const LOCAL_KINDS=['LOCAL_FIXTURE','LOCAL_FAULT_PROBE'];
export const expectedMatrixCases=m=>m.engines.length*(m.widths.length+m.reducedMotionRows.length)*m.fixtures.length;
export const expectedFaultSuites=m=>m.fixtures.includes('full')?m.engines.length:0;
const expectedIds=m=>m.fixtures.flatMap(f=>m.engines.flatMap(e=>[...m.widths.map(w=>`${f}-${e}-${w}-normal`),...m.reducedMotionRows.map(w=>`${f}-${e}-${w}-reduce`)])).sort();

// Reads receipt.json + run-N/results.json exactly as run.mjs writes them.
export async function loadRunDirectory(dir) {
 const root=resolve(dir),out={dir:root,receipt:null,receiptSha256:null,runs:[],errors:[]};
 let bytes;try{bytes=await readFile(join(root,'receipt.json'));}catch{out.errors.push('RECEIPT_MISSING');return out;}
 out.receiptSha256=sha256(bytes);
 try{out.receipt=JSON.parse(bytes);}catch{out.errors.push('RECEIPT_NOT_JSON');return out;}
 if(!out.receipt||typeof out.receipt!=='object'||Array.isArray(out.receipt)){out.errors.push('RECEIPT_NOT_OBJECT');return out;}
 for(const run of Array.isArray(out.receipt.runs)?out.receipt.runs:[]){
  let results;try{results=await readFile(join(root,'run-'+run.iteration,'results.json'));}catch{out.errors.push('RESULTS_MISSING run-'+run.iteration);continue;}
  let report=null;try{report=JSON.parse(results);}catch{out.errors.push('RESULTS_NOT_JSON run-'+run.iteration);}
  out.runs.push({iteration:run.iteration,sha256:sha256(results),report});
 }
 return out;
}

// Shared verification of a run directory against the matrix it claims; returns failed condition reasons.
function verifyRun(loaded,matrix,label,{rounds}) {
 const reasons=[],r=loaded.receipt;
 for(const e of loaded.errors??[])reasons.push(`${label}: ${e}`);
 if(!r||typeof r!=='object'||Array.isArray(r)){reasons.push(`${label}: RECEIPT_NOT_OBJECT`);return reasons;}
 for(const k of REQUIRED_RECEIPT_FIELDS)if(!(k in r)||r[k]===null||r[k]===undefined)reasons.push(`${label}: RECEIPT_FIELD_MISSING ${k}`);
 if(!Array.isArray(r.runs)||r.runs.length!==rounds||r.runs.some((x,i)=>x.iteration!==i+1))reasons.push(`${label}: ROUNDS expected ${rounds}, got ${Array.isArray(r.runs)?r.runs.length:'none'}`);
 if(rounds>1&&r.repeatability!=='PASS')reasons.push(`${label}: REPEATABILITY ${r.repeatability}`);
 if(rounds===1&&r.repeatability!=='NOT_CHECKED')reasons.push(`${label}: REPEATABILITY expected NOT_CHECKED for one round, got ${r.repeatability}`);
 const ids=expectedIds(matrix),faults=expectedFaultSuites(matrix);
 if(rounds>1&&Array.isArray(r.runs)&&new Set(r.runs.map(x=>x.fingerprint)).size!==1)reasons.push(`${label}: ROUNDS_SHA_DIFFER`);
 for(const run of Array.isArray(r.runs)?r.runs:[]){
  const tag=`${label} run-${run.iteration}`,file=(loaded.runs??[]).find(x=>x.iteration===run.iteration);
  if(!(run.fail===0))reasons.push(`${tag}: FAIL count ${run.fail}`);
  if(!file){reasons.push(`${tag}: RESULTS_MISSING`);continue;}
  if(file.sha256!==run.fingerprint)reasons.push(`${tag}: RESULTS_SHA_MISMATCH`);
  const report=file.report;if(!report){reasons.push(`${tag}: RESULTS_NOT_JSON`);continue;}
  if(report.evidence!=='ACTUAL_EXECUTION_MATRIX')reasons.push(`${tag}: EVIDENCE ${report.evidence}`);
  const rows=Array.isArray(report.results)?report.results:[];
  const matrixRows=rows.filter(x=>x.execution!=='LOCAL_FAULT_PROBE'),probeRows=rows.filter(x=>x.execution==='LOCAL_FAULT_PROBE');
  // Recount from rows; summary/coverage claims are cross-checked, never trusted alone.
  if(stable(matrixRows.map(x=>x.id).sort())!==stable(ids))reasons.push(`${tag}: COVERAGE matrix rows ${matrixRows.length}, expected ${ids.length}`);
  if(stable(probeRows.map(x=>x.id).sort())!==stable(matrix.fixtures.includes('full')?matrix.engines.map(e=>'probes-'+e).sort():[]))reasons.push(`${tag}: FAULT_IDS_MISMATCH`);
  if(probeRows.length!==faults)reasons.push(`${tag}: COVERAGE fault suites ${probeRows.length}, expected ${faults}`);
  if(report.summary?.matrixCases!==ids.length||report.summary?.fail!==0)reasons.push(`${tag}: SUMMARY ${JSON.stringify(report.summary??null)}`);
  const cov=report.coverage??{};
  if(stable([...(cov.executedFixtures??[])].sort())!==stable([...matrix.fixtures].sort())||cov.localFaultSuites!==faults)reasons.push(`${tag}: COVERAGE_METADATA ${JSON.stringify(cov)}`);
  if(stable(matrix.fixtures.slice().sort())===stable(FULL_FIXTURES.slice().sort())&&cov.allScenarios!==true)reasons.push(`${tag}: COVERAGE allScenarios false`);
  const kinds=[...new Set(rows.map(x=>x.execution))];if(kinds.some(k=>!LOCAL_KINDS.includes(k)))reasons.push(`${tag}: EXECUTION_KIND ${kinds.join(',')}`);
  for(const row of rows){
   const expected=row.execution==='LOCAL_FAULT_PROBE'?`probes-${row.engine}`:`${row.fixture}-${row.engine}-${row.width}-${row.reducedMotion?'reduce':'normal'}`;
   if(row.id!==expected||!matrix.engines.includes(row.engine)||!matrix.fixtures.includes(row.fixture))reasons.push(`${tag}: ROW_METADATA_MISMATCH ${row.id}`);
  }
  const checks=rows.flatMap(row=>Array.isArray(row.checks)?row.checks:[]);
  if(report.summary?.cases!==rows.length||report.summary?.checks!==checks.length||run.cases!==rows.length||run.matrixCases!==matrixRows.length||run.checks!==checks.length)reasons.push(`${tag}: COUNTS_MISMATCH`);
  const empty=rows.filter(x=>!Array.isArray(x.checks)||!x.checks.length).map(x=>x.id),failed=rows.filter(x=>(x.checks??[]).some(c=>c.status!=='PASS')).map(x=>x.id);
  if(empty.length)reasons.push(`${tag}: EMPTY_CHECKS ${empty.slice(0,5).join(',')}`);
  if(failed.length)reasons.push(`${tag}: NOT_ALL_PASS ${failed.slice(0,5).join(',')}`);
 }
 const fp=r.inputFingerprint;
 if(fp){
  if(!verifySeal(fp))reasons.push(`${label}: FINGERPRINT_SEAL_INVALID`);
  else for(const u of unknowns(fp))reasons.push(`${label}: ${u}`);
  if(fp.eligibility&&stable(fp.eligibility.matrix)!==stable(matrix))reasons.push(`${label}: MATRIX ${differences(fp.eligibility.matrix,matrix).join(', ')}`);
 }
 return reasons;
}

// current: fingerprint computed now with the full-matrix config. baseline: loadRunDirectory() of a full run.
export function decideReuse({current,baseline,currentEvidenceReasons=[]}) {
 const reasons=[...currentEvidenceReasons];
 if(!current||!verifySeal(current))reasons.push('CURRENT_FINGERPRINT_SEAL_INVALID');
 else{for(const u of unknowns(current))reasons.push('current: '+u);if(stable(current.eligibility.matrix)!==stable(FULL_MATRIX))reasons.push('current: MATRIX_NOT_FULL '+differences(current.eligibility.matrix,FULL_MATRIX).join(', '));}
 if(!baseline)reasons.push('BASELINE_MISSING');
 else{
  reasons.push(...verifyRun(baseline,FULL_MATRIX,'baseline',{rounds:2}));
  const b=baseline.receipt?.inputFingerprint;
  if(b&&current&&verifySeal(b)&&verifySeal(current)){
   if(b.sha256.browserInputs!==current.sha256.browserInputs)reasons.push('BROWSER_INPUTS_CHANGED '+differences(current.browserInputs,b.browserInputs).join(', '));
   if(b.sha256.eligibility!==current.sha256.eligibility)reasons.push('ELIGIBILITY_CHANGED '+differences(current.eligibility,b.eligibility).join(', '));
   if(b.sha256.total!==current.sha256.total&&!reasons.some(x=>/_CHANGED /.test(x)))reasons.push('TOTAL_FINGERPRINT_CHANGED');
  }
 }
 return {decision:reasons.length?'FULL_RUN_REQUIRED':'REUSE_ALLOWED',reasons,baselineReceiptSha256:baseline?.receiptSha256??null,currentFingerprint:current?.sha256?.total??null,baselineFingerprint:baseline?.receipt?.inputFingerprint?.sha256?.total??null};
}

// Smoke must be the defined smoke matrix, one green round, on the same inputs/environment as the current fingerprint.
export function verifySmoke({current,smoke}) {
 const reasons=[];if(!smoke)return ['SMOKE_MISSING'];
 reasons.push(...verifyRun(smoke,SMOKE_MATRIX,'smoke',{rounds:1}));
 const s=smoke.receipt?.inputFingerprint;
 if(s&&current&&verifySeal(s)&&verifySeal(current)){
  const {matrix:_a,...se}=s.eligibility,{matrix:_b,...ce}=current.eligibility;
  if(stable(se)!==stable(ce))reasons.push('SMOKE_ENVIRONMENT_DIFFERS '+differences(ce,se).join(', '));
  for(const name of SMOKE_MATRIX.fixtures)if(stable(s.browserInputs.fixtures?.[name])!==stable(current.browserInputs.fixtures?.[name]))reasons.push('SMOKE_BROWSER_INPUT_DIFFERS '+name);
 }
 return reasons;
}

// Actually executed smoke matrix as sealed in its receipt (not the definition), so a refused receipt stays truthful.
const executedMatrixOf=smoke=>{const m=smoke?.receipt?.inputFingerprint?.eligibility?.matrix;return m?{engines:m.engines,widths:m.widths,reducedMotionRows:m.reducedMotionRows,fixtures:m.fixtures,repeat:m.repeat}:null;};
export function reuseReceipt({current,baseline,smoke,now=new Date(),currentEvidenceReasons=[]}) {
 const decision=decideReuse({current,baseline,currentEvidenceReasons}),smokeReasons=verifySmoke({current,smoke});
 const reasons=[...decision.reasons,...smokeReasons],allowed=!reasons.length;
 const rows=smoke?.runs?.[0]?.report?.results??[],executedMatrix=rows.filter(r=>r.execution!=='LOCAL_FAULT_PROBE').length,executedFaults=rows.filter(r=>r.execution==='LOCAL_FAULT_PROBE').length;
 const baselineRun=baseline?.runs?.[0]?.report;
 return {
  schema:REUSE_SCHEMA,
  evidence:allowed?'REUSED_BASELINE':'FULL_RUN_REQUIRED',
  decision:allowed?'REUSE_ALLOWED':'FULL_RUN_REQUIRED',
  reasons,
  clockUTC:now.toISOString(),
  statement:allowed?'完整瀏覽器矩陣沿用自下列基線：本次輸入指紋與基線收據封存的指紋逐項相同。這是「輸入未變」的證據，不代表瀏覽器行為不可能不同；本次實跑只有煙霧測試，測試機遠端驗收仍須另跑。':'本次不允許沿用完整基線；原因見 reasons，reused 為 null。executed 只列已讀到的煙霧結果，不代表驗收通過。',
  baseline:{receiptSha256:baseline?.receiptSha256??null,resultsSha256:(baseline?.runs??[]).map(r=>({iteration:r.iteration,sha256:r.sha256})),fingerprint:baseline?.receipt?.inputFingerprint?.sha256??null,rounds:baseline?.receipt?.runs?.length??0,repeatability:baseline?.receipt?.repeatability??null,matrixCasesPerRound:baselineRun?.summary?.matrixCases??null,faultSuitesPerRound:baselineRun?.coverage?.localFaultSuites??null},
  conditions:{fingerprintEqual:'browserInputs＋eligibility（sources、toolchain、browsers、os、fonts、locale、matrix）逐項相同',baselineAllGreen:'兩輪 0 FAIL、repeatability PASS、results SHA 相符',baselineCoverage:`每輪 ${expectedMatrixCases(FULL_MATRIX)} 組＋${expectedFaultSuites(FULL_MATRIX)} 故障 suite，逐列重數`,noUnknown:'無 null／缺檔／外部資源',smokeGreen:'煙霧矩陣一輪 0 FAIL，環境與 fixture 輸入同本次指紋'},
  currentFingerprint:current?.sha256??null,
  executed:{kind:'SMOKE',receiptSha256:smoke?.receiptSha256??null,resultsSha256:smoke?.runs?.[0]?.sha256??null,matrix:executedMatrixOf(smoke),matrixCases:executedMatrix,faultSuites:executedFaults,checks:rows.reduce((n,r)=>n+(r.checks?.length??0),0),fail:rows.reduce((n,r)=>n+(r.checks??[]).filter(c=>c.status!=='PASS').length,0)},
  reused:allowed?{matrixCasesPerRound:expectedMatrixCases(FULL_MATRIX),rounds:2,faultSuitesPerRound:expectedFaultSuites(FULL_MATRIX),countedAsExecuted:false}:null,
  pending:['測試機遠端驗收（REMOTE_FIXTURE 具名 fixtures＋REMOTE_CURRENT）'],
 };
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,...argv]=process.argv.slice(2),value=k=>argv.includes(k)?argv[argv.indexOf(k)+1]:undefined;
 if(!['decide','receipt'].includes(mode)||!value('--baseline')||mode==='receipt'&&(!value('--smoke')||!value('--out'))){console.error('Usage: reuse.mjs decide --baseline FULL_DIR [--fingerprint FILE]\n       reuse.mjs receipt --baseline FULL_DIR --smoke SMOKE_DIR --out FILE [--fingerprint FILE]');process.exit(2);}
 // --fingerprint is comparison evidence only. It can never replace the live
 // fingerprint of this checkout and process environment.
 const current=await computeFingerprint(),currentEvidenceReasons=[];
 if(value('--fingerprint')){
  let imported=null;try{imported=JSON.parse(await readFile(resolve(value('--fingerprint'))));}catch{currentEvidenceReasons.push('IMPORTED_FINGERPRINT_UNREADABLE');}
  if(imported&&(!verifySeal(imported)||imported.sha256.total!==current.sha256.total))currentEvidenceReasons.push('IMPORTED_FINGERPRINT_DIFFERS_FROM_CURRENT');
 }
 const baseline=await loadRunDirectory(value('--baseline'));
 if(mode==='decide'){const d=decideReuse({current,baseline,currentEvidenceReasons});console.log(JSON.stringify(d,null,2));process.exitCode=d.decision==='REUSE_ALLOWED'?0:1;}
 else{const r=reuseReceipt({current,baseline,smoke:await loadRunDirectory(value('--smoke')),currentEvidenceReasons});await writeFile(resolve(value('--out')),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({evidence:r.evidence,reasons:r.reasons,executed:r.executed}));process.exitCode=r.evidence==='REUSED_BASELINE'?0:1;}
}
