# 課堂投影美編 — 實作交付（Claude，2026-09-19）

實作方交付。**沒有 commit、沒有 push、沒有寫 `分享教材/`、沒有寫主稿、沒有碰 Podcast 檔、沒有派子代理。**
產生器只用 `--out` 寫到 `.tmp/course-ranking-closure/preview/`，`git status` 對
`分享教材/` 與 `奎叔完整備課-2026-09-15.html` 為空。最終生成由根代理整合。

驗證基準：主稿 `課堂主稿.json` sha256 `40c810260643fb16…`（mtime 09-19 17:54）。
**Codex 在我工作期間改過主稿兩次**（見 §6），最終版落地後必須重跑 §5 的量測。

---

## 1. 改了哪些檔

| 檔 | 動作 | 內容 |
|---|---|---|
| `docs/self-media/lecture/新手投資講座/deck-design.mjs` | **新增**（372 行） | 投影專用設計模組：版型分類器、段落標註、`DECK_CSS`、`assertDeckScoped()` |
| `docs/self-media/lecture/新手投資講座/build-course-materials.mjs` | 改 23 行 | import 模組；把 `DECK_CSS` 接到共用 css 字串尾端；`deck()` 內：議程列結構化、每頁掛版型 class、對內文做標註 |

沒有動主稿、沒有動任何 `check-*.mjs`（新增 `check-*` 會被
`check-run-all-wiring-mutation.mjs` 要求接進 `STEPS`，超出授權範圍）。
量測腳本全部住在 `.tmp/course-ranking-closure/`，不進 repo。

### 隔離怎麼被證明，而不是被宣稱

兩個互相獨立的錨點：

1. `assertDeckScoped()` 逐條 selector 走過 `DECK_CSS`（會拆開 `@media` 外殼），
   任何一條不是 `body.deck` 開頭就 throw。它掛在 `const css = ... + (assertDeckScoped() ? DECK_CSS : '')`，
   **每次 build 都跑**，不是我記得有做。
2. 產出物側：`preview/after-class.html` 與 `preview/private.html` 的 `<body class="">`，
   `lay-*` 出現 0 次；`<body class="deck">` 只在 `classroom.html`。
   把兩份 reading page 的 `<style>` 挖掉後跟已出貨版逐字比對，**差異只有 Codex 改的主稿內容**
   （例：`台積電25倍情境 +27.74% → +16.73%`），沒有一行是我造成的 markup。

---

## 2. 版型：七種，各自有內容理由

版型不是逐頁指定（主稿是 Codex 的檔，我不能寫），而是**從投影片本身的形狀推出來**的。

| 版型 | 觸發條件 | 頁 | 為什麼需要它 |
|---|---|---|---|
| `lay-agenda` | 第 1 頁 | 1 | 時間軸。時間與段落各自成欄，磚紅時間、髮絲線分隔 |
| `lay-brief` | 有插圖**且**有 `.flow` 因果鏈 | 4, 10 | 鏈條要橫向不斷行，所以文字欄拿寬度、圖退讓 |
| `lay-chain` | 有 `.flow` | 9, 23, 25, 28, 29 | 因果鏈當主角：上下髮絲線的軌道，步驟改成描邊而非填色塊 |
| `lay-matrix` | 內文有 `<table>` | 6 | 上方 coverage rail（全市場→分類組→人工方向→同窗口模型）＋左論述右比較表 |
| `lay-spec` | 有插圖 | 5, 11, 12–15, 22, 24 | 產品圖像配短論點。第一句是「這東西是什麼」，給它更重的字級 |
| `lay-ledger` | 內文出現 ≥3 個 `%` | 7, 8, 17, 18 | 一整頁在比數字。≥1400px 才切兩欄＋中間一條分欄線 |
| `lay-calc` | ≥2 段算式且佔全頁 ≥40% | 26 | 估值例題。窄行寬、放大數字 |
| `lay-note` | 其餘 | 16, 20, 30, 32 | 保留原本的閱讀欄，不強行套格子 |
| `lay-statement` | 純文字且 ≤60 字 | 2, 3, 19, 21, 27, 31 | 一句話 + 大量留白，垂直置中 |

修飾類（跟版型正交，不是第八種版型）：

- `has-calc`：整頁是一則算完的例題時，算式行再升一級字級。
- `p.calc`：算式行左側掛一道磚紅短劃。**掛在 margin 裡，佔 0 px 高度**——
  密集頁加不起任何垂直裝飾。全 deck 16 條。
- `p.link-line`：整段就是一個網址（課後兩個連結）→ 等寬字 + 磚紅豎線，
  讓後排拍照拍得到。全 deck 3 條。

