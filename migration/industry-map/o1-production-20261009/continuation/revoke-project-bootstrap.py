import pathlib,subprocess,json,urllib.request,urllib.error,time
from datetime import datetime
from zoneinfo import ZoneInfo
account='joyce.lee@cctech-support.com';project='jcv-dev-joyce-20260605'
pub=(pathlib.Path.home()/'.ssh/google_compute_engine.pub').read_text().split()[1]
r=subprocess.run(['gcloud','auth','print-access-token','--account='+account,'--project='+project],capture_output=True,text=True)
if r.returncode:raise SystemExit('BOOTSTRAP_REVOKE_AUTH_UNAVAILABLE')
token=r.stdout.strip();root='https://compute.googleapis.com/compute/v1/projects/'+project
headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'}
for attempt in range(3):
 with urllib.request.urlopen(urllib.request.Request(root,headers=headers),timeout=30) as response:state=json.load(response)
 metadata=state['commonInstanceMetadata'];items=metadata.get('items',[]);removed=0;others=0;result=[]
 for item in items:
  if item['key']!='ssh-keys':result.append(item);continue
  lines=item['value'].splitlines();kept=[line for line in lines if pub not in line];removed+=len(lines)-len(kept);others+=len(kept)
  if kept:result.append({'key':'ssh-keys','value':'\n'.join(kept)+'\n'})
 if not removed:operation=None;break
 body=json.dumps({'fingerprint':metadata['fingerprint'],'items':result}).encode()
 try:
  with urllib.request.urlopen(urllib.request.Request(root+'/setCommonInstanceMetadata',data=body,headers=headers,method='POST'),timeout=30) as response:operation=json.load(response)
  break
 except urllib.error.HTTPError as e:
  if e.code==412 and attempt<2:continue
  raise SystemExit('BOOTSTRAP_REVOKE_API_FAILED')
if operation:
 for _ in range(30):
  with urllib.request.urlopen(urllib.request.Request(operation['selfLink'],headers=headers),timeout=30) as response:status=json.load(response)
  if status.get('status')=='DONE':
   if status.get('error'):raise SystemExit('BOOTSTRAP_REVOKE_OPERATION_FAILED')
   break
  time.sleep(1)
 else:raise SystemExit('BOOTSTRAP_REVOKE_OPERATION_PENDING')
with urllib.request.urlopen(urllib.request.Request(root,headers=headers),timeout=30) as response:final=json.load(response)
exists=any(pub in item.get('value','') for item in final['commonInstanceMetadata'].get('items',[]) if item['key']=='ssh-keys')
if exists:raise SystemExit('BOOTSTRAP_KEY_STILL_PRESENT')
print(json.dumps({'status':'PASS','at':datetime.now(ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S%z'),'producer':'native Compute API compare-and-set preserving other metadata','bootstrapProjectKeyLinesRemoved':removed,'otherProjectKeyLinesPreserved':others,'bootstrapKeyPresent':False,'tokenPrintedOrStored':False}))
