import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// 真實股價五輪：價格只讀 ../scenario.json（已查證）並逐價對 ../ohlc-2615.json。
// 玩家（主力）只控制「消息何時公布」與「這一輪放出幾張」；成交價與記帳價是歷史，
// 任何選擇都改不了。所以伺服器啟動時若價格對不上日線，直接拒絕啟動。
const here=path.dirname(fileURLToPath(import.meta.url));
export const BASE='/invest-class/game-929/real';
export const STAGE_IDS=Object.freeze(['r1','r2','r4','r5','r6']);
export const RULES=Object.freeze({totalLots:20,mainLots:10,poolLots:10,sharesPerLot:1000,maxTrades:4,maxDelays:2,maxRelease:3,startingCash:1_000_000,mainTarget:6});
const ORDERS=new Set(['buy','sell','hold']);
const DISCLOSE=new Set(['publish','delay']);
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const STATIC=new Map([['player.html','text/html; charset=utf-8'],['host.html','text/html; charset=utf-8'],['projection.html','text/html; charset=utf-8'],['game.css','text/css; charset=utf-8'],['game.js','text/javascript; charset=utf-8'],['join-qr.svg','image/svg+xml']]);

const fail=(status,message)=>Object.assign(new Error(message),{status});
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const bearer=req=>/^Bearer (\S+)$/.exec(String(req.headers.authorization??''))?.[1]??null;
const isPrice=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
const toCents=price=>Math.round(price*100);
const lotCostCents=price=>toCents(price)*RULES.sharesPerLot;
const money=cents=>cents/100;

function json(res,status,value){
  const body=JSON.stringify(value);
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(body);
}

async function readBody(req){
  if(!String(req.headers['content-type']??'').toLowerCase().startsWith('application/json'))throw fail(415,'請送出 JSON');
  const chunks=[];let bytes=0;
  for await(const chunk of req){bytes+=chunk.length;if(bytes>8192)throw fail(413,'資料過大');chunks.push(chunk);}
  try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}
  catch{throw fail(400,'JSON 格式錯誤');}
}

