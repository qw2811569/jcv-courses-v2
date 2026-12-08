#!/usr/bin/python3
"""Admission tests: reject wrong labels, preserve P1 priority, never leak tokens."""
import importlib.util
import pathlib
import types
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('p4_wake', pathlib.Path(__file__).with_name('p4-wake.py'))
p4 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p4)


class AdmissionTests(unittest.TestCase):
    def test_exact_repo_labels(self):
        for labels, expected in [(['self-hosted', 'jcv-ci-1', 'p4'], True),
                                 (['self-hosted', 'jcv-ci-1', 'p4', 'Linux', 'X64'], True),
                                 (['self-hosted', 'jcv-dev'], False),
                                 (['self-hosted', 'jcv-ci-1', 'p4', 'jcv-dev'], False),
                                 (['self-hosted', 'jcv-ci-1'], False),
                                 (['ubuntu-latest'], False)]:
            self.assertEqual(p4.matches({'status': 'queued', 'labels': labels}), expected)
        self.assertFalse(p4.matches({'status': 'in_progress', 'labels': ['self-hosted', 'jcv-ci-1', 'p4']}))

    def test_pagination_and_in_progress_workflow_queued_child(self):
        calls = []
        def run(args):
            endpoint = args[-1]
            calls.append(endpoint)
            if '/jobs?' in endpoint:
                return {'jobs': [{'id': 7, 'status': 'queued', 'labels': ['self-hosted', 'jcv-ci-1', 'p4']}]}
            return {'workflow_runs': [] if 'status=queued' in endpoint else [{'id': 6, 'head_sha': 'abc', 'event': 'pull_request'}]}
        found = p4.demand(run)
        self.assertEqual(found[0]['repo'], p4.REPO)
        self.assertEqual(found[0]['jobId'], 7)
        self.assertTrue(all('repos/qw2811569/jcv-courses/' in x for x in calls))

    def test_no_token_mint_during_p1_queued_active_or_registered(self):
        for pending, present, active in [([{'jobId': 1}], False, False), ([], True, False), ([], False, True)]:
            wake = types.SimpleNamespace(run=lambda _: self.fail('must not mint or mutate'), log=lambda _: None)
            with patch.object(p4, 'serial', return_value={'active': False}):
                self.assertFalse(p4.admit(wake, [{'jobId': 2}], pending, present, active, 1))

    def test_p4_worker_is_never_preempted_by_p1(self):
        wake = types.SimpleNamespace(run=lambda _: self.fail('must not mutate'), log=lambda _: None)
        with patch.object(p4, 'serial', return_value={'active': True}):
            self.assertTrue(p4.admit(wake, [], [{'jobId': 1}], False, False, 1))

    def test_registration_uses_only_p4_endpoint_and_token_not_receipt(self):
        calls, logs, serials = [], [], []
        probe = 'IN_MEMORY_FIXTURE_ONLY'
        def run(args):
            calls.append(args)
            if args[-1].endswith('registration-token'):
                return {'token': probe}
            return {'runners': []}
        wake = types.SimpleNamespace(run=run, log=logs.append, serial=serials.append)
        with patch.object(p4, 'serial', side_effect=[{'active': False}, {'active': True}] ) as guest:
            self.assertTrue(p4.admit(wake, [{'jobId': 2}], [], False, False, 1))
            self.assertEqual(guest.call_args.args[-1], probe)
        self.assertEqual(serials, ['witness-warm'])
        self.assertTrue(all('repos/qw2811569/jcv-courses/' in row[-1] for row in calls))
        self.assertNotIn(probe, str(logs))


class P4FailureIsolationTests(unittest.TestCase):
    def test_serial_timeout_with_no_p4_worker_keeps_p1_admission_available(self):
        def run(args):
            return {'runners': []} if '/runners?' in args[-1] else {'workflow_runs': []}
        wake = types.SimpleNamespace(run=run, log=lambda _: None)
        with tempfile.TemporaryDirectory() as root, patch.object(p4, 'BASE', pathlib.Path(root)), patch.object(p4, 'serial', side_effect=RuntimeError('P4 serial timeout')):
            self.assertFalse(p4.guarded_admit(wake, [{'jobId': 2}], [{'jobId': 1}], False, False, 1))
            self.assertTrue((pathlib.Path(root) / 'p4-hold.json').exists())
            self.assertFalse((pathlib.Path(root) / 'wake-stop.json').exists())

    def test_unknown_guest_and_busy_p4_must_wait_without_global_hold(self):
        wake = types.SimpleNamespace(run=lambda _: {'runners': [{'name': p4.NAME, 'status': 'online', 'busy': True}]}, log=lambda _: None)
        with tempfile.TemporaryDirectory() as root, patch.object(p4, 'BASE', pathlib.Path(root)), patch.object(p4, 'serial', side_effect=RuntimeError('STOP P4 fingerprint differs')):
            self.assertTrue(p4.guarded_admit(wake, [], [{'jobId': 1}], False, False, 1))
            self.assertFalse((pathlib.Path(root) / 'wake-stop.json').exists())

    def test_repository_api_failure_is_p4_only_and_guest_can_prove_p1_safe(self):
        wake = types.SimpleNamespace(run=lambda _: (_ for _ in ()).throw(RuntimeError('repository access denied')), log=lambda _: None)
        with tempfile.TemporaryDirectory() as root, patch.object(p4, 'BASE', pathlib.Path(root)), patch.object(p4, 'serial', return_value={'active': False}):
            self.assertEqual(p4.guarded_demand(wake), [])
            self.assertFalse(p4.guarded_admit(wake, [], [{'jobId': 1}], False, False, 1))
            self.assertFalse((pathlib.Path(root) / 'wake-stop.json').exists())


class GuestAdmissionTests(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location('p4_guest_test', pathlib.Path(__file__).with_name('p4-guest.py'))
        self.guest = importlib.util.module_from_spec(spec)
        with patch('pwd.getpwnam', return_value=types.SimpleNamespace(pw_uid=1234, pw_gid=1234)):
            spec.loader.exec_module(self.guest)

    def test_active_worker_cannot_be_replaced(self):
        with patch.object(self.guest, 'active', return_value=True), patch.object(self.guest, 'clean') as clean:
            with self.assertRaisesRegex(RuntimeError, 'already active'):
                self.guest.register('FIXTUREONLYNOTREAL')
            clean.assert_not_called()

    def test_invalid_registration_never_reaches_config(self):
        with patch.object(self.guest, 'active', return_value=False), patch.object(self.guest, 'clean') as clean:
            for token in [None, '', 'too-short', 'line\\nINJECTION', 'a' * 256]:
                with self.assertRaisesRegex(RuntimeError, 'invalid registration'):
                    self.guest.register(token)
            clean.assert_not_called()

    def test_low_water_rejects_before_token_config(self):
        with patch.object(self.guest, 'active', return_value=False), patch.object(self.guest, 'clean'), patch.object(self.guest, 'snapshot', return_value={'freeBytes': 20 * 1024**3}), patch.object(self.guest, 'call') as call:
            with self.assertRaisesRegex(RuntimeError, 'low-water'):
                self.guest.register('FIXTUREONLYNOTREAL')
            call.assert_not_called()


if __name__ == '__main__':
    unittest.main()
