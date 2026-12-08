"""O1 one-time R027 continuation4 static install. Reuse unmodified native gates;
never call main/rebuild or service start. Caller supplies exact pinned tar only."""
import pathlib,json,hashlib,subprocess,datetime,zoneinfo,os,fcntl,sys,shutil,contextlib,stat
B=pathlib.Path('/opt/jcv-imap');D=pathlib.Path('/var/lib/jcv-imap');S=pathlib.Path('/srv/jcv-imap/site')
SHA='25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be'
MAN='47c7a9a5dcfcee552714c6e04414ceb1ddcb58d6fb6e7f4c503126b8d9c5306b'
SRC='c0cf2211b806c2332cd08ba188b6558902c4c884';OLD='9ddea217b28bdc5e28f43d9fe6e81bcc15fc2203e02bf147a27b518ab002b054'
BACKUP=pathlib.Path('/opt/jcv-imap/backups/r027-cap40-20261023T122506');TAR=B/'incoming'/('r027-'+SHA+'.tar')
DROP=pathlib.Path('/etc/systemd/system/jcv-imap.service.d/30-imap-r026-timeout.conf')
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def run(*a):return subprocess.check_output(a,text=True,timeout=40)
def guard():
 now=datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei'))
 if now.date()!=datetime.date(2026,10,23)or(now.hour,now.minute)>=(14,30):raise RuntimeError('WINDOW_EXPIRED')
 sec=now.minute*60+now.second
 if min(min(abs(sec-x),3600-abs(sec-x))for x in[300,2100])<=120:raise RuntimeError('WATCHDOG_BLACKOUT')
 return now.strftime('%Y-%m-%d(%a) %H:%M:%S %z')
def atomfile(p,data,mode=0o644):
 t=p.with_name(p.name+'.r027-new')
 with t.open('xb')as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chmod(t,mode);os.replace(t,p)
