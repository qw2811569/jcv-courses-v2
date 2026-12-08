import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {chromium} from 'playwright';
import {createStockGameServer} from '../server.mjs';

test('375px learner, teacher tablet and projection complete quoted five rounds with one correction',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-live-ui-'));
  const server=createStockGameServer({stateFile:path.join(dir,'state.json'),hostToken:'test-host-token-more-than-twenty-four'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true});
  try{
    const root=`http://127.0.0.1:${server.address().port}/invest-class/game-929/live`;
    const learner=await browser.newPage({viewport:{width:375,height:812}});
    const teacher=await browser.newPage({viewport:{width:820,height:1100}});
    const projection=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];for(const page of [learner,teacher,projection])page.on('pageerror',error=>errors.push(error.message));
    await learner.goto(`${root}/player.html`);await teacher.goto(`${root}/host.html#token=test-host-token-more-than-twenty-four`);await projection.goto(`${root}/projection.html`);
    await teacher.getByText('通路回報試用人數增加').waitFor();
    assert.ok((await teacher.locator('#good-choice').innerText()).includes('建議 1,040 元｜需手動輸入'));
    assert.equal(await teacher.locator('#trade-price').inputValue(),'');
    assert.equal(new URL(teacher.url()).hash,'');
    await learner.locator('#nickname').fill('試玩甲');await learner.getByRole('button',{name:'領取 100 萬元模擬資金'}).click();
    await learner.getByText('試玩甲 的交易單').waitFor();
    await teacher.locator('#good-choice').click();
    assert.equal(await teacher.locator('#trade-price').inputValue(),'');
    await teacher.locator('#trade-price').fill('10000');
    teacher.once('dialog',dialog=>dialog.dismiss());await teacher.locator('#publish').click();
    assert.equal(await teacher.locator('#phase-label').innerText(),'等候老師選第一則消息');
    teacher.on('dialog',dialog=>dialog.accept());
    await teacher.locator('#trade-price').fill('1200');await teacher.locator('#publish').click();
    await learner.locator('#news').getByText('通路回報試用人數增加').waitFor();
    await learner.locator('#price').getByText('1,200').waitFor();
    assert.ok(!(await projection.locator('body').innerText()).includes('退貨率'));
    await learner.locator('[data-action=buyQuarter]').click();await learner.locator('[data-action=buyQuarter].selected').waitFor();
    await teacher.locator('#settle').click();
    await learner.locator('#shares').getByText('208 股').waitFor();
    assert.ok((await learner.locator('#wealth').innerText()).includes('1,000,000'));
    assert.ok((await projection.locator('body').innerText()).includes('1,200'));
    await teacher.locator('#reopen').click();
    await learner.locator('#shares').getByText('0 股').waitFor();
    assert.equal(await learner.locator('#actions-left').innerText(),'4 次');
    await teacher.locator('#reprice').fill('1000');await teacher.locator('#reprice-button').click();
    await learner.locator('#price').getByText('1,000').waitFor();
    await learner.locator('[data-action=buyQuarter]').click();
    await teacher.locator('#settle').click();
    await learner.locator('#shares').getByText('250 股').waitFor();
    await learner.reload();await learner.locator('#my-name').getByText('試玩甲').waitFor();
    for(const [round,action,price] of [[2,'sellQuarter',1100],[3,'buyQuarter',1300],[4,'sellQuarter',900],[5,'hold',950]]){
      await teacher.locator('#bad-choice').click();await teacher.locator('#trade-price').fill(String(price));await teacher.locator('#publish').click();
      await learner.locator('#round-label').getByText(`第 ${round} / 5 輪`).waitFor();
      await learner.locator('#price').getByText(new Intl.NumberFormat('zh-TW').format(price)).waitFor();
      await learner.locator(`[data-action=${action}]`).click();
      await teacher.locator('#settle').click();
      await learner.locator('#phase-label').getByText('本輪已結算').waitFor();
      if(round===4)assert.equal(await learner.locator('#actions-left').innerText(),'0 次');
      if(round===5)assert.equal(await learner.locator('#actions-left').innerText(),'0 次');
    }
    await teacher.locator('#finish').click();
    await projection.locator('#reveal-list').getByText('首批退貨率高於原先內部估計').waitFor();
    assert.equal(await projection.locator('.reveal-row').count(),5);
    assert.equal(await learner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
