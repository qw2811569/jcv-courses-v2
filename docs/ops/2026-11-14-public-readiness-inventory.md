需先移走或隔離待核 7 類，去重約 8,430 個路徑、1.66 GiB；移走後 `npm test`、`npm run check:frozen`、`npm run test:games` 會失敗，教材 build、部分遊戲與 IMAP 也有資料依賴。
本人只需決定一件事：Git 歷史要改寫、另開乾淨公開庫，還是接受原庫歷史曝光。

# P4 公開前盤點（只列，不搬移原庫）

基準是預設分支 `migration/standalone-20261007` 的 `d64aedded541817bc095704b06f77f5d2708a56e`，共 8,753 個已追蹤路徑、1.67 GiB。本次只新增本 Markdown 與同名 JSON；原庫內容、歷史、可見度和 GitHub 設定均未變更。規則載入驗證碼：HERDR-20261111。

## 計數方式與邊界

以下是「一定先隔離，待逐檔核准後才能帶回公開庫」的保守清單，不是每檔都已確認洩密或侵權。資料夾採整棵子樹；glob 是路徑比對模式；Git symlink（指向別處的連結）只算連結文字，不跟進目標。大小是逐路徑邏輯 bytes，不是磁碟回收量。各類可重疊，只有聯集去重；完整精確路徑、檔案版本與類別見同名 JSON 的 `path_inventory`，因此可核對下表而不讀私人原文。

本任務的 `codebase-memory` 索引指向主 checkout 且日期為 2026-10-08，scripts 有排除、package 有變更，所以不據索引做完整性推論。依賴結論全部回到本基準的 `git grep` 與來源讀取；負面結論只限本次檢查的 package、scripts、workflow、產品程式與測試範圍。

## 移走清單

| 類別 | 路徑範圍（全部扣除下節核准頁） | 路徑數 | 大小 | 不能直接公開的原因 |
| --- | --- | ---: | ---: | --- |
| 私人備課、未核准教材、研究與審查稿 | `lecture/新手投資講座/` 根目錄的 `*.md`、`*.html`、`*.png`、`*.pdf`、`課堂主稿.json`、`課後延伸-產業來源.json`；`presenter-sync/{deck.html,notes-private.json}`；`分享教材/` 未核准部分、`edm/`、`archive/`、`完整備課網站驗收/`、`research/`、`industry-map/research/`；`docs/specs/`（扣除 ci、earnings、improvement，分別另類計）、`.codex-review/`、`docs/ai-memory/`；內嵌私人講稿／未核准教材的產生器、真實研究判斷 fixture 與 oracle、其他審查／驗收文件及五份教材 manifest 的精確名單見 JSON | 5,331 | 1.12 GiB | 私人備課與講稿明禁公開；其他稿件、研究判斷、審查及驗收附件沒有逐檔公開核准，先隔離待核。 |
| 交易持倉與 email／個資候選 | `lecture/新手投資講座/assets/market-charts/owner-trades.json`；內嵌交易敘述的 `lecture/新手投資講座/presenter-sync/build-notes.mjs`；另 239 個 email 格式候選路徑，逐檔列在 JSON（不是 email 原文） | 241 | 61.82 MiB | 含本人交易檔，及文字中的 email 格式候選；後者可能是公開作者或誤判，未把候選當成確認個資。 |
| 第三方原件、行情與素材，授權待核 | `lecture/新手投資講座/industry-map/archive/`、`完整備課網站驗收/`；`assets/` 非程式／非 CSS 資料；`docs/specs/imap/earnings/`（含 `*/raw/`）；`industry-map/pipeline/market-migrations/`；`stock-game-929/{ohlc-2615.json,v2-mode/ohlc-2615-v2.json,scenario.json,v2-mode/scenario-v2.json}`；`industry-map/test/fixtures/{rubric-v2-20261008.json,legacy-929-prices-0918.json}`；其餘 PDF／Office／圖片／字型的精確名單見 JSON | 5,581 | 1.53 GiB | FinMind raw、MOPS／財報 PDF、下載網頁、真實行情、圖片與字型等未逐件證明再散布權；來源可下載不等於可隨 repo 再散布。 |
| P5／P3 凍結副本與入口連結 | `frozen-inputs/` 全部 107 個路徑；另 `stock-reports`、`podcast` 兩個連結 | 109 | 24.97 MiB | 跨 P5／P3 的研究與節目稿副本，含未播稿可能性；不是 P4 可以自行核准的 canonical 正本。 |
| 考題答案、出題者與考場診斷 | `docs/specs/imap/improvement/` 整棵（含 `exams/*/hidden/`、`discrimination.json`、出題者、修後 commit 對照、runs、診斷與 baseline） | 359 | 24.96 MiB | 暗測試、評分輸出、出題者段、修後 commit 對照與診斷會揭露答案；公開後可被人閱讀，未來模型亦可能訓練時看過，評測隔離會失效。 |
| 部署、主機、runner 與操作收據 | `migration/`、`docs/ops/`、`docs/specs/ci/`、`scripts/ci/`（含 `p4-register.sh`）、`scripts/imap/units/`、IMAP 根目錄的 deploy gate／root helper／remote／staging／monitor／permissions 工具、遊戲 `deploy/` 與部署腳本；其他內部主機／帳號／部署路徑與 sslip 網址命中的精確檔案見 JSON，包含教材產生器、規則檔及 workflow 候選 | 1,561 | 75.74 MiB | 暴露部署拓樸、主機身分、帳號、內網及 runner 註冊流程；有些是待去識別的程式，須保留邏輯、抽離硬碼設定後再公開；隔離實驗刪原版只是測試最壞情況，不是建議丟掉程式。 |
| 第三方公開 key 所在檔 | JC-36 的 23 個目前路徑：3 檔位於 `lecture/新手投資講座/完整備課網站驗收/`，20 檔位於 `lecture/新手投資講座/industry-map/archive/legacy-929/`；逐檔見下表與 JSON | 23 | 4.66 MiB | JC-36 分類 A 的目前 23 個路徑；雖不是我們的憑證，公開仍可能被掃描器標記。只列位置，不抄值或片段。 |

