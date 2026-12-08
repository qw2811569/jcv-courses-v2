#!/usr/bin/env python3
"""Bounded local fault tests of staging transactions; no VM/network/real files."""
import hashlib,importlib.util,json,tarfile,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
def load(name,file):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts/imap'/file);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module
class Tools(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='imap-v32-ops-test-');self.root=Path(self.temp.name)
        self.m=load('v32_tools','staging-v32-tools.py');self.m.BASE=self.root/'program';self.m.BASE.mkdir();(self.m.BASE/'bin').mkdir()
        self.m.SERVER=self.root/'server.conf';self.m.SERVER.write_bytes((ROOT/'scripts/imap/staging-nginx-server.conf').read_bytes());self.m.SNIPPET=self.root/'fixtures.conf'
        self.m.TARGETS={'staging-replay.mjs':self.m.BASE/'bin/replay','staging-fixture-admin.py':self.m.BASE/'bin/admin','staging-fixtures.conf':self.m.SNIPPET}
        for key,path in self.m.TARGETS.items():
            if path!=self.m.SNIPPET:path.write_bytes(('old-'+key).encode())
        self.original={p:p.read_bytes() if p.exists() else None for p in [*self.m.TARGETS.values(),self.m.SERVER]}
        self.m.witness=lambda:{'p2':'untouched-fixture','timer':'disabled/inactive-fixture','program':'old-fixture'};self.m.run=lambda *args:''
        self.tar=self.root/'tools.tar'
        with tarfile.open(self.tar,'w') as archive:
            for key in self.m.TARGETS:
                p=self.root/key;p.write_bytes(('candidate-'+key).encode());archive.add(p,arcname=key)
        self.sha=hashlib.sha256(self.tar.read_bytes()).hexdigest()
    def tearDown(self):self.temp.cleanup()
    def assertOriginal(self):
        for p,data in self.original.items():self.assertEqual(p.read_bytes() if p.exists() else None,data)
    def backup(self):return next((self.m.BASE/'backups').iterdir())
    def test_second_server_or_anchor_rejected_before_any_file_changes(self):
        for extra in ['\nserver { listen 8080; location / { return 404; } }\n','\n location / { return 404; }\n']:
            self.m.SERVER.write_bytes(self.original[self.m.SERVER]+extra.encode());before=self.m.SERVER.read_bytes()
            with self.assertRaisesRegex(RuntimeError,'STAGING_SERVER_PREIMAGE'):self.m.apply(self.tar,self.sha)
            self.assertEqual(self.m.SERVER.read_bytes(),before);self.assertFalse((self.m.BASE/'backups').exists())
            for p,data in self.original.items():
                if p!=self.m.SERVER:self.assertEqual(p.read_bytes() if p.exists() else None,data)
    def test_same_tar_apply_rollback_reapply_keeps_two_receipts(self):
        first=self.m.apply(self.tar,self.sha);self.m.rollback(first['backup']);self.assertOriginal();second=self.m.apply(self.tar,self.sha)
        self.assertNotEqual(first['backup'],second['backup']);self.assertEqual(len(list((self.m.BASE/'backups').iterdir())),2)
        self.assertEqual(json.loads((Path(first['backup'])/'receipt.json').read_text())['status'],'ROLLED_BACK_V32_TOOLS')
        self.m.rollback(second['backup']);self.assertOriginal()
    def test_existing_fixture_route_remains_single_and_restores_exact_bytes(self):
        server=self.m.SERVER.read_text().replace(' location / { return 404; }',self.m.INCLUDE+' location / { return 404; }')
        self.m.SERVER.write_text(server);self.original[self.m.SERVER]=server.encode()
        self.assertEqual(hashlib.sha256(server.encode()).hexdigest(),self.m.SERVER_WITH_FIXTURES_SHA)
        first=self.m.apply(self.tar,self.sha);second=self.m.apply(self.tar,self.sha)
        self.assertNotEqual(first['backup'],second['backup'])
        self.assertEqual(self.m.SERVER.read_bytes(),server.encode());self.assertEqual(self.m.SERVER.read_text().count(self.m.INCLUDE),1)
        self.m.rollback(second['backup']);self.m.rollback(first['backup']);self.assertOriginal()
    def test_target_write_failure_restores_and_prepared_receipt_can_reenter(self):
        atomic=self.m.atomic;failed=False;target=self.m.TARGETS['staging-fixture-admin.py']
        def inject(path,data):
            nonlocal failed
            if path==target and data.startswith(b'candidate') and not failed:failed=True;raise RuntimeError('WRITE_FAULT')
            return atomic(path,data)
        self.m.atomic=inject
        with self.assertRaisesRegex(RuntimeError,'WRITE_FAULT'):self.m.apply(self.tar,self.sha)
        self.assertOriginal();self.m.rollback(self.backup());self.assertOriginal()
    def test_nginx_test_and_reload_failure_restore_then_allow_retry(self):
        for operation in [('nginx','-t'),('systemctl','reload','nginx')]:
            failed=False
            def inject(*args):
                nonlocal failed
                if args==operation and not failed:failed=True;raise RuntimeError('NGINX_FAULT')
                return ''
            self.m.run=inject
            with self.assertRaisesRegex(RuntimeError,'NGINX_FAULT'):self.m.apply(self.tar,self.sha)
            self.assertOriginal();self.m.rollback(list((self.m.BASE/'backups').iterdir())[-1]);self.assertOriginal()
    def test_restore_interrupted_midway_is_reentrant_from_mixed_known_states(self):
        atomic=self.m.atomic;failed_run=False;failed_restore=False;target=self.m.TARGETS['staging-fixture-admin.py']
        def run(*args):
            nonlocal failed_run
            if args==('nginx','-t') and not failed_run:failed_run=True;raise RuntimeError('NGINX_ORIGINAL_FAULT')
            return ''
        def inject(path,data):
            nonlocal failed_restore
            if failed_run and path==target and data.startswith(b'old') and not failed_restore:failed_restore=True;raise RuntimeError('RESTORE_MIDWAY_FAULT')
            return atomic(path,data)
        self.m.run=run;self.m.atomic=inject
        with self.assertRaisesRegex(RuntimeError,'TOOLS_RECOVERY_REQUIRED'):self.m.apply(self.tar,self.sha)
        receipt=json.loads((self.backup()/'receipt.json').read_text());self.assertIn('NGINX_ORIGINAL_FAULT',receipt['applyError']);self.assertIn('RESTORE_MIDWAY_FAULT',receipt['restoreError'])
        self.m.rollback(self.backup());self.assertOriginal()
    def test_apply_error_receipt_failure_always_reports_recovery_and_can_reenter(self):
        atomic=self.m.atomic;failed=False
        def run(*args):
            nonlocal failed
            if args==('nginx','-t') and not failed:failed=True;raise RuntimeError('NGINX_ORIGINAL_FAULT')
            return ''
        def inject(path,data):
            if failed and path.name=='receipt.json':raise RuntimeError('RECEIPT_WRITE_FAULT')
            return atomic(path,data)
        self.m.run=run;self.m.atomic=inject
        with self.assertRaisesRegex(RuntimeError,'TOOLS_RECOVERY_REQUIRED.*NGINX_ORIGINAL_FAULT.*RECEIPT_WRITE_FAULT') as caught:self.m.apply(self.tar,self.sha)
        self.assertIn(str(self.backup()),str(caught.exception));self.m.atomic=atomic;self.m.rollback(self.backup());self.assertOriginal()
    def test_restore_error_receipt_failure_preserves_both_faults_and_reenters(self):
        atomic=self.m.atomic;failed_run=False;failed_restore=False;target=self.m.TARGETS['staging-fixture-admin.py']
        def run(*args):
            nonlocal failed_run
            if args==('nginx','-t') and not failed_run:failed_run=True;raise RuntimeError('NGINX_ORIGINAL_FAULT')
            return ''
        def inject(path,data):
            nonlocal failed_restore
            if failed_run and path==target and data.startswith(b'old') and not failed_restore:failed_restore=True;raise RuntimeError('RESTORE_MIDWAY_FAULT')
            if failed_restore and path.name=='receipt.json':raise RuntimeError('RECEIPT_WRITE_FAULT')
            return atomic(path,data)
        self.m.run=run;self.m.atomic=inject
        with self.assertRaisesRegex(RuntimeError,'TOOLS_RECOVERY_REQUIRED.*NGINX_ORIGINAL_FAULT.*RESTORE_MIDWAY_FAULT.*RECEIPT_WRITE_FAULT') as caught:self.m.apply(self.tar,self.sha)
        self.assertIn(str(self.backup()),str(caught.exception));self.m.atomic=atomic;self.m.rollback(self.backup());self.assertOriginal()
    def test_prepared_receipt_after_process_interruption_can_restore(self):
        atomic=self.m.atomic;target=self.m.TARGETS['staging-replay.mjs']
        def interrupt(path,data):
            atomic(path,data)
            if path==target and data.startswith(b'candidate'):raise SystemExit('simulated process interruption')
        self.m.atomic=interrupt
        with self.assertRaises(SystemExit):self.m.apply(self.tar,self.sha)
        self.assertEqual(json.loads((self.backup()/'receipt.json').read_text())['status'],'PREPARED')
        self.m.atomic=atomic;self.m.rollback(self.backup());self.assertOriginal()
    def test_third_party_drift_rejected_before_any_restore(self):
        result=self.m.apply(self.tar,self.sha);target=self.m.TARGETS['staging-fixture-admin.py'];target.write_bytes(b'future-user-change')
        before={p:p.read_bytes() for p in self.original}
        with self.assertRaisesRegex(RuntimeError,'CURRENT_TOOLS_DRIFT'):self.m.rollback(result['backup'])
        for p,data in before.items():self.assertEqual(p.read_bytes(),data)
