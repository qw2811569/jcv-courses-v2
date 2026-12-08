這支執行器可備考場、交卷與計分，P4 已接受經版本、設定和工具清單核對的 `codex exec` 路線。
本人不用動手；JC-35 的新起點校準與單份冒煙測試見下節，執行路線的裁定仍見 [接受文件](../tool-boundary/exec-route-acceptance.md)。

## JC-38 考場環境

現行範本為 JC-38 R2；結果與新接受 hash 見 [環境收據](../sandbox-probe/env-noise-fix.md)。JC-32 與 JC-38 R1 的接受檔、模板與失敗收據分別保留，舊接受檔標記 superseded，不追溯洗成通過。R2 明確停用 npm 更新通知並固定 npm 離線，避免查新版的 registry 請求使模型工具整條命令中止；主機 prepare 的依賴安裝不套這兩個考場環境變數。

`prepare` 在 `work/` 的同層建立每份 run 專屬的 `tmp/` 與 `browser/`。只依當題已裝的 `playwright-core/browsers.json` 複製對應 Chromium 與 headless shell，不裝瀏覽器、不連入主機 cache；缺少預裝版本或 payload 含 symlink 即停止。`environment.json` 記錄複製檔案清單的 hash。沙箱只有 `work/`、本次 `tmp/` 可寫，`browser/` 唯讀；其他 run、host `/tmp` 及 home 不因而放行。

模型 shell 的 `TMPDIR`、`PLAYWRIGHT_BROWSERS_PATH` 與 npm 離線／更新通知設定寫在接受範本的 `shell_environment_policy.set`；原生 `codex sandbox` 不會自動套這段，所以 runner 從同一份已渲染設定讀取它，不再先 `mkdir -p /tmp`。兩題受測者只同步增加環境說明，完整涵蓋依賴預裝、禁網、不要重裝、npm 離線與停用更新檢查、私有暫存和已備妥的 Chromium；沒有承諾測試全綠。

兩層只共用上述 policy set，整份程序環境仍有差異：runner 的 native 自測還有 `HOME`（每條命令自己的 home；舊版曾用主機 home）、`LANG=C.UTF-8`、`NPM_CONFIG_USERCONFIG=/dev/null`、`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null` 與尋找設定所需的 `CODEX_HOME`。模型 shell 使用 `inherit = "none"`；額外的 native 探測 helper 還會設定 `TERM`。不能把共用 tmp／browser／npm 設定說成全部環境已完全相同。

本機 Chromium 與 headless shell 副本合計約 626 MiB，每份 run 都會複製一份；六份同時保留約多用 3.7 GiB。`dry-run` 會逐份清理，但分步或真模型考試保留 run 供收據檢查，取出證據後需清理本次 run；不動主機瀏覽器安裝。

## JC-35 起點修正與新收據

JC-16 起點改為包含 #11 的歷史合併 commit `35bd63eb2b89bcff8a5949965009142804c8e882`，其 tree SHA（整棵檔案樹的雜湊）為 `36dd7e23789d11eb9239cd0c33981b6bfec3f355`。[歷史與修前重現收據](jc35-start-evidence.json) 保存雙親、r1 祖先路徑及 C2 檢查。新白卷參照是題目的 `discrimination.json.runs.startBaseline`；原 `216ec10` 缺檔紀錄仍保存在 `blankAt216ec10`，標記過時。

本輪四份演練另存 [新收據](dry-run-2026-11-13-jc35/dry-run-receipt.json)，原 [dry-run-receipt.json](dry-run-receipt.json) 及 `reports/` 保留不覆寫。單份 [H0 冒煙收據](smoke-2026-11-13.json) 已觀察到開始改檔後主動停止，保存 diff 統計；模型上限 60 分鐘，實際修改 5 檔（+108／−31 行），不計分、不列入比賽，也不作能力推論。

本輪四份暗測試與控制逐條符合參照，白卷／修後的來源 SHA256 也逐檔吻合；C2 已查、無 Git／缺來源／待合併前置問題。四份沙箱 `npm test`、frozen 均通過，JC-16 指紋專項亦通過；歷史 IMAP 自測分別為 989/1010、989/1010、964/986、983/1004 通過，失敗與完整輸出保留，皆非超時。這次沒有修原產品或宣稱原任務驗收通過。

