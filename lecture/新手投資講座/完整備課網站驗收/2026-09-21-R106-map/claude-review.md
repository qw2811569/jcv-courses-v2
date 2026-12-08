# R106 南亞年度情境地圖 Claude 審查（2026-09-21(Mon)）

範圍：static-diff／content 審查 + 本機 headless 渲染。未改講稿／簡報／VM／地圖／排名，未 commit。**不是部署 GO。**

審的版本：`observer-view.mjs` md5 `5f62a5b98cbebf82cc14014dae9f27d0`（01:00:41 那版，已含 `role="region"` 與 `min-width:620px`）；`market-observer.html` sha256 `9b43bb6bf0d212ffef2244654862f9f70ef89293d5026c3211e9d703d95b89c3`。module 輸出與 html 內 `#nanya-annual-comparison` 區段 byte-identical（3330 bytes），全頁只有一個該 id，接在 score-slot 最後、`research-detail` 之前。

## 結論

初判成立：年度 EPS 情境與同窗模型分開、沒調分、可上公開地圖，表格比散文好讀。內容沒有偷換、沒有把目標價變成 2–3 月報酬、跟舊卡沒矛盾。**但呈現有三處必改**：手機上表格關鍵三欄看不到（root 的檢查量錯元素）、`.score-grid` 沒有 CSS、沒有 approval gate。改完再 build 一次即可，不需重審內容。

## 逐筆核對（全對）

- 三份 html sha256 與 `external-earnings.json` 相符；`observer-view.mjs` 讀檔時重算 hash、對 `1303`／`2026-09-18(Fri)`／`238` 三個基準都 throw。
- 算術重算：`350/238−1 = 47.0588%`、`290/238−1 = 21.8487%`、`24.18/17.47−1 = 38.4087%`；`13.38`／`13.37` 寫成「約13.4元」合理。日期星期重算：09-03 Thu、09-16 Wed、09-17 Thu、09-18 Fri、09-08 Tue 全對。
- 引述對來源：非凡 `ustv-20260903.txt:287`「預估EPS為13.38元、24.18元，目標價由300元大幅上調至350元」具名摩根大通；四季線上 `:121` 同組數字；時報 `nstock-20260917.txt:23` 13.37／17.47／290，全文只寫「法人」；`:25`「M7、M8正洽談大筆訂單，最快第四季開始供應」也是法人。卡片把 M7/M8 歸給「時報引述法人」，正確。
- 公司數字對 `r92-nanya-forward/1303-202608-revenue.txt`：`:27-28` 滿載、調漲、59.8%；`:33`「營業額增加8.8億元(量差+1.1，價差+7.7)」；`:35-37` 調漲 CCL／銅箔／玻纖布售價、生產線滿載。卡片文字沒有超出原件。
- **滿載 ≠ 缺貨**：卡片寫「滿載是供給訊號，仍要搭配交期與訂單判斷缺貨」，跟分數表 缺=8 的扣分理由「未列南亞未交訂單與交期」同一口徑。時報原文只講「加工費調漲」「高階銅箔產出速度較慢」，沒講缺貨，卡片也沒講。守住。
- **目標價 ≠ 2–3 月報酬**：欄名是「對238元價差」不是「報酬」；正文「報導未列到價期限」；details「年度EPS、第四季營運進度、股價到價時間分別追蹤」。守住（但見建議 5，問題在擺放位置不在字句）。
- **跟舊卡一致**：地圖上既有 r92 卡寫「2026-09-09(Wed)新聞引述永豐投顧把目標價上調至350元…9月2日報導的摩根大通目標也為350元。接著要核對支撐350元的獲利、倍數與達價期限」；新卡「摩根大通350元目標已有2026、2027年度EPS線索；永豐另一份350元目標仍缺對應EPS」正好接上，R105 我指的「兩家 350 只補到一家」已採納。舊 r90 卡「尚缺四季盈利與同窗口倍數，維持未進優先名單」、分數表「缺同窗估值」也沒被新卡推翻。
- builder 的洩漏 regex（`/Users/`、`source_hashes` 等）對新區段通過；新卡沒有印本機路徑或 raw hash。

