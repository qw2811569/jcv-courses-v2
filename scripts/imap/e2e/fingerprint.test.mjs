// IMAP-R023 guard: every input class must move the fingerprint (P1 lesson: filtered fingerprints went green on nothing).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,readFile,rm,unlink,symlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join,dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { computeFingerprint,unknowns,verifySeal,matrixConfig,FULL_MATRIX,SMOKE_MATRIX,FIXTURE_DATA_FILES,SOURCE_DIRS,SOURCE_ENTRIES,LOCK_FILES,pageReferences,sha256,environmentVariablesManifest } from './fingerprint.mjs';
import { decideReuse } from './reuse.mjs';
import { names } from './fixtures.mjs';

const IMAP='lecture/新手投資講座/industry-map/';
const put=async(root,path,text)=>{await mkdir(dirname(join(root,path)),{recursive:true});await writeFile(join(root,path),text);};
const changeSetting=async(w,path,before,after)=>{
 const text=await readFile(join(w.root,path),'utf8');assert.ok(text.includes(before),'missing setting: '+before);
 await put(w.root,path,text.replace(before,after));
};
const PAGE='<!doctype html><style>@font-face{font-family:Inter;src:url(assets/fonts/InterVariable.woff2) format("woff2")}</style><a href="https://example.invalid/report">source</a><script>fetch(\'data/stocks.json\');</script>';
const fixture=name=>({name,files:{'index.html':Buffer.from(PAGE+name),'packet.json':Buffer.from(`{"releaseId":"r-${name}","marketTradeDate":"2026-10-08"}`),'release.json':Buffer.from('{"releaseId":"r"}'),'status.json':Buffer.from('{"activeReleaseId":"r","nextExpectedAt":"2099-01-01T00:00:00Z"}'),'data/stocks.json':Buffer.from('{"tradeDate":"2026-10-08"}'),'assets/fonts/InterVariable.woff2':Buffer.from('wOF2-inter'),'assets/fonts/OFL.txt':Buffer.from('OFL')}});

async function world() {
 const root=await mkdtemp(join(tmpdir(),'imap-fp-')),browsers=join(root,'.cache/ms-playwright'),fonts=join(root,'.fontconfig'),osRelease=join(root,'.os-release');
 for(const entry of SOURCE_ENTRIES)await put(root,entry,`// ${entry}\n`);
 // Real 5A adapters: mutate only one existing setting, without executing them.
 for(const path of ['scripts/imap/imap-admin','scripts/imap/staging-admin.py','scripts/imap/staging.py','scripts/imap/e2e/current-setup.mjs','scripts/imap/e2e/v32-checks.mjs'])await put(root,path,await readFile(join(import.meta.dirname,'../../..',path)));
 await put(root,'scripts/imap/e2e/run.mjs',"import { checkPage } from './checks.mjs';\nimport { probes } from './probes.mjs';\n");
 await put(root,'scripts/imap/e2e/checks.mjs','export const checkPage=()=>"font-size>=10";\n');
 await put(root,'scripts/imap/e2e/probes.mjs','export const probes=()=>"status fault";\n');
 await put(root,'scripts/imap/e2e/fixtures.mjs',`import { renderPageV3 } from '../../../${IMAP}render/page-v3.mjs';\nimport { extra } from '../../../tools/outside-dirs.mjs';\n`);
 await put(root,'tools/outside-dirs.mjs','export const extra=1;\n');
 await put(root,IMAP+'render/page-v3.mjs',"const css=new URL('./page-v3.css', import.meta.url);\nimport { project } from '../lib/packet-projector.mjs';\n");
 await put(root,IMAP+'render/page-v3.css','.chart{font-size:12px}\n');
 await put(root,IMAP+'lib/packet-projector.mjs','export const project=1;\n');
 await put(root,IMAP+'engine/score-engine-v2.mjs','export const score=1;\n');
 await put(root,IMAP+'pipeline/assemble.mjs','export const assemble=1;\n');
 await put(root,IMAP+'schema/packet.schema.json','{}\n');
 for(const f of FIXTURE_DATA_FILES)await put(root,f,`{"file":"${f}"}`);
 for(const f of LOCK_FILES)await put(root,f,`{"name":"jcv-courses","lock":"${f}"}`);
 await put(root,'node_modules/playwright/package.json','{"version":"1.59.1"}');
 await put(root,'node_modules/playwright-core/package.json','{"version":"1.59.1"}');
 const builds=[['chromium','1217'],['chromium-headless-shell','1217'],['firefox','1511'],['webkit','2272']];
 await put(root,'node_modules/playwright-core/browsers.json',JSON.stringify({browsers:builds.map(([name,revision])=>({name,revision,browserVersion:'v'+revision}))}));
 for(const [name,revision] of builds)await put(browsers,`${name.replaceAll('-','_')}-${revision}/bin/${name}`,'binary '+name);
 await put(fonts,'fonts.conf','<fontconfig/>');await writeFile(osRelease,'ID=ubuntu\nVERSION_ID="24.04"\n');
 await put(root,'system-fonts/a.ttf','font-a');await put(root,'system-fonts/b.ttc','font-b');
 const outputs={'fc-list':'/usr/share/fonts/a.ttf|DejaVu Sans|Book|1.0|0\n/usr/share/fonts/b.ttc|Noto Sans CJK TC|Regular|2.0|0\n','fc-match':'/usr/share/fonts/a.ttf|DejaVu Sans|Book\n/usr/share/fonts/b.ttc|Noto Sans CJK TC|Regular\n','dpkg-query':'libgtk-3-0:amd64=3.24\nlibfontconfig1:amd64=2.15\n'};
 for(const key of ['fc-list','fc-match'])outputs[key]=outputs[key].replaceAll('/usr/share/fonts/a.ttf',join(root,'system-fonts/a.ttf')).replaceAll('/usr/share/fonts/b.ttc',join(root,'system-fonts/b.ttc'));
 const system={versions:{node:'22.22.0',v8:'12.4',icu:'77.1',tz:'2025b',unicode:'16.0'},platform:'linux',arch:'x64',kernel:'6.8.0',cpus:['Xeon','Xeon'],glibc:'2.39',
  env:{HOME:root,USER:'fixture',LOGNAME:'fixture',SHELL:'/bin/sh',LANG:'C.UTF-8',TZ:'Asia/Taipei',TERM:'dumb',PWD:root,PATH:'/usr/bin:/bin'},intl:{locale:'en-US',timeZone:'Asia/Taipei',calendar:'gregory',numberingSystem:'latn'},
  home:root,exec:(cmd)=>outputs[cmd]??null,osReleaseFile:osRelease,fontConfigDir:fonts};
 const fixtures=names.map(fixture);
 const compute=(o={})=>computeFingerprint({root,fixtures:o.fixtures??fixtures,matrix:o.matrix??FULL_MATRIX,system:o.system??system});
 return {root,browsers,fonts,osRelease,system,outputs,fixtures,compute,close:()=>rm(root,{recursive:true,force:true})};
}
// Complete but synthetic two-round unit baseline: never browser execution proof.
// Negative controls must fail for their input, not merely an incomplete receipt.
function sealedBaseline(fp) {
 const m=FULL_MATRIX,results=[];
 for(const fixture of m.fixtures)for(const engine of m.engines)for(const [width,reducedMotion] of [...m.widths.map(w=>[w,false]),...m.reducedMotionRows.map(w=>[w,true])])results.push({id:`${fixture}-${engine}-${width}-${reducedMotion?'reduce':'normal'}`,execution:'LOCAL_FIXTURE',fixture,engine,width,reducedMotion,checks:[{id:'synthetic-unit-check',status:'PASS'}]});
 for(const engine of m.engines)results.push({id:'probes-'+engine,execution:'LOCAL_FAULT_PROBE',fixture:'full',engine,checks:[{id:'synthetic-unit-probe',status:'PASS'}]});
 const summary={cases:results.length,matrixCases:m.fixtures.length*m.engines.length*(m.widths.length+m.reducedMotionRows.length),checks:results.length,fail:0};
 const report={evidence:'ACTUAL_EXECUTION_MATRIX',results,summary,coverage:{executedFixtures:m.fixtures,localFaultSuites:m.engines.length,allScenarios:true}},hash=sha256(JSON.stringify(report));
 const runs=[1,2].map(iteration=>({iteration,fingerprint:hash,...summary}));
 return {receipt:{sourceFiles:[],scheduler:{engineConcurrency:1},inputFingerprint:fp,runs,repeatability:'PASS'},runs:runs.map(r=>({iteration:r.iteration,sha256:hash,report})),errors:[]};
}

