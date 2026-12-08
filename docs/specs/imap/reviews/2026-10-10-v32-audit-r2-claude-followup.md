# IMAP 頁面 v3.2 第 2 輪視覺補修複審：Claude（N-01～N-16 結清）

- 日期：2026-10-10(Sat) 04:20（Asia/Taipei）
- 前一份：`docs/specs/imap/reviews/2026-10-10-v32-audit-r2-claude.md`（N-01～N-16）；規格仍是 `2026-10-10-v31-fixlist-r1.md`
- 範圍：只簽視覺與文案。沒有改程式、研究或其他 repo；沒有碰測試機或正式機；FinMind 0 呼叫。
- 受測 bytes：worktree `imap-charts-v3`，branch `feat/imap-v32`，`2a32756` 之上**未 commit** 的工作樹。主責在本輪中途（03:59:13）又改了 `page-v3.mjs`（我看到的差異是 B1 圖註），所以我在 04:10 用下列最終雜湊**全部重拍**，結論以這批為準：

| 檔案（`lecture/新手投資講座/industry-map/render/`） | SHA256 |
| --- | --- |
| `page-v3.mjs` | `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc` |
| `page-v3-charts.js` | `60c41a9ba53d4229d7c3d34325ff62085c2588ec1c78773cb9e6196f2413e0f0` |
| `page-v3-chart-data.mjs` | `8e201dc2a53ff2e1b5d42da07b268399b6fa1fe86cfd7119ded21d83851f94fa` |
| `page-v3-client.js`（untracked 新檔） | `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5` |
| `page-v3.css` | `7c481b6f1a558e7713a05333a81dd2d4a0cd073b0b687b028c8c792f505b8860` |
| `charts.mjs`（A3，與 HEAD 相同） | `e42cf1ecdca730ea53d0624a50fbf156f5ef6cc3f615d04de7fb046ef5085405` |
| `scripts/imap/e2e/fixtures.mjs` | `10ac5e5ecf0ac0c1e63faf05629f506b0e60a7b505363818f40985b60fa7a1c5` |
| `scripts/imap/e2e/new-discoveries.mjs`（04:20 時） | `8a7f480187fc29949a2597572ba839d988c0a2ad158dd2cc495a6010cc57472c` |

- 資料：`full`／`early-previous-day` 的歷史值來自 2026-10-08(Thu) 封存重播；其餘是 `fixtures.mjs` 經完整重算產生的 **synthetic** 邊界資料，不是新行情。各 fixture 的 `index.html` SHA256 記在 `.tmp/imap-v32-review/claude-followup-visual/sources.json`。
- 環境：開發 VM `jcv-code-dev`；`server.mjs startServer` 只聽 `127.0.0.1`，非 127.0.0.1 的請求一律 abort。

## 結論：**FAIL**，未結 4 項（中 1、低 3）

N-01～N-16 這 16 項**全部確認已修好**，文案逐字對得上，最終 bytes 三引擎重拍後沒有回歸。但這輪實測又重現 4 個實際問題，依清單「完美」第 3 點，新發現不論嚴重度都算未結：

1. **N2-01（中）** D1 的零基線畫在命中區**上面**，會把點擊吃掉。在全零、全負、signed-top 這三種情境，點圖上「0 分」那條小橫線，讀值完全不會變；跨零情境點「估值」那根柱子的正中央也一樣。N-03 要的「每個數值都點得到」在這裡沒做到。
2. **N2-02（低）** B1 有兩個方向（台積電、零壹）的點只差 0.68 px，看起來就是一顆點，但沒有合併。點下去只會讀到其中一個名字，另一個要往下偏 1 px 以上才點得到。
3. **N2-03（低）** C1 圖下的股名一律截成 2 字＋「…」，「AES-KY」變成「AE…」，華邦電、藥華藥、台積電也被截掉；其實位置放得下全名。這在上一輪就存在，是我上一輪漏抓。
4. **N2-04（低）** G2 某一席位是 0 時，整列圖例消失，留下空白；全零情境只剩最下面一列「暫不列入 · 20」，上面空兩列。這從 v3.1 就存在，是我前兩輪漏抓。

## N-01～N-16 逐項結清

