#!/usr/bin/env python3
"""JC-57 offline tar/manifest closure and complete byte-difference receipts.

Reads only local candidates and pinned Git blobs. Does not invoke a deployment,
install dependencies, load credentials, or contact a data source.
"""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
import subprocess
import tarfile

from release_bundle_dependencies import adoption_dependencies_from_source

DOMAIN = 'lecture/新手投資講座/industry-map/'
BASE = '7322426749e678205681b244a00ddad599c0d286'
PATCH = '84eaa67d6fe5e68819807833fcb609c5b6d31af8'
MAIN = '4c98f3a2defe9b652a281ae5484b23968e1825fa'
LINKS = {'node_modules/.bin/playwright': '../playwright/cli.js',
         'node_modules/.bin/playwright-core': '../playwright-core/cli.js'}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify_adoption_references(files, tracked, read_blob):
    expected = adoption_dependencies_from_source(tracked, read_blob)
    for name, digest in expected['files'].items():
        if name not in files:
            raise ValueError('adoption reference absent: ' + name)
        if sha(files[name]) != digest:
            raise ValueError('adoption reference hash mismatch: ' + name)
    return {'selectors': expected['selectors'], 'filesVerified': len(expected['files'])}


def read_bundle(path):
    data = path.read_bytes()
    files, links, seen = {}, {}, set()
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
        for member in archive.getmembers():
            name = member.name
            assert name not in seen and not PurePosixPath(name).is_absolute()
            assert '..' not in PurePosixPath(name).parts
            seen.add(name)
            if member.isfile():
                files[name] = archive.extractfile(member).read()
            elif member.issym():
                assert LINKS.get(name) == member.linkname
                links[name] = member.linkname
            else:
                assert member.isdir()
    assert links == LINKS
    manifest = json.loads(files['bundle-manifest.json'])
    assert manifest['schema'] == 'imap.deployment-bundle/v1'
    rows = manifest['files']
    assert len({row['path'] for row in rows}) == len(rows)
    assert set(files) == {row['path'] for row in rows} | {'bundle-manifest.json'}
    for row in rows:
        content = files[row['path']]
        assert len(content) == row['bytes'] and sha(content) == row['sha256'], row['path']
    return files, {'tarSha256': sha(data), 'manifestSha256': sha(files['bundle-manifest.json']),
                   'manifestFiles': len(rows), 'sourceCommit': manifest['sourceCommit'], 'links': links}


