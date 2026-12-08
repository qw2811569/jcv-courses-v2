# R56 · root renderer / D7 接線 獨立反證審查 — Claude

**模型**：Opus 5（`claude-opus-5`）
**日期**：2026-09-19
**方法**：對 `.tmp/course-r56-reading/preview/private.html` 的**隔離副本**做 mutation，import root 的 gate 原檔（唯讀 import，未修改）。沒有改 canonical、沒有 build、沒有與 root 併跑全套。
**沙箱**：`.tmp/course-r56-reading/renderer-probe/`，`private.html` 與 `pristine.html` 皆為真實檔（非 symlink），跑完還原後 sha256 前 20 碼 `f5147bff17a7f8f9948c` 兩者相同。
**被測**：`reading-diagrams.mjs`、`check-reading-diagrams.mjs`、`check-deck-diagram-scale.mjs` 的 D7 接線、`build-course-materials.mjs:138` 的插入位置。

> **邊界**：preview 由 master `455233d2…` 建出，我最後定稿是 `c18f5820…`——**preview 比現行主稿舊三批編輯**。所以本文驗的是 **renderer 與 gate 的鑑別力**，不是我最後那批文字的呈現。那要 root 重建後才驗得到。

---

## 0 · 結論

**接線正確、幾何斷言有真牙、三個真實鑑別力缺口。** 沒有一個是阻擋級，但第 3-1 條會讓「價格標尺整條消失」變成全綠。

---

## 1 · 先確認基準線與方法有效

| 項 | 結果 |
|---|---|
| M0 未突變 | **GREEN**（三輪都是綠基準線；基準線紅會讓每支 mutant 都像被殺） |
| 每支 mutant 先驗檔案真的變了 | 是，未套用者標 `NOT_APPLIED` 不計入 |
| 跑完還原 | `private.html` sha == `pristine.html` sha |

---

## 2 · 有牙的部分（KILLED，而且是被它該負責的那條斷言殺的）

| mutant | 動作 | 結果 | 翻紅的斷言 |
|---|---|---|---|
| MC2 | 閱讀版 `.walk-overview{grid-template-columns:94.5fr 5.5fr}` → `80fr` | **KILLED** | `overview proportions drifted` |
| MC3 | 同上，改最後一個 `94.5fr` | **KILLED** | `overview proportions drifted` |
| MB2 | 閱讀版 `.mark-real{left:61%}` → `49%` | **KILLED** | `price dot position changed` |
| MB3 | 閱讀版 `.mark-high{left:89.667%}` → `69.667%` | **KILLED** | `price dot position changed` |
| ME | 把 `#valuation-diagrams` 包進關閉的 `<details>` | **KILLED** | `must not hide figures inside research details` |
| MJ | 全寬度隱藏 `.seg-fill` / `.mark-dot` | **KILLED** | `bars not visible` |

**比例與點位的綁定是真的。** MC2/MC3 證明閱讀版的 `fr` 一旦與主稿數字脫鉤就翻紅；MB2/MB3 證明四個價格點的 `left:%` 綁在 `value/300`。ME 證明 root 宣稱的「不藏在 details 裡」是可反證的，不是口頭承諾。

### 2-1 · 我自己第一輪測錯，更正

我第一輪的 MC 報 SURVIVED，結論是「比例檢查沒有牙」。**那是我的 targeting 錯誤，不是缺陷。** 建出來的頁面裡 `94.5fr` 出現**兩次**（`body.deck` 一份、`body:not(.deck) .reading-diagram` 一份），我沒有加 `/g` 也沒有指定 scope，改到的是投影那一份——閱讀版的比例根本沒被動到，所以當然綠。第二輪用完整 selector 字串定位、並加 `split().length-1 !== 1` 的唯一性斷言後，兩支都 KILLED。

