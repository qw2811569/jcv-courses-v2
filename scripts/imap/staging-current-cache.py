#!/usr/bin/python3 -I
"""Reversible staging-only current-route Cache-Control correction."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import urllib.request
import uuid

BASE = Path('/opt/jcv-imap-staging')
TARGET = Path('/etc/nginx/snippets/industry-map-staging-location.conf')
BEFORE = 'cab285ab5aa1b38db2d5fc729c3f52154c8fbcd87c9634704cbe3ddc1e7f2f85'
AFTER = '125192c9238d662b15f447ea3d763148ce69b16aeb6ca6c1cb9bac5848bf939a'


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def identity():
    require(os.geteuid() == 0 and socket.gethostname().split('.')[0] == 'jcv-staging', 'STAGING_ONLY')
    expected = {'instance/name': 'jcv-staging', 'instance/id': '3948745368206475401', 'project/project-id': 'jcv-code-dev-20261005', 'instance/zone': 'projects/646825037125/zones/asia-east1-b', 'instance/network-interfaces/0/access-configs/0/external-ip': '35.206.209.228'}
    for key, value in expected.items():
        req = urllib.request.Request('http://metadata.google.internal/computeMetadata/v1/' + key, headers={'Metadata-Flavor': 'Google'})
        require(urllib.request.urlopen(req, timeout=5).read().decode() == value, 'METADATA_MISMATCH')


def atomic(path, raw):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        os.fchmod(stream.fileno(), 0o644)
        stream.write(raw)
        stream.flush()
        os.fsync(stream.fileno())
        temp = Path(stream.name)
    temp.replace(path)


def witness():
    output = subprocess.check_output(['systemctl', 'show', 'jcv-agent-bridge-test.service', '--property=MainPID,NRestarts,FragmentPath,ActiveState'], text=True)
    p2 = dict(row.split('=', 1) for row in output.splitlines())
    p2['unitSha256'] = digest(Path(p2.pop('FragmentPath')).read_bytes())
    timer = {key: subprocess.run(['systemctl', key, 'jcv-imap-staging.timer'], capture_output=True, text=True).stdout.strip() for key in ['is-enabled', 'is-active']}
    health = urllib.request.urlopen('http://127.0.0.1:9528/api/health', timeout=5).status
    require(p2['ActiveState'] == 'active' and health == 200 and timer == {'is-enabled': 'disabled', 'is-active': 'inactive'}, 'NEIGHBOR_BASELINE')
    return {'p2': p2, 'health': health, 'timer': timer, 'program': os.readlink(BASE / 'current'), 'statusSha256': digest(Path('/srv/jcv-imap-staging/site/status.json').read_bytes())}


def reload_nginx():
    subprocess.run(['nginx', '-t'], check=True)
    subprocess.run(['systemctl', 'reload', 'nginx'], check=True)


def save(folder, receipt):
    atomic(folder / 'receipt.json', (json.dumps(receipt, indent=2) + '\n').encode())


def patch(raw):
    require(digest(raw) == BEFORE, 'SNIPPET_PREIMAGE')
    text = raw.decode()
    for anchor in ['        alias /srv/jcv-imap-staging/site/current/;\n        index index.html;', '        alias /srv/jcv-imap-staging/site/current/$1;']:
        require(text.count(anchor) == 1, 'SNIPPET_SCOPE')
        text = text.replace(anchor, anchor + '\n        add_header Cache-Control "no-store" always;', 1)
    planned = text.encode()
    require(digest(planned) == AFTER, 'SNIPPET_POSTIMAGE')
    return planned


def apply():
    require(not TARGET.is_symlink() and TARGET.is_file(), 'SNIPPET_TYPE')
    raw = TARGET.read_bytes()
    planned = patch(raw)
    before = witness()
    folder = BASE / 'backups' / ('current-cache-' + uuid.uuid4().hex)
    folder.mkdir(mode=0o700, exist_ok=False)
    (folder / 'original.conf').write_bytes(raw)
    receipt = {'status': 'PREPARED', 'backup': str(folder), 'target': str(TARGET), 'beforeSha256': BEFORE, 'afterSha256': AFTER, 'before': before}
    save(folder, receipt)
    try:
        atomic(TARGET, planned)
        reload_nginx()
        after = witness()
        require(before == after, 'NEIGHBOR_OR_POINTER_CHANGED')
        receipt.update(status='INSTALLED_CURRENT_CACHE', after=after)
        save(folder, receipt)
    except Exception as error:
        try:
            atomic(TARGET, raw)
            reload_nginx()
            require(witness() == before, 'RECOVERY_NEIGHBOR_DRIFT')
        except Exception as recovery:
            raise RuntimeError('CACHE_RECOVERY_REQUIRED:' + str(folder) + '; apply=' + str(error) + '; recovery=' + str(recovery)) from error
        receipt.update(status='APPLY_FAILED_RESTORED', error=str(error))
        try:
            save(folder, receipt)
        except Exception as persistence:
            raise RuntimeError('CACHE_RESTORED_RECEIPT_ERROR:' + str(folder) + '; apply=' + str(error) + '; receipt=' + str(persistence)) from error
        raise
    return receipt


def rollback(name):
    folder = Path(name)
    require(folder.parent == BASE / 'backups' and re.fullmatch('current-cache-[a-f0-9]{32}', folder.name) and not folder.is_symlink(), 'BACKUP_SCOPE')
    receipt = json.loads((folder / 'receipt.json').read_text())
    require(receipt['backup'] == str(folder) and receipt['target'] == str(TARGET) and receipt['beforeSha256'] == BEFORE and receipt['afterSha256'] == AFTER, 'RECEIPT_SCOPE')
    raw = (folder / 'original.conf').read_bytes()
    require(digest(raw) == BEFORE and not TARGET.is_symlink() and digest(TARGET.read_bytes()) in [BEFORE, AFTER], 'ROLLBACK_BYTES_DRIFT')
    before = witness()
    entry = TARGET.read_bytes()
    require(digest(entry) in [BEFORE, AFTER], 'ROLLBACK_ENTRY_DRIFT')
    receipt.update(status='ROLLING_BACK', rollbackBefore=before, rollbackEntrySha256=digest(entry))
    save(folder, receipt)
    try:
        atomic(TARGET, raw)
        reload_nginx()
        after = witness()
        require(before == after, 'ROLLBACK_NEIGHBOR_DRIFT')
        receipt.update(status='ROLLED_BACK_CURRENT_CACHE', rollbackAfter=after)
        save(folder, receipt)
    except Exception as error:
        try:
            atomic(TARGET, entry)
            reload_nginx()
            require(witness() == before, 'ROLLBACK_RECOVERY_NEIGHBOR_DRIFT')
        except Exception as recovery:
            receipt.update(status='ROLLBACK_RECOVERY_REQUIRED', rollbackError=str(error), recoveryError=str(recovery))
            try:
                save(folder, receipt)
            except Exception:
                pass
            raise RuntimeError('CACHE_ROLLBACK_RECOVERY_REQUIRED:' + str(folder) + '; rollback=' + str(error) + '; recovery=' + str(recovery)) from error
        receipt.update(status='ROLLBACK_FAILED_RESTORED', rollbackError=str(error))
        try:
            save(folder, receipt)
        except Exception as persistence:
            raise RuntimeError('CACHE_ROLLBACK_RESTORED_RECEIPT_ERROR:' + str(folder) + '; rollback=' + str(error) + '; receipt=' + str(persistence)) from error
        raise RuntimeError('CACHE_ROLLBACK_FAILED_RESTORED:' + str(folder) + '; rollback=' + str(error)) from error
    return receipt


if __name__ == '__main__':
    identity()
    with (BASE / 'admin.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if sys.argv[1:] == ['apply']:
            result = apply()
        elif len(sys.argv) == 3 and sys.argv[1] == 'rollback':
            result = rollback(sys.argv[2])
        else:
            raise RuntimeError('UNKNOWN_COMMAND')
        print(json.dumps(result))
