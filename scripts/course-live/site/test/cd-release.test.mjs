// CD-2：cd-release.mjs（cd_puller 呼叫的課程站換版步驟）＋ deploy/cd.json 形狀。
// launchd／lsof／HTTP 探針換成假的；執行版打包與回退走真的 runtime.mjs／release.mjs（合成盤面目錄）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import {activate, CD_HEALTH, cutover, healthcheck, preflight, readCdState, releaseInfo, rollback, STATE_FILE, uncutover} from '../cd-release.mjs';
import {CODE_ROOT, servicePort} from '../config.mjs';
import {UNITS} from '../launchd.mjs';
import {currentId, rollback as rollbackRelease} from '../release.mjs';
import {packageRuntime} from '../runtime.mjs';
import {makeRoots, site} from './helpers.mjs';

const SHA_A = 'a'.repeat(40), SHA_B = 'b'.repeat(40), SHA_OLD = 'c'.repeat(40);

function fakeRelease(dir, sha) {
  fs.mkdirSync(path.join(dir, 'live-edit'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'scripts/course-live/site'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'live-edit/runtime.json'), JSON.stringify({installed_from: sha}));
  fs.writeFileSync(path.join(dir, 'scripts/course-live/site/cd-release.mjs'), '// marker\n');
  return dir;
}

async function setup() {
  const roots = await makeRoots();
  const legacyRoot = path.join(roots.base, 'legacy/courses');
  const legacyOld = fakeRelease(path.join(legacyRoot, 'releases', SHA_OLD), SHA_OLD);
  const legacyLink = path.join(legacyRoot, 'current');
  fs.symlinkSync(legacyOld, legacyLink);
  const runtimeRoot = path.join(roots.base, 'cd/course-site');
  const link = path.join(runtimeRoot, 'current');
  const boot = fakeRelease(path.join(runtimeRoot, 'releases', `bootstrap-${SHA_A.slice(0, 12)}`), SHA_A);
  const relB = fakeRelease(path.join(runtimeRoot, 'releases', SHA_B), SHA_B);
  packageRuntime(site, roots.install); // 正式機已有一版執行版
  return {roots, legacyLink, legacyOld, runtimeRoot, link, boot, relB, config: roots.configFile};
}

// 假 launchd：kickstart 換新 pid；listeners 回該 pid 聽 127.0.0.1。siteTool 直接用 repo 內的 runtime.mjs／release.mjs。
function fakeSystem(env, {incompatible = false, kickFail = null, probeFail = null, staleListener = false, rollbackFail = false} = {}) {
  let next = 1000;
  const pid = Object.fromEntries(UNITS.map(u => [u, ++next]));
  const calls = {kick: [], siteTool: []};
  return {
    calls, pidMap: pid,
    pid: unit => pid[unit] ?? null,
    kickstart(unit) { calls.kick.push(unit); if (kickFail?.(unit, calls.kick.length)) return false; pid[unit] = ++next; return true; },
    listeners: port => {
      const unit = UNITS.find(u => servicePort(site, env.roots.install, u) === port);
      return [{pid: staleListener ? 1 : pid[unit], addr: `127.0.0.1:${port}`}];
    },
    siteTool(codeDir, args) {
      calls.siteTool.push([codeDir, ...args]);
      if (args[0] === 'runtime') {
        // 執行版版號是「秒＋內容雜湊」；同一秒同內容會撞號，測試裡先等到下一秒，模擬實際換版間隔。
        const sec = Math.floor(Date.now() / 1000); while (Math.floor(Date.now() / 1000) === sec) { /* wait */ }
        if (incompatible) return {code: 1, stdout: JSON.stringify({ok: false, error: 'state_incompatible', incompatible: ['pen-game']}), stderr: ''};
        const r = packageRuntime(site, env.roots.install, {sourceSha: args[args.indexOf('--source-sha') + 1]});
        return {code: 0, stdout: JSON.stringify({ok: true, runtime: r.id, previous: r.previous}), stderr: ''};
      }
      if (args[0] === 'rollback') { if (rollbackFail) return {code: 1, stdout: '{"ok":false}', stderr: 'refused'}; rollbackRelease(env.roots.install.runtimeRoot, args[args.indexOf('--to') + 1]); return {code: 0, stdout: '{"ok":true}', stderr: ''}; }
      return {code: 2, stdout: '', stderr: 'unexpected'};
    },
    probe: async (port, route) => { const hit = CD_HEALTH.find(([r]) => encodeURI(r) === route); return probeFail?.(route) ? 500 : hit[1]; },
    sleep: async () => {},
  };
}

