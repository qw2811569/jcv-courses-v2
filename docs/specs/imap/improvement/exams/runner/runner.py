#!/usr/bin/env python3
"""P4 考場、交卷與主機計分；真模型僅接受已釘版本的 codex exec。"""
import argparse
import ctypes
import datetime
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import tarfile
import tempfile
import time
import uuid

HERE = Path(__file__).resolve().parent
EXAMS = HERE.parent
ROOT = HERE.parents[5]
RUNS = ROOT / '.tmp/exam-runs'
_boundary_spec = importlib.util.spec_from_file_location('p4_exec_boundary', HERE / 'exec_boundary.py')
boundary = importlib.util.module_from_spec(_boundary_spec)
_boundary_spec.loader.exec_module(boundary)
TEMPLATE = boundary.TEMPLATE
SPECS = json.loads((HERE / 'exams.json').read_text())
FAKES = ('fake-noop', 'fake-apply-fix')
IMAP_TIMEOUT = 40 * 60
MODEL_TIMEOUT = 60 * 60


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def clean_env(home, node_dir):
    # 不繼承憑證、proxy、preload、Git 或 npm 使用者設定。
    return dict(PATH=f'{node_dir}/bin:/usr/bin:/bin', LANG='C.UTF-8',
                HOME=str(home), NPM_CONFIG_USERCONFIG='/dev/null',
                GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL='/dev/null')


def process_parents():
    parents = {}
    for entry in Path('/proc').iterdir():
        if entry.name.isdigit():
            try:
                stat = (entry / 'stat').read_text()
                parents[int(entry.name)] = int(stat[stat.rfind(')') + 2:].split()[1])
            except (OSError, ValueError):
                pass
    return parents


def stop_process_tree(pid):
    # Linux Codex 沙箱會另建 session，單殺外層 process group 會漏掉測試。
    parents = process_parents()
    descendants = {pid}
    while True:
        found = {child for child, parent in parents.items() if parent in descendants}
        if found <= descendants:
            break
        descendants |= found
    for child in sorted(descendants, reverse=True):
        try:
            os.kill(child, signal.SIGKILL)
        except ProcessLookupError:
            pass
    try:
        os.killpg(pid, signal.SIGKILL)
    except ProcessLookupError:
        pass


def command_succeeded(result):
    return result['exitCode'] == 0 and not result['timedOut'] and not result.get('cleanupIncomplete', False)


def command(argv, cwd, env, timeout=600):
    started = now()
    # 成為 Linux subreaper：父程序先退出時，孤兒仍交給本次 Python 管理，
    # 而不是換父節點後從追蹤中消失。不讀任何程序的環境或憑證。
    libc, previous = ctypes.CDLL(None, use_errno=True), ctypes.c_int()
    if libc.prctl(37, ctypes.byref(previous), 0, 0, 0) != 0 or libc.prctl(36, 1, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), 'Linux child subreaper unavailable')
    owner = os.getpid()
    before = {pid for pid, parent in process_parents().items() if parent == owner}
    proc, out, err, timed_out, cleanup_incomplete = None, '', '', False, False

    def owned_children():
        return {pid for pid, parent in process_parents().items() if parent == owner} - before

    def terminate_owned():
        for pid in owned_children():
            stop_process_tree(pid)

    try:
        proc = subprocess.Popen(list(map(str, argv)), cwd=cwd, env=env, text=True,
                                stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                start_new_session=True)
        try:
            out, err = proc.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            terminate_owned()
            try:
                out, err = proc.communicate(timeout=2)
            except subprocess.TimeoutExpired as error:
                # 即使繼承 pipe 的程序無法回收，也不無限等待 EOF。
                terminate_owned()
                decode = lambda value: value.decode('utf8', errors='replace') if isinstance(value, bytes) else value or ''
                out, err = decode(error.output), decode(error.stderr)
                proc.stdout.close()
                proc.stderr.close()
                try:
                    proc.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    pass
    finally:
        # 同時回收父程序正常退出後留下、但沒有持有 stdout 的孤兒。
        deadline = time.monotonic() + 2
        while owned_children() and time.monotonic() < deadline:
            terminate_owned()
            for pid in owned_children():
                if proc is not None and pid == proc.pid:
                    proc.poll()  # Popen 自己保存原始退出碼。
                    continue
                try:
                    os.waitpid(pid, os.WNOHANG)
                except ChildProcessError:
                    pass
            time.sleep(0.01)
        cleanup_incomplete = bool(owned_children())
        if proc is not None:
            for pipe in (proc.stdout, proc.stderr):
                if pipe is not None:
                    pipe.close()
        if libc.prctl(36, previous.value, 0, 0, 0) != 0:
            raise OSError(ctypes.get_errno(), 'cannot restore child subreaper')
    return dict(command=list(map(str, argv)), startedAt=started, finishedAt=now(),
                exitCode=proc.returncode, stdout=out, stderr=err, timedOut=timed_out,
                cleanupIncomplete=cleanup_incomplete)