聯集：**7 類／8,430 個路徑／1,780,523,601 bytes（1.66 GiB）**，相同內容不同路徑仍分別列出；聯集內容共 7,403 個不同 blob（Git 保存的檔案內容版本）。

### 幾個容易混淆的範圍

`完整備課網站驗收/` 有私人驗收，也有第三方原件，所以同時列兩類。`industry-map/research/` 是目前研究判斷正本，列入隔離並不授權刪除或更改判斷；將來應由其 owner 保留私有正本。字型／圖片先列待核，不表示每個檔都缺授權；重新帶回需核對各自 license 與用途，不能把整棵 assets 一律宣告已公開。

考場整棵先隔離是為了同時涵蓋答案的旁路：目前 `hidden/` 16 個路徑、`discrimination.json` 2 個路徑；另含出題者段、修後程式對照及診斷。只移 hidden 而保留 runs／診斷／修後 commit ID，仍可能還原答案；歷史也必須一併處理。

email 篩查只記格式命中的路徑；可能含公開作者、測試字串或第三方聯絡方式，尚未逐筆歸屬本人。內部環境篩查使用既有內部主機、project、帳號網域、部署路徑及絕對路徑的模式，並補查 IP 寫進 sslip 網址的形式（含程式 regex 的跳脫寫法），**沒有在本收據保存命中值**。未命中不等於沒有個資；二進位、壓縮資料與 commit metadata 不在目前文字篩查的完整性保證內。

### JC-36 第三方公開 key 的目前位置

JC-36 的 29 個 A 類位置合併成 23 個檔；本次核對它們仍在指定基準，全部已納入聯集。此處只保存 Git 路徑，不保存 key、前後綴、片段或 key 的雜湊。

