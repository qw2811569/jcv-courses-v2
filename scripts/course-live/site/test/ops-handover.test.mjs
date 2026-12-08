// 真兩端（三個固定 SHA）：Ops Store.run_adapter（#68）→ #153 live-edit/adapter.py（只作介面）→ 本票 site adapter → site-tool。
// 隔離 HOME／SSD 暫存；合成秘密；收據只記預期、讀回、版號與 SHA，不記 fd 號碼、marker 或秘密。
//   JC121_OPS_REPO JC121_OPS_SHA JC121_JC120_SHA [JC121_SOURCE_REPO] [JC121_EVIDENCE_DIR]
// 成品經 Ops run_adapter build 產生（Ops 新版 build／qr 只送四欄、不繼承 fd）。
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CODE_ROOT} from '../config.mjs';
import {freePort, PUBLIC_HOST, PYTHON} from './helpers.mjs';

const env = process.env;
const OPS_REPO = env.JC121_OPS_REPO, OPS_SHA = env.JC121_OPS_SHA, JC120_SHA = env.JC121_JC120_SHA;
const SOURCE_REPO = env.JC121_SOURCE_REPO ?? '/Volumes/JCV-Projects/app/jcv-courses';
const ready = [OPS_SHA, JC120_SHA].every(s => /^[0-9a-f]{40}$/.test(s ?? '')) && OPS_REPO;
const sh = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 1 << 26, ...opts}); if (r.status) throw Error(`${cmd} ${args[0]}: ${(r.stderr || r.stdout).slice(-800)}`); return r.stdout; };
const last = text => JSON.parse(text.trim().split('\n').pop());

