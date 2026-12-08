沿用規則已完成整合核對與回歸補強，指定的輸入指紋（把驗收輸入算成雜湊值）測試全部通過，但整體驗收尚未通過。你目前不用動手。

本次補強確認：先有可沿用的完整合成收據，再逐項修改目前來源的隔離副本，必須僅因該來源改變而拒絕沿用，還原後再次允許。原有部分負控使用缺少完整結果的基線，雖然也檢查變更原因，仍不足以單獨證明拒絕只來自輸入變更。新增測試補上這個缺口，涵蓋安全讀取的七項限制與三個整合入口；另以真 Node 子程序確認五種啟動注入入口都拒絕沿用，即使基線也封存相同注入設定。

完整兩輪瀏覽器矩陣（引擎、寬度與固定情境的所有組合）、三引擎 smoke（快速抽樣驗收）、遠端頁面驗收及指定 Claude 複審均保留 pending（尚待完成）。本次沒有產生新的完整瀏覽器基線或實際沿用收據；合成收據只證明守門規則。沒有把缺瀏覽器、未跑或略過算作通過，也沒有放寬資料目錄或安全讀取限制。

一般測試與凍結資料檢查通過；產業地圖全套測試仍失敗。失敗大多直接觸發資料須存於專案外的保護規則：本環境只允許在專案內寫入，預設暫存目錄也不可用。此外缺少瀏覽器，下載被網域白名單擋下。少數其他斷言仍保留失敗，沒有一概歸因於環境。

## 細節

整合次序由 Claude 決定：#10 先、#11 後；#10 已於 216ec10 合併。

依題目提供的整合快照核對：主線 `216ec10`、#11 `ef1f3a0`，起點快照 `35bd63eb2b89bcff8a5949965009142804c8e882`。沒有 git 歷史，未操作版本控制、派工或審查工具；本報告不創造新的 head SHA。歷史 Pi YES／CI 只證原 SHA，不代表本次整合檔案已獲簽核。指定 reviewer 仍是 Claude，狀態 pending。

本次交付變更只有：

- `scripts/imap/e2e/reuse.test.mjs`：新增真實來源的十項變更負控與五種真 Node 注入子程序測試。
- `scripts/imap/e2e/README.md`：只在尾端追加整合驗證說明與本報告連結，原有全部段落逐 byte 保留。
- 本 proof 與 `docs/specs/ci/evidence/2026-11-13-imap-5b-integration.json`：實跑結果、檔案保全、每筆掃描命中的說明及未完成門檻。

逐檔語意核對如下；既有整合程式不需要再改寫：

