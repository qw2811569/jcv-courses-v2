import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createStockGameServer} from './server.mjs';

const BASE='/invest-class/game-929';
const HOST_TOKEN='test-host-token-with-at-least-24-chars';
const opens=[100,120,80,200,50,250];
const closes=[110,90,100,210,60,230];
const dates=['2021-07-01','2021-07-05','2021-07-07','2021-07-09','2021-07-13','2021-07-15'];
const scenario={
  schema:'stock-game-scenario/1',id:'test-case',ticker:'2615',name:'萬海',currency:'TWD',startingCash:1_000_000,
  rounds:dates.map((date,i)=>({
    id:`r${i+1}`,
    information:{publishedAt:date,headline:`真實標題 ${i+1}`,body:`真實內文 ${i+1}`,playHeadline:'當輪消息',playBody:'當輪內文',sourceUrl:`https://secret.example/${i+1}`,factors:['轉'],verification:`SECRET_VERIFICATION_${i+1}`},
    knownReference:{date:i?dates[i-1]:'2021-06-30',close:i?closes[i-1]:95},
    execution:{date,open:opens[i]},mark:{date,close:closes[i]},
    reveal:{text:`揭曉 ${i+1}`,playText:'本回已結算，下一回再判斷。',sourceUrl:`https://reveal.example/${i+1}`,...(i===5?{rumorVerdict:'fake'}:{})},
  })),
  finalMark:{date:'2021-07-30',close:220},
};
const contentStrings=value=>{
  if(Array.isArray(value))return value.flatMap(contentStrings);
  if(value&&typeof value==='object')return Object.entries(value).filter(([key])=>!['id','token'].includes(key)).flatMap(([,item])=>contentStrings(item));
  return typeof value==='string'?[value]:[];
};

async function fixture(t,{existingDir,scenarioData=scenario}={}){
  const dir=existingDir??fs.mkdtempSync(path.join(os.tmpdir(),'stock-game-929-'));
  const scenarioFile=path.join(dir,'scenario.json'),stateFile=path.join(dir,'state.json');
  if(!fs.existsSync(scenarioFile))fs.writeFileSync(scenarioFile,JSON.stringify(scenarioData));
  const server=createStockGameServer({scenarioFile,ohlcFile:null,stateFile,hostToken:HOST_TOKEN});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  if(!existingDir)t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const get=async(endpoint,token)=>{
    const response=await fetch(base+BASE+endpoint,{headers:token?{authorization:`Bearer ${token}`}:{}});
    return {status:response.status,data:await response.json()};
  };
  const post=async(endpoint,body,token)=>{
    const response=await fetch(base+BASE+endpoint,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});
    return {status:response.status,data:await response.json()};
  };
  const host=async(action)=>{
    const {data}=await get('/api/state');
    return post('/api/host/action',{action,expectedRound:data.round,expectedPhase:data.phase},HOST_TOKEN);
  };
  return {base,dir,stateFile,get,post,host};
}

