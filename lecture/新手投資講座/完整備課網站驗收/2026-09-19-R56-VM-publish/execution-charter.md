# R56 閱讀版整合發布

使用者已授權更新原 VM 與同一私人 Artifact。Codex 整合／VM 發布，Claude 獨立反證與原生同步。

本輪只更新私人講稿與課後閱讀版：白話解釋、刪除已合併的矛盾講授順序，接入兩張既有估值圖。投影主簡報與研究數值保持 R55 bytes。

正式基準：31b5288246e7f526af70f2eac0d814cf16421762e359201b8a3be281da5f2f7e（R55）。發布器與 R55 相同，僅批次標籤不同；12 個宣告路由覆寫到完整副本，內容與 manifest 驗證後原子切換 current，不重啟服務。

單一停點：來源 SHA、live baseline、隔離 replay 比對或獨立內容複驗任何一項不合即不切換。發布後 HTTP body 與本機逐 byte 比較。回滾指回基準 R55 release。

來源冻结見 .tmp/course-r56-reading/frozen-source.json，replay 見同目錄 replay-live.log，獨立審查見 vm-review.md。真人投影與彩排另列，不以本機測試冒充。

Claude 複審指出發布器不會自動回滾。採納明確執行責任：切換前不合就停；切換後的雜湊或 HTTP 回讀不合，Codex 立即把 current 原子指回上述 R55 基準。此為執行者處置，不宣稱腳本自動化。發布後另比較完整 release 的未宣告檔與基準一致。
