"""R029 one reviewed archive; native dispatcher gates; one conditional full. No helper rewrite."""
from pathlib import Path
import json,hashlib,subprocess,datetime,zoneinfo,os,fcntl,contextlib,sys,io,shutil
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site')
NEW='14e42f490cb19f2cfeff904708b67fa6a6462148a4d62eb7578a708705b01fb7';OLD='25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be';MAN='fd6f90992d8b24d3dbf65cf02823c2c6268cefb081ab28bf0330672e25a7854c';SRC='9138b82c3ed81d5614b67a419f920c18438b4c31';TAR=B/'incoming'/('r029-'+NEW+'.tar');TZ=zoneinfo.ZoneInfo('Asia/Taipei')
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def now():return datetime.datetime.now(TZ)
def label():return now().strftime('%Y-%m-%d(%a) %H:%M:%S %z')
def guard():
 n=now();assert n.date()==datetime.date(2026,10,24) and (17,0)<=(n.hour,n.minute)<(20,0),'OUTSIDE_WINDOW_OR_INSUFFICIENT_RESERVE'
 sec=n.minute*60+n.second;assert min(min(abs(sec-x),3600-abs(sec-x))for x in [300,2100])>120,'WATCHDOG_BLACKOUT'
def run(*a):return subprocess.check_output(a,text=True,timeout=40)
def atomic(p,data):
 tmp=p.with_name(p.name+'.r029-new')
 with tmp.open('xb')as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chmod(tmp,0o644);os.replace(tmp,p)
