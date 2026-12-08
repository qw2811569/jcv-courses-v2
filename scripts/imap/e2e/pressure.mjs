import { spawn } from 'node:child_process';
import { observationClock } from './observation.mjs';
const code=`import ctypes,os,signal,sys
libc=ctypes.CDLL(None,use_errno=True)
if libc.prctl(1,signal.SIGKILL)!=0: sys.exit(72)
if os.getppid()!=int(sys.argv[1]): sys.exit(73)
while True: pass`;
export async function startPressure(count) {
 if(!Number.isInteger(count)||count<1||count>64)throw Error('Invalid pressure worker count');
 const workers=[],records=[];
 const stop=async()=>{
  await Promise.all(workers.map(async({child,done,row})=>{
   let timer;try{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');timer=setTimeout(()=>child.kill('SIGKILL'),2000);}await done;}finally{clearTimeout(timer);}
   if(row.error)throw Error('PRESSURE_WORKER_ERROR: '+row.error);
  }));return records;
 };
 try{
  for(let i=0;i<count;i++){
   const child=spawn('python3',['-c',code,String(process.pid)],{stdio:'ignore'}),row={pid:child.pid??null,beganClockUTC:observationClock(),exitCode:null,signal:null};records.push(row);
   let resolve;const done=new Promise(r=>{resolve=r;});
   child.once('error',error=>{row.error=String(error.message);resolve();});
   child.once('exit',(exitCode,signal)=>{Object.assign(row,{exitCode,signal,finishedClockUTC:observationClock()});resolve();});workers.push({child,done,row});
   await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
  }
  return {records,verify(){if(workers.some(({child})=>child.exitCode!==null||child.signalCode!==null))throw Error('PRESSURE_WORKER_EXITED_EARLY');},stop};
 }catch(error){await stop();throw error;}
}