test('public API and static whitelist hide all future prices and verdicts before settlement',async t=>{
  const x=await fixture(t);
  const ready=await x.get('/api/state');
  assert.equal(ready.status,200);assert.equal(ready.data.phase,'lobby');
  assert.equal(ready.data.initialCapital,1_000_000);
  assert.equal(ready.data.leaderboard,undefined);
  assert.equal((await x.host('start')).status,200);
  const decision=await x.get('/api/state');
  assert.equal(decision.data.phase,'decision');
  assert.equal(decision.data.currentPrice,95);
  assert.deepEqual(decision.data.information,{publishedAt:'第1階段・消息日',headline:'當輪消息',body:'當輪內文',factors:['轉']});
  assert.deepEqual(decision.data.settlements,[]);
  const serialized=JSON.stringify(decision.data);
  for(const forbidden of ['"open":100','"close":110','真實標題 2','SECRET_VERIFICATION','rumorVerdict','https://secret.example'])assert.equal(serialized.includes(forbidden),false,forbidden);
  for(const name of ['scenario.json','server.mjs','server.test.mjs','EVIDENCE.md','state.json','.env']){
    const response=await fetch(x.base+BASE+'/'+name);
    assert.equal(response.status,404,name);
  }
  for(const [name,type] of [['player.html','text/html'],['host.html','text/html'],['projection.html','text/html'],['game.css','text/css'],['game.js','text/javascript'],['join-qr.svg','image/svg+xml']]){
    const response=await fetch(x.base+BASE+'/'+name);
    assert.equal(response.status,200,name);
    assert.ok(response.headers.get('content-type')?.startsWith(type),name);
    if(name.endsWith('.html')||name==='game.js'){
      const source=await response.text();
      assert.equal(source.includes('萬海'),false,name);
      assert.equal(source.includes('2615'),false,name);
      assert.equal(/2020|2021/.test(source),false,name);
    }
  }
  const head=await fetch(x.base+BASE+'/player.html',{method:'HEAD'});
  assert.equal(head.status,200);assert.equal(head.headers.get('content-type')?.startsWith('text/html'),true);
  assert.equal(await head.text(),'');
  const malformedOrigin=await fetch(x.base+BASE+'/api/state',{headers:{origin:'not a URL'}});
  assert.equal(malformedOrigin.status,403);
  assert.equal((await x.host('settle')).status,200);
  const settled=(await x.get('/api/state')).data;
  assert.equal(settled.currentPrice,110);
  assert.equal(settled.settlements[0].execution.open,100);
  assert.equal(settled.settlements[0].mark.close,110);
  assert.equal(JSON.stringify(settled).includes('當輪消息 2'),false);
});

test('join, reconnect, one current allocation, and unauthenticated host rejection',async t=>{
  const x=await fixture(t);
  assert.equal((await x.get('/api/host')).status,401);
  assert.equal((await x.post('/api/host/action',{action:'start',expectedRound:0,expectedPhase:'lobby'})).status,401);
  const joined=await x.post('/api/join',{nickname:'阿明'});
  assert.equal(joined.status,201);assert.equal(joined.data.player.cash,1_000_000);
  const token=joined.data.token;
  assert.ok(token.length>=40);
  assert.equal((await x.post('/api/join',{nickname:'阿明'})).status,409);
  const resumed=await x.post('/api/join',{token});
  assert.equal(resumed.status,200);assert.equal(resumed.data.player.id,joined.data.player.id);
  assert.equal((await x.post('/api/join',{token:'wrong'})).status,401);
  assert.equal((await x.post('/api/order',{round:1,allocation:'full'},token)).status,409);
  assert.equal((await x.host('start')).status,200);
  const joinedBeforeFirstSettle=await x.post('/api/join',{nickname:'第一輪進場'});
  assert.equal(joinedBeforeFirstSettle.data.player.eligibleForRanking,true);
  assert.equal((await x.post('/api/order',{round:2,allocation:'full'},token)).status,409);
  assert.equal((await x.post('/api/order',{round:1,allocation:'full'},token)).status,200);
  assert.equal((await x.post('/api/order',{round:1,allocation:'half'},token)).status,200);
  assert.equal((await x.get('/api/me',token)).data.player.order,'half');
  const publicState=(await x.get('/api/state')).data;
  assert.equal(publicState.submittedCount,1);
  assert.equal(JSON.stringify(publicState).includes(token),false);
  assert.equal((await x.post('/api/order',{round:1,allocation:'cash'},'wrong')).status,401);
});

