# IMAP v3.2 resume2 — Claude 跨模型靜態終局複審：native frame 同步與 F1／F2／F3／near-point 補修

- 日期：2026-10-10(Sat)；複審者：Claude Opus 5.5（跨模型，唯讀）
- 主機：jcv-code-dev（physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；shared-context check PASS revision 6）
- 範圍：只讀 source、log、已產物和 installed Playwright 1.59.1。沒有跑 browser／matrix／測試，沒有安裝、部署、派工；除本檔外沒有改任何檔案。
- 前文：`2026-10-10-v32-resume2-claude-actionability.md`（F1～F4 建議）；本文另參照 `2026-10-10-v32-resume2-pi-native-frame-terminal.md` 的 R1／R2，給出獨立判斷。

## 0. 判定

| 項目 | 判定 |
|---|---|
| F1 replay 拿掉非互動 SVG 的 actionability 前提 | **STATIC PASS**：沒有放寬 |
| F2 `centerClick` 整段 3s、真幀、兩幀 rect 穩定、hit、真輸入 | **STATIC PASS**：沒有放寬 |
| F3 E1 曲線點 hit 同 g、viewport、3s | **STATIC PASS**：沒有放寬 |
| clock 同步（`setAuditClock`／`settle` 用 originals RAF） | **STATIC PASS**（主要路徑） |
| **N1（新）** `capture` 經 `settle` 多出 3s 真幀前置門檻 | **OPEN**：README 寫「capture20s 不變」不成立；真幀停頓會變成 CaptureError，整次 matrix exit 2 |
| near-point 拿掉 force、改用實際 plot hit＋trusted click | **STATIC OPEN**：拿掉 force 方向正確；但「防 stale readout」只證到輸入有送達，沒證本次點擊寫了 readout（NP-1）；新路徑在 runtime 也還沒被執行過（NP-4） |

**整體不是 PASS。** 最新單頁 WebKit repro 的 receipt 是 `run-1 fail=1`、`run-2 fail=5`、`repeatability FAIL`；兩個新 fixture 的完整矩陣、HTTPS 和回歸都還沒驗收。WPE 為什麼會停頓超過 3 秒，仍未查明，本文不把它當成已證實的 bug。

## 1. clock 同步

- 已查 installed 契約：`lib/server/clock.js:95-107` 的 `_installIfNeeded` 用 **context 層** `addInitScript`，加上 main world `safeNonStallingEvaluateInAllFrames` 注入 `globalThis.__pwClock=inject(globalThis)`。`lib/generated/clockSource.js` 的 `inject()` 先執行 `builtins=platformOriginals(globalObject).bound`，才 `install()`，所以 `builtins.requestAnimationFrame` 是替換前留下、綁在 window 上的原始 RAF。`lib/client/page.js:73` 的 `page.clock` 就是 context clock；每個 case 只開一頁，所以用 WeakSet 以 page 為 key 註冊沒有歧義。
- `checks.mjs:9-19` 的 `settle`：註冊過的頁面若讀不到 originals 就丟 `NATIVE_FRAME_CLOCK_UNAVAILABLE`；有 `__pwClock` 但缺 originals 也一樣丟錯。不會退回 fake RAF。`fonts.ready`＋7 次 originals RAF 全部在 3000ms 以內。`Date` 仍由 `setFixedTime` 固定。
- `checks.mjs:35` 新增 `clock.native-frame-source`，要求 `PLAYWRIGHT_CLOCK_ORIGINALS` 且 callbacks 正好 7 次。repro 兩輪 24 case 全部 `PASS: PLAYWRIGHT_CLOCK_ORIGINALS/7`。README 也寫明這只證明 callback 已同步執行，不代表每次都 paint 了。
- 小差異（不需修）：`centerClick` 的 hit-test 段用 `__pwClock?.builtins.requestAnimationFrame??requestAnimationFrame`，沒有 `settle` 那道 fail-closed 檢查。但同一個 3s 區段裡 `settle` 先跑，條件不成立時會先丟錯，所以實際上檢查一樣有效。
- D1 已核對（`native-raf-debug/events.json`）：第 2、3 趟失敗時，3s 內原生 RAF 只有 1 次（約 1751ms／1958ms），timer 有 57 次，rect 只有一種值，表示元素沒動；第 1 趟第一筆 RAF 落在 1086／2895／2897ms，三次 RAF，所以剛好通過。數字和主責口徑一致。這是觀測者效應下的診斷，不是驗收。

