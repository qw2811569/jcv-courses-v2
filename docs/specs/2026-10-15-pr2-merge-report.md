# PR #2：合併正式 v3.3 與 IMAP CI 第 2 層

2026-10-15(Thu)。本人同意 PR #1 合併與另開程式 PR；此 PR **交 Claude 複審，Codex 不合併**。只在開發機新 worktree `/mnt/data/worktrees/jcv-courses-pr2` 操作，不部署、不操作測試／正式 VM。

## 來源與合併

- base：`migration/standalone-20261007` @ `0c61e6c06b213f1f6e02319cde058957cc0096dc`（PR #1 已合併）。
- source：`feat/imap-v33-continuous` @ `dcc2904b174c52faf543efba8de92e327aff52dc`；使用真正 merge commit、保留兩個 parents，未 squash，不納入 `feat/imap-v34`。
- branch：`chore/merge-imap-v33-into-main`。本任務未寫入主工作區、`imap-charts-v3` 或 `jcv-courses-v34`；三者 HEAD 維持 `ad184eb`／`dcc2904`／`8c07681`。其他 agent 的並行未追蹤檔不納入本次。
- 衝突共 **3 檔**；`CLAUDE.md` 自動合併，另補大型 fixture 還原入口說明。

| 衝突檔 | 採用與理由 |
|---|---|
| `docs/specs/imap/reviews/2026-10-09-page-v3-claude-review.md` | 主線為逐 byte superset，保留主線；功能分支是主線前綴 |
| `lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl` | 主線為逐 byte superset，保留主線；功能分支是主線前綴 |
| `migration/p4-release-readiness.md` | 兩邊 IMAP native 歷史與 v3.2／早版 runbook 依序全部保留；沿用各節時間與驗收界線 |

owner rulings：主線 22 筆完整保留；功能分支 13 筆是主線逐 byte 前綴。程式／archive 原件以 v3.3 為準；唯一測試行為調整是 boundary receipt 改寫暫存目錄。release-readiness 兩邊歷史節全文保留，其日期與當時驗收限制仍適用；本 PR 不把歷史 v3.2 節當作現行 v3.3 native 收據。

## 檔案與大型原件

首輪報告加入前相對主線 2934 檔（{'M': 6, 'A': 2926, 'D': 2}）；本報告另外新增 1 檔；其後遊戲測試 flaky 修正再增 1 個修改檔，最終共 2936 檔。沒有 tracked blob >5,000,000 bytes；已檢 index 最大檔 4,870,228 bytes。PR #1 的 tar／payload／secret ignore 保持有效。

合併後原有 10 個大檔，其中 2 個已在主線。原件保留在本機與來源歷史；現行 index 使用 **11 個無損 gzip 分片**（每片 ≤3,000,000 bytes，重複原件共用），共 18,698,253 bytes。`migration/large-fixtures/manifest.json` 綁定原大小、SHA256、source commit／blob 及每片 SHA256；`scripts/restore-large-fixtures.mjs` 離線還原到 ignore 的原路徑，既存 bytes 不符即拒絕覆蓋。npm pre hooks 在 `test`／`test:imap`／`check:frozen` 前還原。archive／frozen manifest、研究內容與原件 bytes 不改。直接跑其他 fixture 消費者先執行還原命令。

| 原路徑 | bytes | 原件 SHA256 |
|---|---:|---|
| `frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/derived/stocks.json` | 8619052 | `941c6d5bfceb6750372bd57b2a5ea708cb36a7c622f045318af84e212fa44873` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/coverage-data.json` | 5273393 | `986e8eccf808b709f459308490320f0897cd2bf55ca637362a0570c8485b5603` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/derived/research-queue.json` | 7182409 | `94524d643691011d7e3e081ea3d836b9f4bfbeca815c91377bfc8b32f141a175` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/derived/stocks.json` | 8619052 | `941c6d5bfceb6750372bd57b2a5ea708cb36a7c622f045318af84e212fa44873` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/1560-20260811.pdf` | 7615688 | `4c7efae2a9cd1ee85d4e2cde82c2af00f23c8250f03d61848f2e401e2f78027f` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/1560/20260811-presentation.pdf` | 7615688 | `4c7efae2a9cd1ee85d4e2cde82c2af00f23c8250f03d61848f2e401e2f78027f` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r91-q4-audit/group-b/raw/6442-ezconn-20260313.pdf` | 8999904 | `49ee96c5719feeabca3c9015458847af3278d0216eedd0fe1903939432c709b7` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r91-q4-audit/group-c/raw/1560/20260811-presentation.pdf` | 7615688 | `4c7efae2a9cd1ee85d4e2cde82c2af00f23c8250f03d61848f2e401e2f78027f` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/raw/excluded-securities.json` | 19279540 | `ce6b392e45ada05bca6ffa63a664c0c40ae9ace3d14fc04dde250b418510a7b7` |
| `lecture/新手投資講座/完整備課網站驗收/2026-09-20-R78/research/hantang/raw/catalyst-mops-t100sb02_1-2404-114.html` | 5065680 | `2a1b6fcd24050551479135b92dad7a98a6ef39533bcf6a6904ac932e84398537` |

## CI 第 2 層

第一層既有 `npm test` 保留；checkout full history 後以 PR base/head 的 `git diff` 判定兩個路徑：`lecture/新手投資講座/industry-map/**`、`scripts/imap/**`。只有這兩處有差異才跑 `imap-tests`，依賴第一層通過；文件／其他路徑不啟動第二層。非 PR 既有 push 事件用 before/sha。diff 錯誤直接失敗。

