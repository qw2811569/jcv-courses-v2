# IMAP v3.2 resume2 — Pi 最終 layout delta 靜態複核

- 日期：2026-10-10(Sat)。**STATIC PASS（P1／N51 cleanup／L1–L3 delta scope）**；未發現此範圍新增的具體阻擋 bug。
- Pi 與主責同模型；本報告是來源靜態複核，**不是獨立跨模型簽字，也不是 native／全 app／540 矩陣 PASS**。
- 先讀自己的 layout 與 layout-delta 報告，再讀本輪批准 source、工具 log／receipt；未參考同輪 Pi／Claude report。僅寫本檔，未改 source、未 revert、未執行 shell／browser／測試／安裝／部署／派工。

## 1. 範圍與缺資訊

指定 execution root：`/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`。本 worker 只操作批准檔案包，不能執行 shared check、realpath、git 或 VM metadata；repo 規則與 shared check 產物不在 allowlist。注入的共享現況是背景，不是本 worker 自行核對結果。

本輪實讀：checks、probes、replay-mutation 與其 tests、near-point 與其 tests、interaction.test、README、run、capture，以及 terminal tools log／receipt。未重查產品 renderer／engine／research；「自 38a5e1c 未改」由主責另行 native 核對，不能以本報告證明。缺最新 git HEAD 與舊 source 完整 diff，以下最新 SHA 是檔案 SHA256，不冒充 commit SHA。

`.tmp/imap-v32-resume2-terminal-smoke.log` **不在批准 read allowlist**，未嘗試讀取；也未讀包外 checkpoint results／receipt。因此不能報最新 smoke 進度或完成狀態。上述缺資訊不阻礙指定 delta 的靜態判讀。

## 2. 結清 findings

### P1（P-1／前輪 N52）：自然 reveal 共用 — STATIC PASS／關閉

`checks.mjs` export `revealChart(page,id)`：

1. 對 actual chart 做 DOM `scrollIntoView({block:'center'})`；A3 用 `#A3`，其餘用 `#ID-chart`。
2. 以 **3000ms／polling 25ms** 等自然 DOM readiness：card error、A3 SVG、F3 revealed class，或其餘 chart 有 children。
3. 再呼叫預設 layout `settle`。

geometry 前與 keyboard inventory 前皆呼叫同一 helper；isolated-failure probe 的 C1／D1／E1／F3／G2 也共用。helper 只 scroll／讀 DOM，沒有呼叫 renderer、注入 replay 或 dispatch 事件。error readiness 只是結束 setup、交由後續斷言判斷，不把錯誤卡當圖表成功。

B1 throw probe 特別使用 DOM scroll，接著 `#B1 .chart-error.waitFor()` 等真正錯誤卡，再 settle；不是用一般「有 children」提前放行。原 `isolated===1` 與其他五圖圖元 count>0 條件保留。

新版 checks 仍可見 geometry 的 content／errors===0、字級、碰撞、容器界線、比例、packet 值與圖元數量檢查；keyboard 仍要求全部可見 controls coverage、焦點可見／in-view、無 drift、反向移動。未見此抽取新增 render 注入或移除上述判定。3 秒是 readiness wait 上限，不是 scroll＋wait＋settle 的共同總期限。

### N51-CLEANUP：replay observer 失敗清理 — STATIC PASS／關閉

最新 replay loop 使用 `replayMutation(chart,()=>centerClick(...))`，helper 的控制流是：

- observer 安裝於 actual chart；觀測 subtree childList 及 style／class attributes。
- await 真 input callback，不替 callback 吞錯、不 retry。
- 成功讀回以 callback records 加 `takeRecords()` 判斷觀測窗內是否有本次 DOM 寫入。
- **finally 一律執行另限 500ms 的 disconnect／WeakMap delete**；安裝 evaluate 拒絕、click 拒絕或 readback 拒絕皆進此路徑。`installed` 在派發安裝前設為 true，故安裝階段例外也會嘗試清理。
- 成功讀回但 cleanup 失敗會 reject，不會回傳 redrawn=true 當 PASS。雙錯時 message 保留原錯誤與 cleanup 訊息，cause 是包含兩個原錯誤的 `AggregateError`。

