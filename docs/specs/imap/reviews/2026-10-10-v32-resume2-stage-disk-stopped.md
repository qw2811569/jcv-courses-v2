# IMAP v3.2 N62：開發機磁碟硬門檻中止

2026-10-10(Sat) 15:35:35 UTC 保全讀回：降低為單引擎、1 page 的新測試機矩陣已完成 3/1080 案例，皆 0 FAIL，隨後因根目錄跌破原有 20 GiB 硬門檻停止。這輪不構成完整驗收，也不能與先前 194 案例合併充作兩輪。

原矩陣、resource evidence、driver/progress 與 native preflight 已逐檔 hash、archive 全量讀回驗證；15 檔、archive SHA `5a7189ee9922adeaa26830624f9319c7c477165a6b2fcf51e4196a6e85433b76`。保全時根目錄剩 20.117 GiB；不能因此認定後續會持續高於門檻。未降低門檻、延長 timeout、修改 checks，未清理其他負責人的檔案或操作正式環境。

本工單可清理的舊 `imap-v32-*` 輸出不足 100 MiB，無法提供數 GiB 的穩定餘裕。已向使用者提出容量依賴，並先獨立執行剩餘回歸。容量穩定後仍須重新跑完整測試機 540×2，再跑 current early/full 各 30×2；已通過的本機兩輪與 native deployment/replay/rollback/HTTP 證據保留，各項來源重驗後才能續接。

[保全收據](evidence/2026-10-10-v32/resume2-stage-disk-stopped/receipt.json)。外部完整保全：`/home/chenkuichen/.local/share/jcv-imap-v32-resume2-evidence/stage-disk-stopped/`。此頁記錄未完成狀態，不是最終 PASS 報告。
