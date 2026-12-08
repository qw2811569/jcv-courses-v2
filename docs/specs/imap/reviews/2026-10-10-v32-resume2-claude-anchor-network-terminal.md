# IMAP v3.2 resume2：Claude 跨模型靜態複審（N-57 delta：direct-anchor 卸載前／入站後 status 讀回）

- 日期：2026-10-10(Sat)，審閱快照時間 18:23 CST。複審者：Claude Opus 5.5（跨模型，唯讀）。
- 主機：jcv-code-dev（physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`）。`shared-context.py check` 結果 PASS，revision 7，state SHA256 `d277946d…5685`。開工時 `/` 剩 32G。
- 範圍：只讀 source、diff、`resume2-anchor-network` 證據、local full log／stop receipt，另外對 archive 做唯讀 SHA256。沒有跑 browser、測試或 matrix，沒有安裝、部署、派工，除本檔外沒有改任何檔案。工作樹裡同輪的 `2026-10-10-v32-resume2-pi-anchor-network-terminal.md` 沒有開，也沒有參考。已結案的 layout findings 沒有重審。
- 審閱對象：HEAD **`ff1870f59284135f05ed49f147a556472ea094c6`**（parent `31652845ca73307a968c27aca986614693b366ba`）。source 只動了 `scripts/imap/e2e/v32-checks.mjs`（+6／−2），其他是報告和證據檔。

## 0. 判定

| 項目 | 判定 |
|---|---|
| 真網路失敗仍然會被抓到 | **保留**（§2） |
| direct-anchor entry／reload 語意 | **保留**，斷言只多不少（§3） |
| 根因與修法是否對得上 | **對得上**，證據時間線吻合（§1） |
| 「沒有加 timeout、沒停輪詢、沒過濾、沒改 product」 | **屬實**，雜湊已驗（§5） |
| 新的具體 bug | **1 個，P3，不阻擋**：失敗路徑的 evidence 會被吃掉（§4 N-1） |
| 非阻擋觀察 | O-1 30s 輪詢殘留競態（原本就有，這次縮小）；O-2 status 不正常時 anchor 訊號會跟著失效 |

**結論：delta 範圍內 STATIC PASS。** 這不是兩輪完整 PASS。修後三引擎 smoke、完整 540＋3 fault 本機兩輪、HTTPS 和回歸都還沒驗，本文沒有看到它們的 receipt。

## 1. 根因與修法：對得上

- 產品端 `page-v3-client.js:2-23`：`refreshStatus()` 一開始就把 `className` 重設成 `'status'`，也就是先拿掉 `ok`；要等 `fetch` 回來、`response.json()` 把 body 讀完、判斷是 `normal`，才在同一段同步程式裡 `classList.add('ok')` 並寫入「正常…」文案。其他分支（版本不符、停更、延遲、狀態不明、catch）都不會加 `ok`。所以 **`.ok` 在場，就表示這份文件最近一次的 status 讀回已經完整結束**，沒有還沒收完的 status 請求。`refreshStatus(); setInterval(refreshStatus, 30000);` 這行沒改。
- 為什麼原本會出事：`page.goto`／`page.reload` 預設等的是 `load` 事件，但 inline script 發出去的 `fetch()` 不在 `load` 等待的範圍裡。entry 斷言只做 count、getAttribute 這類很快的讀取，所以 `load` 之後幾十毫秒內就會接著 `page.reload()`。這時入站文件的 status 請求可能還在路上，Firefox 會把它取消，回報 `NS_BINDING_ABORTED`，而 `run.mjs:77` 的 `requestfailed` 會如實記下來。
- 證據時間線（`before.json`，SHA256 `c683b050…2a93`，heat-8／Firefox／414，status 回應控制延遲 500ms）：
  - 17350ms 帶 `#detail-1` 入站，17361ms 發出 request 7（`/industry-map/status.json`）。
  - 17588ms entry 斷言 PASS。
  - 17617ms request 7 以 `NS_BINDING_ABORTED` 失敗，17620ms reload 的 request 9 才發出。
  - 結尾 `failedRequests` 只有這一筆，97 條斷言全部 PASS。也就是說，頁面檢查全過，但網路斷言會紅。
