// Ops→P4 publish 可信交接 v1：以合成「持鎖方」（照 Ops 不變式：flock 成功才 stamp、clear 才解鎖、pass_fds 只傳這一個）
// 呼叫真的 site adapter.py → site-tool.mjs → lock_verify.py（從 site-install.json 讀 opsLockPath，不靠 ~/.local/state）。
// 真 Ops run_adapter 的跨 repo 驗收在 ops-handover.test.mjs（需外部 env）。
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {SITE_DIR} from '../config.mjs';
import {currentId, previousId} from '../release.mjs';
import {makeRoots, PYTHON, seedContent} from './helpers.mjs';

const HARNESS = String.raw`
import fcntl, json, os, secrets, subprocess, sys
adapter, content, home, lock, scenario = sys.argv[1:6]
os.makedirs(os.path.dirname(lock), mode=0o700, exist_ok=True)
env = {'PATH': '/usr/bin:/bin', 'HOME': home, 'LANG': 'C.UTF-8', 'JCV_COURSE_SITE_CONFIG': os.environ['JCV_COURSE_SITE_CONFIG']}
def stamp(fd):
    n = secrets.randbelow(2 ** 40) + 1
    os.ftruncate(fd, 0); os.pwrite(fd, b'%d\n' % n, 0); os.lseek(fd, n, os.SEEK_SET); return n
def clear(fd):
    os.ftruncate(fd, 0); os.lseek(fd, 0, os.SEEK_SET)
def run(req, fds=()):
    p = subprocess.run([sys.executable, '-B', adapter], input=json.dumps(req).encode(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env, pass_fds=fds, start_new_session=True)
    return {'code': p.returncode, 'body': json.loads(p.stdout)}
def free():
    fd = os.open(lock, os.O_RDWR | os.O_CREAT, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB); fcntl.flock(fd, fcntl.LOCK_UN); return True
    except BlockingIOError:
        return False
    finally:
        os.close(fd)
base = {'version': 1, 'op': 'publish', 'target': 'course-public', 'content_root': content}
out = {}
fd = os.open(lock, os.O_RDWR | os.O_CREAT | os.O_CLOEXEC, 0o600)
if scenario == 'ops':
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB); n = stamp(fd)
    out['result'] = run({**base, 'lock_fd': fd}, (fd,))
    out['offsetUnchanged'] = os.lseek(fd, 0, os.SEEK_CUR) == n
    clear(fd); fcntl.flock(fd, fcntl.LOCK_UN)
    out['freeAfter'] = free()
elif scenario == 'unlocked':
    out['result'] = run({**base, 'lock_fd': fd}, (fd,))
    out['freeAfter'] = free()  # 驗證者沒有取得鎖
elif scenario == 'stale':
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB); stamp(fd); clear(fd); fcntl.flock(fd, fcntl.LOCK_UN)
    os.pwrite(fd, b'12345\n', 0)  # 過期 marker 留在檔裡，但沒人持鎖、offset 也不是它
    out['result'] = run({**base, 'lock_fd': fd}, (fd,))
    out['freeAfter'] = free()
elif scenario == 'other-holder':
    holder = subprocess.Popen([sys.executable, '-c', 'import fcntl,os,secrets,sys\nfd=os.open(sys.argv[1],os.O_RDWR)\nfcntl.flock(fd,fcntl.LOCK_EX)\nn=secrets.randbelow(2**40)+1\nos.ftruncate(fd,0);os.pwrite(fd,b"%d\\n"%n,0);os.lseek(fd,n,0)\nprint("ok",flush=True)\nsys.stdin.read()', lock], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    holder.stdout.readline()
    out['result'] = run({**base, 'lock_fd': fd}, (fd,))  # 自己開的 fd：同 inode、marker>0，但 offset 對不上
    holder.stdin.close(); holder.wait()
elif scenario == 'other-file':
    other = os.open(os.path.join(home, 'other'), os.O_RDWR | os.O_CREAT, 0o600)
    out['result'] = run({**base, 'lock_fd': other}, (other,))
elif scenario == 'no-fd':
    out['result'] = run(base)
elif scenario == 'number-only':
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB); stamp(fd)
    out['result'] = run({**base, 'lock_fd': fd})  # 只給號碼、沒繼承 fd
    clear(fd); fcntl.flock(fd, fcntl.LOCK_UN)
elif scenario == 'held-pass':
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB); stamp(fd)
    out['result'] = run({**base, 'lock_fd': fd}, (fd,))
    clear(fd); fcntl.flock(fd, fcntl.LOCK_UN)
print(json.dumps(out))
`;