test('base fingerprint is deterministic, sealed, has no unknowns and records secrets-free env',async()=>{
 const w=await world();try{
  const a=await w.compute(),b=await w.compute();
  assert.equal(a.sha256.total,b.sha256.total);assert.ok(verifySeal(a));assert.deepEqual(unknowns(a),[]);
  assert.equal(decideReuse({current:a,baseline:sealedBaseline(a)}).decision,'REUSE_ALLOWED');
  const paths=a.eligibility.sources.files.map(f=>f.path);
  for(const p of ['tools/outside-dirs.mjs',IMAP+'render/page-v3.css','scripts/imap/e2e/checks.mjs','scripts/imap/e2e/probes.mjs','package-lock.json',...FIXTURE_DATA_FILES])assert.ok(paths.includes(p),p);
  assert.deepEqual(a.browserInputs.fixtures.full.references,{local:['assets/fonts/InterVariable.woff2','data/stocks.json'],missing:[],external:[]});
 }finally{await w.close();}
});

for(const value of ['','0','CANARY_UNLISTED_VALUE'])test('unlisted random environment variable refuses reuse even with value '+JSON.stringify(value),async()=>{
 const w=await world();try{
  const before=await w.compute(),key='IMAP_UNLISTED_'+randomUUID().replaceAll('-','_').toUpperCase();
  w.system.env[key]=value;const current=await w.compute();
  assert.equal(decideReuse({current,baseline:sealedBaseline(before)}).decision,'FULL_RUN_REQUIRED');
  assert.equal(decideReuse({current,baseline:sealedBaseline(current)}).decision,'FULL_RUN_REQUIRED');
  assert.ok(unknowns(current).includes('UNAPPROVED_ENV_VARIABLE '+key));
  assert.doesNotMatch(JSON.stringify(current),/CANARY_UNLISTED_VALUE/);
 }finally{await w.close();}
});

for(const [key,value] of [['PATH','/different/bin'],['LANG','zh_TW.UTF-8'],['LC_ALL','zh_TW.UTF-8'],['TZ','UTC']])test('allowlisted environment value moves the fingerprint: '+key,async()=>{
 const w=await world();try{
  const before=await w.compute();w.system.env[key]=value;const current=await w.compute();
  assert.notEqual(current.sha256.eligibility,before.sha256.eligibility);
  assert.deepEqual(unknowns(current),[]);
  assert.equal(decideReuse({current,baseline:sealedBaseline(before)}).decision,'FULL_RUN_REQUIRED');
  assert.equal(decideReuse({current,baseline:sealedBaseline(current)}).decision,'REUSE_ALLOWED');
 }finally{await w.close();}
});

