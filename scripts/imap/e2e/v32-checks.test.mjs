import test from 'node:test';
import assert from 'node:assert/strict';
import { interactionErrorEvidence,v32Checks } from './v32-checks.mjs';

test('interaction evidence keeps legacy error and actual exception without ANSI or URL credentials',()=>{
 const error=new Error('\u001b[31mlocator.click: Timeout 3000ms exceeded at https://user:secret@example.test/path\u001b[0m\n\nCall log: hidden paragraph');
 error.name='TimeoutError';
 assert.deepEqual(interactionErrorEvidence(error),{error:'interaction failed or timed out',name:'TimeoutError',message:'locator.click: Timeout 3000ms exceeded at https://***@example.test/path'});
});
test('redaction precedes the 500 character limit and handles non-Error throws',()=>{
 const message='x'.repeat(480)+' https://name:'+'s'.repeat(600)+'@example.test';
 const result=interactionErrorEvidence(new Error(message));
 assert.equal(result.message.length,500);assert.ok(result.message.includes('https://***@'));assert.ok(!result.message.includes('ssss'));
 assert.equal(interactionErrorEvidence('plain failure').message,'plain failure');
 assert.equal(interactionErrorEvidence(null).name,'Error');
});
test('attempt catch emits sanitized original details without changing the failed verdict or steps',async()=>{
 const sentinel=Symbol('stop after first evidence'),error=new Error('select failed at ftp://person:password@host/path');error.name='TimeoutError';
 let row;
 const page={locator(){return {innerText:async()=>{throw error;}};}};
 await assert.rejects(v32Checks(page,{},(...args)=>{row=args;throw sentinel;},{width:1280}),e=>e===sentinel);
 assert.equal(row[0],'copy.technical-rule-hidden');assert.equal(row[1],false);
 assert.deepEqual(row[2],{error:'interaction failed or timed out',name:'TimeoutError',message:'select failed at ftp://***@host/path'});
 assert.equal(row[3],'一般頁面不露內部規則代碼；技術附註仍保留。');
});
test('group selection uses the shared stable hit-tested center input and preserves the 20-group verdict',async()=>{
 const stop=Symbol('stop after group selection'),calls=[];let group,reads=0;
 const node={evaluate:async()=>{calls.push(reads++?'hit-test':'scroll');return reads===2?{x:40,y:50,stable:true,hit:true,enabled:true,inView:true}:undefined;},click:async()=>{throw Error('locator.click must not be used');}};
 const generic={first(){return this;},nth(){return this;},getAttribute:async()=>'',innerText:async()=>'',textContent:async()=>'',focus:async()=>{},selectOption:async name=>{calls.push('select:'+name);}};
 const page={
  locator(selector){
   if(selector==='[data-chart="E1-chart"]')return node;
   if(selector==='#E1 .direction-hit')throw stop;
   if(selector==='#parallel-picker option')return {nth:()=>({getAttribute:async()=> 'second'})};
   if(selector==='#E1 g[data-direction]')return {evaluateAll:async()=>Array.from({length:20},(_,i)=>({name:i?'other':'second',chosen:i===0,points:6,opacity:i?'.08':'1',label:i?'hidden':'visible'}))};
   return generic;
  },
  evaluate:async(fn,args)=>{if(args){calls.push('settle');return {};}return false;},
  keyboard:{press:async()=>{}},mouse:{click:async(x,y)=>{assert.deepEqual([x,y],[40,50]);calls.push('native-click');},move:async()=>{calls.push('move');}}
 };
 await assert.rejects(v32Checks(page,{},(id,pass,evidence)=>{if(id==='parallel.group-selection')group={pass,evidence};if(id==='parallel.line-keyboard')throw stop;},{width:1280}),error=>error===stop);
 assert.equal(group.pass,true);assert.equal(group.evidence.length,20);
 assert.deepEqual(calls,['select:second','scroll','settle','hit-test','native-click','settle','move']);
});
test('v3.2 checks click chart controls only through the shared centerClick helper',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('./v32-checks.mjs',import.meta.url),'utf8');
 assert.deepEqual(source.match(/\.click\(/g)??[],[]);
 assert.ok(source.includes('await centerClick(page,button);'));
});
