import fs from 'node:fs';

export const RULES=Object.freeze({mainLots:10,sharesPerLot:1000,initialCents:100_000_000,mainCashCents:10_000_000});
const date=/^\d{4}-\d{2}-\d{2}$/;
const price=n=>Number.isFinite(n)&&n>0&&Number.isSafeInteger(Math.round(n*100));
export const cents=n=>Math.round(n*100);
const shares=p=>Math.round(p.lots*RULES.sharesPerLot);
export const wealth=(p,close)=>p.cashCents+shares(p)*cents(close);
const error=(status,message)=>Object.assign(Error(message),{status});
const must=(condition,message)=>{if(!condition)throw Error(message);};

export function loadMarketV2({scenarioFile,ohlcFile}){
  must(scenarioFile&&ohlcFile,'V2 requires a verified scenario and OHLC file');
  const scenario=JSON.parse(fs.readFileSync(scenarioFile,'utf8'));
  const ohlc=JSON.parse(fs.readFileSync(ohlcFile,'utf8'));
  must(scenario.schema==='stock-game-branches/2'&&Array.isArray(scenario.rounds)&&[5,10].includes(scenario.rounds.length),'V2 requires five legacy or ten verified rounds');
  must(scenario.name&&scenario.ticker&&scenario.pricePolicy&&scenario.corporateActionPolicy&&scenario.costPolicy,'scenario provenance/policy missing');
  must(scenario.revealBridge===undefined||typeof scenario.revealBridge==='string'&&scenario.revealBridge.length>0,'invalid reveal bridge');
  must(ohlc.ticker===scenario.ticker&&Array.isArray(ohlc.bars),'invalid OHLC');
  const bars=new Map();let prior='',priorClose=null;
  for(const b of ohlc.bars){must(date.test(b.date)&&b.date>prior&&['open','high','low','close'].every(k=>price(b[k]))&&Number.isSafeInteger(b.volumeShares)&&b.volumeShares>=0&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close),'invalid OHLC/volume bar');if(priorClose!==null)must(b.high<=priorClose*1.1+1e-8&&b.low>=priorClose*.9-1e-8,`TWSE daily limit differs from previous close on ${b.date}; check corporate action/reference price before changing OHLC`);bars.set(b.date,b);prior=b.date;priorClose=b.close;}
  const dates=[...bars.keys()];
  const matching=(point,field)=>must(point&&date.test(point.date)&&price(point[field])&&bars.get(point.date)?.[field]===point[field],`${field} differs from OHLC`);
  matching(scenario.initialMark,'close');matching(scenario.finalMark,'close');
  const ids=new Set();
  for(const [i,round] of scenario.rounds.entries()){
    must(round.cards?.good&&round.cards?.bad,'missing paired cards');
    must(round.cards.good.execution.date!==round.cards.bad.execution.date,'paired branches must jump to different real trading dates');
    for(const direction of ['good','bad']){
      const c=round.cards[direction];
      must(c.direction===direction&&c.id&&!ids.has(c.id)&&c.levelLabel&&c.playHeadline&&c.playBody&&c.sourceUrl&&c.sourceType&&c.category&&c.verificationResult,'card verification missing');ids.add(c.id);
      must(c.factors===undefined||Array.isArray(c.factors)&&c.factors.every(f=>['轉','缺','漲','財'].includes(f))&&new Set(c.factors).size===c.factors.length,'invalid factor tags');
      must(c.factorTag===undefined||['轉','缺','漲','財','轉？','缺？','漲？','財？','非四因子'].includes(c.factorTag)&&typeof c.factorRead==='string'&&c.factorRead.length>0,'invalid four-factor reading');
      must(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:[+-]\d{2}:\d{2}|Z)$/.test(c.publishedAt)&&!Number.isNaN(Date.parse(c.publishedAt)),'invalid media publication time');
      matching(c.reference,'close');matching(c.execution,'open');matching(c.execution,'close');
      const publishedDay=c.publishedAt.slice(0,10),localTime=c.publishedAt.slice(11,16);
      must(c.publishedAt.endsWith('+08:00'),'card time must be Asia/Taipei local time');
      const postClose=localTime>='13:30',expectedReference=dates.filter(d=>d<publishedDay||(postClose&&d===publishedDay)).at(-1),expectedExecution=postClose?dates.find(d=>d>publishedDay):publishedDay;
      must(bars.has(expectedExecution)&&c.reference.date===expectedReference&&c.reference.date>=scenario.initialMark.date&&c.execution.date===expectedExecution&&c.reference.date<c.execution.date,'card date is not the known previous close / decision-day open');
      must(![c.playHeadline,c.playBody].some(t=>t.includes(scenario.name)||t.includes(scenario.ticker)||/\d{4}-\d{2}-\d{2}|https?:\/\//.test(t)),'play text leaks identity/date');
      must(scenario.initialMark.date<c.publishedAt.slice(0,10),'initial mark is not before first publication');
      if(i){const previous=scenario.rounds[i-1].cards;must(['good','bad'].every(k=>(previous[k].execution.date<publishedDay||previous[k].execution.date===publishedDay&&postClose)&&previous[k].execution.date<c.execution.date),'round branch chronology reverses');}
      if(i===scenario.rounds.length-1){const nextTradingDay=dates.find(d=>d>c.execution.date);must(nextTradingDay&&scenario.finalMark.date>=nextTradingDay,'last branch has no next-trading-day final mark');}
      else must(scenario.finalMark.date>=c.execution.date,'final mark precedes branch trade');
    }
  }
  return {scenario,bars:ohlc.bars};
}

