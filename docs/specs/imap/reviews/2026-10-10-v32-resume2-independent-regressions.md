# IMAP v3.2：磁碟中止後獨立回歸 checkpoint

2026-10-10(Sat) 本次序列回歸全部 PASS：IMAP/charts/tools 535 tests、遊戲 64 tests、frozen-inputs 105 files、deploy scope、staging tools 13 tests、native identity 3 tests；各 process exit 0。這是原工單指定範圍，並非 repo-wide `check:all`，也不能代替尚未完成的 HTTPS 矩陣。

原始 log SHA 經讀回核對，完整 log 與收據保留於 [evidence](evidence/2026-10-10-v32/resume2-independent-regressions/receipt.json)。測試重寫的五份 tracked boundary receipt 已另存本次 evidence，再恢復測試前 HEAD bytes；未重設原始工作樹或還原他人的來源修改。

本機完整兩輪與 native staging deploy/replay/rollback/HTTP 已完成；測試機完整兩輪和 current early/full 各兩輪仍受 N62 開發機容量依賴阻擋，不能宣告 v3.2 全部驗收。
