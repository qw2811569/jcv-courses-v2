#!/usr/bin/env node
// Test-site-only fixtures; no canonical research, current pointer or live market mutation.
import { mkdir,writeFile,readFile } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { loadFixture,names,hash } from './fixtures.mjs';
const [outArg,bundle,payloadArg]=process.argv.slice(2);
if(!outArg||!payloadArg||!/^[a-f0-9]{64}$/.test(bundle??''))throw Error('Usage: export-fixtures.mjs OUT BUNDLE_SHA PAYLOAD_DIR');
const out=resolve(outArg);await mkdir(out,{recursive:true});
const payload=resolve(payloadArg),repo=resolve(import.meta.dirname,'../../..'),bundleManifest=JSON.parse(await readFile(join(payload,'bundle-manifest.json')));
const sourceFiles=[];for(const row of bundleManifest.files.filter(r=>r.path.startsWith('lecture/新手投資講座/industry-map/'))){const actual=hash(await readFile(join(repo,row.path)));if(actual!==row.sha256||hash(await readFile(join(payload,row.path)))!==row.sha256)throw Error('Candidate source drift: '+row.path);sourceFiles.push({path:row.path,sha256:actual});}
const generatorSha256=hash(await readFile(join(repo,'scripts/imap/e2e/fixtures.mjs')));
const fixtures=[];
for(const name of names){const f=await loadFixture(name);const files=[];for(const [path,bytes]of Object.entries(f.files)){const target=join(out,name,path);await mkdir(resolve(target,'..'),{recursive:true});await writeFile(target,bytes,{flag:'wx'});files.push({path:name+'/'+path,bytes:bytes.length,sha256:hash(bytes)});}fixtures.push({name,synthetic:f.synthetic,marketDate:f.marketDate,fullMarketDate:f.fullMarketDate,files});}
const manifest={schema:'imap.staging-fixtures/v1',candidateBundleSha256:bundle,sourceCommit:bundleManifest.sourceCommit,sourceFiles,generatorSha256,fixtureNames:names,fixtures};
await writeFile(join(out,'fixtures-manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify({fixtures:fixtures.length,files:fixtures.reduce((n,f)=>n+f.files.length,0),manifestSha256:hash(await readFile(join(out,'fixtures-manifest.json')))}));