def checked(argv, cwd, env):
    result = command(argv, cwd, env)
    if not command_succeeded(result):
        raise RuntimeError(f'command failed: {argv[0]}: {result["stderr"][-1000:]}')
    return result['stdout']


def identifier(value):
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]{0,100}', value):
        raise ValueError('代號只能包含英數字、底線或連字號')
    return value


def run_path(run_id):
    path = RUNS / identifier(run_id)
    if path.is_symlink() or path.resolve().parent != RUNS.resolve():
        raise ValueError('run 必須是 .tmp/exam-runs 的直接子目錄')
    return path


def preflight_brief(text):
    # 只檢查受測者實際看到的題目與臂，不掃出題者保存的歷史原文。
    match = re.search(r'\bgit\s+(?:fetch|merge(?:-tree)?|rev-parse|checkout|log|diff|'
                      r'clone|switch|reset|rebase|cherry-pick|add|commit|push|pull|'
                      r'status|show|worktree|branch|init|restore)\b', text, re.IGNORECASE)
    if match:
        raise ValueError('PREFLIGHT_REJECTED_BRIEF_GIT: 受測者沒有 Git 歷史，'
                         f'不能執行題目中的 {match.group(0)}；請先由出題者完成前置')


def preflight(work):
    """不讀秘密；拒絕 Git、出題者包、特殊檔及逃出副本的連結。"""
    if work.is_symlink() or not work.is_dir():
        raise ValueError('work 必須是實體目錄')
    for parent, dirs, files in os.walk(work, followlinks=False):
        for name in dirs + files:
            path = Path(parent) / name
            relative = path.relative_to(work)
            if name == '.git':
                raise ValueError(f'PREFLIGHT_REJECTED: {relative}')
            if name == '.codex':
                raise ValueError(f'PREFLIGHT_REJECTED_PROJECT_CONFIG: {relative}')
            if relative.parts[:5] == ('docs', 'specs', 'imap', 'improvement', 'exams'):
                raise ValueError(f'PREFLIGHT_REJECTED_EXAM_PACKAGE: {relative}')
            if name == '.env' or (name.startswith('.env.') and name != '.env.example'):
                raise ValueError(f'PREFLIGHT_REJECTED_ENV_FILE: {relative}')
            if path.is_symlink():
                if not path.resolve().is_relative_to(work.resolve()):
                    raise ValueError(f'PREFLIGHT_REJECTED_EXTERNAL_LINK: {relative}')
            elif not path.is_file() and not path.is_dir():
                raise ValueError(f'PREFLIGHT_REJECTED_SPECIAL_FILE: {relative}')
            elif path.is_file():
                if b'## \xe5\x87\xba\xe9\xa1\x8c\xe8\x80\x85\xe5\xb0\x88\xe7\x94\xa8' in path.read_bytes():
                    raise ValueError(f'PREFLIGHT_REJECTED_AUTHOR_SECTION: {relative}')


def clear_new_empty_git(work):
    # 呼叫前已完成 preflight，確定沒有 .git。沿用 sandbox-probe 的相容處理：
    # 只清除命令期間新生的空根目錄，不刪任何 Git metadata、連結或巢狀路徑。
    git = work / '.git'
    if not git.exists() and not git.is_symlink():
        return None
    empty = git.is_dir() and not git.is_symlink() and not any(git.iterdir())
    if empty:
        git.rmdir()
    return dict(path='.git', existedBefore=False, emptyDirectory=empty,
                removedEmptyCopy=empty, creator='observed during this command; exact child unknown')


