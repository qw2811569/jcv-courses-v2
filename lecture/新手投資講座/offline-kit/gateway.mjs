import http from 'node:http';
import { fileURLToPath } from 'node:url';

export const GAME = '/invest-class/game-929/real-v2';
export const PRESENTER = '/invest-class/presenter-sync';
const VERSION = '1.0.0';
const MAX_BODY = 16 * 1024;
// No timeout overrides in game-929-v2-location.conf: use nginx's 60s defaults.
const TIMEOUT = 60_000;
const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const routes = new Map();
function allow(service, base, methods, paths) {
  for (const method of methods) {
    for (const path of paths) routes.set(method + ' ' + base + path, service);
  }
}
allow('game', GAME, ['GET', 'HEAD'], ['/', '/player.html', '/host.html', '/projection.html', '/game.js', '/game.css', '/join-qr.svg']);
allow('game', GAME, ['GET'], ['/api/state', '/api/me', '/api/host']);
allow('game', GAME, ['POST'], ['/api/join', '/api/main/choice', '/api/order', '/api/guess', '/api/host/action']);
allow('presenter', PRESENTER, ['GET'], ['/', '/deck.html', '/notes.html', '/api/state', '/api/notes']);
allow('presenter', PRESENTER, ['PUT'], ['/api/state']);

const safeHeaders = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};
const unavailable = '暫時連不到課堂服務。請講者檢查筆電上的離線套件。';
function send(res, status, text, type = 'text/plain') {
  res.writeHead(status, { ...safeHeaders, 'content-type': type + '; charset=utf-8' });
  res.end(text);
}
function page(res, title, body) {
  res.setHeader('content-security-policy', "default-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  send(res, 200, '<!doctype html><html lang="zh-Hant"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + title + '</title><h1>' + title + '</h1>' + body, 'text/html');
}

function proxy(req, res, port, body) {
  // Only pass headers the two services use. Never trust client forwarding headers.
  const headers = { host: req.headers.host, 'x-forwarded-proto': 'http',
    'x-real-ip': req.socket.remoteAddress, 'content-length': body.length };
  for (const name of ['origin', 'authorization', 'content-type', 'x-presenter-room', 'x-presenter-key', 'x-presenter-invite']) {
    if (req.headers[name] !== undefined) headers[name] = req.headers[name];
  }

  let response;
  const upstream = http.request({
    hostname: '127.0.0.1', port, method: req.method, path: req.url, headers,
    agent: false,
  }, incoming => {
    response = incoming;
    const forwarded = { ...safeHeaders };
    for (const name of ['content-type', 'content-length', 'content-security-policy']) {
      if (incoming.headers[name] !== undefined) forwarded[name] = incoming.headers[name];
    }
    res.writeHead(incoming.statusCode, forwarded);
    incoming.on('error', () => res.destroy());
    incoming.pipe(res);
  });
  let timedOut = false;
  upstream.setTimeout(TIMEOUT, () => {
    timedOut = true;
    upstream.destroy();
  });
  // Cover the connection phase too, before the socket's idle timeout starts.
  const connectTimer = setTimeout(() => {
    timedOut = true;
    upstream.destroy();
  }, TIMEOUT);
  upstream.on('socket', socket => {
    if (socket.connecting) socket.once('connect', () => clearTimeout(connectTimer));
    else clearTimeout(connectTimer);
  });
  upstream.on('error', () => {
    if (res.destroyed) return;
    if (res.headersSent) res.destroy();
    else send(res, timedOut ? 504 : 502, timedOut ? '課堂服務回應逾時，請講者檢查筆電。' : unavailable);
  });
  upstream.on('close', () => clearTimeout(connectTimer));
  res.on('close', () => {
    upstream.destroy();
    response?.destroy();
  });
  upstream.end(body);
}

export function createGateway({ gamePort = 8797, presenterPort = 8798 } = {}) {
  const ports = { game: gamePort, presenter: presenterPort };
  const server = http.createServer({ headersTimeout: TIMEOUT, requestTimeout: 0 }, (req, res) => {
    if (!req.headers.host) return send(res, 400, '缺少 Host');
    const [path] = req.url.split('?', 1);
    // Match the raw path BEFORE any URL normalization. No filesystem fallback.
    if (req.method === 'GET' && path === '/offline-check') {
      return page(res, '手機連到筆電成功', '<p>連線成功</p><p>筆電時間：' +
        new Date().toLocaleString('zh-TW', { timeZoneName: 'short' }) + '</p><p>Gateway 版本：' + VERSION + '</p>');
    }
    if (req.method === 'GET' && path === '/') {
      return page(res, '課堂遊戲', '<a href="' + GAME + '/player.html">進入遊戲</a>');
    }
    const service = routes.get(req.method + ' ' + path);
    if (!service) return send(res, 404, '找不到頁面');
    // Deck styles, scripts and images are embedded; no other resource route is needed.
    // Only trust the socket peer, never Host or forwarding headers.
    if (path === PRESENTER + '/deck.html' && !localAddresses.has(req.socket.remoteAddress)) {
      return send(res, 404, '找不到頁面');
    }
    if (Number(req.headers['content-length']) > MAX_BODY) {
      res.setHeader('connection', 'close');
      return send(res, 413, '資料過大');
    }
    let size = 0;
    const chunks = [];
    req.setTimeout(TIMEOUT, () => req.destroy());
    req.on('error', () => res.destroy());
    req.on('data', chunk => {
      if (res.writableEnded) return;
      size += chunk.length;
      if (size > MAX_BODY) {
        res.setHeader('connection', 'close');
        send(res, 413, '資料過大');
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      if (!res.writableEnded) proxy(req, res, ports[service], Buffer.concat(chunks, size));
    });
  });
  server.setTimeout(TIMEOUT, socket => socket.destroy());
  server.on('connect', (_req, socket) => {
    socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT 必須是 1–65535 的整數');
  createGateway().listen(port, '0.0.0.0', () => console.log('Offline gateway ready on port ' + port));
}
