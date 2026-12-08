from pathlib import Path
import json,hashlib,urllib.request,urllib.parse,gzip,datetime,concurrent.futures
R=Path(__file__).resolve().parent;C=R.parent.parent;old=R.parent/'2026-09-20-R81';pub=json.loads((R/'remote-publish.json').read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
def one(row):
 url=row['url'];req=urllib.request.Request(urllib.parse.quote(url,safe=':/?=&%'),headers={'Cache-Control':'no-cache'})
 with urllib.request.urlopen(req,timeout=40) as res:b=res.read();status=res.status
 local=(C/row['local_path']).read_bytes();assert status==200 and b==local,url
 name=row.get('name',row['key']);raw='live-'+name+'.gz';(R/raw).write_bytes(gzip.compress(b))
 return dict(row,status=status,bytes=len(b),sha256=sha(b),local_bytes=len(local),local_sha256=sha(local),body_equal_local=True,byte_identical=True,raw_path=raw)
for stem in ['live-http','service-http']:
 x=json.loads((old/(stem+'-r81-reread.json')).read_text())
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(one,x['routes']))
 x.update(release='R84',content_release='R84',visual_revision='R83',release_id=pub['release_id'],rollback_id=pub['baseline_release'],verified_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),routes=rows)
 (R/(stem+'-r84-reread.json')).write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n');print(stem,len(rows),'PASS')
