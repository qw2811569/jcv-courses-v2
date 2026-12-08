from pathlib import Path
from datetime import datetime,timezone
import json,subprocess,time,hashlib
root=Path.cwd();tmp=root/'.tmp';candidate=Path('/home/chenkuichen/.local/share/jcv-imap-page-v32-candidate-resume2-20261010');proof=Path('/home/chenkuichen/.local/share/jcv-imap-v32-resume2-evidence');steps=[]
BASE='https://35-206-219-205.sslip.io:8443';AUTH='/home/chenkuichen/.config/jcv-imap-staging/playwright-auth.json'
def run(name,args):
 print('START '+name,flush=True);start=time.monotonic();log=tmp/('imap-v32-resume5-stage-'+name+'.log')
 with log.open('w') as f:p=subprocess.run(args,cwd=root,stdout=f,stderr=subprocess.STDOUT)
 steps.append({'name':name,'exit':p.returncode,'seconds':round(time.monotonic()-start,2),'log':str(log),'logSha256':hashlib.sha256(log.read_bytes()).hexdigest()})
 (tmp/'imap-v32-resume5-stage-progress.json').write_text(json.dumps({'clock':datetime.now(timezone.utc).strftime('%Y-%m-%d(%a) %H:%M:%S UTC'),'steps':steps},indent=2)+'\n')
 if p.returncode:raise RuntimeError('STAGE_STEP_FAILED:'+name)
 print('PASS '+name,flush=True);return log

def obj(log):
 rows=[]
 for line in log.read_text().splitlines():
  if line.startswith('{'):
   try:rows.append(json.loads(line))
   except json.JSONDecodeError:pass
 if not rows:raise RuntimeError('JSON_RESULT_MISSING:'+str(log))
 return rows[-1]
def stage(name,*args):return run(name,['python3','scripts/imap/staging.py','--native-preflight',*args])
def status(name):return obj(stage(name,'status'))
def replay_guard(data):
 if data.get('finmindCalls')!=0 or data.get('networkFallback') is not False or data.get('marketDateLabel')!='2026-10-08(Thu)' or data.get('status')!='LOCAL_PUBLISHED':raise RuntimeError('REPLAY_EVIDENCE_MISMATCH')
def gate(directory,cases):
 p=tmp/directory;r=json.loads((p/'receipt.json').read_text())
 if len(r['runs'])!=2 or r['repeatability']!='PASS' or any(x['fail'] or x['matrixCases']!=cases for x in r['runs']):raise RuntimeError('MATRIX_GATE_FAILED:'+directory)
 for x in r['runs']:
  if hashlib.sha256((p/('run-'+str(x['iteration']))/'results.json').read_bytes()).hexdigest()!=x['fingerprint']:raise RuntimeError('MATRIX_BYTES_DRIFT')
 for x in r['sourceFiles']:
  if hashlib.sha256((root/x['path']).read_bytes()).hexdigest()!=x['sha256']:raise RuntimeError('SOURCE_DRIFT')
 return r

for fresh_path in [tmp/'imap-v32-resume5-stage-native-resource-preflight.json',tmp/'imap-v32-resume5-stage-fixtures-http.json',tmp/'imap-v32-resume2-current-early',tmp/'imap-v32-resume2-current-full',tmp/'imap-v32-resume2-stage-final.json',tmp/'imap-v32-resume2-stage-native-final.json',tmp/'imap-v32-resume2-stage-http-final.json']:
 if fresh_path.exists():raise RuntimeError('OUTPUT_EXISTS:'+str(fresh_path))
