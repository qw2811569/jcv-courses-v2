import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { loadFixture } from './fixtures.mjs';
const types={'.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
export async function startServer(fixture,{port=0,credentials}={}) {
  let active=fixture;
  const server=createServer((req,res)=>{
    if (credentials && req.headers.authorization !== 'Basic '+Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')) {
      res.writeHead(401,{'WWW-Authenticate':'Basic realm="IMAP offline"','Cache-Control':'no-store'});res.end();return;
    }
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/industry-map/') { res.writeHead(302,{Location:'/industry-map/current/','Cache-Control':'no-store'});res.end();return; }
    const name=path==='/industry-map/status.json'?'status.json':path==='/industry-map/current/'?'index.html':path.startsWith('/industry-map/current/')?path.slice('/industry-map/current/'.length):null;
    const bytes=active.files[name];
    if (!bytes) {res.writeHead(404,{'Cache-Control':'no-store'});res.end();return;}
    const ext=Object.keys(types).find(e=>name.endsWith(e));
    res.writeHead(200,{'Content-Type':types[ext]??'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  });
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok);});
  return {url:`http://127.0.0.1:${server.address().port}/industry-map/`,setFixture:f=>{active=f;},close:()=>new Promise(ok=>server.close(ok))};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const value=k=>process.argv[process.argv.indexOf(k)+1];
  const fixture=await loadFixture(process.argv.includes('--fixture')?value('--fixture'):'full');
  const server=await startServer(fixture,{port:process.argv.includes('--port')?Number(value('--port')):0});
  console.log(JSON.stringify({url:server.url,fixture:fixture.name,marketDate:fixture.marketDate,fullMarketDate:fixture.fullMarketDate}));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0);});
}
