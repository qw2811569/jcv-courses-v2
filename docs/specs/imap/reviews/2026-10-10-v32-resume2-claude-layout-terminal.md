# IMAP v3.2 resume2：Claude 跨模型靜態終局複審（layout input 與 capture frame 分離、near-point fresh readout、natural reveal wait）

- 日期：2026-10-10(Sat)，審閱快照時間 15:12 CST。複審者：Claude Opus 5.5（跨模型，唯讀）。
- 主機：jcv-code-dev（physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`）。`shared-context.py check` 結果 PASS，revision 6。
- 範圍：只讀 source、log、已落地的證據和 installed Playwright 1.59.1。沒有跑 browser、matrix 或測試，沒有安裝、部署或派工；除本檔外沒有改任何檔案。
- 前文：`2026-10-10-v32-resume2-claude-native-frame-terminal.md`（N1、NP-1～NP-4、N2）和 `2026-10-10-v32-resume2-pi-native-frame-terminal.md`（R1、R2）。為了保持獨立，同輪 Pi 的 `…-pi-layout-terminal.md` 本文沒有參考。
- 審閱期間 source 一直在變（948e92d 之後 checks.mjs 又改了兩次）。本文以 **HEAD `9f93ec90d09cb9a347a929cde10cab65b7f41550`、工作樹乾淨**為準。

## 0. 判定

| 項目 | 判定 |
|---|---|
| 非像素互動 setup 改用 originals timer task（`settle` 預設）＋`clock.native-layout-source` | **STATIC PASS**：沒有放寬任何互動語意斷言 |
| `centerClick` 3s：DOM scroll → layout tasks → 兩次相隔 16ms 的實際 rect 一致 → enabled／viewport／hit → 真輸入 | **STATIC PASS** |
| `query.more`、`parallel.replay-selection` 改用 `centerClick` | **STATIC PASS**：原本的效果斷言都還在 |
| replay 新增 MutationObserver `redrawn` | **STATIC PASS**：比原本更嚴 |
| capture 用 originals RAF，同步＋截圖合計 20s（前文 N1） | **CLOSED** |
| 9f93ec9 natural reveal wait（geometry 和鍵盤盤點前） | **STATIC PASS**：補上 948e92d 實跑暴露的 lazy draw 缺口 |
| near-point：MutationObserver、packet 推導完整估值、輸入後 guard、3s 內讀 readout、有界清理（前文 NP-1／NP-2／NP-3、Pi R1／R2） | **CLOSED（靜態）** |
| **P-1（新，中）** `probes.mjs:59` `charts.isolated-failure` 仍靠 `settle` 等 lazy draw | **OPEN** |
| NP-4 near-point 新路徑的 native 覆蓋 | **OPEN（覆蓋）**：null-value 正在跑，results 還沒落地 |
| L-1～L-3（低） | 建議修，不阻擋 |

**整體不是 PASS。** 有一個具體 OPEN（P-1），完整矩陣（含只在 `full` fixture 才跑的 probe suite）還沒跑，WPE 停頓的底層原因也還沒證明。

## 1. 互動 setup 改成 layout task：沒有放寬語意

- **originals 契約**：已讀 installed `playwright-core@1.59.1` 的 `lib/generated/clockSource.js`。`platformOriginals()` 在替換之前保存 `setTimeout` 和 `requestAnimationFrame`，並且 `bind(globalObject)`，所以 `__pwClock.builtins.setTimeout` 就是原始 timer。`checks.mjs:9-19` 的 `settle` 對已註冊的頁面要求 RAF 和 setTimeout 兩個 originals 都存在，否則丟 `NATIVE_FRAME_CLOCK_UNAVAILABLE`。這比前一版多驗 setTimeout，所以更嚴，不會退回 fake timer。
- **為什麼互動不需要真幀**：`getBoundingClientRect` 和 `elementFromPoint` 會同步強制 style 和 layout，算出的就是 layout 結果，和 paint 無關。瀏覽器分派輸入時用的也是 layout hit test。所以「兩次 task 的 rect 一致＋中心 hit＋enabled＋viewport」證明的是可點性。點擊有沒有生效，仍然靠每項原有的效果斷言（100→200 列、readout、展開、選取、redrawn／animation）。改版前的 `centerClick` 只有一次 rect 加 raw input，也沒有整段期限，所以主責說「原工單沒要求七個真幀」與 git 歷史相符（`254abb3` 的 `settle` 用的是 main-world fake RAF）。
- **已知界線（不是新 bug）**：layout task 不代表 frame。渲染停頓時，CSS 動畫時間也會凍住，rect 可能「看起來穩定」。但這裡的點擊目標都是 HTML button、summary、a，不是動畫元素。就算點歪，也會在效果斷言上 FAIL，不會變成假 PASS。
- **`query.more`**：從 `locator.click()` 改成 `centerClick`，`before===100&&after===200` 沒變。mobile 會改用 `touchscreen.tap`，比原本 Playwright 永遠用 mouse 更接近真實觸控。tap 合成 click 後馬上讀列數，這在部分 native 證據裡已通過：reveal repro 的 `*-390-reduce` 0 FAIL；更早的 fixed repro 的 `signed-top-webkit-390-reduce` 也是 0 FAIL。
- **`parallel.replay-selection`**：`[data-chart="E1-chart"]` 就是 renderer `page-v3-charts.js:172` 的重播 button，和原本 `locator.click` 點的是同一個元素。之後的 settle 和 highlighted 斷言不變。步驟文字寫「點平行圖空白區」，和實際點的元素不一致，這是改版前就有的，不是這次造成。
- **`parallel.click`（curveClick）**：只是 settle 從 RAF 改成 task，其他不變。前文 F3 的結論維持。

## 2. replay `redrawn`（`checks.mjs:91-96`）

- 點擊前在 `#id-chart` 掛 MutationObserver（childList、subtree，attributes 只看 style 和 class），點擊後計算 `records＋takeRecords()`，然後 disconnect。
- SVG 圖：`go()` 會先 `replaceChildren()` 再重畫（`page-v3-charts.js:170`），一定產生 childList record，所以 `redrawn` 能證明 click 真的觸發了 `go()`。這也補上前文提過的老缺口：reduce 模式下 `after===before` 本來就成立、又不要求 `active`，原本證明不了點擊生效。
- F3：`go()` 執行 `classList.add('revealed')`。依 DOM 規格，DOMTokenList 的 update steps 即使值沒變也會「set an attribute value」，所以會產生 attributes record，再加上 inline `style.animation` 重設。因此 F3 的 `redrawn` 證明的是「go() 有執行」；動畫有沒有真的重播，非 heat-0 時仍由 `active` 把關。這個設計和主責 stop 收據寫的「F3 resets inline animation」一致。
- renderer 圖表沒有 hover 或 interval 寫入（`keep(` 沒有呼叫點，也沒有 mouseenter／mouseover handler），所以不會被其他寫入誤判成 redrawn。
- 非阻擋小點：如果 `centerClick` 丟錯，observer 要等同一張圖下一次 replay 才 disconnect。影響只是一點記憶體，不影響判定。

