#!/usr/bin/env python3
"""JC-89 candidate pre-ship scan: one command, one recomputable JSON receipt.

Unpacks a candidate bundle tar into a clean temporary root and runs the checks
that were previously assembled by hand for every candidate (JC-76, JC-84):
  1 closure   relative-import closure of the runtime entries + adoption probe
  2 binding   JC-60 filingPolicyBindings() implementationSha256 (+ 17 files vs baseline)
  3 offline   verify-offline-candidates.py tar/manifest closure + adoption references
  4 rejects   paths the repo-side imap-admin rules would refuse at native receive
  5 diff      added/removed/changed paths vs the optional baseline (deployed) tar

Offline only: no network, no SSH, no deployment, no credentials. Reads the two
tars (read-only) and writes nothing next to them. The receipt has no timestamps
or temp paths; receiptSha256 is sha256 of the receipt without that field,
serialized with sort_keys, separators (',', ':'), ensure_ascii=False (recompute
with --verify-receipt FILE).

Section 4 is only the lower bound the repository can compute from imap-admin
(its bundle_path/RUNTIME_ANCESTORS rules). The real accept gate on the formal
host (jcv-ops control.py) is not readable here and may differ; compare this
list with the ops EXTRA_PATHS, optionally via --ops-extra-paths.
"""
import argparse
import hashlib
import importlib.util
import io
import json
import pathlib
import posixpath
import re
import subprocess
import tarfile
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
DOMAIN = 'lecture/新手投資講座/industry-map/'
DEFAULT_IMPLEMENTATION_SHA256 = 'c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae'
SCHEMA = 'imap.preflight-candidate/v1'
SAFE_LINKS = {'node_modules/.bin/playwright': '../playwright/cli.js',
              'node_modules/.bin/playwright-core': '../playwright-core/cli.js'}
# Runtime entries. Sources: run-production.sh (`live` runs pipeline/run-live.mjs),
# units/jcv-imap.timer + build-deploy-candidates.py (early/publish/first-release
# are shipped runtime), ledger/units/jcv-imap-ledger.service ExecStart
# (ledger/daily.mjs), release-bundle-adoption-probe.mjs (ledger/registration.mjs
# capture/retry path), JC-62 recompute-2027.mjs. REQUIRED must exist in the tar;
# OPTIONAL are followed only when present.
REQUIRED_ENTRIES = [DOMAIN + n for n in [
    'pipeline/run-live.mjs', 'pipeline/early-market.mjs', 'ledger/daily.mjs', 'ledger/registration.mjs']]
OPTIONAL_ENTRIES = [DOMAIN + n for n in [
    'pipeline/early-reconcile.mjs', 'pipeline/publish.mjs', 'pipeline/filing-carry-policy.mjs',
    'ledger/recompute.mjs', 'ledger/recompute-2027.mjs', 'ledger/adoption-retry-errors.mjs']] + ['first-release.mjs']
BUILTINS = set('''fs fs/promises path url crypto zlib os child_process assert assert/strict util stream events module
http https net readline process buffer timers worker_threads v8 vm tty dns perf_hooks string_decoder'''.split())
IMPORT_RE = re.compile(r'''(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"]([^'"\n]+)['"]''')
NODE_ENTRY = ('const m=await import(process.argv[1]);'
              'process.stdout.write(JSON.stringify(m.filingPolicyBindings()));')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False)


def self_sha(receipt):
    return sha(canonical({k: v for k, v in receipt.items() if k != 'receiptSha256'}).encode())


