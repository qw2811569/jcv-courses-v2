#!/usr/bin/env node
// CD-2：jcv-ops cd_puller 拉取式 CD 的課程站步驟（deploy/cd.json 呼叫；HA 第一次切換也用這支）。
//   preflight   --config <cfg> --link <current> --legacy-link <舊 $CODE>              只讀：切換點已完成、服務都在 launchd、執行版沒有半途切換
//   activate    --config <cfg> --release-dir <releases/x> --link <current> --legacy-link <舊 $CODE>
//   healthcheck --config <cfg> --link <current> --legacy-link <舊 $CODE>
//   rollback    --config <cfg> --target <releases/x> --link <current> --legacy-link <舊 $CODE>
//   cutover     --config <cfg> --release-dir <releases/bootstrap-…> --link <current> --legacy-link <舊 $CODE>   HA 一次性
//   uncutover   --config <cfg> --link <current> --legacy-link <舊 $CODE>                 HA 退回切換前（舊 $CODE 指回原版、執行版回原版）
// 程式根：<runtime_root>/releases/<sha>＋<runtime_root>/current。launchd plist 與 Ops 連接器仍指舊 $CODE
// （$LE/course-adapters/courses/current），cutover 把它改成指向 <runtime_root>/current，之後 CD 只換內層 current。
// activate／rollback／cutover 任一步失敗都自己退回原連結與原執行版再結束（第一次 CD 沒有前版，cd_puller 不會叫 rollback）。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadInstallConfig, loadSiteConfig, servicePort} from './config.mjs';
import {LABEL_PREFIX, UNITS} from './launchd.mjs';
import {currentId, readState} from './release.mjs';
import {HEALTH} from './site-tool.mjs';

export const STATE_FILE = 'cd-activate.json';
export const CUTOVER_FILE = 'cutover.json'; // cutover 成功時寫一次，之後不覆寫；uncutover 靠它退回
const SHA_RE = /^[0-9a-f]{40}$/;
const BOOT_RE = /^bootstrap-([0-9a-f]{12})$/;
// W2-2 的 oauth 頁屬教材發布（publicRoot），不隨程式換版；正式機尚未發布前不拿來判斷程式健康。
export const CD_HEALTH = HEALTH.filter(([route]) => !route.startsWith('/invest-class/oauth/'));

export class CdStepError extends Error {
  constructor(code, detail = '') { super(`${code}${detail ? `: ${detail}` : ''}`); this.code = code; this.detail = detail; }
}
const stop = (code, detail) => { throw new CdStepError(code, detail); };

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, ...opts});
  return {code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? ''};
}

function probe(port, route) {
  return new Promise(resolve => {
    const req = http.request({hostname: '127.0.0.1', port, path: route, method: 'GET', headers: {host: `127.0.0.1:${port}`}, agent: false, timeout: 5000}, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(0));
    req.end();
  });
}

// 對外指令集中在這裡，測試換成假的。
export function realSystem() {
  const uid = process.getuid();
  return {
    pid(unit) {
      const r = run('/bin/launchctl', ['print', `gui/${uid}/${LABEL_PREFIX}.${unit}`]);
      if (r.code !== 0) return null;
      const m = /^\s*pid = (\d+)$/m.exec(r.stdout);
      return m ? Number(m[1]) : 0;
    },
    kickstart(unit) { return run('/bin/launchctl', ['kickstart', '-k', `gui/${uid}/${LABEL_PREFIX}.${unit}`]).code === 0; },
    listeners(port) {
      const r = run('/usr/sbin/lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpn']);
      const out = []; let pid = null;
      for (const line of r.stdout.split('\n')) {
        if (line.startsWith('p')) pid = Number(line.slice(1));
        else if (line.startsWith('n') && pid !== null) out.push({pid, addr: line.slice(1)});
      }
      return out;
    },
    siteTool(codeDir, args) {
      return run(process.execPath, [path.join(codeDir, 'scripts/course-live/site/site-tool.mjs'), ...args], {cwd: codeDir, timeout: 600000});
    },
    probe,
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  };
}

function args(argv) {
  const out = {_: []};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { out[argv[i].slice(2)] = argv[i + 1]; i++; } else out._.push(argv[i]);
  }
  return out;
}

