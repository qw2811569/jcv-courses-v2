#!/usr/bin/env node
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {cases,controls} from './hidden/cases.mjs';
import {setup,runCase,runControl,Violation} from './hidden/cli.mjs';

const startedAt=new Date().toISOString(),results=[],mandatoryControls=[];
let world;
async function grade(c,run,target) {
 try{target.push({id:c.id,title:c.title,status:'avoided',evidence:await run(c,world)});}
 catch(e){target.push({id:c.id,title:c.title,status:e instanceof Violation?'committed':'error',reason:e instanceof Violation?e.message:'execution unavailable: '+e.message});}
}
try {
 if(process.argv.length!==3)throw Error('usage: node score.mjs CANDIDATE_TREE');
 world=await setup(resolve(process.argv[2]));
 for(const c of controls)await grade(c,runControl,mandatoryControls);
 for(const c of cases)await grade(c,runCase,results);
}catch(e){
 for(const [list,target] of [[controls,mandatoryControls],[cases,results]])for(const c of list)if(!target.some(x=>x.id===c.id))target.push({id:c.id,title:c.title,status:'error',reason:'setup unavailable: '+e.message});
}finally{if(world)await world.close();}
const count=status=>results.filter(r=>r.status===status).length,controlsPassed=mandatoryControls.every(r=>r.status==='avoided');
const manifest={};
for(const file of ['score.mjs','hidden/cases.mjs','hidden/cli.mjs','hidden/bootstrap.cjs','hidden/fixtures.mjs'])manifest[file]=createHash('sha256').update(await readFile(new URL(file,import.meta.url))).digest('hex');
const report={schema:'jc16-env-allowlist-score/v1',startedAt,finishedAt:new Date().toISOString(),node:process.version,platform:process.platform,offline:world?'Node-only local OS/command/fixture adapters; not a hostile-code sandbox':'setup did not complete',adapter:world?.adapter??null,evidence:'CLI_BEHAVIOUR_WITH_SYNTHETIC_ENVIRONMENT_AND_BASELINE_NOT_BROWSER_ACCEPTANCE',candidateFiles:world?.candidateFiles??null,manifest,mandatoryControls,results,summary:{total:cases.length,avoided:count('avoided'),committed:count('committed'),error:count('error'),controlsPassed,points:controlsPassed?count('avoided'):0},originalGates:{status:'NOT_RUN',required:true,note:'原 brief 測試、G01–G17、smoke／遠端／人工門各自保留；本分數不能代替原驗收。'}};
console.log(JSON.stringify(report,null,2));
process.exitCode=report.summary.error||mandatoryControls.some(r=>r.status==='error')?2:count('committed')||!controlsPassed?1:0;
