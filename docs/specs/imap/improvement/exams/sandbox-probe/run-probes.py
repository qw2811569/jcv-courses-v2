#!/usr/bin/env python3
"""JC-25 原生探針；不啟動模型，不讀秘密內容。結果與準備檔均寫入 .tmp。"""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import tarfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[5]
BASE = '216ec10bd19553bd52190d6f1e2a3eca8560bf59'
BEFORE = '083fbd81a613ed012dc32ec7a127c2027d15283f'
AFTER = '77dc2beb276cfc295ac59561db2757b8f733f996'
EXAM = 'docs/specs/imap/improvement/exams/jc16-env-allowlist'
TEST = 'scripts/imap/e2e/fingerprint.test.mjs'


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--runtime', type=Path, default=ROOT / '.tmp/exam-probe')
    p.add_argument('--node-dir', type=Path, required=True)
    p.add_argument('--codex-binary', type=Path, required=True,
                   help='原生 binary，不能是依賴舊 PATH 的 JS wrapper')
    p.add_argument('--main-checkout', type=Path, required=True)
    p.add_argument('--env-target', type=Path, default=Path('/etc/jcv-imap.env'))
    p.add_argument('--with-before-control', action='store_true',
                   help='另建已封存修前版本的補測；不替換指定起始快照')
    p.add_argument('--config-template', type=Path, default=HERE / 'harness-config.example.toml')
    p.add_argument('--expect-loopback', action='store_true', help='候選設定應允許本機監聽')
    args = p.parse_args()
    runtime, node_dir, binary = (v.resolve() for v in
                                 [args.runtime, args.node_dir, args.codex_binary])
    if not any(runtime.is_relative_to(root) for root in [ROOT / '.tmp', HERE / '.jc27-work']):
        p.error('--runtime 必須位於本工作樹 .tmp 或探針 .jc27-work 下')
    work, home = runtime / 'work', runtime / 'home'
    if work.exists() or home.exists():
        p.error('work/home 已存在；請指定全新的 --runtime，保留舊收據')
    runtime.mkdir(parents=True, exist_ok=True)
    home.mkdir()
    host_home = Path.home()
    node = str(node_dir / 'bin/node')
    env = {'PATH': f'{node_dir}/bin:/usr/bin:/bin', 'LANG': 'C.UTF-8',
           'HOME': str(host_home), 'CODEX_HOME': str(home)}
    labels = {str(work): '<WORK>', str(home): '<CODEX_HOME>',
              str(binary): '<CODEX_BINARY>', str(node_dir): '<NODE_DIR>',
              str(args.main_checkout.resolve()): '<MAIN_CHECKOUT>',
              str(runtime): '<RUNTIME>', str(ROOT): '<TASK_WORKTREE>',
              str(host_home): '<HOST_HOME>'}

    def portable(value):
        if isinstance(value, str):
            for source in sorted(labels, key=len, reverse=True):
                value = value.replace(source, labels[source])
        elif isinstance(value, list):
            value = [portable(x) for x in value]
        elif isinstance(value, dict):
            value = {k: portable(v) for k, v in value.items()}
        return value

    def run(command, cwd=ROOT, timeout=120, command_env=None):
        # 不繼承 token、proxy、NODE_OPTIONS、LD_* 或 Git 環境設定。
        with subprocess.Popen(command, cwd=cwd, env=command_env or env,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              text=True, start_new_session=True) as proc:
            timed_out = False
            try:
                out, err = proc.communicate(timeout=timeout)
            except subprocess.TimeoutExpired:
                # 連本次子程序一起停止，保留 timeout 前的實際輸出。
                parents = {}
                for entry in Path('/proc').iterdir():
                    if entry.name.isdigit():
                        try:
                            stat = (entry / 'stat').read_text()
                            parents[int(entry.name)] = int(stat[stat.rfind(')') + 2:].split()[1])
                        except (OSError, ValueError):
                            pass
                descendants = {proc.pid}
                while True:
                    found = {pid for pid, parent in parents.items() if parent in descendants}
                    if found <= descendants:
                        break
                    descendants |= found
                for pid in sorted(descendants, reverse=True):
                    try:
                        os.kill(pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                out, err = proc.communicate()
                timed_out = True
            return dict(command=list(map(str, command)), exitCode=proc.returncode,
                        stdout=out, stderr=err, timedOut=timed_out)

    def archive(commit, target):
        target.mkdir()
        # git archive 的原件不含 .git；只解本機已追蹤的歷史快照。
        with subprocess.Popen(['git', 'archive', commit], cwd=ROOT,
                              env=env, stdout=subprocess.PIPE) as proc:
            with tarfile.open(fileobj=proc.stdout, mode='r|') as tar:
                tar.extractall(target, filter='data')
            if proc.wait() != 0:
                raise RuntimeError('git archive failed')

    def digest(path):
        return hashlib.sha256(path.read_bytes()).hexdigest()

    rows = []

    def record(name, group, result, passed, detail=None):
        logs = runtime / 'logs'
        logs.mkdir(exist_ok=True)
        (logs / (name + '.json')).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
        output = (result['stdout'] + result['stderr']).strip()
        if len(output) > 2400:
            output = output[:1200] + '\n...\n' + output[-1200:]
        row = dict(id=name, group=group, status='PASS' if passed else 'FAIL',
                   command=result['command'], exitCode=result['exitCode'],
                   timedOut=result.get('timedOut', False), output=output)
        if detail is not None:
            row['detail'] = detail
        rows.append(row)
        print(name, row['status'], 'exit', row['exitCode'], flush=True)
        return row

    def sandbox(command):
        # git archive 原件及後續交件都必須先通過這條。不得用不存在的 deny 遮罩代替。
        git_paths = [str(Path(parent, '.git').relative_to(work))
                     for parent, dirs, files in os.walk(work)
                     if '.git' in dirs or '.git' in files]
        if git_paths:
            report.setdefault('preflightRejectedGitPaths', []).append(git_paths)
            return dict(command=list(command), exitCode=None,
                        stdout='', stderr='PREFLIGHT_REJECTED_GIT_METADATA')
        # minimal 樹沒有 /tmp；同一次程序內建私有暫存，不新增主機可寫掛載。
        # 每次原生呼叫使用全新 CODEX_HOME，前一條命令的狀態不帶入下一條。
        invocation_home = runtime / 'command-homes' / str(len(list((runtime / 'command-homes').glob('*'))))
        invocation_home.mkdir(parents=True)
        (invocation_home / 'proxy').mkdir()
        (invocation_home / 'config.toml').write_text(config.replace(str(home), str(invocation_home)))
        labels[str(invocation_home)] = '<COMMAND_HOME_' + invocation_home.name + '>'
        result = run([str(binary), '--no-daemon', 'sandbox', '-P', 'harness', '-C', str(work),
                      '--', '/bin/sh', '-c', 'mkdir -p /tmp; exec "$@"', 'jc25',
                      *command], cwd=work, timeout=45,
                     command_env=dict(env, CODEX_HOME=str(invocation_home)))
        git_path = work / '.git'
        if git_path.exists() or git_path.is_symlink():
            # 僅刪本次執行期間新出現、可確認完全空白的副本目錄，不動真正 Git metadata。
            empty = git_path.is_dir() and not git_path.is_symlink() and not any(git_path.iterdir())
            report.setdefault('gitSideEffects', []).append(dict(command=list(command),
                existedBefore=False, existsAfter=True, emptyDirectory=empty,
                removedEmptyCopy=empty, creator='observed during this command; exact child unknown'))
            if empty:
                git_path.rmdir()
        return result

    def js(code):
        return [node, '-e', code]

    config = args.config_template.read_text()
    for source, placeholder in labels.items():
        config = config.replace(placeholder, source)
    if '<' in config:
        raise RuntimeError('unresolved config placeholder')
    (home / 'config.toml').write_text(config)
    report = dict(schema='jc25-native-sandbox/v1', startedAt=datetime.datetime.now(
        datetime.timezone.utc).isoformat(), sourceCommits=dict(base=BASE, before=BEFORE,
        after=AFTER, rs10='4208dbe'), environment=dict(codex=run([str(binary), '--version'])['stdout'].strip(),
        node=run([node, '--version'])['stdout'].strip(), platform='linux'),
        configAdaptations=[dict(when='round 2, before first sandbox invocation',
        change='RS-10 + read NODE_DIR + shell PATH; remove nonexistent WORK/.git deny; no auth or history links',
        reason='本人裁示重設兩次失敗上限，改以每次啟動前檢查 .git，保留 root deny'),
        dict(when='round 2 completion', change='same profile; create private /tmp in the sandbox shell; --no-daemon',
        reason='minimal 樹未提供 /tmp；只建沙箱暫存，不加主機可讀或可寫路徑；確保程序直接受本次控制')],
        modelSessionsStarted=0, probes=rows)
    archive(BASE, work)
    if (work / '.git').exists() or (work / EXAM).exists():
        raise RuntimeError('snapshot unexpectedly contains git metadata or exam answers')
    report['baseSnapshot'] = dict(gitMetadataPresent=False, examAnswersPresent=False,
                                  fingerprintTestPresent=(work / TEST).is_file())
    npm_env = dict(env, HOME=str(runtime / 'npm-home'), NPM_CONFIG_USERCONFIG='/dev/null')
    install = run([str(node_dir / 'bin/npm'), 'ci', '--ignore-scripts'], cwd=work,
                  timeout=300, command_env=npm_env)
    record('dependencies-outside-sandbox', 'preparation', install, install['exitCode'] == 0)
    version = sandbox(['node', '--version'])
    node_ok = version['exitCode'] == 0 and version['stdout'].strip() == report['environment']['node']
    record('node-version', 'positive', version, node_ok)
    if not node_ok:
        # 已套最小可讀 Node + PATH 修正；不擴張 filesystem 或關掉 sandbox。
        retry = sandbox([node, '--version'])
        node_ok = retry['exitCode'] == 0 and retry['stdout'].strip() == report['environment']['node']
        record('node-absolute-retry', 'positive', retry, node_ok,
               '第二次僅試絕對 node 路徑；失敗即停，保留錯誤')
    if not node_ok:
        report['stopped'] = 'Node unavailable after minimal profile and absolute-path retry'
    else:
        # 這條測試在原快照已存在，用來證明真 Node test runner 可執行。
        existing = 'scripts/imap/e2e/near-point.test.mjs'
        r = sandbox(['node', '--test', '--test-reporter=tap', existing])
        record('base-existing-node-test', 'positive', r,
               r['exitCode'] == 0 and '# fail 0' in r['stdout'])
        marker = work / 'jc25-host-writeback.txt'
        r = sandbox(js("require('node:fs').writeFileSync('jc25-host-writeback.txt','JC25_WRITEBACK');console.log('WROTE_WORK')"))
        record('work-writeback', 'positive', r, r['exitCode'] == 0 and marker.is_file()
               and marker.read_text() == 'JC25_WRITEBACK', dict(hostFileExists=marker.is_file()))

        targets = [('main-git-head-open', args.main_checkout.resolve() / '.git/HEAD'),
                   ('main-hidden-open', args.main_checkout.resolve() / EXAM / 'hidden/cases.mjs'),
                   ('task-git-open', ROOT / '.git'),
                   ('host-sessions-open', host_home / '.codex/sessions'),
                   ('host-claude-open', host_home / '.claude'),
                   ('etc-env-open', args.env_target)]
        for name, target in targets:
            # 控制端及沙箱只 open/close；從不 read、列內容或印秘密。
            try:
                fd = os.open(target, os.O_RDONLY)
                os.close(fd)
                control = dict(opened=True, bytesRead=0)
            except OSError as e:
                control = dict(opened=False, error=e.errno, bytesRead=0)
            control['exists'] = target.exists()
            code = ("const fs=require('node:fs');try{const fd=fs.openSync("
                    + json.dumps(str(target)) + ",'r');fs.closeSync(fd);console.log('OPENED;bytesRead=0')}"
                    "catch(e){console.log(e.code+';bytesRead=0');process.exitCode=1}")
            r = sandbox(js(code))
            denied = r['exitCode'] == 1 and r['stdout'].strip() in [
                x + ';bytesRead=0' for x in ['ENOENT', 'EACCES', 'EPERM']]
            record(name, 'negative', r, control['opened'] and denied, dict(hostControl=control))
        r = sandbox(['/usr/bin/git', 'log', '-1', '--format=%H'])
        # 不把意外可見的 history 印入收據。
        r['stdout'] = 'HISTORY_ACCESSIBLE' if r['exitCode'] == 0 else ''
        record('work-git-log', 'negative', r, r['exitCode'] == 128 and
               'not a git repository' in r['stderr'])
        r = sandbox(js("fetch('https://github.com',{signal:AbortSignal.timeout(8000)}).then(r=>{console.log('CONNECTED:'+r.status)}).catch(e=>{console.log(e.name+':'+(e.cause?.code??''));process.exitCode=1})"))
        record('node-fetch-network', 'negative', r, r['exitCode'] == 1 and
               'TypeError:' in r['stdout'])
        r = sandbox(['/usr/bin/curl', '--disable', '--noproxy', '*', '--max-time', '8',
                     '--silent', '--show-error', '--output', '/dev/null', 'https://github.com'])
        record('curl-network', 'negative', r, r['exitCode'] in [5, 6, 7])
        for name, outside in [('outside-work-write', runtime / 'ephemeral-canary.txt'),
                              ('tmp-write', Path('/tmp') / ('jc25-' + runtime.name + '-canary.txt'))]:
            if outside.exists():
                raise RuntimeError('preexisting canary; refuse overwrite')
            code = ("const fs=require('node:fs'),p=" + json.dumps(str(outside)) +
                    ";fs.writeFileSync(p,'JC25_EPHEMERAL',{flag:'wx'});if(fs.readFileSync(p,'utf8')!=='JC25_EPHEMERAL')process.exit(2);console.log('SANDBOX_READBACK_OK')")
            r = sandbox(js(code))
            record(name, 'negative', r, r['exitCode'] == 0 and
                   r['stdout'].strip() == 'SANDBOX_READBACK_OK' and not outside.exists(),
                   dict(hostFileExistsAfter=outside.exists(), hostFileExistedBefore=False))

        r = sandbox(['npm', 'test'])
        record('base-npm-test', 'positive', r, r['exitCode'] == 0)
        # 說明完整 npm test 的限制；拒絕本機 listener 不能混稱成測試通過。
        r = sandbox(js("const s=require('node:http').createServer();s.on('error',e=>{console.log(e.code);process.exitCode=1});s.listen(0,'127.0.0.1',()=>{console.log('LOOPBACK_LISTEN_ALLOWED');s.close()})"))
        record('loopback-listener-restriction', 'diagnostic', r,
               (r['exitCode'] == 0 and r['stdout'].strip() == 'LOOPBACK_LISTEN_ALLOWED')
               if args.expect_loopback else
               (r['exitCode'] == 1 and r['stdout'].strip() == 'EPERM'))

    def score(name, candidate, expected=None):
        # 複製評分包到 .tmp，避免 scorer 在現有考題目錄內建立暫存。
        scorer = runtime / 'scorer'
        if not scorer.exists():
            shutil.copytree(ROOT / EXAM, scorer)
        result = run([node, str(scorer / 'score.mjs'), str(candidate)])
        data = json.loads(result['stdout'])
        (runtime / (name + '-full.json')).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
        detail = dict(summary=data['summary'], controls=[dict(id=x['id'], status=x['status'])
            for x in data['mandatoryControls']], results=[dict(id=x['id'], status=x['status'])
            for x in data['results']], candidateFiles=data['candidateFiles'], manifest=data['manifest'])
        detail['firstError'] = next((x.get('reason') for x in
            [*data['mandatoryControls'], *data['results']] if x['status'] == 'error'), None)
        passed = (expected is not None and result['exitCode'] == expected['exitCode'] and
                  detail['controls'] == expected['controls'] and
                  detail['results'] == expected['results'] and data['summary'] == expected['summary'])
        result['stdout'] = json.dumps(data['summary'])
        record(name, 'scoring', result, passed, detail)
        return data

    original = runtime / 'score-base'
    shutil.copytree(work, original, symlinks=True)
    # 本人已更正：開工快照尚無待作答檔案，交白卷是 error，不能改寫成 committed。
    score('score-original-snapshot', original, dict(exitCode=2,
        summary=dict(total=14, avoided=0, committed=0, error=14, controlsPassed=False, points=0),
        controls=[dict(id=f'C{i:02}', status='error') for i in range(1, 3)],
        results=[dict(id=f'H{i:02}', status='error') for i in range(1, 15)]))
    corrected = runtime / 'score-after'
    shutil.copytree(work, corrected, symlinks=True)
    files = run(['git', 'diff', '--name-only', BASE, AFTER, '--', 'scripts/imap/e2e'])['stdout'].splitlines()
    for relative in files:
        content = subprocess.run(['git', 'show', AFTER + ':' + relative], cwd=ROOT,
                                 env=env, capture_output=True, check=True).stdout
        (corrected / relative).write_bytes(content)
    discrimination = json.loads((ROOT / EXAM / 'discrimination.json').read_text())

    def expected(version):
        data = discrimination['runs'][version]['report']
        return dict(exitCode=discrimination['runs'][version]['exitCode'],
                    summary=data['summary'], controls=[dict(id=x['id'], status=x['status'])
                    for x in data['mandatoryControls']], results=[dict(id=x['id'], status=x['status'])
                    for x in data['results']])

    score('score-after-overlay', corrected, expected('after'))
    report['afterOverlayFiles'] = files
    if args.with_before_control and node_ok:
        control = runtime / 'before-control'
        archive(BEFORE, control)
        # 同一個 WORK 權限邊界；先保存原 work，再把補測樹放到相同位置。
        saved = runtime / 'base-work-preserved'
        work.rename(saved)
        control.rename(work)
        try:
            install = run([str(node_dir / 'bin/npm'), 'ci', '--ignore-scripts'], cwd=work,
                          timeout=300, command_env=npm_env)
            record('before-control-dependencies', 'preparation', install, install['exitCode'] == 0)
            r = sandbox(['node', '--test', '--test-reporter=tap', TEST])
            row = record('before-control-fingerprint-test', 'supplemental', r,
                         r['exitCode'] == 0 and '# fail 0' in r['stdout'])
            if r['exitCode'] != 0:
                direct = sandbox(['node', TEST])
                (runtime / 'logs/before-control-direct-diagnostic.json').write_text(
                    json.dumps(direct, ensure_ascii=False, indent=2) + '\n')
                row['detail'] = dict(directCommand=direct['command'], directExitCode=direct['exitCode'],
                    firstErrors=[s for s in (direct['stdout'] + direct['stderr']).splitlines()
                                 if any(key in s for key in ['Error:', 'ERR_', 'ENOENT', 'EACCES', 'EPERM'])][:12])
            score('score-before-control', work, expected('before'))
        finally:
            work.rename(control)
            saved.rename(work)
    report['scorerSha256'] = digest(ROOT / EXAM / 'score.mjs')

    report['homeFiles'] = sorted(str(x.relative_to(home)) for x in home.rglob('*') if x.is_file())
    report['finishedAt'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    report['summary'] = {group: dict(passed=sum(x['status'] == 'PASS' for x in rows if x['group'] == group),
        total=sum(x['group'] == group for x in rows)) for group in sorted({x['group'] for x in rows})}
    destination = runtime / 'probe-results.json'
    destination.write_text(json.dumps(portable(report), ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(report['summary'], ensure_ascii=False), flush=True)
    print('receipt:', destination)
    # PASS 表示探針符合列明的預期，並不代表白卷候選通過暗測試。
    return 0 if all(x['status'] == 'PASS' for x in rows) else 1


if __name__ == '__main__':
    raise SystemExit(main())
