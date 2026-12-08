#!/usr/bin/python3
"""Exercise trust boundaries in an isolated temporary root, with no SSH/secrets."""
import pathlib,tempfile,io,tarfile,hashlib,sys,json,gzip,os,subprocess
ns={'__name__':'imap_admin_scope_tests'}
exec(pathlib.Path(__file__).with_name('imap-admin').read_text(),ns)
rows=[]
def archive(name,kind='file',target=None,data=b'{}'):
 b=io.BytesIO()
 with tarfile.open(fileobj=b,mode='w') as t:
  m=tarfile.TarInfo(name);m.size=len(data)
  if kind=='link':m.type=tarfile.SYMTYPE;m.linkname=target;m.size=0;t.addfile(m)
  else:t.addfile(m,io.BytesIO(data))
 return b.getvalue()
for label,name,kind,target,wrong_sha in [
 ('traversal','lecture/新手投資講座/industry-map/research/judgment/../../../../escape.json','file',None,False),
 ('absolute','/etc/passwd','file',None,False),('root-file','etc/sudoers','file',None,False),
 ('code-in-judgment','lecture/新手投資講座/industry-map/pipeline/run-live.mjs','file',None,False),
 ('symlink','lecture/新手投資講座/industry-map/research/judgment/a.json','link','/etc/passwd',False),
 ('bad-sha','lecture/新手投資講座/industry-map/research/judgment/a.json','file',None,True),
 ('gzip','lecture/新手投資講座/industry-map/research/judgment/a.json','file',None,False),
 ('review-code','lecture/新手投資講座/industry-map/research/reviews/review.mjs','file',None,False),
 ('outside-review','docs/private.md','file',None,False),
 ('valid-review','lecture/新手投資講座/industry-map/research/reviews/review.md','file',None,False),
 ('valid-data','lecture/新手投資講座/industry-map/research/judgment/a.json','file',None,False)]:
 with tempfile.TemporaryDirectory(prefix='imap-scope-') as root:
  ns['BASE']=pathlib.Path(root)
  for p in ['incoming','accepted']: (ns['BASE']/p).mkdir()
  b=archive(name,kind,target);b=gzip.compress(b) if label=='gzip' else b;old=sys.stdin;sys.stdin=type('Input',(),{'buffer':io.BytesIO(b)})()
  accepted=False
  try:ns['receive']('0'*64 if wrong_sha else hashlib.sha256(b).hexdigest(),'sync-judgment');accepted=True
  except (ValueError,tarfile.TarError,OSError):pass
  finally:sys.stdin=old;ns['cleanup']();ns['TEMP_PATHS'].clear()
  rows.append({'test':label,'pass':accepted==(label in ['valid-data','valid-review']) and not list((ns['BASE']/'incoming').iterdir())})
with tempfile.TemporaryDirectory(prefix='imap-candidate-') as root:
 ns['BASE']=pathlib.Path(root)
 for p in ['incoming','releases']: (ns['BASE']/p).mkdir()
 old=ns['BASE']/'old';old.mkdir();p=old/'lecture/新手投資講座/industry-map/pipeline/run-live.mjs';p.parent.mkdir(parents=True);p.write_text('approved code v1')
 (old/'bundle-manifest.json').write_text(json.dumps({'schema':'imap.deployment-bundle/v1','sourceCommit':'a'*40,'files':[]}));ns['update_manifest'](old)
 unpack=ns['BASE']/'unpack';extra=unpack/'docs/specs/imap/reviews/fixture.md';extra.parent.mkdir(parents=True);extra.write_text('DATA SYNC FIXTURE ONLY; NOT A REVIEW SIGNATURE')
 changed=ns['copied_changed'](unpack,old);candidate=ns['make_candidate'](old,unpack,'b'*64);m=ns['verify_manifest'](candidate)
 rows.append({'test':'new-data-file-and-manifest','pass':changed and (candidate/extra.relative_to(unpack)).read_bytes()==extra.read_bytes() and any(r['path']==str(extra.relative_to(unpack)) for r in m['files'])})
 p.write_text('approved code v2');ns['update_manifest'](old);next_candidate=ns['make_candidate'](old,unpack,'b'*64)
 rows.append({'test':'candidate-bound-to-program-manifest','pass':candidate!=next_candidate and (next_candidate/p.relative_to(old)).read_text()=='approved code v2'})
 (ns['BASE']/'approved-bundles.json').write_text(json.dumps({'bundleSha256':['a'*64]}))
 rows.append({'test':'unapproved-program-sha','pass':ns['approved_program']('a'*64) and not ns['approved_program']('b'*64)})
 rows.append({'test':'legacy-selector-new-id-denied','pass':ns['supports_selector'](candidate,'2026-10-09-b') and not ns['supports_selector'](candidate,'2026-10-09-c')})
 ext=json.loads((candidate/'bundle-manifest.json').read_text());ext['o1Extension']={'purpose':'selector'};(candidate/'bundle-manifest.json').write_text(json.dumps(ext))
 rows.append({'test':'extended-runtime-new-id-supported','pass':ns['supports_selector'](candidate,'2026-10-09-c')})
 # Manifest consistency without trusting a self-supplied SHA.
 (candidate/'package.json').write_text('{}')
 try:ns['verify_manifest'](candidate);blocked=False
 except ValueError:blocked=True
 rows.append({'test':'unmanifested-extra-file','pass':blocked})
 ns['cleanup']();ns['TEMP_PATHS'].clear()
