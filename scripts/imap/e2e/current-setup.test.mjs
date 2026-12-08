import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startServer } from './server.mjs';
import { validateCurrentSetup,checkCurrentSetup } from './current-setup.mjs';

const clock=new Date('2026-10-16T01:00:00+08:00');
const status={activeReleaseId:'20261009-1832-b4a193f5',scope:'full',nextExpectedAt:'2099-01-01T00:00:00+08:00'};

test('current preflight requires a valid deadline strictly after the audit clock',()=>{
 assert.deepEqual(validateCurrentSetup(status,clock),{status:'CURRENT_SETUP_READY',activeReleaseId:status.activeReleaseId,scope:'full',auditClock:'2026-10-15T17:00:00.000Z (Thu, UTC)',nextExpectedAt:'2098-12-31T16:00:00.000Z (Wed, UTC)'});
 for(const nextExpectedAt of ['2026-10-12T19:30:00+08:00',clock.toISOString(),'invalid','2026-02-30T00:00:00Z',null,undefined])assert.throws(()=>validateCurrentSetup({...status,nextExpectedAt},clock),/INVALID_SETUP/);
 assert.throws(()=>validateCurrentSetup(null,clock),/INVALID_SETUP/);
 assert.throws(()=>validateCurrentSetup(status,new Date('invalid')),/INVALID_SETUP/);
 assert.equal(validateCurrentSetup({...status,nextExpectedAt:'2026-10-15T17:00:00.001Z'},clock).status,'CURRENT_SETUP_READY');
});

test('HTTP status readback uses Basic Auth and rejects unavailable or malformed status without exposing credentials',async()=>{
 const credentials={username:'audit-only',password:'NON_REAL_CURRENT_SETUP_CANARY'};
 const server=await startServer({files:{'status.json':Buffer.from(JSON.stringify(status))}},{credentials});
 try{
  assert.equal((await checkCurrentSetup(server.url,credentials,clock)).activeReleaseId,status.activeReleaseId);
  await assert.rejects(checkCurrentSetup(server.url,undefined,clock),{message:'INVALID_SETUP: current status readback unavailable'});
  server.setFixture({files:{'status.json':Buffer.from('invalid json')}});
  await assert.rejects(checkCurrentSetup(server.url,credentials,clock),{message:'INVALID_SETUP: current status readback unavailable'});
 }finally{await server.close();}
});

test('stale current run aborts with exit 2 before browser launch or matrix results',async()=>{
 const server=await startServer({files:{'status.json':Buffer.from(JSON.stringify({...status,nextExpectedAt:'2026-10-12T19:30:00+08:00'}))}});
 const dir=await mkdtemp(join(tmpdir(),'imap-current-setup-')),out=join(dir,'audit');
 try{
  await assert.rejects(promisify(execFile)(process.execPath,['scripts/imap/e2e/run.mjs','--url',server.url,'--clock',clock.toISOString(),'--out',out,'--repeat','1','--browsers','webkit','--widths','1280'],{env:{...process.env,IMAP_E2E_USERNAME:'',IMAP_E2E_PASSWORD:''}}),error=>{
   assert.equal(error.code,2);assert.match(error.stderr,/INVALID_SETUP: audit clock must precede nextExpectedAt/);assert.doesNotMatch(error.stderr,/browserType\.launch/);return true;
  });
  await assert.rejects(access(join(out,'run-1/results.json')));
  await assert.rejects(access(join(out,'receipt.json')));
 }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});
