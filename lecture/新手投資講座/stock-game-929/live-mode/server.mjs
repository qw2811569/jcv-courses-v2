import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const BASE='/invest-class/game-929/live';
const ACTIONS=new Set(['buyAll','buyQuarter','sellAll','sellQuarter','hold']);
const STATIC=new Map([['player.html','text/html; charset=utf-8'],['host.html','text/html; charset=utf-8'],['projection.html','text/html; charset=utf-8'],['game.css','text/css; charset=utf-8'],['game.js','text/javascript; charset=utf-8']]);
const error=(status,message)=>Object.assign(new Error(message),{status});
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const bearer=req=>/^Bearer (\S+)$/.exec(String(req.headers.authorization??''))?.[1]??null;
const validPrice=value=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1_000_000_000&&Math.abs(Math.round(value*100)-value*100)<1e-7;
const cents=value=>Math.round(value*100)/100;

function json(res,status,value){
  const body=JSON.stringify(value);
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(body);
}

async function body(req){
  if(!String(req.headers['content-type']??'').toLowerCase().startsWith('application/json'))throw error(415,'請送出 JSON');
  const chunks=[];let bytes=0;
  for await(const chunk of req){bytes+=chunk.length;if(bytes>8192)throw error(413,'資料過大');chunks.push(chunk);}
  try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}
  catch{throw error(400,'JSON 格式錯誤');}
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

function validateNews(news){
  if(news?.schema!=='classroom-live-news/1'||!validPrice(news.initialPrice)||!Number.isSafeInteger(news.startingCash)||news.startingCash<=0||news.tradeTiming!=='quoted'||!Array.isArray(news.rounds)||news.rounds.length!==5)throw Error('invalid news contract');
  for(const row of news.rounds)for(const side of ['good','bad'])if(typeof row[side]!=='string'||!row[side].trim()||!Array.isArray(row[`${side}Factors`])||!row[`${side}Factors`].length||row[`${side}Factors`].some(tag=>!['轉','缺','漲','財'].includes(tag))||!validPrice(row[`${side}SuggestedPrice`]))throw Error('invalid news item');
}

function fresh(news){return {schema:'classroom-live-state/2',revision:0,phase:'lobby',round:0,currentPrice:news.initialPrice,players:[],history:[]};}

function validateState(s,news){
  if(s?.schema!=='classroom-live-state/2'||!Number.isSafeInteger(s.revision)||s.revision<0||!['lobby','decision','settled','finished'].includes(s.phase)||!Number.isInteger(s.round)||s.round<0||s.round>5||!validPrice(s.currentPrice)||!Array.isArray(s.players)||!Array.isArray(s.history))throw Error('invalid state');
  if(s.phase==='lobby'&&(s.round!==0||s.history.length!==0)||s.phase==='finished'&&s.round!==5||s.history.length!==s.round)throw Error('invalid state phase');
  for(const [i,row] of s.history.entries()){
    const newsRow=news.rounds[i];
    if(row.round!==i+1||!['good','bad'].includes(row.choice)||row.message!==newsRow[row.choice]||JSON.stringify(row.factors)!==JSON.stringify(newsRow[`${row.choice}Factors`])||!validPrice(row.referencePrice)||!validPrice(row.tradePrice)||!Number.isInteger(row.correctionsUsed)||row.correctionsUsed<0||row.correctionsUsed>1)throw Error('invalid news history');
    const mustBeSettled=i<s.round-1||s.phase!=='decision';
    if(mustBeSettled){
      if(row.settled!==true||row.executionPrice!==row.tradePrice||row.settlementPrice!==row.tradePrice||!row.preSettlement||typeof row.preSettlement!=='object')throw Error('invalid settlement');
    }else if(row.settled!==false||row.settlementPrice!==undefined||row.executionPrice!==undefined||row.preSettlement!==undefined)throw Error('premature settlement');
  }
  const price=s.history.at(-1)?.tradePrice??news.initialPrice;
  if(price!==s.currentPrice)throw Error('price and history differ');
  const names=new Set(),tokens=new Set();
  for(const p of s.players){
    const name=p.nickname?.toLocaleLowerCase('zh-Hant');
    if(!p.id||!p.tokenHash||!name||names.has(name)||tokens.has(p.tokenHash)||!Number.isSafeInteger(p.cashCents)||p.cashCents<0||!Number.isSafeInteger(p.shares)||p.shares<0||!Number.isInteger(p.actionsUsed)||p.actionsUsed<0||p.actionsUsed>4||!p.orders||!Array.isArray(p.trades))throw Error('invalid player');
    names.add(name);tokens.add(p.tokenHash);
  }
}

