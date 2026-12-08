#!/usr/bin/python3
"""Execute the generated bootstrap against stubs: failed verification cannot execute install."""
import importlib.util
import json
import os
import pathlib
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('p4_prepare', pathlib.Path(__file__).with_name('p4-prepare.py'))
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)
WAKE = """import sys
GCLOUD = ['gcloud', '--account='+ACCOUNT, '--project='+PROJECT, '--format=json']
def main():
    jobs=demand()
    if own:
        pass
"""
VM = {'id': '955611109486997079', 'name': 'jcv-ci-1', 'metadata': {'items': [
    {'key': 'startup-script', 'value': '#!/bin/bash\necho P1_FOUNDATION_READY\nexit 0\n'}]}}


class BootstrapTests(unittest.TestCase):
    def execute(self, curl_mode):
        with tempfile.TemporaryDirectory(prefix='p4-bootstrap-') as directory:
            root = pathlib.Path(directory)
            output = root / 'candidate'
            prepare.build(VM, WAKE, output)
            base = root / 'install'
            base.mkdir()
            marker = root / 'INSTALL_EXECUTED'
            (base / 'p4-install.sh').write_text('touch ' + str(marker) + '\n')
            stubs = root / 'bin'
            stubs.mkdir()
            for name, text in {'systemctl': 'exit 1', 'python3': 'exit 0',
                               'curl': ('exit 22' if curl_mode == 'curl-fail' else 'printf "{}"' if curl_mode == 'bad-sha' else 'cat ' + str(output / 'p4-ci-bundle.json'))}.items():
                path = stubs / name
                path.write_text('#!/bin/bash\n' + text + '\n')
                path.chmod(0o755)
            script = (output / 'startup-with-p4.sh').read_text().replace('/opt/jcv-p4-ci', str(base))
            result = subprocess.run(['/bin/bash', '-c', script], capture_output=True, text=True,
                                    env={**os.environ, 'PATH': str(stubs) + ':' + os.environ['PATH']})
            self.assertIn('P1_FOUNDATION_READY', result.stdout)
            self.assertEqual(result.returncode, 0, 'P4 failure must not fail P1 bootstrap')
            return result.stdout, marker.exists()

    def test_wrong_digest_cannot_execute_stale_installer(self):
        output, executed = self.execute('bad-sha')
        self.assertFalse(executed)
        self.assertIn('JCV_P4_EXTENSION_FAILED', output)
        self.assertNotIn('JCV_P4_EXTENSION_READY', output)

    def test_curl_failure_cannot_execute_stale_installer(self):
        output, executed = self.execute('curl-fail')
        self.assertFalse(executed)
        self.assertIn('JCV_P4_EXTENSION_FAILED', output)

    def test_valid_digest_reaches_installer(self):
        output, executed = self.execute('valid')
        self.assertTrue(executed)
        self.assertIn('JCV_P4_EXTENSION_READY', output)

    def test_upgrade_pins_prior_startup_and_wake(self):
        with tempfile.TemporaryDirectory(prefix='p4-upgrade-') as directory:
            root = pathlib.Path(directory)
            old, new = root / 'old', root / 'new'
            prepare.build(VM, WAKE, old)
            current = {**VM, 'metadata': {'items': [{'key': 'startup-script', 'value': (old / 'startup-with-p4.sh').read_text()}]}}
            prepare.build(current, (old / 'wake-with-p4.py').read_text(), new, old)
            self.assertEqual((new / 'p1-startup.sh').read_text(), VM['metadata']['items'][0]['value'])
            self.assertEqual((new / 'wake-base.py').read_text(), WAKE)
            with self.assertRaises(ValueError):
                prepare.build(current, WAKE, new, old)
            self.assertIn('startupAfterSha256', json.loads((new / 'candidate.json').read_text()))


if __name__ == '__main__':
    unittest.main()