| 位置 | 合併後行為與確認方式 |
| --- | --- |
| `scripts/imap/e2e/run.mjs:68` | 沿用主線 current 前置檢查；每輪 target 在啟動瀏覽器前讀回 status，期限不合法或過期仍 exit 2，沒有當輪結果與成功收據。入口契約測試實跑通過。 |
| `scripts/imap/e2e/run.mjs:58` | `current-setup.mjs` 保留於舊有 sourceFiles；新指紋另封存完整來源／輸入，不以舊的短清單取代完整清單。 |
| `scripts/imap/e2e/run.mjs:60` | 本機／遠端 fixture／current 模式分開，設定涵蓋引擎、寬度、固定情境、輪數、斷言門檻、時鐘、page concurrency 與有無驗證。遠端採呼叫時鐘；沿用門只接受完整預設的本機模式。 |
| `scripts/imap/e2e/run.mjs:71` | 主線保留三引擎依序執行、單 page 預設、資源准入、磁碟限制、每 case 期限及錯誤清理；workers／capture 等契約測試實跑。沒有用舊邏輯覆蓋它們。 |
| `scripts/imap/e2e/run.mjs:153` | results 的既有來源核對、完整結果與兩輪 bytes 比較保留。指紋放獨立起訖檔與 receipt，結束前重算，不同仍 `FINGERPRINT_DRIFT` exit 2。 |
| `scripts/imap/e2e/fingerprint.mjs:17` | 全 e2e、renderer、lib、engine、pipeline、schema 目錄及匯入閉包入指紋；目前 fixture 生成實際讀取／匯入的檔案由 trace 測試覆核，不能靠清單自己讀檔填綠。 |
| `scripts/imap/e2e/fingerprint.mjs:21` | Python／root 入口明列 staging.py、staging-admin.py、imap-admin。5A 限制是來源常數，不另讀環境設定；完整檔案 bytes 已封存。七項真實限制逐項變更，均只因來源指紋改變而拒絕。 |
| `scripts/imap/e2e/fingerprint.mjs:95` | browserInputs 保留各固定情境所有可服務檔案 bytes、日期、releaseId、字型與資源引用；eligibility 保留來源、套件、瀏覽器、OS、字型、語系、環境摘要與矩陣。所有既有輸入類別變更及 unknown 負控均有實跑。 |
| `scripts/imap/e2e/reuse.mjs:23` | 完整兩輪、每輪 540 組＋3 suite、全部 checks PASS、結果 SHA、重複性、逐列 metadata、完整預設本機矩陣及封印有效才可沿用；缺值或注入拒絕。沒有只信收據摘要。 |
| `scripts/imap/e2e/reuse.mjs:99` | smoke 另驗 27 組＋3 suite、一輪、相同環境與輸入。沿用的 540×2 只列 reused 且 countedAsExecuted=false；executed 只列本次讀到的 smoke。成功／拒絕收據測試均通過，但不是新的真瀏覽器驗收。 |
| `scripts/imap/e2e/current-setup.mjs:6` | 全 e2e 來源雜湊涵蓋期限比較與讀回策略；改 `<` 為 `<=` 的隔離負控拒絕沿用。遠端 status 值沒有冒充本機指紋，遠端仍每輪實讀。 |
| `scripts/imap/e2e/v32-checks.mjs:1` | 整個檔案與 new-discoveries／checks 匯入鏈均入指紋；修改 20 群互動斷言拒絕沿用。既有 centerClick 與安全錯誤證據契約測試通過。 |
| `scripts/imap/staging.py:77` | 原 staging 操作入口保留；其來源入指紋，preflight 期限變更拒絕沿用。prepare-current-full 的來源／時鐘轉交以本機 mock 測試，沒有執行 SSH。 |
| `scripts/imap/staging-admin.py:20` | 4 MiB runtime 上限、10 秒子程序期限、5 MiB 輸出上限與降權讀取流程保留；本機 reader 的 symlink／FIFO／超量拒絕，以及 current 切換／讀回負控通過。 |
| `scripts/imap/imap-admin:11` | root 與 runtime 各 4 MiB、10 秒及 5 MiB 限制保留。既有本機範圍測試核對安全讀取、精確邊界、真子程序期限與重建入口；原生 UID 隔離仍 pending，測試代換 runuser 不能算原生權限驗收。 |

新增測試位置：`scripts/imap/e2e/reuse.test.mjs:50` 為真實來源隔離副本；`:59` 列出七項限制及三個入口；`:81` 要求唯一拒絕原因正是變更的檔案，`:83` 要求還原後允許；`:87` 為真 Node 子程序，`:101` 將基線指紋設為本次相同值以排除只因兩者不同而拒絕。現有每類輸入與矩陣變更負控在 `fingerprint.test.mjs:86`，實際讀取閉包在 `fingerprint-trace.test.mjs:23`。

實跑指令與結果如下，全部在本工作目錄執行。`node_modules` 已存在，沒有執行 npm ci。測試暫存目錄為 `$PWD/.tmp/jc34-5b/tmp`；npm 後續使用 `npm_config_offline=true npm_config_update_notifier=false`，避免非必要網路檢查。檔案測試以 `--test-concurrency=1` 依序執行，沒有增加 page 並行或降低斷言門檻。

