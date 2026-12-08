import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { createBudgetFetch, USER_INFO_URL } from './finmind-budget.mjs';
import { readValidation } from './cache-validation.mjs';
import { prepareCacheReplay } from './raw-store.mjs';
import { runLive } from './run-live.mjs';
import { withRunLock } from './run-lock.mjs';
import { writeRunStatus, readStatus, publicFailureMessage } from './publish.mjs';
import { watchdog } from './watchdog.mjs';
async function temp(t) { const root=await mkdtemp(join(tmpdir(),'imap-continuous-')); t.after(()=>rm(root,{recursive:true,force:true})); return root; }
const url='https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&start_date=2026-10-08';
test('unverified URL refresh maximum two/day persists across clients and failures; raw never deleted', async t => {
 const root=await temp(t); let calls=0; let now=new Date('2026-10-13T18:30:00+08:00');
 const transport=async u=>{calls++;return Response.json(u===USER_INFO_URL?{user_count:0,api_request_limit:6000}:{status:200,data:[{close:100}]});};
 const a=await createBudgetFetch({root,token:'dummy',fetchImpl:transport,now:()=>now}); await a.checkQuota();await a.fetch(url);await a.recordValidation('unverified','G-DATA-02');
 const raw=await readdir(join(root,'raw'));const replay=await prepareCacheReplay({root,urls:[url]});assert.equal(replay.complete,false);
 for(let i=0;i<2;i++){const b=await createBudgetFetch({root,token:'dummy',fetchImpl:transport,now:()=>now});await b.checkQuota();await b.fetch(url);await b.recordValidation('unverified','G-DATA-02');}
 const c=await createBudgetFetch({root,token:'dummy',fetchImpl:transport,now:()=>now});await c.checkQuota();const before=calls;await assert.rejects(c.fetch(url),/FINMIND_REFRESH_LIMIT/);assert.equal(calls,before);
 assert.equal((await readValidation(root,url)).refreshes,2);for(const name of raw)assert.ok((await readFile(join(root,'raw',name))).length);
 now=new Date('2026-10-14T18:30:00+08:00');const d=await createBudgetFetch({root,token:'dummy',fetchImpl:transport,now:()=>now});await d.checkQuota();await d.fetch(url);await d.recordValidation('verified','OK');assert.equal((await prepareCacheReplay({root,urls:[url]})).complete,true);
});
test('B1 immutable starts/finishes, distinct lock-busy record, watchdog and success preserve lastFailure', async t=>{
 const root=await temp(t);
 const stopped=await runLive({root,evaluationDate:'2026-10-09',runDate:'2026-10-09'});assert.equal(stopped.status,'STOP');
 const names=await readdir(join(root,'runs/attempts'));assert.equal(names.length,2);const bytes=await Promise.all(names.map(n=>readFile(join(root,'runs/attempts',n))));
 const statusBefore=await readFile(join(root,'site/status.json'));
 await withRunLock(root,async()=>{const busy=await runLive({root,runDate:'2026-10-13'});assert.equal(busy.state,'lock-busy-not-started');assert.equal(busy.reasonCode,'IMAP_RUN_BUSY');});
 assert.deepEqual(await readFile(join(root,'site/status.json')),statusBefore);
 for(let i=0;i<names.length;i++)assert.deepEqual(await readFile(join(root,'runs/attempts',names[i])),bytes[i]);
 assert.equal((await readdir(join(root,'runs/attempts'))).length,3);
 const failure=(await readStatus(root)).lastFailure;await watchdog({root,now:new Date('2099-01-01T00:00:00Z')});assert.deepEqual((await readStatus(root)).lastFailure,failure);
 await writeRunStatus(root,{status:'normal',reasonCode:'OK',success:true,nextExpectedAt:'2099-01-01T19:30:00+08:00'});assert.deepEqual((await readStatus(root)).lastFailure,failure);
});
test('public failure detail comes only from the closed catalogue', async t=>{
 const root=await temp(t);const canary=randomBytes(24).toString('base64url');
 const hostile=[`Bearer ${canary}`,`${canary.slice(0,8)}.${canary.slice(8,16)}.${canary.slice(16)}`,`sk-${canary}`,canary,`https://user:${canary}@example.test/x`,`/var/lib/${canary}`,`C:\\private\\${canary}`,`ok\u0000${canary}`,`<img src=x onerror=${canary}>`,'x'.repeat(1000)+canary];
 for(const failureMessage of hostile){
  await writeRunStatus(root,{status:'stopped',reasonCode:'UNKNOWN_FAILURE',failureMessage,nextExpectedAt:'2099-01-01T00:00:00Z'});
  const serialized=JSON.stringify(await readStatus(root));assert.ok(!serialized.includes(canary));assert.equal(JSON.parse(serialized).lastFailure.message,'更新程序未完成');
 }
 await writeRunStatus(root,{status:'stopped',reasonCode:'G-DATA-02',failureMessage:`Bearer ${canary}`,nextExpectedAt:'2099-01-01T00:00:00Z'});
 assert.equal((await readStatus(root)).lastFailure.message,'來源尚未提供當日完整資料');
 assert.equal(publicFailureMessage(`safe-looking ${canary}`,'G-DATA-02'),'來源尚未提供當日完整資料');
 for(const reasonCode of ['toString','constructor','__proto__']){
  assert.equal(publicFailureMessage(canary,reasonCode),'更新程序未完成');
  await writeRunStatus(root,{status:'stopped',reasonCode,nextExpectedAt:'2099-01-01T00:00:00Z'});
  assert.equal((await readStatus(root)).lastFailure.message,'更新程序未完成');
 }
});
