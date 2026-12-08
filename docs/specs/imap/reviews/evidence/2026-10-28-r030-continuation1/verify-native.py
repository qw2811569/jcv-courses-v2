from pathlib import Path
import json,hashlib,subprocess,datetime,zoneinfo,fcntl,contextlib,os
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site');NEW='f87b42c5114e9f991b6bd64d077c82c902f4d10591987f8d1bb6885de37d9672';OLD='14e42f490cb19f2cfeff904708b67fa6a6462148a4d62eb7578a708705b01fb7'
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();label=lambda d:datetime.datetime.strptime(d,'%Y-%m-%d').strftime('%Y-%m-%d(%a)')
ns={'__name__':'r030_verification'};exec((B/'bin/imap-admin').read_bytes(),ns)
assert(B/'current').resolve()==B/'releases'/NEW;m=ns['verify_manifest'](B/'current');assert len(m['files'])==1364 and h(B/'current/bundle-manifest.json')=='538203ef9f2bffa99834bb029005704a1dde2d7fb5248f6738980bb4e13b40aa'
r=json.loads((B/'accepted'/NEW/'receipt.json').read_bytes());back=Path(r['backupRoot']);prior=json.loads((back/'approved-bundles.json').read_bytes());prior['bundleSha256'].append(NEW);assert json.loads((B/'approved-bundles.json').read_bytes())==prior
assert h(B/'accepted'/NEW/'bundle.tar')==NEW and h(B/'accepted'/OLD/'bundle.tar')==OLD
inodes={p.name:p.stat().st_ino for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']};assert inodes==r['before']['lockInodes'];assert not(D/'state/publish.lock').exists() and not(D/'state/finmind-budget.lock').exists()
with contextlib.ExitStack() as stack:
 for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']:
  f=stack.enter_context(p.open('r+b'));fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
release=json.loads((S/'current/release.json').read_bytes());rid=release['releaseId'];latest=json.loads((D/'runs/latest.json').read_bytes());counter=json.loads((D/'state/finmind-calls.json').read_bytes());status=json.loads((S/'status.json').read_bytes());full=(back/'full-result.json').exists()
out={'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'programSha256':NEW,'manifestEntriesVerified':len(m['files']),'manifestSha256':h(B/'current/bundle-manifest.json'),'approvedAppendOnly':True,'candidateAndRollbackAcceptedTarExact':True,'flockInodes':inodes,'flocksAcquireReleased':True,'releaseId':rid,'marketTradeDateLabel':label(release['marketTradeDate']),'scope':release['scope'],'counter':counter,'fullAttempted':full,'siteStatus':status['status'],'statusReason':status.get('reasonCode'),'run':{'scope':latest.get('scope'),'dateLabel':latest.get('dateLabel'),'reasonCode':latest.get('reasonCode'),'status':latest.get('status'),'finmind':latest.get('finmind')}}
assert subprocess.check_output(['systemctl','show','jcv-imap.service','--property=TimeoutStartUSec'],text=True)=='TimeoutStartUSec=30min\n';assert counter['limit']==40 and counter['calls']<=40
for name,row in release['files'].items():
 p=S/'current'/name;assert h(p)==row['sha256'] and p.stat().st_size==row['bytes']
out['publicPayloadBytesVerified']=True
if full:
 result=json.loads((back/'full-result.json').read_bytes());out['fullSystemctlExit']=result['systemctlExit'];added=sorted(set(p.name for p in (D/'runs/attempts').glob('*.json'))-set(r['before']['attemptFiles']));out['addedAttemptFiles']=added
 assert len(added)==2 and all(latest['attemptId'] in a for a in added)
 out['attempts']={phase:json.loads((D/'runs/attempts'/(latest['attemptId']+'-'+phase+'.json')).read_bytes()) for phase in ['start','finish']}
 if result['systemctlExit']==0:
  assert release['scope']=='full' and release['marketTradeDate']==release['fullMarketTradeDate']=='2026-10-27' and latest['dateLabel']=='2026-10-27(Tue)' and latest['scope']=='full' and latest['releaseId']==rid and rid!=r['before']['release']['releaseId']
  assert status['activeReleaseId']==rid and status['status']=='normal'
  internal=json.loads((D/'manifests'/(rid+'.json')).read_bytes());expected={r['path']:r['sha256']for r in m['files']};assert internal['codeClosure'] and all(expected.get(p)==sha and h(B/'current'/p)==sha for p,sha in internal['codeClosure'].items());out['codeClosureExact']=True;out['gates']=internal['gates']
  stocks=json.loads((S/'current/data/stocks.json').read_bytes());assert stocks['tradeDate']=='2026-10-27';s8908=next(s for s in stocks['stocks']if s['code']=='8908');assert s8908['market']=='TWSE' and s8908['dateLabel']=='2026-10-27(Tue)' and all(v['ownBenchmark']=='TWSE'for v in s8908['windows'].values());out['stock8908']={'market':'TWSE','dateLabel':'2026-10-27(Tue)','ownBenchmarks':{k:v['ownBenchmark']for k,v in s8908['windows'].items()}}
  inputs=json.loads((D/'calculations'/rid/'inputs.json').read_bytes());s2249=next(s for s in inputs['market']['stocks']if s['code']=='2249');assert s2249['market']=='TPEx' and s2249['date']=='2026-10-27';out['stock2249']={'market':'TPEx','dateLabel':label(s2249['date']),'priceExceptionEventsThisRun':[{'kind':e['kind'],'dateLabel':label(e['date']),'url':e.get('url'),'rawSha256':e.get('rawSha256')}for e in inputs['market']['events']if e.get('code')=='2249' and e['kind']=='price-exception']};out['marketEventKinds']=sorted(set(e['kind']for e in inputs['market']['events']));out['status']='PASS_FULL_NATIVE_READBACK'
 else:out['status']='STATIC_INSTALLED_FULL_REJECTED'
else:
 assert release==r['before']['release'] and latest==r['before']['latest'] and counter==r['before']['counter'];out['status']='PASS_STATIC_NATIVE_READBACK'
print(json.dumps(out,ensure_ascii=False,indent=2))
