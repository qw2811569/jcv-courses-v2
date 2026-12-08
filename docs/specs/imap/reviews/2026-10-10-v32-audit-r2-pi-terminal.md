# IMAP v3.2 R2 F05 residual 終輪複核（Pi）

## 結論：PASS（限定本次靜態補修複核）

**靜態未結：0 項。** 前報 `2026-10-10-v32-audit-r2-pi-closed.md` 唯一未結的 F05「probe FAIL capture 工具錯誤被 suite catch 降級」已結清；本輪完整讀取可用呼叫鏈，未發現新增的實際控制流缺口。

沿用前報已結清的 R2-01～07、N-01～16、F01～04（含 F03）及 F05 等待完成態結論。runtime／copy 依派工未變，本輪不重新驗收。完整 local 兩輪與登入 staging 兩輪仍 pending，**不計靜態缺陷，也不授完整功能、像素或部署 PASS**。Pi 與主責同模型，本文**不是獨立跨模型簽字**。

## 範圍與證據界線

- 讀取前報、`capture.mjs`／tests、`workers.mjs`／tests、`run.mjs`、`probes.mjs`、兩份 final diagnostic JSON 與 terminal test log；僅新增本文，未修改其他檔案。
- 本 worker 只有 task_read／task_write；未執行測試、未操作瀏覽器、未讀 PNG bytes、未重新計算檔案雜湊、未查 live VM metadata、未部署或驗 HTTP readback。
- 下列執行結果都是**主責提供的 native evidence**，不是 Pi 親跑。工具回傳的任務包 SHA256 用於比對 inventory，不是 Git commit 或部署 SHA。
- `checks.mjs`、diagnostic harness／loader 原始碼不在本輪讀取清單；settle 內部沿用前報，其 SHA256 在 final diagnostic inventory 與前報一致。本輪直接驗證的是 helper 包覆 settle rejection 及後續傳播，不宣稱重讀所有依賴實作。

## F05 residual：控制流已結清

### 1. Capture 工具錯誤有致命型別

`capture.mjs::capture` 的同一 try 包含 locator 建立、scroll、page 頁首 evaluate、`settle(page)`、字型 evaluate／loaded 驗證、element 或 page screenshot。任一 rejection／throw 都包成 `CaptureError`（保留 cause）再拋出；仍使用 `animations:'allow'`，沒有恢復 animation disable/reset。

`run.mjs` probe `add` 已移除前置 scroll 的空 catch，改用：

```js
if (!pass) await capture(page, {
  path: join(dir, path),
  scrollSelector: id.startsWith('status.') ? '#status' : '#query-status'
});
```

helper 對 scrollSelector 先捲動、再 settle／fonts、最後 page screenshot。捕捉成功後才 `checks.push`；工具錯誤不會變成一筆貌似已完成證據的功能 FAIL。

### 2. Probe callback 到 suite 間沒有吞掉 CaptureError

完整讀取 `probes`／`v32Probes`：各處 `add(...)` 都 await，沒有包住 callback 的 catch。故 FAIL capture 的 `CaptureError` 可沿 callback → probes／v32Probes → `probeSuite` 傳回。

`probeSuite` 明確 rethrow `CaptureError`，只對普通 probe 例外呼叫 `onFailure` 記錄 `probes.completed` FAIL；`onFailure` 自身的 capture rejection 也直接向外傳播，不被同一 catch 再降級。健康 capture 下，功能斷言 `pass=false` 仍正常留下 screenshot 與原 FAIL check；普通互動／probe timeout 仍保留合理的 FAIL 收集。

這個區分限於**收集 capture 證據的工具錯誤**。probe 本身為互動斷言使用的 raw evaluate／scroll／settle 例外仍走普通 probe FAIL，不能把本結論擴張成所有 Playwright 呼叫一律致命。

### 3. Worker abort、清理與輸出 gate 接線完整

致命路徑為：

