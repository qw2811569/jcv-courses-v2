# IMAP 頁面 v2 第三輪本機交付

2026-10-09(Fri)。指定 worktree `/home/chenkuichen/app/jcv-courses.worktrees/imap-page-v2`、分支 `feat/imap-page-v2`。本輪交付終點是本機預覽與分支推送；整頁交 Claude 重審，未取得第三輪設計 PASS，未部署。

## 修正結果

- 帶入已審核 D3 圖表 v2，不改圖表原檔；門檻圖同時輸出 wide/narrow，CSS 在 ≤640px 只顯示 narrow，其他寬度只顯示 wide。移除 SVG min-width 與左右捲動提示，寬度100%、高度auto。
- 五圖標題留在頁面，圖下說明直接取 `*Legend` 常數；ticks 實際一格2分，已代換 `{pointsPerTick}`。
- 大標題收盤冒號後強制換行，股名與第二行不斷行，字級 clamp；hero 右欄高度由內容決定。
- 手機20張卡面僅顯示名次、方向、代表股、收盤、總分、估值空間、席位，每個值單一元素；六分項、缺口與研究內容都在同卡 details，沒有額外明細卡或查看明細連結。桌機表格及展開列仍可用。

## 預覽與截圖

- `index.html`；全頁 `preview-1280.png`、`preview-390.png`、`preview-375.png` 已覆蓋。
- 首屏 `hero-*.png`、手機卡收合／展開 `mobile-card-*.png`／`mobile-card-expanded-*.png`。
- `chart-1-full.png` 至 `chart-5-full.png` 已換成1280頁面中實際圖形截圖；`chart-threshold-narrow.png` 來自375頁面。
- 本 worktree 執行 `node lecture/新手投資講座/industry-map/render/serve-page-v2-preview.mjs`，使用輸出的 loopback URL；只服務 manifest 七檔。

## 瀏覽器驗收

| 寬度 | 全頁高度 px | 最小實際 SVG 字級 px | 標題第二行數 |
| --- | --- | --- | --- |
| 1280 | 6,364 | 10.449644 | 1 |
| 390 | 13,452 | 10.571811 | 1 |
| 375 | 13,453 | 10.113377 | 1 |

前版手機全頁20,677px；390目前13,452px（減少7,225px）、375目前13,453px。

三種寬度每個可見SVG寬度≤容器寬度，圖格scrollWidth=clientWidth，頁面scrollWidth=viewport；所有SVG text用 computed font-size × getScreenCTM 實際縮放驗證≥10px。每次可見5圖，另版display:none；大標第二行實際文字Range只有一列且寬度不超出左欄。

手機20張卡預設收合，值元素與欄位集合通過；逐卡展開皆無水平溢出，第一張卡以鍵盤 Enter 展開，六分項／缺口／研究內容同卡可見。截圖已目視確認首屏、全頁排列、手機卡收合／展開及圖表完整性；這是 Codex 本機視覺核對，整頁 Claude 重審待辦。

## 帶入檔 SHA256

五檔皆從主工作樹 byte-identical 帶入，交付前再次逐檔核對主工作樹與本 worktree。收據 `import-round3-receipt.json`。

| 檔案 | SHA256 |
| --- | --- |
| `lecture/新手投資講座/industry-map/render/charts.mjs` | `e42cf1ecdca730ea53d0624a50fbf156f5ef6cc3f615d04de7fb046ef5085405` |
| `lecture/新手投資講座/industry-map/render/charts.test.mjs` | `ddfcebef1ea3a6d0c2c9d390b4721380cdec90cbfebe0598a4430b8856e0a2d5` |
| `lecture/新手投資講座/industry-map/schema/charts.contract.md` | `311ecaee14da76cf6c3e7b0065185a29de12b32e51ac21f509922094c5252a7a` |
| `docs/specs/imap/reviews/2026-10-09-page-v2-r2-claude-review.md` | `507ba45b27eec75fa5b0067f48f8a84bda8c48826c0e255f948fc6405f6ffabe` |
| `docs/specs/imap/reviews/2026-10-09-pi-d3-claude-review.md` | `09b9821bab0cb0fe0770a3c3b8345fc50734644c1b5d0842bf1e24e75d8c6137` |

## D3 三項整合修正交叉核對

Pi run `20261009T112512Z-545f71` 原檔SHA與審查列出的原交付一致；原檔與本worktree的diff僅限審查三項。

1. 相等價測試改成只有價格完全相同時必須只顯示分數；價格相異時橫軸展開可容納完整標籤。
2. threshold/scatter/ticks/heat圖例改讀者語言，ticks使用佔位字；兩條對應測試同步修正。
3. ticks負估值標籤在本列空心格下方y+19、右端min(348,格末端)、end對齊；下一列相隔38，13px標籤仍屬本列。

三項核對PASS，未發現額外問題；詳見 `d3-integration-crosscheck.json` 與 `.diff`。本輪沒有自行修改 `charts.mjs`／`charts.test.mjs`，兩檔只帶入已審核bytes。

## 測試與資料界線

- 圖表45/45、IMAP458/458（含圖表45與頁面6）、npm test 64/64、frozen105檔PASS；完整logs在本目錄。
- G-REND-01～04與G-PROV-01 PASS：輸入日期／rubric／SHA／native代表股及stocks bytes一致、確定性render、parse5與manifest、私有內容、外部資源、大小閘門。
- 瀏覽器externalRequests=[]、jsErrors=[]；自站Inter實際載入；七檔逐一canary注入7/7拒絕。
- 延遲個股載入、代號／股名／產業／方向篩選、狀態七種錯誤／延遲情境、個股503／錯JSON／錯日期可見錯誤與重試皆PASS。
- HTML 225,740 bytes／上限400,000，stocks gzip 140,862 bytes／上限600,000。
- 沿用上一輪凍結輸入與既有native receipt，行情2026-10-08(Thu)、判斷2026-10-09(Fri)，沒有本輪新增行情或正式讀回。packet及public stocks未修改，沒有改判斷／規則。
- codebase-memory generation 2026-10-08T07:36:22Z 未收錄本worktree頁面新碼；coverage missing/not_tracked，結構與整合結論依本worktree實際source/diff與測試。
- 共用環境revision5 check開工與交付PASS；metadata核對jcv-code-dev、serious-courage-498515-g0。

## 推送、磁碟與交接

GitHub repo private=true，hooks API即時0；只推本分支，不開PR、不部署、不改nginx／P1／P3，未觸及 imap-early-run worktree。Git實作commit與遠端readback在 `git-delivery-round3.json`。

開工 `df -h /` 為 /dev/root 242G、Used210G、Avail32G、87%；最新推送後交付讀值見 `disk-after.txt`（採工具實際輸出，磁碟用量會隨共用主機工作變動）。本輪沒有清理磁碟。

下一步：Claude以本次三尺寸全頁圖、首屏與手機卡檢查本輪設計；部署屬另案。