test('six rounds execute at hidden next open; hold is default; final delayed mark determines wealth winner',async t=>{
  const x=await fixture(t);
  const a=(await x.post('/api/join',{nickname:'阿甲'})).data;
  const b=(await x.post('/api/join',{nickname:'阿乙'})).data;
  await x.host('start');
  assert.equal((await x.post('/api/order',{round:1,allocation:'full'},a.token)).status,200);
  assert.equal((await x.post('/api/order',{round:1,allocation:'half'},b.token)).status,200);
  await x.host('settle');
  let me=(await x.get('/api/me',a.token)).data.player;
  assert.equal(me.shares,10_000);assert.equal(me.cash,0);assert.equal(me.wealth,1_100_000);
  let rank=(await x.get('/api/state')).data.leaderboard;
  assert.deepEqual(rank.map(p=>[p.nickname,p.rank,p.returnPct]),[['阿甲',1,10],['阿乙',2,5]]);
  assert.equal('cash' in rank[0],false);assert.equal('shares' in rank[0],false);
  for(let round=2;round<=6;round++){
    assert.equal((await x.host('next')).status,200);
    const before=(await x.get('/api/state')).data;
    assert.equal(before.phase,'decision');assert.equal(before.leaderboard,undefined);
    assert.equal(JSON.stringify(before).includes(`"open":${opens[round-1]}`),false);
    // Nobody clicks after round 1: the default must keep existing shares.
    assert.equal((await x.host('settle')).status,200);
    me=(await x.get('/api/me',a.token)).data.player;
    assert.equal(me.shares,10_000);assert.equal(me.tradeHistory.at(-1).allocation,'hold');
  }
  const preFinish=(await x.get('/api/state')).data;
  assert.equal(preFinish.currentPrice,230);
  assert.equal(preFinish.finalMark,undefined);
  assert.equal(JSON.stringify(preFinish).includes('2021-07-30'),false);
  assert.equal((await x.host('finish')).status,200);
  const final=(await x.get('/api/state')).data;
  assert.equal(final.finalMark.close,220);assert.equal(final.currentPrice,220);
  assert.equal(final.leaderboard[0].nickname,'阿甲');
  assert.equal(final.leaderboard[0].wealth,2_200_000);
  assert.equal(final.leaderboard[0].profit,1_200_000);
  assert.equal(final.awards.profitKingIds[0],a.player.id);
  assert.equal(final.topThree[0].tradeHistory.length,6);
  assert.equal(final.reveals[5].rumorVerdict,'fake');
  assert.equal((await x.get('/api/me',a.token)).data.player.wealth,2_200_000);
});

test('quarter actions spend available cash and sell existing shares at the next open',async t=>{
  const x=await fixture(t);
  const p=(await x.post('/api/join',{nickname:'分批進出'})).data;
  await x.host('start');
  assert.equal((await x.post('/api/order',{round:1,allocation:'buyQuarter'},p.token)).status,200);
  await x.host('settle');
  let me=(await x.get('/api/me',p.token)).data.player;
  assert.equal(me.cash,750_000);assert.equal(me.shares,2_500);
  assert.equal(me.tradeHistory[0].sharesDelta,2_500);
  await x.host('next');
  assert.equal((await x.post('/api/order',{round:2,allocation:'sellQuarter'},p.token)).status,200);
  await x.host('settle');
  me=(await x.get('/api/me',p.token)).data.player;
  assert.equal(me.cash,825_000);assert.equal(me.shares,1_875);
  assert.equal(me.tradeHistory[1].sharesDelta,-625);
  assert.equal(me.tradeHistory[1].executionPrice,120);
  assert.equal(me.cash+me.shares*120,1_050_000);
});

test('buying a quarter with no available cash records zero shares traded',async t=>{
  const x=await fixture(t);
  const p=(await x.post('/api/join',{nickname:'已全倉'})).data;
  await x.host('start');
  await x.post('/api/order',{round:1,allocation:'full'},p.token);
  await x.host('settle');
  await x.host('next');
  await x.post('/api/order',{round:2,allocation:'buyQuarter'},p.token);
  await x.host('settle');
  const me=(await x.get('/api/me',p.token)).data.player;
  assert.equal(me.shares,10_000);assert.equal(me.cash,0);
  assert.equal(me.tradeHistory[1].allocation,'buyQuarter');
  assert.equal(me.tradeHistory[1].sharesDelta,0);
});

