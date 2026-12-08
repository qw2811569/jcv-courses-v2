# IMAP v3.2 N61：測試機矩陣 resource admission 中止

2026-10-10(Sat) 15:15:54 UTC前後，194/1080已完成案例皆0FAIL；因global load持續超過24，原600s准入期限中止。不構成完整540×2驗收。沒有足夠process CPU證據把全部壓力唯一歸給某一程序，未放寬門檻／斷言／timeout，未碰他人輸出或正式環境。

所有272個輸出檔先逐檔hash、archive讀回全量驗證，再刪除舊workbench；archive SHA391b8177a1d52a0c101e01054bb0421952206be1545ad5541da6bca4b311305c，原resource/logs/progress與inventory另存。根目錄曾接近20GiB，協調紀錄已更新；空間變動不歸因本任務清理。

staging CLI page-concurrency由2降1，仍single engine；完整fixture/current early/current full都重新各跑兩輪，原case120s/resource600s/20GiB與所有checks保持。source/e2e/renderer未改，本機兩輪仍有效。已通過的native工具／early／rollback／HTTP收據全部SHA重驗，fresh native helper/service/P2/timer/oldEarly/pointers檢查後，只從完整HTTPS矩陣重新執行，不能把194case接成PASS。

此頁是中止與續跑決策收據，最終矩陣／回歸待完成。外部保全：/home/chenkuichen/.local/share/jcv-imap-v32-resume2-evidence/stage-resource-stopped/；[保全收據](evidence/2026-10-10-v32/resume2-stage-resource-stopped/receipt.json)。
