// 雙層隔離驗收：真 Ops 公開路由（固定 SHA 的 public_router.py）→ 真 P4 課程入口與服務（子程序）；
// 選配 JC-120 真 build（固定 SHA 安裝）→ 隔離改詞提交 → build → publish → 兩層 GET 讀回 → 回退讀回。
// 只用合成秘密與隔離埠；收據只記身分標籤、方法、路徑、預期與實際狀態碼，不記任何標頭或憑證。
//   JC121_OPS_REPO=<ops git 目錄> JC121_OPS_SHA=<40hex>                     必填，否則略過
//   JC121_JC120_SHA=<40hex> [JC121_SOURCE_REPO=<courses git 目錄>]          選填：跑 JC-120 真 build
//   JC121_EVIDENCE_DIR=<絕對路徑>                                           選填：寫收據
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CODE_ROOT, SITE_DIR} from '../config.mjs';
import {addCredential} from '../credentials.mjs';
import {loadInstallConfig} from '../config.mjs';
import {publish} from '../publish.mjs';
import {allowPublishInThisProcess, basic, freePort, PUBLIC_HOST, seedContent, site} from './helpers.mjs';

allowPublishInThisProcess();

const env = process.env;
const OPS_REPO = env.JC121_OPS_REPO, OPS_SHA = env.JC121_OPS_SHA;
const JC120_SHA = env.JC121_JC120_SHA ?? null;
const SOURCE_REPO = env.JC121_SOURCE_REPO ?? '/Volumes/JCV-Projects/app/jcv-courses';
const EVIDENCE = env.JC121_EVIDENCE_DIR && path.isAbsolute(env.JC121_EVIDENCE_DIR) ? env.JC121_EVIDENCE_DIR : null;
const ready = OPS_REPO && /^[0-9a-f]{40}$/.test(OPS_SHA ?? '') && spawnSync('python3', ['--version']).status === 0;
const OLD_TERM = '虛構早餐店', NEW_TERM = 'JC121合成甜點店';

const sh = (cmd, args, opts = {}) => {
  const run = spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts});
  if (run.status !== 0) throw Error(`${cmd} ${args[0]} failed: ${(run.stderr || run.stdout || '').slice(-600)}`);
  return run.stdout;
};

function req(port, {method = 'GET', path: route, headers = {}, body} = {}) {
  return new Promise(resolve => {
    const data = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const r = http.request({hostname: '127.0.0.1', port, method, path: /[^\x00-\x7f]/.test(route) ? encodeURI(route) : route, agent: false, headers: {host: PUBLIC_HOST, ...(data ? {'content-type': 'application/json', 'content-length': data.length} : {}), ...headers}}, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({status: res.statusCode, body: Buffer.concat(chunks)}));
    });
    r.on('error', () => resolve({status: 0, body: Buffer.alloc(0)}));
    r.end(data);
  });
}