export function freshState(){return {schema:'real-game-state/2',revision:0,phase:'lobby',round:0,mainId:null,rounds:[],players:[]};}
export function validateStateV2(s){
  must(s?.schema==='real-game-state/2'&&Number.isSafeInteger(s.revision)&&s.revision>=0&&['lobby','choose','order','locked','settled','finished'].includes(s.phase)&&Number.isInteger(s.round)&&s.round>=0&&s.round<=10&&Array.isArray(s.players)&&Array.isArray(s.rounds),'invalid state');
  must((s.phase==='lobby')===(s.round===0)&&s.rounds.length===s.round,'invalid round');
  must(s.mainId===null||s.players.some(p=>p.id===s.mainId),'unknown main');
  must(s.phase==='lobby'||s.mainId!==null,'main not drawn');
  const ids=new Set(),tokens=new Set(),names=new Set();
  for(const p of s.players){
    must(p.id&&p.tokenHash&&!ids.has(p.id)&&!tokens.has(p.tokenHash)&&!names.has(p.nickname.toLowerCase())&&Number.isSafeInteger(p.cashCents)&&p.cashCents>=0&&Number.isSafeInteger(shares(p))&&shares(p)>=0&&Math.abs(p.lots*RULES.sharesPerLot-shares(p))<1e-8&&Number.isInteger(p.actionsUsed)&&p.actionsUsed>=0&&p.orders&&p.identityGuesses&&Array.isArray(p.trades),'invalid player');
    ids.add(p.id);tokens.add(p.tokenHash);names.add(p.nickname.toLowerCase());
  }
  s.rounds.forEach((r,i)=>{must(r.round===i+1&&typeof r.locked==='boolean'&&typeof r.settled==='boolean'&&(!r.settled||r.locked&&r.result),'invalid round record');});
  return s;
}
export function newRound(round){return {round,selectedCardId:null,selectedBy:null,locked:false,settled:false,result:null};}
const card=(s,m)=>Object.values(m.scenario.rounds[s.round-1].cards).find(c=>c.id===s.rounds[s.round-1].selectedCardId);
const finalMark=(s,m)=>{const last=s.rounds.at(-1),selected=Object.values(m.scenario.rounds.at(-1).cards).find(c=>c.id===last.selectedCardId),bar=m.bars.find(b=>b.date>selected.execution.date);must(bar,'missing next trading day for final ranking');return {date:bar.date,close:bar.close};};
const checkVersion=(s,input)=>{if(input.round!==s.round||input.phase!==s.phase)throw error(409,'畫面已更新，請重新確認');};
const randint=(random,n)=>{const v=random(n);must(Number.isInteger(v)&&v>=0&&v<n,'random source out of range');return v;};
export function applyV2(s,m,actor,operation,input={},random=n=>Math.floor(Math.random()*n)){
  validateStateV2(s);
  const next=structuredClone(s),current=()=>next.rounds[next.round-1];
  if(operation==='join'){
    if(next.phase!=='lobby')throw error(409,'開賽後只能旁觀');
    const name=String(input.nickname??'').trim().replace(/\s+/g,' ');
    if(!name||name.length>16||/[\p{C}<>]/u.test(name)||name.includes(m.scenario.name)||name.includes(m.scenario.ticker)||/(?:19|20)\d\d/.test(name))throw error(400,'暱稱不合規');
    if(next.players.some(p=>p.nickname.toLowerCase()===name.toLowerCase()))throw error(409,'暱稱已有人使用');
    next.players.push({id:input.id,nickname:name,tokenHash:input.tokenHash,cashCents:RULES.initialCents,lots:0,actionsUsed:0,orders:{},identityGuesses:{},trades:[]});
  }else{
    checkVersion(next,input);
    const p=next.players.find(x=>x.id===actor);
    if(['choice','order','guess'].includes(operation)&&!p)throw error(401,'請重新加入');
    if(operation==='draw'){
      if(actor!=='host'||next.phase!=='lobby'||next.mainId||next.players.length<2)throw error(409,'目前不能抽主力');
      const main=next.players[randint(random,next.players.length)];next.mainId=main.id;main.lots=RULES.mainLots;main.cashCents=RULES.mainCashCents;
    }else if(operation==='start'){
      if(actor!=='host'||next.phase!=='lobby'||!next.mainId)throw error(409,'請先抽主力');
      next.phase='choose';next.round=1;next.rounds.push(newRound(1));
    }else if(operation==='choice'||operation==='proxy'){
      if(next.phase!=='choose'||(operation==='choice'?actor!==next.mainId:actor!=='host'))throw error(409,'目前不能選卡');
      const selected=Object.values(m.scenario.rounds[next.round-1].cards).find(c=>c.id===input.cardId);
      if(!selected)throw error(400,'請選本輪卡片');
      if(next.round>1){const previous=next.rounds[next.round-2],old=Object.values(m.scenario.rounds[next.round-2].cards).find(c=>c.id===previous.selectedCardId),sameDayAfterClose=old.execution.date===selected.publishedAt.slice(0,10)&&selected.publishedAt.slice(11,16)>='13:30';if(old.execution.date>selected.publishedAt.slice(0,10)||old.execution.date===selected.publishedAt.slice(0,10)&&!sameDayAfterClose||old.execution.date>=selected.execution.date)throw error(409,'選卡會讓時間倒退');}
      current().selectedCardId=selected.id;current().selectedBy=operation==='choice'?'main':'host';next.phase='order';
    }else if(operation==='guess'){
      if(!['choose','order'].includes(next.phase)||!next.players.some(x=>x.id===input.playerId))throw error(409,'目前不能猜測');
      p.identityGuesses[String(next.round)]=input.playerId;
    }else if(operation==='order'){
      if(next.phase!=='order'||!['buy','sell','buyQuarter','sellQuarter','hold'].includes(input.action))throw error(409,'目前不能下單');
      if(['buy','sell'].includes(input.action)&&(!Number.isSafeInteger(input.lots)||input.lots<=0))throw error(400,'張數必須是正整數');
      const chosen=card(next,m),shareCost=cents(chosen.execution.open);
      const requestedShares=input.action==='hold'?0:input.action==='buyQuarter'?Math.floor(p.cashCents/4/shareCost):input.action==='sellQuarter'?Math.min(shares(p),Math.max(1,Math.floor(shares(p)/4))):input.lots*RULES.sharesPerLot;
      const action=input.action==='buyQuarter'?'buy':input.action==='sellQuarter'?'sell':input.action;
      if(!Number.isSafeInteger(requestedShares)||requestedShares<0||(input.action==='buy'||input.action==='sell')&&requestedShares<1000)throw error(400,'張數不合規');
      if(action==='sell'&&shares(p)<requestedShares)throw error(409,'持股不足');
      p.orders[String(next.round)]={action,requestedShares,selection:input.action};
    }else if(operation==='lock'){
      if(actor!=='host'||next.phase!=='order')throw error(409,'目前不能鎖單');
      current().locked=true;next.phase='locked';
    }else if(operation==='settle'){
      if(actor!=='host'||next.phase!=='locked')throw error(409,'請先鎖單');
      const chosen=card(next,m),priceCents=cents(chosen.execution.open),filled={};
      const sellers=next.players.filter(p=>p.orders[String(next.round)]?.action==='sell');
      for(const p of sellers){const requestedShares=p.orders[String(next.round)].requestedShares,actualShares=Math.min(requestedShares,shares(p));filled[p.id]=actualShares;if(actualShares){p.lots=(shares(p)-actualShares)/1000;p.cashCents+=actualShares*priceCents;p.actionsUsed++;}p.trades.push({round:next.round,action:'sell',requestedShares,filledShares:actualShares,requested:requestedShares/1000,filled:actualShares/1000,priceCents:actualShares?priceCents:null});}
      const buyers=next.players.filter(p=>p.orders[String(next.round)]?.action==='buy');
      for(const p of buyers){const requestedShares=p.orders[String(next.round)].requestedShares,actualShares=Math.min(requestedShares,Math.floor(p.cashCents/priceCents));filled[p.id]=actualShares;if(actualShares){p.lots=(shares(p)+actualShares)/1000;p.cashCents-=actualShares*priceCents;p.actionsUsed++;}p.trades.push({round:next.round,action:'buy',requestedShares,filledShares:actualShares,requested:requestedShares/1000,filled:actualShares/1000,priceCents:actualShares?priceCents:null});}
      current().result={open:chosen.execution.open,close:chosen.execution.close,filled};current().settled=true;next.phase='settled';
    }else if(operation==='next'){
      if(actor!=='host'||next.phase!=='settled'||next.round===m.scenario.rounds.length)throw error(409,'目前不能進下一輪');
      next.round++;next.rounds.push(newRound(next.round));next.phase='choose';
    }else if(operation==='finish'){
      if(actor!=='host'||next.phase!=='settled'||next.round!==m.scenario.rounds.length)throw error(409,'最後一輪結算後才能揭曉');next.phase='finished';
    }else if(operation==='reset'){
      if(actor!=='host'||input.confirm!=='重新開局')throw error(400,'請確認重新開局');return validateStateV2({...freshState(),revision:s.revision+1});
    }else throw error(400,'未知操作');
  }
  next.revision=s.revision+1;return validateStateV2(next);
}

