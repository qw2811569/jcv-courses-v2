# [開發][P4] IMAP v3.4 候選：測試機遠端驗收（夜間自然低負載時段；不部署正式）

前次（2026-10-15 16:0x）在 `/mnt/data/worktrees/jcv-courses-v34`（`feat/imap-v34` @ `8c07681`）完成跨模型複審與本機測試（IMAP 516/516），但測試機驗收因開發機負載高、600 秒低負載准入逾時而 NO-GO，VM 沒開機。報告：同 worktree `docs/specs/imap/reviews/2026-10-15-v34-candidate.md`。exact tar SHA256 `de4f9c08db65c10b2a2ee8faf83e44ad53f644b31338fa56f8ea31f5c1fe48c3`（重算確認，不重建）。

## 做

1. 照前次報告的 staging 步驟與門檻（不降低任何門檻；load1<8 嚴格准入）：按需開機 → current early／full 各 30×2＋HTTPS 子集 36×2，0 FAIL 且兩輪 JSON 相同 → 測試機上驗等鎖情境（模擬 watchdog 持鎖）與 nextExpectedAt 期限 → 回滾、關機讀回 TERMINATED → 開關機區間記入 `/home/chenkuichen/app/test/.tmp/gcp-spend/config.json` 的 jcv-staging running 陣列。
2. **本次不請任何人讓出機器**（本人方向：開發機只寫程式，不再協調安靜時段）。准入等不到就繼續等下一批，最晚 05:30 開始收尾；未完成照實寫 NO-GO 與已完成批次數字。
3. 更新同一份候選報告（GO／NO-GO、數字、部署窗口事項含 service 逾時 30 分鐘建議），commit＋推送（0 webhook）。不部署正式、不發真 Telegram、不呼叫 FinMind。Joyce 要 reauthentication 就停下，不自行處理。

## 回報（繁體中文，短）

GO／NO-GO；三組兩輪數字；部署窗口事項；commit。
