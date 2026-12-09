import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import qrEncoder from './qr-encode.cjs';
import {chineseRoundCount,formatText} from './content.mjs';
import {applyV2,freshState,loadMarketV2,publicStateV2,selfViewV2,validateStateV2} from './engine.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
export const BASE='/invest-class/game-929/real-v2';
const types=new Map([['player.html','text/html; charset=utf-8'],['host.html','text/html; charset=utf-8'],['projection.html','text/html; charset=utf-8'],['game.js','text/javascript; charset=utf-8'],['game.css','text/css; charset=utf-8']]);
const htmlViews=new Set(['player.html','host.html','projection.html']);
const fail=(status,message)=>Object.assign(Error(message),{status});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const token=req=>/^Bearer (\S+)$/.exec(String(req.headers.authorization??''))?.[1]??null;
function json(res,status,value){const body=JSON.stringify(value);res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body);}
const escapeHtml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const safeJsonForScript=v=>JSON.stringify(v).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
function renderHtml(name,rawHtml,market){
  const view=name.replace('.html','');
  const roundCount=market.scenario.rounds.length;
  const roundCountZh=chineseRoundCount(roundCount);
  const vars={輪數:roundCount,輪數中文:roundCountZh};
  const config={orderSeconds:market.rules.orderSeconds,roundCount,roundCountZh,text:{common:market.text.common,[view]:market.text[view]}};
  const rendered=rawHtml.replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g,(match,key)=>{
    if(key==='CONFIG_JSON')return safeJsonForScript(config);
    const [section,field]=key.split('.');
    const source=section==='common'?market.text.common:section===view?market.text[view]:null;
    if(!source||typeof source[field]!=='string')return match;
    return escapeHtml(formatText(source[field],vars));
  });
  return Buffer.from(rendered,'utf8');
}
function stateMatchesMarket(s,m){
  if(s.round>m.scenario.rounds.length||s.rounds.length>m.scenario.rounds.length)return false;
  if(s.phase==='finished'&&s.round!==m.scenario.rounds.length)return false;
  for(let i=0;i<s.rounds.length;i++){
    const selectedId=s.rounds[i].selectedCardId;
    if(selectedId!==null){
      const cards=Object.values(m.scenario.rounds[i].cards);
      if(!cards.some(c=>c.id===selectedId))return false;
    }
  }
  for(const p of s.players){
    let initCash=p.cashCents;
    let initShares=Math.round(p.lots*m.rules.sharesPerLot);
    for(const t of p.trades){
      if(!t.filledShares)continue;
      if(t.action==='buy'){initCash+=t.filledShares*t.priceCents;initShares-=t.filledShares;}
      else if(t.action==='sell'){initCash-=t.filledShares*t.priceCents;initShares+=t.filledShares;}
    }
    const isMain=p.id===s.mainId;
    if(initCash!==(isMain?m.rules.mainCashCents:m.rules.initialCents)||initShares!==(isMain?m.rules.mainLots*m.rules.sharesPerLot:0))return false;
  }
  return true;
}
function joinQr(req){
  const scheme=req.headers['x-forwarded-proto']==='https'||req.socket.encrypted?'https':'http';
  const target=new URL(`${BASE}/player.html`,`${scheme}://${req.headers.host}`).href;
  const node=qrEncoder.default.measure({qr:target,padding:4,fit:320});
  const modules=node._canvas.slice(1).map(r=>`M${r.x},${r.y}h${r.w}v${r.h}h-${r.w}z`).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${node._width} ${node._height}" role="img" aria-label="掃描加入雙卡歷史剪報"><rect width="100%" height="100%" fill="white"/><path fill="black" d="${modules}"/></svg>`);
}
async function body(req){if(!String(req.headers['content-type']??'').startsWith('application/json'))throw fail(415,'請送出 JSON');const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8192)throw fail(413,'資料過大');chunks.push(chunk);}try{const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!result||Array.isArray(result)||typeof result!=='object')throw Error();return result;}catch{throw fail(400,'JSON 格式錯誤');}}
function write(file,value){fs.mkdirSync(path.dirname(file),{recursive:true});const temp=`${file}.${process.pid}.tmp`;try{const fd=fs.openSync(temp,'w',0o600);try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(temp,file);const dir=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}}finally{if(fs.existsSync(temp))fs.rmSync(temp);}}