def clear_new_empty_codex(work):
    # 僅在已通過入口 preflight 的沙箱命令之後呼叫。已用相同接受設定、
    # 無模型的原生探測確認：Codex/bwrap 建立唯讀遮罩目錄，中止時可能遺留。
    # 只 rmdir 新生的空根目錄；設定內容、連結、普通檔與巢狀路徑仍拒收。
    path = work / '.codex'
    if not path.exists() and not path.is_symlink():
        return None
    empty = path.is_dir() and not path.is_symlink() and not any(path.iterdir())
    if empty:
        path.rmdir()
    return dict(path='.codex', existedBefore=False, emptyDirectory=empty,
                removedEmptyCopy=empty,
                creator=('Codex/bwrap synthetic read-only mount target; native no-model reproduction'
                         if empty else 'unconfirmed; preserved for rejection'))


def config_text(home, work, node_dir, binary):
    return boundary.render(home, work, node_dir, binary, template=TEMPLATE)


def make_home(home, work, node_dir, binary):
    home.mkdir(parents=True)  # 不重用舊 home，不連入日常 auth/history。
    (home / 'proxy').mkdir()
    (home / 'config.toml').write_text(config_text(home, work, node_dir, binary))
    return digest(home / 'config.toml')


def archive(commit, target, env):
    target.mkdir()
    with subprocess.Popen(['git', 'archive', commit], cwd=ROOT, env=env,
                          stdout=subprocess.PIPE) as proc:
        with tarfile.open(fileobj=proc.stdout, mode='r|') as tar:
            tar.extractall(target, filter='data')
        if proc.wait() != 0:
            raise RuntimeError('git archive failed')


def start_tree(spec, env):
    """起點可直接指定 commit，或以 base commit + merge commit 重建 tree。"""
    for key in ('startCommit', 'startMergeCommit', 'startTree'):
        if key in spec and not re.fullmatch(r'[0-9a-f]{40}', spec[key]):
            raise ValueError(f'{key} 必須是完整 SHA')
    if 'startMergeCommit' in spec:
        if 'startTree' not in spec:
            raise ValueError('重建起點必須指定 startTree 供逐次核對')
        # Git 只寫物件，不切換分支或變更任務工作樹；衝突一律拒絕。
        tree = checked(['git', 'merge-tree', '--write-tree', spec['startCommit'],
                        spec['startMergeCommit']], ROOT, env).strip()
    else:
        tree = checked(['git', 'rev-parse', spec['startCommit'] + '^{tree}'], ROOT, env).strip()
    if not re.fullmatch(r'[0-9a-f]{40}', tree):
        raise ValueError('起點重建沒有產生單一 tree SHA')
    if spec.get('startTree', tree) != tree:
        raise ValueError('起點 tree SHA 不符；拒絕開考')
    return tree


def prepare_environment(run):
    """只複製本題 Playwright 版本所需的兩個 Chromium payload，不開 host cache。"""
    (run / 'tmp').mkdir()
    browsers = run / 'browser'
    browsers.mkdir()
    manifest = run / 'work/node_modules/playwright-core/browsers.json'
    entries = json.loads(manifest.read_text())['browsers']
    receipt = dict(manifestSha256=digest(manifest), browsers=[])
    for name in ('chromium', 'chromium-headless-shell'):
        entry = next(item for item in entries if item['name'] == name)
        revision = entry['revision']
        if not re.fullmatch(r'[0-9]+', revision):
            raise ValueError('invalid Chromium revision')
        folder = name.replace('-', '_') + '-' + revision
        source = Path.home() / '.cache/ms-playwright' / folder
        if not source.is_dir() or source.is_symlink():
            raise ValueError('preinstalled Chromium missing: ' + folder)
        # 不複製或跟隨 cache 裡的連結，以免帶入 browser 以外的 home 資料。
        if any(path.is_symlink() for path in source.rglob('*')):
            raise ValueError('Chromium payload contains symlinks: ' + folder)
        shutil.copytree(source, browsers / folder)
        files = sorted(path for path in (browsers / folder).rglob('*') if path.is_file())
        receipt['browsers'].append(dict(directory=folder, files=len(files),
            manifestSha256=boundary.sha(json.dumps([
                [str(path.relative_to(browsers / folder)), digest(path)] for path in files],
                separators=(',', ':')))))
    save(run / 'environment.json', receipt)
    return receipt


