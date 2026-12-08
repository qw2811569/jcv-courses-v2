import {settle,revealChart} from './checks.mjs';
export async function probes(page,url,fixture,add) {
  const normal=JSON.parse(fixture.files['status.json']),endpoint='**/industry-map/status.json';
  const cases=[
    ['normal',{...normal,status:'normal'},'正常'],
    ['delayed',{...normal,status:'delayed'},'資料延遲'],
    ['data-delayed',{...normal,status:'data-delayed'},'資料延遲'],
    ['stale',{...normal,status:'stale'},'停更'],
    ['stopped',{...normal,status:'stopped'},'停更'],
    ['deadline',{...normal,nextExpectedAt:'2026-10-01T00:00:00Z'},'停更'],
    ['mismatch',{...normal,activeReleaseId:'different'},'狀態不明'],
    ['invalid-deadline',{...normal,nextExpectedAt:'invalid'},'狀態不明'],
    ['unknown',{...normal,status:'unexpected'},'狀態不明'],
    ['early-mismatch',{...normal,status:'normal',earlyMismatch:true,earlyConfirmed:false,reasonCode:'EARLY_MISMATCH'},'正常（早版與全市場版數字不一致，待核對）'],
    ['malformed',null,'狀態不明'],['http-error',null,'狀態不明'],['network-error',null,'狀態不明']
  ];
  for(const [name,state,expected] of cases){
    await page.route(endpoint,route=>name==='network-error'?route.abort('failed'):route.fulfill({status:name==='http-error'?503:200,contentType:'application/json',body:name==='malformed'?'{broken':JSON.stringify(state)}));
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('status').textContent.includes('尚未讀回'));
    const text=await page.locator('#status').innerText();await add('status.'+name,text.startsWith(expected),{expected,text},`以 route 注入 ${name} status.json，重新載入頁面並讀狀態燈。`);
    await page.unroute(endpoint);
  }
  const stockEndpoint='**/current/data/stocks.json',base=JSON.parse(fixture.files['data/stocks.json']);
  const scenarios=[
    ['http-error',null],['empty',{...base,stocks:[]}],['wrong-date',{...base,tradeDate:'2025-10-08'}],
    ['row-date',{...base,stocks:[{...base.stocks[0],date:'2025-10-08'}]}],
    ['negative-close',{...base,stocks:[{...base.stocks[0],close:-1}]}],
    ['nonfinite-return',{...base,stocks:[{...base.stocks[0],windows:{5:{totalReturnPct:'Infinity'}}}]}],
    ['blank-return',{...base,stocks:[{...base.stocks[0],windows:{5:{totalReturnPct:''}}}]}],
    ['boolean-return',{...base,stocks:[{...base.stocks[0],windows:{5:{totalReturnPct:true}}}]}],
    ['numeric-string',{...base,stocks:[{...base.stocks[0],close:'101.5',windows:{5:{totalReturnPct:'-1.2'},20:{totalReturnPct:'0'},60:{totalReturnPct:'2.567'}}}]}],
    ['boolean-close',{...base,stocks:[{...base.stocks[0],close:true}]}],
    ['nulls-valid',{...base,stocks:[{...base.stocks[0],close:null,windows:{5:{totalReturnPct:null},20:{totalReturnPct:null},60:{totalReturnPct:null}}}]}]
  ];
  for(const [name,data] of scenarios){
    await page.route(stockEndpoint,r=>r.fulfill({status:name==='http-error'?503:200,contentType:'application/json',body:JSON.stringify(data)}));
    await page.goto(url,{waitUntil:'load'});await page.locator('#load-stocks').click();
    await page.waitForFunction(()=>!document.getElementById('query-status').textContent.includes('正在載入'));
    const text=await page.locator('#query-status').innerText(),valid=['nulls-valid','numeric-string'].includes(name);
    await add('query.guard.'+name,valid?text.includes('符合 1 檔'):['negative-close','nonfinite-return','blank-return','boolean-close','boolean-return'].includes(name)?text.includes('警示：'):text.includes('載入失敗'),{text,expected:valid?'可查詢':'拒絕無效資料'},`注入 ${name} stocks.json，點載入；檢查可見失敗訊息或 null 缺值。`);
    if(name==='numeric-string'){const cells=await page.locator('#query-result tbody tr').first().locator('td').allTextContents();await add('query.numeric-string-two-decimals',JSON.stringify(cells.slice(4))===JSON.stringify(['-1.20%','0.00%','2.57%']),{cells:cells.slice(4)},'合法十進位字串按兩位小數顯示。');}
    if(['negative-close','nonfinite-return','blank-return','boolean-close','boolean-return'].includes(name)){const cells=await page.locator('#query-result tbody tr').first().locator('td').allTextContents();await add('query.invalid-cell.'+name,cells.includes('—'),{cells},'非法數值該格顯示 —，其餘資料仍可查詢。');}
    if(name==='http-error'){
      await page.unroute(stockEndpoint);await page.locator('#load-stocks').click();await page.locator('#query-controls').waitFor({state:'visible'});
      await add('query.retry',await page.locator('#query-result tbody tr').count()===100,{},'第一次 stocks 503；移除注入後按重試，確認恢復。');
    }else await page.unroute(stockEndpoint);
  }
  // DOM textContent must preserve malicious names literally without executing markup.
  const canary='<img src=x onerror="window.__imapCanary=1">';
  await page.route(stockEndpoint,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({...base,stocks:[{...base.stocks[0],name:canary}]})}));
  await page.goto(url,{waitUntil:'load'});await page.locator('#load-stocks').click();await page.locator('#query-controls').waitFor({state:'visible'});
  const escaped=await page.locator('#query-result').innerText().then(t=>t.includes(canary))&&await page.locator('#query-result img').count()===0&&await page.evaluate(()=>!window.__imapCanary);
  await add('query.escape',escaped,{},'注入帶 img/onerror 的名稱，確認以文字顯示且不執行。');await page.unroute(stockEndpoint);
  const html=String(fixture.files['index.html']).replace('const X0=48',"throw Error('audit injection');const X0=48");
  await page.route('**/industry-map/current/',r=>r.fulfill({contentType:'text/html',body:html}));
  // Playwright routes the first redirect request, not a subsequent redirected navigation.
  await page.goto(new URL('current/',url).href,{waitUntil:'load'});await page.locator('#B1-chart').evaluate(n=>n.scrollIntoView({block:'center'}));await page.locator('#B1 .chart-error').waitFor();await settle(page);
  const isolated=await page.locator('#B1 .chart-error').count()===1;
  let other=true;for(const id of ['C1','D1','E1','F3','G2']){await revealChart(page,id);other&&=await page.locator('#'+id+' svg path,#'+id+' svg line,#'+id+' svg circle').count()>0;}
  await add('charts.isolated-failure',isolated&&other,{isolated,other},'只在 B1 繪圖函式注入 throw，確認可見錯誤卡且其他圖正常。');await page.unroute('**/industry-map/current/');
}

