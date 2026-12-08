# N66 interaction fixture delta — Claude 跨模型靜態複審

- 複審日：2026-10-11(Sun)；fixture auditDate 固定 2026-10-10(Sat)（`setAuditClock` 的 `2026-10-10T04:00:00Z`）。
- 環境：`shared-context.py check` PASS（revision 8，state SHA256 `a697fa6d…b0`）；physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；host `jcv-code-dev`（開發 VM）；HEAD `6d36d3f`。
- 範圍：只審 `scripts/imap/e2e/interaction.test.mjs` 這次 moving-control fixture 改動。沒跑測試、沒開瀏覽器、沒安裝／部署／派工，沒讀 brief 清單以外的 log，也沒讀另一個 model 的意見。

## 結論

**STATIC PASS（僅限這次 fixture change）。** 新 fixture 保留了原本的契約：控制項在兩次 layout 取樣之間真的移動時，`centerClick` 必須拒絕，而且零輸入。拒絕的穩定性也比舊 fixture 好，因為移動跟取樣現在走同一條原始 timer 佇列，不再依賴 headless WebKit 不保證準時的 RAF。

不授整體 runtime PASS，不重開 N63/N64。新版 535 回歸要跑完 0 FAIL，才能採認這個 job。

## Hash 核對（唯讀）

| 檔案 | SHA256 | 對照 |
|---|---|---|
| `scripts/imap/e2e/interaction.test.mjs`（工作樹，新版） | `00e76dc5…d07d` | 對 HEAD 只差 2 行（L39–L40） |
| `.tmp/.../interaction.test.mjs`（保存的舊版） | `c6581180…71ce` | = HEAD blob = `failed-regression-preserved.json` 紀錄 |
| `scripts/imap/e2e/checks.mjs` | `a26c3cb7…6bb1` | 對 HEAD 無差異（consumer 沒改） |
| `failed-regression-preserved.json` 列出的其餘 5 份 preserved 檔 | 逐檔重算 | 5/5 與紀錄相符 |
| `native-raf-trace.json` / `native-task-trace.json` | `b24b45b3…07fc` / `a1ac72f4…2c5c` | 本次新增，沒有既有紀錄可對照，只記錄 |

`git status -- scripts/imap/e2e/` 只有 `interaction.test.mjs` 是 M。

## 判斷依據

### 1. 改動確實只動 fixture

- diff 只改測試名稱和 L40 的移動來源：`__pwClock.builtins.requestAnimationFrame` 加上 `x=(x+8)%160`，換成 `__pwClock.builtins.setTimeout(move,1)` 加上 `x+=0.125`。
- 斷言、regex `/stable enabled unobstructed visible hit target/`、`clicks===0`、`page.setDefaultTimeout(3000)` 都沒改。
- 沒有 mock DOM getter（`getBoundingClientRect`／`elementFromPoint`）也沒動 consumer（`centerClick`／`settle`）。`checks.mjs` 等於 HEAD。
- 原本的 RAF／paint 測試都還在，內容沒變：L20–L24 `frame synchronization uses original RAF…`（`paint:true` 加 fake RAF 必須不被呼叫）、L43–L46 `unemulated noscript capture uses native RAF…`。
- fixture 依賴 `__pwClock`。`beforeEach` 會先跑 `setAuditClock`，萬一缺了，`page.evaluate` 會直接 TypeError 讓測試變紅，不會默默通過（fail-closed）。

### 2. 為什麼新 fixture 的拒絕是結構上穩定的

`centerClick` 的 hit-test（`checks.mjs:30-33`）流程：先等原始 `setTimeout` 16ms，取樣 a，再等 16ms，取樣 b，兩次 rect 不同就判不穩定。

- 移動鏈每次執行 `move` 時，都會同步排好下一個 `timer(move,1)`。所以在 move 以外的任何時刻，佇列裡永遠恰好有一個待發的 move timer。取樣 a 發生在另一個 timer callback 後的 microtask，不在 move 裡面，所以那個瞬間一定有一個 move 掛著，觸發時間大約在 `now + 4ms` 以內（巢狀 timer 的 1ms 會被 clamp 到約 4ms）。
- 取樣 b 用的 timer 排在 `now + 16ms`。兩者在同一個原始 timer 佇列裡，依觸發時間排序；同時到期時依插入順序，而 move 比較早排入。就算主執行緒卡住、兩個一起逾期，也是 move 先跑。所以 a 跟 b 之間至少會發生一次 move。
- `getBoundingClientRect` 會強制同步 layout，所以 b 一定讀得到新的 `left`。0.125px 是 WebKit LayoutUnit（1/64px）的整數倍，也能被 double 精確表示，trace 裡 0.25px 的差值都完整保留。
- 位移是單調遞增、沒有取模，不會「繞一圈剛好回到原位」。舊版 `(x+8)%160` 理論上要剛好 20 次 RAF 才會繞回，這不是舊失敗的原因，但新版連這個可能也消除了。
- 漂移預算：3s deadline 內，最壞以每 4ms 一次算，約 750 次 × 0.125 ≈ 94px；按鈕右緣 ≤ 8+94+140 = 242px，小於 viewport 390px。所以 `inView`／`hit` 一直成立，實際觸發拒絕的只有 `stable`。