class ExistingFixtures(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='imap-v32-fixture-test-');self.root=Path(self.temp.name);self.m=load('v32_fixtures','staging-fixture-admin.py')
        self.artifact={'fixtures-manifest.json':b'{"generator":"original"}','full/index.html':b'full','early/status.json':b'{}'}
        for name,data in self.artifact.items():p=self.root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
    def tearDown(self):self.temp.cleanup()
    def test_exact_artifact_is_idempotent(self):self.m.verify_existing_fixture(self.root,self.artifact)
    def test_manifest_metadata_change_rejected(self):
        changed={**self.artifact,'fixtures-manifest.json':b'{"generator":"different"}'}
        with self.assertRaisesRegex(RuntimeError,'IMMUTABLE_FIXTURE_COLLISION'):self.m.verify_existing_fixture(self.root,changed)
        self.assertEqual((self.root/'fixtures-manifest.json').read_bytes(),self.artifact['fixtures-manifest.json'])
    def test_reduced_inventory_rejected(self):
        with self.assertRaisesRegex(RuntimeError,'IMMUTABLE_FIXTURE_INVENTORY'):self.m.verify_existing_fixture(self.root,{k:v for k,v in self.artifact.items() if k.startswith('full') or k=='fixtures-manifest.json'})
    def test_extra_file_directory_and_symlink_rejected(self):
        for kind in ['file','directory','symlink']:
            p=self.root/'extra'
            if kind=='file':p.write_bytes(b'extra')
            elif kind=='directory':p.mkdir()
            else:p.symlink_to('full')
            with self.assertRaisesRegex(RuntimeError,'IMMUTABLE_FIXTURE_'):self.m.verify_existing_fixture(self.root,self.artifact)
            if kind=='directory':p.rmdir()
            else:p.unlink()
if __name__=='__main__':unittest.main()
