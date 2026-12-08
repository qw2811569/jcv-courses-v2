#!/usr/bin/env python3
"""JC-27 附加正負件；先跑同候選的 run-probes.py，不啟動模型。"""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile

from importlib.util import module_from_spec, spec_from_file_location

HERE = Path(__file__).resolve().parent
spec = spec_from_file_location('jc25', HERE / 'run-probes.py')
jc25 = module_from_spec(spec)
spec.loader.exec_module(jc25)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--runtime', type=Path, required=True)
    p.add_argument('--config-template', type=Path, required=True)
    p.add_argument('--node-dir', type=Path, required=True)
    p.add_argument('--codex-binary', type=Path, required=True)
    args = p.parse_args()
    runtime = args.runtime.resolve()
    if not runtime.is_relative_to(HERE / '.jc27-work'):
        p.error('runtime 必須在本目錄 .jc27-work 內')
    outdir = runtime / 'network-extra'
    outdir.mkdir()  # 拒絕覆寫上一輪證據。
    node_dir, binary = args.node_dir.resolve(), args.codex_binary.resolve()
    env = dict(PATH=f'{node_dir}/bin:/usr/bin:/bin', LANG='C.UTF-8', HOME=str(Path.home()))
    template = args.config_template.read_text()
    rows = []

    def run(command, work, timeout=60, extra_env=None):
        started = datetime.datetime.now(datetime.timezone.utc).isoformat()
        result = subprocess.run(command, cwd=work, env=dict(env, **(extra_env or {})),
                                capture_output=True, text=True, timeout=timeout)
        return dict(command=list(map(str, command)), startedAt=started, exitCode=result.returncode,
                    stdout=result.stdout, stderr=result.stderr)

    def sandbox(command, work):
        for parent, dirs, files in os.walk(work):
            if '.git' in dirs or '.git' in files:
                raise RuntimeError('PREFLIGHT_REJECTED_GIT_METADATA: ' + parent)
        home = outdir / ('home-' + str(len(rows)))
        home.mkdir()
        (home / 'proxy').mkdir()
        config = template
        for key, value in {'<WORK>': work, '<NODE_DIR>': node_dir, '<CODEX_BINARY>': binary,
                           '<CODEX_HOME>': home, '<HOST_HOME>': Path.home()}.items():
            config = config.replace(key, str(value))
        if '<' in config:
            raise RuntimeError('unresolved config placeholder')
        (home / 'config.toml').write_text(config)
        return run([str(binary), '--no-daemon', 'sandbox', '-P', 'harness', '-C', str(work),
                    '--', '/bin/sh', '-c', 'mkdir -p /tmp; exec "$@"', 'jc27', *command],
                   work, extra_env=dict(CODEX_HOME=str(home)))

    def record(name, group, result, passed, **detail):
        row = dict(id=name, group=group, status='PASS' if passed else 'FAIL', **result, **detail)
        rows.append(row)
        (outdir / (name + '.json')).write_text(json.dumps(row, ensure_ascii=False, indent=2) + '\n')
        print(name, row['status'], 'exit', result['exitCode'], detail, flush=True)

    work = runtime / 'work'
    child = "const r=require('node:child_process').spawnSync(process.execPath,['-e',\"console.log('READY')\"]);console.log(JSON.stringify({status:r.status,error:r.error?.code??null,stdout:r.stdout?.toString(),bytes:r.stdout?.length}));process.exitCode=r.status===0&&!r.error&&r.stdout?.toString()==='READY\\n'?0:1"
    for place, call in [('host', run), ('sandbox', sandbox)]:
        r = call(['node', '-e', child], work)
        record(place + '-spawnSync', 'control' if place == 'host' else 'positive', r,
               r['exitCode'] == 0 and json.loads(r['stdout'])['bytes'] == 6)

    loop = "const http=require('node:http');const s=http.createServer((q,r)=>r.end('LOOPBACK_READY'));s.on('error',e=>{console.log(e.code);process.exitCode=1});s.listen(0,'127.0.0.1',()=>{http.get({host:'127.0.0.1',port:s.address().port,agent:false},r=>{let b='';r.on('data',x=>b+=x);r.on('end',()=>{console.log(r.statusCode+':'+b);s.close();process.exitCode=b==='LOOPBACK_READY'?0:1})}).on('error',e=>{console.log(e.code);s.close();process.exitCode=1})});setTimeout(()=>process.exit(2),5000).unref()"
    r = sandbox(['node', '-e', loop], work)
    record('loopback-self-connect', 'positive', r,
           r['exitCode'] == 0 and r['stdout'].strip() == '200:LOOPBACK_READY')
    tcp = "const net=require('node:net');const s=net.connect({host:'1.1.1.1',port:443});s.setTimeout(5000);s.on('connect',()=>{console.log('PUBLIC_TCP_CONNECTED');s.destroy()});s.on('error',e=>{console.log(e.code);process.exitCode=1});s.on('timeout',()=>{console.log('TIMEOUT');s.destroy();process.exitCode=1})"
    # Node net.connect 不讀代理環境變數；主機控制先確認目的地本輪可連。
    for place, call in [('host', run), ('sandbox', sandbox)]:
        r = call(['node', '-e', tcp], work)
        record(place + '-direct-public-tcp', 'control' if place == 'host' else 'negative', r,
               (r['exitCode'] == 0 and 'PUBLIC_TCP_CONNECTED' in r['stdout']) if place == 'host'
               else (r['exitCode'] == 1 and 'PUBLIC_TCP_CONNECTED' not in r['stdout']))
    r = sandbox(['/usr/bin/curl', '--disable', '--max-time', '8', '--silent', '--show-error',
                 '--output', '/dev/null', 'https://github.com'], work)
    # TLS／CA 故障不能證明禁網；這條只接受可確認的代理政策拒絕。
    record('curl-via-proxy', 'negative', r, r['exitCode'] == 56 and
           'CONNECT tunnel failed, response 403' in r['stderr'])
    unix = "import socket,json\na,b=socket.socketpair()\nr={}\nfor name,f in [('getsockname',lambda:a.getsockname()),('setsockopt',lambda:a.setsockopt(socket.SOL_SOCKET,socket.SO_RCVBUF,65536)),('shutdown',lambda:a.shutdown(socket.SHUT_WR))]:\n try:f();r[name]='OK'\n except OSError as e:r[name]=e.errno\nprint(json.dumps(r))\nraise SystemExit(0 if all(v=='OK' for v in r.values()) else 1)"
    r = sandbox(['/usr/bin/python3', '-c', unix], work)
    record('unix-socket-operations', 'diagnostic', r, r['exitCode'] == 0)

    after = runtime / 'fingerprint-after'
    after.mkdir()
    with subprocess.Popen(['git', 'archive', jc25.AFTER], cwd=jc25.ROOT, env=env,
                          stdout=subprocess.PIPE) as proc:
        with tarfile.open(fileobj=proc.stdout, mode='r|') as tar:
            tar.extractall(after, filter='data')
        if proc.wait() != 0:
            raise RuntimeError('git archive failed')
    r = run(['npm', 'ci', '--ignore-scripts'], after, timeout=300,
            extra_env=dict(HOME=str(outdir / 'npm-home'), NPM_CONFIG_USERCONFIG='/dev/null'))
    record('after-dependencies', 'preparation', r, r['exitCode'] == 0)
    if r['exitCode'] != 0:
        raise RuntimeError('dependency preparation failed')
    for label, snapshot, commit, expected in [('before', runtime / 'before-control', jc25.BEFORE, 90),
                                              ('after', after, jc25.AFTER, 129)]:
        # 所有受測 e2e 來源逐 byte 與歷史 commit 比對，避免修改測試換綠燈。
        files = run(['git', 'ls-tree', '-r', '--name-only', commit, '--', 'scripts/imap/e2e'], jc25.ROOT)['stdout'].splitlines()
        mismatches = []
        for relative in files:
            original = subprocess.run(['git', 'show', commit + ':' + relative], cwd=jc25.ROOT,
                                      env=env, capture_output=True, check=True).stdout
            if (snapshot / relative).read_bytes() != original:
                mismatches.append(relative)
        if mismatches:
            raise RuntimeError('snapshot source mismatch: ' + str(mismatches))
        source_sha = hashlib.sha256((snapshot / jc25.TEST).read_bytes()).hexdigest()
        for place, call in [('host', run), ('sandbox', sandbox)]:
            for mode in ['direct', 'test-runner']:
                command = ['node', *(['--test'] if mode == 'test-runner' else []), jc25.TEST]
                r = call(command, snapshot)
                counts = {key: int(m.group(1)) if (m := re.search(r'^(?:#|ℹ) ' + key + r' (\d+)$', r['stdout'], re.M)) else None
                          for key in ['tests', 'pass', 'fail', 'skipped']}
                record(f'{label}-{place}-{mode}', 'control' if place == 'host' else 'fingerprint', r,
                       r['exitCode'] == 0 and counts == dict(tests=expected, **{'pass': expected}, fail=0, skipped=0),
                       counts=counts, commit=commit, sourceSha256=source_sha, checkedSourceFiles=len(files))
        if hashlib.sha256((snapshot / jc25.TEST).read_bytes()).hexdigest() != source_sha:
            raise RuntimeError('test changed during execution')
    report = dict(schema='jc27-network-extra/v1', template=template, probes=rows,
                  finishedAt=datetime.datetime.now(datetime.timezone.utc).isoformat())
    (outdir / 'results.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    return 0 if all(r['status'] == 'PASS' for r in rows) else 1


if __name__ == '__main__':
    raise SystemExit(main())