const abs = (value, name) => { if (typeof value !== 'string' || !path.isAbsolute(value) || path.normalize(value) !== value) stop('bad_request', `${name} must be an absolute normalized path`); return value; };
const readlink = p => { try { return fs.readlinkSync(p); } catch { return null; } };

function swapLink(link, target) {
  const tmp = path.join(path.dirname(link), `.${path.basename(link)}.${process.pid}.tmp`);
  fs.rmSync(tmp, {force: true});
  fs.symlinkSync(target, tmp);
  fs.renameSync(tmp, link);
}

function writeState(runtimeRoot, value) {
  const file = path.join(runtimeRoot, STATE_FILE);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', {mode: 0o644});
  fs.renameSync(tmp, file);
}
export function readCdState(runtimeRoot) {
  try { return JSON.parse(fs.readFileSync(path.join(runtimeRoot, STATE_FILE), 'utf8')); } catch { return null; }
}

// release 目錄必須是 <runtime_root>/releases/<sha 或 bootstrap-sha12>，且 runtime.json 的 installed_from 對得上。
export function releaseInfo(releaseDir, link) {
  const runtimeRoot = path.dirname(link);
  if (path.dirname(releaseDir) !== path.join(runtimeRoot, 'releases')) stop('release_outside_root', releaseDir);
  const st = fs.lstatSync(releaseDir, {throwIfNoEntry: false});
  if (!st || !st.isDirectory()) stop('release_missing', releaseDir);
  const name = path.basename(releaseDir);
  let installed;
  try { installed = JSON.parse(fs.readFileSync(path.join(releaseDir, 'live-edit/runtime.json'), 'utf8')).installed_from; } catch { stop('runtime_json_missing', releaseDir); }
  if (!SHA_RE.test(installed ?? '')) stop('runtime_json_bad', releaseDir);
  const boot = BOOT_RE.exec(name);
  if (!(name === installed || (boot && installed.startsWith(boot[1])))) stop('release_name_mismatch', `${name} vs ${installed}`);
  if (!fs.existsSync(path.join(releaseDir, 'scripts/course-live/site/cd-release.mjs'))) stop('release_without_cd_tool', releaseDir);
  return {dir: releaseDir, name, sha: installed, runtimeRoot};
}

function pids(sys) {
  const out = {};
  for (const unit of UNITS) {
    const pid = sys.pid(unit);
    if (pid === null) stop('unit_not_loaded', unit);
    out[unit] = pid;
  }
  return out;
}

function kickAll(sys) {
  const failed = UNITS.filter(unit => !sys.kickstart(unit));
  return failed;
}

export function preflight({config, link, legacyLink}, sys) {
  const install = loadInstallConfig(config);
  if (readlink(legacyLink) !== link) stop('cutover_pending', `${legacyLink} must point at ${link}`);
  const cur = readlink(link);
  if (!cur) stop('current_missing', link);
  releaseInfo(cur, link);
  if (readState(install.runtimeRoot).pendingSwitch) stop('runtime_switch_incomplete', install.runtimeRoot);
  pids(sys);
  return {ok: true, current: cur};
}

function packageRuntime(sys, codeDir, config, sha) {
  const r = sys.siteTool(codeDir, ['runtime', '--config', config, '--source-sha', sha]);
  let body = null;
  try { body = JSON.parse(r.stdout); } catch {}
  if (r.code !== 0 || !body?.ok) stop(body?.error === 'state_incompatible' ? 'state_incompatible' : 'runtime_failed', (body?.incompatible ? JSON.stringify(body.incompatible) : r.stderr).slice(0, 300));
  return body;
}

function rollbackRuntime(sys, codeDir, config, to) {
  const r = sys.siteTool(codeDir, ['rollback', '--config', config, '--root', 'runtime', '--to', to]);
  return r.code === 0;
}

