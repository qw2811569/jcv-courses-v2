import datetime
import grp
import hashlib
import json
import os
import pathlib
import secrets
import time
import subprocess
import urllib.error
import urllib.request
import base64
from zoneinfo import ZoneInfo

snippet = pathlib.Path('/etc/nginx/snippets/industry-map-location.conf')
old = snippet.read_text()
backup_dir = pathlib.Path('/opt/jcv-imap/backups')
backup = backup_dir / ('industry-map-before-login500-' + datetime.datetime.now().strftime('%Y%m%dT%H%M%S') + '.conf')
conf = pathlib.Path('/etc/nginx/conf.d/imap-o1-auth-probe.conf')
auth_dir = pathlib.Path('/run/imap-o1-auth-probe')
auth = auth_dir / 'htpasswd'
if conf.exists() or auth_dir.exists():
    raise RuntimeError('PROBE_PATH_ALREADY_EXISTS')
new = old.replace('alias /srv/jcv-imap/site/current/index.html;', 'alias /srv/jcv-imap/site/current/;\n        index index.html;')
new = new.replace('alias /srv/jcv-imap/site/releases/$1/index.html;', 'alias /srv/jcv-imap/site/releases/$1/;\n        index index.html;')
if old.count('error_page 404 =302 /industry-map/current/;') != 1:
    raise RuntimeError('UNEXPECTED_ENTRY_REDIRECT')
new = new.replace('error_page 404 =302 /industry-map/current/;', 'error_page 404 = @industry_map_entry_redirect;')
new += '\n# Named redirect runs only after the entry location passes Basic Auth.\nlocation @industry_map_entry_redirect {\n    return 302 /industry-map/current/;\n}\n'
if new == old or old.count('alias /srv/jcv-imap/site/current/index.html;') != 1 or old.count('alias /srv/jcv-imap/site/releases/$1/index.html;') != 1:
    raise RuntimeError('UNEXPECTED_CONFIGURATION')

def run(args):
    return subprocess.run(args, check=True, capture_output=True, text=True)

def validate_reload():
    run(['nginx', '-t'])
    master = pathlib.Path('/run/nginx.pid').read_text().strip()
    children = pathlib.Path('/proc') / master / 'task' / master / 'children'
    before = set(children.read_text().split())
    run(['systemctl', 'reload', 'nginx'])
    for _ in range(50):
        if set(children.read_text().split()) - before:
            time.sleep(0.1)
            return
        time.sleep(0.1)
    raise RuntimeError('NGINX_NEW_WORKERS_NOT_OBSERVED')

def request(path, authenticated=True):
    req = urllib.request.Request('http://127.0.0.1:18983' + path)
    if authenticated:
        req.add_header('Authorization', 'Basic ' + base64.b64encode((username + ':' + password).encode()).decode())
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            body = response.read()
            return {'path': path, 'authenticated': authenticated, 'status': response.status, 'finalPath': urllib.parse.urlparse(response.url).path, 'sha256': hashlib.sha256(body).hexdigest()}
    except urllib.error.HTTPError as error:
        return {'path': path, 'authenticated': authenticated, 'status': error.code, 'location': error.headers.get('Location')}

def neighbors():
    result = []
    for path in ['/invest-class/materials/course-hub.html', '/agent-bridge/api/health', '/podcast-cron/', '/industry-map/']:
        value = run(['curl', '-ksS', '--max-time', '15', '--resolve', '34-80-207-76.sslip.io:443:127.0.0.1', '-o', '/dev/null', '-w', '%{http_code}', 'https://34-80-207-76.sslip.io' + path]).stdout
        result.append({'path': path, 'status': int(value)})
    return result

