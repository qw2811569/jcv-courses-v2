from pathlib import Path
import json
R=Path(__file__).resolve().parent;C=R.parent.parent;p=C/'current-materials-manifest.json';m=json.loads(p.read_text());pub=json.loads((R/'remote-publish.json').read_text());live=json.loads((R/'live-http-r83-reread.json').read_text());services=json.loads((R/'service-http-r83-reread.json').read_text());rel=R.relative_to(C).as_posix();receipt=rel+'/live-http-r83-reread.json'
assert all(x['byte_identical'] for x in live['routes']+services['routes'])
m.update(public_release='R83',vm_release='R83',public_release_receipt=receipt,public_release_id=pub['release_id'],public_rollback_id=pub['baseline_release'],vm_release_id=pub['release_id'],vm_verified_content_release='R81',vm_latest_receipt=receipt,vm_routes_verified_at=live['verified_at'],vm_routes_latest_reread_receipt=receipt,public_release_receipt_round='R83',vm_routes_latest_reread_receipt_round='R83',vm_routes_latest_reread_receipt_archive=rel+'/',public_release_receipt_archive=receipt,visual_revision='R83',visual_revision_status='VM_PUBLISHED_NATIVE_PENDING',release_note='課程內容R81；圖片修訂R83：七張產業插畫重製、具名標籤與稀疏線稿；實際HTML圖片放大樣式修正。')
m['vm_route_sha256']={x['key']:x['sha256'] for x in live['routes']};m['service_routes_sha256']={x['key']:x['sha256'] for x in services['routes']}
m['service_routes_latest_reread_receipt']=rel+'/service-http-r83-reread.json';m['service_routes_latest_receipt']=m['service_routes_latest_reread_receipt'];m['service_routes_latest_reread_at']=services['verified_at']
cl=next(x for x in live['routes'] if x['key']=='classroom');m['public_classroom_sha256']=cl['sha256'];m['public_classroom_bytes']=cl['bytes']
p.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n');print('PUBLIC_REGISTERED',pub['release_id'])