- 修後（`after.json`，SHA256 `d1f87448…a71e`，同樣延遲）：request 7 在 18289ms 完成，18398ms entry PASS（`statusText` 是「正常：早版已核對」），之後才發出 reload 的 request 9；request 10 在 19075ms 完成，19181ms reload PASS。結尾 `failedRequests: []`、`failedChecks: []`，97 條斷言全過。和報告寫的 17617ms／23259ms 相符。
- 診斷腳本 `.tmp/imap-v32-review/resume2-anchor-network-repro.mjs`（SHA256 `8fa348b9…a153`，被 `.gitignore` 排除）import 的是真的 `checkPage`、`setAuditClock`、`loadFixture('heat-8')`、`startServer`。延遲是用 `context.route('**/status.json')` 等 500ms 後 `route.continue()`，沒有 fulfill 假內容，status 本體仍來自 fixture。限制：這個腳本現在只會寫出 `-after.json`，before 想必是用修前的 `v32-checks.mjs` 跑同一支腳本產生的，這點我只能從內容推斷（before 的 evidence 沒有 `statusText` 欄位，和修前 source 一致），沒辦法從檔案本身證明。
- 實際失敗：`imap-v32-resume2-local-full.log`（SHA256 `3c52e9a8…19ee`）裡唯一一行非零 FAIL 是 `2/2 heat-8-firefox-414-normal: 1 FAIL`，緊接著是 `network.failed` 的 `{"path":"/industry-map/status.json","failure":"NS_BINDING_ABORTED"}`。log 最後一行 `CAPTURE_TOOL_FAILED: page.evaluate: Target page, context or browser has been closed`，和受控停止的情況一致；stop receipt 的 `remainingOwned: []` 也相符。

## 2. 真網路失敗：保留

- `run.mjs`（SHA256 `a795133b…fe0a`，和停止前的記錄相同）第 76-77 行的 `response ≥400` 跟 `requestfailed` listener 沒改；第 96 行 `network.failed` 直接用 `badRequests.length===0`，沒有任何過濾。delta 沒有碰 `run.mjs`。
- 真的有失敗時會怎樣：
  - status.json 回 4xx／5xx，或連線錯誤：照樣進 `badRequests`，`network.failed` 判 FAIL。另外 client 會顯示「狀態不明：無法讀回狀態」、不加 `.ok`，所以入站後的 `statusReadback` 等 3s 超時，`direct-anchor-*` 也 FAIL，`checks.mjs:52` 的 `status.normal` 也是 FAIL。修後抓到的 FAIL 只會變多，不會變少。
  - status 請求卡住不回：`statusReadback` 超時，direct-anchor FAIL，reload 那一段也不會執行。這個卡住的請求不一定會出現在 `network.failed`，因為 `network.failed` 在 `context.close()` 之前就算完了；但這種情況仍然是 fail-closed，也就是會判失敗、不會放行，只是 FAIL 記在 direct-anchor 上，不是記在 network 上。
- 修法只是**讓測試自己不要在讀回還沒結束時離開頁面**，沒有把取消當成可以容忍的結果。

## 3. direct-anchor 語意：保留

- entry 仍然是 `goto('about:blank')` 之後完整 `goto(anchorUrl.href)`，reload 仍然是帶 hash 的 `page.reload()`；`waitForURL`、`.expanded` visible、`page.url()===anchorUrl.href`、`detailOpen!==null`、`expandedVisible` 全部沒變。新增的 `/^正常/.test(statusText)` 只會讓條件更嚴，和 `checks.mjs:52` 的 `status.normal` 用同一個 regex；「正常（早版與全市場版數字不一致，待核對）」也會符合，所以不會誤判。
- 時間上：現在要等 status 讀回後才檢查展開，所以「明細展開」的容忍時間理論上從 load 後約 3s 拉長到最多約 6s。不過產品的 `expandAnchor()` 在 inline script 結尾同步執行（`page-v3-client.js:100-111`），`d.open=true` 在 `load` 之前就已經設好。以目前的 source 來說，多等這段時間不會把「延遲展開」的 regression 藏起來。
- 卸載前的那次等待，針對的是 `newDiscoveries` 跑完之後的原頁面。`new-discoveries.mjs` 沒有 `goto`／`reload`／`route`／`#status`（grep 0 筆），`status.normal` 在 `checks.mjs:52` 也已經先驗過，所以原頁面在正常 fixture 下一定拿得到 `.ok`。
- `.ok` 和文案是在同一段同步程式裡一起寫入的，`waitForFunction` 的 raf 輪詢不可能看到「有 `.ok` 但文案還沒寫」的中間狀態。

## 4. 新的具體 bug

### N-1（P3，不阻擋）：失敗路徑的 `anchorState` 會因為等 `#status` 而丟掉原本的 evidence

