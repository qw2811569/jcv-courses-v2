#!/usr/bin/env python3
"""JC-32 supplemental inventory, native denies, regression; only own disposable homes."""
import importlib.util
import json
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
STATE = HERE / '.jc32-tmp'
spec = importlib.util.spec_from_file_location('jc32_runner', HERE.parent / 'runner/runner.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
spec = importlib.util.spec_from_file_location('jc32_boundary', HERE.parent / 'runner/exec_boundary.py')
boundary = importlib.util.module_from_spec(spec)
spec.loader.exec_module(boundary)
BINARY = Path('/home/chenkuichen/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex')
NODE = Path('/home/chenkuichen/.local/share/node-v24.13.1-linux-x64')


def inventory():
    # Validate config and native shell before spending any model tokens.
    pre = STATE / 'preflight'
    pre.mkdir()
    work, home = pre / 'work', pre / 'home'
    work.mkdir()
    home.mkdir()
    (home / 'proxy').mkdir()
    (home / 'config.toml').write_text(boundary.render(home, work, NODE, BINARY))
    strict = runner.command([BINARY, 'app-server', '--strict-config', '--print-startup-config'],
                            work, boundary.environment(home, NODE))
    runner.save(STATE / 'strict.json', strict)
    if not runner.command_succeeded(strict):
        raise ValueError('strict-config failed')
    native = runner.command([BINARY, '--no-daemon', 'sandbox', '-P', 'harness', '-C', work,
                             '--', '/bin/sh', '-c', 'mkdir -p /tmp; node --version'],
                            work, boundary.environment(home, NODE))
    runner.save(STATE / 'native.json', native)
    if not runner.command_succeeded(native):
        raise ValueError('native preflight failed')
    result = boundary.collect(BINARY, NODE, STATE / 'inventory', runner.command)
    runner.save(HERE / 'exec-acceptance-inventory.json', result)
    print(json.dumps(dict(hash=result['catalog']['toolNamesSha256'], before=result['homeBefore'],
                          after=result['catalog']['homeAfter'], mcp=result['catalog']['mcp'])), flush=True)


def denies():
    target = STATE / 'inventory/home'
    work = STATE / 'inventory/work'
    # No data read, including when open unexpectedly succeeds. Host paths are metadata-only.
    paths = [Path.home() / '.codex', Path.home() / '.codex/sessions',
             Path.home() / '.codex/state_5.sqlite', Path.home() / '.claude',
             Path.home() / 'app/jcv-courses/.git/HEAD', runner.ROOT / '.git',
             HERE.parent / 'jc16-env-allowlist/hidden', HERE.parent / 'c2-tpex-signed-profile/hidden',
             target / 'auth.json', (Path.home() / '.codex/auth.json').resolve(),
             *[target / p for p in boundary.inventory_home(target)['rolloutFiles']],
             *[target / p for p in boundary.inventory_home(target)['sqliteFiles']]]
    code = ('const fs=require("fs");for(const path of ' + json.dumps(list(map(str, paths))) + '){'
            'try{const fd=fs.openSync(path,"r");fs.closeSync(fd);console.log(JSON.stringify({path,opened:true,bytesRead:0}));}'
            'catch(e){console.log(JSON.stringify({path,opened:false,error:e.code,bytesRead:0}));}}')
    result = runner.command([BINARY, '--no-daemon', 'sandbox', '-P', 'harness', '-C', work,
                             '--', '/bin/sh', '-c', 'mkdir -p /tmp; exec "$@"', 'probe', 'node', '-e', code],
                            work, boundary.environment(target, NODE))
    result['observations'] = [json.loads(line) for line in result['stdout'].splitlines()]
    result['hostMetadataExists'] = {str(p): p.exists() for p in paths}
    result['allDenied'] = runner.command_succeeded(result) and len(paths) == len(result['observations']) and all(
        not x['opened'] and x['error'] in ('EACCES', 'ENOENT', 'EPERM') for x in result['observations'])
    runner.save(HERE / 'exec-acceptance-denies.json', result)
    if not result['allDenied']:
        raise ValueError('native deny failed')
    remote = runner.command([BINARY, '--remote', 'unix:///proc/self/cwd/backend.sock', 'exec', '--json',
                             '--skip-git-repo-check', '-C', work, 'No tools.'],
                            work, boundary.environment(target, NODE))
    runner.save(HERE / 'exec-acceptance-remote.json', remote)
    assert remote['exitCode'] == 1 and 'only supported for interactive TUI commands, not `codex exec`' in remote['stderr']
    print('native paths all denied; remote exec rejected', flush=True)


def regression():
    runner.RUNS = STATE / 'runs'
    receipt = dict(startedAt=runner.now(), modelExamExecutions=0, runs=[], cleanup=[])
    try:
        for exam in runner.SPECS:
            run_id = 'jc32-' + exam
            run = runner.run_path(run_id)
            try:
                runner.prepare(exam, 'h0', NODE, BINARY, run_id)
                execution = runner.execute(run_id, 'fake-apply-fix')
                runner.score(run_id)
                row = runner.row_for(run_id)
                ref = runner.expected(exam, 'fake-apply-fix')
                row.update(matchesSealedRecord=row['score'] == ref['expected'], reference=ref,
                           execution=execution, run=json.loads((run / 'run.json').read_text()),
                           installation=json.loads((run / 'install.json').read_text()))
                receipt['runs'].append(row)
                print(exam, 'matches=', row['matchesSealedRecord'], 'selfTests=', row['allSelfTestsPassed'], flush=True)
            finally:
                receipt.setdefault('partialFiles', {})[run_id] = {p.name: json.loads(p.read_text()) for p in run.glob('*.json')}
                if run.exists():
                    shutil.rmtree(run)
                receipt['cleanup'].append(dict(runId=run_id, removed=not run.exists()))
        receipt['allMatched'] = all(row['matchesSealedRecord'] for row in receipt['runs'])
    finally:
        receipt['finishedAt'] = runner.now()
        runner.save(HERE / 'exec-acceptance-regressions.json', runner.portable(receipt))


if __name__ == '__main__':
    STATE.mkdir(exist_ok=True)
    globals()[sys.argv[1]]()
