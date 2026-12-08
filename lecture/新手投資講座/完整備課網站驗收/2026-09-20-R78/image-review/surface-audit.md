# R78 圖資 surface audit（非 industry-r76）

日期：2026-09-20。這份檢查以 `課堂主稿.json` 的 `asset` 欄位與 `build-course-materials.mjs` 的實際 renderer 為準，並逐張用 `view_image` 看了目前消費中的線稿、真實 K 線與手機合成圖；沒有修改主稿、builder、HTML 或資產。

## 先說結論

「只重畫 7 張圖」不能宣稱整套完成。七張 `*-r76.png` 是伺服器、網路、散熱、電力、記憶體、材料、AI 應用這條產業圖資 lane；成品另外仍消費一張 R74 遊戲真 K 線、12 張新聞／交易真 K 線、4 張交易與 W 底真 K 線，以及 3 張手機實拍。這些圖的任務不同，不能因為沒有改成同一筆墨風就算漏改，也不能把它們誤列為七張的覆蓋範圍。

目前沒有看到「未標名引線」：r76 七張的紅色引線均落到物件並有中文標籤。真正仍值得回修的是敘事與術語的精準度，以及部分圖仍偏乾淨 CAD／生成式示意；這和「增加更多排線、全圖改紅」是不同問題。

## builder 與三個消費面

`build-course-materials.mjs:47-101` 將一般 figure 限制在 `assets/industry-ink`，並依 `image-manifest.json` 選 display tier；`:111-116` 對 `phone-lineup.jpg` 走特別 renderer，展開三張官方手機照片；`:186-196` 由同一份 master 產生 `奎叔完整備課-2026-09-15.html`（私人）、`分享教材/classroom.html`（課堂）、`分享教材/after-class.html`（課後）。因此下表的「私人／課堂」指 sections 的 figure/slide；「課後」指同一 section 的公開段落及 extensions figure。重複列出的圖是同一 asset 被多個 slide/extension 重用，不是不同檔案。

## 現行 master 資產完整盤點

| asset（已實際看圖） | `課堂主稿.json` 使用位置 | 消費面 | 視覺判斷與處理 |
|---|---|---|---|
| `game-four-stages-r74.png` | `sections[0].figures[0]`、`sections[0].reviewSlide.figure` | 私人／課堂；公開段落同步 | 真實群創日 K、量與四階段註記；不是線稿 lane。保留。 |
| `human-ai-r76.png` | `sections[1].figure`、`sections[1].slide[1].figure` | 私人／課堂；公開段落 | 米白底、黑線、朱紅引線且均有標籤；沒有漏標引線。問題是左翻譯、右產線檢查最後被底部「人→AI→人」串成單一流程，容易誤讀兩個獨立案例；人物、AI 雲與傳送帶仍有生成式示意感。列為需修敘事，不是缺圖。 |
| `phone-lineup.jpg` | `sections[1].figure`、`sections[1].slide[2].figure`；builder 特別展開 `iphone-original-apple.jpg`、`iphone15.jpg`、`iphone-16-pro-support.png` | 私人／課堂；公開段落 | 三張實機照片，正是使用者要求保留的真手機照片。不要套 pen-ink 風；檢查點是型號／年份／iPhone 15 不支援 Apple Intelligence 的文字與裁切。 |
| `memory-r76.png` | `sections[1].slide[3]`、`sections[2].slide[9]`、`extensions[14]` | 私人／課堂；課後 extension | 黑線示意、四個具名物件與朱紅引線完整；右側 HBM 疊層排線稍密、仍可讀。可保留，若重畫應只減少局部排線，不增裝飾。 |
| `server-r76.png` | `sections[2].figure`、`sections[2].slide[6]`、`sections[5].slide[0]`、`extensions[12]` | 私人／課堂；課後 extension | 電源、三層伺服器抽屜、冷卻皆有文字與落點；線稿偏規整 CAD，機架孔位和抽屜細節較多，但不是未標名引線。可列低優先風格修正。 |
| `network-r76.png` | `sections[2].slide[7]`、`extensions[6]` | 私人／課堂；課後 extension | 光纖確實接到交換器前端接口，三個標籤都在；沒有空引線。需核對教學用語：圖上主標是「交換器」，光模組另標「電訊號轉光」，若課文寫「光交換器」會把交換器與光模組混在一起，應統一成實際設備稱呼。仍有生成式 CAD 感。 |
| `cooling-r76.png` | `sections[2].slide[8]`、`extensions[7]` | 私人／課堂；課後 extension | 冷板、泵、換熱器和紅箭頭閉環清楚，標籤全數落點；排線不密。可保留。 |
| `power-r76.png` | `sections[2].slide[10]`、`extensions[8]` | 私人／課堂；課後 extension | BBU、BMS、伺服器抽屜均具名，接線可追。電池格與機架細節較密但仍服務說明；可保留，若回修只減細節。 |
| `materials-r76.png` | `sections[2].slide[11]`、`extensions[15]` | 私人／課堂；課後 extension | 上／下銅箔、玻纖／樹脂、蝕刻後 PCB 均有標籤，紅線落在實體層與線路；不是空白孔。可保留。 |
| `events-candles-e01.png`～`e08.png`（8） | `sections[3].figures[0..7]`、同 sections slides[0..7] | 私人／課堂；公開段落 | 真實日 K、成交量、新聞／交易日期；是資料證據圖，不應以風格負評替換。保留，逐張檢查日期與箭頭即可。 |
| `candles-nanya.png`、`candles-innolux.png`、`candles-winbond.png`、`candles-w-bottom.png`（4） | `sections[4].figures[0..3]`、同 sections slides[0..3] | 私人／課堂；公開段落 | 真實 K 線／成交量與 W 底兩腳、頸線；使用者明確要真 K 線交易點，保留。W 底圖現在標示已具名，後續只需以實際投影尺寸檢查文字間距。 |

