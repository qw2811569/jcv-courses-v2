import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createV2Server,BASE} from './server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const baseScenario=JSON.parse(fs.readFileSync(path.join(here,'scenario-v2.json'),'utf8'));

function makeScenario({roundsCount=5,settings=baseScenario.settings,text=baseScenario.text,mutate}={}){
  const bars=Array.from({length:roundsCount*4+5},(_,i)=>{const date=new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10);return {date,open:40+i,high:42+i,low:39+i,close:41+i,volumeShares:1000000+i*10000};});
  const rounds=Array.from({length:roundsCount},(_,i)=>({cards:Object.fromEntries(['good','bad'].map((direction,j)=>{const b=bars[1+i*4+j],e=bars[2+i*4+j];return [direction,{id:`${direction}-${i}`,direction,levelLabel:direction==='good'?'樂觀':'擔憂',publishedAt:`${b.date}T17:00:00+08:00`,playHeadline:direction==='good'?`選中剪報第${i+1}輪`:`未選秘密第${i+1}輪`,playBody:direction==='good'?'已知產業消息':'有人傳聞，尚未核實',category:'產業',truthStatus:'真',factorTag:'非四因子',factorRead:'價格判讀測試',verificationResult:'測試資料',sourceUrl:'https://example.org/',sourceType:'media',reference:{date:b.date,close:b.close},execution:{date:e.date,open:e.open,close:e.close}}];}))}));
  const sc={schema:'stock-game-branches/2',name:'合成公司',ticker:'9999',pricePolicy:'test',corporateActionPolicy:'none',costPolicy:'zero',settings:structuredClone(settings),text:structuredClone(text),initialMark:{date:bars[0].date,close:bars[0].close},finalMark:{date:bars.at(-1).date,close:bars.at(-1).close},rounds};
  if(mutate)mutate(sc,bars);
  return {sc,bars};
}

