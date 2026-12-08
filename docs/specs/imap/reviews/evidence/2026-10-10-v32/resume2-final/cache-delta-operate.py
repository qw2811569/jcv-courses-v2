import importlib.util,subprocess,shlex,hashlib,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location('stage',Path('scripts/imap/staging.py'));stage=importlib.util.module_from_spec(spec);spec.loader.exec_module(stage)
ip=stage.target(native=True);source=Path('scripts/imap/staging-current-cache.py');sha=hashlib.sha256(source.read_bytes()).hexdigest();remote=stage.upload(ip,source,sha,'.py')
code="""import hashlib,pathlib,sys,os,stat
source=pathlib.Path(sys.argv[1]);raw=source.read_bytes();expected=sys.argv[2];args=sys.argv[3:]
if hashlib.sha256(raw).hexdigest()!=expected:raise RuntimeError('CACHE_UPDATER_SHA_MISMATCH')
p=pathlib.Path('/opt/jcv-imap-staging/bin')/('current-cache-'+expected+'.py')
try:
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o644)
 with os.fdopen(fd,'wb') as f:f.write(raw);f.flush();os.fsync(f.fileno())
except FileExistsError:pass
s=p.lstat()
if not stat.S_ISREG(s.st_mode) or s.st_uid!=0 or s.st_mode&0o022 or hashlib.sha256(p.read_bytes()).hexdigest()!=expected:raise RuntimeError('ROOT_UPDATER_DRIFT')
source.unlink()
print('ROOT_UPDATER_SHA256='+expected,flush=True)
os.execv('/usr/bin/python3',['/usr/bin/python3','-I',str(p),*args])
"""
subprocess.run(stage.ssh_args(ip)+[shlex.join(['sudo','-n','/usr/bin/python3','-I','-c',code,remote,sha,*sys.argv[1:]])],check=True)
