import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { GAME, PRESENTER } from './gateway.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const course = path.dirname(here);
const data = path.join(os.homedir(), '.local/share/jcv-offline-kit');
const config = path.join(os.homedir(), '.config/jcv-offline-kit');
const secretFile = path.join(config, 'secrets.env');
const lock = path.join(data, 'operation.lock');
const services = {
  game: path.join(course, 'stock-game-929/v2-mode/server.mjs'),
  presenter: path.join(course, 'presenter-sync/server.mjs'),
  gateway: path.join(here, 'gateway.mjs'),
};
const random = () => randomBytes(32).toString('base64url');
const secretNames = ['HOST_TOKEN', 'PRESENTER_INVITE', 'PRESENTER_ROOM', 'PRESENTER_KEY'];
const pidFile = name => path.join(data, name + '.pid.json');
const logFile = name => path.join(data, name + '.log');
let interrupted = false;
function checkInterrupted() {
  if (interrupted) throw Error('操作已中斷。');
}

function privateDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!fs.lstatSync(dir).isDirectory()) throw Error('私有目錄不可用：' + dir);
  fs.chmodSync(dir, 0o700);
}

function secrets(create = false) {
  privateDir(config);
  if (create && !fs.existsSync(secretFile)) {
    const text = secretNames.map(name => name + '=' + random()).join('\n') + '\n';
    fs.writeFileSync(secretFile, text, { mode: 0o600, flag: 'wx' });
  }
  const stat = fs.lstatSync(secretFile);
  if (!stat.isFile() || (stat.mode & 0o777) !== 0o600) throw Error('本機秘密檔須是一般檔案，且權限為 600。');
  const entries = fs.readFileSync(secretFile, 'utf8').trimEnd().split('\n').map(line => line.split('='));
  const result = Object.fromEntries(entries);
  if (entries.length !== secretNames.length || entries.some(entry => entry.length !== 2) ||
      !secretNames.every(name => /^[A-Za-z0-9_-]{43}$/.test(result[name] ?? ''))) {
    throw Error('本機秘密檔格式不符。');
  }
  return result;
}

