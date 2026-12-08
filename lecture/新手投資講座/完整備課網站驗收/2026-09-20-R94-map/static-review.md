# R94-map 發布前窄範圍 static review

2026-09-20(Sun)。本檔只審 R94 operating-comparison 接線、資料邊界、發布腳本與既有收據；未部署、未執行 builder、未修改教材或正式評分。

## 前置裁決

| 軸 | 判定 | 證據與限制 |
|---|---|---|
| CodeCorrectness | **9/10，內容接線可進下一個 replay gate** | `coverage-view.mjs` 僅讀 `8046`、`3491` 的核准 `inputs.json` 與原始 MOPS HTML，逐檔驗 SHA，並驗證本業＋業外＝稅前、稅前－稅＝淨利；沒有寫入 score、valuation 或 ranking。R94 freeze 明載只追加 operating-comparison section。 |
| LiveReadiness | **8/10，尚不能 publish** | `replay.log` 已證明 baseline 是 R93 `9b012929...ff121`、payload 可回讀、corrupt copy 被拒、current unchanged；browser 1280／390 均無溢出與 JS error。但 `publish-r94-map-vm.sh` 要求 `replay-approved-manifest.sha256`，目前 R94 目錄尚未有該檔，因此仍需完成核准 manifest 對帳。 |

## 內容與推論邊界

- 圖表使用 2026Q2 官方財報，以及 H1 減 Q2 算出的 Q1；頁面明寫 Q1 是推算、EPS 差額含四捨五入限制。這是已實現的歷史獲利橋，不是把財報數字當成 Q4 或未來 EPS。
- 8046 的敘述只說 Q2 本業獲利與毛利率改善，下一步才觀察 ABF、BT、PCB 訂單能否延續；沒有把產業題材轉成公司未來獲利或加分。
- 3491 明確揭示 Q2 處分投資利益為業外來源，並提醒不可直接把 EPS 乘四；併購、發債、可轉債與 NCI 都保留為待補假設，沒有把歷史處分利益當常態獲利。
- `coverage-view.mjs` 的總說明明確標示「已實現獲利」，並說未來四季估值與排名沿用既有研究狀態；目前沒有看到 operating comparison 修改正式分數、估值、排序或 Q4 catalyst。
- `verification.json` 狀態為 `HISTORICAL_INPUTS_REVIEWED_AND_CORRECTED_NOT_PUBLISHED`，也明列 forward assumptions and valuation adoption 未完成；因此本區塊只能作觀察器的歷史底稿展示。

## 發布邊界與收據

- `publish-r94-map-vm.sh` 與 `replay-remote.sh` 都固定 baseline `9b012929bb4e3324ee783a1f4939c42aa9c9c7f8162899972bf59343829ff121`，release marker 與暫存路徑為 R94。
- publish 的 inventory assertion 只允許 `materials/market-observer.html` 與 `.jcv-r94-map-release.json` 變更；R88 teaching freeze 由 verify/register 續驗。
- `pre-publish-freeze.json` 的新 HTML SHA 為 `fe46d8594a89f2b771fcbf65bc5c2920823c92e7ca846572af20d7bde4698703`，delta 為只追加 operating-comparison section，三份凍結教材均標示 unchanged。
- `browser.json` 在 1280 與 390 寬度均 `overflow=false`、`errors=[]`、`cards=2`、`sourceExpanded=true`。
- `replay.log` 的 manifest SHA 為 `681b1af9058f63a2b8c1a92f000bd65c48142c732f485ec3c84782c53acafcfb`，並記錄 `corrupt_copy_rejected=true`、`current_unchanged=true`。這不能取代 publish 腳本要求的 `replay-approved-manifest.sha256` 檔案。

## 結論與後續 gate

內容接線與推論邊界可接受；沒有發現把歷史財報直接當未來數字或用 operating comparison 加分的問題。R94 目前是 **static GO、publish NO-GO**：先將 replay 通過的 manifest SHA 以核准檔保存於 R94 目錄，再重新執行 publish 前的 manifest／source byte 對帳。完成後仍只切換單一 `market-observer.html`，再依序跑 12 路回讀、單資產 boundary 與 register；本檔不宣稱已發布。
