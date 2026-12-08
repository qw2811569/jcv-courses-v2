#!/usr/bin/env node
// Validate recorded computed DOM dimensions and coverage without re-rendering pages.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const [directory,output]=process.argv.slice(2);if(!directory||!output)throw Error('Usage: audit-results.mjs MATRIX_DIR OUTPUT.json');
const root=resolve(directory),receipt=JSON.parse(await readFile(join(root,'receipt.json')));const checks=[];
const add=(id,pass,evidence)=>checks.push({id,status:pass?'PASS':'FAIL',evidence});
add('matrix.two-identical-rounds',receipt.runs.length===2&&receipt.repeatability==='PASS'&&receipt.runs.every(r=>r.fail===0),receipt.runs);
for(const run of receipt.runs){
 const bytes=await readFile(join(root,'run-'+run.iteration,'results.json')),report=JSON.parse(bytes);
 add('round-'+run.iteration+'.source-fingerprint',createHash('sha256').update(bytes).digest('hex')===run.fingerprint,{fingerprint:run.fingerprint});
 add('round-'+run.iteration+'.coverage',report.summary.matrixCases===540&&report.coverage.allScenarios&&report.coverage.localFaultSuites===3&&report.coverage.executedFixtures.length===18,report.coverage);
 for(const row of report.results.filter(r=>r.execution!=='LOCAL_FAULT_PROBE')){
  const evidence=id=>row.checks.find(c=>c.id===id)?.evidence;
  const g2=evidence('G2.proportion'),e1=evidence('E1.proportion');
  add(row.id+'.G2.max-width-360',Number.isFinite(g2?.width)&&g2.width<=360.01,{width:g2?.width});
  add(row.id+'.E1.max-height-420',Number.isFinite(e1?.height)&&e1.height<=420.01,{height:e1?.height});
 }
}
const result={schema:'imap.e2e-recorded-dimensions/v1',matrixDirectory:root,checks:checks.length,fail:checks.filter(r=>r.status==='FAIL').length,results:checks};
await writeFile(resolve(output),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({checks:result.checks,fail:result.fail}));process.exitCode=result.fail?1:0;
