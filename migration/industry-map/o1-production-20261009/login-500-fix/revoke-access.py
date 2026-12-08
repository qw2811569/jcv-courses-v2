import datetime
import json
import pathlib
import shlex
import subprocess
import time
import urllib.request
from zoneinfo import ZoneInfo

account = 'joyce.lee@cctech-support.com'
project = 'jcv-dev-joyce-20260605'
key = pathlib.Path('/tmp/jcv-imap-500-o1-key')
public = key.with_suffix('.pub').read_text().split()[1]
remote = '''import json,pathlib,sys,os,subprocess
print('SESSION_READY',flush=True)
public=sys.stdin.readline().strip()
if not public:raise RuntimeError('MISSING_PUBLIC_KEY')
p=pathlib.Path('/home/chenkuichen/.ssh/authorized_keys')
lines=p.read_text().splitlines()
kept=[line for line in lines if public not in line]
p.write_text('\\n'.join(kept)+'\\n');os.chmod(p,0o600)
subprocess.run(['nginx','-t'],check=True,capture_output=True)
active=subprocess.run(['nginx','-T'],check=True,capture_output=True,text=True).stdout
r={'temporaryNativeKeysRemoved':len(lines)-len(kept),'otherNativeKeysPreserved':len(kept),'temporaryNativeKeyAbsent':public not in p.read_text(),'nginxTest':'PASS','temporaryConfigAbsent':not pathlib.Path('/etc/nginx/conf.d/imap-o1-auth-probe.conf').exists(),'temporaryAuthAbsent':not pathlib.Path('/run/imap-o1-auth-probe').exists(),'probeAbsentFromNginxT':'18983' not in active and 'imap-o1-auth-probe' not in active}
raw=pathlib.Path('/var/log/nginx/error.log').read_text().splitlines()
r['rootCauseErrorReasons']=[x.split('] ',1)[-1].split(', client:',1)[0] for x in raw if '/industry-map/' in x and 'index.htmlindex.html' in x][-2:]
print(json.dumps(r))
'''
ssh = ['ssh', '-T', '-i', str(key), '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'HostKeyAlias=compute.6713727124463636319', '-o', 'UserKnownHostsFile=/home/chenkuichen/.ssh/google_compute_known_hosts', 'chenkuichen@34.80.207.76']
session = subprocess.Popen(ssh + ['sudo -n python3 -c ' + shlex.quote(remote)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
if session.stdout.readline().strip() != 'SESSION_READY':
    raise RuntimeError('CLEANUP_SESSION_UNAVAILABLE')
token = subprocess.run(['gcloud', 'auth', 'print-access-token', '--account='+account, '--project='+project], capture_output=True, text=True, check=True).stdout.strip()
root = 'https://compute.googleapis.com/compute/v1/projects/' + project
headers = {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'}
def api(url, body=None):
    request = urllib.request.Request(url, headers=headers, data=None if body is None else json.dumps(body).encode(), method='GET' if body is None else 'POST')
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)
state = api(root)
meta = state['commonInstanceMetadata']
items = []
removed = 0
for item in meta.get('items', []):
    if item['key'] != 'ssh-keys':
        items.append(item)
        continue
    lines = item['value'].splitlines()
    kept = [line for line in lines if public not in line]
    removed += len(lines) - len(kept)
    if kept:
        items.append({'key': 'ssh-keys', 'value': '\n'.join(kept)+'\n'})
if removed:
    operation = api(root+'/setCommonInstanceMetadata', {'fingerprint': meta['fingerprint'], 'items': items})
    for _ in range(30):
        status = api(operation['selfLink'])
        if status.get('status') == 'DONE':
            if status.get('error'):
                raise RuntimeError('METADATA_REVOCATION_FAILED')
            break
        time.sleep(1)
    else:
        raise RuntimeError('METADATA_REVOCATION_PENDING')
final = api(root)
instance = api(root+'/zones/asia-east1-b/instances/jcv-dev')
project_absent = not any(public in item.get('value', '') for item in final['commonInstanceMetadata'].get('items', []))
instance_absent = not any(public in item.get('value', '') for item in instance.get('metadata', {}).get('items', []))
if not project_absent or not instance_absent:
    raise RuntimeError('METADATA_KEY_STILL_PRESENT')
session.stdin.write(public+'\n')
session.stdin.flush()
out, err = session.communicate(timeout=30)
if session.returncode:
    raise RuntimeError('NATIVE_REVOCATION_FAILED')
native = json.loads(out)
denial = subprocess.run(ssh + ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'true'], capture_output=True, text=True, timeout=20)
denied = denial.returncode == 255 and 'Permission denied' in denial.stderr
if not denied:
    raise RuntimeError('TEMPORARY_SSH_KEY_STILL_ACCEPTED')
for p in [key, key.with_suffix('.pub')]:
    p.unlink()
receipt = {'at': datetime.datetime.now(ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S%z'), 'temporaryProjectKeyLinesRemoved': removed, 'temporaryKeyAbsentFromProjectMetadata': project_absent, 'temporaryKeyAbsentFromInstanceMetadata': instance_absent, 'temporaryKeyLoginDenied': denied, 'localTemporaryKeyDeleted': not key.exists() and not key.with_suffix('.pub').exists(), 'native': native, 'status': 'PASS'}
print(json.dumps(receipt, ensure_ascii=False, indent=2))
