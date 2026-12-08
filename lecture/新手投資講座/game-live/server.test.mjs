import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {createPenGameServer} from './server.mjs';

const jsonHeaders={'content-type':'application/json'};

async function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pen-game-'));
  const stateFile=path.join(dir,'state.json');
  const server=createPenGameServer({stateFile});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(()=>{fs.rmSync(dir,{recursive:true,force:true});resolve();})));
  const base=`http://127.0.0.1:${server.address().port}`;
  return {base,stateFile,server};
}

const get=(base,url,headers={})=>fetch(`${base}${url}`,{headers});
const action=(base,body,headers=jsonHeaders)=>fetch(`${base}/api/pen-game/action`,{method:'POST',headers,body:JSON.stringify(body)});

async function reserveFreePort(){
  const probe=net.createServer();
  await new Promise((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise((resolve,reject)=>probe.close(error=>error?reject(error):resolve()));
  return port;
}

async function stopChild(child){
  if(child.exitCode!==null||child.signalCode!==null)return;
  const exited=new Promise(resolve=>child.once('exit',resolve));
  child.kill('SIGTERM');
  await exited;
}

test('public state does not leak options, future prices, or unchosen news',async t=>{
  const {base}=await fixture(t);
  let response=await get(base,'/api/pen-game/state');
  let state=await response.json();
  assert.deepEqual(state,{round:0,phase:'ready',revision:0,currentPrice:1000,published:[]});
  const readyControl=await (await get(base,'/api/pen-game/control')).json();
  assert.equal(readyControl.options[0].settlementPrice,undefined);assert.deepEqual(readyControl.options.slice(1),[null,null,null,null]);assert.deepEqual(readyControl.options[0].goodFactors,['轉']);assert.deepEqual(readyControl.options[0].badFactors,['財']);
  response=await action(base,{action:'publish',choice:'good',expectedRevision:0});
  assert.equal(response.status,200);
  state=await (await get(base,'/api/pen-game/state')).json();
  assert.equal(state.phase,'news');assert.equal(state.round,1);assert.equal(state.currentPrice,1000);
  assert.equal(state.published.length,1);assert.equal('settlementPrice' in state.published[0],false);
  assert.deepEqual(state.published[0].factors,['轉']);
  const text=JSON.stringify(state);
  assert.match(text,/試用人數增加/);assert.doesNotMatch(text,/退貨率/);assert.doesNotMatch(text,/"財"/);assert.doesNotMatch(text,/"options"/);
  const control=await (await get(base,'/api/pen-game/control')).json();
  assert.deepEqual(control.options,[null,null,null,null,null]);
});

test('teacher control and actions work without a login or bearer token',async t=>{
  const {base}=await fixture(t);
  const control=await get(base,'/api/pen-game/control');
  assert.equal(control.status,200);
  assert.equal((await action(base,{action:'publish',choice:'good',expectedRevision:0})).status,200);
});

test('opening price can be set only while ready and reset restores the rounds initial price',async t=>{
  const {base}=await fixture(t);
  let response=await action(base,{action:'setOpeningPrice',initialPrice:23.5,expectedRevision:0});
  assert.equal(response.status,200);
  let state=await (await get(base,'/api/pen-game/state')).json();
  assert.equal(state.currentPrice,23.5);assert.equal(state.revision,1);assert.equal(state.phase,'ready');

  response=await action(base,{action:'publish',choice:'good',expectedRevision:1});
  assert.equal(response.status,200);
  response=await action(base,{action:'setOpeningPrice',initialPrice:31.25,expectedRevision:2});
  assert.equal(response.status,409);
  state=await (await get(base,'/api/pen-game/state')).json();
  assert.equal(state.currentPrice,23.5);assert.equal(state.revision,2);assert.equal(state.phase,'news');

  response=await action(base,{action:'reset',expectedRevision:2});
  assert.equal(response.status,200);
  state=await (await get(base,'/api/pen-game/state')).json();
  assert.deepEqual(state,{round:0,phase:'ready',revision:3,currentPrice:1000,published:[]});
});

test('invalid opening prices are rejected without advancing revision',async t=>{
  const invalidPrices=[undefined,null,0,-1,'23.5',Number.NaN,Number.POSITIVE_INFINITY];
  for(const initialPrice of invalidPrices){
    const {base,stateFile}=await fixture(t);
    const body={action:'setOpeningPrice',expectedRevision:0};
    if(initialPrice!==undefined)body.initialPrice=initialPrice;
    const response=await action(base,body);
    assert.equal(response.status,400,`expected rejection for ${String(initialPrice)}`);
    const state=await (await get(base,'/api/pen-game/state')).json();
    assert.deepEqual(state,{round:0,phase:'ready',revision:0,currentPrice:1000,published:[]});
    const persisted=JSON.parse(fs.readFileSync(stateFile,'utf8'));
    assert.equal(persisted.revision,0);assert.equal(persisted.currentPrice,1000);assert.equal(persisted.phase,'ready');
  }
});

test('five rounds publish news before settlement, stale revisions conflict, final reveal exposes both sides',async t=>{
  const {base}=await fixture(t);
  let revision=0;
  const settlementPrices=[8.25,12,20.5,16,10.75];
  assert.equal((await action(base,{action:'reveal',expectedRevision:revision})).status,409);
  for(let round=1;round<=5;round++){
    let response=await action(base,{action:'publish',choice:round%2?'good':'bad',expectedRevision:revision});
    assert.equal(response.status,200);revision++;
    assert.equal((await action(base,{action:'settle',settlementPrice:settlementPrices[round-1],expectedRevision:revision-1})).status,409);
    let publicState=await (await get(base,'/api/pen-game/state')).json();
    assert.equal(publicState.phase,'news');assert.equal(publicState.currentPrice,round===1?1000:settlementPrices[round-2]);
    assert.equal('settlementPrice' in publicState.published.at(-1),false);
    response=await action(base,{action:'settle',settlementPrice:settlementPrices[round-1],expectedRevision:revision});assert.equal(response.status,200);revision++;
    publicState=await (await get(base,'/api/pen-game/state')).json();
    assert.equal(publicState.currentPrice,settlementPrices[round-1]);
    assert.equal(publicState.published.at(-1).settlementPrice,settlementPrices[round-1]);
  }
  let state=await (await get(base,'/api/pen-game/state')).json();
  assert.equal(state.round,5);assert.equal(state.phase,'settled');assert.equal('revealedRounds' in state,false);
  let response=await action(base,{action:'reveal',expectedRevision:revision});assert.equal(response.status,200);revision++;
  state=await (await get(base,'/api/pen-game/state')).json();
  assert.equal(state.phase,'revealed');assert.equal(state.revealedRounds.length,5);
  for(const [index,row] of state.revealedRounds.entries()){assert.ok(row.chosen.message);assert.ok(row.unchosen.message);assert.ok(row.chosen.factors.length);assert.ok(row.unchosen.factors.length);assert.notEqual(row.chosen.choice,row.unchosen.choice);assert.equal(row.settlementPrice,settlementPrices[index]);}
  assert.deepEqual(state.revealedRounds[1].chosen.factors,['缺']);
  assert.deepEqual(state.revealedRounds[3].chosen.factors,['漲']);
});

test('settlement price is required and must be a positive number without advancing revision on rejection',async t=>{
  const invalidPrices=[undefined,null,0,-1,'12',Number.NaN,Number.POSITIVE_INFINITY];
  for(const settlementPrice of invalidPrices){
    const {base,stateFile}=await fixture(t);
    assert.equal((await action(base,{action:'publish',choice:'good',expectedRevision:0})).status,200);
    const body={action:'settle',expectedRevision:1};
    if(settlementPrice!==undefined)body.settlementPrice=settlementPrice;
    const response=await action(base,body);
    assert.equal(response.status,400,`expected rejection for ${String(settlementPrice)}`);
    const publicState=await (await get(base,'/api/pen-game/state')).json();
    assert.equal(publicState.revision,1);
    assert.equal(publicState.phase,'news');
    assert.equal(publicState.currentPrice,1000);
    assert.equal('settlementPrice' in publicState.published[0],false);
    const persisted=JSON.parse(fs.readFileSync(stateFile,'utf8'));
    assert.equal(persisted.revision,1);
    assert.equal(persisted.phase,'news');
  }
});

test('state survives restart and reset advances revision',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pen-game-restart-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const stateFile=path.join(dir,'state.json');
  let server=createPenGameServer({stateFile});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let base=`http://127.0.0.1:${server.address().port}`;
  await action(base,{action:'publish',choice:'bad',expectedRevision:0});
  await action(base,{action:'settle',settlementPrice:13.75,expectedRevision:1});
  await new Promise(resolve=>server.close(resolve));
  server=createPenGameServer({stateFile});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  base=`http://127.0.0.1:${server.address().port}`;
  let state=await (await get(base,'/api/pen-game/state')).json();assert.equal(state.round,1);assert.equal(state.currentPrice,13.75);assert.equal(state.published[0].settlementPrice,13.75);assert.equal(state.revision,2);
  const response=await action(base,{action:'reset',expectedRevision:2});assert.equal(response.status,200);
  state=await (await get(base,'/api/pen-game/state')).json();assert.deepEqual(state,{round:0,phase:'ready',revision:3,currentPrice:1000,published:[]});
});

test('same-origin CORS and body limit are enforced',async t=>{
  const {base}=await fixture(t);
  assert.equal((await get(base,'/api/pen-game/state',{origin:'https://evil.example'})).status,403);
  const host=new URL(base).host;
  const secureSameOrigin=await get(base,'/api/pen-game/state',{origin:`https://${host}`});
  assert.equal(secureSameOrigin.status,200);assert.equal(secureSameOrigin.headers.get('access-control-allow-origin'),`https://${host}`);
  const sameOrigin=await get(base,'/api/pen-game/state',{origin:base});
  assert.equal(sameOrigin.status,200);assert.equal(sameOrigin.headers.get('access-control-allow-origin'),base);
  const huge='x'.repeat(17*1024);
  const response=await fetch(`${base}/api/pen-game/action`,{method:'POST',headers:jsonHeaders,body:JSON.stringify({action:'publish',choice:'good',expectedRevision:0,pad:huge})});
  assert.equal(response.status,413);
});

test('direct entry through a symlink starts the real HTTP server',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pen-game-symlink-'));
  const stateFile=path.join(dir,'state.json');
  const linkedServer=path.join(dir,'server.mjs');
  const realServer=path.join(path.dirname(fileURLToPath(import.meta.url)),'server.mjs');
  fs.symlinkSync(realServer,linkedServer);
  const port=await reserveFreePort();
  const child=spawn(process.execPath,[linkedServer],{
    env:{...process.env,PORT:String(port),STATE_FILE:stateFile},
    stdio:['ignore','pipe','pipe']
  });
  let stdout='',stderr='';
  child.stdout.on('data',chunk=>stdout+=chunk);
  child.stderr.on('data',chunk=>stderr+=chunk);
  t.after(async()=>{await stopChild(child);fs.rmSync(dir,{recursive:true,force:true});});

  let response;
  for(let attempt=0;attempt<50;attempt++){
    if(child.exitCode!==null)assert.fail(`symlink entry exited early (${child.exitCode}): ${stderr||stdout}`);
    try{
      response=await fetch(`http://127.0.0.1:${port}/api/pen-game/state`);
      if(response.ok)break;
    }catch{}
    await delay(40);
  }
  assert.ok(response?.ok,`server did not listen through symlink: ${stderr||stdout}`);
  assert.deepEqual(await response.json(),{round:0,phase:'ready',revision:0,currentPrice:1000,published:[]});
  assert.equal(JSON.parse(fs.readFileSync(stateFile,'utf8')).currentPrice,1000);
  await stopChild(child);
  assert.equal(child.signalCode,'SIGTERM');
});