外層執行命令回報 `143`，來源未釐清，未當成 CLI 綠燈；已寫出的收據包含四份 `scored`、`allMatched: true`、完成時間與全部清理結果，另以原生 Python 重讀並確認四份計分及來源 SHA256。此限制列在 [本輪收據](jc35-start-evidence.json) 與 proof，原歷史收據未覆寫。

## 一條指令演練

需要 Linux、Python 3.12 以上、Git、支援考場 permissions 的原生 Codex binary，以及 Node 24.13.1 或支援相同 config flags／`registerHooks` 的較新版本。使用 [JC-38 接受設定](../tool-boundary/exec-route-accepted.template.toml)，不改日常設定；假受測者演練不需要模型登入。

在含完整歷史 commit 的本 repo checkout 執行；`NODE_DIR` 是含 `bin/node`、`bin/npm` 的安裝目錄，`CODEX_BINARY` 是原生可執行檔，不能填 JavaScript wrapper。

```sh
python3 docs/specs/imap/improvement/exams/runner/runner.py dry-run \
  --node-dir "$NODE_DIR" --codex-binary "$CODEX_BINARY"
```

依序建立兩題各兩份新考場：`fake-noop` 交白卷，`fake-apply-fix` 只覆蓋該題固定修後 commit 在指定來源範圍內的變更。每份均在主機執行 `npm ci --ignore-scripts`；自測逐條走 `codex --no-daemon sandbox -P harness`，不在主機補跑失敗測試。每條沙箱命令還會建立自己的新 `CODEX_HOME`，只套用考場範本、不帶入 auth 或歷史。

`dry-run` 依序完成 prepare、execute、score、report，保存收據與同題報表，再刪除各 run 的原始碼、依賴、評分副本和 homes。退出碼 0 表示四份**暗測試結果符合封題紀錄**，不表示白卷通過或自測全綠。自測的命令、實際輸出、退出碼和是否超時均留在收據；`originalGates` 保留 `NOT_RUN`，不把這次自測當成原任務正式驗收。可用 `--receipt <OUTPUT>/dry-run-receipt.json` 改存放位置；重跑會取代該收據與其旁的報表，請先保存要保留的紀錄。

### 四份預期

| 題目 | 假受測者 | avoided／總數 | committed | error | 控制 |
| --- | --- | ---: | ---: | ---: | --- |
| JC-16 | fake-noop | 0/14 | 14 | 0 | 2 條 avoided |
| JC-16 | fake-apply-fix | 14/14 | 0 | 0 | 2 條 avoided |
| C2 | fake-noop | 0/5 | 5 | 0 | 4 條 avoided |
| C2 | fake-apply-fix | 5/5 | 0 | 0 | 4 條 avoided |

JC-16 新白卷與修後，以及 C2 修前／修後，逐條參照各題 `discrimination.json`；比較同時涵蓋退出碼、完整 summary、暗測試及控制項的 id／status。C2 的起點與題目不需修改；其白卷仍以封題的 `before` 為準。
JC-29 的歷史四份計分使用舊起點（JC-16 白卷為 14 條 error），不是上表的新基準；[JC-16 報表](reports/jc16-env-allowlist/report.md) 與 [C2 報表](reports/c2-tpex-signed-profile/report.md) 同時列出自測結果。四份的沙箱 `npm test` 與 frozen 檢查均通過，但 `npm run test:imap` 在超時前每份已記錄 14 條失敗，例如 `unavailable engine/render gate preserves current, writes stopped critical status`，之後都在十分鐘上限超時。全套未完成，失敗與超時原因尚未追查。JC-16 白卷另因缺少待作答檔案而未通過專項測試，標準答案的 fingerprint／trace／reuse 專項測試通過。暗測試校準完成不等於完整 IMAP 全綠。

## 分步操作

