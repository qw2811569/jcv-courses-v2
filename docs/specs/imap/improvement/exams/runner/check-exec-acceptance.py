#!/usr/bin/env python3
"""JC-38 native binding negatives; never starts a model or changes the accepted file."""
import importlib.util
import argparse
import json
from pathlib import Path
import tempfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('runner', HERE / 'runner.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
BINARY = Path('/home/chenkuichen/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex')
NODE = Path('/home/chenkuichen/.local/share/node-v24.13.1-linux-x64')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--receipt', type=Path, help='write a new receipt only when explicitly requested')
    parser.add_argument('--codex-binary', type=Path, default=BINARY)
    parser.add_argument('--node-dir', type=Path, default=NODE)
    args = parser.parse_args()
    binary, node = args.codex_binary.resolve(), args.node_dir.resolve()
    original = HERE / 'tool-boundary-accepted.json'
    before_hash = runner.digest(original)
    accepted = runner.check_model_acceptance(original, binary, node)
    inventory = HERE.parent / 'tool-boundary/env-noise-inventory.json'
    native = HERE.parent / 'tool-boundary/env-noise-native.json'
    assert accepted['evidenceSha256'] == dict(inventory=runner.digest(inventory), native=runner.digest(native))
    assert json.loads(native.read_text())['allPassed']
    catalog = json.loads(inventory.read_text())['catalog']
    runner.boundary.validate_catalog(accepted, catalog)
    cases = [dict(case='unaltered bindings', result='PASS')]
    for name in ('jc32', 'jc38-r1'):
        retired = HERE / ('tool-boundary-accepted-' + name + '.json')
        if name == 'jc38-r1':
            previous = json.loads(retired.read_text())
            assert runner.digest(HERE / previous['archivedConfigTemplate']) == previous['configSha256']
            assert {key:runner.digest(HERE / path) for key,path in previous['archivedEvidence'].items()} == previous['evidenceSha256']
        try:
            runner.check_model_acceptance(retired, binary, node)
        except ValueError as error:
            assert 'ACCEPTANCE_MISMATCH' in str(error)
            cases.append(dict(case='superseded ' + name + ' receipt', result='REFUSED', error=str(error)))
        else:
            raise AssertionError('accepted superseded ' + name + ' receipt')
    with tempfile.TemporaryDirectory(prefix='jc32-acceptance-') as tmp:
        copy = Path(tmp) / original.name
        runner.RUNS = Path(tmp) / 'runs'
        run = runner.run_path('empty-gate-check')
        (run / 'work').mkdir(parents=True)
        config_hash = runner.make_home(run / 'home', run / 'work', node, binary)
        runner.save(run / 'run.json', dict(runId=run.name, exam='jc16-env-allowlist',
                    state='prepared', configSha256=config_hash,
                    templateSha256=runner.digest(runner.TEMPLATE),
                    specSha256=runner.digest(HERE / 'exams.json'),
                    nodeDir=str(node), codexBinary=str(binary)))
        for field in ('codexVersion', 'configSha256', 'route', 'binarySha256', 'environmentConditions'):
            changed = dict(accepted, **{field: 'intentional-invalid-value'})
            runner.save(copy, changed)
            try:
                runner.execute(run.name, 'codex-exec', True, copy)
            except ValueError as error:
                assert 'ACCEPTANCE_MISMATCH' in str(error)
                cases.append(dict(case=field + ' changed in temporary copy', result='REFUSED', error=str(error)))
            else:
                raise AssertionError('accepted altered ' + field)
            assert json.loads((run / 'run.json').read_text())['state'] == 'prepared'
            assert not (run / 'tool-inventory').exists()
        changed = dict(accepted, toolNamesSha256='0' * 64)
        runner.save(copy, changed)
        checked = runner.check_model_acceptance(copy, binary, node)
        try:
            runner.boundary.validate_catalog(checked, catalog)
        except ValueError as error:
            cases.append(dict(case='actual catalog hash mismatch', result='REFUSED', error=str(error)))
        else:
            raise AssertionError('accepted altered tool hash')
        home = Path(tmp) / 'home'
        home.mkdir()
        assert runner.boundary.require_empty_home(home)['threadCount'] == 0
        (home / 'state_5.sqlite').touch()
        try:
            runner.boundary.require_empty_home(home)
        except ValueError as error:
            cases.append(dict(case='reused home with sqlite', result='REFUSED', error=str(error)))
        else:
            raise AssertionError('accepted reused home')
        candidate = Path(tmp) / 'candidate'
        candidate.mkdir()
        (candidate / '.codex').mkdir()
        try:
            runner.preflight(candidate)
        except ValueError as error:
            cases.append(dict(case='candidate project .codex', result='REFUSED', error=str(error)))
        else:
            raise AssertionError('accepted candidate .codex')
        parent = Path(tmp) / 'ancestor'
        work = parent / 'child/work'
        work.mkdir(parents=True)
        (parent / '.codex').mkdir()
        try:
            runner.boundary.require_no_project_configs(work)
        except ValueError as error:
            cases.append(dict(case='ancestor project .codex', result='REFUSED', error=str(error).replace(tmp, '<TEMP>')))
        else:
            raise AssertionError('accepted ancestor .codex')
        stdin = runner.command([str(node / 'bin/node'), '-e',
                     'process.stdin.resume();let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log(s.length));'],
                     Path(tmp), runner.clean_env(Path(tmp), node), timeout=2)
        assert runner.command_succeeded(stdin) and stdin['stdout'].strip() == '0'
        cases.append(dict(case='child stdin explicitly closed', result='PASS', command=stdin))
    assert runner.digest(original) == before_hash
    assert runner.IMAP_TIMEOUT == 2400
    result = dict(schema='p4-exec-binding-checks/v1', modelSessionsStarted=0,
                  receiptUnchanged=True, acceptanceSha256=before_hash, cases=cases,
                  timeoutSeconds=runner.IMAP_TIMEOUT)
    if args.receipt:
        runner.save(args.receipt, result)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
