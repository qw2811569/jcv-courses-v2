from pathlib import Path
import datetime,json,os,time
out=Path(__file__).resolve().parent;samples=[];since=None;start=time.monotonic()
while True:
 now=time.monotonic();load=os.getloadavg()[0]
 if load>=8:since=None
 elif since is None:since=now
 disk=os.statvfs('/');mem=int(next(row.split()[1] for row in Path('/proc/meminfo').read_text().splitlines() if row.startswith('MemAvailable:')))*1024
 samples.append({'clock':datetime.datetime.now().astimezone().strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'load1':load,'diskAvailable':disk.f_bavail*disk.f_frsize,'memAvailable':mem})
 if disk.f_bavail*disk.f_frsize<20*1024**3 or mem<3*1024**3:raise RuntimeError('RESOURCE_GATE')
 if since is not None and now-since>=120:break
 if now-start>=600:raise RuntimeError('LOW_LOAD_ADMISSION_TIMEOUT')
 time.sleep(1)
(out/'low-load-preflight.json').write_text(json.dumps({'status':'PASS','continuousSeconds':120,'samples':samples},indent=2)+'\n');print('LOW_LOAD_120_SECONDS_PASS',min(x['load1'] for x in samples),max(x['load1'] for x in samples))
