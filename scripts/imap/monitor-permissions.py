#!/usr/bin/env python3
"""Native readback only; run AS monitor after approved install. No secrets opened."""
import grp
import json
import os
from pathlib import Path
import pwd
import stat
import sys


def validate(f):
    expected_groups = {'jcv-imap-monitor', 'jcv-imap-readers', 'imap-alert-callers'}
    checks = [f['user'] == 'jcv-imap-monitor', f['uid'] > 0, f['primaryGroup'] == 'jcv-imap-monitor',
              set(f['groups']) == expected_groups, f['producerReadable'] is False,
              f['producerWritable'] is False, f['programWritable'] is False,
              f['stateOwner'] == f['uid'], f['stateMode'] == 0o700, f['stateWritable'] is True]
    for key in ['reader', 'sender']:
        s = f[key]
        checks.extend([s['socket'] is True, s['symlink'] is False, s['mode'] == 0o660,
                       s['group'] == ('jcv-imap-readers' if key == 'reader' else 'imap-alert-callers'),
                       s['directoryMode'] == 0o750, s['owner'] != f['uid'], s['directoryOwner'] != f['uid'],
                       s['directoryWritable'] is False])
        if key == 'reader':
            checks.extend([s['owner'] == 0, s['directoryOwner'] == 0])
    if not all(checks):
        raise ValueError('MONITOR_PERMISSION_STOP')


def snapshot():
    uid = os.geteuid()
    def socket_info(path):
        s = os.lstat(path)
        parent = os.lstat(Path(path).parent)
        return {'socket': stat.S_ISSOCK(s.st_mode), 'symlink': stat.S_ISLNK(s.st_mode),
                'mode': stat.S_IMODE(s.st_mode), 'group': grp.getgrgid(s.st_gid).gr_name,
                'owner': s.st_uid, 'directoryOwner': parent.st_uid,
                'directoryMode': stat.S_IMODE(parent.st_mode),
                'directoryWritable': os.access(Path(path).parent, os.W_OK)}
    state = Path('/var/lib/jcv-imap-monitor')
    s = state.lstat()
    if not stat.S_ISDIR(s.st_mode) or state.is_symlink():
        raise ValueError('MONITOR_PERMISSION_STOP')
    return {'user': pwd.getpwuid(uid).pw_name, 'uid': uid,
            'primaryGroup': grp.getgrgid(os.getegid()).gr_name,
            'groups': [grp.getgrgid(g).gr_name for g in set(os.getgroups() + [os.getegid()])],
            'producerReadable': os.access('/var/lib/jcv-imap', os.R_OK),
            'producerWritable': os.access('/var/lib/jcv-imap', os.W_OK),
            'programWritable': os.access('/opt/jcv-imap-monitor/current', os.W_OK),
            'stateOwner': s.st_uid, 'stateMode': stat.S_IMODE(s.st_mode), 'stateWritable': os.access(state, os.W_OK),
            'reader': socket_info('/run/jcv-imap-reader/reader.sock'),
            'sender': socket_info('/run/jcv-imap-alert/sender.sock')}

if __name__ == '__main__':
    try:
        if len(sys.argv) != 1:
            raise ValueError()
        facts = snapshot()
        validate(facts)
        print(json.dumps({'status': 'PASS', 'facts': facts}))
    except Exception:
        print('{"status":"STOP","reason":"MONITOR_PERMISSION_STOP"}')
        sys.exit(2)