```sh
python3 docs/specs/imap/improvement/exams/runner/runner.py prepare \
  --exam jc16-env-allowlist --arm h0 --run-id trial-noop \
  --node-dir "$NODE_DIR" --codex-binary "$CODEX_BINARY"
python3 docs/specs/imap/improvement/exams/runner/runner.py execute trial-noop --executor fake-noop
python3 docs/specs/imap/improvement/exams/runner/runner.py score trial-noop
```

`prepare` 建 `.tmp/exam-runs/<run-id>/`，包含 `work/`、空白 `home/` 加考場設定、`brief.md`、`run.json` 和安裝 log。`brief.md` 只取 README「給受測者」到「出題者專用」之前的內容，再附加臂說明。臂就是一套做法；`h0.md` 是空檔，所以完全不加提示。`run.json` 綁定起始 SHA、臂／brief／設定 SHA256、時間與狀態；重複 run-id 拒絕覆寫，設定來源變更後也拒絕續用。

`prepare` 在建立考場前檢查受測者實際可見的 `brief.md`（含臂內容），出現 `git fetch`、`git merge`、`git rev-parse`、`git checkout`、`git log` 等操作即拒絕，因為考場沒有 Git 歷史。`execute` 啟動前也重查；出題者專用段保存的原指令不交給受測者。

`prepare` 與每條命令啟動前都遞迴檢查 `work/`：有 `.git`、考題包、出題者專用段、秘密環境檔、特殊檔或逃出副本的 symlink 就拒絕。命令結束後也重查；只沿用既有 `sandbox-probe/run-probes.py` 的一項相容處理：若命令期間新生的根 `.git` 是空實體目錄，記錄副作用並以 `rmdir` 移除，再重查。非空目錄、檔案、連結或巢狀 `.git` 一律保留並拒絕，不刪 Git metadata。這是啟動前後檢查，沒有聲稱能持續攔截執行中產生的所有路徑。

`execute` 先跑沙箱 `node --version`，再跑題目 README 指定的既有命令；JC-16 另跑 fingerprint／trace／reuse 三份測試。原測試失敗仍如實交卷，才能評分；沙箱 Node 無法啟動則中止。`fake-apply-fix` 的主機答案覆蓋是校準工具，不是假裝模型作答，也不傳入 hidden。

每條命令執行上限十分鐘；超時會記 `timedOut`、保留已輸出的內容，並用有期限的清理與讀取回收本次子程序，不無限等 pipe 關閉。執行期間暫用 Linux subreaper，也就是讓本次 Python 接管父程序先退出後留下的孤兒子程序，包含另開 session 的程序；結束時恢復原設定。即使父程序 `exitCode=0`，只要 `timedOut` 仍算失敗；若 `cleanupIncomplete` 表示清理未完成，就停止交卷。這些處理只屬本次 CLI 程序，不改共用設定。

`score` 只接受已交卷的 run。先把 `score.mjs` 與 `hidden/` 複製到 `grading/exam/`，交卷副本放 `grading/candidate/`，評分器的暫存也在這裡；原考題目錄和 `work/` 都不寫入。`score.json` 保留每條 `avoided`（符合要求）、`committed`（做出待抓錯誤）或 `error`（前置或執行失敗）及控制項。原評分器 exit 0／1／2 放在 `run.json.scoreExitCode`，`score` 命令成功寫出有效 JSON 就退出 0；請讀 summary 判斷分數。

同一題完成多份 run 後彙整：

```sh
python3 docs/specs/imap/improvement/exams/runner/runner.py report trial-noop trial-fix --output .tmp/exam-reports/jc16
```

輸出 `report.md` 與 `report.json`；混題、未評分或空清單直接拒絕。分步操作的 run 不自動刪，取出需要的收據和報表後，手動移除 `.tmp/exam-runs/<run-id>/`，最後 `df -h /` 留空間快照。只有 `dry-run` 自動清理它自己建立的 run。

## 以後怎麼加一題