標註是**只加 class**：`<p>` 標籤之間的字元原封重送，改不動任何數字、限定詞或出處。
而且只認**頂層** `<p>`——巢狀在 rail／欄位／表格裡的 `<p>` 是版面欄位不是散文
（第一版用平面 regex，結果在 coverage rail 中間插了一道磚紅劃）。

---

## 3. 風格來源與取捨

用戶指定：米色紙、黑色 pen-and-ink、少量磚紅註記、大量留白、輪廓與辨識產品所需結構、
避免裝飾性技術符號。兩份 skill 只取觀念，不取實作。

### 取了什麼

**`diagram-design`**

- §1「最高品質的動作通常是刪除」→ 我沒有新增任何圖像事實，只重新分配既有元素的位置與權重。
- §4 反模式表 → 直接當禁令執行：**不用陰影**（全 deck 零 `box-shadow`）、
  **不用 `rounded-2xl`**（半徑 0–2px）、**不用「三張等寬卡」當預設**（七種版型、寬度各異）、
  **不把重點色當訊號系統**。
- §5 focal rule「accent 只給 1–2 個元素」→ 磚紅在每一頁最多兩處：
  標題下的短劃 + 該頁唯一的判斷欄位（`.flow-step.watch` 虛線／算式短劃／網址豎線）。
  **數字本身一律留黑**，沒有把百分比染紅——那會讓重點色退化成裝飾。
- §5「邊框取代陰影」「hairline 分隔」→ 全部分隔用 `rgba(25,23,18,.09~.16)` 髮絲線。
- 「Store/State 用極低透明度填色」的節制配色觀念 → 轉成 `.flow-step` 描邊、
  `.out` 實心墨、`.watch` 磚紅虛線的三級語意。

**`guizang-ppt-skill`**

- Step 3.1 的版型庫觀念（Act Divider / Big Quote / Pipeline / A vs B / Lead Image + Side Text）
  → 對應到 `lay-statement` / `lay-chain` / `lay-ledger` / `lay-spec`。
- §3.0.5「主題節奏」的核心主張——**連續三頁同一種版面 = 視覺疲勞**——
  是我拒絕「所有頁都變同一套三卡格子」的依據。實際節奏：
  agenda → statement×2 → brief → spec → matrix → ledger×2 → chain → brief → spec×5 …
  最長連續同版型是 `lay-spec` 4 頁（12–15），但那四頁是四張個股卡，**同一種卡片正是內容要求的**。

### 沒取什麼，以及為什麼

| 沒取 | 原因 |
|---|---|
| WebGL 流體／點陣背景 | 用戶明令。而且 deck 是離線單檔，gate 用 `offline:true` 跑 |
| 瑞士風 IKB／檸檬黃／安全橙 | 用戶明令。這裡是米色紙＋墨＋磚紅 |
| guizang 的 `template.html` / `template-swiss.html` | 換 runtime 會砸掉鍵盤導覽、遊戲入口、sources、公開／私人隔離。我的初判在這一點上成立 |
| Instrument Serif / Geist / Geist Mono（diagram-design 的字體堆疊） | 需要 Google Fonts。deck 是離線單檔投影，字體抓不到會退化成系統預設。改用 `"Noto Serif TC","Songti TC",Georgia,serif` 當標題、原本的 system sans 當內文 |
| `primitive-sketchy`（手繪抖動濾鏡） | 插圖本身已經是 pen-and-ink 手繪；再加 SVG turbulence 是裝飾性技術符號 |
| diagram-design 的 §6 連接線六條鐵律 | 那是畫 SVG schematic 的規則。這裡的 `.flow` 是 HTML 排版元素，沒有 connector |
| 分頁重拆 | 32 頁標題是既有測試與 run-sheet 的錨點。一頁沒動 |

---

## 4. 反駁我自己的初判：密集頁會不會溢出

初判是「不需換 runtime、不需重拆頁、現有 figure 可以放大」。
**第三項在 1280×720 上是錯的，而且錯得很具體。**

### 先說一個量測陷阱

`check-deck-fits.mjs` 用的 `slack = clientHeight - scrollHeight`，在「放得下」的那一側
**恆等於 0**——32 頁 × 5 個尺寸全部印 0。它能抓溢出（負值），但完全量不到「還剩多少空間」。
拿它來回答「圖能不能放大」會得到「每頁都剛剛好」這個假答案。
我另外量 `innerHeight − body.getBoundingClientRect().height` 才看得到真實餘裕。

### 出貨版的真實餘裕（改動前）

| 尺寸 | 最緊的頁 | 餘裕 |
|---|---|---|
| 1920×1080 | 第 14 頁 | 172 px |
| 1024×768 | 第 10／11 頁 | 61 px |
| **1280×720** | **第 6、7、11 頁** | **0 px** |
| 1280×720 | 第 8、10 頁 | 7／10 px |
| 1280×720 | 第 4、12–15、22、24 頁 | 15 px |

