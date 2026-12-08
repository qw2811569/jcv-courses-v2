"""R028 one reviewed archive; native dispatcher gates; one conditional full. No helper rewrite."""
from pathlib import Path
import json,hashlib,subprocess,datetime,zoneinfo,os,fcntl,contextlib,sys,io,shutil
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site')
NEW='f470f5cc2c620dcc2c48606348a0c35151ea211ae99e148d1ef0c3cc8011ad4c';OLD='25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be';MAN='7eb1e4ec41298b10ccbaeeb3bc4999f89a5e67e8096080eadb2cc941c459d201';SRC='63cf35c2dd2deabe76a4b20931625376c0e0d898';TAR=B/'incoming'/('r028-'+NEW+'.tar');TZ=zoneinfo.ZoneInfo('Asia/Taipei')
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def now():return datetime.datetime.now(TZ)
def label():return now().strftime('%Y-%m-%d(%a) %H:%M:%S %z')
def guard():
 n=now();assert n.date()==datetime.date(2026,10,24) and (10,20)<=(n.hour,n.minute)<(13,25),'OUTSIDE_WINDOW_OR_INSUFFICIENT_RESERVE'
 sec=n.minute*60+n.second;assert min(min(abs(sec-x),3600-abs(sec-x))for x in [300,2100])>120,'WATCHDOG_BLACKOUT'
def run(*a):return subprocess.check_output(a,text=True,timeout=40)
def atomic(p,data):
 tmp=p.with_name(p.name+'.r028-new')
 with tmp.open('xb')as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chmod(tmp,0o644);os.replace(tmp,p)
