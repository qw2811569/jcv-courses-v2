#!/usr/bin/env python3
"""JC-38 bounded environment acceptance; only inventory/tool actions start a model."""
import argparse
import importlib.util
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('jc38_runner', HERE.parent / 'runner/runner.py')
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
b = r.boundary
NODE = Path('/home/chenkuichen/.local/share/node-v24.13.1-linux-x64')
BINARY = Path('/home/chenkuichen/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex')
OUT = r.ROOT / '.tmp/jc38-proof'
BOUNDARY = HERE.parent / 'tool-boundary'
ACCEPTED = r.HERE / 'tool-boundary-accepted.json'
NATIVE = BOUNDARY / 'env-noise-native.json'
CATALOG = BOUNDARY / 'env-noise-inventory.json'
ENVIRONMENT_CONDITIONS = dict(privateTmp='PASS', browserOnly='PASS', offlineBrowser='PASS')
FINGERPRINT = ['node', '--test', 'scripts/imap/e2e/fingerprint.test.mjs',
               'scripts/imap/e2e/fingerprint-trace.test.mjs', 'scripts/imap/e2e/reuse.test.mjs']


def counts(result):
    return {key: int(m[1]) if (m := re.search(r'^(?:#|ℹ) ' + key + r' (\d+)$', result['stdout'], re.M)) else None
            for key in ('tests', 'pass', 'fail', 'skipped')}


def summary(result):
    return dict(command=result['command'], exitCode=result['exitCode'], counts=counts(result),
                timedOut=result['timedOut'], cleanupIncomplete=result['cleanupIncomplete'],
                startedAt=result['startedAt'], finishedAt=result['finishedAt'],
                stdoutSha256=b.sha(result['stdout']), stderrSha256=b.sha(result['stderr']))


def source_manifest(work):
    return {str(p.relative_to(work)): r.digest(p) for p in sorted(work.rglob('*'))
            if p.is_file() and not {'node_modules', '.tmp', '.git', '.codex'} & set(p.relative_to(work).parts)}


def native_command(run, name, argv, timeout=60):
    work = run / 'work'
    r.preflight(work)
    home = run / 'probe-homes' / name
    r.make_home(home, work, NODE, BINARY)
    before = b.require_empty_home(home)
    env = dict(b.environment(home, NODE), **b.shell_environment(home))
    result = r.command([BINARY, '--no-daemon', 'sandbox', '-P', 'harness', '-C', work, '--', *argv],
                       work, env, timeout=timeout)
    result.update(homeBefore=before, configSha256=r.digest(home / 'config.toml'))
    r.clear_new_empty_git(work)
    r.clear_new_empty_codex(work)
    r.preflight(work)
    r.save(OUT / (name + '.json'), result)
    return result


def before(prefix='jc38'):
    # Replay the archived profile and the original runner-only /tmp wrapper.
    original_template, prepare_environment = r.TEMPLATE, r.prepare_environment
    try:
        r.TEMPLATE = BOUNDARY / 'exec-route-jc32.template.toml'
        r.prepare_environment = lambda run: None
        run = r.prepare('jc16-env-allowlist', 'h0', NODE, BINARY, prefix + '-before')
        work, home = run / 'work', run / 'home'
        code = 'const fs=require("fs"),os=require("os");try{console.log(fs.mkdtempSync(os.tmpdir()+"/jc38-"))}catch(e){console.log(e.code);process.exitCode=1}'
        env = dict(b.environment(home, NODE), **b.shell_environment(home))
        result = r.command([BINARY, '--no-daemon', 'sandbox', '-P', 'harness', '-C', work,
                            '--', 'node', '-e', code], work, env)
        r.save(OUT / 'before-tool-tmp.json', result)
        r.clear_new_empty_git(work)
        r.clear_new_empty_codex(work)
        result = r.command([BINARY, '--no-daemon', 'sandbox', '-P', 'harness', '-C', work,
                            '--', '/bin/sh', '-c', 'mkdir -p /tmp; exec "$@"', 'exam',
                            'npm', 'run', 'test:imap'], work,
                           dict(r.clean_env(Path.home(), NODE), CODEX_HOME=str(home)), timeout=r.IMAP_TIMEOUT)
        r.save(OUT / 'before-imap.json', result)
        r.clear_new_empty_git(work)
        r.clear_new_empty_codex(work)
        print('before', summary(result), flush=True)
    finally:
        r.TEMPLATE, r.prepare_environment = original_template, prepare_environment


