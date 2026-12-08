import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { observeCase,observeReveal,closeObservations,cpuDelta } from './observation.mjs';
test('observation preserves return values and exact thrown error, records stage and continuous host samples separately',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'imap-observation-')),page={},path=join(dir,'observations.jsonl');
 try{
  const observer=await observeCase(page,{id:'webkit-1440',path});
  assert.equal(await observeReveal(page,'A3',async stage=>{stage('settle');return 42;}),42);
  const error=Error('Timeout 3000ms exceeded');
  await assert.rejects(observeReveal(page,'F3',async stage=>{stage('waitForFunction');await new Promise(r=>setTimeout(r,250));throw error;}),e=>e===error);
  await observer.stop();await closeObservations();
  const row=JSON.parse(await readFile(path,'utf8'));
  assert.deepEqual(row.reveals.map(r=>[r.chart,r.stage,r.status]),[['A3','settle','PASS'],['F3','waitForFunction','FAIL']]);
  assert.ok(row.samples.length>=3);assert.ok(row.samples.every(s=>Number.isFinite(s.load1)&&(s.cpuStealPct===null||Number.isFinite(s.cpuStealPct))&&s.clockUTC.match(/^\d{4}-.*\(\w{3}\)$/)));
 }finally{await closeObservations();await rm(dir,{recursive:true,force:true});}
});

test('zero CPU tick interval is unknown; retain actual tick deltas and PSI separately',()=>{
 const previous={ticks:{user:1,idle:1,steal:0,iowait:0},total:2,psiSomeTotalUs:100,monotonicMs:1};
 const same={...previous,monotonicMs:2};assert.equal(cpuDelta(previous,same).cpuStealPct,null);
 const current={ticks:{user:3,idle:2,steal:1,iowait:0},total:6,psiSomeTotalUs:600,monotonicMs:2};
 assert.equal(cpuDelta(previous,current).cpuStealPct,25);assert.equal(cpuDelta(previous,current).cpuBusyPct,75);assert.equal(cpuDelta(previous,current).psiSomeStallPct,50);
});

test('sampling errors are preserved, sampling resumes, falsy throws remain FAIL, in-flight reveal survives stop',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'imap-observation-')),page={},path=join(dir,'observations.jsonl');let n=0,finish;
 try{
  const observer=await observeCase(page,{id:'failure-path',path,intervalMs:5,readCPU:async()=>{if(++n===2)throw Error('read failed');return {ticks:{user:n,idle:n,steal:0,iowait:0},total:2*n,psiSomeTotalUs:n,monotonicMs:n};}});
  observer.phase('status');await assert.rejects(observeReveal(page,'A3',async()=>{throw null;}),()=>true);
  const flight=observeReveal(page,'G2',()=>new Promise(r=>{finish=r;}));await new Promise(r=>setTimeout(r,25));
  const row=await observer.stop(Error('deadline'));
  assert.equal(row.samplingErrors.length,1);assert.ok(row.samples.length>=2);assert.equal(row.reveals[0].status,'FAIL');assert.equal(row.reveals[1].status,'IN_FLIGHT');assert.ok(row.phases.some(p=>p.phase==='status'));
  finish();await flight;
  const preserved=JSON.parse(await readFile(path,'utf8'));assert.equal(preserved.reveals[1].status,'IN_FLIGHT');
 }finally{await closeObservations();await rm(dir,{recursive:true,force:true});}
});

test('concurrent observation rows append through one queue without interleaving',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'imap-observation-')),path=join(dir,'observations.jsonl');
 try{
  const observers=await Promise.all(Array.from({length:10},(_,i)=>observeCase({},{id:String(i),path})));
  await Promise.all(observers.map(o=>o.stop()));const rows=(await readFile(path,'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(rows.length,10);assert.equal(new Set(rows.map(r=>r.case)).size,10);
 }finally{await closeObservations();await rm(dir,{recursive:true,force:true});}
});

test('PSI interval rate outside physical range is unknown with explicit raw-delta evidence, never clamped',()=>{
 const p={ticks:{user:1,idle:1,steal:0,iowait:0},total:2,psiSomeTotalUs:10,monotonicMs:1};
 const c={ticks:{user:2,idle:2,steal:0,iowait:0},total:4,psiSomeTotalUs:3010,monotonicMs:2};
 const result=cpuDelta(p,c);assert.equal(result.psiSomeStallPct,null);assert.equal(result.psiRateValid,false);assert.equal(result.psiDeltaUs,3000);assert.equal(result.psiIntervalUs,1000);
 assert.equal(cpuDelta(c,p).psiSomeStallPct,null);
});
