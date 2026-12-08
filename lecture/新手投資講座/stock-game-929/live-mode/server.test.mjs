import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createLiveGameServer} from './server.mjs';
import {createStockGameServer} from '../server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const BASE='/invest-class/game-929/live';
const HOST='host-token-longer-than-24-characters';

async function fixture({mounted=false}={}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-live-'));
  const news=JSON.parse(fs.readFileSync(path.join(here,'news.json'),'utf8'));
  const newsFile=path.join(dir,'news.json');fs.writeFileSync(newsFile,JSON.stringify(news));
  const stateFile=path.join(dir,'state.json');
  const server=mounted?createStockGameServer({stateFile,hostToken:HOST}):createLiveGameServer({newsFile,stateFile,hostToken:HOST});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const root=`http://127.0.0.1:${server.address().port}`;
  const call=async(route,{method='GET',token,body}={})=>{const response=await fetch(root+BASE+route,{method,headers:{...(token?{authorization:`Bearer ${token}`}:{})},...(body?{headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)}:{})});let value;const type=response.headers.get('content-type')??'';if(type.includes('json'))value=await response.json();else value=await response.text();return {status:response.status,value,response};};
  const host=async(action,extra={})=>{const state=(await call('/api/state')).value;return call('/api/host/action',{method:'POST',token:HOST,body:{action,expectedRound:state.round,expectedPhase:state.phase,...extra}});};
  const join=async nickname=>call('/api/join',{method:'POST',body:{nickname}});
  const order=async(token,action,round)=>call('/api/order',{method:'POST',token,body:{action,round}});
  const close=async()=>{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});};
  return {dir,newsFile,stateFile,server,root,call,host,join,order,close};
}

test('five rounds publish teacher-selected news and quoted price together; other news stays private until finish',async()=>{
  const f=await fixture();try{
    assert.equal((await f.call('/api/host')).status,403);
    const first=(await f.call('/api/state')).value;assert.equal(first.roundCount,5);assert.equal(first.currentPrice,1000);assert.equal(first.tradeTiming,'quoted');
    assert.ok(!JSON.stringify(first).includes('退貨率'));
    assert.equal((await f.call('/news.json')).status,404);
    assert.equal((await fetch(f.root+'/invest-class/game-929/現場操作.md')).status,404);
    assert.equal((await f.call('/api/host/action',{method:'POST',body:{action:'publish'}})).status,403);
    for(let round=1;round<=5;round++){
      const host=(await f.call('/api/host',{token:HOST})).value;assert.ok(host.options.good&&host.options.bad);
      const price=1000+round*100;
      assert.equal((await f.host('publish',{choice:'good',tradePrice:price})).status,200);
      const visible=(await f.call('/api/state')).value;assert.equal(visible.round,round);assert.equal(visible.phase,'decision');assert.equal(visible.currentPrice,price);assert.equal(visible.history.at(-1).tradePrice,price);assert.ok(!JSON.stringify(visible).includes(host.options.bad));
      assert.equal((await f.host('settle')).status,200);
      const settled=(await f.call('/api/state')).value;assert.equal(settled.history.at(-1).settlementPrice,price);assert.equal(settled.history.at(-1).executionPrice,price);
      assert.ok(!JSON.stringify(settled).includes(host.options.bad));
    }
    const finished=await f.host('finish');assert.equal(finished.status,200);assert.equal(finished.value.state.phase,'finished');assert.equal(finished.value.state.revealedRounds.length,5);assert.equal(finished.value.state.revealedRounds[0].unchosen.message,'首批退貨率高於原先內部估計，售後成本正在上升。');
  }finally{await f.close();}
});

