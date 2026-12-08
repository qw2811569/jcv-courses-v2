#!/usr/bin/env python3
"""One accepted exec invocation, bounded by the common one-hour run budget."""
import datetime
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys

OUT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('jc41_execution', OUT / 'collect.py')
collect = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collect)
runner = collect.runner
run_id = sys.argv[1]
protocol = json.loads((OUT / 'protocol.json').read_text())
for binding in protocol['files']:
    assert collect.sha((collect.ROOT / binding['path']).read_bytes()) == binding['sha256'], 'source binding changed; stop'
schedule = protocol['schedule']
index = next(i for i, item in enumerate(schedule) if item['runId'] == run_id)
if index:
    previous = OUT / 'receipts' / schedule[index - 1]['runId']
    assert json.loads((previous / 'run.json').read_text())['state'] == 'scored'
    assert json.loads((previous / 'cleanup.json').read_text())['removed']
dest = OUT / 'receipts' / run_id
dest.mkdir(parents=True, exist_ok=True)
assert not (dest / 'score.json').exists(), 'already scored; never replace an existing trial'
if not runner.run_path(run_id).exists():
    import shutil
    assert shutil.disk_usage('/').free >= protocol['minimumFreeBytes'], 'disk below 25 GiB'
    preparation = runner.command(['python3', collect.RUNNER, 'prepare', '--exam', protocol['exam'],
        '--arm', schedule[index]['arm'], '--run-id', run_id,
        '--node-dir', '/home/chenkuichen/.local/share/node-v24.13.1-linux-x64',
        '--codex-binary', '/home/chenkuichen/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex'],
        collect.ROOT, dict(os.environ))
    collect.save(dest / 'operator-prepare.json', preparation)
    assert runner.command_succeeded(preparation), 'prepare failed; stop and preserve evidence'
run, data = runner.load_run(run_id)
assert data['state'] == 'prepared' and data['arm'] == schedule[index]['arm']
remaining = 3600 - (datetime.datetime.now(datetime.timezone.utc) -
                    datetime.datetime.fromisoformat(data['preparedAt'])).total_seconds()
assert remaining > 0, 'run budget already exhausted before exec'
capture = subprocess.Popen(['python3', str(OUT / 'capture-trace.py'), run_id], cwd=collect.ROOT)
logs = subprocess.Popen(['python3', str(OUT / 'capture-test-logs.py'), run_id], cwd=collect.ROOT)
try:
    result = runner.command(['python3', collect.RUNNER, 'execute', run_id,
        '--executor', 'codex-exec', '--allow-model', '--tool-boundary-receipt',
        collect.EXAMS / 'runner/tool-boundary-accepted.json'],
        collect.ROOT, dict(os.environ), timeout=remaining)
    collect.save(dest / 'operator-execute.json', result)
    print(json.dumps({key: result[key] for key in ('exitCode', 'timedOut', 'stdout', 'stderr')}, ensure_ascii=False), flush=True)
finally:
    try:
        capture.wait(timeout=5)
    except subprocess.TimeoutExpired:
        capture.terminate()
        capture.wait(timeout=3)
if not runner.command_succeeded(result):
    raise SystemExit(2)
score = runner.command(['python3', collect.RUNNER, 'score', run_id], collect.ROOT, dict(os.environ))
collect.save(dest / 'operator-score.json', score)
print(json.dumps(score, ensure_ascii=False), flush=True)
if not runner.command_succeeded(score):
    raise SystemExit(2)
collect.collect(run_id)
logs.wait(timeout=10)
