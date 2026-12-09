import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {checkContent,fillPrices,OHLC_2615_SHA256,parseJsonWithLine} from './content.mjs';
import {applyV2,freshState,loadMarketV2,publicStateV2} from './engine.mjs';
import {BASE,createV2Handler,createV2Server} from './server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const realScenarioPath=path.join(here,'scenario-v2.json');
const realOhlcPath=path.join(here,'ohlc-2615-v2.json');
const checkCliPath=path.join(here,'check-content.mjs');
const baseScenario=JSON.parse(fs.readFileSync(realScenarioPath,'utf8'));
const realOhlcBytes=fs.readFileSync(realOhlcPath);
const baseOhlc=JSON.parse(realOhlcBytes.toString('utf8'));

function makeValid(){
  return {sc:structuredClone(baseScenario),ohlc:structuredClone(baseOhlc)};
}

test('parseJsonWithLine reports line number on broken JSON',()=>{
  const broken='{\n  "a": 1,\n  "b": [1, 2,\n}';
  const parsed=parseJsonWithLine(broken,'broken.json');
  assert.equal(parsed.ok,false);
  assert.match(parsed.issue.where,/broken\.json 第 \d+ 行/);
});

test('checkContent collects multiple errors across categories in a single pass',()=>{
  const {sc,ohlc}=makeValid();
  sc.schema='wrong/1';
  sc.settings.playerCash=0;
  sc.settings.mainLots=0;
  sc.text.player.unknownKey='oops';
  sc.text.player.intro='只允許輪數：{未知佔位}';
  delete sc.text.host.btnDraw;
  sc.rounds[0].cards.good.sourceUrl='http://insecure.example.com';
  sc.rounds[0].cards.bad.id=sc.rounds[0].cards.good.id;
  sc.rounds[1].cards.good.playHeadline='這家萬海新聞 2021-06-04 四因子';
  sc.rounds[6].cards.bad.playBody='沒有標註那四個字';
  sc.rounds[6].cards.bad.sourceType='一般新聞';
  sc.rounds[6].cards.bad.verificationResult='開 999.00、收 888.00';
  const res=checkContent(sc,ohlc,{editorial:true,ohlcBytes:Buffer.from('bad'),expectedOhlcSha256:OHLC_2615_SHA256});
  assert.equal(res.ok,false);
  assert.ok(res.issues.length>=12,`expected many issues, got ${res.issues.length}`);
  for(const issue of res.issues)assert.ok(issue.where&&issue.reason&&issue.fix);
  const combined=res.issues.map(i=>`${i.where}:${i.reason}`).join('\n');
  for(const expected of ['股價檔不能手改','schema','playerCash','mainLots','unknownKey','不允許的佔位','btnDraw','https://','重複使用','萬海','年份或西元日期','四因子','未經查證','課堂模擬','課堂加工','開 999.00、收 888.00']){
    assert.ok(combined.includes(expected),`missing issue containing ${expected}`);
  }
});