```text
probe add → capture → CaptureError → probes/v32Probes
→ probeSuite rethrow → workerResources catch/control.fail
→ browser/server 兩個獨立 close（allSettled）
→ workerGroup rejected → run 外層 catch → exitCode=2
```

- matrix FAIL chart／review chart／case page capture 都在功能互動 catch 外；probe 最後 page capture 也在 `probeSuite` 外，不會被功能 FAIL catch 吞掉。
- `workers.mjs` 與 tests 的 SHA256 均與前報一致；初始化、case 前、probe 入場 check 及雙資源清理機制未改。
- `workerGroup` 等所有 worker settle 後拒絕 rejected／共享錯誤；`results.json`、summary 與最終 receipt 的寫入都在 group 成功返回後。
- 所以本 iteration 的 capture 故障不會寫本 iteration results 或繼續寫成功 receipt；允許已有 PNG／目錄或先前成功 iteration 的產物保留，不把這些描述成「完全零檔案」。peer 在下一安全邊界停止，不宣稱立即取消正在跑的 case／suite。

前報的一次性錯誤「後續 capture 可成功便被降級」路徑已不存在。未因缺少完整 local／staging receipt 另開 finding。

## 主責 native evidence

### 工具測試

`.tmp/imap-v32-workers-tool-terminal.log`：**19 tests、19 pass、0 fail**（不是新增 19 個 tests；相較前報 15 項，增加 capture suite 4 項）。

直接讀到的 capture tests 覆蓋一次性 scroll／evaluate／screenshot 故障：斷言 cause、共享 abort、group rejected、fallback=0、沒有到达成功返回點，且 browser/server 皆嘗試 close；另驗普通 probe 例外走 fallback，以及 fallback 的 CaptureError 仍 reject。

這些是 stub 測試；其中「receipt」斷言是成功返回 gate，而非真檔案查驗。真 runner 輸出缺席由下一份 evidence 補足。其餘工具 tests 僅讀 log，未重讀其原始碼；disk test 仍為代表性 task throw，不升格為真 statfs 注入。

### 真 runner 一次性故障

`evidence/2026-10-10-v32/capture-abort-final.json`，schema `imap.capture-abort-diagnostic/v1`、execution `LOCAL_LOOPBACK_FAULT_INJECTION`：

| 故障 | actualExit | iterationResultsExists | successfulReceiptExists | diagnostic |
| --- | --- | --- | --- | --- |
| scroll | 2 | false | false | PASS |
| evaluate | 2 | false | false | PASS |
| screenshot | 2 | false | false | PASS |

三筆 command 都使用 ephemeral `.tmp/imap-v32-review/fault-capture-loader.mjs` 啟動真 `scripts/imap/e2e/run.mjs`，full／Chromium／320px／repeat=1，輸出各自獨立目錄。inventory 的 run／capture／probes／workers hash 與本輪 task_read 相符。

派工另說明 loader 先將第一次 `status.normal` 斷言改為 FAIL，再分別只注入一次工具錯誤（後續可成功），且開跑／結束核對 source hashes；**這些注入細節與結束核對屬主責陳述**。JSON 本身列出 command、source inventory、exit 與輸出缺席結果，未列 loader 選擇故障的參數、逐步 trace 或結束 inventory；Pi 未讀 loader，沒有獨立復現這些細節。此限制不構成仍存在的靜態控制流缺口。

### 健康 capture diagnostic

`evidence/2026-10-10-v32/capture-diagnostic-final.json`，schema `imap.capture-diagnostic/v1`、execution `LOCAL_LOOPBACK_DIAGNOSTIC_ONLY`，command `node .tmp/imap-v32-review/capture-proof-final.mjs`：