export function createV2Handler({scenarioFile,ohlcFile,stateFile,hostToken,random=crypto.randomInt,onStaleState='archive'}={}){
  if(!stateFile)throw Error('STATE_FILE is required');
  if(typeof hostToken!=='string'||hostToken.length<24)throw Error('HOST_TOKEN of at least 24 characters is required');
  if(!['archive','reject'].includes(onStaleState))throw Error('invalid onStaleState option');
  const market=loadMarketV2({scenarioFile,ohlcFile});
  let state;
  if(fs.existsSync(stateFile)){
    const loaded=JSON.parse(fs.readFileSync(stateFile,'utf8'));
    validateStateV2(loaded);
    if(stateMatchesMarket(loaded,market)){
      state=loaded;
    }else if(onStaleState==='reject'){
      throw Error('state incompatible with scenario');
    }else{
      const stamp=new Date().toISOString().replace(/[:.]/g,'-');
      let stalePath=`${stateFile}.stale-${stamp}`;
      let n=1;
      while(fs.existsSync(stalePath))stalePath=`${stateFile}.stale-${stamp}-${n++}`;
      fs.renameSync(stateFile,stalePath);
      state=freshState();
      write(stateFile,state);
      console.warn(`[v2-mode] 舊存檔與目前內容不相符，已改名留存為 ${path.basename(stalePath)} 並開啟新大廳`);
    }
  }else{
    state=freshState();
    write(stateFile,state);
  }
  const hostHash=hash(hostToken);
  const player=req=>{const t=token(req);return t?state.players.find(p=>p.tokenHash===hash(t))??null:null;};
  const host=req=>{const t=token(req);return Boolean(t)&&crypto.timingSafeEqual(Buffer.from(hash(t),'hex'),Buffer.from(hostHash,'hex'));};
  const commit=(actor,operation,input)=>{const next=applyV2(state,market,actor,operation,input,random);write(stateFile,next);state=next;return next;};
  const hostView=()=>({state:publicStateV2(state,market),choices:state.phase==='choose'?Object.values(market.scenario.rounds[state.round-1].cards).map(c=>({id:c.id,direction:c.direction,levelLabel:c.levelLabel})):null,orders:state.phase==='order'?{submitted:state.players.filter(p=>p.orders[String(state.round)]).length,total:state.players.length}:null});
  return async(req,res)=>{
    try{
      if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{throw fail(403,'cross-origin request denied');}if(!['http:','https:'].includes(origin.protocol)||origin.host!==req.headers.host)throw fail(403,'cross-origin request denied');}
      const route=new URL(req.url,'http://localhost').pathname;
      if(req.method==='GET'&&route===`${BASE}/api/state`)return json(res,200,publicStateV2(state,market));
      if(req.method==='GET'&&route===`${BASE}/api/me`){const p=player(req);if(!p)throw fail(401,'請重新加入');return json(res,200,{state:publicStateV2(state,market),me:selfViewV2(p,state,market)});}
      if(req.method==='GET'&&route===`${BASE}/api/host`){if(!host(req))throw fail(403,'主持權限不足');return json(res,200,hostView());}
      if(['GET','HEAD'].includes(req.method)&&route===`${BASE}/join-qr.svg`){const data=joinQr(req);res.writeHead(200,{'content-type':'image/svg+xml','content-length':data.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; style-src 'none'"});return res.end(req.method==='HEAD'?undefined:data);}
      if(req.method==='POST'&&route===`${BASE}/api/join`){
        const input=await body(req);
        if(input.token!==undefined){const p=state.players.find(x=>x.tokenHash===hash(String(input.token)));if(!p)throw fail(401,'找不到原玩家');return json(res,200,{token:input.token,state:publicStateV2(state,market),me:selfViewV2(p,state,market)});}
        const t=crypto.randomBytes(24).toString('base64url');const next=commit(null,'join',{...input,id:crypto.randomUUID(),tokenHash:hash(t)});const p=next.players.at(-1);return json(res,201,{token:t,state:publicStateV2(next,market),me:selfViewV2(p,next,market)});
      }
      if(req.method==='POST'&&[`${BASE}/api/main/choice`,`${BASE}/api/order`,`${BASE}/api/guess`].includes(route)){
        const p=player(req);if(!p)throw fail(401,'請重新加入');const input=await body(req),operation=route.split('/').at(-1)==='choice'?'choice':route.split('/').at(-1);
        const next=commit(p.id,operation,input);return json(res,200,{state:publicStateV2(next,market),me:selfViewV2(next.players.find(x=>x.id===p.id),next,market)});
      }
      if(req.method==='POST'&&route===`${BASE}/api/host/action`){if(!host(req))throw fail(403,'主持權限不足');const input=await body(req);const operation=input.action;if(!['draw','start','proxy','lock','settle','next','finish','reset'].includes(operation))throw fail(400,'未知操作');commit('host',operation,input);return json(res,200,hostView());}
      if(['GET','HEAD'].includes(req.method)){
        const name=route===BASE||route===`${BASE}/`?'player.html':route.startsWith(`${BASE}/`)?route.slice(BASE.length+1):'';
        if(types.has(name)){
          const data=htmlViews.has(name)?renderHtml(name,fs.readFileSync(path.join(here,name),'utf8'),market):fs.readFileSync(path.join(here,name));
          res.writeHead(200,{'content-type':types.get(name),'content-length':data.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'self'"});
          return res.end(req.method==='HEAD'?undefined:data);
        }
      }
      throw fail(404,'not found');
    }catch(cause){json(res,cause.status??500,{error:cause.status?cause.message:'伺服器暫時無法處理'});if(!cause.status)console.error('v2 request failed',cause);}
  };
}
export const createV2Server=options=>http.createServer(createV2Handler(options));
if(process.argv[1]&&fs.existsSync(process.argv[1])&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=createV2Server({scenarioFile:process.env.SCENARIO_V2_FILE,ohlcFile:process.env.OHLC_V2_FILE,stateFile:process.env.STATE_FILE??'/var/lib/stock-game-929/real-v2-state.json',hostToken:process.env.HOST_TOKEN});
  server.listen(Number(process.env.PORT??8797),'127.0.0.1',()=>console.log(`V2 game ready on ${BASE}/player.html`));
}
