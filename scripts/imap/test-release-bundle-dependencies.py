#!/usr/bin/env python3
"""JC-75 offline selection/adoption/gate proof; no accepted bundle is rebuilt."""
import hashlib
import ast
from functools import lru_cache
import io
import json
import pathlib
import runpy
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
from release_bundle_dependencies import IMAP, adoption_dependencies

BUILDER = runpy.run_path(str(HERE / 'build-v3-release-bundle.py'))
DEPLOY_BUILDER = runpy.run_path(str(HERE / 'build-deploy-candidates.py'))
AUDITOR = runpy.run_path(str(HERE / 'verify-offline-candidates.py'))
VERIFIER = runpy.run_path(str(HERE / 'verify-v3-release-bundle.py'))
ADMIN = {'__name__': 'jc75_admin_test'}
exec((HERE / 'imap-admin').read_text(), ADMIN)
MISSING = {
    IMAP + 'test/fixtures/legacy-929-assembled-input.json',
    IMAP + 'research/judgment/2026-10-08-legacy929.json',
    IMAP + 'research/approvals/2026-10-09-a.json',
    IMAP + 'research/approvals/2026-10-09-a-dates-v2.json',
    IMAP + 'research/proposals/2026-10-09-headlines.json',
    IMAP + 'research/reviews/2026-10-09-headlines-codex-review.md',
    IMAP + 'research/legacy-929/pipeline/score-rubric.json',
    'docs/specs/imap/reviews/2026-10-09-p2-claude-review.md',
}


def synthetic_template(include_ledger=True):
    # Committed historical manifest, plus runtime code/npm dependencies inherited
    # by a SYNTHETIC current template. This is not an accepted production template.
    manifest = json.loads((REPO / 'migration/industry-map/page-v3-preview/bundle-manifest.json').read_text())
    names = {row['path'] for row in manifest['files']
             if not row['path'].startswith('node_modules/') and (REPO / row['path']).is_file()}
    if include_ledger:
        names.update(p.relative_to(REPO).as_posix() for p in (REPO / IMAP / 'ledger').iterdir()
                     if p.suffix in ['.mjs', '.json'] and not p.name.endswith('.test.mjs')
                     and 'fixture' not in p.name)
    for package in ['ajv', 'fast-deep-equal', 'fast-uri', 'json-schema-traverse', 'require-from-string']:
        package_root = REPO / 'node_modules' / package
        if not package_root.is_dir():
            raise RuntimeError('run npm ci --ignore-scripts in this worktree first')
        names.update(p.relative_to(REPO).as_posix() for p in package_root.rglob('*') if p.is_file())
    return {'files': [{'path': name} for name in sorted(names)]}


def stage(root, names):
    for name in sorted(names):
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(REPO / name, target)


def candidate_payloads():
    # Exercise the actual mainline producer, including its Git-bound reader.
    # Its base has no test/ledger overlay: runtime/ledger must come from selection.
    template = synthetic_template(include_ledger=False)
    inherited = {row['path']: (REPO / row['path']).read_bytes() for row in template['files']}
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=REPO, text=True).strip()
    tracked = set(subprocess.check_output(['git', 'ls-tree', '-r', '-z', '--name-only', commit], cwd=REPO)
                  .decode().strip('\0').split('\0'))

    @lru_cache(maxsize=None)
    def blob(name):
        return subprocess.check_output(['git', 'show', commit + ':' + name], cwd=REPO)

    before = dict(inherited)
    for name in DEPLOY_BUILDER['template_source_paths'](tracked, inherited):
        before[name] = blob(name)
    before['ops/jcv-imap.timer'] = blob('scripts/imap/units/jcv-imap.timer')
    for name in ['package.json', 'package-lock.json']:
        before['source-metadata/' + name] = blob(name)
    after = DEPLOY_BUILDER['ledger_files'](tracked, inherited, blob)
    return commit, before, after, blob


def stage_bytes(root, files):
    for name, raw in files.items():
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)


def probe(repository, runtime, mode, old_repository=None):
    result = subprocess.run(['node', str(HERE / 'release-bundle-adoption-probe.mjs'),
                             str(repository), str(runtime), mode] + ([str(old_repository)] if old_repository else []),
                            capture_output=True, text=True, timeout=120)
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout)