async function waitPort(port, pathName = '/', host = PUBLIC_HOST) {
  for (let i = 0; i < 100; i++) {
    const res = await req(port, {path: pathName, headers: {host}});
    if (res.status) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw Error(`port ${port} did not come up`);
}

test('two real entries: Ops public router → P4 course origin (+ optional JC-120 build → publish)', {skip: !ready && 'set JC121_OPS_REPO/JC121_OPS_SHA', timeout: 30 * 60 * 1000}, async () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jc121-2layer-')));
  const node = process.execPath;
  const children = [];
  const receipt = {schema: 'jc121-two-layer/1', at: new Date().toISOString(), p4Head: sh('git', ['-C', CODE_ROOT, 'rev-parse', 'HEAD']).trim(), p4SiteDirty: sh('git', ['-C', CODE_ROOT, 'status', '--porcelain', '--', 'scripts/course-live/site']).trim() !== '', opsSha: OPS_SHA, jc120Sha: JC120_SHA, ports: {}, build: null, releases: {}, rows: []};
  try {
    // ---- Ops：固定 SHA 的 public_router.py 與範本（唯讀取出，不改對方工作樹）
    const opsDir = path.join(base, 'ops');
    fs.mkdirSync(opsDir);
    for (const rel of ['live-edit/public_router.py', 'live-edit/templates/routes.json.example']) fs.writeFileSync(path.join(opsDir, path.basename(rel)), sh('git', ['-C', OPS_REPO, 'show', `${OPS_SHA}:${rel}`]));

    // ---- P4 程式根：JC-120 安裝樹（疊上本 head 的 site 目錄）或本 worktree
    let codeRoot = CODE_ROOT;
    const dirs = Object.fromEntries(['content', 'public', 'runtime', 'state', 'secrets', 'private', 'etc', 'logs', 'scratch'].map(name => [name, path.join(base, name)]));
    for (const [name, dir] of Object.entries(dirs)) if (name !== 'content') fs.mkdirSync(dir, {mode: ['secrets', 'private', 'state'].includes(name) ? 0o700 : 0o755});
    if (JC120_SHA) {
      const live = sh('git', ['-C', SOURCE_REPO, 'show', `${JC120_SHA}:scripts/course-live/content/live_root.py`]);
      fs.writeFileSync(path.join(base, 'live_root.py'), live);
      const installed = JSON.parse(sh('python3', [path.join(base, 'live_root.py'), 'install', '--source', SOURCE_REPO, '--commit', JC120_SHA, '--dest', path.join(base, 'adapters'), '--node', node, '--scratch', dirs.scratch]).trim().split('\n').pop());
      codeRoot = fs.realpathSync(installed.current);
      fs.rmSync(path.join(codeRoot, 'scripts/course-live/site'), {recursive: true, force: true});
      const tar = path.join(base, 'site.tar');
      sh('git', ['-C', CODE_ROOT, 'archive', '-o', tar, 'HEAD', '--', 'scripts/course-live/site']);
      sh('tar', ['-xf', tar, '-C', codeRoot]);
      const init = JSON.parse(sh('python3', [path.join(codeRoot, 'scripts/course-live/content/live_root.py'), 'init', '--source', SOURCE_REPO, '--commit', JC120_SHA, '--root', dirs.content]).trim().split('\n').pop());
      assert.equal(init.ok, true);
    } else {
      fs.mkdirSync(dirs.content);
      seedContent(dirs.content);
    }
    const ports = {gateway: await freePort(), 'game-929': await freePort(), 'game-929-v2': await freePort(), 'pen-game': await freePort(), 'presenter-sync': await freePort()};
    const opsPort = await freePort(), mcpPort = await freePort();
    receipt.ports = {ops: opsPort, mcpStub: mcpPort, ...ports};
    const secrets = {host: crypto.randomBytes(24).toString('base64url'), invite: crypto.randomBytes(32).toString('base64url')};
    const notes = path.join(dirs.private, 'notes.json');
    fs.writeFileSync(notes, JSON.stringify({pages: Array.from({length: 44}, (_, i) => ({slide: i + 1, title: '合成', notes: ['合成']}))}), {mode: 0o600});
    for (const name of ['game-929', 'game-929-v2']) fs.writeFileSync(path.join(dirs.secrets, `${name}.env`), `HOST_TOKEN=${secrets.host}\n`, {mode: 0o600});
    fs.writeFileSync(path.join(dirs.secrets, 'presenter-sync.env'), `PRESENTER_INVITE=${secrets.invite}\nNOTES_FILE=${notes}\n`, {mode: 0o600});
    const install = {version: 1, codeRoot, contentRoot: dirs.content, publicRoot: dirs.public, runtimeRoot: dirs.runtime, stateRoot: dirs.state, secretsDir: dirs.secrets, logsDir: dirs.logs, opsLockPath: path.join(base, 'ops-state', 'locks', 'global.lock'), node, mapRoot: null, forwardedProto: 'https', allowedHosts: [PUBLIC_HOST, `127.0.0.1:${ports.gateway}`], ports};
    const cfg = path.join(dirs.etc, 'site-install.json');
    fs.writeFileSync(cfg, JSON.stringify(install, null, 2));
    const pass = {presenter: crypto.randomBytes(12).toString('base64url'), host: crypto.randomBytes(12).toString('base64url'), map: crypto.randomBytes(12).toString('base64url')};
    for (const [realm, password] of [['presenter', pass.presenter], ['host', pass.host], ['industry-map', pass.map]]) addCredential(path.join(dirs.secrets, 'credentials.json'), realm, 't', password, site.realms);
    const siteTool = path.join(codeRoot, 'scripts/course-live/site/site-tool.mjs');
    sh(node, [siteTool, 'runtime', '--config', cfg]);

    // ---- 發布：JC-120 真 build → 真 adapter publish（兩個 adapter 都是安裝樹內的受信路徑）
    const adapterEnv = {PATH: '/usr/bin:/bin', HOME: env.HOME, JCV_COURSE_SITE_CONFIG: cfg};
    const adapter = request => {
      const run = spawnSync('python3', [path.join(codeRoot, JC120_SHA ? 'live-edit/adapter.py' : 'scripts/course-live/site/adapter.py')], {input: JSON.stringify({version: 1, content_root: dirs.content, ...request}), env: adapterEnv, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 20 * 60 * 1000});
      return {code: run.status, body: JSON.parse(run.stdout)};
    };
    // 可信的 Ops 受鎖交接協定未定案前，經 adapter 的正式 publish 一律拒絕；這裡以本測試程序內的注入點發布，
    // 只用來驗成品、讀回與回退，不是放行證據。
    const publishDirect = () => {
      const result = adapter({op: 'publish', target: 'course-public'});
      return {code: result.code, body: result.body};
    };
    const publishInTest = () => {
      try { const r = publish(site, loadInstallConfig(cfg), 'course-public', dirs.content); return {code: 0, body: {ok: true, release_id: r.release}}; } catch (error) { return {code: 1, body: {ok: false, error: error.code}}; }
    };
    const publishOnce = label => {
      const refused = publishDirect();
      assert.deepEqual(refused, {code: 1, body: {ok: false, error: 'not_via_ops_lock'}});
      const result = publishInTest();
      assert.equal(result.code, 0, JSON.stringify(result.body));
      receipt.releases[label] = {...JSON.parse(sh(node, [siteTool, 'status', '--config', cfg])).public, releaseId: result.body.release_id};
      assert.equal(result.body.release_id, receipt.releases[label].current);
      return result;
    };
    if (JC120_SHA) {
      const git = args => sh('git', ['-C', dirs.content, '-c', 'core.hooksPath=/dev/null', ...args]);
      const buildAll = () => {
        const out = {};
        for (const target of ['student-pages', 'materials-920']) {
          const result = adapter({op: 'build', target});
          assert.equal(result.code, 0, `${target}: ${JSON.stringify(result.body)}`);
          const r = JSON.parse(fs.readFileSync(path.join(dirs.content, 'live-build', target, 'build-receipt.json'), 'utf8'));
          out[target] = {source_commit: r.source_commit, source_matches_commit: r.source_matches_commit, artifacts: Object.fromEntries(r.artifacts.filter(a => a.audience === 'public').map(a => [a.path, a.sha256]))};
        }
        return out;
      };
      const baselineCommit = git(['rev-parse', 'HEAD']).trim();
      const before = buildAll();
      publishOnce('baseline');
      const source = path.join(dirs.content, 'lecture/新手投資講座/估值三把尺_九堂互動課.html');
      const text = fs.readFileSync(source, 'utf8');
      assert.equal(text.split(OLD_TERM).length - 1, 1);
      fs.writeFileSync(source, text.replace(OLD_TERM, NEW_TERM));
      git(['add', '--', 'lecture/新手投資講座/估值三把尺_九堂互動課.html']);
      git(['-c', 'user.name=jc121-test', '-c', 'user.email=jc121@localhost', 'commit', '--quiet', '--no-verify', '-m', 'JC-121 isolated term edit']);
      const editCommit = git(['rev-parse', 'HEAD']).trim();
      const after = buildAll();
      assert.equal(after['student-pages'].source_commit, editCommit);
      assert.equal(after['student-pages'].source_matches_commit, true);
      const valPath = 'live-build/student-pages/valuation-ai-ccl.html';
      assert.notEqual(after['student-pages'].artifacts[valPath], before['student-pages'].artifacts[valPath]);
      publishOnce('edited');
      receipt.build = {baselineCommit, editCommit, before, after, sourceUnchangedInHistory: sh('git', ['-C', dirs.content, 'show', `${baselineCommit}:lecture/新手投資講座/分享教材/valuation-ai-ccl.html`]).includes(OLD_TERM)};
    } else {
      publishOnce('synthetic');
    }

    // ---- 起 P4 服務與課程入口（子程序，命令同 launchd 樣板）
    for (const unit of ['game-929', 'game-929-v2', 'pen-game', 'presenter-sync', 'gateway']) {
      const script = path.join(codeRoot, 'scripts/course-live/site', unit === 'gateway' ? 'gateway.mjs' : 'services.mjs');
      const child = spawn(node, [script, ...(unit === 'gateway' ? [] : [unit]), '--config', cfg], {cwd: dirs.state, env: {PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8'}, stdio: 'ignore'});
      children.push(child);
    }
    await waitPort(ports.gateway, '/invest-class/materials/course-hub.html');

    // ---- 起 Ops 路由（兩種清單：Ops 該 SHA 範本原樣；P4 外層清單 outer-routes.json）
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenFile = path.join(dirs.secrets, 'mcp-token');
    fs.writeFileSync(tokenFile, token, {mode: 0o600});
    const mcpHits = [];
    const mcp = http.createServer((q, s) => { mcpHits.push(q.method); s.end('mcp'); });
    await new Promise(resolve => mcp.listen(mcpPort, '127.0.0.1', resolve));
    children.push({kill: () => mcp.close()});
    const template = JSON.parse(fs.readFileSync(path.join(opsDir, 'routes.json.example'), 'utf8'));
    const outer = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'outer-routes.json'), 'utf8'));
    const variants = {
      'ops-template': {...template, mcp_token_file: tokenFile},
      'p4-outer': {...template, mcp_token_file: tokenFile, routes: [template.routes.find(r => r.mcp_endpoint), ...outer.routes]},
    };
    const driver = path.join(base, 'ops-driver.py');
    fs.writeFileSync(driver, `import json,sys\nsys.path.insert(0, ${JSON.stringify(opsDir)})\nimport public_router as pr\ndata=json.load(open(sys.argv[1]))\nsrv=pr.make_server(data, port=int(sys.argv[2]), _test_upstreams={'courses':('127.0.0.1',int(sys.argv[3])),'mcp':('127.0.0.1',int(sys.argv[4]))})\nsrv.serve_forever()\n`);

    const id = {
      anonymous: {},
      'presenter-login': {authorization: basic('t', pass.presenter)},
      'host-login': {authorization: basic('t', pass.host)},
      'map-login': {authorization: basic('t', pass.map)},
      'host-token': {authorization: `Bearer ${secrets.host}`},
    };
    const origin = {origin: `https://${PUBLIC_HOST}`};
    const room = crypto.randomBytes(32).toString('base64url'), key = crypto.randomBytes(32).toString('base64url');
    const roomHeaders = {'x-presenter-room': room, 'x-presenter-key': key};
    // [身分, 方法, 路徑, 預期（P4 外層清單）, 額外標頭, body]
    const cases = [
      ['anonymous', 'GET', '/invest-class/game-929/real-v2/player.html', 200],
      ['anonymous', 'GET', '/invest-class/game-929/real-v2/join-qr.svg', 200],
      ['anonymous', 'GET', '/invest-class/game-929/real-v2/api/state', 200],
      ['anonymous', 'POST', '/invest-class/game-929/real-v2/api/join', 201, origin, {nickname: 'NICK'}],
      ['player', 'GET', '/invest-class/game-929/real-v2/api/me', 200],
      ['anonymous', 'GET', '/invest-class/game-929/real-v2/api/me', 401],
      ['anonymous', 'GET', '/invest-class/game-929/player.html', 200],
      ['anonymous', 'POST', '/invest-class/game-929/api/join', 201, origin, {nickname: 'NICK'}],
      ['anonymous', 'GET', '/invest-class/game-929/real-v2/host.html', 404],
      ['host-login', 'GET', '/invest-class/game-929/real-v2/host.html', 404],
      ['host-token', 'GET', '/invest-class/game-929/real-v2/host.html', 404],
      ['anonymous', 'GET', '/invest-class/game-929/host.html', 404],
      ['host-login', 'GET', '/invest-class/game-929/host.html', 404],
      ['anonymous', 'GET', '/invest-class/game-929/real-v2/api/host', 403],
      ['host-token', 'GET', '/invest-class/game-929/real-v2/api/host', 200],
      ['anonymous', 'GET', '/invest-class/game-929/api/host', 401],
      ['host-token', 'GET', '/invest-class/game-929/api/host', 200],
      ['anonymous', 'GET', '/invest-class/presenter-sync/deck.html', 401],
      ['presenter-login', 'GET', '/invest-class/presenter-sync/deck.html', 200],
      ['presenter-login', 'GET', '/invest-class/presenter-sync/notes.html', 200],
      ['anonymous', 'GET', '/invest-class/presenter-sync/api/notes', 403],
      ['presenter-room', 'PUT', '/invest-class/presenter-sync/api/state', 200, {...origin, 'x-presenter-invite': secrets.invite}, {slide: 3}],
      ['presenter-room', 'GET', '/invest-class/presenter-sync/api/notes', 200],
      ['anonymous', 'GET', '/invest-class/materials/course-hub.html', 200],
      ['anonymous', 'GET', '/invest-class/materials/valuation-ai-ccl.html', 200],
      ['anonymous', 'GET', '/invest-class/materials/brochure-2026-09-20.pdf', 200],
      ['anonymous', 'GET', '/invest-class/materials/' + encodeURIComponent('招生簡章-2026-09-20.pdf'), 404],
      ['anonymous', 'GET', '/invest-class/materials/pen-market-game.html', 200],
      ['anonymous', 'GET', '/invest-class/api/pen-game/state', 200],
      ['anonymous', 'GET', '/invest-class/materials/pen-game-control.html', 404],
      ['host-login', 'GET', '/invest-class/materials/pen-game-control.html', 404],
      ['anonymous', 'GET', '/invest-class/api/pen-game/control', 404],
      ['host-login', 'GET', '/invest-class/api/pen-game/control', 404],
      ['host-login', 'POST', '/invest-class/api/pen-game/action', 404, origin, {expectedRevision: 0, action: 'reset'}],
      ['anonymous', 'GET', '/api/pen-game/state', 404],
      ['host-login', 'GET', '/api/pen-game/control', 404],
      ['host-login', 'POST', '/api/pen-game/action', 404, origin, {expectedRevision: 0, action: 'reset'}],
      ['presenter-login', 'GET', '/api/session/bootstrap', 404],
      ['anonymous', 'GET', '/', 404],
      ['anonymous', 'GET', '/industry-map/', 404],
      ['map-login', 'GET', '/industry-map/', 404],
      ['presenter-login', 'GET', '/invest-class/materials/奎叔完整備課-2026-09-15.html', 404],
      ['anonymous', 'GET', '/invest-class/materials/after-class-929.html', 404],
      ['anonymous', 'GET', `/mcp/${'x'.repeat(43)}`, 404],
    ];
    for (const [variant, data] of Object.entries(variants)) {
      const file = path.join(dirs.etc, `${variant}.json`);
      fs.writeFileSync(file, JSON.stringify(data));
      const child = spawn('python3', [driver, file, String(opsPort), String(ports.gateway), String(mcpPort)], {stdio: 'ignore'});
      try {
        await waitPort(opsPort);
        let playerToken = null;
        for (const [who, method, route, expected, extra = {}, body] of cases) {
          const nick = body?.nickname ? {...body, nickname: `合成${variant.slice(0, 3)}${receipt.rows.length}`} : body;
          const headers = {...(id[who] ?? {}), ...(who === 'player' ? {authorization: `Bearer ${playerToken}`} : {}), ...(who === 'presenter-room' ? roomHeaders : {}), ...extra};
          const res = await req(opsPort, {method, path: route, headers, body: nick});
          if (route.endsWith('/real-v2/api/join') && res.status === 201) playerToken = JSON.parse(res.body).token;
          receipt.rows.push({layer: `ops:${variant}→p4`, identity: who, method, path: decodeURI(route), expected, actual: res.status});
        }
        // 學生經兩層讀估值頁
        const val = (await req(opsPort, {path: '/invest-class/materials/valuation-ai-ccl.html'})).body.toString();
        receipt.rows.push({layer: `ops:${variant}→p4`, identity: 'anonymous', method: 'GET', path: '/invest-class/materials/valuation-ai-ccl.html', check: JC120_SHA ? 'new term present, old term absent' : 'served', newTerm: val.includes(NEW_TERM), oldTerm: val.includes(OLD_TERM)});
      } finally { child.kill('SIGTERM'); await new Promise(resolve => child.once('exit', resolve)); }
    }
    // 內部入口（只在本機 18201）：主持頁仍可用
    for (const [route, expected] of [['/invest-class/game-929/real-v2/host.html', 200], ['/invest-class/game-929/host.html', 200]]) {
      const res = await req(ports.gateway, {path: route, headers: {host: `127.0.0.1:${ports.gateway}`}});
      receipt.rows.push({layer: 'p4-internal-loopback', identity: 'anonymous', method: 'GET', path: route, expected, actual: res.status});
    }
    // 改稿沒重建、改稿 build 失敗（舊成品還在）：兩種都拒絕；已上線版號、頁面、上一版不變
    if (JC120_SHA) {
      const git = args => sh('git', ['-C', dirs.content, '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=jc121-test', '-c', 'user.email=jc121@localhost', ...args]);
      const sourceRel = 'lecture/新手投資講座/估值三把尺_九堂互動課.html';
      const source = path.join(dirs.content, sourceRel);
      const status = () => JSON.parse(sh(node, [siteTool, 'status', '--config', cfg]));
      const page = async () => (await req(ports.gateway, {path: '/invest-class/materials/valuation-ai-ccl.html', headers: {host: `127.0.0.1:${ports.gateway}`}})).body.toString();
      const TERM2 = 'JC121第二次改稿';
      const live = status().public;
      receipt.rejections = {};
      // (a) 改稿、commit、跳過 build
      fs.writeFileSync(source, fs.readFileSync(source, 'utf8').replace(NEW_TERM, TERM2));
      git(['add', '--', sourceRel]); git(['commit', '--quiet', '--no-verify', '-m', 'JC-121 edit without rebuild']);
      const skip = publishInTest();
      const afterSkip = status();
      const skipPage = await page();
      receipt.rejections.skipBuild = {headCommit: git(['rev-parse', 'HEAD']).trim(), code: skip.code, body: skip.body, current: afterSkip.public.current, previous: afterSkip.public.previous, lastPublish: afterSkip.lastPublish, served: {newTerm: skipPage.includes(NEW_TERM), term2: skipPage.includes(TERM2)}};
      assert.equal(skip.body.error, 'rebuild_required');
      assert.deepEqual([afterSkip.public.current, afterSkip.public.previous], [live.current, live.previous]);
      assert.deepEqual(afterSkip.lastPublish.rebuildTargets, ['materials-920', 'student-pages']);
      assert.ok(skipPage.includes(NEW_TERM) && !skipPage.includes(TERM2));
      // (b) 改稿讓 build 失敗（刪掉來源並 commit），舊成品仍在 live-build
      git(['rm', '--quiet', '--', sourceRel]); git(['commit', '--quiet', '--no-verify', '-m', 'JC-121 break build']);
      const broken = adapter({op: 'build', target: 'student-pages'});
      const oldArtifact = fs.existsSync(path.join(dirs.content, 'live-build/student-pages/valuation-ai-ccl.html'));
      const failedPublish = publishInTest();
      const afterFail = status();
      const failPage = await page();
      receipt.rejections.failedBuild = {headCommit: git(['rev-parse', 'HEAD']).trim(), build: broken.body, oldArtifactStillThere: oldArtifact, publish: failedPublish.body, current: afterFail.public.current, previous: afterFail.public.previous, served: {newTerm: failPage.includes(NEW_TERM), term2: failPage.includes(TERM2)}};
      assert.equal(broken.body.ok, false);
      assert.equal(oldArtifact, true);
      assert.equal(failedPublish.body.error, 'rebuild_required');
      assert.deepEqual([afterFail.public.current, afterFail.public.previous], [live.current, live.previous]);
      assert.ok(failPage.includes(NEW_TERM) && !failPage.includes(TERM2));
    }
    // 回退：教材回到上一版，經 P4 讀回實際版號與內容
    if (JC120_SHA) {
      const rolled = JSON.parse(sh(node, [siteTool, 'rollback', '--config', cfg, '--root', 'public']));
      const val = (await req(ports.gateway, {path: '/invest-class/materials/valuation-ai-ccl.html'})).body.toString();
      receipt.releases.afterRollback = {current: rolled.current, previous: rolled.previous, servedNewTerm: val.includes(NEW_TERM), servedOldTerm: val.includes(OLD_TERM)};
      assert.equal(rolled.current, receipt.releases.baseline.current);
      assert.equal(val.includes(OLD_TERM) && !val.includes(NEW_TERM), true);
    }
    receipt.mcpStubHits = mcpHits.length;

    if (EVIDENCE) {
      fs.mkdirSync(EVIDENCE, {recursive: true});
      fs.writeFileSync(path.join(EVIDENCE, `two-layer-${JC120_SHA ? 'jc120' : 'synthetic'}.json`), JSON.stringify(receipt, null, 2) + '\n');
    }
    // 判定：P4 外層清單必須全部符合預期；Ops 範本的差異只記錄（由 Ops 修）。
    const bad = receipt.rows.filter(row => row.layer !== 'ops:ops-template→p4' && 'expected' in row && row.expected !== row.actual);
    assert.deepEqual(bad, []);
    const val = receipt.rows.filter(row => row.check && row.layer === 'ops:p4-outer→p4');
    if (JC120_SHA) assert.deepEqual(val.map(r => [r.newTerm, r.oldTerm]), [[true, false]]);
    assert.equal(mcpHits.length, 0);
  } finally {
    for (const child of children) child.kill('SIGTERM');
  }
});
