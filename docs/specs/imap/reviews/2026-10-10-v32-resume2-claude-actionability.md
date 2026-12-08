# IMAP v3.2 N-43 resume2 — Claude 跨模型 actionability 定位複審

- 日期：2026-10-10(Sat)；複審者：Claude Opus 5.5（跨模型，唯讀）
- 主機：jcv-code-dev（physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；shared-context check PASS revision 6）
- 範圍：只讀來源、失敗截圖、log、installed Playwright code。沒有跑 browser／matrix／測試，沒有安裝、部署、派工，也沒有改本檔以外的任何檔案。
- 判定：**不是 PASS。完整驗收未過；根因未定。** 本文只做定位，並提出最小修法；修法未套用。

## 0. 結論先行

1. **不是「SVG 在動」。** Log 只有 `waiting for element to be stable`，後面沒有 `element is not stable`／`retrying scroll into view action`。照 installed Playwright 演算法來看，代表第一次 stable 檢查的 promise 在約 3 秒內**根本沒有回來**。也就是說，頁面約 3 秒內沒跑完兩次真實的 `requestAnimationFrame`（rAF），或是 utility world 的 evaluate 沒回應。元素若真的在移動，會立刻回 `false`、印出 log 再重試，不會這樣靜靜逾時。
2. **`page.clock.setFixedTime` 不會讓 stable 檢查卡住**，但會讓 `settle()` 的意義跟名字不符：`settle()` 用的是 main world 的 rAF，被 clock 換成了計時器（大約 16ms 的 fake timer），不等真實畫面幀；Playwright 的 stable 檢查則用原始 rAF。兩者量的是不同時鐘，所以 `settle()` 擋不住、也偵測不到 renderer 停住；停住時，下一個有 3 秒 timeout 的 locator 動作就會失敗。
3. **重播前先 scroll SVG，前提錯誤**：SVG 不是操作對象，它的 Playwright actionability（stable）不在需求內。`centerClick` 已經把原生 button 捲到中央，並做中心 hit-test／enabled／inView 檢查和真 mouse/touch。拿掉 SVG 這一步不會放寬圖元、animationRestart 或 hit-test 斷言。
4. **但拿掉它不是根因修法，而且有一個放寬 3 秒門檻的陷阱**：同一種停頓也打到原生 button 的 `locator.click`，以及 mouse dispatch 本身（見 §1.3）。另外，`centerClick` 裡的 `page.mouse.click`／`touchscreen.tap`／`page.evaluate` **在 Playwright 協定層沒有 timeout**，只受 case 的 120s 限制。如果把更多步驟改用 `centerClick` 卻不加 3s 牆鐘上限，就等於放寬了原本的 3 秒門檻。現有的 details.expand／details.anchor／chart replay 已經有這個缺口。

## 1. 失敗形狀與 installed Playwright 證據

Playwright 版本 1.59.1：worktree 的 `node_modules/playwright-core` 是 symlink，指向 `/home/chenkuichen/app/jcv-courses/node_modules/playwright-core`。

### 1.1 `scrollIntoViewIfNeeded` 的等待鏈
- `lib/server/dom.js:185-195` `_waitAndScrollIntoViewIfNeeded`：先 `progress.log('waiting for element to be stable')`，接著 `evaluateInUtility(injected.checkElementStates(node, ['stable']))`；結果是 falsy 才呼叫 `DOM.scrollIntoViewIfNeeded`（WebKit 實作在 `webkit/wkPage.js:835`）。**stable 沒過之前，根本不會捲動。**
- `dom.js:260-315` `_retryAction`：遇到 `{missingState:'stable'}` 會印 `element is not stable`，再印 `retrying scroll into view action`，然後依 0/20/100/100/500ms 重試。
- `lib/generated/injectedScriptSource.js` `_checkElementIsStable`：用 `utils.builtins.requestAnimationFrame` 串 rAF。第一幀記下 rect，第二幀比對：相同回 `true`，不同**立刻回 `false`**。`stableRafCount` 在 WebKit 是 `process.platform==='win32'?5:1`（`webkit/wkPage.js:871-873`），Linux 是 1，所以只有 Windows 才會走「`time-lastTime<15` 丟幀」那條分支。
- 所以 log 這種「只有等待、沒有 not stable、沒有 retry」的形狀，只剩兩種可能：(a) 3 秒內兩次真實 rAF 沒跑完；(b) utility world 的 evaluate 沒回應（WebProcess main thread 忙）。**單靠現有 log 無法分辨 a 和 b。**

