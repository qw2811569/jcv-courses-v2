#!/usr/bin/env python3
"""Read/validate an actual candidate tar through the deploy gate in a temp root."""
import argparse, pathlib, json, hashlib, tempfile, sys, re, posixpath
p=argparse.ArgumentParser();p.add_argument('--bundle',required=True);p.add_argument('--out',required=True);a=p.parse_args()
repo=pathlib.Path(__file__).resolve().parents[2];bundle=pathlib.Path(a.bundle).resolve()
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
ns={'__name__':'imap_v2_local_bundle_gate'};exec((repo/'scripts/imap/imap-admin').read_text(),ns)
with tempfile.TemporaryDirectory(prefix='imap-v2-program-gate-') as tmp:
 ns['BASE']=pathlib.Path(tmp);(ns['BASE']/'incoming').mkdir()
 old=sys.stdin
 with bundle.open('rb') as f:
  sys.stdin=type('Input',(),{'buffer':f})()
  try:root,_=ns['receive'](sha(bundle),'deploy-bundle')
  finally:sys.stdin=old
 manifest=ns['verify_manifest'](root);names={row['path'] for row in manifest['files']};scanned=0;imports=0
 for row in manifest['files']:
  name=row['path'];path=root/name;raw=path.read_bytes();scanned+=1
  if not name.startswith('node_modules/') and (any(part in ['archive','.git','test'] for part in pathlib.PurePosixPath(name).parts) or path.name.endswith('.test.mjs') or path.name in ['.env','notes-private.json','課堂主稿.json']):
   raise RuntimeError('private/development payload: '+name)
  if re.search(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',raw):raise RuntimeError('private key payload')
  if path.suffix in ['.js','.mjs'] and not name.startswith('node_modules/'):
   for dep in re.findall(r'(?:from\s+|import\s*\()\s*[\'"]([^\'"]+)[\'"]',raw.decode()):
    if dep.startswith('.'):
     target=posixpath.normpath(posixpath.join(str(pathlib.PurePosixPath(name).parent),dep))
     if target not in names:raise RuntimeError('runtime import absent: '+name+' -> '+target)
     imports+=1
 base='lecture/新手投資講座/industry-map/'
 for name in ['render/page-v2.mjs','render/page-v2.css','render/page-v2-client.js','render/charts.mjs','render/assets/fonts/InterVariable.woff2','render/assets/fonts/OFL.txt']:
  if (root/(base+name)).read_bytes()!=(repo/(base+name)).read_bytes():raise RuntimeError('runtime drift '+name)
 if not (root/(base+'render/assets/fonts/InterVariable.woff2')).read_bytes().startswith(b'wOF2'):raise RuntimeError('font')
 if b'SIL OPEN FONT LICENSE Version 1.1' not in (root/(base+'render/assets/fonts/OFL.txt')).read_bytes():raise RuntimeError('license')
 if (root/'ops/jcv-imap.timer').read_bytes()!=(repo/'scripts/imap/units/jcv-imap.timer').read_bytes():raise RuntimeError('timer')
 if not ns['supports_selector'](root,'2026-10-09-c'):raise RuntimeError('selector')
 receipt={'status':'PASS_LOCAL_ACTUAL_TAR_GATE_NOT_DEPLOYED','bundleSha256':sha(bundle),'manifestSha256':sha(root/'bundle-manifest.json'),'filesScanned':scanned,'relativeImportsVerified':imports,'checks':['actual receive scope/member/size/hash gate','complete manifest','no private/raw/archive/repo-test files or private key material; pinned npm dependency contents retained','runtime import closure','exact v2 CSS/client/chart/font/license bytes','exact eight-trigger timer','existing c selector supported'],'sourceCommit':manifest['sourceCommit']}
 pathlib.Path(a.out).write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps(receipt,ensure_ascii=False,indent=2))
 ns['cleanup']();ns['TEMP_PATHS'].clear()
