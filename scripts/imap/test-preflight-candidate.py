#!/usr/bin/env python3
"""JC-89 TEST/SYNTHETIC proof for preflight-candidate.py; offline, no accepted bundle is touched.

Candidate tars are assembled in a temporary directory from this checkout's Git
HEAD blobs (same producer path as build-deploy-candidates.py), then broken on
purpose. Needs `npm ci --ignore-scripts` once in this worktree (ajv etc.).
"""
import importlib.util
import io
import json
import pathlib
import runpy
import subprocess
import sys
import tarfile
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
IMAP = 'lecture/新手投資講座/industry-map/'
BUILDER = runpy.run_path(str(HERE / 'build-deploy-candidates.py'))
spec = importlib.util.spec_from_file_location('preflight_candidate', HERE / 'preflight-candidate.py')
PF = importlib.util.module_from_spec(spec)
spec.loader.exec_module(PF)
ANCESTOR = IMAP + 'test/fixtures/legacy-929-assembled-input.json'
IMPORTED = IMAP + 'ledger/adoption-retry-errors.mjs'
BOUND = IMAP + 'pipeline/filings.mjs'


def git(*argv):
    return subprocess.check_output(['git', *argv], cwd=REPO)


def synthetic_payload():
    manifest = json.loads((REPO / 'migration/industry-map/page-v3-preview/bundle-manifest.json').read_text())
    names = {row['path'] for row in manifest['files']
             if not row['path'].startswith('node_modules/') and (REPO / row['path']).is_file()}
    names.update(p.relative_to(REPO).as_posix() for p in (REPO / IMAP / 'ledger').iterdir()
                 if p.suffix in ['.mjs', '.json'] and not p.name.endswith('.test.mjs') and not any(w in p.name for w in ['fixture', 'proof']))
    for package in ['ajv', 'fast-deep-equal', 'fast-uri', 'json-schema-traverse', 'require-from-string']:
        root = REPO / 'node_modules' / package
        if not root.is_dir():
            raise RuntimeError('run npm ci --ignore-scripts in this worktree first')
        names.update(p.relative_to(REPO).as_posix() for p in root.rglob('*') if p.is_file())
    inherited = {name: (REPO / name).read_bytes() for name in sorted(names)}
    # The real bundle carries parse5/playwright; stubs keep the bare-package closure check honest here.
    for package in ['parse5', 'playwright']:
        inherited['node_modules/%s/package.json' % package] = b'{"name":"TEST-SYNTHETIC-stub","main":"index.js"}\n'
        inherited['node_modules/%s/index.js' % package] = b'// TEST/SYNTHETIC stub\n'
    commit = git('rev-parse', 'HEAD').decode().strip()
    tracked = set(git('ls-tree', '-r', '-z', '--name-only', commit).decode().strip('\0').split('\0'))
    files = BUILDER['ledger_files'](tracked, inherited, lambda name: git('show', commit + ':' + name))
    return commit, files


def write_tar(path, commit, files, drop=(), replace=None, add=None):
    files = {k: v for k, v in files.items() if k not in drop}
    files.update(replace or {})
    files.update(add or {})
    manifest = {'schema': 'imap.deployment-bundle/v1', 'sourceCommit': commit, 'productionApplied': False,
                'files': [{'path': n, 'bytes': len(d), 'sha256': PF.sha(d)} for n, d in sorted(files.items())]}
    files['bundle-manifest.json'] = (json.dumps(manifest, indent=2) + '\n').encode()
    with tarfile.open(path, 'w', format=tarfile.PAX_FORMAT) as archive:
        for name in sorted(files.keys() | PF.SAFE_LINKS.keys()):
            member = tarfile.TarInfo(name)
            member.uid = member.gid = member.mtime = 0
            if name in PF.SAFE_LINKS:
                member.type, member.linkname, member.mode = tarfile.SYMTYPE, PF.SAFE_LINKS[name], 0o777
                archive.addfile(member)
            else:
                member.size, member.mode = len(files[name]), 0o644
                archive.addfile(member, io.BytesIO(files[name]))
    return path


def status(receipt):
    return {s['id']: s['status'] for s in receipt['sections']}