## 3. capture（前文 N1）：CLOSED

- `capture.mjs:5-17`：整段包在 `boundedTask(…,20000)` 裡。`settle(page,{timeoutMs:remaining(),paint:true})` 用 originals RAF 等 7 次 callback，screenshot 的 timeout 也用剩餘預算。真幀要求只用在像素截圖，總預算回到文件寫的 20s。停頓超過 20s 時，CaptureError 讓整次 run exit 2，和改版前 screenshot 20s 的行為一致。
- `capture.test.mjs` 的 stub 已經從 `scrollIntoViewIfNeeded` 改成 `evaluate`。舊 log 3 FAIL 就是這個 stub 沒跟上（見 §7）。

## 4. natural reveal wait（9f93ec9，`checks.mjs:36,100`）：STATIC PASS

- 背景：renderer 的 lazy draw 靠 `IntersectionObserver(threshold .3)`（`page-v3-charts.js:173`）。IO 只在瀏覽器做 rendering update 時才計算，單純的 timer task 不保證會碰到 rendering update。948e92d 只改成 timer settle、沒有 reveal wait，結果 fixed repro 有 3/8 個 case 出現 `E1.content` FAIL，`parallel:0`（收據 `CONTROLLED_STOP_NOT_ACCEPTANCE`）。這和靜態推論一致：圖還沒畫，geometry 就先量了。
- 修法：先把 `#id-chart`（A3 用 `#A3`）用 DOM 捲到中央，再 `waitForFunction` 等待「出現 `.chart-error`」或「A3 已有 svg／F3 有 `revealed`／其他圖 `childElementCount>0`」，`polling:25`、`timeout:3000`，最後才 settle。
  - 有效性：伺服器輸出的 `<svg id="X-chart" …></svg>` 是空的（`page-v3.mjs:71`），所以條件在 IO 觸發前一定不成立，不會一開始就空轉通過。F3 的 `revealed` 由 `go()` 加上；heat-0 時也會先加再 return。B1 沒有估值時會畫一個 text，`childElementCount>0` 仍成立；geometry 端 `content` 另有要求。
  - 用數字 polling 而不是 `'raf'`，所以等待本身不依賴 RAF；只有 IO 本身需要 rendering update。這是產品 lazy draw 的真實前提，不是另外加的「真幀」門檻。停頓超過 3s 時會落到 `case.completed` FAIL，而且 run.mjs:95 現在會保留遮蔽過的 error message（前文 N2 已修）。
  - 附帶效果：每張圖都在自己的 `settle` 之前畫完，所以 `settle` 的 `finish()` 一定會蓋到該圖的 `.fade`／`.pop` 動畫（`.fade{animation:fade .9s ease both}`，from 是 opacity 0）。這關掉了一個窄窗：圖在最後一次 finish 之後才畫，`geometry.visible()` 會因 opacity 0 把文字排除，導致 font-min、text-overlap、card-bounds 對那些文字空轉 PASS。

