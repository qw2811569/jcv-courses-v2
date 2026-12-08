# IMAP staging O1 交付

日期：2026-10-10(Sat)。結果：PASS_STAGING_IMAP_REPLAY_HTTP_ROLLBACK。正式機未操作；修 bug／三方全面矩陣屬其他工作包。

- URL：https://35-206-219-205.sslip.io:8443/industry-map/；開發 VM 可達，測試專用自簽 TLS（一般瀏覽器首次有憑證提示）。HTTP 驗證使用本機 public cert 正常驗鏈／hostname，没有略過 SSL 驗證。
- 原 tar SHA：771b2c47960f24f4656f22bea363fb8a5223b1dc61007313b986c0e4fe2f183f；原 manifest SHA：fe8a2684448f190e291e4e2e11acbd6397b5ef835842e99f864bd4b313d30be5。沒有重打原包。最終 program current 回到原 SHA。
- 最終 full：20261009-1805-e08f6825；early：20261008-1510-123da95d。所有行情為封存 2026-10-08(Thu)，全市場 1,982 檔；runDate 是模擬 2026-10-09(Fri)。不是新行情。full 原 runLive 23 cache hits／FinMind 0；early 5 exact-URL cache fetch／FinMind 0。網路 fallback 禁止，systemd deny 全外部網路、允許 loopback browser gate。
- 站台 `/srv/jcv-imap-staging/site`，程式 `/opt/jcv-imap-staging/releases/<SHA>`，私有資料 `/var/lib/jcv-imap-staging`。獨立 nologin user／nginx TLS 8443／Basic Auth。timer disabled/inactive。
- nginx route 基於本機正式 native 收據（snippet SHA ceb45916b14f312676b23416e3d86ce9e93c4408d73057e86c93d041458b1d2e），只換測試 root／realm／htpasswd；保留 MIME、cache 與 post-auth 302。正式帳密檔沒有讀取／複製。測試帳密 0600，repo 外 `~/.config/jcv-imap-staging/playwright-auth.json`，內容未入 log／收據。
- full、early、切換、payload rollback、program rollback 每次經外部 nginx 認證讀回 SHA。未登入與錯誤登入401、登入200、入口302、font/woff2、status no-store、stocks date／SHA、private/traversal deny 通過。程式回滾演練的第二個包只改 tar mtime，全部檔案／manifest bytes 不變，最後回到指定原包。
- P2 初始 `curl -fsS` 成功與 ok:true，未另印初始 HTTP code；最後部署前後明確 HTTP200。從架站前到最後 PID9354、NRestarts0、ActiveEnterTimestamp與 unit SHA 都不變。沒有改 P1/P2/P3 程式／設定。
- 共用環境 revision6 check PASS。VM／project／billing／正式驗收快照保留 2026-10-09(Fri) 舊時間；IMAP native checkedAt 為 2026-10-10(Sat) 02:20 Asia/Taipei，未冒稱重驗正式。新增 receipt extension與 fail-closed驗證；隔離root refresh/check及竄改拒絕通過。

入口與完整指令：[STAGING.md](/home/chenkuichen/app/jcv-courses/scripts/imap/STAGING.md)。交接 `/home/chenkuichen/app/test/.tmp/codex-handoffs/2026-10-imap-staging.md`。

收據：receipt.json、native-final.json、http-*.json、negative-gates.json、live-staging-metadata.json、firewall.json、shared-context-test.json。共享 native receipt：`/home/chenkuichen/.config/jcv-development/evidence/imap-staging-20261010-receipt.json`。
