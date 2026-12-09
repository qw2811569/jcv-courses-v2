#!/usr/bin/env node
// 課程公開站工具。adapter.py 只會呼叫 `op`；其餘子命令給 HA 安裝／回退用。
//   op        --config <site-install.json> --op publish|qr --target <id> --content-root <abs> [--lock-fd <n>]（publish：Ops 交下的鎖 fd，須顯式繼承）
//   runtime   --config <cfg> [--source-sha <40hex>]        建遊戲／翻頁執行版（換新 QR 與網址）
//   rollback  --config <cfg> --root runtime [--to <release id>]   遊戲／翻頁執行版維運回退（教材不在此回退）
//   status    --config <cfg>
//   credential --config <cfg> --realm <realm> --user <name>  （密碼從 stdin 第一行讀，不回顯）
//   credential-remove --config <cfg> --realm <realm> --user <name>  刪帳號（驗收暫時帳號用）
//   launchd   --config <cfg> --out <dir>                   產生 plist
//   health    --config <cfg>                               只讀探針（經 gateway）
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadInstallConfig, loadSiteConfig, servicePort} from './config.mjs';
import {addCredential, credentialsPath, removeCredential} from './credentials.mjs';
import {LABEL_PREFIX, renderPlist, UNITS} from './launchd.mjs';
import {publish, qr} from './publish.mjs';
import {currentId, readState, rollback, SiteError} from './release.mjs';
import {checkStateCompat, packageRuntime} from './runtime.mjs';

const CODES = new Set(['bad_request', 'unsupported_op', 'unknown_target', 'content_root_missing', 'content_root_mismatch', 'content_root_overlap', 'missing_source', 'unsafe_source', 'source_drift', 'missing_build', 'build_rejected', 'build_mismatch', 'switch_failed', 'switch_incomplete', 'rebuild_required', 'not_via_ops_lock', 'lock_not_held', 'not_same_open_file', 'source_uncommitted', 'source_changed', 'source_unversioned', 'source_too_large', 'unsafe_output', 'busy', 'root_not_directory', 'release_corrupt', 'bad_release_path', 'not_installed']);

function args(argv) {
  const out = {_: []};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { out[argv[i].slice(2)] = argv[i + 1]; i++; } else out._.push(argv[i]);
  }
  return out;
}

export function runOp({config, op, target, contentRoot, lockFd = null}) {
  let install;
  try { install = loadInstallConfig(config); } catch { return {code: 1, body: {ok: false, error: 'not_installed'}}; }
  const site = loadSiteConfig();
  try {
    // M9：同一次 publishRelease 產生的版號原樣回傳（不是內容 SHA，也不是事後查 latest）。
    if (op === 'publish') { const r = publish(site, install, target, contentRoot, {lockFd}); return {code: 0, body: {ok: true, artifacts: r.artifacts, public_paths: r.public_paths, release_id: r.release}}; }
    if (op === 'qr') { const r = qr(site, install, target, contentRoot); return {code: 0, body: {ok: true, artifacts: r.artifacts, public_paths: r.public_paths}}; }
    return {code: 1, body: {ok: false, error: 'unsupported_op'}};
  } catch (error) {
    const code = error instanceof SiteError && CODES.has(error.code) ? error.code : (op === 'qr' ? 'qr_failed' : 'publish_failed');
    return {code: 1, body: {ok: false, error: code}};
  }
}

function probe(port, route, headers = {}) {
  return new Promise(resolve => {
    const req = http.request({hostname: '127.0.0.1', port, path: route, method: 'GET', headers: {host: `127.0.0.1:${port}`, ...headers}, agent: false, timeout: 5000}, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(0));
    req.end();
  });
}

export const HEALTH = [
  ['/invest-class/materials/course-hub.html', 200],
  ['/invest-class/materials/after-class.html', 200],
  ['/invest-class/materials/brochure-2026-09-20.pdf', 200],
  ['/invest-class/oauth/index.html', 200],
  ['/invest-class/oauth/privacy.html', 200],
  ['/invest-class/materials/after-class-929.html', 404],
  ['/invest-class/game-929/player.html', 200],
  ['/invest-class/game-929/api/state', 200],
  ['/invest-class/game-929/real-v2/player.html', 200],
  ['/invest-class/game-929/real-v2/api/state', 200],
  ['/invest-class/game-929/real-v2/join-qr.svg', 200],
  ['/invest-class/api/pen-game/state', 200],
  ['/api/pen-game/state', 404],
  ['/invest-class/presenter-sync/api/state', 403],
  ['/invest-class/presenter-sync/deck.html', 401],
  ['/invest-class/materials/pen-game-control.html', 401],
  ['/invest-class/api/pen-game/control', 401],
  ['/api/pen-game/control', 404],
  ['/mcp/x', 404],
  ['/industry-map/', 401],
  ['/invest-class/game-929/real-v2/../../materials/course-hub.html', 404],
  ['/invest-class/materials/奎叔完整備課-2026-09-15.html', 404],
  ['/invest-class/presenter-sync/notes-private.json', 404],
];

