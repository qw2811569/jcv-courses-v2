import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createGateway, GAME, PRESENTER } from './gateway.mjs';
import { createV2Server } from '../stock-game-929/v2-mode/server.mjs';
import { createPresenterSyncServer } from '../presenter-sync/server.mjs';

async function listen(t, server, hostname = '127.0.0.1') {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, hostname, resolve);
  });
  t.after(() => {
    const stopped = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    return stopped;
  });
  return server.address().port;
}
const origin = port => 'http://127.0.0.1:' + port;

function request(port, path, { hostname = '127.0.0.1', method = 'GET', headers = {}, chunks = [] } = {}) {
  // Unlike fetch(), http.request preserves the raw request target.
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname, port, path, method, headers, agent: false }, res => {
      const data = [];
      res.on('data', chunk => data.push(chunk));
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(data).toString() }));
    });
    req.on('error', reject);
    for (const chunk of chunks) req.write(chunk);
    req.end();
  });
}
const fake = service => http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  res.end(JSON.stringify({ service, url: req.url, method: req.method, host: req.headers.host,
    proto: req.headers['x-forwarded-proto'], body: Buffer.concat(chunks).toString() }));
});

test('入口、連線頁、兩個服務的原始路徑、Host 和 body', async t => {
  const gamePort = await listen(t, fake('game'));
  const presenterPort = await listen(t, fake('presenter'));
  const port = await listen(t, createGateway({ gamePort, presenterPort }));
  const home = await request(port, '/');
  assert.equal(home.status, 200);
  assert.match(home.body, /進入遊戲/);
  assert.equal((home.body.match(/<a /g) ?? []).length, 1);
  const check = await request(port, '/offline-check');
  assert.equal(check.status, 200);
  assert.match(check.body, /連線成功.*筆電時間.*Gateway 版本/);
  for (const [service, url, method, chunks] of [
    ['game', GAME + '/api/state?x=1', 'GET', []],
    ['presenter', PRESENTER + '/api/state', 'PUT', ['{"slide":', '2}']],
  ]) {
    const res = await request(port, url, { method, chunks, headers: {
      host: 'classroom.test:8080', 'x-forwarded-proto': 'https',
    } });
    assert.equal(res.status, 200);
    assert.deepEqual(JSON.parse(res.body), { service, url, method, body: chunks.join(''),
      host: 'classroom.test:8080', proto: 'http' });
  }
});

test('未列路徑與非原樣路徑回 404，不碰上游', async t => {
  let upstreamCalls = 0;
  const upstream = await listen(t, http.createServer((_req, res) => { upstreamCalls++; res.end(); }));
  const port = await listen(t, createGateway({ gamePort: upstream, presenterPort: upstream }));
  for (const url of [
    '/invest-class/materials/' + encodeURIComponent('奎叔完整備課-x.html'),
    '/notes-private.json', '/archive/', '/frozen-inputs/', '/README.md',
    GAME + '/README.md', GAME + '/../real-v2/player.html', GAME + '/%2e%2e/real-v2/player.html',
    GAME + '/%70layer.html', PRESENTER + '/notes-private.json',
    PRESENTER + '/' + encodeURIComponent('課堂主稿.json'),
    PRESENTER + '/' + encodeURIComponent('完整備課網站驗收') + '/',
  ]) {
    assert.equal((await request(port, url)).status, 404, url);
  }
  assert.equal(upstreamCalls, 0);
});

test('16 KiB 上限適用 Content-Length 與分段上傳', async t => {
  const gamePort = await listen(t, fake('game'));
  const port = await listen(t, createGateway({ gamePort }));
  const route = GAME + '/api/join';
  const max = 16 * 1024;
  assert.equal((await request(port, route, { method: 'POST', chunks: ['a'.repeat(max)] })).status, 200);
  for (const headers of [{}, { 'content-length': max + 1 }]) {
    assert.equal((await request(port, route, {
      method: 'POST', headers, chunks: ['a'.repeat(max), 'b'],
    })).status, 413);
  }
});