| 精確路徑 | 處理 |
| --- | --- |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/iteq-sources/financial-reports-index.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/iteq-sources/monthly-index.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/6781/20260904-cnyes.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/claude-sources/cmoney-6442-brokers-20260811.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r102-3491-acquisition/tpex-cb-issuance.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r105-nanya-forward-window/ustv-20260903.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r90-q4-audit/group-c/raw/zerone-investor-meetings.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r90-q4-audit/group-c/raw/zerone-monthly-revenue-2026.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r92-nanya-forward/valuation-reference/ftnn-576266.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r93-external-target-refresh/1519/raw/cmnews-202608-targets.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r93-external-target-refresh/3037/raw/cmoney-20260917.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r93-external-target-refresh/3491/raw/cmoney-20260914.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r93-external-target-refresh/8046-cmoney-20260907.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r93-external-target-refresh/valuation-followup/raw/3491-cmoney-forum-fubon-2000.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r97-nandian-quarter-bridge/root-primary/official-financial-page.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/winbond-sources/trendforce-nor-20260914.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/raw-counter/1312-fin.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/raw-counter/1312-ir.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/raw-counter/6620-ir.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/industry-map/archive/legacy-929/raw-new/zerone-index.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/完整備課網站驗收/2026-09-20-R76/research/raw/multiple-cmoney-sinopac-2026-03-04.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/完整備課網站驗收/2026-09-20-R76/research/raw/multiple-cmoney-yuanta-2026-06-23.html` | 已被封存／原件類涵蓋，先隔離 |
| `lecture/新手投資講座/完整備課網站驗收/2026-09-20-R78/research/hantang/raw/multiple-cmoney-2404-target1345-20260417.html` | 已被封存／原件類涵蓋，先隔離 |

### 審查補列的資料副本與程式設定

第一輪審查補列兩種旁路：真實行情／研究判斷的副本即使名為 fixture，也沒有自動取得公開權；程式裡的 sslip 主機位址則要抽出設定，保留程式邏輯。完整清單、重新統計和隔離測試都已改用本次修正範圍。

| 精確路徑 | 類別與影響 |
| --- | --- |
| `lecture/新手投資講座/stock-game-929/scenario.json` | 真實行情／研究判斷副本；影響 test:games 與 base／real 遊戲啟動，改用合成 fixture |
| `lecture/新手投資講座/stock-game-929/v2-mode/scenario-v2.json` | 真實行情／研究判斷副本；影響 test:games、test:games:ui 與 v2 遊戲啟動，改用合成 fixture |
| `lecture/新手投資講座/industry-map/test/fixtures/rubric-v2-20261008.json` | 真實行情／研究判斷副本；影響 test:imap，改用合成 fixture |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-prices-0918.json` | 真實行情／研究判斷副本；影響 test:imap，改用合成 fixture |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-scored.json` | 真實行情／研究判斷副本；影響 test:imap，改用合成 fixture |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json` | 真實行情／研究判斷副本；影響 test:imap，改用合成 fixture |

教材產生器等 17 個非核准檔含 sslip 主機表示法，已逐檔列入 infrastructure 並標成去識別後保留程式；不能只移走備課資料而保留相同主機設定。IMAP 根目錄的 remote、staging、部署 gate、root helper、權限與監控工具也以精確路徑補齊；JSON 不再保留零命中的虛構目錄條件。

第二輪另補下列原件副本與內嵌文字；程式原版先隔離，需將私有字串與真實數值抽成 repo 外輸入，才能保留邏輯公開。

| 精確路徑 | 影響與後續做法 |
| --- | --- |
| `lecture/新手投資講座/industry-map/test/fixtures/charts-cases.json` | 含真實行情／研究估值；test:imap 會讀 fixture，oracle 是產生器，需一併改用合成值 |
| `lecture/新手投資講座/industry-map/test/fixtures/valuation-cases-v2.json` | 含真實行情／研究估值；test:imap 會讀 fixture，oracle 是產生器，需一併改用合成值 |
| `lecture/新手投資講座/industry-map/test/fixtures/valuation-cases.json` | 含真實行情／研究估值；test:imap 會讀 fixture，oracle 是產生器，需一併改用合成值 |
| `lecture/新手投資講座/industry-map/test/oracle/valuation_oracle.py` | 含真實行情／研究估值；test:imap 會讀 fixture，oracle 是產生器，需一併改用合成值 |
| `lecture/新手投資講座/presenter-sync/build-notes.mjs` | 內嵌私人講稿與本人交易敘述；產生 notes-private.json 時會用到，不能當成純程式公開 |
| `lecture/新手投資講座/build-factor-929.mjs` | 內嵌未核准教材模板；抽出私有教材文字後才保留程式邏輯 |
| `lecture/新手投資講座/reprice-comparison.mjs` | 內嵌未核准教材模板；抽出私有教材文字後才保留程式邏輯 |

上述新增七檔不在 npm test／test:games／check:frozen 的直接讀取清單；這點由 package 清單和 git grep 靜態核對。它們會影響教材／講稿產生器與 test:imap。本次仍按最新聯集重做隔離移除驗證，沒有沿用舊範圍當作實跑收據。

