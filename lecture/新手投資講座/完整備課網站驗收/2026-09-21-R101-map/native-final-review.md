# R101 coverage refresh native final review

日期：2026-09-21（Mon）

## 結論

七卡 renderer 通過本地原生檢查，沒有發現本輪把研究進度升格為評分、排名、正式估值或課程模型的證據。R101 仍是未發布的地圖摘要變更；沒有 VM publish/deploy 結論。

## 七卡核對

直接 `node` import `r101-coverage-refresh/coverage-view.mjs` 並渲染，輸出 7 個唯一 `data-coverage-direction` article（3846 bytes）。以 R92 renderer 輸出作基線逐卡比對：

- 先進封裝、重電／電網、金融、醫材／隱形眼鏡：逐 byte 未變。
- ABF 載板：欣興原有「89.25億元」「57.3%」「3億元」全部保留，只把「南電、景碩另查」換成南電三組情境的 observer-only 說明，並保留景碩待補。
- 塑化：新增「四種內部盈利敏感度」說明，但同時保留「合理倍數與正式採用仍待核對」，沒有把它寫成正式盈利模型或估值。
- 低軌衛星：改成舊試算為歷史情境、現行可比估值撤出，並列出歸母獲利／少數股權／2027 上半年缺口。

`approval.json` 的 `does_not_approve` 明列 forward PE、40–50% qualification、teaching、score/ranking、status category 變更；`research-coverage-status.json` 的七卡分類與數值未被 renderer 改寫。`build-observer.mjs` 仍把 score pipeline（`scoreDirections` / `applyCurrentValuationPolicy`）與摘要 renderer 分開，R101 只出現在 `renderResearchCoverage()` 的 supplemental slot。

## consumer import chain

現行 `check-research-coverage-status.py` 的 `reaches_view()` 會遞迴解析相對 ESM `from` imports，帶 cycle guard，並要求兩個 consumer 都能實際抵達 canonical `research-coverage-view.mjs`；另要求每個 consumer 的 render call 恰好一次。validator 實跑 exit 0，輸出 consumer wiring PASS；因此目前 consumer 不是靠過時的 direct `import_literal` 字串假 PASS。

有一個殘餘邊界需記錄：checker 目前驗證的是「consumer 可達 canonical base view」，沒有驗證 market observer 的鏈一定經過 R101 module，也沒有使用 status JSON 裡的 `import_literal` 欄位。現行 `build-observer.mjs:11` 確實直接 import R101，所以本輪現況成立；若日後改回 R92/R91，這個 checker 仍可能 PASS。這是 validator coverage gap，非本輪 render 內容缺陷。

## scope 與 bytes

R101 map 的 release/replay 證據宣告 public asset 只變 `materials/market-observer.html`，且 map 以外的 HTML section byte-identical；未見需要改動其他地圖以外檔案的路徑。這些是 staging/replay evidence，不能當成已發布。

`status-source-normalization.json` 的 current hash `619e6fef...97f3e8` 與實際檔案一致，previous hash 是 `ae4cee08...89109`。文件已明說 status JSON 曾被重新序列化、原始 byte layout 未恢復；本審查不宣稱 byte-identical，也沒有獨立原始 bytes 可供確認。R91 source pin（`r18-unmodeled-directions-20260918.json`）現行 hash 與 status pin 相符，但這只證明目前 pin 可驗，不證明 status JSON 恢復成原始 bytes。

## 驗證命令

- `python3 .../proof-extension/check-research-coverage-status.py`：exit 0；7 directions、source hash/value、consumer wiring、negative witnesses PASS。
- `node --input-type=module`：R101 renderer 7 cards；與 R92 基線比較為 4 張 unchanged、3 張預期摘要更新；ABF 三個既有數字均存在。

審查裁決：內容與 scope 可接受；未發布前仍應保留 status JSON 非 byte-identical 的明確界線，以及上述 checker 未鎖定 R101 節點的 validator gap。
