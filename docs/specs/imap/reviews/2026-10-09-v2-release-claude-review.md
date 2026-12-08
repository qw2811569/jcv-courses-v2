# IMAP v2 發布候選（頁面 v2＋盤後早版）跨模型複審（Claude）

- 日期：2026-10-09(Fri)
- 受審：Codex `feat/imap-v2-release` @ `965434d`（`feat/imap-page-v2` 91d1ce8 ＋ `feat/imap-early-run` c902e13）
- 結論：**PASS，可進 O1 部署窗口**

## 核對

| 項目 | 結果 |
| --- | --- |
| 正式 publisher | `pipeline/publish.mjs` 的 `index.html` 改用 `renderPageV2`；CSS／client JS 內嵌；Inter woff2 與 OFL 列入 release files 與雜湊 |
| 全市場乾跑 `20261008-1830-d5024cee` | 20 方向與正式 packet 一致，只差 `releaseId` |
| 早版→全市場同日 | `20261008-1510-5d76aed3`（`critical-early`）→ `20261008-1830-8a3e4ffe`（`full`、`earlyConfirmed`） |
| 實際發布 bytes 截圖 | Claude 看過早版 hero 1280：狀態燈「正常：狀態已讀回」、圖完整、hero 圖說在 wide 版已隱藏手機說明 |
| 大小 | HTML 223,872 bytes（≤ 400,000）；stocks gzip 140,862 bytes（≤ 600,000） |
| 測試 | 圖表 45、IMAP 481、`npm test` 64、frozen 105 檔、deploy scope 17 案＋7 種拒絕 |
| 候選 bundle | tar `e43083cdcbad56532574431b00403639928b7e4b00954d10f3713dcb1046944a`；manifest `051e48aeeeb5db655b0a75d20c735ffbd6a857282e6d7df647a054f60b79921a` |

## 部署注意

1. **nginx 需要一處 IMAP 專屬改動**：現行 IMAP location 只放行四檔；字型要精確增列 `assets/fonts/(InterVariable\.woff2|OFL\.txt)`（current 與 releases 各一條），繼承既有 auth、不放行整個 `assets/`、不開 autoindex；`font/woff2`、`text/plain`。只改 `/etc/nginx/snippets/industry-map-location.conf`，`nginx -t` 通過才 reload，先備份。
2. 早版「前一行情日」標示只有 synthetic 測試證明（缺 2026-10-07 native 快照）；第一次真實驗證是 2026-10-12(Mon) 15:10 早版。

## 第一次部署窗口後的驗收口徑修正（2026-10-09(Fri)）

第一次窗口（Codex 收據 `migration/industry-map/v2-production/receipt.json`，`ACCEPTANCE_INCOMPLETE_RESTORED`）已完整回復原版。三個未過的 gate 中，兩個是 Claude 工單口徑錯誤：

1. **packet 比對**：應比對「窗口前 live release」（當時為 `20261008-0000-a5eea5b3`）——候選只差 `releaseId`、`baselineRef.releaseId`（`changesVsBefore` 2 項），**PASS**。與 `20261008-0000-d5024cee` 比對時，`diff.*` 與 `baselineRef.*` 不同是因為該版的 baseline 是 legacy→negval 轉換，屬預期；當期欄位全等（`allCurrentDirectionFieldsEqual: true`）。
2. **timer**：平日 22:40 全市場時段本來就存在，週五晚上的 raw NextElapse 是當晚 22:40；驗收改為 8 個時段逐條通過 `systemd-analyze calendar`，且下一個早版時段為 2026-10-12(Mon) 15:10。
3. **登入後驗證**：本人裁示選 A（2026-10-09(Fri)，原話「a部署」）——**不建任何臨時帳密**。機器端改驗：`nginx -T` 中 IMAP 片段精確放行兩個字型檔且繼承 auth、字型與頁面檔案雜湊相符、未登入 401、其他 assets 403／404；登入後實看由本人打開正式網址。字型若未載入會退回系統字型，頁面仍可讀，風險低。