test('five-by-two suggested prices are host-only, manual, and include two counter-news moves',async()=>{
  const f=await fixture();try{
    const news=JSON.parse(fs.readFileSync(f.newsFile,'utf8'));
    assert.equal(news.rounds.length,5);
    assert.ok(news.rounds.every(row=>Number.isFinite(row.goodSuggestedPrice)&&Number.isFinite(row.badSuggestedPrice)));
    assert.ok(news.rounds[1].goodSuggestedPrice<Math.min(news.rounds[0].goodSuggestedPrice,news.rounds[0].badSuggestedPrice));
    assert.ok(news.rounds[3].badSuggestedPrice>Math.max(news.rounds[2].goodSuggestedPrice,news.rounds[2].badSuggestedPrice));
    for(let i=1;i<5;i++)for(const before of [news.rounds[i-1].goodSuggestedPrice,news.rounds[i-1].badSuggestedPrice])for(const after of [news.rounds[i].goodSuggestedPrice,news.rounds[i].badSuggestedPrice])assert.ok(Math.abs(after/before-1)<=.2,`round ${i+1} suggestion exceeds 20%`);
    const host=(await f.call('/api/host',{token:HOST})).value;
    assert.equal(host.options.goodSuggestedPrice,1040);assert.equal(host.options.badSuggestedPrice,960);
    const publicBefore=(await f.call('/api/state')).value;
    assert.ok(!JSON.stringify(publicBefore).includes('SuggestedPrice'));
    assert.equal((await f.call('/news.json')).status,404);
    const staticHost=(await f.call('/host.html')).value;
    assert.ok(!staticHost.includes(news.rounds[0].good));assert.ok(!staticHost.includes('建議 1,040'));
    for(const route of ['/player.html','/host.html','/projection.html','/game.js','/api/state']){
      const value=(await f.call(route)).value;
      assert.ok(!String(typeof value==='string'?value:JSON.stringify(value)).includes(HOST),`${route} exposed host token`);
    }
    assert.equal((await f.call('/現場操作.md')).status,404);
    const denied=await f.call('/api/host',{token:'wrong-private-token'});
    assert.equal(denied.status,403);assert.ok(!JSON.stringify(denied.value).includes('wrong-private-token'));
    await f.host('publish',{choice:'good',tradePrice:1010});
    const publicAfter=(await f.call('/api/state')).value;
    assert.equal(publicAfter.currentPrice,1010);
    assert.ok(!JSON.stringify(publicAfter).includes('SuggestedPrice'));
    assert.ok(!JSON.stringify(publicAfter).includes(news.rounds[0].bad));
    assert.ok(!JSON.stringify(publicAfter).includes(news.rounds[1].good));
    assert.equal((await f.call('/api/host')).status,403);
  }finally{await f.close();}
});

test('quoted price is visible before order and is its exact fill; quarter uses 250,000 starting capital',async()=>{
  const f=await fixture();try{
    const join=await f.join('甲');assert.equal(join.status,201);const token=join.value.token;
    assert.equal((await f.host('publish',{choice:'bad',tradePrice:1250,confirmLargeMove:true})).status,200);
    assert.equal((await f.call('/api/state')).value.currentPrice,1250);
    assert.equal((await f.order(token,'buyQuarter',1)).status,200);
    const before=(await f.call('/api/me',{token})).value;assert.equal(before.me.actionsLeft,4);assert.equal(before.me.shares,0);
    assert.equal((await f.host('settle')).status,200);
    const after=(await f.call('/api/me',{token})).value;
    assert.equal(after.me.shares,200);assert.equal(after.me.cash,750000);assert.equal(after.me.actionsLeft,3);assert.equal(after.me.wealth,1000000);
    assert.equal(after.me.trades[0].price,1250);assert.equal(after.state.history[0].executionPrice,1250);assert.equal(after.state.history[0].settlementPrice,1250);
    assert.equal((await f.call('/api/join',{method:'POST',body:{token}})).value.me.id,join.value.me.id);
  }finally{await f.close();}
});

