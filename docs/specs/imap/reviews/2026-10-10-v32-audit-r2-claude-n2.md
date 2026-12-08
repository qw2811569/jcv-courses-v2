# IMAP 頁面 v3.2 第 2 輪 N2 補修複審：Claude（N2-01～N2-04 結清）

- 日期：2026-10-10(Sat) 04:42（Asia/Taipei）
- 前一份：`docs/specs/imap/reviews/2026-10-10-v32-audit-r2-claude-followup.md`（N-01～N-16 已結，留 N2-01～N2-04）；規格仍是 `2026-10-10-v31-fixlist-r1.md`
- 範圍：只簽 N2-01～N2-04 的視覺、互動讀值與文案。沒有改程式、研究或其他 repo；沒有碰測試機或正式機；沒有送外部訊息；FinMind 0 呼叫。
- 受測 bytes：worktree `imap-charts-v3`，branch `feat/imap-v32`，`2a32756` 之上**未 commit** 的工作樹。04:31 起算雜湊，04:39 我的量測結束後再算一次，兩次一樣：

| 檔案（`lecture/新手投資講座/industry-map/render/`） | SHA256 | 和前一份比 |
| --- | --- | --- |
| `page-v3-charts.js`（04:24:39） | `167dda03a19b46fd4b60120f7d1183ae23e05c71383a466d04bddf1b2d763c4a` | **有改**（前一份是 `60c41a9b…`） |
| `page-v3.mjs` | `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc` | 相同 |
| `page-v3-chart-data.mjs` | `8e201dc2a53ff2e1b5d42da07b268399b6fa1fe86cfd7119ded21d83851f94fa` | 相同 |
| `page-v3-client.js`（untracked） | `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5` | 相同 |
| `page-v3.css` | `7c481b6f1a558e7713a05333a81dd2d4a0cd073b0b687b028c8c792f505b8860` | 相同 |
| `charts.mjs`（A3，與 HEAD 相同） | `e42cf1ecdca730ea53d0624a50fbf156f5ef6cc3f615d04de7fb046ef5085405` | 相同 |
| `scripts/imap/e2e/fixtures.mjs` | `10ac5e5ecf0ac0c1e63faf05629f506b0e60a7b505363818f40985b60fa7a1c5` | 相同 |
| `scripts/imap/e2e/new-discoveries.mjs`（新斷言） | `868d37f2431367e7bd3e21fb1e4a52502f2b2e69e4bc7db25ddebd808385f714` | 有改（前一份是 `8a7f4801…`） |

- 主責 small3 receipt（`.tmp/imap-v32-N2-small3/receipt.json`）記錄的 render 檔雜湊和上表一致，所以 small3 和我的自測量的是同一份 bytes。
- 資料：`full` 是 2026-10-08(Thu) 封存重播；`all-zero`、`all-negative`、`signed-top`、`cross-zero`、`long-name`、`zero-priority` 是 `fixtures.mjs` 經完整重算產生的 **synthetic** 邊界資料，不是新行情。各 fixture 的 `index.html` SHA256 記在 `.tmp/imap-v32-review/claude-n2-visual/sources.json`。
- 環境：開發 VM `jcv-code-dev`，磁碟剩 22 GiB（開跑時 21.8 GiB，高於 20 GiB gate）；`server.mjs startServer` 只聽 `127.0.0.1`，其他主機的請求一律 abort。

## 結論：**PASS**，N2 範圍未結 0 項

N2-01～N2-04 四項都修好了。主責 small3 的 7 個新斷言在 72 組全部 PASS；我另外用自己的腳本在 63 組（7 個 fixture × 三引擎 × 320／390／1280）逐點實測，也沒有找到失敗，看圖也沒有發現新問題。

這個 PASS **只代表 N2 範圍的視覺與讀值**。它不是完整兩輪矩陣、不是測試機或遠端驗收，也不是本人 Safari 實機驗收（見文末界線）。small3 本身有 1 個 FAIL（`details.direct-anchor`），它不在 N2 範圍，我重跑 3 次都沒有重現，所以不算我這邊的新問題，但主責的完整兩輪必須是 0 FAIL。

