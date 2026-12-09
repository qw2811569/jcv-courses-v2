import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {chineseRoundCount,formatText} from './content.mjs';
import {applyV2,freshState,leaderboardV2,loadMarketV2,publicStateV2} from './engine.mjs';
import {BASE,createV2Server} from './server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const scenarioFile=path.join(here,'scenario-v2.json'),ohlcFile=path.join(here,'ohlc-2615-v2.json');
const scenario=JSON.parse(fs.readFileSync(scenarioFile,'utf8'));
const ohlc=JSON.parse(fs.readFileSync(ohlcFile,'utf8'));
const bars=new Map(ohlc.bars.map(b=>[b.date,b]));
const market=loadMarketV2({scenarioFile,ohlcFile});
const roundCount=market.scenario.rounds.length;
const rules=market.rules;
const act=(s,actor,operation,extra={})=>applyV2(s,market,actor,operation,{expectedRevision:s.revision,round:s.round,phase:s.phase,...extra},()=>0);

test('archival cards: every independent OHLC price, same-day or next-session open and verification labels',()=>{
  assert.ok(roundCount>=3&&roundCount<=10);assert.equal(ohlc.bars.length,211);assert.deepEqual(ohlc.bars.at(-1),{date:'2021-08-09',weekday:'Mon',open:233,high:240,low:228,close:229,volumeShares:98870872});
  const publicScript=fs.readFileSync(path.join(here,'game.js'),'utf8');
  assert.ok(!publicScript.includes(scenario.name)&&!publicScript.includes(scenario.ticker));
  for(const round of scenario.rounds)for(const c of Object.values(round.cards))assert.ok(!publicScript.includes(c.playHeadline));
  assert.ok(!publicScript.includes(`${rules.mainLots} 張股票`)&&!publicScript.includes(`${rules.mainCashCents/1000000} 萬現金`));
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
  const fakeCards=scenario.rounds.flatMap(r=>Object.values(r.cards)).filter(c=>c.truthStatus==='假');
  for(const rumor of fakeCards){
    assert.match(rumor.playHeadline+rumor.playBody,/未經查證/);
    assert.match(rumor.sourceType,/課堂模擬/);
    assert.match(rumor.verificationResult,/課堂加工/);
  }
});

