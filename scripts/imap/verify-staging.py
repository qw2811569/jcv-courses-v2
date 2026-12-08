#!/usr/bin/env python3
"""Authenticated nginx bytes readback; credentials stay outside receipts/logs."""
import base64
import hashlib
import json
from pathlib import Path
import ssl
import urllib.error
import urllib.request
import sys

CONFIG = Path.home() / '.config/jcv-imap-staging'
BASE = json.loads((CONFIG / 'endpoint.json').read_text())['baseUrl'] if (CONFIG / 'endpoint.json').is_file() else 'https://35-206-209-228.sslip.io:8443'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main():
    auth_path = CONFIG / 'playwright-auth.json'
    if auth_path.stat().st_mode & 0o077:
        raise RuntimeError('AUTH_FILE_PERMISSIONS')
    auth = json.loads(auth_path.read_text())
    authorization = 'Basic ' + base64.b64encode((auth['username'] + ':' + auth['password']).encode()).decode()
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=str(CONFIG / 'server-cert.pem'))))
    checks = []

    def get(path, authenticated=True, expected=200, wrong=False):
        headers = {'Authorization': 'Basic aW52YWxpZDppbnZhbGlk' if wrong else authorization} if authenticated else {}
        try:
            response = opener.open(urllib.request.Request(BASE + path, headers=headers), timeout=20)
        except urllib.error.HTTPError as e:
            response = e
        data = response.read()
        if response.code != expected:
            raise RuntimeError('HTTP_STATUS_MISMATCH:' + path + ':' + str(response.code))
        row = {'path': path, 'authenticated': authenticated, 'wrongCredentials': wrong, 'httpStatus': response.code, 'contentType': response.headers.get('Content-Type'), 'cacheControl': response.headers.get('Cache-Control'), 'location': response.headers.get('Location'), 'bytes': len(data)}
        checks.append(row)
        return data, response.headers

    for path in ['/industry-map/', '/industry-map/current/', '/industry-map/status.json', '/industry-map/current/data/stocks.json', '/industry-map/current/assets/fonts/InterVariable.woff2']:
        get(path, False, 401)
    get('/industry-map/current/', True, 401, True)
    _, headers = get('/industry-map/', expected=302)
    if headers.get('Location') not in ['/industry-map/current/', BASE + '/industry-map/current/']:
        raise RuntimeError('REDIRECT_MISMATCH')
    _, current_headers = get('/industry-map/current/')
    if current_headers.get('Cache-Control') != 'no-store':
        raise RuntimeError('CURRENT_ENTRY_CACHE_MISMATCH')
    manifest = json.loads(get('/industry-map/current/release.json')[0])
    for name, row in manifest['files'].items():
        data, headers = get('/industry-map/current/' + name)
        if len(data) != row['bytes'] or hashlib.sha256(data).hexdigest() != row['sha256']:
            raise RuntimeError('SERVED_BYTES_MISMATCH:' + name)
        if name in ['index.html', 'data/stocks.json'] and headers.get('Cache-Control') != 'no-store':
            raise RuntimeError('CURRENT_CACHE_MISMATCH:' + name)
        mime = headers.get_content_type()
        expected = 'font/woff2' if name.endswith('.woff2') else 'application/json' if name.endswith('.json') else 'text/plain' if name.endswith('.txt') else 'text/html'
        if mime != expected:
            raise RuntimeError('MIME_MISMATCH:' + name)
    status, headers = get('/industry-map/status.json')
    if headers.get('Cache-Control') != 'no-store' or json.loads(status)['activeReleaseId'] != manifest['releaseId'] or json.loads(status)['scope'] != manifest['scope']:
        raise RuntimeError('STATUS_MISMATCH')
    stocks = json.loads(get('/industry-map/current/data/stocks.json')[0])
    if manifest['marketTradeDate'] != '2026-10-08' or stocks['tradeDate'] != '2026-10-08' or any(row['date'] != '2026-10-08' for row in stocks['stocks']):
        raise RuntimeError('HISTORICAL_DATE_MISMATCH')
    for path in ['/industry-map/releases/', '/industry-map/raw/', '/industry-map/current/assets/fonts/', '/industry-map/current/assets/fonts/nope.woff2']:
        get(path, expected=403)
    get('/industry-map/%2e%2e/raw/', expected=404)
    get('/industry-map/releases/' + manifest['releaseId'] + '/')
    receipt = {'status': 'PASS', 'url': BASE + '/industry-map/', 'releaseId': manifest['releaseId'], 'scope': manifest['scope'], 'marketDateLabel': '2026-10-08(Thu)', 'stocks': len(stocks['stocks']), 'certificate': 'STAGING_SELF_SIGNED_TRUSTED_BY_PINNED_LOCAL_CERT', 'checks': checks}
    out = Path(sys.argv[1]); out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps({key: receipt[key] for key in ['status', 'url', 'releaseId', 'scope', 'marketDateLabel', 'stocks']}))


if __name__ == '__main__':
    main()
