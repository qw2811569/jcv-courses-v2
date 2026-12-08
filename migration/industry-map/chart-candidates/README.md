# IMAP 圖表候選稿

給本人以代號挑選的私人開發預覽；13 個位置、9 張實際資料圖、4 個不硬畫說明。沒有 PR、部署或正式管線修改。

- 分支：`feat/imap-charts-v3`；起點 `feat/imap-v2-release` 的 `6121ce1c8dd89ad3445e13da305d06fd48296602`。
- 入口：[index.html](index.html)。桌機整頁：[full-1280.png](full-1280.png)。
- 固定行情日期：**2026-10-08(Thu)**；發布包 `20261008-1830-8a3e4ffe`、判斷包 `2026-10-09-c`。不另取行情、不改判斷，既有資料的外部雙證沒有在這次重做。
- 模板正本：[lieflat-charts](https://github.com/larashero3-dotcom/lieflat-charts/tree/eace082a317b696c5570c25826a53a7fa113e984)，commit `eace082a317b696c5570c25826a53a7fa113e984`。下載於 worktree 外的新空暫存目錄；沒有在下載的倉庫內執行程式。
- 授權沿用 IMAP-R012 與既有 vendor README；不署名。

| 代號 | 圖名 | 這份資料怎麼編碼／不硬畫原因 | 桌機 | 390 寬 |
|---|---|---|---|---|
| A1 | L7 Brand Spectrum | 不硬畫：雙極特質與競品位置契約，無法表達八條股價門檻；卡內保留真實門檻清單。 | [圖](A1-L7-brand-spectrum.png) | [圖](A1-L7-brand-spectrum-390.png) |
| A2 | F11 Tick Gauge | 不硬畫：股價不是 0–100% 目標進度，且評分可為負；卡內保留真實門檻清單。 | [圖](A2-F11-tick-gauge.png) | [圖](A2-F11-tick-gauge-390.png) |
| B1 | F8 Plumb Scatter | 一點一方向，橫軸總分、縱軸估值空間；負估值空間空心，缺估值的昇達科留圖外。 | [圖](B1-F8-plumb-scatter.png) | [圖](B1-F8-plumb-scatter-390.png) |
| C1 | L2 Dot Cascade | 暗卡一點 1 分，總分前八名按分數遞增，越亮越突出；淨總分已含扣分。 | [圖](C1-L2-dot-cascade.png) | [圖](C1-L2-dot-cascade-390.png) |
| C2 | F5 Tick Rows | 每行一檔代表股，一刻 1 分、每五刻一點，按淨總分遞減。 | [圖](C2-F5-tick-rows.png) | [圖](C2-F5-tick-rows-390.png) |
| C3 | F1 Rung Bars | 每柱一檔代表股，一檔 1 分、從零起算，按淨總分比較前八名。 | [圖](C3-F1-rung-bars.png) | [圖](C3-F1-rung-bars-390.png) |
| D1 | F9 Rung Waterfall | 一檔 1 分；六項依序累加至緯創 54 分，兩個零分項仍在場。 | [圖](D1-F9-rung-waterfall.png) | [圖](D1-F9-rung-waterfall-390.png) |
| E1 | L20 Parallel Coordinates | 一線一方向跨六軸；估值軸 −20–20、其他軸 0–20，負值點空心，總分第一方向深藍。 | [圖](E1-L20-parallel-coordinates.png) | [圖](E1-L20-parallel-coordinates-390.png) |
| F1 | F10 Dot Heat | 不硬畫：原點面積＝非負工單量，36 格帶負號報酬會破壞 sqrt 的量契約。 | [圖](F1-F10-dot-heat.png) | [圖](F1-F10-dot-heat-390.png) |
| F2 | L4 Arc Matrix | 不硬畫：原圓面積＝非負帳戶量，百分點不能冒充帳戶、負值不能靠移零或刪掉。 | [圖](F2-L4-arc-matrix.png) | [圖](F2-L4-arc-matrix-390.png) |
| F3 | G10 Diverging Bar | 條長＝12 群的 20 日超額報酬（百分點），零線左右保留正負；負值淡藍。 | [圖](F3-G10-diverging-bar.png) | [圖](F3-G10-diverging-bar-390.png) |
| G1 | L14 Hundred Field | 一點 1 個百分點，5／10／85 點對應優先 1、追蹤 2、暫不列入 17；不是假造 100 個方向。 | [圖](G1-L14-hundred-field.png) | [圖](G1-L14-hundred-field-390.png) |
| G2 | F4 Tick Donut | 一刻 1 個百分點，100 刻順時針分成 5%／10%／85%，對回 20 個方向的席位。 | [圖](G2-F4-tick-donut.png) | [圖](G2-F4-tick-donut-390.png) |

## 資料與模板忠實度

- 排名原淨分：緯創 54、南亞 47、奇鋐 44、聯茂 39、華邦電 37、藥華藥 34、AES-KY 32、光聖 30。日期皆為 **2026-10-08(Thu)**。三張排名的旁注都明示南亞估值 −12、聯茂估值 −8；沒有把扣分前的正項當總分。
- 產業摘要直接解析 `v2-release/full/index.html` 既有 heat-cell 的原始 title；不改分群、排序或數字。12 群是發布包選定的 20 日前六與後六。每列 5／20／60 日原值保留在頁尾對照表與 `data-contract.json`。
- 超額報酬是供應商調整後總報酬差：上市各股對加權、上櫃各股對櫃買；產業群等權，單位為百分點。研究「總分」不等於已被證實的生意強度。
- 各卡保留正本 HTML 容器、對應的 `// ════` IIFE、核心輪廓、單位刻度與入場動效。`template-provenance.json` 記卡內標題、原卡／原程式區塊 hash、資料來源 hash 與適配記錄。
- `mono-tokens.js` 內容內聯；僅為避免 HTML 過早結束 script，把註解中的 `</script` 做 HTML 安全轉義，vendor 原檔仍 byte-identical。卡片／動畫仍遵循 Mono；配色統一為 R09 Porcelain 角色，線寬 ×1.8、透明度地板 .85。
- 必要適配：C1 使用一點 1 分並縮點距／點徑以容納 54 分；C2 容納八行；D1 將原財務起訖名稱與負項專用邏輯改為六個真實加分項；E1 從四軸展成六軸，hero 依原總分而不是演示資料的自訂公式。沒有新增圖型或混搭另一種幾何。
- B1 對照 L7／F11：只有 F8 可承載二維數值。C1／C2／C3 是同一份前八名的選型對照。D1 的累加資料不能用排名圖替代。E1 命中 skill §0.3.2 的同一實體跨 3–6 維例外。F3 是本人明確指定的 Glance 對照，F10／L4 因負值契約不適配。G1／G2 以 100% 構成單位分解，不改用分階段遞減的 L13。
- 只有一張暗卡 C1。原環境結構保留：斜導軌、每五單位標記、barcode 地板、累加連接線、軸頂／軸腳範圍、百點群間虛線與百刻表盤。

## Glance 依賴

只有 F3 使用模板原 CDN `https://cdn.jsdelivr.net/npm/echarts@6/dist/echarts.min.js`。實際解析 **ECharts 6.1.0**：

- 未壓縮檔：**1,121,883 bytes**（約 1.07 MiB）。
- 本機 gzip 測量：**368,202 bytes**（約 359.6 KiB）；不是瀏覽器實際傳輸量宣稱。
- SHA256：`b66b25aeb4df84e33199dc21694014d336d222cbd9deb0e5a7c14bd6aa0d0fd0`。
- 正式版須固定版本、自站提供並附第三方授權；本稿沒有下載此依賴入 repo 或部署。

詳見 `glance-dependency.json`。Inter 沿用既有發布包的自站字型，未複製第二份字型。

## 本機驗收與重現

- `browser-receipt.json`：1280 與 390 寬、13 卡各一張，共 26 卡圖；另 1280 全頁一張，**27 張截圖**，動畫播完後截圖。
- Playwright PASS：無 JavaScript 錯誤／請求失敗，兩個寬度無整頁橫向溢出；原 SVG title 的實際資料 hover 有完整日期；點擊重播仍是 19 個散點；reduced-motion 為 `none`。
- 幾何核對：B1 19 個有估值方向點；C1 317 個淨總分點；E1 20 條方向線、120 個六項軸點；G1 100 個占比點另有 3 個純環境核心點。
- vendor 8 個原檔 SHA256 全數符合來源，既有檔沒有覆寫；來源 manifest 位於 `render/vendor/lieflat/chart-candidates-source.json`。
- inline JavaScript 的 `node --check` PASS；`npm run check:frozen` 的同名腳本 PASS（105 檔）。
- retained `build-candidates.py` 在 worktree 內以 vendor 原檔重跑，HTML byte-identical。`render/charts.mjs`、`render/page-v2.mjs`、固定發布包與正式管線 git diff 為零。
- 雲端環境未操作；證據只涵蓋 **本機開發預覽**。沒有 PR、部署、正式驗收或作者獨立複審宣稱。
- 根磁碟：開工 `242G / Used 216G / Avail 26G / 90%`；交付前 `242G / Used 218G / Avail 24G / 91%`，均高於 20G 門檻。
- 推送前 GitHub native 讀回：repo private=true、webhooks=0；此分支無 `.github/` 工作流。

在 worktree 根目錄：

```bash
python3 migration/industry-map/chart-candidates/build-candidates.py
python3 -m http.server 8768 --bind 127.0.0.1
# 另一個 shell；沿用 P4 原 repo 已安裝的 Playwright，不安裝新依賴。
node migration/industry-map/chart-candidates/capture.mjs
```

用 C1、C2、C3 等代號挑選；未選定前不改正式 renderer。
