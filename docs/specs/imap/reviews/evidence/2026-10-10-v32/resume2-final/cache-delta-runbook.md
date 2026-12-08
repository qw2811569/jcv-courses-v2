# N64 測試機 current cache 修正的操作界線

只適用 `jcv-staging / jcv-code-dev-20261005 / 35.206.219.205`；正式部署不在本工單。

- 固定 root-owned updater `/opt/jcv-imap-staging/bin/current-cache-557316aba7b11c5746252734c9d9330791aa968c1c3929a5bfe0a7733e5f0b0f.py`，以 `/usr/bin/python3 -I` 執行；operator 每次先核對完整 native metadata 及 updater SHA。此操作使用 `admin.lock`，只允許同一維護交易；不宣稱能抵抗不遵守 lock 的並行 root 修改。
- 正常復原使用同一 updater 的 `rollback <receipt.backup>`，只接受固定 parent/UUID、backup原件SHA與target BEFORE/AFTER。before SHA `cab285ab5aa1b38db2d5fc729c3f52154c8fbcd87c9634704cbe3ddc1e7f2f85`，after SHA `125192c9238d662b15f447ea3d763148ce69b16aeb6ca6c1cb9bac5848bf939a`。不要用同名 receipt 的 status 單獨判定成功；需含 CLI exit/log、target SHA、HTTP headers及native witness。
- 若 SSH／KeyboardInterrupt／SIGKILL／斷電中斷，腳本不保證自動復原或 crash durability。backup 在 `/opt/jcv-imap-staging/backups/current-cache-*`；先辨識本次 UUID、receipt、source SHA、original.conf SHA，再在同一 lock 下恢復。apply recovery 失敗可能留下 PREPARED receipt，必須讀 exception 與 target，不推斷未動。
- 若正常 rollback 因 P2 health／timer guard 拒絕，停止自動交易，先確認實際 metadata、鄰居問題及本次 backup。人工退路需拿 `/opt/jcv-imap-staging/admin.lock`，確認 target SHA仍為上述兩值及 original.conf SHA為before，再以 `install -m 0644 <backup>/original.conf /etc/nginx/snippets/industry-map-staging-location.conf`、`nginx -t`、`systemctl reload nginx` 復原，留原生與HTTP讀回及人工receipt；本工單未執行這個人工退路。
- 最終 HTTP 正向 gate 明確要求 current entry、index.html、stocks 三條路徑200/no-store，status.json維持no-store；rollback三條current無header，release route無header。actual manifest的index/stocks及served bytes亦核對；不宣稱通用verifier已能拒絕所有缺key manifest。
- current regex的fonts／packet／release manifest亦no-store，是測試路徑的既有同一regex範圍，接受測試機效能取捨。未改正式快取策略。
- 10項本機fault/transaction tests不代表全部CLI、crash、fsync、並行root及所有receipt-write failure均受測；真apply/rollback/reapply與HTTP/native已另留證。目錄fsync、apply recovery status及exact創建強化屬後續hardening，非本輪已補程式。

Claude Low F1–F4/F6/F7/F9/F10 採上述已揭露操作界線／後續hardening，未冒稱已由程式全部修復；F5/F8/F11與G1–G3以本次native/HTTP實證結清。阻擋級F0及Pi F1由新版rollback與10tests結清。完整current matrices與G4/G5另以最終收據為準。
