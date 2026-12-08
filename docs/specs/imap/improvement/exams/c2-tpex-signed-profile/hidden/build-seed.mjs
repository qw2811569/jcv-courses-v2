// Maintainer-only, Node-only seed extraction. Use the pinned source ZIP/tree.
import {registerHooks} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
if(process.argv.length!==4)throw Error('usage: build-seed.mjs PINNED_SOURCE_TREE OUT_FILE');
registerHooks({resolve(specifier,context,next){
  if(specifier==='ajv/dist/2020.js')return {url:new URL('./ajv-adapter.mjs',import.meta.url).href,shortCircuit:true};
  return next(specifier,context);
}});
const source=resolve(process.argv[2]);
const {coreFixture}=await import(pathToFileURL(join(source,'lecture/新手投資講座/industry-map/test/core-fixtures.mjs')));
const {criticalCodes}=await import(pathToFileURL(join(source,'lecture/新手投資講座/industry-map/pipeline/critical-codes.mjs')));
const f=coreFixture();
const seed={sourceCommit:'f49d4934ff5936c2abd4b635c1685f33d172a3ad',source:'lecture/新手投資講座/industry-map/test/core-fixtures.mjs:coreFixture',calendar:f.calendar,
  representativeCodes:f.judgment.directions.map(row=>row.representative.code),criticalCodes:criticalCodes(f.judgment),
  stocks:f.market.stocks.map(({code,name,market,close,industry,industryCode})=>({code,name,market,close,industry,industryCode}))};
await writeFile(resolve(process.argv[3]),JSON.stringify(seed,null,2)+'\n');