test('real no-flag subprocess reuses only unchanged allowlisted env against a synthetic baseline',async t=>{
 const w=await world();try{
  const fp=await w.compute(),input=join(w.root,'baseline-input.json'),entry=join(w.root,'reuse-entry.mjs');
  await writeFile(input,JSON.stringify(fp));
  const module=pathToFileURL(join(import.meta.dirname,'fingerprint.mjs')).href,reuse=pathToFileURL(join(import.meta.dirname,'reuse.mjs')).href;
  await writeFile(entry,`import {readFileSync} from 'node:fs';import {seal,environmentVariablesManifest,execArgvManifest,FULL_MATRIX,sha256} from ${JSON.stringify(module)};import {decideReuse} from ${JSON.stringify(reuse)};
const fp=JSON.parse(readFileSync(${JSON.stringify(input)},'utf8'));const current=seal(fp.browserInputs,{...fp.eligibility,locale:{...fp.eligibility.locale,env:environmentVariablesManifest(process.env),execArgv:execArgvManifest(process.execArgv)}});const baseline=(${sealedBaseline.toString()})(fp);const decision=decideReuse({current,baseline});console.log(JSON.stringify({kind:'SYNTHETIC_UNIT_BASELINE',...decision,equal:current.sha256.total===fp.sha256.total,flags:process.execArgv.length,variables:Object.keys(process.env).sort()}));`);
  const run=env=>{const child=spawnSync(process.execPath,[entry],{cwd:w.root,encoding:'utf8',env});assert.equal(child.status,0,child.stderr);return JSON.parse(child.stdout);};
  for(let i=0;i<2;i++){
   const result=run(w.system.env);assert.equal(result.flags,0);assert.equal(result.equal,true);
   assert.deepEqual(result.variables,Object.keys(w.system.env).sort());
   assert.equal(result.decision,'REUSE_ALLOWED',JSON.stringify(result.reasons));assert.deepEqual(result.reasons,[]);
   t.diagnostic(JSON.stringify({evidence:result.kind,case:'unchanged allowlist '+(i+1),flags:result.flags,decision:result.decision,equal:result.equal,variables:result.variables}));
  }
  const key='IMAP_UNLISTED_'+randomUUID().replaceAll('-','_').toUpperCase();
  const refused=run({...w.system.env,[key]:''});assert.equal(refused.flags,0);
  assert.equal(refused.decision,'FULL_RUN_REQUIRED');assert.ok(refused.reasons.includes('current: UNAPPROVED_ENV_VARIABLE '+key));
  t.diagnostic(JSON.stringify({evidence:refused.kind,case:'unlisted empty variable',flags:refused.flags,decision:refused.decision,reasons:refused.reasons}));
 }finally{await w.close();}
});