監控／部署的其餘配對依賴也要一起改：test-deploy-scope、verify-v2/v3-release-bundle 會 exec imap-admin；monitor.mjs 會 import read-production；run-monitor-isolated、monitor-package、freeze-monitor-program 會用已隔離的監控／部署檔。CI 對應 `.github/workflows/p4-ci.yml:112`、`:114` 及 `imap-market-migration.yml:45`、`:47` 會失敗；需把整組工具留私有或整組改成去識別 fixture，不能只搬其中一半。

## 已核准公開（排除移走）

`migration/p4-release-readiness.md` §2 僅核准下列指定 `/invest-class/` 頁；**核准公開位置不等於整包 Git repo 或其他版本獲准公開**。9 檔已從所有類別排除，隔離實驗也確認保留。來源不在 repo 的 `/invest-class/course/`、`signup/`、`host/`、`dashboard/` 無法盤點檔案，未擴張核准。遊戲服務 route 也不等於整個服務目錄可隨 repo 公開。

| 指定公開位置 | repo 精確來源 | 狀態 |
| --- | --- | --- |
| `/invest-class/materials/course-hub.html` | `lecture/新手投資講座/分享教材/course-hub.html` | 已核准公開 |
| `/invest-class/materials/classroom.html` | `lecture/新手投資講座/分享教材/classroom.html` | 已核准公開 |
| `/invest-class/materials/after-class.html` | `lecture/新手投資講座/分享教材/after-class.html` | 已核准公開 |
| `/invest-class/materials/market-observer.html` | `lecture/新手投資講座/分享教材/market-observer.html` | 已核准公開 |
| `/invest-class/materials/arrival.html` | `lecture/新手投資講座/分享教材/arrival.html` | 已核准公開 |
| `/invest-class/materials/valuation-ai-ccl.html` | `lecture/新手投資講座/分享教材/valuation-ai-ccl.html` | 已核准公開 |
| `/invest-class/materials/pen-market-game.html` | `lecture/新手投資講座/game-live/projection.html` | 已核准公開 |
| `/invest-class/materials/pen-game-control.html` | `lecture/新手投資講座/game-live/controller.html` | 已核准公開 |
| `/invest-class/materials/招生簡章-2026-09-20.pdf` | `lecture/新手投資講座/新手投資講座-招生簡章-2026-09-20.pdf` | 已核准公開 |

核准的 course-hub.html、classroom.html、after-class.html 本來就含提供它們的公開主機位址；本次依明確核准例外保留，沒有把核准範圍擴到產生器。9/29 四頁（`course-hub-929.html`、`classroom-929.html`、`classroom-929-route.html`、`market-observer-929.html`）不在該表，仍列待核。核准 HTML 若引用被隔離圖片／字型，頁面內容雖保留，圖片仍可能壞；須另用有權發布的資源或私有 build 產物補齊。

## 移走後哪些指令會壞

「影響」是依實際 read/import 路徑判斷；本次沒有實作下表替代方案。`test:imap` 依 brief 只做靜態判斷，沒有跑整套或讀真實憑證。

