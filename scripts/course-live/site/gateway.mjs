// 課程公開站入口：只聽 127.0.0.1；只放行 site-config.json 逐條列出的「方法＋路徑」，沒有前綴兜底、沒有目錄列表。
// Ops 的公開入口（Funnel 443 → 127.0.0.1:18200）把 /invest-class/、/industry-map/ 轉到這裡；本程式不綁 18200、不碰 Funnel。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inside, loadInstallConfig, loadSiteConfig, servicePort} from './config.mjs';
import {createVerifier, credentialsPath} from './credentials.mjs';
import {servedDir} from './release.mjs';

const TIMEOUT = 60_000;
const TYPES = {'.html': 'text/html; charset=utf-8', '.pdf': 'application/pdf', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8'};
const BASE_HEADERS = {'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer'};
const PASS_REQUEST = ['origin', 'content-type', 'x-presenter-room', 'x-presenter-key', 'x-presenter-invite'];
const PASS_RESPONSE = ['content-type', 'content-length', 'content-security-policy', 'access-control-allow-origin', 'vary', 'referrer-policy'];

export function decodedPath(raw) {
  if (!raw.includes('%') || /%(2f|5c|00|2e|25)/i.test(raw)) return null;
  try {
    const value = decodeURIComponent(raw);
    return /[\u0000-\u001f\u007f\\]/.test(value) || value.includes('..') ? null : value;
  } catch { return null; }
}

function send(res, status, text, headers = {}) {
  const body = Buffer.from(text);
  res.writeHead(status, {...BASE_HEADERS, 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8', 'content-length': body.length, ...headers});
  res.end(body);
}

function readFileUnder(root, rel) {
  const realRoot = fs.realpathSync(root);
  const full = path.join(realRoot, rel);
  const stat = fs.lstatSync(full);
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('not a file');
  if (!inside(fs.realpathSync(full), realRoot)) throw Error('escape');
  return fs.readFileSync(full);
}

// 正在服務的版本：有未完成的切換日誌時用切換前的版本（與 publish 回報的失敗一致）。
function publishedRoot(publicRoot) {
  const real = servedDir(publicRoot);
  if (!inside(real, fs.realpathSync(path.join(publicRoot, 'releases')))) throw Error('current escapes releases');
  return real;
}

function serveBytes(req, res, bytes, file, extra = {}) {
  const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, {...BASE_HEADERS, 'cache-control': 'no-cache', 'content-type': type, 'content-length': bytes.length, ...extra});
  res.end(req.method === 'HEAD' ? undefined : bytes);
}

function proxy(req, res, port, upstreamPath, body, forwardedProto, corsPublic = false) {
  const headers = {host: req.headers.host, 'x-forwarded-proto': forwardedProto, 'content-length': body.length};
  for (const name of PASS_REQUEST) if (req.headers[name] !== undefined) headers[name] = req.headers[name];
  // 公開唯讀狀態（一支筆盤面）：sandbox 教材頁內嵌時來源是 opaque（Origin: null），不把它送去原程式的同源檢查。
  if (corsPublic) delete headers.origin;
  // 遊戲用 Bearer；登入門的 Basic 帳密不往後送。
  if (/^Bearer /.test(String(req.headers.authorization ?? ''))) headers.authorization = req.headers.authorization;
  let response, timedOut = false;
  const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const upstream = http.request({hostname: '127.0.0.1', port, method: req.method, path: upstreamPath + query, headers, agent: false}, incoming => {
    response = incoming;
    const forwarded = {...BASE_HEADERS, 'cache-control': 'no-store'};
    for (const name of PASS_RESPONSE) if (incoming.headers[name] !== undefined) forwarded[name] = incoming.headers[name];
    if (corsPublic) { forwarded['access-control-allow-origin'] = '*'; delete forwarded.vary; }
    res.writeHead(incoming.statusCode, forwarded);
    incoming.on('error', () => res.destroy());
    incoming.pipe(res);
  });
  const timer = setTimeout(() => { timedOut = true; upstream.destroy(); }, TIMEOUT);
  upstream.on('error', () => {
    if (res.destroyed) return;
    if (res.headersSent) res.destroy();
    else send(res, timedOut ? 504 : 502, timedOut ? '課堂服務回應逾時' : '課堂服務暫時無法連線');
  });
  upstream.on('close', () => clearTimeout(timer));
  res.on('close', () => { upstream.destroy(); response?.destroy(); });
  upstream.end(body);
}

export function createGateway({site, install, verify = createVerifier(credentialsPath(install))}) {
  const gatewayPort = servicePort(site, install, 'gateway');
  const allowedHosts = new Set(install.allowedHosts ?? [site.publicHost, `127.0.0.1:${gatewayPort}`]);
  const ports = Object.fromEntries(Object.keys(site.services).map(name => [name, servicePort(site, install, name)]));
  const server = http.createServer({headersTimeout: TIMEOUT, requestTimeout: TIMEOUT}, (req, res) => {
    try {
      if (!allowedHosts.has(String(req.headers.host ?? '').toLowerCase())) return send(res, 421, '主機名稱不符');
      const rawPath = req.url.split('?', 1)[0];
      // 只比對路徑字串；不做 URL 正規化、不落到檔案系統。瀏覽器會把中文檔名百分比編碼，只做一次嚴格解碼。
      const route = site.routes.get(`${req.method} ${rawPath}`) ?? site.routes.get(`${req.method} ${decodedPath(rawPath)}`);
      if (!route) return send(res, 404, '找不到頁面');
      if (route.access === 'login' && !(route.realms ?? [route.realm]).some(realm => verify(realm, req.headers.authorization))) {
        return send(res, 401, '需要登入', {'www-authenticate': `Basic realm="jcv-${route.realm}", charset="UTF-8"`});
      }
      if (route.kind === 'redirect') return send(res, 302, '', {location: route.location});
      if (route.kind === 'static') {
        let bytes;
        try { bytes = readFileUnder(publishedRoot(install.publicRoot), route.file); } catch { return send(res, 503, '此頁尚未發布'); }
        return serveBytes(req, res, bytes, route.file, route.csp ? {'content-security-policy': route.csp, 'cache-control': 'no-store'} : {});
      }
      if (route.kind === 'map') {
        if (!install.mapRoot) return send(res, 503, '產業地圖尚未接上已核准的快照');
        let bytes;
        try { bytes = readFileUnder(install.mapRoot, route.file); } catch { return send(res, 503, '產業地圖快照缺檔'); }
        return serveBytes(req, res, bytes, route.file, {'cache-control': 'no-store'});
      }
      // proxy
      const limit = site.limits.maxProxyBodyBytes;
      if (Number(req.headers['content-length'] ?? 0) > limit) { res.setHeader('connection', 'close'); return send(res, 413, '資料過大'); }
      const chunks = [];
      let size = 0;
      req.on('error', () => res.destroy());
      req.on('data', chunk => {
        if (res.writableEnded) return;
        size += chunk.length;
        if (size > limit) { res.setHeader('connection', 'close'); send(res, 413, '資料過大'); } else chunks.push(chunk);
      });
      req.on('end', () => { if (!res.writableEnded) proxy(req, res, ports[route.service], encodeURI(route.upstreamPath), Buffer.concat(chunks, size), install.forwardedProto, route.corsPublic); });
    } catch {
      if (!res.headersSent) send(res, 500, '伺服器暫時無法處理');
      else res.destroy();
    }
  });
  server.setTimeout(TIMEOUT, socket => socket.destroy());
  server.on('connect', (_req, socket) => socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'));
  return server;
}

function arg(name) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; }

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const site = loadSiteConfig();
  const install = loadInstallConfig(arg('--config'));
  const port = servicePort(site, install, 'gateway');
  createGateway({site, install}).listen(port, '127.0.0.1', () => console.log(`course-site gateway on 127.0.0.1:${port}`));
}
