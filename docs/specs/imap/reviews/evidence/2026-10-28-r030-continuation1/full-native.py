from pathlib import Path
import json,subprocess,datetime,zoneinfo,hashlib,fcntl,os,contextlib
B=Path('/opt/jcv-imap');D=Path('/var/lib/jcv-imap');S=Path('/srv/jcv-imap/site');TZ=zoneinfo.ZoneInfo('Asia/Taipei')
NEW='f87b42c5114e9f991b6bd64d077c82c902f4d10591987f8d1bb6885de37d9672'
n=datetime.datetime.now(TZ);assert n.date()==datetime.date(2026,10,28) and (12,37)<=(n.hour,n.minute)<(12,44),'FULL_START_DEADLINE'
sec=n.minute*60+n.second;assert min(min(abs(sec-x),3600-abs(sec-x))for x in [300,2100])>120,'WATCHDOG_BLACKOUT'
assert (B/'current').resolve()==B/'releases'/NEW
receipt=json.loads((B/'accepted'/NEW/'receipt.json').read_bytes());back=Path(receipt['backupRoot']);marker=back/'full-start.json';assert not marker.exists(),'NO_SECOND_FULL'
ns={'__name__':'r030_full_once'};exec((B/'bin/imap-admin').read_bytes(),ns);ns['verify_manifest'](B/'current')
with (B/'.deployment.lock').open('r+b') as lock:
 fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 with contextlib.ExitStack() as stack:
  for p in [D/'state/run.lock',D/'state/publish.flock',D/'state/finmind-budget.flock']:
   f=stack.enter_context(p.open('r+b'));fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
  for unit in ['jcv-imap.service','jcv-imap-watchdog.service','jcv-imap-rollback.service']:
   show=subprocess.check_output(['systemctl','show',unit,'--property=MainPID,ActiveState'],text=True);assert 'MainPID=0\n' in show and ('ActiveState=inactive\n' in show or 'ActiveState=failed\n' in show)
  c=json.loads((D/'state/finmind-calls.json').read_bytes());assert c['limit']==40 and c['date']<=n.strftime('%Y-%m-%d');used=c['calls'] if c['date']==n.strftime('%Y-%m-%d') else 0;assert 40-used>=20
  row={'startedAt':n.strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'dailyUsed':used,'dailyRemaining':40-used,'priorCounter':c,'fullCalls':1,'expectedTradeDateLabel':'2026-10-27(Tue)','priorReleaseId':json.loads((S/'current/release.json').read_bytes())['releaseId']}
  with marker.open('x') as f:json.dump(row,f,ensure_ascii=False,indent=2);f.flush();os.fsync(f.fileno())
 r=subprocess.run(['systemctl','start','jcv-imap.service'],capture_output=True,timeout=1900)
 row['systemctlExit']=r.returncode;row['finishedAt']=datetime.datetime.now(TZ).strftime('%Y-%m-%d(%a) %H:%M:%S %z');row['latest']=json.loads((D/'runs/latest.json').read_bytes());row['counter']=json.loads((D/'state/finmind-calls.json').read_bytes());row['releaseId']=json.loads((S/'current/release.json').read_bytes())['releaseId'];row['status']='FULL_COMMAND_COMPLETED' if r.returncode==0 else 'FULL_COMMAND_FAILED';ns['permission']()
 (back/'full-result.json').write_text(json.dumps(row,ensure_ascii=False,indent=2)+'\n');print(json.dumps(row,ensure_ascii=False,indent=2))
