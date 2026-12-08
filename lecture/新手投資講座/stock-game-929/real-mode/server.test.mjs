import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createRealGameServer,STAGE_IDS} from './server.mjs';
import {createStockGameServer} from '../server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const GAME=path.resolve(here,'..');
const BASE='/invest-class/game-929/real';
const HOST='real-mode-host-token-longer-than-24';
// 獨立讀史料：測試的期望值不從被測程式取。
const SCENARIO=JSON.parse(fs.readFileSync(path.join(GAME,'scenario.json'),'utf8'));
const OHLC=JSON.parse(fs.readFileSync(path.join(GAME,'ohlc-2615.json'),'utf8'));
const BAR=new Map(OHLC.bars.map(b=>[b.date,b]));
const ROUNDS=['r1','r2','r4','r5','r6'].map(id=>SCENARIO.rounds.find(r=>r.id===id));

// 可重現的亂數：queue 依序吐值，用完改用 LCG。
function rng(values=[],seed=7){let i=0,x=seed>>>0;return n=>{if(i<values.length){const v=values[i++];return Math.min(v,n-1);}x=(Math.imul(x,1664525)+1013904223)>>>0;return x%n;};}

async function fixture({random=rng(),mounted=false,stateFile}={}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-real-'));
  const file=stateFile??path.join(dir,'real-state.json');
  const server=mounted?createStockGameServer({stateFile:path.join(dir,'state.json'),hostToken:HOST}):createRealGameServer({stateFile:file,hostToken:HOST,random});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const root=`http://127.0.0.1:${server.address().port}`;
  const call=async(route,{method='GET',token,body}={})=>{const response=await fetch(root+BASE+route,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});const type=response.headers.get('content-type')??'';return {status:response.status,value:type.includes('json')?await response.json():await response.text()};};
  const state=async()=>(await call('/api/state')).value;
  const host=async(action,extra={})=>{const s=await state();return call('/api/host/action',{method:'POST',token:HOST,body:{action,expectedRound:s.round,expectedPhase:s.phase,...extra}});};
  const hostOk=async(action,extra)=>{const r=await host(action,extra);assert.equal(r.status,200,`${action}: ${JSON.stringify(r.value)}`);return r.value;};
  const join=async nickname=>{const r=await call('/api/join',{method:'POST',body:{nickname}});assert.equal(r.status,201,JSON.stringify(r.value));return {nickname,token:r.value.token,id:r.value.me.id};};
  const me=async p=>(await call('/api/me',{token:p.token})).value.me;
  const order=async(p,action)=>{const s=await state();return call('/api/order',{method:'POST',token:p.token,body:{round:s.round,action}});};
  const decide=async(p,disclose,release)=>{const s=await state();return call('/api/main',{method:'POST',token:p.token,body:{round:s.round,disclose,release}});};
  const hostView=async()=>(await call('/api/host',{token:HOST})).value;
  // 開局：依序加入，亂數決定主力；回傳主力與散戶。
  const setup=async names=>{const players=[];for(const n of names)players.push(await join(n));await hostOk('draw');const h=await hostView();const main=players.find(p=>p.nickname===h.mainNickname);await hostOk('start');return {main,retail:players.filter(p=>p!==main),players};};
  const close=async()=>{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});};
  return {dir,stateFile:file,root,call,state,host,hostOk,join,me,order,decide,hostView,setup,close};
}

function numbers(value,out=[]){if(typeof value==='number')out.push(value);else if(value&&typeof value==='object')for(const v of Object.values(value))numbers(v,out);return out;}

