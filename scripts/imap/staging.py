#!/usr/bin/env python3
"""One-command staging deployment, release switching, rollback and private auth setup."""
import argparse
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import tempfile
from uuid import uuid4

ACCOUNT = 'joyce.lee@cctech-support.com'
PROJECT = 'jcv-code-dev-20261005'
CONFIG = Path.home() / '.config/jcv-imap-staging'
DEFAULT_KEY = '/home/chenkuichen/.config/jcv-courses/staging-ssh/vm-ed25519'
DEFAULT_HOSTS = '/home/chenkuichen/.config/jcv-courses/staging-ssh/known_hosts'
NATIVE_STAGING_IP = '35.206.209.228'
NATIVE_STAGING_ZONE = 'projects/646825037125/zones/asia-east1-b'


def target(native=False):
    context = Path('/home/chenkuichen/.config/jcv-development')
    subprocess.run(['python3', str(context / 'shared-context.py'), 'check'], check=True, stdout=subprocess.DEVNULL)
    if native:
        return native_target()
    result = subprocess.run(['gcloud', 'compute', 'instances', 'describe', 'jcv-staging', '--zone=asia-east1-b', '--account=' + ACCOUNT, '--project=' + PROJECT, '--format=json(name,id,status,networkInterfaces)'], check=True, capture_output=True, text=True)
    d = json.loads(result.stdout)
    if d['name'] != 'jcv-staging' or str(d['id']) != '3948745368206475401' or d['status'] != 'RUNNING':
        raise RuntimeError('STAGING_METADATA_MISMATCH')
    return d['networkInterfaces'][0]['accessConfigs'][0]['natIP']


def ssh_args(ip):
    return ['ssh', '-i', os.environ.get('IMAP_STAGING_SSH_KEY', DEFAULT_KEY), '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + os.environ.get('IMAP_STAGING_KNOWN_HOSTS', DEFAULT_HOSTS), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', 'chenkuichen@' + ip]


def validate_native_identity(data):
    expected={'instance/name':'jcv-staging','instance/id':'3948745368206475401','project/project-id':PROJECT,'instance/zone':NATIVE_STAGING_ZONE,'instance/network-interfaces/0/access-configs/0/external-ip':NATIVE_STAGING_IP}
    if any(data.get(key)!=value for key,value in expected.items()) or data.get('sudoNonInteractiveExit')!=0:
        raise RuntimeError('STAGING_NATIVE_METADATA_MISMATCH')
    return NATIVE_STAGING_IP


def native_target():
    # This uses the already-authorized pinned Linux operator, not GCP IAM credentials.
    code="""import json,urllib.request,subprocess
base='http://metadata.google.internal/computeMetadata/v1/'
def get(key):return urllib.request.urlopen(urllib.request.Request(base+key,headers={'Metadata-Flavor':'Google'}),timeout=5).read().decode()
r={key:get(key) for key in ['instance/name','instance/id','project/project-id','instance/zone','instance/network-interfaces/0/access-configs/0/external-ip']}
r['sudoNonInteractiveExit']=subprocess.run(['sudo','-n','true'],capture_output=True).returncode
print(json.dumps(r))
"""
    result=subprocess.run(ssh_args(NATIVE_STAGING_IP)+[shlex.join(['python3','-c',code])],check=True,capture_output=True,text=True,timeout=45)
    return validate_native_identity(json.loads(result.stdout))


def remote(ip, args, data=None):
    return subprocess.run(ssh_args(ip) + [shlex.join(['sudo', '-n', 'python3', '-I', '/opt/jcv-imap-staging/bin/staging-admin.py', *args])], input=data, check=True)



def upload(ip, path, expected, suffix):
    path = path.resolve()
    if not re.fullmatch('[a-f0-9]{64}', expected) or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise RuntimeError('UPLOAD_SHA_MISMATCH')
    remote_path = '/tmp/imap-staging-' + expected + '-' + uuid4().hex + suffix
    with path.open('rb') as stream:
        subprocess.run(ssh_args(ip) + ['umask 077; set -C; cat > ' + shlex.quote(remote_path)], stdin=stream, check=True)
    return remote_path