const args = env => ({config: env.config, link: env.link, legacyLink: env.legacyLink});

test('CD 健檢路由：不含尚未發布的 oauth 頁，保留地圖登入、私稿 404 與遊戲探針', () => {
  const routes = CD_HEALTH.map(([r]) => r);
  assert.ok(!routes.some(r => r.startsWith('/invest-class/oauth/')));
  for (const r of ['/industry-map/', '/invest-class/presenter-sync/notes-private.json', '/invest-class/game-929/real-v2/api/state', '/invest-class/api/pen-game/state']) assert.ok(routes.includes(r), r);
});

test('cutover：舊 $CODE 改指 runtime_root/current，執行版重打包、五個服務都換新 pid，健檢通過', async () => {
  const env = await setup();
  const sys = fakeSystem(env);
  const beforeRuntime = currentId(env.roots.install.runtimeRoot);
  const before = {...sys.pidMap};
  const r = cutover({...args(env), releaseDir: env.boot}, sys);
  assert.equal(fs.readlinkSync(env.legacyLink), env.link);
  assert.equal(fs.readlinkSync(env.link), env.boot);
  assert.equal(r.previousRuntime, beforeRuntime);
  assert.notEqual(currentId(env.roots.install.runtimeRoot), beforeRuntime);
  assert.deepEqual(sys.calls.kick.sort(), [...UNITS].sort());
  for (const u of UNITS) assert.notEqual(sys.pidMap[u], before[u]);
  assert.equal(readCdState(env.runtimeRoot).legacyPrevious, env.legacyOld);
  assert.equal((await healthcheck({...args(env), attempts: 1}, sys)).sha, SHA_A);
  assert.throws(() => cutover({...args(env), releaseDir: env.boot}, sys), {code: 'already_cut_over'});
});

test('切換點還沒做：preflight／activate 都拒絕，連結與執行版不動', async () => {
  const env = await setup();
  const sys = fakeSystem(env);
  const rt = currentId(env.roots.install.runtimeRoot);
  assert.throws(() => preflight(args(env), sys), {code: 'cutover_pending'});
  assert.throws(() => activate({...args(env), releaseDir: env.relB}, sys), {code: 'cutover_pending'});
  assert.equal(fs.readlinkSync(env.legacyLink), env.legacyOld);
  assert.equal(fs.lstatSync(env.link, {throwIfNoEntry: false}), undefined);
  assert.equal(currentId(env.roots.install.runtimeRoot), rt);
  assert.deepEqual(sys.calls.kick, []);
});

test('activate 新版 → 健檢通過；rollback 把程式與執行版都退回前版、服務再換新 pid', async () => {
  const env = await setup();
  const sys = fakeSystem(env);
  cutover({...args(env), releaseDir: env.boot}, sys);
  assert.equal(preflight(args(env), sys).ok, true);
  const bootRuntime = currentId(env.roots.install.runtimeRoot);
  const r = activate({...args(env), releaseDir: env.relB}, sys);
  assert.equal(fs.readlinkSync(env.link), env.relB);
  assert.equal(r.previousRuntime, bootRuntime);
  assert.notEqual(currentId(env.roots.install.runtimeRoot), bootRuntime, '執行版換成新版打包');
  assert.equal(sys.calls.siteTool.at(-1)[0], env.relB, '用新版程式打包');
  assert.equal((await healthcheck({...args(env), attempts: 1}, sys)).sha, SHA_B);
  const pidsB = {...sys.pidMap};
  const back = rollback({...args(env), target: env.boot}, sys);
  assert.equal(back.rolledBackFrom, env.relB);
  assert.equal(fs.readlinkSync(env.link), env.boot);
  assert.equal(currentId(env.roots.install.runtimeRoot), bootRuntime);
  for (const u of UNITS) assert.notEqual(sys.pidMap[u], pidsB[u]);
  assert.equal((await healthcheck({...args(env), attempts: 1}, sys)).sha, SHA_A);
});

test('盤面不相容：activate 退回連結、不重啟服務；之後 cd_puller 的 rollback 是空操作', async () => {
  const env = await setup();
  cutover({...args(env), releaseDir: env.boot}, fakeSystem(env));
  const sys = fakeSystem(env, {incompatible: true});
  const rt = currentId(env.roots.install.runtimeRoot);
  assert.throws(() => activate({...args(env), releaseDir: env.relB}, sys), {code: 'state_incompatible'});
  assert.equal(fs.readlinkSync(env.link), env.boot);
  assert.equal(currentId(env.roots.install.runtimeRoot), rt);
  assert.deepEqual(sys.calls.kick, []);
  const back = rollback({...args(env), target: env.boot}, sys);
  assert.equal(back.restarted, false);
  assert.deepEqual(sys.calls.kick, []);
  assert.equal((await healthcheck({...args(env), attempts: 1}, sys)).sha, SHA_A, 'rollback 後健檢不要求換 pid');
});