## 5. near-point（`near-point.mjs`、`new-discoveries.mjs:15-20`）

- **NP-1／Pi R1 前半：CLOSED**。listener 是 document capture 階段，最先執行：先 `takeRecords()` 丟掉舊紀錄並把 `written` 歸零，再記錄 `isTrusted` 和 target 是否在 B1 點上。之後產品 handler（`pick` 的 `show`、svg `onclick`）寫 readout，trusted 事件每個 listener 結束後都有 microtask checkpoint，MO callback 在 `trusted` 已成立時把 `written` 設為 true。所以 readout 正確但已過期、這次 handler 沒寫，會判 FAIL。`textContent` 即使寫入相同值也會換掉 Text 節點並產生 childList record，所以合法的同值更新會 PASS。三條負向／正向 WebKit 測試都在 `interaction.test.mjs:51-63`。
- **NP-2／Pi R1 後半：CLOSED**。總分和估值由 `fixture.packet` 推導（remote 時才 fetch 同源 `packet.json`），依 `representative.name` 對應，並要求同群成員總分和估值一致，然後組成和 `readGroup` 相同格式的 `名1、名2（總分 X 分，估值空間 Y%）`，每群都要出現在 readout 中。群組成員來自 DOM `data-point-names`。如果產品漏掉成員，`、` 連接後的字串就對不上，一樣會 FAIL。另有「名稱對、估值錯」的負向測試。
- **NP-3／Pi R2：CLOSED**。輸入之後先 `check()` 才讀結果，readout 也在同一個 3s 期限內讀取。`finally` 用 500ms 有界清理 listener、observer 和全域 state，`installed` 在安裝 evaluate 之前就設好。`near-point.test.mjs` 測了兩件事：期限到了以後，晚回來的輸入不會再送 readout evaluate；touch 偵測失敗時仍會清理。
- 已公開的界線（不列 bug）：逾時時，如果安裝 evaluate 還在途，清理可能比安裝先執行，留下一個 `once` listener 和 observer。它們只寫入已脫鉤的舊 state，不影響之後的判定。這屬於「不保證取消已在途命令」。
- **NP-4：OPEN（覆蓋）**。只有 null-value fixture 會出現 `pairs>0`。reveal repro 在 15:11:59 的快照中，run-1 null-value 已有 4 個 case 0 FAIL，但 log 只印 FAIL，results 還沒落地，看不到 pairs 數。要等 results 確認 `pairs>0` 而且是 PASS，才算新路徑真的被執行過。

## 6. 具體 OPEN 與低優先

### P-1（新，中）：`probes.mjs:59` 的 lazy draw 前提被 `settle` 預設改動帶走

