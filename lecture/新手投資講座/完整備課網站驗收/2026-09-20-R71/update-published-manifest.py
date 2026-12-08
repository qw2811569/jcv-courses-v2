from pathlib import Path
import json,hashlib
R=Path(__file__).resolve().parent; C=R.parent.parent; rel=R.relative_to(C).as_posix()
read=lambda p:json.loads(p.read_text())
m=read(C/'current-materials-manifest.json'); vm=read(R/'remote-publish.json'); http=read(R/'live-http-r71-reread.json'); services=read(R/'service-http-r71-reread.json'); native=read(R/'native/native-receipt.json')
assert len(http['routes'])==7 and len(services['routes'])==5
assert http['all_body_equal_local'] and services['all_body_equal_local']
source=(C/'奎叔完整備課-2026-09-15.html').read_bytes(); raw=(R/'native/readback.html').read_bytes(); assert source in raw
sh=hashlib.sha256(source).hexdigest();n=len(source);assert sh==native['source']['sha256']
for x in http['routes']+services['routes']:assert hashlib.sha256((C/x['local_path']).read_bytes()).hexdigest()==x['sha256']
m.update(public_release='R71',vm_release='R71',public_release_id=vm['release_id'],vm_release_id=vm['release_id'],public_rollback_id=vm['baseline_release'],vm_routes_verified_at=http['verified_at'],vm_verified_content_release='R71',published_content_release=m['local_content_release'],release_note='R71 八檔回顧、廠務與被動元件故事、股票研究欄位已同步；HTTP及Artifact原文回讀相符。')
for k in ['public_release_receipt','vm_routes_latest_reread_receipt','vm_latest_receipt','public_release_receipt_archive']:m[k]=rel+'/live-http-r71-reread.json'
m['public_release_receipt_tmp']=None
for k in ['public_release_receipt_round','vm_routes_latest_reread_receipt_round']:m[k]='R71'
m['vm_routes_latest_reread_receipt_archive']=rel+'/'
m['vm_route_sha256']={x['key']:x['sha256'] for x in http['routes']}
cl=next(x for x in http['routes'] if x['key']=='classroom');m['public_classroom_sha256']=cl['sha256'];m['public_classroom_bytes']=cl['bytes']
for k in ['service_routes_latest_receipt','service_routes_latest_reread_receipt']:m[k]=rel+'/service-http-r71-reread.json'
m['service_routes_latest_reread_at']=services['verified_at'];m['service_routes_sha256']={x['key']:x['sha256'] for x in services['routes']}
a=m['private_artifact'];v=native['artifact']
if a.get('receipt_round')!='R71':a['native_receipt_history'].append({'round':a['receipt_round'],'receipt':a['native_receipt'],'version':a['version'],'version_id':a['version_id'],'source_sha256':a['published_source_sha256']})
for k in ['version','published_version']:a[k]=v['version_label']
for k in ['version_id','published_version_id']:a[k]=v['version_id']
for k in ['readback_sha256','last_verified_source_sha256','current_source_sha256','published_source_sha256']:a[k]=sh
for k in ['source_bytes','last_verified_source_bytes','current_source_bytes','published_source_bytes']:a[k]=n
for k in ['native_receipt','last_sync_receipt']:a[k]=rel+'/native/native-receipt.json'
a.update(sync_status='SYNCED',current_source_status='R71 raw core equals frozen source; viewer unverified',receipt_round='R71',native_receipt_archive=rel+'/native/',native_receipt_tmp=None,published_content_release='R71',current_source_release='R71')
a['vm_status']={**vm,'published':True,'publish_script':rel+'/publish-r71-vm.sh','http_readback':rel+'/live-http-r71-reread.json','lanes':7,'all_byte_identical':True,'nginx_changed':False,'service_restarted':False}
(C/'current-materials-manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
print(v['version_label'],vm['release_id'])
