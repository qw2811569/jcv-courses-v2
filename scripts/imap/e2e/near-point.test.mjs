import test from 'node:test';
import assert from 'node:assert/strict';
import {nearPointClick} from './near-point.mjs';
test('late near-point input does not dispatch a readout after deadline',async()=>{
 let release,reads=0,cleanups=0;const pending=new Promise(r=>release=r);
 // settle requires seven callbacks; this stub represents a completed synchronization.
 const node={evaluate:async fn=>fn.toString().includes('scrollIntoView')?undefined:{x:10,y:10}},page={evaluate:async fn=>{
  const code=fn.toString();if(code.includes('document.fonts.ready'))return {frameSource:'NATIVE_UNEMULATED',nativeCallbacks:7};
  if(code.includes('navigator.maxTouchPoints'))return false;
  if(code.includes('removeEventListener')){cleanups++;return;}
  reads++;return {trusted:true,actual:'correct'};
 },mouse:{click:()=>pending}};
 await assert.rejects(nearPointClick(page,node,['correct']),/TOOL_DEADLINE_EXCEEDED: near-point input and readout/);
 release();await new Promise(r=>setTimeout(r,10));assert.equal(reads,0);assert.equal(cleanups,1);
});
test('near-point listener is cleaned when touch detection fails before input',async()=>{
 let cleanups=0,inputs=0;const node={evaluate:async fn=>fn.toString().includes('scrollIntoView')?undefined:{x:10,y:10}},page={evaluate:async fn=>{
  const code=fn.toString();if(code.includes('document.fonts.ready'))return {frameSource:'NATIVE_UNEMULATED',nativeCallbacks:7};
  if(code.includes('navigator.maxTouchPoints'))throw Error('touch capability unavailable');
  if(code.includes('removeEventListener')){cleanups++;return;}
 },mouse:{click:async()=>{inputs++;}}};
 await assert.rejects(nearPointClick(page,node,['correct']),/touch capability unavailable/);assert.equal(cleanups,1);assert.equal(inputs,0);
});