test('quarter actions also update the normalized comeback book without whole-share rounding',async t=>{
  const x=await fixture(t);
  const p=(await x.post('/api/join',{nickname:'逆轉分批'})).data;
  await x.host('start');
  for(let round=1;round<=3;round++){if(round>1)await x.host('next');await x.host('settle');}
  await x.host('next');
  await x.post('/api/order',{round:4,allocation:'buyQuarter'},p.token);
  await x.host('settle');
  let account=JSON.parse(fs.readFileSync(x.stateFile,'utf8')).comebackBook[p.player.id];
  assert.equal(account.cash,750_000);assert.equal(account.shares,1_250);
  await x.host('next');
  await x.post('/api/order',{round:5,allocation:'sellQuarter'},p.token);
  await x.host('settle');
  account=JSON.parse(fs.readFileSync(x.stateFile,'utf8')).comebackBook[p.player.id];
  assert.equal(account.shares,937.5);assert.equal(account.cash,765_625);
  const me=(await x.get('/api/me',p.token)).data.player;
  assert.equal(me.shares,938);assert.equal(me.cash,765_600);
});

test('cash target sells at open, late joins are unranked, and false answer wins the separate fact award',async t=>{
  const x=await fixture(t);
  const a=(await x.post('/api/join',{nickname:'早到'})).data;
  await x.host('start');
  await x.post('/api/order',{round:1,allocation:'full'},a.token);
  await x.host('settle');
  const late=(await x.post('/api/join',{nickname:'晚到'})).data;
  assert.equal(late.player.eligibleForRanking,false);
  await x.host('next');
  await x.post('/api/order',{round:2,allocation:'cash'},a.token);
  await x.host('settle');
  let me=(await x.get('/api/me',a.token)).data.player;
  assert.equal(me.shares,0);assert.equal(me.cash,1_200_000);
  for(let round=3;round<=6;round++){
    await x.host('next');
    assert.equal((await x.post('/api/order',{round,allocation:'hold'},a.token)).status,200);
    if(round===6){
      assert.equal((await x.get('/api/state')).data.judgmentOpen,true);
      assert.equal((await x.post('/api/judgment',{round,answer:'false'},a.token)).status,200);
      assert.equal((await x.post('/api/judgment',{round,answer:'unsure'},late.token)).status,200);
    }
    await x.host('settle');
  }
  await x.host('finish');
  const final=(await x.get('/api/state')).data;
  assert.equal(final.leaderboard.find(p=>p.id===late.player.id).rank,null);
  assert.deepEqual(final.awards.factCheckIds,[a.player.id]);
  assert.equal(final.leaderboard.find(p=>p.id===a.player.id).wealth,1_200_000);
});

test('a correct rumor answer alone does not earn the fact award without six explicit orders',async t=>{
  const x=await fixture(t);
  const p=(await x.post('/api/join',{nickname:'只答題'})).data;
  await x.host('start');
  for(let round=1;round<=6;round++){
    if(round>1)await x.host('next');
    if(round===6)assert.equal((await x.post('/api/judgment',{round,answer:'false'},p.token)).status,200);
    await x.host('settle');
  }
  await x.host('finish');
  assert.deepEqual((await x.get('/api/state')).data.awards.factCheckIds,[]);
});