### 1.2 SVG 本身不會移動
- `#B1-chart` 是外層 `<svg viewBox="0 0 400 300">`（`render/page-v3.mjs:71`），CSS 寫的是 `.chart-body svg{display:block;width:100%;height:auto}`（`page-v3.css:3`）。外框大小由版面和 viewBox 決定。
- 動畫只套在子元素上（`page-v2.css:78-83` 的 `.pop/.fade/.draw`），沒有 `transition`、沒有 `infinite`、沒有 `scroll-behavior:smooth`。`obsReveal` 的 `go()` 只是 `replaceChildren()` 後重畫子元素（`page-v3-charts.js:167-173`）。`ResizeObserver(fitChartText)` 只改 SVG text 的字級，不改外框。
- 失敗後補拍的 `signed-top-webkit-1024-normal-B1.png`、`all-negative-webkit-1024-normal-B1.png`：圖已畫完，沒有遮擋，「重播」button 可見。看不出任何視覺缺陷。

### 1.3 同一種停頓不限於 stable 演算法
- `runner.log` 裡 `all-negative-webkit-1440-normal` `query.more`：`element is visible, enabled and stable` → `done scrolling` → `performing click action` 之後就逾時。stable 已經過了，卡在 `dom.js:403` 之後的 `action(point)`，也就是 WebKit 的 `Input.dispatchMouseEvent`（`webkit/wkInput.js:115-143`），或卡在 hit-target interceptor 的 `stop()` evaluate。
- `all-negative-webkit-1024-normal` `parallel.replay-selection`：原生 `<button class="chart-replay" data-chart="E1-chart">` 的 `locator.click` 也卡在 stable 等待。

### 1.4 分布（相關性，不是因果）
- 完整矩陣：logged chromium 180 行、firefox 180 行，全部 `0 FAIL`。16 個 FAIL **全是 WebKit**，寬度**全在 ≥768（桌機表格路徑）**。單頁重播中 390-reduce 4/4 PASS，失敗出現在 1440/1920。
- 失敗步驟都是「重的 DOM／繪製更新之後，第一個需要 stable 的 Playwright 動作」：
  - `details.anchor`（hash 變更、打開 details、`scrollIntoView({block:'start'})`，見 `page-v3-client.js:100-111`）之後的 `B1.replay`：每個失敗 case 都有。
  - `selectOption('')` 重繪 100 列之後的 `query.more` click。
  - E1 重播（20 組動畫 path/circle）之後的 `parallel.click`。
  - 矩陣中 B1 → C1 → D1 連續逾時（1440 一次三連）：B1 在 stable 之前就失敗、沒有捲動，C1 緊接著又等了 3 秒。這表示停頓窗口至少約 6～9 秒。
- 單頁重播的 admission 取樣（12 vCPU）：MemAvailable 5.36～8.54 GiB，load1 從 3.36 升到 13.25。失敗 case 入場時：1920 r1 是 load 10.22／7.43 GiB；1440 r2 是 9.72／7.74；1920 r2 是 10.94／5.50。主機和其他 agent 共用，**不能證明負載就是根因**。

## 2. `settle` × `setFixedTime` × WebKit injected 的交互

- `page.clock.setFixedTime` 會呼叫 `Clock._installIfNeeded`（`server/clock.js:77,95`），只在 **main world** 注入（`clock.js:109` 的 `safeNonStallingEvaluateInAllFrames(script,"main")`）。`generated/clockSource.js` 裡 `inject()` → `install()` 會把所有 originals 換成 fake，包括 `requestAnimationFrame`、`performance`、`setTimeout`、`Event.prototype.timeStamp`，接著 `controller.resume()` 進入 real-time 模式。
- fake rAF 是 `clock.addTimer({type:'AnimationFrame', delay: clock.getTimeToNextFrame()})`，靠原始 `setTimeout` 推進，**和畫面幀無關**。因此 `checks.mjs:4-6` 的 `settle()` 跑完時，renderer 可能一幀都還沒產生。`a.finish()` 和之後的 `getBoundingClientRect` 會強制 layout，所以幾何量測本身仍然確定；只是 `settle` 不能拿來當「畫面已更新」的同步點。
- injected script 用的是 `utils.builtins`：有 `__pwClock` 時取 `__pwClock.builtins`，那是 install 之前留下的 bound 原始函式；沒有時取所在 world 自己的原生函式。註解寫明「Builtins protect injected code from clock emulation」。所以 stable 檢查用的是**真實** rAF 和 `performance.now()`；凍結的時間也不會觸發 15ms 丟幀分支（Linux 的 stableRafCount=1）。
- 交互結論：clock 不是卡住的直接原因。但 `settle()` 和 Playwright stable 分別依賴 fake 和 real 兩種節拍，所以 renderer 停頓會被 `settle()` 吞掉，失敗會落在「隨機」的下一個 3 秒 locator 動作上。這和 §1.4 的分布一致。