def snap():
 return {'at':label(),'program':str((B/'current').resolve()),'manifestSha256':h(B/'current/bundle-manifest.json'),'pointers':{str(p):os.readlink(p)if p.is_symlink()else None for p in[B/'current',B/'previous',S/'current',S/'previous']},'counter':json.loads((D/'state/finmind-calls.json').read_bytes()),'counterSha256':h(D/'state/finmind-calls.json'),'latest':json.loads((D/'runs/latest.json').read_bytes()),'release':json.loads((S/'current/release.json').read_bytes()),'attemptFiles':sorted(p.name for p in (D/'runs/attempts').glob('*.json')),'lockInodes':{p.name:p.stat().st_ino for p in[D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']},'service':run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec,ActiveState,Result,MainPID,InvocationID,ExecMainStartTimestamp,ExecMainExitTimestamp')}
assert run('hostname','-s').strip()=='jcv-dev';guard();assert h(TAR)==NEW;assert h(B/'accepted'/OLD/'bundle.tar')==OLD
assert h(B/'bin/imap-admin')=='0e6de078e2b4a06ebdc16d4e970f7eba922b6af947d240517591f343ec89c577'
assert(B/'current').resolve()==B/'releases'/OLD;assert h(B/'current/bundle-manifest.json')=='47c7a9a5dcfcee552714c6e04414ceb1ddcb58d6fb6e7f4c503126b8d9c5306b'
assert 'TimeoutStartUSec=30min\n'in run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec')
backup=B/'backups'/('r028-calendar-'+now().strftime('%Y%m%dT%H%M%S'));backup.mkdir(mode=0o700)
original=(B/'approved-bundles.json').read_bytes();(backup/'approved-bundles.json').write_bytes(original);os.chmod(backup/'approved-bundles.json',0o600)
ns={'__name__':'imap_o1_r028_native'};exec((B/'bin/imap-admin').read_bytes(),ns);before=None;changed=False;appended=False;receipt={'authorization':'IMAP-R028','startedAt':label(),'sourceCommit':SRC,'tarSha256':NEW,'manifestSha256':MAN,'backupRoot':str(backup),'rebuildCalled':False}
try:
 with (B/'.deployment.lock').open('r+b')as deployment:
  fcntl.flock(deployment,fcntl.LOCK_EX|fcntl.LOCK_NB)
  with contextlib.ExitStack()as stack:
   for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']:
    assert p.is_file()and not p.is_symlink();f=stack.enter_context(p.open('r+b'));fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
   for unit in ['jcv-imap.service','jcv-imap-watchdog.service','jcv-imap-rollback.service']:
    show=run('systemctl','show',unit,'--property=MainPID,ActiveState');assert 'MainPID=0\n'in show and('ActiveState=inactive\n'in show or'ActiveState=failed\n'in show),(unit,show)
   for p in [D/'state/publish.lock',D/'state/finmind-budget.lock']:assert not p.exists()and not p.is_symlink()
   before=snap();receipt['before']=before
   assert before['program']==str(B/'releases'/OLD)
   count=before['counter'];today=now().strftime('%Y-%m-%d');assert count['date']<=today and isinstance(count['calls'],int)and 0<=count['calls']<=40
   used=count['calls']if count['date']==today else 0;remaining=40-used;receipt['dailyBudgetBefore']={'todayLabel':now().strftime('%Y-%m-%d(%a)'),'used':used,'remaining':remaining,'limit':40}
   receipt['runFull']=remaining>=20
   ns['capacity'](NEW);assert not(B/'releases'/NEW).exists();oldstdin=sys.stdin
   with TAR.open('rb')as f:
    sys.stdin=type('Input',(),{'buffer':f})()
    try:unpacked,received=ns['receive'](NEW,'deploy-bundle')
    finally:sys.stdin=oldstdin
   m=ns['verify_manifest'](unpacked);assert m['sourceCommit']==SRC and h(unpacked/'bundle-manifest.json')==MAN
   allowed={'lecture/新手投資講座/industry-map/'+x for x in ['pipeline/calendar.mjs','pipeline/run-live.mjs','research/calendar/2026.json','schema/calendar-v1.schema.json']}
   oldm=ns['verify_manifest'](B/'current');oldfiles={r['path']:r for r in oldm['files']};newfiles={r['path']:r for r in m['files']};assert oldfiles.keys()==newfiles.keys();assert {p for p in oldfiles if oldfiles[p]!=newfiles[p]}==allowed,'UNREVIEWED_PAYLOAD_DIFF'
   for name,row in oldfiles.items():
    if name not in allowed:assert h(unpacked/name)==h(B/'current'/name),name
   receipt['nativePayloadDiffOnlyFourCalendarFiles']=True
   budget=unpacked/'lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs';assert h(budget)=='d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750'and 'DAILY_LIMIT = 40;'in budget.read_text()
   candidate=B/'releases'/NEW;os.replace(unpacked,candidate)
   for p in [candidate,*candidate.rglob('*')]:
    if not p.is_symlink():os.chmod(p,0o755 if p.is_dir()else 0o644)
   selected=ns['selector']();assert ns['supports_selector'](candidate,selected);ns['approval'](candidate,selected)
   guard();approved=json.loads(original);assert NEW not in approved['bundleSha256'];approved['bundleSha256'].append(NEW);atomic(B/'approved-bundles.json',(json.dumps(approved,ensure_ascii=False,indent=2)+'\n').encode());appended=True;assert ns['approved_program'](NEW)
   ns['atomlink'](candidate,B/'current');changed=True;assert ns['verify_manifest'](candidate)==m
   receipt['installedAt']=label();receipt['installedManifestEntries']=len(m['files']);(backup/'before-rebuild.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
  # Native dispatcher rebuild starts the unchanged unit once. State locks are released.
  if receipt['runFull']:
   guard();receipt['rebuildCalled']=True;receipt['rebuildStartedAt']=label();(backup/'rebuild-start.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');ns['rebuild'](selected);ns['permission']()
   latest=json.loads((D/'runs/latest.json').read_bytes());release=json.loads((S/'current/release.json').read_bytes())
   assert latest.get('scope')=='full'and latest.get('date')=='2026-10-22'and latest.get('releaseId')==release['releaseId']and release['scope']=='full'and release['marketTradeDate']=='2026-10-22'and release['fullMarketTradeDate']=='2026-10-22','FULL_ACCEPTANCE_READBACK_MISMATCH'
   receipt['status']='DEPLOY_ACCEPTED_FULL_REBUILT'
  else:receipt['status']='STATIC_PROGRAM_INSTALLED_BUDGET_BELOW20'
  receipt['after']=snap();assert receipt['after']['lockInodes']==before['lockInodes'];assert receipt['after']['manifestSha256']==MAN;receipt['finishedAt']=label()
  accepted=B/'accepted'/NEW;accepted.mkdir(mode=0o700);shutil.copyfile(received,accepted/'bundle.tar');os.chmod(accepted/'bundle.tar',0o600);(accepted/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');os.chmod(accepted/'receipt.json',0o600)
  ns['audit']('o1-r028-calendar-install',receipt['status']);(backup/'deployment.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps(receipt,ensure_ascii=False,indent=2))
except Exception as e:
 # No second rebuild. Preserve all failed attempt/raw/status evidence.
 with (B/'.deployment.lock').open('r+b')as lock:
  fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  with contextlib.ExitStack()as stack:
   for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']:
    f=stack.enter_context(p.open('r+b'));fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
   if changed:ns['atomlink'](B/'releases'/OLD,B/'current')
   if appended:
    current=json.loads((B/'approved-bundles.json').read_bytes());expected=json.loads(original);expected['bundleSha256'].append(NEW);assert current==expected,'APPROVAL_CONCURRENT_DRIFT';atomic(B/'approved-bundles.json',original)
 if before and str((S/'current').resolve())!=str((S/'releases'/before['release']['releaseId']).resolve()):
  ns['run']('/usr/bin/systemctl','start','jcv-imap-rollback.service');ns['permission']();receipt['payloadRollbackCalled']=True
  assert json.loads((S/'current/release.json').read_bytes())['releaseId']==before['release']['releaseId'],'PAYLOAD_RESTORE_MISMATCH'
 receipt.update({'status':'DEPLOY_FAILED_SAFE_PROGRAM_RESTORED','finishedAt':label(),'failureClass':type(e).__name__,'after':snap(),'programRestored':str((B/'current').resolve())==str(B/'releases'/OLD),'approvalRestored':(B/'approved-bundles.json').read_bytes()==original,'secondRebuildCalled':False})
 (backup/'deployment-failed.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps(receipt,ensure_ascii=False,indent=2));raise
finally:ns['cleanup']();ns['TEMP_PATHS'].clear()