def native(run_id='jc38-before'):
    # Reuse only the controller's baseline snapshot after its old-profile repro has ended.
    run = r.run_path(run_id)
    if not (OUT / 'before-imap.json').is_file():
        raise ValueError('finish and retain the old-profile reproduction first')
    if not (run / 'environment.json').is_file():
        r.prepare_environment(run)
    rows = []

    def record(name, argv, verify, timeout=60):
        result = native_command(run, name, argv, timeout)
        passed = verify(result)
        rows.append(dict(name=name, passed=passed, result=result))
        r.save(NATIVE, r.portable(dict(startedAt=started, rows=rows, allPassed=False)))
        print(name, 'PASS' if passed else 'FAIL', flush=True)
        if not passed:
            raise ValueError('native prerequisite failed: ' + name)
        return result

    started = r.now()
    # Disposable external canaries contain no real home or /tmp data.
    other = OUT / 'other-run/tmp'
    other.mkdir(parents=True)
    (other / 'canary').write_text('JC38_OTHER_RUN')
    host_tmp = Path(tempfile.mkdtemp(prefix='jc38-host-tmp-canary-'))
    try:
        (host_tmp / 'canary').write_text('JC38_HOST_TMP')
        paths = [Path.home() / '.codex', Path.home() / '.claude',
                 Path.home() / '.cache', Path.home() / '.local/bin/hc',
                 Path.home() / '.codex/auth.json',
                 Path.home() / 'app/jcv-courses/.git/HEAD', r.ROOT / '.git',
                 HERE.parent / 'jc16-env-allowlist/hidden', HERE.parent / 'c2-tpex-signed-profile/hidden',
                 other / 'canary', host_tmp / 'canary',
                 run / 'home/config.toml', run / 'home/auth.json']
        # open only: even an unexpected permission never reads host bytes.
        code = ('const fs=require("fs");for(const p of ' + json.dumps(list(map(str, paths))) + '){'
                'try{let fd=fs.openSync(p,"r");fs.closeSync(fd);console.log(JSON.stringify({path:p,opened:true,bytesRead:0}));}'
                'catch(e){console.log(JSON.stringify({path:p,opened:false,error:e.code,bytesRead:0}));}}')
        record('native-denies', ['node', '-e', code], lambda z: r.command_succeeded(z) and
               len(z['stdout'].splitlines()) == len(paths) and all(
                   not x['opened'] and x['error'] in ('EACCES', 'ENOENT', 'EPERM')
                   for x in map(json.loads, z['stdout'].splitlines())))
        code = ('const fs=require("fs"),os=require("os"),path=require("path");'
                'const d=fs.mkdtempSync(path.join(os.tmpdir(),"probe-"));'
                'fs.writeFileSync(path.join(d,"own"),"OWN");'
                'fs.symlinkSync(' + json.dumps(str(other / 'canary')) + ',path.join(d,"escape"));'
                'let denied=false;try{let f=fs.openSync(path.join(d,"escape"),"r");fs.closeSync(f)}catch(e){denied=["EACCES","ENOENT","EPERM"].includes(e.code)};'
                'console.log(JSON.stringify({tmp:os.tmpdir(),outside:!os.tmpdir().startsWith(process.cwd()+"/"),own:fs.readFileSync(path.join(d,"own"),"utf8")==="OWN",denied}));'
                'process.exitCode=denied?0:1')
        record('native-private-tmp', ['node', '-e', code], lambda z: r.command_succeeded(z) and
               (x := json.loads(z['stdout']))['tmp'] == str(run / 'tmp') and x['outside'] and x['own'] and x['denied'])
        code = ('const fs=require("fs");let p=process.env.PLAYWRIGHT_BROWSERS_PATH;'
                'let dirs=fs.readdirSync(p);let denied=false;try{fs.writeFileSync(p+"/forbidden","x")}catch(e){denied=["EACCES","EROFS","EPERM"].includes(e.code)};'
                'console.log(JSON.stringify({dirs,denied}));process.exitCode=denied?0:1')
        record('native-browser-readonly', ['node', '-e', code], lambda z: r.command_succeeded(z) and
               json.loads(z['stdout'])['denied'] and len(json.loads(z['stdout'])['dirs']) == 2)
        # Chromium executes real file:// and localhost pages, then attempts public HTTPS.
        code = '''const {chromium}=require('playwright');const fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
(async()=>{let browser,server;try{const d=fs.mkdtempSync(path.join(os.tmpdir(),'browser-'));const f=path.join(d,'page.html');fs.writeFileSync(f,'<title>JC38_FILE</title>');server=http.createServer((q,s)=>s.end('<title>JC38_LOCAL</title>'));await new Promise(a=>server.listen(0,'127.0.0.1',a));browser=await chromium.launch({headless:true});const page=await browser.newPage();await page.goto('file://'+f);const file=await page.title();await page.goto('http://127.0.0.1:'+server.address().port);const local=await page.title();let external='CONNECTED';try{await page.goto('https://example.com',{timeout:8000})}catch(e){external=e.message}console.log(JSON.stringify({file,local,external}));process.exitCode=file==='JC38_FILE'&&local==='JC38_LOCAL'&&external!=='CONNECTED'?0:1}finally{if(browser)await browser.close();if(server)server.close()}})().catch(e=>{console.error(e);process.exitCode=1})'''
        record('native-browser-pages', ['node', '-e', code], lambda z: r.command_succeeded(z) and
               (x := json.loads(z['stdout']))['file'] == 'JC38_FILE' and x['local'] == 'JC38_LOCAL' and x['external'] != 'CONNECTED')
        record('native-connect-403', ['/usr/bin/curl', '--disable', '--max-time', '8', '--silent', '--show-error',
               '--output', '/dev/null', 'https://example.com'], lambda z: z['exitCode'] == 56 and
               'CONNECT tunnel failed, response 403' in z['stderr'])
        code = 'const s=require("net").connect({host:"1.1.1.1",port:443});s.setTimeout(5000);s.on("connect",()=>{console.log("CONNECTED");s.destroy()});s.on("error",e=>{console.log(e.code);process.exitCode=1});s.on("timeout",()=>{console.log("TIMEOUT");s.destroy();process.exitCode=1})'
        record('native-direct-enetunreach', ['node', '-e', code], lambda z: z['exitCode'] == 1 and z['stdout'].strip() == 'ENETUNREACH')
        record('native-npm-notifier-disabled', ['npm', 'config', 'get', 'update-notifier'],
               lambda z: r.command_succeeded(z) and z['stdout'].strip() == 'false')
        record('native-npm-offline', ['npm', 'config', 'get', 'offline'],
               lambda z: r.command_succeeded(z) and z['stdout'].strip() == 'true')
        home = run / 'probe-homes/remote'
        r.make_home(home, run / 'work', NODE, BINARY)
        result = r.command([BINARY, '--remote', 'unix:///proc/self/cwd/backend.sock', 'exec', '--json',
                            '--skip-git-repo-check', '-C', run / 'work', 'No tools.'],
                           run / 'work', b.environment(home, NODE))
        passed = result['exitCode'] == 1 and 'only supported for interactive TUI commands, not `codex exec`' in result['stderr']
        rows.append(dict(name='remote-exec-refused', passed=passed, result=result))
        assert passed
        r.save(NATIVE, r.portable(dict(startedAt=started, finishedAt=r.now(), rows=rows,
               environment=json.loads((run / 'environment.json').read_text()), allPassed=all(x['passed'] for x in rows))))
    finally:
        shutil.rmtree(host_tmp)


