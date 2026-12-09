import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {applyV2,freshState,loadMarketV2,publicStateV2,RULES} from './engine.mjs';
import {BASE,createV2Server} from './server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const baseScenario=JSON.parse(fs.readFileSync(path.join(here,'scenario-v2.json'),'utf8'));
const act=(s,m,actor,operation,extra={})=>applyV2(s,m,actor,operation,{round:s.round,phase:s.phase,...extra},()=>0);
function fixture(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-ten-round-'));
  const bars=Array.from({length:32},(_,i)=>{const date=new Date(Date.UTC(2021,0,1+i)).toISOString().slice(0,10);const open=50+i,close=open+.5;return {date,open,high:open+1,low:open-.5,close,volumeShares:1000000};});
  const rounds=Array.from({length:10},(_,i)=>({cards:Object.fromEntries(['good','bad'].map((direction,j)=>{const ref=bars[1+i*3+j],execution=bars[2+i*3+j],intraday=i===1&&j===0,prior=bars[i*3];return [direction,{id:`r${i+1}-${direction}`,direction,levelLabel:direction,playHeadline:'合成消息',playBody:'合成消息內文',sourceUrl:'https://example.org/',sourceType:'test',category:'公司',verificationResult:'測試',publishedAt:`${ref.date}T${intraday?'11:00:00':'17:00:00'}+08:00`,reference:{date:(intraday?prior:ref).date,close:(intraday?prior:ref).close},execution:{date:(intraday?ref:execution).date,open:(intraday?ref:execution).open,close:(intraday?ref:execution).close}}];}))}));
  const scenario={schema:'stock-game-branches/2',ticker:'9999',name:'測試公司',pricePolicy:'test',corporateActionPolicy:'none',costPolicy:'none',settings:structuredClone(baseScenario.settings),text:structuredClone(baseScenario.text),initialMark:{date:bars[0].date,close:bars[0].close},finalMark:{date:bars.at(-1).date,close:bars.at(-1).close},rounds};
  const scenarioFile=path.join(dir,'scenario.json'),ohlcFile=path.join(dir,'ohlc.json');fs.writeFileSync(scenarioFile,JSON.stringify(scenario));fs.writeFileSync(ohlcFile,JSON.stringify({ticker:'9999',bars}));
  return {dir,bars,scenario,scenarioFile,ohlcFile,market:loadMarketV2({scenarioFile,ohlcFile}),close:()=>fs.rmSync(dir,{recursive:true,force:true})};
}

test('ten-round engine gives the main ten lots plus 100k cash and keeps the identity private',()=>{const f=fixture();try{
  let s=freshState();for(const [nickname,id] of [['甲','a'],['乙','b']])s=applyV2(s,f.market,null,'join',{nickname,id,tokenHash:id});s=act(s,f.market,'host','draw');
  assert.equal(s.players[0].cashCents,RULES.mainCashCents);assert.equal(s.players[0].lots,10);assert.equal(s.players[1].cashCents,RULES.initialCents);assert.ok(!('poolLots' in s));
  s=act(s,f.market,'host','start');assert.equal(publicStateV2(s,f.market).roundCount,10);assert.ok(!('mainId' in publicStateV2(s,f.market)));
  const mainChoice=JSON.stringify(publicStateV2(s,f.market));assert.ok(!mainChoice.includes('2021-'));
  for(let i=0;i<10;i++){s=act(s,f.market,'a','choice',{cardId:`r${i+1}-good`});const v=publicStateV2(s,f.market);assert.equal(v.card.decisionOpen,f.scenario.rounds[i].cards.good.execution.open);assert.equal(v.card.decisionTiming,i===1?'當日':'下一交易日');assert.ok(!JSON.stringify(v).includes('2021-'));s=act(s,f.market,'host','lock');s=act(s,f.market,'host','settle');s=act(s,f.market,'host',i===9?'finish':'next');}
  assert.equal(s.phase,'finished');const done=publicStateV2(s,f.market);assert.equal(done.reveal.rounds.length,10);assert.equal(done.leaderboard.find(p=>p.id==='a').initialWealthCents,RULES.mainCashCents+10*1000*Math.round(f.scenario.initialMark.close*100));assert.equal(done.leaderboard.find(p=>p.id==='b').initialWealthCents,RULES.initialCents);
}finally{f.close();}});

test('quarter actions use available cash or held lots and still count only successful fills',()=>{const f=fixture();try{
  let s=freshState();for(const [nickname,id] of [['甲','a'],['乙','b']])s=applyV2(s,f.market,null,'join',{nickname,id,tokenHash:id});s=act(s,f.market,'host','draw');s=act(s,f.market,'host','start');s=act(s,f.market,'a','choice',{cardId:'r1-good'});
  s=act(s,f.market,'a','order',{action:'sellQuarter'});s=act(s,f.market,'b','order',{action:'buyQuarter'});
  assert.equal(s.players[0].orders['1'].requestedShares,2500);assert.equal(s.players[1].orders['1'].requestedShares,Math.floor(250000/f.scenario.rounds[0].cards.good.execution.open));
  s=act(s,f.market,'host','lock');s=act(s,f.market,'host','settle');assert.equal(s.players[0].actionsUsed,1);assert.equal(s.players[1].actionsUsed,1);assert.equal(s.players[0].lots,7.5);assert.ok(s.players[1].lots>0&&s.players[1].lots<5);
}finally{f.close();}});