前輪「centerClick 或 active readback throw 後 observer 長留」缺口已補：現在 observer 在 helper 返回前清理，後續 active evaluate 即使 throw，也已無該 observer。原 replay PASS 仍同時要求 redrawn、before>0（僅 F3 heat-0 例外）、after count===before，以及 reduced／active／heat-0 條件；**reduced 與 heat-0 沒有免除 DOM 寫入條件**。

observer 證明觀測窗中的 DOM 寫入，不誇大為任意非同步因果或 compositor paint 證明；符合前輪已接受的 producer 契約，未重新要求 F3 首子替換。

### L1：nearPoint 雙錯保留 — STATIC PASS／關閉

`nearPointClick` 保留原 3000ms input＋readout bounded task、可信 click、readout 寫入與完整 expected 比對；input await 後及 readback 後 cancellation checks 仍在。finally 仍清 listener／observer／global state，另限 500ms。

新增 `failure` 保存原錯誤；cleanup 單獨失敗會 reject，主操作與 cleanup 同時失敗則保留兩者的訊息及 `AggregateError` cause，不把原錯遮成成功。未見本輪放弱 stale-correct／wrong-valuation 判定。

### L2：README 契約整併 — STATIC PASS／關閉

README 已一致說明預設 settle 是七個 original timer tasks 的 layout setup；`capture` 才用 original RAF 與真 screenshot，20 秒含 scroll／同步／字型讀回／攝影。reveal 自然 DOM readiness、centerClick 3 秒共同預算、真輸入、不 force／retry、observer finally 500ms 清理與雙錯保留均與實讀 source 相符；工具命令已納入 replay-mutation.test。

README 不再把預設 tasks 稱為真 frame 證據；明示取樣穩定非連續靜止、已在途命令不可取消、callback 非逐次 compositor paint。這些是已公開界線，不重列為新未知 bug。

### L3：default originals／失敗清理 guards — STATIC PASS／關閉

`interaction.test.mjs` 新正向 guard 在 main-world RAF 與 timer 都被替換為 throw 後，要求預設 settle 回傳 `PLAYWRIGHT_CLOCK_ORIGINAL_TASKS`／7 callbacks，且 Date 仍固定。

新增 WebKit guard 讓 mouse input throw，經實際 centerClick＋replayMutation rejection 後驗 chart WeakMap entry 不存在。它驗的是 inputthrow cleanup，不冒稱做過成功 replay／產品矩陣驗收。三條 node-only guards 分別驗 input throw 不續讀 redraw、readback throw 仍清理、cleanup throw 不能變成功；mock guards 是控制流證據，不單獨證 browser observer API。

目前 tests 未直接新增「主操作與 cleanup 同時 throw」或 near-point cleanup throw 的正負 guards；雙錯結論來自 source 控制流。可補 guard 增強防回歸，但未發現需要重開 L1／N51 的具體實作 bug。

## 3. 工具證據與 native 界線

本輪實讀 tools log：**43 tests／43 pass／0 fail／0 cancelled／0 skipped**。receipt 明示 `PASS_TOOLS_ONLY`，其 logSha256 與 task_read 回傳完全一致；receipt 中本輪實讀的 10 個 source／test／README SHA 也逐一一致。包外 sourceFiles 只視為 receipt 陳述，未自行讀回。

因此可把此 log 作為本輪 helper guards 的主責執行證據；不是本 worker 執行，也不推論每個 source 分支或全 app 都被 43 tests 覆蓋。`run.mjs` 現在把 replay-mutation.mjs 納入矩陣 sourcePaths／source drift 檢查，後續 native receipt 可直接綁定此 helper。capture SHA 與自己的上份報告相同；20 秒總預算與 CaptureError 傳遞契約不重開。

工單陳述較早 `9f93ec9` signed-top／all-negative／null-value 單頁兩輪各 18 cases／1962 checks、0 FAIL、指紋一致、676 秒；12 個 null-value case 的 pairs=1／bad=[]。這支持**那版來源**的 NP4 實際覆蓋；本 worker 未讀 checkpoint results，不挪用為最新 helper 的 native 覆蓋或全 app 驗收。

