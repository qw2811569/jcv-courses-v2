from pathlib import Path
import json, hashlib, subprocess, datetime, zoneinfo, os, urllib.request
B=Path('/opt/jcv-imap'); D=Path('/var/lib/jcv-imap'); S=Path('/srv/jcv-imap/site')
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def run(*args):
 r=subprocess.run(args,capture_output=True,text=True,timeout=30)
 return {'rc':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
def read(p):return json.loads(p.read_bytes())
def label(d):return datetime.date.fromisoformat(d).strftime('%Y-%m-%d(%a)')
def meta(p):
 req=urllib.request.Request('http://metadata.google.internal/computeMetadata/v1/'+p,headers={'Metadata-Flavor':'Google'})
 return urllib.request.urlopen(req,timeout=10).read().decode()
out={'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'instanceId':meta('instance/id'),'projectId':meta('project/project-id')}
assert out['instanceId']=='6713727124463636319' and out['projectId']=='jcv-dev-joyce-20260605'
out['program']=str((B/'current').resolve());out['manifestSha256']=h(B/'current/bundle-manifest.json')
m=read(B/'current/bundle-manifest.json');out['sourceCommit']=m['sourceCommit']
out['manifestEntryCount']=len(m['files']);out['manifestMismatches']=[]
for row in m['files']:
 p=B/'current'/row['path']
 if not p.is_file() or p.stat().st_size!=row['bytes'] or h(p)!=row['sha256']:out['manifestMismatches'].append(row['path'])
paths=[B/'approved-bundles.json',B/'active-judgment-id',*list((B/'bin').glob('*')),*[Path('/etc/systemd/system')/n for n in ['jcv-imap.service','jcv-imap-watchdog.service','jcv-imap.timer','jcv-imap-watchdog.timer','pm2-chenkuichen.service']],Path('/etc/nginx/snippets/industry-map-location.conf')]
out['files']={str(p):{'sha256':h(p),'bytes':p.stat().st_size}for p in paths if p.is_file()}
out['dropins']={str(p):{'sha256':h(p),'bytes':p.stat().st_size}for p in Path('/etc/systemd/system/jcv-imap.service.d').glob('*.conf')}
out['counter']=read(D/'state/finmind-calls.json');out['counterSha256']=h(D/'state/finmind-calls.json')
out['stateLockNamesTypes']=[{'name':p.name,'type':'directory'if p.is_dir()else'symlink'if p.is_symlink()else'file','inode':p.lstat().st_ino}for p in sorted((D/'state').glob('*'))if 'lock'in p.name]
out['service']=run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec,ActiveState,SubState,Result,MainPID,DropInPaths,InvocationID,ExecMainStatus,ExecMainStartTimestamp,ExecMainExitTimestamp,TriggeredBy')
out['timers']=run('systemctl','show','jcv-imap.timer','jcv-imap-watchdog.timer','--property=ActiveState,UnitFileState,NextElapseUSecRealtime,LastTriggerUSec,TimersCalendar')
out['p2']=run('systemctl','show','pm2-chenkuichen.service','--property=MainPID,NRestarts,ActiveState')
out['p2Health']=run('curl','-sS','--max-time','10','-o','/dev/null','-w','%{http_code}','http://127.0.0.1:9527/api/health')
out['watchdog']=run('systemctl','show','jcv-imap-watchdog.service','--property=ActiveState,SubState,Result,ExecMainStatus,MainPID,InvocationID,ExecMainStartTimestamp,ExecMainExitTimestamp')
out['journal']={}
for unit in ['jcv-imap.service','jcv-imap.timer','jcv-imap-watchdog.service']:
 r=run('journalctl','--all','--no-pager','-n','150','-o','json','--since','2026-10-28 10:29:00 UTC','-u',unit)
 entries=[]
 for line in r['stdout'].splitlines():
  row=json.loads(line);at=datetime.datetime.fromtimestamp(int(row['__REALTIME_TIMESTAMP'])/1000000,datetime.timezone.utc).astimezone(zoneinfo.ZoneInfo('Asia/Taipei'))
  entries.append({'at':at.strftime('%Y-%m-%d(%a) %H:%M:%S.%f %z'),'invocationId':row.get('_SYSTEMD_INVOCATION_ID'),'message':bytes(row['MESSAGE']).decode(errors='replace')if isinstance(row.get('MESSAGE'),list)else row.get('MESSAGE')})
 out['journal'][unit]={'rc':r['rc'],'stderr':r['stderr'],'entries':entries}
latest=read(D/'runs/latest.json');out['attemptLatest']=latest
aid=latest.get('attemptId');out['attempts']={}
if aid:
 for phase in ['start','finish']:
  p=D/'runs/attempts'/(aid+'-'+phase+'.json')
  if p.is_file():out['attempts'][phase]={'bytes':p.stat().st_size,'sha256':h(p),'data':read(p),'raw':p.read_text()}
out['status']=read(S/'status.json');out['statusRaw']=(S/'status.json').read_text();release=read(S/'current/release.json');out['release']=release
out['releaseDateLabel']=label(release['marketTradeDate']);out['fullDateLabel']=label(release['fullMarketTradeDate'])
out['publicFiles']={}
for name,row in release['files'].items():
 p=S/'current'/name;out['publicFiles'][name]={'bytes':p.stat().st_size,'sha256':h(p),'matches':p.stat().st_size==row['bytes']and h(p)==row['sha256']}
out['readerNativePacket']={'bytes':(S/'current/packet.json').stat().st_size,'sha256':h(S/'current/packet.json')}

out['acceptedTarSha256']=h(B/'accepted'/(B/'current').resolve().name/'bundle.tar')
rid=release['releaseId'];inputs=read(D/'calculations'/rid/'inputs.json');stocks=read(S/'current/data/stocks.json');internal=read(D/'manifests'/(rid+'.json'))
out['historicalReleaseEvidence']={'releaseId':rid,'dataDateLabel':label(release['marketTradeDate']),'gates':internal['gates'],'stocks':[],'priceExceptionEvents2249':[e for e in inputs['market']['events']if e.get('code')=='2249'and e.get('kind')=='price-exception']}
for code in ['8908','2249']:
 row=next(s for s in inputs['market']['stocks']if s['code']==code)
 public=next((s for s in stocks['stocks']if s['code']==code),None)
 out['historicalReleaseEvidence']['stocks'].append({'code':code,'market':row['market'],'dateLabel':label(row['date']),'publicMarket':public.get('market')if public else None,'ownBenchmarks':{k:v['ownBenchmark']for k,v in public['windows'].items()}if public else None})
out['attemptInventoryToday']=[]
for p in sorted((D/'runs/attempts').glob('*.json')):
 a=read(p)
 if a.get('runDate')=='2026-10-28'or a.get('report',{}).get('runDate')=='2026-10-28':
  out['attemptInventoryToday'].append({'name':p.name,'bytes':p.stat().st_size,'sha256':h(p)})
print(json.dumps(out,ensure_ascii=False,indent=2))