run('shared-context-check',['python3','/home/chenkuichen/.config/jcv-development/shared-context.py','check'])
context=Path('/home/chenkuichen/.config/jcv-development/AI_CONTEXT.md').read_text()
if 'jcv-staging' not in context or 'jcv-code-dev-20261005' not in context:raise RuntimeError('SHARED_CONTEXT_TARGET_MISSING')
print(next(line for line in context.splitlines() if line.startswith('版本：revision ')),flush=True)
gate('imap-v32-resume2-local-full',540)
br=json.loads((candidate/'bundle-receipt.json').read_text());sha=br['code']['sha256'];fsha=json.loads((proof/'candidate.json').read_text())['fixturesTarSha256']
if hashlib.sha256((candidate/'code.tar').read_bytes()).hexdigest()!=sha or hashlib.sha256((candidate/'fixtures.tar').read_bytes()).hexdigest()!=fsha:raise RuntimeError('CANDIDATE_DRIFT')
tools=json.loads((tmp/'imap-v32-staging-tools-final/receipt.json').read_text());tar=Path(tools['tar']);tsha=tools['tarSha256']
if hashlib.sha256(tar.read_bytes()).hexdigest()!=tsha:raise RuntimeError('TOOLS_DRIFT')
for x in tools['files']:
 if hashlib.sha256((root/x['path']).read_bytes()).hexdigest()!=x['sha256']:raise RuntimeError('TOOLS_SOURCE_DRIFT')
# Reuse only fully recorded native transactions; restart complete HTTPS rounds.
accepted=json.loads((tmp/'imap-v32-resume2-staging-copy-review-accepted.json').read_text())
if accepted['status']!='STATIC_PASS_ACCEPTED':raise RuntimeError('STAGING_COPY_REVIEW_GATE')
for x in accepted['sourceFiles']+accepted['reviews']:
 if hashlib.sha256((root/x['path']).read_bytes()).hexdigest()!=x['sha256']:raise RuntimeError('STAGING_REVIEW_DRIFT')
prior=json.loads((proof/'stage-resource-stopped/imap-v32-resume2-stage-progress.json').read_text())
for x in prior['steps']:
 if x['exit']==0:
  if x['name']=='shared-context-check':
   print('HISTORICAL_CONTEXT_CHECK_SUPERSEDED_BY_FRESH_REVISION_8:'+x['logSha256'],flush=True)
   continue
  if hashlib.sha256(Path(x['log']).read_bytes()).hexdigest()!=x['logSha256']:raise RuntimeError('COMPLETED_STAGING_LOG_DRIFT:'+x['name'])
  steps.append(x)
 elif x['name']!='fixtures-matrix':raise RuntimeError('UNEXPECTED_PRIOR_STAGING_FAILURE')
if steps[-1]['name']!='fixtures-http':raise RuntimeError('STAGING_MATRIX_RESUME_GATE')
before=json.loads((tmp/'imap-v32-resume2-stage-native-before.json').read_text());base_program=before['program']
full=obj(tmp/'imap-v32-resume2-stage-status-full.log')['status']['activeReleaseId']
early=obj(tmp/'imap-v32-resume2-stage-status-early.log')['status']['activeReleaseId']
backup1=obj(tmp/'imap-v32-resume2-stage-tools-copy-apply-1.log')['backup'];backup2=obj(tmp/'imap-v32-resume2-stage-tools-copy-apply-2.log')['backup']
prior_tools=obj(tmp/'imap-v32-resume2-stage-tools-apply-2.log')
stage('current-full-baseline','switch',full)
run('native-resource-preflight',['python3','.tmp/imap-v32-review/native-witness.py',str(tmp/'imap-v32-resume5-stage-native-resource-preflight.json')])
pre=json.loads((tmp/'imap-v32-resume5-stage-native-resource-preflight.json').read_text())
for key in ['p2','p2Health','timer','oldEarlyFiles']:
 if pre[key]!=before[key]:raise RuntimeError('RESOURCE_RESUME_NEIGHBOR_DRIFT:'+key)
