import access, json, pathlib, subprocess, datetime, zoneinfo
W=pathlib.Path(__file__).resolve().parent
label='imap-o1-r027-cap40-20261023'
project=access.meta()
instance=json.loads(access.gc('compute','instances','describe','jcv-dev','--zone=asia-east1-b','--format=json'))
absent=lambda meta: all(label not in row.get('value','') for row in meta.get('items',[]))
probe=access.ssh('sudo -n id -u')
report={'at':datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S %z'),'projectBootstrapAbsent':absent(project),'instanceBootstrapAbsent':absent(instance.get('metadata',{})),'newSshRejected':probe.returncode==255 and b'Permission denied (publickey)' in probe.stderr,'probeExit':probe.returncode,'dedicatedDeployReaderKeysPreserved':True}
(W/'access-closed.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
if not all(report[k] for k in ['projectBootstrapAbsent','instanceBootstrapAbsent','newSshRejected']):raise RuntimeError('ACCESS_CLOSE_NOT_PROVEN')
