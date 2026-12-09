import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {chromium} from 'playwright';
import {createV2Server,BASE} from './server.mjs';

test('phone, host and projection reveal only the selected card, then a reset phone can rejoin',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-ui-'));
  const bars=Array.from({length:25},(_,i)=>{const date=new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10);return {date,open:40+i,high:42+i,low:39+i,close:41+i,volumeShares:1000000+i*10000};});
  const rounds=Array.from({length:5},(_,i)=>({cards:Object.fromEntries(['good','bad'].map((direction,j)=>{const b=bars[1+i*4+j],e=bars[2+i*4+j];return [direction,{id:`${direction}-${i}`,direction,levelLabel:direction==='good'?'樂觀':'擔憂',publishedAt:`${b.date}T17:00:00+08:00`,playHeadline:direction==='good'?'選中剪報':'未選秘密',playBody:direction==='good'?'已知產業消息':'有人傳聞，尚未核實',category:'產業',verificationResult:'測試資料',sourceUrl:'https://example.org/',sourceType:'media',reference:{date:b.date,close:b.close},execution:{date:e.date,open:e.open,close:e.close}}];}))}));
  const scenarioFile=path.join(dir,'scenario.json'),ohlcFile=path.join(dir,'ohlc.json');fs.writeFileSync(scenarioFile,JSON.stringify({schema:'stock-game-branches/2',name:'合成公司',ticker:'9999',pricePolicy:'test',corporateActionPolicy:'none',costPolicy:'zero',initialMark:{date:bars[0].date,close:bars[0].close},finalMark:{date:bars[24].date,close:bars[24].close},rounds}));fs.writeFileSync(ohlcFile,JSON.stringify({ticker:'9999',bars}));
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
