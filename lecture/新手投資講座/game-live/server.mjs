import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const defaultRounds=path.join(here,'rounds.json');
const MAX_BODY_BYTES=16*1024;

const json=(res,status,value,headers={})=>{
  const body=JSON.stringify(value);
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store',...headers});
  res.end(body);
};

const freshState=initialPrice=>({schema:'pen-market-state/1',round:0,phase:'ready',revision:0,initialPrice,currentPrice:initialPrice,history:[]});

const validPrice=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;

function assertRounds(data){
  if(data?.schema!=='pen-market-rounds/1'||!validPrice(data.initialPrice)||!Array.isArray(data.rounds)||data.rounds.length!==5)throw new Error('invalid rounds contract');
  data.rounds.forEach((row,index)=>{
    if(row.round!==index+1)throw new Error(`invalid round ${index+1}`);
    if(!row.good||!row.bad||row.good===row.bad)throw new Error(`round ${index+1} requires two distinct messages`);
    for(const side of ['good','bad']){
      const factors=row[`${side}Factors`];
      if(!Array.isArray(factors)||factors.length<1||factors.some(factor=>!['轉','缺','漲','財'].includes(factor))||new Set(factors).size!==factors.length)throw new Error(`round ${index+1} ${side} requires valid factors`);
    }
  });
}

function assertState(state,rounds){
  if(state?.schema!=='pen-market-state/1'||!Number.isInteger(state.revision)||state.revision<0)throw new Error('invalid persisted state revision');
  if(!Number.isInteger(state.round)||state.round<0||state.round>5||!['ready','news','settled','revealed'].includes(state.phase))throw new Error('invalid persisted state phase');
  if(!Array.isArray(state.history)||state.history.length!==state.round)throw new Error('invalid persisted state history');
  if(state.phase==='ready'&&state.round!==0)throw new Error('ready state must be round zero');
  if(state.phase==='news'&&state.history.at(-1)?.settlementPrice!==undefined)throw new Error('news phase cannot contain current settlement');
  if((state.phase==='settled'||state.phase==='revealed')&&state.round>0&&state.history.at(-1)?.settlementPrice===undefined)throw new Error('settled state requires current settlement');
  for(let i=0;i<state.history.length;i++){
    const item=state.history[i], source=rounds.rounds[i];
    if(item.round!==i+1||!['good','bad'].includes(item.choice)||item.message!==source[item.choice]||JSON.stringify(item.factors)!==JSON.stringify(source[`${item.choice}Factors`]))throw new Error(`invalid persisted history round ${i+1}`);
    if(item.settlementPrice!==undefined&&!validPrice(item.settlementPrice))throw new Error(`invalid persisted settlement round ${i+1}`);
  }
  const expectedPrice=state.history.filter(item=>item.settlementPrice!==undefined).at(-1)?.settlementPrice??state.initialPrice??rounds.initialPrice;
  if(state.currentPrice!==expectedPrice)throw new Error('invalid persisted current price');
}

function atomicWrite(file,value){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temp=`${file}.tmp-${process.pid}`;
  const fd=fs.openSync(temp,'w',0o600);
  try{
    fs.writeFileSync(fd,`${JSON.stringify(value,null,2)}\n`);
    fs.fsyncSync(fd);
  }finally{fs.closeSync(fd);}
  fs.renameSync(temp,file);
}

function sameOriginHeaders(req){
  const origin=req.headers.origin;
  if(!origin)return {};
  try{
    const parsed=new URL(origin);
    if(!['http:','https:'].includes(parsed.protocol)||parsed.host!==req.headers.host)return null;
    return {'access-control-allow-origin':origin,'vary':'Origin'};
  }catch{return null;}
}

async function readBody(req){
  let size=0;const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>MAX_BODY_BYTES){const error=new Error('request body too large');error.status=413;throw error;}
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');}
  catch{const error=new Error('invalid JSON');error.status=400;throw error;}
}

function publicState(state,rounds){
  const result={round:state.round,phase:state.phase,revision:state.revision,currentPrice:state.currentPrice,published:state.history.map(item=>({round:item.round,message:item.message,factors:item.factors,...(item.settlementPrice===undefined?{}:{settlementPrice:item.settlementPrice})}))};
  if(state.phase==='revealed')result.revealedRounds=state.history.map((item,index)=>{const source=rounds.rounds[index],other=item.choice==='good'?'bad':'good';return {round:item.round,chosen:{choice:item.choice,message:item.message,factors:item.factors},unchosen:{choice:other,message:source[other],factors:source[`${other}Factors`]},settlementPrice:item.settlementPrice};});
  return result;
}

