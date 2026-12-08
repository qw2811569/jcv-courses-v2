# R76 七張產業圖：來源、成品與圖文最後複核

查核日：2026-09-20(Sun)。本輪只讀課堂主稿、圖片 manifest、R76 receipt 與三個本機成品，並以原尺寸逐張目視七張 PNG；沒有重建或修改主稿、HTML 與圖片。

## 結論

七張 R76 圖都已進入本機三個實際消費路徑，且內嵌 JPEG bytes 與 `display/display-manifest.json` 完全相同：

- 備課：`奎叔完整備課-2026-09-15.html`
- 簡報：`分享教材/classroom.html`
- 課後包：`分享教材/after-class.html`

三個成品都沒有命中 `network/materials/memory/server/human-ai/cooling/power` 的舊版、R74 或未帶版本檔案雜湊。七張的標籤都可讀，沒有孤立且無法解釋的朱紅引線；主要圖說也都能在畫面找到對應物件。

有兩個具體缺口：`power-r76` 的 alt 比畫面多宣稱了「接到伺服器抽屜」；`current-materials-manifest.json` 的 current SHA 已指向含 R76 圖的本機備課頁，但狀態文字仍稱它是 R75。這不影響本機圖片 bytes 正確，卻會影響無障礙文字與版本判讀。

## 消費覆蓋與 bytes

下表是每個成品中，內嵌 JPEG 的 SHA-256 等於 R76 display 檔的出現次數。不是只查 alt 或檔名。

| R76 圖 | 備課 | 簡報 | 課後包 | display JPEG SHA-256 |
|---|---:|---:|---:|---|
| `network-r76` | 1 | 1 | 1 | `9dec79f63f9706cf4c47d89bc6eb0521c829189f8d4fbead188e554d2e691153` |
| `materials-r76` | 1 | 1 | 1 | `6ebe88e3bf74692fbc320aa82d7d5cbf9914e5f7b6eb0761947e5dd53f6992eb` |
| `memory-r76` | 1 | 2 | 1 | `f47a366a3e52970b0f5af4909721b628bc38a88bb7d7ae5394c7112a2bffcb69` |
| `server-r76` | 2 | 2 | 2 | `7f563cc47f47633067f520bd3a6e6a93fe8b62eac75630e90ad2bfa397543967` |
| `human-ai-r76` | 1 | 1 | 1 | `7656437738eae633fc6732ca344eab355256e61c25fafd7ddfd532213fa379be` |
| `cooling-r76` | 1 | 1 | 1 | `48d0462525a489020323e85808faa42b79b105861806096663dbf1b779f083ee` |
| `power-r76` | 1 | 1 | 1 | `5932ef3c996e5d29262f7539b450129061b6f2727f1121b1abb0e4ac3b14abe5` |

`image-revision-receipt.json`、`assets/industry-ink/image-manifest.json` 與實際 PNG 的七筆 SHA-256 全數一致；`display/display-manifest.json` 的七筆 `source_sha256` 也都回指相同 PNG，實際 display JPEG SHA-256 再與三個成品內嵌 bytes 相符。

課堂主稿中，這七類 figure 全部只引用 `*-r76.png`；沒有引用同類的舊 `*.png`、`*-r74*.png`。來源位置涵蓋主段、投影片與課後 extension，不是只有一個總覽頁換圖。

## 逐圖目視與圖文對照

### `network-r76.png`

- 圖上三根朱紅引線都有文字：交換器、光模組、光纖；落點分別是交換器機身、插入的模組與纜線。
- `800G 交換器` 沒有再寫成「800G 光交換器」。主稿 alt 的兩排埠、光模組、光纖與左右機櫃均可見。
- 沒有孤立紅線或舊版素描混入。

### `materials-r76.png`

- 上銅箔、玻纖／樹脂、下銅箔與蝕刻後 PCB 四個引線都有文字，落點正確；中央空心箭頭表達基材到 PCB 的製程順序。
- 主稿 alt 明講銅色薄銅箔，與畫面採銅色填色一致；caption 的導電／絕緣／支撐／加工成電路都能由圖理解。
- 沒有孤立紅線。銅色是七張中的功能性色特例，不是舊圖殘留。

### `memory-r76.png`

- NOR、DRAM、HBM、GPU／ASIC 四根朱紅引線都有完整名稱與用途；落點各自對準元件。
- HBM 與 GPU／ASIC 確實畫在共同基板，符合主稿 alt；NOR 與 DRAM 外觀可區分。
- 沒有孤立紅線或與 caption 相反的結構。