| 編號 | 結果 | 依據（最終 bytes） |
| --- | --- | --- |
| N-01 B1 名稱脫鉤 | **已結** | 點上畫編號圈，圖下改成 `標示：` 加原生按鈕圖例（`1 緯創`…），長名稱完整換行顯示。12 個 fixture × 三引擎 × 320／390／1280 共 540 顆圖例按鈕，編號圈座標都等於它自己那顆點的座標；同座標的方向共用編號（`tie`：`1 緯創 1 智邦`；全零：五個名字都是 `1`）。 |
| N-02 E1 刻度文案 | **已結** | 副標逐字是 `一線＝一方向 · 六軸同用 0～20 分刻度（估值 −20～20） · 深藍＝總分第一（同分為並列第一）`；圖註逐字是 `各項滿分：轉 20、缺 16、漲 14、財 10、催化 20、估值 ±20；線的高低是分數，不是達成率。`；軸上的標示是 20／0（估值 20／-20），跟文案一致。 |
| N-03 觸控範圍 | **已結（但見 N2-01、N2-02）** | 108 組量測的最小短邊：B1 25.0 px、C1 26.0 px、D1 28.8 px、B1 圖例按鈕 28 px，全部 ≥24。B1 用點選位置找最近的點。尺寸本身達標；N2-01、N2-02 是「點到了卻讀不到」的另外兩個問題。 |
| N-04 G2 中央第二行／重複 | **已結** | 中央只剩 `20 個方向`；SVG 底部說明已刪；中央字和刻度相交 0 次。 |
| N-05 G2 圖例對比 | **已結** | 圖例文字一律是 INK，左邊加同色色票，刻度原本的深淺保留。 |
| N-06 E1 選取後名稱 | **已結** | 名稱 y=214、viewBox 高 240。每組各選第 1、第 2、最後一個方向，共 324 次：名稱和其他文字重疊 0 次，全部在 SVG 內，離下限刻度字 8.3～31.3 px。長名稱截成 14 字＋「…」，看得清楚。 |
| N-07 C1 圖註名單 | **已結** | 改用 `data.top`：`signed-top` 列 7 個（含台積電、中砂），`all-negative`／`cross-zero` 列 10 個，跟圖上的成員一樣。 |
| N-08 負數標籤壓點 | **已結** | C1 負分數字改放在最後一顆空心點**下方**；D1 跨零時「8」移到零線上方。數字框壓到點或實線的情形，108 組量測是 0。 |
| N-09 全零 D1 標題 | **已結** | `緯創的六項都沒有得分（0 分）`。 |
| N-10 0 群 F3 | **已結** | 圖區顯示 `本版沒有可用產業群資料。`；文字表有 1 列，內容是 `本版沒有可用產業群資料。 · 全市場資料截至 2026-10-08(Thu)`。 |
| N-11 F3 標題斷行 | **已結** | 加了 `text-wrap:balance`。三引擎在 320／390／1280 下都斷成兩行，兩行寬度差在 5 px 以內（例：Firefox 1280 是 191.6／194.5 px），不再出現一行只剩一個字。 |
| N-12 方法區內部用語 | **已結** | 改成 `外部定價：…`、`研究假設：…`；等級排成 0、0.5、1；文字是 `估值可比、沒有重大缺口`。 |
| N-13 空技術附註 | **已結** | 沒有名次翻轉條件時不輸出；`full` 的 25 個技術附註都有內容。展開後與下一個標題「公開來源」相距 16 px，三引擎一樣。 |
| N-14 查詢代號黏名稱 | **已結** | 三引擎在 390／1280 下搜尋 2330，都顯示 `2330 台積電`（數字 1.59%／3.54%／5.68%）。 |
| N-15 前日 KPI | **已結** | `early-previous-day`：`該日有收盤價的股票數／全部股票數 · 全市場資料截至 2026-10-07(Wed)`；`full` 仍然是「今天…」。 |
| N-16 tie／multiple-priority 相同 | **已結** | 用現有 fixture 重算：`multiple-priority` 是緯創 54、智邦 50，兩個都是 priority，估值 20／16（空間 40%／30%）；`tie` 是 54／54，分項完全相同。兩者畫面不同：B1 編號 `1 緯創 2 智邦` 對 `1 緯創 1 智邦`；E1 只有 tie 寫「深藍為並列第一」。 |

## 前次 C／P／X 回歸覆核（最終 bytes）