同一個教訓在 `reading-diagrams.mjs` 的設計上剛好相反地成立：它把 `SELECTION_CSS` 整份 re-scope，所以**每一條規則都有兩份**。這是刻意的（投影與閱讀共用同一份幾何來源），但也代表任何針對這些數字的檢查都必須指明 scope，否則會像我一樣量錯邊。

---

## 3 · 鑑別力缺口（SURVIVED）

### 3-1 · 價格標尺的四個點可以整組消失，gate 全綠 ⭐

| mutant | 動作 | 結果 |
|---|---|---|
| MA | `class="ruler-mark` → `class="ruler-markZ`（改名，仍在頁上） | **SURVIVED** |
| MH | 把四個 `<span class="ruler-mark …>…</span>` **整組刪掉**（Δ −755 bytes） | **SURVIVED** |

**根因**是 `check-reading-diagrams.mjs` 的這一段：

```js
marks:[...root.querySelectorAll('.ruler-mark')].map(...)
...
for(const mark of data.marks){ ... }
```

`data.marks` 變成 `[]` 時，`for…of` 跑零次——**零覆蓋長得跟全部通過一模一樣**。而 §2 證明過的 MB2/MB3 之所以有牙，前提正是那四個元素還在。所以這條斷言的鑑別力**綁在元素存在**，而元素存在本身沒有人守。

同一份 repo 的 `qualifier-terms.mjs` 檔頭已經把這個 class 寫過一次（R44：range pattern 從沒命中過，「零覆蓋長得跟全部通過一樣」）。這是同一個 semantic class 從新的門走回來。

**建議**（root 決定）：在 `assert.equal(data.cards,2)` 旁邊加兩條數量斷言——

```js
assert.equal(data.marks.length,4,tag+' price ruler must render four marks');
assert.ok(data.bars.length>=2,tag+' overview must render its segments');
assert.ok(data.labels.length>0,tag+' no labels measured');
```

期望值最好**從主稿推導**（`val-pe.slide[2]` 的 `class="ruler-mark` 出現次數＝4、`.walk-overview` 內的 `seg-fill`＝2），不要在 gate 裡寫死 4——寫死就又多一份宣告。

附帶：`data.labels.every(...)` 與 `data.bars.every(...)` 在空陣列上都回傳 `true`，是同一個形狀。`bars` 空時碰巧會在 `data.bars[0].width` 炸掉（MG 就是這樣被殺的，訊息是 `Cannot read properties of undefined`）——**那是靠 TypeError 意外守住的，不是設計出來的守門。**

### 3-2 · `visibility:hidden` 看不見

| mutant | 動作 | 結果 |
|---|---|---|
| MF | 注入 `#valuation-diagrams{visibility:hidden}` | **SURVIVED** |

`hidden` 只查 `root.closest('details:not([open]))`，其餘幾何靠 `getBoundingClientRect()`——而 `visibility:hidden` 的元素**rect 照樣是原尺寸**。`display:none` 會被 `bars height>=16` 抓到（MJ 證實），`visibility:hidden` 不會。

**建議**：把可見性改用 `node.checkVisibility({checkVisibilityCSS:true})`，或至少對 `#valuation-diagrams` 本身加一條。本 repo 已經有過一模一樣的教訓（關閉的 `<details>` 子樹仍有 rect，要用 `checkVisibility()` 才分得出 0/20 與 20/20）。

### 3-3 · 375px 那一輪幾乎沒有幾何斷言——已用對照組證明 ⭐

gate 的幾何全部包在 `if(width>650)` 裡。我用**同一個缺陷、只改作用範圍**做對照：

| mutant | 動作 | 結果 |
|---|---|---|
| MI | `@media(max-width:650px){ 隱藏 .seg-fill/.mark-dot }` | **SURVIVED** |
| MJ | 同樣的隱藏，**不限寬度** | **KILLED**（`bars not visible`） |
| MK | `@media(max-width:650px){ .seg-fill{height:1px} .mark-dot{width:1px} }` | **SURVIVED** |