## 2. F1／F2／F3

- **F1**（`checks.mjs:91-96`）：已刪掉 SVG 的 `scrollIntoViewIfNeeded`＋`settle`。`before` 計數、對原生 `[data-chart=…]` 的 `centerClick`、`after===before`、`animationRestart`／`reduced`／`heat-0` 的例外都沒變。既有限制（不是這次造成的）：reduce 模式下 `after===before` 本來就成立，`active` 也不要求，所以這條斷言證明不了點擊確實生效；改版前也是這樣。
- **F2**（`checks.mjs:20-33`）：整段在 `boundedTask(…,3000)` 裡依序做 scroll → settle（真幀）→ 兩次 originals RAF 量 rect 並要求完全相等 → 中心 `elementFromPoint` 落在本身或子孫 → `!:disabled` → inView → touch／mouse 真輸入。每個非輸入的 await 之後都有 `check()`。逾時時，catch 會先設 `cancelled`，接著丟出 `centerClick <stage> (<ms>)`。順序沒問題：timer 觸發後，reject 一路傳到 catch 都是 microtask，會在下一個 I/O 回呼之前跑完，所以晚回來的步驟一定先看到 `cancelled`，不會再送出下一個輸入。repro 也看到 `centerClick native-frames (3003ms)`，stage 和 elapsed 確實有記錄。已送出的協定命令無法取消，主責也已經明說不宣稱能取消。
- **F3**（`checks.mjs:77-79`）：DOM 用 `scrollIntoView(center)`，接著 settle，取 hero path 43% 位置的點經 `getScreenCTM` 換算，要求 `elementFromPoint` 命中該 path 或它所屬的 `g[data-direction]`，並且在 viewport 內，然後 `mouse.click`，整段 3s。已對照 renderer：`page-v3-charts.js:304-319` 每個方向一個 `g[data-direction]`，裡面有可見 path、點、label，加上 12px 透明 `direction-hit` path；`:378` 的 click 委派是 `e.target.closest('g[data-direction]')`。所以「命中同一個 g」和產品實際的選取邏輯一致。hero 最後才畫，取 `.last()` 就是最上層。非阻擋備註：mobile 仍用 mouse（改版前就是）；沒有兩幀 rect 穩定檢查（主責沒有宣稱有）；錯誤訊息不帶 stage／elapsed。
- **F4**：原生 `locator.click` 沒改，和前文建議一致。repro 裡 `parallel.replay-selection` 的失敗點移到了 click 之後的 `settle`（`TOOL_DEADLINE_EXCEEDED: native frame synchronization`），這符合設計：停頓會被擋下，不會被吞掉。

## 3. N1（新）：capture 實際受 3s 真幀門檻限制，README 寫的「capture20s 不變」不成立