test('重啟失敗：activate 把執行版與連結退回前版、再重啟一次，回 kickstart_failed', async () => {
  const env = await setup();
  cutover({...args(env), releaseDir: env.boot}, fakeSystem(env));
  const sys = fakeSystem(env, {kickFail: (unit, n) => unit === 'pen-game' && n <= UNITS.length});
  const rt = currentId(env.roots.install.runtimeRoot);
  assert.throws(() => activate({...args(env), releaseDir: env.relB}, sys), {code: 'kickstart_failed'});
  assert.equal(fs.readlinkSync(env.link), env.boot);
  assert.equal(currentId(env.roots.install.runtimeRoot), rt);
  assert.equal(sys.calls.kick.length, UNITS.length * 2);
  assert.equal(readCdState(env.runtimeRoot).phase, 'reverted');
});

test('健檢：探針失敗、pid 沒換、埠被別的行程佔都不算過', async () => {
  const env = await setup();
  const sys = fakeSystem(env);
  cutover({...args(env), releaseDir: env.boot}, sys);
  await assert.rejects(healthcheck({...args(env), attempts: 2}, {...sys, probe: async () => 500}), {code: 'health_failed'});
  await assert.rejects(healthcheck({...args(env), attempts: 1}, fakeSystem(env, {staleListener: true})), {code: 'health_failed'});
  const state = readCdState(env.runtimeRoot);
  fs.writeFileSync(path.join(env.runtimeRoot, STATE_FILE), JSON.stringify({...state, oldPids: {...sys.pidMap}}));
  await assert.rejects(healthcheck({...args(env), attempts: 1}, sys), {code: 'health_failed'});
});

test('release 目錄名與 runtime.json 對不上、或不在 runtime_root/releases 下都拒絕', async () => {
  const env = await setup();
  const wrong = fakeRelease(path.join(env.runtimeRoot, 'releases', SHA_B.replace(/b$/, 'd')), SHA_B);
  assert.throws(() => releaseInfo(wrong, env.link), {code: 'release_name_mismatch'});
  assert.throws(() => releaseInfo(env.legacyOld, env.link), {code: 'release_outside_root'});
  assert.throws(() => cutover({...args(env), releaseDir: env.relB}, fakeSystem(env)), {code: 'cutover_needs_bootstrap_release'});
});

test('deploy/cd.json：v2 正式分支、CI 必要檢查、12/14–12/21 禁止窗、命令都走固定 node 與 cd-release', () => {
  const c = JSON.parse(fs.readFileSync(path.join(CODE_ROOT, 'deploy/cd.json'), 'utf8'));
  assert.equal(c.schema, 'jcv.cd-contract/v1');
  assert.equal(c.repo, 'qw2811569/jcv-courses-v2');
  assert.equal(c.release_branch, 'migration/standalone-20261007');
  assert.deepEqual(c.required_checks, ['quick-checks', 'games-node20']);
  const w = c.blackout_windows.find(x => x.kind === 'once');
  assert.ok(Date.parse(w.start_iso) <= Date.parse('2026-12-16T00:00:00+08:00') && Date.parse(w.end_iso) >= Date.parse('2026-12-20T23:59:00+08:00'));
  assert.ok(['deploy/cd.json', 'scripts/course-live/site/cd-release.mjs', 'scripts/course-live/site/adapter.py', 'scripts/course-live/site/lock_verify.py'].every(x => c.manual_gate_paths.includes(x)));
  assert.equal(c.components.length, 1);
  const comp = c.components[0];
  assert.equal(comp.runtime_root, '/Volumes/JCV-Projects/runtime/jcv-courses-v2/course-site');
  for (const phase of ['preflight', 'prepare_release', 'activate', 'healthcheck', 'rollback']) {
    for (const argv of comp[phase]) {
      assert.ok(path.isAbsolute(argv[0]), phase);
      for (const token of argv) for (const m of token.matchAll(/\{([a-z_]+)\}/g)) assert.ok(['sha', 'release_dir', 'prev_release_dir', 'runtime_root', 'source_dir', 'current_link'].includes(m[1]), m[1]);
    }
  }
  assert.ok(comp.activate[0].includes('{release_dir}/scripts/course-live/site/cd-release.mjs'));
  assert.ok(comp.rollback[0].includes('{prev_release_dir}/scripts/course-live/site/cd-release.mjs'));
  for (const p of comp.path_filters) assert.ok(!p.startsWith('/') && !p.includes('industry-map'), p);
});

