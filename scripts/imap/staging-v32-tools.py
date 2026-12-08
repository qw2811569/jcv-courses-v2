#!/usr/bin/python3 -I
"""Staging-only reversible adapter/fixture-route update; no bundle pointer changes."""
import hashlib,json,os,re,socket,subprocess,sys,tarfile,tempfile,urllib.request,uuid
from pathlib import Path
BASE=Path('/opt/jcv-imap-staging')
SERVER=Path('/etc/nginx/sites-available/imap-staging.conf')
SNIPPET=Path('/etc/nginx/snippets/imap-staging-fixtures.conf')
TARGETS={'staging-replay.mjs':BASE/'bin/staging-replay.mjs','staging-fixture-admin.py':BASE/'bin/staging-fixture-admin.py','staging-fixtures.conf':SNIPPET}
INCLUDE=' include /etc/nginx/snippets/imap-staging-fixtures.conf;\n'
SERVER_PREIMAGE_SHA='1ad33ce9e79cac8c37cfedcad45d06dbd356cdc625f4585159b76dfbaa0506f6'
SERVER_WITH_FIXTURES_SHA='7ed85ce4e70d00f9fdd50d05321c7cb845fd379adf07b169effad155804a8134'
def require(ok,reason):
    if not ok:raise RuntimeError(reason)
def digest(data):return hashlib.sha256(data).hexdigest()
def run(*args):return subprocess.check_output(args,text=True)
def identity():
    require(socket.gethostname().split('.')[0]=='jcv-staging' and os.geteuid()==0,'STAGING_ONLY')
    for key,value in [('instance/name','jcv-staging'),('project/project-id','jcv-code-dev-20261005')]:
        req=urllib.request.Request('http://metadata.google.internal/computeMetadata/v1/'+key,headers={'Metadata-Flavor':'Google'})
        require(urllib.request.urlopen(req,timeout=5).read().decode()==value,'METADATA_MISMATCH')
def atomic(path,data):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        os.fchmod(f.fileno(),0o644);f.write(data);f.flush();os.fsync(f.fileno());temp=Path(f.name)
    temp.replace(path)
def witness():
    p2=run('systemctl','show','jcv-agent-bridge-test.service','--property=MainPID,NRestarts,FragmentPath,ActiveState')
    fields=dict(row.split('=',1) for row in p2.splitlines())
    fields['unitSha256']=digest(Path(fields.pop('FragmentPath')).read_bytes())
    require(fields['ActiveState']=='active','P2_NOT_ACTIVE')
    timer={k:subprocess.run(['systemctl',k,'jcv-imap-staging.timer'],capture_output=True,text=True).stdout.strip() for k in ['is-enabled','is-active']}
    require(timer=={'is-enabled':'disabled','is-active':'inactive'},'TIMER_MUST_STAY_DISABLED')
    return {'p2':fields,'timer':timer,'program':os.readlink(BASE/'current')}
def save_receipt(backup,receipt):
    atomic(backup/'receipt.json',(json.dumps(receipt,indent=2)+'\n').encode())
def restore(backup,receipt):
    expected={str(p) for p in [*TARGETS.values(),SERVER]}
    require(set(receipt['beforeFiles'])==expected and set(receipt['plannedFiles'])==expected,'RECEIPT_SCOPE')
    originals={}
    # Validate every file before restoring any; allow known before/after mixtures.
    for key,row in receipt['beforeFiles'].items():
        path=Path(key);require(not path.is_symlink(),'CURRENT_TOOLS_TYPE')
        current=digest(path.read_bytes()) if path.exists() else None
        original=row.get('sha256') if row['exists'] else None
        require(current in [original,receipt['plannedFiles'][key]],'CURRENT_TOOLS_DRIFT')
        require(re.fullmatch('[0-3]',row['backup']),'BACKUP_FILE_SCOPE')
        data=(backup/row['backup']).read_bytes() if row['exists'] else None
        if data is not None:require(digest(data)==original,'BACKUP_DRIFT')
        originals[key]=data
    receipt['status']='ROLLING_BACK';save_receipt(backup,receipt)
    for key,data in originals.items():
        path=Path(key)
        if data is None:path.unlink(missing_ok=True)
        else:atomic(path,data)
        receipt.setdefault('restoredFiles',[])
        if key not in receipt['restoredFiles']:receipt['restoredFiles'].append(key)
        save_receipt(backup,receipt)
    run('nginx','-t');run('systemctl','reload','nginx')
    receipt['status']='ROLLED_BACK_V32_TOOLS';save_receipt(backup,receipt)