test('missing成交股數 rejects a price chart before startup',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-volume-'));
  try{const broken=structuredClone(ohlc);delete broken.bars[0].volumeShares;const file=path.join(dir,'ohlc.json');fs.writeFileSync(file,JSON.stringify(broken));assert.throws(()=>loadMarketV2({scenarioFile,ohlcFile:file}),/缺少成交股數/);;}finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('all archival paths keep chronology, nonnegative accounts, trade rounds and branch-specific final marks',()=>{
  const totalPaths=1<<roundCount;
  for(let mask=0;mask<totalPaths;mask++){
    let s=freshState();for(const [nickname,id] of [['甲','a'],['乙','b'],['丙','c']])s=applyV2(s,market,null,'join',{nickname,id,tokenHash:`hash-${id}`});
    s=act(s,'host','draw');assert.equal(s.mainId,'a');assert.equal(s.players.find(p=>p.id==='a').lots,rules.mainLots);
    assert.equal(s.players.find(p=>p.id==='a').cashCents,rules.mainCashCents);
    const initialBoard=leaderboardV2(s,market,scenario.initialMark.close);
    assert.equal(initialBoard.find(p=>p.id==='a').initialWealthCents,scenario.settings.mainCash*100+scenario.settings.mainLots*1000*Math.round(scenario.initialMark.close*100));
    assert.ok(s.players.filter(p=>p.id!=='a').every(p=>p.cashCents===rules.initialCents));
    s=act(s,'host','start');
    for(let i=0;i<roundCount;i++){
      const card=scenario.rounds[i].cards[mask&(1<<i)?'bad':'good'];
      const preview=publicStateV2(s,market);assert.equal(preview.card,null);assert.equal(preview.reveal,undefined);
      const prevChosen=i?Object.values(scenario.rounds[i-1].cards).find(c=>c.id===s.rounds[i-1].selectedCardId):null;
      assert.equal(preview.price,prevChosen?prevChosen.execution.close:scenario.initialMark.close);
      s=act(s,'a','choice',{cardId:card.id});
      const open=publicStateV2(s,market);assert.equal(open.card.headline,card.playHeadline);assert.equal(open.price,card.execution.open);assert.equal(open.card.decisionOpen,card.execution.open);assert.equal(open.card.intradayReplay,card.publishedAt.slice(11,16)>='09:00'&&card.publishedAt.slice(11,16)<'13:30');assert.ok(!('factorTag' in open.card)&&!('factors' in open.card));assert.ok(!JSON.stringify(open).includes(card.factorRead));
      if(open.reveal!==undefined)assert.fail('reveal leaked before finish');
      assert.ok(!JSON.stringify(open).includes(scenario.rounds[i].cards[card.direction==='good'?'bad':'good'].playHeadline));
      s=act(s,'a','order',{action:'sell',lots:1});s=act(s,'b','order',{action:'buy',lots:1});s=act(s,'c','order',{action:'buy',lots:1});
      s=act(s,'host','lock');assert.equal(publicStateV2(s,market).history.length,i);
      s=act(s,'host','settle');
      assert.equal(s.rounds[i].result.open,bars.get(card.execution.date).open);assert.equal(s.rounds[i].result.close,bars.get(card.execution.date).close);
      assert.ok(s.players.every(p=>p.cashCents>=0&&p.lots>=0));
      const settled=publicStateV2(s,market);assert.ok(!('leaderboard' in settled));assert.ok(!('mainLots' in settled.rules)&&!('mainCashCents' in settled.rules));
      s=act(s,'host',i===roundCount-1?'finish':'next');
    }
    assert.equal(s.phase,'finished');assert.equal(s.players.find(p=>p.id==='a').actionsUsed,roundCount);
    for(const id of ['b','c']){const p=s.players.find(x=>x.id===id);assert.equal(p.actionsUsed,p.trades.filter(t=>t.filled>0).length);}
    const done=publicStateV2(s,market);
    const lastChosen=scenario.rounds.at(-1).cards[mask&(1<<(roundCount-1))?'bad':'good'];
    const expectedBar=ohlc.bars.find(b=>b.date>lastChosen.execution.date);
    assert.deepEqual(done.reveal.finalMark,{date:expectedBar.date,close:expectedBar.close});
    for(const p of s.players)assert.equal(done.leaderboard.find(x=>x.id===p.id).wealthCents,p.cashCents+p.lots*rules.sharesPerLot*Math.round(expectedBar.close*100));
  }
});

test('identity badge uses only the last locked guess and classroom rumor was never published',()=>{
  let s=freshState();for(const [nickname,id] of [['甲','a'],['乙','b'],['丙','c']])s=applyV2(s,market,null,'join',{nickname,id,tokenHash:`hash-${id}`});
  s=act(s,'host','draw');s=act(s,'host','start');s=act(s,'b','guess',{playerId:'a'});
  for(let i=0;i<roundCount;i++){s=act(s,'a','choice',{cardId:scenario.rounds[i].cards.good.id});if(i===roundCount-1){s=act(s,'b','guess',{playerId:'c'});s=act(s,'c','guess',{playerId:'a'});}s=act(s,'host','lock');s=act(s,'host','settle');s=act(s,'host',i===roundCount-1?'finish':'next');}
  const view=publicStateV2(s,market),board=view.leaderboard;
  assert.equal(board.find(p=>p.id==='b').guessedMain,false);
  assert.equal(board.find(p=>p.id==='c').guessedMain,true);
  assert.equal(view.reveal.mainNickname,'甲');
  for(const [i,rd] of scenario.rounds.entries()){
    for(const dir of ['good','bad']){
      if(rd.cards[dir].truthStatus==='假'){
        const rc=view.reveal.rounds[i].cards.find(c=>c.id===rd.cards[dir].id);
        assert.equal(rc.isClassroomSimulation,true);assert.equal(rc.sourceWasPublicAtSelectedReference,null);
      }
    }
  }
});

test('archival browser round flow: main anonymity, selected news only, actual fill and mark',async()=>{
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
    await host.locator('#status').getByText('2 人',{exact:false}).waitFor();
    await host.getByRole('button',{name:market.text.host.btnDraw}).click();
    await host.getByRole('button',{name:market.text.host.btnStart}).click();
    await a.locator('#choices').waitFor();assert.ok(!(await projection.locator('body').innerText()).includes('主力是「主力甲」'));
    const firstGood=scenario.rounds[0].cards.good,firstBad=scenario.rounds[0].cards.bad;
    const hostBefore=await (await fetch(`${root}/api/host`,{headers:{authorization:`Bearer ${hostToken}`}})).text();assert.ok(!hostBefore.includes('factorTag')&&!hostBefore.includes('factorRead')&&!hostBefore.includes(firstGood.factorRead));
    const ordinaryToken=await b.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    for(const route of ['/api/state','/api/me']){const response=await fetch(`${root}${route}`,{headers:route==='/api/me'?{authorization:`Bearer ${ordinaryToken}`}:{}});const body=await response.text();assert.ok(!body.includes('mainLots')&&!body.includes('mainCashCents'),route);assert.ok(!body.includes('leaderboard'),route);}
    assert.ok(!(await projection.locator('body').innerText()).includes(`${rules.mainLots} 張`));
    const yearPrefix=firstGood.publishedAt.slice(0,5);
    assert.ok(!(await b.locator('body').innerText()).includes(yearPrefix));
    const goodBtnText=formatText(market.text.player.choiceGood,{層級:firstGood.levelLabel});
    await a.getByRole('button',{name:goodBtnText}).click();await b.locator('#headline').getByText(firstGood.playHeadline).waitFor();
    assert.equal(await projection.locator('#factors').isVisible(),false);
    for(const route of ['/api/state','/api/host','/api/me']){const auth=route==='/api/host'?hostToken:route==='/api/me'?await a.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player')):null;const response=await fetch(`${root}${route}`,{headers:auth?{authorization:`Bearer ${auth}`}:{}});const body=await response.text();assert.ok(!body.includes('factorTag')&&!body.includes('factorRead')&&!body.includes(firstGood.factorRead),route);}
    assert.ok(!(await projection.locator('body').innerText()).includes(firstBad.playHeadline));
    assert.ok(!(await projection.locator('body').innerText()).includes(yearPrefix));
    await b.locator('#action').selectOption('buy');await b.locator('#order-form button').click();await host.locator('#host-count').getByText('已下單 1 / 2').waitFor();
    await host.getByRole('button',{name:market.text.host.btnLock}).click();
    assert.ok((await projection.locator('body').innerText()).includes(String(firstGood.execution.open)));
    assert.ok(!(await projection.locator('body').innerText()).includes(String(firstGood.execution.close)));
    await host.getByRole('button',{name:market.text.host.btnSettle}).click();
    const firstTiming=firstGood.execution.date===firstGood.publishedAt.slice(0,10)?'當日':'下一交易日';
    await projection.locator('#result').getByText(formatText(market.text.common.settledResult,{交易日:firstTiming,開盤價:firstGood.execution.open,收盤價:firstGood.execution.close}),{exact:false}).waitFor();
    assert.equal(await projection.locator('#rank-list li').count(),0);
    assert.ok(!(await projection.locator('body').innerText()).includes(firstBad.playHeadline));
    await b.locator('#account').getByText('持股 1,000 股（1 張）',{exact:false}).waitFor();
    assert.equal(await projection.locator('#leaderboard').isVisible(),false);
    const mainToken=await a.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    const post=async(route,who,action,extra={})=>{const current=await (await fetch(`${root}/api/state`)).json();const response=await fetch(`${root}/api/${route}`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${who}`},body:JSON.stringify({expectedRevision:current.revision,round:current.round,phase:current.phase,...(action?{action}:{}),...extra})});assert.equal(response.status,200,await response.text());};
    const pickDir=idx=>{const r=scenario.rounds[idx];const intradayBad=r.cards.bad.publishedAt.slice(11,16)>='09:00'&&r.cards.bad.publishedAt.slice(11,16)<'13:30';return (intradayBad||r.cards.bad.truthStatus==='假')?'bad':'good';};
    const picks=[firstGood];
    let intradayChecked=false;
    for(let round=2;round<=roundCount;round++){
      await post('host/action',hostToken,'next');
      const dirKey=pickDir(round-1),card=scenario.rounds[round-1].cards[dirKey];
      picks.push(card);
      await post('main/choice',mainToken,null,{cardId:card.id});
      const isIntraday=card.publishedAt.slice(11,16)>='09:00'&&card.publishedAt.slice(11,16)<'13:30';
      if(isIntraday&&!intradayChecked){
        await projection.locator('#price').getByText(market.text.common.intradayWarning,{exact:false}).waitFor();
        await b.locator('#price').getByText(market.text.common.intradayWarning,{exact:false}).waitFor();
        assert.ok(await projection.locator('#price').evaluate(e=>e.classList.contains('timing-warning')));
        intradayChecked=true;
      }
      await post('host/action',hostToken,'lock');
      await post('host/action',hostToken,'settle');
    }
    await post('host/action',hostToken,'finish');
    await projection.locator('#reveal').waitFor();
    assert.equal(await projection.locator('#reveal-cards .factor-badge').count(),roundCount*2);
    assert.equal(await projection.locator('#chart circle[data-selected="true"]').count(),roundCount);
    assert.equal(await projection.locator('#chart circle[data-selected="false"]').count(),roundCount);
    assert.equal(await projection.locator('#chart .selected-dates li').count(),roundCount);
    assert.equal(await projection.locator('#reveal-cards .chosen-label').count(),roundCount);assert.equal(await projection.locator('#reveal-cards .alt-label').count(),roundCount);
    const pairs=projection.locator('#reveal-cards .round-pair');assert.equal(await pairs.count(),roundCount);
    for(let i=0;i<roundCount;i++){
      const first=pairs.nth(i).locator('.card').first();assert.ok(await first.evaluate(e=>e.classList.contains('chosen-card')));assert.ok((await first.innerText()).includes(market.text.reveal.chosenBadge));assert.ok((await first.innerText()).includes(picks[i].playHeadline),`round ${i+1} chosen card`);
      const alt=pairs.nth(i).locator('.card').nth(1);assert.ok(await alt.evaluate(e=>e.classList.contains('alt-card')));assert.ok(!(await alt.innerText()).includes(picks[i].playHeadline));
    }
    const steps=projection.locator('.main-path-steps .main-step');assert.equal(await steps.count(),roundCount);
    for(let i=0;i<roundCount;i++){assert.equal(await steps.nth(i).locator('.main-step-dot').innerText(),picks[i].direction==='bad'?market.text.reveal.mainPathBad:market.text.reveal.mainPathGood);assert.ok((await steps.nth(i).innerText()).includes(picks[i].playHeadline));}
    const points=(await projection.locator('#chart polyline.main-path').getAttribute('points')).trim().split(/\s+/);assert.equal(points.length,roundCount);
    assert.equal(await projection.locator('#chart circle.main-point').count(),roundCount);
    const finalDay=picks.at(-1).execution.date;const nextDay=ohlc.bars.find(b=>b.date>finalDay).date;
    const visibleAlts=scenario.rounds.filter((rd,i)=>Object.values(rd.cards).some(c=>c.id!==picks[i].id&&c.execution.date<=nextDay)).length;
    assert.equal(await projection.locator('#chart circle.alt-point').count(),visibleAlts);assert.equal(await projection.locator('#chart line.alt-path').count(),visibleAlts);
    const xs=points.map(p=>Number(p.split(',')[0]));const dates=picks.map(c=>c.execution.date);for(let i=1;i<roundCount;i++)assert.equal(Math.sign(xs[i]-xs[i-1]),Math.sign(dates[i].localeCompare(dates[i-1])),`path x order round ${i+1}`);
    assert.ok((await projection.locator('#reveal-cards').innerText()).includes(firstGood.factorRead));
    assert.ok((await projection.locator('#reveal-title').innerText()).includes('主力甲'));
    assert.ok((await projection.locator('#reveal-title').innerText()).includes(`第${chineseRoundCount(roundCount)}輪`));
    assert.ok((await projection.locator('#ranking-note').innerText()).includes(`第${chineseRoundCount(roundCount)}輪`));
    assert.ok((await projection.locator('.factor-bridge').innerText()).includes(`${chineseRoundCount(roundCount)}輪`));
    assert.equal(await projection.locator('#chart svg .volume').count(),ohlc.bars.filter(b=>b.date>=scenario.initialMark.date&&b.date<=nextDay).length);
    assert.equal(await projection.locator('#chart details').getAttribute('open'),null);
    assert.equal(await projection.locator('#chart details div').count(),ohlc.bars.filter(b=>b.date<=nextDay).length);
    assert.deepEqual(errors,[]);
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