test('five stages are r1, r2, r4, r5, r6 and every trade price equals the TWSE bar',async()=>{
  assert.deepEqual([...STAGE_IDS],['r1','r2','r4','r5','r6']);
  const f=await fixture();try{
    const {main,retail}=await f.setup(['甲','乙']);
    const buyer=retail[0];
    for(let k=1;k<=5;k++){
      assert.equal((await f.decide(main,'publish',0)).status,200);
      const s=await f.state();
      assert.equal(s.price,ROUNDS[k-1].knownReference.close);
      assert.equal(s.price,BAR.get(ROUNDS[k-1].knownReference.date).close,'decision price is the TWSE close of the news day');
      if(k===1)assert.equal((await f.order(buyer,'buy')).status,200);
      await f.hostOk('settle');
      const settled=await f.state();const row=settled.history.at(-1);
      const bar=BAR.get(ROUNDS[k-1].execution.date);
      assert.equal(row.open,bar.open,`stage ${k} fills at the next trading day open`);
      assert.equal(row.close,bar.close,`stage ${k} marks at the same day close`);
      if(k===1){const m=await f.me(buyer);assert.equal(m.trades[0].price,bar.open);assert.equal(m.cash,1_000_000-bar.open*1000);assert.equal(m.wealth,1_000_000-bar.open*1000+bar.close*1000);}
      if(k<5)await f.hostOk('next');
    }
    await f.hostOk('finish');
    const done=await f.state();
    assert.equal(done.name,'萬海');assert.equal(done.reveal.finalMark.close,BAR.get(SCENARIO.finalMark.date).close);
    assert.deepEqual(done.reveal.stages.map(s=>s.execution.date),ROUNDS.map(r=>r.execution.date));
    assert.equal(done.reveal.priceHistory.bars.length,OHLC.bars.length);
    const board=done.reveal.leaderboard.find(r=>r.nickname===buyer.nickname);
    assert.equal(board.wealth,1_000_000-BAR.get(ROUNDS[0].execution.date).open*1000+SCENARIO.finalMark.close*1000);
  }finally{await f.close();}
});