## 必改（呈現）

### 1. 手機上表格關鍵三欄看不到，root 的檢查量錯元素

實測（playwright chromium，`.tmp/r106-map/nanya-375.png`、`nanya-390.png`）：

| viewport | `.table-wrap` clientWidth | scrollWidth | 首屏可見欄 |
|---|---:|---:|---|
| 375 | 275 | 620 | 媒體引述對象、2026全年EPS |
| 390 | 290 | 620 | 同上 |
| 1280 | 1132 | 1132 | 五欄全見 |

375px 只看到兩欄；**2027 EPS、外部目標、價差這三欄（卡片的重點）藏在橫向捲動後面**，畫面上沒有任何可見提示（`aria-label` 螢幕閱讀器才聽得到；截圖裡沒有捲動條、沒有截斷陰影）。

root 的 `preview-browser.json` 印 `sectionOverflow:false`，因為 `browser.mjs` 量的是 `section.scrollWidth > section.clientWidth`。`.table-wrap` 是 `overflow-x:auto`，把溢出吃掉了，section 永遠不溢出——這個斷言對「表格內容看不看得到」零鑑別力。要量就量 wrap：`wrap.scrollWidth <= wrap.clientWidth`，並斷言五個 `th` 文字在 375px 首屏 `getBoundingClientRect().right <= innerWidth`。

**修法**：不要自創 `table-wrap` + inline style，直接用既有慣例（`r103-financial-pb/observer-policy.mjs` 就是這樣寫）：

- `<div class="score-table-wrap"><table class="score-table">`
- 每個 `<td data-label="2027全年EPS">…`

`SCORE_CSS` 在 `≤760px` 會把 `.score-table` 改成每家一張卡、`td` 變成「標籤｜值」兩欄、`thead` 隱藏、第一格當標題。五欄全部直排可見，不用捲。改完刪掉 `style="overflow-x:auto;max-width:100%"` 與 `min-width:620px`。

### 2. `.score-grid` 沒有任何 CSS

全頁 `<style>` 內 `.score-grid` 0 hits（有的是 `.score-card-grid`）。實測 `display:block`，三張 `.score-card` 在 1280px 各佔全寬 1132px、`y` 相鄰（15465→15626→15788，高 161），邊框貼在一起（見 `nanya-1280.png`）；手機也是零間距直排。改成 `class="score-card-grid"`：桌機兩欄、`≤760px` 一欄，`gap:16px`，跟 r93 卡同款。

### 3. 沒有 approval gate，EPS 數值沒被釘住

其他接進 builder 的 view 都先讀 approval 檔：r103 `approval.status !== 'APPROVED_FOR_OBSERVER'` 就 throw，r97 同款；r103 還把關鍵數值 exact-equality 釘死（`baseUpsidePct !== 4.3194…`）。`observer-view.mjs` 只釘 1303／日期／238 與三份 html 的 hash，**`external-earnings.json` 本身沒被 hash、`eps_2027`／`target` 沒被釘**——改成 30 也照樣渲染，`status` 欄位也沒人讀。r105 目錄裡沒有 `approval.json`／`adoption.json`。

**修法**：加 `approval.json`（status + `external-earnings.json` sha256），view 開頭讀它，status 不對或 hash 不符就 throw；或至少像 r103 把 `13.38/24.18/350/13.37/17.47/290` 逐值 assert。

## 建議改（字句，不擋）