export function leaderboardV2(s,m,close){
  const rows=s.players.map(p=>{const initial=p.id===s.mainId?RULES.mainCashCents+RULES.mainLots*RULES.sharesPerLot*cents(m.scenario.initialMark.close):RULES.initialCents;return {id:p.id,nickname:p.nickname,lots:p.lots,shares:shares(p),actionsUsed:p.actionsUsed,initialWealthCents:initial,wealthCents:wealth(p,close),returnPct:Math.round((wealth(p,close)/initial-1)*10000)/100,guessedMain:p.identityGuesses[String(m.scenario.rounds.length)]===s.mainId&&p.id!==s.mainId};});
  rows.sort((a,b)=>b.wealthCents-a.wealthCents||a.nickname.localeCompare(b.nickname,'zh-Hant'));
  let rank=0,prior=null;return rows.map((row,i)=>{if(row.wealthCents!==prior)rank=i+1;prior=row.wealthCents;return {...row,rank};});
}
export function publicStateV2(s,m){
  const finished=s.phase==='finished',chosen=s.round?card(s,m):null;
  const priorChosen=s.round>1?Object.values(m.scenario.rounds[s.round-2].cards).find(c=>c.id===s.rounds[s.round-2].selectedCardId):null;
  const terminal=finished?finalMark(s,m):null;
  const known=finished?terminal.close:s.phase==='lobby'?null:s.phase==='choose'?(priorChosen?.execution.close??m.scenario.initialMark.close):s.phase==='settled'?chosen.execution.close:chosen.execution.open;
  const gapSessions=chosen&&priorChosen?m.bars.filter(b=>b.date>priorChosen.execution.date&&b.date<=chosen.reference.date).length:null;
  const view={schema:s.schema,revision:s.revision,phase:s.phase,round:s.round,roundCount:m.scenario.rounds.length,playerCount:s.players.length,players:s.players.map(p=>({id:p.id,nickname:p.nickname})),rules:finished?RULES:{sharesPerLot:RULES.sharesPerLot},mainDrawn:Boolean(s.mainId),price:known,gapSessions,previousClose:gapSessions===null?null:priorChosen.execution.close,card:s.phase==='order'||s.phase==='locked'||s.phase==='settled'?{id:chosen.id,direction:chosen.direction,headline:chosen.playHeadline,body:chosen.playBody,referenceClose:chosen.reference.close,decisionOpen:chosen.execution.open,decisionTiming:chosen.execution.date===chosen.publishedAt.slice(0,10)?'當日':'下一交易日',intradayReplay:chosen.publishedAt.slice(11,16)>='09:00'&&chosen.publishedAt.slice(11,16)<'13:30'}:null,submittedCount:s.phase==='order'?s.players.filter(p=>p.orders[String(s.round)]).length:null,history:s.rounds.filter(r=>r.settled).map(r=>({round:r.round,open:r.result.open,close:r.result.close,filledShares:Object.values(r.result.filled).reduce((n,count)=>n+count,0)}))};
  if(finished)view.leaderboard=leaderboardV2(s,m,terminal.close);
  if(finished)view.reveal={name:m.scenario.name,ticker:m.scenario.ticker,mainId:s.mainId,mainNickname:s.players.find(p=>p.id===s.mainId)?.nickname,rounds:m.scenario.rounds.map((r,i)=>({round:i+1,selectedCardId:s.rounds[i].selectedCardId,cards:Object.values(r.cards).map(c=>({...c,intradayReplay:c.publishedAt.slice(11,16)>='09:00'&&c.publishedAt.slice(11,16)<'13:30',isClassroomSimulation:c.sourceType.includes('課堂模擬'),sourceWasPublicAtSelectedReference:c.sourceType.includes('課堂模擬')?null:c.id!==s.rounds[i].selectedCardId&&c.publishedAt.slice(0,10)<=Object.values(r.cards).find(x=>x.id===s.rounds[i].selectedCardId).reference.date}))})),revealBridge:m.scenario.revealBridge??'',initialMark:m.scenario.initialMark,finalMark:terminal,priceHistory:m.bars.filter(b=>b.date<=terminal.date),pricePolicy:m.scenario.pricePolicy,corporateActionPolicy:m.scenario.corporateActionPolicy,costPolicy:m.scenario.costPolicy};
  return view;
}
export function selfViewV2(p,s,m){
  const chosen=s.round?card(s,m):null,previous=s.round>1?Object.values(m.scenario.rounds[s.round-2].cards).find(c=>c.id===s.rounds[s.round-2].selectedCardId):null,mark=s.phase==='finished'?finalMark(s,m).close:s.phase==='settled'?chosen.execution.close:s.phase==='choose'?(previous?.execution.close??m.scenario.initialMark.close):chosen?.execution.open??m.scenario.initialMark.close;
  return {id:p.id,nickname:p.nickname,isMain:p.id===s.mainId,cashCents:p.cashCents,lots:p.lots,shares:shares(p),wealthCents:wealth(p,mark),actionsUsed:p.actionsUsed,order:s.phase==='order'?p.orders[String(s.round)]??null:null,guess:['choose','order'].includes(s.phase)?p.identityGuesses[String(s.round)]??null:null,trades:p.trades,choices:s.phase==='choose'&&p.id===s.mainId?Object.values(m.scenario.rounds[s.round-1].cards).map(c=>({id:c.id,direction:c.direction,levelLabel:c.levelLabel})):null};
}
