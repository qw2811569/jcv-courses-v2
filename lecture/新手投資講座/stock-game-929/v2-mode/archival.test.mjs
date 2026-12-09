import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {applyV2,freshState,loadMarketV2,publicStateV2,RULES,selfViewV2,validateStateV2} from './engine.mjs';
import {BASE,createV2Server} from './server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const scenarioFile=path.join(here,'scenario-v2.json'),ohlcFile=path.join(here,'ohlc-2615-v2.json');
const scenario=JSON.parse(fs.readFileSync(scenarioFile,'utf8'));
const ohlc=JSON.parse(fs.readFileSync(ohlcFile,'utf8'));
const bars=new Map(ohlc.bars.map(b=>[b.date,b]));
const market=loadMarketV2({scenarioFile,ohlcFile});
const act=(s,actor,operation,extra={})=>applyV2(s,market,actor,operation,{expectedRevision:s.revision,round:s.round,phase:s.phase,...extra},()=>0);

test('archival cards: every independent OHLC price, same-day or next-session open and verification labels',()=>{
  assert.equal(scenario.rounds.length,10);assert.equal(ohlc.bars.length,211);assert.deepEqual(ohlc.bars.at(-1),{date:'2021-08-09',weekday:'Mon',open:233,high:240,low:228,close:229,volumeShares:98870872});
  const publicScript=fs.readFileSync(path.join(here,'game.js'),'utf8');assert.ok(!publicScript.includes('新航線')&&!publicScript.includes('訂新船'));assert.ok(!publicScript.includes('10 張股票')&&!publicScript.includes('10 萬現金'));
  assert.equal(bars.get(scenario.initialMark.date).close,scenario.initialMark.close);assert.equal(bars.get(scenario.finalMark.date).close,scenario.finalMark.close);
  for(const round of scenario.rounds){
    assert.notEqual(round.cards.good.execution.date,round.cards.bad.execution.date);
    for(const card of Object.values(round.cards)){
    assert.equal(bars.get(card.reference.date).close,card.reference.close);
    assert.equal(bars.get(card.execution.date).open,card.execution.open);
    assert.equal(bars.get(card.execution.date).close,card.execution.close);
    assert.equal(card.publishedAt.slice(11,16)>='13:30'?ohlc.bars.find(b=>b.date>card.publishedAt.slice(0,10)).date:card.publishedAt.slice(0,10),card.execution.date);
    assert.ok(card.category&&card.verificationResult&&card.levelLabel&&card.factorTag&&card.factorRead);
    }
  }
  const rumor=scenario.rounds[6].cards.bad;
  assert.match(rumor.playHeadline+rumor.playBody,/未經查證/);
  assert.match(rumor.verificationResult,/【假】.*課堂加工的假消息/);
  assert.match(rumor.verificationResult,/不能歸因/);
});

