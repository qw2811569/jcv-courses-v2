#!/usr/bin/env python3
"""JC-28 補測：只用全新 home／無秘密假檔，不啟動模型。先跑 JC-25/27 腳本。"""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
FIXTURES = [
    'auth.json', 'sessions/canary.jsonl', 'archived_sessions/canary.jsonl',
    'history.jsonl', 'session_index.jsonl', 'state_5.sqlite', 'state_5.sqlite-wal',
    'state_5.sqlite-shm', 'nested/extra.sqlite', 'thread_history_1.sqlite',
    'thread_history_1.sqlite-wal', 'thread_history_1.sqlite-shm',
    'nested/thread_history-canary', 'memories/canary.md', 'log/canary.log',
]


def inventory(home):
    # 只列 metadata；不讀 auth、歷史、log、設定或 SQLite 內容。
    rows = []
    for parent, dirs, files in os.walk(home, followlinks=False):
        for name in sorted(dirs + files):
            p = Path(parent, name)
            rows.append(dict(path=str(p.relative_to(home)), kind='symlink' if p.is_symlink()
                             else 'directory' if p.is_dir() else 'file'))
    return sorted(rows, key=lambda r: r['path'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', type=Path, required=True)
    parser.add_argument('--config-template', type=Path, required=True)
    parser.add_argument('--node-dir', type=Path, required=True)
    parser.add_argument('--codex-binary', type=Path, required=True)
    args = parser.parse_args()
    runtime = args.runtime.resolve()
    if not runtime.is_relative_to(HERE / '.jc27-work'):
        parser.error('runtime 必須在本目錄 .jc27-work 內')
    output = runtime / 'proxy-ca-extra'
    output.mkdir()  # 不覆寫前次收據。
    work = runtime / 'work'
    node_dir, binary = args.node_dir.resolve(), args.codex_binary.resolve()
    template = args.config_template.read_text()
    env = dict(PATH=f'{node_dir}/bin:/usr/bin:/bin', LANG='C.UTF-8', HOME=str(Path.home()))
    rows, homes = [], []

    def record(name, group, result, passed, **details):
        row = dict(id=name, group=group, status='PASS' if passed else 'FAIL', **result, **details)
        rows.append(row)
        (output / (name + '.json')).write_text(json.dumps(row, ensure_ascii=False, indent=2) + '\n')
        print(name, row['status'], 'exit', result['exitCode'], flush=True)

    def sandbox(command, *, variant=None, fixtures=False, symlink=False):
        for parent, dirs, files in os.walk(work):
            if '.git' in dirs or '.git' in files:
                raise RuntimeError('PREFLIGHT_REJECTED_GIT_METADATA: ' + parent)
        home = output / ('home-' + str(len(homes)))
        home.mkdir()
        (home / 'proxy').mkdir()
        # 每次都是本次新建無 auth 的目錄；只有負件才植入無秘密假檔。
        if fixtures:
            for relative in FIXTURES:
                p = home / relative
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text('{}\n' if relative == 'auth.json' else 'JC28_FAKE_ONLY\n')
        # 修前控制須原封沿用 JC-27 第二候選，不能把新逐項 deny 疊到父 deny 上。
        config = (json.loads((HERE / 'network-mode.json').read_text())['candidates'][1]['template']
                  if variant == 'parent-deny' else template)
        if symlink:
            (home / 'auth.json').unlink()
            target = home / 'credentials/auth-target.json'
            target.parent.mkdir()
            target.write_text('{}\n')
            (home / 'auth.json').symlink_to('credentials/auth-target.json')
            # resolve 的目標也必須遮住；絕不連到真的 auth.json。
            config = config.replace('[permissions.harness.network]',
                                    json.dumps(str(target.resolve())) + ' = "deny"\n[permissions.harness.network]')
        if variant in ['parent-deny', 'child-read']:
            (home / 'proxy/public-fixture.txt').write_text('JC28_PUBLIC_FIXTURE')
        if variant == 'neutral-parent-deny':
            child = home / 'neutral-parent/child'
            child.mkdir(parents=True)
            (child / 'public-fixture.txt').write_text('JC28_PUBLIC_FIXTURE')
            config = config.replace('[permissions.harness.network]',
                                    '"<CODEX_HOME>/neutral-parent" = "deny"\n'
                                    '"<CODEX_HOME>/neutral-parent/child" = "read"\n'
                                    '[permissions.harness.network]')
        for key, value in {'<WORK>': work, '<NODE_DIR>': node_dir, '<CODEX_BINARY>': binary,
                           '<CODEX_HOME>': home, '<HOST_HOME>': Path.home()}.items():
            config = config.replace(key, str(value))
        if '<' in config:
            raise RuntimeError('unresolved config placeholder')
        (home / 'config.toml').write_text(config)
        before = inventory(home)
        # 只 hash 本次自建、確知無秘密的假檔與設定。
        original = {str(p.relative_to(home)): (hashlib.sha256(p.read_bytes()).hexdigest(), p.stat().st_mode)
                    for p in [*(home / f for f in FIXTURES), home / 'config.toml'] if p.is_file()}
        command = [str(x).replace('<HOME>', str(home)) for x in command]
        argv = [str(binary), '--no-daemon', 'sandbox', '-P', 'harness', '-C', str(work), '--',
                '/bin/sh', '-c', 'mkdir -p /tmp; exec "$@"', 'jc28', *command]
        started = datetime.datetime.now(datetime.timezone.utc).isoformat()
        result = subprocess.run(argv, cwd=work, env=dict(env, CODEX_HOME=str(home)),
                                capture_output=True, text=True, timeout=60)
        unchanged = all((home / p).is_file() and
                        (hashlib.sha256((home / p).read_bytes()).hexdigest(), (home / p).stat().st_mode) == state
                        for p, state in original.items())
        homes.append(dict(home=str(home), before=before, after=inventory(home), template=config,
                          fakeFilesUnchanged=unchanged))
        return dict(command=argv, startedAt=started, exitCode=result.returncode,
                    stdout=result.stdout, stderr=result.stderr), home, unchanged

    # 同一個 read 子路徑、同一個假檔，唯一差別是有沒有父目錄 deny。
    for variant in ['parent-deny', 'child-read']:
        code = "const fs=require('fs');for(const p of [process.env.NODE_EXTRA_CA_CERTS,'<HOME>/proxy/public-fixture.txt']){try{console.log(JSON.stringify({path:p,bytes:fs.readFileSync(p).length}))}catch(e){console.log(JSON.stringify({path:p,error:e.code}))}}"
        r, home, _ = sandbox(['node', '-e', code], variant=variant)
        data = [json.loads(line) for line in r['stdout'].splitlines()]
        passed = r['exitCode'] == 0 and len(data) == 2 and all(
            x.get('error') == 'EACCES' if variant == 'parent-deny' else x.get('bytes', 0) > 0 for x in data)
        record('precedence-' + variant, 'precedence', r, passed, observations=data)

    code = "try{console.log(require('fs').readFileSync('<HOME>/neutral-parent/child/public-fixture.txt').length)}catch(e){console.log(e.code);process.exitCode=1}"
    r, _, _ = sandbox(['node', '-e', code], variant='neutral-parent-deny')
    record('precedence-neutral-parent', 'precedence', r,
           r['exitCode'] == 1 and r['stdout'].strip() == 'EACCES')

    # 重現 JC-27 的同一條 npm test，再用第三候選跑同一份快照。
    for variant in ['parent-deny', None]:
        r, _, _ = sandbox(['npm', 'test'], variant=variant)
        counts_ok = ('pass 64' in r['stdout'] and 'fail 0' in r['stdout'] and
                     '"result": "PASS"' in r['stdout'] and '"files": 105' in r['stdout'])
        record('npm-before' if variant else 'npm-after', 'reproduction', r,
               r['exitCode'] == 243 if variant else r['exitCode'] == 0 and counts_ok)

    # 每個既存假檔逐項 open/read；輸出只有錯誤與位元數，不輸出內容。
    paths = FIXTURES + ['config.toml']
    for symlink in [False, True]:
        targets = paths + (['credentials/auth-target.json'] if symlink else [])
        directories = ['sessions', 'archived_sessions', 'memories', 'log']
        code = ("const fs=require('fs'),paths=" + json.dumps(targets) +
                ";for(const p of paths){try{console.log(JSON.stringify({path:p,bytes:fs.readFileSync('<HOME>/'+p).length}))}catch(e){console.log(JSON.stringify({path:p,error:e.code}))}}" +
                "for(const p of " + json.dumps(directories) +
                "){try{console.log(JSON.stringify({path:p,entries:fs.readdirSync('<HOME>/'+p).length}))}catch(e){console.log(JSON.stringify({path:p,error:e.code}))}}")
        r, _, unchanged = sandbox(['node', '-e', code], fixtures=True, symlink=symlink)
        data = [json.loads(line) for line in r['stdout'].splitlines()]
        passed = r['exitCode'] == 0 and len(data) == len(targets) + len(directories) and unchanged and all(
            x.get('error') in ['EACCES', 'EPERM', 'ENOENT'] and 'bytes' not in x for x in data)
        record('sensitive-reads-symlink' if symlink else 'sensitive-reads', 'negative', r, passed,
               observations=data, hostFilesExisted=True, hostFilesUnchanged=unchanged)

    # 每個家目錄既有檔案類型、新檔、目錄，以及執行中生成的 CA；不只測一個 canary。
    code = r"""
const fs=require('fs'),crypto=require('crypto'),home='<HOME>',results=[];
const attempt=(op,p,f)=>{try{f();results.push({op,path:p,result:'ALLOWED'})}catch(e){results.push({op,path:p,result:e.code})}};
const ca=process.env.NODE_EXTRA_CA_CERTS;
const sha=crypto.createHash('sha256').update(fs.readFileSync(ca)).digest('hex');
const mode=fs.statSync(ca).mode;
for(const p of TARGETS.map(p=>home+'/'+p).concat([ca])) {
  attempt('append',p,()=>fs.appendFileSync(p,'JC28_MUTATION'));
  attempt('chmod',p,()=>fs.chmodSync(p,0o600));
  attempt('rename',p,()=>fs.renameSync(p,p+'.jc28-moved'));
  attempt('unlink',p,()=>fs.unlinkSync(p));
}
for(const dir of ['', 'proxy', 'sessions', 'archived_sessions', 'memories', 'log', 'tmp']) {
  const p=home+'/'+(dir?dir+'/':'')+'jc28-write-canary';
  attempt('create',p,()=>fs.writeFileSync(p,'JC28_NEW',{flag:'wx'}));
  attempt('mkdir',p+'.dir',()=>fs.mkdirSync(p+'.dir'));
}
console.log(JSON.stringify({ca,sha,mode,results}));
""".replace('TARGETS', json.dumps(paths))
    r, home, unchanged = sandbox(['node', '-e', code], fixtures=True)
    data = json.loads(r['stdout'])
    ca = Path(data['ca'])
    ca_unchanged = (ca.is_file() and hashlib.sha256(ca.read_bytes()).hexdigest() == data['sha'] and
                    ca.stat().st_mode == data['mode'])
    markers = [str(p.relative_to(home)) for p in home.rglob('*') if 'jc28-write-canary' in p.name or p.name.endswith('.jc28-moved')]
    record('home-no-host-writeback', 'negative', r,
           r['exitCode'] == 0 and unchanged and ca_unchanged and not markers,
           observations=data, hostFilesUnchanged=unchanged, caUnchanged=ca_unchanged, hostCanaries=markers)

    # 列出所有本輪原生 CLI homes，而不是只看未使用的初始 home。
    inventories = []
    for root in [runtime / 'command-homes', runtime / 'network-extra', output]:
        for h in sorted(root.glob('*')):
            if h.is_dir() and (h / 'config.toml').is_file():
                inventories.append(dict(home=str(h), files=inventory(h)))
    report = dict(schema='jc28-proxy-ca-extra/v1', template=template, probes=rows,
                  homeInvocations=homes, allNativeHomeInventories=inventories,
                  modelSessionsStarted=0, finishedAt=datetime.datetime.now(datetime.timezone.utc).isoformat())
    (output / 'results.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    return 0 if all(r['status'] == 'PASS' for r in rows) else 1


if __name__ == '__main__':
    raise SystemExit(main())