other_files = [pathlib.Path('/etc/nginx/snippets/podcast-cron-location.conf'), pathlib.Path('/etc/nginx/sites-enabled/jcv-dev.conf').resolve()]
other_hashes = {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in other_files}
auth_original = pathlib.Path('/etc/nginx/auth/podcast-cron.htpasswd').stat()
auth_signature = (auth_original.st_ino, auth_original.st_size, auth_original.st_mtime_ns, auth_original.st_ctime_ns, auth_original.st_mode, auth_original.st_uid, auth_original.st_gid)
receipt = {'at': datetime.datetime.now(ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S%z'), 'backup': str(backup), 'beforeNeighbors': neighbors()}
backup.write_text(old)
backup.chmod(0o600)
username = secrets.token_hex(12)
password = secrets.token_urlsafe(32)
hashed = subprocess.run(['openssl', 'passwd', '-apr1', '-stdin'], input=password + '\n', check=True, capture_output=True, text=True).stdout.strip()
fixed = False
try:
    auth_dir.mkdir(mode=0o750)
    os.chown(auth_dir, 0, grp.getgrnam('www-data').gr_gid)
    auth.write_text(username + ':' + hashed + '\n')
    auth.chmod(0o640)
    os.chown(auth, 0, grp.getgrnam('www-data').gr_gid)
    def probe_config(text):
        return 'server {\n listen 127.0.0.1:18983;\n server_name localhost;\n' + text.replace('/etc/nginx/auth/podcast-cron.htpasswd', str(auth)) + '\n}\n'
    conf.write_text(probe_config(old))
    validate_reload()
    receipt['reproducedBefore'] = request('/industry-map/')
    if receipt['reproducedBefore']['status'] != 500:
        raise RuntimeError('ORIGINAL_500_NOT_REPRODUCED')
    snippet.write_text(new)
    conf.write_text(probe_config(new))
    try:
        validate_reload()
    except Exception:
        snippet.write_text(old)
        conf.write_text(probe_config(old))
        validate_reload()
        raise
    fixed = True
    current = pathlib.Path('/srv/jcv-imap/site/current').resolve().name
    paths = ['/industry-map/', '/industry-map/current/', '/industry-map/current/index.html', '/industry-map/current/data/stocks.json', '/industry-map/current/packet.json', '/industry-map/current/release.json', '/industry-map/status.json', '/industry-map/releases/' + current + '/', '/industry-map/releases/' + current + '/index.html']
    receipt['authenticatedAfter'] = [request(p) for p in paths]
    if any(r['status'] != 200 for r in receipt['authenticatedAfter']):
        raise RuntimeError('AUTHENTICATED_CHECK_FAILED')
    native_sha = hashlib.sha256(pathlib.Path('/srv/jcv-imap/site/current/index.html').read_bytes()).hexdigest()
    receipt['indexBytesMatchNative'] = all(r['sha256'] == native_sha for r in receipt['authenticatedAfter'] if r['finalPath'].endswith('/') or r['finalPath'].endswith('/index.html'))
    if not receipt['indexBytesMatchNative']:
        raise RuntimeError('INDEX_BYTES_MISMATCH')
    receipt['unauthenticatedProbe'] = request('/industry-map/', False)
    if receipt['unauthenticatedProbe']['status'] != 401:
        raise RuntimeError('AUTH_GATE_FAILED')
    receipt['deniedPaths'] = [request(p) for p in ['/industry-map/raw/', '/industry-map/.git/', '/industry-map/releases/']]
    if any(r['status'] != 403 for r in receipt['deniedPaths']):
        raise RuntimeError('DENY_BOUNDARY_FAILED')
except Exception as error:
    if fixed:
        snippet.write_text(old)
        fixed = False
    receipt['failure'] = str(error)
    print(json.dumps(receipt, ensure_ascii=False, indent=2))
    raise
finally:
    conf.unlink(missing_ok=True)
    auth.unlink(missing_ok=True)
    if auth_dir.exists():
        auth_dir.rmdir()
    username = password = hashed = None
    validate_reload()
    receipt['temporaryConfigRemoved'] = not conf.exists()
    receipt['temporaryAuthRemoved'] = not auth_dir.exists()
    active = run(['nginx', '-T']).stdout
    receipt['temporaryConfigAbsentFromNginxT'] = 'imap-o1-auth-probe' not in active and '18983' not in active
    receipt['nginxTestAfterCleanup'] = 'PASS'
receipt['afterNeighbors'] = neighbors()
receipt['otherConfigBytesUnchanged'] = all(hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest() == h for p, h in other_hashes.items())
final_auth = pathlib.Path('/etc/nginx/auth/podcast-cron.htpasswd').stat()
receipt['existingHtpasswdMetadataUnchanged'] = auth_signature == (final_auth.st_ino, final_auth.st_size, final_auth.st_mtime_ns, final_auth.st_ctime_ns, final_auth.st_mode, final_auth.st_uid, final_auth.st_gid)
receipt['changedLines'] = [{'line': i, 'text': line.strip()} for i, line in enumerate(new.splitlines(), 1) if 'alias /srv/jcv-imap/site/current/;' in line or 'alias /srv/jcv-imap/site/releases/$1/;' in line or 'index index.html;' in line or '@industry_map_entry_redirect' in line or 'return 302' in line]
receipt['productionAuthenticatedWithExistingPassword'] = 'NOT_TESTED_NO_USER_PASSWORD_REQUESTED'
receipt['status'] = 'PASS' if fixed and receipt['beforeNeighbors'] == receipt['afterNeighbors'] and receipt['otherConfigBytesUnchanged'] and receipt['existingHtpasswdMetadataUnchanged'] and receipt['temporaryConfigAbsentFromNginxT'] else 'FAIL'
print(json.dumps(receipt, ensure_ascii=False, indent=2))
if receipt['status'] != 'PASS':
    raise SystemExit(2)