// 共用：換連結 → 用新程式打包執行版 → 重啟五個服務；任一步失敗退回。
function switchAndRestart({config, install, runtimeRoot, codeDir, sha, oldPids, swap, unswap, revertCodeDir, extra}, sys) {
  const prevRuntime = currentId(install.runtimeRoot);
  writeState(runtimeRoot, {phase: 'switching', release: codeDir, sha, previousRuntime: prevRuntime, newRuntime: null, oldPids, at: new Date().toISOString(), ...extra});
  swap();
  let built;
  try { built = packageRuntime(sys, codeDir, config, sha); } catch (error) {
    unswap();
    writeState(runtimeRoot, {phase: 'reverted', release: revertCodeDir, runtime: prevRuntime, reason: error.code, oldPids: null, at: new Date().toISOString(), ...extra});
    throw error;
  }
  writeState(runtimeRoot, {phase: 'restarting', release: codeDir, sha, previousRuntime: prevRuntime, newRuntime: built.runtime, runtime: built.runtime, oldPids, at: new Date().toISOString(), ...extra});
  const failed = kickAll(sys);
  if (failed.length) {
    const back = prevRuntime && built.runtime !== prevRuntime ? rollbackRuntime(sys, revertCodeDir, config, prevRuntime) : true;
    unswap();
    const again = kickAll(sys);
    // 退回不完整就不能標 reverted：cd_puller 接著叫的 rollback 要看得到前後執行版，才會重試退回與重啟。
    if (back && !again.length) writeState(runtimeRoot, {phase: 'reverted', release: revertCodeDir, runtime: currentId(install.runtimeRoot), reason: 'kickstart_failed', oldPids: null, at: new Date().toISOString(), ...extra});
    else writeState(runtimeRoot, {phase: 'revert_failed', release: codeDir, sha, previousRelease: revertCodeDir, previousRuntime: prevRuntime, newRuntime: built.runtime, runtime: currentId(install.runtimeRoot), reason: 'kickstart_failed', oldPids: null, at: new Date().toISOString(), ...extra});
    stop('kickstart_failed', `${failed.join(',')}${back ? '' : '；執行版退回失敗'}${again.length ? `；退回後重啟失敗 ${again.join(',')}` : ''}`);
  }
  writeState(runtimeRoot, {phase: 'activated', release: codeDir, sha, previousRuntime: prevRuntime, newRuntime: built.runtime, runtime: built.runtime, oldPids, at: new Date().toISOString(), ...extra});
  return {ok: true, release: codeDir, sha, runtime: built.runtime, previousRuntime: prevRuntime};
}

export function activate({config, releaseDir, link, legacyLink}, sys) {
  const install = loadInstallConfig(config);
  const rel = releaseInfo(releaseDir, link);
  if (readlink(legacyLink) !== link) stop('cutover_pending', `${legacyLink} must point at ${link}`);
  const prevTarget = readlink(link);
  if (!prevTarget) stop('current_missing', link);
  if (prevTarget === releaseDir) stop('already_current', releaseDir);
  releaseInfo(prevTarget, link);
  if (readState(install.runtimeRoot).pendingSwitch) stop('runtime_switch_incomplete', install.runtimeRoot);
  const oldPids = pids(sys);
  return switchAndRestart({config, install, runtimeRoot: rel.runtimeRoot, codeDir: releaseDir, sha: rel.sha, oldPids,
    swap: () => swapLink(link, releaseDir), unswap: () => swapLink(link, prevTarget), revertCodeDir: prevTarget, extra: {previousRelease: prevTarget}}, sys);
}