def snap():
 return {'at':label(),'program':str((B/'current').resolve()),'manifestSha256':h(B/'current/bundle-manifest.json'),'pointers':{str(p):os.readlink(p)if p.is_symlink()else None for p in[B/'current',B/'previous',S/'current',S/'previous']},'counter':json.loads((D/'state/finmind-calls.json').read_bytes()),'counterSha256':h(D/'state/finmind-calls.json'),'latest':json.loads((D/'runs/latest.json').read_bytes()),'release':json.loads((S/'current/release.json').read_bytes()),'attemptFiles':sorted(p.name for p in (D/'runs/attempts').glob('*.json')),'lockInodes':{p.name:p.stat().st_ino for p in[D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']},'service':run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec,ActiveState,Result,MainPID,InvocationID,ExecMainStartTimestamp,ExecMainExitTimestamp')}
import urllib.request
identity={p:urllib.request.urlopen(urllib.request.Request('http://metadata.google.internal/computeMetadata/v1/'+p,headers={'Metadata-Flavor':'Google'}),timeout=10).read().decode()for p in ['project/project-id','instance/name','instance/id']}
assert identity=={'project/project-id':'jcv-dev-joyce-20260605','instance/name':'jcv-dev','instance/id':'6713727124463636319'}
assert run('hostname','-s').strip()=='jcv-dev';guard();assert h(TAR)==NEW;assert h(B/'accepted'/OLD/'bundle.tar')==OLD
assert h(B/'bin/imap-admin')=='0e6de078e2b4a06ebdc16d4e970f7eba922b6af947d240517591f343ec89c577'
assert(B/'current').resolve()==B/'releases'/OLD;assert h(B/'current/bundle-manifest.json')=='47c7a9a5dcfcee552714c6e04414ceb1ddcb58d6fb6e7f4c503126b8d9c5306b'
assert 'TimeoutStartUSec=30min\n'in run('systemctl','show','jcv-imap.service','--property=TimeoutStartUSec')
backup=B/'backups'/('r029-listing-'+now().strftime('%Y%m%dT%H%M%S'));backup.mkdir(mode=0o700)
original=(B/'approved-bundles.json').read_bytes();(backup/'approved-bundles.json').write_bytes(original);os.chmod(backup/'approved-bundles.json',0o600)
ns={'__name__':'imap_o1_r029_native'};exec((B/'bin/imap-admin').read_bytes(),ns);before=None;changed=False;appended=False;receipt={'authorization':'IMAP-R029','startedAt':label(),'sourceCommit':SRC,'tarSha256':NEW,'manifestSha256':MAN,'backupRoot':str(backup),'rebuildCalled':False}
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
   allowed={'lecture/新手投資講座/industry-map/'+x for x in ['pipeline/calendar.mjs','pipeline/run-live.mjs','research/calendar/2026.json','schema/calendar-v1.schema.json','pipeline/market-ingest.mjs']}
   oldm=ns['verify_manifest'](B/'current');oldfiles={r['path']:r for r in oldm['files']};newfiles={r['path']:r for r in m['files']};assert oldfiles.keys()==newfiles.keys();assert {p for p in oldfiles if oldfiles[p]!=newfiles[p]}==allowed,'UNREVIEWED_PAYLOAD_DIFF'
   for name,row in oldfiles.items():
    if name not in allowed:assert h(unpacked/name)==h(B/'current'/name),name
   receipt['nativePayloadDiffOnlyCalendarAndListingFiles']=True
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
   verifyOutput=io.StringIO()
   with contextlib.redirect_stdout(verifyOutput):exec("from pathlib import Path\nimport json,hashlib,datetime,zoneinfo,subprocess,os\nB=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site');NEW='14e42f490cb19f2cfeff904708b67fa6a6462148a4d62eb7578a708705b01fb7';MAN='fd6f90992d8b24d3dbf65cf02823c2c6268cefb081ab28bf0330672e25a7854c';h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();report={'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z')}\nassert (B/'current').resolve()==B/'releases'/NEW and h(B/'current/bundle-manifest.json')==MAN\nns={'__name__':'imap_o1_r029_verify'};exec((B/'bin/imap-admin').read_bytes(),ns);manifest=ns['verify_manifest'](B/'current');report['manifestEntries']=len(manifest['files'])\nrelease=json.loads((S/'current/release.json').read_bytes());report['release']=release;rid=release['releaseId'];latest=json.loads((D/'runs/latest.json').read_bytes());report['latest']=latest\nassert release['scope']=='full'and release['marketTradeDate']==release['fullMarketTradeDate']=='2026-10-22'and latest['scope']=='full'and latest['date']=='2026-10-22'and latest['releaseId']==rid\ninternal=json.loads((D/'manifests'/(rid+'.json')).read_bytes());assert internal['releaseId']==rid and internal['scope']=='full'and internal['marketTradeDate']=='2026-10-22';report['internalManifest']={'sha256':h(D/'manifests'/(rid+'.json')),'gates':internal['gates'],'codeClosureEntries':len(internal['codeClosure'])}\nexpected={r['path']:r['sha256']for r in manifest['files']};closure=internal['codeClosure'];assert closure and all(expected.get(p)==sha and h(B/'current'/p)==sha for p,sha in closure.items());report['codeClosureExact']=True\nfiles={}\nfor name,row in release['files'].items():\n p=S/'current'/name;assert h(p)==row['sha256']and p.stat().st_size==row['bytes'];files[name]=row\nreport['publicBytesVerified']=files\nstocks=json.loads((S/'current/data/stocks.json').read_bytes());assert stocks['tradeDate']=='2026-10-22';row=next(s for s in stocks['stocks']if s['code']=='8908');assert row['market']=='TWSE'and row['date']=='2026-10-22'and row['dateLabel']=='2026-10-22(Thu)'and all(w['ownBenchmark']=='TWSE'for w in row['windows'].values())\ninputs=json.loads((D/'calculations'/rid/'inputs.json').read_bytes());market=inputs['market'];sourceStock=next(s for s in market['stocks']if s['code']=='8908');assert sourceStock['market']=='TWSE';transfer=[e for e in market['events']if e['kind']=='market-transfer'and e['code']=='8908'];assert len(transfer)==1 and transfer[0]['record']['fromMarket']=='TPEx'and transfer[0]['record']['toMarket']=='TWSE'\nreport['stock8908']={'code':'8908','market':row['market'],'dateLabel':row['dateLabel'],'benchmarkByWindow':{k:v['ownBenchmark']for k,v in row['windows'].items()},'transferDateLabel':datetime.datetime.strptime(transfer[0]['date'],'%Y-%m-%d').strftime('%Y-%m-%d(%a)'),'officialTransferUrl':transfer[0]['url'],'officialTransferRawSha256':transfer[0]['rawSha256']}\nreport['inputCalendarSha256']=internal['inputs']['calendarSha256'];assert inputs['calendar']['extraClosures'][0]['date']=='2026-10-23';report['dataDateLabel']='2026-10-22(Thu)'\nstock2249=next(s for s in market['stocks']if s['code']=='2249');assert stock2249['market']=='TPEx'and stock2249['date']=='2026-10-22'\nevents=[e for e in market['events']if e['kind']=='price-exception'and e['code']=='2249'];assert len(events)==1;e=events[0]\nassert e['date']=='2026-10-22'and e['url']=='https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O'\nassert hashlib.sha256(e['sourceBytes'].encode()).hexdigest()==e['rawSha256']==market['source']['rawSha256']['universe-TPEx']\nrecords=json.loads(e['sourceBytes']);records=records if isinstance(records,list)else records['data'];assert e['record']in records\nassert str(e['record']['SecuritiesCompanyCode'])=='2249'and str(e['record']['DateOfListing'])=='20261022'\nadded=[a for a in market['universe']['added']if a['code']=='2249'];assert len(added)==1 and added[0]['kind']=='listing'and added[0]['sourceBytes']==e['sourceBytes']and added[0]['rawSha256']==e['rawSha256']and added[0]['record']==e['record']\nreport['stock2249']={'code':'2249','market':'TPEx','dateLabel':'2026-10-22(Thu)','eventKind':'price-exception','officialUrl':e['url'],'officialRawSha256':e['rawSha256'],'sourceBytesSha256Exact':True,'officialRecord':e['record'],'listingReceiptExact':True,'eventPreservedInNewFullInputs':True}\nstatus=json.loads((S/'status.json').read_bytes());assert status['activeReleaseId']==rid and status['status']=='normal'and status['nextExpectedAt']=='2026-10-27T19:30:00+08:00';report['status']=status\ncounter=json.loads((D/'state/finmind-calls.json').read_bytes());assert counter['date']=='2026-10-24'and counter['limit']==40 and counter['calls']<=40;report['counter']=counter\nattempt=latest['attemptId'];report['attempts']={phase:json.loads((D/'runs/attempts'/(attempt+'-'+phase+'.json')).read_bytes())for phase in ['start','finish']};assert report['attempts']['finish']['report']['releaseId']==rid\nreport['kernelFlocks']={p.name:{'inode':p.stat().st_ino,'regularFile':p.is_file(),'symlink':p.is_symlink()}for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']};assert all(r['regularFile']and not r['symlink']for r in report['kernelFlocks'].values());assert not(D/'state/publish.lock').exists()and not(D/'state/finmind-budget.lock').exists()\nreport['effectiveTimeout']=subprocess.check_output(['systemctl','show','jcv-imap.service','--property=TimeoutStartUSec'],text=True);assert 'TimeoutStartUSec=30min\\n'in report['effectiveTimeout'];report['verification']='PASS_FULL_DATE_8908_MANIFEST_BYTES_CODE_AND_COUNTER'\nprint(json.dumps(report,ensure_ascii=False,indent=2))\n",{'__name__':'imap_r029_native_full_readback'})
   receipt['fullVerification']=json.loads(verifyOutput.getvalue());(backup/'full-verification.json').write_text(json.dumps(receipt['fullVerification'],ensure_ascii=False,indent=2)+'\n')
   receipt['status']='DEPLOY_ACCEPTED_FULL_REBUILT'
  else:receipt['status']='STATIC_PROGRAM_INSTALLED_BUDGET_BELOW20'
  receipt['after']=snap();assert receipt['after']['lockInodes']==before['lockInodes'];assert receipt['after']['manifestSha256']==MAN;receipt['finishedAt']=label()
  accepted=B/'accepted'/NEW;accepted.mkdir(mode=0o700);shutil.copyfile(received,accepted/'bundle.tar');os.chmod(accepted/'bundle.tar',0o600);(accepted/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');os.chmod(accepted/'receipt.json',0o600)
  ns['audit']('o1-r029-listing-install',receipt['status']);(backup/'deployment.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps(receipt,ensure_ascii=False,indent=2))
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
