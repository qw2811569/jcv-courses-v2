# IMAP 登入 500 修復收據

2026-10-09(Fri) 16:30 Asia/Taipei；狀態 **PASS_REPAIR_LOCAL_AUTH_PROBE_EXISTING_PASSWORD_NOT_USED**。

根因：尾端為 `/` 的 current location 使用檔案 alias，nginx index module 再附加 `index.html`。原始正式 error.log 原因行：`1973220#1973220: *8507 "/srv/jcv-imap/site/current/index.htmlindex.html" is not a directory`。htpasswd 的路徑／www-data 讀權、current symlink／目錄 traverse 皆正常，nginx 無 disable_symlinks 指令。

只修改正式 `/etc/nginx/snippets/industry-map-location.conf`：21–22 行 current alias 改為目錄＋`index index.html`；28–29 行歷史版本目錄入口同修；14 行原 `error_page 404 =302 /industry-map/current/` 改 named redirect，38–40 行加入 IMAP 專用 named location，讓通過 auth 後產生帶 Location 的 302。原寫法修好 alias 後會回沒有 Location 的 302，臨時驗證已抓出並修正。其他 location、TLS site 與 podcast snippet bytes 不变；既有 htpasswd 未讀內容、未寫入，inode／size／mtime／ctime／mode／owner/group 不變。

改前備份：`/opt/jcv-imap/backups/industry-map-before-login500-20261009T082919.conf`（0600）；每次先 nginx -t PASS 才 reload，等待新 worker 出現再測。還原此備份即可 rollback 本案。

本機 loopback server 僅 listen `127.0.0.1:18983`，使用同一份完整 IMAP 設定，唯一替換為臨時獨立 auth file；隨機帳密僅在程序記憶體、hash 僅在 `/run` 臨時檔，不輸出帳密，未要求本人密碼。修前登入重現500；修後 `/industry-map/` → current 最終200，current/index、stocks、packet、release、status與歷史版本入口全200；index HTTP SHA等於正式檔案。無帳密401，raw/.git/releases-list403。

修前／修後正式 TLS server loopback 驗證：課程 `/invest-class/materials/course-hub.html` 200、`/agent-bridge/api/health` 200、`/podcast-cron/` 未登入401；修後由開發VM外部HTTPS再次驗證同結果，憑證有效。IMAP 外部未登入仍401。沒有使用本人既有密碼驗證外部登入200，請本人刷新原網址確認。

清理：`/etc/nginx/conf.d/imap-o1-auth-probe.conf` 與 `/run/imap-o1-auth-probe/` 均移除；nginx -t PASS並reload，nginx -T 無臨時 include／18983。最終另一次 native readback 再確認。此次 gcloud 臨時一般管理key已從project／instance metadata與native authorized_keys撤銷，登入exit255 Permission denied，本機私鑰／公鑰已刪；既有專用IMAP key保留。

證據：`preflight.json`、`repair-receipt.json`、`cleanup-receipt.json`、`external-after.json`。`attempt-receipt.json` 記錄第二個302缺陷，該次已自動還原原設定；以 repair-receipt 的PASS為最終狀態。程序來源為 `repair.py`／`revoke-access.py`。本案沒有切timer、改發布內容或凍結bundle；後續若重裝原bundle的nginx範本，須保留此修正。