test('publish handover: only an inherited, held, stamped Ops lock fd matching site-install.json opsLockPath lets the adapter switch; every other case refuses and leaves the version alone', async () => {
  const roots = await makeRoots();
  seedContent(roots.dirs.content);
  const home = path.join(roots.base, 'home');
  fs.mkdirSync(home, {mode: 0o700});
  const scenario = (name, configFile = roots.configFile, lockPath = roots.install.opsLockPath) => {
    const run = spawnSync(PYTHON, ['-c', HARNESS, path.join(SITE_DIR, 'adapter.py'), roots.dirs.content, home, lockPath, name], {encoding: 'utf8', env: {PATH: process.env.PATH, JCV_COURSE_SITE_CONFIG: configFile}});
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout);
  };
  const versions = () => [currentId(roots.dirs.public), previousId(roots.dirs.public)];
  const evidence = {};
  for (const [name, error] of [['no-fd', 'not_via_ops_lock'], ['number-only', 'not_via_ops_lock'], ['other-file', 'not_via_ops_lock'], ['unlocked', 'lock_not_held'], ['stale', 'not_same_open_file'], ['other-holder', 'not_same_open_file']]) {
    const before = versions();
    const out = scenario(name);
    assert.deepEqual(out.result, {code: 1, body: {ok: false, error}}, name);
    assert.deepEqual(versions(), before, `${name}: version unchanged`);
    if ('freeAfter' in out) assert.equal(out.freeAfter, true, `${name}: verifier did not take the lock`);
    evidence[name] = {expected: error, actual: out.result.body.error, current: versions()[0]};
  }
  const ok = scenario('ops');
  assert.equal(ok.result.code, 0, JSON.stringify(ok.result));
  assert.equal(ok.result.body.release_id, currentId(roots.dirs.public), 'release_id is the version this publish produced');
  assert.equal(ok.offsetUnchanged, true, 'shared offset untouched');
  assert.equal(ok.freeAfter, true);
  assert.equal(fs.existsSync(path.join(home, '.local')), false, 'empty HOME proves ~/.local/state is not used');
  evidence.ops = {expected: 'ok', release_id: ok.result.body.release_id, current: currentId(roots.dirs.public)};

  // 負向測試 1：第二份 site-install.json 的 opsLockPath 指到別的鎖檔 → 不匹配，拒絕切版
  const otherLock = path.join(roots.base, 'other-ops-state', 'locks', 'global.lock');
  fs.mkdirSync(path.dirname(otherLock), {recursive: true, mode: 0o700});
  fs.writeFileSync(otherLock, '', {mode: 0o600});
  const mismatchCfg = path.join(roots.dirs.etc, 'mismatch-install.json');
  const baseInstall = JSON.parse(fs.readFileSync(roots.configFile, 'utf8'));
  fs.writeFileSync(mismatchCfg, JSON.stringify({...baseInstall, opsLockPath: otherLock}, null, 2));
  const mismatch = scenario('held-pass', mismatchCfg, roots.install.opsLockPath);
  assert.deepEqual(mismatch.result, {code: 1, body: {ok: false, error: 'not_via_ops_lock'}});
  assert.equal(currentId(roots.dirs.public), ok.result.body.release_id);

  // 負向測試 2：opsLockPath 設在 contentRoot 內 → adapter 拒認（not_installed）且 lock_verify.py 拒認（not_via_ops_lock）
  const insideLock = path.join(roots.dirs.content, 'evil.lock');
  const insideCfg = path.join(roots.dirs.etc, 'inside-install.json');
  fs.writeFileSync(insideCfg, JSON.stringify({...baseInstall, opsLockPath: insideLock}, null, 2));
  const insideRes = scenario('held-pass', insideCfg, roots.install.opsLockPath);
  assert.deepEqual(insideRes.result, {code: 1, body: {ok: false, error: 'not_installed'}});
  const verifyInside = spawnSync(PYTHON, ['-B', path.join(SITE_DIR, 'lock_verify.py'), '9', '--config', insideCfg], {encoding: 'utf8'});
  assert.equal(verifyInside.status, 1);
  assert.deepEqual(JSON.parse(verifyInside.stdout), {ok: false, error: 'not_via_ops_lock'});

  // 負向測試 3：lock_verify.py 不帶 --config（舊式單參數呼叫）→ 拒絕
  const verifyMissingCfg = spawnSync(PYTHON, ['-B', path.join(SITE_DIR, 'lock_verify.py'), '9'], {encoding: 'utf8'});
  assert.equal(verifyMissingCfg.status, 1);
  assert.deepEqual(JSON.parse(verifyMissingCfg.stdout), {ok: false, error: 'not_via_ops_lock'});

  // 直接用 site-tool CLI 只報號碼：不繼承 fd → 拒絕
  const cli = spawnSync(process.execPath, [path.join(SITE_DIR, 'site-tool.mjs'), 'op', '--config', roots.configFile, '--op', 'publish', '--target', 'course-public', '--content-root', roots.dirs.content, '--lock-fd', '9'], {encoding: 'utf8', env: {PATH: '/usr/bin:/bin', HOME: home}});
  assert.deepEqual(JSON.parse(cli.stdout), {ok: false, error: 'not_via_ops_lock'});
  assert.equal(currentId(roots.dirs.public), ok.result.body.release_id);
  if (process.env.JC121_EVIDENCE_DIR) { fs.mkdirSync(process.env.JC121_EVIDENCE_DIR, {recursive: true}); fs.writeFileSync(path.join(process.env.JC121_EVIDENCE_DIR, 'handover-synthetic.json'), JSON.stringify(evidence, null, 2) + '\n'); }
});
