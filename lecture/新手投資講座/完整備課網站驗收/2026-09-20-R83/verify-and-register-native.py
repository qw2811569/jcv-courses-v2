from pathlib import Path
import json,hashlib
R=Path(__file__).resolve().parent; C=R.parent.parent; N=R/'native'
read=lambda p:json.loads(p.read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
r=read(N/'native-receipt.json');f=read(N/'freeze.json');raw=(N/'readback.html').read_bytes();source=(N/'frozen-source.html').read_bytes();current=(C/'奎叔完整備課-2026-09-15.html').read_bytes()
assert source==current and len(source)==f['source_bytes'] and sha(source)==f['source_sha256']
assert raw.count(source)==1
start=raw.index(source);suffix=len(raw)-start-len(source)
assert r['artifact']['id']=='145917dc-6c65-412d-a76b-b6b77d9a988a'
assert r['source']['sha256']==sha(source) and r['source']['bytes']==len(source)
assert r['artifact']['version_label']=='Version 89'
verification=dict(source_bytes=len(source),source_sha256=sha(source),raw_bytes=len(raw),raw_sha256=sha(raw),prefix_bytes=start,suffix_bytes=suffix,source_equals_current=True,core_equals_source=True,version=r['artifact']['version_label'],version_id=r['artifact']['version_id'])
(N/'root-byte-verification.json').write_text(json.dumps(verification,indent=2)+'\n')
m=read(C/'current-materials-manifest.json');a=m['private_artifact'];history=a.setdefault('native_receipt_history',[])
if not any(x.get('version_id')==a['version_id'] for x in history):history.append(dict(round=a.get('receipt_round'),version=a['version'],version_id=a['version_id'],receipt=a['native_receipt'],source_sha256=a['published_source_sha256']))
rel=(N/'native-receipt.json').relative_to(C).as_posix()
a.update(version=r['artifact']['version_label'],version_id=r['artifact']['version_id'],published_version=r['artifact']['version_label'],published_version_id=r['artifact']['version_id'],readback_sha256=sha(source),source_bytes=len(source),sync_status='PUBLISHED_AND_VERIFIED',last_verified_source_sha256=sha(source),last_verified_source_bytes=len(source),current_source_sha256=sha(source),current_source_bytes=len(source),published_source_sha256=sha(source),published_source_bytes=len(source),current_source_status='R81 content with R83 visuals in Claude native Artifact; raw core equals frozen source; viewer unverified',native_receipt=rel,native_receipt_archive=N.relative_to(C).as_posix()+'/',receipt_round='R83',last_sync_receipt=rel,current_source_release='R81',published_content_release='R81')
a['published_visual_revision']='R83'
(C/'current-materials-manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n');print(json.dumps(verification,indent=2))
