# IMAP v3.2 容量依賴：唯讀盤點與待批准方案

唯讀盤點確認 `~/.cache` 約32 GiB，其中 `codebase-memory-mcp` 約24 GiB。以下四份索引檔實際 allocated blocks 合計 **12.371 GiB**，足以提供本工單完整矩陣所需的額外餘裕；目前沒有刪除授權，未變更它們。

| 檔案（共同目錄 `/home/chenkuichen/.cache/codebase-memory-mcp`） | allocated bytes | mtime UTC |
| --- | --- | --- |
| jcv-code-dev-self-media.db | 4,467,331,072 | 2026-10-06(Tue) 05:46:40 |
| jcv-podcast-b4.db | 2,875,723,776 | 2026-10-08(Thu) 17:25:20 |
| jcv-podcast-fri.db | 2,894,991,360 | 2026-10-08(Thu) 15:59:25 |
| jcv-podcast-temp-review.db | 3,045,330,944 | 2026-10-07(Wed) 03:38:31 |

這是共用索引快取，超出原工單僅清理本任務舊 `imap-v32-*` 輸出的授權範圍，故已提出具體容量處理問題。若指定批准清理此四份，先重驗索引 client／設定引用／open handles／檔案身份與 source 可重建性；相關索引需重新建立。若發現仍在使用或無法證明可重建，保留原檔並回報，不將一次 `/proc` snapshot 當作永久停用證據。

2026-10-10(Sat) 15:47:11 UTC 可讀 `/proc` 的 cache handles 僅見 daemon log 與 `_config.db`，未見此四檔，但221個 process FD目錄讀不到，因此不能宣稱全系統無使用者。沒有停用 daemon、刪除 `_config.db`、canonical `jcv-courses.db`、r3b `.stage.*`、browser、模型或 package cache，亦未清理他人 worktree 或 `/tmp`。

替代方式是由其他負責人釋出至少10 GiB。本工單20 GiB disk硬門檻保持；容量穩定後重新完整540×2及current early/full各30×2，不能把中止partial結果接成驗收。

[完整唯讀 file/block/mtime/FD 盤點](evidence/2026-10-10-v32/resume2-stage-disk-stopped/shared-cache-inventory.json)。整體 home/tmp 的低優先序 `du` 有 permission-denied 目錄，不採作完整盤點；上表來自可讀 cache 的個別檔案 stat，未讀取資料庫內容或憑目錄名稱認定它們永久不用。