**1280×720 沒有任何可以拿去放大圖的空間。** 把圖放大在那裡一定溢出。
我照初判做了一版，量出來就是這樣：

```
1280x720 第 5 頁 超出畫面 37px      1280x720 第 12–15 頁 各超出 60px
1280x720 第 6 頁 超出畫面 8px       1280x720 第 22、24 頁 各超出 60px
1280x720 第 7 頁 超出畫面 127px     1280x800 第 7 頁 超出 47px
1280x720 第 11 頁 超出畫面 67px     1440x900 第 7 頁 超出 32px
```

### 四個對應版型，不是縮字塞滿

1. **圖不是「放大」，是「用掉那一頁沒用到的垂直空間」，而且要有上限。**
   原本圖的高度純由欄寬決定（1100×733 的插圖在 544px 欄寬下永遠是 363px 高），
   1920 螢幕上還有 172–272px 垂直空間沒人用。
   改成 grid row `minmax(0,1fr)` + 圖 `max-height: calc(100dvh - 25.5rem)`。
   那個 `25.5rem` 不是猜的：報頭、標題、圖說、控制列是**固定像素成本**，不是畫面高度的比例，
   所以上限 = 畫面 − 固定成本。1080p 給 672px、720p 給 312px。

2. **文字密集頁靠欄寬，不靠字級。** 第 11／14 頁在 720p 仍溢出 16／33px，
   原因是**文字欄**太窄。把短畫面下的欄比從 1fr/1.05fr 改成 1.22fr/0.78fr：
   奇鋐那頁從十行折到八行，圖仍維持 312px。字級一格沒動
   （`FONT_FLOOR=18px` 的下限在 gate 裡，實際 20–29px）。

3. **報頭三行壓成一行。** 每頁省下 43px（102→59），這筆錢拿去付標題下那道磚紅短劃（+8px）。
   淨賺 35px／頁，所以密集頁反而比出貨版寬鬆。

4. **兩欄只在真的划算的寬度才開。** 我原本讓 ledger 在 ≥1180px 切兩欄，結果第 7 頁從
   386px 長到 534px——`break-inside:avoid` 沒有平衡三段長段落，而是把兩段疊進第一欄。
   改成 ≥1400px 才切，那裡才有 measure 撐得住 `break-inside:avoid`。
   `lay-chain` 的兩欄 grid 直接拿掉：那些頁在 1080p 有 400–500px 空著，兩欄一毫米高度都沒省，
   卻讓五步算式變成 row-major 的左右左右跳讀。改成把行寬收到 58ch 就解決了。

### 改動後（32 頁 × 5 個尺寸）

```
PASS: no overflow, no clipped flow step, font floors held
```

圖的實際變化（`object-fit:contain` 下，**畫出來的那張圖**，不是元素盒）：

| | 出貨版 | 改動後 |
|---|---|---|
| `lay-spec` @1920×1080 | 544×363 | **796×530**（+46% 高、面積 +114%） |
| `lay-spec` @1280×720 | 443×295 | 453×302 |
| `lay-brief` @1920×1080 | 544×362 | 544×362（**沒變**，見 §6 誠實邊界） |
| `lay-brief` @1280×720 | 443×295 | 442×294 |

順帶修掉一個只有用眼睛看才會發現的問題：圖原本用 `flex:1` 撐滿欄高，
`object-fit:contain` 讓**元素盒**是 544×647 而**畫面上的圖**只有 544×362，
圖說被推到圖下方 152px 的空白處。改成 `flex:0` + 寬度推導高度後，盒 == 圖，圖說貼在 10px 以內。

---

## 5. 量測怎麼跑的，以及它有沒有牙

```
node docs/self-media/lecture/新手投資講座/build-course-materials.mjs \
     --out /Users/chenkuichen/app/test/.tmp/course-ranking-closure/preview
node .tmp/course-ranking-closure/verify-preview.mjs <preview>/classroom.html
node .tmp/course-ranking-closure/painted.mjs        <preview>/classroom.html
```

`verify-preview.mjs` 複製 `check-deck-fits.mjs` 的全部斷言（渲染非零盒、不捲動、
`.slide-copy` 字級 ≥18px、頁數 ≥26）**加上** `check-flow-layout.mjs` 的 deck 半邊
（`.flow` 無橫向溢出、`.flow-step` 不裁切、字級 ≥13px、每步 ≤3.5 行），
跑 1024×768 / 1280×800 / 1440×900 / 1280×720 / 1920×1080。