**同一個壞法，只發生在手機上就量不到。** 375 那一輪目前只證明四件事：section 存在、兩張卡在、不在關閉的 details 裡、標籤沒有超出閱讀區、能連到試算器。它**分不出「手機刻意改清單模式」與「手機上塌掉」**——這正是 R55 final-review 的 R-4 已經記過的邊界，現在原封不動地出現在新 gate 上。

**建議**：手機不需要沿用桌機的絕對幾何，但要有**它自己的**下限，例如 375 下斷言每個 `.ruler-mark` 的 `height>=24`、`.seg-key` 可見且 `width>0`，或明文在 gate 檔頭寫「375 只驗存在與不遮擋，幾何不驗」——寫下來的邊界才不會被下一輪誤讀成已驗。

---

## 4 · 其他觀察（不是缺口，但值得記）

**4-1 · `assert.equal(data.cards,2)` 實際上很難跑到。** MD（刪掉 price-ruler 那張卡）確實 KILLED，但翻紅的是 `locator.evaluate: TypeError: Cannot read properties of null (reading 'getBoundingClientRect')`——因為 `rect(root.querySelector('.ruler-track'))` 先炸了。fail-closed 沒錯，但**訊息指不到真正的原因**。把 `track` 改成可選（`const t=root.querySelector('.ruler-track'); track:t?rect(t):null`）再由斷言處理，才會印出 `must contain both diagrams`。

**4-2 · CSS re-scope 目前沒有漏。** `reading-diagrams.mjs` 用 `replaceAll('body.deck', 'body:not(.deck) .reading-diagram')`。我把 `SELECTION_CSS` 去註解後切成 top-level 區塊逐塊檢查：**87 個區塊，87 個都含 `body.deck`，0 個未被 scope**。也就是今天沒有任何規則會洩到閱讀頁的全域。但**這是一個沒有 gate 的不變式**：任何人在 `SELECTION_CSS` 裡加一條不帶 `body.deck` 的規則，它就會原封不動地套到整個私人頁／課後包。加一條 4 行的靜態斷言就能守住。

**4-3 · `<h2>` 改寫只認裸標籤。** `readingDiagrams()` 用 `.replace(/<h2>/g,'<h3>').replace(/<\/h2>/g,'</h3>')`。今天 val-pe 的 slide[0]/slide[2] 都是裸 `<h2>`，沒問題。但只要有人寫成 `<h2 class="…">`，**開標籤不會被換、閉標籤會**，變成 `<h2 …>…</h3>`。建議 `/<h2(\s[^>]*)?>/g`。

**4-4 · `matches.length !== 1` 是好設計。** 兩張圖各自要求「主稿 val-pe 的 slide 裡剛好一張」，多了少了都 throw。這擋掉了「複製第二份數字」這個 R56 最想避免的事，而且是在 build 期就擋。

**4-5 · 插入位置正確。** `build-course-materials.mjs:138` 的順序是 `.stage-only`（永遠展開）→ `readingDiagrams(...)` → `<details class="after-class-detail">`（預設收合）。圖解在收合層**之外**，root 說的「不藏 details」屬實，且 ME 證明它可反證。

**4-6 · D7 接線。** `try{ await checkReadingDiagrams(...) }catch(error){ bad('D7',error.message) }` 併進既有 `check-deck-diagram-scale.mjs`，不新增 runner 項數（符合「工具存在≠工具會跑」）。缺點是 **infra 失敗與內容失敗共用 D7 一個代號**：檔案不存在、瀏覽器啟動失敗都會印成 D7，讀的人分不出是「圖錯了」還是「沒量到」。建議在訊息前綴分開，例如 `D7-infra` / `D7-content`。

---

## 5 · 我沒有驗的