## N2-01～N2-04 逐項結清

| 編號 | 結果 | 改法（`page-v3-charts.js`） | 依據 |
| --- | --- | --- | --- |
| N2-01 D1 零基線擋點擊 | **已結** | 第 266 行零基線加上 `'pointer-events':'none'`，也就是這條線不再接收點擊，點擊會穿過它落到下面的命中區。 | **主責 small3**：`D1.touch-targets` 72/72 PASS，逐一點了 504 個命中區中心，0 次讀錯；`D1.zero-markers-click` 72/72 PASS，逐一點 276 個 0 分標記，0 次讀錯。**我的自測**（`all-zero`、`all-negative`、`signed-top`、`cross-zero`、`full`、`zero-priority`，54 組）：點 378 個命中區中心、207 個 0 分標記，0 次讀錯；這 585 個位置用 `document.elementFromPoint` 查最上層元素，全部是 `[role=button]`；每個命中區內再取 5×5 格點，共 9,450 點，被其他元素蓋住的是 0；54 組的零基線 computed `pointer-events` 都是 `none`。上一輪重現失敗的位置（全零的 7 個「0」標記、cross-zero「估值」柱正中央）這次都讀得到。 |
| N2-02 B1 兩點幾乎重疊 | **已結** | 點仍畫在真實座標上；`readGroup`（第 202 行）把螢幕距離 <2 px 的其他群一起寫進讀值，列出各自的完整名字、總分和估值空間。滑鼠點擊由 `s.onclick` 找最近的點再呼叫 `readGroup`；Enter 用同一個 `readGroup` 算出的文字。 | 目前資料裡 <8 px 的點只有一組：台積電／零壹（`long-name` 裡是「測試10／測試17」），320 寬時相距 0.54 px、390 寬時 0.68 px、1280 寬時 0.67 px。讀值實際文字（WebKit 390 touch）：`台積電（總分 10 分，估值空間 8.95%）；零壹（總分 10 分，估值空間 8.53%） · 2026-10-08(Thu)`。**主責 small3**：`B1.near-points-readout` 72/72 PASS，有近點的 24 組 0 次缺名。**我的自測**（36 組）：兩顆點的中心各點一次，共 54 次，每次都有兩個名字和各自的估值；同一顆點按 Enter 得到的文字和點擊完全一樣（54/54）。在這組點的中點上下左右偏 1、3 px 再點 189 次，187 次讀到兩個名字；另外 2 次是 `zero-priority` 在 Firefox／WebKit 320 往上偏 3 px，讀到的是正上方 6.6 px 外另一顆「視陽」，這是正確的「點到最近那一顆」（說明見下面「看過但不算問題」第 1 點）。 |
| N2-03 C1 股名截太短 | **已結** | 第 234 行：名字寬度（全形字算 1、半形字算 0.5）≤4 時顯示全名，更長才截成前 3 字＋「…」。 | 全名顯示：`AES-KY`、`世芯-KY`、`華邦電`、`藥華藥`、`台積電` 等都不再截斷。**主責 small3**：`C1.full-short-names` 72/72 PASS。**我的自測**（54 組，含 `long-name`）：寬度 ≤4 的名字被截 0 次；名字文字框兩兩重疊 0 次；超出 SVG 0 次；同一排相鄰名字最小間距 11.2 px（Firefox 320，`世芯-KY`／`AES-KY` 那排）；字級最小 10.1 px。`long-name` 的名字都超過 4 個字寬，照設計截成 `超長代…`。 |
| N2-04 G2 0 席圖例消失 | **已結** | 拿掉 `if(!v)return;`。刻度迴圈 `for(k<v)` 在 v=0 時本來就不畫，所以只有圖例保留。 | 三列圖例都在，0 也寫出來：`all-zero` 是 `優先研究 · 0`／`條件追蹤 · 0`／`暫不列入 · 20`；`zero-priority` 是 `優先研究 · 0`／`條件追蹤 · 4`／`暫不列入 · 16`。文字 y 座標固定是 248／280／312，色票 y 座標是 244／276／308，三個色票顏色是 `#081F5C`／`#526DAF`／`#8B99B5`，0 席那一列的色票也照畫，所以不再留空白。刻度總數 20，依顏色分組的數量和席位數一致。**主責 small3**：`G2.zero-seat-legends` 72/72 PASS，`G2.text-contrast` 72/72 PASS（0 席那列也有算進對比）。圖註「深至淺為優先、條件追蹤、暫不列入」現在三列都對得上。 |