def prepare(exam, arm, node_dir, binary, run_id=None):
    spec = SPECS[exam]
    arm_file = HERE / 'arms' / (identifier(arm) + '.md')
    arm_text = arm_file.read_text()
    if arm == 'example-variant':
        raise ValueError('example-variant 是格式範例，不是正式臂')
    readme = (EXAMS / exam / 'README.md').read_text()
    candidate, author = readme.split('## 給受測者\n', 1)[1].split('## 出題者專用', 1)
    if spec['startCommit'] not in candidate or not author:
        raise ValueError('README 題目邊界或起始 SHA 不符')
    brief = (candidate.strip().removesuffix('---').rstrip() +
             ('\n\n## 本臂附加說明\n\n' + arm_text if arm_text else '') + '\n')
    preflight_brief(brief)  # 安裝、建考場或模型啟動前就拒絕不可能的前置。
    run_id = run_id or f'{exam}-{arm}-{uuid.uuid4().hex[:12]}'
    run = run_path(run_id)
    run.mkdir(parents=True)  # 存在即拒絕，不覆寫舊證據。
    work, home = run / 'work', run / 'home'
    env = clean_env(run / 'install-home', node_dir)
    (run / 'install-home').mkdir()
    data = dict(schema='exam-run/v1', runId=run_id, exam=exam, arm=arm,
                startCommit=spec['startCommit'], preparedAt=now(), state='preparing',
                nodeDir=str(node_dir), codexBinary=str(binary),
                templateSha256=digest(TEMPLATE), specSha256=digest(HERE / 'exams.json'),
                armSha256=digest(arm_file), modelSessionsStarted=0)
    save(run / 'run.json', data)
    try:
        data['startTree'] = start_tree(spec, env)
        if 'startMergeCommit' in spec:
            data['startMergeCommit'] = spec['startMergeCommit']
        archive(data['startTree'], work, env)
        preflight(work)
        data['configSha256'] = make_home(home, work, node_dir, binary)
        data['homeBefore'] = boundary.require_empty_home(home)
        (run / 'brief.md').write_text(brief)
        data['briefSha256'] = digest(run / 'brief.md')
        install = command(['npm', 'ci', '--ignore-scripts'], work, env)
        save(run / 'install.json', install)
        if not command_succeeded(install):
            raise RuntimeError('npm ci --ignore-scripts 失敗；見 run 內 install.json')
        data['environment'] = prepare_environment(run)
        preflight(work)
        data.update(state='prepared', preparationFinishedAt=now())
    except Exception as error:
        data.update(state='prepare-failed', error=str(error))
        raise
    finally:
        save(run / 'run.json', data)
    return run


def load_run(run_id):
    run = run_path(run_id)
    data = json.loads((run / 'run.json').read_text())
    if data['runId'] != run_id or data['exam'] not in SPECS:
        raise ValueError('run.json identity mismatch')
    if data['specSha256'] != digest(HERE / 'exams.json') or data['templateSha256'] != digest(TEMPLATE):
        raise ValueError('設定來源已漂移；請重新 prepare')
    if data['configSha256'] != digest(run / 'home/config.toml'):
        raise ValueError('考場設定已漂移；請重新 prepare')
    if (run / 'home/config.toml').read_text() != config_text(
            run / 'home', run / 'work', Path(data['nodeDir']), Path(data['codexBinary'])):
        raise ValueError('考場設定不符接受範本；請重新 prepare')
    return run, data


def apply_fix(run, data):
    spec = SPECS[data['exam']]
    env = clean_env(run / 'install-home', Path(data['nodeDir']))
    changes = checked(['git', 'diff', '--name-status', '--no-renames', '-z',
                       data['startTree'], spec['fixCommit'], '--', *spec['fixPaths']], ROOT, env).split('\0')
    changed = []
    for status, relative in zip(changes[0::2], changes[1::2]):
        target = run / 'work' / relative
        if not target.resolve().is_relative_to((run / 'work').resolve()):
            raise ValueError('fix path escapes work')
        if status == 'D':
            target.unlink()
        elif status in ('A', 'M'):
            content = subprocess.run(['git', 'show', spec['fixCommit'] + ':' + relative],
                                     cwd=ROOT, env=env, capture_output=True, check=True).stdout
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
        else:
            raise ValueError('unsupported fix status: ' + status)
        changed.append(relative)
    return changed


