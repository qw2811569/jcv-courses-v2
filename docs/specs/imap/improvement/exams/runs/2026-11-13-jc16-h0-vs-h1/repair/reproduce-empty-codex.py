#!/usr/bin/env python3
"""Native, model-free origin probe and before/after submission check."""
import importlib.util
import json
import os
from pathlib import Path
import select
import shutil
import subprocess
import threading
import time

OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[7]
spec = importlib.util.spec_from_file_location('jc34_origin_runner', ROOT / 'docs/specs/imap/improvement/exams/runner/runner.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
NODE = Path('/home/chenkuichen/.local/share/node-v24.13.1-linux-x64')
BINARY = Path('/home/chenkuichen/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex')
probe = OUT / 'native-fixed-probe'
probe.mkdir()
work, home = probe / 'work', probe / 'home'
work.mkdir()
runner.preflight(work)
config_hash = runner.make_home(home, work, NODE, BINARY)
trace = OUT / 'native-fixed-probe.strace'
record = dict(schema='jc34-native-origin-and-fix/v1', modelSessionsStarted=0,
              configSha256=config_hash, templateSha256=runner.digest(runner.TEMPLATE),
              binarySha256=runner.digest(BINARY), hostBefore=[], hostTransitions=[],
              protocol=[], processes={})
proc = subprocess.Popen(['strace', '-f', '-ttt', '-s', '512', '-e',
    'trace=mkdir,mkdirat,rmdir,mount', '-o', str(trace), str(BINARY), '--no-daemon',
    'app-server', '--strict-config', '--listen', 'stdio://'], cwd=work,
    env=runner.boundary.environment(home, NODE), stdin=subprocess.PIPE,
    stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
pending = b''
stop = threading.Event()


def send(i, method, params):
    message = dict(id=i, method=method, params=params)
    record['protocol'].append(dict(direction='request', message=message))
    proc.stdin.write((json.dumps(message) + '\n').encode())
    proc.stdin.flush()


def receive(i):
    global pending
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        while b'\n' in pending:
            line, pending = pending.split(b'\n', 1)
            if not line:
                continue
            message = json.loads(line)
            record['protocol'].append(dict(direction='response', message=message))
            if message.get('id') == i:
                return message
        if proc.poll() is not None:
            raise RuntimeError('app-server exited before response')
        if select.select([proc.stdout], [], [], 0.05)[0]:
            pending += os.read(proc.stdout.fileno(), 65536)
    raise TimeoutError(str(i))


def watch():
    previous = None
    while not stop.is_set():
        state = {}
        for name in ('.codex', '.aws', '.git', '.agents'):
            path = work / name
            try:
                stat = path.lstat()
                state[name] = dict(inode=stat.st_ino, empty=path.is_dir() and not any(path.iterdir()))
            except FileNotFoundError:
                pass
        if state != previous:
            record['hostTransitions'].append(dict(at=runner.now(), entries=state))
            previous = state
        if trace.exists():
            for line in trace.read_text(errors='replace').splitlines():
                pid = line.split(' ', 1)[0]
                if pid.isdigit() and pid not in record['processes']:
                    try:
                        base = Path('/proc') / pid
                        record['processes'][pid] = dict(comm=(base / 'comm').read_text().strip(), executable=os.readlink(base / 'exe'))
                    except OSError:
                        pass
        time.sleep(0.005)


watcher = threading.Thread(target=watch)
watcher.start()
try:
    send(1, 'initialize', dict(clientInfo=dict(name='jc34-native-fix', version='1'),
        capabilities=dict(experimentalApi=True, explicitGatewayOauth=True)))
    record['initialize'] = receive(1)
    proc.stdin.write(b'{"method":"initialized","params":{}}\n')
    proc.stdin.flush()
    # This inert command neither creates project directories nor invokes a model.
    send(2, 'command/exec', dict(command=['node', '-e', 'setTimeout(()=>{},5000)'],
        cwd=str(work), permissionProfile='harness', timeoutMs=8000))
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline and not (work / '.codex').is_dir():
        time.sleep(0.005)
    assert (work / '.codex').is_dir(), 'harness did not create the target'
    time.sleep(0.05)
    record['interruptionAt'] = runner.now()
    runner.stop_process_tree(proc.pid)
    proc.wait(timeout=3)
    stop.set()
    watcher.join()
    record['gitSideEffect'] = runner.clear_new_empty_git(work)
    try:
        runner.preflight(work)
    except ValueError as error:
        record['beforeFixSubmissionError'] = str(error)
    else:
        raise AssertionError('native residue did not reproduce preflight failure')
    assert 'PREFLIGHT_REJECTED_PROJECT_CONFIG' in record['beforeFixSubmissionError']
    record['cleanup'] = runner.clear_new_empty_codex(work)
    runner.preflight(work)
    record['afterFixSubmission'] = 'PASS'
    # Preserve nonempty candidate configuration and the original refusal.
    (work / '.codex').mkdir()
    canary = work / '.codex/keep.toml'
    canary.write_text('# diagnostic, no credentials\n')
    record['nonemptyCleanup'] = runner.clear_new_empty_codex(work)
    try:
        runner.preflight(work)
    except ValueError as error:
        record['nonemptySubmissionError'] = str(error)
    else:
        raise AssertionError('nonempty candidate configuration accepted')
    assert canary.read_text() == '# diagnostic, no credentials\n'
    record['nonemptyPreserved'] = True
    record['homeInventory'] = runner.boundary.inventory_home(home)
    assert record['homeInventory']['threadCount'] == 0
    assert record['homeInventory']['rolloutCount'] == 0
finally:
    if proc.poll() is None:
        runner.stop_process_tree(proc.pid)
        proc.wait(timeout=3)
    stop.set()
    watcher.join()
    record['serverExitCode'] = proc.returncode
    record['stderr'] = proc.stderr.read().decode(errors='replace')
    record['finishedAt'] = runner.now()
    record['straceSha256'] = runner.digest(trace)
    runner.save(OUT / 'native-fixed-probe.json', record)
    shutil.rmtree(probe)
print(json.dumps({key: record[key] for key in ('modelSessionsStarted',
    'beforeFixSubmissionError', 'cleanup', 'afterFixSubmission',
    'nonemptySubmissionError', 'nonemptyPreserved')}, ensure_ascii=False))