class ReleaseDependencies(unittest.TestCase):
    def test_actual_deploy_candidate_selected_only_root(self):
        commit, before, after, blob = candidate_payloads()
        self.assertEqual(set(after) - set(before), MISSING)
        self.assertEqual(set(before) - set(after), set())
        self.assertTrue(all(after[name] == raw for name, raw in before.items()))
        for name in MISSING:
            self.assertEqual(after[name], blob(name))
        with tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc75-actual-builder-') as temp:
            root = pathlib.Path(temp)
            old, new = root / 'old-selection', root / 'new-selection'
            stage_bytes(old, before)
            stage_bytes(new, after)
            self.assertEqual({p.relative_to(new).as_posix() for p in new.rglob('*') if p.is_file()}, set(after))
            failed = probe(old, root / 'before-runtime', 'before')
            fixed = probe(new, root / 'after-runtime', 'after')
            self.assertLessEqual(set(fixed['reads']), set(after))
            self.assertEqual(len(fixed['results']), 3)
            VERIFIER['verify_adoption_references'](new, set(after), REPO)
        print(json.dumps({'builder': 'build-deploy-candidates.py', 'sourceCommit': commit,
                          'before': failed['results'], 'after': fixed['results'],
                          'added': sorted(set(after) - set(before)), 'removed': [],
                          'existingBytesUnchanged': True, 'gitBlobsVerified': len(MISSING),
                          'selectedFiles': len(after), 'reads': fixed['reads'], 'readSetCovered': True}, ensure_ascii=False))

    def test_selected_only_root_before_after_and_read_set(self):
        template = synthetic_template()
        inherited = {row['path'] for row in template['files']}
        before = inherited | set(BUILDER['template_source_paths'](REPO, template))
        after = inherited | set(BUILDER['source_paths'](REPO, template))
        self.assertEqual(after - before, MISSING)
        self.assertEqual(before - after, set())
        dependencies = adoption_dependencies(REPO)
        self.assertEqual(dependencies['selectors'], ['2026-10-09-a', '2026-10-09-b', '2026-10-09-c'])
        self.assertLessEqual(set(dependencies['files']), after)
        with tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc75-selection-') as temp:
            root = pathlib.Path(temp)
            repository = root / 'repository'
            stage(repository, before)
            old = probe(repository, root / 'before-runtime', 'before')
            self.assertEqual(old['results'][0]['missing'], IMAP + 'research/judgment/2026-10-08-legacy929.json')
            stage(repository, after - before)
            self.assertEqual({p.relative_to(repository).as_posix() for p in repository.rglob('*') if p.is_file()}, after)
            fixed = probe(repository, root / 'after-runtime', 'after')
            self.assertEqual(len(fixed['results']), 3)
            self.assertLessEqual(set(fixed['reads']), after)
            VERIFIER['verify_adoption_references'](repository, after, REPO)
            terminal = IMAP + 'test/fixtures/legacy-929-assembled-input.json'
            (repository / terminal).unlink()
            terminal_failure = probe(repository, root / 'terminal-runtime', 'before-terminal')
            self.assertEqual(terminal_failure['results'][0]['missing'], terminal)
        print(json.dumps({'proof': 'TEST/SYNTHETIC selected-only runtime', 'before': old['results'],
                          'after': fixed['results'], 'terminalRemoved': terminal_failure['results'],
                          'added': sorted(after - before), 'removed': sorted(before - after),
                          'selectedFiles': len(after), 'actualReads': len(fixed['reads']), 'reads': fixed['reads'], 'readSetCovered': True}, ensure_ascii=False))

    def test_pins_are_derived_and_shared_with_verifier(self):
        dependencies = adoption_dependencies(REPO)
        for name, digest in ADMIN['RUNTIME_ANCESTORS'].items():
            self.assertEqual(dependencies['files'][name], digest)
            VERIFIER['validate_payload_path'](name, (REPO / name).read_bytes(), ADMIN['RUNTIME_ANCESTORS'])
        self.assertEqual(set(ADMIN['RUNTIME_ANCESTORS']), {
            IMAP + 'test/fixtures/legacy-929-assembled-input.json', IMAP + 'research/legacy-929/pipeline/score-rubric.json'})

    def test_new_producer_capture_completes_old_pending(self):
        _, before, after, _ = candidate_payloads()
        with tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc75-recovery-') as temp:
            root = pathlib.Path(temp)
            old, new = root / 'old-release', root / 'new-release'
            stage_bytes(old, before)
            stage_bytes(new, after)
            result = probe(new, root / 'shared-runtime', 'natural-recovery', old)
            self.assertLessEqual(set(result['reads']), set(after))
            print(json.dumps({'naturalRecovery': result['results'], 'builder': 'build-deploy-candidates.py'}, ensure_ascii=False))

    def test_python310_gate_without_file_digest(self):
        # Grammar check + absent-API execution on the available interpreter;
        # this is explicitly not a native Python 3.10 execution receipt.
        sources = ['imap-admin', 'release_bundle_dependencies.py', 'build-deploy-candidates.py', 'verify-offline-candidates.py',
                   'build-v3-release-bundle.py', 'verify-v3-release-bundle.py', pathlib.Path(__file__).name]
        for source in sources:
            tree = ast.parse((HERE / source).read_text(), feature_version=(3, 10))
            if source == 'imap-admin':
                self.assertFalse(any(isinstance(node, ast.Attribute) and node.attr == 'file_digest'
                                     for node in ast.walk(tree)))
        with patch.object(hashlib, 'file_digest', side_effect=AttributeError('absent in Python 3.10'), create=True):
            for name in ADMIN['RUNTIME_ANCESTORS']:
                self.gate(name, (REPO / name).read_bytes(), True)
        raw = b'TEST/SYNTHETIC-multiple-chunks' * 10000
        self.assertEqual(ADMIN['stream_digest'](io.BytesIO(raw)), hashlib.sha256(raw).hexdigest())
        print(json.dumps({'python310Grammar': 'PASS', 'gateWithoutFileDigest': 'PASS',
                          'actualInterpreter': sys.version.split()[0], 'nativePython310': 'NOT RUN'}))

    def test_actual_candidate_verifier_checks_every_reference_against_git(self):
        commit, before, after, blob = candidate_payloads()
        tracked = set(subprocess.check_output(['git', 'ls-tree', '-r', '-z', '--name-only', commit], cwd=REPO)
                      .decode().strip('\0').split('\0'))
        checked = AUDITOR['verify_adoption_references'](after, tracked, blob)
        self.assertEqual(checked, {'selectors': ['2026-10-09-a', '2026-10-09-b', '2026-10-09-c'], 'filesVerified': 21})
        with self.assertRaisesRegex(ValueError, 'adoption reference absent'):
            AUDITOR['verify_adoption_references'](before, tracked, blob)
        from release_bundle_dependencies import adoption_dependencies_from_source
        dependencies = adoption_dependencies_from_source(tracked, blob)['files']
        for name in dependencies:
            with self.subTest(reference=name):
                missing = dict(after)
                del missing[name]
                with self.assertRaisesRegex(ValueError, 'adoption reference absent'):
                    AUDITOR['verify_adoption_references'](missing, tracked, blob)
                wrong_hash = dict(after)
                wrong_hash[name] += b'\nTEST/SYNTHETIC wrong bytes'
                with self.assertRaisesRegex(ValueError, 'adoption reference hash mismatch'):
                    AUDITOR['verify_adoption_references'](wrong_hash, tracked, blob)
        print(json.dumps({'offlineCandidateVerifier': 'PASS', **checked,
                          'missingRejected': len(dependencies), 'wrongHashRejected': len(dependencies)}))

    def gate(self, name, raw, receive):
        with tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc75-gate-') as temp:
            root = pathlib.Path(temp)
            ADMIN['BASE'] = root
            (root / 'incoming').mkdir()
            previous = sys.stdin
            try:
                if receive:
                    stream = io.BytesIO()
                    with tarfile.open(fileobj=stream, mode='w') as archive:
                        member = tarfile.TarInfo(name)
                        member.size = len(raw)
                        archive.addfile(member, io.BytesIO(raw))
                    data = stream.getvalue()
                    sys.stdin = type('Input', (), {'buffer': io.BytesIO(data)})()
                    ADMIN['receive'](hashlib.sha256(data).hexdigest(), 'deploy-bundle')
                else:
                    file = root / name
                    file.parent.mkdir(parents=True, exist_ok=True)
                    file.write_bytes(raw)
                    manifest = {'schema': 'imap.deployment-bundle/v1', 'sourceCommit': 'a' * 40,
                                'files': [{'path': name, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()}]}
                    (root / 'bundle-manifest.json').write_text(json.dumps(manifest))
                    ADMIN['verify_manifest'](root)
            finally:
                sys.stdin = previous
                ADMIN['cleanup']()
                ADMIN['TEMP_PATHS'].clear()

    def test_receive_manifest_and_verifier_positive_negative(self):
        for name in sorted(MISSING):
            raw = (REPO / name).read_bytes()
            self.gate(name, raw, True)
            self.gate(name, raw, False)
            VERIFIER['validate_payload_path'](name, raw, ADMIN['RUNTIME_ANCESTORS'])
        negatives = [(name, b'{"TEST":"wrong hash"}') for name in ADMIN['RUNTIME_ANCESTORS']]
        negatives += [(IMAP + name, b'{}') for name in [
            'test/fixtures/legacy-929-assembled-input-next.json',
            'test/fixtures/renamed.json', 'research/legacy-929/pipeline/renamed.json',
            'archive/legacy-929/pipeline/score-rubric.json']]
        for name, raw in negatives:
            for receive in [True, False]:
                with self.subTest(path=name, receive=receive):
                    with self.assertRaises(ValueError):
                        self.gate(name, raw, receive)
            if name in ADMIN['RUNTIME_ANCESTORS'] or '/test/' in name or '/archive/' in name:
                with self.assertRaises(RuntimeError):
                    VERIFIER['validate_payload_path'](name, raw, ADMIN['RUNTIME_ANCESTORS'])
            print(json.dumps({'negative': name, 'receive': 'REJECT', 'verify_manifest': 'REJECT'}, ensure_ascii=False))
        for name in [IMAP + 'test/adjacent.test.mjs', IMAP + 'pipeline/.env', IMAP + 'render/notes-private.json', '.git/config']:
            with self.assertRaises(RuntimeError):
                VERIFIER['validate_payload_path'](name, b'{}', ADMIN['RUNTIME_ANCESTORS'])

    def test_reference_drift_fails_closed(self):
        # No research fixture is edited: corrupt only a copied temporary original.
        dependencies = adoption_dependencies(REPO)
        with tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc75-drift-') as temp:
            root = pathlib.Path(temp)
            stage(root, dependencies['files'])
            (root / IMAP / 'test/fixtures/legacy-929-assembled-input.json').write_bytes(b'{}')
            with self.assertRaisesRegex(ValueError, 'adoption reference hash mismatch'):
                adoption_dependencies(root)

    def test_verifier_cli_rejects_adjacent_test_file(self):
        with tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc75-verifier-') as temp:
            root = pathlib.Path(temp)
            bundle = root / 'negative.tar'
            with tarfile.open(bundle, mode='w') as archive:
                member = tarfile.TarInfo(IMAP + 'test/fixtures/adjacent.json')
                member.size = 2
                archive.addfile(member, io.BytesIO(b'{}'))
            result = subprocess.run([sys.executable, '-B', str(HERE / 'verify-v3-release-bundle.py'),
                                     '--bundle', str(bundle), '--out', str(root / 'receipt.json')],
                                    capture_output=True, text=True, timeout=20)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('ValueError: scope', result.stderr)
            self.assertFalse((root / 'receipt.json').exists())
            print(json.dumps({'verifierCLI': 'REJECT', 'error': result.stderr.splitlines()[-1]}))

    def test_verifier_rejects_omitted_selector_approvals(self):
        dependencies = adoption_dependencies(REPO)
        omitted = {IMAP + 'research/approvals/2026-10-09-a.json', IMAP + 'research/approvals/2026-10-09-a-dates-v2.json'}
        with tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc75-omission-') as temp:
            root = pathlib.Path(temp)
            names = set(dependencies['files']) - omitted
            stage(root, names)
            with self.assertRaisesRegex(RuntimeError, 'adoption references differ'):
                VERIFIER['verify_adoption_references'](root, names, REPO)


if __name__ == '__main__':
    unittest.main()
