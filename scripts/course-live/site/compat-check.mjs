// 切換執行版前，用「新版程式＋現有盤面的副本」試開每個服務。原盤面只讀、不改；副本用完即刪。
// 用法：node compat-check.mjs <新版 release 目錄> <stateRoot>；stdout 一行 JSON {ok, checked, incompatible:[{service, error}]}
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const [releaseDir, stateRoot] = process.argv.slice(2);
const load = rel => import(pathToFileURL(path.join(releaseDir, rel)).href);
const dummyToken = crypto.randomBytes(24).toString('base64url');
const dummyInvite = crypto.randomBytes(32).toString('base64url');

const CHECKS = [
  {service: 'pen-game', files: ['pen-game/state.json'], open: async dir => (await load('game-live/server.mjs')).createPenGameServer({stateFile: path.join(dir, 'state.json')})},
  {service: 'game-929', files: ['stock-game-929/state.json'], open: async dir => (await load('stock-game-929/server.mjs')).createStockGameServer({stateFile: path.join(dir, 'state.json'), hostToken: dummyToken})},
  {service: 'game-929-v2', files: ['stock-game-929/real-v2-state.json'], open: async dir => {
    const v2 = path.join(releaseDir, 'stock-game-929/v2-mode');
    return (await load('stock-game-929/v2-mode/server.mjs')).createV2Handler({scenarioFile: path.join(v2, 'scenario-v2.json'), ohlcFile: path.join(v2, 'ohlc-2615-v2.json'), stateFile: path.join(dir, 'real-v2-state.json'), hostToken: dummyToken, onStaleState: 'reject'});
  }},
  {service: 'presenter-sync', files: ['presenter-sync/state.json'], open: async dir => {
    const notes = path.join(dir, 'notes.json');
    fs.writeFileSync(notes, '{}');
    return (await load('presenter-sync/server.mjs')).createPresenterSyncHandler({stateFile: path.join(dir, 'state.json'), notesFile: notes, deckFile: path.join(releaseDir, 'presenter-sync/deck.html'), shellFile: path.join(releaseDir, 'presenter-sync/notes.html'), presenterInvite: dummyInvite});
  }},
];

const result = {ok: true, checked: [], incompatible: []};
const quiet = console.error;
console.error = () => {}; // 原程式對 live／real 子模式的初始化錯誤只記 log；這裡不輸出。
for (const check of CHECKS) {
  const present = check.files.filter(rel => fs.existsSync(path.join(stateRoot, rel)));
  if (!present.length) continue;
  const dir = fs.mkdtempSync(path.join(stateRoot, '.compat-'));
  try {
    fs.chmodSync(dir, 0o700);
    for (const rel of present) fs.copyFileSync(path.join(stateRoot, rel), path.join(dir, path.basename(rel)));
    const server = await check.open(dir);
    if (server && typeof server.close === 'function') server.close();
    result.checked.push(check.service);
  } catch (error) {
    result.ok = false;
    result.incompatible.push({service: check.service, error: String(error?.message ?? error).slice(0, 200)});
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
}
console.error = quiet;
process.stdout.write(JSON.stringify(result) + '\n');
