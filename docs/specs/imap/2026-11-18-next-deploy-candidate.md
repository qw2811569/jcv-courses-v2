# 下一個產業地圖離線部署候選包

候選包已打好，tar SHA256 為 `4fab433634f8beb570b4751055fce7edb60e2c3b071563933f18a0c9c8785b9f`，只含包內檔案的採用探針通過。
本人不用動手；由維運先補好真正接收門的兩個精確例外，再另票部署。本票沒有部署，也未查核 OPS-23 是否已上線。

## 包的身分與回退

SHA256 是檔案內容指紋；manifest 是逐檔路徑、大小與指紋清單。離線來源為本輪主線 HEAD `93cda957ce58dbd1b9b6dad7bbafcf35a66b8148`，已包含 JC-75 與 JC-71。沒有修改打包腳本或其他程式。

| 項目 | 新候選 | 比較基準／rollback |
| --- | --- | --- |
| 來源 commit | `93cda957ce58dbd1b9b6dad7bbafcf35a66b8148` | `22c282119efe35981dafadc407ddc4b42430f659` |
| tar SHA256 | `4fab433634f8beb570b4751055fce7edb60e2c3b071563933f18a0c9c8785b9f` | `51b3d69ea3cf3517dde73c3c26a002d0d7cd2419f59831da8f05b3aadea486f2` |
| manifest SHA256 | `24ce5b2a459967754229427c8c4067f453dcdcbdefc90909560ea2c7b30e9447` | `9c11f4812ead35d90a5835af96ec9fb3a0c5cf2572fee087a5fcbd8bef708d8b` |
| manifest 檔數 | 1415 | 1406 |

新 tar 為 21934080 bytes，另含 manifest 本身及兩個原有 npm symlink，共 1418 個 tar 成員。候選位於本任務 `.tmp/candidates/jc76-93cda95/mainline-ledger/code.tar`，同目錄有 `bundle-manifest.json`。比較使用本機保全區的 `final-22c2821/mainline-ledger/code.tar` 原件，已核對完整 tar／manifest 與來源身分，沒有用 Git diff 代替包差集。

rollback 指回上述 `22c2821`／`51b3d69e…` 包及其 release，沿維運原程序保留資料根、帳本與已安裝政策。本票不操作回退；`51baaa55` 歷史包只是 builder 的固定比較輸入，不能代替本次回退目標。builder 同時產生的 C09 與 monitor 輸出不屬本次部署交付。

## 對 22c2821 包的逐檔差集

新增 9 件、修改 5 件、刪除 0 件；下表包含 manifest 本身。`I/` 代表 `lecture/新手投資講座/industry-map/`。每檔前後完整 SHA 在 `.tmp/candidates/jc76-93cda95/audit/currentLedger-to-mainline.csv`，proof 亦保留副本。

| 變動 | 路徑 | 用途 |
| --- | --- | --- |
| 新增 | `docs/specs/imap/reviews/2026-10-09-p2-claude-review.md` | 補齊 a 簽核參照的審查原件。 |
| 新增 | `I/ledger/adoption-retry-errors.mjs` | 將重試例外轉為安全的原因碼與類別常數。 |
| 新增 | `I/research/approvals/2026-10-09-a-dates-v2.json` | 補齊 a 的日期修訂簽核參照。 |
| 新增 | `I/research/approvals/2026-10-09-a.json` | 補齊 a 的原簽核及 supersedes 鏈。 |
| 新增 | `I/research/judgment/2026-10-08-legacy929.json` | 補齊 a 的前版判斷及其末端參照。 |
| 新增 | `I/research/legacy-929/pipeline/score-rubric.json` | 保留 rubric 綁定的歷史來源。 |
| 新增 | `I/research/proposals/2026-10-09-headlines.json` | 補齊 a 變動欄位的採用提案。 |
| 新增 | `I/research/reviews/2026-10-09-headlines-codex-review.md` | 補齊 headlines 提案的簽核審查參照。 |
| 新增 | `I/test/fixtures/legacy-929-assembled-input.json` | 補齊採用祖先鏈最末端原件。 |
| 修改 | `I/ledger/daily.mjs` | 重試失敗的日報留下 reasonCode／exceptionClass。 |
| 修改 | `I/ledger/intake-contracts.mjs` | 匯入契約接受上述 optional 欄位並限制合法值。 |
| 修改 | `I/ledger/store.mjs` | 讀取 flat 與 events 兩種既有帳本目錄，以已驗 hash 去重。 |
| 修改 | `source-metadata/package.json` | 記錄主線新增輪替測試入口；不替換包內執行用 package.json。 |
| 修改 | `bundle-manifest.json` | 更新來源 commit、逐檔大小與 SHA 清單。 |