test('missing成交股數 rejects a price chart before startup',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-volume-'));
  try{const broken=structuredClone(ohlc);delete broken.bars[0].volumeShares;const file=path.join(dir,'ohlc.json');fs.writeFileSync(file,JSON.stringify(broken));assert.throws(()=>loadMarketV2({scenarioFile,ohlcFile:file}),/invalid OHLC\/volume bar/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('all 1024 archival paths keep chronology, nonnegative accounts, ten trade rounds and branch-specific final marks',()=>{
  for(let mask=0;mask<1024;mask++){
    let s=freshState();for(const [nickname,id] of [['甲','a'],['乙','b'],['丙','c']])s=applyV2(s,market,null,'join',{nickname,id,tokenHash:`hash-${id}`});
    s=act(s,'host','draw');assert.equal(s.mainId,'a');assert.equal(s.players.find(p=>p.id==='a').lots,10);
    assert.equal(s.players.find(p=>p.id==='a').cashCents,RULES.mainCashCents);assert.equal(RULES.mainCashCents+10*1000*Math.round(scenario.initialMark.close*100),102_300_000);assert.ok(s.players.filter(p=>p.id!=='a').every(p=>p.cashCents===RULES.initialCents));
    s=act(s,'host','start');
    for(let i=0;i<10;i++){
      const card=scenario.rounds[i].cards[mask&(1<<i)?'bad':'good'];
      const preview=publicStateV2(s,market);assert.equal(preview.card,null);assert.equal(preview.reveal,undefined);assert.equal(preview.price,i?scenario.rounds[i-1].cards[s.rounds[i-1].selectedCardId.endsWith('bad')?'bad':'good'].execution.close:scenario.initialMark.close);
      s=act(s,'a','choice',{cardId:card.id});
      const open=publicStateV2(s,market);assert.equal(open.card.headline,card.playHeadline);assert.equal(open.price,card.execution.open);assert.equal(open.card.decisionOpen,card.execution.open);assert.equal(open.card.intradayReplay,card.publishedAt.slice(11,16)>='09:00'&&card.publishedAt.slice(11,16)<'13:30');assert.ok(!('factorTag' in open.card)&&!('factors' in open.card));assert.ok(!JSON.stringify(open).includes(card.factorRead));assert.ok(!JSON.stringify(open).includes(scenario.revealBridge));
      assert.ok(!JSON.stringify(open).includes(scenario.rounds[i].cards[card.direction==='good'?'bad':'good'].playHeadline));
      s=act(s,'a','order',{action:'sell',lots:1});s=act(s,'b','order',{action:'buy',lots:1});s=act(s,'c','order',{action:'buy',lots:1});
      s=act(s,'host','lock');assert.equal(publicStateV2(s,market).history.length,i);
      s=act(s,'host','settle');validateStateV2(s);
      assert.equal(s.rounds[i].result.open,bars.get(card.execution.date).open);assert.equal(s.rounds[i].result.close,bars.get(card.execution.date).close);
      assert.ok(s.players.every(p=>p.cashCents>=0&&p.lots>=0));
      const settled=publicStateV2(s,market);assert.ok(!('leaderboard' in settled));assert.ok(!('mainLots' in settled.rules)&&!('mainCashCents' in settled.rules));
      s=act(s,'host',i===9?'finish':'next');
    }
    assert.equal(s.phase,'finished');assert.equal(publicStateV2(s,market).reveal.revealBridge,scenario.revealBridge);assert.equal(s.players.find(p=>p.id==='a').actionsUsed,10);for(const id of ['b','c']){const p=s.players.find(x=>x.id===id);assert.equal(p.actionsUsed,p.trades.filter(t=>t.filled>0).length);}
    const done=publicStateV2(s,market),expectedFinal=mask&(1<<9)?{date:'2021-08-09',close:229}:{date:'2021-08-05',close:221};assert.deepEqual(done.reveal.finalMark,expectedFinal);for(const p of s.players)assert.equal(done.leaderboard.find(x=>x.id===p.id).wealthCents,p.cashCents+p.lots*1000*expectedFinal.close*100);
    if(mask&(1<<6))assert.match(done.reveal.rounds[6].cards.find(c=>c.id==='r4-bad').verificationResult,/課堂加工的假消息/);
  }
});

test('identity badge uses only the last locked guess and classroom rumor was never published',()=>{
  let s=freshState();for(const [nickname,id] of [['甲','a'],['乙','b'],['丙','c']])s=applyV2(s,market,null,'join',{nickname,id,tokenHash:`hash-${id}`});
  s=act(s,'host','draw');s=act(s,'host','start');s=act(s,'b','guess',{playerId:'a'});
  for(let i=0;i<10;i++){s=act(s,'a','choice',{cardId:scenario.rounds[i].cards.good.id});if(i===9){s=act(s,'b','guess',{playerId:'c'});s=act(s,'c','guess',{playerId:'a'});}s=act(s,'host','lock');s=act(s,'host','settle');s=act(s,'host',i===9?'finish':'next');}
  const view=publicStateV2(s,market),board=view.leaderboard;
  assert.equal(board.find(p=>p.id==='b').guessedMain,false);
  assert.equal(board.find(p=>p.id==='c').guessedMain,true);
  assert.equal(view.reveal.mainNickname,'甲');
  const rumor=view.reveal.rounds[6].cards.find(c=>c.id==='r4-bad');assert.equal(rumor.isClassroomSimulation,true);assert.equal(rumor.sourceWasPublicAtSelectedReference,null);
});

test('archival browser first round: main anonymity, selected news only, actual fill and mark',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-archival-'));const hostToken='archival-v2-host-token-longer-than-24';
  const server=createV2Server({scenarioFile,ohlcFile,stateFile:path.join(dir,'state.json'),hostToken,random:()=>0});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const root=`http://127.0.0.1:${server.address().port}${BASE}`;
    const a=await browser.newPage({viewport:{width:375,height:812}}),b=await browser.newPage({viewport:{width:375,height:812}}),host=await browser.newPage({viewport:{width:820,height:1100}}),projection=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];for(const p of [a,b,host,projection])p.on('pageerror',e=>errors.push(e.message));
    await host.goto(`${root}/player.html`);await host.evaluate(t=>sessionStorage.setItem('jcv.game-929-real.host',t),hostToken);await host.goto(`${root}/host.html`);await projection.goto(`${root}/projection.html`);
    for(const [page,name] of [[a,'主力甲'],[b,'學員乙']]){await page.goto(`${root}/player.html`);await page.locator('#nickname').fill(name);await page.locator('#join-form button').click();await page.locator('#game').waitFor();}
    await host.locator('#status').getByText('2 人',{exact:false}).waitFor();await host.getByRole('button',{name:'抽主力'}).click();await host.getByRole('button',{name:'開始'}).click();
    await a.locator('#choices').waitFor();assert.ok(!(await projection.locator('body').innerText()).includes('主力是「主力甲」'));
    const hostBefore=await (await fetch(`${root}/api/host`,{headers:{authorization:`Bearer ${hostToken}`}})).text();assert.ok(!hostBefore.includes('factorTag')&&!hostBefore.includes('factorRead')&&!hostBefore.includes(scenario.rounds[0].cards.good.factorRead));
    const ordinaryToken=await b.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    for(const route of ['/api/state','/api/me']){const response=await fetch(`${root}${route}`,{headers:route==='/api/me'?{authorization:`Bearer ${ordinaryToken}`}:{}});const body=await response.text();assert.ok(!body.includes('mainLots')&&!body.includes('mainCashCents')&&!body.includes('102300000'),route);assert.ok(!body.includes('leaderboard'),route);}
    assert.ok(!(await projection.locator('body').innerText()).includes('10 張'));
    assert.ok(!(await b.locator('body').innerText()).includes('2021-'));
    await a.getByRole('button',{name:'好消息｜公司・偏好'}).click();await b.locator('#headline').getByText('最新季報續強，擴船計畫加碼').waitFor();
    assert.equal(await projection.locator('#factors').isVisible(),false);
    for(const route of ['/api/state','/api/host','/api/me']){const auth=route==='/api/host'?hostToken:route==='/api/me'?await a.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player')):null;const response=await fetch(`${root}${route}`,{headers:auth?{authorization:`Bearer ${auth}`}:{}});const body=await response.text();assert.ok(!body.includes('factorTag')&&!body.includes('factorRead')&&!body.includes(scenario.rounds[0].cards.good.factorRead),route);}
    assert.ok(!(await projection.locator('body').innerText()).includes('重要航線報價單週下滑'));
    assert.ok(!(await projection.locator('body').innerText()).includes('2021-'));
    await b.locator('#action').selectOption('buy');await b.locator('#order-form button').click();await host.locator('#host-count').getByText('已下單 1 / 2').waitFor();
    await host.getByRole('button',{name:'鎖定全部訂單'}).click();assert.ok((await projection.locator('body').innerText()).includes('93.8'));assert.ok(!(await projection.locator('body').innerText()).includes('88.9'));
    await host.getByRole('button',{name:'按開盤價結算'}).click();await projection.locator('#result').getByText('93.8 元；同日收盤記帳 88.9 元',{exact:false}).waitFor();
    assert.equal(await projection.locator('#rank-list li').count(),0);
    assert.ok(!(await projection.locator('body').innerText()).includes('重要航線報價單週下滑'));
    await b.locator('#account').getByText('持股 1,000 股（1 張）',{exact:false}).waitFor();
    assert.equal(await projection.locator('#leaderboard').isVisible(),false);
    const mainToken=await a.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    const post=async(route,who,action,extra={})=>{const current=await (await fetch(`${root}/api/state`)).json();const response=await fetch(`${root}/api/${route}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${who}`},body:JSON.stringify({expectedRevision:current.revision,round:current.round,phase:current.phase,...(action?{action}:{}),...extra})});assert.equal(response.status,200,await response.text());};
    for(let round=2;round<=10;round++){
      await post('host/action',hostToken,'next');
      await post('main/choice',mainToken,null,{cardId:scenario.rounds[round-1].cards[[2,7].includes(round)?'bad':'good'].id});
      if(round===2){await projection.locator('#price').getByText('此開盤價早於盤中消息，僅供歷史回看',{exact:false}).waitFor();await b.locator('#price').getByText('此開盤價早於盤中消息，僅供歷史回看',{exact:false}).waitFor();assert.ok(await projection.locator('#price').evaluate(e=>e.classList.contains('timing-warning')));}
      await post('host/action',hostToken,'lock');
      await post('host/action',hostToken,'settle');
    }
    await post('host/action',hostToken,'finish');
    await projection.locator('#reveal').waitFor();
    assert.equal(await projection.locator('#reveal-cards .factor-badge').count(),20);
    assert.equal(await projection.locator('#chart circle[data-selected="true"]').count(),10);
    assert.equal(await projection.locator('#chart circle[data-selected="false"]').count(),10);
    assert.equal(await projection.locator('#chart .selected-dates li').count(),10);
    const picks=scenario.rounds.map((round,i)=>round.cards[[2,7].includes(i+1)?'bad':'good']);
    assert.equal(await projection.locator('#reveal-cards .chosen-label').count(),10);assert.equal(await projection.locator('#reveal-cards .alt-label').count(),10);
    const pairs=projection.locator('#reveal-cards .round-pair');assert.equal(await pairs.count(),10);
    for(let i=0;i<10;i++){const first=pairs.nth(i).locator('.card').first();assert.ok(await first.evaluate(e=>e.classList.contains('chosen-card')));assert.match(await first.innerText(),/主力選了這張/);assert.ok((await first.innerText()).includes(picks[i].playHeadline),`round ${i+1} chosen card`);const alt=pairs.nth(i).locator('.card').nth(1);assert.ok(await alt.evaluate(e=>e.classList.contains('alt-card')));assert.ok(!(await alt.innerText()).includes(picks[i].playHeadline));}
    const steps=projection.locator('.main-path-steps .main-step');assert.equal(await steps.count(),10);
    for(let i=0;i<10;i++){assert.equal(await steps.nth(i).locator('.main-step-dot').innerText(),[2,7].includes(i+1)?'壞':'好');assert.ok((await steps.nth(i).innerText()).includes(picks[i].playHeadline));}
    const points=(await projection.locator('#chart polyline.main-path').getAttribute('points')).trim().split(/\s+/);assert.equal(points.length,10);
    assert.equal(await projection.locator('#chart circle.main-point').count(),10);// 第 10 輪沒選的壞卡在 2021-08-06 成交，晚於本分支終值日 2021-08-05，不在圖上。
    assert.equal(await projection.locator('#chart circle.alt-point').count(),9);assert.equal(await projection.locator('#chart line.alt-path').count(),9);
    const xs=points.map(p=>Number(p.split(',')[0]));const dates=picks.map(c=>c.execution.date);for(let i=1;i<10;i++)assert.equal(Math.sign(xs[i]-xs[i-1]),Math.sign(dates[i].localeCompare(dates[i-1])),`path x order round ${i+1}`);
    assert.match(await projection.locator('#reveal-cards .timing-warning').innerText(),/第 2 輪/);
    assert.match(await projection.locator('#chart .selected-dates').innerText(),/消息 2021-05-11\(Tue\).*模擬下單 2021-05-12\(Wed\)/);
    assert.match(await projection.locator('.factor-bridge').innerText(),/每一輪兩卡會跳到不同真實交易日/);
    assert.match(await projection.locator('#reveal-cards').innerText(),/四因子判讀：首季 EPS 已公布/);
    assert.match(await projection.locator('#reveal-cards').innerText(),/非四因子/);
    assert.match(await projection.locator('#reveal-cards').innerText(),/【假】/);
    assert.match(await projection.locator('#reveal-title').innerText(),/主力是「主力甲」/);
    assert.match(await projection.locator('#reveal-cards').innerText(),/課堂模擬的假消息，沒有真實發布過/);
    const finalDay=scenario.rounds.at(-1).cards.good.execution.date;const nextDay=ohlc.bars.find(b=>b.date>finalDay).date;
    assert.equal(await projection.locator('#chart svg .volume').count(),ohlc.bars.filter(b=>b.date>=scenario.initialMark.date&&b.date<=nextDay).length);
    assert.match(await projection.locator('#chart').innerText(),/成交股數/);
    assert.equal(await projection.locator('#chart details').getAttribute('open'),null);
    assert.equal(await projection.locator('#chart details div').count(),ohlc.bars.filter(b=>b.date<=nextDay).length);
    assert.deepEqual(errors,[]);
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