- 失敗鏈：`capture.mjs:9` 在 try 裡呼叫 `settle(page)`，失敗時 `:15` 包成 `CaptureError`。`run.mjs:98-105` 的 FAIL 圖、review 圖、整頁 capture 都在 `:79-95` 的 try 外面，所以 CaptureError 會一路拋出 case 的 `boundedTask` → `workerGroup` 的 `control.fail` → `:148` exit 2。README 第 48 行寫明：「不落未完成輪次的 results／receipt」。
- 改版前，`settle` 走 fake RAF。D1 顯示停頓時 timer 照跑（57 次），所以舊 `settle` 很快就回來，接著由 screenshot 的 20s timeout 去等畫面。改版後，`settle` 要在 3s 內拿到 7 個真幀，否則就丟錯。
- 影響：WebKit 停頓超過約 3s 時，如果剛好碰到 capture，就不會記成該 case 的 FAIL，而是被當成工具故障，**整次 matrix 中止、該輪 results／receipt 不落地**。這仍然是擋下（不會變成假 PASS），但會把正在調查的停頓現象誤分類，也會丟掉診斷證據，而且和 README 新段落「capture20s 不變」以及 Pi 報告的同一說法相反。這次 24 case 的 repro 沒有觸發；但每個 case 至少有一次 capture，失敗後馬上補拍圖表時又最容易碰上停頓，完整矩陣觸發的機率不低。
- 最小修法（擇一，由主責決定）：
  1. 推薦：`settle(page,{timeoutMs=3000}={})`；`capture` 傳 `20000`。真幀要求不變，只是讓 capture 回到文件寫的 20s 預算。capture 本來就不是 PASS 判準，所以這樣不會放寬任何斷言。
  2. 保持 3s，但要把 README 改成「capture 先過 3s 真幀同步；停頓時以 CaptureError 讓全 run exit 2」，並接受完整矩陣可能中止、拿不到結果。

## 4. near-point（`new-discoveries.mjs:15`）

- 正面：已拿掉 `force`。中心點必須在 viewport，`elementFromPoint` 往上找 `[data-point-names]` 必須在 `#B1` 內；document capture 的 `once` listener 記錄 `isTrusted` 且 target 在 B1 點上；真 mouse／touch 輸入；整段 3s。`attempt` 也改成保留 error message。這些都比原本的 force 版本嚴格。
- **NP-1（中；同意 Pi R1 前半，但嚴重度較低）**：`__imapNearPointTrusted` 只證明「有 trusted click 送到 B1 點」，沒證明「這次點擊寫了 `#B1-readout`」。readout 沒有隔離；同一 pair 第二次點擊時，舊 readout 本來就含兩邊名稱。以目前 renderer 來看，`page-v3-charts.js:176,210` 每個 hit circle 都用 `pick` 寫 readout，`:212` 的 svg `onclick` 也會寫最近的群組，所以只有 handler 失效才會漏掉。問題在於這條檢查本來就是要抓 renderer 回歸。最小修法（不動產品 DOM）：在註冊 click listener 的同一個 evaluate 裡，對 `#B1-readout` 掛 `MutationObserver({childList:true,characterData:true,subtree:true})`，trusted click 之後要求確實有寫入。`textContent` 即使寫入相同的值也會產生 childList 記錄，所以合法的同值更新不會被誤判。
- **NP-2（既有，不是這次退步）**：步驟文字寫「雙方完整名稱與各別估值」，但斷言只比對名稱，改版前也是這樣。`readGroup` 的格式含 `（總分 X 分，估值空間 Y%）`，可以由 `DATA.scatterGroups` 推出預期字串來比對。要不要補由主責決定。
- **NP-3（低；部分同意 Pi R2）**：輸入之後的 `page.evaluate(()=>__imapNearPointTrusted)` 前面沒有檢查 cancelled，逾時後晚回來時還會多送一個唯讀 evaluate。它不是輸入，不違反「逾時後不再送輸入」，但和 `centerClick` 的寫法不一致。殘留的 `once` listener 每次都從 event 重新計算旗標，下一輪也會先重設旗標，所以不影響結果。之後的 `innerText()` 雖然在 3s 區段外面，但受頁面預設 3000ms timeout 限制，不會無限等待。建議補 check 和清理 listener，不阻擋。
- **NP-4（覆蓋）**：受 receipt 綁定的 repro（`resume2-native-frame-failure`，signed-top／all-negative × 12 × 2 輪）中，`B1.near-points-readout` 24 次都是 `PASS: pairs=0`，也就是沒有任何 pair，新路徑一次都沒跑到。既有證據裡只有 `null-value` fixture 出現過 `pairs>0`（`resume2-parallel-failure` run-1／run-2 各 9 case）。tools 的 33 項測試也沒有 import `new-discoveries.mjs`；而且 log（14:28:07）早於該檔最後修改時間（14:37:12）。所以 near-point 新路徑目前只有靜態審過，完整矩陣必須包含 `null-value`，才算真的跑過。

