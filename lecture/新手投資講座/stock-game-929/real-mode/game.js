const VIEW=document.body.dataset.view;
const API='/invest-class/game-929/real/api/';
const PLAYER_KEY='jcv.game-929-real.player';
const HOST_KEY='jcv.game-929-real.host';
const PHASE={lobby:'等候開場',main:'主力決定中',decision:'可以下單',settled:'本輪已結算',finished:'五輪結束・揭曉'};
const ORDER={buy:'買 1 張',sell:'賣 1 張',hold:'觀望'};
const TRUTH='價格是這家公司當年真實的下一交易日開盤；今天的任何選擇都改不了它。主力只能決定消息何時公布、放出幾張。';
const $=id=>document.getElementById(id);
const set=(id,value)=>{if($(id))$(id).textContent=value;};
const show=(id,value)=>{if($(id))$(id).hidden=!value;};
const fmt=value=>Number.isFinite(Number(value))?new Intl.NumberFormat('zh-TW',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)):'—';
const dollars=value=>Number.isFinite(Number(value))?`${new Intl.NumberFormat('zh-TW',{maximumFractionDigits:0}).format(Number(value))} 元`:'—';
const pct=value=>Number.isFinite(value)?`${value>0?'+':''}${value.toFixed(2)}%`:'—';
const storage=(kind,key,value)=>{try{if(value===undefined)return window[kind].getItem(key);if(value===null)window[kind].removeItem(key);else window[kind].setItem(key,value);return true;}catch{return value===undefined?null:false;}};
const node=(tag,className,text)=>{const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;};
let state=null,me=null,host=null,playerToken=storage('localStorage',PLAYER_KEY),hostToken=null,busy=false,polling=false,mainChoice={disclose:null,release:null};
// 回條只在換輪或換階段時清一次；同一階段內，伺服器回的錯誤訊息要留著給人看。
const receiptScope={};
function scopedReceipt(id){const key=`${state.round}:${state.phase}`;if(receiptScope[id]!==key){receiptScope[id]=key;set(id,'');}}

