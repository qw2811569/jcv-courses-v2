// 測試共用：隔離根（系統暫存區）、合成秘密、從 repo 複製公開教材當合成內容根。不碰正式路徑。
import {spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {CODE_ROOT, loadInstallConfig, loadSiteConfig} from '../config.mjs';

import {setHandoverVerifierForTests} from '../publish.mjs';

export const site = loadSiteConfig();
// 只供測試切版邏輯：在本測試程序內打開 publish。正式程式與子程序（adapter／site-tool CLI）不受影響，仍一律拒絕。
export const allowPublishInThisProcess = (on = true) => setHandoverVerifierForTests(on ? () => true : null);
export const PUBLIC_HOST = site.publicHost;
export const PYTHON = spawnSync('/bin/sh', ['-c', 'command -v python3'], {encoding: 'utf8'}).stdout.trim() || '/usr/bin/python3';

// 測試暫存根：建在 TMPDIR，程序結束時一律刪掉（12/12 t8：沒刪的 jc121-site-* 一小時吃掉內碟約 2 GiB）。
// 有些測試把檔案設成唯讀，所以先 chmod -R u+w 才刪得掉。要留現場除錯就設 KEEP_TEST_TMP=1。
const tempBases = new Set();
export function removeTempBase(base) {
  if (!tempBases.delete(base)) return;
  spawnSync('chmod', ['-R', 'u+w', base]);
  try { fs.rmSync(base, {recursive: true, force: true}); } catch (error) { process.stderr.write(`test tmp cleanup failed: ${base}: ${error.code ?? error.message}\n`); }
}
process.on('exit', () => { if (process.env.KEEP_TEST_TMP !== '1') for (const base of [...tempBases]) removeTempBase(base); });
export function tempBase(prefix) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tempBases.add(base);
  return base;
}

export async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { const {port} = server.address(); server.close(() => resolve(port)); });
  });
}

const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const BUILT_FROM = {'course-hub.html': '分享教材/course-hub.html', 'valuation-ai-ccl.html': '分享教材/valuation-ai-ccl.html', 'classroom.html': '分享教材/classroom.html', 'after-class.html': '分享教材/after-class.html'};

// 合成 JC-120 成品：live-build/<target>/<file> ＋ build-receipt.json（格式照 JC-120 交付規格）。
const GIT = ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=jc121-test', '-c', 'user.email=jc121@localhost', '-c', 'commit.gpgsign=false'];
export const git = (root, ...args) => {
  const run = spawnSync('git', [...GIT, '-C', root, ...args], {encoding: 'utf8'});
  if (run.status !== 0) throw Error(`git ${args[0]}: ${run.stderr}`);
  return run.stdout.trim();
};
export const gitHead = root => git(root, 'rev-parse', 'HEAD');
export function commitAll(root, message = 'edit') {
  git(root, 'add', '-A', '--', 'lecture');
  git(root, 'commit', '--quiet', '--no-verify', '--allow-empty', '-m', message);
  return gitHead(root);
}

export function writeBuild(contentRoot, target, files, {sourceCommit = gitHead(contentRoot), matches = true, audience = 'public', ok = true} = {}) {
  const dir = path.join(contentRoot, 'live-build', target);
  fs.mkdirSync(dir, {recursive: true});
  const artifacts = [];
  for (const [name, bytes] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), bytes);
    artifacts.push({path: `live-build/${target}/${name}`, audience, bytes: bytes.length, sha256: sha(bytes)});
  }
  fs.writeFileSync(path.join(dir, 'build-receipt.json'), JSON.stringify({target, ok, source_commit: sourceCommit, source_matches_commit: matches, source_content_sha256: 'b'.repeat(64), built_at: '2026-12-03T00:00:00Z', artifacts}, null, 2));
}

