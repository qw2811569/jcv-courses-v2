import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {chromium} from 'playwright';
import {createRealGameServer} from './server.mjs';

const HOST='real-mode-ui-host-token-longer-than-24';
const SHOTS=process.env.REAL_UI_SHOTS??'';

test('main phone, two 375px learners, host tablet and projection play five real stages to the reveal',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-real-ui-'));
  // 亂數第一個值 0：第一位加入的人成為主力，讓瀏覽器流程可重現。
  let calls=0;const random=n=>calls++===0?0:Math.floor(n/2);
  const server=createRealGameServer({stateFile:path.join(dir,'real-state.json'),hostToken:HOST,random});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true});
  const shot=async(page,name)=>{if(SHOTS)await page.screenshot({path:path.join(SHOTS,`${name}.png`),fullPage:true});};
  try{
    const root=`http://127.0.0.1:${server.address().port}/invest-class/game-929/real`;
    const phone=()=>browser.newPage({viewport:{width:375,height:812}});
    const main=await phone(),b=await phone(),c=await phone();
    const host=await browser.newPage({viewport:{width:820,height:1100}});
    const projection=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];for(const page of [main,b,c,host,projection])page.on('pageerror',error=>errors.push(error.message));
    host.on('dialog',dialog=>dialog.accept());
    await projection.goto(`${root}/projection.html`);
    await projection.waitForFunction(()=>{const img=document.querySelector('#join img');return img&&img.complete&&img.naturalWidth>0;});
    await shot(projection,'01-projection-lobby');
    await host.goto(`${root}/host.html#token=${HOST}`);assert.equal(new URL(host.url()).hash,'','host token is removed from the address bar');
    for(const [page,name] of [[main,'主力甲'],[b,'散戶乙'],[c,'散戶丙']]){await page.goto(`${root}/player.html`);await page.locator('#nickname').fill(name);await page.locator('#join-form button').click();await page.locator('#game-panel').waitFor();}
    await host.locator('#player-count').getByText('3').waitFor();
    await host.locator('#draw').click();await host.locator('#host-main-name').getByText('主力甲').waitFor();
    await projection.locator('#main-status').getByText('主力已抽出（身分保密）').waitFor();
    assert.ok(!(await projection.locator('body').innerText()).includes('主力甲'),'projection must not reveal who the main player is');
    await host.locator('#start').click();

    // 第 1 階段：主力私下看到消息，選擇延後、放出 2 張。
    await main.locator('#main-decide').waitFor();
    await main.locator('#main-private').getByText('新航線開跑，艙位需求升溫').waitFor();
    await b.locator('#news').getByText('主力正在決定').waitFor();
    assert.ok(!(await b.locator('body').innerText()).includes('新航線開跑'),'learners cannot see the news before the main player decides');
    await shot(main,'02-main-private');
    await main.locator('[data-disclose=delay]').click();await main.locator('[data-release="2"]').click();await main.locator('#main-submit').click();
    await b.locator('#news').getByText('這一階段，你沒有收到新消息。').waitFor();
    await b.locator('#supply').getByText('本輪可買 12 張（主力放出 2＋市場池 10）').waitFor();
    await b.locator('[data-order=buy]').click();await b.locator('#order-receipt').getByText('本輪已選：買 1 張').waitFor();
    await c.locator('[data-order=hold]').click();
    await shot(b,'03-learner-decision');
    await host.locator('#settle').click();
    await b.locator('#order-receipt').getByText('本輪買 1 張成交，價格 20.60 元。').waitFor();
    assert.equal(await b.locator('#lots').innerText(),'1 張');
    await projection.locator('#result').getByText('成交價（下一交易日開盤）20.60 元；記帳（同日收盤）21.65 元').waitFor();
    assert.ok(!(await projection.locator('body').innerText()).includes('新航線開跑'),'delayed news stays hidden through settlement');
    await shot(projection,'04-projection-settled');

    // 第 2 階段：延後的消息自動公布並標示；主力公布本階段。
    await host.locator('#next').click();
    await main.locator('#main-pending').getByText('新航線開跑，艙位需求升溫').waitFor();
    await main.locator('[data-disclose=publish]').click();await main.locator('[data-release="0"]').click();await main.locator('#main-submit').click();
    await b.locator('#news').getByText('延後公布：這則屬於第 1 階段').waitFor();
    await b.locator('#news').getByText('運能吃緊，運價走高').waitFor();
    await b.locator('#change').getByText(/距上一輪 \d+ 個交易日：21\.65 → 49\.35 元/).waitFor();
    await shot(b,'05-learner-delayed-news');
    await b.locator('[data-order=sell]').click();await host.locator('#settle').click();
    await b.locator('#order-receipt').getByText('本輪賣 1 張成交，價格 50.40 元。').waitFor();

    // 第 3 階段：主力不回應，講者代理。
    await host.locator('#next').click();await host.locator('#proxy').click();
    await b.locator('#news').getByText('全年獲利創上市以來新高').waitFor();
    await host.locator('#settle').click();
    // 第 4、5 階段。
    for(const [stage,buy] of [[4,true],[5,false]]){
      await host.locator('#next').click();await main.locator('#main-decide').waitFor();
      await main.locator('[data-disclose=publish]').click();await main.locator('[data-release="0"]').click();await main.locator('#main-submit').click();
      await b.locator('#stage-label').getByText(`第 ${stage} / 5 階段`).waitFor();await b.locator('#phase-label').getByText('可以下單').waitFor();
      if(buy){await b.locator('[data-order=buy]').click();await b.locator('#order-receipt').getByText('本輪已選：買 1 張').waitFor();}
      await host.locator('#settle').click();await b.locator('#phase-label').getByText('本輪已結算').waitFor();
    }
    assert.equal(await b.locator('#actions-left').innerText(),'1 次');
    await host.locator('#finish').click();

    await projection.locator('#reveal-title').getByText('揭曉：萬海（2615）').waitFor();
    await projection.locator('#price-chart svg').waitFor();
    assert.ok(await projection.locator('#price-chart svg rect').count()>=205,'205 daily candles are drawn');
    assert.equal(await projection.locator('#reveal-board tr').count(),2,'only the two learners are ranked');
    assert.ok(!(await projection.locator('#reveal-board').innerText()).includes('主力甲'));
    await projection.locator('#reveal-delayed').getByText('第 1 階段的消息被延到第 2 階段').waitFor();
    await projection.locator('#reveal-main').getByText('主力是「主力甲」').waitFor();
    await projection.locator('#reveal-truth').getByText('不代表消息造成漲跌',{exact:false}).waitFor();
    await b.locator('#my-trades li').first().waitFor();
    assert.equal(await b.locator('#my-trades li').count(),3);
    assert.ok((await b.locator('#my-trades').innerText()).includes('2020-09-28'),'real dates appear only after the reveal');
    await shot(projection,'06-projection-reveal');await shot(b,'07-learner-reveal');await shot(host,'08-host-reveal');
    for(const page of [main,b,c,host,projection])assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${page.url()} scrolls sideways`);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
