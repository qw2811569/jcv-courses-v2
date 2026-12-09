import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CODE_ROOT, DEFAULT_OPS_LOCK_PATH, loadInstallConfig, loadSiteConfig, servicePort, SITE_DIR} from '../config.mjs';
import {addCredential, credentialsPath, removeCredential} from '../credentials.mjs';
import {createGateway} from '../gateway.mjs';
import {renderPlist, UNITS} from '../launchd.mjs';
import {publish, qr, QR_DIR} from '../publish.mjs';
import {qrMatrix, qrPng} from '../qr.mjs';
import {currentId, previousId, publishRelease, readJournal, readState, recover, rollback, servedDir, setFaultHook} from '../release.mjs';
import {rewriteLegacyUrls} from '../rewrite.mjs';
import {packageRuntime} from '../runtime.mjs';
import {startService} from '../services.mjs';
import {HEALTH, health, runOp} from '../site-tool.mjs';
import {allowPublishInThisProcess, basic, close, commitAll, git, gitHead, listen, makeRoots, PUBLIC_HOST, request, seedContent, site, writeBuild} from './helpers.mjs';

// 合成「重新 build」：成品內容不變，收據改綁目前 HEAD。
function rebuildAll(root) {
  for (const target of fs.readdirSync(path.join(root, 'live-build'))) {
    const receipt = JSON.parse(fs.readFileSync(path.join(root, 'live-build', target, 'build-receipt.json'), 'utf8'));
    writeBuild(root, target, Object.fromEntries(receipt.artifacts.map(a => [path.basename(a.path), fs.readFileSync(path.join(root, a.path))])));
  }
}

allowPublishInThisProcess();

const PRIVATE = [/奎叔完整備課/, /notes-private/, /課堂主稿/, /\.md$/, /完整備課網站驗收\//, /\/archive\//, /frozen-inputs\//, /\.env/, /podcast\//, /stock-reports\//];
const ADAPTER = path.join(SITE_DIR, 'adapter.py');

test('route table: only listed public pages, no private sources, QR only to public student pages', () => {
  for (const entry of site.publish['course-public']) {
    const from = entry.source ?? entry.trusted ?? `live-build/${entry.build.target}/${entry.build.file}`;
    assert.ok(!PRIVATE.some(re => re.test(from) || re.test(entry.path)), from);
    if (entry.source || entry.trusted) assert.ok(fs.statSync(path.join(CODE_ROOT, from)).isFile(), from);
    assert.ok(!/929/.test(entry.path), `9/29 pages need per-page approval: ${entry.path}`);
    // 內容根來的頁面一律 sandbox（無 allow-same-origin）；只有受信程式的一支筆頁用自己的 CSP。
    const route = site.routes.get(`GET ${entry.path}`);
    if (entry.path.endsWith('.html')) assert.equal(route.csp, entry.trusted ? entry.csp : site.contentSandboxCsp, entry.path);
  }
  assert.ok(!/allow-same-origin/.test(site.contentSandboxCsp));
  assert.deepEqual(Object.keys(site.qr).sort(), ['after-class', 'course-hub', 'game-929-player', 'game-929-v2-player']);
  assert.equal(site.deckQr.afterClass, null);
  const keys = [...site.routes.keys()];
  assert.ok(!keys.some(key => /\/(live|real)(\/|$)/.test(key.split(' ')[1])), 'live/real modes stay unexposed');
  assert.ok(!keys.some(key => key.endsWith('/')) || keys.filter(key => key.endsWith('/')).every(key => site.routes.get(key).kind !== 'static'));
  assert.equal(site.routes.get('GET /invest-class/presenter-sync/deck.html').access, 'login');
  assert.equal(site.routes.get('GET /invest-class/materials/pen-game-control.html').access, 'login');
  assert.equal(site.routes.get('POST /invest-class/api/pen-game/action').access, 'login');
  assert.equal(site.routes.get('GET /invest-class/api/pen-game/state').upstreamPath, '/api/pen-game/state');
  for (const key of keys) assert.match(key.split(' ')[1], /^\/(invest-class|industry-map)(\/|$)/, key);
  assert.equal(site.routes.get('GET /industry-map/').access, 'login');
  for (const route of Object.values(site.qr)) {
    assert.equal(site.routes.get(`GET ${route}`).access, 'public');
    assert.ok(!/host\.html|control|presenter-sync|industry-map/.test(route), route);
  }
});

test('legacy URL rewrite only touches paths the new site serves publicly', () => {
  const input = 'a https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/player.html b 34-80-207-76.sslip.io/invest-class/materials/after-class.html c https://34-80-207-76.sslip.io/invest-class/course/ d https://34-80-207-76.sslip.io/invest-class/materials/pen-game-control.html e https://34-80-207-76.sslip.io/invest-class/materials/after-class-929.html f https://34-80-207-76.sslip.io/invest-class/materials/招生簡章-2026-09-20.pdf';
  const {text, stats} = rewriteLegacyUrls(input, site);
  assert.match(text, /a https:\/\/mac-mini\.taila0e378\.ts\.net\/invest-class\/game-929\/real-v2\/player\.html/);
  assert.match(text, /b mac-mini\.taila0e378\.ts\.net\/invest-class\/materials\/after-class\.html/);
  assert.match(text, /c https:\/\/34-80-207-76\.sslip\.io\/invest-class\/course\//);
  assert.match(text, /d https:\/\/34-80-207-76\.sslip\.io\/invest-class\/materials\/pen-game-control\.html/);
  assert.match(text, /e https:\/\/34-80-207-76\.sslip\.io\/invest-class\/materials\/after-class-929\.html/, 'unapproved 9/29 page keeps its historical URL');
  assert.match(text, /f https:\/\/mac-mini\.taila0e378\.ts\.net\/invest-class\/materials\/brochure-2026-09-20\.pdf/);
  assert.deepEqual(stats, {replaced: 3, kept: 3});
});

test('QR encoder is deterministic and PNG is well formed', () => {
  const url = `${site.publicOrigin}/invest-class/game-929/real-v2/player.html`;
  assert.deepEqual(qrMatrix(url), qrMatrix(url));
  const png = qrPng(url);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.throws(() => qrMatrix('http://example.com/'), /https/);
});

test('publish: allowlisted files only, legacy URLs replaced, failure keeps the previous release', async () => {
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  const first = publish(site, roots.install, 'course-public', roots.dirs.content);
  assert.ok(!first.public_paths.some(p => /929/.test(p)));
  assert.ok(!first.public_paths.includes('/invest-class/materials/pen-game-control.html'));
  assert.ok(first.artifacts.includes('live-build/student-pages/course-hub.html') && !first.artifacts.some(a => a.endsWith('分享教材/course-hub.html')));
  const current = fs.realpathSync(path.join(roots.dirs.public, 'current'));
  const listed = JSON.parse(fs.readFileSync(path.join(current, 'release.json'), 'utf8')).files.map(file => file.path);
  assert.equal(listed.length, site.publish['course-public'].length);
  assert.ok(!listed.some(file => PRIVATE.some(re => re.test(file))));
  const hub = fs.readFileSync(path.join(current, 'invest-class/materials/course-hub.html'), 'utf8');
  assert.ok(hub.includes('https://mac-mini.taila0e378.ts.net/invest-class/game-929/real-v2/player.html'));
  assert.ok(!hub.includes('https://34-80-207-76.sslip.io/invest-class/game-929/real-v2/player.html'));
  const firstId = currentId(roots.dirs.public);

  assert.ok(!hub.includes('stale-source-page'), 'reads the build, never the old source page');
  // 中文 PDF 舊網址 → 新站 ASCII 路徑
  assert.ok(hub.includes('https://mac-mini.taila0e378.ts.net/invest-class/materials/brochure-2026-09-20.pdf'));
  assert.equal(fs.readFileSync(path.join(current, 'invest-class/materials/brochure-2026-09-20.pdf')).subarray(0, 5).toString(), '%PDF-');

  // 重新 build（合成）再發布 → 新版生效，上一版保留。
  const hubBuilt = fs.readFileSync(path.join(roots.dirs.content, 'live-build/student-pages/course-hub.html'), 'utf8') + '\n<!-- jc121 edit -->\n';
  const valuation = fs.readFileSync(path.join(roots.dirs.content, 'live-build/student-pages/valuation-ai-ccl.html'));
  writeBuild(roots.dirs.content, 'student-pages', {'course-hub.html': Buffer.from(hubBuilt), 'valuation-ai-ccl.html': valuation});
  publish(site, roots.install, 'course-public', roots.dirs.content);
  const secondId = currentId(roots.dirs.public);
  assert.notEqual(secondId, firstId);
  assert.equal(readState(roots.dirs.public).previous, firstId);

  // 缺檔：失敗、current 不動、沒有殘留 staging。
  const arrival = path.join(roots.dirs.content, 'lecture/新手投資講座/分享教材/arrival.html');
  const saved = fs.readFileSync(arrival);
  fs.rmSync(arrival);
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'source_uncommitted', 'uncommitted change is never published');
  commitAll(roots.dirs.content, 'delete arrival');
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'missing_source');
  assert.equal(currentId(roots.dirs.public), secondId);
  assert.deepEqual(fs.readdirSync(roots.dirs.public).filter(name => name.startsWith('.staging')), []);

  // symlink 來源：拒絕（不能把私人檔掛成公開檔名）。
  fs.symlinkSync(path.join(roots.dirs.content, 'lecture/新手投資講座/奎叔完整備課-2026-09-15.html'), arrival);
  commitAll(roots.dirs.content, 'symlink arrival');
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'unsafe_source');
  fs.rmSync(arrival); fs.writeFileSync(arrival, saved);
  commitAll(roots.dirs.content, 'restore arrival');
  // 來源前進了、成品還是舊提交建的 → rebuild_required，並記下要重建的目標
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'rebuild_required');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(roots.dirs.public, 'last-publish.json'), 'utf8')).rebuildTargets, ['materials-920', 'student-pages']);
  rebuildAll(roots.dirs.content);
  assert.equal(currentId(roots.dirs.public), secondId);

  // build 成品不合：收據 sha 不符、未對上提交、收據自稱 private、成品不見 → 各自失敗，舊版照常，不退回讀舊來源頁。
  const builtDir = path.join(roots.dirs.content, 'live-build/student-pages');
  const receiptFile = path.join(builtDir, 'build-receipt.json');
  const goodReceipt = fs.readFileSync(receiptFile);
  fs.appendFileSync(path.join(builtDir, 'course-hub.html'), 'tamper');
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'build_mismatch');
  writeBuild(roots.dirs.content, 'student-pages', {'course-hub.html': Buffer.from(hubBuilt), 'valuation-ai-ccl.html': valuation}, {matches: false});
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'build_rejected');
  writeBuild(roots.dirs.content, 'student-pages', {'course-hub.html': Buffer.from(hubBuilt), 'valuation-ai-ccl.html': valuation}, {audience: 'private'});
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'build_rejected');
  fs.rmSync(builtDir, {recursive: true});
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'missing_build');
  writeBuild(roots.dirs.content, 'student-pages', {'course-hub.html': Buffer.from(hubBuilt), 'valuation-ai-ccl.html': valuation});
  assert.ok(fs.readFileSync(receiptFile).length > 0 && goodReceipt.length > 0);
  // 收據多列一個 public 成品也不會被發布（公開只看受信清單）
  writeBuild(roots.dirs.content, 'student-pages', {'course-hub.html': Buffer.from(hubBuilt), 'valuation-ai-ccl.html': valuation, 'extra-secret.html': Buffer.from('x')});
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).code, 0);
  const listedNow = JSON.parse(fs.readFileSync(path.join(fs.realpathSync(path.join(roots.dirs.public, 'current')), 'release.json'), 'utf8')).files.map(f => f.path);
  assert.ok(!listedNow.some(f => f.includes('extra-secret')));
  // 內容與 secondId 相同：同一秒會沿用同一版，不同秒是內容相同的新版；兩種都只服務同一份內容。
  if (currentId(roots.dirs.public) !== secondId) rollback(roots.dirs.public, secondId);
  assert.equal(currentId(roots.dirs.public), secondId);

  // 別的內容根、未知 target、build：固定錯誤碼。
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.private}).body.error, 'content_root_mismatch');
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'everything', contentRoot: roots.dirs.content}).body.error, 'unknown_target');
  assert.equal(runOp({config: roots.configFile, op: 'build', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'unsupported_op');

  // 回退到上一版。
  rollback(roots.dirs.public, firstId);
  assert.equal(currentId(roots.dirs.public), firstId);

  // 同時發布：活著的持有者 → busy；遺留鎖（程序已不在）→ 搬開保留後照常發布。
  const lock = path.join(roots.dirs.public, '.lock');
  fs.mkdirSync(lock); fs.writeFileSync(path.join(lock, 'owner'), String(process.pid));
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body.error, 'busy');
  assert.equal(currentId(roots.dirs.public), firstId);
  fs.writeFileSync(path.join(lock, 'owner'), '999999');
  assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).code, 0);
  assert.ok(fs.readdirSync(roots.dirs.public).some(name => name.startsWith('.lock.stale-')));
  assert.ok(!fs.existsSync(lock));
});