## 前次已結項目：delta 界線

- 和前一份比，render 只有 `page-v3-charts.js` 有改；其他 render 檔、`charts.mjs`、`fixtures.mjs` 雜湊都相同。所以 N-01～N-16 與 C／P／X 的結論，在沒改的 bytes 上照舊有效，這輪沒有重新逐項驗。
- `page-v3-charts.js` 第 1～157 行（模板骨架，到 `})(typeof window…`）仍和 HEAD 逐行相同；`industry-map/research`、`archive` 沒有改動。
- 這次 `page-v3-charts.js` 改到的地方（B1 讀值與點擊、C1 名字、D1 零基線、G2 圖例）會影響到的舊項目，用 small3 的 72 組既有斷言確認沒有退回：`B1.numbered-key-association`（N-01）、`B1.grouped-point-copy`、`B1／C1／D1.readout-keyboard`（C-11）、三個 `touch-targets`（N-03，短邊 <24 px 的控制項 0 個）、`charts.numeric-label-glyph-collision`（N-04／N-08）、`G2.text-contrast`（N-05）、`E1.selected-text-overlap`（N-06）、`C1.annotation-members`（N-07），全部 72/72 PASS。small3 一共 108 種檢查、7,791 項，只有 `details.direct-anchor` 有 1 個 FAIL。

## 看過但不算問題

1. **`zero-priority` 在 320 寬時的「視陽」。** 這個 fixture 把估值都設成不可比，視陽和台積電／零壹落在同一條垂直線上，相距 6.61 px／7.15 px（390 寬以上就超過 8 px）。因為距離 ≥2 px，所以不合併，點下去只讀到最近的那一顆。我用 3 倍解析度放大看（`zero-priority-{webkit,firefox}-320-B1-cluster-x3.png`），是上下兩顆分開的點，中間看得到空隙，不是「看起來像一顆」。N2-02 要解的是「看起來是同一顆點卻只讀到一個名字」，這裡沒有這個問題；手指點不準時會讀到旁邊那一顆，這是一般散點圖都有的限制，完整名單仍在文字表裡。
2. **`long-name` 的 C1 名字全是 `超長代…`。** 這個 fixture 的名字都以「超長代表股名稱測試」開頭，所以只要從前面截，一定看起來都一樣。這是上一輪我自己建議保留的設計（超長名字照樣截），點選後讀值會顯示全名。真實的台股簡稱幾乎都在 4 個字寬以內，會全部顯示全名。
3. **讀值在畫圖當下就算好。** Enter、`aria-label`、tooltip 用的合併文字是畫圖時算好的；滑鼠點擊則是點的當下才算。如果畫完之後視窗大小改變（例如手機轉橫），兩者理論上可能一個合併、一個沒合併。但這組點在 320／390／1280 都是 <2 px，畫面寬度改變後也一樣是合併，所以目前資料不會發生。這只是理論上的差異，不算問題。
4. **small3 的 `details.direct-anchor` FAIL**（`signed-top-firefox-320-normal`，證據只有 `interaction failed or timed out`）。這項檢查的是直接帶 `#detail-N` 開頁會不會自動展開明細；相關的 `v32-checks.mjs` 和 `page-v3-client.js` 這輪都沒有改。我在 Firefox 320、`signed-top` 用同樣步驟跑 3 次，3 次都成功（417～489 ms 內展開 `#detail-1`）。同一份 bytes 的另外 71 組也都 PASS。看起來是那一次執行逾時，不是頁面缺陷；不過我沒辦法證明原因，所以要由主責在完整兩輪裡確認是 0 FAIL。