## 5. 低優先

- **N2**：`checks.mjs:35-36` 的 `settle` 在 `attempt` 外面。現在它會逾時或丟 `NATIVE_FRAME_CLOCK_UNAVAILABLE`，這時落到 `run.mjs:95` 的 `catch{}`，只記一句通用的 `case failed or timed out`，丟掉 stage 和訊息。結果仍是 FAIL，但不利診斷。建議那個 catch 也保留遮蔽過（redact）的 `error.message`。

## 6. SHA256 與證據

- HEAD `7006a23046947ada2d368f621ff47b0bec96aa4f`（Codex 14:51 commit；審閱時工作樹已乾淨，下列 source 雜湊和該 commit 一致）。`git diff --quiet db2c169 -- lecture/` 成立：renderer／engine／research 從前一份複審到現在都沒改。
- 審閱 source：
  - `scripts/imap/e2e/checks.mjs` `26daf064762d8483bd684e9e72500f1935587bd027fb4b89fb12865b71cf9f9e`
  - `scripts/imap/e2e/run.mjs` `8ca21a8e2e6f7463b602881bd741afdc1cf1f42bb8ffd3ac2f08ccc42ff5cdd1`
  - `scripts/imap/e2e/workers.mjs` `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388`
  - `scripts/imap/e2e/new-discoveries.mjs` `9a01e506eb8d70123e63dddc487a281c257c81ff0c2276f56ba8299ebaa6847c`
  - `scripts/imap/e2e/capture.mjs` `810454e6e3168d261ecf309907947288d464399ef0cac031267bac58b3f1a6d5`
  - `scripts/imap/e2e/v32-checks.mjs` `9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87`
  - `scripts/imap/e2e/interaction.test.mjs` `f638d3350d133d5206dd35b2c5651e4f05c653e712eb3b33a5a375428a0ca3d3`
  - `scripts/imap/e2e/README.md` `6e37690c07cb9bebca71bb0bfd151bc8a400900e063488545ff1d065a27037ae`
  - `render/page-v3-charts.js` `167dda03a19b46fd4b60120f7d1183ae23e05c71383a466d04bddf1b2d763c4a`、`render/page-v3.mjs` `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc`、`render/page-v3-client.js` `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5`、`engine/score-engine-v2.mjs` `538852822ca17a7d7e9fd3b0225cd4452853523ee177cc79899fb5cc3d8e3cc3`（皆在 `lecture/新手投資講座/industry-map/` 下）
- 證據：
  - `.tmp/imap-v32-resume2-native-frame-tools-tests.log` `637f92859c69829a1cd4232cbe96c8a98aab14fb3a50e51c088a030c89d93954`：33 pass／0 fail，包含 interaction 7 項。log 本身沒有綁 source 雜湊；依 mtime 判斷，它涵蓋目前的 checks／run／interaction.test。
  - `native-raf-debug/events.json` `68062a8c3b6a3278c4eed8aa9647db885532448b55c93263754fadb75292bd90`
  - `resume2-native-frame-failure/receipt.json` `189e8dc9737548c58eff0913c2976d4078be9ee26a4dc822d57974611a838674`：sourceFiles 和上列 run／checks／new-discoveries／capture／workers 雜湊相符；`fail` 1／5，`repeatability FAIL`。
- 未結：N1、NP-1、NP-4；兩個新 fixture 的完整矩陣、HTTPS、回歸；WPE 停頓的底層原因。staging／正式都沒有操作。**不給 terminal PASS。**
