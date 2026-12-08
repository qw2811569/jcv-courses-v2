# IMAP O1 正式部署與 R010 專用鑰匙複審
本次要求 Claude 真跨模型複審。只讀，不改檔、不部署、不操作 timer，不讀秘密或私鑰內容；不可猜帳密或新增驗證帳號。不要再派工。

根目錄 /home/chenkuichen/app/jcv-courses。O1 已有 IMAP-R009、R010 原始授權（lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl 第9、10行）。只檢查本輪 IMAP，不影響其他 repo/services。

檢查 scripts/imap/imap-admin、imap-deploy-gate、remote-*.sh、production-maintenance.mjs、test-deploy-scope.py；migration/industry-map/o1-production-20261009/continuation/ 下 install-initial.py、install-route.py、install-key.py 與真實 receipts：first-fetch-receipt.json、production-publish-readback.txt、20-direction-comparison.json、20-directions.md、http-rollback-receipt.json、key-denial-receipt.json、sync-no-gcloud.json、deploy-key-replay.json、key-rollback-receipt.json、restore-after-key-rollback.json、archive-scope-tests.json。

可執行本 repo scripts/imap/remote-status.sh（僅 status）、本機 scope 測試、curl 不帶帳密的 read-only HTTP 檢查。禁止 gcloud/管理 SSH/rollback/sync/deploy，禁止讀 ~/.ssh 檔案內容。

重點：forced command no shell、root helper stdin command parser＋tar SHA／paths／manifest／symlink／mode／size界線、sudo no argv、P1/P2/P3不可操作、新鑰匙不帶gcloud status＋內容不變sync成功、正式自行擷取17次FinMind且20方向一致、nginx只改one include、新auth沿用podcast-cron、回滾實際current切換、watchdog production root、receipt有無誇大。

注意 root service runner 現場已修正 chmod：find dirs ! -perm -0050 -exec chmod =0750（保留 RestrictSUIDSGID）；watchdog 使用 /opt/jcv-imap/bin/production-maintenance.mjs watchdog；rollback service同adapter，避免 approved modules CLI symlink no-op與預設home state root。這些是 O1 adapter 修正，不修改核准的程式tar。install-key.py 的舊初稿與現場有差異，O1會同步安裝來源。

尚未做：既有帳密成功登入後的200／日期字樣，以及登入後P1看板200；O1尚未有安全credential helper，已向本人問路徑／方式（不收密碼）。因此正式timer未啟用、開發timer未停用，遵守「全部上線驗證成功後」。不得將 fallback401／本機檔案readback當authenticated200。gcloud bootstrap general SSH key將在部署收尾移除project metadata那一行與本機檔，僅留下專用key。

輸出繁中：判定 PASS / FAIL / CONDITIONAL，列 P0/P1/P2 問題及檔案行號、建議修正；auth pending是否正確限制驗收。若你知道此host原有可用的安全驗證helper，只回路徑/方式，不回credential。結尾列實際只讀檢查與界線。
