# R83 consumer 截圖短報告

日期：2026-09-20(Sun)，Chrome `1280x720`。

## Capture 修正

`.tmp/course-visual-refresh/capture.mjs` 已修正為：

- classroom 逐頁切換後等待所有 `img.decode()`，不再用初始 hidden 狀態判斷。
- private 使用實際 `奎叔完整備課-2026-09-15.html`，依實際 hash 開啟；memory 使用 `#map-hbm`，cooling 使用 `#map-cooling`。
- private 圖片改用精確 `data-figure-asset` selector，不以文字猜圖。
- `details` 會先展開，找不到或 decode 失敗會明確寫入 receipt，不隱藏失敗。
- after-class 另以 `#map-hbm` 截 memory，重現原先 private memory 不可見問題。

## 實際結果

Receipt：`完整備課網站驗收/2026-09-20-R83/screenshots/capture-receipt.json`。

- classroom 找到 9 個含產業圖的投影片頁：5、7、14、15、16、17、18、19、39；其中 memory/server 各出現兩頁，七種圖均有實際 consumer 截圖。
- private 七張全部找到並成功 decode：memory、cooling、network、human-ai、materials、power、server。
- after-class `#map-hbm` memory 成功找到、decode、截圖，尺寸 `910×489.55`，右界 `1095 < 1280`。
- private memory 截圖已實看：NOR、DRAM、HBM、GPU／ASIC、共同中介層標籤均完整，沒有裁切或 timeout。
- classroom 七張實圖均完整落在右欄；圖內標籤未被裁切。network 的 inset、cooling 的循環箭頭與 memory 的四組標籤在投影截圖仍可辨識。
- server 本輪已是 final build 輸出，截圖保留於 `slide-14.png`、`slide-39.png` 與 `private-server.png`。

## 截圖位置

- classroom：`完整備課網站驗收/2026-09-20-R83/screenshots/slide-5.png`、`slide-7.png`、`slide-14.png`、`slide-15.png`、`slide-16.png`、`slide-17.png`、`slide-18.png`、`slide-19.png`、`slide-39.png`
- private：同目錄 `private-memory.png`、`private-cooling.png`、`private-network.png`、`private-human-ai.png`、`private-materials.png`、`private-power.png`、`private-server.png`
- after-class：`after-class-memory.png`

本輪只改 capture script 與驗收輸出，未改 source、builder 或正式 consumer。