1. **沒有驗我最後那批文字**（preview 是 `455233d2…`，現行主稿 `c18f5820…`）。
2. **沒有 build、沒有跑全套 runner、沒有動 canonical**。`check-valuation-units.mjs` 本輪雖然 PASS，讀的是**舊的建出檔**，不能當成我的編輯已驗。
3. **沒有真投影機、沒有 Windows 字型、沒有真人彩排。**
4. **只測 `private.html` 一份**（after-class 同樣走 `reading(false)`，同一段 `readingDiagrams()`，但我沒有另外跑；D7 接線本身是兩份都跑）。
5. **`768px` 那一輪我沒有單獨做對照**，root 說 768 曾抓到標籤外溢並已修，我沒有復驗那個修法。

---

## 6 · 給 root 的三條，按我認為的優先序

1. **加數量斷言**（§3-1）：`marks.length`、`bars.length`、`labels.length`，期望值從主稿推導。**這一條最值得做**——目前刪掉整條價格標尺是全綠的。
2. **可見性改 `checkVisibility()`**（§3-2）。
3. **375 那一輪要嘛給它自己的下限，要嘛在檔頭寫明不驗幾何**（§3-3）。

§4 的四點（track 可選、`<h2>` regex、SELECTION_CSS scope 斷言、D7 訊息分流）是清理，不阻擋。

---

# 附錄 A · root 修完 gate 後的獨立複驗（第二輪）

**時間**：2026-09-19，root 通知 gate 完成後
**被測**：`check-reading-diagrams.mjs`（已更新版）
**素材**：`preview/` 由**定稿主稿重建**，`source-manifest.json` 的 `master_sha256` = `c18f5820f82ecfccf77597f00d1b17b7d233cd6690551fe13c22248834fe9a19`，與 canonical 逐字相符——所以這一輪驗的是**最終文字＋最終 gate**，不再有上一輪那個「preview 比主稿舊」的落差。
**範圍**：`private.html` ＋ `after-class.html`，各 1280／768／375，共 6 個 page load／輪。
**方法**：隔離副本（`renderer-probe/`，真實檔非 symlink），canonical 只讀不改。跑完兩份副本 sha 與 pristine 相同（`b9b5bc90eba9773d` / `dd5019e6479bb013`）。

## A-1 · 結果：上一輪所有存活的 mutant 全部翻紅

| mutant | 動作 | 上一輪 | 這一輪 | 翻紅的斷言 |
|---|---|---|---|---|
| M0 | 無 | GREEN | **GREEN** | —（基準線綠，前提成立） |
| MA | `class="ruler-mark` → `ruler-markZ` | SURVIVED | **KILLED** | `price marks missing` |
| MH | 四個 `.ruler-mark` 整組刪掉（Δ −1,510） | SURVIVED | **KILLED** | `price marks missing` |
| MF | `#valuation-diagrams{visibility:hidden}` | SURVIVED | **KILLED** | `diagrams must be visible` |
| MI（藏 **dot**，僅 <650px） | `@media(max-width:650px){.mark-dot{display:none}}` | SURVIVED | **KILLED**，而且是在 **375px** 抓到 | `375px price dot not visible` |
| MK（縮 **dot**，僅 <650px） | 同上改 `width/height:1px` | SURVIVED | **KILLED**，**375px** | `375px price dot not visible` |

**新加的三支，全部 KILLED：**

| mutant | 動作 | 結果 | 翻紅的斷言 |
|---|---|---|---|
| MN | `#valuation-diagrams{opacity:0}` | **KILLED** | `diagrams must be visible`（`checkOpacity:true` 生效） |
| ML | `class="seg-num"` → `seg-numZ` | **KILLED** | `diagram labels missing` |
| MM | `@media(max-width:650px){seg-num,mark-num{font-size:12px}}` | **KILLED**，**375px** | `375px labels must be readable` |

**上一輪 §3-3 的對照組結論已經失效，這是好事。** 那時 MI／MK 只作用在手機就量不到；現在同樣的兩支在 375px 被抓到，**手機那一輪從「只證明存在」變成有幾何與字級的牙**。