export async function health(site, install) {
  const port = servicePort(site, install, 'gateway');
  const results = [];
  for (const [route, expected] of HEALTH) {
    const status = await probe(port, encodeURI(route));
    results.push({route, expected, status, ok: status === expected});
  }
  return {ok: results.every(r => r.ok), public: currentId(install.publicRoot), runtime: currentId(install.runtimeRoot), results};
}

async function main(argv) {
  const [command] = argv;
  const a = args(argv.slice(1));
  if (command === 'op') {
    const lockFd = a['lock-fd'] !== undefined && /^\d{1,4}$/.test(a['lock-fd']) ? Number(a['lock-fd']) : null;
    const {code, body} = runOp({config: a.config, op: a.op, target: a.target, contentRoot: a['content-root'], lockFd});
    process.stdout.write(JSON.stringify(body) + '\n');
    return code;
  }
  const site = loadSiteConfig();
  const install = loadInstallConfig(a.config);
  if (command === 'runtime') {
    let result;
    try { result = packageRuntime(site, install, {sourceSha: a['source-sha'] ?? null}); } catch (error) {
      if (error.code !== 'state_incompatible') throw error;
      console.log(JSON.stringify({ok: false, error: 'state_incompatible', incompatible: error.compat.incompatible, kept: currentId(install.runtimeRoot), next: '舊執行版照常服務、盤面未動。見 ha-runbook.md「盤面不相容」：等主持結束或重新開局，或先停服務把該盤面檔移到備份名稱，再重跑 runtime。'}, null, 2));
      return 1;
    }
    console.log(JSON.stringify({ok: true, runtime: result.id, previous: result.previous, compatChecked: result.compat?.checked ?? [], report: result.manifest.report}, null, 2));
    return 0;
  }
  if (command === 'rollback') {
    // 教材回退＝內容 git 恢復到該版本，再經 Ops 受鎖 publish 取得新 release_id；這裡不提供教材切版。
    if (a.root === 'public') { console.log(JSON.stringify({ok: false, error: 'not_via_ops_lock', next: '教材回退：把內容 git 恢復到目標版本（保留歷史），再經 Ops 連接器 publish。'})); return 1; }
    const root = a.root === 'runtime' ? install.runtimeRoot : null;
    if (!root) throw Error('--root must be runtime');
    let compat = null;
    const beforeSwitch = a.root === 'runtime' ? dir => { compat = checkStateCompat(install, dir); } : null;
    let result;
    try { result = rollback(root, a.to ?? null, {beforeSwitch}); } catch (error) {
      if (error.code !== 'state_incompatible') throw error;
      console.log(JSON.stringify({ok: false, error: 'state_incompatible', incompatible: error.compat.incompatible, kept: currentId(root), next: '目標舊版載不進現有盤面，沒有回退；現行版照常服務、盤面未動。見 ha-runbook.md「盤面不相容」。'}, null, 2));
      return 1;
    }
    console.log(JSON.stringify({ok: true, root: a.root, current: result.id, previous: result.previous, compatChecked: compat?.checked ?? null}));
    return 0;
  }
  if (command === 'status') {
    const view = root => { const st = readState(root); return {current: st.current, previous: st.previous, pendingSwitch: st.pendingSwitch}; };
    let lastPublish = null;
    try { lastPublish = JSON.parse(fs.readFileSync(path.join(install.publicRoot, 'last-publish.json'), 'utf8')); } catch {}
    console.log(JSON.stringify({public: view(install.publicRoot), runtime: view(install.runtimeRoot), lastPublish, mapRoot: install.mapRoot ?? null, labels: UNITS.map(u => `${LABEL_PREFIX}.${u}`)}, null, 2));
    return 0;
  }
  if (command === 'credential') {
    const input = fs.readFileSync(0, 'utf8').split('\n', 1)[0];
    addCredential(credentialsPath(install), a.realm, a.user, input, site.realms);
    console.log(JSON.stringify({ok: true, realm: a.realm, user: a.user}));
    return 0;
  }
  if (command === 'credential-remove') {
    if (!Object.hasOwn(site.realms, a.realm)) throw Error('unknown realm');
    const removed = removeCredential(credentialsPath(install), a.realm, a.user);
    console.log(JSON.stringify({ok: removed, realm: a.realm, user: a.user, removed}));
    return removed ? 0 : 1;
  }
  if (command === 'launchd') {
    if (!a.out || !path.isAbsolute(a.out)) throw Error('--out must be absolute');
    fs.mkdirSync(a.out, {recursive: true});
    const written = [];
    for (const unit of UNITS) {
      const file = path.join(a.out, `${LABEL_PREFIX}.${unit}.plist`);
      fs.writeFileSync(file, renderPlist(unit, site, install, path.resolve(a.config)), {mode: 0o644});
      written.push(file);
    }
    console.log(JSON.stringify({ok: true, written}, null, 2));
    return 0;
  }
  if (command === 'health') {
    const result = await health(site, install);
    console.log(JSON.stringify(result, null, 2));
    return result.ok ? 0 : 1;
  }
  throw Error(`unknown command ${command ?? ''}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => process.exit(code), error => { console.error(`site-tool: ${error.message}`); process.exit(2); });
}