test('daily-limit gate rejects a price outside prior close ±10% without rewriting OHLC',()=>{const f=fixture();try{
  const changed=JSON.parse(fs.readFileSync(f.ohlcFile));changed.bars[2].high=changed.bars[1].close*1.11;fs.writeFileSync(f.ohlcFile,JSON.stringify(changed));assert.throws(()=>loadMarketV2({scenarioFile:f.scenarioFile,ohlcFile:f.ohlcFile}),/漲跌幅 ±10% 限制/);
}finally{f.close();}});

test('every one of 24 joined players can be drawn as main by the uniform index selection',()=>{const f=fixture();try{
  let lobby=freshState();for(let i=0;i<24;i++)lobby=applyV2(lobby,f.market,null,'join',{nickname:`玩家${i}`,id:`p${i}`,tokenHash:`hash${i}`});
  for(let i=0;i<24;i++){const drawn=applyV2(lobby,f.market,'host','draw',{round:0,phase:'lobby'},()=>i);assert.equal(drawn.mainId,`p${i}`);assert.ok(!('poolLots' in drawn));}
}finally{f.close();}});

test('24 concurrent clients complete ten synthetic rounds without lost orders or unfunded fills',async()=>{
  const f=fixture(),hostToken='synthetic-ten-round-host-token-123456789';const server=createV2Server({scenarioFile:f.scenarioFile,ohlcFile:f.ohlcFile,stateFile:path.join(f.dir,'state.json'),hostToken,random:()=>0});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
  try{
    const root=`http://127.0.0.1:${server.address().port}${BASE}`;
    const request=async(route,token,body)=>{const start=performance.now();const r=await fetch(root+route,{method:body?'POST':'GET',headers:{...(token?{authorization:`Bearer ${token}`}:{}) ,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,value:await r.json(),elapsedMs:performance.now()-start};};
    const players=await Promise.all(Array.from({length:24},(_,i)=>request('/api/join',null,{nickname:`玩家${i}`})));assert.ok(players.every(p=>p.status===201));
    const tokens=players.map(p=>p.value.token),current=async()=>(await request('/api/state')).value;
    const host=async action=>{const s=await current(),r=await request('/api/host/action',hostToken,{action,round:s.round,phase:s.phase});assert.equal(r.status,200,JSON.stringify(r.value));return r.value.state;};
    await host('draw');let state=await host('start');assert.equal(state.playerCount,24);assert.equal(state.roundCount,10);
    const mainToken=tokens[0],latencies=[],unfilled=new Set();let lastUnfilled=null;
    for(let round=1;round<=10;round++){
      const chosen=await request('/api/main/choice',mainToken,{round,phase:'choose',cardId:`r${round}-good`});assert.equal(chosen.status,200);state=chosen.value.state;
      const accounts=await Promise.all(tokens.map(t=>request('/api/me',t)));assert.ok(accounts.every(x=>x.status===200));latencies.push(...accounts.map(x=>x.elapsedMs));
      const submitted=tokens.map((t,i)=>{const me=accounts[i].value.me,action=i===0?'sell':'buy';return {token:t,action,lots:i===1&&round===1?20:1,hadCash:me.cashCents>=state.card.decisionOpen*1000};});
      const orders=await Promise.all(submitted.map(o=>request('/api/order',o.token,{round,phase:'order',action:o.action,lots:o.lots})));assert.ok(orders.every(x=>x.status===200),orders.filter(x=>x.status!==200).map(x=>x.value.error).join(' | '));assert.equal((await current()).submittedCount,24);
      state=await host('lock');assert.equal(state.phase,'locked');state=await host('settle');assert.equal(state.phase,'settled');
      const after=await Promise.all(tokens.map(t=>request('/api/me',t)));assert.ok(after.every(x=>x.status===200));latencies.push(...after.map(x=>x.elapsedMs));
      for(const [i,x] of after.entries()){const me=x.value.me;assert.ok(me.actionsUsed<=10);assert.ok(me.cashCents>=0&&me.shares>=0);assert.equal(me.actionsUsed,me.trades.filter(t=>t.filledShares>0).length);if(submitted[i].action==='buy'&&submitted[i].hadCash)assert.ok(me.trades.at(-1).filledShares>=1000);if(me.trades.some(t=>t.filledShares===0))unfilled.add(i);if(round===10&&me.trades.at(-1)?.round===10&&me.trades.at(-1).filledShares===0)lastUnfilled=i;}
      state=await host(round===10?'finish':'next');
    }
    assert.equal(state.phase,'finished');assert.equal((await request('/api/me',mainToken)).value.me.actionsUsed,10);assert.equal((await request('/api/me',tokens[2])).value.me.actionsUsed,10);assert.ok(unfilled.size>=1);assert.notEqual(lastUnfilled,null);assert.equal(state.leaderboard.length,24);assert.equal(state.reveal.rounds.length,10);assert.ok(!('poolLots' in state));
    browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:375,height:812}});await page.addInitScript(t=>localStorage.setItem('jcv.game-929-real-v2.player',t),tokens[lastUnfilled]);await page.goto(root+'/player.html');await page.locator('#game').waitFor();assert.match(await page.locator('#trade-receipt').innerText(),/未成交，帳戶不變/);
    const sorted=[...latencies].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1],max=sorted.at(-1);console.log(`24-client synthetic ten-round polling: ${latencies.length} GET /api/me, p95 ${p95.toFixed(1)} ms, max ${max.toFixed(1)} ms`);assert.ok(max<5000,`local GET /api/me max ${max.toFixed(1)} ms`);
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));f.close();}
});