const DRIVER = String.raw`
import fcntl, json, os, subprocess, sys, threading, urllib.request
ops_dir, cfg_path, gw, site_adapter, front, content, site_cfg = sys.argv[1:8]
sys.path.insert(0, ops_dir)
import store as S
st = S.Store(json.load(open(cfg_path)))
status_cmd = json.load(open(os.path.join(os.path.dirname(cfg_path), 'status-cmd.json')))
lock = str(st.repos['courses'].lock_path)
def status():
    return json.loads(subprocess.run(status_cmd, capture_output=True, text=True).stdout)['public']
def page():
    req = urllib.request.Request('http://127.0.0.1:%s/invest-class/materials/valuation-ai-ccl.html' % gw, headers={'Host': '127.0.0.1:%s' % gw})
    try:
        body = urllib.request.urlopen(req, timeout=10).read().decode('utf-8', 'replace')
        return {'status': 200, 'mark': 'JC121-B' if 'JC121-B' in body else ('JC121-A' if 'JC121-A' in body else 'other')}
    except urllib.error.HTTPError as e:
        return {'status': e.code, 'mark': None}
def lock_free():
    # 測試探針（不是 P4 程式）：操作結束後鎖必須沒人持有，證明子程序沒有帶走鎖
    fd = os.open(lock, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB); fcntl.flock(fd, fcntl.LOCK_UN); return True
    except BlockingIOError:
        return False
    finally:
        os.close(fd)
def ops(op, target):
    try:
        out = st.run_adapter('courses', op, target)
        res = {'ok': True, 'release_id': out.get('release_id'), 'artifacts': out.get('artifacts'), 'urls': out.get('urls')}
    except S.ToolError as e:
        res = {'ok': False, 'error': e.args[0] if e.args else str(e)}
    res['lockFreeAfter'] = lock_free()
    return res
def run(adapter, req, fds=()):
    p = subprocess.run([sys.executable, '-B', adapter], input=json.dumps(req).encode(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env={'PATH': '/usr/bin:/bin', 'HOME': os.environ['HOME'], 'LANG': 'C.UTF-8', 'JCV_COURSE_SITE_CONFIG': site_cfg}, pass_fds=fds)
    return json.loads(p.stdout)
def edit(mark):
    src = os.path.join(content, 'lecture/新手投資講座/估值三把尺_九堂互動課.html')
    text = open(src, encoding='utf-8').read()
    for old in ('虛構早餐店', 'JC121-A'):
        if old in text:
            text = text.replace(old, mark, 1); break
    open(src, 'w', encoding='utf-8').write(text)
    g = ['git', '-C', content, '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=jc121-test', '-c', 'user.email=jc121@localhost']
    subprocess.run(g + ['add', '--', 'lecture/新手投資講座/估值三把尺_九堂互動課.html'], check=True)
    subprocess.run(g + ['commit', '--quiet', '--no-verify', '-m', 'JC-121 isolated edit ' + mark], check=True)
    return subprocess.run(g + ['rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
base = {'version': 1, 'op': 'publish', 'target': 'course-public', 'content_root': content}
steps = []
def record(name, expected, actual, **extra):
    steps.append({'step': name, 'expected': expected, 'actual': actual, 'public': status(), 'page': page(), **extra})
record('start', 'nothing published', None)
record('direct #154 site adapter publish (no fd)', {'ok': False, 'error': 'not_via_ops_lock'}, run(site_adapter, base))
record('direct #153 front door publish (number only, nothing inherited)', 'rejected', run(front, {**base, 'lock_fd': 9}))
fd = os.open(lock, os.O_RDWR | os.O_CREAT | os.O_CLOEXEC, 0o600)
record('unlocked lock fd handed to #153 → #154', {'ok': False, 'error': 'lock_not_held'}, run(front, {**base, 'lock_fd': fd}, (fd,)))
os.close(fd)
commit_a = edit('JC121-A')
record('Ops build student-pages (4 fields, no fd)', 'ok, lock free after', ops('build', 'student-pages'), commit=commit_a)
record('Ops build materials-920 (4 fields, no fd)', 'ok, lock free after', ops('build', 'materials-920'), commit=commit_a)
record('Ops publish A', 'ok, release_id == P4 current', ops('publish', 'course-public'), commit=commit_a)
commit_b = edit('JC121-B')
record('Ops build student-pages', 'ok', ops('build', 'student-pages'), commit=commit_b)
record('Ops build materials-920', 'ok', ops('build', 'materials-920'), commit=commit_b)
record('Ops publish B', 'ok, new release_id', ops('publish', 'course-public'), commit=commit_b)
hold = threading.Event(); release = threading.Event()
def holder():
    with st.repos['courses'].transaction():
        hold.set(); release.wait(30)
t = threading.Thread(target=holder); t.start(); hold.wait(10)
try:
    r = st.run_adapter('courses', 'publish', 'course-public'); busy = {'ok': True, 'release_id': r.get('release_id')}
except S.ToolError as e:
    busy = {'ok': False, 'error': e.args[0]}
record('Ops publish while another Ops transaction holds the lock', {'ok': False, 'error': 'busy_try_later'}, busy)
release.set(); t.join()
before = status()
results = [None, None]
def go(i):
    try:
        r = st.run_adapter('courses', 'publish', 'course-public'); results[i] = {'ok': True, 'release_id': r.get('release_id')}
    except S.ToolError as e:
        results[i] = {'ok': False, 'error': e.args[0]}
ts = [threading.Thread(target=go, args=(i,)) for i in range(2)]
[x.start() for x in ts]; [x.join() for x in ts]
record('two concurrent Ops publishes', 'one dispatched; other busy_try_later; current changes at most once', {'results': results}, before=before)
record('Ops qr course-hub (4 fields, no fd)', 'ok, fixed URL, lock free after', ops('qr', 'course-hub'))
print(json.dumps({'steps': steps}), flush=True)
`;

