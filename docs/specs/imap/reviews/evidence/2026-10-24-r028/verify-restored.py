from pathlib import Path
import json,hashlib,os,subprocess,datetime,zoneinfo
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site');OLD='25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be';MAN='47c7a9a5dcfcee552714c6e04414ceb1ddcb58d6fb6e7f4c503126b8d9c5306b';NEW='f470f5cc2c620dcc2c48606348a0c35151ea211ae99e148d1ef0c3cc8011ad4c';BACK=Path('/opt/jcv-imap/backups/r028-calendar-20261024T103035');h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();receipt=json.loads((BACK/'deployment-failed.json').read_bytes());before=receipt['before']
base=Path('/opt/jcv-imap/backups/r028-calendar-20261024T102057/baseline.json')
# Locate the one window baseline by the observed preflight timestamp; never choose a later unrelated backup.
if not base.exists():
 candidates=[p for p in (B/'backups').glob('r028-calendar-20261024T*/baseline.json')if json.loads(p.read_bytes())['pointers']['/opt/jcv-imap/current']==before['pointers']['/opt/jcv-imap/current']]
 assert len(candidates)==1;candidates.sort();base=candidates[0]
b=json.loads(base.read_bytes());assert(B/'current').resolve()==B/'releases'/OLD and h(B/'current/bundle-manifest.json')==MAN;assert h(B/'accepted'/OLD/'bundle.tar')==OLD
ns={'__name__':'imap_o1_r028_verify_restored'};exec((B/'bin/imap-admin').read_bytes(),ns);m=ns['verify_manifest'](B/'current');assert m['sourceCommit']=='c0cf2211b806c2332cd08ba188b6558902c4c884'
assert(B/'approved-bundles.json').read_bytes()==(BACK/'approved-bundles.json').read_bytes();assert NEW not in json.loads((B/'approved-bundles.json').read_bytes())['bundleSha256']
for name,sha in b['protectedSha256'].items():assert h(Path(name))==sha,name
for name,row in b['files'].items():
 if name!='/srv/jcv-imap/site/status.json':assert h(Path(name))==row['sha256'],name
release=json.loads((S/'current/release.json').read_bytes());assert release==before['release'];payload={}
for name,row in release['files'].items():
 p=S/'current'/name;assert h(p)==row['sha256']and p.stat().st_size==row['bytes'];payload[name]=row
inodes={p.name:p.stat().st_ino for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']};assert inodes==before['lockInodes'];assert not(D/'state/publish.lock').exists()and not(D/'state/finmind-budget.lock').exists()
props=subprocess.check_output(['systemctl','show','jcv-imap.service','--property=TimeoutStartUSec'],text=True);assert props=='TimeoutStartUSec=30min\n';counter=json.loads((D/'state/finmind-calls.json').read_bytes());assert counter=={'calls':17,'date':'2026-10-24','dateLabel':'2026-10-24(Sat)','limit':40}
latest=json.loads((D/'runs/latest.json').read_bytes());assert latest['attemptId']=='d3dbe5d5-a3f2-4914-be71-964c501e6ecf'and latest['reasonCode']=='G-DATA-05'and latest['dateLabel']=='2026-10-22(Thu)';attempts={phase:json.loads((D/'runs/attempts'/(latest['attemptId']+'-'+phase+'.json')).read_bytes())for phase in ['start','finish']}
nowfiles=set(p.name for p in (D/'runs/attempts').glob('*.json'));added=sorted(nowfiles-set(before['attemptFiles']));assert len(added)==2 and all(latest['attemptId']in p for p in added)
print(json.dumps({'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'status':'PASS_SAFE_PROGRAM_AND_APPROVAL_RESTORED_FULL_NOT_ACCEPTED','program':str((B/'current').resolve()),'manifestSha256':MAN,'manifestEntriesVerified':len(m['files']),'approvalBytesExactRestored':True,'oldAcceptedTarExact':True,'newApprovalAbsent':True,'protectedFilesUnchanged':len(b['protectedSha256']),'unitDropinTimerBytesUnchanged':True,'timeout':props.strip(),'readerReleaseRetained':release,'publicPayloadBytesVerified':payload,'lockInodesUnchanged':inodes,'counter':counter,'addedAttempts':added,'oneFullOnly':True,'attempts':attempts,'sitePointers':{str(p):os.readlink(p)if p.is_symlink()else None for p in [S/'current',S/'previous']},'reasonBoundary':'G-DATA-05 generic failure; no individual row or provider root cause proven; no new full release or8908 publish acceptance'},ensure_ascii=False,indent=2))