test('checkContent catches every negative category individually',()=>{
  const expectErr=(mutate,re,opts={editorial:true})=>{
    const {sc,ohlc}=makeValid();
    mutate(sc,ohlc);
    const res=checkContent(sc,ohlc,opts);
    assert.equal(res.ok,false);
    assert.ok(res.issues.some(i=>re.test(`${i.where} ${i.reason}`)),`expected ${re}, got ${JSON.stringify(res.issues)}`);
  };

  expectErr(sc=>{sc.rounds=sc.rounds.slice(0,2);},/3 到 10 輪/);
  expectErr(sc=>{sc.rounds.push(structuredClone(sc.rounds.at(-1)));},/3 到 10 輪/);
  expectErr(sc=>{sc.settings.orderSeconds=0;},/orderSeconds/);
  expectErr(sc=>{sc.settings.mainCash=-1;},/mainCash/);
  expectErr(sc=>{sc.text.projection.intro='萬海 {輪數中文}輪';},/股票名稱/);
  expectErr(sc=>{sc.text.host.btnDraw='2615 抽主力';},/股票代號/);
  expectErr(sc=>{sc.text.common.priceNote='2021 年教學';},/年份/);
  expectErr(sc=>{sc.text.player.orderHint='https://example.com';},/網址/);
  expectErr(sc=>{sc.text.projection.joinLink='先看四因子';},/四因子/);
  expectErr(sc=>{sc.text.player.intro='主力有 10 張與 10 萬';},/主力張數|主力現金/);
  expectErr(sc=>{sc.rounds[2].cards.good.playBody='主力先拿十張與十萬';},/主力張數|主力現金/);
  expectErr(sc=>{sc.rounds[0].cards.good.execution.date=sc.rounds[0].cards.bad.execution.date;},/跳到不同交易日/);
  expectErr(sc=>{sc.rounds[0].cards.good.publishedAt='2021-05-11T19:32:00Z';},/\+08:00/);
  expectErr(sc=>{sc.rounds[0].cards.good.publishedAt='2021-05-08T19:32:00+08:00';},/不是股價檔裡的交易日/);
  expectErr(sc=>{sc.settings.mainLots=2;sc.rounds[0].cards.good.playBody='主力先拿兩張操作';},/主力張數/);
  expectErr(sc=>{sc.rounds[1].cards.good.publishedAt=sc.rounds[0].cards.good.publishedAt;sc.rounds[1].cards.good.reference=structuredClone(sc.rounds[0].cards.good.reference);sc.rounds[1].cards.good.execution=structuredClone(sc.rounds[0].cards.good.execution);},/時間順序倒退/);
  expectErr(sc=>{delete sc.rounds[0].cards.good.truthStatus;},/truthStatus/);
  expectErr(sc=>{delete sc.rounds[0].cards.good.factorTag;},/factorTag/);
  expectErr(sc=>{sc.rounds[0].cards.good.factorRead='';},/factorRead/);
  expectErr((_,ohlc)=>{delete ohlc.bars[5].volumeShares;},/volumeShares/);
  expectErr((_,ohlc)=>{ohlc.bars[5].high=ohlc.bars[4].close*1.2;},/漲跌幅 ±10%/);
  const {sc:okSc,ohlc:okOhlc}=makeValid();
  okSc.text.player.intro='起手最高可準備 2000000 元或 20210 股練習，{輪數中文}輪共玩';
  assert.equal(checkContent(okSc,okOhlc,{editorial:true}).ok,true);
});