- 位置：`v32-checks.mjs:46`，新加的 `statusText:await page.locator('#status').innerText()`。
- 原本 `anchorState` 是刻意設計成在任何頁面狀態下都能讀：`d.count()` 不會等，`getAttribute`／`isVisible` 都先用 `count` 擋住，`readyState` 是直接 evaluate。新加的 `locator.innerText()` **沒有用 count 擋**，它會自動等元素出現，最多等到 page 預設的 3000ms（`run.mjs:70`），等不到就丟錯。
- 會出事的情況：entry 的 `goto('about:blank')` 成功，但 `goto(anchorUrl.href)` 失敗或超時（15s navigation timeout、連線錯誤、伺服器回一個沒有 `#status` 的錯誤頁，或 401 頁）。這時頁面上沒有 `#status`，於是進到 `v32-checks.mjs:59` 的 catch，呼叫 `anchorState(stage,error)`，在 innerText 那裡等 3s 後**在 catch 裡面丟錯**。錯誤一路丟到 `attempt` 的外層 catch（`:4`），evidence 被換成通用的 `{error:'interaction failed or timed out'}`。原本的錯誤訊息、`actualPath`、`readyState`、`detailCount` 全部不見。接著 reload 那一段在 about:blank 上做卸載前等待，又會超時，再走一次同樣的路，又丟一次 evidence。
- 影響：結果仍然是 FAIL，不會產生假 PASS。但完整 matrix 一旦在這裡真的失敗，最需要的診斷資料剛好就沒了，每段還要多等 3s。
- 建議修法（一行）：把它併進原本那個 evaluate，例如 `readyState` 跟 `statusText` 用同一個 `page.evaluate(()=>({readyState:document.readyState,statusText:document.getElementById('status')?.innerText??null}))` 讀，或者照 `detailCount` 的方式先 `count()` 再讀。修完以後 `/^正常/` 對 `null` 會是 false，FAIL 的行為不變。
- 判斷：不影響 delta 的 STATIC PASS。完整 matrix 很貴，建議在跑之前修掉；修了就要再過一次 delta static 和 smoke。要不要修由主責決定。

## 5. 宣稱逐條核對

- 「沒有過濾 `network.failed`」：屬實，`run.mjs` 沒改，雜湊和停止前記錄相同（§2）。
- 「沒有增加 timeout」：`statusReadback` 用 `{timeout:3000}`，等於 `page.setDefaultTimeout(3000)`，單一操作的上限沒變。成功路徑每個 stage 多兩次等待；失敗路徑最壞每個 stage 多約 6s（加上 N-1 就是約 9s）。和 `caseTimeoutMs:120000`（`workers.mjs`，SHA256 `171b5533…a388`）相比還有很大餘裕，診斷那個 case 全程約 23s。
- 「沒有停輪詢」：`refreshStatus` 和 `setInterval(…,30000)` 沒改；產品 client 的 SHA256 `573a6470…df4f5`，和停止前的記錄相同。
- 「沒有注入狀態、沒有改 product renderer」：`stopped-full.json` 列的 27 個 source 我逐一重算，和目前工作樹比，只有 `v32-checks.mjs` 不一樣（停止前 `9965a89e…9e87`，等於 `git show ff1870f^` 的版本；修後 `2b8ada22…11f1`，等於 `source.json` 的 `v32ChecksSha256`）。renderer、engine、research 的雜湊都沒變。`git diff --stat ff1870f^ ff1870f -- scripts lecture` 只有 `v32-checks.mjs`。
- archive：`/home/chenkuichen/.local/share/jcv-imap-v32-resume2-evidence/first-full-attempt-stopped.tar.gz`，大小 109894111 bytes，SHA256 重算是 `fa8243fe…c6c3`，和報告、`stopped-full.json` 一致。1043 檔的逐檔 inventory（`a35ba68a…46d0`）我沒有解開核對。
- 第一輪 543 cases（540 matrix＋3 probes）、58797 checks、0 FAIL、fingerprint `4201551c…5457`：和 `stopped-full.json` 一致。第一輪原始 results 在 archive 裡，我沒有解開重算。

## 6. 非阻擋觀察