test('CLI：路徑不是絕對正規路徑就回 bad_request（exit 1、一行 JSON），不碰 launchd', () => {
  const r = spawnSync(process.execPath, [path.join(CODE_ROOT, 'scripts/course-live/site/cd-release.mjs'), 'preflight', '--config', 'etc/site-install.json', '--link', '/x/current', '--legacy-link', '/y/current'], {encoding: 'utf8'});
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).error, 'bad_request');
});

test('uncutover：CD 換過版之後仍能把舊 $CODE 指回切換前那版、執行版回切換前，服務重啟', async () => {
  const env = await setup();
  const sys = fakeSystem(env);
  const original = currentId(env.roots.install.runtimeRoot);
  cutover({...args(env), releaseDir: env.boot}, sys);
  activate({...args(env), releaseDir: env.relB}, sys);
  const kicks = sys.calls.kick.length;
  const r = uncutover(args(env), sys);
  assert.equal(fs.readlinkSync(env.legacyLink), env.legacyOld);
  assert.equal(r.runtime, original);
  assert.equal(currentId(env.roots.install.runtimeRoot), original);
  assert.equal(sys.calls.siteTool.at(-1)[0], env.legacyOld, '用舊版程式回退執行版');
  assert.equal(sys.calls.kick.length - kicks, UNITS.length);
  assert.throws(() => uncutover(args(env), sys), {code: 'not_cut_over'});
  assert.throws(() => preflight(args(env), sys), {code: 'cutover_pending'});
});

test('重啟後退回也失敗：不標 reverted；cd_puller 的 rollback 會重試執行版退回與重啟', async () => {
  const env = await setup();
  cutover({...args(env), releaseDir: env.boot}, fakeSystem(env));
  const bootRuntime = currentId(env.roots.install.runtimeRoot);
  const sys = fakeSystem(env, {kickFail: unit => unit === 'pen-game', rollbackFail: true});
  assert.throws(() => activate({...args(env), releaseDir: env.relB}, sys), {code: 'kickstart_failed'});
  const st = readCdState(env.runtimeRoot);
  assert.equal(st.phase, 'revert_failed');
  assert.equal(fs.readlinkSync(env.link), env.boot);
  assert.notEqual(currentId(env.roots.install.runtimeRoot), bootRuntime, '執行版退回失敗、仍是新版');
  const ok = fakeSystem(env);
  const back = rollback({...args(env), target: env.boot}, ok);
  assert.notEqual(back.restarted, false);
  assert.equal(currentId(env.roots.install.runtimeRoot), bootRuntime);
  assert.deepEqual(ok.calls.kick.sort(), [...UNITS].sort());
});

test('rollback：執行版退不回去回 runtime_rollback_failed；人工退到更早版本改用該版程式重打包', async () => {
  const env = await setup();
  cutover({...args(env), releaseDir: env.boot}, fakeSystem(env));
  activate({...args(env), releaseDir: env.relB}, fakeSystem(env));
  const bRuntime = currentId(env.roots.install.runtimeRoot);
  assert.throws(() => rollback({...args(env), target: env.boot}, fakeSystem(env, {rollbackFail: true})), {code: 'runtime_rollback_failed'});
  assert.equal(fs.readlinkSync(env.link), env.boot);
  assert.equal(readCdState(env.runtimeRoot).phase, 'rollback_failed');
  await assert.rejects(healthcheck({...args(env), attempts: 1}, fakeSystem(env)), {code: 'cd_state_not_done'});
  // 原因排除後重跑同一條 rollback：執行版真的退回，健檢通過。
  const retry = fakeSystem(env);
  rollback({...args(env), target: env.boot}, retry);
  assert.notEqual(currentId(env.roots.install.runtimeRoot), bRuntime);
  assert.equal(readCdState(env.runtimeRoot).phase, 'rolled_back');
  assert.equal((await healthcheck({...args(env), attempts: 1}, retry)).sha, SHA_A);
  const relC = fakeRelease(path.join(env.runtimeRoot, 'releases', 'd'.repeat(40)), 'd'.repeat(40));
  const sys = fakeSystem(env);
  const before = currentId(env.roots.install.runtimeRoot);
  rollback({...args(env), target: relC}, sys);
  assert.equal(sys.calls.siteTool.at(-1)[0], relC);
  assert.equal(sys.calls.siteTool.at(-1)[1], 'runtime');
  assert.notEqual(currentId(env.roots.install.runtimeRoot), before);
});
