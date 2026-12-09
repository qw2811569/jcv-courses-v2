const VIEW=document.body.dataset.view,API='/invest-class/game-929/real-v2/api/';
const PLAYER_KEY='jcv.game-929-real-v2.player',HOST_KEY='jcv.game-929-real-v2.host';
const $=id=>document.getElementById(id),set=(id,value)=>{if($(id))$(id).textContent=value??'';},show=(id,on)=>{if($(id))$(id).hidden=!on;};
const elem=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
const money=c=>`${new Intl.NumberFormat('zh-TW').format(c/100)} 元`;
const position=shares=>{const lots=shares/1000,text=`${new Intl.NumberFormat('zh-TW').format(shares)} 股`;return !shares?text:Number.isInteger(lots)?`${text}（${lots} 張）`:lots<0.05?`${text}（未滿 0.1 張）`:`${text}（約 ${lots.toFixed(1).replace(/\.0$/,'')} 張）`;};
const PHASE_LABEL={lobby:'等待加入',choose:'主力選卡中',order:'下單中',locked:'已鎖單',settled:'本輪已結算',finished:'已揭曉'};
const ORDER_SECONDS=30;let hostError='',orderTimer=null,orderKey=null,orderStartedAt=0;
const dayLabel=date=>`${date}(${new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'}).format(new Date(`${date}T12:00:00Z`))})`;
function drawChart(holder,bars,rounds){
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
  holder.append(svg,elem('p','紅線是主力這一局走過的路：每個紅點是主力選的消息對應的模擬成交開盤價，依輪次連起來；灰色空心點是同一輪沒選的那張「如果選這張」，虛線連回同一輪。上方是未還原日 K，下方是每日成交股數；頂部深色編號標所選卡、空心編號標未選卡的消息發布日。盤後消息以下一交易日開盤模擬下單；發布與交易可能是兩個日期。價量只記錄交易，不能單憑剪報歸因漲跌，也無法辨認誰在買賣或其意圖；主力身分由系統紀錄揭曉。'));
  const chosenDates=elem('ol',undefined,'selected-dates');for(const round of rounds){const chosen=round.cards.find(c=>c.id===round.selectedCardId);chosenDates.append(elem('li',`第 ${round.round} 輪已選：消息 ${dayLabel(chosen.publishedAt.slice(0,10))}｜${chosen.playHeadline}｜模擬下單 ${dayLabel(chosen.execution.date)} 開 ${chosen.execution.open}・收 ${chosen.execution.close}`));}holder.append(elem('p',`${rounds.length} 輪已選消息在日 K 上的位置與真實日期：`),chosenDates);
}
let state,me,hostChoices,hostToken=sessionStorage.getItem(HOST_KEY)??sessionStorage.getItem('jcv.game-929-real.host'),playerToken=localStorage.getItem(PLAYER_KEY),busy=false;
if(VIEW==='host'){const t=new URLSearchParams(location.hash.slice(1)).get('token');if(t){hostToken=t;sessionStorage.setItem(HOST_KEY,t);history.replaceState(null,'',location.pathname);}}
if(VIEW==='host'&&hostToken)show('host-help',false);
async function call(route,{token,body}={}){const response=await fetch(API+route,{method:body?'POST':'GET',cache:'no-store',headers:{...(token?{authorization:`Bearer ${token}`}:{}) ,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error??'連線失敗'),{status:response.status});return result;}
const version=()=>({expectedRevision:state.revision,round:state.round,phase:state.phase});
async function submit(route,body,token){if(busy)return;busy=true;try{const result=await call(route,{body,token});state=result.state;me=result.me??me;hostChoices=result.choices??null;hostError='';render();set('receipt','已送出。');}catch(e){set('receipt',e.message);set('status',e.message);}finally{busy=false;}}
function render(){if(!state)return;if(!['order','locked'].includes(state.phase))hostError='';set('status',`${PHASE_LABEL[state.phase]??state.phase}｜${state.playerCount} 人`);set('round',state.round?`第 ${state.round} / ${state.roundCount} 輪`:'等待加入');
  if(VIEW==='projection'){show('join',state.phase==='lobby');renderOrderClock();}
  if(VIEW==='player'){show('join',!me);show('game',!!me);if(me){set('account',`${me.nickname}｜${me.isMain?'主力（可保密身分）':'玩家'}｜現金 ${money(me.cashCents)}｜持股 ${position(me.shares)}｜總資產 ${money(me.wealthCents)}｜已成交 ${me.actionsUsed} 次`);const trade=me.trades?.at(-1);set('trade-receipt',trade&&trade.round===state.round&&['settled','finished'].includes(state.phase)?`本輪${trade.action==='buy'?'買進':'賣出'}：申請 ${position(trade.requestedShares)}，${trade.filledShares?`成交 ${position(trade.filledShares)}${trade.filledShares<trade.requestedShares?'（部分成交）':''}`:'未成交，帳戶不變'}。`:null);show('choices',state.phase==='choose'&&me.isMain);const choices=$('choice-buttons');choices.replaceChildren();for(const c of me.choices??[]){const b=elem('button',`${c.direction==='good'?'好消息':'壞消息'}｜${c.levelLabel}`);b.onclick=()=>submit('main/choice',{...version(),cardId:c.id},playerToken);choices.append(b);}}}
  show('news',!!state.card);if(state.card){show('factors',false);set('headline',state.card.headline);set('body',state.card.body);if($('price'))$('price').classList.toggle('timing-warning',state.card.intradayReplay);set('price',`${state.card.intradayReplay?'⚠️ 此開盤價早於盤中消息，僅供歷史回看。 ':''}下單時提供${state.card.decisionTiming}開盤價 ${state.card.decisionOpen} 元；上一個已知收盤 ${state.card.referenceClose} 元。${state.gapSessions===null?'':`距上輪收盤 ${state.gapSessions} 個交易日：${state.previousClose} → ${state.card.referenceClose} 元。`}此價是歷史情境提示，盤中發文時開盤已過，盤後發文時次日開盤尚未發生。`);show('order-form',VIEW==='player'&&state.phase==='order');}
  const last=state.history?.at(-1);show('result',state.phase==='settled'&&last?.round===state.round);if(state.phase==='settled'&&last)set('result',`本輪全員同價成交：${state.card.decisionTiming}開盤 ${last.open} 元；同日收盤記帳 ${last.close} 元。`);
  if(VIEW==='host'){show('host-help',!hostToken);set('host-count',!hostToken?'請使用私人主持連結':state.phase==='lobby'?state.mainDrawn?'主力已由系統隨機抽出；現在按「開始遊戲」。':`已有 ${state.playerCount} 人加入；至少 2 人加入後，按「隨機抽主力」。`:`已下單 ${state.submittedCount??0} / ${state.playerCount}`);if(hostError)set('host-count',`${$('host-count')?.textContent??''}　⚠️ ${hostError}`);const box=$('host-actions');box.replaceChildren();const actions={lobby:!state.mainDrawn?['draw','① 隨機抽主力']:['start','② 開始遊戲'],choose:['proxy','代理選卡'],order:['lock','鎖定全部訂單'],locked:['settle','按開盤價結算'],settled:state.round<state.roundCount?['next','下一輪']:['finish','揭曉'],finished:['reset','重新開局']};const [action,label]=actions[state.phase]??[];if(action==='lock'&&hostToken){const both=elem('button','鎖單並結算','primary');both.onclick=lockAndSettle;box.append(both);}if(action){if(action==='proxy')for(const c of hostChoices??[]){const b=elem('button',`代理：${c.direction==='good'?'好':'壞'}｜${c.levelLabel}`);b.onclick=()=>submit('host/action',{...version(),action,cardId:c.id},hostToken);box.append(b);}else{const b=elem('button',label,action==='lock'?'secondary':undefined);if(action==='draw'&&state.playerCount<2)b.disabled=true;b.onclick=()=>{const input={...version(),action};if(action==='reset'){if(prompt('輸入「重新開局」確認：')!=='重新開局')return;input.confirm='重新開局';}submit('host/action',input,hostToken);};box.append(b);}}if(action!=='reset'&&state.playerCount>0){const reset=elem('button','重新開局');reset.onclick=()=>{if(prompt('輸入「重新開局」確認：')!=='重新開局')return;submit('host/action',{...version(),action:'reset',confirm:'重新開局'},hostToken);};box.append(reset);}}
  show('leaderboard',Boolean(state.leaderboard));if(state.leaderboard){const list=$('rank-list');list.replaceChildren();for(const p of state.leaderboard)list.append(elem('li',`${p.rank}. ${p.nickname??p.label}｜期末 ${money(p.wealthCents)}｜相對本人起始 ${p.returnPct}%${state.phase==='finished'?`｜起始 ${money(p.initialWealthCents)}｜${position(p.shares)}`:''}`));set('ranking-note',`名次以第十輪後下一交易日的未實現持股市值加現金排序；主力起始資產為 ${state.rules.mainLots} 張股票加 ${money(state.rules.mainCashCents)} 現金，其他人為 ${money(state.rules.initialCents)} 現金。報酬率各以本人起始資產計。`);}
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
  set('order-count',`已下單 ${state.submittedCount??0} / ${state.playerCount} 人`);
  set('order-seconds',left?`還有 ${left} 秒`:'時間到，等老師鎖單');
  const bar=$('order-bar');if(bar)bar.style.width=`${left/ORDER_SECONDS*100}%`;
}
async function lockAndSettle(){
  if(busy)return;busy=true;
  try{
    let result=await call('host/action',{token:hostToken,body:{...version(),action:'lock'}});state=result.state;hostChoices=result.choices??null;
    result=await call('host/action',{token:hostToken,body:{...version(),action:'settle'}});state=result.state;hostChoices=result.choices??null;hostError='';
    render();
  }catch(e){hostError=`鎖單並結算沒完成：${e.message}。請看目前階段，改用分步按鈕。`;render();}
  finally{busy=false;}
}
function renderMainPath(box,rounds){
  const wrap=elem('section',undefined,'main-path-strip');wrap.append(elem('h3','主力這一局走過的路'));
  const list=elem('ol',undefined,'main-path-steps');
  for(const round of rounds){const chosen=round.cards.find(c=>c.id===round.selectedCardId);const li=elem('li',undefined,`main-step ${chosen.direction}`);li.append(elem('span',`第 ${round.round} 輪`,'main-step-round'),elem('span',chosen.direction==='good'?'好':'壞','main-step-dot'),elem('span',chosen.playHeadline,'main-step-headline'));list.append(li);}
  wrap.append(list,elem('p','每輪主力從兩張剪報挑一張給全班看；紅框是主力實際選的，淡色是「如果選另一張」的對照。','main-path-note'));box.append(wrap);
}
function renderReveal(){
  show('reveal',Boolean(state.reveal));if(!state.reveal){set('reveal-title','');for(const id of ['reveal-cards','chart'])$(id)?.replaceChildren();return;}
  const r=state.reveal;
  set('reveal-title',`${r.name}（${r.ticker}）｜主力是「${r.mainNickname}」｜第十輪成交後下一交易日 ${r.finalMark.date} 收盤 ${r.finalMark.close} 元。`);
  const box=$('reveal-cards');box.replaceChildren();
  const replayRounds=r.rounds.filter(round=>round.cards.find(c=>c.id===round.selectedCardId)?.intradayReplay).map(round=>round.round);
  box.append(elem('p',replayRounds.length?`盤中回放輪次：${replayRounds.map(n=>`第 ${n} 輪`).join('、')}。這些輪次的開盤價早於消息，僅供歷史回看。`:'本局已選消息沒有盤中回放輪次。','timing-warning'));
  renderMainPath(box,r.rounds);
  for(const round of r.rounds){
    const chosen=round.cards.find(c=>c.id===round.selectedCardId),pair=elem('div',undefined,'round-pair');
    box.append(elem('h3',`第 ${round.round} 輪：主力選了${chosen.direction==='good'?'好':'壞'}印象卡「${chosen.playHeadline}」`));
    for(const c of [chosen,...round.cards.filter(x=>x!==chosen)]){
      const simulated=c.isClassroomSimulation;
      const timing=simulated?'課堂模擬的假消息，沒有真實發布過；此處只借用同日真實報導的時點。':c.id!==round.selectedCardId?`原報導在所選卡參照日以前${c.sourceWasPublicAtSelectedReference?'已':'尚未'}公開。`:'媒體原報導時間。';
      const factorRead=c.factorTag?`｜四因子判讀：${c.factorRead}`:'';
      const d=elem('div',`${c.id===round.selectedCardId?'已選':'未選'}｜${c.direction==='good'?'好印象':'壞印象'}｜${c.playHeadline}｜${c.category}${factorRead}｜${timing} 時點 ${c.publishedAt}｜查核：${c.verificationResult}｜歷史開 ${c.execution.open}・收 ${c.execution.close}`,`card ${c.direction} ${c===chosen?'chosen-card':'alt-card'}`);
      if(c.factorTag)d.prepend(elem('span',c.factorTag,'factor-badge'));
      d.prepend(elem('span',c===chosen?'主力選了這張':'如果選這張',c===chosen?'chosen-label':'alt-label'));
      const a=elem('a',simulated?'當天的真實報導（對照用）':'原報導');a.href=c.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';d.append(a);pair.append(d);
    }
    box.append(pair);
  }
  box.append(elem('p',r.revealBridge||'消息有真、有假，也有只說一半；先看真實價量，再回簡報看四因子。','factor-bridge'));
  const chart=$('chart');chart.replaceChildren();const bars=r.priceHistory,chartBars=bars.filter(b=>b.date>=r.initialMark.date&&b.date<=r.finalMark.date);
  chart.append(elem('p',`遊戲期間日 K：${r.initialMark.date} 至 ${r.finalMark.date}，共 ${chartBars.length} 個交易日。`));
  drawChart(chart,chartBars,r.rounds);
  const detail=elem('details');detail.append(elem('summary',`展開 ${bars.length} 個交易日的逐日價量明細`));
  for(const b of bars)detail.append(elem('div',`${b.date}　開 ${b.open}　高 ${b.high}　低 ${b.low}　收 ${b.close}　成交 ${new Intl.NumberFormat('zh-TW').format(b.volumeShares)} 股`));
  chart.append(detail);
}
async function refresh(){if(busy)return;if(VIEW==='player'){const stored=localStorage.getItem(PLAYER_KEY);if(stored&&stored!==playerToken){playerToken=stored;me=null;}}try{const result=VIEW==='host'?await call('host',{token:hostToken}):VIEW==='player'&&playerToken?await call('me',{token:playerToken}):{state:await call('state')};state=result.state;me=result.me??me;hostChoices=result.choices??null;render();}catch(e){if(VIEW==='player'&&playerToken&&e.status===401){if(localStorage.getItem(PLAYER_KEY)===playerToken)localStorage.removeItem(PLAYER_KEY);playerToken=null;me=null;try{state=await call('state');render();set('receipt','遊戲已重新開局，請重新加入。');return;}catch(retryError){set('status',retryError.message);return;}}set('status',e.message);if(VIEW==='host'&&e.status===403)show('host-help',true);}}
if(VIEW==='player'){$('join-form').onsubmit=async e=>{e.preventDefault();try{const r=await call('join',{body:{nickname:$('nickname').value}});playerToken=r.token;localStorage.setItem(PLAYER_KEY,playerToken);state=r.state;me=r.me;render();}catch(x){set('status',x.message);}};$('order-form').onsubmit=e=>{e.preventDefault();const action=$('action').value;submit('order',{...version(),action,lots:['hold','buyQuarter','sellQuarter'].includes(action)?0:Number($('lots').value)},playerToken);};}
refresh();setInterval(refresh,2500);
