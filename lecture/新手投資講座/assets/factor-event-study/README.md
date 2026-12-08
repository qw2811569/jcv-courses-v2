# 轉、缺、漲、財：2026上半年事件三個月價格觀察

- `events-input.json`：先選事件再計算價格的凍結輸入。8例，每因子2例；不是全市場事件母體。
- `event-study-results.md`：可讀表格、因子樣本統計與原件連結。
- `event-study-results.json`：每例480筆合計日收盤／調整序列，包含基準、終點、最高最低、除權息、同股事件重疊標記。
- `event-raw/`：官方TWSE月行情及2026-01-01（星期四）至2026-09-18（星期五）除權息計算結果原始回應。
- `independent-arithmetic-receipt.json`：另一支獨立腳本重新解析原始資料，以Decimal直接價格比乘除權息因子，逐日交叉檢查480筆，並驗證統計。

## 重算

```sh
python3 build-event-study.py
python3 verify-event-study.py
```

兩支腳本以自身目錄尋找輸入，不依賴啟動目錄。已有原始檔直接讀取；缺檔時builder才向原官方URL請求。清除cache更新來源可能改變結果，應另存新版本。

基準是新聞日前一交易日收盤；終點是發布後三個日曆月當日或之前最後交易日。基準不是得知消息後可買到的價格。除權息參考價調整是可重算的比較指數，不等同精確的股息再投資總報酬。最高最低皆為每日收盤相對基準，不是盤中價格或可實現交易獲利。

同股窗口可能重疊、四因子可能重疊、新聞也可能是重述；不可把8事件當8次獨立交易，不能以本表證明「轉＞缺＞漲＞財」的普遍報酬排序。未調整價差同列，避免只挑有利口徑。行情第二源核對由另一研究者另存，算術receipt不取代其核對。

## 9/29 講座增補版

原 9/20 八例不覆寫。9/27 依新「轉」判準把 9/29 版的旺宏換成南亞，其餘 19 則保留，合計二十例、每格五例。旺宏舊 E01 來源憑證仍是 `event-source-receipts/E01.json`；南亞新版獨立放 `E01-929.json`。轉組只有南亞一例已見收入與部門獲利結構，其他四例是新方向的早期線索。`factors_at_event` 標出同一事件當時可核的其他因子；不是互斥分組，也不能把同一段股價算成多筆獨立績效。南亞是知道後續漲幅後選入，這份便利樣本不是全市場勝率。9/29 版二十例統一從**消息日收盤**起算，排除當天漲跌；同期對照證交所加權報酬指數 MFI94U，個股減大盤以百分點表示。舊 9/20 版的前一交易日基準不改。

```sh
python3 build-event-study.py --929
python3 verify-event-study.py --929
python3 review-event-prices-929.py
node ../../build-factor-929.mjs --write
node ../../build-factor-929.mjs --check
```

9/29 結果：`event-study-results-929.md`（事件逐列、統計與來源）、`event-study-results-929.json`（機器可讀）、`independent-arithmetic-receipt-929.json`（獨立重算）、`event-price-crosscheck-929.json`（FinMind 對 TWSE 基準／期末價；若重算日期，須重新執行交叉檢查）、`../../分享教材/factor-929.html`（課堂與課後頁）。第三方行情可能取自 TWSE 同一上游，因此價格交叉檢查不等於完全獨立原始資料。

9/29 簡報及課後頁另顯示每則消息日收盤後三個日曆月內的**最高調整後收盤漲幅**、發生日期、三個月期末變動，以及從該高點到期末的回撤。回撤公式為 `(100 + 期末漲幅) / (100 + 最高漲幅) - 1`，不是兩個漲幅直接相減。高點為事後標記，不能解讀為事前可知道的退場價；20 例是教學選例，不能據此推算全市場勝率。
圖上的日 K 也用相同的 TWSE 除權息參考價比例把除權息前 OHLC 還原；因此紅色最高點標記與調整後百分比使用同一價格基礎。E10、E14 的消息後連續一字漲停另列首個非一字交易日開盤供比較；開盤價是真實成交價，但不代表每位學員都能以該價成交。

華邦電 E17 的估值橋另按資訊公布時間排序：2026-05-05(Tue) [首季財報](https://www.winbond.com/hq/about-winbond/news-and-events/news/news00586.html?__locale=en) EPS 2.25 元、營收 382.53 億元；當天[法說](https://www.winbond.com/hq/about-winbond/investor/investor-conference/index.html)下午三點開始，98.8 元收盤只作觀察基準。2026-05-08(Fri) [4 月營收](https://www.winbond.com/hq/about-winbond/news-and-events/news/news00583.html?__locale=en) 192.45 億元先公布，2026-06-05(Fri) [5 月營收](https://www.winbond.com/hq/about-winbond/news-and-events/news/news00584.html?__locale=en) 200.01 億元公布後，兩月合計 392.46 億元，已超過首季整季。2026-08-06(Thu)才公布[第二季財報](https://www.winbond.com/hq/about-winbond/news-and-events/news/news00582.html?__locale=en) EPS 5.40 元；用它回算 6/22 的 222 元是事後檢討，不能倒灌為 6/22 當時已知的估值。

鴻海、廣達作為財報表外反例，行情 raw 存 `event-raw/TWSE-2317-202605..08.json` 與 `TWSE-2382-202605..08.json`，對照數字及來源在 `financial-counterexamples-929.json`；不計入二十例或四組統計。

Claude 兩輪反方審查原文與逐點修正紀錄在 `reviews/`。R2 的分數評的是修正前版本；R2 指出的上銀讀表錯誤和四項課堂呈現問題已改，公開頁以最後的 VM 讀回版本為準。
