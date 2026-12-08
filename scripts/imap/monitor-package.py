#!/usr/bin/env python3
"""Offline, explicit monitor closure builder/verifier. Never installs or runs CLI."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile

BASE = '6d09874ca91a5fb326236d14dd1997f5e2ae9dfe'
AREA = 'lecture/新手投資講座/industry-map/'
ENTRIES = ['scripts/imap/production-monitor.mjs', 'scripts/imap/monitor-reader.mjs',
           'scripts/imap/run-monitor-isolated.mjs', 'scripts/imap/run-monitor-heartbeat.mjs']
DATA = [AREA + 'research/calendar/2026.json', AREA + 'schema/packet-v1.schema.json',
        AREA + 'schema/calendar-v1.schema.json', AREA + 'schema/calendar-set-v1.schema.json']
CONTROL = ['scripts/imap/monitor-deploy/contract.json'] + ['scripts/imap/units/' + n for n in
          ['jcv-imap-reader.service', 'jcv-imap-monitor.service', 'jcv-imap-monitor.timer',
           'jcv-imap-monitor-heartbeat.service', 'jcv-imap-monitor-heartbeat.timer']]

def require(ok):
    if not ok:
        raise ValueError('MONITOR_PACKAGE_INVALID')

def digest(data):
    return hashlib.sha256(data).hexdigest()

def regular(root, relative):
    require(relative and not Path(relative).is_absolute() and all(x not in ('..', '.') for x in relative.split('/')))
    path = root
    for part in Path(relative).parts:
        path = path / part
        require(not path.is_symlink())
    require(path.is_file())
    return path.read_bytes()

def closure(root):
    pending = list(ENTRIES)
    files, graph, packages = set(DATA + CONTROL), {}, set()
    while pending:
        name = pending.pop()
        if name in graph:
            continue
        code = regular(root, name).decode()
        require(not re.search(r'\bimport\s*\(', code))
        specs = re.findall(r'(?:\bfrom\s*|\bimport\s*)[\'\"]([^\'\"]+)[\'\"]', code)
        # Literal URL resources, including optional legacy lock helper. Dynamic
        # snapshot schema kinds are explicitly bounded to calendar/calendar-set for this entry.
        specs += re.findall(r'new URL\([\'\"]([^\'\"]+)[\'\"], import.meta.url\)', code)
        edges = []
        for spec in specs:
            if spec.startswith('node:'):
                edges.append(spec)
            elif spec.startswith('.'):
                dep = os.path.normpath(str(Path(name).parent / spec))
                if dep == AREA + 'research/calendar' and spec.endswith('/'):
                    directory = root / dep
                    require(directory.is_dir() and not directory.is_symlink())
                    names = sorted(p.name for p in directory.iterdir() if re.fullmatch(r'\d{4}\.json', p.name))
                    require(names)
                    for filename in names:
                        member = dep + '/' + filename
                        regular(root, member)
                        edges.append(member)
                        files.add(member)
                    continue
                regular(root, dep)
                edges.append(dep)
                if dep.endswith('.mjs'):
                    pending.append(dep)
                else:
                    files.add(dep)
            else:
                require(spec == 'ajv/dist/2020.js')
                packages.add('ajv')
                edges.append(spec)
        graph[name] = sorted(set(edges))
        files.add(name)
    return files, graph, packages

def dependencies(root, names):
    lock = json.loads(regular(root, 'package-lock.json'))['packages']
    pending = list(names)
    result = {}
    while pending:
        name = pending.pop()
        if name in result:
            continue
        require(re.fullmatch('[a-z0-9-]+', name))
        prefix = 'node_modules/' + name
        info = lock[prefix]
        installed = json.loads(regular(root, prefix + '/package.json'))
        require(installed['version'] == info['version'] and info['integrity'].startswith('sha512-'))
        require(not installed.get('optionalDependencies') and not installed.get('peerDependencies'))
        result[name] = {k: info[k] for k in ['version', 'resolved', 'integrity']}
        pending.extend(installed.get('dependencies', {}))
    return result

def build(root, dest):
    require(not dest.exists() and root != dest and root not in dest.parents)
    files, graph, names = closure(root)
    deps = dependencies(root, names)
    for name in deps:
        for path in (root / 'node_modules' / name).rglob('*'):
            require(not path.is_symlink())
            if path.is_file():
                files.add(path.relative_to(root).as_posix())
    entries = []
    dest.mkdir(parents=True)
    for name in sorted(files):
        data = regular(root, name)
        target = dest / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        target.chmod(0o444)
        entries.append({'path': name, 'bytes': len(data), 'sha256': digest(data), 'mode': '0444'})
    manifest = {'schema': 'imap.monitor-package/v1', 'baseCommit': BASE, 'files': entries,
                'imports': graph, 'npm': deps, 'systemDependencies': json.loads(regular(root, CONTROL[0]))['systemDependencies']}
    data = (json.dumps(manifest, ensure_ascii=False, sort_keys=True, indent=2) + '\n').encode()
    (dest / 'manifest.json').write_bytes(data)
    (dest / 'manifest.json').chmod(0o444)
    for path in sorted((p for p in dest.rglob('*') if p.is_dir()), reverse=True):
        path.chmod(0o555)
    dest.chmod(0o555)
    return digest(data)

def verify(root, expected):
    data = regular(root, 'manifest.json')
    require((root / 'manifest.json').stat().st_mode & 0o777 == 0o444)
    require(digest(data) == expected)
    manifest = json.loads(data)
    require(manifest['schema'] == 'imap.monitor-package/v1' and manifest['baseCommit'] == BASE)
    expected_paths = {'manifest.json'}
    for entry in manifest['files']:
        name = entry['path']
        require(name not in expected_paths)
        expected_paths.add(name)
        content = regular(root, name)
        require(len(content) == entry['bytes'] and digest(content) == entry['sha256'])
        require((root / name).stat().st_mode & 0o777 == 0o444)
    actual = set()
    require(root.stat().st_mode & 0o777 == 0o555)
    for path in root.rglob('*'):
        require(not path.is_symlink())
        if path.is_file():
            actual.add(path.relative_to(root).as_posix())
        else:
            require(path.is_dir() and path.stat().st_mode & 0o777 == 0o555)
    require(actual == expected_paths)
    files, graph, names = closure(root)
    require(graph == manifest['imports'] and files.issubset(expected_paths) and names == {'ajv'})
    # Verify module import from a clean package with no workspace NODE_PATH.
    env = dict(os.environ, NODE_PATH='')
    for entry in ENTRIES:
        subprocess.run([shutil.which('node'), '--input-type=module', '-e',
                        "await import(process.argv[1]);", (root / entry).as_uri()],
                       cwd=root, env=env, check=True, capture_output=True)
    return manifest

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['build', 'verify'])
    parser.add_argument('root', type=Path)
    parser.add_argument('--out', type=Path)
    parser.add_argument('--manifest-sha')
    args = parser.parse_args()
    if args.action == 'build':
        require(args.out is not None)
        sha = build(args.root.resolve(), args.out.absolute())
        verify(args.out.absolute(), sha)
        archive = args.out.absolute().with_suffix('.tar')
        require(not archive.exists())
        with tarfile.open(archive, 'w', format=tarfile.PAX_FORMAT) as tar:
            for path in sorted(args.out.absolute().rglob('*')):
                if path.is_file() or path.is_dir():
                    info = tar.gettarinfo(path, arcname=path.relative_to(args.out.absolute()).as_posix())
                    info.uid = info.gid = 0
                    info.uname = info.gname = ''
                    info.mtime = 0
                    if path.is_file():
                        with path.open('rb') as stream:
                            tar.addfile(info, stream)
                    else:
                        tar.addfile(info)
        print(json.dumps({'manifestSha256': sha, 'tarSha256': digest(archive.read_bytes()), 'tarBytes': archive.stat().st_size}))
    else:
        require(args.manifest_sha is not None)
        manifest = verify(args.root.resolve(), args.manifest_sha)
        print(json.dumps({'status': 'PASS', 'files': len(manifest['files'])}))

if __name__ == '__main__':
    main()