export async function v32Probes(page,url,fixture,add,contextOptions={}) {
 const endpoint='**/industry-map/current/',html=String(fixture.files['index.html']);
 for(const [name,init] of [
  ['no-intersection',"window.IntersectionObserver=undefined"],
  ['intersection-throws',"window.IntersectionObserver=function(){throw Error('injected API failure')}"],
  ['no-resize',"window.ResizeObserver=undefined"],
  ['resize-throws',"window.ResizeObserver=function(){throw Error('injected API failure')}"],
  ['no-fonts',"Object.defineProperty(document,'fonts',{value:undefined})"],
  ['E1-binding',"document.getElementById('parallel-picker').addEventListener=function(){throw Error('injected E1 binding')}"],
 ]){
  const errors=[];const listener=e=>errors.push(e.message);page.on('pageerror',listener);
  const body=html.replace(name==='E1-binding'?'<script>const DATA=':'<script>const CONFIG=',`<script>${init};</script>`+(name==='E1-binding'?'<script>const DATA=':'<script>const CONFIG='));
  await page.route(endpoint,r=>r.fulfill({contentType:'text/html',body}));await page.goto(new URL('current/',url).href);
  await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));
  const result=await page.evaluate(()=>['B1','C1','D1','E1','F3','G2'].map(id=>({id,content:!!document.querySelector('#'+id+' svg path,#'+id+' svg line,#'+id+' svg circle'),fallback:!!document.querySelector('#'+id+' .chart-error')})));
  await add('charts.fault.'+name,!errors.length&&result.every(r=>r.content||name==='E1-binding'&&r.id==='E1'&&r.fallback),{errors,result},'注入缺少／拋錯 API 或 E1 binding；beforeprint 靜態绘製，其餘卡照常。');
  page.off('pageerror',listener);await page.unroute(endpoint);
 }
 await page.goto(new URL('current/',url).href);await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));
 const content=await page.evaluate(()=>['B1','C1','D1','E1','F3','G2'].map(id=>!!document.querySelector('#'+id+' svg path,#'+id+' svg line,#'+id+' svg circle')));
 await add('charts.beforeprint-unscrolled',content.every(Boolean),{content},'未捲動至下方，先觸發 beforeprint，六張圖全部繪製。');
 const context=await page.context().browser().newContext({...contextOptions,javaScriptEnabled:false,viewport:{width:320,height:900}});
 const nojs=await context.newPage();await nojs.goto(url);
 const tables=await nojs.locator('.chart-text').evaluateAll(ns=>ns.map(n=>({visible:getComputedStyle(n).position==='static',text:n.textContent.trim().length})));
 await add('charts.noscript',tables.length===7&&tables.every(t=>t.visible&&t.text>0),{tables},'停用 JavaScript，七張圖文字表完整可見。');await context.close();
}