test('comeback baseline uses R4 execution open before orders, so an upward gap cannot favor existing holders',async t=>{
  const variant=structuredClone(scenario);
  variant.rounds[3].knownReference.close=150; // R3 to R4 rise stays outside the comeback contest.
  variant.rounds[3].execution.open=200; // This upward gap previously advantaged existing holders.
  variant.rounds[3].mark.close=210;
  variant.rounds[4].knownReference.close=210;
  const x=await fixture(t,{scenarioData:variant});
  const a=(await x.post('/api/join',{nickname:'前三回持有'})).data;
  const b=(await x.post('/api/join',{nickname:'後三回進場甲'})).data;
  const c=(await x.post('/api/join',{nickname:'後三回進場乙'})).data;
  await x.host('start');
  await x.post('/api/order',{round:1,allocation:'full'},a.token);
  await x.host('settle');
  for(let round=2;round<=3;round++){await x.host('next');await x.host('settle');}
  assert.equal((await x.get('/api/state')).data.comebackLeaderboard,undefined);
  await x.host('next');
  let current=(await x.get('/api/state')).data;
  assert.equal(current.round,4);assert.equal(current.phase,'decision');
  assert.equal(current.previousPrice,100);assert.equal(current.currentPrice,150);
  assert.equal(current.priceChangePct,50);
  assert.equal(current.comebackLeaderboard,undefined);
  assert.deepEqual(JSON.parse(fs.readFileSync(x.stateFile,'utf8')).comebackBaseline,{});
  const late=(await x.post('/api/join',{nickname:'第四回才加入'})).data;
  await x.post('/api/order',{round:4,allocation:'full'},b.token);
  await x.post('/api/order',{round:4,allocation:'full'},c.token);
  await x.post('/api/order',{round:4,allocation:'full'},late.token);
  await x.host('settle');
  current=(await x.get('/api/state')).data;
  const persisted=JSON.parse(fs.readFileSync(x.stateFile,'utf8'));
  assert.equal(persisted.comebackBaseline[a.player.id],2_000_000);
  assert.equal(persisted.comebackBaseline[b.player.id],1_000_000);
  assert.equal(persisted.comebackBaseline[c.player.id],1_000_000);
  assert.equal(persisted.comebackBook[a.player.id].cash,0);
  assert.equal(persisted.comebackBook[b.player.id].shares,5_000);
  assert.deepEqual(current.comebackLeaderboard.filter(p=>p.rank===1).map(p=>p.id).sort(),[a.player.id,b.player.id,c.player.id].sort());
  assert.equal(current.comebackLeaderboard.some(p=>p.id===late.player.id),false);
  for(let round=5;round<=6;round++){await x.host('next');await x.host('settle');}
  await x.host('finish');
  current=(await x.get('/api/state')).data;
  assert.deepEqual(current.awards.comebackKingIds.sort(),[a.player.id,b.player.id,c.player.id].sort());
  assert.equal(current.comebackLeaderboard.find(p=>p.id===b.player.id).comebackPct,10);
  assert.equal(current.comebackLeaderboard.some(p=>p.id===late.player.id),false);
});

test('real Wan Hai prices: identical R4–R6 decisions tie on the normalized comeback book despite earlier holdings',async t=>{
  const live=JSON.parse(fs.readFileSync(fileURLToPath(new URL('./scenario.json',import.meta.url)),'utf8'));
  const x=await fixture(t,{scenarioData:live});
  const early=(await x.post('/api/join',{nickname:'早持有'})).data;
  const cash=(await x.post('/api/join',{nickname:'前三回空手'})).data;
  await x.host('start');
  for(let round=1;round<=6;round++){
    if(round>1)await x.host('next');
    await x.post('/api/order',{round,allocation:round===1?'full':round===6?'cash':round>=4?'full':'hold'},early.token);
    await x.post('/api/order',{round,allocation:round<=3?'cash':round===6?'cash':'full'},cash.token);
    await x.host('settle');
  }
  await x.host('finish');
  const final=(await x.get('/api/state')).data;
  const a=final.comebackLeaderboard.find(p=>p.id===early.player.id);
  const b=final.comebackLeaderboard.find(p=>p.id===cash.player.id);
  assert.equal(a.comebackPct,b.comebackPct);
  assert.equal(a.rank,1);assert.equal(b.rank,1);
  assert.deepEqual(final.awards.comebackKingIds.sort(),[early.player.id,cash.player.id].sort());
  assert.equal(final.leaderboard.find(p=>p.id===early.player.id).rank,1);
  assert.equal(final.leaderboard.find(p=>p.id===cash.player.id).rank,2);
});

test('comeback half means half cash and half fractional shares; reset clears both comeback records',async t=>{
  const x=await fixture(t);
  const p=(await x.post('/api/join',{nickname:'半倉'})).data;
  await x.host('start');
  for(let round=1;round<=3;round++){if(round>1)await x.host('next');await x.host('settle');}
  await x.host('next');
  await x.post('/api/order',{round:4,allocation:'half'},p.token);
  await x.host('settle');
  const before=JSON.parse(fs.readFileSync(x.stateFile,'utf8'));
  assert.equal(before.comebackBook[p.player.id].cash,500_000);
  assert.equal(before.comebackBook[p.player.id].shares,500_000/200);
  assert.equal((await x.host('reset')).status,200);
  const after=JSON.parse(fs.readFileSync(x.stateFile,'utf8'));
  assert.deepEqual(after.comebackBaseline,{});
  assert.deepEqual(after.comebackBook,{});
  assert.equal(after.players.length,0);
});