### `server-r76.png`

- 電源、伺服器、冷卻三根朱紅引線都有文字；畫面也只有這三個系統角色，符合主稿「只標三件事」。
- 左側電源以纜線接機櫃，右側冷卻設備以兩條管路接機櫃，主稿 caption 沒有外推到未畫出的記憶體、CCL 或交換器。
- 沒有孤立紅線。非阻擋的視覺差異是：這張三組標籤全用朱紅明體，其餘技術圖多為朱紅關鍵字＋黑色說明的黑體。

### `human-ai-r76.png`

- 左側外文文件經 AI 到中文摘要，右側相機到螢幕瑕疵結果；底部再寫「人提出任務 → AI 處理 → 人使用結果」。紅色虛線箭頭有明確起訖物件與因果文字。
- 產品及螢幕上的紅圈沒有內嵌標籤，但主稿 caption 明說「紅圈是教學標記，表示畫面要看的裂痕」，因此不屬無文字的孤立標示。
- 圖中文字與主稿 alt/caption 一致。非阻擋的視覺差異是這張標題採較強的書寫字體，與其他六張技術標示不同。

### `cooling-r76.png`

- 泵浦、冷板、換熱器、晶片四根引線都有文字且落點正確。
- 五個朱紅方向箭頭形成同一個閉環：冷板往上、上管往右、右管往下、底管往左回冷板。它們雖沒有各自重複標字，但 caption 已明說「紅色箭頭是液體的流動方向，繞一圈回到原點」，不是無法判讀的紅線。
- alt 所稱冷板貼合晶片、泵浦推液、換熱器與封閉循環都在圖上。

### `power-r76.png`

- BBU 電池模組、BMS、伺服器抽屜三根朱紅引線都有文字並落在對應物件，沒有孤立紅線。
- 電池匣位於機櫃外，以電纜接到機櫃邊界；caption 寫「畫在機櫃旁邊、用一條電纜接過去」與圖相符。
- **需修文字：**課堂主稿第 307–309 行的 alt 寫「以電纜接到機櫃裡的伺服器抽屜」。圖上的電纜在機櫃左邊界終止，沒有畫出接到某一層抽屜的路徑。建議 alt 收斂成「以電纜接到伺服器機櫃」；caption 可保持不變。

## Manifest 狀態問題

圖片本身的兩份 manifest 正確：

- `assets/industry-ink/image-manifest.json`：七張 PNG SHA 與實檔相同。
- `assets/industry-ink/display/display-manifest.json`：七張 JPEG SHA 與成品內嵌 bytes 相同，`source_sha256` 與 PNG 相同。

但 `current-materials-manifest.json` 仍有一個版本語意衝突：

- `private_artifact.current_source_sha256` 是 `7159b6357afe8b64aed1176ad7d6be93237279d8d5d884523c5209657fa6bbe5`，實際等於目前本機 `奎叔完整備課-2026-09-15.html`；該頁已內嵌七張 R76 display bytes。
- 同一物件的 `current_source_status` 卻仍寫「R75 present in Claude native Artifact...」，而 `public_release`／`published_content_release` 也仍是 R75。
- R76 `image-revision-receipt.json` 的狀態是 `local-built-reviewed-not-published`，所以目前只能主張「本機三成品已消費 R76 圖」，不能由這份 manifest 主張 VM／Artifact 已發布 R76。

建議未發布前只更正 `current_source_status` 對本機 source 的描述，保留 public／published R75；發布後再由正式 receipt 更新發布欄位。

## 可交付判定

- **圖片 bytes 與本機消費覆蓋：通過。** 七張 × 三個消費路徑全部命中 R76 display bytes。
- **舊素描殘留：未發現。** 三個成品所有內嵌圖與 display 目錄舊版雜湊交叉，命中 0。
- **朱紅標示：通過。** 沒有無法由鄰近文字、因果圖例或 caption 解釋的紅線。
- **圖文一致：一項文字需收斂。** `power-r76` alt 的「接到伺服器抽屜」超過畫面證據；其餘六張未見實質矛盾。
- **版本宣稱：尚未閉合。** 圖片 receipt 明確是本機未發布；`current-materials-manifest.json` 的 current source 狀態文字仍錯稱 R75。