`industry-map-rotation/` 的實際 payload 檔數為 0，因此本包沒有輪替新根或其接線。上述 source-metadata 的測試 glob 不表示輪替進入正式 runtime。

## 本輪離線驗證

既有 `build-deploy-candidates.py` 使用完整 `--source-commit`、固定原包／C09／old-ledger 與上述 comparison tar，在新目錄完成。另實跑 `verify-offline-candidates.py`，結果 `PASS_OFFLINE_BYTES_ONLY`：21 份採用相依、120 份第一方 runtime Git blobs、253 個字面相對 imports 均通過；npm 依賴 bytes 保留。

兩個 temp root 分別只從舊／新 tar 解開，逐檔驗 bytes、集合及兩個 symlink；沒有從 checkout 補檔。相同 `release-bundle-adoption-probe.mjs` 在舊 root 重現 c 的 approvalEvidence／capture retry `ENOENT`、adoption／completed／intent 皆 0；新 root 的 a／b／c 均 PASS，c lineage 為 4。各 selector 重試兩次仍只有一份 adoption／completed，intent 為 0、資格維持 unknown。這是 TEST/SYNTHETIC 離線採用，未讀寫真帳本；探針後兩個 release root bytes／集合未變。

新舊包 `filing-carry-policy.mjs:11–16` 綁定的 17 份實作檔逐件 bytes 相同，並額外核對提案及 6 份量測檔。兩個解包 root 的實際函式輸出如下，全部前後相同：

| 指紋 | 22c2821 舊包＝93cda95 新包 |
| --- | --- |
| filingPolicyBindings implementationSha256 | `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae` |
| proposalSha256 | `bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165` |
| A rule | `2e2b35cb9cc198747833fa401c99df2670f2ae9e89f3c0df9310187c52d356a6` |
| F rule | `abc9f802fba625c3485fcaaa50832713eaa6ed4e35f50279a485271d4f1bdd23` |
| G rule | `61c86f182030c2675770dea18b34a4071d9b9cbf66ea4b85e27376f959bb763d` |
| measurementApprovalSha256 | `42e60673a662f10da153a28bc6c14adcb793e57a73718731979e12536f69635e` |

所以本包沒有改變既有沿用政策的程式／提案綁定；不代表正式政策已安裝、未到期或新排程已成功。仍沿用原期限與原拒收條件。

依 JC-62／JC-58 要求，以解包候選建立 current symlink，從 `/tmp` 經絕對 symlink 路徑實跑：組裝工具 `--help` 印出用法、exit 0；daily 缺 root 回 `--root required`、exit 1；run-live 僅用程式目錄作無效 root，回 `G-PROV-01`、exit 2，於憑證／外部 I/O 前拒絕，沒有執行 live 流程。詳細收據在 `.tmp/jc76-proof/` 的 build／verify logs、adoption-baseline／candidate.json、package-gates.json。

## 維運上線前置條件

依 [JC-75 closure 的 R1](2026-11-18-runtime-adoption-bundle-closure.md)，真正接收門由 jcv-ops `imap-carry/control.py:188–198` 產生 helper，`:253–254` 驗包。維運須先加下列完整 path→固定 SHA 精確例外，否則此包會在 `control.py:253` 被安全擋下；只增加路徑而未驗固定 SHA 不算完成：

| 完整路徑 | 固定 SHA256 |
| --- | --- |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json` | `9bd643e023503f021b927fbdde22b43f59ca1c133c34ebb0cb401b8e5a5a2889` |
| `lecture/新手投資講座/industry-map/research/legacy-929/pipeline/score-rubric.json` | `66270785f1fb3064ab04a571e1e33461545995dc28875126d13039cb6803efef` |

保留 native helper 的 ledger／carry 精確路徑與原 scope／控制保全，不用 P4 的 imap-admin 整份覆蓋。維運另驗正確原件可收、錯 SHA／相鄰 test／改名路徑仍拒收，綁定 controller／helper／rollback 與本包完整 tar／manifest／檔數／差集，安裝後 native SHA 讀回。本票只交待辦，未改 jcv-ops 或真正接收門。

## 尚未證明

正式接收例外、部署／rollback、政策安裝及排程／網站／帳本自然恢復均未執行。新包不會修好舊 pending 保存的舊 repositoryRoot；自然完成仍須符合 closure 所列同 key、有效簽核與持續帳本條件，不改 pending。sandbox 未跑全套 npm test／test:imap；主機檢查與交接文件 PR CI 交 Assistant／Herdr 針對文件 commit 接續，不能以本機離線 PASS 代替。

共用環境 check 在 sandbox 因唯讀 lock 失敗，主機重跑未取得結果後停止等待，未宣稱 PASS；本輪僅離線工作，無 VM 操作。mode: return-to-caller；standalone_shipping_skipped: true。
