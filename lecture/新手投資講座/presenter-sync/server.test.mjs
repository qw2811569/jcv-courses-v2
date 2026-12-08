import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach,test} from 'node:test';
import {createPresenterSyncServer,BASE} from './server.mjs';

const dirs=[];
const servers=[];
const invite=crypto.randomBytes(32).toString('base64url');
afterEach(async()=>{
  for(const server of servers.splice(0))if(server.listening)await new Promise(resolve=>server.close(resolve));
  for(const dir of dirs.splice(0))fs.rmSync(dir,{recursive:true,force:true});
});

function fixture(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'presenter-sync-'));
  dirs.push(dir);
  const files={stateFile:path.join(dir,'private','state.json'),notesFile:path.join(dir,'private','notes.json'),deckFile:path.join(dir,'deck.html'),shellFile:path.join(dir,'shell.html'),presenterInvite:invite};
  fs.mkdirSync(path.dirname(files.notesFile),{recursive:true});
  fs.writeFileSync(files.notesFile,JSON.stringify({slides:[{slide:1,note:'私人講稿'}]}));
  fs.writeFileSync(files.deckFile,'<!doctype html><title>Deck</title>');
  fs.writeFileSync(files.shellFile,'<!doctype html><title>Notes shell</title>');
  return files;
}
async function start(files){
  const server=createPresenterSyncServer(files);
  servers.push(server);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return `http://127.0.0.1:${server.address().port}${BASE}`;
}
const token=()=>crypto.randomBytes(32).toString('base64url');
const headers=(room,key)=>({'x-presenter-room':room,'x-presenter-key':key});
async function put(base,room,key,slide,extra={}){
  return fetch(`${base}/api/state`,{method:'PUT',headers:{...headers(room,key),'x-presenter-invite':invite,'content-type':'application/json',...extra},body:JSON.stringify({slide})});
}

test('requires the server invite to create a room, then only the room key',async()=>{
  const files=fixture(),base=await start(files),room=token(),key=token();
  const create=extra=>fetch(`${base}/api/state`,{method:'PUT',headers:{...headers(room,key),'content-type':'application/json',...extra},body:'{"slide":1}'});
  assert.equal((await create()).status,403);
  assert.equal((await create({'x-presenter-invite':token()})).status,403);
  assert.equal(fs.existsSync(files.stateFile),false);
  assert.equal((await create({'x-presenter-invite':invite})).status,200);
  assert.equal((await fetch(`${base}/api/notes`,{headers:headers(room,key)})).status,200);
  assert.equal((await fetch(`${base}/api/state`,{headers:headers(room,key)})).status,200);
  assert.equal((await create()).status,200);
  assert.equal((await create({'x-presenter-invite':token()})).status,200);
  assert.equal(fs.readFileSync(files.stateFile,'utf8').includes(invite),false);
});

test('refuses to start without a valid invite',()=>{
  const files=fixture();
  assert.throws(()=>createPresenterSyncServer({...files,presenterInvite:undefined}),/PRESENTER_INVITE/);
  assert.throws(()=>createPresenterSyncServer({...files,presenterInvite:'short'}),/PRESENTER_INVITE/);
});

test('requires the room and write key for state and private notes',async()=>{
  const files=fixture(),base=await start(files),room=token(),key=token();
  assert.equal((await fetch(`${base}/api/state`)).status,403);
  assert.equal((await put(base,room,key,1)).status,200);
  const wrong=token();
  assert.equal((await fetch(`${base}/api/state`,{headers:headers(room,wrong)})).status,403);
  assert.equal((await fetch(`${base}/api/notes`,{headers:headers(room,wrong)})).status,403);
  assert.equal((await put(base,room,wrong,2)).status,403);
  assert.equal((await fetch(`${base}/api/state`,{headers:headers(token(),key)})).status,403);
  const state=await (await fetch(`${base}/api/state`,{headers:headers(room,key)})).json();
  assert.equal(state.slide,1);
  assert.deepEqual(Object.keys(state).sort(),['revision','slide','updatedAt']);
  assert.equal(JSON.stringify(state).includes(key),false);
  const notes=await (await fetch(`${base}/api/notes`,{headers:headers(room,key)})).json();
  assert.equal(notes.slides[0].note,'私人講稿');
  const disk=fs.readFileSync(files.stateFile,'utf8');
  assert.equal(disk.includes(key),false);
  assert.equal(JSON.parse(disk).rooms[0].writeKeyHash.length,64);
});