- Chromium 147.0.7727.15、Firefox 148.0.2、WebKit 26.4；三引擎 × 兩輪 × reload-chart／unrevealed-chart／probe-rebuild-page，共 **18 checks、0 fail**。
- 18 筆均記錄 fonts／Inter loaded、所列動畫 finished 且 pending=false、非零 PNG bytes、SHA256 與 capture PASS。
- 故意製造的功能 FAIL 與健康 capture 的 0 fail 是不同口徑，不矛盾。
- run／capture／workers inventory 與任務包相符；checks hash 與前報一致。這不是完整 runner 功能矩陣，也不是 Pi PNG／像素複核。

## 可追溯 SHA256

以下是工具提供的任務包 hash：

| 路徑 | SHA256 |
| --- | --- |
| scripts/imap/e2e/capture.mjs | 810454e6e3168d261ecf309907947288d464399ef0cac031267bac58b3f1a6d5 |
| scripts/imap/e2e/capture.test.mjs | 7b4028d88f0e9154c6710693596c04f8c675cee159a6ad8c3cc84d3193e48a4b |
| scripts/imap/e2e/run.mjs | b8b35e4ae4c446ee0c90da77b80ac8f6c1558647a2a7b332776aa727a54c6c5f |
| scripts/imap/e2e/probes.mjs | 9765ca7c700dbdf3a144edb5ef938529100d4a030015d2378b2e525bb936241b |
| scripts/imap/e2e/workers.mjs | 2b47c2e524e680c943cd87a3e4e3479d8c8eb501de40d19dc8b2464a47d5e8d9 |
| scripts/imap/e2e/workers.test.mjs | c6e896d853649ccb0e47aee649d3723f2bcc3cce4c05ea5dec421f515b5b2d50 |
| docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-closed.md | d132b4407fcb082682f1a8e55af1b629e4aaea922b2d6add1f78ffba15dcee64 |
| docs/specs/imap/reviews/evidence/2026-10-10-v32/capture-abort-final.json | 7f90a4df7715f529bd324030352855276f74a0766cfe944508c494de0e91ded0 |
| docs/specs/imap/reviews/evidence/2026-10-10-v32/capture-diagnostic-final.json | af7b5d1656df6da449930e1fa1deac2e180d14ea663feb8b2756a9d457583450 |
| .tmp/imap-v32-workers-tool-terminal.log | 05f82af45219e3cc0d0dbbd9d6d11c4952ce8e92756bda05d08f707477363edd |

## Pending／建議主責驗收（Pi 未執行）

尚缺完整 local／staging 兩輪 receipts、最終候選 inventory／HTTP readback 與獨立 Claude 新簽字；保留前報三引擎、九寬度＋390 reduced-motion、18 fixtures、兩輪 0 FAIL／fingerprint 一致及登入／CTM／字型／列印／anchor／noscript／視覺 gate。不是本次靜態 FAIL，也不由 diagnostic 替代。

```sh
node --test scripts/imap/e2e/capture.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/tool.test.mjs
node .tmp/imap-v32-review/capture-proof-final.mjs
node scripts/imap/e2e/run.mjs --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-terminal-local-auth
```

若重跑 fault loader，使用主責原診斷驅動／實際故障選擇參數，分別驗 exit 2、無本 iteration results／receipt，並保存開跑／結束 inventory；現有 JSON 未提供選擇參數，不猜可直接重現的三條注入命令。

候選 export/install、full＋早版 raw/cache 重播及 SHA64 namespace 核對完成後，由主責依授權跑：

```sh
node scripts/imap/e2e/run.mjs --fixture-base "https://35-206-219-205.sslip.io:8443/industry-map-fixtures/${CANDIDATE_SHA256}/" --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-terminal-staging-fixtures
node scripts/imap/e2e/run.mjs --url https://35-206-219-205.sslip.io:8443/industry-map/ --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-terminal-staging-current
```

auth 為私有 0600 檔占位；candidate SHA 須取自實際核對結果。current 不替代 fixture matrix。正式未驗、未操作；本文不授部署批准。
