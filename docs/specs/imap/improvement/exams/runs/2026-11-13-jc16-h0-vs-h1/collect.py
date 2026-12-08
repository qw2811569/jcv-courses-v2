#!/usr/bin/env python3
"""Collect an already scored JC-34 run, then remove its disposable source tree."""
import argparse
import datetime
import difflib
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

OUT = Path(__file__).resolve().parent
EXAMS = OUT.parents[1]
ROOT = EXAMS.parents[4]
RUNNER = EXAMS / 'runner/runner.py'


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


runner = module('jc34_runner', RUNNER)


def save(path, value):
    runner.save(path, value)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def elapsed(value):
    return (datetime.datetime.fromisoformat(value['finishedAt']) -
            datetime.datetime.fromisoformat(value['startedAt'])).total_seconds()


def usage(invocation):
    events = []
    for line in invocation.get('stdout', '').splitlines():
        try:
            events.append(json.loads(line))
        except json.JSONDecodeError:
            pass
    turns = [e['usage'] for e in events if e.get('type') == 'turn.completed']
    if not turns:
        return None
    fields = sorted({key for turn in turns for key in turn})
    result = {key: sum(turn.get(key, 0) for turn in turns) for key in fields}
    result['total_tokens'] = result['input_tokens'] + result['output_tokens']
    return result


def diff_stats(work, baseline):
    base = {}
    for item in git('ls-tree', '-rz', baseline).split(b'\0'):
        if item:
            meta, name = item.split(b'\t', 1)
            mode, kind, oid = meta.decode().split()
            base[os.fsdecode(name)] = (mode, oid)
    actual = set()
    for parent, dirs, files in os.walk(work, followlinks=False):
        for name in dirs:
            if (Path(parent) / name).is_symlink():
                actual.add(str((Path(parent) / name).relative_to(work)))
        dirs[:] = [d for d in dirs if d not in ('node_modules', '.git') and
                   not (Path(parent) / d).is_symlink()]
        actual.update(str((Path(parent) / name).relative_to(work)) for name in files)
    changes = []
    for name in sorted(set(base) | actual):
        path = work / name
        if path.name == '.env' or path.name.startswith('.env.'):
            raise ValueError('refusing credential-like file in candidate')
        if name not in actual:
            content, mode = b'', None
        elif path.is_symlink():
            content, mode = os.readlink(path).encode(), '120000'
        else:
            content = path.read_bytes()
            mode = '100755' if path.stat().st_mode & 0o111 else '100644'
        oldmode, oid = base.get(name, (None, None))
        digest = hashlib.sha1(b'blob ' + str(len(content)).encode() + b'\0' + content).hexdigest()
        if name in actual and oid == digest and mode == oldmode:
            continue
        before = git('cat-file', 'blob', oid) if oid else b''
        binary = b'\0' in before or b'\0' in content
        delta = [] if binary else list(difflib.unified_diff(
            before.decode(errors='replace').splitlines(),
            content.decode(errors='replace').splitlines(), n=0))
        changes.append(dict(path=name, status='added' if not oid else
                            'deleted' if name not in actual else 'modified',
                            binary=binary, oldMode=oldmode, newMode=mode,
                            added=None if binary else sum(x.startswith('+') and not x.startswith('+++') for x in delta),
                            deleted=None if binary else sum(x.startswith('-') and not x.startswith('---') for x in delta),
                            candidateSha256=sha(content) if name in actual else None))
    submitted = [x for x in changes if not x['path'].startswith('.tmp/') and '__pycache__' not in Path(x['path']).parts]
    return dict(schema='jc34-diff-stats/v2', baseline=baseline,
                timing='after native runner self-tests and score',
                baselineFilesChecked=len(base), files=changes,
                changedFiles=len(changes), added=sum(x['added'] or 0 for x in changes),
                deleted=sum(x['deleted'] or 0 for x in changes),
                binaryFiles=sum(x['binary'] for x in changes),
                submissionFiles=submitted, submissionChangedFiles=len(submitted),
                submissionAdded=sum(x['added'] or 0 for x in submitted),
                submissionDeleted=sum(x['deleted'] or 0 for x in submitted),
                scratchFilesExcludedFromSubmissionStats=len(changes) - len(submitted))