def apply(tar,expected):
    require(re.fullmatch('[a-f0-9]{64}',expected) and digest(Path(tar).read_bytes())==expected,'TOOLS_SHA_MISMATCH')
    with tarfile.open(tar) as archive:
        members=archive.getmembers();require({m.name for m in members}==set(TARGETS) and len(members)==len(TARGETS) and all(m.isfile() and m.size<1_000_000 for m in members),'TOOLS_SCOPE')
        data={m.name:archive.extractfile(m).read() for m in members}
    before=witness();server_bytes=SERVER.read_bytes()
    server_sha=digest(server_bytes)
    require(server_sha in [SERVER_PREIMAGE_SHA,SERVER_WITH_FIXTURES_SHA],'STAGING_SERVER_PREIMAGE')
    server=server_bytes.decode();require(server.count(' location / { return 404; }')==1,'STAGING_SERVER_SCOPE')
    require(server.count(INCLUDE)==(1 if server_sha==SERVER_WITH_FIXTURES_SHA else 0),'STAGING_FIXTURE_INCLUDE_SCOPE')
    planned={str(path):data[name] for name,path in TARGETS.items()}
    planned[str(SERVER)]=server_bytes if server_sha==SERVER_WITH_FIXTURES_SHA else server.replace(' location / { return 404; }',INCLUDE+' location / { return 404; }',1).encode()
    backup=BASE/'backups'/('v32-tools-'+expected+'-'+uuid.uuid4().hex);backup.mkdir(parents=True,mode=0o700,exist_ok=False)
    receipt={'status':'PREPARED','toolsTarSha256':expected,'backup':str(backup),'before':before,'beforeFiles':{},'plannedFiles':{key:digest(raw) for key,raw in planned.items()}}
    for i,path in enumerate([*TARGETS.values(),SERVER]):
        require(not path.is_symlink(),'TARGET_TYPE');exists=path.exists();row={'exists':exists,'backup':str(i)}
        if exists:
            raw=path.read_bytes();(backup/str(i)).write_bytes(raw);row['sha256']=digest(raw)
        receipt['beforeFiles'][str(path)]=row
    save_receipt(backup,receipt)
    try:
        for key,raw in planned.items():atomic(Path(key),raw)
        run('nginx','-t');run('systemctl','reload','nginx')
        after=witness();require(before==after,'NEIGHBOR_OR_PROGRAM_CHANGED')
        receipt.update(status='INSTALLED_V32_STAGING_TOOLS',after=after,afterFiles={str(p):digest(p.read_bytes()) for p in [*TARGETS.values(),SERVER]})
        save_receipt(backup,receipt)
    except Exception as error:
        receipt['applyError']=str(error);receipt_errors=[]
        try:save_receipt(backup,receipt)
        except Exception as persistence:receipt_errors.append(str(persistence))
        try:restore(backup,receipt)
        except Exception as recovery:
            receipt['restoreError']=str(recovery)
            try:save_receipt(backup,receipt)
            except Exception as persistence:receipt_errors.append(str(persistence))
            raise RuntimeError('TOOLS_RECOVERY_REQUIRED: run tools-rollback '+str(backup)+'; apply='+str(error)+'; restore='+str(recovery)+'; receipt='+repr(receipt_errors)) from error
        if receipt_errors:raise RuntimeError('TOOLS_APPLY_FAILED_RESTORED: '+str(backup)+'; apply='+str(error)+'; receipt='+repr(receipt_errors)) from error
        raise
    return receipt
def rollback(backup):
    backup=Path(backup);require(backup.parent==BASE/'backups' and re.fullmatch('v32-tools-[a-f0-9]{64}-[a-f0-9]{32}',backup.name),'BACKUP_SCOPE')
    receipt=json.loads((backup/'receipt.json').read_text());require(receipt['backup']==str(backup),'BACKUP_IDENTITY');before=witness()
    try:restore(backup,receipt)
    except Exception as error:raise RuntimeError('TOOLS_RECOVERY_REQUIRED: run tools-rollback '+str(backup)+'; rollback='+str(error)) from error
    after=witness();require(before==after,'NEIGHBOR_OR_PROGRAM_CHANGED')
    return {'status':'ROLLED_BACK_V32_TOOLS','backup':str(backup),'before':before,'after':after}
if __name__=='__main__':
    identity()
    import fcntl
    with (BASE/'admin.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if sys.argv[1]=='apply':result=apply(sys.argv[2],sys.argv[3])
        elif sys.argv[1]=='rollback':result=rollback(sys.argv[2])
        else:raise RuntimeError('UNKNOWN_COMMAND')
        print(json.dumps(result))