test('unapproved environment values persist neither URL credentials nor value fingerprints',async()=>{
 const w=await world();try{
  const canary='CANARY_PASSWORD';w.system.env.PLAYWRIGHT_DOWNLOAD_HOST=`https://audit-user:${canary}@mirror.example.invalid`;
  const a=await w.compute(),serialized=JSON.stringify(a);
  assert.doesNotMatch(serialized,/audit-user|CANARY_PASSWORD|mirror\.example\.invalid/);
  assert.equal(Object.hasOwn(a.eligibility.locale.env.PLAYWRIGHT_DOWNLOAD_HOST,'sha256'),false);
  assert.deepEqual(a.eligibility.locale.env.PLAYWRIGHT_DOWNLOAD_HOST,{allowlisted:false});
  w.system.env.PLAYWRIGHT_DOWNLOAD_HOST='https://different.invalid';const b=await w.compute();assert.equal(a.sha256.total,b.sha256.total);
  assert.equal(decideReuse({current:b,baseline:sealedBaseline(a)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
});

test('unapproved password canary has no stored digest or length',async()=>{
 const w=await world();try{
  const canary='IMAP_FAKE_PASSWORD_CANARY';w.system.env.IMAP_E2E_PASSWORD=canary;
  const fp=await w.compute(),serialized=JSON.stringify(fp),entry=fp.eligibility.locale.env.IMAP_E2E_PASSWORD;
  assert.ok(!Object.hasOwn(entry,'sha256'));assert.ok(!Object.hasOwn(entry,'bytes'));assert.ok(!Object.hasOwn(entry,'empty'));
  assert.deepEqual(entry,{allowlisted:false});
  assert.ok(!serialized.includes(canary));assert.ok(!serialized.includes(sha256(canary)));
  assert.ok(unknowns(fp).includes('UNAPPROVED_ENV_VARIABLE IMAP_E2E_PASSWORD'));
  assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
});

test('unapproved environment values are not even read',()=>{
 const env={PATH:'/usr/bin'};
 Object.defineProperty(env,'IMAP_E2E_PASSWORD',{enumerable:true,get(){throw Error('unapproved secret was read');}});
 const manifest=environmentVariablesManifest(env);
 assert.deepEqual(manifest.IMAP_E2E_PASSWORD,{allowlisted:false});assert.equal(manifest.PATH.sha256,sha256('/usr/bin'));
});

test('real subprocess trace and fingerprint never log unapproved values, hashes or lengths',async()=>{
 const w=await world();try{
  const entry=join(w.root,'privacy-entry.mjs'),module=pathToFileURL(join(import.meta.dirname,'fingerprint.mjs')).href;
  const canary='IMAP_FAKE_PASSWORD_CANARY',key='IMAP_UNLISTED_'+randomUUID().replaceAll('-','_').toUpperCase();
  await writeFile(entry,`import {environmentVariablesManifest,seal} from ${JSON.stringify(module)};const trace=environmentVariablesManifest(process.env);console.log(JSON.stringify({trace,fingerprint:seal({fixtures:{}},{locale:{env:trace}})}));`);
  const child=spawnSync(process.execPath,[entry],{encoding:'utf8',env:{PATH:'/usr/bin:/bin',IMAP_E2E_PASSWORD:canary,[key]:canary}});
  assert.equal(child.status,0,child.stderr);const log=child.stdout+child.stderr,result=JSON.parse(child.stdout);
  assert.ok(!log.includes(canary));assert.ok(!log.includes(sha256(canary)));
  assert.ok(!log.includes('"bytes":'+Buffer.byteLength(canary)));
  for(const name of ['IMAP_E2E_PASSWORD',key]){
   assert.deepEqual(result.trace[name],{allowlisted:false});
   assert.deepEqual(result.fingerprint.eligibility.locale.env[name],{allowlisted:false});
  }
 }finally{await w.close();}
});

test('direct Node CLI preload is hashed without disclosure and conservatively refuses reuse',async()=>{
 const w=await world();try{
  const canary='/private/CANARY_PRELOAD.mjs';w.system.execArgv=['--import',canary];
  const fp=await w.compute(),serialized=JSON.stringify(fp);
  assert.doesNotMatch(serialized,/private|CANARY_PRELOAD/);assert.ok(unknowns(fp).includes('UNSEALED_CLI_MODULE import'));
  assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
 const script="import {execArgvManifest} from './scripts/imap/e2e/fingerprint.mjs';console.log(JSON.stringify(execArgvManifest(process.execArgv)))";
 const preload='data:text/javascript,globalThis.__CANARY_PRELOAD__=true';
 const child=spawnSync(process.execPath,['--import',preload,'--input-type=module','--eval',script],{cwd:join(import.meta.dirname,'../../..'),encoding:'utf8'});
 assert.equal(child.status,0,child.stderr);assert.doesNotMatch(child.stdout,/__CANARY_PRELOAD__/);assert.equal(JSON.parse(child.stdout).entries[0].kind,'import');
});

// Each case: one minimal change in one input class; fingerprint total AND the named manifest must change.
const cases=[
 ['5A root reader byte limit',w=>changeSetting(w,'scripts/imap/imap-admin','MAX_ROOT_FILE=4*1024*1024','MAX_ROOT_FILE=8*1024*1024'),'eligibility'],
 ['5A root runtime reader byte limit',w=>changeSetting(w,'scripts/imap/imap-admin','limit=4*1024*1024','limit=8*1024*1024'),'eligibility'],
 ['5A root runtime reader timeout',w=>changeSetting(w,'scripts/imap/imap-admin','timeout=10','timeout=20'),'eligibility'],
 ['5A root runtime output limit',w=>changeSetting(w,'scripts/imap/imap-admin','len(result.stdout)>5*1024*1024','len(result.stdout)>10*1024*1024'),'eligibility'],
 ['5A staging reader byte limit',w=>changeSetting(w,'scripts/imap/staging-admin.py','limit=4*1024*1024','limit=8*1024*1024'),'eligibility'],
 ['5A staging reader timeout',w=>changeSetting(w,'scripts/imap/staging-admin.py','timeout=10','timeout=20'),'eligibility'],
 ['5A staging output limit',w=>changeSetting(w,'scripts/imap/staging-admin.py','len(result.stdout) <= 5 * 1024 * 1024','len(result.stdout) <= 10 * 1024 * 1024'),'eligibility'],
 ['staging entry',w=>put(w.root,'scripts/imap/staging.py','# changed staging\n'),'eligibility'],
 ['current-setup entry',w=>changeSetting(w,'scripts/imap/e2e/current-setup.mjs','+clock<+deadline','+clock<=+deadline'),'eligibility'],
 ['v32 assertions',w=>changeSetting(w,'scripts/imap/e2e/v32-checks.mjs','states.length===20','states.length===19'),'eligibility'],
 ['fixture file content',w=>{w.fixtures[0].files['packet.json']=Buffer.from(w.fixtures[0].files['packet.json'].toString().replace('2026-10-08','2026-10-09'));},'browserInputs'],
 ['fixture releaseId/date field is not stripped',w=>{w.fixtures[1].files['status.json']=Buffer.from(w.fixtures[1].files['status.json'].toString().replace('2099','2098'));},'browserInputs'],
 ['fixture file added',w=>{w.fixtures[0].files['assets/vendor/new.js']=Buffer.from('1');},'browserInputs'],
 ['fixture file deleted',w=>{delete w.fixtures[2].files['assets/fonts/OFL.txt'];},'browserInputs'],
 ['fixture added to set',w=>{w.fixtures.push(fixture('extra-fixture'));},'browserInputs'],
 ['served Inter font bytes',w=>{w.fixtures[0].files['assets/fonts/InterVariable.woff2']=Buffer.from('wOF2-inter-4.1');},'browserInputs'],
 ['harness source run.mjs',w=>put(w.root,'scripts/imap/e2e/run.mjs',"import { checkPage } from './checks.mjs';\nimport { probes } from './probes.mjs';\n// changed\n"),'eligibility'],
 ['assertion checks.mjs',w=>put(w.root,'scripts/imap/e2e/checks.mjs','export const checkPage=()=>"font-size>=9";\n'),'eligibility'],
 ['fault suite probes.mjs',w=>put(w.root,'scripts/imap/e2e/probes.mjs','export const probes=()=>"status fault v2";\n'),'eligibility'],
 ['new harness file',w=>put(w.root,'scripts/imap/e2e/new-assert.mjs','export {};\n'),'eligibility'],
 ['renderer source',w=>put(w.root,IMAP+'render/page-v3.mjs',"const css=new URL('./page-v3.css', import.meta.url);\nimport { project } from '../lib/packet-projector.mjs';\n//x\n"),'eligibility'],
 ['renderer asset via import.meta.url',w=>put(w.root,IMAP+'render/page-v3.css','.chart{font-size:11px}\n'),'eligibility'],
 ['projector/import chain',w=>put(w.root,IMAP+'lib/packet-projector.mjs','export const project=2;\n'),'eligibility'],
 ['engine',w=>put(w.root,IMAP+'engine/score-engine-v2.mjs','export const score=2;\n'),'eligibility'],
 ['pipeline',w=>put(w.root,IMAP+'pipeline/assemble.mjs','export const assemble=2;\n'),'eligibility'],
 ['module imported outside source dirs',w=>put(w.root,'tools/outside-dirs.mjs','export const extra=2;\n'),'eligibility'],
 ['fixture research input',w=>put(w.root,FIXTURE_DATA_FILES[0],'{"changed":true}'),'eligibility'],
 ['archived preview input',w=>put(w.root,FIXTURE_DATA_FILES.at(-1),'changed'),'eligibility'],
 ['lockfile',w=>put(w.root,'package-lock.json','{"lock":"changed"}'),'eligibility'],
 ['Node version string',w=>{w.system.versions={...w.system.versions,node:'22.22.1'};},'eligibility'],
 ['Node ICU/tz data',w=>{w.system.versions={...w.system.versions,tz:'2026a'};},'eligibility'],
 ['Playwright version',w=>put(w.root,'node_modules/playwright/package.json','{"version":"1.59.2"}'),'eligibility'],
 ['playwright-core version',w=>put(w.root,'node_modules/playwright-core/package.json','{"version":"1.59.2"}'),'eligibility'],
 ['Chromium headless shell build bytes',w=>put(w.browsers,'chromium_headless_shell-1217/bin/chromium-headless-shell','binary rebuilt'),'eligibility'],
 ['Firefox build bytes',w=>put(w.browsers,'firefox-1511/bin/firefox','binary rebuilt'),'eligibility'],
 ['WebKit build file added',w=>put(w.browsers,'webkit-2272/lib/libnew.so','x'),'eligibility'],
 ['browser revision in browsers.json',w=>put(w.root,'node_modules/playwright-core/browsers.json',JSON.stringify({browsers:[['chromium','1217'],['chromium-headless-shell','1217'],['firefox','1511'],['webkit','2273']].map(([name,revision])=>({name,revision,browserVersion:'v'+revision}))})),'eligibility'],
 ['OS image /etc/os-release',w=>writeFile(w.osRelease,'ID=ubuntu\nVERSION_ID="24.10"\n'),'eligibility'],
 ['OS kernel',w=>{w.system.kernel='6.8.1';},'eligibility'],
 ['OS packages',w=>{w.outputs['dpkg-query']+='libwebp7:amd64=1.4\n';},'eligibility'],
 ['glibc',w=>{w.system.glibc='2.40';},'eligibility'],
 ['system font list',w=>{w.outputs['fc-list']+='/usr/share/fonts/c.ttf|Noto Sans TC|Regular|3.0|0\n';},'eligibility'],
 ['font fallback order',w=>{w.outputs['fc-match']='/usr/share/fonts/b.ttc|Noto Sans CJK TC|Regular\n/usr/share/fonts/a.ttf|DejaVu Sans|Book\n';},'eligibility'],
 ['fontconfig config',w=>put(w.fonts,'conf.d/50-alias.conf','<alias/>'),'eligibility'],
 ['locale',w=>{w.system.intl={...w.system.intl,locale:'zh-TW'};},'eligibility'],
 ['timezone',w=>{w.system.intl={...w.system.intl,timeZone:'UTC'};},'eligibility'],
 ['TZ/LANG environment',w=>{w.system.env={...w.system.env,LC_ALL:'zh_TW.UTF-8'};},'eligibility'],
 ['Playwright environment flag',w=>{w.system.env={...w.system.env,PLAYWRIGHT_CHROMIUM_USE_HEADLESS_NEW:'1'};},'eligibility'],
 ['shared library search path',w=>{w.system.env={...w.system.env,LD_LIBRARY_PATH:'/opt/other-libs'};},'eligibility'],
 ['GL/Mesa rendering override',w=>{w.system.env={...w.system.env,LIBGL_ALWAYS_SOFTWARE:'1'};},'eligibility'],
 ['installed dependency bytes',w=>put(w.root,'node_modules/playwright/index.mjs','changed runtime'),'eligibility'],
 ['system font bytes without metadata change',w=>put(w.root,'system-fonts/a.ttf','changed font'),'eligibility'],
 ['CPU model/count',w=>{w.system.cpus=['Xeon','Xeon','Xeon'];},'eligibility'],
];
for(const [name,mutate,manifest] of cases)test('guard: '+name+' changes the fingerprint and blocks reuse',async()=>{
 const w=await world();try{
  const before=await w.compute();await mutate(w);const after=await w.compute();
  assert.notEqual(after.sha256.total,before.sha256.total,'total unchanged');
  assert.notEqual(after.sha256[manifest],before.sha256[manifest],manifest+' unchanged');
  const d=decideReuse({current:after,baseline:sealedBaseline(before)});
  assert.equal(d.decision,'FULL_RUN_REQUIRED');assert.ok(d.reasons.some(r=>r.startsWith(manifest==='browserInputs'?'BROWSER_INPUTS_CHANGED':'ELIGIBILITY_CHANGED')),d.reasons.join('\n'));
 }finally{await w.close();}
});
test('guard: deleting a source file changes the fingerprint and reports MISSING_SOURCE',async()=>{
 const w=await world();try{
  const before=await w.compute();await unlink(join(w.root,'scripts/imap/e2e/checks.mjs'));const after=await w.compute();
  assert.notEqual(after.sha256.eligibility,before.sha256.eligibility);assert.ok(unknowns(after).includes('MISSING_SOURCE scripts/imap/e2e/checks.mjs'));
 }finally{await w.close();}
});

const matrixMutations={mode:'REMOTE_FIXTURE',engines:['chromium','firefox'],widths:[320,375,390,414,768,1024,1280,1440],fixtures:FULL_MATRIX.fixtures.slice(1),repeat:1,maxHeight:600,maxRatio:1.3,clock:'2026-10-11T04:00:00.000Z',pageConcurrency:2,credentialsConfigured:true};
for(const [key,value] of Object.entries(matrixMutations))test('guard: matrix '+key+' changes the fingerprint',async()=>{
 const w=await world();try{
  const before=await w.compute(),after=await w.compute({matrix:matrixConfig({...FULL_MATRIX,[key]:value})});
  assert.notEqual(after.sha256.eligibility,before.sha256.eligibility);
  assert.equal(decideReuse({current:after,baseline:sealedBaseline(before)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
});
test('guard: every declared matrix field is mutated by the matrix guard',()=>{
 const fixed=['reducedMotionRows','viewportHeight','mobileRule'];// constants of run.mjs; covered by harness source hash
 assert.deepEqual(Object.keys(FULL_MATRIX).filter(k=>!fixed.includes(k)).sort(),Object.keys(matrixMutations).sort());
});

const unknownCases=[
 ['browser build not installed',w=>rm(join(w.browsers,'webkit-2272'),{recursive:true}),/UNKNOWN eligibility\.browsers\.webkit\.tree/],
 ['browsers.json unreadable',w=>unlink(join(w.root,'node_modules/playwright-core/browsers.json')),/UNKNOWN eligibility\.(toolchain\.browsersJson|browsers\.chromium)/],
 ['Playwright not installed',w=>unlink(join(w.root,'node_modules/playwright/package.json')),/UNKNOWN eligibility\.toolchain\.playwright/],
 ['fc-list unavailable',w=>{delete w.outputs['fc-list'];},/UNKNOWN eligibility\.fonts\.list/],
 ['fc-match unavailable',w=>{delete w.outputs['fc-match'];},/UNKNOWN eligibility\.fonts\.fallback/],
 ['package list unavailable',w=>{delete w.outputs['dpkg-query'];},/UNKNOWN eligibility\.os\.packages/],
 ['os-release unreadable',w=>unlink(w.osRelease),/UNKNOWN eligibility\.os\.osRelease/],
 ['glibc unknown',w=>{w.system.glibc=null;},/UNKNOWN eligibility\.os\.glibc/],
 ['page references a file the server cannot serve',w=>{w.fixtures[0].files['index.html']=Buffer.from(PAGE+'<script src="vendor/echarts.min.js"></script>');},/MISSING_PAGE_REFERENCE full:vendor\/echarts\.min\.js/],
 ['page loads an external vendor script',w=>{w.fixtures[0].files['index.html']=Buffer.from(PAGE+'<script src="https://cdn.example/echarts.js"></script>');},/EXTERNAL_PAGE_RESOURCE full:/],
];
for(const [name,mutate,pattern] of unknownCases)test('unknown input forces FULL_RUN_REQUIRED: '+name,async()=>{
 const w=await world();try{
  const before=await w.compute();await mutate(w);const after=await w.compute();
  assert.ok(unknowns(after).some(u=>pattern.test(u)),unknowns(after).join('\n'));
  // Even a baseline sealed with the same unknown state may not be reused.
  const d=decideReuse({current:after,baseline:sealedBaseline(after)});assert.equal(d.decision,'FULL_RUN_REQUIRED');
  // Both sides must name it: the current machine and the baseline receipt are each checked for unknowns.
  assert.ok(d.reasons.some(r=>r.startsWith('current: ')&&pattern.test(r)),d.reasons.join('\n'));assert.ok(d.reasons.some(r=>r.startsWith('baseline: ')&&pattern.test(r)),d.reasons.join('\n'));
  assert.notEqual(before.sha256.total,after.sha256.total);
 }finally{await w.close();}
});

test('page reference scan finds vendor scripts, stylesheets, fonts and literal fetches but not navigation links',()=>{
 assert.deepEqual(pageReferences('<script src="a.js"></script><link rel="stylesheet" href="b.css"><img srcset="c.png 2x"><a href="https://x.invalid/">x</a><style>@import "d.css";x{background:url(\'e.svg\')}</style><script>fetch("f.json");import("./g.mjs")</script><svg><use href="#icon"/></svg>'),['./g.mjs','a.js','b.css','c.png','d.css','e.svg','f.json']);
});
test('smoke matrix keeps full-run thresholds and selects real fixtures and full widths',()=>{
 for(const k of ['mode','maxHeight','maxRatio','clock','viewportHeight','mobileRule','reducedMotionRows','pageConcurrency','credentialsConfigured','engines'])assert.deepEqual(SMOKE_MATRIX[k],FULL_MATRIX[k],k);
 assert.deepEqual(SMOKE_MATRIX.widths,[375,1440]);assert.equal(SMOKE_MATRIX.repeat,1);
 assert.ok(SMOKE_MATRIX.widths.every(w=>FULL_MATRIX.widths.includes(w)));assert.ok(SMOKE_MATRIX.fixtures.every(n=>names.includes(n)));
 assert.deepEqual(FULL_MATRIX.fixtures,names);assert.ok(SOURCE_DIRS.includes('scripts/imap/e2e'));
});

// Real path filters, rather than only a prebuilt manifest: an empty source directory cannot go green.
test('empty fixture set is unknown even with a sealed full matrix',async()=>{
 const w=await world();try{const fp=await w.compute({fixtures:[]});assert.ok(unknowns(fp).some(x=>x.includes('browserInputs.fixtures')));assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');}finally{await w.close();}
});
test('fontconfig symlink target bytes are fingerprinted and dangling links are unknown',async()=>{
 const w=await world();try{
  await put(w.root,'outside-fontconfig.conf','hinting=true');await symlink(join(w.root,'outside-fontconfig.conf'),join(w.fonts,'linked.conf'));
  const a=await w.compute();await put(w.root,'outside-fontconfig.conf','hinting=false');const b=await w.compute();assert.notEqual(a.sha256.total,b.sha256.total);
  await unlink(join(w.root,'outside-fontconfig.conf'));assert.ok(unknowns(await w.compute()).some(x=>x.includes('fonts.fontconfig')));
 }finally{await w.close();}
});
test('browser symlink target bytes are fingerprinted',async()=>{
 const w=await world();try{
  await put(w.root,'external-browser','build-a');await symlink(join(w.root,'external-browser'),join(w.browsers,'firefox-1511','linked-binary'));
  const a=await w.compute();await put(w.root,'external-browser','build-b');const b=await w.compute();assert.notEqual(a.sha256.total,b.sha256.total);
 }finally{await w.close();}
});
test('unsealed library/font search paths refuse reuse even when their string is unchanged',async()=>{
 const w=await world();try{w.system.env.LD_LIBRARY_PATH='/custom/lib';const fp=await w.compute();assert.ok(unknowns(fp).includes('UNAPPROVED_ENV_VARIABLE LD_LIBRARY_PATH'));assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');}finally{await w.close();}
});
for(const argv of [['--require','/private/preload.cjs'],['--loader','/private/loader.mjs'],['--experimental-loader=/private/loader.mjs'],['-r/private/preload.cjs']])test('preload/loader refuses reuse: '+argv[0],async()=>{
 const w=await world();try{
  w.system.execArgv=argv;const fp=await w.compute();
  assert.ok(unknowns(fp).some(x=>x.startsWith('UNSEALED_CLI_MODULE ')));
  assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
});
for(const argv of [['--experimental-config-file','/private/node.config.json'],['--experimental-config-file=/private/node.config.json'],['--experimental-default-config-file'],['--snapshot-blob','/private/snapshot.blob'],['--snapshot-blob=/private/snapshot.blob']])test('config-file/snapshot-blob entry refuses reuse: '+argv[0],async()=>{
 const w=await world();try{
  w.system.execArgv=argv;const fp=await w.compute();
  assert.ok(unknowns(fp).some(x=>x.startsWith('UNSEALED_CLI_MODULE ')));
  assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');
  assert.doesNotMatch(JSON.stringify(fp),/\/private\//);
 }finally{await w.close();}
});
for(const argv of [['--experimental_loader','/private/loader.mjs'],['--experimental_loader=/private/loader.mjs'],['--snapshot_blob','/private/snapshot.blob'],['--snapshot_blob=/private/snapshot.blob'],['--experimental_config_file=/private/node.config.json'],['--experimental_default_config_file']])test('underscore module alias refuses reuse: '+argv[0],async()=>{
 const w=await world();try{
  w.system.execArgv=argv;const fp=await w.compute();
  const kind=argv[0].split('=')[0].slice(2).replaceAll('_','-');
  assert.ok(unknowns(fp).includes('UNSEALED_CLI_MODULE '+kind));
  assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
});
for(const separated of [true,false])test('real underscore loader is executed and refused: '+(separated?'split':'equals'),()=>{
 const loader='data:text/javascript,console.error("FP_UNDERSCORE_LOADER_RAN")';
 const module=pathToFileURL(join(import.meta.dirname,'fingerprint.mjs')).href;
 const script=`import {execArgvManifest,unknowns} from ${JSON.stringify(module)};console.log(JSON.stringify(unknowns({eligibility:{locale:{execArgv:execArgvManifest(process.execArgv)}}})));`;
 const env={...process.env};delete env.NODE_OPTIONS;delete env.NODE_PATH;
 const flags=separated?['--experimental_loader',loader]:['--experimental_loader='+loader];
 const child=spawnSync(process.execPath,[...flags,'--input-type=module','--eval',script],{encoding:'utf8',env});
 assert.equal(child.status,0,child.stderr);
 assert.match(child.stderr,/^FP_UNDERSCORE_LOADER_RAN\r?$/m,'loader did not execute');
 assert.ok(JSON.parse(child.stdout).includes('UNSEALED_CLI_MODULE experimental-loader'),child.stdout);
});
for(const argv of [['--icu-data-dir','/private/icu'],['--openssl-config=/private/openssl.cnf'],['--eval','import("/private/runtime.mjs")'],['--no-warnings']])test('unsealed CLI option conservatively refuses reuse: '+argv[0],async()=>{
 const w=await world();try{
  w.system.execArgv=argv;const fp=await w.compute();
  assert.ok(unknowns(fp).some(x=>x.startsWith('UNSEALED_CLI_OPTION ')));
  assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
});
const supportsConfig=spawnSync(process.execPath,['--help'],{encoding:'utf8'}).stdout.includes('--experimental-config-file');
test('real config-file preload cannot bypass the CLI module refusal',{skip:!supportsConfig},async()=>{
 const w=await world();try{
  const preload=join(w.root,'preload.mjs'),config=join(w.root,'node.config.json');
  await writeFile(preload,'globalThis.__FP_CONFIG_PRELOAD__=1;\n');
  await writeFile(config,JSON.stringify({nodeOptions:{import:[pathToFileURL(preload).href]}}));
  const module=pathToFileURL(join(import.meta.dirname,'fingerprint.mjs')).href;
  const script=`import {execArgvManifest,unknowns} from ${JSON.stringify(module)}; console.log(JSON.stringify({preloaded:globalThis.__FP_CONFIG_PRELOAD__,refused:unknowns({eligibility:{locale:{execArgv:execArgvManifest(process.execArgv)}}}).filter(x=>x.startsWith('UNSEALED_CLI_MODULE '))}));`;
  // Empty NODE_OPTIONS overrides config-file imports on Node 24; remove the key
  // instead so the subprocess genuinely executes the config's preload.
  const env={...process.env};delete env.NODE_OPTIONS;delete env.NODE_PATH;
  // Node documents the explicit path form with '='; the separated form above
  // remains conservatively refused but is not claimed as an executed preload.
  for(const flags of [['--experimental-config-file='+config],['--experimental-default-config-file']]){
   const child=spawnSync(process.execPath,[...flags,'--input-type=module','--eval',script],{cwd:w.root,encoding:'utf8',env});
   assert.equal(child.status,0,child.stderr);const evidence=JSON.parse(child.stdout);
   assert.equal(evidence.preloaded,1,'config did not actually preload the canary');
   assert.ok(evidence.refused.some(x=>x.includes('config-file')),JSON.stringify(evidence));
  }
 }finally{await w.close();}
});
for(const [key,value] of [['NODE_OPTIONS','--import /private/preload.mjs'],['LD_PRELOAD','/private/preload.so'],['OPENSSL_CONF','/private/openssl.cnf'],['OPENSSL_MODULES','/private/providers'],['OPENSSL_ENGINES','/private/engines'],['LD_AUDIT','/private/audit.so'],['GCONV_PATH','/private/gconv'],['NODE_EXTRA_CA_CERTS','/private/ca.pem'],['LD_IMAP_FUTURE','/private/future']])test('environment preload refuses reuse: '+key,async()=>{
 const w=await world();try{
  const before=await w.compute();
  w.system.env[key]=value;const fp=await w.compute();
  assert.notEqual(fp.sha256.eligibility,before.sha256.eligibility);
  assert.doesNotMatch(JSON.stringify(fp),/\/private\//);
  assert.ok(unknowns(fp).includes('UNAPPROVED_ENV_VARIABLE '+key));
  assert.equal(decideReuse({current:fp,baseline:sealedBaseline(fp)}).decision,'FULL_RUN_REQUIRED');
 }finally{await w.close();}
});
test('real script entry without Node CLI flags has a clean CLI fingerprint',async()=>{
 const w=await world();try{
  const entry=join(w.root,'entry.mjs'),module=pathToFileURL(join(import.meta.dirname,'fingerprint.mjs')).href;
  await writeFile(entry,`import {execArgvManifest,unknowns} from ${JSON.stringify(module)};const cli=execArgvManifest(process.execArgv);console.log(JSON.stringify({cli,reasons:unknowns({eligibility:{locale:{execArgv:cli}}}).filter(x=>x.startsWith('UNSEALED_CLI_'))}));`);
  const env={...process.env};for(const key of ['NODE_OPTIONS','NODE_PATH','LD_PRELOAD','LD_AUDIT','OPENSSL_CONF','OPENSSL_MODULES','OPENSSL_ENGINES'])delete env[key];
  const child=spawnSync(process.execPath,[entry],{encoding:'utf8',env});
  assert.equal(child.status,0,child.stderr);const result=JSON.parse(child.stdout);
  assert.equal(result.cli.count,0);assert.deepEqual(result.cli.entries,[]);assert.deepEqual(result.reasons,[]);
 }finally{await w.close();}
});
test('secondary srcset candidates and nested stylesheet references cannot hide external resources',async()=>{
 const w=await world();try{
  w.fixtures[0].files['index.html']=Buffer.from('<link rel="stylesheet" href="assets/main.css"><img srcset="a.png 1x, https://cdn.invalid/b.png 2x">');
  w.fixtures[0].files['a.png']=Buffer.from('png');w.fixtures[0].files['assets/main.css']=Buffer.from('@import "https://cdn.invalid/extra.css";');
  const fp=await w.compute(),gaps=unknowns(fp);assert.ok(gaps.some(x=>x.includes('cdn.invalid/b.png')));assert.ok(gaps.some(x=>x.includes('cdn.invalid/extra.css')));
 }finally{await w.close();}
});

test('Playwright platform revision override hashes the build actually selected by its registry',async()=>{
 const w=await world();try{
  w.system.browserHostPlatform='ubuntu20.04-x64';const path='node_modules/playwright-core/browsers.json';
  const {readFile}=await import('node:fs/promises');const declared=JSON.parse(await readFile(join(w.root,path)));declared.browsers.find(x=>x.name==='webkit').revisionOverrides={'ubuntu20.04-x64':'old'};await put(w.root,path,JSON.stringify(declared));
  const target='webkit_ubuntu20.04_x64_special-old/bin/webkit';await put(w.browsers,target,'actual-a');const a=await w.compute();assert.equal(a.eligibility.browsers.webkit.revision,'old');
  await put(w.browsers,target,'actual-b');const b=await w.compute();assert.notEqual(a.sha256.total,b.sha256.total);
 }finally{await w.close();}
});
