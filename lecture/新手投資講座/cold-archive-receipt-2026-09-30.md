# 8 月舊暫存樹雲端封存（2026-09-30）

- 本機來源：`docs/self-media/.tmp/csv-staged-tree/`，約 310 MiB，1494 個一般檔案；不是 git worktree，也沒有 symlink。
- 遠端：`gdrive:工作資料-冷封存/2026-09-30/csv-staged-tree.tar`，Google Drive 私有資料，323,225,600 bytes。
- 封存方式：`COPYFILE_DISABLE=1 tar --no-mac-metadata`，由標準輸出直送 `rclone rcat`，本機未建立第二份大 tar。
- 完整性：本機 tar 與 `rclone cat` 遠端 tar 的 SHA-256 同為 `6cd40deab7539362877d4d433b8335aabe970bdd71a069cfcf102d7a61b70787`；遠端 tar 可列出 1625 個 entries（含目錄）。
- 獨立重驗：Claude Opus 5.5 在 2026-09-30 重新打包本機樹，得 323,225,600 bytes 與同一 SHA-256；串流逐檔驗 1494/1494、目錄 131、越界或缺漏 0。Google Drive 伺服器端 SHA-256 亦一致。
- 路徑安全：遠端 tar 的 1625 個 entries 都在 `csv-staged-tree/` 之下，沒有上層跳脫路徑。
- 完整還原演練：遠端 tar 串流解到一次性目錄，按 [逐檔 manifest](cold-archive-manifest-2026-09-30.json) 比對；預期 1494 檔、還原 1494 檔，bytes 與 SHA-256 錯誤 0。一次性還原目錄已移除，該次演練未另留 log；以可重跑的封存 SHA 與逐檔 manifest 為憑。
- 抽驗：遠端 tar 中 `csv-staged-tree/lecture/新手投資講座/shot-line.mjs` 的 SHA-256 為 `c9f91328e2e731f8be6a7151df736ba9a2d8f60dc1415d018d29c024aaaa2fee`，與本機相同。
- git 後備：1443/1444 個不重複 blob 在本機 object DB；21/21 個 remote ref 與 GitHub 現況相符，884 個 blob 在 `origin/main`。唯一不在 git 的 `.pyc` 仍在雲端 tar。
- `cross_model_review`: Claude Opus 5.5，2026-09-30，**ACCEPT**；只允許移除精確的 `docs/self-media/.tmp/csv-staged-tree/`，不可用 `csv-*` glob。獨立覆核全文在工作區 `.tmp/cloud-search-20260930/claude-r4-run.log`。
- 移除結果：只移除 `docs/self-media/.tmp/csv-staged-tree/` 這份舊暫存原件；精確路徑已不存在。`df -k /` 可用量由 1,646,608 KiB 升至 1,964,072 KiB，增加 317,464 KiB（約 310 MiB）。本機這份原件已不能直接復原，但遠端 tar 已做完整還原驗證；旁邊的 `.tmp/csv-index-base`、現行 worktree、Podcast raw、MP3 都未移除。
- 邊界：此收據僅涵蓋上述一棵舊暫存樹，不涵蓋 Podcast 原始行情、PDF、MP3、現行 git worktree 或持倉資料。rclone `gdrive:` 目前使用即將停用的 shared client_id；Google Drive 檔案仍在，但應換成自己的 client_id 並再次演練還原。manifest 與收據另存於同一個 Drive 目錄，雲端讀回 SHA 一致。