test('qr op writes SVG+PNG inside content root and refuses a symlinked output dir', async () => {
  const roots = await makeRoots();
  const ok = qr(site, roots.install, 'game-929-v2-player', roots.dirs.content);
  assert.deepEqual(ok.public_paths, ['/invest-class/game-929/real-v2/player.html']);
  for (const rel of ok.artifacts) assert.ok(fs.statSync(path.join(roots.dirs.content, rel)).size > 100);
  assert.equal(runOp({config: roots.configFile, op: 'qr', target: 'host', contentRoot: roots.dirs.content}).body.error, 'unknown_target');
  fs.rmSync(path.join(roots.dirs.content, 'site-output'), {recursive: true});
  fs.symlinkSync(roots.dirs.public, path.join(roots.dirs.content, 'site-output'));
  assert.equal(runOp({config: roots.configFile, op: 'qr', target: 'course-hub', contentRoot: roots.dirs.content}).body.error, 'unsafe_output');
  assert.equal(fs.readdirSync(roots.dirs.public).length, 0);
  assert.equal(QR_DIR, 'site-output/qr');
});

function adapter(input, env = {}) {
  const run = spawnSync('python3', [ADAPTER], {input, env: {PATH: process.env.PATH, HOME: process.env.HOME, ...env}, encoding: 'utf8'});
  return {code: run.status, body: JSON.parse(run.stdout), stderr: run.stderr};
}

test('adapter.py: strict stdin/stdout/exit contract', async t => {
  if (spawnSync('python3', ['--version']).status !== 0) return t.skip('python3 missing');
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  const env = {JCV_COURSE_SITE_CONFIG: roots.configFile};
  const req = (extra = {}) => JSON.stringify({version: 1, op: 'publish', target: 'course-public', content_root: roots.dirs.content, ...extra});
  assert.deepEqual(adapter('not json', env), {code: 1, body: {ok: false, error: 'bad_request'}, stderr: ''});
  assert.equal(adapter(JSON.stringify({version: 1, op: 'publish', target: 'course-public', content_root: roots.dirs.content, command: 'rm -rf /'}), env).body.error, 'bad_request');
  assert.equal(adapter(req({version: 2}), env).body.error, 'bad_request');
  assert.equal(adapter(req({op: 'build'}), env).body.error, 'unsupported_op');
  assert.equal(adapter(req({target: '../x'}), env).body.error, 'unknown_target');
  assert.equal(adapter(req(), {JCV_COURSE_SITE_CONFIG: path.join(roots.base, 'missing.json')}).body.error, 'not_installed');
  // 直接呼叫 adapter 發布：沒有可信的 Ops 受鎖交接 → 拒絕、不切版
  const direct = adapter(req(), env);
  assert.deepEqual([direct.code, direct.body], [1, {ok: false, error: 'not_via_ops_lock'}]);
  assert.equal(currentId(roots.dirs.public), null);
  const q = adapter(req({op: 'qr', target: 'game-929-v2-player'}), env);
  assert.deepEqual(q.body, {ok: true, artifacts: ['site-output/qr/game-929-v2-player.svg', 'site-output/qr/game-929-v2-player.png'], public_paths: ['/invest-class/game-929/real-v2/player.html']});
  const bad = adapter(req({op: 'qr', target: 'course-hub', content_root: roots.dirs.private}), env);
  assert.deepEqual([bad.code, bad.body], [1, {ok: false, error: 'content_root_mismatch'}]);
  // lock_fd 只收 publish；qr 帶它就是不合法輸入
  assert.equal(adapter(req({op: 'qr', target: 'course-hub', lock_fd: 5}), env).body.error, 'bad_request');
  // adapter.py 預設路徑對齊 SSD runtime，不再指向舊內碟 app 目錄
  const defaultCfgProbe = spawnSync('python3', ['-c', `import importlib.util;s=importlib.util.spec_from_file_location('a',${JSON.stringify(ADAPTER)});m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(m.DEFAULT_SITE_CONFIG)`], {encoding: 'utf8'});
  assert.equal(defaultCfgProbe.stdout.trim(), '/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json');
  // loadInstallConfig 驗證 opsLockPath：省略時用 SSD 預設值，相對路徑或落在 contentRoot 內則拒絕
  const rawInstall = JSON.parse(fs.readFileSync(roots.configFile, 'utf8'));
  const omitCfg = path.join(roots.dirs.etc, 'omit-lock.json');
  const {opsLockPath: _dropped, ...withoutLock} = rawInstall;
  fs.writeFileSync(omitCfg, JSON.stringify(withoutLock));
  assert.equal(loadInstallConfig(omitCfg).opsLockPath, DEFAULT_OPS_LOCK_PATH);
  for (const badLock of ['/', 'relative/global.lock', path.join(roots.dirs.content, 'global.lock')]) {
    const badCfg = path.join(roots.dirs.etc, 'bad-lock.json');
    fs.writeFileSync(badCfg, JSON.stringify({...rawInstall, opsLockPath: badLock}));
    assert.throws(() => loadInstallConfig(badCfg), /opsLockPath/);
  }
  const linkDir = path.join(roots.base, 'lock-link');
  fs.symlinkSync(roots.dirs.content, linkDir);
  const linkCfg = path.join(roots.dirs.etc, 'link-lock.json');
  fs.writeFileSync(linkCfg, JSON.stringify({...rawInstall, opsLockPath: path.join(linkDir, 'global.lock')}));
  assert.throws(() => loadInstallConfig(linkCfg), /opsLockPath/);
});

