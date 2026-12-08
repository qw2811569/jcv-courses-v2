# R79 華城（1519）股本生效日與模型覆核

日期：2026-09-20(Sun)  
範圍：覆核 R78 研究、已重產 R18 model、現行 score input；本輪只更新本 review，不改 canonical、主稿、HTML 或排名。

## 結論

347,468,929 股不是 9/19 才突然生效的事後資料。華城 2026 年盈餘轉增資的新股權利證書於 2026-08-26 上市，普通股新股於 **2026-09-04** 上市並取代權利證書；因此 2026-09-16(Wed) 收盤 706 元的估值日，應使用增資後 347,468,929 股。用 9/19 TWSE company-basics raw 作為唯一證據確實會有日期前視疑慮，但把公告的上市／替換日期補上後，這個疑慮解除。

R78 的新股數方向正確；R18 的 315,880,800 則是舊 denominator（官方公告原已發行數為 315,880,844，R18 又少 44 股）。沿用 R18 的營運橋、Q2 淨利率與 30 倍研究倍數；已重產的 R18 producer 以其實際輸入精算，canonical 顯示值再四捨五入：

- producer 未捨入輸入：Q2 淨利率 `1021.3 / 5455.7 = 18.7198709606%`；Q3／Q4／2027H1 營收分別 `5882.7`、`9108.675`、`11488.725` 百萬元
- producer 未捨入 EPS：14.2661404705
- canonical EPS：**14.27**
- producer 未捨入目標價：14.2661404705 × 30 = 427.9842141152 元
- canonical 目標價：**427.98 元**
- 9/16 收盤 706 元 upside：427.9842141152 / 706 − 1 = **−39.3790065%**；canonical：**−39.38%**

因此原 R18 的 −33.32% 應被修正為約 −39.38%，不是把模型升格為 40% 候選。我上一版 review 寫的 R78 精算值 14.2655458064／427.9663741911，是用 R78 raw 的 `1021252/5455671` 與較精細原始欄位計算；它不是已重產 R18 producer 的同一組輸入。兩者差異來自 producer 依 R18 既有 rounded 百萬元欄位 `1021.3/5455.7` 及 `8096.6×1.125`、`(4756.5+5455.7)×1.125` 重算，EPS 差 `0.0005946641`、目標價差 `0.0178399241` 元。下游 canonical 以 producer 為準；不得把兩套精度混成一個「沿同一公式」的數字。若只拿 R18 顯示的 15.69 EPS 按股數比例換算約 14.2636，也只是另一個顯示值近似，不能取代 producer。

## 股本生效證據

1. R76 TWSE company-basics raw：`docs/self-media/lecture/新手投資講座/完整備課網站驗收/2026-09-20-R76/research/raw/twse-company-basics-listed.json`，資料列出表日期 `1150919`，1519 實收資本額 3,474,689,290 元、已發行普通股 347,468,929 股。SHA-256：`bfa7949fece2942248568ffe1b174fd93fed6de3ec48e5698eab8a1cb606a22f`。
2. 華城官方投資人重大訊息頁：<https://www.fortune.com.tw/tw/Investor_news.aspx>。目前可讀到的 2026-07-10 除權息公告記載股票股利每股 1 元、除權交易日 2026-08-05、除權基準日 2026-08-11；這是增資流程的基準日，不等於新股上市日。**本輪未在官網頁面讀到列有 347,468,929 股與 9/4 上市的那則公告。**
3. 股本上市日期依 2026-08-31 的 MoneyDJ 公開資訊觀測站公告轉載（不是官網頁面直接讀值）：原股 315,880,844 股、新股 31,588,085 股；新股權利證書 2026-08-26 上市，普通股新股預定 **2026-09-04** 上市買賣，權利證書同日終止並轉換。公告並列增資後 347,468,929 股。來源：<https://www.moneydj.com/KMDJ/news/newsviewer.aspx?a=a36754f2-929a-45a8-9b33-2b692384a6b2>。
4. 2026-09-16 官方 TWSE 收盤 raw：`docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/raw/twse-20260916.json`，1519 close 706.00；SHA-256：`dd50d0643280c00a256a7f105782ad8f2a420afc659f4c9ad5caa242bb3389ff`。

所以 9/16 使用 347,468,929 並非把 9/19 snapshot 回填到歷史日，而是依 9/4 已上市的股本事件對齊估值日。若要讓資料鏈可重現，應將上市日／資本變更生效證據存入模型來源，而不是只引用 9/19 company-basics。

## 原模型與現行輸入的問題位置

### R18 model

已重產的 `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r18-unmodeled-directions-20260918.json` `models[ticker=1519]` 現為：

- `issued_shares: 347468929`
- `share_basis.effective_date: 2026-09-04(Fri)`
- producer 未捨入 EPS：`14.2661404705`；輸出 `eps: 14.27`
- producer 未捨入 target：`427.9842141152`；輸出 `target: 427.98`
- producer 未捨入 upside：`-39.3790064993%`；輸出 `upside: -39.38`

這是目前應採用的生成結果；R18 舊值 315880800／15.69／470.78／−33.32 只能保留為歷史 provenance。

### score input

現行 `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/direction-score-inputs.json` 的 1519 `valuation` 已同步寫：

- `baseUpsidePct: -39.38`
- `basis: 同窗EPS 14.27×30倍；增資後347,468,929股`
- source 指向修正後 R18 model，並保留 MoneyDJ 公告來源

它是實際計分消費端，目前與 R18 producer 的 rounded output 對齊；未四捨五入差異僅存在於 model row 內部計算，不應再以 R78 raw 精度覆寫 score input。

### build-latest-comparison.py

`proof-extension/build-latest-comparison.py` 目前只加入 3231、2344、3017、6213、6442、6274、6446、2345、6781、1560，沒有 1519 row；因此它不是本次 1519 -33.32% 的直接生成器。不可只改 `latest-comparison.json` 偽造修復。若未來要讓比較表涵蓋 1519，應明確新增讀取修正後 model row 的步驟並保存股本事件 source；這是後續整合項，不在本輪改動。

## 計算核對與邊界

已重產 R18 producer 的 2026Q3／Q4／2027H1 淨利率固定為 Q2 歸母淨利／營收 `18.7198709606%`（使用其既有 rounded 百萬元欄位），且 Q3 9 月、Q4、2027H1 營收含研究假設。347,468,929 只修正 denominator，不把訂單 backlog 直接變成收入，也不把 2026Q4 認列當成官方 guidance。這個股本修正已整合到 R18 model 與 score input；Q4 訂單到收入的未解證據缺口仍保留。

## 判定

- **可整合：** 9/4 新股上市後股本適用 9/16；已重產 R18 producer 的 EPS 14.2661404705、30 倍目標 427.9842141152、upside −39.3790065%，canonical 顯示為 14.27／427.98／−39.38%。
- **已核對下游：** `pipeline/direction-score-inputs.json` 的 1519 已同步 `baseUpsidePct: -39.38` 與同一股數 basis。
- **精度邊界：** R78 raw 精算 14.2655458064 是不同輸入精度的研究核對值；下游 canonical 不應混用，producer 輸出才是本輪權威。
- **本輪未改 canonical：** R18 model 與 score input 的改動是 parent 已完成的整合；本檔只記錄覆核結果。
- **待保留：** R78 的 Q4 delivery-to-recognition 缺 primary evidence；不可因股本日期已釐清而把條件橋升格為公司預估。
