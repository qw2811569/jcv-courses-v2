import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,writeFile,chmod,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { startServer } from './server.mjs';
import { loadFixture,names,dateLabel,hash } from './fixtures.mjs';
import { caseMetadata,coverageMetadata } from './metadata.mjs';
import { makeRedactor,auditClock } from './security.mjs';

test('redaction handles escaped credentials while preserving numeric data and object keys',()=>{
  const password='secret"line\nback\\slash',r=makeRedactor({username:'id',password});
  const safe=r.evidence({id:'id',width:320,count:1,message:password,url:'https://hidden.example/industry-map/'});
  assert.deepEqual(safe,{id:'[REDACTED]',width:320,count:1,message:'[REDACTED]',url:'/industry-map/'});assert.doesNotThrow(()=>JSON.parse(JSON.stringify(safe)));
});
test('offline clock is fixed, URL audit clock uses invocation time, explicit ISO clock is validated',()=>{
  assert.equal(auditClock().toISOString(),'2026-10-10T04:00:00.000Z');
  assert.equal(auditClock({remote:true,now:new Date('2026-10-13T10:00:00Z')}).toISOString(),'2026-10-13T10:00:00.000Z');
  assert.equal(auditClock({explicit:'2026-10-10T12:00:00+08:00'}).toISOString(),'2026-10-10T04:00:00.000Z');
  assert.throws(()=>auditClock({explicit:'2026-02-30T00:00:00Z'}));assert.throws(()=>auditClock({explicit:'2026-02-30T00:00:00+08:00'}));assert.throws(()=>auditClock({explicit:'10/10'}));
});

