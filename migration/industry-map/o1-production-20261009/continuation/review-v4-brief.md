# 最後兩個P2修正：selector讀回與rollback逾時
只讀，最多3次tool，200字內，不派工不修改檔，不SSH/gcloud。先前security-v3在claude-review-v3.md已PASS。本輪只改兩點，其他frozenbytes全同：
1 security-v4/imap-admin 加supports_selector：原59c1cc legacy只允許b，其他ID拒絕；rebuild後讀runs/input-manifest.json和packet判斷ID皆須等於指令ID。
2 security-v4/jcv-imap-rollback.service 加TimeoutStartSec=45s。
security-v4/manifest.json已凍結，新installer install-security-v4.py驗manifestSHA/每檔SHA/現場v3unitSHA，root0700來源與先前相同；不再改bytes。原runtime bundleefe325已PASS且不改。
請確認這兩點無新P0/P1及凍結hashPASS即可。可跑test-deploy-scope.py（14tests，新legacy與extended判斷ID邊界）。內容發布授權依R010，非cryptographic signature；auth pending仍未聲稱全驗收。
