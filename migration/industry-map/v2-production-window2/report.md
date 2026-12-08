# IMAP v2 第二次正式窗口

日期：2026-10-09(Fri)。結果：**PASS_NEW_VERSION_RETAINED_ONLINE**。

- 現行 release：`20261009-2117-2dfe35cc`，行情日 2026-10-08(Thu)，scope full、normal/OK。
- exact bundle：`e43083cdcbad56532574431b00403639928b7e4b00954d10f3713dcb1046944a`；manifest：`051e48aeeeb5db655b0a75d20c735ffbd6a857282e6d7df647a054f60b79921a`。
- packet：窗口前 live 只差 releaseId/baselineRef.releaseId；歷史參考 53 項 release/baseline/diff 差異，全當期欄位相同。
- timer 八時段已啟用；下一 full 2026-10-09(Fri) 22:40 Asia/Taipei，下一早版 2026-10-12(Mon) 15:10 Asia/Taipei，核准交易日。試跑至 2026-10-15(Thu)。
- rollback 真實往返 1.602／1.233 秒；演練後正常重發，再做完整 native 驗收與 reader 四項讀回。
- 成功部署與重發兩次 service 各 FinMind 0 呼叫、23 cache hits；不拿舊 latest.json 充當初次被拒絕的 run receipt。首個失敗因第一次窗口留下 absolute current pointer，未到行情 ingestion；證據限制與 source-order inference 已記 receipt。
- 字型及頁面 SHA、未登入 401、其他 assets 403/404、nginx -T 精確放行與 MIME、原服務健康全部 PASS。選 A 未做登入後 HTTP 200/MIME/browser；本人實看。
- root adapters/service/watchdog 未改，只有 IMAP snippet、timer、exact bundle allowlist 與 program/site pointers 在授權範圍內改動。無帳密讀写、無臨時 Basic Auth。
- 一個 root SSH 工作階段；bootstrap project/native key 撤銷及拒絕新登入，本機短效 keys 刪除；專用 keys 保留。
- root backup：`/opt/jcv-imap/backups/v2-window2-20261009T211309`，原 bytes/SHA 保留；timer 原子還原探測成功，未還原。
- `df -h /`：49G／32G used／18G available／65%。
- GitHub webhook 0，推送 feat/imap-v2-release，不開 PR；主工作樹原 dirty/untracked 保留。

未完：本人開正式網址實看、2026-10-12(Mon) 第一個早版與同日 full 對帳、官方上架時間及外部通知送達。上述後續項不覆蓋本次修正後部署 PASS。
