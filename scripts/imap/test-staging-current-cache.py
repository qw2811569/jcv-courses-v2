#!/usr/bin/env python3
"""Cache-route transaction guards and recovery without touching nginx/systemd."""
import hashlib
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('cache', Path(__file__).with_name('staging-current-cache.py'))
cache = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cache)


class CacheTransaction(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        base = Path(self.temp.name)
        (base / 'backups').mkdir()
        target = base / 'location.conf'
        current = Path(__file__).with_name('staging-nginx-location.conf').read_bytes()
        # Remove only the two new current headers; preserve the status header.
        self.original = current.replace(b'        index index.html;\n        add_header Cache-Control "no-store" always;', b'        index index.html;', 1).replace(b'        alias /srv/jcv-imap-staging/site/current/$1;\n        add_header Cache-Control "no-store" always;', b'        alias /srv/jcv-imap-staging/site/current/$1;', 1)
        target.write_bytes(self.original)
        self.target = target
        for name, value in [('BASE', base), ('TARGET', target)]:
            patcher = patch.object(cache, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.witness = {'p2': 'unchanged', 'timer': 'disabled', 'program': 'unchanged'}

    def test_exact_patch_and_drift_rejection(self):
        self.assertEqual(hashlib.sha256(self.original).hexdigest(), cache.BEFORE)
        self.assertEqual(hashlib.sha256(cache.patch(self.original)).hexdigest(), cache.AFTER)
        with self.assertRaisesRegex(RuntimeError, 'SNIPPET_PREIMAGE'):
            cache.patch(self.original + b'\n')

    def test_apply_rollback_reapply(self):
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx'):
            first = cache.apply()
            self.assertEqual(first['status'], 'INSTALLED_CURRENT_CACHE')
            self.assertEqual(cache.rollback(first['backup'])['status'], 'ROLLED_BACK_CURRENT_CACHE')
            self.assertEqual(self.target.read_bytes(), self.original)
            self.assertEqual(cache.apply()['status'], 'INSTALLED_CURRENT_CACHE')

    def test_reload_failure_restores_original(self):
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx', side_effect=[RuntimeError('nginx-test'), None]):
            with self.assertRaisesRegex(RuntimeError, 'nginx-test'):
                cache.apply()
            self.assertEqual(self.target.read_bytes(), self.original)

    def test_neighbor_drift_restores_original(self):
        with patch.object(cache, 'witness', side_effect=[self.witness, {'changed': True}, self.witness]), patch.object(cache, 'reload_nginx'):
            with self.assertRaisesRegex(RuntimeError, 'NEIGHBOR_OR_POINTER_CHANGED'):
                cache.apply()
            self.assertEqual(self.target.read_bytes(), self.original)

    def test_drift_before_apply_has_no_backup_or_reload(self):
        self.target.write_bytes(self.original + b'\n')
        with patch.object(cache, 'reload_nginx') as reload:
            with self.assertRaisesRegex(RuntimeError, 'SNIPPET_PREIMAGE'):
                cache.apply()
            reload.assert_not_called()
            self.assertEqual(list((cache.BASE / 'backups').iterdir()), [])

    def test_rollback_rejects_external_target_drift(self):
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx') as reload:
            first = cache.apply()
            self.target.write_bytes(b'other operator changed this')
            reload.reset_mock()
            with self.assertRaisesRegex(RuntimeError, 'ROLLBACK_BYTES_DRIFT'):
                cache.rollback(first['backup'])
            reload.assert_not_called()
            self.assertEqual(self.target.read_bytes(), b'other operator changed this')


    def test_rollback_reload_failure_restores_entry(self):
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx'):
            first = cache.apply()
        entry = self.target.read_bytes()
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx', side_effect=[RuntimeError('rollback-reload'), None]):
            with self.assertRaisesRegex(RuntimeError, 'CACHE_ROLLBACK_FAILED_RESTORED:'):
                cache.rollback(first['backup'])
        self.assertEqual(self.target.read_bytes(), entry)

    def test_rollback_neighbor_drift_restores_entry(self):
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx'):
            first = cache.apply()
        entry = self.target.read_bytes()
        with patch.object(cache, 'witness', side_effect=[self.witness, {'changed': True}, self.witness]), patch.object(cache, 'reload_nginx'):
            with self.assertRaisesRegex(RuntimeError, 'CACHE_ROLLBACK_FAILED_RESTORED:'):
                cache.rollback(first['backup'])
        self.assertEqual(self.target.read_bytes(), entry)

    def test_rollback_recovery_failure_reports_backup(self):
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx'):
            first = cache.apply()
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx', side_effect=[RuntimeError('first'), RuntimeError('second')]):
            with self.assertRaisesRegex(RuntimeError, 'CACHE_ROLLBACK_RECOVERY_REQUIRED:' + first['backup']):
                cache.rollback(first['backup'])
        import json
        receipt = json.loads((Path(first['backup']) / 'receipt.json').read_text())
        self.assertEqual(receipt['status'], 'ROLLBACK_RECOVERY_REQUIRED')
        self.assertEqual(receipt['rollbackError'], 'first')
        self.assertEqual(receipt['recoveryError'], 'second')

    def test_rollback_receipt_failure_restores_entry(self):
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx'):
            first = cache.apply()
        entry = self.target.read_bytes()
        original_save = cache.save
        calls = 0
        def fail_final(folder, receipt):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise RuntimeError('final-receipt-write')
            original_save(folder, receipt)
        with patch.object(cache, 'witness', return_value=self.witness), patch.object(cache, 'reload_nginx'), patch.object(cache, 'save', side_effect=fail_final):
            with self.assertRaisesRegex(RuntimeError, 'CACHE_ROLLBACK_FAILED_RESTORED:'):
                cache.rollback(first['backup'])
        self.assertEqual(self.target.read_bytes(), entry)


if __name__ == '__main__':
    unittest.main()
