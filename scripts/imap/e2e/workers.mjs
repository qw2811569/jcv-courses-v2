export const RESOURCE_POLICY=Object.freeze({maxPages:4,minAvailableBytes:3*1024**3,twoPageAvailableBytes:5*1024**3,fourPageAvailableBytes:8*1024**3,loadLimitPerCPU:2,resourcePollIntervalMs:10000,resourceWaitTimeoutMs:600000,caseTimeoutMs:120000});
export function abortControl() {
 return {error:null,fail(error){this.error??=error;},check(){if(this.error)throw this.error;}};
}
export async function gatedLaunch(check,launch) {
 await check();
 return launch();
}
export async function workerResources(control,{startServer,launchBrowser},task) {
 let server,browser;
 try {
  control.check();server=await startServer();control.check();browser=await launchBrowser();control.check();
  return await task({server,browser});
 } catch(error){control.fail(error);throw error;}
 finally {
  const cleanup=await Promise.allSettled([()=>browser?.close(),()=>server?.close()].map(close=>Promise.resolve().then(close)));
  const failure=cleanup.find(r=>r.status==='rejected');if(failure){control.fail(failure.reason);throw failure.reason;}
 }
}
export async function workerGroup(control,workers) {
 const results=await Promise.allSettled(workers);
 const failure=results.find(r=>r.status==='rejected');if(failure){control.fail(failure.reason);throw control.error;}
 control.check();return results.map(r=>r.value);
}
export function pageCapacity(availableBytes,limit) {
 if(!Number.isFinite(availableBytes)||availableBytes<0||!Number.isInteger(limit)||limit<1||limit>4)throw Error('Invalid page capacity');
 return Math.min(limit,availableBytes>=RESOURCE_POLICY.fourPageAvailableBytes?RESOURCE_POLICY.maxPages:availableBytes>=RESOURCE_POLICY.twoPageAvailableBytes?2:1);
}
export function resourceCapacity({availableBytes,load,cpuCount},limit) {
 const capacity=pageCapacity(availableBytes,limit);
 if(!Number.isFinite(load)||load<0||!Number.isInteger(cpuCount)||cpuCount<1)throw Error('Invalid resource sample');
 return availableBytes<RESOURCE_POLICY.minAvailableBytes||load>=RESOURCE_POLICY.loadLimitPerCPU*cpuCount?0:capacity;
}
export async function boundedTask(run,timeoutMs,label) {
 if(!Number.isInteger(timeoutMs)||timeoutMs<1)throw Error('Invalid tool deadline');
 let timer;
 try{return await Promise.race([Promise.resolve().then(run),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TOOL_DEADLINE_EXCEEDED: '+label)),timeoutMs);})]);}
 finally{clearTimeout(timer);}
}
export async function resourceAdmission(control,read,limit,{delay=()=>new Promise(r=>setTimeout(r,RESOURCE_POLICY.resourcePollIntervalMs)),timeoutMs=RESOURCE_POLICY.resourceWaitTimeoutMs,onWait=()=>{},eligible=()=>true}={}) {
 try{return await boundedTask(async()=>{
  for(;;){
   control.check();const sample=await read(),capacity=resourceCapacity(sample,limit);control.check();
   if(capacity&&eligible(sample))return {capacity,...sample};
   onWait(sample);await delay();
  }
 },timeoutMs,'resource admission');}catch(error){control.fail(error);throw control.error;}
}
export async function taskGroup(control,tasks,concurrency=1,admission) {
 if(!Number.isInteger(concurrency)||concurrency<1||concurrency>4)throw Error('Invalid task concurrency');
 const values=[];
 for(let i=0;i<tasks.length;){
  control.check();
  let capacity=concurrency;
  try {
   if(admission)capacity=await admission(concurrency,i);
   if(!Number.isInteger(capacity)||capacity<1||capacity>concurrency)throw Error('Invalid admitted concurrency');
  }catch(error){control.fail(error);throw control.error;}
  control.check();
  values.push(...await workerGroup(control,tasks.slice(i,i+capacity).map(task=>Promise.resolve().then(()=>{control.check();return task();}))));
  i+=capacity;
 }
 return values;
}