test('adapter.py passes the publish release_id through unchanged; qr keeps its old success shape', async t => {
  if (spawnSync('python3', ['--version']).status !== 0) return t.skip('python3 missing');
  const roots = await makeRoots();
  const stubDir = path.join(roots.base, 'stub');
  fs.mkdirSync(stubDir);
  const stub = path.join(stubDir, 'site-tool.mjs');
  const install = path.join(roots.dirs.etc, 'stub-install.json');
  fs.writeFileSync(install, JSON.stringify({node: process.execPath}));
  const run = (reply, op = 'publish', code = 0) => {
    fs.writeFileSync(stub, `process.stdout.write(${JSON.stringify(JSON.stringify(reply))} + '\\n'); process.exit(${code});`);
    const py = `import importlib.util,json,sys\nspec=importlib.util.spec_from_file_location('a',${JSON.stringify(ADAPTER)})\nm=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)\nm.TOOL=${JSON.stringify(stub)}\nm.verify_inherited_lock=lambda fd,p: None\nimport os\nfd=os.open('/dev/null',os.O_RDONLY)\nreq={'version':1,'op':${JSON.stringify(op)},'target':'course-public' if ${JSON.stringify(op)}=='publish' else 'course-hub','content_root':'/x'}\nif req['op']=='publish': req['lock_fd']=fd\ncode,body=m.handle(json.dumps(req).encode())\nprint(json.dumps([code,body]))`;
    return JSON.parse(spawnSync('python3', ['-c', py], {env: {PATH: process.env.PATH, HOME: process.env.HOME, JCV_COURSE_SITE_CONFIG: install}, encoding: 'utf8'}).stdout);
  };
  const ok = {ok: true, artifacts: ['live-build/student-pages/course-hub.html'], public_paths: ['/invest-class/materials/course-hub.html'], release_id: '20261203T010203Z-0123456789ab'};
  assert.deepEqual(run(ok), [0, ok], 'same release_id, unchanged');
  assert.deepEqual(run({...ok, release_id: ''}), [1, {ok: false, error: 'bad_tool_output'}]);
  assert.deepEqual(run({ok: true, artifacts: [], public_paths: []}), [1, {ok: false, error: 'bad_tool_output'}], 'publish success without release_id is not accepted');
  const qrOk = {ok: true, artifacts: ['site-output/qr/course-hub.svg', 'site-output/qr/course-hub.png'], public_paths: ['/invest-class/materials/course-hub.html']};
  assert.deepEqual(run(qrOk, 'qr'), [0, qrOk]);
  assert.deepEqual(run({...qrOk, release_id: 'x'}, 'qr'), [1, {ok: false, error: 'bad_tool_output'}], 'qr shape unchanged');
});

test('every non-handover publish entry refuses to switch: in-process, site-tool CLI, adapter, public rollback CLI', async () => {
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  const first = runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content});
  assert.equal(first.code, 0);
  assert.equal(first.body.release_id, currentId(roots.dirs.public), 'release_id is the version this publish produced');
  const live = [currentId(roots.dirs.public), previousId(roots.dirs.public)];
  allowPublishInThisProcess(false);
  try {
    assert.throws(() => publish(site, roots.install, 'course-public', roots.dirs.content), {code: 'not_via_ops_lock'});
    assert.deepEqual(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).body, {ok: false, error: 'not_via_ops_lock'});
  } finally { allowPublishInThisProcess(true); }
  const cli = (...args) => { const r = spawnSync(process.execPath, [path.join(SITE_DIR, 'site-tool.mjs'), ...args], {encoding: 'utf8'}); return {code: r.status, body: JSON.parse(r.stdout)}; };
  assert.deepEqual(cli('op', '--config', roots.configFile, '--op', 'publish', '--target', 'course-public', '--content-root', roots.dirs.content), {code: 1, body: {ok: false, error: 'not_via_ops_lock'}});
  const pub = cli('rollback', '--config', roots.configFile, '--root', 'public');
  assert.deepEqual([pub.code, pub.body.error], [1, 'not_via_ops_lock']);
  const viaAdapter = spawnSync('python3', [ADAPTER], {input: JSON.stringify({version: 1, op: 'publish', target: 'course-public', content_root: roots.dirs.content}), env: {PATH: process.env.PATH, HOME: process.env.HOME, JCV_COURSE_SITE_CONFIG: roots.configFile}, encoding: 'utf8'});
  assert.deepEqual([viaAdapter.status, JSON.parse(viaAdapter.stdout)], [1, {ok: false, error: 'not_via_ops_lock'}]);
  assert.deepEqual([currentId(roots.dirs.public), previousId(roots.dirs.public)], live, 'served version and rollback target unchanged');
  assert.equal(JSON.parse(fs.readFileSync(path.join(roots.dirs.public, 'last-publish.json'), 'utf8')).error, 'not_via_ops_lock');
});

test('launchd plists: five labels, loopback services, no secrets', async () => {
  const roots = await makeRoots();
  for (const unit of UNITS) {
    const plist = renderPlist(unit, site, roots.install, roots.configFile);
    assert.match(plist, new RegExp(`<string>tw\\.jcv\\.course-site\\.${unit}</string>`));
    assert.ok(!plist.includes(roots.secrets.host) && !plist.includes(roots.secrets.invite) && !/HOST_TOKEN|PRESENTER_INVITE/.test(plist));
    if (process.platform === 'darwin') {
      const file = path.join(roots.dirs.etc, `${unit}.plist`);
      fs.writeFileSync(file, plist);
      assert.equal(spawnSync('/usr/bin/plutil', ['-lint', file]).status, 0, unit);
    }
  }
});