| 項目 | 結果 | 依據 |
| --- | --- | --- |
| 模板骨架 | 保留 | `page-v3-charts.js` 第 1～157 行（到 `})(typeof window…`）與 HEAD 逐行相同；`charts.mjs` 與 HEAD 相同；`industry-map/research`、`archive` 沒有改動 |
| C-01＋X-05 | 維持 | 2330 是 `1.59%／3.54%／5.68%`（三引擎） |
| C-03／C-04 | 維持 | G2 SVG 在 1280 寬 264 px、320 寬 288 px（上限 360）；E1 在 1280 下是 824×420 |
| C-05／P-05／P-06 | 維持 | D1 總分柱和六項同一刻度；全零、全負、跨零都畫在框內 |
| C-06 | 維持 | 兩端都成立時寫 `近 20 日：上櫃電器電纜最強，上櫃塑膠工業最弱`；`heat-0`／`heat-1` 改用中性標題 |
| C-07 | 維持 | 頁尾上方 `資料：2026-10-08(Thu) 收盤；研究判斷：2026-10-09(Fri) 版。` |
| C-09 | 維持 | 六張 KPI 逐字相同；前日情境依 N-15 改成「該日」 |
| C-10／P-04 | 維持 | E1 選取後整組突出；`tie`／全零／全負會加「深藍為並列第一。」；C1 由左到右遞增；第 8 名同分時取到 10 名，標題寫「前 10 名」 |
| C-11 | 維持，例外見 N2-01、N2-02 | B1／C1／D1 用點擊、tap、Enter 都會出現完整讀值；圖例按鈕 360 次 tap 全部正確；C1 624 次 tap 全部正確 |
| C-12 | 維持 | A3 圖說兩行，逐字相同 |
| P-10＋X-03 | 維持 | 108 組（320／390／1280）SVG 文字（computed × CTM）沒有任何一個 <10 px；文字重疊 0、超出卡片 0、橫向溢出 0、page error 0 |
| P-12 | 維持 | 估值口徑都用中文；技術附註保留精確門檻 |
| P-14 | 維持 | `heat-1`：`全部 1 個有效產業群。`；`heat-0`：`全部 0 個有效產業群。`，再加上 N-10 的說明 |

## 新發現（全部未結）

| 編號 | 嚴重度 | 問題 | 重現 | 最小修法 |
| --- | --- | --- | --- | --- |
| N2-01 | 中 | **D1 零基線擋住點擊／tap。** `page-v3-charts.js:264` 的零線在迴圈畫完命中區之後才畫，所以疊在最上層。值是 0、而且落在基線上的那一步，命中區中心正好壓在這條線上；畫出來的「0 分」短橫線也在同一個位置。`document.elementFromPoint` 回傳的是 `line stroke=rgba(8,31,92,.16)`，不是 `[role=button]`。 | `all-zero`：點 7 個「0」標記，讀值都不變（Chromium 390／1280、Firefox 390／1280、WebKit 1280；只有 WebKit 390 用 touch 能讀到）。`all-negative`／`signed-top`：轉、缺、漲、財四個 0 分標記同樣讀不到（all-negative 在 6 組引擎×寬度中有 5 組重現，signed-top 有 4 組；落點差零點幾 px 就會有差異）。`cross-zero`：「估值」柱從 +10 畫到 −10，中心正好在零線上，點中心讀不到（三引擎 1280、Chromium／Firefox 390）。504 次 D1 tap 中失敗 62 次，全部是這個原因。`full` 的 0 分落在 10 分那一層，沒有受影響。腳本：`.tmp/imap-v32-review/claude-followup-visual/d1-zero.mjs` | 零線改在迴圈**前**畫，或給這條線（和其他裝飾線）加 `pointer-events:none`。斷言要逐一 tap D1 的**每個** `[role=button]` 中心，也要 tap 0 分標記本身；現在的 `D1.touch-targets` 只點第一個（`new-discoveries.mjs:10`），只有在全零這類第一項剛好是 0 的情境才抓得到。 |
| N2-02 | 低 | **B1 兩點幾乎重疊卻沒有合併。** 分組只合併總分和估值空間**完全相同**的點（`page-v3-chart-data.mjs:17`）。2026-10-08(Thu) 封存資料裡，台積電（10 分，8.95%）和零壹（10 分，8.53%）在 390 寬時只差 0.68 px，看起來是同一顆點。點中心讀到台積電；往下偏 1 px 以上才會讀到零壹。畫面上沒有任何提示說那裡有兩個方向。新圖註寫「同座標方向合併為一點」，這兩個點不算同座標，所以不適用。 | `full`（以及沿用同一批資料的 `early-previous-day`、`heat-*`、`tie`、`multiple-priority`）；WebKit／Chromium 390 touch。在中心上下 −3、−1、0、+1、+3 px 各 tap 一次，讀到的是：台積電、台積電、台積電、零壹、零壹。`long-name` 的第 10、17 號也一樣（Firefox／WebKit 390）。948 次 B1 tap 中失敗 10 次，全部是這兩組。 | 點選時，把距離最近點 ≤ `hitRadius/3`（約 4 SVG 單位）內的其他點一起列出，例如 `台積電（8.95%）、零壹（8.53%） · 總分 10 分`；或者分組時改用「螢幕上 ≤2 px 就合併」。斷言：任兩點螢幕距離 <2 px 時，點選其中任何一顆，讀值都要包含兩個名字。 |
| N2-03 | 低 | **C1 股名截得太短。** `shortName(name,2)`（`page-v3-charts.js:232`）只留 2 字：`AE…`（AES-KY）、`華邦…`、`藥華…`、`世芯…`、`台積…`。320 寬、10 欄時，同一排相鄰的名字距離約 74.7 SVG 單位；字級補償後，4 個全形字（約 62 單位）放得下，3 字的名字和 `AES-KY` 都不需要截。讀者看到「AE…」認不出是哪一家，只能一個一個點。 | `full`、`all-negative`、`signed-top`、`cross-zero`；三引擎、所有寬度。上一輪 small4（03:07）的 `full-chromium-320-normal-C1-review.png` 已經是這樣，是我上一輪漏抓。 | 名字寬度 ≤4 個全形字就顯示全名；更長的才截成前 3 字＋「…」。`long-name` 那種超長名字照樣截。斷言：C1 名字文字框兩兩不重疊，而且 ≤4 個全形字的名字不能出現「…」。 |
| N2-04 | 低 | **G2 席位數為 0 時圖例整列消失。** `page-v3-charts.js:335` 的 `if(!v)return;` 讓那一席連圖例一起略過；但圖例的 y 座標仍照席位順序排，所以留下一段空白。全零／全負／signed-top／cross-zero 只剩最下面的 `暫不列入 · 20`，上面空兩列；`zero-priority` 第一列是空的。圖註卻仍寫「深至淺為優先、條件追蹤、暫不列入」。 | `all-zero`／`zero-priority`；三引擎 320／1280。從 v3.1 HEAD 就有，是我前兩輪漏抓。 | 刻度照舊略過 0，但圖例三列都畫，寫成 `優先研究 · 0`，色票照畫；或者至少把空位收起來。 |