function processStamp(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return '';
  const result = spawnSync('/bin/ps', ['-ww', '-p', String(pid), '-o', 'lstart=', '-o', 'command='],
    { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', LC_ALL: 'en_US.UTF-8' } });
  return result.status === 0 ? result.stdout.trim() : '';
}

function managed(name) {
  const file = pidFile(name);
  if (!fs.existsSync(file)) return null;
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  const stamp = processStamp(record.pid);
  if (!stamp) return null;
  // Compare against the recorded launch, even if this command uses another Node.
  if (record.stamp !== stamp || !record.executable || !record.script ||
      !stamp.endsWith(' ' + record.executable + ' ' + record.script)) {
    throw Error(name + ' 的程序身分不符，未送出停止訊號並保留 PID 記錄：' + file);
  }
  return record.pid;
}

async function stopService(name) {
  const pid = managed(name);
  if (pid !== null) {
    try { process.kill(pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    // macOS can briefly report an exiting process with a different command.
    for (let attempt = 0; attempt < 30; attempt++) {
      if (!processStamp(pid)) break;
      await delay(100);
    }
    if (managed(name) !== null) throw Error(name + ' 未停止，保留 PID 記錄。');
  }
  fs.rmSync(pidFile(name), { force: true });
}

function macAddress() {
  const get = args => {
    try {
      return execFileSync('/usr/sbin/ipconfig', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch { return ''; }
  };
  const addresses = os.networkInterfaces();
  const primary = get(['getifaddr', 'en0']);
  if (net.isIPv4(primary) && !primary.startsWith('169.254.')) return primary;
  for (const name of Object.keys(addresses).filter(name => /^en\d+$/.test(name))) {
    const candidate = get(['getifaddr', name]);
    if (net.isIPv4(candidate) && !candidate.startsWith('169.254.')) return candidate;
  }
  throw Error('找不到可用的區網 IPv4 位址，請先連教室 Wi-Fi。');
}

function buildPresenter() {
  // Builders write beside themselves. Stage only their inputs in the private data directory.
  const stage = fs.mkdtempSync(path.join(data, 'presenter-build-'));
  try {
    const files = ['奎叔完整備課-2026-09-15.html', '分享教材/classroom-929-route.html',
      'presenter-sync/build-deck.mjs', 'presenter-sync/build-notes.mjs', 'presenter-sync/deck-client.js'];
    for (const name of files) {
      const out = path.join(stage, name);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.copyFileSync(path.join(course, name), out);
    }
    fs.symlinkSync(path.resolve(course, '../..', 'node_modules'), path.join(stage, 'node_modules'), 'dir');
    const log = fs.openSync(logFile('presenter-build'), 'w', 0o600);
    try {
      for (const script of ['build-deck.mjs', 'build-notes.mjs']) {
        const result = spawnSync(process.execPath, [path.join(stage, 'presenter-sync', script)],
          { stdio: ['ignore', log, log] });
        if (result.status !== 0) throw Error('簡報或講稿建立失敗；確認已執行 npm ci --ignore-scripts，並查看 ' + logFile('presenter-build'));
      }
    } finally { fs.closeSync(log); }
    for (const name of ['deck.html', 'notes-private.json']) {
      fs.renameSync(path.join(stage, 'presenter-sync', name), path.join(data, name));
    }
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}

async function launch(name, env, check) {
  checkInterrupted();
  const log = fs.openSync(logFile(name), 'w', 0o600);
  let child;
  let recorded = false;
  try {
    child = spawn(process.execPath, [services[name]], {
      env: { PATH: '/usr/bin:/bin', HOME: os.homedir(), ...env },
      detached: true, stdio: ['ignore', log, log],
    });
  } finally { fs.closeSync(log); }
  try {
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    let stamp;
    // macOS can report the inherited command briefly just after spawn.
    for (let attempt = 0; attempt < 20; attempt++) {
      stamp = processStamp(child.pid);
      if (stamp.endsWith(' ' + process.execPath + ' ' + services[name])) break;
      await delay(50);
    }
    if (!stamp.endsWith(' ' + process.execPath + ' ' + services[name])) throw Error('無法辨識程序');
    fs.writeFileSync(pidFile(name), JSON.stringify({
      pid: child.pid, stamp, executable: process.execPath, script: services[name],
    }), { mode: 0o600 });
    recorded = true;
    child.unref();
    for (let attempt = 0; attempt < 30 && child.exitCode === null && child.signalCode === null; attempt++) {
      checkInterrupted();
      try {
        const response = await fetch(check, { signal: AbortSignal.timeout(500) });
        await response.body?.cancel();
        if (response.ok && managed(name) === child.pid) return;
      } catch { /* Wait for listen. */ }
      await delay(200);
    }
    throw Error('未就緒');
  } catch (error) {
    // If the PID has not been recorded yet, only this ChildProcess owns it.
    if (!recorded) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      if (child.kill('SIGTERM')) await Promise.race([exited, delay(3000, undefined, { ref: false })]);
    }
    throw Error(name + ' 啟動失敗（' + error.message + '）；請查看 ' + logFile(name));
  }
}

async function stopAll() {
  const errors = [];
  for (const name of ['gateway', 'presenter', 'game']) {
    try { await stopService(name); } catch (error) { errors.push(error.message); }
  }
  if (errors.length) throw Error(errors.join('\n'));
}

async function requireFree(port) {
  // Check bind before starting anything; never treat an unrelated listener as ready.
  const check = net.createServer();
  await new Promise((resolve, reject) => {
    check.once('error', () => reject(Error('連接埠 ' + port + ' 無法使用；請先執行 ./stop.sh 或關掉占用的程式。')));
    check.listen(port, '0.0.0.0', () => check.close(resolve));
  });
}

async function start() {
  const port = Number(process.env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535 || [8797, 8798].includes(port)) {
    throw Error('PORT 須為 1–65535 的整數，且不能用 8797 或 8798。');
  }
  if (Object.keys(services).some(name => managed(name) !== null)) throw Error('離線套件已在執行；重新啟動前請先執行 ./stop.sh。');
  const ip = macAddress();
  const local = 'http://127.0.0.1:' + port;
  const lan = 'http://' + ip + ':' + port;
  for (const p of [8797, 8798, port]) await requireFree(p);
  checkInterrupted();
  const keys = secrets(true);
  buildPresenter();
  checkInterrupted();
  const v2 = path.dirname(services.game);
  try {
    await launch('game', {
      PORT: '8797', STATE_FILE: path.join(data, 'game-state.json'), HOST_TOKEN: keys.HOST_TOKEN,
      SCENARIO_V2_FILE: path.join(v2, 'scenario-v2.json'), OHLC_V2_FILE: path.join(v2, 'ohlc-2615-v2.json'),
    }, 'http://127.0.0.1:8797' + GAME + '/api/state');
    await launch('presenter', {
      STATE_FILE: path.join(data, 'presenter-state.json'), PRESENTER_INVITE: keys.PRESENTER_INVITE,
      NOTES_FILE: path.join(data, 'notes-private.json'), DECK_FILE: path.join(data, 'deck.html'),
      SHELL_FILE: path.join(course, 'presenter-sync/notes.html'),
    }, 'http://127.0.0.1:8798' + PRESENTER + '/deck.html');
    await launch('gateway', { PORT: String(port) }, local + '/offline-check');

    // The v2 endpoint uses qr-encode.cjs and builds the exact student URL from Host.
    const response = await fetch(lan + GAME + '/join-qr.svg', { signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw Error('無法產生學員 QR Code。');
    const qr = path.join(data, 'join-qr.svg');
    fs.writeFileSync(qr, await response.text(), { mode: 0o600 });
    checkInterrupted();
    console.log('離線套件已就緒（遊戲、講者同步、入口）。');
    console.log('學員網址：' + lan + GAME + '/player.html');
    console.log('手機連線測試：' + lan + '/offline-check');
    console.log('遊戲投影頁：' + lan + GAME + '/projection.html');
    console.log('學員 QR 圖（請自行開啟投影）：' + qr);
    if (process.stdout.isTTY) {
      const pair = 'room=' + keys.PRESENTER_ROOM + '&key=' + keys.PRESENTER_KEY;
      console.log('以下三條含秘密，只在本機使用。不要投影終端機或轉傳：');
      console.log('主持人：' + local + GAME + '/host.html#token=' + keys.HOST_TOKEN);
      console.log('講者簡報：' + local + PRESENTER + '/deck.html#' + pair + '&invite=' + keys.PRESENTER_INVITE);
      console.log('講稿（平板／手機可用）：' + lan + PRESENTER + '/notes.html#' + pair);
    } else {
      console.log('非互動終端，已隱藏含秘密的主持與講者連結。');
    }
    // Never open GUI windows here; the presenter opens the QR file listed above.
    checkInterrupted();
  } catch (error) {
    await stopAll();
    throw error;
  }
}

async function reset() {
  if (managed('game') === null) throw Error('請先執行 ./start.sh，再重設遊戲。');
  const api = 'http://127.0.0.1:8797' + GAME + '/api';
  const authorization = 'Bearer ' + secrets().HOST_TOKEN;
  const current = await fetch(api + '/host', { headers: { authorization }, signal: AbortSignal.timeout(3000) });
  if (!current.ok) throw Error('無法讀取主持狀態，HTTP ' + current.status);
  const { state } = await current.json();
  const result = await fetch(api + '/host/action', {
    method: 'POST', signal: AbortSignal.timeout(3000),
    headers: { 'content-type': 'application/json', authorization },
    body: JSON.stringify({ action: 'reset', confirm: '重新開局', round: state.round, phase: state.phase }),
  });
  await result.body?.cancel();
  if (result.status === 409) throw Error('遊戲狀態已變動，請暫停操作後重試。');
  if (!result.ok) throw Error('遊戲未重設，HTTP ' + result.status);
  console.log('離線遊戲已回到待加入畫面，請學員重新加入。');
}

try {
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { interrupted = true; });
  process.umask(0o077);
  privateDir(data);
  const ownerFile = path.join(lock, 'owner.json');
  try { fs.mkdirSync(lock); } catch (error) {
    if (error.code === 'EEXIST') {
      let owner;
      try { owner = JSON.parse(fs.readFileSync(ownerFile, 'utf8')); } catch { /* Owner may still be starting. */ }
      if (owner && processStamp(owner.pid) !== owner.stamp) {
        throw Error('上次操作未清理。確認無其他操作後，移除 ' + lock + ' 再執行 ./stop.sh。');
      }
      throw Error('另一個操作可能正在進行：' + lock);
    }
    throw error;
  }
  try {
    fs.writeFileSync(ownerFile, JSON.stringify({ pid: process.pid, stamp: processStamp(process.pid) }));
    switch (process.argv[2]) {
      case 'start': await start(); break;
      case 'stop': await stopAll(); console.log('離線套件已停止。'); break;
      case 'reset': await reset(); break;
      default: throw Error('未知操作');
    }
  } finally {
    fs.rmSync(ownerFile, { force: true });
    fs.rmdirSync(lock);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