test('a price that drifts from the TWSE bar stops the game from starting',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-real-drift-'));
  try{
    const tampered=structuredClone(SCENARIO);tampered.rounds.find(r=>r.id==='r4').execution.open+=0.05;
    const scenarioFile=path.join(dir,'scenario.json');fs.writeFileSync(scenarioFile,JSON.stringify(tampered));
    assert.throws(()=>createRealGameServer({scenarioFile,stateFile:path.join(dir,'s.json'),hostToken:HOST}),/differs from TWSE/);
    const tamperedMark=structuredClone(SCENARIO);tamperedMark.finalMark.close=224;fs.writeFileSync(scenarioFile,JSON.stringify(tamperedMark));
    assert.throws(()=>createRealGameServer({scenarioFile,stateFile:path.join(dir,'s.json'),hostToken:HOST}),/finalMark differs/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('no future price, stock identity, main identity or undisclosed news leaks before its time',async t=>{
  // Player UUIDs may contain the stock code by chance; keep that collision reproducible.
  let nextId=0;
  t.mock.method(crypto,'randomUUID',()=>`26150000-0000-4000-8000-${String(++nextId).padStart(12,'0')}`);
  const f=await fixture();try{
    for(const file of ['player.html','host.html','projection.html','game.js'])for(const secret of ['萬海','2615','2020','2021',HOST])assert.ok(!(await f.call(`/${file}`)).value.includes(secret),`${file} contains ${secret}`);
    assert.equal((await f.call('/server.mjs')).status,404);assert.equal((await f.call('/../scenario.json')).status,404);
    const {main,retail,players}=await f.setup(['主力候選甲','散戶乙','散戶丙']);
    const playerIds=new Set(players.map(p=>p.id));
    const content=payload=>JSON.stringify(payload,(key,value)=>playerIds.has(value)?'[player-id]':value);
    assert.ok(content({id:players[0].id,stock:'2615'}).includes('2615'),'real stock identity remains visible to the leak assertion');
    const watcher=retail[0];
    for(let k=1;k<=5;k++){
      const future=new Set([ROUNDS[k-1].execution.open,ROUNDS[k-1].mark.close,SCENARIO.finalMark.close,...ROUNDS.slice(k).flatMap(r=>[r.knownReference.close,r.execution.open,r.mark.close])]);
      const ownHeadline=ROUNDS[k-1].information.playHeadline;
      const check=async(label,{newsHidden})=>{
        const payloads={public:await f.state(),watcher:await f.me(watcher),main:await f.me(main),host:await f.hostView()};
        for(const [who,payload] of Object.entries(payloads)){
          const text=content(payload);
          for(const n of numbers(payload))assert.ok(!future.has(n),`${label}/${who} leaked future price ${n}`);
          for(const secret of ['萬海','2615','2020-','2021-'])assert.ok(!text.includes(secret),`${label}/${who} leaked ${secret}`);
          if(who!=='main'&&who!=='host')assert.ok(!text.includes(main.nickname),`${label}/${who} leaked main identity`);
          if(newsHidden&&(who==='public'||who==='watcher'))assert.ok(!text.includes(ownHeadline),`${label}/${who} saw undisclosed news`);
        }
      };
      await check(`stage ${k} main phase`,{newsHidden:true});
      const delay=k===1;
      assert.equal((await f.decide(main,delay?'delay':'publish',0)).status,200);
      await check(`stage ${k} decision`,{newsHidden:delay});
      await f.hostOk('settle');
      if(delay){
        // 延後的消息：標題、內文、課後講評都不能在它被公布前出現（結算回條也不行）。
        const r=ROUNDS[k-1];
        for(const payload of [await f.state(),await f.me(watcher)]){const text=JSON.stringify(payload);for(const secret of [r.information.playHeadline,r.information.playBody,r.reveal.playText])assert.ok(!text.includes(secret),`delayed stage ${k} leaked before publication: ${secret.slice(0,12)}`);}
      }
      if(k<5)await f.hostOk('next');
    }
  }finally{await f.close();}
});

test('20 lots are conserved in randomized games, across three independent views',async()=>{
  for(let seed=1;seed<=12;seed++){
    const choose=rng([],seed*97);
    const f=await fixture({random:rng([],seed)});try{
      const names=Array.from({length:3+seed%9},(_,i)=>`玩家${seed}-${i}`);
      const {main,retail}=await f.setup(names);
      for(let k=1;k<=5;k++){
        const mm=(await f.me(main)).main;
        const disclose=k<5&&mm.delaysLeft>0&&choose(3)===0?'delay':'publish';
        assert.equal((await f.decide(main,disclose,choose(mm.maxRelease+1))).status,200);
        for(const p of retail){const m=await f.me(p);const pick=['buy','buy','sell','hold'][choose(4)];if(pick==='sell'&&m.lots===0)continue;if(pick!=='hold'&&m.actionsLeft===0)continue;assert.equal((await f.order(p,pick)).status,200);}
        await f.hostOk('settle');
        const h=await f.hostView();
        const retailLots=(await Promise.all(retail.map(p=>f.me(p)))).reduce((sum,m)=>sum+m.lots,0);
        const mainLots=(await f.me(main)).main.lots;
        assert.equal(h.ledger.total,20);assert.equal(h.ledger.playerLots,retailLots);assert.equal(h.ledger.mainLots,mainLots);
        assert.equal(retailLots+mainLots+h.ledger.pool,20,`seed ${seed} stage ${k} lost or created lots`);
        if(k<5)await f.hostOk('next');
      }
    }finally{await f.close();}
  }
});

test('a state file that breaks the 20-lot total is refused at startup',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-real-lots-'));
  const stateFile=path.join(dir,'real-state.json');
  try{
    const g=await fixture({stateFile});
    try{await g.setup(['甲','乙']);}finally{await g.close();}
    const saved=JSON.parse(fs.readFileSync(stateFile,'utf8'));
    assert.equal(saved.poolLots+saved.main.lots+saved.players.reduce((sum,p)=>sum+p.lots,0),20,'the saved game starts conserved');
    saved.poolLots+=1;fs.writeFileSync(stateFile,JSON.stringify(saved));
    assert.throws(()=>createRealGameServer({stateFile,hostToken:HOST}),/lots not conserved/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('four trades counts only filled trades; a lost lottery or missing cash does not consume one',async()=>{
  // 主力固定抽第 0 位；12 位散戶在第 1 階段搶 10 張，兩人落選（誰落選由亂數決定）。
  const names=['主力',...Array.from({length:12},(_,i)=>`散戶${i+1}`)];
  const f=await fixture({random:rng([0])});try{
    const {main,retail}=await f.setup(names);assert.equal(main.nickname,'主力');
    await f.decide(main,'publish',0);
    for(const p of retail)await f.order(p,'buy');
    await f.hostOk('settle');
    const after=await Promise.all(retail.map(p=>f.me(p)));
    const losers=after.filter(m=>m.lots===0),winners=after.filter(m=>m.lots===1);
    assert.equal(winners.length,10);assert.equal(losers.length,2);
    for(const m of losers){assert.equal(m.actionsLeft,4,'a lost lottery must not consume a trade');assert.equal(m.trades.at(-1).reason,'抽籤未中');}
    for(const m of winners)assert.equal(m.actionsLeft,3);
    // 同一位散戶連續成交四次後，第五次買賣被擋、觀望仍可。
    const trader=retail.find(p=>winners.some(m=>m.id===p.id));
    const plan=['sell','buy','sell'];
    for(let k=2;k<=4;k++){await f.hostOk('next');await f.decide(main,'publish',k===2?3:0);assert.equal((await f.order(trader,plan[k-2])).status,200);await f.hostOk('settle');}
    const used=await f.me(trader);assert.equal(used.actionsLeft,0);
    await f.hostOk('next');await f.decide(main,'publish',0);
    assert.equal((await f.order(trader,'buy')).status,409);assert.equal((await f.order(trader,'sell')).status,409);assert.equal((await f.order(trader,'hold')).status,200);
  }finally{await f.close();}
});

test('lottery clears in one batch, puts last round losers first, and sells the main release before the pool',async()=>{
  const names=['主力',...Array.from({length:12},(_,i)=>`散戶${i+1}`)];
  const run=async({reverse,values})=>{
    const f=await fixture({random:rng([0,...values])});try{
      const {main,retail}=await f.setup(names);
      await f.decide(main,'publish',0);
      const ordered=reverse?[...retail].reverse():retail;
      for(const p of ordered)await f.order(p,'buy');
      await f.hostOk('settle');
      const r1=(await f.state()).history[0].lottery;assert.equal(r1.supply,10);assert.equal(r1.buyers,12);assert.ok(r1.oversubscribed);
      const mes=await Promise.all(retail.map(p=>f.me(p)));
      const losers=retail.filter((p,i)=>mes[i].lots===0);
      // 第 2 階段：市場池已空，主力放 1 張；兩位上一輪落選者＋三位其他人搶。
      await f.hostOk('next');await f.decide(main,'publish',1);
      const others=retail.filter(p=>!losers.includes(p)).slice(0,3);
      for(const p of [...others,...losers])await f.order(p,'buy');
      await f.hostOk('settle');
      const r2=(await f.state()).history[1].lottery;assert.equal(r2.supply,1);assert.equal(r2.mainSold,1);assert.equal(r2.poolSold,0);
      const lots=await Promise.all([...others,...losers].map(p=>f.me(p)));
      const r2winners=[...others,...losers].filter((p,i)=>lots[i].trades.some(t=>t.round===2&&t.filled));
      assert.equal(r2winners.length,1);
      const mainView=(await f.me(main)).main;assert.equal(mainView.soldLots,1);assert.equal(mainView.lots,9);
      const winnerTrade=(await f.me(r2winners[0])).trades.find(t=>t.round===2);assert.equal(winnerTrade.source,'main');
      return {r1losers:losers.map(p=>p.nickname).sort(),r2winner:r2winners[0].nickname};
    }finally{await f.close();}
  };
  const a=await run({reverse:false,values:[3,1,4,1,5,9,2,6,5,3,5,0]});
  const b=await run({reverse:true,values:[3,1,4,1,5,9,2,6,5,3,5,0]});
  assert.deepEqual(a.r1losers,b.r1losers,'submission order must not change who wins the lottery');
  assert.ok(a.r1losers.includes(a.r2winner),`round 2 winner ${a.r2winner} must be a round 1 loser ${a.r1losers}`);
  // 第 1 輪 12 人洗牌用 11 個亂數；第 12 個亂數決定第 2 輪優先層（兩位落選者）誰先。
  const c=await run({reverse:false,values:[3,1,4,1,5,9,2,6,5,3,5,1]});
  assert.ok(c.r1losers.includes(c.r2winner));
  // 兩位落選者都可能在下一輪抽中：優先層內仍是亂數，不是固定某人。
  const winnersSeen=new Set();for(const extra of [0,1])winnersSeen.add((await run({reverse:false,values:[3,1,4,1,5,9,2,6,5,3,5,extra]})).r2winner);
  assert.equal(winnersSeen.size,2);
});

test('unsold main release returns to the main player; sells refill the pool for same-round buyers',async()=>{
  const f=await fixture({random:rng([0])});try{
    const {main,retail}=await f.setup(['主力','甲','乙']);
    await f.decide(main,'publish',3);await f.order(retail[0],'buy');await f.hostOk('settle');
    let m=(await f.me(main)).main;assert.equal(m.soldLots,1);assert.equal(m.lots,9,'two unsold released lots come back');
    assert.equal((await f.hostView()).ledger.pool,10);
    await f.hostOk('next');await f.decide(main,'publish',0);
    await f.order(retail[0],'sell');await f.order(retail[1],'buy');await f.hostOk('settle');
    const r=(await f.state()).history[1].lottery;assert.equal(r.sellers,1);assert.equal(r.poolBefore,11);
    assert.equal((await f.hostView()).ledger.pool,10);
  }finally{await f.close();}
});

test('delayed news: hidden in its own stage, labelled when published next stage, capped at two, never in the last stage',async()=>{
  const f=await fixture({random:rng([0])});try{
    const {main,retail}=await f.setup(['主力','甲']);
    assert.equal((await f.decide(main,'delay',0)).status,200);
    let s=await f.state();assert.deepEqual(s.news,[]);
    assert.ok(!JSON.stringify(await f.me(retail[0])).includes(ROUNDS[0].information.playHeadline));
    await f.hostOk('settle');await f.hostOk('next');
    assert.equal((await f.me(main)).main.pendingNews.headline,ROUNDS[0].information.playHeadline);
    assert.equal((await f.decide(main,'delay',0)).status,200,'second delay allowed');
    s=await f.state();
    const current=s.news.filter(n=>n.shownInStage===2);
    assert.deepEqual(current.map(n=>[n.stage,n.delayed]),[[1,true]],'stage 1 news is published at stage 2 and labelled as delayed');
    await f.hostOk('settle');await f.hostOk('next');
    assert.equal((await f.decide(main,'delay',0)).status,409,'third delay refused');
    assert.equal((await f.decide(main,'publish',0)).status,200);
    s=await f.state();assert.deepEqual(s.news.filter(n=>n.shownInStage===3).map(n=>[n.stage,n.delayed]),[[2,true],[3,false]]);
    await f.hostOk('settle');await f.hostOk('next');await f.decide(main,'publish',0);await f.hostOk('settle');await f.hostOk('next');
    assert.equal((await f.me(main)).main.canDelay,false);
    assert.equal((await f.decide(main,'delay',0)).status,409,'last stage cannot be delayed');
    await f.decide(main,'publish',0);await f.hostOk('settle');await f.hostOk('finish');
    s=await f.state();
    assert.deepEqual(s.reveal.delayed.map(d=>[d.stage,d.publishedInStage,d.decidedBy,d.originalPublishedAt]),[[1,2,'main',ROUNDS[0].information.publishedAt],[2,3,'main',ROUNDS[1].information.publishedAt]]);
    assert.equal(s.reveal.main.nickname,'主力');
  }finally{await f.close();}
});

test('the last stage cannot be delayed even when delays are left',async()=>{
  const f=await fixture({random:rng([0])});try{
    const {main}=await f.setup(['主力','甲']);
    for(let k=1;k<=4;k++){await f.decide(main,'publish',0);await f.hostOk('settle');await f.hostOk('next');}
    const m=(await f.me(main)).main;assert.equal(m.delaysLeft,2,'no delay used yet');assert.equal(m.canDelay,false);
    const refused=await f.decide(main,'delay',0);assert.equal(refused.status,409);assert.match(refused.value.error,/最後一輪/);
    assert.equal((await f.decide(main,'publish',0)).status,200);
  }finally{await f.close();}
});

test('host proxies an absent main player: publish, release nothing, and the main player cannot act afterwards',async()=>{
  const f=await fixture({random:rng([1])});try{
    const {main}=await f.setup(['甲','乙']);assert.equal(main.nickname,'乙');
    await f.hostOk('proxy');
    const s=await f.state();assert.equal(s.phase,'decision');assert.equal(s.supply.release,0);assert.deepEqual(s.news.map(n=>n.stage),[1]);
    assert.equal((await f.decide(main,'delay',3)).status,409);
    await f.hostOk('settle');await f.hostOk('next');
    assert.equal((await f.decide(main,'publish',2)).status,200,'the main player can return next stage');
    assert.equal((await f.host('proxy')).status,409,'no proxy once the main player decided');
    for(let k=2;k<=5;k++){if(k>2){await f.hostOk('next');await f.hostOk('proxy');}await f.hostOk('settle');}
    await f.hostOk('finish');
    assert.deepEqual((await f.state()).reveal.proxiedStages,[1,3,4,5]);
  }finally{await f.close();}
});

test('main draw: needs two players, happens once, uses the random source, and roles cannot cross',async()=>{
  const f=await fixture({random:rng([2])});try{
    const a=await f.join('甲');
    assert.equal((await f.host('draw')).status,409);
    assert.equal((await f.host('start')).status,409,'no start before a main player exists');
    const b=await f.join('乙'),c=await f.join('丙');
    await f.hostOk('draw');
    assert.equal((await f.hostView()).mainNickname,'丙','draw uses the injected random index');
    assert.equal((await f.host('draw')).status,409,'no redraw without reset');
    assert.equal((await f.state()).playerCount,2,'main is not counted as a retail player');
    await f.hostOk('start');
    assert.equal((await f.decide(a,'publish',0)).status,403);
    await f.decide(c,'publish',0);
    assert.equal((await f.order(c,'buy')).status,403);
    assert.equal((await f.order(b,'buy')).status,200);
  }finally{await f.close();}
});

test('reopen restores the exact pre-settlement books once; reset needs typed confirmation',async()=>{
  const f=await fixture({random:rng([0])});try{
    const {main,retail}=await f.setup(['主力','甲','乙']);
    await f.decide(main,'publish',2);await f.order(retail[0],'buy');await f.order(retail[1],'buy');
    const before={ledger:(await f.hostView()).ledger,a:await f.me(retail[0]),m:(await f.me(main)).main};
    await f.hostOk('settle');
    assert.equal((await f.host('reopen')).status,409,'reopen needs confirm');
    await f.hostOk('reopen',{confirm:true});
    const after={ledger:(await f.hostView()).ledger,a:await f.me(retail[0]),m:(await f.me(main)).main};
    assert.deepEqual(after.ledger,before.ledger);assert.equal(after.a.cash,before.a.cash);assert.equal(after.a.lots,before.a.lots);assert.equal(after.a.actionsLeft,before.a.actionsLeft);assert.equal(after.m.lots,before.m.lots);assert.equal(after.m.soldLots,before.m.soldLots);
    assert.equal(after.a.order,null,'orders are cleared after reopen');
    await f.hostOk('settle');
    assert.equal((await f.host('reopen',{confirm:true})).status,409,'only one reopen per stage');
    assert.equal((await f.host('reset')).status,400);assert.equal((await f.host('reset',{confirm:'reset'})).status,400);
    await f.hostOk('reset',{confirm:'重新開局'});
    const fresh=await f.state();assert.equal(fresh.phase,'lobby');assert.equal(fresh.playerCount,0);assert.equal(fresh.mainDrawn,false);
    assert.equal((await f.call('/api/me',{token:retail[0].token})).status,401);
  }finally{await f.close();}
});

test('ranking excludes the main player and late joiners and shows lottery luck',async()=>{
  const f=await fixture({random:rng([0])});try{
    const {main,retail}=await f.setup(['主力','甲','乙']);
    await f.decide(main,'publish',0);await f.order(retail[0],'buy');await f.hostOk('settle');
    const late=await f.join('晚到');
    for(let k=2;k<=5;k++){await f.hostOk('next');await f.decide(main,'publish',0);await f.hostOk('settle');}
    await f.hostOk('finish');
    const board=(await f.state()).reveal.leaderboard;
    assert.deepEqual(board.map(r=>r.nickname).sort(),['乙','甲'].sort());
    assert.ok(!board.some(r=>r.nickname===late.nickname||r.nickname==='主力'));
    assert.ok(board.every(r=>'lotteryWon'in r&&'lotteryLost'in r));
    assert.equal(board[0].nickname,'甲');assert.equal(board[0].wealth,1_000_000-BAR.get(ROUNDS[0].execution.date).open*1000+SCENARIO.finalMark.close*1000);
  }finally{await f.close();}
});

test('mounted beside the other games: a broken real-mode state or module leaves six-round and live games running',async()=>{
  const f=await fixture({mounted:true});
  try{
    assert.equal((await f.call('/api/state')).status,200,'real mode mounted');
    const main=await (await fetch(`${f.root}/invest-class/game-929/api/state`)).json();assert.equal(main.roundCount,6);
  }finally{await f.close();}
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-real-mount-'));
  try{
    fs.writeFileSync(path.join(dir,'real-state.json'),'{"schema":"real-game-state/1","poolLots":99}');
    const server=createStockGameServer({stateFile:path.join(dir,'state.json'),hostToken:HOST});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const root=`http://127.0.0.1:${server.address().port}/invest-class/game-929`;
    try{
      assert.equal((await fetch(`${root}/api/state`)).status,200,'six-round survives a broken real-state');
      assert.equal((await fetch(`${root}/live/api/state`)).status,200,'live mode survives a broken real-state');
      assert.equal((await fetch(`${root}/real/api/state`)).status,503,'only real mode is unavailable');
    }finally{await new Promise(resolve=>server.close(resolve));}
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  // 模組本身缺漏（例如部署少了 real-mode/）：在真實複製的目錄裡跑，不用 symlink。
  const copy=fs.mkdtempSync(path.join(os.tmpdir(),'929-real-missing-'));
  try{
    for(const name of fs.readdirSync(GAME))if(!['real-mode','deploy'].includes(name))fs.cpSync(path.join(GAME,name),path.join(copy,name),{recursive:true});
    const script=`import {createStockGameServer} from ${JSON.stringify(path.join(copy,'server.mjs'))};const s=createStockGameServer({stateFile:${JSON.stringify(path.join(copy,'state','state.json'))},hostToken:${JSON.stringify(HOST)}});s.listen(0,'127.0.0.1',async()=>{const r=\`http://127.0.0.1:\${s.address().port}/invest-class/game-929\`;const a=(await fetch(r+'/api/state')).status,b=(await fetch(r+'/live/api/state')).status,c=(await fetch(r+'/real/api/state')).status;console.log(JSON.stringify({a,b,c}));s.close();});`;
    const out=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',timeout:20000});
    assert.equal(out.status,0,`the other games must still start when real-mode/ is missing:\n${out.stderr}`);
    const line=out.stdout.trim().split('\n').at(-1);
    assert.deepEqual(JSON.parse(line),{a:200,b:200,c:503},out.stderr);
  }finally{fs.rmSync(copy,{recursive:true,force:true});}
});
