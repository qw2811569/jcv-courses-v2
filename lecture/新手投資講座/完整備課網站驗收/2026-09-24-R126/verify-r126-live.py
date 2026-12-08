from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
import json

out = Path(__file__).resolve().parent
course = out.parent.parent
old = out.parent / '2026-09-23-R125'
base = 'https://34-80-207-76.sslip.io/invest-class/materials/'
static_files = {
    'course_hub': 'course-hub.html', 'classroom': 'classroom.html',
    'after_class': 'after-class.html', 'arrival': 'arrival.html',
    'market_observer': 'market-observer.html', 'game_projection': 'pen-market-game.html',
    'valuation_ai_ccl': 'valuation-ai-ccl.html',
}

def fetch_anonymous(url):
    request = Request(url, headers={'User-Agent':'course-materials-anonymous-audit/1.0','Cache-Control':'no-cache'})
    with urlopen(request, timeout=45) as response:
        body=response.read(); headers=response.headers
        return body, {'status':response.status,'final_url':response.geturl(),
          'www_authenticate':headers.get('WWW-Authenticate'),'set_cookie':headers.get('Set-Cookie'),
          'anonymous':True,'request_auth_headers':False,'request_cookie_headers':False}

def make_row(name,url,body,response,local,key=None):
    data=local.read_bytes(); return {**({'key':key} if key else {}),'name':name,'url':url,**response,
      'bytes':len(body),'sha256':sha256(body).hexdigest(),'body_equal_local':body==data,
      'local_bytes':len(data),'local_sha256':sha256(data).hexdigest()}

baseline=json.loads((old/'live-http-r125-reread.json').read_text())
base_by_name={x['name']:x for x in baseline['routes']}
assert baseline['all_http_200'] and baseline['all_body_equal_local']
static=[]
for key,name in static_files.items():
    local=course/'分享教材'/name; assert local.is_file(),name
    previous=base_by_name[name]
    if key=='market_observer': assert sha256(local.read_bytes()).hexdigest()!=previous['sha256']
    else: assert sha256(local.read_bytes()).hexdigest()==previous['sha256'],f'{name} changed outside R126 scope'
    url=base+name; body,response=fetch_anonymous(url); row=make_row(name,url,body,response,local,key)
    assert row['status']==200 and row['final_url']==url and row['www_authenticate'] is None and row['set_cookie'] is None
    assert row['anonymous'] and not row['request_auth_headers'] and not row['request_cookie_headers'] and row['body_equal_local'],row
    if key=='course_hub':
        page=body.decode()
        for phrase in ['課後分享連結免帳密','03 · 課後分享 · 免帳密','05 · 課後工具 · 免帳密','07 · 課後小教室 · 免帳密']:
            assert phrase in page,phrase
    if key=='market_observer':
        page=body.decode()
        for phrase in ['因子缺口','待驗／反向因子與重大缺口','待驗：缺','展望待驗：轉']:
            assert phrase in page,phrase
    static.append(row)

previous_service=json.loads((old/'service-http-r125-reread.json').read_text())
assert previous_service['all_http_200'] and previous_service['all_body_equal_local']
service=[]
for previous in previous_service['routes']:
    local=course/previous['file']; assert sha256(local.read_bytes()).hexdigest()==previous['sha256']
    body,response=fetch_anonymous(previous['url']); row=make_row(previous['name'],previous['url'],body,response,local)
    row['file']=previous['file']
    assert row['status']==200 and row['final_url']==row['url'] and row['www_authenticate'] is None and row['set_cookie'] is None
    assert row['anonymous'] and not row['request_auth_headers'] and not row['request_cookie_headers'] and row['body_equal_local'],row
    service.append(row)

published=json.loads((out/'remote-publish.json').read_text())
assert published['baseline_release']==baseline['release_id']
common={'result':'PASS','verified_at':datetime.now(timezone.utc).isoformat(),'release_id':published['release_id'],
 'content_release':'R88','deployment_revision':'R126-factor-gap-display','all_http_200':True,
 'all_body_equal_local':True,'anonymous_no_auth_challenge_or_cookie':True}
(out/'live-http-r126-reread.json').write_text(json.dumps({**common,'routes':static},ensure_ascii=False,indent=2)+'\n')
(out/'service-http-r126-reread.json').write_text(json.dumps({**common,'routes':service},ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'result':'PASS','release_id':published['release_id'],'static_routes':len(static),
 'service_routes':len(service),'all_routes':len(static)+len(service),'all_http_200':True,
 'all_body_equal_local':True,'anonymous_no_auth_challenge_or_cookie':True},ensure_ascii=False,indent=2))