test('isolates multiple rooms and reclaims expired rooms',async()=>{
  const files=fixture(),base=await start(files),roomA=token(),keyA=token(),roomB=token(),keyB=token();
  assert.equal((await put(base,roomA,keyA,3)).status,200);
  assert.equal((await put(base,roomB,keyB,9)).status,200);
  assert.equal((await fetch(`${base}/api/state`,{headers:headers(roomA,keyB)})).status,403);
  assert.equal((await fetch(`${base}/api/state`,{headers:headers(roomB,keyA)})).status,403);
  assert.equal((await (await fetch(`${base}/api/state`,{headers:headers(roomA,keyA)})).json()).slide,3);
  assert.equal((await (await fetch(`${base}/api/state`,{headers:headers(roomB,keyB)})).json()).slide,9);
  const data=JSON.parse(fs.readFileSync(files.stateFile,'utf8'));
  data.rooms[0].state.updatedAt='2020-01-01T00:00:00.000Z';
  fs.writeFileSync(files.stateFile,JSON.stringify(data));
  const server=servers.pop();
  await new Promise(resolve=>server.close(resolve));
  const restarted=await start(files);
  assert.equal((await fetch(`${restarted}/api/state`,{headers:headers(roomA,keyA)})).status,403);
  assert.equal((await (await fetch(`${restarted}/api/state`,{headers:headers(roomB,keyB)})).json()).slide,9);
  assert.equal(JSON.parse(fs.readFileSync(files.stateFile,'utf8')).rooms.length,1);
});

test('caps active rooms at 16 without changing existing rooms',async()=>{
  const files=fixture(),base=await start(files),rooms=Array.from({length:16},()=>({room:token(),key:token()}));
  for(const {room,key} of rooms)assert.equal((await put(base,room,key,1)).status,200);
  assert.equal((await put(base,token(),token(),2)).status,429);
  assert.equal((await put(base,rooms[0].room,rooms[0].key,2)).status,200);
  assert.equal(JSON.parse(fs.readFileSync(files.stateFile,'utf8')).rooms.length,16);
});

test('accepts only 1–44 and persists revisions across restart',async()=>{
  const files=fixture(),room=token(),key=token();
  let base=await start(files);
  assert.equal((await put(base,room,key,1)).status,200);
  for(const slide of [0,45,1.5,'2',null])assert.equal((await put(base,room,key,slide)).status,400);
  const first=await (await fetch(`${base}/api/state`,{headers:headers(room,key)})).json();
  assert.equal(first.revision,1);
  assert.equal((await put(base,room,key,44)).status,200);
  const server=servers.pop();
  await new Promise(resolve=>server.close(resolve));
  base=await start(files);
  const after=await (await fetch(`${base}/api/state`,{headers:headers(room,key)})).json();
  assert.equal(after.slide,44);
  assert.equal(after.revision,2);
  assert.ok(Number.isFinite(Date.parse(after.updatedAt)));
  const next=await (await put(base,room,key,2)).json();
  assert.equal(next.revision,3);
});

test('rejects oversized, malformed, query credentials and cross-origin requests',async()=>{
  const files=fixture(),base=await start(files),room=token(),key=token();
  assert.equal((await put(base,room,key,1)).status,200);
  const request=(body,contentType='application/json')=>fetch(`${base}/api/state`,{method:'PUT',headers:{...headers(room,key),'content-type':contentType},body});
  assert.equal((await request(JSON.stringify({slide:2,extra:true}))).status,400);
  assert.equal((await request('{')).status,400);
  assert.equal((await request(JSON.stringify({slide:2,padding:'x'.repeat(300)}))).status,413);
  assert.equal((await request(JSON.stringify({slide:2}),'text/plain')).status,415);
  assert.equal((await fetch(`${base}/api/state?room=${room}`,{headers:headers(room,key)})).status,400);
  assert.equal((await fetch(`${base}/api/notes`,{headers:{...headers(room,key),origin:'https://evil.example'}})).status,403);
  assert.equal((await fetch(`${base}/api/state`,{headers:{...headers(room,key),origin:new URL(base).origin}})).status,200);
  const response=await fetch(`${base}/api/state`,{headers:headers(room,key)});
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('access-control-allow-origin'),null);
});

test('serves deck and notes shell with self-connect CSP and no-store',async()=>{
  const files=fixture(),base=await start(files);
  for(const name of ['deck.html','notes.html']){
    const response=await fetch(`${base}/${name}`);
    assert.equal(response.status,200);
    assert.match(response.headers.get('content-security-policy'),/connect-src 'self'/);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  }
});
