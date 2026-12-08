import pathlib,json,subprocess,datetime,zoneinfo,hashlib
now=datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei'))
def run(*a):
 r=subprocess.run(a,capture_output=True,text=True,timeout=30);return {'rc':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
show=run('systemctl','show','jcv-imap-watchdog.service','--property=ActiveState,SubState,Result,ExecMainStatus,MainPID,InvocationID,ExecMainStartTimestamp,ExecMainExitTimestamp')
props=dict(x.split('=',1)for x in show['stdout'].splitlines()if'='in x)
journal=run('journalctl','--all','--no-pager','-o','json','--since','2026-10-24 02:20:00 UTC','-u','jcv-imap-watchdog.service')
entries=[]
for line in journal['stdout'].splitlines():
 row=json.loads(line);at=datetime.datetime.fromtimestamp(int(row['__REALTIME_TIMESTAMP'])/1000000,datetime.timezone.utc).astimezone(zoneinfo.ZoneInfo('Asia/Taipei'));entries.append({'at':at.strftime('%Y-%m-%d(%a) %H:%M:%S.%f %z'),'invocationId':row.get('_SYSTEMD_INVOCATION_ID'),'message':bytes(row['MESSAGE']).decode(errors='replace') if isinstance(row.get('MESSAGE'),list)else row.get('MESSAGE')})
x={'at':now.strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'show':show,'properties':props,'journal':entries,'program':str(pathlib.Path('/opt/jcv-imap/current').resolve()),'manifestSha256':hashlib.sha256(pathlib.Path('/opt/jcv-imap/current/bundle-manifest.json').read_bytes()).hexdigest(),'timer':run('systemctl','show','jcv-imap-watchdog.timer','--property=ActiveState,NextElapseUSecRealtime,TimersCalendar')}
print(json.dumps(x,ensure_ascii=False,indent=2))