async function request(endpoint,{method='GET',token,body}={}){
  const response=await fetch(API+endpoint,{method,cache:'no-store',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const value=await response.json().catch(()=>({error:'連線失敗'}));
  if(!response.ok)throw Object.assign(Error(value.error??'連線失敗'),{status:response.status});
  return value;
}

function newsBlock(item){
  const box=node('div','news-item');
  const top=node('div');
  if(item.delayed)top.append(node('span','news-flag',`延後公布：這則屬於第 ${item.stage} 階段`));
  const tags=node('span','tags');for(const tag of item.factors??[])tags.append(node('span','tag',tag));top.append(tags);
  box.append(top,node('h3','',item.headline),node('p','',item.body));
  return box;
}

function renderNews(){
  const holder=$('news');if(!holder)return;holder.replaceChildren();
  if(state.phase==='lobby'){holder.append(node('p','empty-news','開局後，第 1 階段的消息會出現在這裡。'));return;}
  if(state.phase==='main'){holder.append(node('p','empty-news','主力正在決定：這一階段的消息現在公布，還是延後一輪。'));return;}
  const current=state.news.filter(item=>item.shownInStage===state.round);
  if(!current.length)holder.append(node('p','empty-news','這一階段，你沒有收到新消息。'));
  for(const item of current)holder.append(newsBlock(item));
}

function renderSupply(){
  if(state.phase==='decision'&&state.supply)set('supply',`本輪可買 ${state.supply.available} 張（主力放出 ${state.supply.release}＋市場池 ${state.supply.pool}）`);
  else set('supply','');
}

function renderResult(){
  const holder=$('result');if(!holder)return;holder.replaceChildren();
  if(!['settled','finished'].includes(state.phase))return;
  const row=state.history.find(item=>item.round===state.round);if(!row)return;
  holder.append(node('p','prompt',`成交價（下一交易日開盤）${fmt(row.open)} 元；記帳（同日收盤）${fmt(row.close)} 元`));
  const l=row.lottery;
  holder.append(node('p','',l.oversubscribed?`${l.buyers} 人想買、只有 ${l.supply} 張：抽籤，上一輪沒抽中的人優先。${l.filled} 人買到。`:`${l.buyers} 人想買、${l.supply} 張可賣：想買的都買到。`));
  if(l.sellers)holder.append(node('p','hint',`${l.sellers} 人賣回市場池。`));
  for(const lesson of row.lessons)holder.append(node('p','lesson',`第 ${lesson.stage} 階段消息：${lesson.text}`));
}

function renderHistory(){
  const list=$('history');if(!list)return;list.replaceChildren();
  for(const row of state.history){const l=row.lottery;list.append(node('li','',`第 ${row.round} 階段｜開盤 ${fmt(row.open)}・收盤 ${fmt(row.close)}｜${l.buyers} 人想買、${l.filled} 人買到${l.oversubscribed?'（抽籤）':''}・${l.sellers} 人賣出`));}
  if(!list.children.length)list.append(node('li','','尚未有結算。'));
}

function renderCommon(){
  set('stock-name',state.name);
  set('stage-label',state.phase==='lobby'?'準備開場':state.phase==='finished'?`揭曉：${state.name} ${state.ticker}`:`第 ${state.round} / 5 階段`);
  set('phase-label',PHASE[state.phase]);set('price',fmt(state.price));set('price-label',state.priceLabel);
  set('change',state.previousMark!==null?`距上一輪 ${state.gapSessions} 個交易日：${fmt(state.previousMark)} → ${fmt(state.price)} 元（${pct(state.changePct)}）。持股隨股價變動；觀望不扣次數。`:'');
  set('truth',TRUTH);set('player-count',state.playerCount);
  renderNews();renderSupply();renderResult();renderHistory();renderReveal();
}

function renderReveal(){
  const finished=state.phase==='finished'&&state.reveal;show('reveal',Boolean(finished));if(!finished)return;
  const r=state.reveal;
  set('reveal-title',`揭曉：${state.name}（${state.ticker}），${r.stages[0].knownReference.date} 至 ${r.finalMark.date}`);
  set('reveal-truth',`你們控制的是消息揭露的時間與市場上的張數；價格是當年證交所的真實成交價，不受今天任何選擇影響。消息與股價同時出現，不代表消息造成漲跌。最後記帳：${r.finalMark.date} 收盤 ${fmt(r.finalMark.close)} 元。`);
  const body=$('reveal-stages');body.replaceChildren();
  for(const stage of r.stages){
    const tr=node('tr');tr.append(node('td','',String(stage.stage)),node('td','',stage.publishedAt.replace('T',' ').slice(0,16)));
    const title=node('td');const link=document.createElement('a');link.href=stage.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent=stage.headline;title.append(link,node('div','hint',stage.reveal.text));tr.append(title);
    tr.append(node('td','',`${stage.execution.date}｜開 ${fmt(stage.execution.open)}・收 ${fmt(stage.mark.close)}`));body.append(tr);
  }
  const m=r.main;
  set('reveal-main',`主力是「${m.nickname??'—'}」：賣出 ${m.soldLots} 張${m.averagePrice!==null?`，均價 ${fmt(m.averagePrice)} 元`:''}；任務（至少 ${m.target} 張）${m.targetMet?'達成':'未達成'}，手上剩 ${m.lotsLeft} 張。${r.proxiedStages.length?`第 ${r.proxiedStages.join('、')} 階段由講者代理。`:''}`);
  const delayed=$('reveal-delayed');delayed.replaceChildren();
  for(const row of r.delayed)delayed.append(node('li','',`第 ${row.stage} 階段的消息被延到第 ${row.publishedInStage} 階段；它原本在 ${row.originalPublishedAt.replace('T',' ').slice(0,16)} 就已公開。`));
  if(!r.delayed.length)delayed.append(node('li','','主力這場沒有延後任何消息。'));
  const lotteries=$('reveal-lotteries');lotteries.replaceChildren();
  for(const row of r.lotteries)lotteries.append(node('li','',`第 ${row.stage} 階段：${row.supply} 張，抽籤順序 ${row.order.join('、')}${row.priority.length?`（優先：${row.priority.join('、')}）`:''}`));
  if(!r.lotteries.length)lotteries.append(node('li','','這場沒有需要抽籤的回合。'));
  const board=$('reveal-board');board.replaceChildren();
  for(const row of r.leaderboard){const tr=node('tr');for(const text of [String(row.rank),row.nickname,dollars(row.wealth),pct(row.returnPct),`${row.lots} 張`,`${row.lotteryWon}／${row.lotteryLost}`])tr.append(node('td','',text));board.append(tr);}
  renderChart(r);
}

let chartSignature='';
function renderChart(r){
  const holder=$('price-chart');if(!holder)return;
  const bars=(r.priceHistory?.bars??[]).filter(b=>/^\d{4}-\d{2}-\d{2}$/.test(b.date)&&['open','high','low','close'].every(k=>Number.isFinite(b[k])&&b[k]>0));
  const signature=`${bars.length}:${bars[0]?.date}:${bars.at(-1)?.date}`;if(signature===chartSignature)return;chartSignature=signature;
  holder.replaceChildren();const events=$('chart-events');events.replaceChildren();
  if(!bars.length){holder.textContent='沒有可顯示的日線資料。';return;}
  const ns='http://www.w3.org/2000/svg';
  const el=(tag,attrs,text)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs??{}))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;};
  const width=1200,height=480,left=64,right=24,top=46,priceBottom=330,volTop=360,volBottom=430,plotWidth=width-left-right;
  const min=Math.min(...bars.map(b=>b.low)),max=Math.max(...bars.map(b=>b.high)),padding=(max-min)*.06||max*.05;
  const rawStep=(max-min+padding*2)/4,scale=10**Math.floor(Math.log10(rawStep)),step=([1,2,5,10].find(n=>n*scale>=rawStep)??10)*scale;
  const low=Math.max(0,Math.floor((min-padding)/step)*step),high=Math.ceil((max+padding)/step)*step;
  const x=i=>left+(i+.5)*plotWidth/bars.length,y=v=>top+(high-v)/(high-low)*(priceBottom-top),w=Math.max(1.1,Math.min(10,plotWidth/bars.length*.64));
  const svg=el('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':`${state.name} ${bars[0].date} 至 ${bars.at(-1).date} 證交所真實日 K 線，紅漲綠跌`});
  for(let i=0;i<=4;i++){const v=low+(high-low)*i/4,py=y(v);svg.append(el('line',{x1:left,x2:width-right,y1:py,y2:py,stroke:'#dde0d5'}));svg.append(el('text',{x:left-10,y:py+5,'text-anchor':'end',fill:'#69776c','font-size':14,'font-family':'monospace'},v.toFixed(0)));}
  const maxVol=Math.max(1,...bars.map(b=>Number.isFinite(b.volumeShares)?b.volumeShares:0));
  bars.forEach((b,i)=>{const color=b.close>=b.open?'#b7482d':'#397964',px=x(i);svg.append(el('line',{x1:px,x2:px,y1:y(b.high),y2:y(b.low),stroke:color,'stroke-width':1.1}));svg.append(el('rect',{x:px-w/2,y:y(Math.max(b.open,b.close)),width:w,height:Math.max(1.5,Math.abs(y(b.open)-y(b.close))),fill:color}));const vh=(Number.isFinite(b.volumeShares)?b.volumeShares:0)/maxVol*(volBottom-volTop);svg.append(el('rect',{x:px-w/2,y:volBottom-vh,width:w,height:vh,fill:color,opacity:.4}));});
  for(const i of new Set([0,Math.floor(bars.length/2),bars.length-1]))svg.append(el('text',{x:x(i),y:height-16,'text-anchor':i===0?'start':i===bars.length-1?'end':'middle',fill:'#69776c','font-size':14,'font-family':'monospace'},bars[i].date));
  for(const stage of r.stages){const i=bars.findIndex(b=>b.date===stage.execution.date);if(i<0)continue;const px=x(i);svg.append(el('line',{x1:px,x2:px,y1:top-6,y2:volBottom,stroke:'#92744a','stroke-dasharray':'4 5',opacity:.75}));svg.append(el('circle',{cx:px,cy:top-20,r:12,fill:'#203b34'}));svg.append(el('text',{x:px,y:top-15,'text-anchor':'middle',fill:'#fffdf4','font-size':14,'font-family':'monospace'},stage.stage));events.append(node('span','',`第 ${stage.stage} 階段成交日 ${stage.execution.date}`));}
  const fi=bars.findIndex(b=>b.date===r.finalMark.date);if(fi>=0)svg.append(el('circle',{cx:x(fi),cy:y(bars[fi].close),r:6,fill:'#fffdf4',stroke:'#bf4b2d','stroke-width':3}));
  holder.append(svg);
  set('chart-title',`真實日 K：${bars[0].date} 至 ${bars.at(-1).date}，共 ${bars.length} 個交易日`);
  set('chart-caption','證交所 STOCK_DAY 未還原日價與成交股數；紅漲綠跌。編號是五個階段的成交日，圈點是最後記帳日。');
}