test('20% warning is server enforced; unaffordable quarter buy is rejected without spending an action',async()=>{
  const f=await fixture();try{
    const token=(await f.join('乙')).value.token;
    const unsafe=await f.host('publish',{choice:'good',tradePrice:10_000});assert.equal(unsafe.status,409);
    assert.equal((await f.call('/api/state')).value.phase,'lobby');
    assert.equal((await f.host('publish',{choice:'good',tradePrice:1_000_000,confirmLargeMove:true})).status,200);
    assert.equal((await f.order(token,'buyQuarter',1)).status,409);
    assert.equal((await f.order(token,'hold',1)).status,200);
    await f.host('settle');
    const after=(await f.call('/api/me',{token})).value;
    assert.equal(after.me.actionsLeft,4);assert.equal(after.me.shares,0);assert.equal(after.me.trades.length,0);
    assert.equal(after.state.history[0].executionPrice,1_000_000);
    await f.host('publish',{choice:'bad',tradePrice:1000,confirmLargeMove:true});
    assert.equal((await f.order(token,'buyAll',1)).status,409);
    assert.equal((await f.order(token,'hold',2)).status,200);
  }finally{await f.close();}
});

test('four executed buy/sell actions total; hold is free, with no groups or public scoreboard',async()=>{
  const f=await fixture();try{
    const token=(await f.join('丙')).value.token;
    const actions=['buyQuarter','buyQuarter','sellQuarter','sellQuarter'];
    for(let round=1;round<=4;round++){
      await f.host('publish',{choice:'good',tradePrice:1000});assert.equal((await f.order(token,actions[round-1],round)).status,200);
      await f.host('settle');
    }
    const me=(await f.call('/api/me',{token})).value.me;assert.equal(me.actionsLeft,0);assert.equal(me.trades.filter(t=>t.executed).length,4);
    await f.host('publish',{choice:'bad',tradePrice:900});
    assert.equal((await f.order(token,'buyAll',5)).status,409);
    assert.equal((await f.order(token,'hold',5)).status,200);
    await f.host('settle');
    const result=(await f.call('/api/state')).value;assert.equal(result.leaderboard,undefined);assert.equal(result.groups,undefined);assert.equal((await f.call('/api/me',{token})).value.me.actionsLeft,0);
  }finally{await f.close();}
});

test('mounted /live routes reuse existing 8794 server and isolate files/state',async()=>{
  const f=await fixture({mounted:true});try{
    assert.equal((await f.call('/player.html')).status,200);
    assert.equal((await f.call('/host.html')).status,200);
    assert.equal((await f.call('/game.js')).status,200);
    assert.equal((await f.call('/server.mjs')).status,404);
    assert.equal((await f.call('/news.json')).status,404);
    assert.equal((await fetch(f.root+'/invest-class/game-929/現場操作.md')).status,404);
    assert.equal((await f.call('/api/state')).value.round,0);
    assert.equal((await f.join('丁')).status,201);
    assert.ok(fs.existsSync(path.join(f.dir,'live-state.json')));
    assert.equal((await fetch(f.root+'/invest-class/game-929/api/state')).status,200);
  }finally{await f.close();}
});

test('live player record survives service restart; reset requires explicit typed confirmation',async()=>{
  const f=await fixture();try{
    const token=(await f.join('重連')).value.token;
    await f.host('publish',{choice:'good',tradePrice:1100});await f.order(token,'buyQuarter',1);await f.host('settle');
    const original=(await f.call('/api/me',{token})).value.me;
    await new Promise(resolve=>f.server.close(resolve));
    const resumed=createLiveGameServer({newsFile:f.newsFile,stateFile:f.stateFile,hostToken:HOST});
    await new Promise(resolve=>resumed.listen(0,'127.0.0.1',resolve));
    const base=`http://127.0.0.1:${resumed.address().port}${BASE}`;
    try{
      const me=await (await fetch(base+'/api/me',{headers:{authorization:`Bearer ${token}`}})).json();
      assert.equal(me.me.id,original.id);assert.equal(me.me.shares,original.shares);assert.equal(me.me.actionsLeft,3);
      const bad=await fetch(base+'/api/host/action',{method:'POST',headers:{authorization:`Bearer ${HOST}`,'content-type':'application/json'},body:JSON.stringify({action:'reset',expectedRound:1,expectedPhase:'settled'})});
      assert.equal(bad.status,400);
      const good=await fetch(base+'/api/host/action',{method:'POST',headers:{authorization:`Bearer ${HOST}`,'content-type':'application/json'},body:JSON.stringify({action:'reset',confirm:'重新開局',expectedRound:1,expectedPhase:'settled'})});
      assert.equal(good.status,200);assert.equal((await good.json()).state.round,0);
      assert.equal((await fetch(base+'/api/me',{headers:{authorization:`Bearer ${token}`}})).status,401);
    }finally{await new Promise(resolve=>resumed.close(resolve));}
  }finally{fs.rmSync(f.dir,{recursive:true,force:true});}
});