| 類別 | 結果與指令 | 依賴證據 | 後續替代做法（尚未做） |
| --- | --- | --- | --- |
| 私人備課、未核准教材、研究與審查稿 | **影響**：`npm run build:materials`、`npm run build:after-class`、`npm run verify:build`、`npm run check:all`、`npm run check:owner`、`node lecture/新手投資講座/presenter-sync/build-deck.mjs`、`node lecture/新手投資講座/presenter-sync/build-notes.mjs`、`npm run start:presenter-sync`、`npm run test:imap` | `lecture/新手投資講座/build-course-materials.mjs:1`；`scripts/verify-isolated-build.mjs:41`；`lecture/新手投資講座/presenter-sync/build-notes.mjs:10`；`lecture/新手投資講座/presenter-sync/build-deck.mjs:6`；`lecture/新手投資講座/presenter-sync/server.mjs:77`；`lecture/新手投資講座/industry-map/pipeline/approval-gate.mjs:28`；`lecture/新手投資講座/industry-map/pipeline/calendar.mjs:31`；`lecture/新手投資講座/industry-map/pipeline/run-core.mjs:28`；`lecture/新手投資講座/industry-map/pipeline/core.test.mjs:170`；`lecture/新手投資講座/industry-map/test/legacy-929-oracle.test.mjs:9`；`lecture/新手投資講座/industry-map/engine/legacy-929/run-sandbox.test.mjs:24` | 教材與研究改由私有 repo／repo 外根目錄提供，公開測試改用合成 fixture（人工編造測試輸入）。presenter-sync 已支援 NOTES_FILE／DECK_FILE／SHELL_FILE 外部路徑；換路徑需另案配置並驗證，不能因 server 單元測試綠就當真人講稿可用。 |
| 交易持倉與 email／個資候選 | **影響**：`node lecture/新手投資講座/build-classroom-929-route.mjs`、`python3 lecture/新手投資講座/assets/market-charts/render-charts.py`、`node lecture/新手投資講座/presenter-sync/build-notes.mjs` | `lecture/新手投資講座/build-classroom-929-route.mjs:484`；`lecture/新手投資講座/assets/market-charts/render-charts.py:38`；`lecture/新手投資講座/presenter-sync/build-notes.mjs:47` | 改用合成持倉／交易 fixture，私人圖表改讀 repo 外路徑；email 候選中若是程式檔，須逐筆去識別，不能只刪掉呼叫端。build-notes 內嵌的講稿與本人交易敘述須先抽到私有輸入，保留產生器邏輯；只改 NOTES_FILE 路徑無法清掉 source 裡的原句。 |
| 第三方原件、行情與素材，授權待核 | **影響**：`npm test`、`npm run test:games`、`npm run test:games:ui`、`npm run start:game-929`、`npm run start:game-929-real`、`npm run start:game-929-v2`、`npm run build:materials`、`npm run verify:build`、`npm run test:imap` | `lecture/新手投資講座/stock-game-929/server.mjs:225`；`lecture/新手投資講座/stock-game-929/real-mode/server.mjs:54`；`lecture/新手投資講座/stock-game-929/v2-mode/engine.mjs:15`；`lecture/新手投資講座/industry-map/pipeline/fixture-adapter.mjs:10`；`lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs:9`；`scripts/imap/e2e/fixtures.mjs:33`；`lecture/新手投資講座/industry-map/render/charts.test.mjs:6`；`lecture/新手投資講座/industry-map/lib/valuation-math.test.mjs:17`；`lecture/新手投資講座/industry-map/test/oracle/valuation_oracle.py:144`；`lecture/新手投資講座/stock-game-929/v2-mode/archival.test.mjs:12`；`lecture/新手投資講座/stock-game-929/v2-mode/rules-20260929.test.mjs:16` | 公開測試用合成 OHLC（每日開高低收行情）及網頁 fixture；需連 scenario 的價格約束一起重做。原件留私有資料庫，以外部路徑或受控下載供私有重播；圖片／字型需換有授權的替代檔。 |
| P5／P3 凍結副本與入口連結 | **影響**：`npm test`、`npm run check:frozen`、`npm run build:materials`、`npm run verify:build`、`npm run test:imap` | `scripts/check-frozen-inputs.mjs:10`；`lecture/新手投資講座/build-course-materials.mjs:1`；`lecture/新手投資講座/industry-map/pipeline/assemble.mjs:6`；`lecture/新手投資講座/industry-map/engine/score-engine-v2.mjs:1`；`lecture/新手投資講座/industry-map/pipeline/publish.mjs:155` | 先把所需引擎以明確授權獨立成套件，公開測試用合成資料；私有研究／稿件可留私有 repo，再由有權限者用 submodule 或下載接入。公開 runner 不能憑空取得私有內容；不能刪 check:frozen 來冒充完整性通過。 |
| 考題答案、出題者與考場診斷 | **產品核心未見讀取；考場命令會壞**：`node docs/specs/imap/improvement/exams/jc16-env-allowlist/score.mjs`、`node docs/specs/imap/improvement/exams/c2-tpex-signed-profile/score.mjs`、`考場 runner／baseline 重算` | `docs/specs/imap/improvement/exams/jc16-env-allowlist/score.mjs:5`；`docs/specs/imap/improvement/exams/c2-tpex-signed-profile/score.mjs:7` | 完整考題、評分與診斷移到私有考場 repo，只分發公開題面；歷史已含答案的考題需換題，不能只把 hidden 目錄改名。 |
| 部署、主機、runner 與操作收據 | **影響**：`npm test`、`npm run check:frozen`、`npm run verify:build`、`npm run test:imap`、`p4-ci.yml quick-checks／imap-tests`、`imap-market-migration.yml imap-tests`、`runner 註冊／部署工具`、`bash scripts/imap/remote-deploy.sh`、`node --test scripts/imap/monitor-reader.test.mjs`、`python3 scripts/imap/test-deploy-scope.py`、`python3 scripts/imap/verify-v2-release-bundle.py`、`python3 scripts/imap/verify-v3-release-bundle.py`、`node scripts/imap/run-monitor-isolated.mjs`、`python3 scripts/imap/monitor-package.py`、`python3 scripts/imap/freeze-monitor-program.py` | `scripts/check-frozen-inputs.mjs:10`；`scripts/verify-isolated-build.mjs:52`；`lecture/新手投資講座/industry-map/render/page-v2.test.mjs:8`；`lecture/新手投資講座/industry-map/render/page-v3.test.mjs:17`；`scripts/imap/e2e/fixtures.mjs:28`；`.github/workflows/p4-ci.yml:70`；`.github/workflows/imap-market-migration.yml:41`；`scripts/imap/test-deploy-scope.py:5`；`scripts/imap/monitor.mjs:13`；`scripts/imap/run-monitor-isolated.mjs:4`；`scripts/imap/monitor-package.py:15`；`scripts/imap/freeze-monitor-program.py:14` | 部署與註冊改放私有維運 repo；教材產生器保留程式邏輯，把硬碼主機位址抽到 repo 外配置，去識別後才公開。remote-deploy／status／sync-judgment 會 source remote-common，需整套保留在私有維運。公共 CI 改用去識別設定與合成快照，保留原驗收語意。migration 同時含 frozen manifest 和測試輸入，不能整包移走後期待 npm test 不變。 |
| 第三方公開 key 所在檔 | **產品直接依賴未見；封存讀取需補 fixture**：`相關研究重播／archive 調查` | `docs/ops/2026-11-13-secret-candidate-triage.json`；`lecture/新手投資講座/industry-map/pipeline/fixture-adapter.mjs:10` | 23 檔全在兩個封存子樹，已被私人／原件類涵蓋；不增加聯集檔數。公開測試不要依賴原下載 HTML，可用不含第三方 key 的合成頁。 |

