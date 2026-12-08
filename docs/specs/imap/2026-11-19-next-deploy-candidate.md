# 下一個產業地圖離線部署候選包（JC-84）

候選包已打好並通過離線驗證，tar SHA256 為 `c6095094c303c293b3cbd0862ac691198bba1b1aa6b257c6a9dbcc85dbff801f`，包含帳本補件、重試原因碼與 11/18 停更修正。
本人目前不用動手；維運補好接收例外並核對完整 SHA 後，再以選項卡請本人決定部署，本票不部署。

## 身分、保全與回退

SHA256 是檔案內容指紋；manifest 是逐檔路徑、大小與指紋清單。來源取本輪開工時主線 HEAD `33a720c6124cfe6d0f8cf52d2e3b2c4e169e5366`，已包含 JC-71、JC-75 及 JC-83；沒有修改打包腳本或任何 runtime。

| 項目 | 新候選 | 已部署比較包／rollback |
| --- | --- | --- |
| 來源 commit | `33a720c6124cfe6d0f8cf52d2e3b2c4e169e5366` | `22c282119efe35981dafadc407ddc4b42430f659` |
| tar SHA256 | `c6095094c303c293b3cbd0862ac691198bba1b1aa6b257c6a9dbcc85dbff801f` | `51b3d69ea3cf3517dde73c3c26a002d0d7cd2419f59831da8f05b3aadea486f2` |
| manifest SHA256 | `304313f4da31e4115cc6204e36fff2178c18aa2a96bd4a7ebc8ed627544771ee` | `9c11f4812ead35d90a5835af96ec9fb3a0c5cf2572fee087a5fcbd8bef708d8b` |
| manifest 檔數 | 1415 | 1406 |
| tar 大小 | 21934080 bytes | 以保全原件比較 |

新 tar 另含 manifest 本身及兩個既有 npm symlink，共 1418 個成員。worktree 輸出為 `.tmp/candidates/jc84-33a720c/`，部署交付只取 `mainline-ledger/code.tar` 與同目錄 manifest；C09 與 monitor 是 builder 的伴隨輸出，不併作產業地圖部署包。monitor 的新版原因標籤若需上線，須維運另依原監看程序驗收；本包本身只更新 runtime 私人 STOP 收據。

Assistant 已將 `mainline-ledger/`、`monitor/`、`audit/` 與 `rebuild-receipt.json` 保全到 `/home/chenkuichen/.local/share/jcv-imap-candidates-20261116/jc84-33a720c/`。本票另外直接讀回該區 tar、manifest 與 rebuild receipt，三者 bytes 均與 worktree 相同；tar／manifest SHA 就是上表的新候選值，收據為 `proof/preservation-readback.json`。這是保全讀回，沒有部署。

離線驗證收據原本位於 worktree `.tmp/jc84-proof/`，並非 worktree 根目錄的 `proof/`；本輪已另複製至 `.tmp/candidates/jc84-33a720c/proof/`，請 Assistant 續補保全到同名目錄。已發布 recipe proof `11-18-sha-proof-807f` 亦保留本輪收據及手機／桌面實看截圖；不把 worktree `.tmp` 當持久保全。

rollback 回上述 `22c2821`／`51b3d69e…` 程式包，沿維運既有程序保留資料根、帳本及已安裝政策。本票未執行回退；`51baaa55` 只是 builder 固定輸入，不是本次 rollback 目標。

## 本輪實跑與驗收邊界

沿用 [JC-76](2026-11-18-next-deploy-candidate.md)、[JC-75 closure](2026-11-18-runtime-adoption-bundle-closure.md) 與 [JC-83 診斷](2026-11-18-post-deploy-stop-diagnosis.md)，本票依序完成來源／固定輸入核對、打包、政策綁定、純包採用、JC-83 單檔、接收盤點與文件交接。候選包與收據不 commit，只有本文件進 Git。

```sh
python3 -B scripts/imap/build-deploy-candidates.py \
  --source-commit 33a720c6124cfe6d0f8cf52d2e3b2c4e169e5366 \
  --out .tmp/candidates/jc84-33a720c \
  --base-tar /home/chenkuichen/.local/share/jcv-imap-candidates-20261116/original-7322426.tar \
  --c09-tar /home/chenkuichen/.local/share/jcv-imap-candidates-20261116/c09/code.tar \
  --old-ledger-tar /home/chenkuichen/.local/share/jcv-imap-candidates-20261116/old-ledger-51baaa55.tar \
  --comparison-tar /home/chenkuichen/.local/share/jcv-imap-candidates-20261116/final-22c2821/mainline-ledger/code.tar \
  --comparison-tar-sha256 51b3d69ea3cf3517dde73c3c26a002d0d7cd2419f59831da8f05b3aadea486f2
```