def differences(before, after):
    return [{'path': name, 'change': 'added' if name not in before else 'removed' if name not in after else 'changed',
             'beforeSha256': sha(before[name]) if name in before else '',
             'afterSha256': sha(after[name]) if name in after else ''}
            for name in sorted(before.keys() | after.keys()) if before.get(name) != after.get(name)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=Path('.tmp/candidates'))
    parser.add_argument('--source-commit', default=MAIN)
    parser.add_argument('--comparison-tar', type=Path)
    parser.add_argument('--comparison-tar-sha256')
    args = parser.parse_args()
    if bool(args.comparison_tar) != bool(args.comparison_tar_sha256):
        parser.error('comparison-tar and comparison-tar-sha256 must be supplied together')
    root = Path(__file__).resolve().parents[2]
    git = lambda *argv: subprocess.check_output(['git', *argv], cwd=root)
    blob = lambda ref, name: git('show', ref + ':' + name)
    source = git('rev-parse', '--verify', args.source_commit + '^{commit}').decode().strip()
    paths = {'original': 'original-7322426.tar', 'c09': 'c09/code.tar',
             'mainline': 'mainline-ledger/code.tar', 'oldLedger': 'old-ledger-51baaa55.tar'}
    bundles, receipts = {}, {}
    for key, path in paths.items():
        bundles[key], receipts[key] = read_bundle(args.directory / path)
    if args.comparison_tar:
        bundles['currentLedger'], receipts['currentLedger'] = read_bundle(args.comparison_tar)
        assert receipts['currentLedger']['tarSha256'] == args.comparison_tar_sha256, 'comparison identity drift'
    assert receipts['original']['tarSha256'] == '7ac2b61667b36be241ae4e14e2e7503c12a8d74a496e106fbc8cb236a5365291'
    assert receipts['original']['manifestSha256'] == 'dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78'
    assert receipts['original']['sourceCommit'] == BASE
    assert receipts['oldLedger']['tarSha256'] == '51baaa55fb782ca3d5e53fbef35a671fe6fa9c1e26a0794a7c39a8ac38255bb0'
    assert receipts['mainline']['sourceCommit'] == source
    carry_paths = ['scripts/imap/filing-carry-policy-assemble.mjs',
                   'docs/specs/imap/proposals/2026-11-filing-season-carry-forward/README.md',
                   'docs/specs/imap/2026-11-17-filing-carry-activation.md']
    # NUL-delimited names retain Chinese paths instead of Git's quoted spelling.
    tracked = set(git('ls-tree', '-r', '-z', '--name-only', source).decode().strip('\0').split('\0'))
    adoption_references = verify_adoption_references(bundles['mainline'], tracked, lambda name: blob(source, name))
    if carry_paths[0] in tracked:
        for name in carry_paths:
            assert bundles['mainline'][name] == blob(source, name), 'carry assembly package closure: ' + name
    c09 = bundles['c09']
    changes = differences(bundles['original'], c09)
    assert {row['path'] for row in changes} == {
        DOMAIN + 'pipeline/market-lineage.mjs', DOMAIN + 'pipeline/run-live.mjs',
        'bundle-manifest.json', 'source-metadata/candidate-source.json'}
    assert c09[DOMAIN + 'pipeline/market-lineage.mjs'] == blob(PATCH, DOMAIN + 'pipeline/market-lineage.mjs')
    assert bundles['original'][DOMAIN + 'pipeline/run-live.mjs'] == blob(BASE, DOMAIN + 'pipeline/run-live.mjs')
    expected = bundles['original'][DOMAIN + 'pipeline/run-live.mjs'].decode()
    hooks = [
        ("import { validateMarket, admitOfficialMarket } from './market-ingest.mjs';",
         "import { validateMarket, admitOfficialMarket } from './market-ingest.mjs';\nimport { admissionLineage } from './market-lineage.mjs';"),
        ('    let officialInputs = null; let admittedFilings = null;',
         '    let officialInputs = null; let admittedFilings = null;\n    let fullAdmissionLineage = fullMarketLineage;'),
        ('      officialInputs = await admitOfficialMarket({',
         '      fullAdmissionLineage = admissionLineage({ baseline: fullMarketBaseline, lineage: fullMarketLineage, tradeDate: date, root, calendar });\n      officialInputs = await admitOfficialMarket({'),
    ]
    for before, after in hooks:
        assert expected.count(before) == 1
        expected = expected.replace(before, after)
    for prefix in ['      officialInputs = await admitOfficialMarket({',
                   '      ({ snapshot: market } = await ingestMarket({']:
        lines = expected.splitlines(keepends=True)
        indices = [i for i, line in enumerate(lines) if line.startswith(prefix)]
        assert len(indices) == 1
        index = indices[0]
        assert lines[index].count('baselineLineage: fullMarketLineage') == 1
        lines[index] = lines[index].replace('baselineLineage: fullMarketLineage', 'baselineLineage: fullAdmissionLineage')
        expected = ''.join(lines)
    assert c09[DOMAIN + 'pipeline/run-live.mjs'] == expected.encode(), 'C09 five-hook drift'
    forbidden = re.compile(rb'captureAdoption|ledgerSidecar|prediction-ledger')
    for name, data in c09.items():
        assert not name.startswith(DOMAIN + 'ledger/')
        if not name.startswith('node_modules/'):
            assert not forbidden.search(data), name
    # Every first-party mainline runtime/schema/ledger byte must come from MAIN.
    runtime_count = 0
    for name, data in bundles['mainline'].items():
        if name.startswith(tuple(DOMAIN + part + '/' for part in ['pipeline', 'lib', 'engine', 'render', 'schema', 'ledger'])):
            assert not any(part in PurePosixPath(name).parts for part in ['test', 'archive'])
            assert '.test.' not in name and 'fixtures' not in name
            assert data == blob(source, name), name
            runtime_count += 1
    for ref in [PATCH, 'dc18af9fedd3cf6eff49e5e88b1a78b565ca1b35']:
        subprocess.run(['git', 'merge-base', '--is-ancestor', ref, source], cwd=root, check=True)
    imports = {}
    for key in ['c09', 'mainline']:
        files = bundles[key]
        count = 0
        for name, data in files.items():
            if name.startswith('node_modules/') or not name.endswith(('.mjs', '.js', '.cjs')):
                continue
            for dep in re.findall(r'(?:from\s+|import\s*\()\s*[\'"]([^\'"]+)[\'"]', data.decode()):
                if dep.startswith('.'):
                    target = posixpath.normpath(posixpath.join(str(PurePosixPath(name).parent), dep))
                    assert target in files, name + ' -> ' + target
                    count += 1
        imports[key] = count
    for name, data in bundles['original'].items():
        if name.startswith('node_modules/') or name in ['package.json', 'package-lock.json']:
            assert bundles['mainline'][name] == data, 'runtime dependency drift: ' + name
    for name in ['config.json', 'measurement-approval.json', 'units/jcv-imap-ledger.service', 'units/jcv-imap-ledger.timer']:
        assert DOMAIN + 'ledger/' + name in bundles['mainline']
    assert DOMAIN + 'research/calendar/2026.json' in bundles['mainline']
    assert DOMAIN + 'research/calendar/2027.json' not in bundles['mainline'], 'unadopted calendar'
    output = args.directory / 'audit'
    output.mkdir(exist_ok=True)
    counts = {}
    pairs = [('original', 'c09'), ('c09', 'mainline'), ('oldLedger', 'mainline')]
    if args.comparison_tar:
        pairs.append(('currentLedger', 'mainline'))
    for before, after in pairs:
        rows = differences(bundles[before], bundles[after])
        name = before + '-to-' + after
        counts[name] = {kind: sum(row['change'] == kind for row in rows) for kind in ['added', 'changed', 'removed']}
        with (output / (name + '.csv')).open('w') as stream:
            writer = csv.DictWriter(stream, fieldnames=['path', 'change', 'beforeSha256', 'afterSha256'])
            writer.writeheader()
            writer.writerows(rows)
    receipt = {'status': 'PASS_OFFLINE_BYTES_ONLY', 'bundles': receipts, 'differences': counts,
               'mainlineAdoptionReferences': adoption_references,
               'mainlineRuntimeGitBlobsVerified': runtime_count, 'c09LedgerScanMatches': 0,
               'literalRelativeImportsVerified': imports, 'dependencyBytesPreserved': True}
    (output / 'receipt.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(receipt, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
