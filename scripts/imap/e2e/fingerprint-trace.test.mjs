// IMAP-R023 guard on the real checkout: every file the fixture/renderer chain actually reads or imports
// while generating all fixtures must be inside the eligibility source manifest (no silent path filter).
import fs from 'node:fs';
import { syncBuiltinESMExports,registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve,relative,sep } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const root=resolve(import.meta.dirname,'../../..'),touched=new Set();
const record=p=>{try{const path=p instanceof URL?fileURLToPath(p):typeof p==='string'?(p.startsWith('file:')?fileURLToPath(p):p):null;if(path)touched.add(resolve(path));}catch{}};
// Installed before any IMAP module loads so module-load-time readFileSync and every import are observed.
const {readFile}=fs.promises,{readFileSync}=fs;
fs.promises.readFile=function(p,...a){record(p);return readFile.call(this,p,...a);};
fs.readFileSync=function(p,...a){record(p);return readFileSync.call(this,p,...a);};
syncBuiltinESMExports();
registerHooks({resolve(specifier,context,next){const r=next(specifier,context);if(r.url.startsWith('file:'))record(r.url);return r;}});

const {loadFixture,names}=await import('./fixtures.mjs');
const {sourceManifest,computeFingerprint,unknowns,FULL_MATRIX,defaultSystem,execArgvManifest,ENV_KEYS}=await import('./fingerprint.mjs');

test('every repo file read or imported by fixture generation is fingerprinted',async()=>{
 const fixtures=[];for(const n of names)fixtures.push(await loadFixture(n));
 // Module graph of the harness entry the browser run uses (imports only; no browser launched).
 await import('./server.mjs');await import('./checks.mjs');await import('./probes.mjs');await import('./capture.mjs');await import('./workers.mjs');await import('./observation.mjs');await import('./metadata.mjs');await import('./security.mjs');
 // Snapshot BEFORE sourceManifest reads its own inventory, and keep module-load-time reads.
 const repoFiles=[...touched].map(p=>relative(root,p).split(sep).join('/')).filter(p=>!p.startsWith('..')&&!p.startsWith('node_modules/'));
 const manifest=await sourceManifest(root),listed=new Set(manifest.files.map(f=>f.path));
 assert.ok(repoFiles.length>20,'trace observed too few files: '+repoFiles.length);
 assert.ok(repoFiles.some(p=>p.endsWith('render/page-v3-client.js'))&&repoFiles.some(p=>p.endsWith('research/judgment/2026-10-09-c.json')),'trace missed known reads');
 assert.deepEqual(repoFiles.filter(p=>!listed.has(p)).sort(),[]);
 assert.deepEqual(manifest.missing,[]);assert.deepEqual(manifest.outsideRoot,[]);
});

test('real checkout fingerprint is reproducible and covers every fixture file',async()=>{
 const fixtures=[];for(const n of names)fixtures.push(await loadFixture(n));
 // Measure the no-Node-flags invocation, separately from the test runner's flags.
 // All other source, browser, font and OS inputs still come from the real host.
 const system={...defaultSystem(),execArgv:[]};
 const a=await computeFingerprint({root,fixtures,matrix:FULL_MATRIX,system}),b=await computeFingerprint({root,fixtures:await Promise.all(names.map(n=>loadFixture(n))),matrix:FULL_MATRIX,system});
 assert.equal(a.sha256.browserInputs,b.sha256.browserInputs,'fixture regeneration is not byte-stable');
 assert.equal(a.sha256.total,b.sha256.total);
 assert.deepEqual(Object.keys(a.browserInputs.fixtures).sort(),[...names].sort());
 for(const n of names){
  assert.deepEqual(a.browserInputs.fixtures[n].files.map(f=>f.path),Object.keys(fixtures[names.indexOf(n)].files).sort());
  assert.deepEqual(a.browserInputs.fixtures[n].references.missing,[]);assert.deepEqual(a.browserInputs.fixtures[n].references.external,[]);
 }
 // Environment gaps are reported, never silently treated as equal.
 assert.deepEqual(a.eligibility.locale.execArgv,execArgvManifest([]));
 assert.deepEqual(Object.keys(a.eligibility.locale.env).sort(),Object.keys(system.env).sort(),'no environment name may be silently filtered');
 const unapproved=new Set(Object.keys(system.env).filter(key=>!ENV_KEYS.test(key)).map(key=>'UNAPPROVED_ENV_VARIABLE '+key)),reasons=unknowns(a);
 for(const reason of unapproved)assert.ok(reasons.includes(reason),reason);
 for(const u of reasons)if(!unapproved.has(u))assert.match(u,/^UNKNOWN eligibility\.(browsers|fonts|os)\./);
});

test('test runner CLI options are separately reported as unsealed',()=>{
 const execArgv=execArgvManifest(process.execArgv);
 const reasons=unknowns({eligibility:{locale:{execArgv}}}).filter(u=>u.startsWith('UNSEALED_CLI_'));
 assert.deepEqual(reasons,process.execArgv.length?['UNSEALED_CLI_OPTION flag']:[]);
});
