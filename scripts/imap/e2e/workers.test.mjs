import test from 'node:test';
import assert from 'node:assert/strict';
import {abortControl,workerResources,workerGroup,taskGroup,gatedLaunch,pageCapacity,resourceCapacity,resourceAdmission,boundedTask} from './workers.mjs';
for(const fault of ['start','launch','task','disk','browser-close','server-close'])test('worker '+fault+' failure rejects the group and closes every initialized resource',async()=>{
 const control=abortControl(),calls=[],error=Error(fault);let accepted=false;
 const factories={startServer:async()=>{calls.push('start');if(fault==='start')throw error;return {close:async()=>{calls.push('server-close');if(fault==='server-close')throw error;}};},launchBrowser:async()=>{calls.push('launch');if(fault==='launch')throw error;return {close:async()=>{calls.push('browser-close');if(fault==='browser-close')throw error;}};}};
 await assert.rejects(async()=>{await workerGroup(control,[workerResources(control,factories,async()=>{if(['task','disk'].includes(fault))throw error;return 'finished';})]);accepted=true;},e=>e===error);
 assert.equal(accepted,false);assert.equal(control.error,error);
 if(fault!=='start')assert.equal(calls.filter(v=>v==='server-close').length,1);
 if(!['start','launch'].includes(fault))assert.equal(calls.filter(v=>v==='browser-close').length,1);
});
test('deferred tasks obey concurrency and stop admitting work after a failure',async()=>{
 for(const concurrency of [1,4]){
  const control=abortControl();let active=0,peak=0;
  const values=await taskGroup(control,Array.from({length:9},(_,i)=>async()=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,5));active--;return i;}),concurrency);
  assert.deepEqual(values,[0,1,2,3,4,5,6,7,8]);assert.equal(peak,concurrency);assert.equal(active,0);
 }
 const control=abortControl(),called=[];
 await assert.rejects(taskGroup(control,[()=>{called.push(0);throw Error('failed');},()=>called.push(1)]),/failed/);
 assert.deepEqual(called,[0]);
});
test('every deferred engine rechecks capacity before launch and cleans its server on denial',async()=>{
 for(const deniedEngine of [0,1]){
  const control=abortControl(),started=[],launched=[],closed=[];
  await assert.rejects(taskGroup(control,[0,1,2].map(i=>()=>workerResources(control,{
   startServer:async()=>{started.push(i);return {close:async()=>closed.push(i)};},
   launchBrowser:()=>gatedLaunch(async()=>{if(i===deniedEngine)throw Error('Disk below 20 GiB');},async()=>{launched.push(i);return {close:async()=>{}};})
  },async()=>{}))),/Disk below 20 GiB/);
  assert.deepEqual(started,Array.from({length:deniedEngine+1},(_,i)=>i));assert.deepEqual(closed,started);assert.deepEqual(launched,started.slice(0,-1));
 }
});
test('page admission rechecks headroom at each batch and never exceeds the requested limit',async()=>{
 const GiB=1024**3;
 for(const limit of [1,2,3,4])for(const [available,expected] of [[1,1],[4.99,1],[5,2],[7.99,2],[8,4]])assert.equal(pageCapacity(available*GiB,limit),Math.min(limit,expected));
 for(const available of [-1,NaN,Infinity])assert.throws(()=>pageCapacity(available,4),/Invalid page capacity/);
 const control=abortControl(),admissions=[],completed=[];let active=0,peak=0;
 const values=await taskGroup(control,Array.from({length:7},(_,i)=>async()=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,2));active--;completed.push(i);return i;}),4,async(limit,offset)=>{assert.equal(active,0);assert.equal(completed.length,offset);const available=offset===0?1:offset===1?5:8;const capacity=pageCapacity(available*GiB,limit);admissions.push({offset,capacity});return capacity;});
 assert.deepEqual(values,[0,1,2,3,4,5,6]);assert.deepEqual(admissions,[{offset:0,capacity:1},{offset:1,capacity:2},{offset:3,capacity:4}]);assert.equal(peak,4);
});
test('admission failure publishes abort and closes the engine before any page task starts',async()=>{
 for(const admission of [async()=>{throw Error('memory read failed');},async()=>5]){
  const control=abortControl(),calls=[];
  await assert.rejects(workerResources(control,{startServer:async()=>({close:async()=>calls.push('server-close')}),launchBrowser:async()=>({close:async()=>calls.push('browser-close')})},async()=>taskGroup(control,[()=>calls.push('page')],4,admission)),/memory read failed|Invalid admitted concurrency/);
  assert.deepEqual(calls,['browser-close','server-close']);assert.ok(control.error);
 }
});
test('resource gate admits no browser under memory pressure or excessive load, then samples again before launch',async()=>{
 const GiB=1024**3,control=abortControl(),calls=[];
 assert.equal(resourceCapacity({availableBytes:2*GiB,load:0,cpuCount:12},4),0);
 assert.equal(resourceCapacity({availableBytes:8*GiB,load:24,cpuCount:12},4),0);
 const samples=[{availableBytes:2*GiB,load:0,cpuCount:12},{availableBytes:8*GiB,load:30,cpuCount:12},{availableBytes:6*GiB,load:10,cpuCount:12}];
 const result=await gatedLaunch(()=>resourceAdmission(control,async()=>{calls.push('sample');return samples.shift();},4,{delay:async()=>calls.push('wait')}),async()=>{calls.push('launch');return 'browser';});
 assert.equal(result,'browser');assert.deepEqual(calls,['sample','wait','sample','wait','sample','launch']);
});
test('unresponsive resource sampling times out, closes the initialized server, and never launches a browser',async()=>{
 const control=abortControl(),calls=[];
 await assert.rejects(workerResources(control,{startServer:async()=>({close:async()=>calls.push('server-close')}),launchBrowser:()=>gatedLaunch(()=>resourceAdmission(control,()=>new Promise(()=>{}),1,{timeoutMs:8}),async()=>calls.push('launch'))},async()=>calls.push('task')),/TOOL_DEADLINE_EXCEEDED: resource admission/);
 assert.deepEqual(calls,['server-close']);assert.ok(control.error);
});
test('stalled page handshake exceeds its outer deadline, waits for admitted peers, then closes resources and blocks the next engine',async()=>{
 const control=abortControl(),calls=[];
 const factory=()=>workerResources(control,{startServer:async()=>({close:async()=>calls.push('server-close')}),launchBrowser:async()=>({close:async()=>calls.push('browser-close')})},async()=>taskGroup(control,[()=>boundedTask(()=>new Promise(()=>{}),5,'page handshake'),async()=>{await new Promise(r=>setTimeout(r,12));calls.push('peer-finished');}],2));
 await assert.rejects(taskGroup(control,[factory,()=>calls.push('next-engine')]),/TOOL_DEADLINE_EXCEEDED: page handshake/);
 assert.deepEqual(calls,['peer-finished','browser-close','server-close']);
 assert.equal(await boundedTask(async()=>42,100,'successful page'),42);
});
test('peer at its last case observes a cleanup failure before probes; both cleanup attempts still run',async()=>{
 const control=abortControl(),calls=[];let release,ready;const barrier=new Promise(r=>release=r),started=new Promise(r=>ready=r);let probes=0;
 const factory=id=>({startServer:async()=>({close:async()=>{calls.push(id+' server');}}),launchBrowser:async()=>({close:async()=>{calls.push(id+' browser');if(id==='bad')throw Error('close failed');}})});
 const peer=workerResources(control,factory('peer'),async()=>{ready();await barrier;control.check();probes++;});await started;
 const bad=workerResources(control,factory('bad'),async()=>{});bad.catch(()=>release());
 await assert.rejects(workerGroup(control,[peer,bad]),/close failed/);assert.equal(probes,0);assert.deepEqual(calls.sort(),['bad browser','bad server','peer browser','peer server']);
});

test('extra low-load eligibility preserves the true sample and original admission deadline',async()=>{
 const control=abortControl(),waits=[];let n=0;
 const result=await resourceAdmission(control,async()=>({availableBytes:8*1024**3,load:7,cpuCount:12,stable:++n>=3}),1,{eligible:s=>s.stable,onWait:s=>waits.push(s),delay:async()=>{}});
 assert.equal(result.load,7);assert.equal(waits.length,2);assert.ok(waits.every(s=>s.load===7));
 await assert.rejects(resourceAdmission(abortControl(),async()=>({availableBytes:8*1024**3,load:7,cpuCount:12}),1,{eligible:()=>false,timeoutMs:5,delay:()=>new Promise(()=>{})}),/resource admission/);
});