function publicState(s,news){
  const result={name:news.name,tradeTiming:news.tradeTiming,phase:s.phase,round:s.round,roundCount:5,revision:s.revision,currentPrice:s.currentPrice,initialPrice:news.initialPrice,startingCash:news.startingCash,playerCount:s.players.length,submittedCount:s.phase==='decision'?s.players.filter(p=>p.orders[String(s.round)]).length:0,history:s.history.map(row=>({round:row.round,message:row.message,factors:row.factors,referencePrice:row.referencePrice,tradePrice:row.tradePrice,correctionsUsed:row.correctionsUsed,...(row.settled?{settlementPrice:row.settlementPrice,executionPrice:row.executionPrice}:{})}))};
  if(s.phase==='finished')result.revealedRounds=s.history.map((row,i)=>{const other=row.choice==='good'?'bad':'good';return {round:row.round,chosen:{message:row.message,factors:row.factors},unchosen:{message:news.rounds[i][other],factors:news.rounds[i][`${other}Factors`]},referencePrice:row.referencePrice,tradePrice:row.tradePrice};});
  return result;
}

function self(p,s,news){
  const wealth=cents(p.cashCents/100+p.shares*s.currentPrice);
  return {id:p.id,nickname:p.nickname,cash:cents(p.cashCents/100),shares:p.shares,wealth,actionsUsed:p.actionsUsed,actionsLeft:4-p.actionsUsed,order:s.phase==='decision'?p.orders[String(s.round)]??null:null,trades:p.trades};
}

function execute(p,action,price,news,round){
  if(action==='hold')return;
  if(p.actionsUsed>=4){p.trades.push({round,action,executed:false,reason:'四次買賣機會已用完'});return;}
  const priceCents=Math.round(price*100);
  let shares=0;
  if(action==='buyAll'||action==='buyQuarter'){
    const budget=action==='buyAll'?p.cashCents:Math.min(p.cashCents,news.startingCash*25);
    shares=Math.floor(budget/priceCents);
    if(shares<1){p.trades.push({round,action,executed:false,reason:'成交價高於可用資金'});return;}
    p.cashCents-=shares*priceCents;p.shares+=shares;
  }else{
    shares=action==='sellAll'?p.shares:Math.max(1,Math.floor(p.shares/4));
    if(shares<1){p.trades.push({round,action,executed:false,reason:'沒有可賣持股'});return;}
    if(!Number.isSafeInteger(p.cashCents+shares*priceCents))throw error(400,'價格超出可用計算範圍');
    p.cashCents+=shares*priceCents;p.shares-=shares;
  }
  p.actionsUsed++;
  p.trades.push({round,action,executed:true,shares,price,cashAfter:cents(p.cashCents/100),sharesAfter:p.shares});
}

function validOrder(p,action,price,news){
  if(!ACTIONS.has(action))throw error(400,'請選有效操作');
  if(action==='hold')return;
  if(p.actionsUsed>=4)throw error(409,'四次買賣機會已用完；仍可觀望');
  const priceCents=Math.round(price*100);
  if(action.startsWith('buy')&&p.cashCents<priceCents)throw error(409,'現金不足一股');
  if(action==='buyQuarter'&&Math.min(p.cashCents,news.startingCash*25)<priceCents)throw error(409,'四分之一資金不足一股');
  if(action.startsWith('sell')&&p.shares<1)throw error(409,'沒有可賣的持股');
}

function requirePriceConfirmation(reference,price,confirmed){
  if(Math.abs(price/reference-1)>0.2+1e-12&&confirmed!==true)throw error(409,'價格相對上回超過 20%；請確認舊價、新價與漲跌幅後再送出');
}