- 位置：`probes.mjs:57-60`（`charts.isolated-failure`）。故障注入頁重新 `goto` 之後，對 C1、D1、E1、F3、G2 依序執行 `scrollIntoViewIfNeeded()`、`settle(page)`，然後立刻要求 `svg path,line,circle` 的數量大於 0。
- 為什麼會壞：這一步的計數要等「該圖捲入後 IO 觸發並畫完」。`7006a23` 的 `settle` 用 native RAF，等於保證 rendering update。現在 `settle` 預設只跑 timer task。`scrollIntoViewIfNeeded` 的 RAF stable 檢查發生在捲動**之前**（已讀 `lib/server/dom.js:185-195`），所以捲動之後不保證有任何 rendering update。和 948e92d fixed repro 的 `E1.content` 是同一類（3/8 case 發生）。這裡的 F3 是伺服器預先輸出的，所以永遠通過；C1、D1、E1、G2 會隨機出現 `other=false`。
- 為什麼現有 repro 沒抓到：probe suite 只在選了 `full` fixture 時執行（`run.mjs:117`），而 resume2 的 repro 都只跑 signed-top、all-negative、null-value。
- 影響：結果是 FAIL，不是假 PASS。但完整矩陣會因為不是產品問題的原因 FAIL，擋住驗收，而且失敗看起來像「B1 故障拖垮其他圖」，診斷方向會錯。
- 最小修法：把 §4 的 reveal 條件抽成 checks.mjs 的共用 helper（例如 `waitForChartReveal(page,id)`），在 `probes.mjs:59` 每張圖捲動後先等 reveal 再 settle 和計數。順手把 `:57`、`:59` 的 `scrollIntoViewIfNeeded` 改成 DOM `scrollIntoView({block:'center'})`，和 README 第 58 行「刪除非互動 SVG 捲動的 locator RAF 前提」一致。不要改成 `settle(page,{paint:true})`，因為那等於把 RAF 停頓重新帶回 probe。

### L-1（低）：near-point `finally` 的清理錯誤會蓋掉主要結果

- `near-point.mjs:19-22`：依 JS 語意，`finally` 裡 await 的 promise 若 reject，會取代原本的 return 或 throw。所以只要清理逾時（500ms），成功的點擊會變成 `TOOL_DEADLINE_EXCEEDED: near-point listener cleanup` FAIL；原本是 3s 期限錯誤的，stage 也會被清理錯誤蓋掉。結果仍是 FAIL（fail-closed），但會誤判、也會丟診斷。建議在 finally 裡 catch 清理錯誤，成功時改成 `pass:false` 並帶 `cleanupError` evidence，失敗時把清理錯誤附加到原錯誤訊息後面。

### L-2（低，文件）：README 前後說法不一致

- 第 52、54 行仍寫 `settle` 用 originals RAF 等 7 次、`centerClick`「真幀同步／兩幀 rect」。第 58 行才寫「取代前述互動真幀說明」。9f93ec9 的 natural reveal wait 在 README 裡完全沒提。第 58 行「刪除非互動 SVG 捲動的 locator RAF 前提」也沒涵蓋 `probes.mjs`。建議直接改寫第 52、54 行，不要用追加段落覆蓋，並補一句 reveal wait 的前提和 3s 界線。

### L-3（低，測試）：預設 timer 路徑沒有正向單元測試

- `interaction.test.mjs` 對 RAF（`paint:true`）有「fake RAF 被破壞仍能用 originals」的正向測試；預設路徑只有缺 originals 時 fail-closed 的負向測試，沒有斷言回傳 `PLAYWRIGHT_CLOCK_ORIGINAL_TASKS/7`。實際影響很小：在 `setFixedTime` 下 fake timer 也是照真實時間跑，而且矩陣的 `clock.native-layout-source` 會在 runtime 檢查。可以選擇補。

## 7. 實跑證據（只讀；不是驗收）

