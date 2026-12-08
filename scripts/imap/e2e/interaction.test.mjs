import test,{before,after,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {readFile,statfs} from 'node:fs/promises';
import {loadavg,availableParallelism} from 'node:os';
import {abortControl,resourceAdmission} from './workers.mjs';
import {settle,setAuditClock,centerClick} from './checks.mjs';
import {nearPointClick} from './near-point.mjs';
import {replayMutation} from './replay-mutation.mjs';
let browser,context,page;
before(async()=>{
 const disk=await statfs('/');if(disk.bavail*disk.bsize<20*1024**3)throw Error('Disk below 20 GiB');
 await resourceAdmission(abortControl(),async()=>({availableBytes:Number((await readFile('/proc/meminfo','utf8')).match(/^MemAvailable:\s+(\d+) kB$/m)[1])*1024,load:loadavg()[0],cpuCount:availableParallelism()}),1);
 browser=await webkit.launch({headless:true});
});
after(async()=>{await browser?.close();});
beforeEach(async()=>{context=await browser.newContext({viewport:{width:390,height:700}});page=await context.newPage();page.setDefaultTimeout(3000);await setAuditClock(page,new Date('2026-10-10T04:00:00Z'));});
afterEach(async()=>{await context?.close();});
const html='<button id="control" style="position:relative;width:140px;height:40px;margin-top:100px">操作</button><output id="out">0</output><script>window.clicks=0;window.trusted=false;control.onclick=e=>{clicks++;trusted=e.isTrusted;out.textContent=clicks;};</script>';
test('frame synchronization uses original RAF while the audit Date stays fixed',async()=>{
 await page.setContent(html);await page.evaluate(()=>{window.requestAnimationFrame=()=>{throw Error('fake RAF must not synchronize rendering');};});
 const clock=await settle(page,{paint:true});assert.deepEqual(clock,{frameSource:'PLAYWRIGHT_CLOCK_ORIGINALS',nativeCallbacks:7});
 assert.equal(await page.evaluate(()=>new Date().toISOString()),'2026-10-10T04:00:00.000Z');
});
test('registered audit clock rejects missing native builtins instead of using fake RAF',async()=>{
 await page.setContent(html);await page.evaluate(()=>delete globalThis.__pwClock);
 await assert.rejects(settle(page),/NATIVE_FRAME_CLOCK_UNAVAILABLE/);
});
test('visible center receives exactly one trusted native input',async()=>{
 await page.setContent(html);await centerClick(page,page.locator('#control'));
 assert.equal(await page.locator('#out').innerText(),'1');assert.equal(await page.evaluate(()=>trusted),true);
});
test('disabled and covered controls receive no native input',async()=>{
 await page.setContent(html);await page.locator('#control').evaluate(n=>n.disabled=true);
 await assert.rejects(centerClick(page,page.locator('#control')),/enabled unobstructed visible hit target/);assert.equal(await page.evaluate(()=>clicks),0);
 await page.locator('#control').evaluate(n=>{n.disabled=false;const r=n.getBoundingClientRect(),cover=document.createElement('div');cover.style.cssText=`position:fixed;z-index:99;left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;background:black`;document.body.append(cover);});
 await assert.rejects(centerClick(page,page.locator('#control')),/enabled unobstructed visible hit target/);assert.equal(await page.evaluate(()=>clicks),0);
});
test('control moving on original timer tasks fails stability rather than forcing a click',async()=>{
 await page.setContent(html);await page.evaluate(()=>{let x=0;const timer=__pwClock.builtins.setTimeout;const move=()=>{x+=0.125;control.style.left=x+'px';timer(move,1);};timer(move,1);});
 await assert.rejects(centerClick(page,page.locator('#control')),/stable enabled unobstructed visible hit target/);assert.equal(await page.evaluate(()=>clicks),0);
});
test('unemulated noscript capture uses native RAF without inventing audit-clock proof',async()=>{
 await context.close();context=await browser.newContext({javaScriptEnabled:false});page=await context.newPage();await page.setContent('<p>靜態文字表</p>');
 assert.deepEqual(await settle(page,{paint:true}),{frameSource:'NATIVE_UNEMULATED',nativeCallbacks:7});
});
test('3s center deadline rejects a stalled scroll and prevents a later input',async()=>{
 let release,inputs=0;const gate=new Promise(r=>release=r),node={evaluate:()=>gate};const fakePage={evaluate:async()=>{inputs++;throw Error('must not advance after timeout');}};
 await assert.rejects(centerClick(fakePage,node),/centerClick scroll .*TOOL_DEADLINE_EXCEEDED: centerClick/);release();await new Promise(r=>setTimeout(r,10));assert.equal(inputs,0);
});

const nearHTML=actual=>`<section id="B1"><svg width="300" height="200"><circle id="point" data-point-names='["甲","乙"]' cx="140" cy="90" r="25" fill="blue"/></svg><output id="B1-readout">${actual}</output></section>`;
const expectedNear=['甲（總分 80 分，估值空間 10%）','乙（總分 81 分，估值空間 11%）'],correctNear=expectedNear.join('；');
test('near-point rejects a trusted click whose handler leaves a correct stale readout',async()=>{
 await page.setContent(nearHTML(correctNear));const r=await nearPointClick(page,page.locator('#point'),expectedNear);assert.equal(r.trusted,true);assert.equal(r.written,false);assert.equal(r.pass,false);assert.equal(await page.evaluate(()=>typeof __imapNearInput),'undefined');
});
test('near-point rejects correct names with incorrect separate valuations',async()=>{
 await page.setContent(nearHTML(correctNear));await page.locator('#point').evaluate(n=>n.onclick=()=>document.getElementById('B1-readout').textContent='甲（總分 80 分，估值空間 99%）；乙（總分 81 分，估值空間 11%）');
 const r=await nearPointClick(page,page.locator('#point'),expectedNear);assert.equal(r.trusted,true);assert.equal(r.written,true);assert.equal(r.pass,false);
});
test('near-point accepts a same-value full readout written by this trusted input',async()=>{
 await page.setContent(nearHTML(correctNear));await page.locator('#point').evaluate((n,text)=>n.onclick=()=>document.getElementById('B1-readout').textContent=text,correctNear);
 const r=await nearPointClick(page,page.locator('#point'),expectedNear);assert.equal(r.trusted,true);assert.equal(r.written,true);assert.equal(r.pass,true);assert.equal(await page.evaluate(()=>typeof __imapNearInput),'undefined');
});

test('default layout synchronization uses original timer tasks, not replaced main-world APIs',async()=>{
 await page.setContent(html);await page.evaluate(()=>{window.requestAnimationFrame=()=>{throw Error('fake RAF');};window.setTimeout=()=>{throw Error('fake timer');};});
 assert.deepEqual(await settle(page),{frameSource:'PLAYWRIGHT_CLOCK_ORIGINAL_TASKS',nativeCallbacks:7});assert.equal(await page.evaluate(()=>new Date().toISOString()),'2026-10-10T04:00:00.000Z');
});
test('failed replay native input leaves no observer registered on the chart',async()=>{
 await page.setContent(html);const click=page.mouse.click;page.mouse.click=async()=>{throw Error('input interrupted');};
 try{await assert.rejects(replayMutation(page.locator('#out'),()=>centerClick(page,page.locator('#control'))),/input interrupted/);}finally{page.mouse.click=click;}
 assert.equal(await page.locator('#out').evaluate(n=>window.__imapReplayBefore.has(n)),false);
});