function renderPlayer(){
  show('join-panel',!me);show('game-panel',Boolean(me));if(!me)return;
  show('main-panel',me.isMain);show('retail-panel',!me.isMain);
  if(me.isMain)renderMain();else renderRetail();
}

function renderMain(){
  const m=me.main;set('main-lots',m.lots);set('main-sold',m.soldLots);set('main-avg',m.averagePrice===null?'—':`${fmt(m.averagePrice)} 元`);set('main-delays',m.delaysLeft);
  const deciding=state.phase==='main'&&!m.decision;show('main-decide',deciding);
  if(deciding){
    const box=$('main-private');box.replaceChildren();if(m.privateNews)box.append(newsBlock(m.privateNews));
    set('main-pending',m.pendingNews?`你上一階段延後的「${m.pendingNews.headline}」這一階段會自動公布。`:'');
    if(mainChoice.release!==null&&mainChoice.release>m.maxRelease)mainChoice.release=null;
    if(mainChoice.disclose==='delay'&&!m.canDelay)mainChoice.disclose=null;
    document.querySelectorAll('[data-disclose]').forEach(b=>{b.classList.toggle('selected',mainChoice.disclose===b.dataset.disclose);b.disabled=busy||(b.dataset.disclose==='delay'&&!m.canDelay);});
    document.querySelectorAll('[data-release]').forEach(b=>{b.classList.toggle('selected',mainChoice.release===Number(b.dataset.release));b.disabled=busy||Number(b.dataset.release)>m.maxRelease;});
    $('main-submit').disabled=busy||!mainChoice.disclose||mainChoice.release===null;
    scopedReceipt('main-receipt');
  }else if(m.decision){
    set('main-receipt',`第 ${state.round} 階段已決定：${m.decision.disclose==='publish'?'公布':'延後'}，放出 ${m.decision.release} 張${m.decision.decidedBy==='host'?'（講者代理）':''}。`);
  }
}

