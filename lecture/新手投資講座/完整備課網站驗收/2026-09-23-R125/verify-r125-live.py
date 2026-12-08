from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
import json


out = Path(__file__).resolve().parent
course = out.parent.parent
base = 'https://34-80-207-76.sslip.io/invest-class/materials/'
old = out.parent / '2026-09-21-R124'
static_files = {
    'course_hub': 'course-hub.html',
    'classroom': 'classroom.html',
    'after_class': 'after-class.html',
    'arrival': 'arrival.html',
    'market_observer': 'market-observer.html',
    'game_projection': 'pen-market-game.html',
    'valuation_ai_ccl': 'valuation-ai-ccl.html',
}


def fetch_anonymous(url):
    request = Request(url, headers={
        'User-Agent': 'course-materials-anonymous-audit/1.0',
        'Cache-Control': 'no-cache',
    })
    with urlopen(request, timeout=45) as response:
        body = response.read()
        headers = response.headers
        return body, {
            'status': response.status,
            'final_url': response.geturl(),
            'www_authenticate': headers.get('WWW-Authenticate'),
            'set_cookie': headers.get('Set-Cookie'),
            'anonymous': True,
            'request_auth_headers': False,
            'request_cookie_headers': False,
        }


def route_row(name, url, body, response, local_path, key=None):
    local = local_path.read_bytes()
    digest = sha256(body).hexdigest()
    local_digest = sha256(local).hexdigest()
    return {
        **({'key': key} if key else {}),
        'name': name,
        'url': url,
        **response,
        'bytes': len(body),
        'sha256': digest,
        'body_equal_local': body == local,
        'local_bytes': len(local),
        'local_sha256': local_digest,
    }


baseline_static = json.loads((old / 'live-http-r124-reread.json').read_text())
baseline_static_by_name = {row['name']: row for row in baseline_static['routes']}
assert baseline_static['all_http_200'] is True
static_routes = []
for key, name in static_files.items():
    url = base + name
    local_path = course / '分享教材' / name
    baseline_path = old / f'live-{name}'
    assert local_path.is_file() and baseline_path.is_file(), name
    baseline_row = baseline_static_by_name[name]
    assert sha256(baseline_path.read_bytes()).hexdigest() == baseline_row['sha256'], name
    if key != 'course_hub':
        assert sha256(local_path.read_bytes()).hexdigest() == baseline_row['sha256'], f'{name} changed since R124'
    body, response = fetch_anonymous(url)
    row = route_row(name, url, body, response, local_path, key)
    assert row['status'] == 200 and row['final_url'] == url, row
    assert row['www_authenticate'] is None and row['set_cookie'] is None, row
    assert row['anonymous'] and row['request_auth_headers'] is False and row['request_cookie_headers'] is False, row
    assert row['body_equal_local'], f'{name} differs from local bytes'
    if key == 'course_hub':
        page = body.decode('utf-8')
        for phrase in ['課後分享連結免帳密', '03 · 課後分享 · 免帳密', '05 · 課後工具 · 免帳密', '07 · 課後小教室 · 免帳密']:
            assert phrase in page, phrase
        for href in ['after-class.html', 'market-observer.html', 'valuation-ai-ccl.html']:
            assert f'href="{href}"' in page, href
        assert '需講師 Claude 帳號權限' in page
    static_routes.append(row)

baseline_service = json.loads((old / 'service-http-r124-reread.json').read_text())
assert baseline_service['all_http_200'] is True and baseline_service['all_body_equal_local'] is True
service_routes = []
for baseline_row in baseline_service['routes']:
    name = baseline_row['name']
    local_path = course / baseline_row['file']
    local = local_path.read_bytes()
    assert sha256(local).hexdigest() == baseline_row['sha256'], f'{name} local bytes changed since R124'
    body, response = fetch_anonymous(baseline_row['url'])
    row = route_row(name, baseline_row['url'], body, response, local_path)
    row['file'] = baseline_row['file']
    assert row['status'] == 200 and row['final_url'] == row['url'], row
    assert row['www_authenticate'] is None and row['set_cookie'] is None, row
    assert row['anonymous'] and row['request_auth_headers'] is False and row['request_cookie_headers'] is False, row
    assert row['body_equal_local'], f'{name} differs from local bytes'
    service_routes.append(row)

published = json.loads((out / 'remote-publish.json').read_text())
assert len(static_routes) == 7 and len(service_routes) == 5
result_common = {
    'result': 'PASS',
    'verified_at': datetime.now(timezone.utc).isoformat(),
    'release_id': published['release_id'],
    'content_release': 'R88',
    'deployment_revision': 'R125',
    'all_http_200': True,
    'all_body_equal_local': True,
    'anonymous_no_auth_challenge_or_cookie': True,
}
static_receipt = {**result_common, 'routes': static_routes}
service_receipt = {**result_common, 'routes': service_routes}
(out / 'live-http-r125-reread.json').write_text(json.dumps(static_receipt, ensure_ascii=False, indent=2) + '\n')
(out / 'service-http-r125-reread.json').write_text(json.dumps(service_receipt, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({
    'result': 'PASS',
    'release_id': published['release_id'],
    'static_routes': len(static_routes),
    'service_routes': len(service_routes),
    'all_routes': len(static_routes) + len(service_routes),
    'all_http_200': True,
    'all_body_equal_local': True,
    'anonymous_no_auth_challenge_or_cookie': True,
}, ensure_ascii=False, indent=2))
