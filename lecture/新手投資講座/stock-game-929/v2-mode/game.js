const VIEW=document.body.dataset.view,API='/invest-class/game-929/real-v2/api/';
const PLAYER_KEY='jcv.game-929-real-v2.player',HOST_KEY='jcv.game-929-real-v2.host';
const CONFIG=JSON.parse(document.getElementById('game-config').textContent);
const TEXT=CONFIG.text,COMMON=TEXT.common,VIEW_TEXT=TEXT[VIEW];
const CHINESE_NUMS=['','一','二','三','四','五','六','七','八','九','十'];
const roundZh=n=>CHINESE_NUMS[n]??String(n);
const fmt=(tpl,vars={})=>String(tpl).replace(/\{([^{}]+)\}/g,(m,k)=>Object.prototype.hasOwnProperty.call(vars,k)?String(vars[k]):m);
const $=id=>document.getElementById(id),set=(id,value)=>{if($(id))$(id).textContent=value??'';},show=(id,on)=>{if($(id))$(id).hidden=!on;};
const elem=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
const money=c=>`${new Intl.NumberFormat('zh-TW').format(c/100)} 元`;
const position=shares=>{const lots=shares/1000,text=`${new Intl.NumberFormat('zh-TW').format(shares)} 股`;return !shares?text:Number.isInteger(lots)?`${text}（${lots} 張）`:lots<0.05?`${text}（未滿 0.1 張）`:`${text}（約 ${lots.toFixed(1).replace(/\.0$/,'')} 張）`;};
const PHASE_LABEL=COMMON.phases;
const ORDER_SECONDS=CONFIG.orderSeconds;let hostError='',orderTimer=null,orderKey=null,orderStartedAt=0;
const dayLabel=date=>`${date}(${new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'}).format(new Date(`${date}T12:00:00Z`))})`;
function drawChart(holder,bars,rounds,rt){
  if(!bars.length)return;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 900 400');svg.setAttribute('role','img');svg.setAttribute('aria-label',`${bars.length} 個交易日的開高低收 K 線與成交股數柱`);
  const low=Math.min(...bars.map(b=>b.low)),high=Math.max(...bars.map(b=>b.high)),maxVolume=Math.max(1,...bars.map(b=>b.volumeShares??0));
  const x=i=>35+(i+.5)*830/bars.length,y=v=>20+(high-v)/(high-low)*250;
  const make=(tag,attrs)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);svg.append(e);};
  bars.forEach((b,i)=>{
    const color=b.close>=b.open?'#bd6548':'#37826d',width=Math.max(1,350/bars.length),px=x(i);
    make('line',{x1:px,x2:px,y1:y(b.high),y2:y(b.low),stroke:color});
    make('rect',{class:'candle',x:px-width/2,y:y(Math.max(b.open,b.close)),width,height:Math.max(1,Math.abs(y(b.open)-y(b.close))),fill:color});
    make('rect',{class:'volume',x:px-width/2,y:375-(b.volumeShares??0)/maxVolume*75,width,height:(b.volumeShares??0)/maxVolume*75,fill:color,opacity:.55});
  });
  const pathPoints=[],altPoints=new Map();
  for(const round of rounds){const chosen=round.cards.find(c=>c.id===round.selectedCardId);for(const card of round.cards){const index=bars.findIndex(b=>b.date===card.execution.date);if(index<0)continue;const point={round:round.round,x:x(index),y:y(card.execution.open)};if(card===chosen)pathPoints.push(point);else altPoints.set(card,point);}}
  for(const round of rounds){const chosen=round.cards.find(c=>c.id===round.selectedCardId),main=pathPoints.find(p=>p.round===round.round);for(const card of round.cards){const a=altPoints.get(card);if(card===chosen||!a||!main)continue;make('line',{class:'alt-path',x1:a.x,y1:a.y,x2:main.x,y2:main.y,stroke:'#9a958a','stroke-dasharray':'3 4','stroke-width':1.5});make('circle',{class:'alt-point',cx:a.x,cy:a.y,r:6,fill:'#fffdf7',stroke:'#9a958a','stroke-width':1.5,'aria-label':`第 ${round.round} 輪如果選另一張：模擬成交 ${card.execution.date} 開 ${card.execution.open}`});}}
  if(pathPoints.length>1)make('polyline',{class:'main-path',points:pathPoints.map(p=>`${p.x},${p.y}`).join(' '),fill:'none',stroke:'#c0392b','stroke-width':3.5,'stroke-linejoin':'round'});
  for(const p of pathPoints){make('circle',{class:'main-point',cx:p.x,cy:p.y,r:9,fill:'#c0392b',stroke:'#fff','stroke-width':1.5,'aria-label':`第 ${p.round} 輪主力選的消息：模擬成交開盤價`});const t=document.createElementNS(ns,'text');t.setAttribute('class','main-point-label');t.setAttribute('x',p.x);t.setAttribute('y',p.y+3.5);t.setAttribute('text-anchor','middle');t.setAttribute('fill','#fff');t.setAttribute('font-size','10');t.setAttribute('font-weight','700');t.textContent=p.round;svg.append(t);}
  for(const round of rounds)for(const card of round.cards){const newsDay=card.publishedAt.slice(0,10),index=bars.findIndex(b=>b.date===newsDay);if(index<0)continue;const px=x(index),selected=card.id===round.selectedCardId,cy=selected?12:38;make('line',{x1:px,x2:px,y1:cy+10,y2:375,stroke:selected?'#1a4036':'#aa7555','stroke-dasharray':'3 5',opacity:.55});make('circle',{cx:px,cy,r:10,fill:selected?'#1a4036':'#fffdf7',stroke:selected?'#1a4036':'#aa7555','data-selected':selected,'aria-label':`第 ${round.round} 輪${selected?'已選':'未選'}消息發布日 ${newsDay}`});const label=document.createElementNS(ns,'text');label.setAttribute('x',px);label.setAttribute('y',cy+4);label.setAttribute('text-anchor','middle');label.setAttribute('fill',selected?'white':'#8b553a');label.setAttribute('font-size','10');label.textContent=round.round;svg.append(label);}
  holder.append(svg,elem('p',rt.chartCaption));
  const chosenDates=elem('ol',undefined,'selected-dates');for(const round of rounds){const chosen=round.cards.find(c=>c.id===round.selectedCardId);chosenDates.append(elem('li',fmt(rt.selectedDateItem,{輪次:round.round,發布日:dayLabel(chosen.publishedAt.slice(0,10)),標題:chosen.playHeadline,成交日:dayLabel(chosen.execution.date),開盤價:chosen.execution.open,收盤價:chosen.execution.close})));}holder.append(elem('p',fmt(rt.selectedDatesHeading,{輪數:rounds.length,輪數中文:roundZh(rounds.length)})),chosenDates);
}
let state,me,hostChoices,hostToken=sessionStorage.getItem(HOST_KEY)??sessionStorage.getItem('jcv.game-929-real.host'),playerToken=localStorage.getItem(PLAYER_KEY),busy=false;
if(VIEW==='host'){const t=new URLSearchParams(location.hash.slice(1)).get('token');if(t){hostToken=t;sessionStorage.setItem(HOST_KEY,t);history.replaceState(null,'',location.pathname);}}
if(VIEW==='host'&&hostToken)show('host-help',false);
async function call(route,{token,body}={}){const response=await fetch(API+route,{method:body?'POST':'GET',cache:'no-store',headers:{...(token?{authorization:`Bearer ${token}`}:{}) ,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error??'連線失敗'),{status:response.status});return result;}
const version=()=>({expectedRevision:state.revision,round:state.round,phase:state.phase});
async function submit(route,body,token){if(busy)return;busy=true;try{const result=await call(route,{body,token});state=result.state;me=result.me??me;hostChoices=result.choices??null;hostError='';render();set('receipt',VIEW_TEXT.submittedReceipt);}catch(e){set('receipt',e.message);set('status',e.message);}finally{busy=false;}}
function render(){if(!state)return;if(!['order','locked'].includes(state.phase))hostError='';set('status',fmt(COMMON.statusLine,{階段:PHASE_LABEL[state.phase]??state.phase,人數:state.playerCount}));set('round',state.round?fmt(COMMON.roundProgress,{輪次:state.round,輪數:state.roundCount}):COMMON.roundWaiting);
  if(VIEW==='projection'){show('join',state.phase==='lobby');renderOrderClock();}
  if(VIEW==='player'){show('join',!me);show('game',!!me);if(me){set('account',fmt(VIEW_TEXT.accountLine,{暱稱:me.nickname,身分:me.isMain?VIEW_TEXT.roleMain:VIEW_TEXT.rolePlayer,現金:money(me.cashCents),持股:position(me.shares),總資產:money(me.wealthCents),成交次數:me.actionsUsed}));const trade=me.trades?.at(-1);set('trade-receipt',trade&&trade.round===state.round&&['settled','finished'].includes(state.phase)?`本輪${trade.action==='buy'?'買進':'賣出'}：申請 ${position(trade.requestedShares)}，${trade.filledShares?`成交 ${position(trade.filledShares)}${trade.filledShares<trade.requestedShares?'（部分成交）':''}`:'未成交，帳戶不變'}。`:null);show('choices',state.phase==='choose'&&me.isMain);const choices=$('choice-buttons');choices.replaceChildren();for(const c of me.choices??[]){const b=elem('button',fmt(c.direction==='good'?VIEW_TEXT.choiceGood:VIEW_TEXT.choiceBad,{層級:c.levelLabel}));b.onclick=()=>submit('main/choice',{...version(),cardId:c.id},playerToken);choices.append(b);}}}
  show('news',!!state.card);if(state.card){show('factors',false);set('headline',state.card.headline);set('body',state.card.body);if($('price'))$('price').classList.toggle('timing-warning',state.card.intradayReplay);const priceParts=[state.card.intradayReplay?`${COMMON.intradayWarning} `:'',fmt(COMMON.priceBase,{交易日:state.card.decisionTiming,開盤價:state.card.decisionOpen,前收盤:state.card.referenceClose}),state.gapSessions===null?'':fmt(COMMON.priceGap,{間隔交易日:state.gapSessions,上輪收盤:state.previousClose,前收盤:state.card.referenceClose}),COMMON.priceNote];set('price',priceParts.join(''));show('order-form',VIEW==='player'&&state.phase==='order');}
  const last=state.history?.at(-1);show('result',state.phase==='settled'&&last?.round===state.round);if(state.phase==='settled'&&last)set('result',fmt(COMMON.settledResult,{交易日:state.card.decisionTiming,開盤價:last.open,收盤價:last.close}));
  if(VIEW==='host'){show('host-help',!hostToken);set('host-count',!hostToken?VIEW_TEXT.noToken:state.phase==='lobby'?state.mainDrawn?VIEW_TEXT.lobbyMainDrawn:fmt(VIEW_TEXT.lobbyNeedPlayers,{人數:state.playerCount}):fmt(VIEW_TEXT.orderCount,{已下單:state.submittedCount??0,人數:state.playerCount}));if(hostError)set('host-count',`${$('host-count')?.textContent??''}　⚠️ ${hostError}`);const box=$('host-actions');box.replaceChildren();const actions={lobby:!state.mainDrawn?['draw',VIEW_TEXT.btnDraw]:['start',VIEW_TEXT.btnStart],choose:['proxy','代理選卡'],order:['lock',VIEW_TEXT.btnLock],locked:['settle',VIEW_TEXT.btnSettle],settled:state.round<state.roundCount?['next',VIEW_TEXT.btnNext]:['finish',VIEW_TEXT.btnFinish],finished:['reset',VIEW_TEXT.btnReset]};const [action,label]=actions[state.phase]??[];if(action==='lock'&&hostToken){const both=elem('button',VIEW_TEXT.btnLockAndSettle,'primary');both.onclick=lockAndSettle;box.append(both);}if(action){if(action==='proxy')for(const c of hostChoices??[]){const b=elem('button',fmt(c.direction==='good'?VIEW_TEXT.btnProxyGood:VIEW_TEXT.btnProxyBad,{層級:c.levelLabel}));b.onclick=()=>submit('host/action',{...version(),action,cardId:c.id},hostToken);box.append(b);}else{const b=elem('button',label,action==='lock'?'secondary':undefined);if(action==='draw'&&state.playerCount<2)b.disabled=true;b.onclick=()=>{const input={...version(),action};if(action==='reset'){if(prompt('輸入「重新開局」確認：')!=='重新開局')return;input.confirm='重新開局';}submit('host/action',input,hostToken);};box.append(b);}}if(action!=='reset'&&state.playerCount>0){const reset=elem('button',VIEW_TEXT.btnReset);reset.onclick=()=>{if(prompt('輸入「重新開局」確認：')!=='重新開局')return;submit('host/action',{...version(),action:'reset',confirm:'重新開局'},hostToken);};box.append(reset);}}
  const rt=state.reveal?.text;
  show('leaderboard',Boolean(state.leaderboard&&rt));if(state.leaderboard&&rt){set('leaderboard-heading',rt.leaderboardHeading);const list=$('rank-list');list.replaceChildren();for(const p of state.leaderboard)list.append(elem('li',fmt(rt.rankRow,{名次:p.rank,暱稱:p.nickname??p.label,期末資產:money(p.wealthCents),報酬率:p.returnPct,起始資產:money(p.initialWealthCents),持股:position(p.shares)})));set('ranking-note',fmt(rt.rankingNote,{輪數:state.roundCount,輪數中文:roundZh(state.roundCount),主力張數:state.rules.mainLots,主力現金:money(state.rules.mainCashCents),玩家現金:money(state.rules.initialCents)}));}else{set('leaderboard-heading','');}
  renderReveal();
}
function renderOrderClock(){
  const open=state.phase==='order',key=open?`${state.round}`:null;show('order-clock',open);
  if(!open){clearInterval(orderTimer);orderTimer=null;orderKey=null;return;}
  if(key!==orderKey){orderKey=key;orderStartedAt=Date.now();clearInterval(orderTimer);orderTimer=setInterval(tickOrderClock,250);}
  tickOrderClock();
}
function tickOrderClock(){
  if(!state||state.phase!=='order')return;
  const left=Math.max(0,ORDER_SECONDS-Math.floor((Date.now()-orderStartedAt)/1000));
  set('order-count',fmt(VIEW_TEXT.orderCount,{已下單:state.submittedCount??0,人數:state.playerCount}));
  set('order-seconds',left?fmt(VIEW_TEXT.orderSeconds,{秒數:left}):VIEW_TEXT.orderTimeout);
  const bar=$('order-bar');if(bar)bar.style.width=`${left/ORDER_SECONDS*100}%`;
}
async function lockAndSettle(){
  if(busy)return;busy=true;
  try{
    let result=await call('host/action',{token:hostToken,body:{...version(),action:'lock'}});state=result.state;hostChoices=result.choices??null;
    result=await call('host/action',{token:hostToken,body:{...version(),action:'settle'}});state=result.state;hostChoices=result.choices??null;hostError='';
    render();
  }catch(e){hostError=fmt(VIEW_TEXT.lockAndSettleError,{錯誤:e.message});render();}
  finally{busy=false;}
}
function renderMainPath(box,rounds,rt){
  const wrap=elem('section',undefined,'main-path-strip');wrap.append(elem('h3',rt.mainPathHeading));
  const list=elem('ol',undefined,'main-path-steps');
  for(const round of rounds){const chosen=round.cards.find(c=>c.id===round.selectedCardId);const li=elem('li',undefined,`main-step ${chosen.direction}`);li.append(elem('span',fmt(rt.mainPathRound,{輪次:round.round}),'main-step-round'),elem('span',chosen.direction==='good'?rt.mainPathGood:rt.mainPathBad,'main-step-dot'),elem('span',chosen.playHeadline,'main-step-headline'));list.append(li);}
  wrap.append(list,elem('p',rt.mainPathNote,'main-path-note'));box.append(wrap);
}
function renderReveal(){
  show('reveal',Boolean(state.reveal));if(!state.reveal){set('reveal-heading','');set('reveal-title','');for(const id of ['reveal-cards','chart'])$(id)?.replaceChildren();return;}
  const r=state.reveal,rt=r.text;
  set('reveal-heading',rt.heading);
  set('reveal-title',fmt(rt.summary,{公司名:r.name,代號:r.ticker,主力暱稱:r.mainNickname,輪數:r.rounds.length,輪數中文:roundZh(r.rounds.length),終值日:r.finalMark.date,終值收盤:r.finalMark.close}));
  const box=$('reveal-cards');box.replaceChildren();
  const replayRounds=r.rounds.filter(round=>round.cards.find(c=>c.id===round.selectedCardId)?.intradayReplay).map(round=>round.round);
  box.append(elem('p',replayRounds.length?fmt(rt.replayRounds,{輪次清單:replayRounds.map(n=>fmt(rt.mainPathRound,{輪次:n})).join('、')}):rt.noReplayRounds,'timing-warning'));
  renderMainPath(box,r.rounds,rt);
  for(const round of r.rounds){
    const chosen=round.cards.find(c=>c.id===round.selectedCardId),pair=elem('div',undefined,'round-pair');
    box.append(elem('h3',fmt(chosen.direction==='good'?rt.roundHeadingGood:rt.roundHeadingBad,{輪次:round.round,標題:chosen.playHeadline})));
    for(const c of [chosen,...round.cards.filter(x=>x!==chosen)]){
      const simulated=c.isClassroomSimulation;
      const timing=simulated?rt.simulationNote:c.id!==round.selectedCardId?(c.sourceWasPublicAtSelectedReference?rt.altPublicBefore:rt.altNotPublicBefore):rt.mediaTimeNote;
      const factorRead=c.factorTag?`｜${fmt(rt.factorReadPrefix,{判讀:c.factorRead})}`:'';
      const d=elem('div',fmt(rt.cardDetailLine,{選取標籤:c.id===round.selectedCardId?rt.chosenTag:rt.altTag,印象:c.direction==='good'?rt.goodImpression:rt.badImpression,標題:c.playHeadline,類別:c.category,四因子:factorRead,時點說明:timing,發布時間:c.publishedAt,查核:c.verificationResult,開盤價:c.execution.open,收盤價:c.execution.close}),`card ${c.direction} ${c===chosen?'chosen-card':'alt-card'}`);
      if(c.factorTag)d.prepend(elem('span',c.factorTag,'factor-badge'));
      d.prepend(elem('span',c===chosen?rt.chosenBadge:rt.altBadge,c===chosen?'chosen-label':'alt-label'));
      const a=elem('a',simulated?rt.sourceLinkSimulation:rt.sourceLinkReal);a.href=c.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';d.append(a);pair.append(d);
    }
    box.append(pair);
  }
  box.append(elem('p',r.revealBridge||fmt(rt.defaultBridge,{輪數:r.rounds.length,輪數中文:roundZh(r.rounds.length)}),'factor-bridge'));
  const chart=$('chart');chart.replaceChildren();const bars=r.priceHistory,chartBars=bars.filter(b=>b.date>=r.initialMark.date&&b.date<=r.finalMark.date);
  chart.append(elem('p',fmt(rt.chartPeriod,{開始日:r.initialMark.date,結束日:r.finalMark.date,交易日數:chartBars.length})));
  drawChart(chart,chartBars,r.rounds,rt);
  const detail=elem('details');detail.append(elem('summary',fmt(rt.priceDetailSummary,{交易日數:bars.length})));
  for(const b of bars)detail.append(elem('div',fmt(rt.priceDetailRow,{日期:b.date,開盤價:b.open,最高價:b.high,最低價:b.low,收盤價:b.close,成交股數:new Intl.NumberFormat('zh-TW').format(b.volumeShares)})));
  chart.append(detail);
}
async function refresh(){if(busy)return;if(VIEW==='player'){const stored=localStorage.getItem(PLAYER_KEY);if(stored&&stored!==playerToken){playerToken=stored;me=null;}}try{const result=VIEW==='host'?await call('host',{token:hostToken}):VIEW==='player'&&playerToken?await call('me',{token:playerToken}):{state:await call('state')};state=result.state;me=result.me??me;hostChoices=result.choices??null;render();}catch(e){if(VIEW==='player'&&playerToken&&e.status===401){if(localStorage.getItem(PLAYER_KEY)===playerToken)localStorage.removeItem(PLAYER_KEY);playerToken=null;me=null;try{state=await call('state');render();set('receipt',VIEW_TEXT.rejoinNotice);return;}catch(retryError){set('status',retryError.message);return;}}set('status',e.message);if(VIEW==='host'&&e.status===403)show('host-help',true);}}
if(VIEW==='player'){$('join-form').onsubmit=async e=>{e.preventDefault();try{const r=await call('join',{body:{nickname:$('nickname').value}});playerToken=r.token;localStorage.setItem(PLAYER_KEY,playerToken);state=r.state;me=r.me;render();}catch(x){set('status',x.message);}};$('order-form').onsubmit=e=>{e.preventDefault();const action=$('action').value;submit('order',{...version(),action,lots:['hold','buyQuarter','sellQuarter'].includes(action)?0:Number($('lots').value)},playerToken);};}
refresh();setInterval(refresh,2500);