export function seedContent(contentRoot, entries = site.publish['course-public']) {
  const builds = {};
  for (const entry of entries) {
    if (entry.source) {
      const target = path.join(contentRoot, entry.source);
      fs.mkdirSync(path.dirname(target), {recursive: true});
      fs.copyFileSync(path.join(CODE_ROOT, entry.source), target);
    } else if (entry.build) {
      (builds[entry.build.target] ??= {})[entry.build.file] = fs.readFileSync(path.join(CODE_ROOT, 'lecture/新手投資講座', BUILT_FROM[entry.build.file]));
    }
  }
  // 私人檔、舊來源頁放在旁邊，證明發布不會帶出去，也不會退回讀舊來源。
  const course = path.join(contentRoot, 'lecture/新手投資講座');
  fs.mkdirSync(path.join(course, '分享教材'), {recursive: true});
  fs.writeFileSync(path.join(course, '奎叔完整備課-2026-09-15.html'), '<p>合成私人講稿</p>');
  fs.writeFileSync(path.join(course, '分享教材/course-hub.html'), '<p>舊來源頁 stale-source-page</p>');
  // 內容根是獨立 git（同 JC-120 init：live-build 不進版控）；成品收據綁目前 HEAD。
  if (!fs.existsSync(path.join(contentRoot, '.git'))) {
    git(contentRoot, 'init', '--quiet', '-b', 'live');
    fs.mkdirSync(path.join(contentRoot, '.git/info'), {recursive: true});
    fs.appendFileSync(path.join(contentRoot, '.git/info/exclude'), '/live-build/\n/site-output/\n');
  }
  commitAll(contentRoot, 'seed');
  for (const [target, files] of Object.entries(builds)) writeBuild(contentRoot, target, files);
}

export async function makeRoots({forwardedProto = 'https', extraHosts = []} = {}) {
  const base = tempBase('jc121-site-');
  const dirs = {};
  for (const name of ['content', 'public', 'runtime', 'state', 'secrets', 'private', 'etc', 'logs', 'ops-state']) {
    dirs[name] = path.join(base, name);
    fs.mkdirSync(dirs[name], {mode: name === 'secrets' || name === 'private' || name === 'ops-state' ? 0o700 : 0o755});
  }
  fs.chmodSync(dirs.secrets, 0o700);
  const opsLockPath = path.join(dirs['ops-state'], 'locks', 'global.lock');
  const ports = {gateway: await freePort(), 'game-929': await freePort(), 'game-929-v2': await freePort(), 'pen-game': await freePort(), 'presenter-sync': await freePort()};
  const secrets = {
    host: `test-host-${crypto.randomBytes(16).toString('hex')}`,
    invite: crypto.randomBytes(32).toString('base64url'),
  };
  const notesFile = path.join(dirs.private, 'notes.json');
  fs.writeFileSync(notesFile, JSON.stringify({pages: Array.from({length: 44}, (_, i) => ({slide: i + 1, title: `合成第 ${i + 1} 頁`, notes: [`合成備稿 ${i + 1}`]}))}));
  const env = (name, text) => fs.writeFileSync(path.join(dirs.secrets, `${name}.env`), text, {mode: 0o600});
  env('game-929', `HOST_TOKEN=${secrets.host}\n`);
  env('game-929-v2', `HOST_TOKEN=${secrets.host}\n`);
  env('presenter-sync', `PRESENTER_INVITE=${secrets.invite}\nNOTES_FILE=${notesFile}\n`);
  const install = {
    version: 1, python: PYTHON,
    contentRoot: dirs.content, publicRoot: dirs.public, runtimeRoot: dirs.runtime, stateRoot: dirs.state,
    secretsDir: dirs.secrets, logsDir: dirs.logs, opsLockPath, node: process.execPath, mapRoot: null,
    forwardedProto, allowedHosts: [PUBLIC_HOST, `127.0.0.1:${ports.gateway}`, ...extraHosts], ports,
  };
  const configFile = path.join(dirs.etc, 'site-install.json');
  fs.writeFileSync(configFile, JSON.stringify(install, null, 2));
  return {base, dirs, ports, secrets, notesFile, configFile, install: loadInstallConfig(configFile), cleanup: () => removeTempBase(base)};
}

export function request(port, {method = 'GET', path: route, host = PUBLIC_HOST, headers = {}, body} = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const req = http.request({hostname: '127.0.0.1', port, method, path: route, agent: false, headers: {host, ...(data ? {'content-type': 'application/json', 'content-length': data.length} : {}), ...headers}}, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks)}));
    });
    req.on('error', reject);
    req.end(data);
  });
}

export const basic = (user, password) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
export const listen = server => new Promise((resolve, reject) => { server.once('error', reject); server.listen(server.port ?? 0, '127.0.0.1', resolve); });
export const close = server => new Promise(resolve => server ? server.close(() => resolve()) : resolve());
