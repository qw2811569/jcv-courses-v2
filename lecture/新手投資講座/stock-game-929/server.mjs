import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLiveGameHandler} from './live-mode/server.mjs';

// 真實股價五輪用動態載入：real-mode 檔案缺漏或載入失敗時，只讓 /real/ 回 503，
// 六回合與五輪虛構版照常啟動（靜態 import 失敗會讓整支服務起不來）。
let createRealGameHandler=null,realImportError=null;
try{({createRealGameHandler}=await import('./real-mode/server.mjs'));}catch(error){realImportError=error;}

const here=path.dirname(fileURLToPath(import.meta.url));
const BASE='/invest-class/game-929';
const MAX_BODY_BYTES=8*1024;
const ALLOCATIONS=new Set(['full','half','buyQuarter','sellQuarter','cash','hold']);
const ANSWERS=new Set(['true','false','unsure']);
const DATE=/^\d{4}-\d{2}-\d{2}$/;

const fail=(status,message)=>Object.assign(new Error(message),{status});
const isPrice=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
const tokenHash=token=>crypto.createHash('sha256').update(token).digest('hex');
const bearer=req=>/^Bearer (\S+)$/.exec(String(req.headers.authorization??''))?.[1]??null;

function sendJson(res,status,value){
  const body=JSON.stringify(value);
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(body);
}

async function readJson(req){
  if(!String(req.headers['content-type']??'').toLowerCase().startsWith('application/json'))throw fail(415,'請以 JSON 送出');
  const chunks=[];let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>MAX_BODY_BYTES)throw fail(413,'資料過大');
    chunks.push(chunk);
  }
  try{
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!body||typeof body!=='object'||Array.isArray(body))throw Error();
    return body;
  }catch{throw fail(400,'JSON 格式錯誤');}
}

function atomicWrite(file,value){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temp=`${file}.${process.pid}.tmp`;
  try{
    const fd=fs.openSync(temp,'w',0o600);
    try{fs.writeFileSync(fd,`${JSON.stringify(value,null,2)}\n`);fs.fsyncSync(fd);}
    finally{fs.closeSync(fd);}
    fs.renameSync(temp,file);
    const directory=fs.openSync(path.dirname(file),'r');
    try{fs.fsyncSync(directory);}finally{fs.closeSync(directory);}
  }finally{if(fs.existsSync(temp))fs.rmSync(temp);}
}

