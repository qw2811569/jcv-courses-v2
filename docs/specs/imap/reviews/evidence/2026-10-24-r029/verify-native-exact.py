from pathlib import Path
import json,hashlib,subprocess,datetime,zoneinfo,os
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site');h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
BACKUP_ROOT='/opt/jcv-imap/backups/r029-listing-20261024T172335';BASELINE_ROOT='/opt/jcv-imap/backups/r029-listing-20261024T170839';back=Path(BACKUP_ROOT);b=json.loads((Path(BASELINE_ROOT)/'baseline.json').read_bytes());receiptFile=back/'deployment.json'if(back/'deployment.json').exists()else back/'deployment-failed.json';r=json.loads(receiptFile.read_bytes());before=r['before'];new=r['tarSha256'];success=r['status']=='DEPLOY_ACCEPTED_FULL_REBUILT';static=r['status']=='STATIC_PROGRAM_INSTALLED_BUDGET_BELOW20';old='25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be'
ns={'__name__':'imap_o1_r029_native_verify'};exec((B/'bin/imap-admin').read_bytes(),ns);m=ns['verify_manifest'](B/'current');assert h(B/'accepted'/old/'bundle.tar')==old
for name,sha in b['protectedSha256'].items():assert h(Path(name))==sha,name
for name,row in b['files'].items():
 if name not in ['/srv/jcv-imap/site/status.json','/opt/jcv-imap/approved-bundles.json']:assert h(Path(name))==row['sha256'],name
approval=(B/'approved-bundles.json').read_bytes();prior=(back/'approved-bundles.json').read_bytes()
if success or static:
 expected=json.loads(prior);expected['bundleSha256'].append(new);assert json.loads(approval)==expected;assert(B/'current').resolve()==B/'releases'/new;assert h(B/'accepted'/new/'bundle.tar')==new
else:assert approval==prior and(B/'current').resolve()==B/'releases'/old
release=json.loads((S/'current/release.json').read_bytes());payload={}
for name,row in release['files'].items():
 p=S/'current'/name;assert h(p)==row['sha256']and p.stat().st_size==row['bytes'];payload[name]=row
if not success:assert release==before['release']
inodes={p.name:p.stat().st_ino for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']};assert inodes==before['lockInodes'];assert not(D/'state/publish.lock').exists()and not(D/'state/finmind-budget.lock').exists()
timeout=subprocess.check_output(['systemctl','show','jcv-imap.service','--property=TimeoutStartUSec'],text=True);assert timeout=='TimeoutStartUSec=30min\n';counter=json.loads((D/'state/finmind-calls.json').read_bytes());assert counter['date']=='2026-10-24'and counter['limit']==40 and before['counter']['calls']<=counter['calls']<=40
latest=json.loads((D/'runs/latest.json').read_bytes());added=sorted(set(p.name for p in (D/'runs/attempts').glob('*.json'))-set(before['attemptFiles']));attempts={}
if r['rebuildCalled']:
 assert len(added)==2 and all(latest['attemptId']in p for p in added);assert latest['dateLabel']=='2026-10-22(Thu)'and latest['scope']=='full';attempts={phase:json.loads((D/'runs/attempts'/(latest['attemptId']+'-'+phase+'.json')).read_bytes())for phase in ['start','finish']}
else:assert not added
print(json.dumps({'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'status':'PASS_NATIVE_FULL_AND_PRESERVATION'if success else'PASS_STATIC_AND_PRESERVATION'if static else'PASS_SAFE_PROGRAM_RESTORED_FULL_REJECTED','program':str((B/'current').resolve()),'manifestSha256':h(B/'current/bundle-manifest.json'),'manifestEntriesVerified':len(m['files']),'approvalAppendOnly':success or static,'approvalBytesRestored':not(success or static),'oldAcceptedTarExact':True,'protectedFilesUnchanged':len(b['protectedSha256']),'unitDropinTimerBytesUnchanged':True,'timeout':timeout.strip(),'release':release,'publicPayloadBytesVerified':payload,'lockInodesUnchanged':inodes,'counterBefore':before['counter'],'counterAfter':counter,'counterNotReset':True,'addedAttempts':added,'oneFullOnly':r['rebuildCalled']and len(added)==2,'attempts':attempts,'secondRebuildCalled':False},ensure_ascii=False,indent=2))
