import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent

def load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

package = load('monitor-package')
permissions = load('monitor-permissions')

class MonitorPackage(unittest.TestCase):
    def test_calendar_directory_closure(self):
        files, _, _ = package.closure(ROOT)
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for name in files:
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(package.regular(ROOT, name))
            calendar = package.AREA + 'research/calendar/'
            synthetic = ROOT / package.AREA / 'test/fixtures/calendar/synthetic-2027.json'
            (root / calendar / '2027.json').write_bytes(synthetic.read_bytes())
            (root / calendar / '2027.proposal.json').write_text('{}')
            files, graph, packages = package.closure(root)
            self.assertIn(calendar + '2026.json', files)
            self.assertIn(calendar + '2027.json', files)
            self.assertNotIn(calendar + '2027.proposal.json', files)
            self.assertIn(package.AREA + 'schema/calendar-set-v1.schema.json', files)
            self.assertIn(calendar + '2027.json', graph[package.AREA + 'pipeline/calendar.mjs'])
            self.assertEqual(packages, {'ajv'})
            # The existing symlink rejection must also cover directory members.
            (root / calendar / '2027.json').unlink()
            (root / calendar / '2027.json').symlink_to(synthetic)
            with self.assertRaises(ValueError): package.closure(root)

    def test_closed_package_and_negative_controls(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / 'program'
            sha = package.build(ROOT, root)
            manifest = package.verify(root, sha)
            self.assertEqual(set(manifest['npm']), {'ajv', 'fast-deep-equal', 'fast-uri', 'json-schema-traverse', 'require-from-string'})
            self.assertNotIn('scripts/imap/run-production.sh', {e['path'] for e in manifest['files']})
            for entry in ['scripts/imap/monitor-health.mjs', 'scripts/imap/run-monitor-heartbeat.mjs',
                          package.AREA + 'lib/is-main-module.mjs',
                          package.AREA + 'pipeline/stop-detail.mjs', package.AREA + 'pipeline/stop-checks.mjs',
                          'scripts/imap/units/jcv-imap-monitor-heartbeat.service', 'scripts/imap/units/jcv-imap-monitor-heartbeat.timer']:
                self.assertIn(entry, {e['path'] for e in manifest['files']})
            current = Path(temp) / 'current'
            current.symlink_to(root, target_is_directory=True)
            for entry, error in [('scripts/imap/run-monitor-isolated.mjs', 'MONITOR_FAILED'),
                                 ('scripts/imap/run-monitor-heartbeat.mjs', 'MONITOR_HEARTBEAT_FAILED')]:
                result = subprocess.run([shutil.which('node'), str(current / entry), '--invalid'],
                                        cwd=temp, capture_output=True, text=True, timeout=15)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(result.stdout, '')
                self.assertEqual(result.stderr.strip(), error)
            for mode in [0o644, 0o666]:
                (root / 'manifest.json').chmod(mode)
                with self.assertRaises(ValueError): package.verify(root, sha)
            (root / 'manifest.json').chmod(0o444)
            target = root / package.ENTRIES[0]
            original = target.read_bytes()
            target.chmod(0o644); target.write_bytes(original + b'\n')
            with self.assertRaises(ValueError): package.verify(root, sha)
            target.write_bytes(original); target.chmod(0o444)
            for relative in ['node_modules/ajv/dist/2020.js', package.DATA[0], package.DATA[1], package.DATA[2],
                             package.AREA + 'lib/is-main-module.mjs',
                             package.AREA + 'pipeline/stop-detail.mjs', package.AREA + 'pipeline/stop-checks.mjs']:
                path = root / relative; path.parent.chmod(0o755); saved = path.read_bytes(); path.unlink()
                with self.assertRaises(ValueError): package.verify(root, sha)
                path.write_bytes(saved); path.chmod(0o444); path.parent.chmod(0o555)
            root.chmod(0o755); (root / 'extra.env').write_text('fixture')
            with self.assertRaises(ValueError): package.verify(root, sha)
            (root / 'extra.env').unlink(); root.chmod(0o555)
            target.parent.chmod(0o755); target.unlink(); target.symlink_to('/etc/hostname')
            with self.assertRaises(ValueError): package.verify(root, sha)
            target.unlink(); target.write_bytes(original); target.chmod(0o444); target.parent.chmod(0o555)
            with self.assertRaises(ValueError): package.verify(root, '0' * 64)
            package.verify(root, sha)
            # tempfile must reclaim readonly package directories as owner.
            for path in root.rglob('*'):
                if path.is_dir(): path.chmod(0o755)
            root.chmod(0o755)

    def test_legacy_freeze_includes_main_module_helper(self):
        with tempfile.TemporaryDirectory() as temp:
            home = Path(temp)
            candidate = home / 'candidate'
            payload = candidate / 'payload'
            payload.mkdir(parents=True)
            (payload / 'bundle-manifest.json').write_text(json.dumps({'files': []}))
            archive = candidate / 'code.tar'
            archive.write_bytes(b'offline candidate fixture')
            result = subprocess.run(['python3', '-B', str(HERE / 'freeze-monitor-program.py'),
                                     '--candidate', str(candidate), '--sha256', hashlib.sha256(archive.read_bytes()).hexdigest()],
                                    env=dict(os.environ, HOME=str(home)), capture_output=True, text=True, check=True, timeout=15)
            program = Path(json.loads(result.stdout)['program'])
            helper = package.AREA + 'lib/is-main-module.mjs'
            self.assertEqual((program / helper).read_bytes(), package.regular(ROOT, helper))
            manifest = json.loads((program / 'monitor-manifest.json').read_bytes())
            self.assertIn(helper, {entry['path'] for entry in manifest['files']})
            for path in program.rglob('*'):
                if path.is_dir(): path.chmod(0o755)
            program.chmod(0o755)

    def test_privilege_contract_positive_and_each_negative(self):
        def sock(group):
            return dict(socket=True, symlink=False, mode=0o660, group=group, owner=0,
                        directoryOwner=0, directoryMode=0o750, directoryWritable=False)
        facts = dict(user='jcv-imap-monitor', uid=1234, primaryGroup='jcv-imap-monitor',
                     groups=['jcv-imap-monitor', 'jcv-imap-readers', 'imap-alert-callers'],
                     producerReadable=False, producerWritable=False, programWritable=False,
                     stateOwner=1234, stateMode=0o700, stateWritable=True,
                     reader=sock('jcv-imap-readers'), sender=sock('imap-alert-callers'))
        permissions.validate(facts)
        cases = [('user', 'root'), ('uid', 0), ('groups', facts['groups'] + ['sudo']),
                 ('producerReadable', True), ('producerWritable', True), ('programWritable', True),
                 ('stateOwner', 0), ('stateMode', 0o750), ('stateWritable', False)]
        for key, value in cases:
            bad = copy.deepcopy(facts); bad[key] = value
            with self.assertRaises(ValueError, msg=key): permissions.validate(bad)
        for role in ['reader', 'sender']:
            for key, value in [('socket', False), ('symlink', True), ('mode', 0o666), ('group', 'sudo'),
                               ('directoryMode', 0o777), ('owner', 1234), ('directoryOwner', 1234), ('directoryWritable', True)]:
                bad = copy.deepcopy(facts); bad[role][key] = value
                with self.assertRaises(ValueError, msg=role + key): permissions.validate(bad)

        for key in ['owner', 'directoryOwner']:
            bad = copy.deepcopy(facts); bad['reader'][key] = 5678
            with self.assertRaises(ValueError, msg='foreign reader ' + key): permissions.validate(bad)

    def test_units_only_new_program_and_state_and_no_producer_acl(self):
        unit = (HERE / 'units/jcv-imap-monitor.service').read_text()
        self.assertIn('InaccessiblePaths=-/var/lib/jcv-imap', unit)
        self.assertIn('InaccessiblePaths=-/srv/jcv-imap/site', unit)
        self.assertIn('ReadWritePaths=/var/lib/jcv-imap-monitor', unit)
        self.assertIn('/opt/jcv-imap-monitor/current/scripts/imap/run-monitor-isolated.mjs', unit)
        self.assertNotIn('--enable-live-socket', unit)
        self.assertNotIn('/opt/jcv-imap/current', unit)
        contract = json.loads((HERE / 'monitor-deploy/contract.json').read_text())
        self.assertEqual(contract['reader']['producerAclChanges'], [])
        self.assertEqual(contract['reader']['physicalSiteRoot'], '/srv/jcv-imap/site')
        self.assertEqual(contract['defaults'], dict(sender='disabled', timerEnabled=False))
        heartbeat = (HERE / 'units/jcv-imap-monitor-heartbeat.service').read_text()
        self.assertNotIn('Requires=', heartbeat)
        self.assertNotIn('--enable-live-socket', heartbeat)
        self.assertIn('ReadOnlyPaths=-/var/lib/jcv-imap-monitor\n', heartbeat)
        self.assertIn('ReadWritePaths=/var/lib/jcv-imap-monitor-heartbeat\n', heartbeat)

if __name__ == '__main__': unittest.main()