function renderRetail(){
  set('my-name',me.nickname);set('wealth',dollars(me.wealth));set('cash',dollars(me.cash));set('lots',`${me.lots} 張`);set('actions-left',`${me.actionsLeft} 次`);show('priority',me.priority);
  show('order-panel',state.phase==='decision');
  for(const b of document.querySelectorAll('[data-order]')){const a=b.dataset.order;b.classList.toggle('selected',me.order===a);b.disabled=busy||(a!=='hold'&&me.actionsLeft===0)||(a==='sell'&&me.lots===0);}
  scopedReceipt('order-receipt');
  if(state.phase==='decision'){if(me.order)set('order-receipt',`本輪已選：${ORDER[me.order]}；老師結算前可改。`);}
  else if(['settled','finished'].includes(state.phase)){
    const t=me.trades.filter(row=>row.round===state.round).at(-1);
    set('order-receipt',state.phase==='finished'?'':!t?'本輪觀望。':t.filled?`本輪${ORDER[t.action]}成交，價格 ${fmt(t.price)} 元。`:`本輪${ORDER[t.action]}沒有成交：${t.reason}；不扣次數。`);
  }
  show('my-review',state.phase==='finished');
  if(state.phase==='finished'){const list=$('my-trades');list.replaceChildren();for(const t of me.trades)list.append(node('li','',`第 ${t.round} 階段（${t.date}）${ORDER[t.action]}：${t.filled?`成交 ${fmt(t.price)} 元`:`未成交（${t.reason}）`}`));if(!list.children.length)list.append(node('li','','這場沒有下過買賣單。'));}
}

function renderHost(){
  const h=host??{};set('host-main-name',h.mainNickname??'尚未抽出');
  const l=h.ledger;set('host-ledger',l?`張數：主力 ${l.mainLots}｜市場池 ${l.pool}｜散戶合計 ${l.playerLots}｜總計 ${l.total}`:'');
  const o=h.orders;set('host-orders',o?`本輪：買 ${o.buy}・賣 ${o.sell}・觀望 ${o.hold}・未按 ${o.none}`:'');
  const phase=state.phase;
  show('draw',phase==='lobby'&&!state.mainDrawn);show('start',phase==='lobby'&&state.mainDrawn);show('proxy',phase==='main'&&!state.mainDecided);
  show('settle',phase==='decision');show('next',phase==='settled'&&state.round<5);show('finish',phase==='settled'&&state.round===5);show('reopen',phase==='settled'&&Boolean(h.canReopen));
  show('host-private',phase==='main'&&Boolean(h.privateNews));
  set('host-next-hint',phase==='finished'?'五輪已結束。要再玩一場，請用最下方「重新開局」。':phase==='lobby'&&!state.mainDrawn?'等大家加入後抽主力；至少要兩人。':'');
  const box=$('host-private-news');if(box){box.replaceChildren();if(h.privateNews)box.append(newsBlock(h.privateNews));}
  for(const id of ['draw','start','proxy','settle','next','finish','reopen','reset'])if($(id))$(id).disabled=busy;
}