`verify-offline-candidates.py` 另行實跑，沿用同 source／comparison tar／完整 comparison SHA，結果 `PASS_OFFLINE_BYTES_ONLY`：21 份採用相依、120 份 runtime Git blobs、253 個 mainline 字面相對 import 通過，執行用 npm 依賴 bytes 保持原包。完整輸出為 `proof/verify.log`。

兩個獨立 `/tmp` root 只由新／舊 tar 解開，先逐檔驗 manifest bytes、集合及兩個 symlink，再執行相同 `release-bundle-adoption-probe.mjs`。舊包 c 的 checkApproval PASS，但 approvalEvidence／capture retry 因缺 legacy judgment 回 ENOENT，adoption／completed／intent 皆 0。新包 a／b／c 的三項均 PASS，c lineage 為 4；各重試兩次仍只有一份 adoption／completed，intent 為 0、資格維持 unknown。這是 TEST/SYNTHETIC，沒有讀寫真帳本。

JC-83 的兩份既有測試以外置 harness（測試接線副本）執行，只改 import／resource 位址；所有 runtime 模組取自解包候選，通知標籤模組取自本次 monitor/program。沒有把 checkout runtime 補進 release root；測試原始 SHA 與改址後 SHA 留在 `proof/harness-receipt.json`。`post-deploy-stop.test.mjs` 33/33、`official-read-retry.test.mjs` 16/16 通過，涵蓋 2344 X 的零／正／負價差、不可解析仍 STOP，以及 body／網路最多三次恢復或耗盡。

同一測試改指舊包：X 可解析三例 0 pass／3 fail，body 恢復案例 0 pass／1 fail，重現 `G-CAL-01: response body unavailable`。候選包相應正件全過。Node 24 預設 process isolation 的輸出只顯示檔案總結果，因此最終用 `--test-isolation=none --test-reporter=tap` 留每個案例及 skip=0；兩份測試依序執行。探針與測試後再驗兩個 release root 的集合／逐檔 SHA／symlink，全部未變。

收據在本輪 `.tmp/jc84-proof/`，保全後對應 `proof/`：`package-audit.log`、`probe-runs.json`、`adoption-baseline.log`、`adoption-candidate.log`、兩份單檔及 baseline logs。未把離線合成成功稱為正式排程恢復。

## 沿用政策及量測指紋

新包 `pipeline/filing-carry-policy.mjs:11–16` 列出的 17 份檔案逐件與 22c2821 bytes 相同，提案及 6 份量測檔也相同。完整逐檔 SHA 在 `proof/protected-bytes.json`；另在兩個解包 root 實際呼叫函式，輸出如下，前後全部相同：

| 指紋 | 22c2821 舊包＝33a720c 新包 |
| --- | --- |
| filingPolicyBindings implementationSha256 | `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae` |
| proposalSha256 | `bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165` |
| A rule | `2e2b35cb9cc198747833fa401c99df2670f2ae9e89f3c0df9310187c52d356a6` |
| F rule | `abc9f802fba625c3485fcaaa50832713eaa6ed4e35f50279a485271d4f1bdd23` |
| G rule | `61c86f182030c2675770dea18b34a4071d9b9cbf66ea4b85e27376f959bb763d` |
| measurementApprovalSha256 | `42e60673a662f10da153a28bc6c14adcb793e57a73718731979e12536f69635e` |

所以換成此包不會因程式／提案綁定漂移使既有沿用政策失效；這不延長期限、不擴大股號或變更拒收條件。只沿用 2883 到 12/3 的已安裝狀態來自 brief 的 OPS-23 收據，本票沒有重新讀正式機政策。任一上述指紋不同即停，不交包。

## 對 22c2821 的逐檔差集

以完整 tar bytes 比較：新增 9 件、修改 9 件、刪除 0 件；下表含 manifest。`I/` 展開為 `lecture/新手投資講座/industry-map/`，完整前後 SHA 在 `audit/currentLedger-to-mainline.csv`。