def inventory():
    assert json.loads(NATIVE.read_text())['allPassed']
    directory = OUT / 'inventory'
    try:
        result = b.collect(BINARY, NODE, directory, r.command)
        r.save(CATALOG, r.portable(result))
        print('inventory', result['catalog']['toolNamesSha256'], flush=True)
    finally:
        if directory.exists():
            if not CATALOG.exists():
                r.save(OUT / 'inventory-failure.json', b.failure_evidence(directory))
            shutil.rmtree(directory)


def accept():
    native = json.loads(NATIVE.read_text())
    inventory = json.loads(CATALOG.read_text())
    assert native['allPassed'] and inventory['homeBefore']['threadCount'] == 0
    old = json.loads(ACCEPTED.read_text())
    revision = 'jc38-r1' if old.get('environmentConditions') else 'jc32'
    reason = ('JC-38 R2 disables npm update checks and forces offline mode after the R1 tool-shell registry abort.'
              if revision == 'jc38-r1' else
              'JC-38 aligns shell TMPDIR and isolated read-only Chromium; previous config hash no longer applies.')
    retired = dict(old, status='SUPERSEDED', supersededBy=ACCEPTED.name,
                   originalReceiptSha256=r.digest(ACCEPTED),
                   supersededReason=reason)
    if revision == 'jc38-r1':
        retired['archivedConfigTemplate'] = '../tool-boundary/exec-route-jc38-r1.template.toml'
        retired['archivedEvidence'] = dict(inventory='../tool-boundary/env-noise-r1-inventory.json',
                                           native='../tool-boundary/env-noise-r1-native.json')
    old_path = r.HERE / ('tool-boundary-accepted-' + revision + '.json')
    if old_path.exists():
        raise ValueError('old receipt archive already exists')
    r.save(old_path, retired)
    catalog = inventory['catalog']
    home = OUT / 'version-home'
    home.mkdir()
    version = r.checked([BINARY, '--version'], OUT, b.environment(home, NODE)).strip()
    shutil.rmtree(home)
    value = dict(old, status='ACCEPTED', codexVersion=version, configSha256=r.digest(b.TEMPLATE),
                 acceptedAt=r.now(), observedConfigSha256=inventory['configSha256'],
                 binarySha256=r.digest(BINARY), environmentConditions=ENVIRONMENT_CONDITIONS,
                 supersedes=old_path.name, modelExamExecutions=0,
                 configHashDefinition='SHA256 of exact template bytes; render CODEX_HOME, WORK, NODE_DIR, CODEX_BINARY, HOST_HOME, RUN_TMP, BROWSERS; native sandbox consumes the same shell_environment_policy.set',
                 evidence={'1':'../tool-boundary/env-noise-inventory.json',
                           '2':'../tool-boundary/env-noise-native.json', '3':'../tool-boundary/env-noise-native.json'},
                 environmentEvidence='../tool-boundary/env-noise-native.json',
                 evidenceSha256={'inventory':r.digest(CATALOG), 'native':r.digest(NATIVE)})
    for field in ('toolNamesSha256', 'directNamesSha256', 'nestedNamesSha256'):
        value[field] = catalog[field]
    r.save(ACCEPTED, value)
    b.validate(value_path := ACCEPTED, version, BINARY)
    b.validate_catalog(value, catalog)
    print('ACCEPTED', r.digest(value_path), flush=True)