test('gateway end to end: static, games, presenter, login gates, publish switch, rollback keeps state', async () => {
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  publish(site, roots.install, 'course-public', roots.dirs.content);
  packageRuntime(site, roots.install);
  addCredential(credentialsPath(roots.install), 'presenter', 'teacher', 'presenter-pass-123', site.realms);
  addCredential(credentialsPath(roots.install), 'host', 'host', 'host-pass-12345', site.realms);
  addCredential(credentialsPath(roots.install), 'industry-map', 'map', 'map-pass-123456', site.realms);
  const servers = [];
  try {
    for (const name of ['game-929', 'game-929-v2', 'pen-game', 'presenter-sync']) servers.push(await startService(name, site, roots.install));
    const gateway = createGateway({site, install: roots.install});
    await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
    servers.push(gateway);
    const gw = roots.ports.gateway;
    const get = (route, extra = {}) => request(gw, {path: encodeURI(route), ...extra});

    // 只讀健康探針（與 HA 操作卡相同清單）
    const probe = await health(site, roots.install);
    assert.ok(probe.ok, JSON.stringify(probe.results.filter(r => !r.ok)));
    assert.equal(HEALTH.length, probe.results.length);

    // Host 不在清單 → 421；未列路徑／traversal／私人檔 → 404
    assert.equal((await get('/invest-class/materials/course-hub.html', {host: 'evil.example'})).status, 421);
    for (const route of ['/invest-class/materials/', '/invest-class/materials/classroom-929-route.html', '/invest-class/game-929/live/player.html', '/invest-class/game-929/real/player.html', '/invest-class/presenter-sync/notes-private.json', '/invest-class/materials/%2e%2e/release.json', '/release.json', '/invest-class/materials/course-hub.html/']) {
      assert.equal((await get(route)).status, 404, route);
    }
    assert.equal((await request(gw, {method: 'DELETE', path: '/invest-class/game-929/real-v2/api/state'})).status, 404);
    assert.equal((await get('/invest-class/game-929/real-v2')).headers.location, '/invest-class/game-929/real-v2/player.html');

    // v2 玩家加入：https origin 通過，跨站 origin 被原程式拒絕
    const origin = `https://${PUBLIC_HOST}`;
    const join = await request(gw, {method: 'POST', path: '/invest-class/game-929/real-v2/api/join', headers: {origin}, body: {nickname: '合成甲'}});
    assert.equal(join.status, 201, join.body.toString());
    const token = JSON.parse(join.body).token;
    assert.equal((await request(gw, {method: 'POST', path: '/invest-class/game-929/real-v2/api/join', headers: {origin: 'https://evil.example'}, body: {nickname: '合成乙'}})).status, 403);
    const me = await get('/invest-class/game-929/real-v2/api/me', {headers: {authorization: `Bearer ${token}`}});
    assert.equal(me.status, 200);
    assert.equal((await get('/invest-class/game-929/real-v2/api/host', {headers: {authorization: 'Bearer wrong-token-wrong-token-wrong'}})).status, 403);
    assert.equal((await get('/invest-class/game-929/real-v2/api/host', {headers: {authorization: `Bearer ${roots.secrets.host}`}})).status, 200);
    // 動態 QR 依公開 Host＋https 產生
    const v2qr = (await get('/invest-class/game-929/real-v2/join-qr.svg')).body.toString();
    assert.match(v2qr, /^<svg/);
    // v1 執行版：新 QR、新短網址
    const v1proj = (await get('/invest-class/game-929/projection.html')).body.toString();
    assert.ok(v1proj.includes(`>${PUBLIC_HOST}<br>/invest-class/game-929/<`) && !v1proj.includes('sslip.io'));
    const v1join = await request(gw, {method: 'POST', path: '/invest-class/game-929/api/join', headers: {origin}, body: {nickname: '合成丙'}});
    assert.equal(v1join.status, 201);

    // 講者：頁面要登入；API 保留原房間驗證
    assert.equal((await get('/invest-class/presenter-sync/deck.html')).status, 401);
    assert.equal((await get('/invest-class/presenter-sync/deck.html', {headers: {authorization: basic('teacher', 'wrong-password-x')}})).status, 401);
    const deck = await get('/invest-class/presenter-sync/deck.html', {headers: {authorization: basic('teacher', 'presenter-pass-123')}});
    assert.equal(deck.status, 200);
    assert.ok(!deck.body.toString().includes('34-80-207-76.sslip.io'));
    const room = 'R'.repeat(42) + 'A', key = 'K'.repeat(42) + 'A';
    const ph = {'x-presenter-room': room, 'x-presenter-key': key, origin};
    assert.equal((await request(gw, {method: 'PUT', path: '/invest-class/presenter-sync/api/state', headers: ph, body: {slide: 2}})).status, 403);
    assert.equal((await request(gw, {method: 'PUT', path: '/invest-class/presenter-sync/api/state', headers: {...ph, 'x-presenter-invite': roots.secrets.invite}, body: {slide: 2}})).status, 200);
    assert.equal(JSON.parse((await get('/invest-class/presenter-sync/api/state', {headers: ph})).body).slide, 2);
    assert.equal((await get('/invest-class/presenter-sync/api/notes')).status, 403);

    // 一支筆：投影與狀態公開，主持台／控制 API 要登入
    assert.equal((await get('/invest-class/api/pen-game/state')).status, 200);
    assert.equal((await get('/invest-class/api/pen-game/control')).status, 401);
    assert.equal((await get('/invest-class/api/pen-game/control', {headers: {authorization: basic('host', 'host-pass-12345')}})).status, 200);
    assert.equal((await request(gw, {method: 'POST', path: '/invest-class/api/pen-game/action', headers: {origin}, body: {expectedRevision: 0, action: 'reset'}})).status, 401);
    const action = await request(gw, {method: 'POST', path: '/invest-class/api/pen-game/action', headers: {origin, authorization: basic('host', 'host-pass-12345')}, body: {expectedRevision: 0, action: 'setOpeningPrice', initialPrice: 1200}});
    assert.equal(action.status, 200, action.body.toString());
    assert.equal(JSON.parse((await get('/invest-class/api/pen-game/state')).body).currentPrice, 1200);
    for (const route of ['/api/pen-game/state', '/api/pen-game/control', '/api/pen-game/action']) assert.equal((await get(route)).status, 404, route);
    const projectionPage = (await get('/invest-class/materials/pen-market-game.html')).body.toString();
    assert.ok(projectionPage.includes("'/invest-class/api/pen-game/state'") && !projectionPage.includes("'/api/pen-game/state'"));
    const controlPage = (await get('/invest-class/materials/pen-game-control.html', {headers: {authorization: basic('host', 'host-pass-12345')}})).body.toString();
    assert.ok(controlPage.includes("'/invest-class/api/pen-game/control'") && controlPage.includes("'/invest-class/api/pen-game/action'") && !/'\/api\/pen-game\//.test(controlPage));
    assert.equal((await get('/invest-class/materials/pen-game-control.html', {headers: {authorization: basic('teacher', 'presenter-pass-123')}})).status, 401, 'realms are separate');

    // 內容根來的教材：sandbox CSP（無 allow-same-origin）；一支筆頁（受信程式）用原 CSP
    const hubRes = await get('/invest-class/materials/course-hub.html');
    assert.equal(hubRes.headers['content-security-policy'], site.contentSandboxCsp);
    assert.match((await get('/invest-class/materials/pen-market-game.html')).headers['content-security-policy'], /^default-src 'self'/);
    // sandbox 教材內嵌一支筆投影：Origin: null 也讀得到公開盤面，回 ACAO *；主持 API 不受影響
    const nullOrigin = await get('/invest-class/api/pen-game/state', {headers: {origin: 'null'}});
    assert.equal(nullOrigin.status, 200);
    assert.equal(nullOrigin.headers['access-control-allow-origin'], '*');
    assert.equal((await request(gw, {method: 'POST', path: '/invest-class/api/pen-game/action', headers: {origin: 'null', authorization: basic('host', 'host-pass-12345')}, body: {expectedRevision: 1, action: 'reset'}})).status, 403, 'control keeps same-origin check');
    // 招生 PDF：瀏覽器百分比編碼的中文舊路徑與 ASCII 新路徑拿到同一份 PDF；亂編碼 404
    const pdfAscii = await get('/invest-class/materials/brochure-2026-09-20.pdf');
    const pdfLegacy = await request(gw, {path: '/invest-class/materials/' + encodeURIComponent('招生簡章-2026-09-20.pdf')});
    assert.equal(pdfAscii.status, 200); assert.equal(pdfLegacy.status, 200);
    assert.equal(pdfAscii.headers['content-type'], 'application/pdf');
    assert.ok(pdfAscii.body.equals(pdfLegacy.body) && pdfAscii.body.subarray(0, 5).toString() === '%PDF-');
    for (const route of ['/invest-class/materials/%E6%8B%9B', '/invest-class/materials/%2e%2e%2frelease.json', '/invest-class/materials/%ZZ.pdf', '/invest-class/materials/brochure-2026-09-20%2Epdf']) assert.equal((await request(gw, {path: route})).status, 404, route);

    // 地圖：匿名 401；登入後沒有核准快照 → 503（不以 demo 代替）
    // 12/9 本人：地圖沿用課程站講者／主持台帳密（同一份 credentials.json），舊 industry-map 帳號不再能進地圖。
    const anonMap = await get('/industry-map/');
    assert.equal(anonMap.status, 401);
    assert.match(anonMap.headers['www-authenticate'], /realm="jcv-presenter"/);
    assert.equal((await get('/industry-map/', {headers: {authorization: basic('teacher', 'presenter-pass-123')}})).status, 503);
    assert.equal((await get('/industry-map/', {headers: {authorization: basic('host', 'host-pass-12345')}})).status, 503);
    assert.equal((await get('/industry-map/', {headers: {authorization: basic('map', 'map-pass-123456')}})).status, 401);

    // 發布切換即時生效；缺檔發布失敗仍服務舊版
    const built = name => fs.readFileSync(path.join(roots.dirs.content, 'live-build/student-pages', name));
    writeBuild(roots.dirs.content, 'student-pages', {'course-hub.html': Buffer.concat([built('course-hub.html'), Buffer.from('<!-- jc121-live-edit -->')]), 'valuation-ai-ccl.html': built('valuation-ai-ccl.html')});
    publish(site, roots.install, 'course-public', roots.dirs.content);
    assert.ok((await get('/invest-class/materials/course-hub.html')).body.toString().includes('jc121-live-edit'));
    fs.rmSync(path.join(roots.dirs.content, 'lecture/新手投資講座/分享教材/arrival.html'));
    assert.equal(runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content}).code, 1);
    assert.equal((await get('/invest-class/materials/arrival.html')).status, 200);
    assert.ok((await get('/invest-class/materials/course-hub.html')).body.toString().includes('jc121-live-edit'));

    // 回退教材：遊戲狀態不受影響
    rollback(roots.dirs.public);
    assert.ok(!(await get('/invest-class/materials/course-hub.html')).body.toString().includes('jc121-live-edit'));
    assert.equal(JSON.parse((await get('/invest-class/game-929/real-v2/api/state')).body).playerCount, 1);
    assert.equal((await get('/invest-class/game-929/real-v2/api/me', {headers: {authorization: `Bearer ${token}`}})).status, 200);
  } finally {
    for (const server of servers) await close(server);
  }
});