| 變動 | 路徑 | 用途 |
| --- | --- | --- |
| 修改 | `bundle-manifest.json` | 更新來源 commit 與逐檔內容清單。 |
| 新增 | `docs/specs/imap/reviews/2026-10-09-p2-claude-review.md` | 補齊 a 簽核引用的審查原件。 |
| 新增 | `I/ledger/adoption-retry-errors.mjs` | JC-71 的重試安全原因碼與例外分類；daily 與 intake-contracts 直接匯入，不能排除。 |
| 修改 | `I/ledger/daily.mjs` | 重試失敗日報保存 reasonCode／exceptionClass。 |
| 修改 | `I/ledger/intake-contracts.mjs` | 接受並限制重試原因碼與例外類別。 |
| 修改 | `I/ledger/store.mjs` | 讀取 flat 與 events 帳本目錄，以已驗 hash 去重。 |
| 修改 | `I/pipeline/early-market.mjs` | JC-83 接受 TWSE X 的可解析價差、保留來源標記，並加入官方 GET 有限重試。 |
| 修改 | `I/pipeline/market-ingest.mjs` | full 官方 admission 接上同一個有限重試 wrapper。 |
| 修改 | `I/pipeline/stop-checks.mjs` | 列出安全原因碼，區分日曆／內容及官方讀取失敗。 |
| 修改 | `I/pipeline/stop-detail.mjs` | 保存 X／未知漲跌診斷、讀取失敗分類與有界重試明細。 |
| 新增 | `I/research/approvals/2026-10-09-a-dates-v2.json` | 補齊 a 日期修訂簽核。 |
| 新增 | `I/research/approvals/2026-10-09-a.json` | 補齊 a 原簽核與 supersedes 鏈。 |
| 新增 | `I/research/judgment/2026-10-08-legacy929.json` | 補齊 a 前版判斷與末端參照。 |
| 新增 | `I/research/legacy-929/pipeline/score-rubric.json` | rubric 的 SHA 綁定歷史來源；採用相依驗證要求完整來源，不能排除。 |
| 新增 | `I/research/proposals/2026-10-09-headlines.json` | 補齊 a 採用提案。 |
| 新增 | `I/research/reviews/2026-10-09-headlines-codex-review.md` | 補齊 headlines 提案的審查原件。 |
| 新增 | `I/test/fixtures/legacy-929-assembled-input.json` | approvalEvidence 沿祖先 judgment 讀取的末端原件；排除即重現 ENOENT，不能排除。 |
| 修改 | `source-metadata/package.json` | 保存主線測試入口資訊；執行用 package.json 與 npm bytes 沿用固定原包。 |

`industry-map-rotation/` 的 payload 檔數為 0；本包沒有輪替新根或啟用接線。source-metadata 裡新增的測試 glob 不等於 runtime 收錄。

## 正式接收例外：完整盤點

本輪取 `git show 22c2821:scripts/imap/imap-admin`，只執行其純 `judgment_path()`／`bundle_path()` 與 DOMAIN 常數，逐一判定新 manifest 的 1415 檔。原生檔 SHA256 為 `d27876fc89acc2095349e21c0378e2474435be884a0581d423bae857c16074e1`，結果 1388 件接受、27 件拒收；完整每檔結果在 `proof/manifest-scope.csv`，拒收原件在 `proof/scope-audit.json`。

指定的 `/home/chenkuichen/.local/share/shepherdr/worktrees/jcv-ops/task-23-jc-62/imap-carry/control.py` 不存在，因此本輪讀不到 `EXTRA_PATHS`，無法計算 patched native helper 的最終拒收集合。下列是確定會被**原生規則**拒收、維運必須逐條核對真正 helper 的全集，不能宣稱 27 件全是尚未放行。沒有改 jcv-ops，也沒有把 P4 imap-admin 副本當正式 helper。

07ae 欄依 brief 指定 `final-3b0a86d/mainline-ledger/bundle-manifest.json`（source 3b0a86d）比對；不是本票連線讀回 07ae。20 件在該清單已存在，4 件僅在 22c2821 已存在，3 件兩邊皆無。表中的「同 SHA／異 SHA」均是與本候選相比，異 SHA 不能直接沿用舊 SHA 例外。舊包有路徑只表示正式 helper 應已有相應接線，實際放行與固定 SHA 仍須維運讀回。

