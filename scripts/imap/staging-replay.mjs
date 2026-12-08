// Staging-only historical CAS replay. No network fallback, no real FinMind key.
import { readFile, writeFile, mkdir, readdir, mkdtemp, lstat, copyFile, chmod } from 'node:fs/promises';
import { constants } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hostname } from 'node:os';
const program = process.env.IMAP_STAGING_PROGRAM;
const root = '/var/lib/jcv-imap-staging';
if (hostname().split('.')[0] !== 'jcv-staging' || !/^\/opt\/jcv-imap-staging\/releases\/[a-f0-9]{64}$/.test(program ?? '')) throw new Error('STAGING_ONLY');
const pipeline = name => import(pathToFileURL(program + '/lecture/新手投資講座/industry-map/pipeline/' + name + '.mjs'));
const { prepareCacheReplay } = await pipeline('raw-store');
const { marketRequestPlan } = await pipeline('market-ingest');
const { defaultCalendar } = await pipeline('calendar');
const { FILINGS_SOURCES } = await pipeline('filings');
const { officialCloseUrls } = await pipeline('early-market');
const { runLive } = await pipeline('run-live');
// Copy bytes into private directories; never inherit setgid from published seeds.
// RestrictSUIDSGID stays enabled for this unprivileged staging service.
async function copyReplayTree(from,to){
 const entry=await lstat(from);
 if(entry.isDirectory()){
  await mkdir(to,{mode:0o700});
  for(const name of await readdir(from))await copyReplayTree(from+'/'+name,to+'/'+name);
 }else if(entry.isFile()&&!(entry.mode&0o7000)){
  await copyFile(from,to,constants.COPYFILE_EXCL);
  await chmod(to,0o600);
 }else throw Error('EARLY_COPY_UNSAFE_TYPE_OR_MODE');
}
const scope = process.argv[2];
if (!['full', 'early'].includes(scope)) throw new Error('INVALID_SCOPE');
const urls = [...marketRequestPlan('2026-10-08', defaultCalendar()).urls, ...FILINGS_SOURCES.map(row => row.url), ...Object.values(officialCloseUrls('2026-10-08'))];
const cache = await prepareCacheReplay({ root, urls });
if (!cache.complete) throw new Error('INCOMPLETE_HISTORICAL_CACHE');
// Even runLive's quota probe goes through this rejecting, exact-URL CAS fetch.
globalThis.fetch = async () => { throw new Error('NETWORK_FORBIDDEN'); };
process.env.IMAP_FINMIND_ENV_FILE = root + '/replay-only.env';
await writeFile(process.env.IMAP_FINMIND_ENV_FILE, 'FINMIND_TOKEN=STAGING_REPLAY_DUMMY_NOT_A_CREDENTIAL\n', { mode: 0o600 });
let sequence = 0;
try { sequence = JSON.parse(await readFile(root + '/state/replay-sequence.json')).sequence; } catch (e) { if (e.code !== 'ENOENT') throw e; }
let hasCurrent = true;
try { await readFile(root + '/site/current/release.json'); } catch (e) { if (e.code === 'ENOENT') hasCurrent = false; else throw e; }
const now = scope === 'early' ? new Date('2026-10-08T15:10:00+08:00') : !hasCurrent ? new Date('2026-10-08T18:30:00+08:00') : new Date(new Date('2026-10-09T18:00:00+08:00').getTime() + sequence * 60000);
if (sequence >= (scope==='early'?120:300)) throw new Error('REPLAY_CLOCK_EXHAUSTED');
await mkdir(root + '/state', { recursive: true });
await writeFile(root + '/state/replay-sequence.json', JSON.stringify({ sequence: sequence + 1 }), { mode: 0o600 });
let executionRoot=root;
let isolatedEarly=null;
if(scope==='early'){
 // Preserve every existing immutable early release. A candidate needs fresh state
 // to exercise the new renderer, rather than EARLY_ALREADY_PUBLISHED old bytes.
 const {verifyRelease}=await pipeline('publish');
 const seeds=[];
 for(const id of await readdir(root+'/calculations')){
  if(!/^20261008-\d{4}-[a-f0-9]{8}$/.test(id))continue;
  const path=root+'/calculations/'+id+'/inputs.json';const input=JSON.parse(await readFile(path));
  if(input.scope==='full'&&!input.baseline)seeds.push({id,input});
 }
 const seed=seeds.sort((a,b)=>a.id.localeCompare(b.id))[0];
 if(!seed)throw Error('EARLY_SEED_BASELINE_MISSING');
 await verifyRelease(root,seed.id);
 await mkdir(root+'/candidate-early',{recursive:true});
 executionRoot=await mkdtemp(root+'/candidate-early/'+program.split('/').pop().slice(0,12)+'-');
 for(const directory of ['site/releases','calculations','manifests'])await mkdir(executionRoot+'/'+directory,{recursive:true});
 for(const [from,to] of [['site/releases/'+seed.id,'site/releases/'+seed.id],['calculations/'+seed.id,'calculations/'+seed.id],['manifests/'+seed.id+'.json','manifests/'+seed.id+'.json']])await copyReplayTree(root+'/'+from,executionRoot+'/'+to);
 const {switchCurrent}=await pipeline('publish');await switchCurrent(executionRoot,seed.id);
 isolatedEarly={root:executionRoot,seedReleaseId:seed.id};
}
const simulationNow=scope==='early'?new Date(new Date('2026-10-08T15:10:00+08:00').getTime()+sequence*60000):now;
const result = await runLive({ historicalReplay: true, root:executionRoot, runDate: '2026-10-09', evaluationDate: '2026-10-08', now:simulationNow, judgmentBundleId: '2026-10-09-c', fetchImpl: cache.fetch });
if (result.status!=='LOCAL_PUBLISHED' || result.scope!==(scope==='early'?'critical-early':'full') || result.finmindCalls !== 0) throw new Error('REPLAY_FAILED:' + (result.reasonCode ?? result.status));
if(isolatedEarly){
 const {verifyRelease,siteLock,switchCurrent,writeRunStatus,activeRelease}=await pipeline('publish');
 const files=await verifyRelease(executionRoot,result.releaseId);
 await siteLock(root,async()=>{
  const id=result.releaseId;
  for(const [name,bytes] of Object.entries(files)){
   const path=root+'/site/releases/'+id+'/'+name;await mkdir(path.slice(0,path.lastIndexOf('/')),{recursive:true});
   try{await writeFile(path,bytes,{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST'||!Buffer.from(await readFile(path)).equals(Buffer.from(bytes)))throw Error('EARLY_IMPORT_COLLISION');}
  }
  for(const [from,to] of [['calculations/'+id,'calculations/'+id],['manifests/'+id+'.json','manifests/'+id+'.json']])await copyReplayTree(executionRoot+'/'+from,root+'/'+to);
  await verifyRelease(root,id);const previousReleaseId=await activeRelease(root);await switchCurrent(root,id);
  await writeRunStatus(root,{status:'normal',reasonCode:'OK',success:true,scope:'critical-early',previousReleaseId,nextExpectedAt:'2099-01-01T00:00:00+08:00'});
 });
}
console.log(JSON.stringify({ status: result.status, releaseId: result.releaseId, scope: result.scope, marketDateLabel: '2026-10-08(Thu)', simulationNow: simulationNow.toISOString(), isolatedEarly, finmindCalls: 0, cacheHits: (result.finmind?.cacheHits ?? 0) + cache.stats().cacheHits, networkFallback: false }));