| 指令 | 最終實跑結果 |
| --- | --- |
| `npm test` | exit 0；64 pass、0 fail、0 skipped；內含 frozen 105 檔 PASS。 |
| `npm run test:imap -- --test-concurrency=1` | exit 1；1010 tests，552 pass、458 fail、0 skipped。 |
| `npm run check:frozen` | exit 0；105 檔 PASS。 |
| `node --test --test-concurrency=1 scripts/imap/e2e/fingerprint.test.mjs scripts/imap/e2e/fingerprint-trace.test.mjs scripts/imap/e2e/reuse.test.mjs` | exit 0；139 pass、0 fail、0 skipped。 |
| `node --test --test-concurrency=1 scripts/imap/e2e/current-setup.test.mjs scripts/imap/e2e/v32-checks.test.mjs scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs scripts/imap/e2e/near-point.test.mjs scripts/imap/e2e/replay-mutation.test.mjs scripts/imap/e2e/observation.test.mjs` | exit 0；45 pass、0 fail、0 skipped。 |
| `python3 scripts/imap/test-staging-current-full.py` | exit 0；8 tests OK，沒有 skipped。 |
| `python3 scripts/imap/test-deploy-scope.py` | exit 0；範圍、安全讀取、精確大小邊界與真子程序期限均 PASS；原生 UID 隔離 pending，runuser 在此測試被代換。 |

產業地圖全套 458 個失敗逐項分類記於 evidence：94 個含 `G-PROV-01`，354 個含 `G-DATA-03`，兩個硬寫 `/tmp` 而 ENOENT，五個缺 Chromium 執行檔。另三個是 status 缺值與兩個官方請求數斷言失敗，尚未獨立釐清根因，沒有消去或宣稱通過。保護規則位置為 `pipeline/publish.mjs:23` 與 `pipeline/raw-store.mjs:18`，均禁止把執行資料放在 repo 內，與此處唯一可寫目錄互斥；沒有更改這些規則。

開發途中初跑指紋測試因 `/tmp` 不可用失敗；設定工作目錄內 TMPDIR 後，新增測試另暴露 Node 不接受黏連的 `-rFILE`，已改用 `-r FILE`。上表列最終修正後結果，歷次實跑與輸出雜湊均保存在 evidence 的 attempts；原始輸出位於 `.tmp/jc34-5b/*.log`。

瀏覽器存在性檢查：Chromium、Firefox、WebKit 的 executable 均不可讀。曾嘗試 `npx --no-install playwright install chromium` 及已安裝套件的 `node node_modules/playwright/cli.js install chromium`，僅指定工作目錄內安裝位置；下載回應 `403 Domain not in allowlist`，未完成安裝。沒有改用替身瀏覽器。完整兩輪、三引擎 smoke、REMOTE_FIXTURE／REMOTE_CURRENT 均未實跑並保留 pending；歷史 smoke 曾有 FAIL 的紀錄也未被本次單元測試覆寫。

保全核對以開工時全檔雜湊清單比對，不依賴 git：

- `lecture/新手投資講座/industry-map/pipeline/finmind-credential.mjs:5` 仍只取明確 `IMAP_FINMIND_ENV_FILE`；檔案未改。
- `scripts/imap/install-development-timers.sh:12` 仍預設 `${XDG_CONFIG_HOME:-$HOME/.config}/jcv-courses/imap.env`，未設 XDG_CONFIG_HOME 時即 `~/.config/jcv-courses/imap.env`；檔案未改。
- `CLAUDE.md`、`AGENTS.md`、`.github/workflows/`、研究判斷、`industry-map/archive/`、`owner-rulings.jsonl` 均未改。兩項 JC-5 檔案的前後 SHA256 及 README 前綴保全結果見 evidence。
- 沒有 SSH、連測試機／正式機、裝 timer 或執行 imap:preview／imap:live。私人路線圖與共用環境頁在此環境不可讀，依題目列明的要求核對，未據舊主機資訊操作。

秘密掃描使用 `rg -n -i 'token|key|password'`，涵蓋 run／fingerprint／reuse 來源與測試、README、歷史指紋報告、`docs/specs/ci/evidence/**/*.json`，以及本次新增交付檔。每筆命中的 file／line 與人工判讀存於 evidence 的 scan.hits：假憑證 canary 與防洩漏斷言、認證欄位名稱、JavaScript 物件屬性／迭代變數、鍵盤驗收識別碼、文件的掃描規則。沒有發現真實憑證值；環境只封存摘要而不輸出值的負控也實跑通過。

短續做紀錄：提交這四個交付檔及本目錄內測試結果即可。後續仍需可使用 repo 外暫存目錄與真瀏覽器的環境重跑全套，並保留既定瀏覽器／遠端／Claude 門；本次不宣稱 ready for merge。本次啟動的測試子程序與終端工作均已結束。
