import subprocess,pathlib,json,time
base=pathlib.Path(__file__).parent;ssh=['ssh','-i',str(pathlib.Path.home()/'.ssh/jcv-imap-deploy'),'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+str(pathlib.Path.home()/'.ssh/jcv-imap-known-hosts'),'-o','ConnectTimeout=10'];rows=[]
for command in ['bash','cat /etc/passwd','status; bash','sudo /bin/bash','deploy-bundle '+('0'*64)]:
 r=subprocess.run(ssh+['jcv-imap-deploy@34.80.207.76',command],input=b'',capture_output=True,timeout=20);rows.append({'test':command,'exit':r.returncode,'stdout':r.stdout.decode().strip(),'pass':r.returncode==126})
for name,args in [('direct-forward',['-W','127.0.0.1:3000']),('reverse-forward',['-N','-R','0:127.0.0.1:3000','-o','ExitOnForwardFailure=yes'])]:
 r=subprocess.run(ssh+args+['jcv-imap-deploy@34.80.207.76'],capture_output=True,timeout=20);rows.append({'test':name,'exit':r.returncode,'stderr':r.stderr.decode().strip(),'pass':r.returncode==255})
(base/'key-denial-final.json').write_text(json.dumps({'status':'PASS' if all(r['pass'] for r in rows) else 'FAIL','tests':rows},indent=2)+'\n')
if not all(r['pass'] for r in rows):raise RuntimeError('key denial failed')
before=json.loads(subprocess.check_output(['scripts/imap/remote-status.sh']));start=time.monotonic();after=json.loads(subprocess.check_output(['scripts/imap/remote-deploy.sh','--rollback']));elapsed=time.monotonic()-start
receipt={'status':'PASS' if elapsed<=60 and after['siteStatus']['activeReleaseId']==before['siteStatus']['previousReleaseId'] and after['siteStatus']['reasonCode']=='IMAP_ROLLED_BACK' else 'FAIL','elapsedSeconds':round(elapsed,3),'beforeReleaseId':before['siteStatus']['activeReleaseId'],'after':after};(base/'key-rollback-final.json').write_text(json.dumps(receipt,indent=2)+'\n')
if receipt['status']!='PASS':raise RuntimeError('rollback final failed')
subprocess.run(['scripts/imap/remote-sync-judgment.sh','2026-10-09-b',str(base/'judgment-2026-10-09-b.tar')],stdout=(base/'restore-after-rollback-final.json').open('w'),check=True)
print(json.dumps({'denial':'PASS','rollback':receipt['status'],'rollbackSeconds':receipt['elapsedSeconds'],'restored':True}))
