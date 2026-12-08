from pathlib import Path
import gzip, json, hashlib, urllib.request, urllib.parse, concurrent.futures, sys
from datetime import datetime, timezone
HERE=Path(__file__).resolve().parent; C=HERE.parent.parent
remote=json.loads((HERE/'remote-publish.json').read_text())
base='https://34-80-207-76.sslip.io/invest-class/'
materials=[('course_hub','course-hub.html','分享教材/course-hub.html'),('classroom','classroom.html','分享教材/classroom.html'),('after_class','after-class.html','分享教材/after-class.html'),('arrival','arrival.html','分享教材/arrival.html'),('market_observer','market-observer.html','分享教材/market-observer.html'),('game_projection','pen-market-game.html','分享教材/pen-market-game.html'),('valuation_ai_ccl','valuation-ai-ccl.html','分享教材/valuation-ai-ccl.html')]
services=[('course','course/','新手投資講座-課程內容.html'),('signup','signup/','新手投資講座-報名資訊.html'),('host','host/','新手投資講座-講師介紹.html'),('dashboard','dashboard/','新手投資講座-持倉看板.html'),('ad-pdf','materials/招生簡章-2026-09-20.pdf','新手投資講座-招生簡章-2026-09-20.pdf')]
sha=lambda b:hashlib.sha256(b).hexdigest()
def fetch(row,service=False):
 key,name,localpath=row;route=name if service else 'materials/'+name;url=base+urllib.parse.quote(route)
 with urllib.request.urlopen(url,timeout=90) as r: body=r.read();status=r.status
 local=(C/localpath).read_bytes();save='live-'+(key if service else name)+'.gz'
 # Archive HTTP bytes for independent replay.
 (HERE/save).write_bytes(gzip.compress(body))
 result=dict(key=key,name=key if service else name,route=route,url=url,status=status,bytes=len(body),sha256=sha(body),local_path=localpath,local_bytes=len(local),local_sha256=sha(local),body_equal_local=body==local,byte_identical=body==local,raw_path=save,verification_method="HTTP body compared in memory with local file")
 assert status==200 and body==local,(route,result)
 return result
common=dict(release='R79b',release_id=remote['release_id'],rollback_id=remote['baseline_release'],verified_at=datetime.now(timezone.utc).isoformat(),base=base)
for rows,service,file in [(materials,False,'live-http-r79b-reread.json'),(services,True,'service-http-r79b-reread.json')]:
 if '--services-only' in sys.argv and not service: continue
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool: results=list(pool.map(lambda x:fetch(x,service),rows))
 receipt=dict(common,routes=results,all_http_200=all(x['status']==200 for x in results),all_body_equal_local=all(x['body_equal_local'] for x in results))
 (HERE/file).write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
 print(file,len(results),'HTTP body == local PASS',flush=True)
