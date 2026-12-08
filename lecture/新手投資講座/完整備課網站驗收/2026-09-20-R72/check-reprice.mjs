import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const receipts=[];
for(const width of [1280,390]){
 const page=await browser.newPage({viewport:{width,height:900}});
 await page.goto(process.env.COURSE_BASE ? process.env.COURSE_BASE+'after-class.html' : pathToFileURL(path.resolve('docs/self-media/lecture/新手投資講座/分享教材/after-class.html')).href);
 await page.locator('#friday-reprice > summary').click();
 const section=page.locator('#friday-reprice');
 assert.equal(await section.locator('tbody tr').count(),33);
 const t=await section.innerText();for(const s of ['44.29%','36.47%','20檔有價格試算','13檔尚缺','PB比較','外部目標參考'])assert.ok(t.includes(s),s);
 await section.locator('.bodycopy details > summary').click();assert.ok((await section.innerText()).includes('宏捷科'));
 const dims=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth}));assert.equal(dims.width,width);
 await section.scrollIntoViewIfNeeded();await page.screenshot({path:'.tmp/course-r72/reprice-'+width+'.png'});
 receipts.push({url:page.url(),width,rows:33,missing_expanded:true,...dims});await page.close();
}
await browser.close();fs.writeFileSync('.tmp/course-r72/reprice-browser.json',JSON.stringify(receipts,null,2));console.log('33-row appendix desktop/mobile PASS');