- **O-1 30s 輪詢殘留競態（原本就有，這次縮小了）**：`setAuditClock` 是 `page.clock.setFixedTime`（`checks.mjs:8`）。依 Playwright 文件，這只會固定 `Date`，timer 照常跑（本輪沒有實跑確認），所以 30s 的 `setInterval` 會真的觸發。如果 entry 卸載前那個原頁面已經開了 30s 以上，而輪詢剛好落在「`statusReadback` 看到 `.ok`」到「`goto('about:blank')` 開始導航」之間，新的 status 請求仍然會被取消。這段空隙大概只有幾毫秒，機率很低；reload 那一段因為頁面才剛載入約 1s，碰不到 30s 輪詢。這不是 delta 引入的問題，發生時也會照實出現在 `network.failed`，不會被藏起來。完整 run 如果又出現 entry 期間 status.json 的 `NS_BINDING_ABORTED`／`net::ERR_ABORTED`，先查那個頁面當時開了多久，再判斷是不是這個情況，**不能因此加過濾**。
- **O-2 status 不正常時，anchor 的訊號會一起失效**：只要頁面的 status 合理地不是 normal（例如 HTTPS 實站 `status.json` 已經 stale），卸載前的等待就會超時，entry／reload 根本不會導航，兩條 direct-anchor 會和 `status.normal` 一起 FAIL，但 anchor 本身其實沒被測到。matrix 的 fixture 都被強制成 normal（`fixtures.mjs:78`，SHA256 `10ac5e5e…a1c5`），所以本機不受影響。這不會產生新的失敗類別，因為 `status.normal` 本來就會紅；只是看 HTTPS 結果時要知道，這兩條 FAIL 是連帶跟著紅，不是 anchor 壞了。evidence 裡有 `statusText` 和超時訊息，可以分辨（前提是 N-1 那種沒有 `#status` 的情況沒有發生）。

## 7. 待驗（本文不代替）

修後三引擎 smoke、完整本機 540＋3 fault 兩輪、HTTPS、回歸。直到這些 receipt 出來以前，N-57 的整體狀態仍然是「第一輪 PASS、第二輪受控停止、修法 STATIC PASS」，不是兩輪 PASS。

## 8. 所讀原件與 SHA256

| 路徑 | SHA256 |
|---|---|
| `scripts/imap/e2e/v32-checks.mjs`（修後，HEAD） | `2b8ada221061d9467f39296e2167294d4f2d1c38bf4386bfd60b59347b0411f1` |
| `scripts/imap/e2e/v32-checks.mjs`（修前，`ff1870f^`） | `9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87` |
| `scripts/imap/e2e/run.mjs` | `a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a` |
| `scripts/imap/e2e/checks.mjs` | `a26c3cb7be6e944463e58ff527e5fbbea9896511c4a477a1fa583c406cf06bb1` |
| `scripts/imap/e2e/new-discoveries.mjs` | `5a04ff27161f6ae22e85a4ee783657e4577f69eb5f887662c79f0afe09c888d3` |
| `scripts/imap/e2e/probes.mjs` | `d2cd65195fd198cf59e7af510f25868c2b08144e8417271eff8ade12d4fb0839` |
| `scripts/imap/e2e/fixtures.mjs` | `10ac5e5ecf0ac0c1e63faf05629f506b0e60a7b505363818f40985b60fa7a1c5` |
| `scripts/imap/e2e/workers.mjs` | `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388` |
| `lecture/新手投資講座/industry-map/render/page-v3-client.js` | `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5` |
| `lecture/新手投資講座/industry-map/render/page-v3.mjs` | `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-anchor-network.md` | 由 `ff1870f` 新增，內容已逐句核對（§1、§5） |
| `…/evidence/2026-10-10-v32/resume2-anchor-network/before.json` | `c683b050a649a4109872cd063369007dfc621c025463f95fe1291d8785db2a93` |
| `…/resume2-anchor-network/after.json` | `d1f874482e68ed29a243c02afb2d7d6f2008be0b9a54a6fa9380811ac839a71e` |
| `…/resume2-anchor-network/source.json` | `45179e5becc1fd6d1e2536069c0d7664f09363795542dd02d5dcf5a2993db53a` |
| `…/resume2-anchor-network/stopped-full.json` | `15df43eb1b52afd493f059a359f3dce358d2eb9c4f802509d47726b9b94b36d7` |
| `…/imap-v32-resume2-local-full/imap-v32-resume2-local-full.log` | `3c52e9a859fb083f479956eef19052c7c4c26bae9586b2160dc4f6fdb1af19ee` |
| `…/imap-v32-resume2-local-full/imap-v32-resume2-local-full-stop.json` | `41c589ea520f8d57c00db9d3b1d584b0d0f90125ee6bac00ef353f161b5ca807` |
| `.tmp/imap-v32-review/resume2-anchor-network-repro.mjs`（gitignored） | `8fa348b98420e1b031d0030c2328d22be9b922361fabcb32f55b04907a93a153` |
| archive `first-full-attempt-stopped.tar.gz`（只做雜湊，沒有解開） | `fa8243fecefa3f2bf02bbf4f49ca121d42e84c6beb9b875c12835b3f8c42c6c3` |

`stopped-full.json` 其餘 18 個 source（near-point、replay-mutation、geometry、server、security、metadata、capture、page-v3-charts、page-v3-chart-data、兩份 css、charts、market-summary、assemble、score-engine-v2、judgment、rubric、fixture rubric）已用腳本和目前工作樹逐一比對，全部相同，內容不在本次 delta 範圍內，沒有重審。
