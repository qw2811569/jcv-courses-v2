#!/usr/bin/env python3
"""Rebuild JC-57 offline candidates from a supplied Git commit, without network.

C09 remains the reviewed fixed backport. Ledger and monitor use exact Git blobs
from --source-commit. Output must be a fresh directory below .tmp/candidates.
No install, credentials, remote commands, deployment gate changes, or services.
"""
import argparse
import importlib.util
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile

from release_bundle_dependencies import adoption_dependencies_from_source

ROOT = Path(__file__).resolve().parents[2]
DOMAIN = 'lecture/新手投資講座/industry-map/'
BASE_SHA = '7ac2b61667b36be241ae4e14e2e7503c12a8d74a496e106fbc8cb236a5365291'
BASE_MANIFEST = 'dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78'
PATCH = '84eaa67d6fe5e68819807833fcb609c5b6d31af8'
LEDGER_FIX = 'dc18af9fedd3cf6eff49e5e88b1a78b565ca1b35'


def serialized(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def write_tar(path, files, links):
    with tarfile.open(path, 'w', format=tarfile.PAX_FORMAT) as archive:
        for name in sorted(files.keys() | links.keys()):
            member = tarfile.TarInfo(name)
            member.uid = member.gid = member.mtime = 0
            if name in links:
                member.type = tarfile.SYMTYPE
                member.linkname = links[name]
                member.mode = 0o777
                archive.addfile(member)
            else:
                member.size = len(files[name])
                member.mode = 0o644
                archive.addfile(member, io.BytesIO(files[name]))


def template_source_paths(tracked, inherited_files):
    # Same replacement/closure policy as build-v3-release-bundle.py, plus ledger.
    replace = {name for name in inherited_files if name.startswith((DOMAIN, 'docs/specs/imap/reviews/'))}
    replace.update(DOMAIN + name for name in [
        'engine/score-engine-v2.mjs', 'schema/rubric-v2.schema.json',
        'research/rubric/2026-10-09-negval.json', 'research/judgment/2026-10-09-c.json',
        'research/approvals/2026-10-09-c.json', 'research/proposals/2026-10-09-negval-adopted.json',
        'research/reviews/2026-10-09-rubric-v2-codex-review-r2.md'])
    excluded = {'build-page-v2-preview.mjs', 'verify-page-v2-preview.mjs', 'serve-page-v2-preview.mjs',
                'verify-page-v3-preview.mjs', 'fixture-adapter.mjs', 'run-core.mjs', 'run-sandbox.mjs'}
    for name in tracked:
        path = Path(name)
        if name.startswith(tuple(DOMAIN + part + '/' for part in ['pipeline', 'lib', 'engine', 'render', 'schema'])):
            if path.name not in excluded and not path.name.endswith('.test.mjs') and '/test/' not in name and path.suffix in ['.mjs', '.js', '.cjs', '.css', '.json', '.woff2', '.txt']:
                replace.add(name)
        if name.startswith(DOMAIN + 'ledger/') and '.test.' not in path.name and not any(word in path.name for word in ['fixture', 'proof']) and path.name != 'deny-network.py' and path.suffix in ['.mjs', '.json', '.service', '.timer']:
            replace.add(name)
    replace.update('docs/specs/imap/reviews/' + name for name in [
        '2026-10-09-page-v2-r3-claude-review.md', '2026-10-09-early-run-claude-review.md',
        '2026-10-09-page-v3-claude-review.md'])
    # The seasonal policy binding reopens the proposal at runtime. The operator
    # tool and activation guide must travel with the same exact source commit.
    carry_paths = ['scripts/imap/filing-carry-policy-assemble.mjs',
                   'docs/specs/imap/proposals/2026-11-filing-season-carry-forward/README.md',
                   'docs/specs/imap/2026-11-17-filing-carry-activation.md']
    replace.update(name for name in carry_paths if name in tracked)
    return replace


def source_paths(tracked, inherited_files, read_blob):
    return template_source_paths(tracked, inherited_files) | set(adoption_dependencies_from_source(tracked, read_blob)['files'])


def ledger_files(tracked, inherited_files, read_blob):
    """Actual mainline ledger payload, excluding the manifest rebuilt by main."""
    files = dict(inherited_files)
    for name in sorted(source_paths(tracked, inherited_files, read_blob)):
        files[name] = read_blob(name)
    files['ops/jcv-imap.timer'] = read_blob('scripts/imap/units/jcv-imap.timer')
    for name in ['package.json', 'package-lock.json']:
        files['source-metadata/' + name] = read_blob(name)
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-commit', required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--base-tar', type=Path, default=ROOT / '.tmp/candidates/original-7322426.tar')
    parser.add_argument('--c09-tar', type=Path, default=ROOT / '.tmp/candidates/c09/code.tar')
    parser.add_argument('--old-ledger-tar', type=Path, default=ROOT / '.tmp/candidates/old-ledger-51baaa55.tar')
    parser.add_argument('--comparison-tar', type=Path, help='Current ledger rollback bundle for the complete byte diff')
    parser.add_argument('--comparison-tar-sha256', help='Operator supplied full SHA of the comparison bundle')
    args = parser.parse_args()
    if bool(args.comparison_tar) != bool(args.comparison_tar_sha256):
        parser.error('comparison-tar and comparison-tar-sha256 must be supplied together')
    out = args.out.resolve()
    if not out.is_relative_to(ROOT / '.tmp/candidates') or out == ROOT / '.tmp/candidates' or out.exists():
        parser.error('--out must be a fresh directory below this worktree .tmp/candidates')
    git = lambda *argv: subprocess.check_output(['git', *argv], cwd=ROOT)
    commit = git('rev-parse', '--verify', args.source_commit + '^{commit}').decode().strip()
    for ancestor in [PATCH, LEDGER_FIX]:
        subprocess.run(['git', 'merge-base', '--is-ancestor', ancestor, commit], cwd=ROOT, check=True)
    spec = importlib.util.spec_from_file_location('candidate_audit', Path(__file__).with_name('verify-offline-candidates.py'))
    audit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(audit)
    files, base_receipt = audit.read_bundle(args.base_tar)
    if base_receipt['tarSha256'] != BASE_SHA or base_receipt['manifestSha256'] != BASE_MANIFEST:
        raise ValueError('base identity drift')
    # Check both historical inputs before creating any output. Their bytes are retained.
    audit.read_bundle(args.c09_tar)
    _, old_receipt = audit.read_bundle(args.old_ledger_tar)
    if old_receipt['tarSha256'] != '51baaa55fb782ca3d5e53fbef35a671fe6fa9c1e26a0794a7c39a8ac38255bb0':
        raise ValueError('old ledger identity drift')
    if args.comparison_tar:
        _, comparison = audit.read_bundle(args.comparison_tar)
        if comparison['tarSha256'] != args.comparison_tar_sha256:
            raise ValueError('comparison bundle identity drift')
    out.mkdir(parents=True)
    (out / 'c09').mkdir()
    shutil.copyfile(args.base_tar, out / 'original-7322426.tar')
    shutil.copyfile(args.c09_tar, out / 'c09/code.tar')
    shutil.copyfile(args.old_ledger_tar, out / 'old-ledger-51baaa55.tar')
    tracked = set(git('ls-tree', '-r', '-z', '--name-only', commit).decode().strip('\0').split('\0'))
    blob = lambda name: git('show', commit + ':' + name)
    manifest = json.loads(files.pop('bundle-manifest.json'))
    files = ledger_files(tracked, files, blob)
    manifest['sourceCommit'] = commit
    manifest['o1Extension'] = {'purpose': 'JC-57 mainline ledger candidate; offline only; no production authorization',
                               'baseProgramBundleSha256': BASE_SHA, 'sourceCommit': commit}
    manifest['productionApplied'] = False
    manifest['jc57'] = {'baseManifestSha256': BASE_MANIFEST, 'c09Commit': PATCH, 'ledgerReadbackFix': LEDGER_FIX}
    manifest['files'] = [{'path': name, 'bytes': len(data), 'sha256': audit.sha(data)}
                         for name, data in sorted(files.items(), key=lambda item: Path(item[0]))]
    files['bundle-manifest.json'] = serialized(manifest)
    ledger = out / 'mainline-ledger'
    ledger.mkdir()
    write_tar(ledger / 'code.tar', files, audit.LINKS)
    (ledger / 'bundle-manifest.json').write_bytes(files['bundle-manifest.json'])

    # The unchanged monitor tool requires out outside its source root. These are
    # sibling directories inside the authorized worktree, with no .git needed.
    source = out / 'monitor/source'
    source.mkdir(parents=True)
    source_prefixes = ('scripts/imap/',) + tuple(DOMAIN + part + '/' for part in
                                               ['pipeline', 'lib', 'engine', 'render', 'schema', 'ledger', 'research', 'test'])
    source_paths = sorted(name for name in tracked if name.startswith(source_prefixes))
    for name in source_paths + ['package.json', 'package-lock.json']:
        target = source / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(blob(name))
    with tarfile.open(args.base_tar, 'r:') as archive:
        for member in archive.getmembers():
            if member.name.startswith('node_modules/'):
                archive.extract(member, source, filter='data')
    result = subprocess.run([sys.executable, '-B', str(source / 'scripts/imap/monitor-package.py'),
                             'build', str(source), '--out', str(out / 'monitor/program')],
                            check=True, capture_output=True, text=True, timeout=120)
    (out / 'monitor/build.log').write_text(result.stdout + result.stderr)
    monitor_receipt = json.loads(result.stdout)
    monitor_manifest = json.loads((out / 'monitor/program/manifest.json').read_text())
    names = {row['path'] for row in monitor_manifest['files']}
    for name in names:
        if not name.startswith('node_modules/'):
            assert (out / 'monitor/program' / name).read_bytes() == blob(name), name
        assert not name.startswith(DOMAIN + 'ledger/')
        assert Path(name).name not in ['run-live.mjs', 'publish.mjs', 'early-market.mjs']
        assert 'jcv-imap-ledger.' not in name
    contract = json.loads((out / 'monitor/program/scripts/imap/monitor-deploy/contract.json').read_text())
    assert contract['defaults'] == {'sender': 'disabled', 'timerEnabled': False}
    for name in names:
        if name.endswith('.service'):
            text = (out / 'monitor/program' / name).read_text()
            assert '--enable-live-socket' not in text and '--deployment-approved' not in text
    verify_args = [sys.executable, '-B', str(Path(__file__).with_name('verify-offline-candidates.py')),
                   '--directory', str(out), '--source-commit', commit]
    if args.comparison_tar:
        verify_args += ['--comparison-tar', str(args.comparison_tar.resolve()),
                        '--comparison-tar-sha256', args.comparison_tar_sha256]
    subprocess.run(verify_args, check=True, capture_output=True)
    (out / 'monitor/files.txt').write_text('\n'.join(sorted(names)) + '\n')
    receipt = {'status': 'BUILT_OFFLINE_NOT_DEPLOYED', 'sourceCommit': commit,
               'ledger': audit.read_bundle(ledger / 'code.tar')[1], 'monitor': monitor_receipt,
               'differenceReceipts': 'audit/*.csv', 'monitorFiles': len(names),
               'entrypointGate': 'JC-58 physical-path entry check required on this exact candidate; not a deployment receipt'}
    (out / 'rebuild-receipt.json').write_bytes(serialized(receipt))
    print(json.dumps(receipt, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
