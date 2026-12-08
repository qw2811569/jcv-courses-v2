import test from 'node:test';
import assert from 'node:assert/strict';
import { startPressure } from './pressure.mjs';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
test('fixed workers start and every actual exit is awaited and recorded',async()=>{
 const pressure=await startPressure(2);try{await new Promise(r=>setTimeout(r,100));pressure.verify();}finally{await pressure.stop();}
 assert.equal(pressure.records.length,2);assert.ok(pressure.records.every(r=>r.pid&&r.signal==='SIGTERM'&&r.finishedClockUTC));
});
test('Linux parent-death protection stops the busy worker after parent SIGKILL',async()=>{
 const source=`import {startPressure} from ${JSON.stringify(new URL('./pressure.mjs',import.meta.url).href)};const p=await startPressure(1);console.log(JSON.stringify(p.records));setInterval(()=>{},1000);`;
 const parent=spawn(process.execPath,['--input-type=module','-e',source],{stdio:['ignore','pipe','inherit']});let worker;
 try{
  const records=await new Promise((resolve,reject)=>{let buffer='';parent.stdout.on('data',chunk=>{buffer+=chunk;if(buffer.includes('\n'))resolve(JSON.parse(buffer.split('\n')[0]));});parent.on('error',reject);});worker=records[0].pid;
  parent.kill('SIGKILL');await new Promise(r=>parent.once('exit',r));
  let running=true;
  for(let i=0;i<40&&running;i++){try{const stat=await readFile('/proc/'+worker+'/stat','utf8');running=stat.split(') ')[1][0]!=='Z';}catch(error){if(error.code==='ENOENT')running=false;else throw error;}if(running)await new Promise(r=>setTimeout(r,25));}
  assert.equal(running,false);
 }finally{if(parent.exitCode===null&&parent.signalCode===null)parent.kill('SIGKILL');if(worker)try{process.kill(worker,'SIGKILL');}catch{}}
});