- `.tmp/imap-v32-resume2-layout-native-tools.log`（`cfc571a1…5128`）：38 項中 35 pass、3 fail，3 個都是 `capture.test.mjs` 的舊 stub（`locator.evaluate is not a function`）。之後的 `.tmp/imap-v32-resume2-layout-native-tools-final.log`（`522ed7c8…a0c`）是 **38/38 pass**，包含 near-point 的 5 項。兩份 log 都早於 checks.mjs 的最後兩次修改（replay MO 15:01、reveal wait 9f93ec9）。依 diff，`settle`、`centerClick`、near-point、capture 在 log 之後都沒改；replay MO 和 reveal wait 只在 checkPage 裡，tool tests 本來就測不到，要靠 browser 矩陣。
- 948e92d fixed repro（`…/imap-v32-resume2-layout-native-repro-fixed/`，stop `1365113…a8f2`、log `573ac24e…b906`）：3/8 case 出現 `E1.content`＋`data.direction-counts parallel:0`，然後受控停止。這支持 §4 的結論。
- 9f93ec9 reveal repro（`.tmp/imap-v32-resume2-layout-reveal-repro`，3 個 fixture × 5 種寬度＋reduce，`--repeat 2`）：15:11:59 快照為 run-1 已完成 16 case、0 FAIL。**仍在跑，沒有 receipt，也沒有 run-2，不算重複性證據，也不算 PASS。**
- 診斷證據：Date-only（`receipt.json` `995c13ca…c7f`，兩輪 1／0，`repeatability FAIL`）和 raster cap（stop `c4096f68…086c`），兩者都是 `NOT_ACCEPTANCE`。它們只說明換掉 Date 或限制 raster 執行緒後停頓仍然出現，**沒有證明根因已修**。本文也不把 timer settle 或 reveal wait 當成根因修復。

## 8. SHA256（HEAD 9f93ec9，工作樹乾淨）

- `scripts/imap/e2e/checks.mjs` `c115d09fd26964ca263b134d23a2f07bddfe814eb627ab773920f6a52896a2fb`
- `scripts/imap/e2e/capture.mjs` `a91cab76230e81c03f42d9a6a91020f7f01ae4967feac0c20feef658f372de63`
- `scripts/imap/e2e/capture.test.mjs` `582abd6ccdb484fedcabe92e53c9592bb9e50a14d53e58b7b8a0ea3ebf8181b5`
- `scripts/imap/e2e/new-discoveries.mjs` `5a04ff27161f6ae22e85a4ee783657e4577f69eb5f887662c79f0afe09c888d3`
- `scripts/imap/e2e/near-point.mjs` `3e7614b924f3ba92e985c8e8948263b5145b8ae189984458de182138c59b4dc8`
- `scripts/imap/e2e/near-point.test.mjs` `f9139480c1e54dc87d42d38e71c8d6d46b07d03c5dfc83b529b95cf1f73e9577`
- `scripts/imap/e2e/interaction.test.mjs` `26dd7bbc0e23ef29bcf421dd8618ac95821c7094e8a204f5c21572de19f4b18a`
- `scripts/imap/e2e/run.mjs` `50af36d07079fa7f5c5711fd206217775f54e302666268b92d79250e91719ff2`
- `scripts/imap/e2e/probes.mjs` `9765ca7c700dbdf3a144edb5ef938529100d4a030015d2378b2e525bb936241b`（P-1，未改）
- `scripts/imap/e2e/v32-checks.mjs` `9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87`
- `scripts/imap/e2e/workers.mjs` `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388`
- `scripts/imap/e2e/geometry.mjs` `2bd8e656e6f0e4a5574b68c1f8ce860c524a75cfb6a697d8c7cb91bc125f9574`
- `scripts/imap/e2e/README.md` `8f18fbe91c2e5992ebf0701291f10d10bcb34fc2d42f5a737f6a9cc9f24555ff`
- `git diff --quiet db2c169 HEAD -- lecture/` 成立，renderer、engine、research 都沒改；renderer 雜湊與前文 §6 相同。
- 環境備註：審閱時 `/` 剩 22G（低於 25G）。`interaction.test.mjs` 的 before gate 是 20GiB，再跑重工作前要先回收。

## 9. 結論

主責把「互動 setup＝layout task＋實際 hit＋真輸入」和「capture＝originals RAF 真幀＋20s」分開，靜態審查沒有發現任何互動語意斷言被放寬。replay 多了 `redrawn`，near-point 改成 fresh-write＋packet 完整估值，兩者都比原本嚴格。capture N1、near-point NP-1／NP-2／NP-3（含 Pi R1／R2）都已關閉。

仍未結的有：**P-1**（probe 的 lazy draw 前提，修法一處）、NP-4（null-value results 待確認）、L-1～L-3（低優先），以及兩輪完整矩陣、HTTPS、回歸、WPE 停頓根因。staging 和正式環境都沒有操作。**不給 terminal PASS。**
