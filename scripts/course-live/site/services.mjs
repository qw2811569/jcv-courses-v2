// launchd 呼叫的服務啟動器：從 runtime/current 載入原遊戲／翻頁程式的工廠函式，只聽 127.0.0.1。
// 秘密從 secretsDir/<service>.env（0600）讀，只收白名單鍵；不放進 plist、不印出。
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {inside, loadInstallConfig, loadSiteConfig, servicePort} from './config.mjs';
import {servedDir} from './release.mjs';

const KEYS = {
  'game-929': ['HOST_TOKEN'],
  'game-929-v2': ['HOST_TOKEN'],
  'pen-game': [],
  'presenter-sync': ['PRESENTER_INVITE', 'NOTES_FILE'],
};

export function readEnvFile(file, allowed) {
  if (!allowed.length) return {};
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o077) !== 0) throw Error(`${path.basename(file)} must be a regular 0600 file`);
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    const key = line.slice(0, eq), value = line.slice(eq + 1);
    if (eq < 1 || !allowed.includes(key) || Object.hasOwn(out, key)) throw Error(`${path.basename(file)}: unexpected key`);
    out[key] = value;
  }
  for (const key of allowed) if (!out[key]) throw Error(`${path.basename(file)}: missing ${key}`);
  return out;
}

function stateDir(install, name) {
  const dir = path.join(install.stateRoot, name);
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error(`state dir ${name} is not a directory`);
  return dir;
}

export async function createService(name, site, install) {
  if (!Object.hasOwn(KEYS, name)) throw Error(`unknown service ${name}`);
  const runtime = servedDir(install.runtimeRoot);
  if (!inside(runtime, fs.realpathSync(path.join(install.runtimeRoot, 'releases')))) throw Error('runtime current escapes releases');
  const env = readEnvFile(path.join(install.secretsDir, `${name}.env`), KEYS[name]);
  const load = rel => import(pathToFileURL(path.join(runtime, rel)).href);
  if (name === 'game-929') {
    const {createStockGameServer} = await load('stock-game-929/server.mjs');
    return createStockGameServer({stateFile: path.join(stateDir(install, 'stock-game-929'), 'state.json'), hostToken: env.HOST_TOKEN});
  }
  if (name === 'game-929-v2') {
    const {createV2Server} = await load('stock-game-929/v2-mode/server.mjs');
    const v2 = path.join(runtime, 'stock-game-929/v2-mode');
    return createV2Server({scenarioFile: path.join(v2, 'scenario-v2.json'), ohlcFile: path.join(v2, 'ohlc-2615-v2.json'), stateFile: path.join(stateDir(install, 'stock-game-929'), 'real-v2-state.json'), hostToken: env.HOST_TOKEN});
  }
  if (name === 'pen-game') {
    const {createPenGameServer} = await load('game-live/server.mjs');
    return createPenGameServer({stateFile: path.join(stateDir(install, 'pen-game'), 'state.json')});
  }
  const notes = env.NOTES_FILE;
  if (!path.isAbsolute(notes)) throw Error('NOTES_FILE must be absolute');
  for (const key of ['publicRoot', 'runtimeRoot', 'contentRoot']) {
    if (fs.existsSync(install[key]) && inside(fs.realpathSync(notes), fs.realpathSync(install[key]))) throw Error(`NOTES_FILE must not be inside ${key}`);
  }
  const {createPresenterSyncServer} = await load('presenter-sync/server.mjs');
  return createPresenterSyncServer({
    stateFile: path.join(stateDir(install, 'presenter-sync'), 'state.json'),
    notesFile: notes,
    deckFile: path.join(runtime, 'presenter-sync/deck.html'),
    shellFile: path.join(runtime, 'presenter-sync/notes.html'),
    presenterInvite: env.PRESENTER_INVITE,
  });
}

export async function startService(name, site, install) {
  const server = await createService(name, site, install);
  const port = servicePort(site, install, name);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return server;
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const name = process.argv[2];
  const i = process.argv.indexOf('--config');
  const install = loadInstallConfig(i > 0 ? process.argv[i + 1] : undefined);
  const site = loadSiteConfig();
  startService(name, site, install).then(() => console.log(`course-site ${name} on 127.0.0.1:${servicePort(site, install, name)}`), error => { console.error(`course-site ${name} failed: ${error.message}`); process.exit(1); });
}
