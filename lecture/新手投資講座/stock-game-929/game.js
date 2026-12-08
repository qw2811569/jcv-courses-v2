const VIEW=document.body.dataset.view;
const BASE='/invest-class/game-929/';
const API=BASE+'api/';
const PLAYER_KEY='jcv.stock-game-929.player';
const HOST_KEY='jcv.stock-game-929.host';
const ALLOCATION={full:'全倉',half:'半倉',buyQuarter:'買 ¼',sellQuarter:'賣 ¼',cash:'空手',hold:'維持'};
const PHASE={lobby:'等候開場',decision:'可以選擇',settled:'本回已結算',finished:'六回合結束'};
const $=id=>document.getElementById(id);
const set=(id,value)=>{if($(id))$(id).textContent=value;};
const show=(id,yes)=>{if($(id))$(id).hidden=!yes;};
const fmt=value=>Number.isFinite(Number(value))?new Intl.NumberFormat('zh-TW',{maximumFractionDigits:0}).format(Number(value)):'—';
const pct=value=>typeof value==='number'&&Number.isFinite(value)?`${value>0?'+':''}${value.toFixed(2)}%`:'—';
let state=null,me=null,playerToken=null,hostToken=null,busy=false,reading=false,stopped=false,choiceError=null,hostJudgmentCount=0;
function storageRead(kind,key){try{return window[kind].getItem(key);}catch{return null;}}
function storageWrite(kind,key,value){try{value===null?window[kind].removeItem(key):window[kind].setItem(key,value);return true;}catch{return false;}}
function message(id,text,error=false){set(id,text);if($(id))$(id).dataset.error=String(error);}
function connect(text,error=false){set('connection',text);if($('connection'))$('connection').dataset.status=error?'error':'ok';}
function pageError(text){set('page-error',text);show('page-error',Boolean(text));}
function safeUrl(value){try{const u=new URL(value,location.href);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}}
async function request(endpoint,{method='GET',body,token}={}){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
  try{
    const headers={Accept:'application/json'};if(body)headers['Content-Type']='application/json';if(token)headers.Authorization='Bearer '+token;
    const res=await fetch(API+endpoint,{method,headers,body:body?JSON.stringify(body):undefined,signal:controller.signal,cache:'no-store',credentials:'same-origin'});
    let data;try{data=await res.json();}catch{throw Object.assign(new Error('市場暫時沒有回應，請稍後再試。'),{status:res.status});}
    if(!res.ok)throw Object.assign(new Error(typeof data.error==='string'?data.error:'送出失敗，請再試一次。'),{status:res.status});
    return data;
  }catch(error){if(error.name==='AbortError'||error instanceof TypeError)throw new Error('連線中斷，尚未確認送出。請等恢復連線後再試。');throw error;}
  finally{clearTimeout(timeout);}
}
function accept(data){
  const next=data.state??data;
  if(typeof next?.phase!=='string')return;
  if(state&&typeof next.revision==='number'&&next.revision<state.revision)return;
  const enteringFinished=next.phase==='finished'&&state?.phase!=='finished';
  if(state&&(state.round!==next.round||state.phase!==next.phase))choiceError=null;
  state=next;if(data.player)me=data.player;if(typeof data.judgmentCount==='number')hostJudgmentCount=data.judgmentCount;
  render();
  if(VIEW==='projection'&&enteringFinished)requestAnimationFrame(()=>($('chart-panel')?.hidden?$('podium-panel'):$('chart-panel'))?.scrollIntoView({block:'start',behavior:'smooth'}));
}
async function refresh(){
  if(reading||stopped)return;reading=true;
  try{
    const endpoint=VIEW==='host'?'host':VIEW==='player'&&playerToken?'me':'state';
    accept(await request(endpoint,{token:VIEW==='host'?hostToken:playerToken}));
    connect('已連線・市場狀態自動更新');
  }catch(error){
    if(error.status===401&&VIEW==='player'&&playerToken){
      playerToken=null;me=null;storageWrite('localStorage',PLAYER_KEY,null);show('player-panel',false);show('join-panel',true);
      pageError('這場遊戲已重新開局，請重新領取交易單。');
      try{accept(await request('state'));}catch{}
    }else if(error.status===401&&VIEW==='host'){
      stopped=true;pageError('這個主持連結已失效。請重新開啟本場專用的主持網址。');
    }
    connect(error.message,true);
  }finally{reading=false;}
}
function render(){
  if(!state)return;
  document.body.dataset.phase=state.phase;
  document.body.dataset.judgmentOpen=String(Boolean(state.judgmentOpen));
  const active=state.phase==='decision';
  set('round-label',state.round?`第 ${String(state.round).padStart(2,'0')} 回合 / ${state.roundCount??6}`:'100 萬元・六次選擇');
  set('phase-label',PHASE[state.phase]??'市場更新中');
  set('player-count',`${state.playerCount??0} 人`);set('joined-count',fmt(state.playerCount??0));set('submitted-count',fmt(state.submittedCount??0));
  set('pending-count',fmt(Math.max(0,(state.playerCount??0)-(state.submittedCount??0))));
  renderNews();renderRanks();renderMarket();renderComeback();renderAwards();renderChart();show('join-qr-panel',state.phase==='lobby');show('final-nav',state.phase==='finished');show('final-summary',state.phase==='finished');
  const disclosed=state.phase==='finished',stock=disclosed?`${state.ticker??''}・${state.name??'標的揭曉'}`:'A 航商';
  set('stock-name',stock);set('stock-code',disclosed?state.ticker??'—':'A');
  if(VIEW==='projection'){const subtitle=document.querySelector('.wordmark span');if(subtitle)subtitle.textContent=stock+'・六回合市場實驗';}
  document.title=`${VIEW==='host'?'場控':VIEW==='projection'?'全班市場':'我的交易單'}｜${stock}六回合`;
  if(disclosed){const ids=state.awards?.profitKingIds??[],kings=(state.leaderboard??[]).filter(p=>ids.includes(p.id));set('final-summary',`六回合結束${kings.length?`・${kings.length>1?'並列':''}獲利王 ${kings.map(p=>`${p.nickname}：${fmt(p.wealth)} 元`).join('、')}`:''}。接著回看走勢與每一次選擇。`);}
  const grid=document.querySelector('.projector-grid');if(grid)grid.hidden=state.phase==='lobby';
  if(VIEW==='host')renderHost();
  if(VIEW==='player'){
    show('join-panel',!playerToken);show('player-panel',Boolean(playerToken&&me));
    if($('join-button'))$('join-button').disabled=busy||state.phase==='finished';
    if(!playerToken&&state.phase==='finished')pageError('這場遊戲已結束；等老師開新場後再加入。');
    if(me){
      set('player-name',me.nickname);set('asset',fmt(me.wealth));set('cash',fmt(me.cash));set('shares',fmt(me.shares));set('return',pct(me.returnPct));
      if($('return'))$('return').className=me.returnPct>0?'positive':me.returnPct<0?'negative':'';
      set('my-rank',me.eligibleForRanking===false?'體驗席':me.rank?`#${me.rank}`:'結算後公布');
      const lastSettlement=state.settlements?.at(-1);
      set('valuation-caption',me.eligibleForRanking===false?'中途加入可體驗操作，不列本場獲利王排名。':state.phase==='finished'?'最後總資產＝現金＋持股市值。':active?'按消息日收盤計算；本回選擇尚未成交。':lastSettlement?`本回 ${lastSettlement.execution.open.toFixed(2)} 元開盤成交，以 ${lastSettlement.mark.close.toFixed(2)} 元收盤計算資產。`:'依本回已公布收盤價計算。');
      document.querySelectorAll('[data-allocation]').forEach(button=>{button.disabled=!active||busy;button.setAttribute('aria-pressed',String(button.dataset.allocation===me.order));});
      set('order-state',active?'開放中':state.phase==='finished'?'已結束':'尚未開放');
      const lastTrade=me.tradeHistory?.at(-1);
      const tradedShares=lastTrade?.sharesDelta>0?`買進 ${fmt(lastTrade.sharesDelta)} 股`:lastTrade?.sharesDelta<0?`賣出 ${fmt(-lastTrade.sharesDelta)} 股`:'沒有成交';
      if(!busy)message('order-receipt',active?(me.order?`已收到：${ALLOCATION[me.order]??me.order}。老師鎖定前都可改選。`:'沒按，也會維持目前部位。'):state.phase==='settled'?`本回已結算${lastTrade?`：${ALLOCATION[lastTrade.allocation]??'維持'}，${tradedShares}`:''}。`:'等待老師開啟回合。');
      show('judgment-panel',Boolean(state.judgmentOpen));
      show('quick-judgment',Boolean(state.judgmentOpen));
      message('quick-judgment-status',me.judgment?`已答：${me.judgment==='true'?'可信':me.judgment==='false'?'誤傳':'尚待查證'}`:'未作答');
      document.querySelectorAll('[data-judgment]').forEach(button=>{button.disabled=!state.judgmentOpen||busy;button.setAttribute('aria-pressed',String(button.dataset.judgment===me.judgment));});
      if(me.judgment)message('judgment-receipt',`已記下：${me.judgment==='true'?'可信':me.judgment==='false'?'誤傳':'尚待查證'}。答案等揭曉。`);
      if(choiceError){message(choiceError.receipt,choiceError.text,true);if(choiceError.receipt==='judgment-receipt')message('quick-judgment-status',choiceError.text,true);}
      show('final-panel',state.phase==='finished');
      const kings=state.awards?.profitKingIds??[];
    if(state.phase==='finished'){
      const fact=(state.awards?.factCheckIds??[]).includes(me.id);
      const comeback=(state.awards?.comebackKingIds??[]).includes(me.id);
      set('final-copy',(kings.includes(me.id)?`你是本場${kings.length>1?'並列':''}獲利王！`:'最後總資產＝現金＋持股市值。')+(comeback?'你也拿到逆轉獎：第 4–6 回合的報酬領先。':'')+(fact?'你拿到看穿誤傳獎：六回合都有選擇，並答對查證題。':'')+'回頭看六張交易單：哪一次選擇改變了結果？');
    }
    }
  }
}
function renderNews(){
  const information=state.information;
  if(!information){set('news-title',VIEW==='projection'?'同一檔股票，六次不同的選擇。':'先等等，市場還沒開。');set('news-body','100 萬元虛擬資金。老師開場後，先看消息，再選持股比重。');set('news-date','');}
  else{set('news-title',information.headline??'本回消息');set('news-body',information.body??'');const stamp=String(information.publishedAt??'');if(state.phase==='finished'&&/^\d{4}-\d{2}-\d{2}/.test(stamp)){const date=new Date(stamp.includes('T')?stamp:stamp+'T00:00:00+08:00');set('news-date',Number.isNaN(date.getTime())?stamp.slice(0,10):stamp.slice(0,10).replaceAll('-','.')+'（'+new Intl.DateTimeFormat('zh-TW',{weekday:'short',timeZone:'Asia/Taipei'}).format(date)+'）');}else set('news-date',stamp);}
  const source=$('news-source');if(source)source.replaceChildren();
  const settlement=state.settlements?.at(-1);
  const reveal=state.phase==='finished'?state.reveals?.at(-1):state.phase==='settled'?settlement?.reveal:null;
  if(['settled','finished'].includes(state.phase)&&source){
    const factors=reveal?.factors??settlement?.factors??information?.factors??[];
    if(factors.length){const tags=document.createElement('div');tags.className='factor-tags';for(const factor of factors){const tag=document.createElement('span');tag.textContent=factor;tags.append(tag);}source.append(tags);}
    const evidence=reveal?.evidence??reveal?.summary??settlement?.evidence;
    if(evidence){const line=document.createElement('p');line.className='evidence-line';line.textContent=typeof evidence==='string'?evidence:evidence.text??'';source.append(line);}
    const sources=reveal?.sources??settlement?.sources??(reveal?.sourceUrl?[{url:reveal.sourceUrl,label:'本回來源'}]:[]);
    for(const record of sources.slice(0,2)){const url=safeUrl(typeof record==='string'?record:record.url);if(!url)continue;const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=typeof record==='string'?'查閱來源 ↗':`${record.label??record.title??'查閱來源'} ↗`;source.append(a);}
  }
  let text='';
  if(['settled','finished'].includes(state.phase)){
    const rumor=state.phase==='finished'?state.reveals?.find(x=>x.rumorVerdict):reveal;
    if(rumor?.rumorVerdict)text=(rumor.rumorVerdict==='fake'?'查證揭曉：這則解讀是誤傳。':'查證揭曉：這則消息可信。')+' '+(rumor.text??rumor.explanation??'');
    else if(reveal?.text)text=reveal.text;
  }
  set('news-status',text);show('news-status',Boolean(text));
}
function renderRanks(){
  const list=$('rank-list');if(!list)return;list.replaceChildren();
  const rows=state.leaderboard??[];
  if(!rows.length){const row=document.createElement('li');row.className='empty-rank';row.textContent=state.phase==='lobby'?'大家加入後，一起從 100 萬元開始。':state.phase==='decision'?'先獨立做決定，結算後再看排名。':'目前還沒有可公布的名次。';list.append(row);return;}
  for(const row of rows.slice(0,VIEW==='projection'?5:50)){
    const li=document.createElement('li');li.dataset.self=String(me?.id===row.id);
    for(const [cls,text] of [['rank-number',row.rank?String(row.rank).padStart(2,'0'):'—'],['rank-name',row.nickname],['rank-return',pct(row.returnPct)]]){const span=document.createElement('span');span.className=cls;span.textContent=text;li.append(span);}
    list.append(li);
  }
}
function renderMarket(){
  const settled=state.settlements?.at(-1);
  const showExecution=state.phase==='settled'&&settled;
  set('market-price-label',state.phase==='finished'?'最後結算價':showExecution?'本回實際開盤成交價':'消息日收盤（成交前最後價）');
  const price=state.phase==='finished'?state.finalMark?.close:showExecution?settled.execution?.open:state.knownReference?.close??state.currentPrice;
  set('market-price',typeof price==='number'?price.toFixed(2):'—');
  const decision=state.phase==='decision',previous=typeof state.previousPrice==='number'?state.previousPrice:state.round>1?settled?.mark?.close:null,current=state.knownReference?.close;
  show('price-context',decision);show('previous-price-label',decision&&typeof previous==='number');show('previous-price',decision&&typeof previous==='number');show('price-arrow',decision&&typeof previous==='number');
  set('previous-price',typeof previous==='number'?previous.toFixed(2):'');set('known-price',typeof current==='number'?current.toFixed(2):'—');
  const change=typeof previous==='number'&&previous>0&&typeof current==='number'?(current/previous-1)*100:null;
  set('price-change',change===null?'':pct(change));if($('price-change'))$('price-change').className=change>0?'positive':change<0?'negative':'';
  const marketCell=$('market-price')?.parentElement;if(marketCell)marketCell.hidden=decision;
  if(VIEW==='projection'&&$('submitted-count'))$('submitted-count').parentElement.hidden=!decision;
  set('projection-note',state.phase==='finished'?'先判斷故事真偽，再看價格是否已反映。接下來，用三把尺與持倉看板把想法算清楚。':showExecution?`開盤成交後，以本回收盤 ${settled.mark?.close?.toFixed(2)??'—'} 元計算資產。先看看你的選擇帶來什麼結果。`:'全倉／半倉／買 ¼／賣 ¼／空手／維持。沒按就維持，下一個可交易日開盤成交。');
}
function renderComeback(){
  const list=$('comeback-list');if(!list)return;show('comeback-panel',state.round>=4);
  set('comeback-basis','第 4 回開盤時，大家的部位等比例換成同一個起點；只比後三回。獲利王另看實際總資產。');
  list.replaceChildren();const rows=state.comebackLeaderboard??[];
  if(!rows.length){const li=document.createElement('li');li.className='empty-rank';li.textContent='本回結算後更新。前半場落後，後三回仍有逆轉獎可拚。';list.append(li);return;}
  for(const row of rows.slice(0,VIEW==='projection'?3:50)){const li=document.createElement('li');li.dataset.self=String(me?.id===row.id);for(const [cls,text] of [['rank-number',row.rank?String(row.rank).padStart(2,'0'):'—'],['rank-name',row.nickname],['rank-return',pct(row.comebackPct)]]){const span=document.createElement('span');span.className=cls;span.textContent=text;li.append(span);}list.append(li);}
}
function renderAwards(){
  show('podium-panel',state.phase==='finished');
  const list=$('podium-list');if(!list||state.phase!=='finished')return;list.replaceChildren();
  for(const person of state.topThree??[]){
    const card=document.createElement('article');card.className='podium-card';
    const place=document.createElement('p');place.className='podium-position';place.textContent=person.rank===1?'本場獲利王 · NO. 1':`NO. ${person.rank}`;
    const name=document.createElement('h3');name.textContent=person.nickname;
    const final=state.leaderboard?.find(r=>r.id===person.id);
    const score=document.createElement('p');score.className='podium-return';score.textContent=`${fmt(final?.wealth)} 元`;
    const detail=document.createElement('p');detail.className='podium-detail';detail.textContent=`報酬 ${pct(final?.returnPct)}｜現金 ${fmt(final?.cash)} 元＋${fmt(final?.shares)} 股 × ${state.finalMark?.close??'—'} 元`;
    const moves=document.createElement('ol');for(const trade of person.tradeHistory??[]){const item=document.createElement('li');item.textContent=`第 ${trade.round} 回：${ALLOCATION[trade.allocation]??'維持'}`;moves.append(item);}
    card.append(place,name,score,detail,moves);list.append(card);
  }
  const factIds=state.awards?.factCheckIds??[],names=(state.leaderboard??[]).filter(p=>factIds.includes(p.id)).map(p=>p.nickname);
  set('fact-awards',names.length?`看穿誤傳獎：${names.join('、')}。六回合都有明確選擇，並答對最後查證題。`:'看穿誤傳獎：本場沒有同時完成六回合選擇並答對查證題的學員。');
  const comebackIds=state.awards?.comebackKingIds??[],comebackNames=(state.leaderboard??[]).filter(p=>comebackIds.includes(p.id)).map(p=>p.nickname);
  set('comeback-awards',comebackNames.length?`逆轉獎${comebackNames.length>1?'（並列）':''}：${comebackNames.join('、')}。第 4 回開盤時等比例重算；按維持會沿用各人原本部位。若只有一份實體獎，先給不在獲利王前三名的人，仍並列就現場抽籤。`:'逆轉獎：本場沒有符合資格的成績。');
}
let chartSignature='';
function renderChart(){
  const holder=$('price-chart');if(!holder)return;
  const history=state.phase==='finished'?state.priceHistory:null;
  show('chart-panel',Boolean(history));if(!history)return;
  set('history-title',`揭曉：${state.name??'標的'} ${state.ticker??''}，六次選擇的完整走勢。`);
  const valid=(history.bars??[]).filter(b=>/^\d{4}-\d{2}-\d{2}$/.test(b.date)&&['open','high','low','close'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)).sort((a,b)=>a.date.localeCompare(b.date));
  if(!valid.length){holder.textContent='這次回顧沒有可顯示的完整日線資料。';return;}
  const signature=JSON.stringify([valid,state.settlements,state.finalMark]);if(signature===chartSignature)return;chartSignature=signature;
  holder.replaceChildren();const events=$('chart-events');events.replaceChildren();
  const ns='http://www.w3.org/2000/svg';
  const el=(tag,attrs,text)=>{const node=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs??{}))node.setAttribute(k,String(v));if(text!==undefined)node.textContent=text;return node;};
  const width=1200,height=500,left=70,right=30,top=48,priceBottom=345,volTop=380,volBottom=450,plotWidth=width-left-right;
  const min=Math.min(...valid.map(b=>b.low)),max=Math.max(...valid.map(b=>b.high)),padding=(max-min)*.07||max*.05;
  const rawStep=(max-min+padding*2)/4,scale=10**Math.floor(Math.log10(rawStep)),step=([1,2,5,10].find(n=>n*scale>=rawStep)??10)*scale;
  const low=Math.max(0,Math.floor((min-padding)/step)*step),high=Math.ceil((max+padding)/step)*step;
  const x=i=>left+(i+.5)*plotWidth/valid.length,y=value=>top+(high-value)/(high-low)*(priceBottom-top),candleWidth=Math.max(1.1,Math.min(12,plotWidth/valid.length*.64));
  const svg=el('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':`${state.name??'標的'} ${valid[0].date} 至 ${valid.at(-1).date} 真實每日開高低收 K 線，上漲紅色、下跌綠色，下方為成交量`});
  svg.append(el('title',{},`${state.name??'標的'} TWSE 歷史日 K 線與六回合交易日`));
  for(let i=0;i<=4;i++){const price=low+(high-low)*i/4,py=y(price);svg.append(el('line',{x1:left,x2:width-right,y1:py,y2:py,stroke:'#dde0d5'}));svg.append(el('text',{x:left-12,y:py+5,'text-anchor':'end',fill:'#69776c','font-size':15,'font-family':'monospace'},price.toFixed(0)));}
  const maxVol=Math.max(1,...valid.map(b=>Number.isFinite(b.volumeShares)?b.volumeShares:0));
  const inspect=(b)=>set('chart-inspect',`${b.date}｜開 ${b.open.toFixed(2)}・高 ${b.high.toFixed(2)}・低 ${b.low.toFixed(2)}・收 ${b.close.toFixed(2)}｜成交 ${Number.isFinite(b.volumeShares)?fmt(b.volumeShares):'—'} 股`);
  for(let i=0;i<valid.length;i++){
    const b=valid[i],color=b.close>=b.open?'#b7482d':'#397964',px=x(i),group=el('g',{class:'candle',tabindex:0,role:'button','aria-label':`${b.date} 開${b.open} 高${b.high} 低${b.low} 收${b.close}`});
    group.append(el('rect',{x:px-Math.max(candleWidth,8)/2,y:top,width:Math.max(candleWidth,8),height:priceBottom-top,fill:'transparent'}));
    group.append(el('line',{x1:px,x2:px,y1:y(b.high),y2:y(b.low),stroke:color,'stroke-width':1.2}));
    group.append(el('rect',{x:px-candleWidth/2,y:y(Math.max(b.open,b.close)),width:candleWidth,height:Math.max(1.5,Math.abs(y(b.open)-y(b.close))),fill:color}));
    group.append(el('title',{},`${b.date}\n開 ${b.open} 高 ${b.high} 低 ${b.low} 收 ${b.close}\n成交量 ${fmt(b.volumeShares)} 股`));
    group.addEventListener('click',()=>inspect(b));group.addEventListener('focus',()=>inspect(b));group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(b);}});svg.append(group);
    const vh=(Number.isFinite(b.volumeShares)?b.volumeShares:0)/maxVol*(volBottom-volTop);svg.append(el('rect',{x:px-candleWidth/2,y:volBottom-vh,width:candleWidth,height:vh,fill:color,opacity:.45}));
  }
  svg.append(el('text',{x:left,y:volTop-12,fill:'#69776c','font-size':14},'成交量（股）'));
  const labels=new Set([0,Math.floor(valid.length/4),Math.floor(valid.length/2),Math.floor(valid.length*3/4),valid.length-1]);
  for(const i of labels)svg.append(el('text',{x:x(i),y:height-20,'text-anchor':i===0?'start':i===valid.length-1?'end':'middle',fill:'#69776c','font-size':14,'font-family':'monospace'},valid[i].date));
  for(const event of state.settlements??[]){
    const i=valid.findIndex(b=>b.date===event.execution?.date);if(i<0)continue;const px=x(i);
    svg.append(el('line',{x1:px,x2:px,y1:top-7,y2:volBottom,stroke:'#92744a','stroke-dasharray':'4 5',opacity:.7}));
    svg.append(el('circle',{cx:px,cy:top-22,r:13,fill:'#203b34'}));svg.append(el('text',{x:px,y:top-17,'text-anchor':'middle',fill:'#fffdf4','font-size':15,'font-family':'monospace'},event.round));
    const button=document.createElement('button');button.type='button';button.textContent=`第 ${event.round} 回・${event.execution.date}`;button.addEventListener('click',()=>{inspect(valid[i]);holder.scrollTo({left:Math.max(0,px/width*holder.scrollWidth-holder.clientWidth/2),behavior:'smooth'});});events.append(button);
  }
  const finalIndex=valid.findIndex(b=>b.date===state.finalMark?.date);
  if(finalIndex>=0){const px=x(finalIndex),py=y(valid[finalIndex].close);svg.append(el('circle',{cx:px,cy:py,r:6,fill:'#fffdf4',stroke:'#bf4b2d','stroke-width':3}));const label=document.createElement('span');label.textContent=`最後結算・${state.finalMark.date}・${state.finalMark.close} 元`;events.append(label);}
  holder.append(svg);
  set('chart-caption',`${valid[0].date} 至 ${valid.at(-1).date}・TWSE 未還原日 K 線與成交量。紅漲綠跌；數字標記是六回合實際交易日，圈點是最後結算。 `);
  const month=history.source?.months?.at(-1),sourceUrl=safeUrl(typeof history.source==='string'?history.source:history.source?.url??month?.url);
  if(sourceUrl){const link=document.createElement('a');link.href=sourceUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent=`證交所 ${state.ticker??''} 日資料${month?.month?`（${month.month}）`:''} ↗`;$('chart-caption').append(link);}
}
function hostAction(){if(!state)return null;if(state.phase==='lobby')return 'start';if(state.phase==='decision')return 'settle';if(state.phase==='settled')return state.round===state.roundCount?'finish':'next';return null;}
function renderHost(){
  const button=$('host-primary'),action=hostAction();if(!button)return;
  show('judgment-progress',state.phase==='decision'&&Boolean(state.judgmentOpen));
  set('judgment-count',fmt(hostJudgmentCount));set('judgment-total',fmt(state.playerCount??0));
  button.disabled=busy||!action||!hostToken;
  button.textContent={start:'大家準備好，開啟第 1 回',settle:`鎖定選擇，公布第 ${state.round} 回結果`,next:`開啟第 ${state.round+1} 回消息`,finish:'公布獲利王與前三名操作'}[action]??'六回合已完成';
  set('host-action-copy',state.phase==='decision'?'按下後本回不能再改選；尚未送出的人維持原部位。':state.phase==='settled'?'先留一點時間看結果、問理由，再開下一回。':state.phase==='finished'?'用最後結果回看過程，再接三把尺與持倉看板。':'先讓學員加入，再開始。中途加入可以體驗，但不列獲利王排名。');
  show('reset-panel',state.phase!=='lobby'||state.playerCount>0);if($('host-reset'))$('host-reset').disabled=busy;
}
async function submitChoice(kind,value){
  if(busy||!playerToken||!state)return;
  const round=state.round;busy=true;choiceError=null;render();
  const receipt=kind==='order'?'order-receipt':'judgment-receipt';message(receipt,'送出中…');
  try{
    const payload=kind==='order'?{allocation:value,round}:{answer:value,round};
    accept(await request(kind,{method:'POST',body:payload,token:playerToken}));pageError('');
  }catch(error){choiceError={receipt,text:error.message};message(receipt,error.message,true);connect(error.message,true);await refresh();}
  finally{busy=false;render();}
}
$('join-form')?.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;busy=true;if($('join-button'))$('join-button').disabled=true;pageError('');
  try{
    const data=await request('join',{method:'POST',body:{nickname:$('nickname').value.trim()}});playerToken=data.token;
    if(!storageWrite('localStorage',PLAYER_KEY,playerToken))pageError('已加入，但這個瀏覽器無法保存交易單。請保持本頁開啟，避免重新整理。');
    accept(data);window.scrollTo({top:0,behavior:'smooth'});
  }catch(error){pageError(error.message);}
  finally{busy=false;render();if($('join-button'))$('join-button').disabled=state?.phase==='finished';}
});
document.querySelectorAll('[data-allocation]').forEach(button=>button.addEventListener('click',()=>submitChoice('order',button.dataset.allocation)));
document.querySelectorAll('[data-judgment]').forEach(button=>button.addEventListener('click',()=>submitChoice('judgment',button.dataset.judgment)));
$('host-primary')?.addEventListener('click',async()=>{
  const action=hostAction();if(busy||!action||!hostToken)return;busy=true;const body={action,expectedRound:state.round,expectedPhase:state.phase};renderHost();message('host-receipt','正在更新全班畫面…');
  try{accept(await request('host/action',{method:'POST',body,token:hostToken}));message('host-receipt','已完成，全班畫面會自動更新。');pageError('');}
  catch(error){message('host-receipt',error.message,true);await refresh();}
  finally{busy=false;renderHost();}
});
$('host-reset')?.addEventListener('click',async()=>{
  if(busy||!hostToken||!state||(state.phase==='lobby'&&state.playerCount===0))return;
  const answer=window.prompt('會清除本場所有暱稱、交易選擇與成績，學員必須重新加入。確定要重開，請輸入「重新開局」。');
  if(answer?.trim()!=='重新開局'){if(answer!==null)message('host-receipt','確認文字不符，沒有重新開局。',true);return;}
  busy=true;const body={action:'reset',expectedRound:state.round,expectedPhase:state.phase};renderHost();
  try{accept(await request('host/action',{method:'POST',body,token:hostToken}));message('host-receipt','已重新開局，請學員重新加入。');}
  catch(error){message('host-receipt',error.message,true);await refresh();}
  finally{busy=false;renderHost();}
});
const playerUrl=new URL(BASE+'player.html',location.origin).href;
for(const id of ['player-link'])if($(id))$(id).href=playerUrl;
if($('projection-link'))$('projection-link').href=new URL(BASE+'projection.html',location.origin).href;
$('copy-player')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(playerUrl);$('copy-player').textContent='已複製學員網址';}catch{pageError('此瀏覽器無法自動複製。長按上方「學員加入頁」即可複製連結。');}});
if(VIEW==='host'){
  const fragment=location.hash.slice(1),params=new URLSearchParams(fragment);hostToken=params.get('token')||(fragment&&!fragment.includes('=')?fragment:null)||storageRead('sessionStorage',HOST_KEY);
  if(fragment)history.replaceState(null,'',location.pathname+location.search);
  if(hostToken)storageWrite('sessionStorage',HOST_KEY,hostToken);
  else{stopped=true;pageError('請使用本場專用的主持連結開啟。學員加入頁與投影頁不具備場控權限。');connect('尚未取得主持權限',true);}
}else if(VIEW==='player'){playerToken=storageRead('localStorage',PLAYER_KEY);show('join-panel',!playerToken);}
await refresh();
setInterval(()=>{if(!document.hidden)refresh();},1800);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
window.addEventListener('online',refresh);
