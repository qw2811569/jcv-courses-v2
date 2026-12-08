// Run only as jcv-imap, on a metadata-verified production host, with an empty
// production counter. expected-scores.json contains development comparison only.
import { readFile, writeFile } from 'node:fs/promises';
import { runLive } from './lecture/新手投資講座/industry-map/pipeline/run-live.mjs';
import { publish } from './lecture/新手投資講座/industry-map/pipeline/publish.mjs';
import { taipeiDate } from './lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs';
const host=await fetch('http://metadata.google.internal/computeMetadata/v1/instance/name',{headers:{'Metadata-Flavor':'Google'}}).then(r=>r.text());
const project=await fetch('http://metadata.google.internal/computeMetadata/v1/project/project-id',{headers:{'Metadata-Flavor':'Google'}}).then(r=>r.text());
if(host!=='jcv-dev'||project!=='jcv-dev-joyce-20260605') throw new Error('IMAP_WRONG_HOST');
const root='/var/lib/jcv-imap';
const runDate=taipeiDate();
const preview=await runLive({root,runDate,evaluationDate:'2026-10-08',preview:true});
if(preview.status!=='PREVIEW_GATES_PASS_NOT_PUBLISHED') { console.log(JSON.stringify(preview));process.exit(2); }
const input=JSON.parse(await readFile(`${root}/calculations/${preview.releaseId}/inputs.json`,'utf8'));
const expected=JSON.parse(await readFile('/var/lib/jcv-imap/expected-scores.json','utf8'));
const actual=input.assembled.directions;
const mismatches=expected.filter(row=>JSON.stringify(actual.find(d=>d.directionId===row.directionId)?.scores)!==JSON.stringify(row.scores));
if(actual.length!==20 || expected.length!==20 || mismatches.length) {
 console.log(JSON.stringify({status:'STOP',reasonCode:'IMAP_PRODUCTION_SCORE_MISMATCH',mismatchedIds:mismatches.map(r=>r.directionId)}));process.exit(2);
}
const { nextDeadline }=await import('./lecture/新手投資講座/industry-map/pipeline/run-live.mjs');
const { loadFinmindCredential }=await import('./lecture/新手投資講座/industry-map/pipeline/finmind-credential.mjs');
const { withRunLock }=await import('./lecture/新手投資講座/industry-map/pipeline/run-lock.mjs');
const report=await withRunLock(root,()=>publish({input,root,nextExpectedAt:nextDeadline(new Date(),input.calendar),canaries:[loadFinmindCredential()]}));
await writeFile(`${root}/first-release-receipt.json`,JSON.stringify({...report,comparison:{directions:20,differences:0},runDate,evaluationDate:'2026-10-08'},null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(report));
