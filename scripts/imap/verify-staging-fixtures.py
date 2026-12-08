#!/usr/bin/env python3
"""Pinned-TLS/auth/HTTP bytes for isolated candidate scenarios; never changes current."""
import base64,hashlib,json,re,ssl,sys,urllib.error,urllib.request
from datetime import datetime,timezone
from pathlib import Path
CONFIG=Path.home()/'.config/jcv-imap-staging'
BASE=json.loads((CONFIG / 'endpoint.json').read_text())['baseUrl'] if (CONFIG / 'endpoint.json').is_file() else 'https://35-206-209-228.sslip.io:8443'
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None

def main(manifest_path,output):
    manifest_bytes=Path(manifest_path).read_bytes();manifest=json.loads(manifest_bytes)
    candidate=manifest['candidateBundleSha256']
    if manifest['schema']!='imap.staging-fixtures/v1' or not re.fullmatch('[a-f0-9]{64}',candidate):raise RuntimeError('MANIFEST_SCOPE')
    auth_path=CONFIG/'playwright-auth.json'
    if auth_path.stat().st_mode&0o777!=0o600:raise RuntimeError('AUTH_FILE_PERMISSIONS')
    auth=json.loads(auth_path.read_text());authorization='Basic '+base64.b64encode((auth['username']+':'+auth['password']).encode()).decode()
    opener=urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=str(CONFIG/'server-cert.pem'))))
    checks=[]
    def get(path,expected=200,authenticated=True,wrong=False):
        headers={'Authorization':'Basic aW52YWxpZDppbnZhbGlk' if wrong else authorization} if authenticated else {}
        try:response=opener.open(urllib.request.Request(BASE+path,headers=headers),timeout=20)
        except urllib.error.HTTPError as error:response=error
        data=response.read()
        if response.code!=expected:raise RuntimeError('HTTP_STATUS_MISMATCH:'+path+':'+str(response.code))
        checks.append({'path':path,'httpStatus':response.code,'authenticated':authenticated,'wrongCredentials':wrong,'contentType':response.headers.get_content_type(),'cacheControl':response.headers.get('Cache-Control'),'bytes':len(data)})
        return data,response.headers
    prefix='/industry-map-fixtures/'+candidate+'/'
    for fixture in manifest['fixtures']:
        name=fixture['name']
        if not re.fullmatch('[a-z0-9-]+',name):raise RuntimeError('FIXTURE_NAME')
        entry=prefix+name+'/'
        get(entry,401,False);get(entry+'current/',401,False);get(entry+'status.json',401,False)
        _,headers=get(entry,302)
        if headers.get('Location') not in [entry+'current/',BASE+entry+'current/']:raise RuntimeError('REDIRECT_MISMATCH')
        for row in fixture['files']:
            local=row['path'].removeprefix(name+'/');path=entry+('' if local=='status.json' else 'current/')+('' if local=='index.html' else local)
            data,headers=get(path)
            if len(data)!=row['bytes'] or hashlib.sha256(data).hexdigest()!=row['sha256']:raise RuntimeError('SERVED_BYTES_MISMATCH:'+path)
            expected='font/woff2' if local.endswith('.woff2') else 'application/json' if local.endswith('.json') else 'text/plain' if local.endswith('.txt') else 'text/html'
            if headers.get_content_type()!=expected or headers.get('Cache-Control')!='no-store':raise RuntimeError('MIME_OR_CACHE_MISMATCH:'+path)
    entry=prefix+manifest['fixtures'][0]['name']+'/'
    get(entry+'current/',401,True,True)
    for suffix in ['current/.env','current/research/','current/assets/fonts/','statusXjson','current/data/stocksXjson']:get(entry+suffix,403)
    get(entry+'current/%2e%2e/raw/',404)
    receipt={'status':'PASS','execution':'AUTHENTICATED_STAGING_HTTP_BYTES','clock':datetime.now(timezone.utc).strftime('%Y-%m-%d(%a) %H:%M:%S UTC'),'candidateBundleSha256':candidate,'manifestSha256':hashlib.sha256(manifest_bytes).hexdigest(),'sourceCommit':manifest['sourceCommit'],'fixtures':len(manifest['fixtures']),'certificate':'STAGING_SELF_SIGNED_TRUSTED_BY_PINNED_LOCAL_CERT','checks':checks}
    output=Path(output);output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(receipt,indent=2)+'\n')
    print(json.dumps({key:receipt[key] for key in ['status','clock','candidateBundleSha256','fixtures']}))
if __name__=='__main__':main(*sys.argv[1:])