**校準**：往第 12 頁注 40 段廢話，五個尺寸全部變紅（溢出 1869–1986px）。
所以上面那個 PASS 不是 `0 === 0` 免費拿到的。

**用眼睛看過的截圖**（`.tmp/course-ranking-closure/shots*/`）：
第 1、4、6、12、14、25、32 頁 @1920×1080，第 6、12、14 頁 @1280×720，第 12 頁 @375×812。
375px 那張第一次就抓到 bug：我的版型 selector 比 base stylesheet 的
`@media(max-width:600px)` 更具體，手機上兩欄沒收掉，內文被擠成 140px 的窄條、圖說被切掉。
已在 600px 以下用同等具體度的規則收回單欄。

---

## 6. 還需要實際瀏覽／由根代理接手的地方

1. **主稿還在動。** Codex 在我這一輪改了兩次，其中一次把第 6 頁重寫成含
   `<table class="candidate-compare">` 的結構（`selection-map` / `coverage-rail` /
   `selection-columns` / `selection-footnote` 四個 class 在 repo 裡**沒有任何 CSS**）。
   我補了 `lay-matrix` 版型接住它，1280×720 與 1920×1080 都已量過並看過。
   但**最終主稿落地後必須重跑 §5**——版型是從內容形狀推出來的，內容變了分類可能就變了。
   如果 Codex 還要加別的結構化區塊，`body.deck .slide-copy table` 那組通用規則會先接住，
   但 rail／欄位那種專屬 class 需要再補。

2. **`lay-brief`（第 4、10 頁）的插圖沒有變大。** 1920 上仍是 544×362。
   原因是那兩頁的 7 格／6 格因果鏈需要 1010px 才能不換行，文字欄吃掉寬度後圖就只剩 0.7fr。
   這是內容決定的取捨，不是我忘了做。**如果現場覺得那兩頁的圖太小，唯一的解法是讓鏈條折兩行**
   ——gate 允許（≤3.5 行／步），但「一條連續的鏈」的閱讀效果會變。這一題請奎叔在真投影機前決定。

3. **真投影機沒驗。** 上面全部是本機 Chrome 在固定 viewport 的版面量測。
   亮度、色溫（米色紙 `#f4eee1` 在投影機上會偏什麼）、後排看不看得清 0.62em 的
   coverage rail 說明字和 0.74em 的比較表，**只有到現場才知道**。
   建議優先在現場看：第 6 頁（表格最小字）、第 25 頁（八格鏈條）、第 32 頁（網址要拍得到）。

4. **字體 fallback。** 標題用 `"Noto Serif TC","Songti TC",Georgia,serif`。
   macOS 有；VM 上的 Linux checkout 若沒裝 Noto Serif TC 會退到 Georgia，
   中文再退到系統 sans——**不會壞版，但「pen-and-ink 襯線標題」這個風格會消失**。
   若在意，請根代理確認 VM 字體，或改成內嵌字體（會讓單檔再胖一截）。

5. **一條已知的標註誤判。** `p.calc` 的判準是「≤64 字 且（有運算子 或 ≥3 個多位數）」。
   第 6 頁 coverage rail 那種「60個分類組／市場×官方分類，34種名稱」已經被深度規則排除，
   但像「同一段20日窗口：巨有+66.89%、創意+9.03%、世芯−9.69%」這種**比較行**
   仍會拿到算式短劃（第 18 頁）。它不是算式，只是同樣「這一行全是數字」。
   我判斷可接受（短劃的語意是「數字在這裡」），但如果奎叔覺得干擾，
   把 `isCalcLine()` 的 `quantities>=3` 那一支拿掉即可，代價是第 15、18、25 頁各少一條標註。

6. **`has-calc` 的覆蓋範圍會隨主稿浮動。** 它要求「≥2 段算式且佔全頁 ≥40%」，
   所以 Codex 增刪一段敘述就可能讓某頁得到或失去升級字級。
   這是刻意的（版型跟著內容走），但代表**不能拿今天的分類表當契約**。

---

## 7. 檔案清單（`.tmp/course-ranking-closure/`，不進 git）

| 檔 | 用途 |
|---|---|
| `design-review.md` | 本檔 |
| `verify-preview.mjs` | fit + flow gate，可指向任何一份 classroom.html |
| `painted.mjs` | 量 `object-fit:contain` 下元素盒 vs 實際畫出來的圖 |
| `measure-headroom.mjs` / `measure2.mjs` / `diag.mjs` | 餘裕與逐層高度拆解（§4 的數字出處） |
| `shots.mjs` + `shots*/` | 截圖 |
| `preview/` | `--out` 產物，**不是出貨物** |
| `build-course-materials.mjs.bak` | 我動手前的 renderer，供根代理回滾或比對 |
