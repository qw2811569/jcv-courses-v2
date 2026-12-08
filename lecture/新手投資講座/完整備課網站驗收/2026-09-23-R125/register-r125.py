from pathlib import Path
import json

out = Path(__file__).resolve().parent
course = out.parent.parent
manifest_path = course / 'current-materials-manifest.json'
m = json.loads(manifest_path.read_text())
published = json.loads((out / 'remote-publish.json').read_text())
live = json.loads((out / 'live-http-r125-reread.json').read_text())
service = json.loads((out / 'service-http-r125-reread.json').read_text())
assert live['result'] == 'PASS' and live['release_id'] == published['release_id']
assert service['result'] == 'PASS' and service['release_id'] == published['release_id']
assert len(live['routes']) == 7 and len(service['routes']) == 5
assert live['all_http_200'] and live['all_body_equal_local']
assert service['all_http_200'] and service['all_body_equal_local']
assert m['public_release_id'] in {published['baseline_release'], published['release_id']}
old_private = json.dumps(m['private_artifact'], sort_keys=True, ensure_ascii=False)
hub = next(row for row in live['routes'] if row['key'] == 'course_hub')
rel = out.relative_to(course).as_posix()
receipt = rel + '/live-http-r125-reread.json'
m.update(public_release_id=published['release_id'], public_rollback_id=published['baseline_release'],
         vm_release_id=published['release_id'], public_release='R88', vm_release='R88',
         published_content_release='R88', vm_verified_content_release='R88',
         public_release_receipt=receipt, public_release_receipt_archive=receipt,
         public_release_receipt_round='R125', vm_routes_latest_reread_receipt=receipt,
         vm_routes_latest_reread_receipt_archive=rel + '/', vm_routes_latest_reread_receipt_round='R125',
         vm_routes_verified_at=live['verified_at'], vm_latest_receipt=receipt,
         deployment_revision='R125-course-hub-public-labels')
m.setdefault('vm_route_sha256', {})['course_hub'] = hub['sha256']
m.setdefault('canonical_sha256', {})['course_hub'] = hub['sha256']
m.setdefault('canonical_bytes', {})['course_hub'] = hub['bytes']
m['vm_route_sha256'].update({row['key']: row['sha256'] for row in live['routes']})
m.setdefault('asset_revisions', {})['course_hub'] = {
    'revision': 'R125', 'base_content_release': 'R88', 'source_sha256': hub['sha256'],
    'bytes': hub['bytes'], 'receipt': receipt, 'verified_at': live['verified_at']}
m['service_routes_latest_receipt'] = rel + '/service-http-r125-reread.json'
m['service_routes_latest_receipt_archive'] = rel + '/'
m['service_routes_latest_receipt_round'] = 'R125'
m['service_routes_latest_reread_receipt'] = rel + '/service-http-r125-reread.json'
m['service_routes_latest_reread_receipt_archive'] = rel + '/'
m['service_routes_latest_reread_receipt_round'] = 'R125'
m['service_routes_latest_reread_at'] = service['verified_at']
m['service_routes_sha256'] = {row['name']: row['sha256'] for row in service['routes']}
for row in service['routes']:
    m['public_service_routes'][row['name']]['sha256'] = row['sha256']
m['release_note'] = 'R125 明確標示課後分享包、全市場觀察器、三把尺小教室免帳密；7 條教材路由與 5 條服務路由均匿名回讀 200 並逐 byte 符合本機；教材本體維持 R88，Claude 私人講稿仍限講師帳號。'
assert json.dumps(m['private_artifact'], sort_keys=True, ensure_ascii=False) == old_private
matrix = course / '完整備課網站驗收/2026-09-18-U01-U70逐項對照.md'
matrix_text = matrix.read_text()
old_rows = [line for line in matrix_text.splitlines() if line.startswith('| U47|')]
new = '| U47|額外內容做成課後分享網址|R125 入口將課後分享包、全市場觀察器、三把尺小教室標示「免帳密」；7 條教材路由與 5 條服務路由，共 12 條匿名 HTTP 回讀皆 200 並逐 byte 符合本機|已落地|三個課後頁可直接轉傳；講師 Claude Artifact 仍使用講師帳號權限|'
assert len(old_rows) == 1, 'U47 row changed; review and update explicitly'
matrix_text = matrix_text.replace(old_rows[0], new)

entry = course / '9月20日-奎叔備課新版入口.md'
entry_text = entry.read_text()
assert '> 入口修訂：R125 將課後分享包、全市場觀察器與三把尺小教室標示為免帳密；當天簡報維持 **R88**，私人講稿維持 **Version 96**。' in entry_text
assert '[課後分享包（免帳密）](https://34-80-207-76.sslip.io/invest-class/materials/after-class.html)' in entry_text
assert '[三把尺小教室（免帳密）](https://34-80-207-76.sslip.io/invest-class/materials/valuation-ai-ccl.html)' in entry_text
assert 'R125 VM 入口與三個課後頁均匿名回讀 HTTP 200' in entry_text or 'R125 VM 的 7 條教材路由與 5 條服務路由均匿名回讀 HTTP 200' in entry_text
text = entry_text
text = text.replace('R125 VM 入口與三個課後頁均匿名回讀 HTTP 200；收據 `完整備課網站驗收/2026-09-23-R125/live-http-r125-reread.json`。',
                    f'R125 VM 的 7 條教材路由與 5 條服務路由均匿名回讀 HTTP 200 並逐 byte 符合本機；收據 `{receipt}` 與 `{rel}/service-http-r125-reread.json`。')
text = text.replace('R124 曾驗 12 路公開教材與服務；R125 再匿名驗入口及三個課後頁 HTTP 200，入口上的免帳密標示與現況相符。',
                    'R125 匿名回讀 7 條公開教材與 5 條服務路由，共 12 條 HTTP 200，沒有登入挑戰，回傳位元組與本機檔案一致。')
assert 'R125 匿名回讀 7 條公開教材與 5 條服務路由' in text
entry.write_text(text)
matrix.write_text(matrix_text)
manifest_path.write_text(json.dumps(m, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'registered': 'R125', 'release_id': published['release_id'], 'content_release': 'R88',
                  'route': hub['url'], 'sha256': hub['sha256'], 'verified_at': live['verified_at']}, ensure_ascii=False))