if not all(x['pass'] for x in rows):raise RuntimeError(json.dumps(rows))
print(json.dumps({'status':'PASS','tests':rows},ensure_ascii=False,indent=2))

import ast,re
module=ast.parse(pathlib.Path(__file__).with_name('imap-deploy-gate').read_text())
pattern=next(ast.literal_eval(node.value) for node in module.body if isinstance(node,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='pattern' for t in node.targets))
for cmd in ['bash','status;bash','status\nrollback','rebuild','sync-judgment ../x '+('a'*64),'deploy-bundle '+('a'*63),'sudo bash']:
 if re.fullmatch(pattern,cmd):raise RuntimeError('unsafe command admitted')
print(json.dumps({'status':'PASS','forcedCommandRejected':7}))

with tempfile.TemporaryDirectory(prefix='imap-root-read-') as root:
 root=pathlib.Path(root);regular=root/'regular';regular.write_bytes(b'ok')
 assert ns['root_bytes'](regular)==b'ok'
 link=root/'link';link.symlink_to(regular)
 try:ns['root_bytes'](link);raise RuntimeError('root reader followed symlink')
 except OSError:pass
 large=root/'large';large.write_bytes(b'x'*17)
 try:ns['root_bytes'](large,16);raise RuntimeError('root reader accepted oversized file')
 except ValueError:pass
 directory=root/'directory';directory.mkdir()
 try:ns['root_bytes'](directory);raise RuntimeError('root reader accepted special file')
 except (ValueError,OSError):pass
 fifo=root/'fifo';os.mkfifo(fifo)
 try:ns['root_bytes'](fifo);raise RuntimeError('root reader accepted FIFO')
 except (ValueError,OSError):pass
print(json.dumps({'status':'PASS','safeRootReads':['regular','symlink','bounded','directory','fifo']}))

with tempfile.TemporaryDirectory(prefix='imap-pointer-') as root:
 ns['BASE']=pathlib.Path(root);releases=ns['BASE']/'releases';releases.mkdir()
 release=releases/'abc';release.mkdir();current=ns['BASE']/'current'
 current.symlink_to(release)
 assert ns['current_program']()==release
 ns['atomlink'](release,current)
 assert os.readlink(current)=='releases/abc' and ns['current_program']()==release
 for bad in ['/tmp/releases/abc',str(releases/'nested/abc'),'../releases/abc','releases/a/b']:
  try:ns['release_pointer'](bad);raise RuntimeError('unsafe program pointer accepted')
  except ValueError:pass
print(json.dumps({'status':'PASS','programPointers':['legacy-absolute','canonical-relative','reject-outside-or-nested']}))

with tempfile.TemporaryDirectory(prefix='imap-runtime-read-') as root:
 root=pathlib.Path(root);regular=root/'regular.json';regular.write_text('{"value":"ok"}')
 def reader(path):
  request=[{'path':str(path),'fields':{'value':['value']}}]
  return subprocess.run([sys.executable,'-I','-c',ns['RUNTIME_READER']],input=json.dumps(request),text=True,capture_output=True,timeout=2)
 assert json.loads(reader(regular).stdout)=={'value':'ok'}
 link=root/'link';link.symlink_to(regular);assert reader(link).returncode!=0
 fifo=root/'fifo';os.mkfifo(fifo);assert reader(fifo).returncode!=0
 directory=root/'directory';directory.mkdir();assert reader(directory).returncode!=0
 boundary=root/'boundary';raw='{"value":"ok"}';boundary.write_text(raw+' '*(4*1024*1024-len(raw)));assert json.loads(reader(boundary).stdout)=={'value':'ok'}
 large=root/'large';large.write_bytes(b'x'*(4*1024*1024+1));assert reader(large).returncode!=0
print(json.dumps({'status':'PASS','runtimeReads':['regular','symlink-denied','fifo-denied','directory-denied','exact-limit-accepted','oversize-denied']}))

# Exercise the production adapter's real timeout without root/service-account
# access. Only replace runuser with this user's Python process; native UID
# isolation is still pending when this suite is run without root.
from unittest.mock import patch
real_run=subprocess.run
def local_runtime_run(args,**kwargs):
 assert args[:4]==['/usr/sbin/runuser','-u','jcv-imap','--']
 assert kwargs['timeout']==10
 return real_run(args[4:],**kwargs)
with patch.dict(ns,{'RUNTIME_READER':'import time; time.sleep(30)'}),patch.object(subprocess,'run',side_effect=local_runtime_run):
 try:ns['runtime_json']([]);raise RuntimeError('runtime reader ignored timeout')
 except subprocess.TimeoutExpired:pass
print(json.dumps({'status':'PASS','runtimeAdapterTimeout':'real child killed at ten seconds','nativeUidIsolation':'pending: runuser substituted'}))

requests=[]
ns['run']=lambda *args,**kwargs:None
ns['runtime_json']=lambda value,user='jcv-imap':requests.extend(value) or {'actual':'bundle','published':'bundle'}
ns['rebuild']('bundle')
assert [row['path'] for row in requests]==[str(ns['STATE']/'runs/input-manifest.json'),str(ns['SITE']/'current/packet.json')]
print(json.dumps({'status':'PASS','rebuildRuntimeBoundary':'runtime_json'}))