## 非 r76 資產與風格漏接

以下檔案位於課程 repository，但不在 `build-course-materials.mjs` 的現行 `assets/industry-ink` figure allowlist，也未在三份現行 HTML 以檔名引用；它們是歷史／其他頁面的素材，不應誤報為目前課程漏接：

- `assets/course-classroom-four-tables-v1.webp`：四桌照片式構圖；不是目前「不分組、不到 20 人、浮動人數」遊戲規則的成品圖。
- `assets/course-outcomes-three-funds-v1.webp`：灰階物件／紙盒照片構圖；未被現行三份課程 HTML 消費。
- `assets/editorial-90-day-review-v1.webp`、`editorial-evidence-loop-v1.webp`、`editorial-protect-capital-v1.webp`：米紙拼貼、鉛筆／物件與裝飾性場景，與目前黑線朱紅標註系統不同；但目前未接入 master/builder，不是已發布課堂漏圖。
- `assets/speaker-stage-v1.png`、`voice-art-bg-v1.png`、`yenkai-portrait-v1.png`：人物照片／插畫背景，未接入三個課程 consumer；不要在本輪把它們強行改成 industry-ink。
- `assets/iphone-comparison/photos/*`、`assets/iphone-comparison/rendered/phone-lineup.jpg`：舊手機比較候選；現行 builder 實際使用的是 `assets/industry-ink/phone-lineup.jpg` 的特別 renderer 及其三個官方檔，不是這組候選。

這批殘留圖確實不符合「簡單黑線、少量朱紅」的統一視覺，但因沒有現行 consumer，處理順序應是清楚標成 archive／候選，而不是改圖後宣稱課堂已修好。

## 最小修法與確切漏項

1. **human-ai**：保留兩個應用，但刪除或改寫底部單一路徑箭頭；改成中央 AI 運算、左右兩個獨立應用的雙向關係。讓圖像表達「AI 協助判斷」而不是只畫出裂痕與核取符號。
2. **network**：沿 master／caption 統一「800G 交換器」「光模組」「光纖」三個術語，避免把整台設備稱為「光交換器」；保留目前實際接到前端接口的線。
3. **r76 七張整體**：若再重畫，優先減少機架孔位、電池格、HBM 局部排線等 CAD 感；不需加密陰影、不需全圖改紅，也不需刪除使用者需要的三層伺服器結構。
4. **真實資料圖與手機**：`game-four-stages-r74`、8 張事件 K 線、4 張交易／W 底 K 線、`phone-lineup.jpg` 是確切漏項候選；它們不在七張 r76 覆蓋範圍內，但目前都有 master 使用位置，應保留並做獨立資料／版面驗收。
5. **歷史素材**：非 industry-ink 的拼貼、照片與插畫不是現行 consumer 漏圖；若日後要放回入口／招生頁，應另訂用途與風格，不可把 repository 存在等同已被課堂引用。

檢查範圍內唯一新增檔案是本報告；未修改 master、builder、HTML、manifest 或任何圖檔。
