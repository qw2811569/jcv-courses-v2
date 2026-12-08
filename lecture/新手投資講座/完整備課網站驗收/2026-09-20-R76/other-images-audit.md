# R76 產業圖以外插圖目視盤點

範圍：只讀現行 `分享教材/classroom.html` 與 `分享教材/after-class.html`，並以 `分享教材/source-manifest.json`、`assets/industry-ink/display/` 及原始 PNG/JPG 實際開圖核對。已排除 R74 七張產業圖（server、network、cooling、memory、materials、power、human-ai）。未改主稿、HTML 或圖檔。

## 實際引用

兩份 HTML 都是 inline data URI，沒有把舊檔名直接留在 HTML。`source-manifest.json` 的非產業圖實際資產為：

- `game-four-stages-r74.png` → `display/game-four-stages-r74.jpg`。
- `events-candles-e01` 至 `e08` → 各自 `display/events-candles-e0x.jpg`。
- `candles-nanya`、`candles-innolux`、`candles-winbond`、`candles-w-bottom` → 各自 display JPG。
- 手機比較頁實際嵌入三張照片：`iphone-original-apple.jpg`、`iphone15.jpg`、`iphone-16-pro-support.png`；`phone-lineup.jpg` 是 authored wrapper／合成來源，沒有直接作為 HTML 的單一 `<img>`。

目前兩份 HTML 搜尋不到 `cooling.png`、`materials.png`、`power.png`、`server.png`、`network.png`、`human-ai.png`、`memory.png` 等舊圖檔名；未見舊圖殘留在實際 inline payload 的 source manifest。

## 目視結果與具體問題

### 1. 手機照片：需列為視覺風險

實際開啟的三個 HTML payload 對應原始圖如下：

- `iphone-original-apple.jpg`：畫面同時有兩支初代 iPhone，左支較小、右支較大。現行 deck CSS 以裁切方式取左側，因此成品可用，但原始資產本身不是「單一產品圖」，縮放或改版面時容易露出右側第二支。
- `iphone15.jpg`：原始圖同時包含一支背面與一支正面 iPhone 15，並非單一手機；目前 CSS 顯示合成裁切區，存在露出第二支的風險。
- `iphone-16-pro-support.png`：原始官方圖含多支背面與一支正面手機，現行 CSS 裁切右側正面；白底且清楚，但也不是單一產品圖。

三張都是真實照片／官方產品圖來源，保留符合目前需求；具體修正方向是把「CSS 裁切依賴」在素材 manifest 或頁面 caption 明示，並在未來改版時重新檢查裁切框。不要把目前顯示結果誤稱為三張單一手機原圖。

### 2. 遊戲四階段圖：可用，文字稍密但沒有空白或無標籤問題

`game-four-stages-r74.png` 實際開圖可看到四個背景階段、真實 K 線與成交量、5/11 財報公告黑色標記，以及 3/30、4/24–4/27、6/10 的日期與價格標籤。標籤均有連線或箭頭；沒有無字紅引線，也沒有舊版空白圖。右上「高檔換手／派籌觀察」區的文字接近頂部，但仍可讀，屬投影縮小時的次要密度風險。

### 3. 事件 K 線八張：資料完整，標籤密度是主要視覺問題

`events-candles-e01`～`e08` 均為有真實日 K、量、完整日期（含 weekday）與新聞／交易標記的圖，沒有空白或 placeholder。目視重點：

- `events-candles-e06.jpg`（華邦電）：右上三列買入／賣出標籤垂直距離小，紅框與連線集中在同一區；縮到手機寬度時最容易互撞。
- `events-candles-e05.jpg`（群創）：左上新聞日期及右上兩列交易標籤同時存在，頂部留白被吃掉；投影仍可讀，但不是乾淨留白。
- 其餘 e01/e02/e03/e04/e07/e08：標記與價格區可辨，未見像 e05/e06 一樣明顯重疊；仍屬資訊量高的教學圖，不應再加字。

這些是真實 K 線與標記，應保留；若要修視覺，優先只調 e05/e06 的標籤避讓位置，不重畫資料或刪除事件。

### 4. 籌碼／W 底四張：可用，標示清楚

`candles-nanya.png`、`candles-innolux.png`、`candles-winbond.png` 有日期交易箭頭；`candles-w-bottom.png` 有兩隻腳、頸線與日期，均為真實 K 線／成交量。紅色交易標記都有文字，W 底圖的兩個圓圈和頸線標記可辨，未見空圖或舊版素描殘留。上方日期標籤仍偏大，但與 K 線分離，優先級低於 e05/e06。

## 估值小教室與流程圖

估值小教室的 `profit-walk`、`quarter-sum`、`price-ruler` 以及 `flow` 是 HTML/CSS 文字流程元件，不是獨立 raster 插圖；兩份現行 HTML 都有實際節點與數字，沒有 `<img>` 空槽。這次未把它們誤算成缺圖。視覺上屬正文密度檢查範圍，與非產業圖片的素材殘留問題不同。

## 結論

目前沒有發現舊產業圖直接被 classroom／after-class 引用，也沒有空白或無標籤紅引線的非產業 raster 圖。具體應交給整合者處理的是：手機三張實際來源都是多機合照／多機官方圖，現行顯示依賴 CSS 裁切；事件圖中 e05、e06 的頂部標籤密度最高。真實 K 線、遊戲圖與手機素材本身應保留，不需以 AI 或重繪替換。