def snapshot():
 paths=[B/'current',B/'previous',S/'current',S/'previous']
 return {'pointers':{str(p):os.readlink(p)if p.is_symlink()else None for p in paths},'payload':{str(p):h(p)for p in[S/'status.json',S/'current/index.html',S/'current/packet.json',S/'current/release.json',D/'runs/latest.json',D/'state/finmind-calls.json']},'attempts':sorted(p.name for p in(D/'runs/attempts').glob('*.json')),'locks':{p.name:p.stat().st_ino for p in[D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']}}
assert run('hostname','-s').strip()=='jcv-dev'
start=guard();assert h(TAR)==SHA
base=json.loads((BACKUP/'baseline.json').read_bytes());assert h(B/'bin/imap-admin')=='0e6de078e2b4a06ebdc16d4e970f7eba922b6af947d240517591f343ec89c577'
assert(B/'current').resolve()==B/'releases'/OLD
assert h(B/'current/bundle-manifest.json')=='79c7f8a8e020a565c4351c17aceea3077d914a5513dba0f7b819642e21d453a4'
for name,sha in base['protectedSha256'].items():assert h(pathlib.Path(name))==sha,name
assert DROP.read_bytes()==b'[Service]\nTimeoutStartSec=30min\n','UNEXPECTED_DROPIN'
assert 'TimeoutStartUSec=30min\n' in run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec')
for key,value in base['metadata'].items():
 import urllib.request
 assert urllib.request.urlopen(urllib.request.Request('http://metadata.google.internal/computeMetadata/v1/'+key,headers={'Metadata-Flavor':'Google'})).read().decode()==value
assert base['metadata']=={'project/project-id':'jcv-dev-joyce-20260605','instance/name':'jcv-dev','instance/id':'6713727124463636319'}
originalApproved=(B/'approved-bundles.json').read_bytes();assert h(B/'approved-bundles.json')==base['files'][str(B/'approved-bundles.json')]['sha256']
ns={'__name__':'imap_o1_r027_static_native_gate'};exec((B/'bin/imap-admin').read_bytes(),ns)
changed=False;configChanged=False;dropChanged=False;before=None
with contextlib.ExitStack()as stack:
 for path in[B/'.deployment.lock',D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']:
  assert path.is_file()and not path.is_symlink()
  f=stack.enter_context(path.open('r+b'));fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
 for unit in['jcv-imap.service','jcv-imap-watchdog.service','jcv-imap-rollback.service']:
  show=run('systemctl','show',unit,'--property=ActiveState,MainPID,ControlGroup')
  assert 'MainPID=0\n'in show and('ActiveState=inactive\n'in show or'ActiveState=failed\n'in show),(unit,show)
 for path in[D/'state/publish.lock',D/'state/finmind-budget.lock']:assert not path.exists()and not path.is_symlink(),'LEGACY_LOCK_PRESENT'
 before=snapshot();(BACKUP/'static-before.json').write_text(json.dumps(before,indent=2)+'\n')
 try:
  assert not (B/'releases'/SHA).exists(),'CANDIDATE_ALREADY_PRESENT'
  assert not (B/'accepted'/SHA).exists(),'ACCEPTED_ALREADY_PRESENT'
  ns['capacity'](SHA)
  oldstdin=sys.stdin
  with TAR.open('rb')as f:
   sys.stdin=type('Input',(),{'buffer':f})()
   try:unpacked,received=ns['receive'](SHA,'deploy-bundle')
   finally:sys.stdin=oldstdin
  manifest=ns['verify_manifest'](unpacked)
  assert manifest['sourceCommit']==SRC and h(unpacked/'bundle-manifest.json')==MAN
  candidate=B/'releases'/SHA;assert not candidate.exists();os.replace(unpacked,candidate)
  for p in candidate.rglob('*'):
   if not p.is_symlink():os.chmod(p,0o755 if p.is_dir()else 0o644)
  os.chmod(candidate,0o755)
  oldId=ns['selector']();assert ns['supports_selector'](candidate,oldId)
  ns['approval'](candidate,oldId) # Native approval gate, no publish/no network.
  budget=candidate/'lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs'
  assert h(budget)=='d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750'
  assert 'DAILY_LIMIT = 40;' in budget.read_text()
  packagedBudget={'sha256':h(budget),'limitConstant':40,'importedOrCalled':False}
  guard()
  approved=json.loads(originalApproved);assert SHA not in approved['bundleSha256'];approved['bundleSha256'].append(SHA)
  configChanged=True;atomfile(B/'approved-bundles.json',(json.dumps(approved,ensure_ascii=False,indent=2)+'\n').encode(),stat.S_IMODE((B/'approved-bundles.json').stat().st_mode))
  assert ns['approved_program'](SHA)
  timeout=run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec,DropInPaths')
  assert 'TimeoutStartUSec=30min\n'in timeout,timeout
  guard();changed=True;ns['atomlink'](candidate,B/'current')
  ns['verify_manifest'](candidate);assert h(B/'current/bundle-manifest.json')==MAN
  after=snapshot()
  assert after['payload']==before['payload']and after['attempts']==before['attempts']and after['locks']==before['locks']
  for p in[B/'previous',S/'current',S/'previous']:assert after['pointers'][str(p)]==before['pointers'][str(p)]
  for name,sha in base['protectedSha256'].items():assert h(pathlib.Path(name))==sha,name
  receipt={'status':'STATIC_PROGRAM_INSTALLED_NOT_PUBLISHED','startedAt':start,'finishedAt':guard(),'authorization':'IMAP-R027 continuation4','tarSha256':SHA,'manifestSha256':MAN,'sourceCommit':SRC,'programSwitched':True,'rebuildCalled':False,'pipelineFinmindCalls':0,'packagedBudget':packagedBudget,'timeoutShow':timeout,'before':before,'after':after,'backupRoot':str(BACKUP),'rootHelperUnchanged':True,'siteReleaseRetained':json.loads((S/'current/release.json').read_bytes()),'nsStatus':ns['status']()}
  accepted=B/'accepted'/SHA;accepted.mkdir(mode=0o700);shutil.copyfile(received,accepted/'bundle.tar');os.chmod(accepted/'bundle.tar',0o600)
  (accepted/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');os.chmod(accepted/'receipt.json',0o600)
  (BACKUP/'static-install.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');os.chmod(BACKUP/'static-install.json',0o600)
  ns['audit']('o1-r027-static-install','STATIC_PROGRAM_INSTALLED_NOT_PUBLISHED')
  assert DROP.read_bytes()==b'[Service]\nTimeoutStartSec=30min\n'
  print(json.dumps(receipt,ensure_ascii=False,indent=2))
 except Exception:
  if changed:ns['atomlink'](B/'releases'/OLD,B/'current')
  if configChanged:atomfile(B/'approved-bundles.json',originalApproved,stat.S_IMODE((B/'approved-bundles.json').stat().st_mode))
  failure={'status':'STATIC_INSTALL_FAILED_SAFE_RESTORED','at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'program':str((B/'current').resolve()),'effectiveTimeout':run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec'),'approvalRestored':(B/'approved-bundles.json').read_bytes()==originalApproved}
  (BACKUP/'static-failed.json').write_text(json.dumps(failure,indent=2)+'\n');print(json.dumps(failure));raise
 finally:ns['cleanup']();ns['TEMP_PATHS'].clear()