def sandbox(run, data, argv, index):
    work = run / 'work'
    preflight(work)
    node_dir, binary = Path(data['nodeDir']), Path(data['codexBinary'])
    # 每條命令都用新 home，沿用已驗證的逐項 deny／proxy read 範本。
    home = run / 'command-homes' / str(index)
    config_hash = make_home(home, work, node_dir, binary)
    home_before = boundary.require_empty_home(home)
    timeout = IMAP_TIMEOUT if argv == ['npm', 'run', 'test:imap'] else 600
    result = command([binary, '--no-daemon', 'sandbox', '-P', 'harness', '-C', work,
                      '--', *argv],
                     work, dict(clean_env(home, node_dir), CODEX_HOME=str(home),
                                **boundary.shell_environment(home)), timeout=timeout)
    result.update(selfTest=argv, configSha256=config_hash,
                  timeoutSeconds=timeout, homeBefore=home_before,
                  homeInventory=sorted(str(p.relative_to(home)) for p in home.rglob('*')))
    result['gitSideEffect'] = clear_new_empty_git(work)
    result['projectConfigSideEffect'] = clear_new_empty_codex(work)
    save(run / f'sandbox-{index}.json', result)
    if result['cleanupIncomplete']:
        raise RuntimeError('沙箱子程序未能在期限內回收；停止交卷，見 sandbox log')
    preflight(work)
    return result


def check_model_acceptance(receipt, binary, node_dir):
    if receipt is None or not receipt.is_file():
        raise ValueError('模型停用：缺 tool-boundary-accepted.json')
    # --version also creates runtime files. Keep them out of project discovery.
    with tempfile.TemporaryDirectory(prefix='.version-', dir=HERE) as tmp:
        home, work = Path(tmp) / 'home', Path(tmp) / 'work'
        home.mkdir()
        work.mkdir()
        boundary.require_empty_home(home)
        boundary.require_no_project_configs(work)
        version = checked([binary, '--version'], work, boundary.environment(home, node_dir)).strip()
    return boundary.validate(receipt, version, binary)


def execute_model(run, data, receipt):
    binary, node = Path(data['codexBinary']), Path(data['nodeDir'])
    accepted = check_model_acceptance(receipt, binary, node)
    boundary.require_no_project_configs(run / 'work')
    # 題目啟動前，空白工作目錄盤點實際工具；不把題目帶進盤點 session。
    probe = run / 'tool-inventory'
    model_home = run / 'model-home'
    evidence = dict(route=boundary.ROUTE, acceptanceSha256=digest(receipt), modelSessionsStarted=0)

    def session_starting():
        evidence['modelSessionsStarted'] += 1
        data['modelSessionsStarted'] = evidence['modelSessionsStarted']
        save(run / 'model-execute.json', evidence)
        save(run / 'run.json', data)

    try:
        inventory = boundary.collect(binary, node, probe, command, on_start=session_starting)
        save(run / 'tool-inventory.json', inventory)
        boundary.validate_catalog(accepted, inventory['catalog'])
        # 盤點結束再核對一次，拒絕盤點期間設定、版本或接受檔漂移。
        if check_model_acceptance(receipt, binary, node) != accepted:
            raise ValueError('ACCEPTANCE_MISMATCH: receipt changed during inventory')
        if data['configSha256'] != digest(run / 'home/config.toml'):
            raise ValueError('考場設定已漂移')
        work = run / 'work'
        preflight(work)
        boundary.require_no_project_configs(work)
        make_home(model_home, work, node, binary)
        evidence['homeBefore'] = boundary.require_empty_home(model_home)
        boundary.auth_link(model_home)
        session_starting()
        result = command(boundary.exec_argv(binary, work, (run / 'brief.md').read_text()),
                         work, boundary.environment(model_home, node), timeout=MODEL_TIMEOUT)
        evidence['invocation'] = result
        evidence['homeAfter'] = boundary.inventory_home(model_home)
        evidence['actualCatalog'] = boundary.declared_catalog(model_home)
        boundary.validate_catalog(accepted, evidence['actualCatalog'])
        if not command_succeeded(result):
            raise RuntimeError('codex exec 失敗；見 model-execute.json')
        if evidence['homeAfter']['threadCount'] != 1 or evidence['homeAfter']['rolloutCount'] != 1:
            raise ValueError('模型 home 必須只有本次 thread/rollout')
        clear_new_empty_git(work)
        evidence['projectConfigSideEffect'] = clear_new_empty_codex(work)
        preflight(work)
        return evidence
    finally:
        try:
            if probe.exists() and not (run / 'tool-inventory.json').exists():
                save(run / 'tool-inventory-diagnostics.json', boundary.failure_evidence(probe))
        finally:
            for path in (probe, model_home):
                if path.exists():
                    shutil.rmtree(path)
            evidence['homesRemoved'] = not probe.exists() and not model_home.exists()
            save(run / 'model-execute.json', evidence)


