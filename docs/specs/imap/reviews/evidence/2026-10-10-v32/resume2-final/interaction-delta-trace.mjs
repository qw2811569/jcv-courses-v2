import {webkit} from 'playwright';
import {setAuditClock,centerClick} from '../../../scripts/imap/e2e/checks.mjs';
import {writeFile} from 'node:fs/promises';
import {abortControl,resourceAdmission} from '../../../scripts/imap/e2e/workers.mjs';
import {readFile} from 'node:fs/promises';import {loadavg,availableParallelism} from 'node:os';
await resourceAdmission(abortControl(),async()=>({availableBytes:Number((await readFile('/proc/meminfo','utf8')).match(/^MemAvailable:\s+(\d+) kB$/m)[1])*1024,load:loadavg()[0],cpuCount:availableParallelism()}),1);
const browser=await webkit.launch({headless:true}),records=[];
try{for(let i=0;i<12;i++){
 const context=await browser.newContext({viewport:{width:390,height:700}}),page=await context.newPage();page.setDefaultTimeout(3000);await setAuditClock(page,new Date('2026-10-10T04:00:00Z'));
 await page.setContent('<button id="control" style="position:relative;width:140px;height:40px;margin-top:100px">操作</button><script>window.clicks=0;control.onclick=()=>clicks++;</script>');
 await page.evaluate(()=>{window.moves=0;window.samples=[];const original=Element.prototype.getBoundingClientRect;Element.prototype.getBoundingClientRect=function(){const r=original.call(this);if(this.id==='control')samples.push({x:r.x,moves,nativeNow:__pwClock.builtins.performance.now()});return r;};let x=0;const raf=__pwClock.builtins.requestAnimationFrame;const move=()=>{moves++;x=(x+8)%160;control.style.left=x+'px';raf(move);};raf(move);});
 let error=null;try{await centerClick(page,page.locator('#control'));}catch(e){error=e.message;}
 records.push({iteration:i,error,...await page.evaluate(()=>({clicks,moves,samples}))});await context.close();
}}finally{await browser.close();}
await writeFile('.tmp/imap-v32-review/interaction-delta/native-raf-trace.json',JSON.stringify({records},null,2)+'\n');console.log(JSON.stringify(records.map(x=>({iteration:x.iteration,error:x.error,clicks:x.clicks,samples:x.samples}))));
