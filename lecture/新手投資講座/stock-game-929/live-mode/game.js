const VIEW=document.body.dataset.view;
const BASE='/invest-class/game-929/live/api/';
const PLAYER_KEY='jcv.game-929-live.player';
const HOST_KEY='jcv.game-929-live.host';
const NAMES={buyAll:'用剩餘現金買',buyQuarter:'拿 ¼ 資金試單',sellQuarter:'賣 ¼ 持股',sellAll:'全部賣出',hold:'觀望／維持'};
const PHASE={lobby:'等候老師選第一則消息',decision:'本輪可做決定',settled:'本輪已結算',finished:'五輪已結束'};
const $=id=>document.getElementById(id);
const set=(id,value)=>{if($(id))$(id).textContent=value;};
const show=(id,value)=>{if($(id))$(id).hidden=!value;};
const fmt=value=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(value);
const storage=(kind,key,value)=>{try{if(value===undefined)return window[kind].getItem(key);window[kind].setItem(key,value);return true;}catch{return value===undefined?null:false;}};
let state=null,me=null,hostOptions=null,playerToken=storage('localStorage',PLAYER_KEY),hostToken=null,choice=null,busy=false,polling=false;

async function request(endpoint,{method='GET',token,body}={}){
  const response=await fetch(BASE+endpoint,{method,cache:'no-store',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const value=await response.json();
  if(!response.ok)throw Error(value.error??'連線失敗');
  return value;
}

function tagNodes(id,tags){const box=$(id);if(!box)return;box.replaceChildren();for(const tag of tags??[]){const el=document.createElement('span');el.className='tag';el.textContent=tag;box.append(el);}}
function rule(){return state?.phase==='lobby'?'老師將選消息並輸入第一輪成交價。':'老師已公布本輪成交價；學員看見消息與價格後下單，結算時按這個價成交。';}

function renderHistory(){const list=$('history');if(!list)return;list.replaceChildren();for(const row of state?.history??[]){const item=document.createElement('li');item.textContent=`第 ${row.round} 輪｜${row.message}｜${row.settlementPrice===undefined?`已報價 ${fmt(row.tradePrice)} 元・等候結算`:`成交 ${fmt(row.executionPrice)} 元・本輪結算`}`;list.append(item);}if(!list.children.length){const item=document.createElement('li');item.textContent='尚未開始。';list.append(item);}}
function renderReveal(){show('reveal',state?.phase==='finished');const list=$('reveal-list');if(!list||state?.phase!=='finished')return;list.replaceChildren();for(const row of state.revealedRounds??[]){const card=document.createElement('div');card.className='reveal-row';const number=document.createElement('strong');number.textContent=String(row.round);const chosen=document.createElement('div');const unchosen=document.createElement('div');const c=document.createElement('strong');c.textContent=`已選｜${row.chosen.factors.join('・')}`;chosen.append(c,document.createTextNode(row.chosen.message));const u=document.createElement('strong');u.textContent=`未選｜${row.unchosen.factors.join('・')}`;unchosen.append(u,document.createTextNode(row.unchosen.message));card.append(number,chosen,unchosen);list.append(card);}}

function render(){if(!state)return;
  set('round-label',state.phase==='lobby'?'準備第 1 輪':`第 ${state.round} / 5 輪`);set('phase-label',PHASE[state.phase]);set('price',fmt(state.currentPrice));set('price-label',state.phase==='lobby'?'開場參考價（課堂模擬）':'本輪成交價（課堂模擬）');set('trade-rule',rule());set('player-count',VIEW==='projection'?`${state.playerCount} 人已加入`:state.playerCount);set('submitted-count',state.phase==='decision'?state.submittedCount:'—');
  const current=state.history.at(-1),visible=state.phase!=='lobby';set('news',visible?current?.message??'':'老師正在選消息。');tagNodes('factors',visible?current?.factors:[]);
  renderHistory();renderReveal();
  if(VIEW==='player')renderPlayer();if(VIEW==='host')renderHost();if(VIEW==='projection')renderProjection();
}

function renderPlayer(){show('join-panel',!me);show('game-panel',Boolean(me));if(!me)return;
  set('my-name',me.nickname);set('wealth',`${fmt(me.wealth)} 元`);set('cash',`${fmt(me.cash)} 元`);set('shares',`${fmt(me.shares)} 股`);set('actions-left',`${me.actionsLeft} 次`);show('order-panel',state.phase==='decision');
  for(const button of document.querySelectorAll('[data-action]')){const action=button.dataset.action;button.classList.toggle('selected',me.order===action);button.disabled=busy||(action!=='hold'&&me.actionsLeft===0)||(action.startsWith('sell')&&me.shares===0)||(action.startsWith('buy')&&me.cash<=0);}
  if(state.phase==='decision')set('order-receipt',me.order?`本輪已選：${NAMES[me.order]}；老師結算前可改選。`:state.history.at(-1)?.correctionsUsed?'本輪結算已撤回，請重新下單。':'');
  const lastTrade=me.trades?.at(-1);if(state.phase!=='decision'&&lastTrade?.round===state.round)set('order-receipt',lastTrade.executed?`本輪 ${NAMES[lastTrade.action]}：${fmt(lastTrade.shares)} 股，成交 ${fmt(lastTrade.price)} 元。`:`本輪未成交：${lastTrade.reason}；未扣買賣機會。`);
}

function option(buttonId,side){const button=$(buttonId),row=hostOptions;if(!button)return;button.classList.toggle('selected',choice===side);button.disabled=busy||!row;button.querySelector('.choice-text').textContent=row?.[side]??'';button.querySelector('.choice-tags').textContent=row?.[`${side}Factors`]?.join('・')??'';button.querySelector('.choice-price').textContent=row?`建議 ${fmt(row[`${side}SuggestedPrice`])} 元｜需手動輸入`:'';}
function renderHost(){const canChoose=['lobby','settled'].includes(state.phase)&&state.round<5;
  show('host-choices',canChoose);show('host-settle',state.phase==='decision');show('host-finish',state.phase==='settled'&&state.round===5);
  show('host-reopen',state.phase==='settled'&&state.history.at(-1)?.correctionsUsed===0);
  show('host-reprice',state.phase==='decision'&&state.history.at(-1)?.correctionsUsed===1&&state.submittedCount===0);
  option('good-choice','good');option('bad-choice','bad');set('published-news',state.phase==='decision'?state.history.at(-1)?.message??'':'');set('settle-rule',rule());
  $('publish').disabled=busy||!choice||!canChoose;$('settle').disabled=busy;$('finish').disabled=busy;$('reset').disabled=busy;$('reopen').disabled=busy;$('reprice-button').disabled=busy;
}
function renderProjection(){set('projection-prompt',state.phase==='decision'?`${state.history.at(-1)?.correctionsUsed?'本輪已撤回，請重新下單。':'請在手機選擇。'}已明確選擇 ${state.submittedCount} / ${state.playerCount} 人；沒按就維持。`:state.phase==='settled'&&state.round<5?'本輪已結算。下一則消息由老師選擇。':state.phase==='settled'?'五輪已結算。準備揭曉沒選的消息。':state.phase==='finished'?'同一家公司，同一輪也有另一面。回看你當時憑什麼決定。':'用手機加入。每人 100 萬元模擬資金，五輪合計四次買賣。');}

function accept(value){if(value.state)state=value.state;if(value.me)me=value.me;if('options'in value)hostOptions=value.options;render();set('connection','');}
async function refresh(){if(polling||busy)return;polling=true;try{
  if(VIEW==='player'&&playerToken){try{accept(await request('me',{token:playerToken}));}catch(error){if(error.message==='請重新加入'){playerToken=null;me=null;try{window.localStorage.removeItem(PLAYER_KEY);}catch{};accept({state:await request('state')});}else throw error;}}
  else if(VIEW==='host'){if(!hostToken){set('connection','請用講者提供的私人主持連結開啟本頁。');return;}accept(await request('host',{token:hostToken}));}
  else accept({state:await request('state')});
}catch(error){set('connection',`連線暫時中斷：${error.message}`);}finally{polling=false;}}

async function act(endpoint,body,token,receipt='connection'){if(busy)return;busy=true;render();set(receipt,'送出中…');try{const value=await request(endpoint,{method:'POST',body,token});accept(value);set(receipt,'已送出，畫面已更新。');return true;}catch(error){set(receipt,error.message);await refresh();return false;}finally{busy=false;render();}}
function priceInput(id){const price=Number($(id).value);if(!Number.isFinite(price)||price<=0||Math.abs(Math.round(price*100)-price*100)>1e-7){set('connection','請輸入大於零、最多兩位小數的課堂模擬成交價。');return null;}return price;}
function confirmedMove(price,reference){const change=(price/reference-1)*100;if(Math.abs(change)<=20+1e-10)return false;return confirm(`價格變動超過 20%。\n上回 ${fmt(reference)} 元 → 本輪 ${fmt(price)} 元（${change>=0?'+':''}${change.toFixed(2)}%）。\n請核對是否多打一個 0；確定公布嗎？`)?true:null;}

if(VIEW==='host'){
  const fragment=new URLSearchParams(location.hash.slice(1)).get('token');if(fragment){hostToken=fragment;storage('sessionStorage',HOST_KEY,hostToken);history.replaceState(null,'',location.pathname+location.search);}else hostToken=storage('sessionStorage',HOST_KEY);
  document.querySelectorAll('[data-choice]').forEach(button=>button.addEventListener('click',()=>{choice=button.dataset.choice;render();}));
  $('publish').addEventListener('click',async()=>{if(!choice||!state)return;const tradePrice=priceInput('trade-price');if(tradePrice===null)return;const confirmLargeMove=confirmedMove(tradePrice,state.currentPrice);if(confirmLargeMove===null)return;const ok=await act('host/action',{action:'publish',choice,tradePrice,confirmLargeMove,expectedRound:state.round,expectedPhase:state.phase},hostToken);if(ok){choice=null;$('trade-price').value='';}});
  $('settle').addEventListener('click',()=>act('host/action',{action:'settle',expectedRound:state.round,expectedPhase:state.phase},hostToken));
  $('reopen').addEventListener('click',()=>{if(confirm('撤回本輪結算？全班本輪交易會還原，學員需重新下單；本輪只可撤回一次。'))act('host/action',{action:'reopen',confirm:true,expectedRound:state.round,expectedPhase:state.phase},hostToken);});
  $('reprice-button').addEventListener('click',()=>{const tradePrice=priceInput('reprice');if(tradePrice===null)return;const confirmLargeMove=confirmedMove(tradePrice,state.history.at(-1).referencePrice);if(confirmLargeMove===null)return;act('host/action',{action:'reprice',tradePrice,confirmLargeMove,expectedRound:state.round,expectedPhase:state.phase},hostToken).then(ok=>{if(ok)$('reprice').value='';});});
  $('finish').addEventListener('click',()=>act('host/action',{action:'finish',expectedRound:state.round,expectedPhase:state.phase},hostToken));
  $('reset').addEventListener('click',()=>{if(prompt('重新開局將清除本場所有交易單。請輸入「重新開局」確認：')==='重新開局')act('host/action',{action:'reset',confirm:'重新開局',expectedRound:state.round,expectedPhase:state.phase},hostToken);});
}
if(VIEW==='player'){
  $('join-form').addEventListener('submit',async event=>{event.preventDefault();if(busy)return;busy=true;set('connection','加入中…');try{const value=await request('join',{method:'POST',body:{nickname:$('nickname').value.trim()}});playerToken=value.token;storage('localStorage',PLAYER_KEY,playerToken);accept(value);}catch(error){set('connection',error.message);}finally{busy=false;render();}});
  document.querySelectorAll('[data-action]').forEach(button=>button.addEventListener('click',()=>{if(state&&playerToken)act('order',{round:state.round,action:button.dataset.action},playerToken,'order-receipt');}));
}
refresh();setInterval(refresh,1200);