test('7-round trimmed scenario passes check:game CLI and plays all 128 paths',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-7r-'));
  try{
    const sc=structuredClone(baseScenario);
    sc.rounds=sc.rounds.slice(0,7);
    const scPath=path.join(dir,'scenario-7r.json');
    fs.writeFileSync(scPath,JSON.stringify(sc,null,2)+'\n');
    const run=spawnSync(process.execPath,[checkCliPath,scPath],{encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
    assert.match(run.stdout,/輪數：7 輪/);
    assert.match(run.stdout,/共 128 條路徑/);
    assert.match(run.stdout,/內容檢查通過/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('check-content CLI works in an isolated directory without node_modules',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-nonm-'));
  try{
    for(const f of ['content.mjs','engine.mjs','server.mjs','check-content.mjs','qr-encode.cjs','scenario-v2.json','ohlc-2615-v2.json']){
      fs.copyFileSync(path.join(here,f),path.join(dir,f));
    }
    const run=spawnSync(process.execPath,[path.join(dir,'check-content.mjs')],{cwd:dir,encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
    assert.match(run.stdout,/內容檢查通過/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('custom settings take effect in engine rules and leaderboard',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-settings-'));
  try{
    const sc=structuredClone(baseScenario);
    sc.rounds=sc.rounds.slice(0,3);
    sc.settings={playerCash:400000,mainLots:5,mainCash:50000,orderSeconds:15};
    const scPath=path.join(dir,'sc.json');fs.writeFileSync(scPath,JSON.stringify(sc));
    const m=loadMarketV2({scenarioFile:scPath,ohlcFile:realOhlcPath});
    assert.deepEqual(m.rules,{mainLots:5,sharesPerLot:1000,initialCents:40_000_000,mainCashCents:5_000_000,orderSeconds:15});
    let s=freshState();
    s=applyV2(s,m,null,'join',{nickname:'甲',id:'p1',tokenHash:'h1'});
    s=applyV2(s,m,null,'join',{nickname:'乙',id:'p2',tokenHash:'h2'});
    s=applyV2(s,m,'host','draw',{round:0,phase:'lobby'},()=>0);
    assert.equal(s.players[0].lots,5);
    assert.equal(s.players[0].cashCents,5_000_000);
    assert.equal(s.players[1].cashCents,40_000_000);
    const pre=publicStateV2(s,m);
    assert.equal(pre.rules.mainLots,undefined);
    assert.equal(pre.rules.mainCashCents,undefined);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('stale state file is renamed and preserved when content changes',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-stale-'));
  const hostToken='stale-test-host-token-longer-than-24';
  const scPath=path.join(dir,'scenario.json');
  const stateFile=path.join(dir,'state.json');
  try{
    fs.writeFileSync(scPath,fs.readFileSync(realScenarioPath));
    const mFull=loadMarketV2({scenarioFile:scPath,ohlcFile:realOhlcPath});
    let s=freshState();
    s=applyV2(s,mFull,null,'join',{nickname:'甲',id:'p1',tokenHash:'h1'});
    s=applyV2(s,mFull,null,'join',{nickname:'乙',id:'p2',tokenHash:'h2'});
    s=applyV2(s,mFull,'host','draw',{round:0,phase:'lobby'},()=>0);
    s=applyV2(s,mFull,'host','start',{round:0,phase:'lobby'});
    for(let i=0;i<8;i++){
      s=applyV2(s,mFull,'p1','choice',{round:s.round,phase:s.phase,cardId:mFull.scenario.rounds[i].cards.good.id});
      s=applyV2(s,mFull,'host','lock',{round:s.round,phase:s.phase});
      s=applyV2(s,mFull,'host','settle',{round:s.round,phase:s.phase});
      s=applyV2(s,mFull,'host','next',{round:s.round,phase:s.phase});
    }
    const oldStateRaw=JSON.stringify(s,null,2);
    fs.writeFileSync(stateFile,oldStateRaw);

    // Shrink scenario to 5 rounds -> round 9 exceeds new roundCount
    const shrunk=structuredClone(baseScenario);shrunk.rounds=shrunk.rounds.slice(0,5);
    fs.writeFileSync(scPath,JSON.stringify(shrunk));

    const warned=[];
    const origWarn=console.warn;
    console.warn=msg=>warned.push(String(msg));
    let server;
    try{
      server=createV2Server({scenarioFile:scPath,ohlcFile:realOhlcPath,stateFile,hostToken});
    }finally{console.warn=origWarn;}
    const staleFiles=fs.readdirSync(dir).filter(f=>f.startsWith('state.json.stale-'));
    assert.equal(staleFiles.length,1);
    assert.equal(fs.readFileSync(path.join(dir,staleFiles[0]),'utf8'),oldStateRaw);
    const fresh=JSON.parse(fs.readFileSync(stateFile,'utf8'));
    assert.equal(fresh.phase,'lobby');
    assert.equal(fresh.round,0);
    assert.equal(warned.length,1);
    assert.match(warned[0],/stale-/);

    // Also test mismatched selectedCardId within valid roundCount
    const s2=JSON.parse(oldStateRaw);
    s2.round=1;s2.rounds=s2.rounds.slice(0,1);s2.rounds[0].selectedCardId='nonexistent-card';
    fs.writeFileSync(stateFile,JSON.stringify(s2));
    console.warn=msg=>warned.push(String(msg));
    try{
      server=createV2Server({scenarioFile:scPath,ohlcFile:realOhlcPath,stateFile,hostToken});
    }finally{console.warn=origWarn;}
    assert.equal(fs.readdirSync(dir).filter(f=>f.startsWith('state.json.stale-')).length,2);
    assert.equal(JSON.parse(fs.readFileSync(stateFile,'utf8')).phase,'lobby');

    // Finished 5-round state against expanded 7-round scenario -> must rename stale state, not 500
    const m5=loadMarketV2({scenarioFile:scPath,ohlcFile:realOhlcPath});
    let s5=freshState();
    s5=applyV2(s5,m5,null,'join',{nickname:'甲',id:'p1',tokenHash:'h1'});
    s5=applyV2(s5,m5,null,'join',{nickname:'乙',id:'p2',tokenHash:'h2'});
    s5=applyV2(s5,m5,'host','draw',{round:0,phase:'lobby'},()=>0);
    s5=applyV2(s5,m5,'host','start',{round:0,phase:'lobby'});
    for(let i=0;i<5;i++){
      s5=applyV2(s5,m5,'p1','choice',{round:s5.round,phase:s5.phase,cardId:m5.scenario.rounds[i].cards.good.id});
      s5=applyV2(s5,m5,'host','lock',{round:s5.round,phase:s5.phase});
      s5=applyV2(s5,m5,'host','settle',{round:s5.round,phase:s5.phase});
      s5=applyV2(s5,m5,'host',i===4?'finish':'next',{round:s5.round,phase:s5.phase});
    }
    fs.writeFileSync(stateFile,JSON.stringify(s5));
    const expanded=structuredClone(baseScenario);expanded.rounds=expanded.rounds.slice(0,7);
    fs.writeFileSync(scPath,JSON.stringify(expanded));
    console.warn=msg=>warned.push(String(msg));
    let handler;
    try{
      handler=createV2Server({scenarioFile:scPath,ohlcFile:realOhlcPath,stateFile,hostToken});
    }finally{console.warn=origWarn;}
    assert.equal(fs.readdirSync(dir).filter(f=>f.startsWith('state.json.stale-')).length,3);
    assert.equal(JSON.parse(fs.readFileSync(stateFile,'utf8')).phase,'lobby');

    // onStaleState: 'reject' (used by compat-check) throws without renaming or modifying stateFile
    fs.writeFileSync(stateFile,JSON.stringify(s5));
    const s5Raw=fs.readFileSync(stateFile,'utf8');
    assert.throws(()=>createV2Handler({scenarioFile:scPath,ohlcFile:realOhlcPath,stateFile,hostToken,onStaleState:'reject'}),/state incompatible/);
    assert.equal(fs.readdirSync(dir).filter(f=>f.startsWith('state.json.stale-')).length,3);
    assert.equal(fs.readFileSync(stateFile,'utf8'),s5Raw);

    // Minor 1: lobby player starting cash/lots mismatch vs changed settings -> archive on startup, reject when onStaleState:'reject'
    const m7=loadMarketV2({scenarioFile:scPath,ohlcFile:realOhlcPath});
    let lobbyWithPlayer=freshState();
    lobbyWithPlayer=applyV2(lobbyWithPlayer,m7,null,'join',{nickname:'甲',id:'p1',tokenHash:'h1'});
    fs.writeFileSync(stateFile,JSON.stringify(lobbyWithPlayer));
    const changedCash=structuredClone(expanded);
    changedCash.settings={...changedCash.settings,playerCash:500000};
    fs.writeFileSync(scPath,JSON.stringify(changedCash));
    const lobbyRaw=fs.readFileSync(stateFile,'utf8');
    assert.throws(()=>createV2Handler({scenarioFile:scPath,ohlcFile:realOhlcPath,stateFile,hostToken,onStaleState:'reject'}),/state incompatible/);
    assert.equal(fs.readFileSync(stateFile,'utf8'),lobbyRaw);
    console.warn=msg=>warned.push(String(msg));
    try{
      handler=createV2Handler({scenarioFile:scPath,ohlcFile:realOhlcPath,stateFile,hostToken});
    }finally{console.warn=origWarn;}
    assert.equal(fs.readdirSync(dir).filter(f=>f.startsWith('state.json.stale-')).length,4);
    assert.deepEqual(JSON.parse(fs.readFileSync(stateFile,'utf8')).players,[]);
    void handler;
    void server;
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('--fill-prices repairs corrupted prices and leaves valid file byte-for-byte unchanged',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'929-v2-fill-'));
  try{
    const scPath=path.join(dir,'scenario.json');
    const origRaw=fs.readFileSync(realScenarioPath,'utf8');
    fs.writeFileSync(scPath,origRaw);

    // Unchanged run leaves file byte-for-byte identical
    const runClean=spawnSync(process.execPath,[checkCliPath,scPath,'--fill-prices'],{encoding:'utf8'});
    assert.equal(runClean.status,0,runClean.stderr);
    assert.equal(fs.readFileSync(scPath,'utf8'),origRaw);

    // Corrupt prices and marks -> --fill-prices repairs them
    const corrupted=structuredClone(baseScenario);
    corrupted.initialMark.close=1;
    corrupted.finalMark.close=1;
    corrupted.rounds[0].cards.good.reference.date='2021-01-01';
    corrupted.rounds[0].cards.good.reference.close=1;
    corrupted.rounds[0].cards.good.execution.date='2021-01-02';
    corrupted.rounds[0].cards.good.execution.open=1;
    corrupted.rounds[0].cards.good.execution.close=1;
    fs.writeFileSync(scPath,JSON.stringify(corrupted,null,2)+'\n');
    const runFix=spawnSync(process.execPath,[checkCliPath,scPath,'--fill-prices'],{encoding:'utf8'});
    assert.equal(runFix.status,0,runFix.stderr);
    assert.equal(fs.readFileSync(scPath,'utf8'),origRaw);

    // Non-trading day fails with available date range and does not modify file
    const badDate=structuredClone(baseScenario);
    badDate.rounds[0].cards.good.publishedAt='2021-05-08T10:00:00+08:00'; // Saturday
    const badRaw=JSON.stringify(badDate,null,2)+'\n';
    fs.writeFileSync(scPath,badRaw);
    const runFail=spawnSync(process.execPath,[checkCliPath,scPath,'--fill-prices'],{encoding:'utf8'});
    assert.equal(runFail.status,1);
    assert.match(runFail.stderr,/2020-09-25 至 2021-08-09/);
    assert.equal(fs.readFileSync(scPath,'utf8'),badRaw);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('--preview starts ephemeral server on random port outside 8793-8798 and serves all 3 pages',async()=>{
  const child=spawn(process.execPath,[checkCliPath,'--preview'],{stdio:['ignore','pipe','pipe']});
  let stdout='';
  let stderr='';
  child.stdout.on('data',d=>{stdout+=d.toString();});
  child.stderr.on('data',d=>{stderr+=d.toString();});
  try{
    const deadline=Date.now()+10000;
    while(Date.now()<deadline&&!/投影頁：http:\/\/127\.0\.0\.1:\d+/.test(stdout)){
      await new Promise(r=>setTimeout(r,100));
    }
    const playerUrl=/玩家頁：(http:\/\/127\.0\.0\.1:(\d+)\S+)/.exec(stdout);
    const hostUrl=/主持頁：(http:\/\/127\.0\.0\.1:\d+\S+)/.exec(stdout);
    const projUrl=/投影頁：(http:\/\/127\.0\.0\.1:\d+\S+)/.exec(stdout);
    assert.ok(playerUrl&&hostUrl&&projUrl,`preview did not print 3 URLs:\n${stdout}\n${stderr}`);
    const port=Number(playerUrl[2]);
    assert.ok(port<8793||port>8798,`port ${port} touched production range`);
    for(const u of [playerUrl[1],hostUrl[1].split('#')[0],projUrl[1]]){
      const r=await fetch(u);
      assert.equal(r.status,200,u);
    }
  }finally{
    child.kill('SIGTERM');
    await new Promise(resolve=>child.once('exit',resolve));
  }
});
