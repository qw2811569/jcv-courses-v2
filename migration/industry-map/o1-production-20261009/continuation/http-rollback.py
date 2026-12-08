import pathlib,json,urllib.request,urllib.error,hashlib,time,subprocess
from datetime import datetime
from zoneinfo import ZoneInfo
base=pathlib.Path('/opt/jcv-imap');site=pathlib.Path('/etc/nginx/sites-enabled/jcv-dev.conf').resolve();line='  include /etc/nginx/snippets/industry-map-location.conf;\n'
def probe(path):
 r=subprocess.run(['curl','--path-as-is','--max-time','15','-sS','-D','-','-o','/dev/null','https://34-80-207-76.sslip.io'+path],capture_output=True,text=True,check=True)
 headers=r.stdout.splitlines();return {'path':path,'http':int(headers[0].split()[1]),'headers':[h for h in headers if h.lower().startswith(('www-authenticate:','cache-control:'))]}
paths=['/industry-map/','/industry-map/current/','/industry-map/status.json','/industry-map/raw/','/industry-map/../','/industry-map/%2e%2e/','/industry-map/releases/','/industry-map/.git','/industry-map/current/.env','/industry-map/current/../../etc/passwd','/invest-class/materials/course-hub.html','/agent-bridge/api/health','/healthz','/']
report={'at':datetime.now(ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S%z'),'beforeRollback':[probe(p) for p in paths]}
old=site.read_text()
if old.count(line)!=1:raise RuntimeError('IMAP_INCLUDE_COUNT')
started=time.monotonic()
try:
 site.write_text(old.replace(line,''))
 subprocess.run(['nginx','-t'],check=True);subprocess.run(['systemctl','reload','nginx'],check=True)
 time.sleep(.3)
 report['removedRoute']=probe('/industry-map/status.json')
 report['removalReadback']=subprocess.run(['nginx','-T'],capture_output=True,text=True,check=True).stdout.count(line.strip())==0
finally:
 # Merge only the IMAP line back into current bytes, preserving any adjacent edit.
 current=site.read_text();anchor='  include /etc/nginx/snippets/podcast-cron-location.conf;\n'
 if line not in current:
  if current.count(anchor)!=1:raise RuntimeError('RESTORE_ANCHOR')
  site.write_text(current.replace(anchor,anchor+line))
 subprocess.run(['nginx','-t'],check=True);subprocess.run(['systemctl','reload','nginx'],check=True)
 time.sleep(.3)
report['restoredRoute']=probe('/industry-map/status.json');report['elapsedSeconds']=round(time.monotonic()-started,3);report['within60Seconds']=report['elapsedSeconds']<=60;report['siteConfigurationRestored']=site.read_text()==old
report['afterRollback']=[probe(p) for p in ['/invest-class/materials/course-hub.html','/agent-bridge/api/health','/healthz','/']]
(base/'http-rollback-receipt.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False))
