# 9/29 萬海手機遊戲：六輪史料與成交價收據

## 使用邊界

這是 2615 萬海自 2020-09-25(Fri) 至 2021-07-30(Fri) 的歷史復盤。每輪在**消息日收盤後**作決策，隔一個證交所交易日按**開盤價**成交；該日收盤標記持倉。當天開盤、最高、最低、收盤及其後的走勢，均不放進決策前畫面。最後一輪於 2021-07-21(Wed) 成交，結局跳至 2021-07-30(Fri) 收盤標記，之間不接受交易。

手機遊戲進行中僅顯示匿名的 `information.playHeadline`／`playBody` 與當輪 `reveal.playText`；公司名、年份、原新聞標題、來源網址、完整揭曉及歷史 K 線都在 `finished` 後開放。匿名文案保留因子判斷所需事實，但不提前露出可直接搜尋的專屬數字。

股價源為[臺灣證券交易所 STOCK_DAY](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210701&stockNo=2615)，查詢時 `stockNo=2615`，`date=YYYYMM01`。2020-09 至 2021-07 共 11 個月請求均回 `stat: OK`、標題含「2615 萬海」。表中的西元日期與星期由 `109/..`、`110/..` 轉換，星期以日期函式核對，沒有手算 epoch。這些是**未調整成交價**；[萬海除權息公告](https://goodinfo.tw/tw/StockAnnounceDetail.asp?CLAIM_TIME=2021%2F08%2F09+14%3A57%3A44&STOCK_ID=2615)列 2021-09-07(Tue) 才除權息，因此本遊戲所有價格早於該日，可直接比較。

| 輪次 | 當時可得消息 | 消息日收盤（決策可知） | 下一交易日成交開盤 | 當日標記收盤 | TWSE 月資料 |
| --- | --- | ---: | ---: | ---: | --- |
| 1 | 2020-09-25(Fri) 09:00:59 | 2020-09-25(Fri) 20.45 | 2020-09-28(Mon) 20.60 | 2020-09-28(Mon) 21.65 | [2020-09](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20200901&stockNo=2615) |
| 2 | 2020-12-29(Tue) 17:55 | 2020-12-29(Tue) 49.35 | 2020-12-30(Wed) 50.40 | 2020-12-30(Wed) 50.10 | [2020-12](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20201201&stockNo=2615) |
| 3 | 2021-01-25(Mon) 14:50:37 | 2021-01-25(Mon) 45.65 | 2021-01-26(Tue) 46.00 | 2021-01-26(Tue) 45.60 | [2021-01](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210101&stockNo=2615) |
| 4 | 2021-03-22(Mon) 18:56 | 2021-03-22(Mon) 54.50 | 2021-03-23(Tue) 54.90 | 2021-03-23(Tue) 51.70 | [2021-03](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210301&stockNo=2615) |
| 5 | 2021-05-11(Tue) 19:32 | 2021-05-11(Tue) 98.70 | 2021-05-12(Wed) 93.80 | 2021-05-12(Wed) 88.90 | [2021-05](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210501&stockNo=2615) |
| 6 | 2021-07-20(Tue) 10:51 | 2021-07-20(Tue) 260.50 | 2021-07-21(Wed) 270.50 | 2021-07-21(Wed) 238.50 | [2021-07](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210701&stockNo=2615) |

最終標記：2021-07-30(Fri) 收盤 **223.50 元**，同見 [2021-07 TWSE 原始表](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210701&stockNo=2615)。次級獨立交叉：[中央社 2020-12-29 報導](https://www.cna.com.tw/news/afe/202012290291.aspx)亦列當日萬海收 49.35 元；[理財周刊 2021-05-12 市場報導](https://www.moneyweekly.com.tw/ArticleData/Info/Article/60138)記載航運三雄跌停，與第五輪 88.90 元方向一致；[MoneyDJ 2021-07-21 市場報導](https://www.moneydj.com/kmdj/news/newsviewer.aspx?a=d3a436e0-f699-4be5-b645-d112401317e0)記載萬海收盤跌逾 8%，與第六輪方向相符。後兩篇僅作**方向**交叉，精確開收盤數字仍以 TWSE 為準。

## 完整日線收據與結局展示邊界

[`ohlc-2615.json`](./ohlc-2615.json) 是 2020-09-25(Fri) 至 2021-07-30(Fri) 共 **205 個證交所交易日**的完整 OHLC 與成交股數。每筆 `volumeShares` 對應原始表「成交股數」，不是「張數」；`weekday` 由西元日期函式產生。每月原始回應的 `stat`、標題及納入筆數亦收在 JSON `source.months`，可逐筆重抓。以下為 11 份官方原始資料收據：

| TWSE 月資料 | 納入日線筆數 |
| --- | ---: |
| [2020-09](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20200901&stockNo=2615) | 4 |
| [2020-10](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20201001&stockNo=2615) | 19 |
| [2020-11](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20201101&stockNo=2615) | 21 |
| [2020-12](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20201201&stockNo=2615) | 23 |
| [2021-01](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210101&stockNo=2615) | 20 |
| [2021-02](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210201&stockNo=2615) | 13 |
| [2021-03](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210301&stockNo=2615) | 22 |
| [2021-04](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210401&stockNo=2615) | 19 |
| [2021-05](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210501&stockNo=2615) | 21 |
| [2021-06](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210601&stockNo=2615) | 21 |
| [2021-07](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20210701&stockNo=2615) | 22 |

已核對 205 筆日期嚴格遞增、無重複、星期與日期相符，且每筆 `low ≤ open/close ≤ high`、成交股數不為負。六輪參考收盤、下一日成交開盤與標記收盤共 18 個價位，以及最終收盤 223.50 元，皆與日線逐項一致。這份**完整未來走勢只能在 `finished` 後提供**；等待室與六輪決策、結算畫面都不能包含未來日線或此 JSON 的公開路徑。

## 每輪消息原件與因子

1. **2020-09-25(Fri) 09:00:59，新航線與運價。** [MoneyDJ 當時採訪](https://www.moneydj.com/kmdj/news/newsviewer.aspx?a=e6321771-30fa-4904-a3f7-5cc36a84d23b)報導萬海 6、7 月恢復投入美西線、上半年北美線營收占比約 5.2%，並報導美西及其他航線運價上升。新航線是服務業的新產品訊號；當時沒有航線別獲利原件，**轉只標待驗**。
2. **2020-12-29(Tue) 17:55，缺與漲。** [中央社當日採訪](https://www.cna.com.tw/news/afe/202012290291.aspx)記錄缺人、缺船、缺櫃及上海出口集裝箱運價指數上升，也記錄萬海當日爆量震盪。這是產業運能與航線報價的證據，沒有把指數漲幅誤當萬海每航次收入漲幅。
3. **2021-01-25(Mon)，萬海已公告造櫃與購船。** [公開資訊觀測站造櫃重訊由 MoneyDJ 於 14:50 轉載](https://www.moneydj.com/kmdj/news/newsviewer.aspx?a=%7Ba777205a-bdd0-4456-a97b-5c41276109fe%7D)，明載 5 萬 TEU 貨櫃；[萬海 17:03:07 購船保證重訊由 Goodinfo 轉載](https://goodinfo.tw/tw/StockAnnounceDetail.asp?CLAIM_TIME=2021%2F01%2F25+17%3A03%3A07&STOCK_ID=2615&SUBJECT=%E6%9C%AC%E5%85%AC%E5%8F%B8%E4%BE%9D%E6%93%9A%E5%85%AC%E9%96%8B%E7%99%BC%E8%A1%8C%E5%85%AC%E5%8F%B8%E8%B3%87%E9%87%91%E8%B2%B8%E8%88%87%E5%8F%8A%E8%83%8C%E6%9B%B8%E4%BF%9D%E8%AD%89%E8%99%95%E7%90%86%E6%BA%96%E5%89%87%E7%AC%AC%E4%BA%8C%E5%8D%81%E4%BA%94%E6%A2%9D%E7%AC%AC%E4%B8%80%E9%A0%85%E7%AC%AC%E5%9B%9B%E6%AC%BE%E8%A6%8F%E5%AE%9A%E5%85%AC%E5%91%8A)明言子公司購船依合約需母公司保證。[自由時報 2021-01-26(Tue) 05:30 晨報](https://ec.ltn.com.tw/article/paper/1428038)明說萬海「昨日公告」訂購 12 艘船、5 萬 TEU 貨櫃。故在 2021-01-25(Mon) 收盤後決策、2021-01-26(Tue) 開盤成交才符合首次可得時間；[2021-01-27(Wed) 17:58 鉅亨報導](https://gfemobile.cnyes.com/news/id/4563626)及[18:34 自由時報報導](https://ec.ltn.com.tw/amp/article/breakingnews/3424336)是正式簽約後續，不能拿來當 1/28 首次可交易消息。新船預計 2022 年才陸續交付；[Taipei Times 直接訪問萬海發言人](https://www.taipeitimes.com/News/biz/archives/2021/01/27/2003751264)亦說明短缺及貨櫃交期。
4. **2021-03-22(Mon) 18:56，財報。** [中央社當日董事會財報報導](https://www.cna.com.tw/news/afe/202103220261.aspx)載 2020 年 EPS 5.10 元、稅後淨利約 113.17 億元、第四季 EPS 3.50 元，也記錄萬海三月中擴增美國線班次。[萬海 2020 年永續報告原件](https://esg.wanhai.com/wanhai/public/uploads/files/84ec6f5237d702d203f3e86208d1a7f4.pdf)核對全年淨利。整體獲利已入報表；財報沒有單列新航線的淨利。
5. **2021-05-11(Tue) 19:32，財報再驗。** [中央社公司公告報導](https://www.cna.com.tw/news/afe/202105110333.aspx)載第一季淨利約 146.92 億元、EPS 6.62 元及購船造櫃。下一交易日台灣大盤亦因疫情急跌；[當日市場報導](https://www.moneyweekly.com.tw/ArticleData/Info/Article/60138)可核。不能說財報使萬海股價下跌。
6. **2021-07-20(Tue) 10:51，誤導訊息辨識。** [股東會現場報導](https://ec.ltn.com.tw/article/breakingnews/3609284)記錄市場傳歐美政府要「打壓運價」、萬海總經理對反壟斷措施的澄清，並載公司上半年美洲線營收占比近四成、缺船缺櫃。[交通部次日彙整](https://www1.xkm.com.tw/nc/motc/2021/20210721/20210721%E4%BA%A4%E9%80%9A%E9%83%A8%E4%BB%8A%E6%97%A5%E9%87%8D%E9%BB%9E%E6%96%B0%E8%81%9E.pdf)亦記美洲線占比、2020 年投入美西線及 2021 年首開美東線。遊戲問句「美國行政命令已設定海運基本運價上限」**是依當時傳聞改寫的課堂題目，不是當年報導的逐字標題**。[美國 Executive Order 14036 原文 §5(o)](https://www.govinfo.gov/content/pkg/FR-2021-07-14/pdf/FR-2021-07-14.pdf)聚焦不合理滯期與延滯費及競爭執法，並無基本運價上限；故該改寫命題可判 `fake`。行政監管本身仍是真事。

## 四因子核對與誠實限制

本課定義是「轉＝新產品或新客戶帶來新獲利；缺＝合格供應不夠；漲＝同樣東西賣比較貴；財＝這些真的進報表」。萬海案例的**缺、漲、財**有同窗來源；**轉有新航線服務與美洲線營收占比上升，總經理也說新航線布局帶來正面營收及獲利結果，但財報未單列航線獲利**。所以 `scenario.json` 把轉標成「待驗／獲利歸因未單列」，不能向學員宣稱四格均已完成會計級驗證。[萬海 2021 年公司報告](https://esg.wanhai.com/wanhai/public/uploads/files/a822cc0fd7f20608bf82312b81c9845c.pdf)可回看美洲新航線及產品組合，但它是**事後**資料，只在結局揭曉，不能提早放入前幾輪。

價格提供的是同一股票在事件前後的**歷史觀察值**，不證明該新聞單獨造成價格漲跌。以下五段均按 TWSE 各月原始表的**收盤至收盤**計算；其中 [2020-10](https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=20201001&stockNo=2615) 已核對，其餘月份來源見上表。

| 區間 | 收盤價變化 | 漲跌幅約 |
| --- | ---: | ---: |
| 2020-10-05(Mon) 至 2020-12-31(Thu) | 22.85 → 52.90 | +131.5% |
| 2020-12-31(Thu) 至 2021-01-29(Fri) | 52.90 → 42.80 | −19.1% |
| 2021-01-29(Fri) 至 2021-05-11(Tue) | 42.80 → 98.70 | +130.6% |
| 2021-05-11(Tue) 至 2021-07-01(Thu) | 98.70 → 336.00 | +240.4% |
| 2021-07-01(Thu) 至 2021-07-30(Fri) | 336.00 → 223.50 | −33.5% |

這張完整路徑表只供**教師結局檢討**，不能在早期回合畫出未來 K 線。
