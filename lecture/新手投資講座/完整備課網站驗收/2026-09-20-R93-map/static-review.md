# R93-map 單頁發布 static review

2026-09-20(Sun)。本檔只審 R93 的內容接線、stage／publish／replay／verify／register 與 execution charter；未執行部署、未修改 map、課程或其他發布檔。本次裁決是切換前 GO-mutate 審查，不宣稱 R93 已發布；postpublish 回讀仍是切換後步驟，不是本次前置 gate。

## 前置裁決

| 軸 | 目前判定 | 證據界線 |
|---|---|---|
| CodeCorrectness | **9/10，GO-mutate 前置條件通過** | builder 已接 `renderCandidateComparison`；產出的 HTML 有 `pre-publish-freeze.json` exact delta（只新增 candidate comparison section），並保留 R88 teaching hashes。R93 source approval、8 rows／6 companies、來源與價格 hash 驗證由 render path 執行；仍保留 1 分給切換後實際 metadata 回讀。 |
| LiveReadiness | **9/10，GO-mutate 前置條件通過** | VM replay 已通過 nginx config、正常內容回讀、corrupt-copy rejection、missing 404 與 `current_unchanged=true`；approved manifest 與 replay 收據為同一 SHA。browser receipt 的 1280／390 均無水平溢出、無 JS error。這是切換前準備度，不等同已發布。 |

## 已核對的正確部分

- `publish-r93-map-vm.sh:50-56` 與 `replay-remote.sh:3-11` 都固定要求指定 R92 baseline：
  `afe13641827146f61106d3c7669dab1e5e54f62ae4f3e4ec96125d283db3ad5b`。
- publish 會把 release 命名為 `current.next-r93-map`，marker 改成 `.jcv-r93-map-release.json`，inventory assert 僅允許 `materials/market-observer.html` 與 marker 改變（`publish-r93-map-vm.sh:60-89`），之後才以 symlink／`mv -Tf` 原子切換（`:91-94`）。
- replay 使用 R93 隔離 stage／replay 目錄，保留 corrupt-copy negative control、nginx config test、HTTP 內容 `cmp`、missing URL 404 與 current unchanged（`replay-remote.sh:8-44`）。
- `verify-live.py` 的來源 baseline 已切成 R92，部署 revision 已切成 R93-map（`:3-15`）；postpublish boundary 仍驗證 12 路只有 `market-observer.html` 改變，並重核 R88 teaching freeze（`:17-30`）。
- `register-single-asset.py` 的部署 revision、asset revision、release note、入口註記與稽核索引均已切成 R93-map，同時維持 R88／Version 94 與 `market_observer` 單資產邊界（`:13-59`）。
- `execution-charter.md` 明確把內容範圍限為 `materials/market-observer.html` 的六檔外部估值比較，並保留 baseline、rollback 目標、零停機與唯一停點。

## 目前已核對的內容接線

- `build-observer.mjs:7` 已 import `renderCandidateComparison`，並在 `:99` 將其接入 `market-observer.html`；R93 的六檔外部比較不再只是研究資料夾內的未消費草稿。
- `pre-publish-freeze.json` 記錄 HTML SHA `55560d8217b342830a0ae2bdec1d70d6a5af3db15873d7b399da92da9d86de79`，exact delta 為只新增 candidate comparison section；R88 教學三檔 hash 均保留。
- render path 對 `coverage-approval.json` 及其核准檔案 hash、比較資料 `as_of=2026-09-18(Fri)`、8 rows、來源／價格 hash 與價差公式作 gate。外部比較不改正式 score、valuation、排序或講稿。
- `replay-approved-manifest.sha256` 與 `replay.log` 均為 `aa0e6af98e095311069a3a536b084db00ea4dcd5ff1e7d67fd22ce99f597d619`；replay 的 baseline 為指定 R92 SHA。

## 日期與估值邊界需保留

- 1519 的 8/10、8/11 是原文明載報告日，8/20 是二手新聞日；不可互換。
- 3189 與 6782 的新聞日不能代填券商 `report_date`；更新後應保持 `null`。
- 3491 的 CMoney row 是具名高盛的二手彙整；另有時報補充只稱「美系外資」，兩者不可合併成已取得高盛原始報告。2,557 元的 12 個月／2027 PE 約61倍／Q4營收年增90%只能作 related context，不改原 8 rows，也不升格正式 Q4。
- 六檔外部比較不能改正式評分、估值模型、排序或講稿；目標價差不是 Q4 EPS 或 profitLink。

## 驗證狀態與切換界線

本輪已檢查 R93 shell `bash -n`、Python `py_compile`，並讀取 root 既有 VM replay 收據與 browser receipt。`browser.json` 的 desktop1280／mobile390 均 `horizontalOverflow=false`、`errors=[]`；HTML SHA 與 freeze 收據一致。replay 已證明 staged payload 可回讀且錯誤雜湊副本會拒絕，並未證明正式發布已完成。

因此目前兩軸均可進入 root 的原子切換步驟。切換後仍須依 charter 由 `verify-live.py` 做 12 路回讀、單一 `market-observer.html` 變更與 frozen teaching hashes 核對，再由 `register-single-asset.py` 登記；那些是後置收據，不倒過來阻擋本次 precutover GO。若 baseline、approved manifest、受審 HTML 或範圍 inventory 改變，應重新裁決。