function renderProjection(){
  show('join',state.phase==='lobby');set('main-status',state.mainDrawn?'主力已抽出（身分保密）':'主力尚未抽出');
  set('submitted',state.phase==='decision'?`已下單 ${state.submittedCount} / ${state.playerCount} 人；沒按就觀望`:state.phase==='main'?'主力決定中…':'');
}

function render(){if(!state)return;renderCommon();if(VIEW==='player')renderPlayer();if(VIEW==='host')renderHost();if(VIEW==='projection')renderProjection();}
function accept(value){if(value.state)state=value.state;if('me'in value)me=value.me;if(VIEW==='host'&&value.ledger)host=value;render();}

async function refresh(){
  if(polling||busy)return;polling=true;
  try{
    if(VIEW==='player'&&playerToken){
      try{accept(await request('me',{token:playerToken}));}
      catch(error){if(error.status===401){playerToken=null;me=null;storage('localStorage',PLAYER_KEY,null);accept({state:await request('state')});}else throw error;}
    }else if(VIEW==='host'){if(!hostToken){set('connection','請用講者的私人主持連結開啟本頁。');return;}accept(await request('host',{token:hostToken}));}
    else accept({state:await request('state')});
    set('connection','');
  }catch(error){set('connection',`連線暫時中斷：${error.message}`);}finally{polling=false;}
}

async function act(endpoint,body,token,receipt='connection'){
  if(busy)return false;busy=true;render();set(receipt,'送出中…');
  try{const value=await request(endpoint,{method:'POST',body,token});accept(value);set(receipt,'已送出。');return true;}
  catch(error){set(receipt,error.message);return false;}
  finally{busy=false;await refresh();render();}
}

if(VIEW==='host'){
  const fragment=new URLSearchParams(location.hash.slice(1)).get('token');
  if(fragment){hostToken=fragment;storage('sessionStorage',HOST_KEY,hostToken);history.replaceState(null,'',location.pathname+location.search);}else hostToken=storage('sessionStorage',HOST_KEY);
  const hostAct=(action,extra={})=>act('host/action',{action,expectedRound:state.round,expectedPhase:state.phase,...extra},hostToken);
  $('draw').addEventListener('click',()=>hostAct('draw'));
  $('start').addEventListener('click',()=>hostAct('start'));
  $('proxy').addEventListener('click',()=>{if(confirm('代理主力：這一階段照原時序公布消息、放出 0 張。確定？'))hostAct('proxy');});
  $('settle').addEventListener('click',()=>hostAct('settle'));
  $('next').addEventListener('click',()=>hostAct('next'));
  $('finish').addEventListener('click',()=>hostAct('finish'));
  $('reopen').addEventListener('click',()=>{if(confirm('撤回本輪結算？全班本輪交易還原、選擇清空，要重新下單並重新抽籤；每輪只能一次。'))hostAct('reopen',{confirm:true});});
  $('reset').addEventListener('click',()=>{if(prompt('重新開局會清除本場所有玩家與交易。請輸入「重新開局」確認：')==='重新開局')hostAct('reset',{confirm:'重新開局'});});
}
if(VIEW==='player'){
  $('join-form').addEventListener('submit',async event=>{event.preventDefault();if(busy)return;busy=true;set('connection','加入中…');try{const value=await request('join',{method:'POST',body:{nickname:$('nickname').value.trim()}});playerToken=value.token;storage('localStorage',PLAYER_KEY,playerToken);accept(value);set('connection','');}catch(error){set('connection',error.message);}finally{busy=false;render();}});
  document.querySelectorAll('[data-order]').forEach(b=>b.addEventListener('click',()=>{if(state&&playerToken)act('order',{round:state.round,action:b.dataset.order},playerToken,'order-receipt');}));
  document.querySelectorAll('[data-disclose]').forEach(b=>b.addEventListener('click',()=>{mainChoice.disclose=b.dataset.disclose;render();}));
  document.querySelectorAll('[data-release]').forEach(b=>b.addEventListener('click',()=>{mainChoice.release=Number(b.dataset.release);render();}));
  $('main-submit').addEventListener('click',async()=>{if(!state||!mainChoice.disclose||mainChoice.release===null)return;const ok=await act('main',{round:state.round,disclose:mainChoice.disclose,release:mainChoice.release},playerToken,'main-receipt');if(ok)mainChoice={disclose:null,release:null};});
}
refresh();setInterval(refresh,1200);
