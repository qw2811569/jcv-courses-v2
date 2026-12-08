from pathlib import Path
import sys,json,hashlib,datetime,zoneinfo,subprocess,shlex,os
W=Path(__file__).resolve().parent;sys.path.insert(0,str(W));import access
n=datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei'));assert n.date()==datetime.date(2026,10,24)and (17,0)<=(n.hour,n.minute)<(20,0)
sec=n.minute*60+n.second;assert min(min(abs(sec-x),3600-abs(sec-x))for x in [300,2100])>120,'WATCHDOG_BLACKOUT'
run=json.loads((W/'ci-run-final.json').read_bytes());jobs=json.loads((W/'ci-jobs-final.json').read_bytes())['jobs'];assert run['head_sha']=='1a870366a1a13d6c98dde66a94e3ada30fb90dd6'and run['status']=='completed'and run['conclusion']=='success';assert len(jobs)==2 and {j['name']for j in jobs}=={'quick-checks','imap-tests'}and all(j['conclusion']=='success'and j['runner_name']=='jcv-ci-1-p4'and j['runner_id']>0 for j in jobs)
r=json.loads((W/'bundle-receipt.json').read_bytes());tar=Path(r['tarPath']);assert hashlib.sha256(tar.read_bytes()).hexdigest()==r['tarSha256']=='14e42f490cb19f2cfeff904708b67fa6a6462148a4d62eb7578a708705b01fb7'
q=json.loads((W/'quota-before.json').read_bytes());assert q['quotaExit']==0 and q['quota']['remaining']>=300
pi=json.loads((W/'pi-receipt.json').read_bytes());assert pi['status']=='delivered'and pi['workspace']['gitHead']=='c891e188a327764373d882342f2845df42a4b22b';assert hashlib.sha256((W/'pi-review.md').read_bytes()).hexdigest()==pi['files']['write'][0]['outputSha256'];assert 'ACCEPT'in(W/'pi-review.md').read_text()
source=Path('/mnt/data/worktrees/jcv-courses-gdata05');assert subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip()==r['sourceCommit'];assert not subprocess.check_output(['git','-C',str(source),'status','--porcelain'])
for row in pi['files']['read']:assert hashlib.sha256((source/row['path']).read_bytes()).hexdigest()==row['sourceSha256']
remote='/opt/jcv-imap/incoming/r029-'+r['tarSha256']+'.tar';code="import pathlib,sys,hashlib,os,json; p=pathlib.Path("+repr(remote)+"); data=sys.stdin.buffer.read(); assert hashlib.sha256(data).hexdigest()=="+repr(r['tarSha256'])+"; f=p.open('xb'); os.chmod(p,0o600); f.write(data); f.flush(); os.fsync(f.fileno()); f.close(); print(json.dumps({'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':p.stat().st_size}))"
u=access.ssh('sudo -n python3 -I -c '+shlex.quote(code),tar.read_bytes());(W/'upload.json').write_bytes(u.stdout);(W/'upload.stderr').write_bytes(u.stderr);assert u.returncode==0,u.stderr.decode();print({'uploaded':True,'tarSha256':r['tarSha256']},flush=True)
d=access.ssh('sudo -n python3 -I -',(W/'deploy-native.py').read_bytes());(W/'deployment.json').write_bytes(d.stdout);(W/'deployment.stderr').write_bytes(d.stderr)
try:
 out=json.loads(d.stdout);print({'deploymentRc':d.returncode,'status':out['status'],'installedAt':out.get('installedAt'),'rebuildCalled':out.get('rebuildCalled'),'latestReason':out.get('after',{}).get('latest',{}).get('reasonCode'),'latestDateLabel':out.get('after',{}).get('latest',{}).get('dateLabel'),'backupRoot':out.get('backupRoot')},flush=True)
except Exception:print({'deploymentRc':d.returncode,'parseFailed':True,'stdoutBytes':len(d.stdout),'stderrBytes':len(d.stderr)},flush=True)
sys.exit(d.returncode)