test('the rendered launchd ProgramArguments really start all five units; health passes via the CLI', {skip: process.platform !== 'darwin' && 'plutil is macOS-only'}, async () => {
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  const cli = (...args) => spawnSync(process.execPath, [path.join(SITE_DIR, 'site-tool.mjs'), ...args], {encoding: 'utf8'});
  publish(site, roots.install, 'course-public', roots.dirs.content);
  assert.equal(cli('runtime', '--config', roots.configFile).status, 0);
  const out = path.join(roots.dirs.etc, 'launchd');
  assert.equal(cli('launchd', '--config', roots.configFile, '--out', out).status, 0);
  const children = [];
  try {
    for (const unit of UNITS) {
      const plist = JSON.parse(spawnSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', path.join(out, `tw.jcv.course-site.${unit}.plist`)], {encoding: 'utf8'}).stdout);
      assert.equal(plist.KeepAlive, true);
      const [program, ...args] = plist.ProgramArguments;
      children.push(spawn(program, args, {cwd: plist.WorkingDirectory, env: plist.EnvironmentVariables, stdio: 'ignore'}));
    }
    let result;
    for (let i = 0; i < 50; i++) {
      await new Promise(resolve => setTimeout(resolve, 200));
      const run = spawnSync(process.execPath, [path.join(SITE_DIR, 'site-tool.mjs'), 'health', '--config', roots.configFile], {encoding: 'utf8'});
      result = JSON.parse(run.stdout || '{}');
      if (run.status === 0) break;
    }
    assert.equal(result.ok, true, JSON.stringify(result.results?.filter(r => !r.ok)));
    const status = JSON.parse(cli('status', '--config', roots.configFile).stdout);
    assert.ok(status.public.current && status.runtime.current);
  } finally {
    for (const child of children) child.kill('SIGTERM');
  }
});

test('isolated stub upstreams: exact path mapping, unknown paths 404 without touching any upstream, reserved ports refused', async () => {
  const roots = await makeRoots();
  const hits = [];
  const stubs = {};
  for (const name of Object.keys(site.services)) {
    stubs[name] = http.createServer((req, res) => { hits.push({name, method: req.method, url: req.url, host: req.headers.host, proto: req.headers['x-forwarded-proto'], auth: req.headers.authorization ?? null}); res.writeHead(200, {'content-type': 'application/json'}); res.end('{"stub":true}'); });
    await new Promise(resolve => stubs[name].listen(roots.ports[name], '127.0.0.1', resolve));
  }
  addCredential(credentialsPath(roots.install), 'host', 'host', 'host-pass-12345', site.realms);
  const gateway = createGateway({site, install: roots.install});
  await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
  try {
    const gw = roots.ports.gateway;
    for (const route of ['/', '/api/pen-game/state', '/api/pen-game/control', '/api/pen-game/action', '/mcp/x', '/mcp/', '/podcast-cron/', '/agent-bridge', '/api/session/bootstrap', '/index.html', '/invest-class', '/invest-class/', '/invest-class/api/pen-game/', '/invest-class/api/pen-game/state/', '/invest-class/api/pen-game/reset', '/invest-class/game-929/real-v2/api/', '/invest-class/game-929/live/api/state', '/invest-class/presenter-sync/api/', '/industry-map/../invest-class/materials/course-hub.html', '/INVEST-CLASS/materials/course-hub.html']) {
      for (const method of ['GET', 'POST']) assert.equal((await request(gw, {method, path: route, body: method === 'POST' ? {} : undefined})).status, 404, `${method} ${route}`);
    }
    assert.equal((await request(gw, {method: 'PUT', path: '/invest-class/game-929/real-v2/api/join', body: {}})).status, 404);
    assert.deepEqual(hits, [], 'unknown paths never reach an upstream');
    // 已知路徑：剛好打到對應 stub、上游路徑精確、Basic 不外流、Bearer 照轉
    const cases = [
      ['GET', '/invest-class/api/pen-game/state', 'pen-game', '/api/pen-game/state', {}],
      ['GET', '/invest-class/api/pen-game/control?x=1', 'pen-game', '/api/pen-game/control?x=1', {authorization: basic('host', 'host-pass-12345')}],
      ['POST', '/invest-class/api/pen-game/action', 'pen-game', '/api/pen-game/action', {authorization: basic('host', 'host-pass-12345')}],
      ['GET', '/invest-class/game-929/api/state', 'game-929', '/invest-class/game-929/api/state', {}],
      ['POST', '/invest-class/game-929/real-v2/api/order', 'game-929-v2', '/invest-class/game-929/real-v2/api/order', {authorization: 'Bearer abc'}],
      ['PUT', '/invest-class/presenter-sync/api/state', 'presenter-sync', '/invest-class/presenter-sync/api/state', {}],
    ];
    for (const [method, route, name, upstream, headers] of cases) {
      hits.length = 0;
      const res = await request(gw, {method, path: route, headers, body: method === 'GET' ? undefined : {}});
      assert.equal(res.status, 200, route);
      assert.deepEqual(hits.map(h => [h.name, h.method, h.url, h.host, h.proto]), [[name, method, upstream, PUBLIC_HOST, 'https']], route);
      assert.equal(hits[0].auth, headers.authorization?.startsWith('Bearer ') ? headers.authorization : null);
    }
  } finally {
    await close(gateway);
    for (const stub of Object.values(stubs)) await close(stub);
  }
  for (const port of [18080, 18081, 3000, 8088, 8443, 18200]) {
    assert.throws(() => servicePort(site, {...roots.install, ports: {...roots.install.ports, 'pen-game': port}}, 'pen-game'), /reserved/);
  }
  assert.equal(site.gateway.port, 18201);
});

test('services refuse loose secret files and notes inside the public tree', async () => {
  const roots = await makeRoots();
  packageRuntime(site, roots.install);
  fs.chmodSync(path.join(roots.dirs.secrets, 'game-929.env'), 0o644);
  await assert.rejects(startService('game-929', site, roots.install), /0600/);
  fs.writeFileSync(path.join(roots.dirs.secrets, 'presenter-sync.env'), `PRESENTER_INVITE=${roots.secrets.invite}\nNOTES_FILE=${path.join(roots.dirs.public, 'notes.json')}\n`, {mode: 0o600});
  fs.writeFileSync(path.join(roots.dirs.public, 'notes.json'), '{}');
  await assert.rejects(startService('presenter-sync', site, roots.install), /NOTES_FILE must not be inside publicRoot/);
  fs.writeFileSync(path.join(roots.dirs.secrets, 'game-929-v2.env'), `HOST_TOKEN=${roots.secrets.host}\nEXTRA=1\n`, {mode: 0o600});
  await assert.rejects(startService('game-929-v2', site, roots.install), /unexpected key/);
});

test('release switch faults: caller result, served release and rollback target stay consistent', async () => {
  const roots = await makeRoots();
  const root = roots.dirs.public;
  const files = tag => [{path: 'invest-class/materials/x.html', bytes: Buffer.from(`<p>${tag}</p>`)}];
  const served = () => fs.readFileSync(path.join(root, 'current/invest-class/materials/x.html'), 'utf8');
  const a = publishRelease(root, files('A'), {reason: 'test'}).id;
  const b = publishRelease(root, files('B'), {reason: 'test'}).id;
  assert.deepEqual([currentId(root), previousId(root), served()], [b, a, '<p>B</p>']);
  const attempt = (step, tag) => {
    setFaultHook(name => { if (name === step) throw Error(`fault:${step}`); });
    try { return {ok: true, id: publishRelease(root, files(tag), {reason: 'test'}).id}; } catch (error) { return {ok: false, code: error.code}; } finally { setFaultHook(null); }
  };
  // 切換 current 前失敗：回報失敗、仍服務 B、回退目標仍是 A
  assert.deepEqual(attempt('switch-current', 'C'), {ok: false, code: 'switch_failed'});
  assert.deepEqual([currentId(root), previousId(root), served()], [b, a, '<p>B</p>']);
  // current 已換、previous 寫入失敗：自動換回 B，回報失敗，回退目標仍是 A
  assert.deepEqual(attempt('switch-previous', 'D'), {ok: false, code: 'switch_failed'});
  assert.deepEqual([currentId(root), previousId(root), served()], [b, a, '<p>B</p>']);
  // 切換完成後，歷史紀錄寫入、舊版清理、暫存清理失敗：回報成功，服務新版，回退目標是 B
  for (const [step, tag] of [['history', 'E'], ['prune', 'F'], ['staging-cleanup', 'G']]) {
    const before = currentId(root);
    const result = attempt(step, tag);
    assert.equal(result.ok, true, step);
    assert.deepEqual([currentId(root), previousId(root), served()], [result.id, before, `<p>${tag}</p>`], step);
  }
  // 回退：切到 previous，previous 換成剛才服務的版本；回退中途失敗則維持原狀
  const g = currentId(root), f = previousId(root);
  setFaultHook(name => { if (name === 'switch-previous') throw Error('fault'); });
  assert.throws(() => rollback(root), {code: 'switch_failed'});
  setFaultHook(null);
  assert.deepEqual([currentId(root), previousId(root), served()], [g, f, '<p>G</p>']);
  rollback(root);
  assert.deepEqual([currentId(root), previousId(root), served()], [f, g, '<p>F</p>']);
  assert.deepEqual(readState(root).current, f);
});

test('runtime refuses to switch when the new pen-game rounds no longer fit the saved board; board untouched', async () => {
  const roots = await makeRoots();
  packageRuntime(site, roots.install);
  const firstRuntime = currentId(roots.dirs.runtime);
  // 合成盤面：第 1 輪已公布「好消息」。
  const server = await startService('pen-game', site, {...roots.install, ports: {...roots.install.ports}});
  try {
    const res = await request(roots.ports['pen-game'], {method: 'POST', path: '/api/pen-game/action', host: `127.0.0.1:${roots.ports['pen-game']}`, body: {expectedRevision: 0, action: 'publish', choice: 'good'}});
    assert.equal(res.status, 200, res.body.toString());
  } finally { await close(server); }
  const boardFile = path.join(roots.dirs.state, 'pen-game/state.json');
  const board = fs.readFileSync(boardFile);
  // 合成「新版程式」：改第 1 輪好消息的文字。
  const code = path.join(roots.base, 'code');
  for (const rel of ['stock-game-929', 'game-live', 'presenter-sync']) fs.cpSync(path.join(CODE_ROOT, 'lecture/新手投資講座', rel), path.join(code, 'lecture/新手投資講座', rel), {recursive: true});
  fs.mkdirSync(path.join(code, 'lecture/新手投資講座/assets'), {recursive: true});
  fs.copyFileSync(path.join(CODE_ROOT, 'lecture/新手投資講座/assets/after-class-929-qr.png'), path.join(code, 'lecture/新手投資講座/assets/after-class-929-qr.png'));
  const roundsFile = path.join(code, 'lecture/新手投資講座/game-live/rounds.json');
  const rounds = JSON.parse(fs.readFileSync(roundsFile, 'utf8'));
  rounds.rounds[0].good = `${rounds.rounds[0].good}（改稿）`;
  fs.writeFileSync(roundsFile, JSON.stringify(rounds));
  assert.throws(() => packageRuntime(site, roots.install, {codeRoot: code}), error => error.code === 'state_incompatible' && error.compat.incompatible[0].service === 'pen-game');
  assert.equal(currentId(roots.dirs.runtime), firstRuntime, 'old runtime keeps serving');
  assert.ok(fs.readFileSync(boardFile).equals(board), 'board untouched');
  assert.deepEqual(fs.readdirSync(roots.dirs.state).filter(name => name.startsWith('.compat-')), []);
  // 盤面相容（只改未玩過的第 5 輪）→ 照常切換，盤面仍可讀
  rounds.rounds[0].good = JSON.parse(fs.readFileSync(path.join(CODE_ROOT, 'lecture/新手投資講座/game-live/rounds.json'), 'utf8')).rounds[0].good;
  rounds.rounds[4].bad = `${rounds.rounds[4].bad}（改稿）`;
  fs.writeFileSync(roundsFile, JSON.stringify(rounds));
  const ok = packageRuntime(site, roots.install, {codeRoot: code});
  assert.deepEqual(ok.compat.checked, ['pen-game']);
  assert.notEqual(currentId(roots.dirs.runtime), firstRuntime);
  assert.ok(fs.readFileSync(boardFile).equals(board));
});

test('runtime refuses to switch when the new game-929-v2 scenario no longer fits the saved board; board untouched', async () => {
  const roots = await makeRoots();
  packageRuntime(site, roots.install);
  const firstRuntime = currentId(roots.dirs.runtime);
  const server = await startService('game-929-v2', site, {...roots.install, ports: {...roots.install.ports}});
  try {
    const hostHdr = {authorization: `Bearer ${roots.secrets.host}`};
    const join = async nickname => {
      const r = await request(roots.ports['game-929-v2'], {method: 'POST', path: '/invest-class/game-929/real-v2/api/join', host: `127.0.0.1:${roots.ports['game-929-v2']}`, body: {nickname}});
      assert.equal(r.status, 201, r.body.toString());
      return JSON.parse(r.body.toString());
    };
    await join('甲');
    await join('乙');
    const act = async (action, extra = {}) => {
      const r = await request(roots.ports['game-929-v2'], {method: 'POST', path: '/invest-class/game-929/real-v2/api/host/action', host: `127.0.0.1:${roots.ports['game-929-v2']}`, headers: hostHdr, body: {action, ...extra}});
      assert.equal(r.status, 200, r.body.toString());
    };
    await act('draw', {round: 0, phase: 'lobby'});
    await act('start', {round: 0, phase: 'lobby'});
    await act('proxy', {round: 1, phase: 'choose', cardId: 'r1-good'});
  } finally { await close(server); }
  const boardFile = path.join(roots.dirs.state, 'stock-game-929/real-v2-state.json');
  const board = fs.readFileSync(boardFile);
  const code = path.join(roots.base, 'code-v2');
  for (const rel of ['stock-game-929', 'game-live', 'presenter-sync']) fs.cpSync(path.join(CODE_ROOT, 'lecture/新手投資講座', rel), path.join(code, 'lecture/新手投資講座', rel), {recursive: true});
  fs.mkdirSync(path.join(code, 'lecture/新手投資講座/assets'), {recursive: true});
  fs.copyFileSync(path.join(CODE_ROOT, 'lecture/新手投資講座/assets/after-class-929-qr.png'), path.join(code, 'lecture/新手投資講座/assets/after-class-929-qr.png'));
  const scFile = path.join(code, 'lecture/新手投資講座/stock-game-929/v2-mode/scenario-v2.json');
  const origScenario = JSON.parse(fs.readFileSync(scFile, 'utf8'));

  // 1) 已選卡片 id 改掉 -> state_incompatible，原盤面與執行版不動
  const incompatibleCard = structuredClone(origScenario);
  incompatibleCard.rounds[0].cards.good.id = 'changed-r1-good';
  fs.writeFileSync(scFile, JSON.stringify(incompatibleCard));
  assert.throws(() => packageRuntime(site, roots.install, {codeRoot: code}), error => error.code === 'state_incompatible' && error.compat.incompatible[0].service === 'game-929-v2');
  assert.equal(currentId(roots.dirs.runtime), firstRuntime, 'old runtime keeps serving');
  assert.ok(fs.readFileSync(boardFile).equals(board), 'board untouched');
  assert.deepEqual(fs.readdirSync(roots.dirs.state).filter(name => name.startsWith('.compat-')), []);
  assert.deepEqual(fs.readdirSync(path.dirname(boardFile)).filter(name => name.includes('.stale-')), []);

  // 2) 起始資金改掉 -> 同樣判定不相容、原盤面不動
  const incompatibleCash = structuredClone(origScenario);
  incompatibleCash.settings.playerCash = 500000;
  fs.writeFileSync(scFile, JSON.stringify(incompatibleCash));
  assert.throws(() => packageRuntime(site, roots.install, {codeRoot: code}), error => error.code === 'state_incompatible' && error.compat.incompatible[0].service === 'game-929-v2');
  assert.ok(fs.readFileSync(boardFile).equals(board), 'board untouched');

  // 3) 對得上的十輪（及只刪未玩到輪次）→ 照常切換，盤面仍可讀
  fs.writeFileSync(scFile, JSON.stringify(origScenario));
  const okTen = packageRuntime(site, roots.install, {codeRoot: code});
  assert.deepEqual(okTen.compat.checked, ['game-929-v2']);
  assert.notEqual(currentId(roots.dirs.runtime), firstRuntime);
  assert.ok(fs.readFileSync(boardFile).equals(board));
});

test('pointer replaced but not yet synced: failure is reported, old release served, rollback target unchanged, recovery is consistent', async () => {
  const roots = await makeRoots();
  const root = roots.dirs.public;
  const files = tag => [{path: 'invest-class/materials/arrival.html', bytes: Buffer.from(`<p>${tag}</p>`)}];
  const served = () => fs.readFileSync(path.join(servedDir(root), 'invest-class/materials/arrival.html'), 'utf8');
  const raw = name => { try { return fs.readlinkSync(path.join(root, name)).replace('releases/', ''); } catch { return null; } };
  const a = publishRelease(root, files('A'), {reason: 'test'}).id;
  const b = publishRelease(root, files('B'), {reason: 'test'}).id;
  const evidence = [];
  const attempt = (steps, tag) => {
    setFaultHook(name => { if (steps.includes(name)) throw Error(`fault:${name}`); });
    let result;
    try { result = {ok: true, id: publishRelease(root, files(tag), {reason: 'test'}).id}; } catch (error) { result = {ok: false, code: error.code}; } finally { setFaultHook(null); }
    const view = {steps, result, current: currentId(root), previous: previousId(root), served: served(), rawCurrent: raw('current'), rawPrevious: raw('previous'), journal: readJournal(root) !== null};
    evidence.push(view);
    return view;
  };
  // 單一落盤失敗：current 已換未落盤、previous 已換未落盤、刪日誌後未落盤、寫日誌失敗 → 都自動還原
  for (const [step, tag] of [['switch-current-sync', 'C'], ['switch-previous-sync', 'D'], ['commit-sync', 'E'], ['commit', 'F'], ['journal', 'G']]) {
    const view = attempt([step], tag);
    assert.deepEqual(view.result, {ok: false, code: 'switch_failed'}, step);
    assert.deepEqual([view.current, view.previous, view.served, view.rawCurrent, view.rawPrevious, view.journal], [b, a, '<p>B</p>', b, a, false], step);
  }
  // 雙重失敗：current 已換未落盤，還原也失敗 → switch_incomplete；日誌保留，對外仍是 B／A
  const stuck = attempt(['switch-current-sync', 'recover-current'], 'H');
  assert.deepEqual(stuck.result, {ok: false, code: 'switch_incomplete'});
  assert.equal(stuck.rawCurrent === b, false, 'pointer on disk really moved');
  assert.deepEqual([stuck.current, stuck.previous, stuck.served, stuck.journal], [b, a, '<p>B</p>', true]);
  // 經 gateway 讀回：磁碟上的 current 已動，但仍服務 B
  const gateway = createGateway({site, install: roots.install});
  await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
  try {
    const page = await request(roots.ports.gateway, {path: '/invest-class/materials/arrival.html'});
    assert.deepEqual([page.status, page.body.toString()], [200, '<p>B</p>']);
    stuck.gatewayServed = page.body.toString();
  } finally { await close(gateway); }
  // 下一次還原（publish／rollback 開頭都會跑）：兩個指標回到 B／A，日誌刪除，回應一致
  assert.equal(recover(root), true);
  assert.deepEqual([currentId(root), previousId(root), raw('current'), raw('previous'), readJournal(root), served()], [b, a, b, a, null, '<p>B</p>']);
  // 正常切換照常
  const ok = attempt([], 'I');
  assert.equal(ok.result.ok, true);
  assert.deepEqual([ok.current, ok.previous, ok.served, ok.journal], [ok.result.id, b, '<p>I</p>', false]);
  if (process.env.JC121_EVIDENCE_DIR) { fs.mkdirSync(process.env.JC121_EVIDENCE_DIR, {recursive: true}); fs.writeFileSync(path.join(process.env.JC121_EVIDENCE_DIR, 'switch-faults.json'), JSON.stringify({a, b, attempts: evidence}, null, 2) + '\n'); }
});

test('runtime rollback checks the saved board first: incompatible old version is refused, compatible one is switched and loads the board', async () => {
  const roots = await makeRoots();
  // 舊版 A：repo 原題目。新版 B：只改第 1 輪好消息（空盤面時相容，正向切換成功）。
  packageRuntime(site, roots.install);
  const versionA = currentId(roots.dirs.runtime);
  const code = path.join(roots.base, 'code');
  for (const rel of ['stock-game-929', 'game-live', 'presenter-sync']) fs.cpSync(path.join(CODE_ROOT, 'lecture/新手投資講座', rel), path.join(code, 'lecture/新手投資講座', rel), {recursive: true});
  fs.mkdirSync(path.join(code, 'lecture/新手投資講座/assets'), {recursive: true});
  fs.copyFileSync(path.join(CODE_ROOT, 'lecture/新手投資講座/assets/after-class-929-qr.png'), path.join(code, 'lecture/新手投資講座/assets/after-class-929-qr.png'));
  const roundsFile = path.join(code, 'lecture/新手投資講座/game-live/rounds.json');
  const rounds = JSON.parse(fs.readFileSync(roundsFile, 'utf8'));
  rounds.rounds[0].good = `${rounds.rounds[0].good}（新版）`;
  fs.writeFileSync(roundsFile, JSON.stringify(rounds));
  packageRuntime(site, roots.install, {codeRoot: code});
  const versionB = currentId(roots.dirs.runtime);
  assert.notEqual(versionA, versionB);
  const cli = (...args) => { const run = spawnSync(process.execPath, [path.join(SITE_DIR, 'site-tool.mjs'), ...args], {encoding: 'utf8'}); return {code: run.status, body: JSON.parse(run.stdout || '{}')}; };

  // 空盤面：回退相容 → 切回 A，再切回 B（回退 B←A 之後 previous=B）
  assert.equal(cli('rollback', '--config', roots.configFile, '--root', 'runtime').body.current, versionA);
  assert.equal(cli('rollback', '--config', roots.configFile, '--root', 'runtime').body.current, versionB);

  // 在 B 上玩第 1 輪（新版題目寫進盤面）
  let server = await startService('pen-game', site, roots.install);
  const pen = roots.ports['pen-game'];
  const res = await request(pen, {method: 'POST', path: '/api/pen-game/action', host: `127.0.0.1:${pen}`, body: {expectedRevision: 0, action: 'publish', choice: 'good'}});
  assert.equal(res.status, 200, res.body.toString());
  await close(server);
  const boardFile = path.join(roots.dirs.state, 'pen-game/state.json');
  const board = fs.readFileSync(boardFile);

  // 回退到 A：A 載不進這個盤面 → 拒絕，現行仍是 B，盤面不動
  const refused = cli('rollback', '--config', roots.configFile, '--root', 'runtime');
  assert.equal(refused.code, 1);
  assert.equal(refused.body.error, 'state_incompatible');
  assert.equal(refused.body.incompatible[0].service, 'pen-game');
  assert.equal(currentId(roots.dirs.runtime), versionB);
  assert.equal(previousId(roots.dirs.runtime), versionA);
  assert.ok(fs.readFileSync(boardFile).equals(board));
  server = await startService('pen-game', site, roots.install);
  assert.equal(JSON.parse((await request(pen, {path: '/api/pen-game/state', host: `127.0.0.1:${pen}`})).body).round, 1, 'current version still serves the board');
  await close(server);

  // 盤面改回相容（主持重新開局後的空盤）→ 回退照常，服務用 A 載入原盤面
  fs.rmSync(boardFile);
  server = await startService('pen-game', site, roots.install);
  await close(server);
  const fresh = fs.readFileSync(boardFile);
  const done = cli('rollback', '--config', roots.configFile, '--root', 'runtime');
  assert.equal(done.code, 0);
  assert.equal(done.body.current, versionA);
  assert.deepEqual(done.body.compatChecked, ['pen-game']);
  server = await startService('pen-game', site, roots.install);
  assert.equal(JSON.parse((await request(pen, {path: '/api/pen-game/state', host: `127.0.0.1:${pen}`})).body).round, 0);
  await close(server);
  assert.ok(fs.readFileSync(boardFile).equals(fresh));
  if (process.env.JC121_EVIDENCE_DIR) fs.writeFileSync(path.join(process.env.JC121_EVIDENCE_DIR, 'runtime-rollback.json'), JSON.stringify({versionA, versionB, refused: refused.body, afterRefusal: {current: versionB, boardUnchanged: true}, compatibleRollback: done.body}, null, 2) + '\n');
});

test('content rollback = git restore + publish again: two release_ids, each read back through the course entry', async () => {
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  const src = path.join(roots.dirs.content, 'lecture/新手投資講座/估值三把尺_九堂互動課.html');
  const hub = fs.readFileSync(path.join(roots.dirs.content, 'live-build/student-pages/course-hub.html'));
  // 合成 build：成品＝來源內容，收據綁目前 HEAD（同 JC-120 規格）
  const build = () => { writeBuild(roots.dirs.content, 'student-pages', {'valuation-ai-ccl.html': fs.readFileSync(src), 'course-hub.html': hub}); rebuildAll(roots.dirs.content); };
  fs.writeFileSync(src, '<p>原稿 JC121-A</p>');
  const commitA = commitAll(roots.dirs.content, 'A');
  build();
  const gateway = createGateway({site, install: roots.install});
  await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
  const read = async () => (await request(roots.ports.gateway, {path: '/invest-class/materials/valuation-ai-ccl.html'})).body.toString();
  const steps = [];
  try {
    const p1 = runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content});
    steps.push({step: 'publish A', commit: commitA, release_id: p1.body.release_id, served: await read()});
    fs.writeFileSync(src, '<p>改稿 JC121-B</p>');
    const commitB = commitAll(roots.dirs.content, 'B');
    build();
    const p2 = runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content});
    steps.push({step: 'publish B', commit: commitB, release_id: p2.body.release_id, served: await read()});
    // 教材回退：內容 git 恢復到 A（保留歷史，新增一個 commit），重建後再 publish
    git(roots.dirs.content, 'checkout', commitA, '--', 'lecture/新手投資講座/估值三把尺_九堂互動課.html');
    const commitR = commitAll(roots.dirs.content, 'restore A');
    build();
    const p3 = runOp({config: roots.configFile, op: 'publish', target: 'course-public', contentRoot: roots.dirs.content});
    steps.push({step: 'git restore A + publish', commit: commitR, release_id: p3.body.release_id, served: await read()});
    assert.deepEqual(steps.map(x => x.served.match(/JC121-[AB]/)[0]), ['JC121-A', 'JC121-B', 'JC121-A']);
    assert.ok(steps.every(x => typeof x.release_id === 'string' && x.release_id.length > 0));
    assert.notEqual(steps[1].release_id, steps[0].release_id);
    assert.notEqual(steps[2].release_id, steps[1].release_id);
    assert.equal(steps[2].release_id, currentId(roots.dirs.public));
    assert.equal(git(roots.dirs.content, 'rev-list', '--count', 'HEAD'), '4', 'history kept (seed, A, B, restore)');
    if (process.env.JC121_EVIDENCE_DIR) { fs.mkdirSync(process.env.JC121_EVIDENCE_DIR, {recursive: true}); fs.writeFileSync(path.join(process.env.JC121_EVIDENCE_DIR, 'content-rollback.json'), JSON.stringify(steps.map(x => ({...x, served: x.served.match(/JC121-[AB]/)[0]})), null, 2) + '\n'); }
  } finally { await close(gateway); }
});

