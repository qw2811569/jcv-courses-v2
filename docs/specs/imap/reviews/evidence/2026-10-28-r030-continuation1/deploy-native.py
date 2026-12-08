"""R030 exact candidate static deployment using R029 native primitives. Full is separately gated."""
from pathlib import Path
import json,hashlib,subprocess,datetime,zoneinfo,os,fcntl,contextlib,sys,io,shutil
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site')
NEW='f87b42c5114e9f991b6bd64d077c82c902f4d10591987f8d1bb6885de37d9672';OLD='14e42f490cb19f2cfeff904708b67fa6a6462148a4d62eb7578a708705b01fb7';MAN='538203ef9f2bffa99834bb029005704a1dde2d7fb5248f6738980bb4e13b40aa';SRC='6d09874ca91a5fb326236d14dd1997f5e2ae9dfe';TAR=B/'incoming'/('r030-'+NEW+'.tar');TZ=zoneinfo.ZoneInfo('Asia/Taipei')
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def now():return datetime.datetime.now(TZ)
def label():return now().strftime('%Y-%m-%d(%a) %H:%M:%S %z')
def guard():
 n=now();assert n.date()==datetime.date(2026,10,28) and (12,32)<=(n.hour,n.minute)<(13,0),'OUTSIDE_WINDOW_OR_INSUFFICIENT_RESERVE'
 sec=n.minute*60+n.second;assert min(min(abs(sec-x),3600-abs(sec-x))for x in [300,2100])>120,'WATCHDOG_BLACKOUT'
def run(*a):return subprocess.check_output(a,text=True,timeout=40)
def atomic(p,data):
 tmp=p.with_name(p.name+'.r030-new')
 with tmp.open('xb')as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chmod(tmp,0o644);os.replace(tmp,p)