可直接移走的純資料子集：沒有被產品／測試／build 讀取的審查文字、聯絡 email 附件及公開 key 原 HTML，不會直接阻止遊戲核心啟動。考場資料的移除不影響 package 既有 `npm test` 清單，但它自己的 grader／runner 會消失。不能因此把整個私人、原件或 migration 類一律標成不影響。

`start:pen-game` 讀自己的 rounds，`start:game-929-live` 直接啟動時讀自己的 news；兩者沒有本清單的直接檔案依賴。這是靜態結果，沒有在本次另開常駐服務。base／real／v2 遊戲依賴兩份真實 OHLC，移走會失敗；live 若掛在 base server 下也連帶失敗。presenter-sync 單元測試自行產生 notes／deck／shell，移走真實講稿後單元測試仍可過，但原 NOTES_FILE／DECK_FILE 指向不存在的檔案就無法提供原課程。

### 保留待核（未核准公開）

`lecture/新手投資講座/industry-map/render/vendor/lieflat/` 自帶 `LICENSE-PolyForm-Noncommercial-1.0.0.txt`，屬非商用授權標示；本任務沒有判定課程用途是否符合條款，整包程式的發布權仍待核，不因保留程式就宣告可公開。其餘未列入清單的 fixture 尚未取得公開核准；真實 charts／valuation 與其 oracle 已列入清單。另 `game-live/rounds.json`、`stock-game-929/live-mode/news.json` 也沒有新增公開核准。

### 本次實測

主機原始工作樹先跑 `npm test`：exit 0，64 pass、0 fail、0 skip，並驗 frozen 105 檔；另跑 `npm run check:frozen`：exit 0。依任務限制，未跑 `test:imap` 全套。

在本任務 `.tmp/jc40/removal/` 建立同基準的 detached worktree（拋棄式副本），只在副本移除聯集 8,430 個路徑；9 個核准頁全保留。依序單跑以下命令，避免平行占用另一張考場任務的 CPU：

| 隔離副本命令 | 實際結果 | 意義 |
| --- | --- | --- |
| `npm test` | exit 124；45 秒逾時前已報 mounted live 測試失敗 | 遊戲先失敗，`&& check:frozen` 不會跑到；非完整 test pass |
| `npm run check:frozen` | exit 1；`ENOENT migration/frozen-inputs.json` | migration 也是完整性檢查的必要輸入 |
| `npm run test:games` | exit 124；45 秒逾時前已報 mounted live 測試失敗 | 不能宣稱遊戲不依賴移走資料；失敗後未正常結束 |