test('real Ops run_adapter → #153 front door → #154 site adapter: direct/unlocked refused, Ops publish ok with original release_id, busy not dispatched', {skip: !ready && 'set JC121_OPS_REPO/JC121_OPS_SHA/JC121_JC120_SHA', timeout: 30 * 60 * 1000}, async () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jc121-opshandover-')));
  const home = path.join(base, 'home');
  fs.mkdirSync(home, {mode: 0o700});
  const node = process.execPath;
  const python = fs.realpathSync(PYTHON);
  const children = [];
  const p4Head = sh('git', ['-C', CODE_ROOT, 'rev-parse', 'HEAD']).trim();
  const receipt = {schema: 'jc121-ops-handover/1', at: new Date().toISOString(), p4Head, p4SiteDirty: sh('git', ['-C', CODE_ROOT, 'status', '--porcelain', '--', 'scripts/course-live/site']).trim() !== '', opsSha: OPS_SHA, jc120Sha: JC120_SHA, artifacts: 'built via Ops run_adapter build (student-pages, materials-920)', commands: {}, steps: []};
  try {
    // Ops 固定 SHA 的 live-edit 程式（唯讀取出）
    const opsDir = path.join(base, 'ops');
    fs.mkdirSync(opsDir);
    for (const name of sh('git', ['-C', OPS_REPO, 'ls-tree', '--name-only', OPS_SHA, 'live-edit/']).trim().split('\n').filter(n => n.endsWith('.py'))) {
      fs.writeFileSync(path.join(opsDir, path.basename(name)), sh('git', ['-C', OPS_REPO, 'show', `${OPS_SHA}:${name}`]));
    }
    // #153 固定 SHA 安裝（受信安裝樹），疊上本票 head 的 site 目錄
    const live = path.join(base, 'live_root.py');
    fs.writeFileSync(live, sh('git', ['-C', SOURCE_REPO, 'show', `${JC120_SHA}:scripts/course-live/content/live_root.py`]));
    const installed = last(sh(python, [live, 'install', '--source', SOURCE_REPO, '--commit', JC120_SHA, '--dest', path.join(base, 'adapters'), '--node', node, '--scratch', path.join(base, 'scratch')], {env: {...env, HOME: home}}));
    const codeRoot = fs.realpathSync(installed.current);
    fs.rmSync(path.join(codeRoot, 'scripts/course-live/site'), {recursive: true, force: true});
    const tar = path.join(base, 'site.tar');
    sh('git', ['-C', CODE_ROOT, 'archive', '-o', tar, 'HEAD', '--', 'scripts/course-live/site']);
    sh('tar', ['-xf', tar, '-C', codeRoot]);
    const content = path.join(base, 'content');
    assert.equal(last(sh(python, [path.join(codeRoot, 'scripts/course-live/content/live_root.py'), 'init', '--source', SOURCE_REPO, '--commit', JC120_SHA, '--root', content], {env: {...env, HOME: home}})).ok, true);
    // 隔離 P4 安裝設定（放在 site/etc/site-install.json 與隔離 opsLockPath；經 JCV_COURSE_SITE_CONFIG／adapter_env 傳入）
    const site = path.join(base, 'site');
    const opsStateDir = path.join(base, 'ops-state');
    fs.mkdirSync(opsStateDir, {recursive: true, mode: 0o700});
    const opsLockPath = path.join(opsStateDir, 'locks', 'global.lock');
    for (const d of ['public', 'runtime', 'state', 'secrets', 'logs', 'etc']) fs.mkdirSync(path.join(site, d), {recursive: true, mode: 0o700});
    const gw = await freePort();
    const install = {version: 1, codeRoot, contentRoot: fs.realpathSync(content), publicRoot: path.join(site, 'public'), runtimeRoot: path.join(site, 'runtime'), stateRoot: path.join(site, 'state'), secretsDir: path.join(site, 'secrets'), logsDir: path.join(site, 'logs'), opsLockPath, node, python, mapRoot: null, forwardedProto: 'https', allowedHosts: [PUBLIC_HOST, `127.0.0.1:${gw}`], ports: {gateway: gw}};
    const cfg = path.join(site, 'etc/site-install.json');
    fs.writeFileSync(cfg, JSON.stringify(install, null, 2));
    const front = path.join(codeRoot, 'live-edit/adapter.py');
    // 課程入口（讀回用）
    children.push(spawn(node, [path.join(codeRoot, 'scripts/course-live/site/gateway.mjs'), '--config', cfg], {env: {PATH: '/usr/bin:/bin', HOME: home}, stdio: 'ignore'}));
    for (let i = 0; i < 100; i++) { const ok = await new Promise(res => http.get({host: '127.0.0.1', port: gw, path: '/', headers: {host: `127.0.0.1:${gw}`}}, r => { r.resume(); res(true); }).on('error', () => res(false))); if (ok) break; await new Promise(r => setTimeout(r, 100)); }
    // Ops 設定（隔離 state_dir，並以 adapter_env 傳 JCV_COURSE_SITE_CONFIG）
    const opsCfg = path.join(base, 'ops-config.json');
    fs.writeFileSync(path.join(base, 'routes.json'), sh('git', ['-C', OPS_REPO, 'show', `${OPS_SHA}:live-edit/templates/routes.json.example`]));
    fs.writeFileSync(opsCfg, JSON.stringify({server: {state_dir: opsStateDir, python, routes_file: path.join(base, 'routes.json'), public_origin: 'https://mac-mini.taila0e378.ts.net'}, repos: {courses: {root: install.contentRoot, public: true, public_prefixes: ['/invest-class/', '/industry-map/'], adapter: front, adapter_timeout: 600, adapter_path_env: '/usr/bin:/bin', adapter_env: {JCV_COURSE_SITE_CONFIG: cfg}, targets: {build: ['student-pages', 'materials-920'], publish: ['course-public'], qr: {'course-hub': '/invest-class/materials/course-hub.html'}}}}}));
    fs.writeFileSync(path.join(base, 'status-cmd.json'), JSON.stringify([node, path.join(codeRoot, 'scripts/course-live/site/site-tool.mjs'), 'status', '--config', cfg]));
    receipt.commands = {
      ops: `Store(config).run_adapter('courses','publish','course-public')  # ops ${OPS_SHA}`,
      frontDoor: `python3 -B <#153 ${JC120_SHA} install>/live-edit/adapter.py`,
      siteAdapter: `python3 -B <same install>/scripts/course-live/site/adapter.py  # #154 ${p4Head}`,
      test: 'TMPDIR=/Volumes/JCV-Projects/cache/jc121-tmp JC121_OPS_REPO=… JC121_OPS_SHA=… JC121_JC120_SHA=… node --test scripts/course-live/site/test/ops-handover.test.mjs',
    };
    const run = spawnSync(python, ['-c', DRIVER, opsDir, opsCfg, String(gw), path.join(codeRoot, 'scripts/course-live/site/adapter.py'), front, install.contentRoot, cfg], {env: {PATH: '/usr/bin:/bin', HOME: home, LANG: 'C.UTF-8'}, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 25 * 60 * 1000});
    assert.equal(run.status, 0, run.stderr.slice(-2000));
    const result = last(run.stdout);
    receipt.steps = result.steps;
    const by = name => result.steps.find(x => x.step.startsWith(name));
    const start = by('start'), direct154 = by('direct #154'), direct153 = by('direct #153'), unlocked = by('unlocked');
    const a = by('Ops publish A'), b = by('Ops publish B'), busy = by('Ops publish while'), concurrent = by('two concurrent'), qrStep = by('Ops qr');
    const builds = result.steps.filter(x => x.step.startsWith('Ops build'));
    assert.equal(start.public.current, null);
    assert.deepEqual(direct154.actual, {ok: false, error: 'not_via_ops_lock'});
    assert.equal(direct153.actual.ok, false);
    assert.deepEqual(unlocked.actual, {ok: false, error: 'lock_not_held'});
    for (const x of [direct154, direct153, unlocked]) assert.equal(x.public.current, null, x.step);
    assert.equal(builds.length, 4);
    for (const x of builds) assert.deepEqual([x.actual.ok, x.actual.lockFreeAfter], [true, true], `${x.step}: ${JSON.stringify(x.actual)}`);
    assert.equal(a.actual.ok, true, JSON.stringify(a.actual));
    assert.equal(a.actual.release_id, a.public.current, 'Ops/MCP release_id == the version P4 switched to');
    assert.deepEqual([a.page.status, a.page.mark, a.actual.lockFreeAfter], [200, 'JC121-A', true]);
    assert.equal(b.actual.ok, true, JSON.stringify(b.actual));
    assert.equal(b.actual.release_id, b.public.current);
    assert.equal(b.public.previous, a.actual.release_id);
    assert.deepEqual([b.page.status, b.page.mark], [200, 'JC121-B']);
    assert.deepEqual(busy.actual, {ok: false, error: 'busy_try_later'});
    assert.deepEqual([busy.public.current, busy.public.previous, busy.page.mark], [b.public.current, b.public.previous, 'JC121-B']);
    const oks = concurrent.actual.results.filter(r => r.ok), busies = concurrent.actual.results.filter(r => !r.ok);
    assert.equal(oks.length + busies.length, 2);
    assert.ok(oks.length >= 1 && busies.every(r => r.error === 'busy_try_later'), JSON.stringify(concurrent.actual));
    if (oks.length === 1) assert.equal(concurrent.public.current, oks[0].release_id);
    assert.equal(qrStep.actual.ok, true, JSON.stringify(qrStep.actual));
    assert.deepEqual(qrStep.actual.urls, ['https://mac-mini.taila0e378.ts.net/invest-class/materials/course-hub.html']);
    assert.equal(qrStep.actual.lockFreeAfter, true);
    assert.equal(qrStep.public.current, concurrent.public.current, 'qr does not switch the release');
    receipt.final = {current: concurrent.public.current, previous: concurrent.public.previous, page: concurrent.page};
  } finally {
    for (const child of children) child.kill('SIGTERM');
    if (env.JC121_EVIDENCE_DIR) { fs.mkdirSync(env.JC121_EVIDENCE_DIR, {recursive: true}); fs.writeFileSync(path.join(env.JC121_EVIDENCE_DIR, 'ops-handover.json'), JSON.stringify(receipt, null, 2) + '\n'); }
  }
});