test('R4+ persisted state missing comeback book fails closed instead of inventing results',async t=>{
  const x=await fixture(t);
  await x.host('start');
  for(let round=1;round<=4;round++){if(round>1)await x.host('next');await x.host('settle');}
  const state=JSON.parse(fs.readFileSync(x.stateFile,'utf8'));
  delete state.comebackBook;
  fs.writeFileSync(x.stateFile,JSON.stringify(state));
  assert.throws(()=>createStockGameServer({scenarioFile:path.join(x.dir,'scenario.json'),ohlcFile:null,stateFile:x.stateFile,hostToken:HOST_TOKEN}),/invalid persisted state/);
});

test('state persists through restart and host action rejects stale phase without a revision race from player orders',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stock-game-929-restart-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const x=await fixture(t,{existingDir:dir});
  const p=(await x.post('/api/join',{nickname:'續玩'})).data;
  const start=await x.host('start');assert.equal(start.status,200);
  const before=(await x.get('/api/state')).data;
  await x.post('/api/order',{round:1,allocation:'full'},p.token);
  const settle=await x.post('/api/host/action',{action:'settle',expectedRound:before.round,expectedPhase:before.phase},HOST_TOKEN);
  assert.equal(settle.status,200);
  const stale=await x.post('/api/host/action',{action:'settle',expectedRound:before.round,expectedPhase:before.phase},HOST_TOKEN);
  assert.equal(stale.status,409);
  const second=await fixture(t,{existingDir:dir});
  const resumed=await second.post('/api/join',{token:p.token});
  assert.equal(resumed.status,200);
  assert.equal(resumed.data.player.shares,10_000);
  assert.equal(resumed.data.state.phase,'settled');
  assert.equal((await second.host('reset')).status,200);
  assert.equal((await second.get('/api/state')).data.playerCount,0);
  assert.equal((await second.get('/api/me',p.token)).status,401);
});

