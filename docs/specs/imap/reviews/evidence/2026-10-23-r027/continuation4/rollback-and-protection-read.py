import pathlib,json,hashlib,datetime,zoneinfo,subprocess,os
B=pathlib.Path('/opt/jcv-imap');D=pathlib.Path('/var/lib/jcv-imap');S=pathlib.Path('/srv/jcv-imap/site');base=json.loads(pathlib.Path('/opt/jcv-imap/backups/r027-cap40-20261023T122506/baseline.json').read_bytes())
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
for p,sha in base['protectedSha256'].items():assert h(pathlib.Path(p))==sha,p
for p,item in base['files'].items():
 if p!='/opt/jcv-imap/approved-bundles.json' and p!='/srv/jcv-imap/site/status.json':assert h(pathlib.Path(p))==item['sha256'],p
old='9ddea217b28bdc5e28f43d9fe6e81bcc15fc2203e02bf147a27b518ab002b054';new='25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be'
oldtar=B/'accepted'/old/'bundle.tar';assert h(oldtar)==old
assert h(B/'accepted'/new/'bundle.tar')==new
assert h(B/'releases'/old/'bundle-manifest.json')=='79c7f8a8e020a565c4351c17aceea3077d914a5513dba0f7b819642e21d453a4'
prior=json.loads(base['files']['/opt/jcv-imap/approved-bundles.json']['text']);after=json.loads((B/'approved-bundles.json').read_bytes());expected=json.loads(json.dumps(prior));expected['bundleSha256'].append(new);assert after==expected
assert (B/'current').resolve()==B/'releases'/new
assert not (D/'state/publish.lock').exists()and not (D/'state/finmind-budget.lock').exists()
print(json.dumps({'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'program':str((B/'current').resolve()),'rollbackTarSha256':h(oldtar),'acceptedNewTarSha256':h(B/'accepted'/new/'bundle.tar'),'oldReleasePresent':True,'approvalExactAppendOnly':True,'protectedHelpersUnitsTimersNginxUnchanged':True,'protectedFiles':len(base['protectedSha256']),'dropinUnchanged':True,'legacyLocksAbsent':True,'bootId':pathlib.Path('/proc/sys/kernel/random/boot_id').read_text().strip(),'counter':json.loads((D/'state/finmind-calls.json').read_bytes())},indent=2))
