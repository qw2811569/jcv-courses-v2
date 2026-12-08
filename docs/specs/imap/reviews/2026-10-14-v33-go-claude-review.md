# Claude 複審：IMAP v3.3 夜間遠端重驗 GO

- 日期：2026-10-14(Wed) 01:4x
- 對象：`imap-charts-v3` worktree `docs/specs/imap/reviews/2026-10-14-v33-night-validation.md`（commit `11318da`）
- 結論：**PASS，同意排入 2026-10-15(Thu) 09:00 O1 窗口。**

## 核對

- 三組兩輪全部 0 FAIL，完整 results.json 兩輪 bytes 相同：early 30／30、full 30／30、HTTPS 子集 36／36。
- 門檻沒有放寬：3 秒／120 秒／600 秒、load1<8 嚴格准入、記憶體、磁碟、engine 串行、最多 2 pages 均保持。
- renderer 27 檔與正式 v3.2 逐 byte 相同；77 個 IMAP 檔＋frozen score-engine 開工／收尾 SHA 相同；候選遠端 manifest 1348 檔無 drift。
- Claude 本機重算 tar SHA：候選 `b33c3e37…5b59`、回滾 `fee08f27…e965`，與報告一致。
- 回滾路徑完整：自動還原 pointer → fee08 exact tar 重部署 → 特權窗口手動還原 → 撤回 approved-bundles 新增項。
- 測試機已關機並記帳（00:33:55～01:33:28）。

## 限制（照實保留）

- case 內 load 曾 ≥8（early 10/60、full 8/60、HTTPS 4/72），仍 0 FAIL；准入保證低負載，不是全程。
- 原三件第一段 reveal 逾時未唯一重現；依已接受的負載敏感性判讀。
- HTTPS 子集不是全部 540 組；Linux WebKit 不等於 Safari 實機。

## 補充：2026-10-15 /code-review（max）結果對部署窗口的影響（Claude，01:4x）

本人在工作樹跑了多 agent 程式審查（候選、判定在 scratchpad `review-max/`）。與 v3.3 部署直接相關的幾條：

1. **全市場版 18:30／20:00 沒有 attempt 的根因（審查 #4）**：watchdog timer 是 `*-*-* *:00,30:00`、AccuracySec=1s，與 publisher 的 18:30、20:00（及週六 10:00）同一秒啟動；兩邊用 `flock --nonblock` 搶同一把 run.lock，publisher 搶輸時在 try/catch 外拋 IMAP_RUN_BUSY，exit 2、不寫 status。與 10/12、10/13、10/14 三晚「18:30／20:00 無 attempt、22:40 才有」完全吻合（10/13 22:40 的 G-CAL-01 consecutiveFailures 只有 1，也表示前兩次沒有 attempt）。**v3.3 的 publisher timer 仍是 18:30／20:00，部署後碰撞照舊**，只是 B1 會把鎖忙留下紀錄。
2. 最小修法（待本人核准，與部署同一特權窗口、可逆）：watchdog timer 改 `*:05,35`（不再與任何 publisher 時段同秒）；保存原 unit bytes、daemon-reload、`systemctl list-timers` 讀回。19:30 期限檢查因此延後 5 分鐘到 19:35，不影響判斷。根治（publisher 改等鎖或時段錯開＋nextExpectedAt 以已發布交易日計，審查 #5）放下一個候選，需 staging 驗證。
3. **DEPLOY_ACCEPTED 不足以證明新程式真的跑過（審查 #2）**：驗收要另外讀到 v3.3 新增的 attempt 歷史紀錄（`runs/history/<runId>.json`），而且程式指紋是 b33 那份。
4. 部署操作避開 :00／:30（watchdog 啟動秒），例如 09:10～09:25 或 09:40～09:55 開始 rebuild；開工先查 FinMind 剩餘量（rebuild 會跑一次排程更新，需要剩餘 ≥116），不足就延後。
5. 不用 `scripts/imap/verify-authenticated.py` 做驗收（審查 #12：頁面日期字串寫死 2026-10-08，現在一定 FAIL）；改用 reader＋HTTP bytes 比對。
6. 不得用 repo 的 `scripts/imap/imap-admin`（77ede35a）重裝正式 helper（審查 #11：正式現行是 0e6de078）。
7. 期限：v3.2 的試跑閘門讓 2026-10-16(Fri) 15:10 起排程全部 STOP（審查 #1，與既知一致）；今天沒部署就只剩週五 09:00 備援窗口。