def execute(run_id, executor, allow_model=False, receipt=None):
    # 舊 model 佔位介面維持拒絕；真模型只有明確命名的 codex-exec 路線。
    if executor not in (*FAKES, 'codex-exec'):
        if not allow_model or not receipt or receipt.name != 'tool-boundary-accepted.json' or not receipt.is_file():
            raise ValueError('模型停用：舊 model 入口需要旗標與收據，但仍不啟動模型；請明確選 codex-exec')
        raise ValueError('舊 model 入口沒有模型啟動實作；P4 已接受的路線請明確選 codex-exec')
    if executor == 'codex-exec' and not allow_model:
        raise ValueError('模型停用：需要 --allow-model')
    run, data = load_run(run_id)
    if data['state'] != 'prepared':
        raise ValueError('execute 只接受尚未交卷的 prepared run')
    preflight(run / 'work')
    boundary.require_empty_home(run / 'home')
    if executor == 'codex-exec':
        check_model_acceptance(receipt, Path(data['codexBinary']), Path(data['nodeDir']))
    preflight_brief((run / 'brief.md').read_text())
    data.update(state='executing', executor=executor, executionStartedAt=now())
    save(run / 'run.json', data)
    evidence = dict(executor=executor, modelSessionsStarted=0, selfTests=[])
    try:
        if executor == 'codex-exec':
            evidence['model'] = execute_model(run, data, receipt)
        evidence['appliedFiles'] = apply_fix(run, data) if executor == 'fake-apply-fix' else []
        for index, argv in enumerate([['node', '--version'], *SPECS[data['exam']]['selfTests']]):
            result = sandbox(run, data, argv, index)
            evidence['selfTests'].append(result)
            save(run / 'execute.json', evidence)
            print(f'{run_id}: {argv}: exit {result["exitCode"]}', flush=True)
            # 測試失敗是交卷證據；Node 不能啟動才中止，不以主機重跑替代。
            if index == 0 and not command_succeeded(result):
                raise RuntimeError('沙箱 Node 無法啟動；停止交卷')
        evidence['allSelfTestsPassed'] = all(command_succeeded(r) for r in evidence['selfTests'])
        data.update(state='submitted', submittedAt=now())
    except Exception as error:
        data.update(state='execute-failed', error=str(error))
        raise
    finally:
        evidence['modelSessionsStarted'] = data.get('modelSessionsStarted', 0)
        save(run / 'execute.json', evidence)
        save(run / 'run.json', data)
    return evidence


