import subprocess,json,pathlib,datetime,urllib.request,sys,time
W=pathlib.Path(__file__).resolve().parent
A=['--account=joyce.lee@cctech-support.com','--project=jcv-dev-joyce-20260605']
def gc(*a):return subprocess.check_output(['gcloud',*a,*A],text=True)
def api(path,body):
 token=gc('auth','print-access-token').strip()
 req=urllib.request.Request('https://compute.googleapis.com/compute/v1/projects/jcv-dev-joyce-20260605/'+path,data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
 with urllib.request.urlopen(req,timeout=30) as r:return json.load(r)
def meta():return json.loads(gc('compute','project-info','describe','--format=json'))['commonInstanceMetadata']
def keyline():
 pub=(W/'bootstrap.pub').read_text().split();return 'chenkuichen:'+pub[0]+' '+pub[1]+' google-ssh '+json.dumps({'userName':'imap-o1-r027-cap40-20261023','expireOn':(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(minutes=110)).strftime('%Y-%m-%dT%H:%M:%S+0000')},separators=(',',':'))
def change(add):
 m=meta();items=m.get('items',[]);line=keyline();new=[];found=False
 for item in items:
  if item['key']=='ssh-keys':
   lines=[x for x in item['value'].splitlines() if 'imap-o1-r027-cap40-20261023' not in x]
   if add:lines.append(line)
   if lines:new.append({'key':'ssh-keys','value':'\n'.join(lines)})
   found=True
  else:new.append(item)
 if add and not found:new.append({'key':'ssh-keys','value':line})
 r=api('setCommonInstanceMetadata',{'fingerprint':m['fingerprint'],'items':new});(W/('access-open-operation.json' if add else 'access-close-operation.json')).write_text(json.dumps(r,indent=2)+'\n')
 print({'metadataOperation':r['name'],'add':add})
def ssh(cmd,data=None):
 return subprocess.run(['ssh','-F','/dev/null','-i',str(W/'bootstrap'),'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','HostKeyAlias=compute.6713727124463636319','-o','UserKnownHostsFile=/home/chenkuichen/.ssh/google_compute_known_hosts','-o','GlobalKnownHostsFile=/dev/null','-o','ConnectTimeout=12','-o','ClearAllForwardings=yes','chenkuichen@34.80.207.76',cmd],input=data,capture_output=True)
if __name__=='__main__':
 if sys.argv[1] in ['open','close']:change(sys.argv[1]=='open')
 elif sys.argv[1]=='run':
  r=ssh('sudo -n python3 -I -',pathlib.Path(sys.argv[2]).read_bytes());sys.stdout.buffer.write(r.stdout);sys.stderr.buffer.write(r.stderr);sys.exit(r.returncode)
 elif sys.argv[1]=='probe':
  r=ssh('sudo -n id -u');print(r.returncode,r.stdout.decode(),r.stderr.decode());sys.exit(r.returncode)
