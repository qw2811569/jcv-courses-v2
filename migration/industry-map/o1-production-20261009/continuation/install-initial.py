import pathlib,tarfile,hashlib,json,os,pwd,grp,subprocess
base=pathlib.Path('/opt/jcv-imap'); release=base/'releases/59c1cc25'
def run(*args):subprocess.run(args,check=True)
if not (release/'bundle-manifest.json').exists():
 if subprocess.run(['id','jcv-imap'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:run('useradd','--system','--home-dir','/var/lib/jcv-imap','--shell','/usr/sbin/nologin','jcv-imap')
 base.mkdir(mode=0o755,exist_ok=True);(base/'releases').mkdir(exist_ok=True)
 tar=pathlib.Path('/tmp/imap-release-bundle.tar')
 if hashlib.sha256(tar.read_bytes()).hexdigest()!='59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf':raise RuntimeError('BUNDLE_SHA_MISMATCH')
 release.mkdir(mode=0o755,exist_ok=True)
 with tarfile.open(tar) as t:
  for m in t.getmembers():
   if m.name.startswith('/') or '..' in pathlib.PurePosixPath(m.name).parts or not (m.isfile() or m.isdir() or (m.issym() and (m.name,m.linkname) in [('node_modules/.bin/playwright','../playwright/cli.js'),('node_modules/.bin/playwright-core','../playwright-core/cli.js')])):raise RuntimeError('UNSAFE_MEMBER')
  t.extractall(release)
 manifest=json.loads((release/'bundle-manifest.json').read_text())
 
 for row in manifest['files']:
  path=release/row['path']
  if hashlib.sha256(path.read_bytes()).hexdigest()!=row['sha256'] or path.stat().st_size!=row['bytes']:raise RuntimeError('MANIFEST_MISMATCH')
 print(json.dumps({'manifestFilesVerified':len(manifest['files'])}))
 uid=pwd.getpwnam('jcv-imap').pw_uid;gid=grp.getgrnam('www-data').gr_gid
 state=pathlib.Path('/var/lib/jcv-imap');state.mkdir(mode=0o700,exist_ok=True);os.chown(state,uid,pwd.getpwnam('jcv-imap').pw_gid)
 site=pathlib.Path('/srv/jcv-imap/site');site.mkdir(mode=0o2750,parents=True,exist_ok=True);os.chown(site,uid,gid);os.chmod(site,0o2750)
 (state/'site').symlink_to(site)
 (base/'current').symlink_to(release)
 src=pathlib.Path('/home/chenkuichen/app/portfolio-dashboard/.env.local')
 prefix=b'FINMIND_TOKEN=';selected=[]
 with src.open('rb') as stream:
  while True:
   matched=bytearray();skip=False;value=bytearray();chosen=False
   while True:
    byte=stream.read(1)
    if not byte or byte==b'\n':break
    if chosen:value+=byte
    elif not skip:
     matched+=byte
     if not prefix.startswith(matched):skip=True;matched.clear()
     elif bytes(matched)==prefix:chosen=True
   if chosen:selected.append(prefix+bytes(value))
   if not byte:break
 lines=selected
 if len(lines)!=1 or len(lines[0])<=14:raise RuntimeError('FINMIND_SOURCE_INVALID')
 env=pathlib.Path('/etc/jcv-imap.env');fd=os.open(env,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
 with os.fdopen(fd,'wb') as f:f.write(lines[0]+b'\n')
 os.chown(env,uid,pwd.getpwnam('jcv-imap').pw_gid)
 print(json.dumps({'finmindSourcePath':str(src),'finmindTargetPath':str(env),'present':True}))
 expected=pathlib.Path('/tmp/imap-expected-scores.json');target=state/'expected-scores.json';target.write_bytes(expected.read_bytes());os.chmod(target,0o600);os.chown(target,uid,pwd.getpwnam('jcv-imap').pw_gid)
 for unit in (release/'ops').glob('jcv-imap*'):
  content=unit.read_text().replace('22:00:00','22:40:00');dest=pathlib.Path('/etc/systemd/system')/unit.name;dest.write_text(content);os.chmod(dest,0o644)
 run('systemctl','daemon-reload')
print('INITIAL_ARTIFACT_INSTALLED_TIMERS_NOT_ENABLED')