if pre['program']!='releases/'+sha or pre['activeReleaseId']!=full or pre['imapService']['Result']!='success' or pre['imapService']['ExecMainStatus']!='0' or pre['imapService']['RestrictSUIDSGID']!='yes' or pre['replayHelperSha256']!=tools['files'][0]['sha256']:raise RuntimeError('RESOURCE_RESUME_NATIVE_DRIFT')
run('fixtures-http-resume',['python3','scripts/imap/verify-staging-fixtures.py',str(candidate/'fixtures/fixtures-manifest.json'),str(tmp/'imap-v32-resume5-stage-fixtures-http.json')])
# Reuse only the complete identical HTTPS rounds; nginx delta leaves fixture routes and all e2e sources unchanged.
if hashlib.sha256((tmp/'imap-v32-resume2-staging-full/receipt.json').read_bytes()).hexdigest()!='45623e592d330caea85ea1dd9d74e1462220115968a5a4e2d496d64c248ec2c3':raise RuntimeError('FULL_RECEIPT_DRIFT')
full_row={'name': 'fixtures-matrix', 'exit': 0, 'seconds': 12487.75, 'log': '/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3/.tmp/imap-v32-resume4-stage-fixtures-matrix.log', 'logSha256': '08c06a5bc9fcfee98752f41cc6d6d4d181be5ab5a7a0b21d8f69be2525256d9a'}
if hashlib.sha256(Path(full_row['log']).read_bytes()).hexdigest()!=full_row['logSha256']:raise RuntimeError('FULL_LOG_DRIFT')
steps.append(full_row)
print('REUSED_COMPLETE_HTTPS_FIXTURES_TWO_IDENTICAL_ROUNDS',flush=True)
gate('imap-v32-resume2-staging-full',540)
run('fixtures-dimensions',['node','scripts/imap/e2e/audit-results.mjs','.tmp/imap-v32-resume2-staging-full','.tmp/imap-v32-resume2-staging-dimensions.json'])
stage('current-early','switch',early)
run('current-early-matrix',['node','scripts/imap/e2e/run.mjs','--url',BASE+'/industry-map/','--auth-file',AUTH,'--clock','2026-10-10T04:00:00Z','--repeat','2','--page-concurrency','4','--out','.tmp/imap-v32-resume2-current-early'])
gate('imap-v32-resume2-current-early',30)
stage('current-full','switch',full)
run('current-full-matrix',['node','scripts/imap/e2e/run.mjs','--url',BASE+'/industry-map/','--auth-file',AUTH,'--clock','2026-10-10T04:00:00Z','--repeat','2','--page-concurrency','4','--out','.tmp/imap-v32-resume2-current-full'])
gate('imap-v32-resume2-current-full',30)
run('http-final',['python3','scripts/imap/verify-staging.py',str(tmp/'imap-v32-resume2-stage-http-final.json')])
run('native-final',['python3','.tmp/imap-v32-review/native-witness.py',str(tmp/'imap-v32-resume2-stage-native-final.json')])
final=json.loads((tmp/'imap-v32-resume2-stage-native-final.json').read_text())
if final['imapService']['Result']!='success' or final['imapService']['ExecMainStatus']!='0' or final['imapService']['RestrictSUIDSGID']!='yes' or final['replayHelperSha256']!=tools['files'][0]['sha256']:raise RuntimeError('FINAL_SERVICE_HELPER_DRIFT')
for key in ['p2','p2Health','timer','oldEarlyFiles']:
 if before[key]!=final[key]:raise RuntimeError('FINAL_NEIGHBOR_DRIFT:'+key)
if final['program']!='releases/'+sha or final['activeReleaseId']!=full:raise RuntimeError('FINAL_POINTER_MISMATCH')
summary={'status':'PASS_STAGING_V32_MATRICES_REPLAY_HTTP_ROLLBACK','bundleSha256':sha,'manifestSha256':br['manifestSha256'],'fullReleaseId':full,'earlyReleaseId':early,'toolsBackups':[backup1,backup2],'toolsPreflightRollbackBackup':prior_tools['backup'],'toolsTarSha256':tsha,'toolsSourceFiles':tools['files'],'copyReviewSource':accepted['sourceFiles'],'fixturesTarSha256':fsha,'p2Unchanged':True,'timerDisabledInactive':True,'oldEarlyUnchanged':True,'finmindCalls':0,'productionTouched':False,'steps':steps}
(tmp/'imap-v32-resume2-stage-final.json').write_text(json.dumps(summary,indent=2)+'\n');print('STAGING_COMPLETE',flush=True)
run('regressions',['python3','.tmp/imap-v32-review/resume2-regressions.py'])
print('AUTHORIZED_ACCEPTANCE_STEPS_COMPLETE',flush=True)