## 文案重算（現有 fixture，最終 bytes）

| 情境 | 關鍵文字 |
| --- | --- |
| 全零 `all-zero` | D1 `緯創的六項都沒有得分（0 分）`；C1 `前 10 名分數接近`；E1 讀值附 `深藍為並列第一。`；G2 `20 個方向暫不列入研究席`；hero `沒有方向同時過三關` |
| 少群 `heat-1` | F3 標題 `近 20 日各產業相對大盤的表現`；圖註 `…；全部 1 個有效產業群。`；圖上只有 `水泥工業 · 上市 +1` |
| 0 群 `heat-0` | 圖區 `本版沒有可用產業群資料。`；文字表 1 列；圖註 `…；全部 0 個有效產業群。` |
| 前日 `early-previous-day` | KPI `該日有收盤價的股票數／全部股票數 · 全市場資料截至 2026-10-07(Wed)`，數字 1950/1982；F3 副標與文字表的日期都是 2026-10-07(Wed) |
| `multiple-priority` | hero `2 個方向同時過三關`；B1 `2 個方向通過優先研究門檻`，標示 `1 緯創 2 智邦 3 南亞 4 奇鋐 5 聯茂`；C1 `前 8 名分數接近`（54－50＝4，<5 分不算領先）；G2 `16 個方向暫不列入研究席` |
| `tie` | B1 標示 `1 緯創 1 智邦 2 南亞 3 奇鋐 4 聯茂`；E1 `深藍為並列第一。` |

## 實際讀過的截圖