test('oauth static pages: strict CSP, anonymous GET/HEAD 200, contactEmail validation and placeholder replacement', async () => {
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  publish(site, roots.install, 'course-public', roots.dirs.content);
  const gateway = createGateway({site, install: roots.install});
  await new Promise(resolve => gateway.listen(roots.ports.gateway, '127.0.0.1', resolve));
  try {
    const gw = roots.ports.gateway;
    const expectedCsp = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
    for (const route of ['/invest-class/oauth/index.html', '/invest-class/oauth/privacy.html']) {
      const getRes = await request(gw, {path: route});
      assert.equal(getRes.status, 200, route);
      assert.equal(getRes.headers['content-type'], 'text/html; charset=utf-8', route);
      assert.equal(getRes.headers['content-security-policy'], expectedCsp, route);
      const html = getRes.body.toString('utf8');
      assert.ok(!/<script/i.test(html), `${route} must have no script tag`);
      assert.ok(html.includes('{{CONTACT_EMAIL}}'), `${route} keeps placeholder when contactEmail is unset`);
      if (route.endsWith('index.html')) assert.ok(html.includes('privacy.html'));
      else {
        assert.ok(html.includes('Limited Use'));
        assert.ok(html.includes('myaccount.google.com/permissions'));
      }
      const headRes = await request(gw, {method: 'HEAD', path: route});
      assert.equal(headRes.status, 200, `HEAD ${route}`);
      assert.equal(headRes.body.length, 0, `HEAD ${route} has empty body`);
    }
    for (const unlisted of ['/invest-class/oauth/', '/invest-class/oauth/other.html']) {
      assert.equal((await request(gw, {path: unlisted})).status, 404, unlisted);
    }

    const rawInstall = JSON.parse(fs.readFileSync(roots.configFile, 'utf8'));
    const at = String.fromCharCode(64);
    const validEmail = `placeholder-contact${at}example.invalid`;
    const emailCfg = path.join(roots.dirs.etc, 'email-install.json');
    fs.writeFileSync(emailCfg, JSON.stringify({...rawInstall, contactEmail: validEmail}, null, 2));
    const installWithEmail = loadInstallConfig(emailCfg);
    assert.equal(installWithEmail.contactEmail, validEmail);
    publish(site, installWithEmail, 'course-public', roots.dirs.content);

    for (const route of ['/invest-class/oauth/index.html', '/invest-class/oauth/privacy.html']) {
      const html = (await request(gw, {path: route})).body.toString('utf8');
      assert.ok(!html.includes('{{CONTACT_EMAIL}}'), `${route} replaces placeholder`);
      assert.ok(html.includes(`mailto:${validEmail}`), `${route} renders mailto link`);
    }

    for (const badEmail of ['', 'not-an-email', `a${at}b`, `a${at}b.`, `a${at}${at}b.c`, `<script>${at}b.c`, `a b${at}c.d`, `a${at}b.c\n`, `a?x=1${at}b.c`, `a#frag${at}b.c`, `a$&${at}b.c`]) {
      const badCfg = path.join(roots.dirs.etc, 'bad-email-install.json');
      fs.writeFileSync(badCfg, JSON.stringify({...rawInstall, contactEmail: badEmail}, null, 2));
      assert.throws(() => loadInstallConfig(badCfg), /contactEmail/);
    }
  } finally { await close(gateway); }
});