def update_tools(ip, args):
    source = Path(__file__).with_name('staging-v32-tools.py')
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    remote_path = upload(ip, source, digest, '.py')
    code = """import hashlib,pathlib,sys
p=pathlib.Path(sys.argv[1]); raw=p.read_bytes(); expected=sys.argv[2]; args=sys.argv[3:]
if hashlib.sha256(raw).hexdigest()!=expected: raise RuntimeError('UPDATER_SHA_MISMATCH')
sys.argv=[str(p),*args]
exec(compile(raw,str(p),'exec'),{'__name__':'__main__'})
"""
    return subprocess.run(ssh_args(ip) + [shlex.join(['sudo','-n','python3','-I','-c',code,remote_path,digest,*args])], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--native-preflight',action='store_true',help='Use existing pinned SSH operator and fresh native metadata; does not verify GCP IAM')
    commands = parser.add_subparsers(dest='command', required=True)
    p = commands.add_parser('deploy'); p.add_argument('bundle', type=Path); p.add_argument('--sha256', required=True)
    for command in ['tools-apply', 'install-fixtures']:
        p = commands.add_parser(command); p.add_argument('bundle', type=Path); p.add_argument('--sha256', required=True)
    p = commands.add_parser('tools-rollback'); p.add_argument('backup')
    p = commands.add_parser('switch'); p.add_argument('release')
    p = commands.add_parser('prepare-current-full'); p.add_argument('release'); p.add_argument('--clock', required=True)
    p = commands.add_parser('replay'); p.add_argument('scope', choices=['full', 'early'])
    for name in ['rollback', 'rollback-program', 'status', 'set-auth']:
        commands.add_parser(name)
    args = parser.parse_args()
    ip = target(native=args.native_preflight)
    if args.command == 'deploy':
        bundle = args.bundle.resolve()
        if not re.fullmatch('[a-f0-9]{64}', args.sha256) or hashlib.sha256(bundle.read_bytes()).hexdigest() != args.sha256:
            raise RuntimeError('BUNDLE_SHA_MISMATCH')
        remote_path = upload(ip, bundle, args.sha256, '.tar')
        remote(ip, ['install', remote_path, args.sha256])
        try:
            remote(ip, ['replay', 'full'])
        except subprocess.CalledProcessError:
            print('DEPLOY_REPLAY_FAILED: use rollback-program to restore the prior bundle', file=__import__('sys').stderr)
            raise
    elif args.command == 'tools-apply':
        path = upload(ip, args.bundle, args.sha256, '.tar')
        update_tools(ip, ['apply', path, args.sha256])
    elif args.command == 'tools-rollback':
        update_tools(ip, ['rollback', args.backup])
    elif args.command == 'install-fixtures':
        path = upload(ip, args.bundle, args.sha256, '.tar')
        subprocess.run(ssh_args(ip) + [shlex.join(['sudo','-n','python3','-I','/opt/jcv-imap-staging/bin/staging-fixture-admin.py',path,args.sha256])], check=True)
    elif args.command == 'set-auth':
        username = input('測試使用者名稱：').strip()
        password = getpass.getpass('測試密碼（至少 16 字元）：')
        if password != getpass.getpass('再次輸入密碼：'):
            raise RuntimeError('PASSWORDS_DIFFER')
        payload = json.dumps({'username': username, 'password': password}).encode()
        remote(ip, ['set-auth'], payload)
        CONFIG.mkdir(parents=True, exist_ok=True, mode=0o700)
        with tempfile.NamedTemporaryFile(dir=CONFIG, delete=False) as stream:
            os.fchmod(stream.fileno(), 0o600)
            stream.write(payload + b'\n')
        Path(stream.name).replace(CONFIG / 'owner-auth.json')
        print('帳密已設定；本機檔案：' + str(CONFIG / 'owner-auth.json'))
    elif args.command == 'prepare-current-full':
        remote(ip, ['prepare-current-full', args.release, args.clock])
    else:
        extra = [args.release] if args.command == 'switch' else [args.scope] if args.command == 'replay' else []
        remote(ip, [args.command, *extra])


if __name__ == '__main__':
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode)
