import { newDiscoveries } from './new-discoveries.mjs';
import { settle,centerClick } from './checks.mjs';
import { stripVTControlCharacters } from 'node:util';
export function interactionErrorEvidence(error) {
 const clean=value=>stripVTControlCharacters(String(value)).replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+:[^\s@]*@/gi,'$1***@').split(/\r?\n[ \t]*\r?\n/)[0].slice(0,500);
 return {error:'interaction failed or timed out',name:clean(error?.name??'Error'),message:clean(error?.message??error)};
}
export async function v32Checks(page,fixture,add,{width}) {
 const attempt=async(id,steps,fn)=>{try{const r=await fn();add(id,r.pass,r.evidence??{},steps);}catch(e){add(id,false,interactionErrorEvidence(e),steps);}};
 await attempt('copy.technical-rule-hidden','一般頁面不露內部規則代碼；技術附註仍保留。',async()=>{const visible=await page.locator('body').innerText();const technical=await page.locator('.rule-section > .technical').textContent();return {pass:!visible.includes('IMAP-R011')&&technical.includes('IMAP-R011'),evidence:{visibleCode:visible.includes('IMAP-R011'),technicalCode:technical.includes('IMAP-R011')}};});
 for(const id of ['B1','C1','D1'])await attempt(id+'.readout-keyboard','Tab 聚焦數值圖元，Enter 讀取完整名稱與數字。',async()=>{
  const node=page.locator('#'+id+' [role=button]').first();const expected=await node.getAttribute('aria-label');await node.focus();await page.keyboard.press('Enter');const actual=await page.locator('#'+id+'-readout').innerText();
  return {pass:actual===expected,evidence:{expected,actual}};
 });
 await attempt('parallel.group-selection','選取第二方向後重播，整組線、六軸點與名稱一致；移出圖仍保留。',async()=>{
  const name=await page.locator('#parallel-picker option').nth(2).getAttribute('value');await page.locator('#parallel-picker').selectOption(name);await centerClick(page,page.locator('[data-chart="E1-chart"]'));await settle(page);await page.mouse.move(0,0);
  const states=await page.locator('#E1 g[data-direction]').evaluateAll((gs,name)=>gs.map(g=>({name:g.dataset.direction,opacity:g.style.opacity,points:g.querySelectorAll('circle').length,label:g.querySelector('[data-direction-label]').getAttribute('visibility'),chosen:g.dataset.direction===name})),name);
  return {pass:states.length===20&&states.every(g=>g.points===6&&(g.chosen?g.opacity==='1'&&g.label==='visible':Number(g.opacity)===.08&&g.label==='hidden')),evidence:states};
 });
 await attempt('parallel.line-keyboard','聚焦透明點擊線並 Enter，選單／讀值／整組同步。',async()=>{
  const n=page.locator('#E1 .direction-hit').first();const name=await n.evaluate(n=>n.parentElement.dataset.direction);await n.focus();await page.keyboard.press('Enter');return {pass:await page.locator('#parallel-picker').inputValue()===name&&await page.locator('#parallel-readout').innerText().then(t=>t.includes(name)),evidence:{name}};
 });
 await attempt('E1.first-accessible-name','唯一第一與真同分的鍵盤線名稱使用正確名次。',async()=>{
  const result=await page.evaluate(()=>{const totals=DATA.parallel.map(p=>p.slice(1).reduce((a,b)=>a+b,0)),n=totals.filter(v=>v===Math.max(...totals)).length;return {n,labels:[...document.querySelectorAll('#E1 g[data-hero=true] .direction-hit')].map(p=>p.getAttribute('aria-label'))};});return {pass:result.labels.length===result.n&&result.labels.every(t=>result.n>1?t.includes('並列第一'):t.endsWith(' · 第一')&&!t.includes('並列')),evidence:result};
 });
 await attempt('A3.replay-effect','A3 button 會重建 SSR 圖並重啟呈現；Enter、Space 與點擊皆共用流程。',async()=>{
  const button=page.locator('[data-chart="A3"]');await page.evaluate(()=>window.__a3Before=document.getElementById('A3').firstElementChild);let before=await page.locator('#A3').getAttribute('data-replays')??'0';await button.focus();await page.keyboard.press('Enter');await page.keyboard.press('Space');await centerClick(page,button);const rebuilt=await page.evaluate(()=>document.getElementById('A3').firstElementChild!==window.__a3Before);const animated=await page.locator('#A3').evaluate(n=>[...n.querySelectorAll('*')].some(e=>e.getAnimations().some(a=>a.playState==='running')));await settle(page);const after=await page.locator('#A3').getAttribute('data-replays');return {pass:Number(after)===Number(before)+3&&rebuilt,evidence:{before:Number(before),after:Number(after),rebuilt,animated}};
 });
 await attempt('F3.group-annotation','少於12群照實標全部N群，0群提供可見文字。',async()=>{const n=await page.evaluate(()=>DATA.heat.length),text=await page.locator('#F3').innerText();return {pass:n>=12?text.includes('最高與最低各六群。'):text.includes('全部 '+n+' 個有效產業群。')&&(n>0||text.includes('本版沒有可用產業群資料')),evidence:{n,text}};});
 await attempt('charts.text-tables','七張圖都有可由讀屏定位的完整數值文字表。',async()=>{
  const result=await page.evaluate(()=>['A3','B1','C1','D1','E1','F3','G2'].map(id=>({id,exists:!!document.getElementById(id+'-text'),text:document.getElementById(id+'-text')?.textContent.trim().length??0})));
  return {pass:result.every(r=>r.exists&&r.text>0),evidence:result};
 });
 await attempt('C1.signed-glyphs','逐列以實際圖元確認正分向上、負分空心向下、零分無點且有零標記。',async()=>{const rows=await page.locator('#C1 svg').evaluate(s=>{const baseline=Number(s.querySelector('line[stroke-dasharray="2 4"]').getAttribute('y1')),hits=[...s.querySelectorAll('rect[role=button]')];return hits.map((hit,i)=>{const x=Number(hit.getAttribute('x'))+Number(hit.getAttribute('width'))/2,n=DATA.top[i].total,circles=[...s.querySelectorAll('circle')].filter(c=>Math.abs(Number(c.getAttribute('cx'))-x)<.001),zero=[...s.querySelectorAll('[data-zero=true]')].some(l=>Math.abs((Number(l.getAttribute('x1'))+Number(l.getAttribute('x2')))/2-x)<.001);return {n,count:circles.length,zero,signed:circles.every(c=>n<0?Number(c.getAttribute('cy'))>baseline&&c.getAttribute('fill')==='none':Number(c.getAttribute('cy'))<baseline&&c.getAttribute('fill')!=='none')};});});return {pass:rows.length>0&&rows.every(r=>r.count===Math.abs(r.n)&&r.signed&&(r.n!==0||r.zero)),evidence:rows};});
 await attempt('D1.total-column','總分柱與六分項共用刻度，零／負累計均在 SVG viewBox 內。',async()=>{
  const r=await page.locator('#D1 svg').evaluate(s=>({totals:s.querySelectorAll('[data-total=true]').length,out:[...s.querySelectorAll('line,rect,circle')].filter(n=>{const r=n.getBBox();return r.y<0||r.y+r.height>s.viewBox.baseVal.height}).length}));return {pass:r.totals===1&&r.out===0,evidence:r};
 });
 await attempt('B1.labels-reference-collision','以實際文字框檢查名稱與 50 分／10% 參考線碰撞。',async()=>{
  const r=await page.locator('#B1 svg').evaluate(s=>{const refs=[...s.querySelectorAll('line[stroke-dasharray="3 4"]')],texts=[...s.querySelectorAll('text[role=button]')];const bad=[];for(const n of texts)for(const line of refs){const a=n.getBoundingClientRect(),b=line.getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>-1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>-1)bad.push(n.textContent);}return bad;});return {pass:!r.length,evidence:r};
 });
 await attempt('charts.replay-buttons-keyboard','每張圖都有原生重播 button，Space／Enter 可操作。',async()=>{
  const r=[];for(const id of ['A3','B1','C1','D1','E1','F3','G2']){const b=page.locator(`[data-chart="${id==='A3'?id:id+'-chart'}"]`);await b.focus();await page.keyboard.press('Space');await settle(page);r.push(await b.evaluate(n=>n.tagName==='BUTTON'&&!n.disabled));}return {pass:r.every(Boolean),evidence:{buttons:r.length}};
 });
 await newDiscoveries(page,fixture,add,{width});
 const href=await page.locator('a[href^="#detail-"]').first().getAttribute('href');
 const anchorUrl=new URL(page.url());anchorUrl.hash=href;
 const anchorId=href.slice('#detail-'.length);
 const anchorDetails=()=>width<=640?page.locator('.direction-card[data-direction-id="'+anchorId+'"] > details'):page.locator(href+' > td > details');
 const anchorState=async(stage,error)=>{
  const d=anchorDetails(),count=await d.count();
  const {readyState,statusText}=await page.evaluate(()=>({readyState:document.readyState,statusText:document.getElementById('status')?.innerText??null}));
  return {stage,href,expectedPath:anchorUrl.pathname+anchorUrl.hash,actualPath:new URL(page.url()).pathname+new URL(page.url()).hash,hash:new URL(page.url()).hash,readyState,statusText,detailCount:count,detailOpen:count?await d.getAttribute('open'):null,expandedVisible:count?await d.locator('.expanded').first().isVisible():false,...(error?{error:String(error.message).slice(0,1500)}:{})};
 };
 const statusReadback=()=>page.waitForFunction(()=>document.getElementById('status')?.classList.contains('ok'),null,{timeout:3000});
 for(const stage of ['entry','reload'])await attempt('details.direct-anchor-'+stage,stage==='entry'?'首次帶 #detail-N 完整入站，明細即展開。':'帶 #detail-N 重新整理後，明細仍展開。',async()=>{
  try {
   // Complete this document's status readback before deliberately unloading it.
   await statusReadback();
   if(stage==='entry'){await page.goto('about:blank');await page.goto(anchorUrl.href);}else await page.reload();
   await statusReadback();
   await page.waitForURL(anchorUrl.href,{timeout:3000});
   await anchorDetails().locator('.expanded').first().waitFor({state:'visible'});
   const evidence=await anchorState(stage);
   return {pass:page.url()===anchorUrl.href&&evidence.detailOpen!==null&&evidence.expandedVisible&&/^正常/.test(evidence.statusText),evidence};
  }catch(error){return {pass:false,evidence:await anchorState(stage,error)};}
 });
}
