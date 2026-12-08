import {chromium} from 'playwright';
import fs from 'node:fs';
const url=process.argv[2]||'file://'+process.cwd()+'/docs/self-media/lecture/新手投資講座/分享教材/market-observer.html';
const prefix=process.argv[3]||'preview';
const b=await chromium.launch({executablePath:'/Users/chenkuichen/Library/Caches/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-mac-arm64/chrome-headless-shell',headless:true});
const rows=[];
for(const width of [1280,390,375]){
 const p=await b.newPage({viewport:{width,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url);const s=p.locator('#nanya-annual-comparison');await s.scrollIntoViewIfNeeded();await s.screenshot({path:`.tmp/r106-map/${prefix}-${width}.png`});
 await s.locator('summary').click();
 const row=await s.evaluate(e=>({width:innerWidth,expanded:e.querySelector('details').open,primaryRows:e.querySelector('tbody').rows.length,pageOverflow:document.documentElement.scrollWidth>innerWidth+1,sectionOverflow:e.scrollWidth>e.clientWidth+1,wrapOverflow:e.querySelector(".score-table-wrap").scrollWidth>e.querySelector(".score-table-wrap").clientWidth+1,grid:getComputedStyle(e.querySelector(".score-card-grid")).display,cellsVisible:[...e.querySelectorAll("tbody td")].every(t=>{const b=t.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth}),text:e.textContent.includes('38.41%')}));
 if(errors.length||row.pageOverflow||row.sectionOverflow||row.wrapOverflow||row.grid!=="grid"||!row.cellsVisible||row.primaryRows!==2||!row.expanded||!row.text)throw Error(JSON.stringify({row,errors}));
 rows.push({...row,errors});await p.close();
}
await b.close();fs.writeFileSync(`.tmp/r106-map/${prefix}-browser.json`,JSON.stringify(rows,null,2));console.log(rows);