第二輪以同一修正清單的隔離副本單跑 mounted live 測試，exit 1，1 fail；缺少 `scenario.json` 而回 `ENOENT`。第一輪舊清單的 `OHLC_FILE is required` 收據另保留，不能混稱同一範圍。逾時是本次外層保護，並非 repo 原有測試時限；失敗已出現而測試程序未退出，所以終止該隔離程序樹。不是把 45 秒逾時當成所有後續測試的完成收據。整套逾時時有測試檔被取消，base／real／v2 的啟動依賴以程式碼判斷，沒有宣稱三個 server 都完成實跑。移除副本後再核對本任務原始工作樹與必跑檢查；詳細結果記在 JSON／proof。

## 與 OPS-4 數字對照

OPS-4 基準 `e55638463c54b8548b508a1f4b9151305f2a6329` 有 8,493 個路徑；本基準有 8,753 個，多 260 個。OPS-4 表格是**不同 blob 的候選數**，本表主要是**檔案路徑數**，同內容多路徑以及多類重疊都會造成差異，不能直接相減當作清掉幾件。

| OPS-4 目前／歷史候選數 | 本次涵蓋 | 尚未涵蓋／無法宣稱的部分 |
| --- | --- | --- |
| 個人／財務 266／291 | owner-trades、email 候選，及封存／研究／操作收據的整包隔離 | 未重作 PDF／Office 抽字、電話／姓名／帳戶等全套規則；不能宣稱 266 個 blob 已逐筆確認或全數命中 |
| 授權待核 5,310／5,751 | 兩棵原件封存、frozen、earnings raw、assets、行情與其他圖／PDF／字型 | 未逐份核對再散布授權；未選中的合成或衍生 fixture／vendor 程式也未授予公開許可 |
| 發布待核 1,399／1,429 | 備課、講稿、共識稿、未核准分享頁、研究／審查、frozen 節目稿及考場 | 沒有逐稿與作者確認發表／播出；僅核准表列的 9 檔被排除 |
| 基礎設施 581／748 | migration、ops、runner、deploy、內部環境模式命中檔 | 不等於全部 581 舊 blob 的逐件去識別；workflow／code 中命中可能需改成通用配置，不能直接刪除後宣稱 CI 可用 |

OPS-4 主報告只有聚合數，沒有本次可供逐 blob 對帳的完整命中集合，所以**涵蓋比例未證明**。本次不沿用「D 不建議公開原庫」取代本人已定的公開方向，也不把本盤點當作授權完成或切可見度的批准。

## Git 歷史：只移走目前分支仍會曝光

**只在目前分支刪檔，公開後舊 commit 仍然看得到全部舊內容。** 清單裡的 blob 已存在 Git 物件與其他 refs（分支／tag 等版本入口）；目前目錄看不到，不代表歷史或其他分支看不到。作者／提交者 email、commit 訊息也會隨歷史曝光，不在下表檔案大小內。

本次實跑 `git rev-list --all --objects`：本機 187 refs、483 commits、9,012 個 blob。再枚舉 443 個不同根 tree，保留同 blob 在多路徑的對應，避免 rev-list 只印一個別名而漏算；僅讀路徑與 Git 物件大小，沒有重讀歷史原文。

| 清單類別 | 歷史不同 blob 數 | 去重 blob bytes 大小 |
| --- | ---: | ---: |
| 私人備課、未核准教材、研究與審查稿 | 4,897 | 758.55 MiB |
| 交易持倉與 email／個資候選 | 267 | 53.56 MiB |
| 第三方原件、行情與素材，授權待核 | 4,991 | 1.09 GiB |
| P5／P3 凍結副本與入口連結 | 109 | 24.97 MiB |
| 考題答案、出題者與考場診斷 | 482 | 29.98 MiB |
| 部署、主機、runner 與操作收據 | 1,837 | 281.55 MiB |
| 第三方公開 key 所在檔 | 23 | 4.66 MiB |
| **清單歷史聯集（不可把上列相加）** | **8,065** | **1,492,884,109 bytes／1.39 GiB** |

