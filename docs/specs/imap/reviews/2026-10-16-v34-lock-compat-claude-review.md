# v3.4 鎖跨版本相容修正：Claude 複審

- 對象：`feat/imap-v34` commit `e19ba9d`（Codex），2026-10-16(Fri)
- 結論：**方向正確，但部署前要再補一項**（見「必修」）。

## 確認

- v3.3（source `23049d12`）publish／budget 用 `mkdir`、run 用 flock，與 diff 中的 `test/legacy-v33-locks.mjs` 一致。
- 新做法：先持有獨立 `.flock`，再在 helper 內原子 `mkdir` 舊路徑，成功才 READY。新舊兩版持鎖時互相判忙；舊版不會再被 v3.4 留下的 regular file 擋死（夜間 staging `IMAP_PUBLISH_BUSY` 的根因）。
- `locks.test.mjs` 本機重跑 18/18 PASS（不含瀏覽器）。
- 實測（開發機 scratchpad，假 root）：對持鎖程序整個 process group 送 SIGTERM（等同 systemd 預設 `KillMode=control-group` 的正常停止），舊路徑目錄會被清掉。

## 必修：v3.4 自己硬崩潰會留下孤兒目錄

同樣的實測改送 **SIGKILL 給整個 process group**：`state/publish.lock` 目錄留下，之後新舊兩版都判忙，要人工 drain＋隔離才恢復。重開機、斷電、`systemctl kill -s KILL` 都屬這類。修正前的 v3.4 純 flock 不會有這個問題（commit 37ba0b6 改 flock 的目的就是「被殺掉的 publisher 不再把網站鎖住」），所以這是本次修正帶來的退步。機率低（publish 與 budget 的持鎖時間短），但後果是正式頁面停止更新。

建議修法（便宜、不放寬互斥）：
1. helper `mkdir` 成功後，立刻在目錄內寫入 v3.4 專屬標記檔（例如 `owner-v34`）；EXIT trap 改為先刪標記再 `rmdir`。
2. 取得 `.flock` 後若舊路徑目錄已存在：**只有**目錄內有 v3.4 標記時，才判定為 v3.4 孤兒（活著的 v3.4 持有者必然持有 `.flock`，我們拿得到 `.flock` 就代表它已死），留收據後移除並繼續；沒有標記（v3.3 建的，或極短窗口內崩潰）維持 busy，照現有文件人工復原。
3. 測試補：整個 process group SIGKILL 後 v3.4 可自動恢復、v3.3 也可在 v3.4 重取後恢復；無標記目錄仍判忙且原件保留。

v3.3 的 `finally` 用 `rm -rf`，目錄內多一個標記檔不影響舊版釋放。

## 其他

- 刪除舊測試「mkdir 留下的目錄不再擋住」是刻意的行為改變（改為 fail-closed），合理；正式機目前 v3.3 正常發布（10/15 20:00 成功），沒有既存孤兒。
- 部署報告與 `migration/p4-release-readiness.md` 的回滾步驟可以保留；補上標記後，第 3 步人工隔離只剩 v3.3 孤兒與舊候選污染兩種情況。

## 補修確認（commit `f8b6e37`，2026-10-16 19:2x）

- 做法照必修三點：`owner-v34` 標記；持有 `.flock` 時只有帶標記的目錄才寫收據、整個原件 rename 隔離到 `*.recovery-*/orphan`（不刪除），再重取；無標記目錄與 regular file 維持 busy。
- `locks.test.mjs` 本機重跑 24/24 PASS。
- 同一實測重做：整個 process group SIGKILL 後只剩 `publish.lock`＋`publish.flock`；v3.4 下一次取鎖成功並留下 `publish.lock.recovery-*/{orphan,receipt.json}`，之後 v3.3 舊函式也能取鎖。
- 剩餘窗口：`mkdir` 成功到標記寫入之間崩潰，會留下無標記目錄，照文件人工復原；可接受。
- **結論：PASS**，可進下一輪測試機完整驗收（新候選 tar 另記 SHA）。

## 第二輪 NO-GO 後的 harness 修正複審（commit `2cfc5ec`，2026-10-17 01:4x）

- `parallel.group-selection` 改用既有 `centerClick`（與 `parallel.replay-selection` 點同一顆 `[data-chart="E1-chart"]`，同 3000ms 上限、同 stable／hit／enabled／inView 檢查）；判定條件、timeout 未改，無 force／retry。理由：第二輪 9 筆有效 FAIL 全是此處 `locator.click` 的 WebKit 逾時，而同一按鈕以 `centerClick` 兩輪 1,080 次全過；單頁序列 v3.3／v3.4 各 40 次 0 失敗。屬 harness 一致性，不是放寬門檻。
- current full 前置：staging 固定切回已保存 full＋2099 current-page fixture 期限；remote target 開跑前讀 `status.json`，audit clock 不早於 `nextExpectedAt` 即 `INVALID_SETUP` 中止。
- 本機重跑 `v32-checks.test.mjs`＋`current-setup.test.mjs` 7/7 PASS。**PASS**，可跑第三輪。
