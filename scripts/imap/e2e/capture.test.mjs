import test from 'node:test';
import assert from 'node:assert/strict';
import {capture,CaptureError,probeSuite} from './capture.mjs';
import {abortControl,workerResources,workerGroup} from './workers.mjs';
for(const fault of ['scroll','evaluate','screenshot'])test('one-time probe '+fault+' tool failure aborts the worker group and never reaches fallback/success receipt',async()=>{
 const control=abortControl();let attempts=0,fallback=0,accepted=false,closed=[];
 const fail=kind=>{if(kind===fault&&++attempts===1)throw Error('one-time '+fault+' failure');};
 const page={locator:()=>({evaluate:async()=>fail('scroll')}),evaluate:async fn=>{fail('evaluate');return String(fn).includes('status:document.fonts.status')?{status:'loaded',inter:['loaded']}:undefined;},screenshot:async()=>fail('screenshot')};
 const task=()=>probeSuite(async()=>{await capture(page,{path:'not-written.png',scrollSelector:'#status'});},async()=>{fallback++;await capture(page,{path:'fallback-not-written.png'});});
 await assert.rejects(async()=>{await workerGroup(control,[workerResources(control,{startServer:async()=>({close:async()=>closed.push('server')}),launchBrowser:async()=>({close:async()=>closed.push('browser')})},task)]);accepted=true;},e=>e instanceof CaptureError&&e.cause.message==='one-time '+fault+' failure');
 assert.equal(attempts,1);assert.equal(fallback,0);assert.equal(accepted,false);assert.deepEqual(closed.sort(),['browser','server']);assert.ok(control.error instanceof CaptureError);
});
test('ordinary probe assertion exception records a failed suite; a fallback capture error still rejects',async()=>{
 let fallback=0;await probeSuite(async()=>{throw Error('assertion timed out');},async()=>{fallback++;});assert.equal(fallback,1);
 await assert.rejects(probeSuite(async()=>{throw Error('assertion timed out');},async()=>{throw new CaptureError(Error('fallback capture failure'));}),CaptureError);
});
