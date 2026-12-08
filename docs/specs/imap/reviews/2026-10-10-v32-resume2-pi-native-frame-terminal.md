# IMAP v3.2 resume2 N-43／44／45 — Pi 靜態 terminal 複核

- 日期：2026-10-10(Sat)。Pi 同模型工程複核，**不是跨模型簽字**。
- 判定：**STATIC OPEN FINDINGS**。F1／F2／F3 與目前 native-clock 主同步路徑未見放弱；near-point 路徑仍有下列具體未結，故不給整體修法 STATIC PASS，更不給 native／全 app PASS。
- 只讀批准檔案包，僅新增本報告；未改 code、未測試、未派工、未操作 staging／正式。installed Playwright 1.59.1 originals 契約採用 Claude 已查證的報告，未自行讀取 allowlist 外安裝檔。

## 1. F1／F2／F3 與 clock 契約

| 項目 | 靜態結果 |
| --- | --- |
| F1 非互動 SVG replay scroll | replay 迴圈已刪 SVG 的 scroll／settle 前置要求，直接 centerClick 原生重播 button。before 圖元、after===before、animationRestart／reduced／heat-0 例外仍在，與 Claude 所述原斷言一致。 |
| F2 centerClick | scroll → settle → 兩個 originals RAF 上的 rect 完全相等 → viewport／中心 hit／enabled → mouse.click 或 touchscreen.tap，整段外層 3000ms。每個輸入前的非輸入 await 後均有 check；期限 catch 設 cancelled 並回報 stage／elapsedMs。輸入本身若已派發，不宣稱能取消；輸入完成後沒有追加 page 命令。 |
| F3 E1 curveClick | DOM scrollIntoView(center)＋settle；曲線實點必須在 viewport，elementFromPoint 命中該 path 或所屬 g[data-direction]；真 mouse.click 與以上流程共用 3000ms 上限。scroll／settle／點量測 await 後有 cancelled guard。選單清除及既有選取／其他 readout 檢查仍保留，未以 force 或 retry 取代。 |
| nativeClock／settle | setAuditClock 仍呼叫 page.clock.setFixedTime，成功後以 WeakSet 註冊頁面。settle 使用 __pwClock.builtins.requestAnimationFrame；註冊頁面缺 originals 或存在 emulation 卻缺 originals 即拋 NATIVE_FRAME_CLOCK_UNAVAILABLE。未模擬 NoScript 可用原生 RAF，不冒充 clock 證明。fonts.ready、三輪各兩 callbacks＋最後一 callback／finish 有限動畫，整段 3000ms。**七 callbacks 不等於七次 compositor paint**。 |
| 其他門檻／cleanup | 原生 locator.click 仍保留；run 的 default 操作 3000ms／navigation 15000ms、capture 的 screenshot 20000ms、worker case 120000ms 不變。boundedTask finally 清 timeout；workerResources finally 對 browser／server 用 allSettled 清理並傳出 cleanup 失敗。沒有將 race rejection 說成底層全部取消。 |

F1～F3 不是 WPE 停頓根因修復。settle 的七 callbacks 只證明 originals callbacks 已執行；不證明每次 paint、不證 app 在負載下已通過。centerClick 的 rect 同步接在已 fail-closed 的 settle 後；未發現正常契約路徑改用 fake RAF 的證據。

## 2. 具體未結

### R1 — near-point 可用既有 readout 過關，且沒有驗各別估值（高優先）

位置：`scripts/imap/e2e/new-discoveries.mjs`，`B1.near-points-readout`。

目前成功条件僅是：本次收到 B1 plot 上的 trusted click，且之後讀出的文字含 `pair.names` 全部名稱。沒有清除／隔離點擊前 readout、沒有驗本次 click handler 真的更新 readout，也沒有逐一比對雙方的各別估值或完整預期文字。`pair` 只保存 names，未保存 values。

**可由程式直接推出的反例**：對同一 pair 先點 i 成功得到兩者名稱；再點 j 時 readout 更新 handler 失效，但瀏覽器仍派發 trusted click。capture listener 設旗標 true，既有 readout 仍包含全部 names，第二次就 PASS。若顯示正確名稱但錯誤／缺失估值，也會 PASS。這不是 force 問題，也不是 Promise.race 可否取消問題；是本次互動效果的斷言缺口。

建議最小修正：每次點擊前將 readout 與本次輸入隔離（例如設 sentinel，或驗證本次 handler 的實際 DOM 寫入，不能要求文字必須不同以免同值合法更新被誤判）；由 packet／既有完整 aria-label 契約取得雙方完整預期名稱和估值，真 click 後逐一核對。保留實點 hit 與 trusted input，不用 force。新增「已有正確 readout，但下一次 trusted click 不更新」及「名稱正確、估值錯誤」負向 guard。

### R2 — near-point 漏輸入後 late-stage guard、listener cleanup，完整 readout 不在同一 3 秒期限（中優先）

同一位置的實際鏈：

```js
if (touch) await page.touchscreen.tap(point.x, point.y);
else await page.mouse.click(point.x, point.y);
return page.evaluate(() => window.__imapNearPointTrusted);
// boundedTask 結束後才讀 #B1-readout.innerText()
```