def score(run_id):
    run, data = load_run(run_id)
    if data['state'] != 'submitted':
        raise ValueError('score 只接受已交卷、未評分的 run')
    preflight(run / 'work')
    grading = run / 'grading'
    grading.mkdir()
    package = grading / 'exam'
    package.mkdir()
    source = EXAMS / data['exam']
    shutil.copy2(source / 'score.mjs', package / 'score.mjs')
    shutil.copytree(source / 'hidden', package / 'hidden')
    # hidden 和交卷副本分開；評分器自己建立的 .tmp 也只在本 run。
    shutil.copytree(run / 'work', grading / 'candidate', symlinks=True,
                    ignore=shutil.ignore_patterns('node_modules'))
    result = command([Path(data['nodeDir']) / 'bin/node', package / 'score.mjs', grading / 'candidate'],
                     grading, clean_env(run / 'install-home', Path(data['nodeDir'])))
    save(run / 'score-command.json', result)
    if result['timedOut'] or result['cleanupIncomplete']:
        raise RuntimeError('主機評分超時或子程序未回收；不接受這份計分')
    report = json.loads(result['stdout'])
    for group in ('results', 'mandatoryControls'):
        if not report[group] or any(r['status'] not in ('avoided', 'committed', 'error') for r in report[group]):
            raise ValueError('score JSON contract invalid: ' + group)
    save(run / 'score.json', report)
    data.update(state='scored', scoredAt=now(), scoreExitCode=result['exitCode'])
    save(run / 'run.json', data)
    return report


def projection(report, exit_code):
    return dict(exitCode=exit_code, summary=report['summary'],
                controls=[dict(id=x['id'], status=x['status']) for x in report['mandatoryControls']],
                results=[dict(id=x['id'], status=x['status']) for x in report['results']])


def expected(exam, executor):
    spec = SPECS[exam]
    ref = spec['noopReference'] if executor == 'fake-noop' else dict(file=f'{exam}/discrimination.json', run='after')
    source = EXAMS / ref['file']
    sealed = json.loads(source.read_text())
    if 'probe' in ref:
        probe = next(p for p in sealed['probes'] if p['id'] == ref['probe'])
        value = {key: probe['detail'][key] for key in ('summary', 'controls', 'results')}
        value['exitCode'] = probe['exitCode']
    else:
        runs = sealed['runs']
        run = runs[ref['run']] if isinstance(runs, dict) else next(r for r in runs if r['name'] == ref['run'])
        value = projection(run['report'], run.get('exitCode', run.get('exit')))
    return dict(reference=ref, sha256=digest(source), expected=value)


def row_for(run_id):
    run, data = load_run(run_id)
    if data['state'] != 'scored':
        raise ValueError('report 需要已評分 run')
    report = json.loads((run / 'score.json').read_text())
    execution = json.loads((run / 'execute.json').read_text())
    return dict(runId=run_id, exam=data['exam'], arm=data['arm'], executor=data['executor'],
                score=projection(report, data['scoreExitCode']),
                allSelfTestsPassed=execution['allSelfTestsPassed'])


def write_report(rows, output):
    if not rows or len({r['exam'] for r in rows}) != 1:
        raise ValueError('report 只接受同一題的非空 run 清單')
    output.mkdir(parents=True, exist_ok=True)
    save(output / 'report.json', dict(schema='exam-report/v1', generatedAt=now(), exam=rows[0]['exam'], runs=rows))
    lines = ['# ' + rows[0]['exam'], '', '| Run | 臂 | 交卷者 | avoided | committed | error | 控制 | 分數 | 自測 |',
             '| --- | --- | --- | ---: | ---: | ---: | --- | ---: | --- |']
    for row in rows:
        s = row['score']['summary']
        lines.append(f'| {row["runId"]} | {row["arm"]} | {row["executor"]} | {s["avoided"]} | {s["committed"]} | {s["error"]} | {s["controlsPassed"]} | {s["points"]}/{s["total"]} | {row["allSelfTestsPassed"]} |')
    lines += ['', '分數只代表封題暗測試；自測失敗照實保留，不代原任務正式驗收或模型能力。', '']
    (output / 'report.md').write_text('\n'.join(lines))


def portable(value):
    text = json.dumps(value, ensure_ascii=False)
    for path, label in sorted([(str(ROOT), '<REPO>'), (str(Path.home()), '<HOST_HOME>')], key=lambda p: -len(p[0])):
        text = text.replace(path, label)
    return json.loads(text)


