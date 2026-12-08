import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runLive } from './runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/run-live.mjs';
import { assemble } from './runtime-v2-payload/lecture/新手投資講座/industry-map/pipeline/assemble.mjs';
const rootDir=new URL('./runtime-v2-payload/',import.meta.url);
const judgment=new URL('lecture/新手投資講座/industry-map/research/judgment/2026-10-09-selector-test.json',rootDir);
const original=JSON.parse(await readFile(new URL('lecture/新手投資講座/industry-map/research/judgment/2026-10-09-b.json',rootDir)));
const results=[];
process.env.IMAP_FINMIND_ENV_FILE='/nonexistent/imap-test-no-credential';
try {
 for (const [id,expected] of [['2026-10-09-b','FINMIND_CREDENTIAL_UNAVAILABLE'],['2026-10-09-selector-test','FINMIND_CREDENTIAL_UNAVAILABLE'],['../outside','G-ENG-02']]) {
  if(id.endsWith('selector-test')) await writeFile(judgment,JSON.stringify({...original,bundleId:id}));
  const root=await mkdtemp(join(tmpdir(),'imap-selector-'));
  try {
   const r=await runLive({root,runDate:'2026-10-09',evaluationDate:'2026-10-08',preview:true,judgmentBundleId:id});
   if(r.reasonCode!==expected || r.finmind.actualCalls!==0)throw new Error('selector boundary failed');
   results.push({id,result:r.reasonCode,actualCalls:0,pass:true});
  } finally {await rm(root,{recursive:true,force:true});}
 }
 const input=JSON.parse(await readFile('/home/chenkuichen/.local/share/jcv-imap/calculations/20261008-0000-989c3048/inputs.json'));
 input.root=rootDir.pathname;const actual=assemble(input).packet.packet;const baseline=JSON.parse(await readFile(new URL('./first-packet.json',import.meta.url)));
 for(const row of actual.directions)for(const field of ['scores','close','valuation','seat'])if(JSON.stringify(row[field])!==JSON.stringify(baseline.directions.find(d=>d.directionId===row.directionId)[field]))throw new Error('score regression');
 results.push({test:'20-direction-default-b-regression',pass:true});
 console.log(JSON.stringify({status:'PASS_LOCAL_SELECTOR_NOT_NEW_JUDGMENT_APPROVAL',results},null,2));
} finally {await rm(judgment,{force:true});}
