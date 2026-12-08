import pathlib,subprocess,json,hashlib,datetime,zoneinfo,os
B=pathlib.Path('/opt/jcv-imap');S=pathlib.Path('/srv/jcv-imap/site');ns={'__name__':'imap_o1_r026_native_verify'};exec((B/'bin/imap-admin').read_bytes(),ns)
m=ns['verify_manifest'](B/'current');assert m['sourceCommit']=='c0cf2211b806c2332cd08ba188b6558902c4c884'
assert hashlib.sha256((B/'current/bundle-manifest.json').read_bytes()).hexdigest()=='47c7a9a5dcfcee552714c6e04414ceb1ddcb58d6fb6e7f4c503126b8d9c5306b'
for p in[(B/'current').resolve(),*(B/'current').rglob('*')]:
 if not p.is_symlink():assert p.stat().st_uid==0 and p.stat().st_mode&0o022==0,str(p)
base=json.loads((B/'backups/v34-r026-static-20261022T105343/baseline.json').read_bytes());urls={'imap':'https://34-80-207-76.sslip.io/industry-map/','imapCurrent':'https://34-80-207-76.sslip.io/industry-map/current/','packet':'https://34-80-207-76.sslip.io/industry-map/current/packet.json','font':'https://34-80-207-76.sslip.io/industry-map/current/assets/fonts/InterVariable.woff2','course':'https://34-80-207-76.sslip.io/invest-class/','p2':'http://127.0.0.1:9527/api/health','p1':'http://127.0.0.1:3000/healthz','podcast':'https://34-80-207-76.sslip.io/podcast/'}
http={}
for k,url in urls.items():
 r=subprocess.run(['curl','-ksS','--max-time','12','-w','\n%{http_code}',url],capture_output=True);body,_,code=r.stdout.rpartition(b'\n');http[k]={'rc':r.returncode,'httpStatus':code.decode(),'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest()};assert r.returncode==0 and http[k]['httpStatus']==base['http'][k]['httpStatus'],k
print(json.dumps({'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'status':'PASS_INSTALLED_STATIC_AND_ROUTE_AUTH','sourceCommit':m['sourceCommit'],'manifestFilesVerified':len(m['files']),'rootOwnedReadOnlyFiles':True,'http':http,'browserRun':False},ensure_ascii=False,indent=2))
