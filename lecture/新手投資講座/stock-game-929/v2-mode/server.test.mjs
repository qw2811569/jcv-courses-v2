import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {applyV2,freshState,leaderboardV2,loadMarketV2,publicStateV2,RULES,selfViewV2,validateStateV2} from './engine.mjs';
import {BASE,createV2Server} from './server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const baseScenario=JSON.parse(fs.readFileSync(path.join(here,'scenario-v2.json'),'utf8'));
const HOST='synthetic-v2-host-token-longer-than-24';
function fixture(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-'));
  const bars=Array.from({length:25},(_,i)=>{const date=new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10);const open=50+i*2,close=open+1;return {date,open,high:close+1,low:open-1,close,volumeShares:1000000+i*10000};});
  const cards=i=>Object.fromEntries(['good','bad'].map((direction,j)=>{const b=bars[1+i*4+j],execution=bars[2+i*4+j];return [direction,{id:`${direction}-${i}`,direction,levelLabel:direction==='good'?'樂觀':'擔憂',publishedAt:`${b.date}T17:00:00+08:00`,playHeadline:direction==='good'?`產業需求傳出增加第${i+1}輪`:`市場傳聞第${i+1}輪`,playBody:direction==='good'?'產業消息受到關注。':'有人傳出市場限制，尚未核實。',category:direction==='good'?'產業':'傳聞',verificationResult:direction==='good'?'有資料可查':'當時未證實',sourceUrl:'https://example.org/source',sourceType:'media',reference:{date:b.date,close:b.close},execution:{date:execution.date,open:execution.open,close:execution.close}}];}));
  const scenario={schema:'stock-game-branches/2',ticker:'9999',name:'合成公司',pricePolicy:'synthetic',corporateActionPolicy:'none',costPolicy:'zero',settings:structuredClone(baseScenario.settings),text:structuredClone(baseScenario.text),initialMark:{date:bars[0].date,close:bars[0].close},rounds:Array.from({length:5},(_,i)=>({cards:cards(i)})),finalMark:{date:bars[24].date,close:bars[24].close}};
  const sf=path.join(dir,'scenario.json'),of=path.join(dir,'ohlc.json');fs.writeFileSync(sf,JSON.stringify(scenario));fs.writeFileSync(of,JSON.stringify({ticker:'9999',bars}));
  return {dir,bars,scenario,sf,of,market:loadMarketV2({scenarioFile:sf,ohlcFile:of}),close:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
function player(s,m,name,id){return applyV2(s,m,null,'join',{nickname:name,id,tokenHash:'hash-'+id});}
function action(s,m,actor,operation,extra={},random=()=>0){return applyV2(s,m,actor,operation,{expectedRevision:s.revision,round:s.round,phase:s.phase,...extra},random);}
function ready(m){let s=freshState();s=player(s,m,'甲','a');s=player(s,m,'乙','b');s=player(s,m,'丙','c');s=action(s,m,'host','draw');s=action(s,m,'host','start');return s;}

test('reset replaces a legacy state without carrying poolLots into the new lobby',()=>{const f=fixture();try{const previous={...ready(f.market),poolLots:10},reset=action(previous,f.market,'host','reset',{confirm:'重新開局'});assert.deepEqual(reset,{...freshState(),revision:previous.revision+1});assert.ok(!('poolLots' in reset));}finally{f.close();}});

test('scenario gate verifies every branch, next session, initial cash and chronology',()=>{const f=fixture();try{
  const edited=structuredClone(f.scenario);edited.rounds[3].cards.bad.execution.open+=.25;fs.writeFileSync(f.sf,JSON.stringify(edited));assert.throws(()=>loadMarketV2({scenarioFile:f.sf,ohlcFile:f.of}),/與股價檔（.*）不符/);
  edited.rounds[3].cards.bad.execution.open=f.scenario.rounds[3].cards.bad.execution.open;edited.rounds[3].cards.bad.execution.date=f.bars[18].date;fs.writeFileSync(f.sf,JSON.stringify(edited));assert.throws(()=>loadMarketV2({scenarioFile:f.sf,ohlcFile:f.of}),/與股價檔（.*）不符|參照日／成交日與發布時間不符/);
  edited.rounds[3].cards.bad.execution=f.scenario.rounds[3].cards.bad.execution;edited.initialMark.close=200;fs.writeFileSync(f.sf,JSON.stringify(edited));assert.throws(()=>loadMarketV2({scenarioFile:f.sf,ohlcFile:f.of}),/與股價檔（.*）不符/);
}finally{f.close();}});

test('four-factor labels are validated but hidden until the final reveal',()=>{const f=fixture();try{
  const marked=structuredClone(f.scenario);marked.rounds[0].cards.good.factors=['缺'];marked.rounds[0].cards.good.factorTag='缺？';marked.rounds[0].cards.good.factorRead='交期還要確認';marked.rounds[0].cards.good.playBody='合成供給短缺消息';fs.writeFileSync(f.sf,JSON.stringify(marked));
  const market=loadMarketV2({scenarioFile:f.sf,ohlcFile:f.of});let s=ready(market);s=action(s,market,s.mainId,'choice',{cardId:'good-0'});const open=publicStateV2(s,market);assert.ok(!('factors' in open.card)&&!('factorTag' in open.card));assert.ok(!JSON.stringify(open).includes('交期還要確認'));
  marked.rounds[0].cards.good.factors=['缺','缺'];fs.writeFileSync(f.sf,JSON.stringify(marked));assert.throws(()=>loadMarketV2({scenarioFile:f.sf,ohlcFile:f.of}),/factors 格式不合法/);
}finally{f.close();}});

test('all 32 branch paths advance with nonnegative accounts and use the next trading day after round five',()=>{const f=fixture();try{for(let mask=0;mask<32;mask++){let s=ready(f.market);const main=s.mainId;assert.equal(s.players.find(p=>p.id===main).lots,10);assert.equal(s.players.find(p=>p.id===main).cashCents,RULES.mainCashCents);assert.ok(s.players.filter(p=>p.id!==main).every(p=>p.cashCents===RULES.initialCents));for(let k=0;k<5;k++){const direction=mask&(1<<k)?'bad':'good';s=action(s,f.market,main,'choice',{cardId:`${direction}-${k}`});s=action(s,f.market,'host','lock');s=action(s,f.market,'host','settle');assert.ok(s.players.every(p=>p.cashCents>=0&&p.lots>=0));assert.equal(s.rounds[k].result.open,f.scenario.rounds[k].cards[direction].execution.open);s=action(s,f.market,'host',k===4?'finish':'next');}assert.equal(s.phase,'finished');const view=publicStateV2(s,f.market),board=view.leaderboard;assert.equal(board.length,3);assert.equal(view.reveal.finalMark.date,f.bars.find(b=>b.date>f.scenario.rounds.at(-1).cards[mask&(1<<4)?'bad':'good'].execution.date).date);assert.equal(view.reveal.priceHistory.at(-1).date,view.reveal.finalMark.date);}}finally{f.close();}});

test('orders require integer lots, use cash and holdings, and record partial fills',()=>{const f=fixture();try{let s=ready(f.market),main=s.mainId,retail=s.players.find(p=>p.id!==main).id;s=action(s,f.market,main,'choice',{cardId:'good-0'});for(const lots of [0,-1,1.5,'1',null])for(const trade of ['buy','sell'])assert.throws(()=>action(s,f.market,retail,'order',{action:trade,lots}),/張數必須是正整數/);assert.throws(()=>action(s,f.market,retail,'order',{action:'sell',lots:1}),/持股不足/);s=action(s,f.market,main,'order',{action:'hold',lots:0});assert.equal(s.players.find(p=>p.id===main).actionsUsed,0);s=action(s,f.market,retail,'order',{action:'buy',lots:20});s=action(s,f.market,'host','lock');assert.throws(()=>action(s,f.market,retail,'order',{action:'hold',lots:0}),/目前不能下單/);s=action(s,f.market,'host','settle');const p=s.players.find(p=>p.id===retail);assert.equal(p.trades[0].filled,18.518);assert.equal(p.actionsUsed,1);assert.equal(p.lots,18.518);assert.equal(p.cashCents,RULES.initialCents-18_518*f.scenario.rounds[0].cards.good.execution.open*100);validateStateV2(s);}finally{f.close();}});

test('phase conflicts, main-only choice, and concurrent guesses',()=>{const f=fixture();try{let s=ready(f.market),main=s.mainId,retail=s.players.find(p=>p.id!==main).id;assert.throws(()=>action(s,f.market,retail,'choice',{cardId:'good-0'}),/不能選卡/);assert.throws(()=>action(s,f.market,retail,'guess',{playerId:'absent'}),/不能猜測/);s=action(s,f.market,retail,'guess',{playerId:main});s=action(s,f.market,main,'choice',{cardId:'good-0',expectedRevision:s.revision-1});assert.equal(s.players.find(p=>p.id===retail).identityGuesses['1'],main);assert.equal(selfViewV2(s.players.find(p=>p.id===main),s,f.market).choices,null);assert.throws(()=>action(s,f.market,retail,'guess',{playerId:main,phase:'choose'}),/畫面已更新/);}finally{f.close();}});

test('HTTP responses and static assets do not expose unchosen/future card before finish',async()=>{const f=fixture();const server=createV2Server({scenarioFile:f.sf,ohlcFile:f.of,stateFile:path.join(f.dir,'state.json'),hostToken:HOST,random:()=>0});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{
  const root=`http://127.0.0.1:${server.address().port}${BASE}`;
  const call=async(route,token,body)=>{const r=await fetch(root+route,{method:body?'POST':'GET',headers:{...(token?{authorization:`Bearer ${token}`}:{}) ,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,text:await r.text()};};
  for(const asset of ['player.html','host.html','projection.html','game.js']){const r=await call('/'+asset);assert.equal(r.status,200);assert.ok(!r.text.includes('合成公司'));assert.ok(!r.text.includes('2020-'));}
  const join=async nickname=>JSON.parse((await call('/api/join',null,{nickname})).text);const a=await join('甲'),b=await join('乙');let state=JSON.parse((await call('/api/state')).text);const host=async action=>{const r=await call('/api/host/action',HOST,{action,expectedRevision:state.revision,round:state.round,phase:state.phase});assert.equal(r.status,200,r.text);state=JSON.parse(r.text).state;};
  await host('draw');await host('start');const main=JSON.parse((await call('/api/me',a.token)).text).me.isMain?a:b;const choose=await call('/api/me',main.token);assert.equal(JSON.parse(choose.text).me.choices.length,2);for(const secret of ['市場傳聞','2020-','合成公司'])assert.ok(!choose.text.includes(secret));
  const selected=JSON.parse(choose.text).me.choices[0].id;const picked=await call('/api/main/choice',main.token,{expectedRevision:state.revision,round:1,phase:'choose',cardId:selected});assert.equal(picked.status,200);state=JSON.parse(picked.text).state;for(const route of ['/api/state','/api/host']){const r=await call(route,route.includes('host')?HOST:null);assert.ok(!r.text.includes('市場傳聞'));assert.ok(!r.text.includes('2020-'));assert.equal(JSON.parse(r.text).state?.history?.length??JSON.parse(r.text).history?.length,0);}
  const stale=await call('/api/order',b.token,{expectedRevision:0,round:1,phase:'order',action:'hold',lots:0});assert.equal(stale.status,200);
}finally{await new Promise(resolve=>server.close(resolve));f.close();}});

test('20 simultaneous orders and guesses accept one shared revision; settled public state has no rankings',async()=>{
  const f=fixture(),server=createV2Server({scenarioFile:f.sf,ohlcFile:f.of,stateFile:path.join(f.dir,'state.json'),hostToken:HOST,random:()=>0});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const root=`http://127.0.0.1:${server.address().port}${BASE}`;
    const request=async(route,token,body)=>{const r=await fetch(root+route,{method:body?'POST':'GET',headers:{...(token?{authorization:`Bearer ${token}`}:{}) ,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,value:await r.json()};};
    const players=[];for(let i=0;i<20;i++){const r=await request('/api/join',null,{nickname:`玩家${i}`});assert.equal(r.status,201);players.push(r.value);}
    let current=async()=>(await request('/api/state')).value;
    const host=async action=>{const s=await current();const r=await request('/api/host/action',HOST,{action,expectedRevision:s.revision,round:s.round,phase:s.phase});assert.equal(r.status,200,JSON.stringify(r.value));};
    await host('draw');await host('start');let s=await current();const main=players.find(p=>p.me.id===s.players[0].id);
    assert.equal((await request('/api/main/choice',main.token,{expectedRevision:s.revision,round:s.round,phase:s.phase,cardId:'good-0'})).status,200);
    s=await current();const stale=s.revision;
    for(const lots of [1.5,'1']){const invalid=await request('/api/order',players[1].token,{expectedRevision:stale,round:1,phase:'order',action:'buy',lots});assert.equal(invalid.status,400);assert.match(invalid.value.error,/張數必須是正整數/);}
    assert.equal((await current()).submittedCount,0);
    const orders=await Promise.all(players.map(p=>request('/api/order',p.token,{expectedRevision:stale,round:1,phase:'order',action:'hold',lots:0})));
    assert.ok(orders.every(r=>r.status===200),orders.map(r=>r.status).join(','));
    const guesses=await Promise.all(players.map(p=>request('/api/guess',p.token,{expectedRevision:stale,round:1,phase:'order',playerId:main.me.id})));
    assert.ok(guesses.every(r=>r.status===200),guesses.map(r=>r.status).join(','));
    assert.equal((await request('/api/order',main.token,{expectedRevision:stale,round:1,phase:'order',action:'sell',lots:3})).status,200);
    const staleHost=await request('/api/host/action',HOST,{action:'lock',expectedRevision:stale,round:1,phase:'order'});assert.equal(staleHost.status,200);
    assert.equal((await request('/api/order',main.token,{expectedRevision:stale,round:1,phase:'order',action:'hold',lots:0})).status,409);
    await host('settle');s=await current();assert.ok(!('leaderboard' in s));assert.ok(!('mainLots' in s.rules));assert.ok(!('mainCashCents' in s.rules));
    assert.ok(!('filled' in s.history[0]));assert.ok(!('mainId' in s));assert.equal(s.history[0].filledShares,3000);
    assert.equal(s.playerCount,20);assert.ok(!('poolLots' in s));
  }finally{await new Promise(resolve=>server.close(resolve));f.close();}
});