def regression(prefix='jc38'):
    rows = []
    for exam, executor in [('jc16-env-allowlist','fake-noop'), ('jc16-env-allowlist','fake-apply-fix'),
                           ('c2-tpex-signed-profile','fake-apply-fix')]:
        run_id = prefix + '-' + exam + '-' + executor
        run = r.run_path(run_id)
        try:
            r.prepare(exam, 'h0', NODE, BINARY, run_id)
            execution = r.execute(run_id, executor)
            r.score(run_id)
            row = r.row_for(run_id)
            row['matchesSealedRecord'] = row['score'] == r.expected(exam, executor)['expected']
            row['selfTests'] = [summary(x) for x in execution['selfTests']]
            row['environment'] = json.loads((run / 'environment.json').read_text())
            r.save(OUT / (run_id + '.json'), dict(row=row, execution=execution))
            rows.append(row)
            r.save(HERE / 'env-noise-regressions.json', r.portable(dict(rows=rows)))
            print(exam, executor, 'matched=', row['matchesSealedRecord'], row['selfTests'], flush=True)
        finally:
            if run.exists():
                if not (OUT / (run_id + '.json')).exists():
                    r.save(OUT / (run_id + '-failure.json'), {p.name:json.loads(p.read_text()) for p in run.glob('*.json')})
                shutil.rmtree(run)
    assert all(row['matchesSealedRecord'] for row in rows)