## 實際讀過的截圖

1. **主責 small3 `.tmp/imap-v32-N2-small3/run-1/screenshots/`**（04:27～04:29 拍攝，bytes 與上表相同）。指定的 48 張（4 個 fixture × 三引擎 × 320／1280 × C1／G2）裡，`full`／`all-negative` 的 24 張都有；`all-zero`、`zero-priority` 的 24 張不會產生，因為 `run.mjs` 只幫 `full`／`early-snapshot`／`all-negative`／`long-name` 拍分卡截圖，這部分的 G2 由我自補（第 2 點）。逐張看過的 13 張：
   - C1：`full-chromium-320`、`full-webkit-1280`、`full-firefox-1280`、`all-negative-firefox-320`、`all-negative-chromium-1280`、`all-negative-webkit-320`
   - G2：`full-webkit-320`、`full-chromium-320`、`full-firefox-1280`、`all-negative-chromium-1280`、`all-negative-firefox-320`、`all-negative-webkit-320`、`all-negative-webkit-1280`
   - 沒有逐張看的 11 張（`full-{chromium-1280,firefox-320,webkit-320}-C1`、`all-negative-{chromium-320,firefox-1280,webkit-1280}-C1`、`full-{chromium-1280,webkit-1280,firefox-320}-G2`、`all-negative-{chromium-320,firefox-1280}-G2`）是同一個 fixture 換引擎或寬度，靠上面的數值量測判斷。
2. **自補截圖 `.tmp/imap-v32-review/claude-n2-visual/shots/`**（04:35～04:38，共 33 張；只補 small3 沒拍的部分，沒有重拍 12×7 全圖）：G2 `all-zero`／`zero-priority` × 三引擎 × 320／1280（12 張）、B1 `full` 近點讀值 × 三引擎 × 320／390／1280（9 張）、C1 `long-name` × 三引擎 × 320／1280（6 張）、B1 近點 3 倍放大（6 張）。逐張看過的 10 張：`all-zero-webkit-320-G2`、`all-zero-chromium-1280-G2`、`zero-priority-chromium-320-G2`、`zero-priority-firefox-1280-G2`、`full-chromium-320-B1-near-readout`、`full-webkit-390-B1-near-readout`、`full-firefox-1280-B1-near-readout`、`long-name-firefox-320-C1`、`zero-priority-webkit-320-B1-cluster-x3`、`zero-priority-firefox-320-B1-cluster-x3`。
3. **數值量測**：`.tmp/imap-v32-review/claude-n2-visual/results.json`（04:34:58～04:37:13，63 組，page error 0）。Chromium／WebKit 在 320／390 用 touch，其他用滑鼠，和主責矩陣的設定一樣。腳本是同目錄的 `n2-visual.mjs`、`b1-cluster.mjs`；前一份的證據目錄 `claude-followup-visual/` 沒有覆寫。

## 尚未驗證／界線

- 完整本機兩輪（同一份指紋）與測試機驗收，仍要等主責實跑。small3 只跑了 1 輪（receipt 寫 `repeatability: NOT_CHECKED`），也沒有涵蓋 `long-name`（這個 fixture 由我自測補上 C1／B1）。
- 這輪**沒有**驗部署、HTTPS／登入、遠端、正式機。
- 本人實機（iPhone Safari／Mac Safari／Android Chrome）沒有驗。WebKit 是 Playwright 引擎，不等於真的 iOS Safari。
- 我自測只量 320／390／1280。768／1024／1440／1920 要看主責完整矩陣的幾何斷言。B1 在 390 和 1280 的近點距離幾乎一樣（0.68／0.67 px），代表圖寬在 390 以上大致固定，所以更寬的畫面應該也是合併；這只是推論，沒有實測。
- `page-v3-client.js` 仍是 untracked；commit 時要一起加入，不然 renderer 讀不到。這是發布清單問題，不是視覺問題。
