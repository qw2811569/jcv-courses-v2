#!/usr/bin/env python3
"""Native identity gate; only local supplied metadata, no cloud or SSH calls."""
import importlib.util,unittest
from pathlib import Path
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('staging',Path(__file__).with_name('staging.py'));staging=importlib.util.module_from_spec(spec);spec.loader.exec_module(staging)
class NativeIdentity(unittest.TestCase):
    def setUp(self):self.data={'instance/name':'jcv-staging','instance/id':'3948745368206475401','project/project-id':'jcv-code-dev-20261005','instance/zone':'projects/646825037125/zones/asia-east1-b','instance/network-interfaces/0/access-configs/0/external-ip':'35.206.209.228','sudoNonInteractiveExit':0}
    def test_exact_metadata_and_operator_sudo_pass(self):self.assertEqual(staging.validate_native_identity(self.data),'35.206.209.228')
    def test_each_missing_or_wrong_field_rejects(self):
        for key in self.data:
            for value in [None,'jcv-dev',1]:
                with self.subTest(key=key,value=value):
                    wrong={**self.data,key:value}
                    with self.assertRaisesRegex(RuntimeError,'STAGING_NATIVE_METADATA_MISMATCH'):staging.validate_native_identity(wrong)
    def test_matching_zone_suffix_with_different_project_number_rejects(self):
        with self.assertRaises(RuntimeError):staging.validate_native_identity({**self.data,'instance/zone':'projects/OTHER/zones/asia-east1-b'})

class SSHPaths(unittest.TestCase):
    def test_p4_defaults_are_used_without_environment_overrides(self):
        key = '/home/chenkuichen/.config/jcv-courses/staging-ssh/vm-ed25519'
        hosts = '/home/chenkuichen/.config/jcv-courses/staging-ssh/known_hosts'
        self.assertEqual(staging.DEFAULT_KEY, key)
        self.assertEqual(staging.DEFAULT_HOSTS, hosts)
        with patch.dict('os.environ', {}, clear=True):
            args = staging.ssh_args('192.0.2.1')
        self.assertEqual(args[args.index('-i') + 1], key)
        self.assertIn('UserKnownHostsFile=' + hosts, args)

    def test_environment_overrides_are_used(self):
        overrides = {
            'IMAP_STAGING_SSH_KEY': '/test-only/operator-key',
            'IMAP_STAGING_KNOWN_HOSTS': '/test-only/known_hosts',
        }
        with patch.dict('os.environ', overrides, clear=True):
            args = staging.ssh_args('192.0.2.1')
        self.assertEqual(args[args.index('-i') + 1], overrides['IMAP_STAGING_SSH_KEY'])
        self.assertIn('UserKnownHostsFile=' + overrides['IMAP_STAGING_KNOWN_HOSTS'], args)

if __name__=='__main__':unittest.main()
