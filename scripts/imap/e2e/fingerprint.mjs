#!/usr/bin/env node
// IMAP-R023: fingerprint the recorded inputs of a full browser matrix. Two manifests:
// OS/driver and user-fontconfig coverage boundaries are documented in README.md.
// browserInputs = exact bytes the loopback server can serve per fixture (no field stripping);
// eligibility = sources, toolchain, browser builds, OS/fonts, locale and matrix of the run.
// Any input that cannot be read becomes null and is reported by unknowns(); unknown never reuses.
import { readFile,readdir,lstat,readlink,realpath,stat,writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join,resolve,relative,dirname,sep,posix } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import os from 'node:os';

export const SCHEMA='imap.e2e-fingerprint/v1';
const IMAP='lecture/新手投資講座/industry-map/';
// Whole directories: harness, assertions, fault suites, renderer, projector, engine, pipeline, schema (vendor included).
export const SOURCE_DIRS=['scripts/imap/e2e',IMAP+'render',IMAP+'lib',IMAP+'engine',IMAP+'pipeline',IMAP+'schema'];
// Static import / import.meta.url closure is walked from these; anything reached outside SOURCE_DIRS is added too.
// Python/root adapters are not discoverable through JS imports. Seal them explicitly,
// including 5A's byte limits, subprocess timeout and output cap (source constants).
export const SOURCE_ENTRIES=['scripts/imap/e2e/run.mjs','scripts/imap/e2e/fixtures.mjs','scripts/imap/e2e/server.mjs','scripts/imap/e2e/export-fixtures.mjs','scripts/imap/e2e/audit-results.mjs','scripts/imap/e2e/fingerprint.mjs','scripts/imap/e2e/reuse.mjs','scripts/imap/staging.py','scripts/imap/staging-admin.py','scripts/imap/imap-admin'];
// Data the fixture generator reads through computed paths (guarded by fingerprint-trace.test.mjs).
const PREVIEW_FILES=['index.html','packet.json','release.json','status.json','data/stocks.json','assets/fonts/InterVariable.woff2','assets/fonts/OFL.txt'];
export const FIXTURE_DATA_FILES=[IMAP+'research/judgment/2026-10-09-c.json',IMAP+'research/rubric/2026-10-09-negval.json',IMAP+'test/fixtures/rubric-v2-20261008.json','migration/industry-map/chart-candidates/data-contract.json',...['full','early'].flatMap(d=>PREVIEW_FILES.map(f=>`migration/industry-map/page-v3-preview/${d}/${f}`))];
export const LOCK_FILES=['package.json','package-lock.json'];
// Browsers run.mjs launches headless: chromium headless:true uses the headless shell; full chromium kept for fallback.
export const BROWSER_BUILDS=['chromium','chromium-headless-shell','firefox','webkit'];
// Reuse allowlist, NOT a capture filter. Every present variable is sealed below;
// any name outside this minimal list refuses reuse, including empty values.
export const ENV_KEYS=/^(HOME|USER|LOGNAME|SHELL|LANG|LANGUAGE|LC_[A-Z_]+|TZ|TERM|PWD|PATH)$/;
export const FONT_PATTERNS=['sans-serif','serif','monospace','system-ui','sans-serif:lang=zh-tw','serif:lang=zh-tw','monospace:lang=zh-tw','sans-serif:lang=en','Inter'];

const FULL_ENGINES=['chromium','firefox','webkit'],FULL_WIDTHS=[320,375,390,414,768,1024,1280,1440,1920];
export const FULL_FIXTURES=['full','early-snapshot','zero-priority','multiple-priority','tie','signed-top','all-negative','cross-zero','all-zero','null-value','long-name','heat-0','heat-1','heat-5','heat-8','heat-11','early-previous-day','early-mismatch'];
export const DEFAULT_CLOCK='2026-10-10T04:00:00.000Z';
// Thresholds identical to the full run; only width/fixture/round counts shrink. run.mjs adds the 390 reduce row itself.
export const SMOKE={engines:FULL_ENGINES,widths:[375,1440],fixtures:['full','early-snapshot','all-negative'],repeat:1};
export function matrixConfig({mode='LOCAL_FIXTURE',engines=FULL_ENGINES,widths=FULL_WIDTHS,fixtures=FULL_FIXTURES,repeat=2,maxHeight=560,maxRatio=1.25,clock=DEFAULT_CLOCK,pageConcurrency=1,credentialsConfigured=false}={}) {
 return {mode,engines:[...engines],widths:[...widths],reducedMotionRows:[390],viewportHeight:900,mobileRule:'width<=414&&engine!==firefox:isMobile+hasTouch',fixtures:[...fixtures],repeat,maxHeight,maxRatio,clock,pageConcurrency,credentialsConfigured};
}
export const FULL_MATRIX=matrixConfig();
export const SMOKE_MATRIX=matrixConfig(SMOKE);