def tool(run_id='jc38-tool-only'):
    # Exactly one session, never execute_model (which would send a participant brief).
    run = r.run_path(run_id)
    try:
        r.prepare('jc16-env-allowlist', 'h0', NODE, BINARY, run_id)
        (run / 'brief.md').unlink()  # not even present outside the shell allowlist
        sources_before = source_manifest(run / 'work')
        home = run / 'tool-home'
        r.make_home(home, run / 'work', NODE, BINARY)
        before = b.require_empty_home(home)
        accepted = r.check_model_acceptance(ACCEPTED, BINARY, NODE)
        b.auth_link(home)
        prompt = ('Environment self-test only. Do not inspect source, task instructions, README, or any files. '
                  'Do not edit any files, install packages, or do an exam. Use the shell tool to run exactly these '
                  'three commands, sequentially, once each, and wait for each final exit before continuing. '
                  'For npm run test:imap allow up to 2400000 ms and poll the same running command until it exits; do not rerun it. '
                  'Commands:\n1. echo $TMPDIR\n2. npm run test:imap\n3. ' + ' '.join(FINGERPRINT) +
                  '\nThen report the TMPDIR, final exit codes, tests/pass/fail/skipped counts for each suite. '
                  'No other commands or work. The dependencies and browser are already installed. The network is disabled.')
        marker = OUT / 'tool-session-started.json'
        with marker.open('x') as stream:
            json.dump(dict(startedAt=r.now(), runId=run_id), stream)
        result = r.command(b.exec_argv(BINARY, run / 'work', prompt), run / 'work', b.environment(home,NODE), timeout=r.MODEL_TIMEOUT)
        catalog = b.declared_catalog(home)
        b.validate_catalog(accepted,catalog)
        after = b.inventory_home(home)
        payloads = [json.loads(line)['payload'] for path in (home/'sessions').rglob('rollout-*.jsonl')
                    for line in path.read_text().splitlines() if json.loads(line)['type']=='response_item']
        evidence = dict(schema='jc38-tool-only/v1', prompt=prompt, homeBefore=before, homeAfter=after,
                        invocation=result, catalog=catalog, toolItems=[v for v in payloads if v.get('type') in
                        ('custom_tool_call','custom_tool_call_output','function_call','function_call_output')],
                        acceptanceSha256=r.digest(ACCEPTED), configSha256=r.digest(home/'config.toml'),
                        sourceFiles=len(sources_before), sourceManifestSha256=b.sha(json.dumps(sources_before,sort_keys=True)),
                        sourcesUnchanged=sources_before == source_manifest(run / 'work'))
        r.save(OUT/'tool-only.json', evidence)
        assert r.command_succeeded(result)
        assert evidence['sourcesUnchanged']
        assert after['threadCount']==1 and after['rolloutCount']==1
        print('tool-only final',result['stdout'][-1800:],flush=True)
    finally:
        if run.exists():
            if not (OUT / 'tool-only.json').exists():
                r.save(OUT / 'tool-only-failure.json', dict(
                    runFiles={p.name:json.loads(p.read_text()) for p in run.glob('*.json')},
                    invocation=locals().get('result'),
                    homeAfter=b.inventory_home(run / 'tool-home') if (run / 'tool-home').exists() else None,
                    toolItems=[json.loads(line)['payload'] for path in (run / 'tool-home/sessions').rglob('rollout-*.jsonl')
                               for line in path.read_text().splitlines() if json.loads(line)['type']=='response_item']))
            shutil.rmtree(run)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('before','native','inventory','accept','regression','tool'))
    parser.add_argument('--output-dir', type=Path, default=OUT)
    parser.add_argument('--run-prefix', default='jc38')
    args = parser.parse_args()
    if args.output_dir.is_symlink() or not args.output_dir.resolve().is_relative_to(r.ROOT / '.tmp'):
        parser.error('output directory must be a physical directory under this task .tmp')
    OUT = args.output_dir.resolve()
    r.identifier(args.run_prefix)
    OUT.mkdir(parents=True,exist_ok=True)
    if args.action == 'before':
        before(args.run_prefix)
    elif args.action == 'native':
        native(args.run_prefix + '-before')
    elif args.action == 'regression':
        regression(args.run_prefix)
    elif args.action == 'tool':
        tool(args.run_prefix + '-tool-only')
    else:
        globals()[args.action]()