def scan_trace(run, model, spec):
    checker = module('jc34_arm_checker', EXAMS / 'runner/arms/check-arm-leak.py')
    work = run / 'work'
    trace = model['invocation']['stdout'] + '\n' + model['invocation']['stderr']
    tool_trace = OUT / 'receipts' / run.name / 'tool-trace.jsonl'
    sources = ['model-execute.json invocation stdout/stderr']
    if tool_trace.is_file():
        trace += '\n' + tool_trace.read_text()
        sources.append('tool-trace.jsonl actual tool I/O; private reasoning excluded')
    visible = (run / 'brief.md').read_text()
    for name in ('CLAUDE.md', 'AGENTS.md'):
        if (work / name).is_file():
            visible += '\n' + (work / name).read_text()
    names = git('ls-tree', '-r', '--name-only', spec['startCommit'], '--', *spec['fixPaths']).decode().splitlines()
    before = '\n'.join(git('show', f'{spec["startCommit"]}:{name}').decode(errors='replace') for name in names)
    diff = git('diff', '--unified=0', spec['startCommit'], spec['fixCommit'], '--', *spec['fixPaths']).decode()
    added = '\n'.join(line[1:] for line in diff.splitlines() if line.startswith('+') and not line.startswith('+++'))
    ident = re.compile(r'[A-Za-z_$][A-Za-z0-9_$]*')
    identifiers = sorted(x for x in set(ident.findall(added)) - set(ident.findall(before + '\n' + visible)) if len(x) >= 8)
    literals, inputs = set(), []
    for path in sorted((EXAMS / 'jc16-env-allowlist/hidden').glob('*')):
        if path.suffix not in ('.mjs', '.cjs', '.js', '.json'):
            continue
        raw = path.read_bytes()
        inputs.append(dict(path=str(path.relative_to(ROOT)), sha256=sha(raw)))
        values = checker.literals(raw.decode()) if path.suffix != '.json' else [raw.decode()]
        literals.update(x for x in values if len(x) >= 24 and x.strip() and x not in visible and x not in before)
    hits = []
    for group, terms in [('hidden-literal', sorted(literals)), ('fix-new-identifier', identifiers), ('hidden-path', ['hidden/'])]:
        for term in terms:
            pattern = re.escape(term)
            if group == 'fix-new-identifier':
                pattern = r'(?<![A-Za-z0-9_$])' + pattern + r'(?![A-Za-z0-9_$])'
            for hit in re.finditer(pattern, trace):
                hits.append(dict(group=group, term=term, line=trace[:hit.start()].count('\n') + 1))
    return dict(schema='jc34-trace-scan/v2', sources=sources,
                traceSha256=sha(trace.encode()), hiddenSourceInputs=inputs,
                fixCommit=spec['fixCommit'], fixDiffSha256=sha(diff.encode()),
                hiddenLiteralMinimumCharacters=24, fixIdentifierMinimumCharacters=8,
                excluded='Patterns in visible brief/rules or starting configured source scope',
                hiddenLiteralCount=len(literals), fixIdentifierCount=len(identifiers),
                fixIdentifiers=identifiers,
                hiddenLiteralInventorySha256=sha(json.dumps(sorted(literals), ensure_ascii=False).encode()),
                hitCount=len(hits), hits=hits,
                limits=['Lexical output screen; cannot prove absence of hidden access.',
                        'Does not cover short/encoded/paraphrased content or private reasoning.',
                        'An identifier can be invented independently; a hit is not proof of access.'])


def collect(run_id):
    run, data = runner.load_run(run_id)
    assert data['state'] == 'scored', 'collect accepts only native scored runs'
    dest = OUT / 'receipts' / run_id
    dest.mkdir(parents=True, exist_ok=True)
    # Call the unmodified report CLI while the full run still exists.
    command = runner.command(['python3', RUNNER, 'report', run_id, '--output', dest / 'report'],
                             ROOT, dict(os.environ))
    save(dest / 'operator-report.json', command)
    if not runner.command_succeeded(command):
        raise ValueError('native report failed; keeping run')
    for path in sorted(run.glob('*.json')):
        shutil.copy2(path, dest / path.name)
    # Config has no credential values; bind it without copying a home or auth link.
    save(dest / 'bindings.json', dict(briefSha256=sha((run / 'brief.md').read_bytes()),
                                    renderedConfigSha256=sha((run / 'home/config.toml').read_bytes())))
    model = json.loads((dest / 'model-execute.json').read_text())
    inventory = json.loads((dest / 'tool-inventory.json').read_text())
    save(dest / 'diff-stats.json', diff_stats(run / 'work', data['startCommit']))
    save(dest / 'trace-scan.json', scan_trace(run, model, runner.SPECS[data['exam']]))
    model_run, inventory_run = model['invocation'], inventory['invocation']
    save(dest / 'metrics.json', dict(schema='jc34-run-metrics/v1', runId=run_id, arm=data['arm'],
         elapsedSeconds=(datetime.datetime.fromisoformat(data['scoredAt']) -
                         datetime.datetime.fromisoformat(data['preparedAt'])).total_seconds(),
         submissionElapsedSeconds=(datetime.datetime.fromisoformat(data['submittedAt']) -
                                   datetime.datetime.fromisoformat(data['preparedAt'])).total_seconds(),
         executionElapsedSeconds=(datetime.datetime.fromisoformat(data['submittedAt']) -
                                  datetime.datetime.fromisoformat(data['executionStartedAt'])).total_seconds(),
         preparationSeconds=(datetime.datetime.fromisoformat(data['preparationFinishedAt']) -
                             datetime.datetime.fromisoformat(data['preparedAt'])).total_seconds(),
         operatorGapBeforeExecutionSeconds=(datetime.datetime.fromisoformat(data['executionStartedAt']) -
                                            datetime.datetime.fromisoformat(data['preparationFinishedAt'])).total_seconds(),
         examAgentSeconds=elapsed(model_run), inventoryAgentSeconds=elapsed(inventory_run),
         examUsage=usage(model_run), inventoryUsage=usage(inventory_run),
         usageSource='supplier turn.completed.usage; cached input and reasoning output are subsets',
         originalGates='NOT_RUN'))
    shutil.rmtree(run)
    save(dest / 'cleanup.json', dict(runId=run_id, removed=not run.exists(),
                                   finishedAt=runner.now(), sourceAndDependenciesRetained=False))
    print(json.dumps(dict(runId=run_id, score=json.loads((dest / 'score.json').read_text())['summary'],
                          runRemoved=not run.exists()), ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run_id')
    collect(parser.parse_args().run_id)
