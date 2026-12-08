from pathlib import Path
from datetime import datetime, timezone
import json,hashlib,shutil
root=Path.cwd();tmp=root/'.tmp';review=tmp/'imap-v32-review/resume4-provenance-review'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
side=review/'provenance-sidecar.json';data=json.loads(side.read_text())
final=json.loads((tmp/'imap-v32-resume2-stage-final.json').read_text());reg=json.loads((tmp/'imap-v32-resume2-regressions.json').read_text())
if final['status']!='PASS_STAGING_V32_MATRICES_REPLAY_HTTP_ROLLBACK' or reg['status']!='PASS' or len(reg['results'])!=6:raise RuntimeError('FINAL_GATE')
driver=tmp/'imap-v32-resume6-final-driver.log'
if 'AUTHORIZED_ACCEPTANCE_STEPS_COMPLETE' not in driver.read_text():raise RuntimeError('DRIVER_NOT_COMPLETE')
for item in data['pinnedInputArtifacts']:
 if sha(Path(item['path']))!=item['sha256'] or sha(root/item['pinned'])!=item['sha256']:raise RuntimeError('PINNED_INPUT_DRIFT')
prior=Path(data['historicalProgress']['path']);old=json.loads(prior.read_text())
if sha(prior)!=data['historicalProgress']['sha256']:raise RuntimeError('OLD_PROGRESS_DRIFT')
context=[x for x in old['steps'] if x['name']=='shared-context-check']
if len(context)!=2 or any(x['logSha256']!='31c2d70fc57bfa6889d0a4ba8cc70a046178f8808e07c7fbb70d374e5cc088f3' for x in context):raise RuntimeError('EXACT_SKIPPED_ROW_GATE')
check=tmp/'imap-v32-resume5-stage-shared-context-check.log';fresh=json.loads(check.read_text())
if fresh['revision']!=8 or fresh['stateSha256']!='a697fa6d7e7b12a0de4e3e762444dd2708fd6218509e91d5883629e26dffe1b0':raise RuntimeError('CONTEXT_REVISION_GATE')
replays=[]
for item in old['steps']:
 if (item['name'].startswith('replay-') or item['name'] in ['deploy-1','deploy-final']) and item['exit']==0:
  p=Path(item['log'])
  if sha(p)!=item['logSha256']:raise RuntimeError('REPLAY_LOG_DRIFT')
  objs=[]
  for line in p.read_text().splitlines():
   if line.startswith('{'):
    try:objs.append(json.loads(line))
    except json.JSONDecodeError:pass
  if not objs:raise RuntimeError('REPLAY_OBJECT_MISSING')
  obj=objs[-1]
  if obj.get('finmindCalls')!=0 or obj.get('networkFallback') is not False or obj.get('marketDateLabel')!='2026-10-08(Thu)' or obj.get('status')!='LOCAL_PUBLISHED':raise RuntimeError('REPLAY_FACT_GATE')
  replays.append({'path':str(p),'sha256':sha(p),'result':obj})
if not any('replay-early' in x['path'] for x in replays):raise RuntimeError('EARLY_REPLAY_MISSING')
before=json.loads((tmp/'imap-v32-resume2-stage-native-before.json').read_text());native=json.loads((tmp/'imap-v32-resume6-native-final.json').read_text())
for label,obj in [('before',before),('final',native)]:
 if obj['timer']!={'is-enabled':'disabled','is-active':'inactive'}:raise RuntimeError('TIMER_'+label)
for k in ['p2','p2Health','oldEarlyFiles']:
 if before[k]!=native[k]:raise RuntimeError('NEIGHBOR_DRIFT:'+k)
paths=[tmp/'imap-v32-resume2-stage-final.json',tmp/'imap-v32-resume2-stage-native-final.json',tmp/'imap-v32-resume2-stage-http-final.json',tmp/'imap-v32-resume2-regressions.json',tmp/'imap-v32-resume5-stage-progress.json',tmp/'imap-v32-resume5-stage-native-resource-preflight.json',tmp/'imap-v32-resume5-stage-fixtures-http.json',tmp/'imap-v32-resume6-native-final.json',review.parent/'cache-delta/transaction-final.json',review.parent/'cache-delta/failed-current.json']
for name in ['local-full','staging-full','current-early','current-full']:
 directory=tmp/('imap-v32-resume2-'+name);r=json.loads((directory/'receipt.json').read_text())
 if r['repeatability']!='PASS' or len(r['runs'])!=2 or any(x['fail'] for x in r['runs']):raise RuntimeError('MATRIX_'+name)
 for x in r['runs']:
  p=directory/('run-'+str(x['iteration']))/'results.json'
  if sha(p)!=x['fingerprint']:raise RuntimeError('MATRIX_BYTES')
 paths.append(directory/'receipt.json')