1. **主責 small2 `.tmp/imap-v32-N-small2/run-1/screenshots/`**（03:48～03:50 拍攝，當時 `page-v3.mjs` 是 03:41 的版本 `45cba3f9…`，所以只當作輔助）：`full-chromium-1280-normal-B1-review`、`full-webkit-320-normal-B1-review`、`long-name-firefox-320-normal-B1-review`、`long-name-webkit-1280-normal-B1-review`、`full-firefox-320-normal-C1-review`、`full-webkit-1280-normal-C1-review`、`full-firefox-1280-normal-G2-review`、`full-webkit-320-normal-G2-review`。small2 在 cross-zero 途中撞到磁碟 <20 GiB 的 gate 停了，所以沒有 all-negative 的截圖，由我補拍。
2. **主責 small4（舊）**：`full-chromium-320-normal-C1-review.png`，只用來確認 N2-03 在上一輪就已存在。
3. **自截 `.tmp/imap-v32-review/claude-followup-visual/shots/`**（04:10:39 起，最終 bytes）：12 個 fixture（full、long-name、all-negative、cross-zero、all-zero、signed-top、heat-0、heat-1、early-previous-day、multiple-priority、tie、zero-priority）× Chromium／Firefox／WebKit × 320／1280 的七張圖，加上 E1 選第 1 個和最後一個方向後的截圖、320 的 KPI 與手機明細、390 的 2330 查詢、1280 的技術附註展開、390 的 B1 重疊點，共 755 張。390 只量測、不拍七張圖。
   - 用最終 bytes 逐張看過的：`full-webkit-320-B1`、`tie-firefox-1280-B1`、`all-negative-webkit-320-C1`、`cross-zero-chromium-1280-C1`、`all-negative-chromium-1280-D1`、`cross-zero-webkit-1280-D1`、`long-name-webkit-320-E1-selected-20`、`all-zero-chromium-320-G2`、`early-previous-day-webkit-320-kpi`、`full-webkit-390-query-2330`、`tie-firefox-320-mobile-detail`。
   - 03:56 第一次自截（`page-v3.mjs` 還是 `45cba3f9…`）時看過、後來同檔名已用最終 bytes 重拍的：`signed-top-webkit-1280-C1`、`all-negative-firefox-320-C1`、`full-webkit-1280-E1-selected-1`、`long-name-firefox-320-E1-selected-20`、`cross-zero-firefox-320-D1`、`all-zero-chromium-1280-D1`、`full-firefox-1280-F3`、`heat-0-webkit-320-F3`、`tie-webkit-320-B1`、`multiple-priority-chromium-1280-B1`、`zero-priority-firefox-320-G2`、`all-zero-webkit-1280-G2`。其中 C1、D1、E1、G2、B1 的代表圖我已用最終 bytes 重看，結論相同。
4. **數值量測**（`results.json`，108 組，全部是最終 bytes）：geometry.mjs 的字級、重疊、超出卡片；B1 編號與點座標是否一致；B1／C1／D1 每個 `[role=button]` 與圖例按鈕的短邊；C1／D1 數字框和點、線相交；G2 中央字和刻度相交；E1 選取 3 次後的碰撞與間距；在 390 用 touch、在 1280 用滑鼠，逐一點 B1／C1／D1 每個命中區中心與圖例按鈕（共 2,436 次）；2330 查詢。腳本：同目錄的 `followup-visual.mjs`、`d1-zero.mjs`、`extra.mjs`。

## 尚未驗證／界線

- 本輪只簽視覺與文案。完整本機兩輪矩陣與測試機要等主責實跑；**沒有**驗部署、HTTPS／登入、正式機。
- 本人實機（iPhone Safari／Mac Safari／Android Chrome）沒有驗。WebKit 是 Playwright 引擎，不等於真的 iOS Safari；真機的觸控校正可能讓 N2-01／N2-02 比較不明顯，但滑鼠點擊（桌機）在 Chromium／Firefox／WebKit 都重現了。
- 768、1024、1440、1920 寬度這輪沒有重拍（依指示不重做 16 fixture × 七卡）；這些寬度用主責矩陣的幾何斷言判斷。
- 主責的 `.tmp/imap-v32-matrix-accepted3.log` 在 04:14:11 最後一行是 `browserContext.newPage: Target page, context or browser has been closed`。我的自截在 04:10:39～04:17:40 同時開了三個引擎，**無法排除**兩邊互相搶資源；請主責重跑時避開，或自查原因。
- `page-v3-client.js` 目前是 untracked；commit 時要一起加入，不然 renderer 讀不到。這是發布清單問題，不是視覺問題。

## 下一輪簽字條件

N2-01～N2-04 修好（或由本人明確接受其中某項），並在最終 bytes 上給我：
- N2-01：`all-zero`、`all-negative`、`signed-top`、`cross-zero` 逐一點擊 D1 每個命中區中心與 0 分標記，三引擎都能讀到值的斷言結果；
- N2-02：`full` 在 390 點台積電／零壹那一點時，讀值的實際文字；
- N2-03／N2-04：C1（`full`、`all-negative`）與 G2（`all-zero`、`zero-priority`）三引擎 320／1280 的截圖。

我會用同一套腳本再量一次、看一次圖。