export function rollback({config, target, link, legacyLink}, sys) {
  const install = loadInstallConfig(config);
  const rel = releaseInfo(target, link);
  if (readlink(legacyLink) !== link) stop('cutover_pending', `${legacyLink} must point at ${link}`);
  const state = readCdState(rel.runtimeRoot);
  const from = readlink(link);
  // activate 已自己退回（例如盤面不相容）：程式與執行版都沒換、服務沒重啟，不必再停一次服務。
  if (from === target && state?.phase === 'reverted' && state.release === target && state.runtime === currentId(install.runtimeRoot)) {
    writeState(rel.runtimeRoot, {...state, phase: 'rolled_back', oldPids: null, rolledBackFrom: null, at: new Date().toISOString()});
    return {ok: true, release: target, runtime: state.runtime, rolledBackFrom: null, restarted: false};
  }
  const oldPids = pids(sys);
  if (from !== target) swapLink(link, target);
  let runtimeOk = true;
  const back = state?.previousRuntime;
  const cur = currentId(install.runtimeRoot);
  if (state?.previousRelease === target && back && state.newRuntime) {
    // cd_puller 的正常回退：紀錄的前一版就是 target，執行版退回 activate 前那一版。
    if (cur !== back) runtimeOk = rollbackRuntime(sys, target, config, back);
  } else if (!(state?.release === target && state.runtime === cur)) {
    // 人工退回更早的版本或連續退回：紀錄對不上 target，改用 target 的程式重打包執行版，避免程式與執行版錯配。
    try { packageRuntime(sys, target, config, rel.sha); } catch { runtimeOk = false; }
  }
  const failed = kickAll(sys);
  if (runtimeOk && !failed.length) writeState(rel.runtimeRoot, {phase: 'rolled_back', release: target, sha: rel.sha, runtime: currentId(install.runtimeRoot), rolledBackFrom: from, oldPids, at: new Date().toISOString()});
  // 失敗時保留原本的前後版紀錄，修好原因後重跑同一條 rollback 會再試；健檢也不會把它當成功。
  else writeState(rel.runtimeRoot, {...(state ?? {}), phase: 'rollback_failed', release: target, sha: rel.sha, runtime: runtimeOk ? currentId(install.runtimeRoot) : null, rolledBackFrom: from, oldPids, reason: runtimeOk ? 'kickstart_failed' : 'runtime_rollback_failed', at: new Date().toISOString()});
  if (!runtimeOk) stop('runtime_rollback_failed', `執行版沒對齊 ${target}；程式已指回 ${target}`);
  if (failed.length) stop('kickstart_failed', failed.join(','));
  return {ok: true, release: target, runtime: currentId(install.runtimeRoot), rolledBackFrom: from};
}

// HA 一次性：把舊 $CODE 連結改指 <runtime_root>/current（先讓 current 指 bootstrap 版），再打包、重啟。
export function cutover({config, releaseDir, link, legacyLink}, sys) {
  const install = loadInstallConfig(config);
  const rel = releaseInfo(releaseDir, link);
  if (!BOOT_RE.test(rel.name)) stop('cutover_needs_bootstrap_release', rel.name);
  const legacyTarget = readlink(legacyLink);
  if (!legacyTarget) stop('legacy_link_missing', legacyLink);
  if (legacyTarget === link) stop('already_cut_over', legacyLink);
  if (path.dirname(legacyTarget) !== path.join(path.dirname(legacyLink), 'releases')) stop('legacy_link_unexpected', legacyTarget);
  if (fs.lstatSync(link, {throwIfNoEntry: false})) stop('current_exists', link);
  if (readState(install.runtimeRoot).pendingSwitch) stop('runtime_switch_incomplete', install.runtimeRoot);
  const oldPids = pids(sys);
  const result = switchAndRestart({config, install, runtimeRoot: rel.runtimeRoot, codeDir: releaseDir, sha: rel.sha, oldPids,
    swap: () => { swapLink(link, releaseDir); swapLink(legacyLink, link); },
    unswap: () => { swapLink(legacyLink, legacyTarget); fs.rmSync(link, {force: true}); },
    revertCodeDir: legacyTarget, extra: {legacyPrevious: legacyTarget}}, sys);
  const file = path.join(rel.runtimeRoot, CUTOVER_FILE);
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({legacyLink, legacyPrevious: legacyTarget, previousRuntime: result.previousRuntime, bootstrap: releaseDir, runtime: result.runtime, at: new Date().toISOString()}, null, 2) + '\n', {mode: 0o644, flag: 'wx'});
  return result;
}

// HA 退回切換前：舊 $CODE 指回 cutover 前的版本、執行版回 cutover 前那一版、五個服務重啟。之後照 ha-runbook 讀回。
export function uncutover({config, link, legacyLink}, sys) {
  const install = loadInstallConfig(config);
  const runtimeRoot = path.dirname(link);
  let rec;
  try { rec = JSON.parse(fs.readFileSync(path.join(runtimeRoot, CUTOVER_FILE), 'utf8')); } catch { stop('cutover_record_missing', CUTOVER_FILE); }
  if (rec.legacyLink !== legacyLink) stop('cutover_record_mismatch', rec.legacyLink);
  if (readlink(legacyLink) !== link) stop('not_cut_over', legacyLink);
  if (path.dirname(rec.legacyPrevious) !== path.join(path.dirname(legacyLink), 'releases') || !fs.statSync(rec.legacyPrevious, {throwIfNoEntry: false})?.isDirectory()) stop('legacy_previous_missing', rec.legacyPrevious);
  if (readState(install.runtimeRoot).pendingSwitch) stop('runtime_switch_incomplete', install.runtimeRoot);
  pids(sys);
  swapLink(legacyLink, rec.legacyPrevious);
  const runtimeOk = !rec.previousRuntime || currentId(install.runtimeRoot) === rec.previousRuntime || rollbackRuntime(sys, rec.legacyPrevious, config, rec.previousRuntime);
  const failed = kickAll(sys);
  if (!runtimeOk) stop('runtime_rollback_failed', `舊 $CODE 已指回 ${rec.legacyPrevious}，但執行版沒退回 ${rec.previousRuntime}`);
  if (failed.length) stop('kickstart_failed', failed.join(','));
  return {ok: true, legacy: rec.legacyPrevious, runtime: currentId(install.runtimeRoot)};
}