def snap():
 return {'at':label(),'program':str((B/'current').resolve()),'manifestSha256':h(B/'current/bundle-manifest.json'),'pointers':{str(p):os.readlink(p)if p.is_symlink()else None for p in[B/'current',B/'previous',S/'current',S/'previous']},'counter':json.loads((D/'state/finmind-calls.json').read_bytes()),'counterSha256':h(D/'state/finmind-calls.json'),'latest':json.loads((D/'runs/latest.json').read_bytes()),'release':json.loads((S/'current/release.json').read_bytes()),'attemptFiles':sorted(p.name for p in (D/'runs/attempts').glob('*.json')),'lockInodes':{p.name:p.stat().st_ino for p in[D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']},'service':run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec,ActiveState,Result,MainPID,InvocationID,ExecMainStartTimestamp,ExecMainExitTimestamp')}
import urllib.request
identity={p:urllib.request.urlopen(urllib.request.Request('http://metadata.google.internal/computeMetadata/v1/'+p,headers={'Metadata-Flavor':'Google'}),timeout=10).read().decode()for p in ['project/project-id','instance/name','instance/id']}
assert identity=={'project/project-id':'jcv-dev-joyce-20260605','instance/name':'jcv-dev','instance/id':'6713727124463636319'}
assert run('hostname','-s').strip()=='jcv-dev';guard();assert h(TAR)==NEW;assert h(B/'accepted'/OLD/'bundle.tar')==OLD
assert h(B/'bin/imap-admin')=='0e6de078e2b4a06ebdc16d4e970f7eba922b6af947d240517591f343ec89c577'
assert(B/'current').resolve()==B/'releases'/OLD;assert h(B/'current/bundle-manifest.json')=='fd6f90992d8b24d3dbf65cf02823c2c6268cefb081ab28bf0330672e25a7854c'
assert 'TimeoutStartUSec=30min\n'in run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec')
backup=B/'backups'/('r030-v35-'+now().strftime('%Y%m%dT%H%M%S'));backup.mkdir(mode=0o700)
original=(B/'approved-bundles.json').read_bytes();(backup/'approved-bundles.json').write_bytes(original);os.chmod(backup/'approved-bundles.json',0o600)
ns={'__name__':'imap_o1_r030_native'};exec((B/'bin/imap-admin').read_bytes(),ns);before=None;changed=False;appended=False;receipt={'authorization':'IMAP-R030','startedAt':label(),'sourceCommit':SRC,'tarSha256':NEW,'manifestSha256':MAN,'backupRoot':str(backup),'rebuildCalled':False}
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
   receipt['runFull']=False;receipt['fullBudgetEligible']=remaining>=20;receipt['fullDecision']='SEPARATE_ONCE_AFTER_STATIC_ACCEPTANCE'
   ns['capacity'](NEW);assert not(B/'releases'/NEW).exists();oldstdin=sys.stdin
   with TAR.open('rb')as f:
    sys.stdin=type('Input',(),{'buffer':f})()
    try:unpacked,received=ns['receive'](NEW,'deploy-bundle')
    finally:sys.stdin=oldstdin
   m=ns['verify_manifest'](unpacked);assert m['sourceCommit']==SRC and h(unpacked/'bundle-manifest.json')==MAN
   oldm=ns['verify_manifest'](B/'current');receipt['oldManifestEntries']=len(oldm['files']);receipt['candidateExactManifestVerified']=True
   budget=unpacked/'lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs';assert h(budget)=='d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750'and 'DAILY_LIMIT = 40;'in budget.read_text()
   candidate=B/'releases'/NEW;os.replace(unpacked,candidate)
   for p in [candidate,*candidate.rglob('*')]:
    if not p.is_symlink():os.chmod(p,0o755 if p.is_dir()else 0o644)
   selected=ns['selector']();assert ns['supports_selector'](candidate,selected);ns['approval'](candidate,selected)
   guard();approved=json.loads(original);assert NEW not in approved['bundleSha256'];approved['bundleSha256'].append(NEW);atomic(B/'approved-bundles.json',(json.dumps(approved,ensure_ascii=False,indent=2)+'\n').encode());appended=True;assert ns['approved_program'](NEW)
   ns['atomlink'](candidate,B/'current');changed=True;assert ns['verify_manifest'](candidate)==m
   receipt['installedAt']=label();receipt['installedManifestEntries']=len(m['files']);(backup/'before-rebuild.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
  # Native dispatcher rebuild starts the unchanged unit once. State locks are released.
  receipt['status']='STATIC_PROGRAM_INSTALLED_FULL_PENDING'
  receipt['after']=snap();assert receipt['after']['lockInodes']==before['lockInodes'];assert receipt['after']['manifestSha256']==MAN;receipt['finishedAt']=label()
  accepted=B/'accepted'/NEW;accepted.mkdir(mode=0o700);shutil.copyfile(received,accepted/'bundle.tar');os.chmod(accepted/'bundle.tar',0o600);(accepted/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');os.chmod(accepted/'receipt.json',0o600)
  ns['audit']('o1-r030-v35-install',receipt['status']);(backup/'deployment.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps(receipt,ensure_ascii=False,indent=2))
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
 receipt.update({'status':'DEPLOY_FAILED_SAFE_PROGRAM_RESTORED','finishedAt':label(),'failureClass':type(e).__name__,'failureSummary':{'reasonCode':json.loads((D/'runs/latest.json').read_bytes()).get('reasonCode'),'dateLabel':json.loads((D/'runs/latest.json').read_bytes()).get('dateLabel'),'response':'See immutable attempts, provider-validation state and CAS; arbitrary exception text omitted to avoid credentials'},'after':snap(),'programRestored':str((B/'current').resolve())==str(B/'releases'/OLD),'approvalRestored':(B/'approved-bundles.json').read_bytes()==original,'secondRebuildCalled':False})
 (backup/'deployment-failed.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps(receipt,ensure_ascii=False,indent=2));raise
finally:ns['cleanup']();ns['TEMP_PATHS'].clear()