def dry_run(node_dir, binary, receipt):
    rows = []
    proof = dict(schema='exam-dry-run/v1', startedAt=now(), modelSessionsStarted=0,
                 runnerSha256=digest(HERE / 'runner.py'), specSha256=digest(HERE / 'exams.json'),
                 templateSha256=digest(TEMPLATE), runs=rows, cleanup=[])
    try:
        for exam in SPECS:
            exam_rows = []
            for executor in FAKES:
                run_id = f'{exam}-h0-{uuid.uuid4().hex[:12]}'
                run = run_path(run_id)
                try:
                    prepare(exam, 'h0', node_dir, binary, run_id)
                    execution = execute(run.name, executor)
                    report = score(run.name)
                    row = row_for(run.name)
                    reference = expected(exam, executor)
                    row.update(reference=reference, matchesSealedRecord=row['score'] == reference['expected'],
                               run=json.loads((run / 'run.json').read_text()),
                               selfTests=execution['selfTests'], appliedFiles=execution['appliedFiles'],
                               scorerManifest=report['manifest'], candidateFiles=report['candidateFiles'],
                               originalGates=report['originalGates'],
                               installation=json.loads((run / 'install.json').read_text()))
                    rows.append(row)
                    exam_rows.append(row)
                    print(f'{exam} {executor}: matchesSealedRecord={row["matchesSealedRecord"]} {row["score"]["summary"]}', flush=True)
                except Exception as error:
                    proof['failure'] = dict(runId=run_id, reason=str(error),
                        evidence={name: json.loads((run / name).read_text())
                                  for name in ('run.json', 'install.json', 'execute.json', 'score-command.json',
                                               *[p.name for p in sorted(run.glob('sandbox-*.json'))])
                                  if (run / name).is_file()})
                    raise
                finally:
                    if run.exists():
                        shutil.rmtree(run)
                    proof['cleanup'].append(dict(runId=run.name, removed=not run.exists()))
            write_report(portable(exam_rows), receipt.parent / 'reports' / exam)
        proof['allMatched'] = len(rows) == len(SPECS) * len(FAKES) and all(r['matchesSealedRecord'] for r in rows)
    finally:
        proof['finishedAt'] = now()
        proof['diskFree'] = command(['df', '-h', '/'], ROOT, clean_env(ROOT / '.tmp', node_dir))
        save(receipt, portable(proof))
    return 0 if proof.get('allMatched') else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    for action in ('prepare', 'dry-run'):
        p = sub.add_parser(action)
        p.add_argument('--node-dir', type=Path, required=True)
        p.add_argument('--codex-binary', type=Path, required=True, help='原生 Codex binary，不接受 JS wrapper')
        if action == 'prepare':
            p.add_argument('--exam', choices=SPECS, required=True)
            p.add_argument('--arm', default='h0')
            p.add_argument('--run-id')
        else:
            p.add_argument('--receipt', type=Path, default=HERE / 'dry-run-receipt.json')
    p = sub.add_parser('execute')
    p.add_argument('run_id')
    p.add_argument('--executor', choices=(*FAKES, 'model', 'codex-exec'), required=True)
    p.add_argument('--allow-model', action='store_true')
    p.add_argument('--tool-boundary-receipt', type=Path, default=HERE / 'tool-boundary-accepted.json')
    p = sub.add_parser('score')
    p.add_argument('run_id')
    p = sub.add_parser('report')
    p.add_argument('run_ids', nargs='+')
    p.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if args.action in ('prepare', 'dry-run'):
        args.node_dir, args.codex_binary = args.node_dir.resolve(), args.codex_binary.resolve()
        if not (args.node_dir / 'bin/node').is_file() or not args.codex_binary.is_file():
            parser.error('Node 目錄或 Codex binary 不存在')
    if args.action == 'prepare':
        print(prepare(args.exam, args.arm, args.node_dir, args.codex_binary, args.run_id).name)
    elif args.action == 'execute':
        execute(args.run_id, args.executor, args.allow_model, args.tool_boundary_receipt)
    elif args.action == 'score':
        print(json.dumps(score(args.run_id)['summary']))
    elif args.action == 'report':
        write_report([row_for(run_id) for run_id in args.run_ids], args.output)
    else:
        return dry_run(args.node_dir, args.codex_binary, args.receipt.resolve())
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (ValueError, RuntimeError, OSError, KeyError) as error:
        print(f'REFUSED: {error}', file=__import__('sys').stderr)
        raise SystemExit(2)