最新三引擎 full／null-value smoke（含 fault suites）狀態未在可讀包證實，不等待、不宣稱完成。完整每輪 540 本機矩陣／HTTPS、current 與 pixel／視覺驗收仍待主責分別核對。WPE 暫停的底層唯一根因仍未知，但不是本工單要求證明的 gate；本報告不把此次功能修法說成根因修復。

## 4. 最新批准包 SHA256

以下為本輪 `task_read` 回傳；source 表中的值亦與 tools receipt 對應值一致。

| 路徑 | SHA256 |
| --- | --- |
| scripts/imap/e2e/checks.mjs | a26c3cb7be6e944463e58ff527e5fbbea9896511c4a477a1fa583c406cf06bb1 |
| scripts/imap/e2e/probes.mjs | d2cd65195fd198cf59e7af510f25868c2b08144e8417271eff8ade12d4fb0839 |
| scripts/imap/e2e/replay-mutation.mjs | 147471bfd44e61f94d099fc13671df9d65204a3de9cb01f23218466fb65b25a5 |
| scripts/imap/e2e/replay-mutation.test.mjs | 604a351a84343970e03063e1e9058ed423d0083f05bbff5a88f171a8040f2d37 |
| scripts/imap/e2e/near-point.mjs | 008202d1d002ced8fd6d5bbe46638fc9d8c5bce51ab7995c8f7325130b681fac |
| scripts/imap/e2e/near-point.test.mjs | f9139480c1e54dc87d42d38e71c8d6d46b07d03c5dfc83b529b95cf1f73e9577 |
| scripts/imap/e2e/interaction.test.mjs | c658118071e52a37023b2664d536d732a79d9159a3bb109aaaa8b0ec00bd71ce |
| scripts/imap/e2e/README.md | ad78cbcd782b5f69ac14fe1e33a5e5d6b5ccc8efdd602907b9cb3d5da78b1e74 |
| scripts/imap/e2e/run.mjs | a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a |
| scripts/imap/e2e/capture.mjs | a91cab76230e81c03f42d9a6a91020f7f01ae4967feac0c20feef658f372de63 |
| .tmp/imap-v32-resume2-terminal-tools-final.log | 723c312f824a7e99a36450fb1dc243e1632bc69dc4d6806cfd970ce5b6b9e82f |
| .tmp/imap-v32-resume2-terminal-tools-receipt.json | 54cc4ce98eda405b7901b79332bc1def06a12d41e124c5e2f5d7894d9b07340f |

前份 Pi 報告指紋：layout `39aac5c6765a2016d892802675d17b2c76e0c7c8084911b9f52596d6a1f8441f`；layout-delta `975b5c9bdf0f9dafd02d79f932e9859e285794b5cf8933c01736fe0918f40e0f`。它們僅作歷史 finding 錨點。

## 5. 建議主責驗收（本 worker 未執行）

1. 先收現有 smoke 的兩輪 results／receipt，不另開競爭 browser；核對最新 sourceFiles、full fault suites、replay redrawn／count／animationRestart、null-value pairs／bad 與兩輪指紋。這需要主責讀本 worker 未獲批准的 smoke／results。
2. 若 source 再變，重跑 README 工具命令並重新保存 log SHA／source receipt：

   ```sh
   node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs scripts/imap/e2e/interaction.test.mjs scripts/imap/e2e/near-point.test.mjs scripts/imap/e2e/replay-mutation.test.mjs
   ```

3. 依資源 gate 排程完整本機兩輪及稽核：

   ```sh
   node scripts/imap/e2e/run.mjs --out .tmp/imap-v32-matrix --repeat 2
   node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-matrix .tmp/imap-v32-dimension-audit.json
   ```

4. 主責核對 shared check／repo 規則、最新 HEAD 與產品 diff；HTTPS fixture／current 命令依 README 填入實際已授權 host、bundle SHA 與 private auth 路徑，不猜值。pixel 矩陣與獨立視覺複審另驗。

**結論：P1、N51 cleanup、L1／L2／L3 靜態結清；剩餘為上述 native／pixel／來源核對界線，不以 STATIC PASS 或 43 guards 代替。**