上面這段是靜態推理，關於 WebKit timer heap 的排序規則，是我對 WebKit 實作的理解，沒有在本輪讀 WebKit 原始碼證明。實測佐證見下面第 4 點。

### 3. 零輸入契約

`centerClick` 的 `stable` 檢查（L35）在 `stage='input'` 和 `page.mouse.click`（L36–L37）之前就 throw，所以拒絕路徑上不會送出任何原生輸入。測試讀的是頁面真實 `onclick` 計數 `clicks`，沒有替換 handler。新 fixture 不影響這條路徑。

### 4. Trace 實證

**舊 RAF fixture（`native-raf-trace.json`，12 次）**：11 次拒絕、clicks 0；**iteration 6** 兩次取樣都是 `x:24, moves:2`（nativeNow 364 → 381，相隔 17ms），`error:null, clicks:1`。而且取完樣、點擊之後讀到的 `moves` 仍然是 2，表示這一頁的 RAF 從一開始就幾乎停住（其他 iteration 在約 270ms 內跑了 5–11 次）。這時候控制項在取樣窗口裡真的是靜止的，工具依契約合法點擊，所以測試的 `assert.rejects` 拿不到 rejection，對應 `Missing expected rejection`。這證明了同一類失敗機制：headless WebKit 的 RAF 不保證在 16ms timer 窗口內觸發。

**新 task fixture（`native-task-trace.json`，12 次）**：12/12 拒絕、`clicks:0`、`error` 都是 `centerClick hit-test (233–292ms): …stable…`；每次兩個取樣的 Δmoves=2、Δx=0.25px。

**一致性檢查**：數值都符合 fixture 公式加上 body margin 8px。RAF 是 `x = 8 + 8·moves`（例：moves 9 → 80，moves 2 → 24）；task 是 `x = 8 + 0.125·moves`（例：moves 38 → 12.75，moves 33 → 12.125）。每筆 record 都恰好 2 個 sample，對得上 hit-test 內兩次 `getBoundingClientRect`。`nativeNow` 落在 242–381，是頁面的 `performance.now()` 毫秒，不是 epoch，沒有年份問題。

**trace script**：`trace.mjs` 和 `task-trace.mjs` 只差 L11 的移動來源和 L15 的輸出檔名。task-trace 的移動段跟新測試 L40 逐字相同，只多了計數用的 `moves++`。trace 包住 `getBoundingClientRect` 只是為了觀測，仍然呼叫原函式並回傳真 rect，而且這層包裝只在 trace 裡，不在測試 fixture 裡。

## 殘餘風險與備註（都不擋這次 STATIC PASS）

- **R1（Low，既有）**：regex 只比對 `stable enabled unobstructed visible hit target`，而工具把 stable／hit／inView／enabled 四個條件合成同一句錯誤訊息。所以斷言本身分不出「是因為不穩定才拒絕」，名稱寫 `fails stability` 比斷言能證明的更強。這輪 trace 已經證明拒絕原因是 stable；要在斷言層區分，得改工具訊息，超出本輪範圍（不改工具／斷言）。只記錄。
- **R2（記錄，工具契約邊界）**：拿掉「RAF 驅動移動」的拒絕測試後，這個情境就沒有負向覆蓋了。但 iteration 6 說明了：`centerClick` 的契約是兩次 timer-task 取樣的穩定性，RAF 動畫剛好在窗口內停住時，工具依契約會點下去。這是工具契約的極限，不是 fixture 缺陷。舊 fixture 要求的是工具做不到的保證，換掉是對的。不重開 N63/N64。
- **R3（理論）**：如果 WebKit 對巢狀 timer 的節流超過 16ms（例如隱藏頁或不可見內容的 DOM timer throttling），新 fixture 會在窗口內沒有移動，結果是測試變紅（假 FAIL），不會掩蓋工具回歸。trace 實測約每 8ms 一次 move，沒有被節流；控制項在 viewport 內，也不符合「不可見內容」的節流條件。失敗方向是安全的。
- **R4（證據邊界）**：trace 頁面的 HTML 比測試少了 `<output id="out">` 和 `trusted`，不影響按鈕 rect。trace 是獨立 script 的結果，不是新版測試在 535 回歸裡的執行紀錄；12/12 是實測佐證，不是零 flake 的證明。舊 535 回歸 log 沒在本輪 readFiles 裡，我只核了 hash，沒有讀內容。所以我同意 brief 的說法：iteration 6 證明同類機制，不把那次 535 失敗全部歸因於它。

## 本輪未做

沒執行任何測試、瀏覽器或 trace；沒驗 27 份矩陣 source（不在本輪範圍）；沒改任何檔，只寫了本報告。
