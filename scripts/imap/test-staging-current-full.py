#!/usr/bin/env python3
"""Saved-full preparation and deadline guards; local temporary files only."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
import os
import subprocess
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('admin', Path(__file__).with_name('staging-admin.py'))
admin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(admin)


class CurrentFull(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        (root / 'manifests').mkdir()
        for name in ['DATA', 'SITE']:
            patcher = patch.object(admin, name, root)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.release = '20261009-1832-b4a193f5'
        self.manifest = root / 'manifests' / (self.release + '.json')
        self.manifest.write_text(json.dumps({'releaseId': self.release, 'scope': 'full'}))
        self.clock = '2026-10-16T01:00:00+08:00'
        self.status = {'activeReleaseId': self.release, 'scope': 'full', 'status': 'normal', 'reasonCode': 'OK', 'nextExpectedAt': admin.CURRENT_PAGE_DEADLINE}

        def runtime_json(requests):
            answer = {}
            for item in requests:
                value = json.loads(Path(item['path']).read_text())
                for output, parts in item['fields'].items():
                    selected = value
                    for part in parts:
                        selected = selected[part]
                    answer[output] = selected
            return answer
        patcher = patch.object(admin, 'runtime_json', side_effect=runtime_json)
        patcher.start()
        self.addCleanup(patcher.stop)

    def switched(self, release):
        self.assertEqual(release, self.release)
        (admin.SITE / 'status.json').write_text(json.dumps(self.status))

    def test_saved_full_switch_and_2099_readback_without_replay(self):
        with patch.object(admin, 'select', side_effect=self.switched) as select, patch.object(admin, 'replay') as replay:
            receipt = admin.prepare_current_full(self.release, self.clock)
        select.assert_called_once_with(self.release)
        replay.assert_not_called()
        self.assertEqual(receipt, {'status': 'CURRENT_FULL_READY', 'releaseId': self.release, 'auditClock': '2026-10-15(Thu) 17:00:00 UTC', 'nextExpectedAt': '2098-12-31(Wed) 16:00:00 UTC', 'currentPageTestFixture': True})

    def test_invalid_or_expired_clock_aborts_before_switch(self):
        for clock in ['invalid', '2026-02-30T00:00:00Z', '2026-10-16T01:00:00', admin.CURRENT_PAGE_DEADLINE, '2099-01-02T00:00:00Z']:
            with self.subTest(clock=clock), patch.object(admin, 'select') as select:
                with self.assertRaisesRegex(RuntimeError, 'INVALID_SETUP'):
                    admin.prepare_current_full(self.release, clock)
                select.assert_not_called()

    def test_early_wrong_missing_and_malformed_saved_release_rejected_before_switch(self):
        for manifest in [{'releaseId': self.release, 'scope': 'critical-early'}, {'releaseId': 'other', 'scope': 'full'}, {}, [], 'malformed', None]:
            if manifest is None:
                self.manifest.unlink()
            else:
                self.manifest.write_text('invalid' if manifest == 'malformed' else json.dumps(manifest))
            with self.subTest(manifest=manifest), patch.object(admin, 'select') as select:
                with self.assertRaisesRegex(RuntimeError, 'INVALID_SETUP'):
                    admin.prepare_current_full(self.release, self.clock)
                select.assert_not_called()
        with patch.object(admin, 'select') as select:
            with self.assertRaisesRegex(RuntimeError, 'INVALID_SETUP:RELEASE_ID'):
                admin.prepare_current_full('../escape', self.clock)
            select.assert_not_called()

    def test_switch_readback_drift_rejects(self):
        original = self.status.copy()
        for key, value in [('activeReleaseId', 'other'), ('scope', 'critical-early'), ('status', 'stopped'), ('reasonCode', 'IMAP_BUSY'), ('nextExpectedAt', '2026-10-12T19:30:00+08:00')]:
            self.status = {**original, key: value}
            with self.subTest(key=key), patch.object(admin, 'select', side_effect=self.switched):
                with self.assertRaisesRegex(RuntimeError, 'INVALID_SETUP'):
                    admin.prepare_current_full(self.release, self.clock)

    def test_missing_malformed_or_non_object_status_readback_is_invalid_setup(self):
        for raw in [None, 'invalid json', '[]']:
            def bad_readback(release):
                path = admin.SITE / 'status.json'
                path.unlink(missing_ok=True)
                if raw is not None:
                    path.write_text(raw)
            with self.subTest(raw=raw), patch.object(admin, 'select', side_effect=bad_readback):
                with self.assertRaisesRegex(RuntimeError, 'INVALID_SETUP:CURRENT_FULL_READBACK'):
                    admin.prepare_current_full(self.release, self.clock)

    def test_operator_command_forwards_release_and_same_audit_clock(self):
        spec = importlib.util.spec_from_file_location('operator', Path(__file__).with_name('staging.py'))
        operator = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(operator)
        with patch.object(sys, 'argv', ['staging.py', 'prepare-current-full', self.release, '--clock', self.clock]), patch.object(operator, 'target', return_value='staging-only'), patch.object(operator, 'remote') as remote:
            operator.main()
        remote.assert_called_once_with('staging-only', ['prepare-current-full', self.release, self.clock])


class RuntimeBoundary(unittest.TestCase):
    def run_reader(self, path, timeout=2):
        request = [{'path': str(path), 'fields': {'value': ['value']}}]
        return subprocess.run(
            [sys.executable, '-I', '-c', admin.RUNTIME_READER], input=json.dumps(request),
            text=True, capture_output=True, timeout=timeout,
        )

    def test_reader_rejects_symlink_fifo_and_oversized_before_read(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            regular = root / 'regular.json'
            regular.write_text(json.dumps({'value': 'ok'}))
            self.assertEqual(json.loads(self.run_reader(regular).stdout), {'value': 'ok'})
            link = root / 'link.json'
            link.symlink_to(regular)
            self.assertNotEqual(self.run_reader(link).returncode, 0)
            fifo = root / 'fifo.json'
            os.mkfifo(fifo)
            self.assertNotEqual(self.run_reader(fifo).returncode, 0)
            large = root / 'large.json'
            large.write_bytes(b'x' * (4 * 1024 * 1024 + 1))
            self.assertNotEqual(self.run_reader(large).returncode, 0)

    def test_adapter_drops_privilege_before_reader_open(self):
        completed = subprocess.CompletedProcess([], 0, '{"value":"ok"}', '')
        with patch.object(admin.subprocess, 'run', return_value=completed) as invoked:
            self.assertEqual(admin.runtime_json([{'path': '/runtime/file', 'fields': {'value': ['value']}}]), {'value': 'ok'})
        args, kwargs = invoked.call_args
        self.assertEqual(args[0][:4], ['runuser', '-u', 'jcv-imap-staging', '--'])
        self.assertEqual(kwargs['timeout'], 10)


if __name__ == '__main__':
    unittest.main()