data['finalArtifacts']=[{'path':str(p),'sha256':sha(p)} for p in paths]
data['finalDriverLogSha256']=sha(driver)
data['runtimePostCheck']={'status':'PASS','clockUTC':datetime.now(timezone.utc).strftime('%Y-%m-%d(%a) %H:%M:%S UTC'),'historicalReplayFacts':replays,'timerBefore':before['timer'],'timerFinal':native['timer'],'p2Unchanged':True,'oldEarlyUnchanged':True,'freshContextRevision':8,'freshContextStateSha256':fresh['stateSha256'],'freshContextLogSha256':sha(check),'productionScope':'Actual scripts/imap/staging.py --native-preflight steps target pinned staging only; this check does not use hardcoded productionTouched as evidence; no production operation was issued.'}
data['priorRegressionPin']=json.loads((review/'pinned/regression-prior-pin.json').read_text())
data['priorRegressionRecovery']=json.loads((review/'pinned/regression-prior-recovery.json').read_text())
data['priorRegressionDisclosure']='N65 old imap-charts-tools log opened by current invocation before pinning; old bytes not found in eight bounded task archives. Old summary metadata and four other prior logs preserved; old result not adopted as final regression. New six-suite result requires current driver completion.'
data['supersededResume4Driver']={'path':str(tmp/'imap-v32-resume4-stage-driver.log'),'sha256':sha(tmp/'imap-v32-resume4-stage-driver.log'),'exit':1,'reason':'N64 current cache header failure; fixtures full accepted, current early failed not accepted'}
helper=review.parent/'resume5-staging-current-resume.py'
data['helperSources'].append({'path':str(helper.relative_to(root)),'sha256':sha(helper)})
data['regressionTerminal']={'driver':str(driver),'sha256':sha(driver),'source':str(review.parent/'resume6-regression-terminal.py'),'sourceSha256':sha(review.parent/'resume6-regression-terminal.py'),'previousFailedDriver':str(tmp/'imap-v32-resume5-stage-driver.log'),'previousFailedDriverSha256':sha(tmp/'imap-v32-resume5-stage-driver.log'),'failedRegressionPreservation':str(review.parent/'interaction-delta/failed-regression-preserved.json'),'failedRegressionPreservationSha256':sha(review.parent/'interaction-delta/failed-regression-preserved.json'),'note':'N66 test fixture only; no matrix consumer/source change. New six-suite PASS log SHA validated after full terminal completion.'}
data['cacheCorrection']={'transaction':str(review.parent/'cache-delta/transaction-final.json'),'sha256':sha(review.parent/'cache-delta/transaction-final.json'),'failedCurrent':str(review.parent/'cache-delta/failed-current.json'),'failedCurrentSha256':sha(review.parent/'cache-delta/failed-current.json'),'status':'STATIC_PASS_PLUS_TRUE_APPLY_ROLLBACK_REAPPLY_AND_FINAL_CURRENT_MATRICES'}
http=json.loads((tmp/'imap-v32-resume2-stage-http-final.json').read_text())
for name in ['/industry-map/current/','/industry-map/current/index.html','/industry-map/current/data/stocks.json']:
 if not any(x['path']==name and x['httpStatus']==200 and x['authenticated'] and not x['wrongCredentials'] and x['cacheControl']=='no-store' for x in http['checks']):raise RuntimeError('HTTP_CURRENT_CACHE_POSTCHECK')
data['runtimePostCheck']['currentCacheActualHTTP']='PASS_THREE_MANDATORY_PATHS'
data['status']='PASS_PROVENANCE_POSTCHECK_WITH_DISCLOSED_HISTORICAL_LOSS'
side.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print(data['status'])
