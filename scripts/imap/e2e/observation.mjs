import { readFile,appendFile } from 'node:fs/promises';
import { loadavg } from 'node:os';
import { randomUUID } from 'node:crypto';
const observers=new WeakMap(),active=new Set(),writes=new Map();
export const observationClock=()=>{const now=new Date();return now.toISOString()+'('+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][now.getUTCDay()]+')';};
export async function hostCPU() {
 const [stat,psi]=await Promise.all([readFile('/proc/stat','utf8'),readFile('/proc/pressure/cpu','utf8')]);
 const values=stat.split('\n')[0].trim().split(/\s+/).slice(1).map(Number),runnable=Number(stat.match(/^procs_running\s+(\d+)$/m)?.[1]);
 const ticks=Object.fromEntries(['user','nice','system','idle','iowait','irq','softirq','steal'].map((key,i)=>[key,values[i]]));
 const pressure=Number(psi.match(/^some .*total=(\d+)$/m)?.[1]);
 if(!Object.values(ticks).every(Number.isFinite)||!Number.isFinite(runnable)||!Number.isFinite(pressure))throw Error('CPU_TELEMETRY_INVALID');
 return {ticks,total:Object.values(ticks).reduce((a,b)=>a+b,0),runnable,psiSomeTotalUs:pressure,monotonicMs:performance.now()};
}
export function cpuDelta(previous,current) {
 if(!previous)return {tickDelta:null,cpuStealPct:null,cpuBusyPct:null,psiSomeStallPct:null,psiRateValid:null};
 const tickDelta=Object.fromEntries(Object.keys(current.ticks).map(key=>[key,current.ticks[key]-previous.ticks[key]]));
 const total=current.total-previous.total,elapsedUs=(current.monotonicMs-previous.monotonicMs)*1000;
 const psiDeltaUs=current.psiSomeTotalUs-previous.psiSomeTotalUs,psiRate=elapsedUs>0?100*psiDeltaUs/elapsedUs:null,psiRateValid=psiRate===null?null:Number.isFinite(psiRate)&&psiRate>=0&&psiRate<=100;
 return {tickDelta,cpuStealPct:total>0?100*tickDelta.steal/total:null,cpuBusyPct:total>0?100*(total-tickDelta.idle-tickDelta.iowait)/total:null,psiDeltaUs,psiIntervalUs:elapsedUs,psiSomeStallPct:psiRateValid?psiRate:null,psiRateValid};
}
const append=(path,row)=>{const bytes=JSON.stringify(row)+'\n';const pending=(writes.get(path)??Promise.resolve()).then(()=>appendFile(path,bytes));writes.set(path,pending);return pending;};
export async function observeCase(page,{id,path,readCPU=hostCPU,intervalMs=100}) {
 const began=performance.now(),beganClockUTC=observationClock(),samples=[],reveals=[],phases=[],samplingErrors=[],inFlight=new Set();let previous,pending=Promise.resolve(),stopped=false,currentPhase='setup';
 const phase=value=>{currentPhase=value;phases.push({phase:value,elapsedMs:performance.now()-began,clockUTC:observationClock()});};phase('setup');
 const sample=async()=>{try{const current=await readCPU();samples.push({clockUTC:observationClock(),elapsedMs:performance.now()-began,phase:currentPhase,load1:loadavg()[0],...cpuDelta(previous,current),cpu:current});previous=current;}catch(error){samplingErrors.push({clockUTC:observationClock(),elapsedMs:performance.now()-began,error:String(error?.message??error)});}};
 await sample();
 const timer=setInterval(()=>{pending=pending.then(sample);},intervalMs);timer.unref();
 const observer={id,phase,beginReveal(chart){const started=performance.now(),prior=currentPhase,row={chart,startedMs:started-began,clockUTC:observationClock(),stage:'scroll',status:'IN_FLIGHT'};reveals.push(row);inFlight.add(row);phase('reveal:'+chart+':scroll');return {stage:value=>{row.stage=value;phase('reveal:'+chart+':'+value);},finish:(failed,error)=>{Object.assign(row,{elapsedMs:performance.now()-started,status:failed?'FAIL':'PASS',error:failed?String(error?.message??error):null});inFlight.delete(row);phase(prior);}};},async stop(error){if(stopped)return;stopped=true;clearInterval(timer);observers.delete(page);active.delete(observer);await pending;await sample();for(const row of inFlight)row.elapsedMs=performance.now()-began-row.startedMs;const row={schema:'imap.case-observation/v2',runId:randomUUID(),case:id,beganClockUTC,clockUTC:observationClock(),elapsedMs:performance.now()-began,sampleIntervalMs:intervalMs,error:error?String(error?.message??error):null,samplingErrors,samples,phases,reveals};await append(path,row);return row;}};
 observers.set(page,observer);active.add(observer);return observer;
}
export async function observeReveal(page,id,run) {
 const record=observers.get(page)?.beginReveal(id);let failed=false,failure;try{return await run(stage=>record?.stage(stage));}catch(error){failed=true;failure=error;throw error;}finally{record?.finish(failed,failure);}
}
export const casePhase=(page,phase)=>observers.get(page)?.phase(phase);
export async function closeObservations(error) {await Promise.all([...active].map(observer=>observer.stop(error)));}
