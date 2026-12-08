import base64,json,ssl,sys,urllib.request,os
from pathlib import Path
from datetime import datetime,timezone
config=Path.home()/'.config/jcv-imap-staging';p=config/'playwright-auth.json'
if p.stat().st_mode&0o077:raise RuntimeError('AUTH_PERMISSIONS')
auth=json.loads(p.read_text());header='Basic '+base64.b64encode((auth['username']+':'+auth['password']).encode()).decode();base='https://35-206-219-205.sslip.io:8443';context=ssl.create_default_context(cafile=str(config/'server-cert.pem'))
def get(path):
 with urllib.request.urlopen(urllib.request.Request(base+path,headers={'Authorization':header}),context=context,timeout=20) as response:
  return response.status,response.headers.get('Cache-Control'),response.read()
release=json.loads(get('/industry-map/current/release.json')[2])['releaseId'];expected='no-store' if sys.argv[1]=='no-store' else None;rows=[]
for path,want in [('/industry-map/current/',expected),('/industry-map/current/index.html',expected),('/industry-map/current/data/stocks.json',expected),('/industry-map/status.json','no-store'),('/industry-map/releases/'+release+'/',None)]:
 status,cache,_=get(path)
 if status!=200 or cache!=want:raise RuntimeError('CACHE_HEADER_MISMATCH:'+path+':'+str(cache))
 rows.append({'path':path,'status':status,'cacheControl':cache,'expected':want})
out={'status':'PASS','clockUTC':datetime.now(timezone.utc).strftime('%Y-%m-%d(%a) %H:%M:%S UTC'),'releaseId':release,'checks':rows};Path(sys.argv[2]).write_text(json.dumps(out,indent=2)+'\n');print('HTTP_CACHE_PROBE_PASS')
