// publish／qr：只讀受信清單列出的來源，只寫發布根（內容根以外）與內容根 site-output/qr/。
import {spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {CODE_ROOT, inside, SITE_DIR} from './config.mjs';
import {qrPng, qrSvg} from './qr.mjs';
import {publishRelease, SiteError} from './release.mjs';
import {rewriteLegacyUrls} from './rewrite.mjs';

export const QR_DIR = 'site-output/qr';

export function checkContentRoot(contentRoot, install) {
  if (typeof contentRoot !== 'string' || !path.isAbsolute(contentRoot)) throw new SiteError('bad_request');
  let real;
  try { real = fs.realpathSync(contentRoot); } catch { throw new SiteError('content_root_missing'); }
  let expected;
  try { expected = fs.realpathSync(install.contentRoot); } catch { throw new SiteError('content_root_missing'); }
  if (real !== expected) throw new SiteError('content_root_mismatch');
  for (const key of ['publicRoot', 'runtimeRoot', 'stateRoot', 'secretsDir']) {
    if (fs.existsSync(install[key]) && (inside(fs.realpathSync(install[key]), real) || inside(real, fs.realpathSync(install[key])))) throw new SiteError('content_root_overlap');
  }
  return real;
}

// 逐層 lstat，任何一層是 symlink 或不是預期型態就拒絕；最後用 O_NOFOLLOW 開檔。
export function readContained(root, rel, maxBytes) {
  const parts = rel.split('/');
  let current = root;
  for (const [index, part] of parts.entries()) {
    if (!part || part === '.' || part === '..' || part.startsWith('.')) throw new SiteError('unsafe_source', rel);
    current = path.join(current, part);
    let stat;
    try { stat = fs.lstatSync(current); } catch { throw new SiteError('missing_source', rel); }
    if (stat.isSymbolicLink()) throw new SiteError('unsafe_source', rel);
    if (index < parts.length - 1 ? !stat.isDirectory() : !stat.isFile()) throw new SiteError(index < parts.length - 1 ? 'missing_source' : 'unsafe_source', rel);
  }
  const fd = fs.openSync(current, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) throw new SiteError('unsafe_source', rel);
    if (stat.size > maxBytes) throw new SiteError('source_too_large', rel);
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const BUILD_DIR = 'live-build';

// 受信來源版本：內容根 git 的 HEAD，且 lecture/ 底下沒有未提交改動（連接器每次修改都會 commit）。
// git 以固定參數執行，不跑 hooks／fsmonitor、不讀系統設定。
export function sourceVersion(root) {
  const git = args => spawnSync('git', ['-c', 'core.fsmonitor=', '-c', 'core.hooksPath=/dev/null', '-C', root, ...args], {encoding: 'utf8', timeout: 30_000, env: {PATH: '/usr/bin:/bin', HOME: os.homedir(), GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0', LANG: 'C'}});
  const head = git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']);
  const sha = head.stdout?.trim();
  if (head.status !== 0 || !/^[0-9a-f]{40}$/.test(sha ?? '')) throw new SiteError('source_unversioned');
  const status = git(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', 'lecture']);
  if (status.status !== 0) throw new SiteError('source_unversioned');
  if (status.stdout.length) throw new SiteError('source_uncommitted');
  return sha;
}

function recordLastPublish(install, value) {
  try {
    const file = path.join(install.publicRoot, 'last-publish.json');
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({at: new Date().toISOString(), ...value}, null, 2) + '\n');
    fs.renameSync(temp, file);
  } catch {}
}

// JC-120 build 成品：收據只能「否決」，不能擴權；公開與否只看 site-config.json。
function readBuilt(root, ref, cache, maxBytes) {
  const dir = `${BUILD_DIR}/${ref.target}`;
  if (!cache.has(ref.target)) {
    let receipt;
    try { receipt = JSON.parse(readContained(root, `${dir}/build-receipt.json`, 4 * 1024 * 1024).toString('utf8')); } catch (error) {
      throw new SiteError(error instanceof SiteError && error.code !== 'missing_source' ? error.code : 'missing_build', ref.target);
    }
    if (!receipt || receipt.ok !== true || receipt.target !== ref.target || receipt.source_matches_commit !== true ||
        typeof receipt.source_commit !== 'string' || !/^[0-9a-f]{40}$/.test(receipt.source_commit) || !Array.isArray(receipt.artifacts)) {
      throw new SiteError('build_rejected', ref.target);
    }
    cache.set(ref.target, receipt);
  }
  const receipt = cache.get(ref.target);
  const rel = `${dir}/${ref.file}`;
  const artifact = receipt.artifacts.find(item => item && item.path === rel);
  if (!artifact || artifact.audience !== 'public') throw new SiteError('build_rejected', rel);
  let bytes;
  try { bytes = readContained(root, rel, maxBytes); } catch (error) { throw new SiteError(error.code === 'missing_source' ? 'missing_build' : error.code, rel); }
  if (sha256(bytes) !== artifact.sha256) throw new SiteError('build_mismatch', rel);
  return {bytes, rel, receipt};
}

export function publish(site, install, target, contentRoot, {lockFd = null} = {}) {
  const entries = site.publish[target];
  if (!entries) throw new SiteError('unknown_target');
  const root = checkContentRoot(contentRoot, install);
  try { return publishBound(site, install, target, entries, root, lockFd); } catch (error) {
    recordLastPublish(install, {ok: false, target, error: error.code ?? 'publish_failed', rebuildTargets: error.rebuildTargets ?? undefined, sourceCommit: error.sourceCommit ?? undefined});
    throw error;
  }
}

// 正式切版只准經 Ops 已持全域鎖的 publish 入口（HA 12/3 裁決 JC-121 情境 1；OPS-54 Ops→P4 可信交接 v1）。
// 呼叫端（site adapter）以 pass_fds 顯式交下 Ops 的鎖 fd，並告知號碼；號碼不是授權。
// 這裡把同一個 fd 原號與受信 site-install.json 路徑交給 lock_verify.py（從 opsLockPath 讀鎖路徑，
// 照 Ops 參考實作驗：同 inode、marker>0、共用 offset＝marker），不呼叫 flock、不掃 fd、不讀寫該 fd、
// 不接受請求提供的鎖路徑。沒交 fd 或驗不過就不切版。
let handoverVerifier = null;
export function setHandoverVerifierForTests(fn) { handoverVerifier = fn; }
export function requirePublishHandover(install, lockFd) {
  if (handoverVerifier) {
    const result = handoverVerifier(install, lockFd);
    if (result !== true) throw new SiteError(typeof result === 'string' ? result : 'not_via_ops_lock');
    return;
  }
  if (!Number.isInteger(lockFd) || lockFd < 3 || lockFd > 1023) throw new SiteError('not_via_ops_lock');
  if (!install?.configFile || !path.isAbsolute(install.configFile)) throw new SiteError('not_via_ops_lock');
  // 只把這一個 fd 原號交給驗證程式；其餘位置一律 ignore（陣列不能留空洞，否則 Node 不會傳）。
  const stdio = Array.from({length: lockFd + 1}, (_, i) => (i === 1 ? 'pipe' : 'ignore'));
  stdio[lockFd] = lockFd;
  const run = spawnSync(install.python, ['-B', path.join(SITE_DIR, 'lock_verify.py'), String(lockFd), '--config', install.configFile], {stdio, encoding: 'utf8', timeout: 30_000, env: {PATH: '/usr/bin:/bin', HOME: os.homedir(), LANG: 'C'}});
  let result = null;
  try { result = JSON.parse(run.stdout); } catch {}
  if (!result || result.ok !== true) {
    const code = ['not_via_ops_lock', 'lock_not_held', 'not_same_open_file'].includes(result?.error) ? result.error : 'not_via_ops_lock';
    throw new SiteError(code);
  }
}

function publishBound(site, install, target, entries, root, lockFd) {
  requirePublishHandover(install, lockFd);
  // 發布綁定一個來源版本：開始時取 HEAD，成品收據必須是同一版，切換前再確認來源沒變。
  const sourceCommit = sourceVersion(root);
  const trustedRoot = fs.realpathSync(CODE_ROOT);
  const files = [];
  const rewrites = {};
  const artifacts = [];
  const receipts = new Map();
  const max = site.limits.maxPublishFileBytes;
  for (const entry of entries) {
    let bytes;
    if (entry.build) {
      const built = readBuilt(root, entry.build, receipts, max);
      bytes = built.bytes;
      artifacts.push(built.rel);
    } else if (entry.trusted) {
      bytes = readContained(trustedRoot, entry.trusted, max);
    } else {
      bytes = readContained(root, entry.source, max);
      artifacts.push(entry.source);
    }
    for (const [from, to] of entry.replace ?? []) {
      // 精確字串替換（例：一支筆 API 改走 /invest-class/ 別名）；已是新字串就不動，來源漂移就整次失敗。
      const text = bytes.toString('utf8');
      const count = text.split(from).length - 1;
      if (count === 1) bytes = Buffer.from(text.replace(from, to), 'utf8');
      else if (!(count === 0 && text.split(to).length - 1 === 1)) throw new SiteError('source_drift', entry.path);
    }
    if (entry.trusted && entry.path.endsWith('.html') && install.contactEmail) {
      const text = bytes.toString('utf8');
      if (text.includes('{{CONTACT_EMAIL}}')) {
        bytes = Buffer.from(text.replaceAll('{{CONTACT_EMAIL}}', () => install.contactEmail), 'utf8');
      }
    }
    if (entry.path.endsWith('.html')) {
      const {text, stats} = rewriteLegacyUrls(bytes.toString('utf8'), site);
      if (stats.replaced) bytes = Buffer.from(text, 'utf8');
      rewrites[entry.path] = stats;
    }
    files.push({path: entry.path.slice(1), bytes});
  }
  const stale = [...receipts].filter(([, r]) => r.source_commit !== sourceCommit).map(([name]) => name).sort();
  if (stale.length) throw Object.assign(new SiteError('rebuild_required'), {rebuildTargets: stale, sourceCommit});
  const builds = Object.fromEntries([...receipts].map(([name, r]) => [name, {source_commit: r.source_commit, source_content_sha256: r.source_content_sha256 ?? null, built_at: r.built_at ?? null}]));
  const beforeSwitch = () => {
    requirePublishHandover(install, lockFd); // 切換當下再驗一次（Ops 仍持鎖），否則不切換
    let now;
    try { now = sourceVersion(root); } catch (error) { throw Object.assign(new SiteError(error.code === 'source_uncommitted' ? 'source_changed' : error.code), {sourceCommit}); }
    if (now !== sourceCommit) throw Object.assign(new SiteError('source_changed'), {sourceCommit});
  };
  const result = publishRelease(install.publicRoot, files, {kind: 'public', target, sourceCommit, publicOrigin: site.publicOrigin, builds, rewrites, reason: 'publish'}, {keep: site.limits.keepReleases, beforeSwitch});
  recordLastPublish(install, {ok: true, target, release: result.id, sourceCommit});
  return {
    ok: true,
    artifacts,
    // 只回報外層真的對公網開放的路徑，未開放的不報成功。
    public_paths: entries.filter(entry => entry.access === 'public' && site.outerPublic.has(`GET ${entry.path}`)).map(entry => entry.path),
    release: result.id,
  };
}

function realChildDir(parent, name) {
  const dir = path.join(parent, name);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, {mode: 0o755});
  const stat = fs.lstatSync(dir);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new SiteError('unsafe_output');
  return dir;
}

function writeOutput(dir, name, bytes) {
  const file = path.join(dir, name);
  const temp = path.join(dir, `.${name}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  const fd = fs.openSync(temp, 'wx', 0o644);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(temp, file);
}

export function qr(site, install, target, contentRoot) {
  const route = site.qr[target];
  if (!route) throw new SiteError('unknown_target');
  const root = checkContentRoot(contentRoot, install);
  const url = site.publicOrigin + encodeURI(route);
  let dir = root;
  for (const part of QR_DIR.split('/')) dir = realChildDir(dir, part);
  writeOutput(dir, `${target}.svg`, qrSvg(url, {label: `掃描開啟 ${route}`}));
  writeOutput(dir, `${target}.png`, qrPng(url));
  return {ok: true, artifacts: [`${QR_DIR}/${target}.svg`, `${QR_DIR}/${target}.png`], public_paths: [route]};
}
