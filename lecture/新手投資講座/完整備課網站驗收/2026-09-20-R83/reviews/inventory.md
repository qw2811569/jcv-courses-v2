# 當前課堂敘事插畫盤點

- 盤點日期：2026-09-20（Asia/Taipei）
- 只讀來源：
  - `docs/self-media/lecture/新手投資講座/課堂主稿.json`
  - `docs/self-media/lecture/新手投資講座/build-course-materials.mjs`
  - `docs/self-media/lecture/新手投資講座/assets/industry-ink/image-manifest.json`
  - `docs/self-media/lecture/新手投資講座/assets/industry-ink/*.png|*.jpg`
- 實際逐張 `view_image`：`human-ai-r78.png`、`memory-r78.png`、`server-r78.png`、`network-r76.png`、`cooling-r78.png`、`power-r78.png`、`materials-r78.png`、`game-four-stages-r74.png`。
- 建置器將 section 圖放入 `分享教材/classroom.html`、`分享教材/after-class.html`、`奎叔完整備課-2026-09-15.html`；slide 圖進課堂 deck，extension 圖進課後與私人閱讀頁。`build-course-materials.mjs` 的 `figureHTML()` 會從 image manifest 選原圖或 web asset；目前主稿宣告的是下表 `.png`。

## 正在使用的敘事插畫

| asset | 主稿實際 consumer | 實看結果與標籤 | 判定 |
|---|---|---|---|
| `assets/industry-ink/human-ai-r78.png` | `section:ai`、`slide:ai[1]`；課堂／課後／私人 | 米白底、黑色輪廓、少量朱紅框線；`外文資料`、`中文摘要`、`AI整理`、`人確認`、`AI影像辨識` 等紅線與標籤可對應。兩個場景（文件整理、輸送帶檢查）敘事清楚，沒有立體渲染或密集陰影；字體偏粗、下方標示略密。 | **保留**；若統一風格只需縮減重複文字，不是必須重製。 |
| `assets/industry-ink/memory-r78.png` | `slide:ai[3]`、`slide:sectors[9]`、`extension:map-hbm`；課堂／課後／私人 | `NOR 快閃記憶體`、`DRAM 動態記憶體`、`HBM 高頻寬記憶體`、`GPU／ASIC 運算晶片`、`共同中介層` 均有具名紅線。NOR 為小封裝、DRAM 無外露腳、HBM 與 GPU 在共同基板上，技術敘事自洽；線條稀疏、米白平面。 | **保留**。 |
| `assets/industry-ink/server-r78.png` | `section:sectors`、`slide:sectors[6]`、`slide:val-start[0]`、`extension:map-ai-server`；課堂／課後／私人 | 中央機架、運算托盤、電源與冷卻，紅線標 `伺服器｜執行運算`、`電源｜供應電力`、`冷卻｜帶走熱`。構圖簡化、黑細線為主，沒有文件櫃式假產品或 3D 光澤；概念層級與 alt 一致。 | **保留**。 |
| `assets/industry-ink/network-r76.png` | `slide:sectors[7]`、`extension:accton-switch`；課堂／課後／私人 | 中央 `800G 交換器`，左右機櫃、光模組與光纖；`交換器：連接伺服器`、`光模組：電訊號轉光`、`光纖：傳資料` 紅線具名。纜線與埠數在縮小投影時稍密，但仍是乾淨線稿，沒有漸層或寫實陰影。 | **保留**；若重做只做疏纜線的小修。 |
| `assets/industry-ink/cooling-r78.png` | `slide:sectors[8]`、`extension:avc-evidence`；課堂／課後／私人 | 單一冷板、晶片、泵浦、換熱器及兩管封閉回路；`泵浦｜推動液流`、`冷板｜帶走熱`、`晶片｜產生熱`、`換熱器｜排出熱` 均有紅線，流向一致且液體未接觸裸晶片。最符合米白、細黑線、少量朱紅要求。 | **保留**。 |
| `assets/industry-ink/power-r78.png` | `slide:sectors[10]`、`extension:aes-bbu`；課堂／課後／私人 | BBU 電池模組、BMS 小板、伺服器與短暫供電連線均有標籤：`BBU 電池模組｜短暫供電`、`BMS｜監測與保護`、`伺服器｜持續運算`。四顆電芯是功能示意，不代表型號、容量或串並聯規格；沒有誇成全機房長時供電。 | **保留**。 |
| `assets/industry-ink/materials-r78.png` | `slide:sectors[11]`、`extension:map-pcb-ccl`；課堂／課後／私人 | `覆銅板 CCL` 的銅箔／玻纖＋樹脂層與 `印刷電路板 PCB`、`加工成線路`、玻纖織布放大均有具名紅線，概念正確。相較其餘六張，玻纖織布 inset 與爆炸圖排線較密，投影小尺寸最容易呈現「AI 素描感」；仍無重陰影、金屬光澤或不實標籤。 | **可保留，列為唯一優先微調候選**；若重製，僅疏化玻纖 inset／爆炸層線條，不需改內容。 |

## 排除項目

以下是主稿正在使用但不列入敘事插畫刷新：

- `assets/industry-ink/game-four-stages-r74.png`：真實群創 3481 OHLC／成交量 K 線，含日期、四階段底色與新聞事件；是資料圖，不是 AI 敘事插畫，應保留。
- `assets/industry-ink/events-candles-e01.png` 至 `events-candles-e08.png`：真實事件 K 線組。
- `assets/industry-ink/candles-nanya.png`、`candles-innolux.png`、`candles-winbond.png`、`candles-w-bottom.png`：真實股票 K 線圖。
- `assets/industry-ink/phone-lineup.jpg`：主稿使用的手機照片（`section:ai.figures[0]`、`slide:ai[2]`），不是敘事插畫；不納入重繪。

## 結論與下一步

實際看圖後，當前七張產業敘事圖都已具備米白底、黑色輪廓、少量朱紅標示與簡化結構；不能以「由 AI 生成」直接判定全部需重做。`materials-r78.png` 的玻纖放大區是唯一有可觀察的密度問題，`network-r76.png` 只有纜線在投影縮小後略密，其餘六張沒有足以支持重製的實質缺陷。若要做 visual refresh，先只重製 materials 的局部線條密度，並在實際投影尺寸複核；真 K 線與手機照片保持原樣。