- 若 mouse／tap 在途時外層 3 秒先到，catch 已設 cancelled；但在途命令晚回來後，這段仍會**新派發** `page.evaluate`，因為輸入 await 後沒有 cancelled check。這與「不取消已在途，但阻擋尚未派發後續步驟」契約不同。centerClick／curveClick 沒有這條追加 page 命令。
- listener 在點量測 evaluate 內用匿名 `{once:true,capture:true}` 註冊。若接下來的 touch 判定／輸入前階段失敗，且未發生 click，listener 不會自行移除；沒有 finally cleanup，也沒有移除該次全域旗標。這是必要的測試暫存狀態清理缺口，不宣稱它必然造成 app 故障。
- `#B1-readout.innerText()` 與完整內容驗證在 boundedTask 外；因此 helper 的 3 秒只涵蓋 trusted-input 流程，不涵蓋題述「trusted click＋完整兩者 readout」整段。

建議：輸入 await 後先 check，然後才讀事件結果；把本次完整 readout 讀取／核對納入同一 deadline。保留可識別、可移除的 listener，成功／失敗均清理；逾時後清理也不可冒充取消已在途命令。以 deferred input 假件測「3 秒先拒絕、晚回輸入不再派發 evaluate」，另測註冊 listener 後 touch 判定失敗的 cleanup。清理不應重新開出無上限等待。

以上 R2 指出的是 race **後額外派發新命令**及自有暫存狀態缺清理，不是把已公開的 Promise.race 無法全部取消當作新 bug。對 settle 的已在途 evaluate 或未知 WPE 底層停頓，不另列確定新 bug。

## 3. 實際 log 與 native 驗收界線

已讀 `.tmp/imap-v32-resume2-native-frame-tools-tests.log`：`tests 33 / pass 33 / fail 0 / cancelled 0 / skipped 0`。可支持 guard／工具功能已有一次實跑證據，不是本 worker 執行。可讀 `interaction.test.mjs` 覆蓋 originals RAF／固定 Date、缺 originals fail closed、可信輸入、disabled／遮擋、移動 rect、未模擬 NoScript、scroll timeout 後不續派輸入。

此測試檔沒有 near-point stale-readout／完整估值／輸入後 late-stage／listener cleanup 的負向測試；33 tests 0 FAIL 不消除 R1／R2，也不證全 app。

題述最新單頁兩 fixture 24-case 矩陣仍在跑；批准包沒有該次 results／receipt／精確 CLI，**不寫 PASS、完成數或 repeatability 結論**。真正 native 判定由主責取完整矩陣證據。Claude 舊定位報告的失敗數／SHA 是旧修法前範圍，不套用成最新矩陣結果。

source／render／research 未由本 worker 改動；這些產品檔不在 read allowlist，不能独立證明本轮工作樹全部未變。run 的 sourceFiles／SOURCE_DRIFT 比對仍在，但工作樹未改與跑次指紋须主責用 native receipt／diff 確認。也未驗 host live metadata／git HEAD。

## 4. 檔案包指紋

以下 SHA256 是 task_read 回傳值，不是自行執行 hash：

| 路徑 | SHA256 |
| --- | --- |
| scripts/imap/e2e/checks.mjs | 26daf064762d8483bd684e9e72500f1935587bd027fb4b89fb12865b71cf9f9e |
| scripts/imap/e2e/run.mjs | 8ca21a8e2e6f7463b602881bd741afdc1cf1f42bb8ffd3ac2f08ccc42ff5cdd1 |
| scripts/imap/e2e/workers.mjs | 171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388 |
| scripts/imap/e2e/v32-checks.mjs | 9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87 |
| scripts/imap/e2e/new-discoveries.mjs | 9a01e506eb8d70123e63dddc487a281c257c81ff0c2276f56ba8299ebaa6847c |
| scripts/imap/e2e/capture.mjs | 810454e6e3168d261ecf309907947288d464399ef0cac031267bac58b3f1a6d5 |
| scripts/imap/e2e/interaction.test.mjs | f638d3350d133d5206dd35b2c5651e4f05c653e712eb3b33a5a375428a0ca3d3 |
| scripts/imap/e2e/README.md | 6e37690c07cb9bebca71bb0bfd151bc8a400900e063488545ff1d065a27037ae |
| docs/specs/imap/reviews/2026-10-10-v32-resume2-claude-actionability.md | f6e05bef79454f123f2529c84f520d898f034e9bec2e51abdf6c3f5067f4a74b |
| .tmp/imap-v32-resume2-native-frame-tools-tests.log | 637f92859c69829a1cd4232cbe96c8a98aab14fb3a50e51c088a030c89d93954 |

## 5. 主責驗收建議（本 worker 未執行）

1. 先處理 R1／R2，補相應負向 guards；依既有工具入口重跑：

   ```sh
   node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs scripts/imap/e2e/interaction.test.mjs
   ```

2. 對正在跑的單頁兩 fixture 24-case，沿用主責已記錄的精確 CLI 核對全部 results、sourceFiles、receipt 與重複性；本報告不猜 widths／fixtures／repeat 組合，也不建議併開競爭矩陣。修改後須重跑受影響 case，舊指紋結果不可當新修法證據。
3. 主責安排資源後再按 README 跑完整本機兩輪及稽核（不等同 staging／正式驗收）：

   ```sh
   node scripts/imap/e2e/run.mjs --out .tmp/imap-v32-matrix --repeat 2
   node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-matrix .tmp/imap-v32-dimension-audit.json
   ```

未解風險：R1／R2、最新 native 矩陣未取得、WPE 停頓根因仍未知。只針對已讀修法作靜態複核，無部署或跨模型 terminal 簽字。