test("地圖登入與課程站登入讀同一份 credentials.json：暫時帳號加進講者 realm 後地圖與講者頁都過，刪掉後立即 401（gateway 預設快取）", async () => {
  const roots = await makeRoots();
  const file = credentialsPath(roots.install);
  addCredential(file, 'presenter', 'teacher', 'presenter-pass-123', site.realms);
  addCredential(file, 'host', 'teacher', 'host-pass-123456', site.realms);
  const gateway = createGateway({site, install: roots.install});
  gateway.port = roots.ports.gateway;
  await listen(gateway);
  try {
    const get = (route, auth) => request(gateway.port, {path: route, host: `127.0.0.1:${gateway.port}`, headers: auth ? {authorization: auth} : {}});
    const tmp = basic('tmp-proof', 'tmp-proof-pass-123');
    assert.equal((await get('/industry-map/', tmp)).status, 401);
    addCredential(file, 'presenter', 'tmp-proof', 'tmp-proof-pass-123', site.realms);
    assert.equal((await get('/industry-map/', tmp)).status, 503, '登入過了；沒有核准快照所以 503');
    assert.equal((await get('/invest-class/presenter-sync/deck.html', tmp)).status !== 401, true);
    assert.equal(removeCredential(file, 'presenter', 'tmp-proof', site.realms), true);
    assert.equal((await get('/industry-map/', tmp)).status, 401, '刪掉後不靠快取放行');
    assert.equal((await get('/invest-class/presenter-sync/deck.html', tmp)).status, 401);
    // 同名帳號在講者與主持台：主持台密碼也能進地圖
    assert.equal((await get('/industry-map/', basic('teacher', 'host-pass-123456'))).status, 503);
    assert.equal((await get('/industry-map/', basic('teacher', 'presenter-pass-123'))).status, 503);
  } finally { await close(gateway); }
});

