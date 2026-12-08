import {webkit} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {loadavg,availableParallelism} from 'node:os';
import {loadFixture} from '../../scripts/imap/e2e/fixtures.mjs';
import {startServer} from '../../scripts/imap/e2e/server.mjs';
import {checkPage} from '../../scripts/imap/e2e/checks.mjs';
import {auditClock} from '../../scripts/imap/e2e/security.mjs';
import {resourceAdmission,abortControl} from '../../scripts/imap/e2e/workers.mjs';
const output='.tmp/imap-v32-resume2-native-raf-debug';await mkdir(output,{recursive:true});
const events=[];const sample=async()=>({availableBytes:Number((await readFile('/proc/meminfo','utf8')).match(/^MemAvailable:\s+(\d+) kB$/m)[1])*1024,load:loadavg()[0],cpuCount:availableParallelism()});
const control=abortControl();await resourceAdmission(control,sample,1);const fixture=await loadFixture('all-negative'),server=await startServer(fixture);let browser;
try{
 browser=await webkit.launch({headless:true});
 for(let iteration=1;iteration<=3;iteration++){
  await resourceAdmission(control,sample,1);const context=await browser.newContext({viewport:{width:1920,height:900},reducedMotion:'no-preference'}),page=await context.newPage();page.setDefaultTimeout(3000);page.setDefaultNavigationTimeout(15000);await page.clock.setFixedTime(auditClock({}));
  const proto=Object.getPrototypeOf(page.locator('html')),original=proto.scrollIntoViewIfNeeded;
  proto.scrollIntoViewIfNeeded=async function(...args){
   const id=await this.getAttribute('id');if(id!=='B1-chart')return original.apply(this,args);
   await this.evaluate(n=>{
    const native=globalThis.__pwClock?.builtins;if(!native?.requestAnimationFrame||!native?.performance?.now||!native?.setInterval)throw Error('NATIVE_CLOCK_BUILTINS_UNAVAILABLE');const trace={clockKind:'NATIVE_BUILTINS',frames:[],timers:[],start:native.performance.now(),before:{tag:n.tagName,id:n.id,visibility:document.visibilityState,focus:document.hasFocus(),fontStatus:document.fonts.status,computed:{width:getComputedStyle(n).width,height:getComputedStyle(n).height,animation:getComputedStyle(n).animationName}}};window.__imapTrace=trace;
    const snap=()=>{const r=n.getBoundingClientRect(),c=n.closest('.chart-card')?.getBoundingClientRect();return {time:native.performance.now()-trace.start,x:r.x,y:r.y,w:r.width,h:r.height,docY:r.y+scrollY,scrollY,card:c?{x:c.x,y:c.y,w:c.width,h:c.height}:null,focus:document.hasFocus(),visibility:document.visibilityState};};
    const raf=()=>{if(trace.frames.length<300&&native.performance.now()-trace.start<4500){trace.frames.push(snap());native.requestAnimationFrame(raf);}};native.requestAnimationFrame(raf);
    const timer=native.setInterval(()=>{trace.timers.push(snap());if(trace.timers.length>=100)native.clearInterval(timer);},50);native.setTimeout(()=>native.clearInterval(timer),4500);
   });
   let error=null;try{return await original.apply(this,args);}catch(e){error=e.message;throw e;}finally{
    const trace=await page.evaluate(()=>window.__imapTrace);events.push({iteration,id,error,resources:await sample(),clockUTC:new Date().toISOString()+'('+new Intl.DateTimeFormat('en',{weekday:'short',timeZone:'UTC'}).format(new Date())+')',trace});await writeFile(output+'/events.json',JSON.stringify(events,null,2)+'\n');console.log(JSON.stringify({iteration,id,error,frameCount:trace.frames.length,timerCount:trace.timers.length,frames:trace.frames.slice(-8),timers:trace.timers.slice(-8)}));
   }
  };
  try{await page.goto(server.url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('status').textContent.includes('尚未讀回'));const checks=[];await checkPage(page,fixture,(id,pass,evidence)=>checks.push({id,pass,evidence}),{width:1920,reducedMotion:false});await writeFile(output+'/checks-'+iteration+'.json',JSON.stringify(checks,null,2)+'\n');await page.screenshot({path:output+'/page-'+iteration+'.png',timeout:20000});console.log('DEBUG_CHECKS '+iteration+' '+JSON.stringify(checks.filter(x=>!x.pass)));}
  finally{proto.scrollIntoViewIfNeeded=original;await context.close();}
 }
}finally{await browser?.close();await server.close();}