class PreflightCandidate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.commit, cls.files = synthetic_payload()
        cls.temp = tempfile.TemporaryDirectory(prefix='TEST-SYNTHETIC-jc89-')
        cls.dir = pathlib.Path(cls.temp.name)
        cls.good = write_tar(cls.dir / 'good.tar', cls.commit, cls.files)
        cls.good_receipt, cls.good_rejects = PF.build_receipt(str(cls.good), str(cls.good))

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_positive_all_sections_pass(self):
        self.assertEqual(status(self.good_receipt), {1: 'PASS', 2: 'PASS', 3: 'PASS', 4: 'PASS', 5: 'PASS'},
                         [s['reasons'] for s in self.good_receipt['sections']])
        self.assertEqual(self.good_receipt['overall'], 'PASS')
        binding = self.good_receipt['sections'][1]['detail']
        self.assertEqual(binding['implementationSha256'], PF.DEFAULT_IMPLEMENTATION_SHA256)
        self.assertEqual(binding['bindingFiles'], 17)
        self.assertEqual(self.good_receipt['sections'][4]['detail']['counts'], {'added': 0, 'removed': 0, 'changed': 0})
        print(json.dumps({'positive': status(self.good_receipt), 'receiptSha256': self.good_receipt['receiptSha256']}))

    def test_missing_ancestor_file_turns_closure_red(self):
        path = write_tar(self.dir / 'no-ancestor.tar', self.commit, self.files, drop=[ANCESTOR])
        receipt, _ = PF.build_receipt(str(path))
        self.assertEqual(status(receipt)[1], 'FAIL')
        self.assertIn('adoption probe failed', ' '.join(receipt['sections'][0]['reasons']))
        print(json.dumps({'negative-missing-ancestor': status(receipt), 'reason': receipt['sections'][0]['reasons']}, ensure_ascii=False))

    def test_missing_imported_module_turns_closure_red(self):
        path = write_tar(self.dir / 'no-import.tar', self.commit, self.files, drop=[IMPORTED])
        receipt, _ = PF.build_receipt(str(path))
        self.assertEqual(status(receipt)[1], 'FAIL')
        self.assertIn('import closure broken', ' '.join(receipt['sections'][0]['reasons']))
        self.assertIn('adoption-retry-errors.mjs', ' '.join(receipt['sections'][0]['reasons']))

    def test_package_json_without_package_entry_turns_closure_red(self):
        path = write_tar(self.dir / 'no-package-entry.tar', self.commit, self.files, drop=['node_modules/playwright/index.js'])
        receipt, _ = PF.build_receipt(str(path))
        self.assertEqual(status(receipt)[1], 'FAIL')
        self.assertIn('node_modules/playwright/package.json', ' '.join(receipt['sections'][0]['reasons']))

    def test_dual_entry_package_needs_the_esm_entry(self):
        dual = b'{"name":"TEST-SYNTHETIC-dual","exports":{"import":"./esm.mjs","require":"./cjs.cjs"}}'
        files = {'node_modules/dual/package.json': dual, 'node_modules/dual/cjs.cjs': b'//'}
        self.assertFalse(PF.package_entry_present(files, 'node_modules/dual/package.json'))
        files['node_modules/dual/esm.mjs'] = b'//'
        self.assertTrue(PF.package_entry_present(files, 'node_modules/dual/package.json'))
        nested = b'{"exports":{".":{"node":{"import":"./n.mjs","default":"./d.js"}}}}'
        self.assertFalse(PF.package_entry_present({'node_modules/n/package.json': nested, 'node_modules/n/d.js': b''}, 'node_modules/n/package.json'))

    def test_one_byte_in_binding_file_turns_binding_red(self):
        path = write_tar(self.dir / 'bound.tar', self.commit, self.files, replace={BOUND: self.files[BOUND] + b'\n'})
        receipt, _ = PF.build_receipt(str(path), str(self.good))
        self.assertEqual(status(receipt)[2], 'FAIL')
        reasons = ' '.join(receipt['sections'][1]['reasons'])
        self.assertIn('implementationSha256', reasons)
        self.assertIn('pipeline/filings.mjs', reasons)
        self.assertEqual(receipt['overall'], 'FAIL')
        print(json.dumps({'negative-binding-byte': status(receipt), 'reason': receipt['sections'][1]['reasons']}, ensure_ascii=False))

    def test_unlisted_path_is_listed_in_rejects(self):
        extra = 'docs/TEST-SYNTHETIC-not-allowed.md'
        path = write_tar(self.dir / 'extra.tar', self.commit, self.files, add={extra: b'TEST/SYNTHETIC'})
        receipt, text = PF.build_receipt(str(path), str(self.good))
        listed = {r['path']: r for r in receipt['sections'][3]['detail']['rejectedPaths']}
        self.assertEqual(listed[extra]['reason'], 'scope')
        self.assertEqual(listed[extra]['sha256'], PF.sha(b'TEST/SYNTHETIC'))
        self.assertIn(extra, text)
        self.assertEqual([r['path'] for r in receipt['sections'][4]['detail']['rows']], ['bundle-manifest.json', extra])
        # Known baseline rejects are present and the output order is byte-stable.
        self.assertIn(IMPORTED, listed)
        self.assertEqual(list(listed), sorted(listed, key=lambda n: n.encode()))
        covered = {r['path'] for r in receipt['sections'][3]['detail']['rejectedPaths']} - {extra}
        again, _ = PF.build_receipt(str(path), None, PF.DEFAULT_IMPLEMENTATION_SHA256, covered)
        self.assertEqual(status(again)[4], 'FAIL')

    def test_same_input_same_receipt_sha(self):
        again, rejects = PF.build_receipt(str(self.good), str(self.good))
        self.assertEqual(again['receiptSha256'], self.good_receipt['receiptSha256'])
        self.assertEqual(again, self.good_receipt)
        self.assertEqual(rejects, self.good_rejects)
        self.assertEqual(PF.self_sha(again), again['receiptSha256'])
        out = self.dir / 'receipt.json'
        out.write_text(json.dumps(again, ensure_ascii=False, indent=2, sort_keys=True))
        result = subprocess.run([sys.executable, '-B', str(HERE / 'preflight-candidate.py'), '--verify-receipt', str(out)],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(json.loads(result.stdout)['match'])


if __name__ == '__main__':
    unittest.main()