function assertScenario(s){
  if(s?.schema!=='stock-game-scenario/1'||!s.id||!s.ticker||!s.name||!Array.isArray(s.rounds)||s.rounds.length!==6)throw Error('invalid scenario contract');
  if(s.startingCash!==undefined&&(!Number.isSafeInteger(s.startingCash)||s.startingCash<=0))throw Error('invalid startingCash');
  s.rounds.forEach((r,i)=>{
    if(!r?.information||!r.knownReference||!r.execution||!r.mark||!r.reveal)throw Error(`invalid scenario round ${i+1}`);
    if(r.id===undefined||!DATE.test(r.knownReference.date)||!DATE.test(r.execution.date)||!DATE.test(r.mark.date)||!isPrice(r.knownReference.close)||!isPrice(r.execution.open)||!isPrice(r.mark.close))throw Error(`invalid scenario prices round ${i+1}`);
    if(typeof r.information.headline!=='string'||typeof r.information.body!=='string'||!r.information.headline.trim()||!r.information.body.trim()||typeof r.information.playHeadline!=='string'||typeof r.information.playBody!=='string'||!r.information.playHeadline.trim()||!r.information.playBody.trim())throw Error(`invalid scenario news round ${i+1}`);
    if(typeof r.reveal.playText!=='string'||!r.reveal.playText.trim())throw Error(`invalid scenario play reveal round ${i+1}`);
    for(const text of [r.information.playHeadline,r.information.playBody,r.reveal.playText])if(/[0-9]/.test(text)||text.includes(s.name)||text.includes(s.ticker)||/https?:\/\//.test(text))throw Error(`scenario play text leaks identity round ${i+1}`);
    if(r.reveal.rumorVerdict!==undefined&&!['real','fake'].includes(r.reveal.rumorVerdict))throw Error(`invalid rumor verdict round ${i+1}`);
    if(r.knownReference.date>=r.execution.date||r.execution.date!==r.mark.date)throw Error(`invalid scenario chronology round ${i+1}`);
    if(i&&s.rounds[i-1].execution.date>=r.execution.date)throw Error('execution dates must increase');
  });
  if(s.finalMark&&(!DATE.test(s.finalMark.date)||!isPrice(s.finalMark.close)))throw Error('invalid finalMark');
}

function assertOhlc(data,scenario){
  if(data?.schema!=='stock-game-ohlc/1'||data.ticker!==scenario.ticker||!Array.isArray(data.bars)||data.bars.length<2)throw Error('invalid OHLC contract');
  let previous='';
  for(const bar of data.bars){
    if(!DATE.test(bar.date)||bar.date<=previous||!isPrice(bar.open)||!isPrice(bar.high)||!isPrice(bar.low)||!isPrice(bar.close)||!Number.isSafeInteger(bar.volumeShares)||bar.volumeShares<0||bar.high<Math.max(bar.open,bar.close)||bar.low>Math.min(bar.open,bar.close))throw Error('invalid OHLC bar');
    previous=bar.date;
  }
  for(const row of scenario.rounds){
    const reference=data.bars.find(bar=>bar.date===row.knownReference.date);
    const execution=data.bars.find(bar=>bar.date===row.execution.date);
    if(!reference||reference.close!==row.knownReference.close||!execution||execution.open!==row.execution.open||execution.close!==row.mark.close)throw Error(`OHLC differs from scenario at ${row.id}`);
  }
  if(scenario.finalMark){
    const final=data.bars.find(bar=>bar.date===scenario.finalMark.date);
    if(!final||final.close!==scenario.finalMark.close)throw Error('OHLC differs from finalMark');
  }
}

function freshState(){return {schema:'stock-game-state/1',revision:0,phase:'lobby',round:0,players:[],settlements:[],comebackBaseline:{},comebackBook:{}};}

function assertState(state,s){
  if(state?.schema!=='stock-game-state/1'||!Number.isSafeInteger(state.revision)||state.revision<0||!['lobby','decision','settled','finished'].includes(state.phase)||!Number.isInteger(state.round)||state.round<0||state.round>s.rounds.length||!Array.isArray(state.players)||!Array.isArray(state.settlements)||!state.comebackBaseline||typeof state.comebackBaseline!=='object'||!state.comebackBook||typeof state.comebackBook!=='object')throw Error('invalid persisted state');
  if((state.phase==='lobby')!== (state.round===0))throw Error('invalid lobby state');
  if(state.phase==='finished'&&state.round!==s.rounds.length)throw Error('invalid finished state');
  if(state.settlements.length!==state.round-(state.phase==='decision'?1:0))throw Error('invalid settlement count');
  if(state.round<4&&Object.keys(state.comebackBaseline).length)throw Error('premature comeback baseline');
  if(state.round<4&&Object.keys(state.comebackBook).length)throw Error('premature comeback book');
  for(const value of Object.values(state.comebackBaseline))if(!Number.isFinite(value)||value<=0)throw Error('invalid comeback baseline');
  if(Object.keys(state.comebackBaseline).sort().join()!==Object.keys(state.comebackBook).sort().join())throw Error('comeback book differs from baseline');
  for(const account of Object.values(state.comebackBook))if(!account||!Number.isFinite(account.cash)||account.cash<0||!Number.isFinite(account.shares)||account.shares<0)throw Error('invalid comeback account');
  const ids=new Set(),names=new Set(),tokens=new Set();
  for(const p of state.players){
    if(typeof p.id!=='string'||typeof p.nickname!=='string'||typeof p.tokenHash!=='string'||!Number.isFinite(p.cash)||p.cash<0||!Number.isSafeInteger(p.shares)||p.shares<0||!Array.isArray(p.tradeHistory)||typeof p.orders!=='object'||typeof p.judgments!=='object')throw Error('invalid player');
    const key=p.nickname.toLocaleLowerCase('zh-Hant');
    if(ids.has(p.id)||names.has(key)||tokens.has(p.tokenHash))throw Error('duplicate player identity');
    ids.add(p.id);names.add(key);tokens.add(p.tokenHash);
  }
}

function anonymize(value,s,referenceYear){
  return String(value??'').replaceAll(s.name,'A 航商').replaceAll(s.ticker,'—').replace(/https?:\/\/\S+/g,'〔來源於結局揭曉〕').replace(/((?:19|20)\d{2})(?:[-/]\d{1,2}(?:[-/]\d{1,2})?)?\s*年?/g,(_,year)=>{
    const offset=Number(year)-referenceYear;
    return offset===0?'當年':offset===1?'隔年':offset===-1?'前一年':'後續年度';
  });
}

function publicInformation(r,s,round,finished){
  const x=r.information;
  const referenceYear=Number(x.publishedAt.slice(0,4));
  return finished?{...x}:{publishedAt:`第${round}階段・消息日`,headline:anonymize(x.playHeadline,s,referenceYear),body:anonymize(x.playBody,s,referenceYear),factors:x.factors??[]};
}

function currentPrice(state,s){
  if(state.phase==='lobby')return s.rounds[0].knownReference.close;
  if(state.phase==='decision')return s.rounds[state.round-1].knownReference.close;
  if(state.phase==='finished'&&s.finalMark)return s.finalMark.close;
  return state.settlements.at(-1)?.mark.close??s.rounds[0].knownReference.close;
}

function toSettlement(r,round){
  return {round,execution:{date:r.execution.date,open:r.execution.open},mark:{date:r.mark.date,close:r.mark.close},factors:r.information.factors??[],evidence:r.information.verification??'',reveal:{text:r.reveal.text,playText:r.reveal.playText,sourceUrl:r.reveal.sourceUrl,...(r.reveal.rumorVerdict?{rumorVerdict:r.reveal.rumorVerdict}:{})}};
}

function publicSettlement(row,s,finished){
  if(finished)return row;
  const referenceYear=Number(s.rounds[row.round-1].information.publishedAt.slice(0,4));
  const safeSummary=anonymize(row.reveal.playText,s,referenceYear),isRumor=Boolean(row.reveal.rumorVerdict);
  return {round:row.round,execution:{date:`第${row.round}階段・下一交易日`,open:row.execution.open},mark:{date:`第${row.round}階段・同日收盤`,close:row.mark.close},factors:row.factors,evidence:isRumor?'':safeSummary,reveal:{text:isRumor?safeSummary:'',...(isRumor?{rumorVerdict:row.reveal.rumorVerdict}:{})}};
}

function leaderboard(state,s){
  const price=currentPrice(state,s);
  const start=s.startingCash??1_000_000;
  const rows=state.players.map(p=>({id:p.id,nickname:p.nickname,cash:p.cash,shares:p.shares,wealth:p.cash+p.shares*price,profit:p.cash+p.shares*price-start,returnPct:Math.round(((p.cash+p.shares*price)/start-1)*10000)/100,eligibleForRanking:p.joinRound===0}));
  rows.sort((a,b)=>Number(b.eligibleForRanking)-Number(a.eligibleForRanking)||b.wealth-a.wealth||a.nickname.localeCompare(b.nickname,'zh-Hant'));
  let previousWealth=null,rank=0;
  return rows.map((row,index)=>{
    if(!row.eligibleForRanking)return {...row,rank:null};
    if(row.wealth!==previousWealth)rank=index+1;
    previousWealth=row.wealth;
    return {...row,rank};
  });
}

function comebackLeaderboard(state,s){
  const price=currentPrice(state,s);
  const rows=state.players.filter(p=>state.comebackBook[p.id]).map(p=>{
    const account=state.comebackBook[p.id];
    const scoreBps=Math.round(((account.cash+account.shares*price)/1_000_000-1)*10000);
    return {id:p.id,nickname:p.nickname,comebackPct:scoreBps/100,scoreBps};
  });
  rows.sort((a,b)=>b.scoreBps-a.scoreBps||a.nickname.localeCompare(b.nickname,'zh-Hant'));
  let previous=null,rank=0;
  return rows.map((row,index)=>{
    if(row.scoreBps!==previous)rank=index+1;
    previous=row.scoreBps;
    const {scoreBps,...publicRow}=row;
    return {...publicRow,rank};
  });
}

function publicState(state,s,ohlc,includeHistory=true){
  const r=state.round?s.rounds[state.round-1]:null;
  const finished=state.phase==='finished';
  const previousPrice=state.phase==='decision'&&state.round>1?state.settlements.at(-1)?.mark.close:null;
  const priceChangePct=previousPrice===null?null:Math.round((r.knownReference.close/previousPrice-1)*10000)/100;
  const result={name:finished?s.name:'A 航商',ticker:finished?s.ticker:'—',currency:s.currency??'TWD',initialCapital:s.startingCash??1_000_000,phase:state.phase,round:state.round,roundCount:s.rounds.length,revision:state.revision,currentPrice:currentPrice(state,s),previousPrice,priceChangePct,information:r?publicInformation(r,s,state.round,finished):null,knownReference:r?{date:finished?r.knownReference.date:`第${state.round}階段・決策前收盤`,close:r.knownReference.close}:null,judgmentOpen:state.phase==='decision'&&Boolean(r?.reveal.rumorVerdict),playerCount:state.players.length,submittedCount:state.phase==='decision'?state.players.filter(p=>p.orders[String(state.round)]).length:0,settlements:state.settlements.map(row=>publicSettlement(row,s,finished))};
  if(finished)result.scenarioId=s.id;
  if(state.phase==='settled')result.leaderboard=leaderboard(state,s).map(p=>({id:p.id,nickname:p.nickname,rank:p.rank,returnPct:p.returnPct}));
  if(state.phase==='settled'&&state.round>=4)result.comebackLeaderboard=comebackLeaderboard(state,s).map(p=>({id:p.id,nickname:p.nickname,rank:p.rank,comebackPct:p.comebackPct}));
  if(state.phase==='finished'){
    result.finalMark=s.finalMark??state.settlements.at(-1)?.mark;
    result.leaderboard=leaderboard(state,s);
    const winnerIds=result.leaderboard.filter(p=>p.rank===1).map(p=>p.id);
    const factCheckIds=state.players.filter(p=>s.rounds.every((_,i)=>p.orders[String(i+1)])&&s.rounds.some((round,i)=>round.reveal.rumorVerdict&&p.judgments[String(i+1)]===(round.reveal.rumorVerdict==='fake'?'false':'true'))).map(p=>p.id);
    result.awards={profitKingIds:winnerIds,factCheckIds};
    result.comebackLeaderboard=comebackLeaderboard(state,s).map(p=>({id:p.id,nickname:p.nickname,rank:p.rank,comebackPct:p.comebackPct}));
    result.awards.comebackKingIds=result.comebackLeaderboard.filter(p=>p.rank===1).map(p=>p.id);
    result.topThree=result.leaderboard.filter(p=>p.rank!==null&&p.rank<=3).map(p=>({id:p.id,nickname:p.nickname,rank:p.rank,tradeHistory:state.players.find(x=>x.id===p.id).tradeHistory}));
    result.reveals=s.rounds.map((round,i)=>({round:i+1,...round.reveal}));
    result.historicalRounds=s.rounds.map((round,i)=>({round:i+1,information:round.information,knownReference:round.knownReference,execution:round.execution,mark:round.mark,reveal:round.reveal}));
    if(ohlc&&includeHistory)result.priceHistory={period:ohlc.period,source:ohlc.source,bars:ohlc.bars};
  }
  return result;
}

function playerState(p,state,s){
  const price=currentPrice(state,s);
  const wealth=p.cash+p.shares*price,rank=['settled','finished'].includes(state.phase)?leaderboard(state,s).find(x=>x.id===p.id)?.rank??null:null;
  const comeback=['settled','finished'].includes(state.phase)&&state.round>=4?comebackLeaderboard(state,s).find(x=>x.id===p.id):null;
  const tradeHistory=state.phase==='finished'?p.tradeHistory:p.tradeHistory.map(row=>({...row,executionDate:`第${row.round}階段・下一交易日`,markDate:`第${row.round}階段・同日收盤`}));
  return {id:p.id,nickname:p.nickname,cash:p.cash,shares:p.shares,wealth,returnPct:Math.round((wealth/(s.startingCash??1_000_000)-1)*10000)/100,rank,comebackRank:comeback?.rank??null,comebackPct:comeback?.comebackPct??null,eligibleForRanking:p.joinRound===0,order:state.phase==='decision'?p.orders[String(state.round)]??null:null,judgment:state.phase==='decision'?p.judgments[String(state.round)]??null:null,tradeHistory};
}

function safeStaticPath(url){
  if(url===BASE||url===`${BASE}/`)return 'player.html';
  const name=url.slice(BASE.length+1);
  return ['player.html','host.html','projection.html','game.css','game.js','join-qr.svg'].includes(name)?name:null;
}

function serveStatic(res,name,headOnly=false){
  const file=path.join(here,name);
  if(!fs.existsSync(file)){sendJson(res,404,{error:'not found'});return;}
  const body=fs.readFileSync(file);
  const type=name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':name.endsWith('.svg')?'image/svg+xml':'text/javascript; charset=utf-8';
  const frameAncestors=name==='projection.html'?"'self'":"'none'";
  res.writeHead(200,{'content-type':type,'content-length':body.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors ${frameAncestors}`});
  res.end(headOnly?undefined:body);
}

export function createStockGameServer({scenarioFile=path.join(here,'scenario.json'),ohlcFile=path.join(here,'ohlc-2615.json'),stateFile,hostToken}={}){
  if(!stateFile)throw Error('STATE_FILE is required');
  if(typeof hostToken!=='string'||hostToken.length<24)throw Error('HOST_TOKEN of at least 24 characters is required');
  const scenario=JSON.parse(fs.readFileSync(scenarioFile,'utf8'));
  assertScenario(scenario);
  if(ohlcFile&&!fs.existsSync(ohlcFile))throw Error('OHLC_FILE is required');
  const ohlc=ohlcFile?JSON.parse(fs.readFileSync(ohlcFile,'utf8')):null;
  if(ohlc)assertOhlc(ohlc,scenario);
  let state=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):freshState();
  // The first live release predates the R4 comeback award. Earlier rounds can
  // safely gain an empty baseline; an R4+ record must retain its exact snapshot.
  const migratedLegacyState=state?.schema==='stock-game-state/1'&&state.round<4&&(state.comebackBaseline===undefined||state.comebackBook===undefined);
  if(migratedLegacyState){state.comebackBaseline??={};state.comebackBook??={};}
  assertState(state,scenario);
  if(!fs.existsSync(stateFile)||migratedLegacyState)atomicWrite(stateFile,state);
  const hostHash=tokenHash(hostToken);
  let liveHandler;
  try{liveHandler=createLiveGameHandler({stateFile:path.join(path.dirname(stateFile),'live-state.json'),hostToken});}
  catch(error){
    console.error('live-mode initialization failed; six-round game remains available',error);
    liveHandler=(_req,res)=>sendJson(res,503,{error:'五輪模式暫時無法使用'});
  }
  let realHandler;
  try{
    if(!createRealGameHandler)throw realImportError??Error('real-mode module unavailable');
    realHandler=createRealGameHandler({stateFile:path.join(path.dirname(stateFile),'real-state.json'),hostToken});
  }catch(error){
    console.error('real-mode initialization failed; other games remain available',error);
    realHandler=(_req,res)=>sendJson(res,503,{error:'真實股價五輪暫時無法使用'});
  }

  function player(req){
    const token=bearer(req);
    if(!token)return null;
    const hash=tokenHash(token);
    return state.players.find(p=>p.tokenHash===hash)??null;
  }
  function isHost(req){
    const token=bearer(req);
    return Boolean(token)&&crypto.timingSafeEqual(Buffer.from(tokenHash(token),'hex'),Buffer.from(hostHash,'hex'));
  }
  function commit(next){next.revision=state.revision+1;assertState(next,scenario);atomicWrite(stateFile,next);state=next;}

  return http.createServer(async(req,res)=>{
    try{
      if(new URL(req.url,'http://localhost').pathname.startsWith(`${BASE}/live/`)||new URL(req.url,'http://localhost').pathname===`${BASE}/live`)return liveHandler(req,res);
      if(new URL(req.url,'http://localhost').pathname.startsWith(`${BASE}/real/`)||new URL(req.url,'http://localhost').pathname===`${BASE}/real`)return realHandler(req,res);
      const origin=req.headers.origin;
      if(origin){
        let parsed;
        try{parsed=new URL(origin);}catch{throw fail(403,'cross-origin request denied');}
        if(!['http:','https:'].includes(parsed.protocol)||parsed.host!==req.headers.host)throw fail(403,'cross-origin request denied');
      }
      const url=new URL(req.url,'http://localhost');
      const route=url.pathname;
      if(req.method==='GET'&&route===`${BASE}/api/state`)return sendJson(res,200,publicState(state,scenario,ohlc));
      if(req.method==='GET'&&route===`${BASE}/api/me`){
        const p=player(req);if(!p)throw fail(401,'請重新加入遊戲');
        return sendJson(res,200,{player:playerState(p,state,scenario),state:publicState(state,scenario,ohlc,false)});
      }
      if(req.method==='GET'&&route===`${BASE}/api/host`){
        if(!isHost(req))throw fail(401,'主持人權限無效');
        return sendJson(res,200,{state:publicState(state,scenario,ohlc,false),playerCount:state.players.length,orderCount:state.phase==='decision'?state.players.filter(p=>p.orders[String(state.round)]).length:0,judgmentCount:state.phase==='decision'?state.players.filter(p=>p.judgments[String(state.round)]).length:0});
      }
      if(req.method==='GET'||req.method==='HEAD'){
        const staticName=(route===BASE||route.startsWith(`${BASE}/`))?safeStaticPath(route):null;
        if(staticName)return serveStatic(res,staticName,req.method==='HEAD');
      }
      if(req.method!=='POST')throw fail(404,'not found');
      const body=await readJson(req);
      if(route===`${BASE}/api/join`){
        if(body.token!==undefined){
          if(typeof body.token!=='string')throw fail(400,'token 格式錯誤');
          const existing=state.players.find(p=>p.tokenHash===tokenHash(body.token));
          if(!existing)throw fail(401,'無法找回玩家，請重新加入');
          return sendJson(res,200,{token:body.token,player:playerState(existing,state,scenario),state:publicState(state,scenario,ohlc)});
        }
        if(state.phase==='finished')throw fail(409,'本場已結束');
        if(typeof body.nickname!=='string')throw fail(400,'請輸入暱稱');
        const nickname=body.nickname.trim().replace(/\s+/g,' ');
        if(nickname.length<1||nickname.length>20||/[<>\u0000-\u001f]/.test(nickname))throw fail(400,'暱稱須為 1–20 字');
        if(nickname.includes(scenario.name)||nickname.includes(scenario.ticker)||/(?:19|20)\d{2}/.test(nickname))throw fail(400,'暱稱請勿包含尚未揭曉的股票或年份');
        if(state.players.some(p=>p.nickname.toLocaleLowerCase('zh-Hant')===nickname.toLocaleLowerCase('zh-Hant')))throw fail(409,'暱稱已有人使用；原玩家請用原裝置重連');
        const token=crypto.randomBytes(32).toString('base64url');
        const joinRound=state.phase==='lobby'||(state.phase==='decision'&&state.round===1)?0:state.round;
        const p={id:crypto.randomUUID(),tokenHash:tokenHash(token),nickname,joinRound,cash:scenario.startingCash??1_000_000,shares:0,orders:{},judgments:{},tradeHistory:[]};
        const next=structuredClone(state);next.players.push(p);commit(next);
        return sendJson(res,201,{token,player:playerState(p,state,scenario),state:publicState(state,scenario,ohlc)});
      }
      if(route===`${BASE}/api/order`){
        const p=player(req);if(!p)throw fail(401,'請重新加入遊戲');
        if(state.phase!=='decision')throw fail(409,'目前不能下單');
        if(body.round!==state.round)throw fail(409,'回合已更新，請重新整理');
        if(!ALLOCATIONS.has(body.allocation))throw fail(400,'無效的配置');
        const next=structuredClone(state);next.players.find(x=>x.id===p.id).orders[String(state.round)]=body.allocation;commit(next);
        return sendJson(res,200,{player:playerState(next.players.find(x=>x.id===p.id),state,scenario),state:publicState(state,scenario,ohlc)});
      }
      if(route===`${BASE}/api/judgment`){
        const p=player(req);if(!p)throw fail(401,'請重新加入遊戲');
        if(state.phase!=='decision'||!scenario.rounds[state.round-1].reveal.rumorVerdict)throw fail(409,'目前沒有查證題');
        if(body.round!==state.round)throw fail(409,'回合已更新，請重新整理');
        if(!ANSWERS.has(body.answer))throw fail(400,'無效的查證答案');
        const next=structuredClone(state);next.players.find(x=>x.id===p.id).judgments[String(state.round)]=body.answer;commit(next);
        return sendJson(res,200,{player:playerState(next.players.find(x=>x.id===p.id),state,scenario),state:publicState(state,scenario,ohlc)});
      }
      if(route===`${BASE}/api/host/action`){
        if(!isHost(req))throw fail(401,'主持人權限無效');
        if(body.expectedRound!==state.round||body.expectedPhase!==state.phase)throw fail(409,'回合已更新，請重新整理');
        const next=structuredClone(state);
        if(body.action==='start'){
          if(state.phase!=='lobby')throw fail(409,'遊戲已開始');
          next.round=1;next.phase='decision';
        }else if(body.action==='next'){
          if(state.phase!=='settled'||state.round>=scenario.rounds.length)throw fail(409,'目前無法進下一輪');
          next.round++;next.phase='decision';
        }else if(body.action==='settle'){
          if(state.phase!=='decision')throw fail(409,'目前無法結算');
          const r=scenario.rounds[state.round-1],price=r.execution.open,mark=r.mark.close;
          for(const p of next.players){
            const allocation=p.orders[String(state.round)]??'hold';
            const wealth=p.cash+p.shares*price;
            if(state.round===4&&p.joinRound===0){
              next.comebackBaseline[p.id]=Math.round(wealth*100)/100;
              const scale=1_000_000/wealth;
              next.comebackBook[p.id]={cash:p.cash*scale,shares:p.shares*scale};
            }
            const account=next.comebackBook[p.id];
            if(account){
              const shadowWealth=account.cash+account.shares*price;
              if(allocation==='cash'){account.cash=shadowWealth;account.shares=0;}
              else if(allocation==='full'){account.cash=0;account.shares=shadowWealth/price;}
              else if(allocation==='half'){account.cash=shadowWealth/2;account.shares=shadowWealth/(2*price);}
              else if(allocation==='buyQuarter'){const spent=account.cash/4;account.cash-=spent;account.shares+=spent/price;}
              else if(allocation==='sellQuarter'){const sold=account.shares/4;account.cash+=sold*price;account.shares-=sold;}
            }
            const targetShares=allocation==='hold'?p.shares:allocation==='cash'?0:allocation==='buyQuarter'?p.shares+Math.floor(p.cash/(4*price)):allocation==='sellQuarter'?p.shares-Math.floor(p.shares/4):Math.floor(wealth*(allocation==='full'?1:.5)/price);
            const delta=targetShares-p.shares;
            p.cash=Math.round((p.cash-delta*price)*100)/100;p.shares=targetShares;
            if(p.cash<0)throw Error('settlement cash underflow');
            p.tradeHistory.push({round:state.round,allocation,executionDate:r.execution.date,executionPrice:price,sharesDelta:delta,cash:p.cash,shares:p.shares,markDate:r.mark.date,markPrice:mark,wealth:p.cash+p.shares*mark});
          }
          next.settlements.push(toSettlement(r,state.round));next.phase='settled';
        }else if(body.action==='finish'){
          if(state.phase!=='settled'||state.round!==scenario.rounds.length)throw fail(409,'六輪尚未結束');
          next.phase='finished';
        }else if(body.action==='reset'){
          Object.assign(next,freshState());next.revision=state.revision;
        }else throw fail(400,'無效的主持操作');
        commit(next);
        return sendJson(res,200,{state:publicState(state,scenario,ohlc),playerCount:state.players.length});
      }
      throw fail(404,'not found');
    }catch(error){sendJson(res,error.status??500,{error:error.status?error.message:'伺服器暫時無法處理'});}
  });
}

if(process.argv[1]&&fs.existsSync(process.argv[1])&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=createStockGameServer({stateFile:process.env.STATE_FILE??'/var/lib/stock-game-929/state.json',hostToken:process.env.HOST_TOKEN});
  server.listen(Number(process.env.PORT??8794),'127.0.0.1',()=>console.log('stock-game-929 listening'));
}