test('phone, host and projection reveal only the selected card, then a reset phone can rejoin',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-ui-'));
  const {sc,bars}=makeScenario({roundsCount:5});
  const scenarioFile=path.join(dir,'scenario.json'),ohlcFile=path.join(dir,'ohlc.json');fs.writeFileSync(scenarioFile,JSON.stringify(sc));fs.writeFileSync(ohlcFile,JSON.stringify({ticker:'9999',bars}));
  const server=createV2Server({scenarioFile,ohlcFile,stateFile:path.join(dir,'state.json'),hostToken:'v2-ui-host-token-longer-than-24',random:()=>0});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const root=`http://127.0.0.1:${server.address().port}${BASE}`;
    const phone=await browser.newContext({viewport:{width:375,height:812}});
    const main=await phone.newPage(),other=await browser.newPage({viewport:{width:375,height:812}}),host=await browser.newPage(),projection=await browser.newPage();
    const errors=[];for(const p of [main,other,host,projection])p.on('pageerror',e=>errors.push(e.message));
    await host.goto(`${root}/host.html#token=v2-ui-host-token-longer-than-24`);await projection.goto(`${root}/projection.html`);
    await projection.locator('#join-qr').waitFor();assert.ok(await projection.locator('#join-qr').evaluate(img=>img.complete&&img.naturalWidth>0));
    assert.equal(await projection.locator('#join-link').getAttribute('href'),'player.html');
    const qr=await fetch(`${root}/join-qr.svg`);assert.equal(qr.status,200);assert.ok(!(await qr.text()).includes('v2-ui-host-token'));
    for(const [page,name] of [[main,'甲'],[other,'乙']]){await page.goto(`${root}/player.html`);await page.locator('#nickname').fill(name);await page.locator('#join-form button').click();await page.locator('#game').waitFor();}
    assert.deepEqual(await other.evaluate(()=>[0,40,49,50,1000,2665,10000].map(position)),['0 股','40 股（未滿 0.1 張）','49 股（未滿 0.1 張）','50 股（約 0.1 張）','1,000 股（1 張）','2,665 股（約 2.7 張）','10,000 股（10 張）']);
    await host.getByRole('button',{name:'重新開局'}).waitFor();
    host.once('dialog',dialog=>dialog.accept('重新開局'));
    await host.getByRole('button',{name:'重新開局'}).click();
    await host.locator('#status').getByText('0 人',{exact:false}).waitFor();
    assert.equal((await (await fetch(`${root}/api/state`)).json()).playerCount,0);
    for(const [page,name] of [[main,'甲'],[other,'乙']]){await page.locator('#join').waitFor({state:'visible'});await page.locator('#nickname').fill(name);await page.locator('#join-form button').click();await page.locator('#game').waitFor();}
    const oldTab=await phone.newPage();oldTab.on('pageerror',e=>errors.push(e.message));
    await oldTab.addInitScript(()=>{window.setInterval=fn=>{window.resumePolling=fn;return 1;};});
    await oldTab.goto(`${root}/player.html`);await oldTab.locator('#game').waitFor();
    await host.locator('#status').getByText('2 人',{exact:false}).waitFor();await host.getByRole('button',{name:'抽主力'}).click();await host.getByRole('button',{name:'開始'}).click();
    await host.getByRole('button',{name:'重新開局'}).waitFor();
    await main.locator('#choices').waitFor();assert.ok(!(await other.locator('body').innerText()).includes('未選秘密'));
    await main.getByRole('button',{name:'好消息｜樂觀'}).click();await other.locator('#headline').getByText('選中剪報').waitFor();
    assert.ok(!(await projection.locator('body').innerText()).includes('未選秘密'));assert.ok(!(await projection.locator('body').innerText()).includes('2020-'));
    await other.locator('#action').selectOption('buy');await other.locator('#order-form button').click();await host.locator('#host-count').getByText('已下單 1 / 2').waitFor();await host.getByRole('button',{name:'鎖定全部訂單'}).click();await host.getByRole('button',{name:'按開盤價結算'}).click();
    await projection.locator('#result').waitFor({state:'visible'});assert.equal(await projection.locator('#rank-list li').count(),0);assert.equal(await projection.locator('#leaderboard').isVisible(),false);assert.ok(!(await projection.locator('body').innerText()).includes('未選秘密'));
    const mainToken=await main.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    const post=async(route,token,extra={})=>{const s=await (await fetch(`${root}/api/state`)).json();const response=await fetch(`${root}/api/${route}`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({round:s.round,phase:s.phase,...extra})});assert.equal(response.status,200,await response.text());};
    for(let round=2;round<=5;round++){
      await post('host/action','v2-ui-host-token-longer-than-24',{action:'next'});
      await post('main/choice',mainToken,{cardId:`good-${round-1}`});
      if(round===4){
        await host.locator('#status').getByText('下單中',{exact:false}).waitFor();
        const failSettle=route=>{const body=route.request().postDataJSON();return body?.action==='settle'?route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'測試用結算失敗'})}):route.continue();};
        await host.route('**/api/host/action',failSettle);
        await host.getByRole('button',{name:'鎖單並結算'}).click();
        await host.locator('#host-count').getByText('鎖單並結算沒完成：測試用結算失敗',{exact:false}).waitFor();
        await host.locator('#status').getByText('已鎖單',{exact:false}).waitFor();
        await host.unroute('**/api/host/action',failSettle);
        await host.getByRole('button',{name:'按開盤價結算'}).click();
        await host.locator('#status').getByText('本輪已結算',{exact:false}).waitFor();
        assert.ok(!(await host.locator('#host-count').innerText()).includes('沒完成'));
        continue;
      }
      if(round===5){
        await projection.locator('#order-clock').waitFor({state:'visible'});await projection.locator('#order-count').getByText('已下單 0 / 2 人').waitFor();
        await projection.locator('#order-seconds').getByText('還有',{exact:false}).waitFor();
        const orderRevision=(await (await fetch(`${root}/api/state`)).json()).revision;await other.waitForFunction(r=>state?.revision===r,orderRevision);await other.locator('#order-form button').waitFor({state:'visible'});
        await other.locator('#action').selectOption('buy');await other.locator('#order-form button').click();
        await projection.locator('#order-count').getByText('已下單 1 / 2 人').waitFor();
        await projection.evaluate(()=>{orderStartedAt=Date.now()-(ORDER_SECONDS+1)*1000;tickOrderClock();});
        await projection.locator('#order-seconds').getByText('時間到，等老師鎖單').waitFor();
        await projection.waitForTimeout(1500);
        assert.equal((await (await fetch(`${root}/api/state`)).json()).phase,'order','countdown must not lock orders');
        await projection.locator('#order-seconds').getByText('時間到，等老師鎖單').waitFor();
        await host.locator('#status').getByText('下單中',{exact:false}).waitFor();
        await host.getByRole('button',{name:'鎖單並結算'}).click();
        await host.locator('#status').getByText('本輪已結算',{exact:false}).waitFor();
        await projection.locator('#order-clock').waitFor({state:'hidden'});await projection.locator('#result').waitFor({state:'visible'});
        for(const page of [projection,other,main])for(const text of ['主力選了這張','主力這一局走過的路','如果選這張'])assert.ok(!(await page.locator('body').innerText()).includes(text),`${text} leaked before finish`);
        continue;
      }
      await post('host/action','v2-ui-host-token-longer-than-24',{action:'lock'});
      await post('host/action','v2-ui-host-token-longer-than-24',{action:'settle'});
    }
    await post('host/action','v2-ui-host-token-longer-than-24',{action:'finish'});
    await host.locator('#status').getByText('已揭曉',{exact:false}).waitFor();
    await projection.locator('#rank-list li').first().waitFor();assert.equal(await projection.locator('#rank-list li').count(),2);
    await host.getByRole('button',{name:'重新開局'}).waitFor();
    host.once('dialog',dialog=>dialog.accept('重新開局'));
    await host.getByRole('button',{name:'重新開局'}).click();
    await main.locator('#join').waitFor({state:'visible'});
    assert.equal(await main.locator('#game').isVisible(),false);
    await projection.locator('#status').getByText('0 人',{exact:false}).waitFor();
    for(const page of [projection,host])assert.deepEqual(await page.evaluate(()=>[document.getElementById('reveal-cards').childElementCount,document.getElementById('chart').childElementCount,document.getElementById('reveal-title').textContent]),[0,0,''],'reset must clear stale reveal DOM');
    assert.equal(await main.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player')),null);
    await main.locator('#nickname').fill('甲重新加入');await main.locator('#join-form button').click();
    await main.locator('#game').waitFor({state:'visible'});
    assert.match(await main.locator('#account').innerText(),/甲重新加入/);
    const newToken=await main.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    await oldTab.evaluate(()=>window.resumePolling());
    assert.equal(await main.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player')),newToken,'old tab must not delete the newly joined player token');
    await main.reload();await main.locator('#game').waitFor({state:'visible'});
    assert.match(await main.locator('#account').innerText(),/甲重新加入/);
    assert.equal((await (await fetch(`${root}/api/state`)).json()).playerCount,1);
    assert.deepEqual(errors,[]);
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});