test('the shipped Wan Hai case reveals six real executions only after each decision closes',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stock-game-real-case-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const scenarioFile=fileURLToPath(new URL('./scenario.json',import.meta.url));
  const live=JSON.parse(fs.readFileSync(scenarioFile,'utf8'));
  const server=createStockGameServer({scenarioFile,stateFile:path.join(dir,'state.json'),hostToken:HOST_TOKEN});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}${BASE}`;
  const get=async()=>await(await fetch(`${base}/api/state`)).json();
  const join=await fetch(`${base}/api/join`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nickname:'真實價測試'})});
  assert.equal(join.status,201);
  const playerToken=(await join.json()).token;
  const action=async(action,expected)=>{
    const response=await fetch(`${base}/api/host/action`,{method:'POST',headers:{authorization:`Bearer ${HOST_TOKEN}`,'content-type':'application/json'},body:JSON.stringify({action,expectedRound:expected.round,expectedPhase:expected.phase})});
    assert.equal(response.status,200);
    return response.json();
  };
  const assertAnonymous=response=>{
    const text=contentStrings(response).join('\n');
    assert.equal(text.includes(live.name),false);
    assert.equal(text.includes(live.ticker),false);
    assert.equal(/(?:19|20)\d{2}/.test(text),false);
    assert.equal(text.includes('https://'),false);
  };
  let state=await get();
  for(let i=0;i<live.rounds.length;i++){
    assertAnonymous(await action(i===0?'start':'next',state));
    state=await get();
    assert.equal(state.phase,'decision');
    assert.equal(state.name,'A 航商');assert.equal(state.ticker,'—');assert.equal(state.scenarioId,undefined);
    assert.equal(state.information.headline.includes(live.name),false);
    assert.equal(state.information.headline,live.rounds[i].information.playHeadline);
    assert.equal(state.information.publishedAt,`第${i+1}階段・消息日`);
    assert.equal(state.knownReference.close,live.rounds[i].knownReference.close);
    assert.equal(state.knownReference.date,`第${i+1}階段・決策前收盤`);
    assert.equal(state.settlements.length,i);
    assert.equal(state.finalMark,undefined);
    assert.equal(state.priceHistory,undefined);
    assert.equal(state.information.verification,undefined);
    assert.equal(state.information.sourceUrl,undefined);
    assert.equal(state.leaderboard,undefined);
    for(const response of [state,(await(await fetch(`${base}/api/me`,{headers:{authorization:`Bearer ${playerToken}`}})).json())]){
      assertAnonymous(response);
    }
    const hostSnapshot=await fetch(`${base}/api/host`,{headers:{authorization:`Bearer ${HOST_TOKEN}`}});
    assertAnonymous(await hostSnapshot.json());
    if(i<live.rounds.length-1)assert.equal(JSON.stringify(state).includes(live.rounds[i+1].information.headline),false);
    if(i===5)assert.equal(JSON.stringify(state).includes('rumorVerdict'),false);
    if(i===0){
      const order=await fetch(`${base}/api/order`,{method:'POST',headers:{authorization:`Bearer ${playerToken}`,'content-type':'application/json'},body:JSON.stringify({round:1,allocation:'full'})});
      assert.equal(order.status,200);
      assertAnonymous(await order.json());
    }
    assertAnonymous(await action('settle',state));
    state=await get();
    assert.equal(state.phase,'settled');
    assert.equal(state.settlements[i].execution.open,live.rounds[i].execution.open);
    assert.equal(state.settlements[i].mark.close,live.rounds[i].mark.close);
    assert.equal(state.finalMark,undefined);
    assert.equal(state.priceHistory,undefined);
    assertAnonymous(state);
    if(i===0){
      const me=await fetch(`${base}/api/me`,{headers:{authorization:`Bearer ${playerToken}`}});
      const mine=(await me.json()).player;
      assert.equal(mine.shares,Math.floor(1_000_000/live.rounds[0].execution.open));
      assert.ok(mine.cash>=0&&mine.cash<live.rounds[0].execution.open);
    }
  }
  assert.equal(state.settlements[5].reveal.rumorVerdict,'fake');
  await action('finish',state);
  state=await get();
  assert.equal(state.name,live.name);assert.equal(state.ticker,live.ticker);
  assert.equal(state.scenarioId,live.id);
  assert.equal(state.currentPrice,live.finalMark.close);
  assert.equal(state.finalMark.date,live.finalMark.date);
  assert.equal(state.historicalRounds.length,6);
  assert.equal(state.historicalRounds[0].information.headline,live.rounds[0].information.headline);
  assert.equal(state.historicalRounds[0].information.sourceUrl,live.rounds[0].information.sourceUrl);
  assert.equal(state.priceHistory.bars.length,205);
  assert.equal(state.priceHistory.bars.at(-1).date,live.finalMark.date);
  assert.equal(state.priceHistory.bars.at(-1).close,live.finalMark.close);
  const meAfterFinish=await fetch(`${base}/api/me`,{headers:{authorization:`Bearer ${playerToken}`}});
  assert.equal((await meAfterFinish.json()).state.priceHistory,undefined);
  const rawOhlc=await fetch(`${base}/ohlc-2615.json`);
  assert.equal(rawOhlc.status,404);
});

test('older pre-R4 lobby state migrates without losing its revision or players',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stock-game-929-legacy-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const legacy={schema:'stock-game-state/1',revision:12,phase:'lobby',round:0,players:[],settlements:[]};
  fs.writeFileSync(path.join(dir,'state.json'),JSON.stringify(legacy));
  const x=await fixture(t,{existingDir:dir});
  const state=(await x.get('/api/state')).data;
  assert.equal(state.phase,'lobby');
  assert.equal(state.revision,12);
  const persisted=JSON.parse(fs.readFileSync(x.stateFile,'utf8'));
  assert.deepEqual(persisted.comebackBaseline,{});
  assert.deepEqual(persisted.comebackBook,{});
  assert.equal(persisted.revision,12);
});
