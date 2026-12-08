from pathlib import Path
import json,hashlib,urllib.request,urllib.parse,gzip,datetime,concurrent.futures
R=Path(__file__).resolve().parent;C=R.parent.parent;old=R.parent/'2026-09-21-R114-map';pub=json.loads((R/'remote-publish.json').read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
def one(row):
 url=row['url'];req=urllib.request.Request(urllib.parse.quote(url,safe=':/?=&%'),headers={'Cache-Control':'no-cache'})
 with urllib.request.urlopen(req,timeout=40) as res:b=res.read();status=res.status
 local=(C/row['local_path']).read_bytes();assert status==200 and b==local,url
 name=row.get('name',row['key']);raw='live-'+name+'.gz';(R/raw).write_bytes(gzip.compress(b))
 return dict(row,status=status,bytes=len(b),sha256=sha(b),local_bytes=len(local),local_sha256=sha(local),body_equal_local=True,byte_identical=True,raw_path=raw)
for stem in ['live-http','service-http']:
 x=json.loads((old/(stem+'-r88-reread.json')).read_text())
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(one,x['routes']))
 x.update(release='R88',content_release='R88',deployment_revision='R118-map',visual_revision='R83',release_id=pub['release_id'],rollback_id=pub['baseline_release'],verified_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),routes=rows)
 (R/(stem+'-r88-reread.json')).write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n');print(stem,len(rows),'PASS')

# Verify the only changed public asset, and preserve the teaching freeze.
boundary=[]
for stem in ['live-http','service-http']:
 before=json.loads((old/(stem+'-r88-reread.json')).read_text())
 after=json.loads((R/(stem+'-r88-reread.json')).read_text())
 for a,b in zip(before['routes'],after['routes']):
  assert a['key']==b['key']
  changed=a['sha256']!=b['sha256']
  # R117 independently updated the live pen-game projection; R118 updates only
  # the observer, so both known deltas are allowed against the retained R116
  # receipt.
  assert changed == ('market-observer.html' in b['local_path'] or 'pen-market-game.html' in b['local_path']),b['key']
  boundary.append({'key':b['key'],'changed':changed,'before':a['sha256'],'after':b['sha256']})
frozen=json.loads((R.parent/'2026-09-20-R88/teaching-freeze.json').read_text())
for name,expected in frozen['files'].items():assert sha((C/name).read_bytes())==expected,name
(R/'single-asset-boundary.json').write_text(json.dumps({'public_routes':boundary,'frozen_teaching_files_unchanged':True},ensure_ascii=False,indent=2)+'\n')
print('BOUNDARY_PASS: 2 known changed assets (observer R118, game R117); 10 unchanged; frozen teaching files unchanged')