test('7-round custom settings, XSS-safe text, and zero pre-reveal leaks play to finish',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-ui-7r-'));
  const hostToken='v2-ui-7r-host-token-longer-than-24';
  const customSettings={playerCash:500000,mainLots:4,mainCash:250000,orderSeconds:12};
  const customText=structuredClone(baseScenario.text);
  customText.player.intro='特殊字元測試 <script>window.__xss=1</script> "雙引號" \'單引號\' {單括號 {輪數中文} 輪';
  customText.common.newsHeading='新聞 <img src=x onerror="window.__xss=2"> {單括號';
  customText.reveal.heading='揭曉 <script>window.__xss=3</script> "完成"';
  const {sc,bars}=makeScenario({
    roundsCount:7,
    settings:customSettings,
    text:customText,
    mutate(s){s.rounds[0].cards.good.playHeadline='卡片標題 <script>window.__xss=4</script> "引號" {';},
  });
  const scenarioFile=path.join(dir,'scenario.json'),ohlcFile=path.join(dir,'ohlc.json');
  fs.writeFileSync(scenarioFile,JSON.stringify(sc));fs.writeFileSync(ohlcFile,JSON.stringify({ticker:'9999',bars}));
  const server=createV2Server({scenarioFile,ohlcFile,stateFile:path.join(dir,'state.json'),hostToken,random:()=>0});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const root=`http://127.0.0.1:${server.address().port}${BASE}`;
    for(const asset of ['/player.html','/host.html','/projection.html']){
      const html=await (await fetch(root+asset)).text();
      assert.ok(!html.includes(customText.reveal.heading),`${asset} leaked text.reveal`);
      assert.ok(!html.includes('主力起始資產'),`${asset} leaked rankingNote`);
      assert.ok(!html.includes('</script><script>window.__xss'),`${asset} unescaped script tag`);
    }
    const p1=await browser.newPage(),p2=await browser.newPage(),host=await browser.newPage(),proj=await browser.newPage();
    const errors=[];for(const p of [p1,p2,host,proj])p.on('pageerror',e=>errors.push(e.message));
    await host.goto(`${root}/host.html#token=${hostToken}`);await proj.goto(`${root}/projection.html`);
    for(const [page,name] of [[p1,'玩家一'],[p2,'玩家二']]){await page.goto(`${root}/player.html`);await page.locator('#nickname').fill(name);await page.locator('#join-form button').click();await page.locator('#game').waitFor();}
    assert.ok((await p1.locator('.note').innerText()).includes('<script>window.__xss=1</script> "雙引號" \'單引號\' {單括號 七 輪'));
    assert.equal(await p1.evaluate(()=>window.__xss),undefined);
    for(const page of [p1,p2,host,proj])assert.ok(!(await page.locator('body').innerText()).includes('十輪'));
    assert.ok((await proj.locator('.note').innerText()).includes('七輪每輪都可'));
    await host.getByRole('button',{name:customText.host.btnDraw}).click();
    await p1.locator('#account').getByText('現金 250,000 元｜持股 4,000 股（4 張）',{exact:false}).waitFor();
    assert.match(await p2.locator('#account').innerText(),/現金 500,000 元｜持股 0 股/);
    await host.getByRole('button',{name:customText.host.btnStart}).click();
    await host.locator('#round').getByText('第 1 / 7 輪').waitFor();
    const p1Tok=await p1.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    const p2Tok=await p2.evaluate(()=>localStorage.getItem('jcv.game-929-real-v2.player'));
    for(const [url,hdr] of [['/api/state',{}],['/api/me',{authorization:`Bearer ${p2Tok}`}],['/api/host',{authorization:`Bearer ${hostToken}`}]]){
      const body=await (await fetch(root+url,{headers:hdr})).text();
      assert.ok(!body.includes('揭曉 <script>'),`${url} leaked reveal text`);
      assert.ok(!body.includes('mainLots')&&!body.includes('mainCashCents'),`${url} leaked main resources`);
    }
    const post=async(route,tok,extra={})=>{const s=await (await fetch(`${root}/api/state`)).json();const r=await fetch(`${root}/api/${route}`,{method:'POST',headers:{authorization:`Bearer ${tok}`,'content-type':'application/json'},body:JSON.stringify({round:s.round,phase:s.phase,...extra})});assert.equal(r.status,200,await r.text());};
    await post('main/choice',p1Tok,{cardId:'good-0'});
    await proj.locator('#order-clock').waitFor({state:'visible'});
    assert.equal(await proj.evaluate(()=>ORDER_SECONDS),12);
    await p1.locator('#headline').getByText('<script>window.__xss=4</script>',{exact:false}).waitFor();
    assert.ok((await p1.locator('#headline').innerText()).includes('<script>window.__xss=4</script>'));
    assert.equal(await p1.evaluate(()=>window.__xss),undefined);
    await post('host/action',hostToken,{action:'lock'});
    await post('host/action',hostToken,{action:'settle'});
    for(let r=2;r<=7;r++){
      await post('host/action',hostToken,{action:'next'});
      await post('main/choice',p1Tok,{cardId:`good-${r-1}`});
      await post('host/action',hostToken,{action:'lock'});
      await post('host/action',hostToken,{action:'settle'});
    }
    await post('host/action',hostToken,{action:'finish'});
    for(const page of [p1,p2,host,proj])await page.locator('#reveal').waitFor();
    for(const page of [p1,p2,host,proj])assert.ok(!(await page.locator('body').innerText()).includes('十輪'),'residual 十輪 found');
    const projText=await proj.locator('body').innerText();
    assert.ok(projText.includes('第七輪後下一交易日')&&projText.includes('4 張股票加 250,000 元 現金')&&projText.includes('其他人為 500,000 元 現金'));
    assert.ok(projText.includes('第七輪成交後下一交易日'));
    assert.ok(projText.includes(customText.reveal.heading));
    assert.equal(await proj.evaluate(()=>window.__xss),undefined);
    assert.deepEqual(errors,[]);
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