test('site-tool credential-remove：成功、不存在、未知 realm、缺 user；輸出不含雜湊', async () => {
  const roots = await makeRoots();
  addCredential(credentialsPath(roots.install), 'presenter', 'tmp-proof', 'tmp-proof-pass-123', site.realms);
  const cli = (...args) => spawnSync(process.execPath, [path.join(SITE_DIR, 'site-tool.mjs'), 'credential-remove', '--config', roots.configFile, ...args], {encoding: 'utf8'});
  const ok = cli('--realm', 'presenter', '--user', 'tmp-proof');
  assert.equal(ok.status, 0); assert.deepEqual(JSON.parse(ok.stdout), {ok: true, realm: 'presenter', user: 'tmp-proof', removed: true});
  assert.ok(!/hash|salt/.test(ok.stdout + ok.stderr));
  const again = cli('--realm', 'presenter', '--user', 'tmp-proof');
  assert.equal(again.status, 1); assert.equal(JSON.parse(again.stdout).removed, false);
  assert.equal(cli('--realm', 'nope', '--user', 'tmp-proof').status, 2);
  assert.equal(cli('--realm', 'presenter').status, 2);
});

test('map.acceptRealms 不合法就拒絕載入站台設定', () => {
  const base = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'site-config.json'), 'utf8'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-realms-'));
  for (const acceptRealms of [[], ['host'], ['presenter', 'nope'], 'presenter']) {
    const file = path.join(dir, 'site-config.json');
    fs.writeFileSync(file, JSON.stringify({...base, map: {...base.map, acceptRealms}}));
    assert.throws(() => loadSiteConfig(file), /map acceptRealms invalid/, JSON.stringify(acceptRealms));
  }
});
