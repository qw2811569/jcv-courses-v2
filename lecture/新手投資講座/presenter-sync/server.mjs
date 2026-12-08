import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const BASE='/invest-class/presenter-sync';
const MAX_BODY_BYTES=256;
const MAX_NOTES_BYTES=2*1024*1024;
const MAX_ROOMS=16;
const ROOM_TTL_MS=24*60*60*1000;
const fail=(status,message)=>Object.assign(Error(message),{status});
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const credential=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value)&&Buffer.from(value,'base64url').length===32&&Buffer.from(value,'base64url').toString('base64url')===value;

function json(res,status,value){
  const body=JSON.stringify(value);
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(body),'cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(body);
}

function html(res,file){
  const body=fs.readFileSync(file);
  res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-length':body.length,'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'self'; frame-ancestors 'self'"});
  res.end(body);
}

async function readBody(req){
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(String(req.headers['content-type']??'')))throw fail(415,'請送出 JSON');
  if(Number(req.headers['content-length']??0)>MAX_BODY_BYTES)throw fail(413,'資料過大');
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>MAX_BODY_BYTES)throw fail(413,'資料過大');chunks.push(chunk);}
  try{
    const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error();
    return value;
  }catch{throw fail(400,'JSON 格式錯誤');}
}

function write(file,value){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temp=`${file}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  try{
    const fd=fs.openSync(temp,'wx',0o600);
    try{fs.writeFileSync(fd,JSON.stringify(value)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(temp,file);
    const dir=fs.openSync(path.dirname(file),'r');
    try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}
  }finally{if(fs.existsSync(temp))fs.rmSync(temp);}
}

function validateSaved(saved){
  if(!saved||typeof saved!=='object'||Array.isArray(saved)||Object.keys(saved).sort().join(',')!=='rooms,version'||saved.version!==1||!Array.isArray(saved.rooms)||saved.rooms.length>MAX_ROOMS)throw Error('Invalid presenter sync state file');
  const ids=new Set();
  for(const room of saved.rooms){
    if(!room||typeof room!=='object'||Array.isArray(room)||Object.keys(room).sort().join(',')!=='roomId,state,writeKeyHash'||
      !credential(room.roomId)||ids.has(room.roomId)||!/^[a-f0-9]{64}$/.test(room.writeKeyHash)||
      !room.state||typeof room.state!=='object'||Array.isArray(room.state)||Object.keys(room.state).sort().join(',')!=='revision,slide,updatedAt'||
      !Number.isInteger(room.state.slide)||room.state.slide<1||room.state.slide>44||
      !Number.isSafeInteger(room.state.revision)||room.state.revision<1||
      typeof room.state.updatedAt!=='string'||!Number.isFinite(Date.parse(room.state.updatedAt)))throw Error('Invalid presenter sync state file');
    ids.add(room.roomId);
  }
  return saved;
}

function readNotes(file){
  const stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>MAX_NOTES_BYTES)throw Error('Invalid NOTES_FILE');
  const notes=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!notes||typeof notes!=='object'||Array.isArray(notes))throw Error('Invalid NOTES_FILE JSON');
  return notes;
}

export function createPresenterSyncHandler({stateFile,notesFile,deckFile,shellFile,presenterInvite}={}){
  if(!stateFile)throw Error('STATE_FILE is required');
  if(!notesFile)throw Error('NOTES_FILE is required');
  if(!deckFile)throw Error('DECK_FILE is required');
  if(!shellFile)throw Error('SHELL_FILE is required');
  if(!credential(presenterInvite))throw Error('PRESENTER_INVITE must be 32 random bytes in base64url');
  const inviteHash=hash(presenterInvite);
  readNotes(notesFile);
  let saved=fs.existsSync(stateFile)?validateSaved(JSON.parse(fs.readFileSync(stateFile,'utf8'))):{version:1,rooms:[]};
  const prune=()=>{
    const fresh=saved.rooms.filter(room=>Date.now()-Date.parse(room.state.updatedAt)<ROOM_TTL_MS);
    if(fresh.length!==saved.rooms.length){const next={version:1,rooms:fresh};write(stateFile,next);saved=next;}
  };
  prune();
  const authenticated=(room,key)=>{
    if(!room||!credential(key))return false;
    return crypto.timingSafeEqual(Buffer.from(hash(key),'hex'),Buffer.from(room.writeKeyHash,'hex'));
  };
  const invited=value=>credential(value)&&crypto.timingSafeEqual(Buffer.from(hash(value),'hex'),Buffer.from(inviteHash,'hex'));
  return async(req,res)=>{
    try{
      if(req.headers.origin){
        let origin;
        try{origin=new URL(req.headers.origin);}catch{throw fail(403,'cross-origin request denied');}
        const scheme=req.headers['x-forwarded-proto']==='https'||req.socket.encrypted?'https':'http';
        if(!['http:','https:'].includes(origin.protocol)||origin.origin!==`${scheme}://${req.headers.host}`)throw fail(403,'cross-origin request denied');
      }
      const url=new URL(req.url,'http://localhost');
      if(url.search)throw fail(400,'請勿把房間或金鑰放在網址');
      if(req.method==='GET'&&url.pathname===`${BASE}/deck.html`)return html(res,deckFile);
      if(req.method==='GET'&&url.pathname===`${BASE}/notes.html`)return html(res,shellFile);
      const roomId=req.headers['x-presenter-room'];
      const key=req.headers['x-presenter-key'];
      if(!credential(roomId)||!credential(key))throw fail(403,'講者權限不足');
      prune();
      const room=saved.rooms.find(item=>item.roomId===roomId);
      if(req.method==='GET'&&url.pathname===`${BASE}/api/state`){
        if(!authenticated(room,key))throw fail(403,'講者權限不足');
        return json(res,200,room.state);
      }
      if(req.method==='GET'&&url.pathname===`${BASE}/api/notes`){
        if(!authenticated(room,key))throw fail(403,'講者權限不足');
        return json(res,200,readNotes(notesFile));
      }
      if(req.method==='PUT'&&url.pathname===`${BASE}/api/state`){
        if(room&&!authenticated(room,key))throw fail(403,'講者權限不足');
        if(!room&&!invited(req.headers['x-presenter-invite']))throw fail(403,'缺少講者邀請碼');
        const input=await readBody(req);
        if(Object.keys(input).length!==1||!Object.hasOwn(input,'slide')||!Number.isInteger(input.slide)||input.slide<1||input.slide>44)throw fail(400,'頁碼必須是 1–44 的整數');
        if(!room&&saved.rooms.length>=MAX_ROOMS)throw fail(429,'同步房間已滿');
        const updated={roomId,writeKeyHash:room?.writeKeyHash??hash(key),state:{slide:input.slide,revision:(room?.state.revision??0)+1,updatedAt:new Date().toISOString()}};
        const next={version:1,rooms:room?saved.rooms.map(item=>item.roomId===roomId?updated:item):[...saved.rooms,updated]};
        write(stateFile,next);
        saved=next;
        return json(res,200,updated.state);
      }
      throw fail(404,'not found');
    }catch(cause){
      json(res,cause.status??500,{error:cause.status?cause.message:'伺服器暫時無法處理'});
      if(!cause.status)console.error('presenter sync request failed',cause);
    }
  };
}

export const createPresenterSyncServer=options=>http.createServer(createPresenterSyncHandler(options));
if(process.argv[1]&&fs.existsSync(process.argv[1])&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=createPresenterSyncServer({stateFile:process.env.STATE_FILE,notesFile:process.env.NOTES_FILE,deckFile:process.env.DECK_FILE,shellFile:process.env.SHELL_FILE,presenterInvite:process.env.PRESENTER_INVITE});
  server.listen(8798,'127.0.0.1',()=>console.log(`Presenter sync ready on ${BASE}/api/state`));
}
