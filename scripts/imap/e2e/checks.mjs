import { v32Checks } from './v32-checks.mjs';
import { geometry } from './geometry.mjs';
import { boundedTask } from './workers.mjs';
import { observeReveal,casePhase } from './observation.mjs';
import {replayMutation} from './replay-mutation.mjs';
const ids=['A3','B1','C1','D1','E1','F3','G2'];
const clockPages=new WeakSet();
export async function setAuditClock(page,date) {
  await page.clock.setFixedTime(date);clockPages.add(page);
}
export async function settle(page,{timeoutMs=3000,paint=false}={}) {
  return boundedTask(()=>page.evaluate(async ({requireClock,paint})=>{
    const emulated=globalThis.__pwClock,native=emulated?.builtins;
    if((requireClock||emulated)&&(typeof native?.requestAnimationFrame!=='function'||typeof native?.setTimeout!=='function'))throw Error('NATIVE_FRAME_CLOCK_UNAVAILABLE');
    const raf=native?.requestAnimationFrame??requestAnimationFrame,timer=native?.setTimeout??setTimeout;
    await document.fonts.ready;let callbacks=0;
    const frame=()=>new Promise(r=>{const done=()=>{callbacks++;r();};if(paint)raf(done);else timer(done,16);});
    for(let i=0;i<3;i++){await frame();await frame();document.getAnimations().forEach(a=>{try{a.finish();}catch{}});}await frame();
    return {frameSource:paint?(native?'PLAYWRIGHT_CLOCK_ORIGINALS':'NATIVE_UNEMULATED'):(native?'PLAYWRIGHT_CLOCK_ORIGINAL_TASKS':'NATIVE_UNEMULATED_TASKS'),nativeCallbacks:callbacks};
  },{requireClock:clockPages.has(page),paint}),timeoutMs,'native frame synchronization');
}
export async function revealChart(page,id) {
 return observeReveal(page,id,async stage=>{
  await page.locator('#'+(id==='A3'?id:id+'-chart')).evaluate(n=>n.scrollIntoView({block:'center'}));
  stage('waitForFunction');
  await page.waitForFunction(id=>{const card=document.getElementById(id),chart=document.getElementById(id==='A3'?id:id+'-chart');return !!card?.querySelector('.chart-error')||(id==='A3'?!!chart?.querySelector('svg'):id==='F3'?chart?.classList.contains('revealed'):chart?.childElementCount>0);},id,{polling:25,timeout:3000});
  stage('settle');await settle(page);
 });
}
export async function centerClick(page,node){
  let stage='scroll',cancelled=false;const began=performance.now(),check=()=>{if(cancelled)throw Error('center click cancelled');};
  try{return await boundedTask(async()=>{
    await node.evaluate(n=>n.scrollIntoView({block:'center'}));check();stage='native-layout-tasks';await settle(page);check();stage='hit-test';
    const point=await node.evaluate(async n=>{
      const timer=globalThis.__pwClock?.builtins.setTimeout??setTimeout;
      await new Promise(r=>timer(r,16));const a=n.getBoundingClientRect();await new Promise(r=>timer(r,16));const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
      return {x,y,stable:a.x===r.x&&a.y===r.y&&a.width===r.width&&a.height===r.height,hit:!!hit&&(hit===n||n.contains(hit)),enabled:!n.matches(':disabled'),inView:r.width>0&&r.height>0&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight};
    });check();
    if(!point.stable||!point.hit||!point.inView||!point.enabled)throw Error('control center is not a stable enabled unobstructed visible hit target');
    const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);check();stage='input';
    if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
  },3000,'centerClick');}catch(error){cancelled=true;throw Error(`centerClick ${stage} (${Math.round(performance.now()-began)}ms): ${error.message}`);}
}
export async function checkPage(page,fixture,add,{width,reducedMotion,maxHeight=560,maxRatio=1.25}) {
  casePhase(page,'initial-settle');
  const frameClock=await settle(page);add('clock.native-layout-source',frameClock.frameSource==='PLAYWRIGHT_CLOCK_ORIGINAL_TASKS'&&frameClock.nativeCallbacks===7,frameClock,'固定 Date 時鐘；原始 timer task 與強制 layout 讀值，不當作畫面幀證明。');
  for(const id of ids)await revealChart(page,id);
  casePhase(page,'geometry-and-interactions');
  const metrics=await page.evaluate(geometry);
  add('layout.horizontal-overflow',!metrics.overflow,metrics.overflow,'開啟頁面並檢查 documentElement.scrollWidth 與 viewport。');
  for(const c of metrics.charts){
    add(`${c.id}.content`,(c.content||c.fallback)&&c.errors===0,{content:c.content,fallback:c.fallback,errors:c.errors},`捲動至 #${c.id}，檢查 SVG 圖元與錯誤卡。`);
    add(`${c.id}.font-min-10px`,!c.small.length,c.small,`捲動至 #${c.id}；以 getScreenCTM 換算文字實際 px。`);
    add(`${c.id}.text-overlap`,!c.overlap.length,c.overlap,`捲動至 #${c.id}；比較所有可見 SVG text 的 bounding rect。`);
    add(`${c.id}.card-bounds`,!c.escaped.length,c.escaped,`捲動至 #${c.id}；檢查文字及圖元是否超出容器。`);
    add(`${c.id}.proportion`,c.height<=maxHeight&&c.ratio<=maxRatio,{width:c.width,height:c.height,ratio:c.ratio,maxHeight,maxRatio},`捲動至 #${c.id}；量測 SVG 高度與高寬比（可調整稽核門檻）。`);
  }
  add('status.normal',/^正常/.test(await page.locator('#status').innerText()),await page.locator('#status').innerText(),'開啟頁面，讀回 /industry-map/status.json。');
  const fonts=await page.evaluate(()=>({inter:[...document.fonts].filter(f=>f.family.includes('Inter')).map(f=>({family:f.family,status:f.status})),check:document.fonts.check('14px Inter')}));
  add('font.loaded',fonts.check&&fonts.inter.some(f=>f.status==='loaded'),fonts,'等待 document.fonts.ready；確認 Inter FontFace loaded（中文字仍可能用 fallback）。');
  if(reducedMotion){const active=await page.evaluate(()=>[...document.querySelectorAll('#A3 svg *,.chart-card svg *')].filter(n=>getComputedStyle(n).animationName!=='none').map(n=>({tag:n.tagName,animation:getComputedStyle(n).animationName})));add('motion.reduced',!active.length,active,'設定 prefers-reduced-motion: reduce，檢查所有七張圖 CSS animation。');}
  const packet=fixture?.packet;
  if(packet){
    const actual=await page.evaluate(()=>({scatter:DATA.scatter,top:DATA.top,waterfall:DATA.waterfall,parallel:DATA.parallel,seats:DATA.seats}));
    const rows=[...packet.directions].sort((a,b)=>a.scores.rank-b.scores.rank||a.directionId-b.directionId);
    const keys=['轉','缺','漲','財','valuation','catalyst'];
    const expected={scatter:rows.filter(r=>r.valuation.upsidePct!==null).map(r=>[r.representative.name,r.scores.total,Number(r.valuation.upsidePct.display)]),top:rows.filter((r,i)=>i<8||r.scores.total===rows[7]?.scores.total).slice(0,10).sort((a,b)=>a.scores.total-b.scores.total||a.directionId-b.directionId).map(r=>({name:r.representative.name,total:r.scores.total})),waterfall:keys.map((k,i)=>[['轉','缺','漲','財','估值','催化'][i],rows[0].scores.breakdown[k],null]),parallel:rows.map(r=>[r.direction,...keys.map(k=>r.scores.breakdown[k])]),seats:[['優先研究',rows.filter(r=>r.seat==='priority').length,'#081F5C'],['條件追蹤',rows.filter(r=>r.seat==='watch').length,'#526DAF'],['暫不列入',rows.filter(r=>r.seat==='none').length,'#8B99B5']]};
    add('data.packet-charts',JSON.stringify(actual)===JSON.stringify(expected),{mismatched:Object.keys(expected).filter(k=>JSON.stringify(actual[k])!==JSON.stringify(expected[k]))},'獨立對照圖表內嵌 DATA 與 packet 分項、散點、前八名、席位。');
    const counts=await page.evaluate(()=>({ticks:document.querySelectorAll('#G2 [data-tick]').length,parallel:document.querySelectorAll('#E1 path[data-direction]').length,details:document.querySelectorAll('tr[id^="detail-"]').length,cards:document.querySelectorAll('.direction-card').length}));
    add('data.direction-counts',Object.values(counts).every(n=>n===packet.directions.length),counts,'對照 packet.directions 數量與席位刻度、平行線、明細列及手機卡。');
    const mismatch=await page.evaluate(rows=>rows.flatMap(r=>{const detail=document.getElementById('detail-'+r.directionId),tr=detail?.previousElementSibling,t=tr?.querySelectorAll('td');return !t||!t[2].textContent.includes(r.representative.code)||t[4].textContent.trim()!==String(r.scores.total)||t[6].textContent.trim()!==(r.valuation.upsidePct===null?'未採用':r.valuation.upsidePct.display+'%')?[r.directionId]:[];}),packet.directions);
    add('data.packet-table',!mismatch.length,mismatch,'比對每一方向代表代號、總分、估值空間與 packet。');
    add('data.market-date',await page.locator('#F3 .micro').innerText().then(t=>t.includes(fixture.fullMarketDate)),await page.locator('#F3 .micro').innerText(),'對照 release.fullMarketTradeDate 與 F3 日期標示。');
  }
  async function attempt(id,steps,fn){try{const r=await fn();add(id,r.pass,r.evidence??{},steps);}catch(error){add(id,false,{error:String(error.message).slice(0,3000)},steps);}}
  await attempt('query.load','點「載入個股資料」，等待查詢控制列顯示。',async()=>{await page.locator('#load-stocks').click();await page.locator('#query-controls').waitFor({state:'visible'});return {pass:await page.locator('#query-result tbody tr').count()>0,evidence:await page.locator('#query-status').innerText()};});
  const stocks=fixture?JSON.parse(fixture.files['data/stocks.json']).stocks:null;
  await attempt('query.code','輸入代號 2330，檢查只顯示台積電。',async()=>{await page.locator('#stock-search').fill('2330');return {pass:await page.locator('#query-result tbody tr').count()===1&&await page.locator('#query-result').innerText().then(t=>t.includes('台積電')),evidence:await page.locator('#query-result tbody').innerText()};});
  await attempt('query.name','輸入名稱 台積電，檢查與代號查詢一致。',async()=>{await page.locator('#stock-search').fill('台積電');return {pass:await page.locator('#query-result tbody tr').count()===1,evidence:await page.locator('#query-result tbody tr').count()};});
  await attempt('query.numeric-format','搜尋 2330，檢查報酬百分比最多小數兩位。',async()=>{await page.locator('#stock-search').fill('2330');const values=await page.locator('#query-result tbody tr').first().locator('td').allTextContents();return {pass:values.slice(4).every(t=>t==='—'||/^-?\d+(?:\.\d{1,2})?%$/.test(t)),evidence:values.slice(2)};});
  await attempt('query.no-result','輸入不存在代號 __NO_SUCH_STOCK__，應顯示 0 檔。',async()=>{await page.locator('#stock-search').fill('__NO_SUCH_STOCK__');return {pass:await page.locator('#query-result tbody tr').count()===0&&await page.locator('#query-status').innerText().then(t=>t.includes('符合 0 檔')),evidence:await page.locator('#query-status').innerText()};});
  await attempt('query.industry','清除搜尋；選第一個產業群，逐列確認產業一致。',async()=>{await page.locator('#stock-search').fill('');const option=page.locator('#industry-filter option').nth(1),value=await option.getAttribute('value'),label=await option.innerText();await page.locator('#industry-filter').selectOption(value);const labels=await page.locator('#query-result tbody tr td:nth-child(2)').allTextContents();const expected=stocks?.filter(r=>`${r.market} · ${r.industry}`===value).length;return {pass:labels.length>0&&labels.every(t=>t===label)&&(!stocks||labels.length===Math.min(100,expected)),evidence:{value,label,shown:labels.length,expected}};});
  await attempt('query.direction','清除產業篩選；選第一個方向，對照 packet 的代表股。',async()=>{await page.locator('#industry-filter').selectOption('');await page.locator('#direction-filter').selectOption('0');const labels=await page.locator('#query-result tbody tr td:first-child').allTextContents();const first=packet&&[...packet.directions].sort((a,b)=>a.scores.rank-b.scores.rank||a.directionId-b.directionId)[0];return {pass:labels.length===1&&(!first||labels[0].startsWith(first.representative.code)),evidence:labels};});
  await attempt('query.more','清除篩選；點「顯示更多」，確認 100 → 200 檔。',async()=>{await page.locator('#direction-filter').selectOption('');const before=await page.locator('#query-result tbody tr').count();await centerClick(page,page.getByRole('button',{name:'顯示更多',exact:true}));const after=await page.locator('#query-result tbody tr').count();return {pass:before===100&&after===200,evidence:{before,after}};});
  await attempt('query.filter-reset','顯示更多後重新搜尋，再清除，頁數應重設為 100。',async()=>{await page.locator('#stock-search').fill('2330');await page.locator('#stock-search').fill('');return {pass:await page.locator('#query-result tbody tr').count()===100,evidence:await page.locator('#query-result tbody tr').count()};});
  await attempt('query.date','讀查詢說明，確認完整年份／星期與全市場行情日。',async()=>{const t=await page.locator('#query-status').innerText();return {pass:fixture?t.includes(fixture.fullMarketDate):/\d{4}-\d{2}-\d{2}\([A-Z][a-z]{2}\)/.test(t),evidence:t};});
  await attempt('parallel.select','下拉選第二個方向，確認讀值、線條強調。',async()=>{await page.mouse.move(0,0);const value=await page.locator('#parallel-picker option').nth(2).getAttribute('value');await page.locator('#parallel-picker').selectOption(value);const readout=await page.locator('#parallel-readout').innerText();const highlighted=await page.locator('#E1 path[data-direction]').evaluateAll((ps,v)=>ps.filter(p=>p.dataset.direction===v).every(p=>p.style.opacity==='1'&&parseFloat(p.style.strokeWidth)===3),value);return {pass:readout.includes(value)&&readout.includes('估值')&&highlighted,evidence:readout};});
  await attempt('parallel.replay-selection','選擇第二方向後點平行圖重播按鈕；線条強調、下拉與讀值應一致。',async()=>{const selected=await page.locator('#parallel-picker').inputValue();await centerClick(page,page.locator('[data-chart="E1-chart"]'));await settle(page);const highlighted=await page.locator('#E1 path[data-direction]').evaluateAll((ps,v)=>ps.filter(p=>p.dataset.direction===v).every(p=>p.style.opacity==='1'&&parseFloat(p.style.strokeWidth)===3),selected);return {pass:highlighted,evidence:{selected,highlighted,readout:await page.locator('#parallel-readout').innerText()}};});
  await attempt('parallel.click','清除下拉選擇；在可見、無遮擋的實際曲線點上真點擊，確認下拉與讀值。',async()=>{await page.locator('#parallel-picker').selectOption('');let cancelled=false;const check=()=>{if(cancelled)throw Error('curve click cancelled');};let point;
    try{point=await boundedTask(async()=>{await page.locator('#E1-chart').evaluate(n=>n.scrollIntoView({block:'center'}));check();await settle(page);check();const p=await page.locator('#E1 path[data-hero="true"]').last().evaluate(p=>{const q=p.getPointAtLength(p.getTotalLength()*.43),m=p.getScreenCTM(),r=new DOMPoint(q.x,q.y).matrixTransform(m),hit=document.elementFromPoint(r.x,r.y),group=p.closest('g[data-direction]');return {x:r.x,y:r.y,name:p.dataset.direction,hit:!!hit&&(hit===p||group?.contains(hit)),inView:r.x>=0&&r.x<innerWidth&&r.y>=0&&r.y<innerHeight};});check();if(!p.hit||!p.inView)throw Error('curve point is not an unobstructed visible hit target');await page.mouse.click(p.x,p.y);return p;},3000,'curveClick');}catch(error){cancelled=true;throw error;}
    return {pass:await page.locator('#parallel-picker').inputValue()===point.name,evidence:{expected:point.name,selected:await page.locator('#parallel-picker').inputValue(),actualCurveHit:point.hit}};});
  const detailSelector=width<=640?'.direction-card details':'tr[id^="detail-"] details';
  await attempt('details.expand','在目前可見的桌機明細表／手機卡展開第一方向研究明細。',async()=>{
    const d=page.locator(detailSelector).first();let stage='open';
    const clickSummary=()=>centerClick(page,d.locator(':scope > summary'));
    try{await clickSummary();await d.locator('.expanded').waitFor({state:'visible'});const open=await d.getAttribute('open')!==null,visible=await d.locator('.expanded').isVisible();stage='close';await clickSummary();await d.locator('.expanded').waitFor({state:'hidden'});const closed=await d.getAttribute('open')===null&&!await d.locator('.expanded').isVisible();return {pass:open&&visible&&closed,evidence:{mode:width<=640?'mobile-card':'desktop-table',actualCenterHit:true,open,visible,closed}};}
    catch(error){const evidence={stage,error:String(error.message).slice(0,3000)};try{evidence.detailOpen=await d.getAttribute('open');}catch(diagnostic){evidence.detailOpenError=String(diagnostic.message).slice(0,500);}try{evidence.summary=await d.locator(':scope > summary').evaluate(n=>{const r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {x:r.x,y:r.y,width:r.width,height:r.height,hit:hit?.tagName,hitClass:hit?.className,viewport:{width:innerWidth,height:innerHeight},scrollY};});}catch(diagnostic){evidence.summaryError=String(diagnostic.message).slice(0,500);}return {pass:false,evidence};}
  });
  if(width>640)await attempt('details.anchor','點第一筆「查看明細」的可見中心，驗精確 hash URL、展開及可見明細。',async()=>{
    const a=page.getByRole('link',{name:'查看明細',exact:true}).first(),href=await a.getAttribute('href'),url=new URL(page.url());url.hash=href;let stage='center-click';
    try{await centerClick(page,a);stage='hash-url';await page.waitForURL(url.href,{timeout:3000});stage='expanded-visible';const d=page.locator(href+' details').first();await d.locator('.expanded').first().waitFor({state:'visible'});const open=await d.getAttribute('open')!==null,visible=await d.locator('.expanded').first().isVisible();return {pass:page.url()===url.href&&open&&visible,evidence:{href,hash:new URL(page.url()).hash,actualCenterHit:true,open,visible}};}catch(error){return {pass:false,evidence:{stage,href,hash:new URL(page.url()).hash,error:String(error.message).slice(0,1500)}};}
  });
  for(const id of ids.filter(x=>x!=='A3'))await attempt(`${id}.replay`,`捲動至 ${id} 原生重播按鈕；真點擊，確認重繪與動畫重啟。`,async()=>{
    const s=page.locator('#'+id+'-chart');
    const before=await s.locator('path,circle,line').count();const redrawn=await replayMutation(s,()=>centerClick(page,page.locator('[data-chart="'+id+'-chart"]')));
    const active=await s.evaluate(n=>[...n.querySelectorAll('*')].some(e=>e.getAnimations().some(a=>a.playState==='running')));
    await settle(page);return {pass:redrawn&&(before>0||id==='F3'&&fixture?.name==='heat-0')&&await s.locator('path,circle,line').count()===before&&(reducedMotion||active||id==='F3'&&fixture?.name==='heat-0'),evidence:{redrawn,before,after:await s.locator('path,circle,line').count(),animationRestart:reducedMotion?'reduced':active}};
  });
  await v32Checks(page,fixture,add,{width});
  await attempt('keyboard.tab-focus','先完成延遲繪圖、關閉明細；固定首個 HTML 控制並驗真焦點；Tab 必須巡過所有可見 HTML/SVG 控制，焦點可見、無 trap。',async()=>{
    await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=false));
    for(const id of ids)await revealChart(page,id);
    const selector='a[href],button,input,select,textarea,summary,[contenteditable="true"],[tabindex="0"]';
    const inventory=await page.evaluate(selector=>{
      const nodes=[...document.querySelectorAll(selector)];
      const eligible=n=>{for(let parent=n;parent;parent=parent.parentElement){if(parent.inert)return false;if(parent!==n&&parent.tagName==='DETAILS'&&!parent.open&&!parent.querySelector(':scope > summary')?.contains(n))return false;}const s=getComputedStyle(n),r=n.getBoundingClientRect();return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!n.matches(':disabled')&&n.tabIndex>=0;};
      const native=nodes.flatMap((n,key)=>n instanceof HTMLElement&&eligible(n)?[{key,label:n.tagName+'#'+n.id+':'+(n.textContent||n.getAttribute('aria-label')||'').trim().slice(0,60)}]:[]);
      const controls=nodes.flatMap((n,key)=>eligible(n)?[{key,label:n.tagName+'#'+n.id+':'+(n.textContent||n.getAttribute('aria-label')||'').trim().slice(0,60)}]:[]),first=native[0]?.key;
      window.__imapKeyboardInventory={nodes,map:new Map(nodes.map((n,i)=>[n,i])),native,controls,eligible,first,selector};
      return {count:nodes.length,native,controls,first};
    },selector);
    if(inventory.first===undefined)return {pass:false,evidence:{error:'no visible HTML keyboard control'}};
    const readFocus=()=>page.evaluate(()=>{
      const inv=window.__imapKeyboardInventory;if(!inv)return {drift:'inventory document lost'};
      const current=[...document.querySelectorAll(inv.selector)],html=current.filter(n=>n instanceof HTMLElement&&inv.eligible(n)),controls=current.filter(inv.eligible);
      if(current.length!==inv.nodes.length||current.some((n,i)=>n!==inv.nodes[i])||html.length!==inv.native.length||html.some((n,i)=>n!==inv.nodes[inv.native[i].key])||controls.length!==inv.controls.length||controls.some((n,i)=>n!==inv.nodes[inv.controls[i].key]))return {drift:'control node identity or eligibility changed'};
      const n=document.activeElement;if(n===document.body)return {body:true,documentFocused:document.hasFocus()};const s=getComputedStyle(n),r=n.getBoundingClientRect();return {rect:{x:r.x,y:r.y,width:r.width,height:r.height},documentFocused:document.hasFocus(),key:inv.map.get(n)??-1,label:n.tagName+'#'+n.id+':'+(n.textContent||n.getAttribute('aria-label')||'').trim().slice(0,60),visible:n.matches(':focus-visible')&&((parseFloat(s.outlineWidth)>0&&s.outlineStyle!=='none')||s.boxShadow!=='none'),inView:r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
    });
    // Establish keyboard modality, then validate the exact frozen start node before counting it.
    await page.evaluate(()=>{const inv=window.__imapKeyboardInventory;if(!inv.nodes[inv.first].isConnected)throw Error('start control detached');inv.nodes[inv.first].focus();});
    await page.keyboard.press('Tab');await settle(page);await page.evaluate(()=>{const inv=window.__imapKeyboardInventory;inv.nodes[inv.first].focus();});await settle(page);
    const start=await readFocus();if(start.key!==inventory.first||!start.visible||!start.inView||start.drift)return {pass:false,evidence:{stage:'start',expectedKey:inventory.first,start,count:inventory.count,expectedNative:inventory.native.length}};
    const bad=[],seen=new Set([start.key]);let body=false,cycle=false,unexpectedCycle=false,drift=null,previous=start.key,leftDocument=false,completedCoverage=false,reverseMove=false;
    for(let i=0;i<inventory.count+2;i++){
      let stage='Tab';try{await page.keyboard.press('Tab');stage='focus-move';await page.waitForFunction(key=>document.activeElement!==window.__imapKeyboardInventory?.nodes[key]||!document.hasFocus(),previous,{timeout:3000});if(!await page.evaluate(()=>document.hasFocus())){leftDocument=true;break;}stage='focus-visible-in-view';await page.waitForFunction(()=>{const n=document.activeElement;if(n===document.body)return true;const r=n.getBoundingClientRect();return n.matches(':focus-visible')&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;},null,{timeout:3000});}catch(error){return {pass:false,evidence:{stage,error:String(error.message).slice(0,1500),previous,focus:await readFocus(),seen:seen.size,expectedControls:inventory.controls.length,missingControls:inventory.controls.filter(n=>!seen.has(n.key))}};}const focus=await readFocus();
      if(focus.drift){drift=focus.drift;break;}if(focus.body){body=true;break;}
      if(focus.key<0||!focus.visible||!focus.inView)bad.push(focus);
      if(seen.has(focus.key)){cycle=inventory.controls.every(n=>seen.has(n.key));unexpectedCycle=!cycle;break;}seen.add(focus.key);previous=focus.key;if(inventory.controls.every(n=>seen.has(n.key))){completedCoverage=true;break;}
    }
    if(completedCoverage){
      // Browser chrome is outside this page's Tab contract. Verify escape from the last page control in reverse.
      let stage='reverse-Tab';try{await page.keyboard.press('Shift+Tab');await page.waitForFunction(key=>document.activeElement!==window.__imapKeyboardInventory.nodes[key],previous,{timeout:3000});await page.waitForFunction(()=>{const n=document.activeElement,r=n.getBoundingClientRect();return n.matches(':focus-visible')&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;},null,{timeout:3000});const reverse=await readFocus();if(reverse.drift)drift=reverse.drift;else reverseMove=reverse.key>=0&&reverse.key!==previous&&reverse.visible&&reverse.inView;}catch(error){return {pass:false,evidence:{stage,error:String(error.message).slice(0,1500),previous,focus:await readFocus(),seen:seen.size,expectedControls:inventory.controls.length}};}
    }
    const missingNative=inventory.native.filter(n=>!seen.has(n.key)),missingControls=inventory.controls.filter(n=>!seen.has(n.key));
    return {pass:!bad.length&&!missingControls.length&&!unexpectedCycle&&!drift&&completedCoverage&&reverseMove&&seen.size>1,evidence:{count:inventory.count,expectedNative:inventory.native.length,expectedControls:inventory.controls.length,uniqueLabels:seen.size,completedCoverage,reverseMove,returnedToBody:body,leftDocument,cycle,unexpectedCycle,drift,missingNative,missingControls,bad}};
  });
  add('layout.after-interaction',!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),{},'完成查詢、明細與鍵盤操作後再次檢查橫向溢出。');
}