test('講者簡報限本機；區網仍轉發講稿外殼與 API', async t => {
  const lan = Object.values(networkInterfaces()).flat().find(ip => ip?.family === 'IPv4' && !ip.internal)?.address;
  if (!lan) return t.skip('此測試需要非 loopback IPv4 網路介面');
  const seen = [];
  const presenterPort = await listen(t, http.createServer((req, res) => {
    seen.push(req.url);
    res.end('presenter fixture');
  }));
  const port = await listen(t, createGateway({ presenterPort }), '0.0.0.0');
  const deck = PRESENTER + '/deck.html';
  assert.equal((await request(port, deck)).status, 200);
  assert.equal((await request(port, deck, { hostname: lan })).status, 404);
  assert.deepEqual(seen, [deck]);
  for (const suffix of ['/notes.html', '/api/state', '/api/notes']) {
    const route = PRESENTER + suffix;
    assert.equal((await request(port, route, { hostname: lan })).status, 200);
    assert.equal(seen.at(-1), route);
  }
});

test('上游斷線回 502 與中文說明', async t => {
  const upstream = fake('game');
  const gamePort = await listen(t, upstream);
  await new Promise(resolve => upstream.close(resolve));
  const port = await listen(t, createGateway({ gamePort }));
  const result = await request(port, GAME + '/player.html');
  assert.equal(result.status, 502);
  assert.match(result.body, /暫時連不到課堂服務/);
});

test('真實 v2 與 presenter-sync：本機同源通過、跨來源拒絕、私人講稿需憑證', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'jcv-offline-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const v2 = name => fileURLToPath(new URL('../stock-game-929/v2-mode/' + name, import.meta.url));
  const token = () => randomBytes(32).toString('base64url');
  const gamePort = await listen(t, createV2Server({
    scenarioFile: v2('scenario-v2.json'), ohlcFile: v2('ohlc-2615-v2.json'),
    stateFile: join(temp, 'game.json'), hostToken: token(),
  }));
  const notesFile = join(temp, 'notes-private.json');
  const deckFile = join(temp, 'deck.html');
  const shellFile = join(temp, 'notes.html');
  await writeFile(notesFile, '{"example":"fixture"}');
  await writeFile(deckFile, '<h1>Test deck</h1>');
  await writeFile(shellFile, '<h1>Test notes shell</h1>');
  const presenterInvite = token();
  const presenterPort = await listen(t, createPresenterSyncServer({
    stateFile: join(temp, 'presenter.json'), notesFile, deckFile, shellFile, presenterInvite,
  }));
  const port = await listen(t, createGateway({ gamePort, presenterPort }));
  const same = { origin: origin(port) };
  const state = await request(port, GAME + '/api/state', { headers: same });
  assert.equal(state.status, 200);
  assert.equal(JSON.parse(state.body).roundCount, 10);
  const deck = await request(port, PRESENTER + '/deck.html', { headers: same });
  assert.equal(deck.status, 200);
  assert.match(deck.body, /Test deck/);
  for (const route of [GAME + '/api/state', PRESENTER + '/deck.html']) {
    assert.equal((await request(port, route, { headers: { origin: 'http://elsewhere.test' } })).status, 403);
  }
  const api = PRESENTER + '/api';
  assert.equal((await request(port, api + '/notes', { headers: same })).status, 403);
  const roomHeaders = { ...same, 'x-presenter-room': token(), 'x-presenter-key': token() };
  assert.equal((await request(port, api + '/state', {
    method: 'PUT', chunks: ['{"slide":2}'], headers: {
      ...roomHeaders, 'content-type': 'application/json', 'x-presenter-invite': presenterInvite,
    },
  })).status, 200);
  const notes = await request(port, api + '/notes', { headers: roomHeaders });
  assert.equal(notes.status, 200);
  assert.deepEqual(JSON.parse(notes.body), { example: 'fixture' });
});

test('offline kit scripts never launch GUI viewers', async () => {
  const { readFile } = await import('node:fs/promises');
  const dir = fileURLToPath(new URL('.', import.meta.url));
  for (const name of ['kit.mjs', 'gateway.mjs', 'start.sh', 'stop.sh', 'reset-game.sh']) {
    const text = await readFile(join(dir, name), 'utf8');
    const hit = text.match(/\/bin\/open\b|['"`]open['"`]|^\s*(?:exec\s+)?open\s|qlmanage|osascript|xdg-open/m);
    assert.equal(hit, null, name + ' launches a GUI viewer: ' + hit?.[0]);
  }
});