export async function healthcheck({config, link, legacyLink, attempts = 20, delayMs = 1500}, sys) {
  const install = loadInstallConfig(config);
  const site = loadSiteConfig();
  if (readlink(legacyLink) !== link) stop('cutover_pending', `${legacyLink} must point at ${link}`);
  const target = readlink(link);
  if (!target) stop('current_missing', link);
  const rel = releaseInfo(target, link);
  const state = readCdState(rel.runtimeRoot);
  if (!state || state.release !== target) stop('cd_state_mismatch', `${STATE_FILE} 不是這一版的紀錄`);
  if (!['activated', 'rolled_back'].includes(state.phase)) stop('cd_state_not_done', `${STATE_FILE} phase=${state.phase}`);
  if (currentId(install.runtimeRoot) !== state.runtime) stop('runtime_mismatch', `${currentId(install.runtimeRoot)} vs ${state.runtime}`);
  let last = null;
  for (let i = 0; i < attempts; i++) {
    if (i) await sys.sleep(delayMs);
    last = await checkOnce(install, site, state, sys);
    if (last.ok) break;
  }
  if (!last.ok) stop('health_failed', JSON.stringify(last.failures).slice(0, 600));
  return {ok: true, release: target, sha: rel.sha, runtime: state.runtime, pids: last.pids};
}

async function checkOnce(install, site, state, sys) {
  const failures = [];
  const now = {};
  for (const unit of UNITS) {
    const pid = sys.pid(unit);
    now[unit] = pid;
    if (!pid) { failures.push({unit, error: 'no_pid'}); continue; }
    if (state.oldPids && state.oldPids[unit] === pid) failures.push({unit, error: 'pid_unchanged'});
    const ls = sys.listeners(servicePort(site, install, unit));
    if (!ls.length || ls.some(l => l.pid !== pid || !l.addr.startsWith('127.0.0.1:'))) failures.push({unit, error: 'listener', ls});
  }
  const port = servicePort(site, install, 'gateway');
  for (const [route, expected] of CD_HEALTH) {
    const status = await sys.probe(port, encodeURI(route));
    if (status !== expected) failures.push({route, expected, status});
  }
  return {ok: failures.length === 0, failures, pids: now};
}

async function main(argv) {
  const [command] = argv;
  const a = args(argv.slice(1));
  const sys = realSystem();
  const common = {config: abs(a.config, '--config'), link: abs(a.link, '--link'), legacyLink: abs(a['legacy-link'], '--legacy-link')};
  let result;
  if (command === 'preflight') result = preflight(common, sys);
  else if (command === 'activate') result = activate({...common, releaseDir: abs(a['release-dir'], '--release-dir')}, sys);
  else if (command === 'rollback') result = rollback({...common, target: abs(a.target, '--target')}, sys);
  else if (command === 'cutover') result = cutover({...common, releaseDir: abs(a['release-dir'], '--release-dir')}, sys);
  else if (command === 'uncutover') result = uncutover(common, sys);
  else if (command === 'healthcheck') result = await healthcheck(common, sys);
  else stop('bad_request', `unknown command ${command ?? ''}`);
  console.log(JSON.stringify(result));
  return 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => process.exit(code), error => {
    console.log(JSON.stringify({ok: false, error: error.code ?? 'internal', detail: String(error.detail ?? error.message).slice(0, 600)}));
    process.exit(error instanceof CdStepError ? 1 : 2);
  });
}