## 3. 重播前先 scroll SVG 是否必要

- 原本可能的目的是觸發 IntersectionObserver（threshold .3）完成首繪。但 `checks.mjs:14` 一開始就逐一 `scrollIntoViewIfNeeded` 七個 section，而且 `obsReveal` 首繪後會 `io.disconnect()`（`page-v3-charts.js:173`）。到 replay 時圖早已畫好，`before>0` 仍然可以證明「首繪已發生」。
- button 的 click 直接呼叫 `go()`，跟 SVG 是否在 viewport 無關。`before`／`after` 是 DOM 計數，也跟 viewport 無關。`getAnimations().some(a=>a.playState==='running')` 是 timing 狀態，不受 SVG 是否在畫面內影響。
- `centerClick`（`checks.mjs:7-12`）已經包含：DOM `scrollIntoView({block:'center'})`、`settle`、中心 `elementFromPoint` 落在 button 本身或其子孫、`!:disabled`、inView，以及 `maxTouchPoints>0` 時用 `touchscreen.tap`、否則用 `mouse.click`。
- 判定：`checks.mjs:68` 的 `await s.scrollIntoViewIfNeeded();await settle(page);` 是**跟需求無關的 actionability 前提**。它額外加了一道「非互動元素要等兩次真實幀」的關卡，不是重播需求的一部分。拿掉它不會放寬圖元、animationRestart 或 hit-test 斷言。

## 4. 最小修法建議（未套用；由主責決定）

| ID | 位置 | 修法 | 對原需求的影響 |
|---|---|---|---|
| F1 | `checks.mjs:68` replay | 刪掉 SVG 的 `scrollIntoViewIfNeeded()`＋`settle`；`before` 計數、對原生 button 的 `centerClick`、`after===before`、`animationRestart`／`reduced` 全部不變。可另加一條：click 後 SVG rect 與 viewport 有交集（只增不減）。 | 不放寬 |
| F2 | `checks.mjs:7-12` `centerClick` | 整段（scroll＋settle＋hit-test＋真輸入）加 **3000ms 牆鐘上限**，逾時就 FAIL 並記下 `stage` 和 `elapsedMs`；不 retry、不 force。可沿用 `workers.mjs` 的 `boundedTask(run,3000,'centerClick')`。注意 `Promise.race` 不會取消底層輸入，但該 case 已判 FAIL，不影響判定。 | **補回**原本就該有的 3s 門檻：現在 `mouse.click`／`tap`／`evaluate` 沒有 timeout |
| F3 | `checks.mjs:55` `parallel.click` | 把 `#E1-chart` 的 `scrollIntoViewIfNeeded` 換成 DOM `scrollIntoView({block:'center'})`＋`settle`；算出曲線點後，加上 `elementFromPoint(x,y)` 必須落在目標 `path` 或其 `g[data-direction]` 的檢查（現在完全沒有 hit-test）；點擊也走 F2 的 3s 上限。 | 變嚴 |
| F4 | `checks.mjs:50,54`、`v32-checks.mjs:10` 的原生 button `locator.click()` | **暫不改**。Playwright 的 `locator.click` 在實際 dispatch 時有 hit-target interceptor，比 `elementFromPoint` 更嚴。等 D1 診斷分出 renderer 停頓還是 main thread 忙之後再決定；真的要改，只能換成 F2 那種有上限的 `centerClick`。 | — |

不建議（會放寬需求或掩蓋問題）：`force:true`、retry、調高 3s／navigation 15s／capture 20s／case 120s、`noWaitAfter`、移除 animationRestart 或圖元斷言、跳過 WebKit 桌機寬度、拿掉 `page.clock`。

**F1＋F2 不是根因修法。** 停頓若真實存在，失敗會移到下一個有上限的動作；沒有 F2 的話，停頓會被沒有 timeout 的呼叫默默吞掉。F1 一定要和 F2 一起上，才能維持「原 3 秒門檻不變」的說法。

## 5. 需要的 native 證據（只當診斷，不當驗收）

