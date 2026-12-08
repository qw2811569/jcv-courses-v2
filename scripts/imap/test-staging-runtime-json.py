#!/usr/bin/env python3
"""True staging-admin command paths read runtime JSON after dropping privilege."""
import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('admin_runtime', Path(__file__).with_name('staging-admin.py'))
admin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(admin)


class RuntimeCommands(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        root.chmod(0o755)
        self.program, self.data, self.site = root / 'program', root / 'data', root / 'site'
        for path in (self.program, self.data, self.site):
            path.mkdir()
            path.chmod(0o755)
        (self.program / 'admin.lock').touch()
        (self.program / 'current').symlink_to('releases/' + 'a' * 64)
        for name, value in [('PROGRAM', self.program), ('DATA', self.data), ('SITE', self.site)]:
            started = patch.object(admin, name, value)
            started.start()
            self.addCleanup(started.stop)

        # Exercise the real runtime_json subprocess, substituting a standard
        # unprivileged local account for the production-only service account.
        real_run = subprocess.run
        def local_run(args, *positional, **kwargs):
            if args[:4] == ['runuser', '-u', 'jcv-imap-staging', '--']:
                args = (['runuser', '-u', 'nobody', '--'] if os.geteuid() == 0 else []) + args[4:]
            return real_run(args, *positional, **kwargs)
        started = patch.object(admin.subprocess, 'run', side_effect=local_run)
        started.start()
        self.addCleanup(started.stop)

    def write(self, path, value):
        path.write_text(json.dumps(value))
        path.chmod(0o644)

    def dispatch(self, *args):
        output = io.StringIO()
        with patch.object(admin, 'identity'), patch.object(sys, 'argv', ['staging-admin.py', *args]), contextlib.redirect_stdout(output):
            admin.main()
        return json.loads(output.getvalue())

    def test_normal_status_rollback_and_replay_keep_api(self):
        status = {'activeReleaseId': 'new', 'previousReleaseId': '20261009-1832-b4a193f5', 'scope': 'full'}
        replay = {'status': 'PUBLISHED', 'releaseId': '20261009-1832-b4a193f5', 'extra': {'kept': True}}
        self.write(self.site / 'status.json', status)
        self.write(self.data / 'replay-result.json', replay)
        self.assertEqual(self.dispatch('status'), {'status': status, 'program': 'releases/' + 'a' * 64})
        with patch.object(admin, 'select', return_value={'status': 'SWITCHED'}) as selected:
            self.assertEqual(self.dispatch('rollback'), {'status': 'SWITCHED'})
        selected.assert_called_once_with(status['previousReleaseId'])
        with patch.object(admin, 'run'), patch.object(admin, 'permissions'):
            self.assertEqual(self.dispatch('replay', 'full'), replay)

    def assert_unsafe_rejected(self, command, target, make):
        if target.is_dir():
            target.rmdir()
        else:
            target.unlink(missing_ok=True)
        make(target)
        with patch.object(admin, 'run'), patch.object(admin, 'permissions'), patch.object(admin, 'select') as selected:
            with self.assertRaisesRegex(RuntimeError, r'^RUNTIME_(?:STATUS|REPLAY_RESULT)_UNAVAILABLE$'):
                self.dispatch(*command)
        selected.assert_not_called()

    def test_true_commands_reject_symlink_fifo_and_oversize(self):
        regular = Path(self.temp.name) / 'regular.json'
        self.write(regular, {'previousReleaseId': '20261009-1832-b4a193f5'})
        cases = [
            ('symlink', lambda path: path.symlink_to(regular)),
            ('fifo', lambda path: os.mkfifo(path)),
            ('oversize', lambda path: path.write_bytes(b'x' * (4 * 1024 * 1024 + 1))),
            ('directory', lambda path: path.mkdir()),
            ('malformed-json', lambda path: path.write_text('{')),
        ]
        for command, target in [(('status',), self.site / 'status.json'), (('rollback',), self.site / 'status.json'), (('replay', 'full'), self.data / 'replay-result.json')]:
            for label, make in cases:
                with self.subTest(command=command[0], case=label):
                    self.assert_unsafe_rejected(command, target, make)

    def test_size_limit_accepts_exact_boundary(self):
        path = self.site / 'status.json'
        raw = json.dumps({'previousReleaseId': 'saved'})
        path.write_text(raw + ' ' * (4 * 1024 * 1024 - len(raw)))
        self.assertEqual(self.dispatch('status')['status'], {'previousReleaseId': 'saved'})

    def test_real_child_timeout_has_only_safe_public_reason(self):
        # Keep the adapter's actual ten-second timeout; only the child payload
        # changes. This exercises TimeoutExpired rather than mocking an error.
        started = time.monotonic()
        with patch.object(admin, 'RUNTIME_READER', 'import time; time.sleep(30)'):
            with self.assertRaisesRegex(RuntimeError, '^RUNTIME_STATUS_UNAVAILABLE$') as caught:
                self.dispatch('status')
        self.assertIsInstance(caught.exception.__cause__, subprocess.TimeoutExpired)
        self.assertGreaterEqual(time.monotonic() - started, 9)
        self.assertLess(time.monotonic() - started, 20)

    @unittest.skipUnless(os.geteuid() == 0, 'root-only synthetic canary requires privilege drop')
    def test_true_commands_cannot_read_root_only_synthetic_canary(self):
        canary = Path(self.temp.name) / 'root-only-canary.json'
        canary.write_text(json.dumps({'previousReleaseId': '20261009-1832-b4a193f5', 'canary': 'synthetic'}))
        canary.chmod(0o600)
        for command, target in [(('status',), self.site / 'status.json'), (('rollback',), self.site / 'status.json'), (('replay', 'full'), self.data / 'replay-result.json')]:
            with self.subTest(command=command[0]):
                def root_only_file(path):
                    path.write_bytes(canary.read_bytes())
                    path.chmod(0o600)
                self.assert_unsafe_rejected(command, target, root_only_file)


if __name__ == '__main__':
    unittest.main()