function controlState(state,rounds){
  const options=Array(5).fill(null);
  if(['ready','settled'].includes(state.phase)&&state.round<5){
    const {settlementPrice,...current}=rounds.rounds[state.round];
    options[state.round]=current;
  }
  return {state,options,disclaimer:rounds.disclaimer,resetRequiresFrontendConfirmation:true};
}

export function createPenGameServer({stateFile,roundsFile=defaultRounds}={}){
  if(!stateFile)throw new Error('STATE_FILE is required');
  const rounds=JSON.parse(fs.readFileSync(roundsFile,'utf8'));assertRounds(rounds);
  let state=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):freshState(rounds.initialPrice);
  assertState(state,rounds);
  if(!fs.existsSync(stateFile))atomicWrite(stateFile,state);

  const server=http.createServer(async(req,res)=>{
    const cors=sameOriginHeaders(req);
    if(cors===null)return json(res,403,{error:'cross-origin request denied'});
    if(req.method==='OPTIONS'){
      res.writeHead(204,{...cors,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type'});return res.end();
    }
    const url=new URL(req.url,'http://localhost');
    if(req.method==='GET'&&url.pathname==='/api/pen-game/state')return json(res,200,publicState(state,rounds),cors);
    if(req.method==='GET'&&url.pathname==='/api/pen-game/control'){
      return json(res,200,controlState(state,rounds),cors);
    }
    if(req.method==='POST'&&url.pathname==='/api/pen-game/action'){
      try{
        if(!String(req.headers['content-type']??'').toLowerCase().startsWith('application/json'))return json(res,415,{error:'content-type must be application/json'},cors);
        const body=await readBody(req);
        if(!Number.isInteger(body.expectedRevision))return json(res,400,{error:'expectedRevision must be an integer'},cors);
        if(body.expectedRevision!==state.revision)return json(res,409,{error:'revision conflict',state:controlState(state,rounds)},cors);
        const next=structuredClone(state);
        if(body.action==='publish'){
          if(!['ready','settled'].includes(state.phase)||state.round>=5)return json(res,409,{error:'publish is not allowed in current phase'},cors);
          if(!['good','bad'].includes(body.choice))return json(res,400,{error:'choice must be good or bad'},cors);
          const source=rounds.rounds[state.round];
          next.round=state.round+1;next.phase='news';next.history.push({round:next.round,choice:body.choice,message:source[body.choice],factors:source[`${body.choice}Factors`]});
        }else if(body.action==='settle'){
          if(state.phase!=='news')return json(res,409,{error:'settle is not allowed in current phase'},cors);
          if(!validPrice(body.settlementPrice))return json(res,400,{error:'請填寫大於零的成交價'},cors);
          next.phase='settled';next.currentPrice=body.settlementPrice;next.history.at(-1).settlementPrice=body.settlementPrice;
        }else if(body.action==='setOpeningPrice'){
          if(state.phase!=='ready')return json(res,409,{error:'開場價只能在第一輪前設定'},cors);
          if(!validPrice(body.initialPrice))return json(res,400,{error:'請填寫大於零的開場價'},cors);
          next.initialPrice=body.initialPrice;next.currentPrice=body.initialPrice;
        }else if(body.action==='reveal'){
          if(state.phase!=='settled'||state.round!==5)return json(res,409,{error:'reveal requires round 5 settled'},cors);
          next.phase='revealed';
        }else if(body.action==='reset'){
          Object.assign(next,freshState(rounds.initialPrice));next.revision=state.revision;
        }else return json(res,400,{error:'unknown action'},cors);
        next.revision=state.revision+1;assertState(next,rounds);atomicWrite(stateFile,next);state=next;
        return json(res,200,controlState(state,rounds),cors);
      }catch(error){return json(res,error.status??400,{error:error.message},cors);}
    }
    return json(res,404,{error:'not found'},cors);
  });
  return server;
}

if(process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT??8793), host='127.0.0.1';
  const server=createPenGameServer({stateFile:process.env.STATE_FILE??path.join(here,'state.json')});
  server.listen(port,host,()=>console.log(`pen-game server listening on http://${host}:${port}`));
}