| 原生拒收的完整路徑 | 本候選 SHA256 | 07ae 清單 | 22c2821 |
| --- | --- | --- | --- |
| `docs/specs/imap/2026-11-17-filing-carry-activation.md` | `5cb6f50921ff31cc1a52bc6527f90add55fbba7d99b1892ab778e0110f54ffac` | 無 | 同 SHA |
| `docs/specs/imap/proposals/2026-11-filing-season-carry-forward/README.md` | `bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165` | 無 | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/accepted-snapshot.mjs` | `c80448420f50ce090ceb3492e93e51b339cecdeac8ee932a5f93cb2762a96309` | 異 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/adoption-retry-errors.mjs` | `6809fdf0817be94264338ba6dcd48cf869ade3454c927f4705c26339a4e261dc` | 無 | 無 |
| `lecture/新手投資講座/industry-map/ledger/config.json` | `918e1511eab30d4c841c79969de6aa646a9722359d14e6426e6812646ff2c12e` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/daily.mjs` | `e8d01aa5febb7460b79047e9912aa408527ec7db023b6dceae0ff76094334ee2` | 異 SHA | 異 SHA |
| `lecture/新手投資講座/industry-map/ledger/intake-contracts.mjs` | `361fbe993fcc00aa1b25f539c8d561e4c52ce19db41c4adb84e6a082d9c6071b` | 異 SHA | 異 SHA |
| `lecture/新手投資講座/industry-map/ledger/intake-files.mjs` | `2701da075d5dd39708097e67c95125022ed4db7bc2b0ab75efe54a73774b1328` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/intake.mjs` | `9b9362bbd1c8d59f3700c67444056bd1355753049c56aadc0715f485094642cb` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/measurement-approval.json` | `bec4fd526d5677a2cbea92ba9b2f10806d1c836efb7d05a8419eda1aa38c4473` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/projection-cli.mjs` | `4bac16a8f15665f1e19107c5a2b06c7af4fda6a694c831f7a187ff080ba6bec9` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/projection-files.mjs` | `9c89aa02d626d55bb08c9d4066872a183e43425faf16f065d68724eff33f8927` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/projection-security.mjs` | `24d452ddb074e8c265e28d0dcc5e0ac408418e647445f779818f05ab75b2376b` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/projection.mjs` | `11c8030a30b93d21f4dc0966ba9a9494229cdf2ecfd1606529125a1af67526bc` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/query.mjs` | `78911f031eebded859b115de0d2c6afed5c091cf8738eb637dbd6e5f3a76b039` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/ranking.mjs` | `0c5f78165bb578230448937015a59d2634a56182d79a086cdd8c9f41745d132a` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/readback.mjs` | `bae3dee0eb989429102b33aed4f07daf4ccdd54845404f9986006c5962d282f6` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/recompute-2027.mjs` | `336526a92946047751f6728c17842105338f5a397766ab802585dc97613d97c8` | 無 | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/recompute.mjs` | `071502c29e3c67c118714ab8ef02f56e58c020368c577f87ac80e9e971a26265` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/registration.mjs` | `38d8c347f556b36fe0ba9ab2db9dd25698b8455e388b58f591f699a2d28f7179` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/rules.mjs` | `af0ab42a1295c7b17640c27efdddd57533d06bc12f2efa80d50088bdff20b20f` | 異 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/store.mjs` | `8f45f39eaf1584011b6d30d0aa30c68a4ddd3996e2b6c01b3b0fefb03616bd69` | 異 SHA | 異 SHA |
| `lecture/新手投資講座/industry-map/ledger/units/jcv-imap-ledger.service` | `d73cfb66bef99a2207d150dc89c7b1cfeab3d2816ee7d27156bb00cbd57d66b2` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/ledger/units/jcv-imap-ledger.timer` | `b64441fd6fec8c688cf59e27758518ffec4ddb54b7a15c3665bed43f6f665a28` | 同 SHA | 同 SHA |
| `lecture/新手投資講座/industry-map/research/legacy-929/pipeline/score-rubric.json` | `66270785f1fb3064ab04a571e1e33461545995dc28875126d13039cb6803efef` | 無 | 無 |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json` | `9bd643e023503f021b927fbdde22b43f59ca1c133c34ebb0cb401b8e5a5a2889` | 無 | 無 |
| `scripts/imap/filing-carry-policy-assemble.mjs` | `ed12be485d878219bfd4321f24f0a9f478222e312d18bcb61bed0411f49391d5` | 無 | 同 SHA |

## 相較 07ae 新增的七個接收路徑

以下四件在 22c2821 已存在且本候選 bytes 相同：`recompute-2027.mjs`、政策啟用文件、政策提案及政策組裝工具；維運應已有精確例外，仍須讀回確認。其餘三件才是相較兩個舊包皆新的接收路徑。完整 path＋SHA 如上表，逐件用途與不能排除的原因如下。

| 完整路徑 | 分類 | 用途／不能排除原因 |
| --- | --- | --- |
| `docs/specs/imap/2026-11-17-filing-carry-activation.md` | 22c2821 已有，應核既有例外 | 既有沿用政策啟用／回退操作說明；builder 固定收錄，不能手刪改包。 |
| `docs/specs/imap/proposals/2026-11-filing-season-carry-forward/README.md` | 22c2821 已有，應核既有例外 | filingPolicyBindings() 讀取並綁定的提案；不能排除。 |
| `lecture/新手投資講座/industry-map/ledger/adoption-retry-errors.mjs` | 兩個舊包皆無，新增例外 | JC-71 的重試安全原因碼與例外分類；daily 與 intake-contracts 直接匯入，不能排除。 |
| `lecture/新手投資講座/industry-map/ledger/recompute-2027.mjs` | 22c2821 已有，應核既有例外 | rules.mjs 在載入時無條件讀取此檔計算 renewalImplementationSha256；既有 22c2821 已包含，不能排除。 |
| `lecture/新手投資講座/industry-map/research/legacy-929/pipeline/score-rubric.json` | 兩個舊包皆無，新增例外 | rubric 的 SHA 綁定歷史來源；採用相依驗證要求完整來源，不能排除。 |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json` | 兩個舊包皆無，新增例外 | approvalEvidence 沿祖先 judgment 讀取的末端原件；排除即重現 ENOENT，不能排除。 |
| `scripts/imap/filing-carry-policy-assemble.mjs` | 22c2821 已有，應核既有例外 | 既有政策組裝工具，隨同版啟用說明交付；builder 固定收錄，不能手刪改包。 |

