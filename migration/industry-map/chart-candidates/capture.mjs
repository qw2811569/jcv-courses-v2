import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const require=createRequire('/home/chenkuichen/app/jcv-courses/package.json');
const {chromium}=require('playwright');
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const out=root+'/migration/industry-map/chart-candidates';
const provenance=JSON.parse(await readFile(out+'/template-provenance.json','utf8'));
const browser=await chromium.launch({headless:true});
const receipt={url:'http://127.0.0.1:8768/migration/industry-map/chart-candidates/index.html',evidence:'local-development-preview-only',errors:[],requests:[],screenshots:[],checks:[]};
for(const width of [1280,390]){
 const page=await browser.newPage({viewport:{width,height:1000},deviceScaleFactor:1});
 page.on('pageerror',e=>receipt.errors.push({width,error:String(e)}));
 page.on('requestfailed',r=>receipt.requests.push({width,url:r.url(),failure:r.failure()}));
 await page.goto(receipt.url,{waitUntil:'networkidle'});
 await page.evaluate(()=>document.fonts.ready);
 for(const c of provenance.candidates){
  const card=page.locator('#'+c.id);
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(3100);
  const chart=card.locator('svg,.ch').first();
  if(c.status==='rendered'){
   const state=await chart.evaluate(el=>({tag:el.tagName,children:el.childElementCount,circles:el.querySelectorAll('circle').length,paths:el.querySelectorAll('path').length,titles:el.querySelectorAll('title').length,chartVersion:el.classList.contains('ch')?window.echarts?.version:null}));
   if(state.children===0)throw new Error('Empty chart '+c.id);
   const expected={B1:19,C1:317,E1:120,G1:103,G2:10};
   if(c.id in expected&&state.circles!==expected[c.id])throw new Error('Mark count '+c.id);
   if(c.id==='E1'&&state.paths!==20)throw new Error('Parallel path count');
   receipt.checks.push({width,candidate:c.id,...state});
  }
  await page.mouse.move(1,1);
  const name=c.id+'-'+c.number+'-'+c.name.toLowerCase().replaceAll(' ','-')+(width===390?'-390':'')+'.png';
  await card.screenshot({path:out+'/'+name,animations:'allow'});
  receipt.screenshots.push(name);
 }
 if(width===1280){await page.screenshot({path:out+'/full-1280.png',fullPage:true,animations:'allow'});receipt.screenshots.push('full-1280.png')}
 const overflow=await page.evaluate(()=>({viewport:innerWidth,scroll:document.documentElement.scrollWidth}));
 if(overflow.scroll>width)throw new Error('Page overflow '+JSON.stringify(overflow));
 receipt.checks.push({width,overflow});
 // Replay must not accumulate marks; real hover record must match a title.
 await page.locator('#B1-chart').scrollIntoViewIfNeeded();
 const before=await page.locator('#B1-chart circle').count();
 await page.locator('#B1-chart').click({position:{x:10,y:10}});
 await page.waitForTimeout(3100);
 const after=await page.locator('#B1-chart circle').count();
 if(before!==19||after!==19)throw new Error('Scatter replay counts');
 const dot=page.locator('#B1-chart circle').first();
 await dot.hover();
 const tooltip=await page.locator('.live-tip').textContent();
 if(!tooltip.includes('2026-10-08(Thu)'))throw new Error('Hover date missing '+tooltip);
 receipt.checks.push({width,replay:{before,after},hover:tooltip});
 const echartsData=await page.locator('#F3-chart').evaluate(el=>window.echarts.getInstanceByDom(el).getOption().series[0].data);
 if(echartsData.length!==12||!echartsData.some(d=>d.value<0))throw new Error('Diverging data missing');
 receipt.checks.push({width,echartsData});
 await page.close();
}
const reduced=await browser.newPage({viewport:{width:390,height:1000},reducedMotion:'reduce'});
await reduced.goto(receipt.url,{waitUntil:'networkidle'});await reduced.locator('#B1-chart').scrollIntoViewIfNeeded();await reduced.waitForTimeout(300);
receipt.checks.push({reducedMotion:await reduced.locator('#B1-chart circle').first().evaluate(el=>getComputedStyle(el).animationName)});
await browser.close();
if(receipt.errors.length||receipt.requests.length)throw new Error(JSON.stringify(receipt));
if(receipt.checks.at(-1).reducedMotion!=='none')throw new Error('Reduced motion failed');
receipt.htmlSha256=createHash('sha256').update(await readFile(out+'/index.html')).digest('hex');
receipt.screenshotHashes={};for(const name of receipt.screenshots)receipt.screenshotHashes[name]=createHash('sha256').update(await readFile(out+'/'+name)).digest('hex');
receipt.status='PASS';await writeFile(out+'/browser-receipt.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({status:receipt.status,screenshots:receipt.screenshots.length,errors:receipt.errors,checks:receipt.checks.length}));