export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export function stable(value) {
 if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';
 return JSON.stringify(value===undefined?null:value);
}
const digest=value=>sha256(stable(value));
const toPosix=p=>p.split(sep).join('/');
const readOrNull=async p=>{try{return await readFile(p);}catch{return null;}};
async function hashStream(path){const h=createHash('sha256');for await(const chunk of createReadStream(path))h.update(chunk);return h.digest('hex');}

async function walk(root,dir,out) {
 let entries;try{entries=await readdir(join(root,dir),{withFileTypes:true});}catch{return false;}
 for(const e of entries.sort((a,b)=>a.name<b.name?-1:1)){const rel=dir?dir+'/'+e.name:e.name;if(e.isDirectory()){if(!await walk(root,rel,out))return false;}else out.push(rel);}
 return true;
}
const IMPORT_PATTERNS=[/\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g,/\bimport\s*['"]([^'"]+)['"]/g,/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,/\bnew URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g];
// Relative module/asset references of one source file; bare specifiers are covered by lockfile + installed versions.
export function localReferences(text) {
 const refs=new Set();for(const re of IMPORT_PATTERNS)for(const m of text.matchAll(re))if(/^\.{1,2}\//.test(m[1])&&!m[1].endsWith('/'))refs.add(m[1]);
 return [...refs].sort();
}
export async function sourceManifest(root) {
 const files=new Set(),missing=[],outside=[];
 for(const d of SOURCE_DIRS){const list=[];if(!await walk(root,d,list))missing.push(d+'/');list.forEach(f=>files.add(f));}
 for(const f of [...FIXTURE_DATA_FILES,...LOCK_FILES])files.add(f);
 const queue=[...SOURCE_ENTRIES],seen=new Set();
 while(queue.length){
  const rel=queue.shift();if(seen.has(rel))continue;seen.add(rel);files.add(rel);
  if(!/\.(mjs|js|cjs)$/.test(rel))continue;
  const bytes=await readOrNull(join(root,rel));if(!bytes)continue;
  for(const ref of localReferences(bytes.toString('utf8'))){
   const target=posix.normalize(posix.join(posix.dirname(rel),ref.split(/[?#]/)[0]));
   if(target.startsWith('../'))outside.push(rel+' -> '+ref);else queue.push(target);
  }
 }
 const rows=[];
 for(const path of [...files].sort()){const bytes=await readOrNull(join(root,path));if(!bytes){missing.push(path);rows.push({path,bytes:null,sha256:null});}else rows.push({path,bytes:bytes.length,sha256:sha256(bytes)});}
 return {files:rows,missing:missing.sort(),outsideRoot:outside.sort()};
}

const SERVED_BASE='http://fixture.invalid/industry-map/current/';
const servedName=url=>{const u=new URL(url);if(u.origin!=='http://fixture.invalid')return null;return u.pathname==='/industry-map/status.json'?'status.json':u.pathname.startsWith('/industry-map/current/')?decodeURIComponent(u.pathname.slice('/industry-map/current/'.length))||'index.html':u.pathname;};
// Page resources the browser itself would load (not <a href> navigation targets).
export function pageReferences(html) {
 const refs=new Set();
 for(const m of html.matchAll(/<(script|link|img|iframe|source|video|audio|embed|object|track|image|use)\b[^>]*?\s(?:src|href|data|xlink:href|srcset)\s*=\s*["']([^"']+)["']/gi)){const tag=html.slice(m.index).match(/^[^>]*>/)?.[0]??m[0];for(const a of tag.matchAll(/\b(src|href|data|xlink:href|srcset)\s*=\s*["']([^"']+)["']/gi))for(const candidate of a[1].toLowerCase()==='srcset'?a[2].split(','):[a[2]])refs.add(candidate.trim().split(/\s+/)[0]);}
 for(const m of html.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g))refs.add(m[1]);
 for(const m of html.matchAll(/\b(?:fetch|import)\(\s*["']([^"']+)["']/g))refs.add(m[1]);
 for(const m of html.matchAll(/\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g))refs.add(m[1]);
 for(const m of html.matchAll(/@import\s+["']([^"']+)["']/g))refs.add(m[1]);
 return [...refs].filter(r=>!/^(#|data:|blob:|about:|javascript:|mailto:)/i.test(r)).sort();
}
export function browserInputManifest(fixtures) {
 const out={};
 for(const f of [...fixtures].sort((a,b)=>a.name<b.name?-1:1)){
  const files=Object.entries(f.files).map(([path,bytes])=>({path,bytes:bytes.length,sha256:sha256(bytes)})).sort((a,b)=>a.path<b.path?-1:1);
  const external=[],missing=[],local=[];
  for(const [path,bytes] of Object.entries(f.files).filter(([p])=>/\.(html|css|js|mjs|svg)$/.test(p)))for(const ref of pageReferences(bytes.toString('utf8'))){
   let url;try{url=new URL(ref,new URL(path,SERVED_BASE));}catch{missing.push(ref);continue;}
   const name=servedName(url.href);if(name===null){external.push(url.href);continue;}
   local.push(name);if(!f.files[name])missing.push(name);
  }
  if(!f.files['index.html'])missing.push('index.html');
  out[f.name]={files,references:{local:[...new Set(local)].sort(),missing:[...new Set(missing)].sort(),external:[...new Set(external)].sort()}};
 }
 return {fixtures:out};
}

// Follow links as well as hashing their names: fontconfig links commonly leave /etc/fonts.
// Unreadable targets, special files and cycles make the whole tree unknown; never hash a partial tree.
async function treeManifest(dir,ancestors=new Set()) {
 try{
  const canonical=await realpath(dir);if(ancestors.has(canonical))return null;
  const next=new Set([...ancestors,canonical]),list=[];if(!await walk(dir,'',list))return null;
  const entries=[];let bytes=0;
  for(const path of list){
   const p=join(dir,path),s=await lstat(p),link=s.isSymbolicLink()?await readlink(p):undefined,target=link===undefined?s:await stat(p);
   if(target.isDirectory()){
    const tree=await treeManifest(p,next);if(!tree)return null;
    bytes+=tree.bytes;entries.push({path,link,tree});continue;
   }
   if(!target.isFile())return null;
   bytes+=target.size;entries.push({path,...(link===undefined?{}:{link}),bytes:target.size,executable:!!(target.mode&0o111),sha256:await hashStream(p)});
  }
  return {files:entries.length,bytes,sha256:digest(entries),entries};
 }catch{return null;}
}
async function fontFilesManifest(list) {
 if(!list?.length)return null;
 const files=[...new Set(list.map(row=>row.split('|')[0]))].sort(),out=[];
 for(const path of files){const bytes=await readOrNull(path);out.push({path,bytes:bytes?.length??null,sha256:bytes?sha256(bytes):null});}
 return out;
}
export function browsersPath({env,root,platform,home}) {
 const p=env.PLAYWRIGHT_BROWSERS_PATH;
 if(p==='0')return join(root,'node_modules/playwright-core/.local-browsers');
 if(p)return resolve(p);
 return platform==='darwin'?join(home,'Library/Caches/ms-playwright'):platform==='win32'?join(env.LOCALAPPDATA??home,'ms-playwright'):join(env.XDG_CACHE_HOME??join(home,'.cache'),'ms-playwright');
}
const run=(cmd,args)=>{const r=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:256*1024**2,env:process.env});return r.status===0&&!r.error?r.stdout:null;};
export function defaultSystem() {
 const report=process.report?.getReport?.();
 return {versions:{...process.versions},platform:process.platform,arch:process.arch,kernel:os.release(),cpus:os.cpus().map(c=>c.model),glibc:report?.header?.glibcVersionRuntime??(process.platform==='linux'?null:'n/a'),
  env:process.env,execArgv:process.execArgv,intl:Intl.DateTimeFormat().resolvedOptions(),home:os.homedir(),exec:run,osReleaseFile:'/etc/os-release',fontConfigDir:'/etc/fonts'};
}
const lines=text=>text===null?null:text.split('\n').map(s=>s.trimEnd()).filter(Boolean).sort();
const listDigest=list=>list===null?null:{count:list.length,sha256:digest(list)};
// Content digests are not encryption. Never inspect an unapproved env value:
// its name alone is sufficient to refuse reuse, including when it is empty.
const secretValue=value=>({empty:value.length===0,bytes:Buffer.byteLength(value),sha256:sha256(value)});
export function environmentVariablesManifest(env) {
 return Object.fromEntries(Object.keys(env).sort().map(key=>[key,ENV_KEYS.test(key)?secretValue(String(env[key])):{allowlisted:false}]));
}
export function execArgvManifest(argv=[]) {
 const entries=[];
 const moduleOptions=['--import','--require','-r','--loader','--experimental-loader','--experimental-config-file','--snapshot-blob'];
 for(let i=0;i<argv.length;i++){
  const arg=String(argv[i]);let kind='flag',value=arg;
  // Node accepts underscores in option names, but execArgv preserves spelling.
  // Normalize only the name: values/paths stay byte-exact in the sealed digest.
  const option=arg.startsWith('--')?arg.split('=')[0].replaceAll('_','-'):arg;
  if(moduleOptions.includes(option)){kind=option==='-r'?'require':option.slice(2);if(!arg.includes('='))value=arg+'\0'+String(argv[++i]??'');}
  else if(option==='--experimental-default-config-file')kind='experimental-default-config-file';
  else if(/^-r.+/.test(arg))kind='require';
  entries.push({kind,...secretValue(value)});
 }
 return {count:entries.length,sha256:digest(entries),entries};
}
export async function environmentManifest(root,sys=defaultSystem()) {
 const pkg=async name=>{const b=await readOrNull(join(root,'node_modules',name,'package.json'));return b?{version:JSON.parse(b).version,sha256:sha256(b)}:null;};
 const browsersJson=await readOrNull(join(root,'node_modules/playwright-core/browsers.json'));
 const declared=browsersJson?JSON.parse(browsersJson).browsers:null,base=browsersPath({env:sys.env,root,platform:sys.platform,home:sys.home});
 let hostPlatform=sys.browserHostPlatform;
 if(!hostPlatform)try{({hostPlatform}=await import(pathToFileURL(join(root,'node_modules/playwright-core/lib/server/utils/hostPlatform.js')).href));}catch{}
 const browsers={};
 for(const name of BROWSER_BUILDS){
  const row=declared?.find(b=>b.name===name);
  if(!row){browsers[name]=null;continue;}
  if(row.revisionOverrides&&!hostPlatform){browsers[name]=null;continue;}
  const override=row.revisionOverrides?.[hostPlatform],revision=override??row.revision;
  const install=(override?`${name}_${hostPlatform}_special`:name).replaceAll('-','_')+'-'+(revision??'');
  browsers[name]={revision:revision??null,browserVersion:row.browserVersion??null,installDir:install,tree:await treeManifest(join(base,install))};
 }
 const env=environmentVariablesManifest(sys.env);
 const fontList=lines(sys.exec('fc-list',['--format','%{file}|%{family}|%{style}|%{fontversion}|%{index}\n']));
 // Ordered fallback chain (not sorted): order decides which glyph source the browser picks.
 const fallback=Object.fromEntries(FONT_PATTERNS.map(p=>{const out=sys.exec('fc-match',['-s','--format','%{file}|%{family}|%{style}\n',p]);return [p,out===null?null:out.split('\n').filter(Boolean).slice(0,24)];}));
 const pkgList=lines(sys.exec('dpkg-query',['-W','-f','${Package}:${Architecture}=${Version}\n']))??lines(sys.exec('rpm',['-qa']));
 const osRelease=await readOrNull(sys.osReleaseFile);
 const cpuModels=[...new Set(sys.cpus)].sort();
 return {
  toolchain:{node:sys.versions,playwright:await pkg('playwright'),playwrightCore:await pkg('playwright-core'),browsersJson:browsersJson?sha256(browsersJson):null,installedModules:await treeManifest(join(root,'node_modules'))},
  browsers,
  os:{platform:sys.platform,arch:sys.arch,kernel:sys.kernel,glibc:sys.glibc,osRelease:osRelease?sha256(osRelease):null,packages:listDigest(pkgList),cpu:{models:cpuModels,count:sys.cpus.length}},
  fonts:{list:listDigest(fontList),files:await fontFilesManifest(fontList),fallback,fontconfig:await treeManifest(sys.fontConfigDir)},
  locale:{intlLocale:sys.intl.locale,timeZone:sys.intl.timeZone,calendar:sys.intl.calendar,numberingSystem:sys.intl.numberingSystem,env,execArgv:execArgvManifest(sys.execArgv)}
 };
}

export function seal(browserInputs,eligibility) {
 const b=digest(browserInputs),e=digest(eligibility);
 return {schema:SCHEMA,sha256:{browserInputs:b,eligibility:e,total:sha256(b+'\n'+e)},browserInputs,eligibility};
}
export function verifySeal(fp) {
 if(!fp||fp.schema!==SCHEMA||!fp.sha256||!fp.browserInputs||!fp.eligibility)return false;
 const again=seal(fp.browserInputs,fp.eligibility).sha256;
 return again.browserInputs===fp.sha256.browserInputs&&again.eligibility===fp.sha256.eligibility&&again.total===fp.sha256.total;
}
// Every null leaf, missing file, unresolved page reference or external resource is a reason to run in full.
export function unknowns(fp) {
 const out=[];
 const scan=(v,path)=>{if(v===null||v===undefined)out.push('UNKNOWN '+path);else if(Array.isArray(v))v.forEach((x,i)=>scan(x,path+'['+i+']'));else if(typeof v==='object')for(const k of Object.keys(v))scan(v[k],path+'.'+k);};
 scan(fp.eligibility,'eligibility');scan(fp.browserInputs,'browserInputs');
 // Missing keys and empty collections are unknown too. A sealed {} is not evidence of an environment.
 const required=(v,path)=>{if(v===null||v===undefined||typeof v!=='object'||!Object.keys(v).length)out.push('UNKNOWN '+path);};
 for(const path of ['sources.files','sources.missing','sources.outsideRoot','toolchain.node','toolchain.playwright','toolchain.playwrightCore','toolchain.browsersJson','toolchain.installedModules','os.platform','os.arch','os.kernel','os.glibc','os.osRelease','os.packages','os.cpu.models','os.cpu.count','fonts.list','fonts.files','fonts.fallback','fonts.fontconfig','locale.intlLocale','locale.timeZone','locale.calendar','locale.numberingSystem','locale.env']){
  const value=path.split('.').reduce((v,k)=>v?.[k],fp.eligibility);if(value===undefined)out.push('UNKNOWN eligibility.'+path);
 }
 for(const k of ['sources','toolchain','browsers','os','fonts','locale','matrix'])required(fp.eligibility?.[k],'eligibility.'+k);
 for(const [v,path] of [[fp.eligibility?.sources?.files,'eligibility.sources.files'],[fp.eligibility?.toolchain?.installedModules,'eligibility.toolchain.installedModules'],[fp.eligibility?.fonts?.files,'eligibility.fonts.files'],[fp.browserInputs?.fixtures,'browserInputs.fixtures']])required(v,path);
 for(const name of BROWSER_BUILDS){required(fp.eligibility?.browsers?.[name],'eligibility.browsers.'+name);if(!fp.eligibility?.browsers?.[name]?.tree?.files)out.push('UNKNOWN eligibility.browsers.'+name+'.tree');}
 for(const name of fp.eligibility?.matrix?.fixtures??[]){
  const f=fp.browserInputs?.fixtures?.[name];for(const k of ['local','missing','external'])if(!Array.isArray(f?.references?.[k]))out.push('UNKNOWN browserInputs.fixtures.'+name+'.references.'+k);required(f,'browserInputs.fixtures.'+name);required(f?.files,'browserInputs.fixtures.'+name+'.files');
  if(!f?.files?.some(r=>r.path==='index.html'))out.push('MISSING_PAGE_REFERENCE '+name+':index.html');
 }
 for(const pattern of FONT_PATTERNS)required(fp.eligibility?.fonts?.fallback?.[pattern],'eligibility.fonts.fallback.'+pattern);
 if(!fp.eligibility?.fonts?.list?.count)out.push('UNKNOWN eligibility.fonts.list');
 if(!fp.eligibility?.os?.packages?.count)out.push('UNKNOWN eligibility.os.packages');
 const execArgv=fp.eligibility?.locale?.execArgv;
 if(!execArgv||!Array.isArray(execArgv.entries))out.push('UNKNOWN eligibility.locale.execArgv');
 // Config files can inject imports without exposing them through NODE_OPTIONS or
 // execArgv; snapshots can likewise execute code whose bytes are not sealed here.
 else for(const entry of execArgv.entries){
  if(['import','require','loader','experimental-loader','experimental-config-file','experimental-default-config-file','snapshot-blob'].includes(entry.kind))out.push('UNSEALED_CLI_MODULE '+entry.kind);
  // No extra CLI option is currently allowlisted: even an unchanged option can
  // reference mutable ICU/OpenSSL data or eval code outside the source manifest.
  else out.push('UNSEALED_CLI_OPTION '+entry.kind);
 }
 for(const key of Object.keys(fp.eligibility?.locale?.env??{}))if(!ENV_KEYS.test(key))out.push('UNAPPROVED_ENV_VARIABLE '+key);
 for(const m of fp.eligibility?.sources?.missing??[])out.push('MISSING_SOURCE '+m);
 for(const m of fp.eligibility?.sources?.outsideRoot??[])out.push('SOURCE_OUTSIDE_ROOT '+m);
 for(const [name,f] of Object.entries(fp.browserInputs?.fixtures??{})){for(const m of f?.references?.missing??[])out.push(`MISSING_PAGE_REFERENCE ${name}:${m}`);for(const x of f?.references?.external??[])out.push(`EXTERNAL_PAGE_RESOURCE ${name}:${x}`);}
 return [...new Set(out)];
}
export async function computeFingerprint({root=resolve(import.meta.dirname,'../../..'),fixtures,matrix=FULL_MATRIX,system}={}) {
 if(!fixtures){const {loadFixture}=await import('./fixtures.mjs');fixtures=[];for(const n of matrix.fixtures)fixtures.push(await loadFixture(n));}
 const list=fixtures instanceof Map?[...fixtures.values()]:fixtures;
 const env=await environmentManifest(root,system??defaultSystem());
 return seal(browserInputManifest(list),{sources:await sourceManifest(root),...env,matrix});
}
// Dotted paths where two values differ (bounded), for human-readable reasons.
export function differences(a,b,path='',out=[],limit=20) {
 if(out.length>=limit)return out;
 if(stable(a)===stable(b))return out;
 if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){for(const k of [...new Set([...Object.keys(a),...Object.keys(b)])].sort())differences(a[k],b[k],path?path+'.'+k:k,out,limit);return out;}
 if(Array.isArray(a)&&Array.isArray(b)&&a.every(x=>x&&x.path)&&b.every(x=>x&&x.path)){
  const am=new Map(a.map(x=>[x.path,x])),bm=new Map(b.map(x=>[x.path,x]));
  for(const p of [...new Set([...am.keys(),...bm.keys()])].sort())if(stable(am.get(p))!==stable(bm.get(p))&&out.length<limit)out.push(`${path}[${p}] ${!am.has(p)?'ADDED_IN_BASELINE_ONLY':!bm.has(p)?'ADDED':'CHANGED'}`);
  return out;
 }
 out.push(path||'(root)');return out;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const argv=process.argv.slice(2),value=(k,d)=>argv.includes(k)?argv[argv.indexOf(k)+1]:d;
 if(argv.includes('--help')){console.log('node scripts/imap/e2e/fingerprint.mjs [--out FILE] [--smoke]  # full matrix config by default');process.exit(0);}
 const fp=await computeFingerprint({matrix:argv.includes('--smoke')?SMOKE_MATRIX:FULL_MATRIX});
 const bytes=JSON.stringify(fp,null,2)+'\n';if(value('--out'))await writeFile(resolve(value('--out')),bytes);
 console.log(JSON.stringify({sha256:fp.sha256,unknowns:unknowns(fp)}));
}
