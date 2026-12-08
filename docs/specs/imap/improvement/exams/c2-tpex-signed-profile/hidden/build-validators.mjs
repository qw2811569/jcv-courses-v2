// Maintainer-only regeneration; NOT imported or run by score.mjs.
// Run from the exam checkout with an already installed temporary source tree:
// node EXAM/hidden/build-validators.mjs SOURCE_TREE EXAM/hidden
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
if(process.argv.length!==4)throw Error('usage: build-validators.mjs SOURCE_TREE OUT_DIR');
const source=resolve(process.argv[2]),out=resolve(process.argv[3]);
const require=createRequire(join(source,'package.json'));
const {default:Ajv2020}=await import(pathToFileURL(require.resolve('ajv/dist/2020.js')));
const {default:standaloneCode}=await import(pathToFileURL(require.resolve('ajv/dist/standalone/index.js')));
if(require('ajv/package.json').version!=='8.20.0')throw Error('exact Ajv 8.20.0 required');
const ajv=new Ajv2020({strict:false,allErrors:true,code:{source:true}}),map={},hashes={};
for(const kind of ['calendar','market','critical-market']){
  const schema=JSON.parse(readFileSync(join(source,'lecture/新手投資講座/industry-map/schema',kind+'-v1.schema.json'),'utf8'));
  const name=kind.replaceAll('-','_');ajv.addSchema(schema,name);map[name]=name;
  hashes[createHash('sha256').update(JSON.stringify(schema)).digest('hex')]=name;
}
const generated=standaloneCode(ajv,map).replaceAll('require("ajv/dist/runtime/equal")','require("./deep-equal.cjs")');
writeFileSync(join(out,'schema-validators.cjs'),generated);
writeFileSync(join(out,'schemas.json'),JSON.stringify(hashes,null,2)+'\n');
copyFileSync(join(source,'node_modules/ajv/LICENSE'),join(out,'AJV-LICENSE.txt'));
copyFileSync(require.resolve('fast-deep-equal'),join(out,'deep-equal.cjs'));
copyFileSync(join(source,'node_modules/fast-deep-equal/LICENSE'),join(out,'DEEP-EQUAL-LICENSE.txt'));
