# N66 moving fixture 窄 delta 複核

- 結論：**STATIC PASS（僅此 fixture change）**。保留「量測不穩定即拒絕、不強制輸入」契約；不授予整體 runtime PASS，不採認原失敗 job，不重開 N63／N64。
- 稽核日期：2026-10-10(Sat)。只用 task_read／task_write，已讀 brief 指定的全部 8 檔；未執行測試、瀏覽器、命令、部署或再派工。

## Source 對照

對照保存版 `.tmp/imap-v32-review/interaction-delta/interaction.test.mjs` 與目前 `scripts/imap/e2e/interaction.test.mjs`，可見差異限於 moving test 名稱與移動排程／位移：

- 舊：`__pwClock.builtins.requestAnimationFrame`，`x=(x+8)%160`。
- 新：`__pwClock.builtins.setTimeout`，1ms 遞迴排程，`x+=0.125`，實際寫入 `control.style.left`。
- `assert.rejects(...,/stable enabled unobstructed visible hit target/)` 與 `clicks===0` 原樣保留。未放寬 timeout、穩定比較或 consumer；fixture 未覆寫 DOM getter，亦未 mock `centerClick`。
- 其餘測試保持相同，包括原始 RAF／`paint:true`、固定 Date、缺 builtins 拒絕、noscript native RAF 及原 timer 同步測試。**moving RAF 測試本身是被替換，不是另行保留**；保留的是其他 RAF／paint 契約測試與舊 fixture 快照／trace。

`checks.mjs` 中 `centerClick` 先 settle，再以原 timer 相隔 16ms 讀兩次真實 rect；x/y/width/height 採嚴格相等比較。不穩定時先 throw，後面的觸控判斷與 `touchscreen.tap`／`mouse.click` 均不會到達。新 fixture 使用原 timer 與單調實際位移，避免依赖 RAF 是否在取樣間被派發，且不會因週期回繞回到相同位置。這是改善刺激來源，不是更改拒絕標準。

## Native trace 證據

兩支 trace script 都呼叫同一 `checks.mjs` consumer。診斷用 getter wrapper 先呼叫保存的 `Element.prototype.getBoundingClientRect`，記錄後回傳原 rect，沒有捏造幾何；此 wrapper 僅在診斷 script，正式 test fixture 沒有它。trace 證明的是帶記錄的執行，不能冒充未 instrument 的完整回歸。

- `native-raf-trace.json`：12 筆，11 筆拒絕且 clicks=0；iteration 6 的兩次 actual sample 均為 x=24、moves=2，nativeNow 分別 364／381ms，error=null、clicks=1。原 timer 取樣間 RAF 未推進，consumer 依兩次相同 rect 合法繼續輸入。這重現同類 fixture failure 機制，**不能据此認定沒有 sample 的舊失敗皆為同一唯一原因**。
- `native-task-trace.json`：12 筆全部在 hit-test 拒絕、clicks=0；每筆兩次 x 都增加 0.25px、moves 增加 2，時間間隔約 16–19ms。實際 rect 不同，與 source 的 strict stability 拒絕路徑一致，並非 timeout 拒絕。
- clicks=0 單獨不是所有 native input API 的計數證明；本輪 zero-input 判斷來自「真 rect 不同 + source 在 input 前 throw」及 clicks=0 的合併證據。
- `nativeNow` 是原始 `performance.now()` 相對毫秒，不是 epoch；不轉換為日期。audit Date 固定為 `2026-10-10T04:00:00Z`（2026-10-10(Sat)）。

## 失敗保留與證據身份

`failed-regression-preserved.json` 明確標記 `FAIL_NOT_ACCEPTED`，並列出舊 log／結果／fixture 的保存路徑及雜湊。保存 fixture 雜湊與本次讀檔一致。其「cause still pending native trace」是舊狀態文字，不能取代後續 trace，也沒有因此把失敗洗成 PASS。所列 log 本體不在 read allowlist，未讀、未獨立驗證。

讀檔工具回傳 SHA256：

| 檔案 | SHA256 |
|---|---|
| `scripts/imap/e2e/interaction.test.mjs` | `00e76dc52eb1993a56c85d06bc156ddeb6694b50aa039a5e4c515e8fc471d07d` |
| `scripts/imap/e2e/checks.mjs` | `a26c3cb7be6e944463e58ff527e5fbbea9896511c4a477a1fa583c406cf06bb1` |
| 保存版 `interaction.test.mjs` | `c658118071e52a37023b2664d536d732a79d9159a3bb109aaaa8b0ec00bd71ce` |
| `native-raf-trace.json` | `b24b45b3087647caad3f33d0a96b89135953d08fed0bd4220d18cdc9343207fc` |
| `native-task-trace.json` | `a1ac72f4b79ad8e71d8fc4ed752d8873a07af52a463fcf0f8f084136ac272c5c` |
| `trace.mjs` | `8551273b05356bc71daa1b6998b5cff399ede46fd21068020ccb2b2f15b7e341` |
| `task-trace.mjs` | `a9523ae7e01fd25e9390b9afb25302986b11a1234781263e8a4f3a8860da482b` |
| `failed-regression-preserved.json` | `c1cacac7d669c8a517656aa95565c08511063bb8048712e0352b9d508c5668ce` |

表中未帶完整路徑的檔案均位於 `.tmp/imap-v32-review/interaction-delta/`。

## 未解風險／主責驗收

1. 1ms 是排程請求，不是瀏覽器執行頻率保證；12 次成功刺激不證明所有負載下必然取到不同 rect。需主責重跑未 instrument 的實際測試。
2. 未取得 27 份矩陣 source、完整兩輪結果／bytes 或新 535 回歸結果；本輪不替 brief 的矩陣聲明獨立簽字。未取得舊版 `checks.mjs`，只能確認所見 test delta，不能跨版本證明工具全無變更。
3. 建議主責在已核對的開發工作樹與資源 admission 下執行：
   - `node --test scripts/imap/e2e/interaction.test.mjs`，至少兩輪，確認 moving 拒絕／zero-click 及保留 RAF／paint 測試皆通過。
   - 重跑原指定 535 回歸，保存新 receipt，原 FAIL_NOT_ACCEPTED 證據保持原狀。**缺少原 535 驗收命令／runner 設定**，請沿用主責既有命令，不在本報告猜造。
   - 若再失敗，另輪提交原始錯誤及 actual rect／moves 診斷；勿先放寬 consumer、timeout 或斷言。

本輪唯一寫入：`.tmp/imap-v32-review/interaction-delta/pi-report.md`。
