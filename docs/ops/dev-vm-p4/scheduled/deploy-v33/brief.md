# [O1][P4] IMAP v3.3 正式部署＋watchdog timer 改 05／35 分（2026-10-15(Thu) 窗口）

**本人授權**（IMAP-R022，主工作樹 `lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl`）：本人 2026-10-15 01:4x 對 Claude 選項回覆「a」＝部署 v3.3 exact tar，並在同一短效特權窗口把正式 `jcv-imap-watchdog.timer` 改為每小時 05、35 分。只限這兩項。

依據：`/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3/docs/specs/imap/reviews/2026-10-14-v33-night-validation.md`（GO，commit `11318da`）§「2026-10-15(Thu) 09:00 O1 窗口」步驟 1～4；Claude 複審 PASS 與 /code-review 補充：主工作樹 `docs/specs/imap/reviews/2026-10-14-v33-go-claude-review.md`（**部署前完整讀「補充」7 點**）；交接 `/home/chenkuichen/app/test/.tmp/codex-handoffs/2026-10-imap-v33-night-verification.md`。

## Exact

- 候選 tar `/home/chenkuichen/.local/share/jcv-imap-v33-candidate-r2-20261013/code.tar` SHA256 `b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59`；manifest `868980be590c7970e80674579dfa1515fc09b7c58bdc38c1c69b81144f47cf85`。
- 回滾 tar `/home/chenkuichen/.local/share/jcv-imap-page-v32-candidate-resume2-20261010/code.tar` SHA256 `fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`。

## 做

1. 開工：shared-context check；重算兩份 tar SHA；native 正式 VM／project／IP、Joyce token 與權限；保存開工 program/site current/previous、selector、timers（含 `systemctl list-timers` 與兩個 timer unit 原 bytes／SHA）、P2 health、HTTP bytes。**Joyce 要求 reauthentication 就停下，請本人登入，不自行處理。**
2. 部署前檢查 FinMind 剩餘量（只查帳號狀態，runtime 讀正式端 token、不印不存）：剩餘 < 300 就等到下一個整點後再查，最晚 12:00 收窗。
3. 照報告步驟 2：短效特權窗口只在 `/opt/jcv-imap/approved-bundles.json` 追加 b33 SHA（保留 fee08），atomic replace、讀回。
4. **watchdog timer 修改**（同窗口）：`jcv-imap-watchdog.timer` 的 `OnCalendar` 由 `*-*-* *:00,30:00 Asia/Taipei` 改為 `*-*-* *:05,35:00 Asia/Taipei`，其餘欄位不改；保存原 bytes 與 SHA、daemon-reload、`systemctl list-timers` 讀回下一次觸發是 :05 或 :35。publisher timer 不改。
5. 照報告步驟 3 部署：**避開 :00／:30／:05／:35 前後各 2 分鐘**開始 rebuild（例如 09:10～09:25、09:40～09:55）。驗收不只看 DEPLOY_ACCEPTED（審查 #2），還要讀到 v3.3 的 attempt 歷史紀錄（`runs/history/<runId>.json`）與 b33 程式指紋、program pointer、reader 發布日期／scope／bytes／SHA、route／auth、P2 基線。**不要用 `scripts/imap/verify-authenticated.py`**（審查 #12）；**不要用 repo 的 `scripts/imap/imap-admin` 重裝 helper**（審查 #11）。
6. 失敗：依報告步驟 4 回滾（fee08 exact tar 重部署；`--rollback` 只還原 payload 不算 program 回滾）；watchdog timer 用保存的原 bytes 還原並 daemon-reload；approved-bundles 撤回本次新增項。
7. 同一窗口唯讀：讀 2026-10-12～2026-10-14 jcv-imap／jcv-imap-watchdog 的 journal，確認 18:30、20:00 是否為 IMAP_RUN_BUSY（審查 #4 根因），以及 10/13 22:40 G-CAL-01 的確切錯誤行。只讀，寫進報告。
8. 收尾：關閉短效管理入口；交付報告與精簡交接；native receipt refresh／check；commit＋推送（0 webhook）。不發真 Telegram、不呼叫 FinMind 資料端點。

## 回報（繁體中文，短）

部署成功／回滾；v3.3 attempt 歷史讀回；watchdog 新觸發時間；journal 結論；commit。

## 續接（2026-10-15 10:4x）

前次 08:52 因 Joyce `Reauthentication failed` 停在開工檢查，正式未動。本人 10:4x 回覆「已登入」；Claude 10:43 以 Joyce account 讀正式 VM `RUNNING` 確認可用。現在從步驟 1 重做（前次已過的檢查可快速重驗）。**收窗期限 12:00**：若 11:45 前無法開始 rebuild，停下回報，改週五 09:00 備援窗口；rebuild 開始時刻仍避開 :00／:05／:30／:35 前後各 2 分鐘。

## Claude 裁定（2026-10-15 10:5x）：驗收證據路徑

brief 步驟 5 寫的 `runs/history/<runId>.json` 是 Claude 依早期方法文件的錯誤路徑。**接受 v3.3 實際寫出的 `runs/attempts/<attemptId>-start.json` 與 `-finish.json` 作為「新程式真的跑過」的證據**，條件：①兩檔都在本次 rebuild 時間窗內產生；②記錄的程式指紋／manifest 對得上 b33（`868980be…`）；③finish 的結果與 DEPLOY_ACCEPTED、program pointer、reader 讀回一致。其他驗收項不變。前次 10:54 停點之前的預檢（FinMind 剩餘 5,970、journal 調查）已完成，可沿用；從特權窗口步驟接續。**11:45 前要開始 rebuild，否則停下改週五。**