test('offline server keeps exact redirect/status/current/font allowlist and cache/MIME contracts',async()=>{
  const fixture={files:{'index.html':Buffer.from('page'),'status.json':Buffer.from('{}'),'data/stocks.json':Buffer.from('{}'),'assets/fonts/InterVariable.woff2':Buffer.from('wOF2')}};
  const s=await startServer(fixture);
  try{
    const redirect=await fetch(s.url,{redirect:'manual'});assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'/industry-map/current/');
    for(const [path,type] of [['status.json','application/json; charset=utf-8'],['current/','text/html; charset=utf-8'],['current/data/stocks.json','application/json; charset=utf-8'],['current/assets/fonts/InterVariable.woff2','font/woff2']]){
      const r=await fetch(new URL(path,s.url));assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),type);assert.equal(r.headers.get('cache-control'),'no-store');
    }
    for(const path of ['current/secret.env','current/../research/private.json','releases/unknown/index.html','current/assets/fonts/'])assert.equal((await fetch(new URL(path,s.url))).status,404);
  }finally{await s.close();}
});
test('offline Basic Auth challenges anonymous requests and accepts supplied credentials',async()=>{
  const credentials={username:'audit-only',password:'test-only-not-real'};
  const s=await startServer({files:{'status.json':Buffer.from('{}')}},{credentials});
  try{assert.equal((await fetch(new URL('status.json',s.url))).status,401);assert.equal((await fetch(new URL('status.json',s.url),{headers:{authorization:'Basic '+Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}})).status,200);}finally{await s.close();}
});
test('all seven frozen inputs regenerate identically; dates have year/weekday; synthetic metadata hashes match',async()=>{
  for(const name of names){const a=await loadFixture(name),b=await loadFixture(name);assert.deepEqual(a.hashes,b.hashes);assert.match(a.marketDate,/^2026-10-08\(Thu\)$/);assert.equal(a.fullMarketDate,name==='early-previous-day'?'2026-10-07(Wed)':'2026-10-08(Thu)');
    if(a.synthetic)for(const [path,r] of Object.entries(a.release.files)){assert.equal(hash(a.files[path]),r.sha256);assert.equal(a.files[path].length,r.bytes);}
  }
  assert.throws(()=>dateLabel('2026-02-30'));assert.equal(dateLabel('2026-10-10'),'2026-10-10(Sat)');
});
test('rejects permissive auth files without leaking their contents, and rejects URL credentials',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'imap-audit-test-')),path=join(dir,'auth.json'),secret='NON_REAL_SECRET_CANARY_830';
  try{await writeFile(path,JSON.stringify({username:'test',password:secret}));await chmod(path,0o644);
    const args=['scripts/imap/e2e/run.mjs','--auth-file',path];const r=spawnSync(process.execPath,args,{encoding:'utf8',env:{...process.env,IMAP_E2E_USERNAME:'',IMAP_E2E_PASSWORD:''}});assert.notEqual(r.status,0);assert.match(r.stderr,/0600/);assert.ok(!r.stderr.includes(secret)&&!r.stdout.includes(secret));
    const u=spawnSync(process.execPath,['scripts/imap/e2e/run.mjs','--url',`https://name:${secret}@invalid.example/industry-map/`],{encoding:'utf8'});assert.notEqual(u.status,0);assert.ok(!u.stderr.includes(secret)&&!u.stdout.includes(secret));
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('v3.2 synthetic fixtures recompute factors, exact valuation, ranks, seats and signed boundaries; damaged inputs reject',async()=>{
 const {verifyConsistency}=await import('./fixtures.mjs');
 for(const name of names){const f=await loadFixture(name),rows=f.packet.directions;
  assert.equal(verifyConsistency(f.packet),true);
  if(name==='zero-priority')assert.equal(rows.filter(r=>r.seat==='priority').length,0);
  if(name==='multiple-priority'){const seats=rows.filter(r=>r.seat==='priority');assert.ok(seats.length>1);assert.ok(new Set(seats.map(r=>r.scores.total)).size>1);}
  if(name==='tie'){assert.equal(rows[0].scores.rank,1);assert.deepEqual(rows[0].scores,rows[1].scores);}
  if(name==='all-negative')assert.ok(rows.every(r=>r.valuation.valuationScore===-20&&r.scores.total===-20));
  if(name==='signed-top'){const top=rows.sort((a,b)=>b.scores.total-a.scores.total).slice(0,8);assert.ok(top.some(r=>r.scores.total===0));assert.ok(top.some(r=>r.scores.total<0));}
  if(name==='cross-zero'){const b=rows[0].scores.breakdown;assert.equal(b['轉'],10);assert.equal(b.valuation,-20);assert.equal(b.catalyst,8);}
  if(name==='all-zero')assert.ok(rows.every(r=>r.scores.total===0));
  if(name==='null-value')assert.equal(rows[0].valuation.upsidePct,null);
  if(name.startsWith('heat-')){const html=String(f.files['index.html']);assert.match(html,new RegExp('全部 '+name.slice(5)+' 個有效產業群'));}
 }
 const f=await loadFixture('full');for(const mutate of [p=>p.directions[0].scores.total++,p=>p.directions[0].scores.rank=2,p=>p.directions[0].valuation.valuationScore=0]){const p=structuredClone(f.packet);mutate(p);assert.throws(()=>verifyConsistency(p));}
});

test('matrix evidence distinguishes partial/mixed fixtures, HTTP, credentials and actual case clocks',()=>{
 const invocation=new Date('2026-10-13T10:00:00Z'),offline=auditClock();
 const row=(kind,fixture,url,auth=true,clock=invocation)=>({fixture,...caseMetadata({kind,url,credentialsConfigured:auth,clock})});
 const tie=row('REMOTE_FIXTURE','tie','https://staging/industry-map-fixtures/sha/tie/');
 assert.equal(tie.clock,'2026-10-13T10:00:00.000Z (Tue, UTC)');
 assert.equal(coverageMetadata(['tie'],[tie],names).allScenarios,false);
 assert.equal(coverageMetadata(['tie'],[tie],names).localFaultSuites,0);
 const full=row('REMOTE_FIXTURE','full','https://staging/industry-map-fixtures/sha/full/');
 const target=row('REMOTE_CURRENT','target','http://staging/industry-map/',false);
 assert.equal(target.protocol,'http');assert.equal(target.credentialsConfigured,false);
 assert.deepEqual(coverageMetadata(['target','full'],[target,full],names).executionKinds,['REMOTE_CURRENT','REMOTE_FIXTURE']);
 const all=names.map(n=>row('REMOTE_FIXTURE',n,'https://staging/fixtures/'+n+'/'));
 const probe=row('LOCAL_FAULT_PROBE','full','http://127.0.0.1/industry-map/',false,offline);
 const coverage=coverageMetadata(names,[...all,probe],names);assert.equal(coverage.allScenarios,true);assert.equal(coverage.localFaultSuites,1);assert.equal(coverage.clocks.length,2);
 const explicit=auditClock({remote:true,explicit:'2026-10-10T12:00:00+08:00'});assert.equal(row('REMOTE_FIXTURE','full','https://staging/',true,explicit).clock,'2026-10-10T04:00:00.000Z (Sat, UTC)');
});