test('one current-round reopen restores every ledger, clears orders, then permits corrected quote and resubmission',async()=>{
  const f=await fixture();try{
    const a=(await f.join('甲')).value.token,b=(await f.join('乙')).value.token;
    await f.host('publish',{choice:'good',tradePrice:10000,confirmLargeMove:true});
    await f.order(a,'buyQuarter',1);await f.order(b,'buyAll',1);await f.host('settle');
    assert.equal((await f.call('/api/me',{token:a})).value.me.actionsLeft,3);
    assert.equal((await f.call('/api/me',{token:b})).value.me.shares,100);
    assert.equal((await f.host('reopen')).status,409);
    assert.equal((await f.host('reopen',{confirm:true})).status,200);
    const restoredA=(await f.call('/api/me',{token:a})).value.me,restoredB=(await f.call('/api/me',{token:b})).value.me;
    for(const person of [restoredA,restoredB]){assert.equal(person.cash,1_000_000);assert.equal(person.shares,0);assert.equal(person.actionsLeft,4);assert.equal(person.order,null);assert.equal(person.trades.length,0);}
    assert.equal((await f.host('reprice',{tradePrice:1000})).status,200);
    assert.equal((await f.call('/api/state')).value.currentPrice,1000);
    await f.order(a,'buyQuarter',1);
    assert.equal((await f.host('reprice',{tradePrice:900})).status,409);
    await f.order(b,'hold',1);await f.host('settle');
    const finalA=(await f.call('/api/me',{token:a})).value.me,finalB=(await f.call('/api/me',{token:b})).value.me;
    assert.equal(finalA.shares,250);assert.equal(finalA.actionsLeft,3);assert.equal(finalB.actionsLeft,4);
    assert.equal((await f.host('reopen',{confirm:true})).status,409);
    assert.equal((await f.call('/api/state')).value.history[0].correctionsUsed,1);
  }finally{await f.close();}
});

test('corrupt live-state in a separate server process gives only /live 503 while six-round API still serves',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-live-corrupt-'));
  fs.writeFileSync(path.join(dir,'live-state.json'),'{not-json');
  const source=new URL('../server.mjs',import.meta.url).href;
  const script=`import {createStockGameServer} from ${JSON.stringify(source)};const server=createStockGameServer({stateFile:process.env.STATE_FILE,hostToken:process.env.HOST_TOKEN});server.listen(0,'127.0.0.1',()=>console.log('PORT:'+server.address().port));`;
  const child=spawn(process.execPath,['--input-type=module','-e',script],{env:{...process.env,STATE_FILE:path.join(dir,'state.json'),HOST_TOKEN:HOST},stdio:['ignore','pipe','pipe']});
  let stderr='';child.stderr.setEncoding('utf8');child.stderr.on('data',chunk=>{stderr+=chunk;});
  try{
    const port=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('child server did not start')),5000);
      child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{const match=/PORT:(\d+)/.exec(chunk);if(match){clearTimeout(timer);resolve(Number(match[1]));}});
      child.on('exit',code=>{clearTimeout(timer);reject(Error(`child exited ${code}: ${stderr}`));});
    });
    const root=`http://127.0.0.1:${port}/invest-class/game-929`;
    assert.equal((await fetch(root+'/api/state')).status,200);
    const live=await fetch(root+'/live/api/state');assert.equal(live.status,503);assert.equal((await live.json()).error,'五輪模式暫時無法使用');
  }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