第二層 Ubuntu／Node 24、timeout **8 分鐘**：`npm ci --ignore-scripts --no-audit --no-fund`、`npx --no-install playwright install --with-deps chromium`、`npm run test:imap`。只裝 Chromium；不放 secrets，不呼叫市場／FinMind API；套件及瀏覽器安裝使用下載站。測試以 fixture／注入 transport 和 loopback HTTP 運作。

5 個 browser boundary receipt 用 `mkdtemp(tmpdir())` 並在 test cleanup 刪除，不改歷史 tracked 收據；CI 在測試前與 `always()` 後均檢查 `git diff HEAD` 為空。runtime renderer／engine／pipeline 邏輯維持來源。

本機：`npm ci` PASS；`npm test` PASS（64 server tests、105 frozen files）；`npm run test:imap` **495/495 PASS**，137.372 秒。獨立空目錄已驗 10 個大檔還原與第二次 idempotent SHA 驗證；既存原件被改、分片 checksum 被改均拒絕，恢復正確分片後成功還原。path filter 的純文件／真 PR／scripts-imap 3 案通過。GitHub 兩個 clean checkout 都各還原 10 個原件，frozen 105 檔與 archive restore tests 通過。1732 個 source 程式／資料原路徑逐 blob 比對，只有本報告列明的 boundary test 與 owner rulings 兩檔不同。

## 秘密掃描

沿 PR #1 同 11 組 strict regex；用 ripgrep 線性引擎掃本次新增／修改檔案，額外掃還原的原件明文，避免壓縮分片遮蔽內容。不掃其他工作區或 `.env`。初掃 2928 檔、**314 命中／99 檔**，沒有未處理疑慮。逐檔 SHA256、規則、位置、判讀見 [秘密掃描收據](2026-10-15-pr2-secret-scan.json)，不記原始 matched values。

36 檔與既有 Claude triage 的 SHA256 完全相同（含 9 JWT 與 3 provider regex 命中）；這些是既有核准保留的公開頁面／已到期 guest JWT 封存原件，沿用私有 GitHub 逐 byte 核准，**不宣稱完全無 token-shaped bytes**。其餘 63 檔為測試假值、Bearer／Basic 程式串接、頁面 JSON-LD metadata、每股盈餘英文詞彙、公開導覽 key 或收據的授權文字。最後連同本報告／收據與遊戲測試修正共掃 2944 檔、314 命中／99 檔；報告說明改用中文以避免說明文字重複誤報。未提交新私人憑證、私鑰、實際 .env、owner-auth 或 htpasswd；原 archive 不去敏改寫。

## GitHub CI 與分鐘（首輪 native 收據）

[run 38720518312](https://github.com/qw2811569/jcv-courses/actions/runs/38720518312)，HEAD `c1183e4859c823e4eca8475b5097fa874c717336`，**SUCCESS**，2026-10-15(Thu)。

| job | native job ID | 結果 | job 牆鐘秒 | 向上取整預算分鐘 |
|---|---:|---|---:|---:|
| quick-checks | 116373640874 | SUCCESS | 40 | 1 |
| imap-tests | 116373920907 | SUCCESS；495/495，137.415 秒 | 189 | 4 |

第二層含 fresh checkout／npm ci／Chromium install／還原／測試／兩次 receipt diff 共 **3 分 9 秒**，符合 ≤8 分鐘。前後 receipt diff steps 均 SUCCESS，沒有歷史收據被改寫。整個 run 236 秒；預算估 5 分鐘。native timing `UBUNTU.total_ms=0`、兩 job duration_ms=0，**實際計費 UNKNOWN**。

推送前後 native webhooks 都為 0，private=true。CI 原始 run/jobs/timing 與 log 留新 worktree `.tmp/pr2/run-38720518312-native.json`／`ci-run-1.log`；5 分鐘預算估與 UNKNOWN 實帳已追加共用帳本。本報告補齊會觸發下一輪，最後 HEAD checks／最終分鐘以 PR Checks、PR 說明與共用帳本為準，不無限回填報告。

本機與 GitHub 證據只證明本 PR 合併候選與 CI，不證明新部署。Claude 獨立複審已透過既有 launcher 送出；合併由 Claude 主責接手，Codex 沒有執行 merge。

實際計費以 native timing／billing API 為準，total_ms=0／無 scope 時寫 UNKNOWN，另列每 job 向上取整的牆鐘預算估值。追加 `/home/chenkuichen/app/test/.tmp/ci-free-research/github-free-minutes-ledger.md`，不改既有列。

## 最後 HEAD 的既有測試誤報修正

補報告 commit `b66c31d` 的 [run 38721119971](https://github.com/qw2811569/jcv-courses/actions/runs/38721119971) 第一層 FAIL（63/64，37 秒；第二層 skipped）。原因是 `real-mode/server.test.mjs` 對整份 JSON 使用 `includes('2615')`，隨機 `crypto.randomUUID()` 的玩家 ID 碰巧含 2615，被誤判為股票身分洩漏；不是 runtime 洩漏。以含 2615 的固定 UUID 已確實重現舊斷言失敗。

只修同檔測試：在文字洩漏比對前，排除從 join 回傳收集到的已知玩家 UUID；數字未來價、股票身分、主力暱稱與未公布消息檢查保留。測試固定產生包含 2615 的合法 UUID，並明確驗證真正 `stock: '2615'` 仍會留在檢查內容中。遊戲 server／API／正式資料不變。修後 targeted test PASS，全 `npm test` 64/64＋105 frozen files PASS。

失敗 run 的預算估 1 分鐘、native billable UNKNOWN 也已追加帳本，不刪除失敗紀錄。修後最後 HEAD 的成功 run 於 PR 說明／Checks 與帳本補證；報告不以無限提交追逐自己的檢查。
