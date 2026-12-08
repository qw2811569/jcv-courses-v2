"""Register verified R119-map deployment while keeping the R88 teaching freeze.
No deployment, build or teaching-content edits. Run only after verify-live.py.
"""
from pathlib import Path
import json, hashlib, gzip, re
R=Path(__file__).resolve().parent; C=R.parent.parent
read=lambda p:json.loads(p.read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
mp=C/'current-materials-manifest.json';m=read(mp)
pub=read(R/'remote-publish.json');live=read(R/'live-http-r88-reread.json');svc=read(R/'service-http-r88-reread.json');boundary=read(R/'single-asset-boundary.json')
frozen=read(R.parent/'2026-09-20-R88/teaching-freeze.json')
private_before=json.dumps(m['private_artifact'],sort_keys=True,ensure_ascii=False)
for field in ['local_content_release','published_content_release','vm_release','public_release']:
 assert m[field]=='R88',(field,m[field])
assert m['private_artifact']['version']=='Version 94'
assert m['private_artifact']['version_id']=='1789883290-ce5b'
assert boundary['frozen_teaching_files_unchanged'] is True
assert len(boundary['public_routes'])==12
assert [x['key'] for x in boundary['public_routes'] if x['changed']]==['market_observer']
for f,h in frozen['files'].items():assert sha((C/f).read_bytes())==h,f
assert len(live['routes'])==7 and len(svc['routes'])==5
for packet in [live,svc]:
 assert packet['release_id']==pub['release_id'] and packet['content_release']=='R88' and packet['deployment_revision']=='R119-map'
 for row in packet['routes']:
  b=gzip.decompress((R/row['raw_path']).read_bytes());local=(C/row['local_path']).read_bytes()
  assert row['status']==200 and row['body_equal_local'] is True and row['byte_identical'] is True
  assert b==local and len(b)==row['bytes'] and sha(b)==row['sha256'],row['key']
old_release=m['public_release_id'];rel=R.relative_to(C).as_posix();lr=rel+'/live-http-r88-reread.json';sr=rel+'/service-http-r88-reread.json'
assert pub['baseline_release']==old_release or pub['release_id']==old_release,'Unexpected current release'
row=next(r for r in live['routes'] if r['key']=='market_observer')
m.update(public_release_id=pub['release_id'],public_rollback_id=pub['baseline_release'],vm_release_id=pub['release_id'],public_release_receipt=lr,public_release_receipt_archive=lr,vm_routes_latest_reread_receipt=lr,vm_routes_latest_reread_receipt_archive=rel+'/',vm_routes_verified_at=live['verified_at'],vm_latest_receipt=lr,service_routes_latest_reread_receipt=sr,service_routes_latest_receipt=sr,service_routes_latest_reread_at=svc['verified_at'],deployment_revision='R119-map')
m['vm_route_sha256']={r['key']:r['sha256'] for r in live['routes']}
m['service_routes_sha256']={r['key']:r['sha256'] for r in svc['routes']}
m['canonical_sha256']['market_observer']=row['sha256'];m['canonical_bytes']['market_observer']=row['bytes']
m.setdefault('asset_revisions',{})['market_observer']={'revision':'R119-map','base_content_release':'R88','source_sha256':row['sha256'],'bytes':row['bytes'],'receipt':lr,'boundary_receipt':rel+'/single-asset-boundary.json','verified_at':live['verified_at']}
m['release_note']='課堂簡報與私人講稿凍結 R88／Version 94；全市場觀察器單頁修訂 R119-map。'
assert json.dumps(m['private_artifact'],sort_keys=True,ensure_ascii=False)==private_before
# Known original value tail remains OPEN in frozen teaching materials, even if observer fixes it.
for f in m.get('publication_known_findings',[]):
 if f['id']=='R87-F1':f['scope_note']='R119-map僅更新全市場觀察器；R88凍結講稿／課後包原始尾差仍保留，未宣称全部關閉。'.replace('宣称','宣稱')
mp.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
entry=C/'9月20日-奎叔備課新版入口.md';s=entry.read_text();note='> 單頁修訂：全市場觀察器為 **R119-map**；當天簡報與私人講稿維持 **R88／Version 94**，內容已凍結。\n'
if note not in s:
 s=re.sub(r'(?m)^> 單頁修訂：.*\n', '', s);at=s.index('\n\n');s=s[:at+2]+note+'\n'+s[at+2:];entry.write_text(s)
# Current audit section only; preserve historical receipt text byte-for-byte.
p=C/'完整備課原生網站-驗收紀錄.md';s=p.read_text();marker='## 歷史互審與發布前收據';head,tail=s.split(marker,1)
head=head.replace(old_release,pub['release_id']).replace('2026-09-21-R114-map','2026-09-21-R119-map').replace('R111-map','R119-map')
head=head.replace('完整備課網站驗收/2026-09-20-R88/live-http-r88-reread.json',lr).replace('完整備課網站驗收/2026-09-20-R88/service-http-r88-reread.json',sr)
head=re.sub(r'(?m)^- `分享教材/market-observer.html`：.*$',f'- `分享教材/market-observer.html`：{row["bytes"]:,} bytes，SHA-256 `{row["sha256"]}`。',head)
label=f'- R119-map 僅更新全市場觀察器；其餘11路與R88教學凍結檔維持原SHA。邊界收據：`{rel}/single-asset-boundary.json`。'
if label not in head:head=head.replace('## 現行檔案',label+'\n\n## 現行檔案')
p.write_text(head+marker+tail)
# Index deployment id must identify current VM without changing teaching release labels.
p=C/'9月20日資料使用索引.md';s=p.read_text().replace(old_release,pub['release_id'])
index_note='> 全市場觀察器單頁修訂 R119-map；R88仍是課堂與私人稿凍結版本。最新部署回讀見[單頁更新收據](./完整備課網站驗收/2026-09-21-R119-map/live-http-r88-reread.json)。\n'
if index_note not in s:
 s=re.sub(r'(?m)^> 全市場觀察器單頁修訂.*\n', '', s);at=s.index('\n\n');s=s[:at+2]+index_note+'\n'+s[at+2:]
p.write_text(s)
print(json.dumps({'registered':'R119-map','teaching_release':'R88','native':'Version 94','release_id':pub['release_id'],'changed_asset':'market_observer'},ensure_ascii=False))
