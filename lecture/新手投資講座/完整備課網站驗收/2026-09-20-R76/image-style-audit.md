# R76 圖像風格審查

審查範圍：R75/R76 現行主稿引用、三份實際成品（私人講稿、classroom、after-class）與 display JPG。7 張圖均已逐張 `view_image`。

現行 source manifest 的 7 張圖都由三份成品內嵌；不是只看檔案存在：

| 主稿 asset | 實際 display 檔 | 引用次數 | 判定 |
|---|---|---:|---|
| `memory-r74.png` | `display/memory-r74.jpg` | 4 | 有條件合格；NOR/DRAM/HBM/GPU 標籤清楚，概念配置可教學，但引腳多、線條過於齊整，仍偏 CAD，generic 外形也不能當產品鑑識。 |
| `materials-r74-v2.png` | `display/materials-r74-v2.jpg` | 3 | 有條件合格；三層與 PCB 故事清楚，背景近白；右側線路有斷裂、亂接的視覺，只能作概念示意，不能讓學員當成實際電路。 |
| `cooling-r74-v3.png` | `display/cooling-r74-v3.jpg` | 3 | 內容合格、風格待修；循環方向閉合、元件名稱清楚，但線條過度機械整齊，還沒有足夠的手繪偶然感。 |
| `power-r74-v2.png` | `display/power-r74-v2.jpg` | 3 | 有條件合格；電池、BMS、伺服器可辨且標籤清楚，背景偏白；沒有呈現電力轉換裝置，應維持「功能示意」定位，不把它講成完整供電系統。 |
| `network-r74-v3.png` | `display/network-r74-v3.jpg` | 3 | 有條件合格；光模組、光纖、交換器關係清楚，但圖上「800G 光交換器」可能誤指全光交換，應改成「800G 乙太網交換器」或「800G 交換器」；重複接口仍偏多。 |
| `server-r74-v3.png` | `display/server-r74-v3.jpg` | 6 | 內容關係合格、風格待修；伺服器、電源、冷卻的關係好懂，但線條完全工整，仍像 CAD，缺少稀疏 pen-ink 的自然斷續感。 |
| `human-ai-r74-v3.png` | `display/human-ai-r74-v3.jpg` | 3 | 有條件合格；左右應用與中央機櫃的雙向關係清楚，人物簡潔；但倉儲的條碼掃描本身不能表達 AI 判斷，應改成相機辨識瑕疵或明確呈現輸入→判斷→人使用結果。 |

## 實際引用

- `課堂主稿.json` 只引用上述 7 個 current R74 命名 asset。
- `source-manifest.json` 顯示 current display JPG 分別被私人／classroom／after-class 內嵌；未發現 current 成品引用舊版檔名。
- 三份成品目前仍是 inline JPEG，因此成品 HTML 不會保留 asset filename 字串；引用關係以主稿與 source manifest 為準。

## 舊圖殘留

以下仍存在於 `assets/industry-ink/` 或 `display/`，但不在 current 主稿 7 張引用中：

- cooling：`cooling.png`, `cooling-r74.png`, `cooling-r74-v2.png`
- human-ai：`human-ai.png`, `human-ai-r74.png`, `human-ai-r74-v2.png`
- materials：`materials.png`, `materials-r74.png`
- memory：`memory.png`
- network：`network.png`, `network-r74.png`, `network-r74-v2.png`
- power：`power.png`, `power-r74.png`
- server：`server.png`, `server-r74.png`, `server-r74-v2.png`

這些是未刪除的歷史候選／display cache；本次沒有刪除。若要避免後續誤用，應由整合者另做 manifest/archive 清理，不應在本次視覺審查中直接刪檔。

## 與前版判斷的差異

- 撤回「7 張 current 圖都已脫離 AI 感」；目前只是去掉密集素描，部分圖又變成過度工整的 CAD 風格。
- 撤回 memory 的「黑色引線不一致」與 human-ai 的「三抽屜／紅色 callout」限制；這些不是使用者要求，不能當驗收條件。
- 新增真正的內容問題：network 的「光交換器」命名可能不準確；human-ai 的 barcode 不能表達 AI 判斷；materials 的 PCB 線路有斷裂亂接視覺。
- 保留引用檔名與三份成品的核對結果；這部分是實際 source manifest 與內嵌成品證據，不受風格判斷修正影響。

## 結論

7 張 current 圖已比舊版簡化，但尚未全部達到使用者要的稀疏 pen-ink 印刷感；memory、cooling、server 的線條仍過於 CAD。優先交 Claude 的內容／風格問題是：network 命名修正與接口減量、human-ai 把 barcode 改成可見的 AI 判斷流程、materials 修正斷裂亂接線路，並讓 mechanical lines 留少量自然不規則感。沒有發現 current 成品殘留舊圖引用；舊圖僅以未引用檔案留在資產目錄。