function write(file,value){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temp=`${file}.${process.pid}.tmp`;
  try{
    const fd=fs.openSync(temp,'w',0o600);
    try{fs.writeFileSync(fd,`${JSON.stringify(value,null,2)}\n`);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(temp,file);
    const directory=fs.openSync(path.dirname(file),'r');
    try{fs.fsyncSync(directory);}finally{fs.closeSync(directory);}
  }finally{if(fs.existsSync(temp))fs.rmSync(temp);}
}

// ---------------------------------------------------------------- 史料
export function loadMarket({scenarioFile=path.join(here,'..','scenario.json'),ohlcFile=path.join(here,'..','ohlc-2615.json')}={}){
  const scenario=JSON.parse(fs.readFileSync(scenarioFile,'utf8'));
  const ohlc=JSON.parse(fs.readFileSync(ohlcFile,'utf8'));
  if(scenario?.schema!=='stock-game-scenario/1'||!scenario.name||!scenario.ticker||!Array.isArray(scenario.rounds))throw Error('invalid scenario');
  if(ohlc?.schema!=='stock-game-ohlc/1'||ohlc.ticker!==scenario.ticker||!Array.isArray(ohlc.bars)||ohlc.bars.length<2)throw Error('invalid OHLC');
  const bars=new Map();let previous='';
  for(const bar of ohlc.bars){
    if(!DATE.test(bar.date)||bar.date<=previous||!['open','high','low','close'].every(k=>isPrice(bar[k]))||bar.high<Math.max(bar.open,bar.close)||bar.low>Math.min(bar.open,bar.close))throw Error(`invalid OHLC bar ${bar.date}`);
    previous=bar.date;bars.set(bar.date,bar);
  }
  const stages=STAGE_IDS.map((id,i)=>{
    const r=scenario.rounds.find(row=>row.id===id);
    if(!r)throw Error(`scenario round ${id} missing`);
    const x=r.information;
    if(!x||!r.knownReference||!r.execution||!r.mark||!r.reveal)throw Error(`scenario round ${id} incomplete`);
    if(!DATE.test(r.knownReference.date)||!DATE.test(r.execution.date)||r.execution.date!==r.mark.date||r.knownReference.date>=r.execution.date)throw Error(`scenario chronology ${id}`);
    if(!isPrice(r.knownReference.close)||!isPrice(r.execution.open)||!isPrice(r.mark.close))throw Error(`scenario prices ${id}`);
    const reference=bars.get(r.knownReference.date),execution=bars.get(r.execution.date);
    if(!reference||reference.close!==r.knownReference.close)throw Error(`reference close differs from TWSE bar at ${id}`);
    if(!execution||execution.open!==r.execution.open||execution.close!==r.mark.close)throw Error(`execution open/close differs from TWSE bar at ${id}`);
    if(x.publishedAt.slice(0,10)!==r.knownReference.date)throw Error(`news date differs from decision date at ${id}`);
    for(const text of [x.playHeadline,x.playBody,r.reveal.playText])if(typeof text!=='string'||!text.trim()||/[0-9]/.test(text)||text.includes(scenario.name)||text.includes(scenario.ticker)||/https?:\/\//.test(text))throw Error(`play text leaks identity at ${id}`);
    return {stage:i+1,sourceRound:id,information:x,knownReference:r.knownReference,execution:r.execution,mark:r.mark,reveal:r.reveal};
  });
  for(let i=1;i<stages.length;i++)if(stages[i-1].execution.date>=stages[i].knownReference.date)throw Error('stages must move forward in time');
  const final=scenario.finalMark;
  if(!final||!DATE.test(final.date)||bars.get(final.date)?.close!==final.close||final.date<stages.at(-1).execution.date)throw Error('finalMark differs from TWSE bar');
  return {name:scenario.name,ticker:scenario.ticker,pricePolicy:scenario.pricePolicy,stages,finalMark:final,history:{period:ohlc.period,source:ohlc.source,bars:ohlc.bars}};
}

// ---------------------------------------------------------------- 狀態
function fresh(){return {schema:'real-game-state/1',revision:0,phase:'lobby',round:0,mainId:null,main:{lots:RULES.mainLots,sales:[],delaysUsed:0},poolLots:RULES.poolLots,pendingStage:null,stages:[],players:[]};}
function newStage(round){return {round,decidedBy:null,disclose:null,release:0,shown:[],settled:false,correctionsUsed:0};}

export function ledger(s){
  const playerLots=s.players.reduce((sum,p)=>sum+p.lots,0);
  return {pool:s.poolLots,mainLots:s.main.lots,playerLots,total:s.poolLots+s.main.lots+playerLots};
}

function validateState(s){
  if(s?.schema!=='real-game-state/1'||!Number.isSafeInteger(s.revision)||s.revision<0||!['lobby','main','decision','settled','finished'].includes(s.phase)||!Number.isInteger(s.round)||s.round<0||s.round>5||!Array.isArray(s.players)||!Array.isArray(s.stages)||!s.main)throw Error('invalid state');
  if((s.phase==='lobby')!==(s.round===0)||s.stages.length!==s.round||(s.phase==='finished'&&s.round!==5))throw Error('invalid phase');
  if(s.mainId!==null&&!s.players.some(p=>p.id===s.mainId))throw Error('main is not a joined player');
  if(s.phase!=='lobby'&&s.mainId===null)throw Error('game started without a main player');
  if(!Number.isSafeInteger(s.poolLots)||s.poolLots<0||!Number.isSafeInteger(s.main.lots)||s.main.lots<0||s.main.lots>RULES.mainLots||!Array.isArray(s.main.sales))throw Error('invalid lots');
  if(!Number.isInteger(s.main.delaysUsed)||s.main.delaysUsed<0||s.main.delaysUsed>RULES.maxDelays)throw Error('invalid delays');
  const soldByMain=s.main.sales.reduce((sum,row)=>sum+row.lots,0);
  if(soldByMain+s.main.lots!==RULES.mainLots)throw Error('main lots and sales differ');
  const ids=new Set(),names=new Set(),tokens=new Set();
  for(const p of s.players){
    const key=String(p.nickname??'').toLocaleLowerCase('zh-Hant');
    if(!p.id||!p.tokenHash||!key||ids.has(p.id)||names.has(key)||tokens.has(p.tokenHash)||!Number.isSafeInteger(p.cashCents)||p.cashCents<0||!Number.isSafeInteger(p.lots)||p.lots<0||!Number.isInteger(p.actionsUsed)||p.actionsUsed<0||p.actionsUsed>RULES.maxTrades||!p.orders||typeof p.orders!=='object'||!Array.isArray(p.trades))throw Error('invalid player');
    if(p.id===s.mainId&&(p.lots!==0||p.actionsUsed!==0))throw Error('main player cannot hold retail lots');
    ids.add(p.id);names.add(key);tokens.add(p.tokenHash);
  }
  // 20 張守恆：主力 + 市場池 + 所有散戶。任何成交都只是在三者之間搬移。
  if(ledger(s).total!==RULES.totalLots)throw Error(`lots not conserved: ${JSON.stringify(ledger(s))}`);
  const pendingOk=s.pendingStage===null||(Number.isInteger(s.pendingStage)&&s.pendingStage<5&&((s.pendingStage===s.round&&['decision','settled'].includes(s.phase)&&s.stages[s.round-1].disclose==='delay')||(s.pendingStage===s.round-1&&s.phase==='main')));
  if(!pendingOk)throw Error('invalid delayed news queue');
  if(s.phase==='finished'&&s.pendingStage!==null)throw Error('delayed news was never published');
  s.stages.forEach((row,i)=>{
    if(row.round!==i+1)throw Error('invalid stage order');
    const current=i===s.round-1;
    const decided=row.decidedBy!==null;
    if(decided&&(!['main','host'].includes(row.decidedBy)||!DISCLOSE.has(row.disclose)||!Number.isInteger(row.release)||row.release<0||row.release>RULES.maxRelease))throw Error('invalid stage decision');
    if(row.disclose==='delay'&&row.round===5)throw Error('last stage cannot be delayed');
    if(!current||s.phase!=='main'){if(!decided)throw Error('undecided stage');}
    else if(decided)throw Error('decision recorded before decision phase');
    const mustBeSettled=!current||['settled','finished'].includes(s.phase);
    if(mustBeSettled!==(row.settled===true))throw Error('invalid settlement flag');
    if(row.settled&&!row.result)throw Error('settled stage without result');
  });
}

// ---------------------------------------------------------------- 公開視圖
function playNews(market,stage){const x=market.stages[stage-1].information;return {stage,headline:x.playHeadline,body:x.playBody,factors:x.factors??[]};}
function fullNews(market,stage){const m=market.stages[stage-1];return {stage,sourceRound:m.sourceRound,publishedAt:m.information.publishedAt,headline:m.information.headline,body:m.information.body,sourceUrl:m.information.sourceUrl,sourceType:m.information.sourceType,factors:m.information.factors??[],verification:m.information.verification,knownReference:m.knownReference,execution:m.execution,mark:m.mark,reveal:m.reveal};}

function visibleNews(s,market){
  const rows=[];
  for(const row of s.stages)for(const stage of row.shown)rows.push({...playNews(market,stage),shownInStage:row.round,delayed:stage!==row.round});
  return rows;
}

function displayPrice(s,market){
  if(s.phase==='lobby')return {price:market.stages[0].knownReference.close,label:'第 1 階段・消息日收盤'};
  if(s.phase==='finished')return {price:market.finalMark.close,label:'結局・最後記帳收盤'};
  const m=market.stages[s.round-1];
  if(s.phase==='settled')return {price:m.mark.close,label:`第 ${s.round} 階段・成交日收盤`};
  return {price:m.knownReference.close,label:`第 ${s.round} 階段・消息日收盤`};
}

function lotterySummary(row){const r=row.result;return {supply:r.supply,release:r.release,poolBefore:r.poolBefore,buyers:r.demand,filled:r.winners.length,oversubscribed:r.oversubscribed,sellers:r.sellers.length,mainSold:r.mainSold,poolSold:r.poolSold};}

function eligibleForRanking(p,s){return p.id!==s.mainId&&p.joinedAt===0;}

function leaderboard(s,market){
  const markCents=toCents(market.finalMark.close);
  const rows=s.players.filter(p=>eligibleForRanking(p,s)).map(p=>{const wealthCents=p.cashCents+p.lots*markCents*RULES.sharesPerLot;return {id:p.id,nickname:p.nickname,wealth:money(wealthCents),returnPct:Math.round((wealthCents/(RULES.startingCash*100)-1)*10000)/100,lots:p.lots,trades:p.actionsUsed,lotteryWon:p.lottery.won,lotteryLost:p.lottery.lost,wealthCents};});
  rows.sort((a,b)=>b.wealthCents-a.wealthCents||a.nickname.localeCompare(b.nickname,'zh-Hant'));
  let rank=0,previous=null;
  return rows.map((row,i)=>{if(row.wealthCents!==previous)rank=i+1;previous=row.wealthCents;const {wealthCents,...rest}=row;return {...rest,rank};});
}

export function publicState(s,market){
  const finished=s.phase==='finished';
  const {price,label}=displayPrice(s,market);
  const current=s.round?s.stages[s.round-1]:null;
  const previousMark=['main','decision'].includes(s.phase)&&s.round>1?market.stages[s.round-2].mark.close:null;
  const gapSessions=previousMark===null?null:market.history.bars.filter(bar=>bar.date>market.stages[s.round-2].mark.date&&bar.date<=market.stages[s.round-1].knownReference.date).length;
  const result={
    name:finished?market.name:'A 航商',ticker:finished?market.ticker:'—',rules:RULES,phase:s.phase,round:s.round,roundCount:5,revision:s.revision,
    price,priceLabel:label,previousMark,gapSessions,changePct:previousMark===null?null:Math.round((price/previousMark-1)*10000)/100,
    playerCount:s.players.filter(p=>p.id!==s.mainId).length,mainDrawn:s.mainId!==null,
    mainDecided:Boolean(current&&current.decidedBy),
    submittedCount:s.phase==='decision'?s.players.filter(p=>p.id!==s.mainId&&p.orders[String(s.round)]).length:0,
    news:visibleNews(s,market),
    supply:s.phase==='decision'?{release:current.release,pool:s.poolLots,available:current.release+s.poolLots}:null,
    history:s.stages.filter(row=>row.settled).map(row=>{const m=market.stages[row.round-1];const lessons=row.shown.map(stage=>({stage,text:market.stages[stage-1].reveal.playText}));return {round:row.round,executionLabel:`第 ${row.round} 階段・下一交易日開盤`,open:m.execution.open,markLabel:`第 ${row.round} 階段・同日收盤`,close:m.mark.close,lottery:lotterySummary(row),lessons};})
  };
  if(finished){
    const mainPlayer=s.players.find(p=>p.id===s.mainId);
    const soldLots=s.main.sales.reduce((sum,row)=>sum+row.lots,0),proceedsCents=s.main.sales.reduce((sum,row)=>sum+row.lots*row.priceCents*RULES.sharesPerLot,0);
    result.reveal={
      stages:market.stages.map(m=>fullNews(market,m.stage)),
      delayed:s.stages.filter(row=>row.disclose==='delay').map(row=>({stage:row.round,publishedInStage:row.round+1,originalPublishedAt:market.stages[row.round-1].information.publishedAt,decidedBy:row.decidedBy})),
      proxiedStages:s.stages.filter(row=>row.decidedBy==='host').map(row=>row.round),
      main:{nickname:mainPlayer?.nickname??null,soldLots,lotsLeft:s.main.lots,averagePrice:soldLots?Math.round(proceedsCents/soldLots/RULES.sharesPerLot)/100:null,target:RULES.mainTarget,targetMet:soldLots>=RULES.mainTarget,sales:s.main.sales.map(row=>({stage:row.round,lots:row.lots,price:money(row.priceCents)}))},
      lotteries:s.stages.filter(row=>row.result.oversubscribed).map(row=>({stage:row.round,supply:row.result.supply,order:row.result.order.map(id=>s.players.find(p=>p.id===id)?.nickname??'—'),winners:row.result.winners.map(id=>s.players.find(p=>p.id===id)?.nickname??'—'),priority:row.result.priority.map(id=>s.players.find(p=>p.id===id)?.nickname??'—')})),
      leaderboard:leaderboard(s,market),
      finalMark:market.finalMark,pricePolicy:market.pricePolicy,
      priceHistory:market.history
    };
  }
  return result;
}

function tradeView(row,s,market){
  const finished=s.phase==='finished';
  const m=market.stages[row.round-1];
  return {...row,price:row.priceCents===undefined?undefined:money(row.priceCents),priceCents:undefined,date:finished?m.execution.date:`第 ${row.round} 階段・下一交易日`};
}

export function selfView(p,s,market){
  const isMain=p.id===s.mainId;
  const {price}=displayPrice(s,market);
  const previousLosers=s.round>1?new Set(s.stages[s.round-2].result?.losers??[]):new Set();
  const view={id:p.id,nickname:p.nickname,isMain,cash:money(p.cashCents),lots:p.lots,shares:p.lots*RULES.sharesPerLot,wealth:money(p.cashCents+p.lots*toCents(price)*RULES.sharesPerLot),actionsUsed:p.actionsUsed,actionsLeft:RULES.maxTrades-p.actionsUsed,order:s.phase==='decision'?p.orders[String(s.round)]??null:null,priority:s.phase==='decision'&&previousLosers.has(p.id),eligibleForRanking:eligibleForRanking(p,s),lottery:p.lottery,trades:p.trades.map(row=>tradeView(row,s,market))};
  if(isMain){
    const current=s.round?s.stages[s.round-1]:null;
    const soldLots=s.main.sales.reduce((sum,row)=>sum+row.lots,0),proceedsCents=s.main.sales.reduce((sum,row)=>sum+row.lots*row.priceCents*RULES.sharesPerLot,0);
    view.main={lots:s.main.lots,soldLots,averagePrice:soldLots?Math.round(proceedsCents/soldLots/RULES.sharesPerLot)/100:null,target:RULES.mainTarget,delaysUsed:s.main.delaysUsed,delaysLeft:RULES.maxDelays-s.main.delaysUsed,
      canDelay:s.phase==='main'&&s.round<5&&s.main.delaysUsed<RULES.maxDelays,maxRelease:Math.min(RULES.maxRelease,s.main.lots),
      decision:current&&current.decidedBy?{disclose:current.disclose,release:current.release,decidedBy:current.decidedBy}:null,
      // 只有主力在決定階段看得到這一則；其他人要等主力決定公布。
      privateNews:s.phase==='main'?playNews(market,s.round):null,
      pendingNews:s.phase==='main'&&s.pendingStage!==null?playNews(market,s.pendingStage):null,
      sales:s.main.sales.map(row=>({stage:row.round,lots:row.lots,price:money(row.priceCents)}))};
  }
  return view;
}

// ---------------------------------------------------------------- 規則
function decide(next,disclose,release,decidedBy){
  const row=next.stages[next.round-1];
  if(!DISCLOSE.has(disclose))throw fail(400,'請選擇公布或延後');
  if(!Number.isInteger(release)||release<0||release>Math.min(RULES.maxRelease,next.main.lots))throw fail(400,`釋出張數須為 0–${Math.min(RULES.maxRelease,next.main.lots)} 張`);
  if(disclose==='delay'&&next.round===5)throw fail(409,'最後一輪不能延後消息');
  if(disclose==='delay'&&next.main.delaysUsed>=RULES.maxDelays)throw fail(409,'延後次數已用完');
  const shown=[];
  if(next.pendingStage!==null){shown.push(next.pendingStage);next.pendingStage=null;}
  if(disclose==='publish')shown.push(next.round);
  else{next.pendingStage=next.round;next.main.delaysUsed++;}
  Object.assign(row,{decidedBy,disclose,release,shown});
  next.phase='decision';
}

function shuffle(list,random){
  const out=[...list];
  for(let i=out.length-1;i>0;i--){const j=random(i+1);if(!Number.isInteger(j)||j<0||j>i)throw Error('random source out of range');[out[i],out[j]]=[out[j],out[i]];}
  return out;
}

function settle(next,market,random){
  const row=next.stages[next.round-1],m=market.stages[next.round-1];
  const priceCents=toCents(m.execution.open),costCents=lotCostCents(m.execution.open);
  row.preSettlement={players:Object.fromEntries(next.players.map(p=>[p.id,{cashCents:p.cashCents,lots:p.lots,actionsUsed:p.actionsUsed,tradesLength:p.trades.length,lottery:{...p.lottery}}])),mainLots:next.main.lots,salesLength:next.main.sales.length,poolLots:next.poolLots};
  // 清算順序固定用加入順序（與送單先後無關）；公平性來自下面的亂數洗牌。
  const retail=next.players.filter(p=>p.id!==next.mainId);
  const order=p=>p.orders[String(next.round)]??'hold';
  const sellers=[];
  // 1. 賣單：一律以本輪開盤價賣回市場池，先於買單，才能讓同輪買家接到。
  for(const p of retail.filter(p=>order(p)==='sell')){
    if(p.actionsUsed>=RULES.maxTrades){p.trades.push({round:next.round,action:'sell',filled:false,reason:'四次買賣已用完'});continue;}
    if(p.lots<1){p.trades.push({round:next.round,action:'sell',filled:false,reason:'沒有可賣的持股'});continue;}
    p.lots--;p.cashCents+=costCents;p.actionsUsed++;next.poolLots++;sellers.push(p.id);
    p.trades.push({round:next.round,action:'sell',filled:true,lots:1,priceCents});
  }
  // 2. 買單：同輪集中清算，與送單先後無關。
  const bidders=[];
  for(const p of retail.filter(p=>order(p)==='buy')){
    if(p.actionsUsed>=RULES.maxTrades){p.trades.push({round:next.round,action:'buy',filled:false,reason:'四次買賣已用完'});continue;}
    if(p.cashCents<costCents){p.trades.push({round:next.round,action:'buy',filled:false,reason:'現金不足一張'});continue;}
    bidders.push(p);
  }
  const poolBefore=next.poolLots,release=row.release,supply=release+poolBefore;
  const oversubscribed=bidders.length>supply;
  const previousLosers=next.round>1?new Set(next.stages[next.round-2].result?.losers??[]):new Set();
  let ordered=bidders,priority=[];
  if(oversubscribed){
    // 3. 張數不夠才抽籤：上一輪抽籤沒抽中的人先排，同層以亂數洗牌。
    const first=bidders.filter(p=>previousLosers.has(p.id)),rest=bidders.filter(p=>!previousLosers.has(p.id));
    priority=first.map(p=>p.id);
    ordered=[...shuffle(first,random),...shuffle(rest,random)];
  }
  const winners=ordered.slice(0,supply),losers=ordered.slice(supply);
  // 4. 先配主力本輪釋出的張數，再配市場池；主力沒賣掉的收回。
  const mainSold=Math.min(release,winners.length),poolSold=winners.length-mainSold;
  next.main.lots-=mainSold;next.poolLots-=poolSold;
  if(mainSold)next.main.sales.push({round:next.round,lots:mainSold,priceCents});
  winners.forEach((p,i)=>{p.lots++;p.cashCents-=costCents;p.actionsUsed++;if(oversubscribed)p.lottery.won++;p.trades.push({round:next.round,action:'buy',filled:true,lots:1,priceCents,source:i<mainSold?'main':'pool',lottery:oversubscribed});});
  for(const p of losers){p.lottery.lost++;p.trades.push({round:next.round,action:'buy',filled:false,reason:'抽籤未中',lottery:true});}
  row.result={priceCents,markCents:toCents(m.mark.close),release,poolBefore,supply,demand:bidders.length,oversubscribed,order:oversubscribed?ordered.map(p=>p.id):[],priority,winners:winners.map(p=>p.id),losers:losers.map(p=>p.id),sellers,mainSold,poolSold};
  row.settled=true;next.phase='settled';
}

function reopen(next){
  const row=next.stages[next.round-1];
  if(row.correctionsUsed>=1)throw fail(409,'本輪已撤回過一次');
  const snap=row.preSettlement;
  for(const p of next.players){const before=snap.players[p.id];if(before){p.cashCents=before.cashCents;p.lots=before.lots;p.actionsUsed=before.actionsUsed;p.trades.length=before.tradesLength;p.lottery=before.lottery;}delete p.orders[String(next.round)];}
  next.main.lots=snap.mainLots;next.main.sales.length=snap.salesLength;next.poolLots=snap.poolLots;
  delete row.preSettlement;delete row.result;row.settled=false;row.correctionsUsed++;next.phase='decision';
}

// ---------------------------------------------------------------- HTTP
export function createRealGameHandler({scenarioFile,ohlcFile,stateFile,hostToken,random=crypto.randomInt}={}){
  if(!stateFile)throw Error('STATE_FILE is required');
  if(typeof hostToken!=='string'||hostToken.length<24)throw Error('HOST_TOKEN of at least 24 characters is required');
  if(typeof random!=='function')throw Error('random source is required');
  const market=loadMarket({scenarioFile,ohlcFile});
  let state=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):fresh();
  validateState(state);if(!fs.existsSync(stateFile))write(stateFile,state);
  const hostHash=hash(hostToken);
  const player=req=>{const token=bearer(req);return token?state.players.find(p=>p.tokenHash===hash(token))??null:null;};
  const isHost=req=>{const token=bearer(req);return Boolean(token)&&crypto.timingSafeEqual(Buffer.from(hash(token),'hex'),Buffer.from(hostHash,'hex'));};
  const commit=next=>{next.revision=state.revision+1;validateState(next);write(stateFile,next);state=next;};
  const hostView=()=>{const current=state.round?state.stages[state.round-1]:null;const retail=state.players.filter(p=>p.id!==state.mainId);return {state:publicState(state,market),mainNickname:state.players.find(p=>p.id===state.mainId)?.nickname??null,mainDecided:Boolean(current?.decidedBy),privateNews:state.phase==='main'?playNews(market,state.round):null,ledger:ledger(state),orders:state.phase==='decision'?{buy:retail.filter(p=>p.orders[String(state.round)]==='buy').length,sell:retail.filter(p=>p.orders[String(state.round)]==='sell').length,hold:retail.filter(p=>p.orders[String(state.round)]==='hold').length,none:retail.filter(p=>!p.orders[String(state.round)]).length}:null,canReopen:state.phase==='settled'&&current?.correctionsUsed===0};};

  return async(req,res)=>{
    try{
      if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{throw fail(403,'cross-origin request denied');}if(!['http:','https:'].includes(origin.protocol)||origin.host!==req.headers.host)throw fail(403,'cross-origin request denied');}
      const route=new URL(req.url,'http://localhost').pathname;
      if(req.method==='GET'&&route===`${BASE}/api/state`)return json(res,200,publicState(state,market));
      if(req.method==='GET'&&route===`${BASE}/api/me`){const p=player(req);if(!p)throw fail(401,'請重新加入');return json(res,200,{state:publicState(state,market),me:selfView(p,state,market)});}
      if(req.method==='GET'&&route===`${BASE}/api/host`){if(!isHost(req))throw fail(403,'主持權限不足');return json(res,200,hostView());}
      if(req.method==='POST'&&route===`${BASE}/api/join`){
        const input=await readBody(req);
        if(input.token!==undefined){const p=state.players.find(x=>x.tokenHash===hash(String(input.token)));if(!p)throw fail(401,'找不到原本的交易單');return json(res,200,{token:input.token,state:publicState(state,market),me:selfView(p,state,market)});}
        if(state.phase==='finished')throw fail(409,'本場已結束');
        const nickname=String(input.nickname??'').trim().replace(/\s+/g,' ');
        if(nickname.length<1||nickname.length>16||/[\p{C}<>]/u.test(nickname))throw fail(400,'暱稱請填 1–16 字');
        if(nickname.includes(market.name)||nickname.includes(market.ticker)||/(?:19|20)\d{2}/.test(nickname))throw fail(400,'暱稱請勿包含尚未揭曉的股票或年份');
        if(state.players.some(p=>p.nickname.toLocaleLowerCase('zh-Hant')===nickname.toLocaleLowerCase('zh-Hant')))throw fail(409,'這個暱稱已有人使用；原玩家請用原手機重連');
        const token=crypto.randomBytes(24).toString('base64url');
        // 第 1 輪結算前加入都算完整參賽；之後加入可以玩，但不列名次。
        const joinedAt=state.phase==='lobby'||(state.round===1&&['main','decision'].includes(state.phase))?0:state.round;
        const p={id:crypto.randomUUID(),nickname,tokenHash:hash(token),joinedAt,cashCents:RULES.startingCash*100,lots:0,actionsUsed:0,orders:{},trades:[],lottery:{won:0,lost:0}};
        const next=structuredClone(state);next.players.push(p);commit(next);
        return json(res,201,{token,state:publicState(state,market),me:selfView(p,state,market)});
      }
      if(req.method==='POST'&&route===`${BASE}/api/order`){
        const p=player(req);if(!p)throw fail(401,'請重新加入');
        const input=await readBody(req);
        if(p.id===state.mainId)throw fail(403,'主力不參加散戶買賣');
        if(state.phase!=='decision'||input.round!==state.round)throw fail(409,'本輪目前不能下單');
        if(!ORDERS.has(input.action))throw fail(400,'請選買 1 張、賣 1 張或觀望');
        if(input.action!=='hold'&&p.actionsUsed>=RULES.maxTrades)throw fail(409,'四次買賣已用完；仍可觀望');
        if(input.action==='sell'&&p.lots<1)throw fail(409,'沒有可賣的持股');
        const next=structuredClone(state);next.players.find(x=>x.id===p.id).orders[String(state.round)]=input.action;commit(next);
        return json(res,200,{state:publicState(next,market),me:selfView(next.players.find(x=>x.id===p.id),next,market)});
      }
      if(req.method==='POST'&&route===`${BASE}/api/main`){
        const p=player(req);if(!p)throw fail(401,'請重新加入');
        const input=await readBody(req);
        if(p.id!==state.mainId)throw fail(403,'只有主力可以決定揭露與釋出');
        if(state.phase!=='main'||input.round!==state.round)throw fail(409,'現在不是主力決定的時候');
        const next=structuredClone(state);decide(next,input.disclose,input.release,'main');commit(next);
        return json(res,200,{state:publicState(next,market),me:selfView(next.players.find(x=>x.id===p.id),next,market)});
      }
      if(req.method==='POST'&&route===`${BASE}/api/host/action`){
        if(!isHost(req))throw fail(403,'主持權限不足');
        const input=await readBody(req);
        if(input.expectedRound!==state.round||input.expectedPhase!==state.phase)throw fail(409,'畫面已更新，請重新確認');
        const next=structuredClone(state);
        if(input.action==='draw'){
          if(state.phase!=='lobby'||state.mainId!==null)throw fail(409,'主力已抽出；要重抽只能重新開局');
          if(state.players.length<2)throw fail(409,'至少要兩人加入才能抽主力');
          next.mainId=next.players[random(next.players.length)].id;
        }else if(input.action==='start'){
          if(state.phase!=='lobby'||state.mainId===null)throw fail(409,'請先抽出主力');
          next.round=1;next.phase='main';next.stages.push(newStage(1));
        }else if(input.action==='proxy'){
          if(state.phase!=='main')throw fail(409,'現在不需要代理主力');
          decide(next,'publish',0,'host');
        }else if(input.action==='settle'){
          if(state.phase!=='decision')throw fail(409,'現在不能結算');
          settle(next,market,random);
        }else if(input.action==='reopen'){
          if(state.phase!=='settled'||input.confirm!==true)throw fail(409,'只能在本輪結算後確認撤回');
          reopen(next);
        }else if(input.action==='next'){
          if(state.phase!=='settled'||state.round>=5)throw fail(409,'現在不能進下一輪');
          next.round++;next.phase='main';next.stages.push(newStage(next.round));
        }else if(input.action==='finish'){
          if(state.phase!=='settled'||state.round!==5)throw fail(409,'第五輪結算後才能揭曉');
          next.phase='finished';
        }else if(input.action==='reset'){
          if(input.confirm!=='重新開局')throw fail(400,'請輸入「重新開局」確認');
          Object.assign(next,fresh());next.revision=state.revision;
        }else throw fail(400,'未知操作');
        commit(next);
        return json(res,200,hostView());
      }
      if(['GET','HEAD'].includes(req.method)){
        const name=route===BASE||route===`${BASE}/`?'player.html':route.startsWith(`${BASE}/`)?route.slice(BASE.length+1):'';
        if(STATIC.has(name)){
          const data=fs.readFileSync(path.join(here,name));
          res.writeHead(200,{'content-type':STATIC.get(name),'content-length':data.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'self'"});
          return res.end(req.method==='HEAD'?undefined:data);
        }
      }
      throw fail(404,'not found');
    }catch(cause){json(res,cause.status??500,{error:cause.status?cause.message:'伺服器暫時無法處理'});if(!cause.status)console.error('real-mode request failed',cause);}
  };
}

export function createRealGameServer(options){return http.createServer(createRealGameHandler(options));}

if(process.argv[1]&&fs.existsSync(process.argv[1])&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=createRealGameServer({stateFile:process.env.STATE_FILE??'/var/lib/stock-game-929/real-state.json',hostToken:process.env.HOST_TOKEN});
  server.listen(Number(process.env.PORT??8796),'127.0.0.1',()=>console.log(`real-price game ready on ${BASE}/player.html`));
}