def load_module(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read_tar(path):
    """Tolerant reader: never raises on content problems, records them."""
    raw = pathlib.Path(path).read_bytes()
    files, links, problems, seen = {}, {}, [], set()
    with tarfile.open(fileobj=io.BytesIO(raw), mode='r:') as archive:
        for member in archive.getmembers():
            name = member.name.removeprefix('./').rstrip('/')
            parts = pathlib.PurePosixPath(name).parts
            if not name or name.startswith('/') or '..' in parts:
                problems.append('unsafe member path: ' + member.name)
                continue
            if member.isdir():
                continue
            if name in seen:
                problems.append('duplicate member: ' + name)
            seen.add(name)
            if member.isfile():
                files[name] = archive.extractfile(member).read()
            elif member.issym():
                links[name] = member.linkname
            else:
                problems.append('unsupported member type: ' + name)
    return {'sha256': sha(raw), 'files': files, 'links': links, 'problems': problems}


def unpack(bundle, root):
    for name, data in bundle['files'].items():
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    for name, linkname in bundle['links'].items():
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.symlink_to(linkname)


def section(sid, name, status, reasons, **detail):
    return {'id': sid, 'name': name, 'status': status, 'reasons': reasons, 'detail': detail}


def scrub(text, root):
    return text.replace(str(root), '<ROOT>')[-400:].strip()


def decisive(stderr, code):
    lines = [line.strip() for line in stderr.splitlines() if line.strip()]
    hits = [line for line in lines if re.search(r'Error|ENOENT|ERR_', line)]
    return (hits or lines or ['exit ' + str(code)])[0 if hits else -1]


ESM_CONDITIONS = {'import', 'node', 'default', 'module-sync'}


def export_target(value):
    """Node's ESM resolution of a package `exports` value: first matching condition wins."""
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        for item in value:
            found = export_target(item)
            if found:
                return found
        return None
    if isinstance(value, dict):
        if any(key.startswith('.') for key in value):
            return export_target(value.get('.'))
        for key, item in value.items():
            if key in ESM_CONDITIONS:
                found = export_target(item)
                if found:
                    return found
    return None


def package_entry_present(files, manifest_name):
    """An ESM import of a bare package needs the entry Node would pick, not any alternative."""
    if manifest_name not in files:
        return False
    base = posixpath.dirname(manifest_name)
    try:
        meta = json.loads(files[manifest_name])
    except ValueError:
        return False
    if 'exports' in meta:
        entry = export_target(meta['exports'])
        return bool(entry) and posixpath.normpath(posixpath.join(base, entry)) in files
    main = meta.get('main') if isinstance(meta.get('main'), str) else 'index.js'
    path = posixpath.normpath(posixpath.join(base, main))
    return path in files or posixpath.normpath(path + '.js') in files or posixpath.normpath(posixpath.join(path, 'index.js')) in files


def target_missing(files, target):
    if target.startswith('node_modules/') and target.endswith('/package.json'):
        return not package_entry_present(files, target)
    return target not in files


def relative_imports(name, data):
    out = []
    for spec in IMPORT_RE.findall(data.decode('utf-8', 'replace')):
        if spec.startswith('.'):
            out.append((spec, posixpath.normpath(posixpath.join(posixpath.dirname(name), spec))))
        elif not spec.startswith('node:') and spec not in BUILTINS and '${' not in spec:
            out.append((spec, 'node_modules/' + ('/'.join(spec.split('/')[:2]) if spec.startswith('@') else spec.split('/')[0]) + '/package.json'))
    return out


def check_closure(bundle, root):
    files, reasons = bundle['files'], []
    missing = {}
    for entry in REQUIRED_ENTRIES:
        if entry not in files:
            reasons.append('required runtime entry absent: ' + entry)
    queue = [e for e in REQUIRED_ENTRIES + OPTIONAL_ENTRIES if e in files]
    reached = set(queue)
    while queue:
        name = queue.pop()
        for spec, target in relative_imports(name, files[name]):
            if target_missing(files, target):
                missing.setdefault(name, []).append(target)
            elif target in files and target not in reached and target.endswith(('.mjs', '.js', '.cjs')) and not target.startswith('node_modules/'):
                reached.add(target)
                queue.append(target)
    scanned = 0
    for name, data in sorted(files.items()):
        if name.startswith('node_modules/') or not name.endswith(('.mjs', '.js', '.cjs')):
            continue
        scanned += 1
        for spec, target in relative_imports(name, data):
            if target_missing(files, target):
                missing.setdefault(name, [])
                if target not in missing[name]:
                    missing[name].append(target)
    for name in sorted(missing):
        reasons.append('import closure broken: %s -> %s' % (name, ', '.join(sorted(missing[name]))))
    probe = {'ran': False}
    if not reasons:
        runtime = root.parent / 'probe-runtime'
        runtime.mkdir()
        try:
            result = subprocess.run(['node', str(HERE / 'release-bundle-adoption-probe.mjs'), str(root), str(runtime), 'after'],
                                    capture_output=True, text=True, timeout=300)
        except (OSError, subprocess.TimeoutExpired) as error:
            reasons.append('adoption probe could not run: ' + type(error).__name__)
        else:
            probe['ran'] = True
            if result.returncode:
                reasons.append('adoption probe failed: ' + scrub(decisive(result.stderr, result.returncode), root))
            else:
                output = json.loads(result.stdout)
                outside = sorted(set(output['reads']) - set(files))
                probe.update({'results': len(output['results']), 'reads': len(output['reads']), 'readsOutsidePackage': outside})
                if outside:
                    reasons.append('probe read files outside the package: ' + ', '.join(outside[:5]))
                if len(output['results']) != 3:
                    reasons.append('probe expected 3 selector results, got %d' % len(output['results']))
    return section(1, 'clean-root closure and adoption probe', 'FAIL' if reasons else 'PASS', reasons,
                   reachedFromEntries=len(reached), scriptsScanned=scanned, probe=probe,
                   entries={'required': REQUIRED_ENTRIES, 'optionalFollowedWhenPresent': [e for e in OPTIONAL_ENTRIES if e in files]})


def implementation_paths(bundle):
    source = bundle['files'].get(DOMAIN + 'pipeline/filing-carry-policy.mjs', b'').decode('utf-8', 'replace')
    match = re.search(r'const implementation = \[(.*?)\];', source, re.S)
    return re.findall(r"'([^']+)'", match.group(1)) if match else []


def check_binding(bundle, baseline, root, expected):
    reasons = []
    paths = implementation_paths(bundle)
    actual = None
    if len(paths) != 17:
        reasons.append('implementation list has %d entries, expected 17 (filing-carry-policy.mjs)' % len(paths))
    else:
        script = root / DOMAIN / 'pipeline/filing-carry-policy.mjs'
        try:
            result = subprocess.run(['node', '--input-type=module', '-e', NODE_ENTRY, script.as_uri()],
                                    capture_output=True, text=True, timeout=60, cwd=root.parent)
            if result.returncode:
                reasons.append('filingPolicyBindings() failed: ' + scrub(decisive(result.stderr, result.returncode), root))
            else:
                actual = json.loads(result.stdout)
        except (OSError, subprocess.TimeoutExpired) as error:
            reasons.append('filingPolicyBindings() could not run: ' + type(error).__name__)
    if actual and actual['implementationSha256'] != expected:
        reasons.append('implementationSha256 %s != expected %s' % (actual['implementationSha256'], expected))
    per_file, differing = {}, []
    for rel in paths:
        name = DOMAIN + rel
        per_file[rel] = sha(bundle['files'][name]) if name in bundle['files'] else None
        if per_file[rel] is None:
            reasons.append('binding file absent from tar: ' + name)
        if baseline is not None and per_file[rel] != (sha(baseline['files'][name]) if name in baseline['files'] else None):
            differing.append(rel)
    if differing:
        reasons.append('binding files differ from baseline: ' + ', '.join(differing))
    return section(2, 'JC-60 binding', 'FAIL' if reasons else 'PASS', reasons,
                   expectedImplementationSha256=expected, implementationSha256=actual and actual['implementationSha256'],
                   proposalSha256=actual and actual['proposalSha256'], bindingFiles=len(paths),
                   baselineComparison='compared' if baseline is not None else 'SKIPPED: no baseline tar',
                   bindingFileSha256=per_file)


def check_offline(tar_path):
    audit = load_module('imap_candidate_audit', 'verify-offline-candidates.py')
    reasons = []
    receipt = {}
    try:
        files, receipt = audit.read_bundle(pathlib.Path(tar_path))
    except (AssertionError, KeyError, ValueError, tarfile.TarError) as error:
        return section(3, 'offline candidate verification', 'FAIL', ['read_bundle failed: %s %s' % (type(error).__name__, error)])
    try:
        refs = audit.verify_adoption_references(files, set(files), lambda name: files[name])
    except (AssertionError, KeyError, ValueError) as error:
        reasons.append('adoption references: %s %s' % (type(error).__name__, error))
        refs = None
    git_check = 'SKIPPED: sourceCommit not in this repository'
    commit = receipt['sourceCommit']
    if re.fullmatch('[a-f0-9]{40}', commit) and subprocess.run(['git', 'cat-file', '-e', commit + '^{commit}'], cwd=REPO, capture_output=True).returncode == 0:
        prefixes = tuple(DOMAIN + p + '/' for p in ['pipeline', 'lib', 'engine', 'render', 'schema', 'ledger'])
        drift, checked = [], 0
        for name, data in sorted(files.items()):
            if name.startswith(prefixes) and '/test/' not in name and '.test.' not in name:
                blob = subprocess.run(['git', 'show', commit + ':' + name], cwd=REPO, capture_output=True)
                checked += 1
                if blob.returncode or blob.stdout != data:
                    drift.append(name)
        git_check = 'checked %d first-party runtime files against %s' % (checked, commit[:12])
        if drift:
            reasons.append('bytes differ from sourceCommit blob: ' + ', '.join(drift[:5]))
    return section(3, 'offline candidate verification', 'FAIL' if reasons else 'PASS', reasons,
                   tarSha256=receipt['tarSha256'], manifestSha256=receipt['manifestSha256'],
                   manifestFiles=receipt['manifestFiles'], sourceCommit=commit, adoptionReferences=refs,
                   gitBlobCheck=git_check,
                   note='read_bundle + adoption references from verify-offline-candidates.py; its JC-57 pinned tar identities are not applied')


def check_rejects(bundle, ops_extra):
    ns = {'__name__': 'imap_admin_preflight'}
    exec((HERE / 'imap-admin').read_text(), ns)
    rows = []
    for name in sorted(bundle['files'] | bundle['links'].keys(), key=lambda n: n.encode()):
        if name in bundle['files']:
            digest, reasons = sha(bundle['files'][name]), []
        else:
            digest, reasons = sha(bundle['links'][name].encode()), []
            if SAFE_LINKS.get(name) != bundle['links'][name]:
                reasons.append('type')
        if not ns['bundle_path'](name):
            reasons.append('scope')
        if name in ns['RUNTIME_ANCESTORS'] and digest != ns['RUNTIME_ANCESTORS'][name]:
            reasons.append('runtime-ancestor-sha')
        if not reasons and name in ns['RUNTIME_ANCESTORS']:
            # Accepted by this repository's imap-admin only through its exact-SHA pin;
            # a formal host without the same pin still needs an explicit exception.
            reasons.append('pinned-ancestor')
        if reasons:
            rows.append({'path': name, 'sha256': digest, 'reason': '+'.join(reasons)})
    text = ''.join('%s\t%s\t%s\n' % (r['sha256'], r['reason'], r['path']) for r in rows)
    reasons = []
    uncovered = None
    if ops_extra is not None:
        uncovered = [r['path'] for r in rows if r['path'] not in ops_extra]
        if uncovered:
            reasons.append('%d rejected paths are not in ops EXTRA_PATHS, first: %s' % (len(uncovered), uncovered[0]))
    return section(4, 'native receive rejects (repo-side lower bound)', 'FAIL' if reasons else 'PASS', reasons,
                   listedCount=len(rows), pinnedAncestorOnly=sum(r['reason'] == 'pinned-ancestor' for r in rows), rejectedPaths=rows, rejectsFileSha256=sha(text.encode()),
                   rejectsFileFormat='reason pinned-ancestor = accepted here only by the exact-SHA pin; others are refused. sha256<TAB>reason<TAB>path per line, sorted by UTF-8 path bytes, LF',
                   opsComparison='compared' if ops_extra is not None else 'SKIPPED: no --ops-extra-paths',
                   notCoveredByOps=uncovered,
                   limit='lower bound from scripts/imap/imap-admin only; the formal host control.py is not readable here'), text


def check_diff(bundle, baseline):
    if baseline is None:
        return section(5, 'difference table', 'PASS', [], baseline='SKIPPED: no baseline tar', rows=[])
    names = sorted(bundle['files'].keys() | baseline['files'].keys(), key=lambda n: n.encode())
    rows = []
    for name in names:
        before, after = baseline['files'].get(name), bundle['files'].get(name)
        if before != after:
            rows.append({'path': name, 'change': 'added' if before is None else 'removed' if after is None else 'changed',
                         'beforeSha256': sha(before) if before is not None else '', 'afterSha256': sha(after) if after is not None else ''})
    counts = {kind: sum(r['change'] == kind for r in rows) for kind in ['added', 'removed', 'changed']}
    return section(5, 'difference table', 'PASS', [], baseline='compared', counts=counts, rows=rows)


def build_receipt(candidate, baseline_path=None, expected=DEFAULT_IMPLEMENTATION_SHA256, ops_extra=None):
    bundle = read_tar(candidate)
    baseline = read_tar(baseline_path) if baseline_path else None
    with tempfile.TemporaryDirectory(prefix='imap-preflight-') as temp:
        root = pathlib.Path(temp) / 'root'
        root.mkdir()
        unpack(bundle, root)
        sections = [check_closure(bundle, root), check_binding(bundle, baseline, root, expected), check_offline(candidate)]
    rejects, text = check_rejects(bundle, ops_extra)
    sections += [rejects, check_diff(bundle, baseline)]
    if bundle['problems']:
        sections[0]['reasons'] += bundle['problems']
        sections[0]['status'] = 'FAIL'
    receipt = {'schema': SCHEMA,
               'classification': 'offline pre-ship scan; not a deployment receipt; section 4 is a repo-side lower bound',
               'input': {'candidateTarSha256': bundle['sha256'], 'baselineTarSha256': baseline and baseline['sha256'],
                         'candidateFiles': len(bundle['files']), 'expectedImplementationSha256': expected},
               'sections': sections,
               'overall': 'PASS' if all(s['status'] == 'PASS' for s in sections) else 'FAIL',
               'selfShaMethod': "sha256 of canonical JSON without receiptSha256: json.dumps(r, sort_keys=True, separators=(',',':'), ensure_ascii=False).encode()"}
    receipt['receiptSha256'] = self_sha(receipt)
    return receipt, text


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('candidate', nargs='?', help='candidate bundle tar')
    parser.add_argument('--baseline', help='currently deployed bundle tar, for the diff and binding comparison')
    parser.add_argument('--expect-implementation-sha256', default=DEFAULT_IMPLEMENTATION_SHA256)
    parser.add_argument('--ops-extra-paths', help='file with one ops EXTRA_PATHS path per line')
    parser.add_argument('--receipt', help='write the JSON receipt here (default: stdout)')
    parser.add_argument('--rejects-out', help='write the section 4 reject list file here')
    parser.add_argument('--verify-receipt', help='recompute receiptSha256 of a receipt file and exit')
    args = parser.parse_args()
    if args.verify_receipt:
        receipt = json.loads(pathlib.Path(args.verify_receipt).read_text())
        ok = receipt.get('receiptSha256') == self_sha(receipt)
        print(json.dumps({'receiptSha256': receipt.get('receiptSha256'), 'recomputed': self_sha(receipt), 'match': ok}))
        raise SystemExit(0 if ok else 1)
    if not args.candidate:
        parser.error('candidate tar required')
    ops = None
    if args.ops_extra_paths:
        ops = {line.strip() for line in pathlib.Path(args.ops_extra_paths).read_text().splitlines() if line.strip()}
    receipt, text = build_receipt(args.candidate, args.baseline, args.expect_implementation_sha256, ops)
    out = json.dumps(receipt, ensure_ascii=False, indent=2, sort_keys=True) + '\n'
    if args.receipt:
        pathlib.Path(args.receipt).write_text(out)
    else:
        print(out, end='')
    if args.rejects_out:
        pathlib.Path(args.rejects_out).write_text(text)
    raise SystemExit(0 if receipt['overall'] == 'PASS' else 1)


if __name__ == '__main__':
    main()
