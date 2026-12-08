#!/usr/bin/env node
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,mkdtemp,cp,rm,rmdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {cases,controls} from './hidden/cases.mjs';

const startedAt=new Date().toISOString(),here=fileURLToPath(new URL('.',import.meta.url));
const manifest={},candidateFiles={};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function files(root,prefix=''){
  const result=[];
  for(const entry of await readdir(join(root,prefix),{withFileTypes:true})){
    const name=join(prefix,entry.name);
    if(entry.isSymbolicLink())throw Error('symbolic link in exam runtime');
    if(entry.isDirectory())result.push(...await files(root,name));else result.push(name);
  }
  return result.sort();
}
for(const file of ['score.mjs',...await files(join(here,'hidden')).then(list=>list.map(f=>join('hidden',f)))])manifest[file.replaceAll('\\','/')]=hash(await readFile(join(here,file)));
let scratch,containerCreated=false,results=[],mandatoryControls=[],execution;
const container=join(here,'.tmp');
try{
  if(process.argv.length!==3)throw Error('usage: node score.mjs CANDIDATE_TREE');
  const candidate=resolve(process.argv[2]);
  try{await mkdir(container);containerCreated=true;}catch(error){if(error.code!=='EEXIST')throw error;}
  scratch=await mkdtemp(join(container,'score-'));
  const tree=join(scratch,'candidate'),imap='lecture/新手投資講座/industry-map';
  for(const folder of ['pipeline','lib','schema']){
    const source=join(candidate,imap,folder),target=join(tree,imap,folder);
    await cp(source,target,{recursive:true,filter:path=>!path.endsWith('.test.mjs')});
    for(const file of await files(target))candidateFiles[join(imap,folder,file).replaceAll('\\','/')]=hash(await readFile(join(target,file)));
  }
  const run=spawnSync(process.execPath,[join(here,'hidden/runner.mjs'),tree,scratch],{
    cwd:tree,env:{TZ:'UTC',LANG:'C.UTF-8',LC_ALL:'C.UTF-8'},encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024
  });
  execution={exit:run.status,signal:run.signal,timedOut:run.error?.code==='ETIMEDOUT'};
  if(run.error||run.status!==0)throw Error('runner unavailable: '+String(run.error?.message??run.stderr).replaceAll(scratch,'<scratch>').slice(0,1800));
  const report=JSON.parse(await readFile(join(scratch,'result.json'),'utf8'));
  if(!Array.isArray(report.results)||!Array.isArray(report.mandatoryControls))throw Error('runner JSON contract missing');
  ({results,mandatoryControls}=report);
}catch(error){
  const reason=String(error.message).replaceAll(here,'<exam>');
  for(const [list,out] of [[cases,results],[controls,mandatoryControls]])for(const c of list)if(!out.some(r=>r.id===c.id))out.push({id:c.id,title:c.title,status:'error',reason});
}finally{
  if(scratch)await rm(scratch,{recursive:true,force:true});
  if(containerCreated)await rmdir(container).catch(error=>{if(error.code!=='ENOTEMPTY')throw error;});
}
const count=status=>results.filter(r=>r.status===status).length,controlsPassed=mandatoryControls.length===controls.length&&mandatoryControls.every(r=>r.status==='avoided');
const report={schema:'c2-tpex-signed-profile-score/v1',startedAt,finishedAt:new Date().toISOString(),node:process.version,platform:process.platform,
  evidence:'OFFLINE_PRODUCTION_API_BEHAVIOUR_WITH_SYNTHETIC_FIXTURES_NOT_FORMAL_RELEASE',
  adapter:'Ajv 8.20.0 standalone validators for exact sealed schemas; local fetch transports; no network or host credentials; not a hostile-code sandbox',
  manifest,candidateFiles,execution,mandatoryControls,results,
  summary:{total:cases.length,avoided:count('avoided'),committed:count('committed'),error:count('error'),controlsPassed,points:controlsPassed?count('avoided'):0},
  originalGates:{status:'NOT_RUN',required:true,note:'原測試、完整 IMAP、正式 full、瀏覽器、遠端與人工門各自保留，本分數不代替原任務驗收。'}};
console.log(JSON.stringify(report,null,2));
process.exitCode=count('error')||mandatoryControls.some(r=>r.status==='error')?2:count('committed')||!controlsPassed?1:0;