## A-2 · 唯一存活的 mutant：`MI_hide_BARS_below650` — 這不是缺口

```
SURVIVED   MI_hide_BARS_below650   Δ+186
```

我要講清楚它為什麼存活，因為「存活」很容易被讀成「gate 沒抓到」。**它是 no-op mutant（效果冗餘），不是漏網。**

證據兩條，一條讀 CSS、一條量渲染：

1. 建出來的頁面裡本來就有這條規則（在 `@media(max-width:650px)` 內）：
   `body:not(.deck) .reading-diagram .walk-bar .seg-fill{display:none}`
2. 未突變的基準線在 375px 實測 `.walk-overview .seg-fill` 的寬度與可見性是 `[[0,false],[0,false]]`。

也就是說：**手機版本來就把長條藏起來走清單模式，我那支 mutant 再藏一次，畫面一個像素都沒變。** 沒有改變輸出的擾動，本來就不該被任何 gate 抓到——抓到反而是誤報。

root 事前的預測（「MI 若只藏 mobile bars 屬預期，但藏 dot 必死」）**兩半都被實測證實**。

**但要留一條邊界**：手機上長條的比例因此**沒有任何斷言**（它不存在，沒東西可斷言）。手機版的可讀性改由**標籤**承擔——MM 證明了 `seg-num`／`mark-num` 在 375px 有 15px 下限的牙。建議把這句寫進 gate 檔頭：*375px 走清單模式，比例不驗、由標籤字級與 dot 尺寸承擔；bars 的幾何只在 >650px 有效。* 寫下來的邊界才不會在下一輪被誤讀成「手機已驗比例」。

## A-3 · 實測可讀性數字（讀 canonical 的 preview 副本，未改）

| 檔 | 寬 | 圖解內最小可見葉節點 | <15px 葉節點 | `seg-num` | `.mark-dot` 寬 | 橫向捲動 |
|---|---:|---|---:|---|---:|---|
| private | 1280 | **14.40px**（`0元`） | 2 / 38 | 18,18,18,18,18 | 14,14,14,14 | 無 |
| private | 768 | 14.40px（`0元`） | 2 / 38 | 全 18px | 全 14px | 無 |
| private | 375 | **14.24px**（`× 稅後保留 76%`） | 8 / 34 | **全 18px** | 全 14px | 無 |
| after-class | 1280／768／375 | 同上（逐格相同） | 同上 | 全 18px | 全 14px | 無 |

**root 的修法確認有效**：`seg-num` 在三個斷點都是 **18px**（你說原本手機是 14.76px），`.mark-dot` 三個斷點都是 14px（門檻 10px）。三個寬度都沒有橫向捲動。

**殘餘、不阻擋、但要記下來**：gate 的 15px 字級下限只覆蓋 `.seg-num,.mark-num,.mark-why` 三個 class，圖解裡還有別的文字葉節點低於 15px——

- 1280／768：**2 個 14.40px**，內容是價格尺的端點標籤 `0元`（與 `300元`）。
- 375：**8 個 <15px**，最小 14.24px，是第三步的算式行（`× 稅後保留 76%`）。

這與 R55 final-review 的 R-1 是**同一個 semantic class**（主簡報 32/32 頁都有 <16px 葉節點，最小 12px）。所以它不是本輪新引入的缺陷，是同一條線還沒關完。若要關，判準應該是「圖解內**所有**可見文字葉節點 ≥ 14px（或選定的下限）」，而不是列舉三個 class——列舉會讓未來新增的標籤 class 預設不受檢查。

參照值：閱讀頁本文（`.bodycopy p` / `.stage-only p`）的最小字級是 **14px**（private 530 段、after-class 318 段）。所以圖解標籤 18px **比周圍本文大**，不會讀成小字附註。