- D1 真幀／heartbeat 探針：main world 有 `globalThis.__pwClock.builtins`（`inject()` 回傳的 bound 原始函式），可以用 `builtins.requestAnimationFrame` 和 `builtins.performance.now()` 記錄真實幀間隔，同時用 `builtins.setInterval` 跑 heartbeat。每個 attempt 記錄開始／結束時間、最大幀間隔、最大 heartbeat 間隔。判讀方式：
  - 幀停住、heartbeat 照跑：renderer／compositor 停頓。
  - 兩者都停：main thread 被占住。
  - 幀正常但 stable 仍逾時：Playwright 或協定層問題。
  失敗當下另外取樣 `/proc/loadavg`、MemAvailable，以及 `WPEWebProcess` 的 utime+stime 差值。注意觀測者效應：持續的 rAF 迴圈本身會不斷排程 rendering update，所以只能在診斷 run 用。
- D2：同一份單頁 WebKit 在 1440/1920，安靜主機和有負載主機各跑一次。安靜時消失，偏向環境問題；安靜時仍出現，偏向頁面在桌機寬度的效能問題（表格／details 的繪製），那就要改頁面，不是改測試。

## 6. 未知點（不猜）

- WPE WebKit 為什麼會超過 3 秒不送 rAF 或不處理輸入：**未知**。候選包括：host 負載下繪製／compositor thread 搶不到 CPU、桌機表格／details 的長 layout 或 paint、WebKit rendering-update throttling、UIProcess 的輸入佇列。本機沒有 WebKit 原始碼，無法驗證。
- WebKit 的 `Input.dispatchMouseEvent` 是否會等 rendering update：未知（只有 all-negative-1440 一個樣本）。
- 真實 Safari 使用者會不會遇到數秒凍結：未知。
- 負載／記憶體和失敗的關係：只有相關性；單頁重播的 load 也逼近 vCPU 數，而且主機共用。
- §1.1 的 (a) 和 (b) 兩種可能：現有 log 無法分辨，要等 D1。

## 7. Source SHA 與未結範圍

- HEAD `db2c169cb920c9a6eb478fd91e92ae72180b1f9b`。矩陣 receipt 的 `sourceCommit` 是 `052d3c8bc93c7c329daab8629793fcdb1bd3bcd9`，但 `sourceFilesAtControlledStop` 中下列檔案的雜湊和現在相同。
- 審閱檔案 SHA256（與 `.tmp/imap-v32-resume2-single-repro.log` 的 receipt `sourceFiles` 逐一相符）：
  - `scripts/imap/e2e/checks.mjs` `2090898fd8bc14e371a75f04d28653238ac669e4ec4411a92b91a59e396a7bc8`
  - `scripts/imap/e2e/v32-checks.mjs` `9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87`
  - `scripts/imap/e2e/run.mjs` `25b0048fa3cdb9c670b50694cd3d414d88c2776acd6e4d2aeaa48f4ae12c7d39`
  - `scripts/imap/e2e/workers.mjs` `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388`
  - `scripts/imap/e2e/capture.mjs` `810454e6e3168d261ecf309907947288d464399ef0cac031267bac58b3f1a6d5`
  - `render/page-v3.mjs` `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc`
  - `render/page-v3-charts.js` `167dda03a19b46fd4b60120f7d1183ae23e05c71383a466d04bddf1b2d763c4a`
  - `render/page-v3-client.js` `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5`
  - `render/page-v3.css` `7c481b6f1a558e7713a05333a81dd2d4a0cd073b0b687b028c8c792f505b8860`
  - `render/page-v2.css` `421871e51af0d49ab50cd7aba7292cddc3be4c0c033d47b49e3c79a6581a72db`
- 證據 SHA256：`resume2-local-resource-failure/receipt.json` `5d515f2a…a3ac33`；`runner.log` `6576531b…8f19`（與 receipt 的 `logSha256` 相同）；`.tmp/imap-v32-resume2-single-repro.log` `7e037f8a…`，與主責新放的 `resume2-single-repro-failure/runner.log` 相同（該目錄是他人檔案，未審其他內容、也未改動）。
- 未結：
  - 完整矩陣只有 partial：428 case、16 FAIL，`INCOMPLETE_CONTROLLED_STOP_AFTER_FAIL_NOT_ACCEPTANCE`。
  - 單頁重播兩輪共 5 FAIL，repeatability FAIL。
  - F1～F3 未套用、未實跑；D1／D2 native 證據未取得。
  - 未部署，staging／正式都未操作。**不給 terminal PASS。**