export function createLiveGameHandler({newsFile=path.join(here,'news.json'),stateFile,hostToken}={}){
  if(!stateFile)throw Error('STATE_FILE is required');
  if(typeof hostToken!=='string'||hostToken.length<24)throw Error('HOST_TOKEN of at least 24 characters is required');
  const news=JSON.parse(fs.readFileSync(newsFile,'utf8'));validateNews(news);
  let state=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):fresh(news);
  validateState(state,news);if(!fs.existsSync(stateFile))write(stateFile,state);
  const hostHash=hash(hostToken);
  const player=req=>{const token=bearer(req);return token?state.players.find(p=>p.tokenHash===hash(token)):null;};
  const isHost=req=>{const token=bearer(req);return Boolean(token)&&crypto.timingSafeEqual(Buffer.from(hash(token),'hex'),Buffer.from(hostHash,'hex'));};
  const commit=next=>{next.revision=state.revision+1;validateState(next,news);write(stateFile,next);state=next;};

  return async(req,res)=>{
    try{
      if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{throw error(403,'cross-origin request denied');}if(!['http:','https:'].includes(origin.protocol)||origin.host!==req.headers.host)throw error(403,'cross-origin request denied');}
      const route=new URL(req.url,'http://localhost').pathname;
      if(req.method==='GET'&&route===`${BASE}/api/state`)return json(res,200,publicState(state,news));
      if(req.method==='GET'&&route===`${BASE}/api/me`){const p=player(req);if(!p)throw error(401,'請重新加入');return json(res,200,{state:publicState(state,news),me:self(p,state,news)});}
      if(req.method==='GET'&&route===`${BASE}/api/host`){if(!isHost(req))throw error(403,'主持權限不足');const options=['lobby','settled'].includes(state.phase)&&state.round<5?news.rounds[state.round]:null;return json(res,200,{state:publicState(state,news),options});}
      if(req.method==='POST'&&route===`${BASE}/api/join`){
        const input=await body(req);
        if(input.token){const p=state.players.find(x=>x.tokenHash===hash(String(input.token)));if(!p)throw error(401,'找不到原本的交易單');return json(res,200,{token:input.token,state:publicState(state,news),me:self(p,state,news)});}
        if(state.phase==='finished')throw error(409,'本場已結束');
        const nickname=String(input.nickname??'').trim();
        if(nickname.length<1||nickname.length>16||/[\p{C}<>]/u.test(nickname))throw error(400,'暱稱請填 1–16 字');
        if(state.players.some(p=>p.nickname.toLocaleLowerCase('zh-Hant')===nickname.toLocaleLowerCase('zh-Hant')))throw error(409,'這個暱稱已有人使用');
        const token=crypto.randomBytes(24).toString('base64url'),p={id:crypto.randomUUID(),nickname,tokenHash:hash(token),cashCents:news.startingCash*100,shares:0,actionsUsed:0,orders:{},trades:[]};
        const next=structuredClone(state);next.players.push(p);commit(next);
        return json(res,201,{token,state:publicState(state,news),me:self(p,state,news)});
      }
      if(req.method==='POST'&&route===`${BASE}/api/order`){
        const p=player(req);if(!p)throw error(401,'請重新加入');
        const input=await body(req);
        if(state.phase!=='decision'||input.round!==state.round)throw error(409,'本輪目前不能操作');
        validOrder(p,input.action,state.currentPrice,news);
        const next=structuredClone(state);next.players.find(x=>x.id===p.id).orders[String(state.round)]=input.action;commit(next);
        return json(res,200,{state:publicState(state,news),me:self(next.players.find(x=>x.id===p.id),next,news)});
      }
      if(req.method==='POST'&&route===`${BASE}/api/host/action`){
        if(!isHost(req))throw error(403,'主持權限不足');
        const input=await body(req);
        if(input.expectedRound!==state.round||input.expectedPhase!==state.phase)throw error(409,'回合已更新，請重新確認');
        const next=structuredClone(state);
        if(input.action==='publish'){
          if(!['lobby','settled'].includes(state.phase)||state.round>=5||!['good','bad'].includes(input.choice))throw error(409,'現在無法公布這則消息');
          if(!validPrice(input.tradePrice))throw error(400,'請填入大於零、最多兩位小數的課堂模擬成交價');
          requirePriceConfirmation(state.currentPrice,input.tradePrice,input.confirmLargeMove);
          const row=news.rounds[state.round];next.round++;next.phase='decision';next.currentPrice=input.tradePrice;next.history.push({round:next.round,choice:input.choice,message:row[input.choice],factors:row[`${input.choice}Factors`],referencePrice:state.currentPrice,tradePrice:input.tradePrice,correctionsUsed:0,settled:false});
        }else if(input.action==='settle'){
          if(state.phase!=='decision')throw error(409,'本輪尚未開放交易');
          const snapshot={};
          for(const p of next.players){snapshot[p.id]={cashCents:p.cashCents,shares:p.shares,actionsUsed:p.actionsUsed,tradesLength:p.trades.length};const action=p.orders[String(state.round)]??'hold';execute(p,action,state.currentPrice,news,state.round);}
          const row=next.history.at(-1);row.preSettlement=snapshot;row.executionPrice=row.tradePrice;row.settlementPrice=row.tradePrice;row.settled=true;next.phase='settled';
        }else if(input.action==='reopen'){
          if(state.phase!=='settled'||input.confirm!==true)throw error(409,'只能在本輪結算後確認撤回');
          const row=next.history.at(-1);
          if(row.correctionsUsed>=1)throw error(409,'本輪已使用一次撤回機會');
          for(const p of next.players){const previous=row.preSettlement[p.id];if(previous){p.cashCents=previous.cashCents;p.shares=previous.shares;p.actionsUsed=previous.actionsUsed;p.trades.length=previous.tradesLength;}delete p.orders[String(state.round)];}
          delete row.preSettlement;delete row.executionPrice;delete row.settlementPrice;row.settled=false;row.correctionsUsed++;next.phase='decision';
        }else if(input.action==='reprice'){
          if(state.phase!=='decision'||state.history.at(-1).correctionsUsed!==1)throw error(409,'僅撤回本輪後可修正報價');
          if(state.players.some(p=>p.orders[String(state.round)]))throw error(409,'已有人重新下單；請維持本輪報價');
          if(!validPrice(input.tradePrice))throw error(400,'請填入有效課堂模擬成交價');
          requirePriceConfirmation(state.history.at(-1).referencePrice,input.tradePrice,input.confirmLargeMove);
          next.history.at(-1).tradePrice=input.tradePrice;next.currentPrice=input.tradePrice;
        }else if(input.action==='finish'){
          if(state.phase!=='settled'||state.round!==5)throw error(409,'必須完成第五輪結算');
          next.phase='finished';
        }else if(input.action==='reset'){
          if(input.confirm!=='重新開局')throw error(400,'請確認重新開局');
          Object.assign(next,fresh(news));next.revision=state.revision;
        }else throw error(400,'未知操作');
        commit(next);return json(res,200,{state:publicState(state,news),options:['lobby','settled'].includes(state.phase)&&state.round<5?news.rounds[state.round]:null});
      }
      if(['GET','HEAD'].includes(req.method)){
        const name=route===BASE||route===`${BASE}/`?'player.html':route.startsWith(`${BASE}/`)?route.slice(BASE.length+1):'';
        if(STATIC.has(name)){
          const data=fs.readFileSync(path.join(here,name));res.writeHead(200,{'content-type':STATIC.get(name),'content-length':data.length,'cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'"});return res.end(req.method==='HEAD'?undefined:data);
        }
      }
      throw error(404,'not found');
    }catch(cause){json(res,cause.status??500,{error:cause.status?cause.message:'伺服器暫時無法處理'});}
  };
}

export function createLiveGameServer(options){return http.createServer(createLiveGameHandler(options));}

if(process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=createLiveGameServer({stateFile:process.env.STATE_FILE??'/var/lib/stock-game-929-live/state.json',hostToken:process.env.HOST_TOKEN});
  server.listen(Number(process.env.PORT??8795),'127.0.0.1',()=>console.log('classroom live game ready'));
}