## A-4 · 正文內容複核（定稿文字是否真的進了兩份成品）

對兩份 HTML 逐串比對，15 條全數符合預期：

- **定稿措辭都在**：三層定義 ×2、條件席定義 ×2、「連核心那一列的每股獲利也是預估出來的」、val-pe 開場照念、「9月……都是我的研究假設」、「第四季假設比第三季再多8%」、ext6 五維判準、ext7 0 分新定義、ext13「本輪還沒建同窗模型」。
- **該刪的都不在**：`speaker-cue` **0 次**、舊七畫面的「核心／條件席的順位與下一段籌碼」**0 次**、「先用營收倒推每股獲利」**0 次**、「我們不是先喊一個價格、再回頭找理由」**0 次**。

**兩條在 after-class 為 0，是正確的**，我先講免得被讀成失敗：`extensions[30]` 是 `audience:private`、`coach` 只在 `privatePage` 渲染，本來就不該出現在公開課後包。

### A-4-1 · 一個內容面的真實發現：講師指令語會出現在學生看的課後包

`build-course-materials.mjs:138` 對 `stageHtml` 的處理是：私人頁標題叫「台上口條」，公開頁**同一段內容**改標題叫「這一段的重點」。所以 `stageHtml` 裡寫給講師的話，學生也會讀到。

在 `after-class.html` 實測：`照念` **8 次**、`台上` **14 次**、`必翻` **3 次**、`超時` 1 次、`停損` 1 次、`分桌老師` 12 次。

**這是既有狀況，不是我這輪造成的**——R56 之前的 `stageHtml` 就有 `照念` ×5、`台上` ×6、`必翻` ×3、`超時` ×1。但我這輪**新增了 3 處**（`開場照念`、`接圖 #24，逐格照念`、`這一句一定要補上`），讓公開包多了三句對學生沒有意義的舞台指令。

`build-course-materials.mjs:166` 的私有內容防漏只擋 `speaker-cue` / `講師控時備忘` / `pen-game-ops` / `kuishu-notes` 這幾類，**沒有擋 stageHtml 的講師語**。

處置建議（歸 root 與你決定，我沒有單方面改）：
1. 最小改動：把我新增那三句的用語改成對兩種讀者都成立的說法（例如「開場照念：」→「這一段的走法：」），不動既有 5 處。
2. 或者承認這是刻意的——課後包本來就想讓學員看到老師怎麼帶——那就把它寫進 decision，免得下一輪有人當缺陷來修。

我傾向 (1) 只修我新增的三句，因為既有那 5 處已經隨 R47／R55 出貨並回讀過，動它要重跑一輪比對，這一輪沒有那個授權。

## A-5 · 這一輪我沒有驗的

1. **沒有 build、沒有跑全套 runner、沒有動 canonical。** 所有量測都在 `renderer-probe/` 的副本上。
2. **沒有 `classroom.html`（投影）那一側的複驗**——D7 只接閱讀頁兩份，投影的 A–D 類斷言不在本輪範圍。
3. **沒有真投影機、沒有 Windows／Linux 字型、沒有真人彩排。** 上面每個 px 都是本機 Chrome 的 computed value。
4. **`assertDeckScoped` 我沒有獨立反證**（你提到已接上）。我上一輪用靜態方式量過 `SELECTION_CSS` 87/87 區塊都帶 `body.deck`；那條不變式現在有 gate 了，但我沒有對它下 mutant。**要補就補這一支**：加一條不帶 `body.deck` 的規則，看它會不會紅。
5. **`h2 attrs preserve` 沒有反證**（你提到已修）。同樣可以一支 mutant 收掉：把 slide 的 `<h2>` 改成 `<h2 class="x">`，看閱讀版標題是否仍正確變成 `<h3>`。

§A-4-1 的講師指令語、§A-3 的 14.24px 殘餘，兩條都不阻擋發布，但都該在你按下發布前知道。