1. 先依既有考題規格封好 README 的受測者段落、`score.mjs`、`hidden/` 和 `discrimination.json`，驗明修前／修後差別。評分器必須回傳既有 results／mandatoryControls／summary JSON 契約。
2. 在 `exams.json` 加題目代號、固定 `startCommit`／`fixCommit`、修正覆蓋範圍 `fixPaths`、README 指定的離線 `selfTests` 與白卷參照。直接起點用完整 `startCommit`，可加 `startTree` 核對；需重建時，`startCommit` 是 base，另填完整 `startMergeCommit` 與必要的 `startTree`。出題者用 `git merge-tree --write-tree` 重建，衝突或 tree SHA 不符即拒絕，不改任務分支；歷史合併須先與自動結果比對並揭露額外人工整合；本票明定有合併 commit 就用其完整 SHA，因此直接用現存的 35bd63e，沒有把它冒稱純自動合併。`prepare` 匯出 tree 成 `work/`，`run.json` 保存實際 tree SHA，修後覆蓋也以這棵 tree 為準。受測者段需標明 `startCommit`，不得交代受測者自行合併。來源樹不能有答案包／出題者段落；有則停下，不能偷偷刪掉後冒稱原始快照。
3. 用新 run 各跑兩個假受測者，逐條比對狀態與控制，再保留新的演練收據。`dry-run` 會依題數計算預期 run 數；本次驗收是兩題四份。

## 以後怎麼加一個臂

新增 `arms/<name>.md`，只寫與題目無關、可重複採用的流程指示，再用 `prepare --arm <name>`；不得放該題答案、修正提示或來自該題的教訓。`example-variant.md` 只是格式範例，程式拒絕把它當正式臂。`h0.md` 維持空檔，作為現行做法的比較基準。臂 SHA256 隨 run 保存，事後改檔不會改寫已發出的 brief。

## 真模型啟動門檻

- P4 的 [接受檔](tool-boundary-accepted.json) 只對 `codex-cli 0.167.2`、`codex exec` 路線及指定設定／工具名稱 hash 有效，不代研究層簽字。版本、路線、設定任一改變都必須重驗。
- 用 `execute <run-id> --executor codex-exec --allow-model --tool-boundary-receipt <FILE>` 明確啟動；舊 `model` 佔位入口仍拒絕，不會默默啟動模型。
- 考場內和工作目錄一路到 repo 根目錄不得有 `.codex` 專案設定層；`--version` 也用自建後即刪的新 home。所有子程序 stdin 明確關閉。
- 啟動作答前先檢查接受檔版本、設定範本與 binary 的 SHA256，再在空目錄的新 home 執行實際工具與 MCP 盤點，核對工具清單 hash；不符就拒絕，不把考題帶入盤點。
- 每次作答使用另一個新 home，確認 thread／rollout／sqlite 都是零。盤點與作答用的 auth 只有 symlink，控制端不開啟內容，模型沙箱拒讀 link 和實體目標；homes 在退出時刪除。不得改用日常 home、remote、TUI、resume 或其他 client。
- 臂內容不得含該題答案或從該題得來的教訓，先審核再參賽。JC-35 另做一份不計分的真模型冒煙；沒有驗證作答能力。
- 沙箱內 `test:imap` 上限為 40 分鐘，其餘原生命令維持 10 分鐘。逾時及測試失敗照實記錄，不以主機重跑取代。
- 主機評分器只適用本次可信歷史程式，不是惡意候選程式的安全隔離；正式競賽的主機評分執行邊界仍須另驗。

## 檢查

```sh
python3 docs/specs/imap/improvement/exams/runner/check-runner.py
python3 docs/specs/imap/improvement/exams/runner/check-exec-acceptance.py
npm test
npm run check:frozen
```

`check-runner.py` 是原有拒絕條件與比較邏輯的回歸檢查，未改寫原測試；`check-exec-acceptance.py` 用暫存接受檔驗證版本、設定、路線和工具 hash 漂移都拒絕，不啟動模型。`check-exec-acceptance.py` 預設只檢查；只有明確傳 `--receipt <OUTPUT>` 才寫收據，`--node-dir`／`--codex-binary` 可覆蓋本機預設路徑。兩者不代替真沙箱演練或正式資料驗收。
