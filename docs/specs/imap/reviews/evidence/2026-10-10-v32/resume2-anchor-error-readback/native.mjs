import {firefox} from 'playwright';
import {loadFixture} from '../../scripts/imap/e2e/fixtures.mjs';
import {startServer} from '../../scripts/imap/e2e/server.mjs';
import {setAuditClock,checkPage} from '../../scripts/imap/e2e/checks.mjs';
import {writeFile,readFile,statfs} from 'node:fs/promises';
import {loadavg} from 'node:os';
const fs=await statfs('/');const mem=Number((await readFile('/proc/meminfo','utf8')).match(/^MemAvailable:\s+(\d+) kB$/m)[1])*1024;
if(fs.bavail*fs.bsize<20*1024**3||mem<3*1024**3||loadavg()[0]>=24)throw Error('RESOURCE_ADMISSION_NOT_MET');
const fixture=await loadFixture('heat-8'),server=await startServer(fixture),browser=await firefox.launch({headless:true});
const traces=[];const started=performance.now();let phase='initial';const record=(event,data={})=>{const r={elapsedMs:Math.round(performance.now()-started),phase,event,...data};traces.push(r);console.log(JSON.stringify(r));};
try{
 const context=await browser.newContext({viewport:{width:414,height:900}}),page=await context.newPage();page.setDefaultTimeout(3000);page.setDefaultNavigationTimeout(15000);await setAuditClock(page,new Date('2026-10-10T04:00:00Z'));
 const requests=new Map();let next=0;
 const requestData=r=>({id:requests.get(r),path:new URL(r.url()).pathname,hash:new URL(r.url()).hash});
 page.on('request',r=>{requests.set(r,++next);record('request',requestData(r));});
 page.on('requestfinished',r=>record('requestfinished',requestData(r)));
 page.on('requestfailed',r=>record('requestfailed',{...requestData(r),failure:r.failure()?.errorText}));
 page.on('framenavigated',f=>{if(f===page.mainFrame())record('navigation',{path:new URL(f.url()).pathname,hash:new URL(f.url()).hash});});
 let injectNavigationFailure=false;await context.route('**/*',async route=>{if(!injectNavigationFailure||!route.request().isNavigationRequest()||new URL(route.request().url()).pathname!=='/industry-map/current/')return route.continue();record('controlled-navigation-error',{status:403});return route.fulfill({status:403,contentType:'text/html',body:'<!doctype html><h1>Controlled navigation failure: no status node</h1>'});});
 await context.route('**/status.json',async route=>{record('controlled-status-delay',{delayMs:500});await new Promise(ok=>setTimeout(ok,500));try{await route.continue();}catch(e){record('route-ended',{message:String(e.message).slice(0,300)});}});
 await page.goto(server.url);await page.waitForFunction(()=>!document.getElementById('status').textContent.includes('尚未讀回'));
 injectNavigationFailure=true;record('navigation-error-armed');phase='checkPage';await checkPage(page,fixture,(id,pass,evidence)=>{phase=id;record('assertion',{id,pass,...(id.startsWith('details.direct-anchor')?{evidence}:{})});},{width:414,reducedMotion:false,maxHeight:560,maxRatio:1.25});
 phase='final';const failedRequests=traces.filter(r=>r.event==='requestfailed'),failedChecks=traces.filter(r=>r.event==='assertion'&&!r.pass);record('complete',{failedRequests,failedChecks});const anchors=traces.filter(r=>r.event==='assertion'&&r.id.startsWith('details.direct-anchor-'));if(anchors.length!==2||anchors.some(r=>r.pass||r.evidence.statusText!==null||r.evidence.detailCount!==0||r.evidence.readyState!=='complete'||!r.evidence.error?.includes('Timeout 3000ms exceeded')))throw Error('ANCHOR_FAILURE_EVIDENCE_GUARD_FAILED');record('expected-failure-guard',{pass:true,anchorFailures:anchors.length,statusText:null,originalErrorPreserved:true});await context.close();
}finally{await browser.close();await server.close();await writeFile('.tmp/imap-v32-resume2-anchor-error-readback.json',JSON.stringify({scope:'CONTROLLED_403_NATIVE_ERROR_EVIDENCE_GUARD_NOT_ACCEPTANCE',statusDelayMs:500,traces},null,2)+'\n');}