此外 daily／intake-contracts／store 三個 ledger 路徑雖然在舊包存在，本候選 SHA 已變，維運若按 SHA 綁定，必須依上表更新，不能只補三個新路徑。recompute-2027 雖不在本次差集，仍被原生 scope 拒收，所以保留在例外清單。

## 部署前置與尚未證明

1. 候選 tar／manifest 已保全並讀回一致；Assistant 續補 `proof/` 收據保全，並確認主機全套檢查與 PR CI 對本文件最後 commit 通過。sandbox 未跑 npm test／test:imap 全套。
2. 維運取得真正 control.py／EXTRA_PATHS 與已安裝 helper，對上列全集逐檔重算；新增精確 path→固定 SHA 例外，保留原 scope、ledger／carry 與回退保全。不能放寬整個 test／research／ledger 目錄。
3. 維運驗正確原件可收、錯 SHA／相鄰路徑／改名件拒收，並綁定 controller、helper、候選完整 tar／manifest／檔數／差集及 rollback，安裝後讀回 native SHA。
4. 維運補齊前置後，以選項卡請本人決定部署；取得該次授權才部署。部署後另驗自然排程、網站、政策與帳本，不以本票合成探針代替。

本票未證明：patched helper 最終拒收集合、正式接收、部署／rollback、現有政策仍在有效期、自然 full／早版更新及舊 pending 自然完成。新包不修舊 pending 保存的 repositoryRoot；仍須符合 closure 的同 key、有效簽核與持續帳本條件，不改 pending。

共用環境頁 revision 139 可讀；shared-context check 在 sandbox 因唯讀 lock 失敗，主機重跑未取得結果後停止等待，已交 Assistant 代驗，未宣稱 PASS。圖索引停在 10/8，五個相關路徑 not_tracked，因此本輪直接讀來源與指定 Git blobs。沒有 VM／GCP 操作、SSH、preview／live、憑證／.env、外部資料源或正式／測試機連線。

`mode: return-to-caller`；`standalone_shipping_skipped: true`。