單看本基準預設分支的可達歷史，清單已對應 7,802 個 blob、1.21 GiB；這部分不是本機未推分支推估。all refs 聯集另包含本機未推分支與 checkpoint tree，**不能把 8,065 全稱為 GitHub 已有的曝光件數**。這也不是遠端完整曝光上限：未 fetch 遠端獨有 refs／刪除 refs、reflog、不可達物件、LFS 實體及 GitHub 其他發布面不在內。內容篩查產生的 exact selector 只涵蓋這些路徑的歷史版本，沒有做全歷史搬移清單。獨立審查已點名 origin/data/imap-daily 的 daily/**、origin/claude/imap-fingerprint-reuse-zpikt8 的 .tmp/cloud-handoff/**、origin/research/imap-backtest 的 scripts/imap/research/** 另有清單外歷史內容；這些不是未知可能性，改寫歷史方案 (a) 尚須納入另案全 refs 盤點，本清單不可直接當成完整 filter-repo 規則。

清單中 commit 可達的部分為 8,020 blobs／1.22 GiB；只有本機 checkpoint 才有的部分另為 45 blobs／179.44 MiB。checkpoint 不是已在 GitHub 的 commit，不把這部分當成遠端曝光；origin 遠端完整性仍未即時抓取。

**(a) 改寫歷史（filter-repo）。** 在隔離鏡像對所有要保留的分支／tag 移除清單與歷史路徑，再重新核對所有 refs、commit metadata 與遠端殘留，才討論公開。代價是 commit SHA 全改，既有 PR、驗收收據／考題固定 SHA、clone 與協作者都要同步，通常還需另案授權 force push；既有 fork、備份與已被下載內容不能靠改寫收回。本次沒有執行。

**(b) 新建乾淨歷史的公開 repo，只放程式。** 從已審過的程式、必要且有授權的依賴及合成 fixture 建立新 root commit，原庫保留私有研究／教材／考場／維運。代價是拆清 import／路徑、重建 CI 與驗收、接上私有資料取得方式；原庫的 blame／issue／PR 歷史不會自然成為新庫歷史。這避免把舊內容帶入新公開庫，但仍須確認新提交的程式沒有嵌私人資料。本次沒有建立新庫。

**(c) 原庫照公開，接受歷史曝光。** 即使先刪目前清單，預設分支歷史仍有上述 7,802 個清單 blob 可讀；本機 all refs 的相關版本規模達 8,065 個。代價是私人稿件、交易、原件、考題答案與基礎設施資訊一旦被 fork／下載，不能保證撤回，原考題也不能繼續當作未知答案的測驗。這是接受曝光的決定，不是清理完成；本次沒有切換可見度。

## 尚未證明

- 只盤點已提交的指定基準；未把未選中程式／資料宣告為已核准公開。
- 沒有逐檔判定所有 email 是本人、所有素材已授權、所有稿件已發表；清單保守隔離，不是侵權或洩漏認定。
- 未做圖片／掃描 PDF OCR、PDF／Office 抽字、壓縮包展開、LFS 下載、GitHub issue／PR 討論／Actions logs／artifacts／Release 附件掃描。
- 不讀 .env*、/etc/*.env 或 FinMind 憑證，不跑 imap:preview、imap:live 或 test:imap 全套；不碰測試／正式機。
- 未執行遷移、去識別、替代 fixture、改歷史、改可見度或設定；僅在本任務目錄下的拋棄式 worktree 做移除實驗。

## 證據與重算入口

- 同名 JSON：`snapshot` 固定基準、`categories[].selectors` 的精確條件與統計、`path_inventory` 的逐路徑 bytes／blob／類別、`dependencies` 的來源行號、`history` 的聯集與限制。
- 目前路徑與大小用 `git ls-tree -rlz <base>`，依 JSON 路徑集合去重相加即可；不能 follow symlink 後再把 frozen 重算一次。歷史先取 `git rev-list --all --objects` 的物件集合，再枚舉每個可達 commit 根 tree 及直接指向 tree 的 refs，依相同 selectors 取 blob 聯集。JSON history.root_tree_ids 保存本次固定根 tree，可在 refs 變動後重算；history.commit_root_tree_ids 供排除只存在 checkpoint 的版本。
- 來源：[P4 發布核准清單](../../migration/p4-release-readiness.md)、[JC-36 收據](2026-11-13-secret-candidate-triage.md)、OPS-4 `jcv-ops/docs/repo-public-assessment.md` 與 `docs/reviews/public-plan-review-{claude,codex,pi}.md`。OPS-4 舊數字僅作對照，不冒充本次重跑。
- 收據只保留精確路徑、數量、大小、Git 版本與程式依賴位置；沒有私人原文、email／IP／帳戶值、秘密候選值或付費資料片段。
