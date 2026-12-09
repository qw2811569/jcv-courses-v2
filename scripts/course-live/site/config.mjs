// 受信站台設定：site-config.json（repo 審查）＋ site-install.json（HA 安裝時寫，內容根以外）。
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const SITE_DIR = path.dirname(fileURLToPath(import.meta.url));
export const CODE_ROOT = path.resolve(SITE_DIR, '../../..');
export const COURSE_DIR = 'lecture/新手投資講座';
export const DEFAULT_OPS_LOCK_PATH = '/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock';

const fail = message => { throw Error(message); };
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function loadSiteConfig(file = path.join(SITE_DIR, 'site-config.json')) {
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (config.version !== 1) fail('site-config version must be 1');
  const origin = new URL(config.publicOrigin);
  if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash || origin.username) fail('publicOrigin must be a bare https origin');
  config.publicHost = origin.host;
  config.publicOrigin = origin.origin;
  const routes = new Map();
  const add = (method, route, value) => {
    if (!route.startsWith('/') || route.includes('..') || route.includes('//') || /[?#\\\s]/.test(route)) fail(`bad route ${route}`);
    const key = `${method} ${route}`;
    if (routes.has(key)) fail(`duplicate route ${key}`);
    routes.set(key, value);
  };
  const access = item => {
    if (item.access === 'public') return {access: 'public'};
    if (item.access === 'login' && Object.hasOwn(config.realms, item.realm)) return {access: 'login', realm: item.realm};
    fail(`bad access for ${item.path ?? item.base}`);
  };
  for (const [target, entries] of Object.entries(config.publish)) {
    if (!ID.test(target)) fail(`bad publish target ${target}`);
    for (const entry of entries) {
      if (!entry.path.startsWith('/invest-class/') || !/^[\x21-\x7e]+$/.test(entry.path)) fail(`publish path must be ASCII under /invest-class/: ${entry.path}`);
      const kinds = ['source', 'build', 'trusted'].filter(key => key in entry);
      if (kinds.length !== 1) fail(`publish entry needs exactly one of source/build/trusted: ${entry.path}`);
      const safeRel = rel => {
        const norm = path.posix.normalize(rel);
        if (typeof rel !== 'string' || norm !== rel || norm.startsWith('../') || path.posix.isAbsolute(norm) || norm.split('/').some(part => part.startsWith('.'))) fail(`bad source ${rel}`);
      };
      if (entry.source) safeRel(entry.source);
      if (entry.trusted) safeRel(entry.trusted);
      if (entry.build && (!ID.test(entry.build.target) || !/^[A-Za-z0-9._-]+$/.test(entry.build.file))) fail(`bad build ref ${entry.path}`);
      // 內容根（可由連接器改寫）來的 HTML 一律 sandbox：沒有 allow-same-origin，讀不到講者頁的 sessionStorage。
      const fromContent = !entry.trusted;
      const csp = fromContent && entry.path.endsWith('.html') ? config.contentSandboxCsp : (entry.csp ?? null);
      if (fromContent && entry.csp) fail(`content-derived page cannot set its own csp: ${entry.path}`);
      const value = {kind: 'static', target, file: entry.path.slice(1), csp, ...access(entry)};
      for (const route of [entry.path, ...(entry.legacyPaths ?? [])]) {
        if (route !== entry.path && !route.startsWith('/invest-class/')) fail(`bad legacy path ${route}`);
        for (const method of ['GET', 'HEAD']) add(method, route, value);
      }
    }
  }
  for (const redirect of config.redirects) add('GET', redirect.path, {kind: 'redirect', location: redirect.location, access: 'public'});
  for (const group of config.proxy) {
    if (!Object.hasOwn(config.services, group.service)) fail(`unknown service ${group.service}`);
    for (const method of group.methods) {
      if (!['GET', 'HEAD', 'POST', 'PUT'].includes(method)) fail(`bad method ${method}`);
      const upstreamBase = group.upstreamBase ?? group.base;
      for (const suffix of group.paths) add(method, group.base + suffix, {kind: 'proxy', service: group.service, upstreamPath: upstreamBase + suffix, corsPublic: group.corsPublic === true && method === 'GET' && group.access === 'public', ...access(group)});
    }
  }
  if (!Object.hasOwn(config.realms, config.map.realm)) fail('map realm missing');
  // 地圖可接受多個 realm 的帳密（同一份 credentials.json）；挑戰用 map.realm，讓已登入講者頁的瀏覽器直接帶上。
  const mapRealms = config.map.acceptRealms ?? [config.map.realm];
  if (!Array.isArray(mapRealms) || !mapRealms.length || !mapRealms.includes(config.map.realm) || mapRealms.some(r => !Object.hasOwn(config.realms, r))) fail('map acceptRealms invalid');
  for (const [route, file] of Object.entries(config.map.files)) {
    if (!route.startsWith('/industry-map/')) fail(`bad map route ${route}`);
    for (const method of ['GET', 'HEAD']) add(method, route, {kind: 'map', file, access: 'login', realm: config.map.realm, realms: [...mapRealms]});
  }
  // 公開入口只有 /invest-class/ 與 /industry-map/（Ops 18200 依此分流）；根層其他路徑一律不收。
  for (const key of routes.keys()) {
    const route = key.slice(key.indexOf(' ') + 1);
    if (!(route === '/invest-class' || route.startsWith('/invest-class/') || route === '/industry-map' || route.startsWith('/industry-map/'))) fail(`route outside public prefixes: ${route}`);
  }
  // 外層（Ops 18200）逐方法公開清單：每條都必須在內層存在；QR 與 publish 回報的公開路徑都只能落在外層 public。
  const outer = JSON.parse(fs.readFileSync(path.join(path.dirname(file), 'outer-routes.json'), 'utf8'));
  config.outerPublic = new Set();
  config.outerKeys = new Set();
  for (const entry of outer.routes) {
    for (const suffix of entry.paths) {
      const route = (entry.base ?? '') + suffix;
      for (const method of entry.methods) {
        if (!routes.has(`${method} ${route}`)) fail(`outer route not in inner table: ${method} ${route}`);
        if (/host\.html$|\/api\/pen-game\/(control|action)$|pen-game-control/.test(route) && entry.access !== 'closed') fail(`host/control route must not be on the public entry: ${route}`);
        config.outerKeys.add(`${method} ${route}`);
        if (entry.access === 'public') config.outerPublic.add(`${method} ${route}`);
      }
    }
  }
  // A student QR may only point at a page anonymous visitors can GET through both layers.
  for (const [target, route] of Object.entries(config.qr)) {
    if (!ID.test(target)) fail(`bad qr target ${target}`);
    const value = routes.get(`GET ${route}`);
    if (!value || value.access !== 'public' || !config.outerPublic.has(`GET ${route}`) || !/\.html$/.test(route) || /\/host\.html$/.test(route)) fail(`qr target ${target} is not a public student page`);
  }
  config.routes = routes;
  config.legacyPathMap = new Map(Object.values(config.publish).flat().flatMap(entry => (entry.legacyPaths ?? []).map(old => [old, entry.path])));
  if (!/^sandbox( [a-z-]+)*$/.test(config.contentSandboxCsp ?? '') || /allow-same-origin|allow-top-navigation/.test(config.contentSandboxCsp)) fail('contentSandboxCsp must be a sandbox without allow-same-origin');
  config.publicPagePaths = new Set([...routes].filter(([key, value]) => key.startsWith('GET ') && value.access === 'public').map(([key]) => key.slice(4)));
  return config;
}

const ABS = value => typeof value === 'string' && path.isAbsolute(value) && path.normalize(value) === value && (value === '/' || !value.endsWith('/'));

export function inside(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function loadInstallConfig(file) {
  if (!file || !path.isAbsolute(file)) fail('install config path must be absolute');
  const install = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (install.version !== 1) fail('install config version must be 1');
  for (const key of ['contentRoot', 'publicRoot', 'runtimeRoot', 'stateRoot', 'secretsDir', 'node']) {
    if (!ABS(install[key])) fail(`install.${key} must be an absolute normalized path`);
  }
  if (install.mapRoot != null && !ABS(install.mapRoot)) fail('install.mapRoot must be absolute or null');
  if (install.opsLockPath != null) {
    if (!ABS(install.opsLockPath) || install.opsLockPath === '/') fail('install.opsLockPath must be an absolute normalized path');
    if (inside(install.opsLockPath, install.contentRoot)) fail('install.opsLockPath must not be inside contentRoot');
    if (fs.existsSync(install.contentRoot)) {
      const realRoot = fs.realpathSync(install.contentRoot);
      if (fs.existsSync(install.opsLockPath) && inside(fs.realpathSync(install.opsLockPath), realRoot)) fail('install.opsLockPath must not be inside contentRoot');
      const lockParent = path.dirname(install.opsLockPath);
      if (fs.existsSync(lockParent) && inside(path.join(fs.realpathSync(lockParent), path.basename(install.opsLockPath)), realRoot)) fail('install.opsLockPath must not be inside contentRoot');
    }
  } else {
    install.opsLockPath = DEFAULT_OPS_LOCK_PATH;
  }
  install.configFile = path.resolve(file);
  install.python ??= '/usr/bin/python3'; // 驗 Ops 交接用；固定在受信安裝設定，不由請求或命令列指定
  if (!ABS(install.python)) fail('install.python must be absolute');
  const roots = ['contentRoot', 'publicRoot', 'runtimeRoot', 'stateRoot', 'secretsDir'];
  for (const a of roots) for (const b of roots) {
    if (a !== b && inside(install[a], install[b])) fail(`${a} must not be inside ${b}`);
  }
  for (const key of ['publicRoot', 'runtimeRoot', 'stateRoot', 'secretsDir']) {
    if (inside(CODE_ROOT, install[key])) fail(`code root must not be inside ${key}`);
  }
  if (inside(install.contentRoot, CODE_ROOT) || inside(CODE_ROOT, install.contentRoot)) fail('code root and content root must be separate');
  install.forwardedProto ??= 'https';
  if (!['https', 'http'].includes(install.forwardedProto)) fail('forwardedProto must be https or http');
  install.ports ??= {};
  install.allowedHosts ??= null;
  if (install.contactEmail != null) {
    if (
      typeof install.contactEmail !== 'string' ||
      install.contactEmail.length > 254 ||
      !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(install.contactEmail)
    ) {
      fail('install.contactEmail must be a valid ASCII email address');
    }
  } else {
    install.contactEmail = null;
  }
  return install;
}

export function servicePort(site, install, name) {
  const port = install.ports?.[name] ?? (name === 'gateway' ? site.gateway.port : site.services[name]?.port);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) fail(`bad port for ${name}`);
  // 持倉看板 18080／18081／3000、Q002 8088／8443、Ops 入口 18200：絕不當課程上游或入口。
  if (site.forbiddenPorts.includes(port)) fail(`port ${port} is reserved for another service`);
  return port;
}