4. 「相差38.41%」→「高出38.41%」。38.41 是以 17.47 為分母；反向算是 −27.75%。「相差」讓讀者不知道誰除誰。
5. 「報導未列到價期限」後面補半句「也不是本季或兩三個月的預期報酬」。字句本身沒錯，問題是卡片掛在 eyebrow「十月至十二月研究地圖」底下、跟 Q4 催化分數同一區，掃讀的人看到 `+47.06%` 會當成 Q4 空間。
6. 「原本同期間的四季模型與分數維持分開比較」→「同窗四季估值仍待補；分數不變」。同一頁分數表寫「缺同窗估值／同窗估值待補」，r92 `STATUS.md` 也寫「可作內部敏感度；尚非正式估值」。「四季模型」在公開頁會讓人以為已經有一個正式模型在對比。
7. 只記錄不改：同頁個股表南亞收盤 221.5（底稿截至 2026-09-15）、兩張南亞卡用 238（2026-09-18）。兩處都有標日期，是 R92 起就存在的狀態，不是 R106 造成。

## 對 root 未採納「Q3 必須明顯高於 Q2」與 8.21 試算：同意不列硬門檻

理由，比我上一輪多兩點：

- 8.21 是我的減法（13.38 − 5.17），不是券商數字，上一輪已標。
- **Q2 的 3.37 含一次性**：四季線上 `4gtv-20260916.txt:118`「加上處分轉投資收益豐厚，使得第二季單季EPS達3.37元」。拿含處分利益的 Q2 當基準要求 Q3 超過，等於把一次性算進 run-rate 門檻，root 說「全年預估不足以推出單季分配」是對的，而且這裡還有口徑問題。
- 摩根大通 13.38 是歸母、含不含一次性、有沒有把處分利益剔除，三篇媒體都沒寫，減法兩邊口徑對不齊。
- 卡片沒把我的算術印上公開地圖，比印上去保守，這是對的取捨。root 換成「第三季營業利益及轉投資貢獻」當 Q4 追蹤點，跟會計科目對得上，比我的 EPS run-rate 好驗。

保留一點，不擋：`catalyst-evidence.md` 可留一行內部備忘「若 H2 要到 8.21，平均每季 4.105，較 Q2 3.37 高 21.8%；我方算術、口徑未對齊、不上地圖」。Q3 財報（約 11 月中）出來若單季 ≤ 3.4，13.38 全年就要 Q4 ≥ 4.8，那時就知道該追問哪一組。這是給 root 自己用的錨點，不是給讀者的結論。

## 復現指令

```sh
# 量 wrap 而不是 section
node -e '
const {chromium}=require("playwright");const path=require("path");
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:375,height:800}});
await p.goto("file://"+path.resolve("docs/self-media/lecture/新手投資講座/分享教材/market-observer.html"));
console.log(await p.evaluate(()=>{const s=document.querySelector("#nanya-annual-comparison");const w=s.querySelector(".table-wrap,.score-table-wrap");
return {wrapClient:w.clientWidth,wrapScroll:w.scrollWidth,gridDisplay:getComputedStyle(s.querySelector(".score-grid,.score-card-grid")).display,
thVisible:[...s.querySelectorAll("th")].map(t=>t.getBoundingClientRect().right<=innerWidth)}}));await b.close();})()'
```

目前輸出：`wrapClient:275, wrapScroll:620, gridDisplay:"block", thVisible:[true,true,false,false,false]`。改完三項後應為 wrap 不溢出（或 thead 隱藏改直排）、`gridDisplay:"grid"`。

截圖：`.tmp/r106-map/nanya-375.png`、`nanya-390.png`、`nanya-1280.png`（我自己看過：375 只見兩欄；1280 三張卡邊框相貼）。

## 補記（01:05 重驗）

寫審查期間兩檔又被改：`observer-view.mjs` md5 變 `0f96e7628a674979ba250dc1ffc590fe`、html sha256 開頭變 `e0afe7ac531a0082`。重跑：`#nanya-annual-comparison` 區段仍與 module 輸出 verbatim 一致；375px `wrapClient:275 / wrapScroll:620`、`thVisible:[true,true,false,false,false]`、`gridDisplay:"block"`、`td[data-label]` 0 個、r105 目錄仍無 approval 檔。**必改 1–3 對現版全部仍成立**，內容核對結論不變。截圖 `.tmp/r106-map/nanya-v2-375.png`、`nanya-v2-1280.png`。
