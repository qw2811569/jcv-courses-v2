# 8908 G-DATA-03 緊急評估

結論：v3.3 與 v3.4 都有相同 full 阻擋；回復 v3.3 不能解決。依現有資料與不變的 full 基線，`2026-10-22(Thu)` 18:30／20:00／22:40 都會在走到該 gate 時被擋；其他較早失敗仍可能先發生。15:10（以及 15:40／16:10／16:40）走 critical-early，不會因 8908 移轉被擋，不能據此保證今天早版一定發布。

## 程式與正式讀回

- 原 v3.3 source `23049d12…` 與 v3.4 base 的 `pipeline/market-ingest.mjs:165` SHA256 同為 `3c430c172d48678c174244bb9b02dfc3ffd1824fa0016f95d58a7c550ce78521`。`validateMarket` 在 full 的 baseline/current 同 code 市場不同時無條件拒絕。舊 ingest 只會為不在 baseline 的 code 產生 listing event，故已有的 8908 不適用新股事件。
- `run-live.mjs:122–130` 的 full baseline 取上一版 full 或 early.fullMarket；early 只重驗保存的 full 並取當日 critical 集，沒有與當日全母體逐筆比較。判斷來自 source 讀查；codebase-memory 圖為舊 generation 且這兩個路徑 not_tracked，沒有把圖的無結果當成不存在。
- `2026-10-22(Thu) 01:45 +0800` pinned reader：最後成功 `2026-10-20(Tue) 15:10:35`，release `20261020-1510-342031b8`、critical-early、行情日 `2026-10-20(Tue)`；其中 full 市場資料截至 `2026-10-15(Thu)`。當時正式 program 依今晨 safe-point 原件為 b33（v3.3）；public release 本身沒有 sourceCommit/program 指紋，不能宣稱 reader 直接證明最後成功的 source。最後 full 為 `20261015-2240-c5b4ab6d`。
- 最新 status `stopped/G-DATA-03`、連續失敗 11、nextExpectedAt `2026-10-22(Thu) 19:30 +0800`。本輪唯讀，沒有重設 failure／deadline。

## 2026-10-21(Wed) attempts 的證據限制

reader 只允許 latest/status/release/packet，無 attempts/journal；以 unsupported help 查詢回 `IMAP_READER_DENIED` 後，已由既有 reader source／安裝規格確認範圍，未擴權或建立 bootstrap。

可驗的今晨開工前封存 native `baseline.json`：最後一個昨日 attempt `b68d9493-4f9d-4b44-8969-8891535bdfed`，runDate `2026-10-21(Wed)`、scope full、STOP `FINMIND_DAILY_LIMIT`、actualCalls=0。同封存 watchdog journal 的 lastFailure 時間為 `2026-10-21(Wed) 22:40:02 +0800`。這證明昨日也有額度 gate，不可說昨日每一輪都已走到 8908 gate。

昨日 15:10／15:40／16:10／16:40／18:30／20:00 每次 attemptId、reasonCode 與完整 start/finish 原件 **尚無可用 reader 存取，未完成逐次驗證**，不補造。若要補齊，需由有權維運者在另外核准的唯讀存取窗口匯出指定日期 start/finish（原件不改）及相關 journal；現有發布 reader 不能達成。今晨 v3.4 attempt `d34f8712-5a91-428c-bc1a-0f2421cb77a4` 的完整原件仍以 [部署報告](2026-10-18-v34-deploy.md) 為準。

## 修正與驗證

- 分支 `fix/imap-8908-market-migration`，base `feat/imap-v34` 的 `2c0cd13`；細節見 [migration contract](../market-migrations.md)。v3.3 最小補丁方案也在同頁。
- 相關資料驗證測試 83/83 PASS；涵蓋明確移轉、缺件／改 bytes／改 hash／日期／市場／官方 row／重複／另一股移轉拒絕，以及不變排程分流。
- 封存 raw 20 份離線重播 PASS，1984 筆母體，`2026-10-21(Wed)` 對 `2026-10-15(Thu)` 基線，原基線 bytes 不變、networkCalls=0。只證 ingest，未證完整 runLive／出圖／發布。
- 違界紀錄：本輪曾將 early／ingest 回歸測試誤納開發機執行，經 publisher 啟動 Chromium；發現後停止對應測試程序與子程序。中斷 log 留在 `.tmp/imap-8908/`，不列為 PASS。開發機後續限定已驗證的 core＋migration 資料測試；全套 browser checks 只交專用 CI。
- 新增僅對 `feat/imap-v34` PR 的獨立 CI workflow，固定 `[self-hosted,jcv-ci-1,p4]`；不改既有 default workflow 或 VM 設定，無 hosted fallback。CI 與 Pi 結論待本頁追加。

本輪未部署、未改正式資料／研究判斷、未呼叫 FinMind、未發 Telegram、未合併。需要本人決定的是後續採 v3.3 最小補或完成 v3.4，以及另案正式部署窗口；本 draft PR 本身不授權部署。

收據：[assessment](evidence/2026-10-22-8908/assessment.json)、[離線重播](evidence/2026-10-22-8908/offline-replay.json)、[測試](evidence/2026-10-22-8908/focused-tests.log)。

## Pi R1 與 draft PR

[Draft PR #13](https://github.com/qw2811569/jcv-courses/pull/13)，base `feat/imap-v34`。Pi 已於本輪經既有 launch-pi wrapper 實派，manifest `timeoutSec=3600`，exact subject `5de2e0a26688d26eccdd5368d19ad614c99bcb2c`，**ACCEPT／無阻擋項**。送審 readFiles 的 SHA 全部重新核對一致。[完整審查](evidence/2026-10-22-8908/pi-review-r1.md)、[非秘密指紋收據](evidence/2026-10-22-8908/pi-review-receipt.json)。Pi 與 Codex 同模型，僅為檔案包靜態工程審查，未獨立查網路或實跑測試。

Pi 提醒的非阻擋界線：只有與 baseline 不同的實際市場移轉才經本授權比對，不能說所有額外 transfer events 都驗過真；正式出包前須修正既有 builder 的 `schema unchanged` 模板敘述，因本補丁確有 event enum 擴充；尚未驗 exact runtime tar／帶 migration 的完整 assemble/publish，不把本 PR 當正式可部署包。這些列為另案發布驗收條件，不藉此次唯讀評估啟動建包或正式操作。

CI 已原生派到 `jcv-ci-1-p4`（runner ID 59），run `39646986141`／job `119385039013`，labels `self-hosted,jcv-ci-1,p4`；同 source HEAD `5de2e0a…`。完整結論另以 GitHub 該 head 的原生 checks 為準，不以排隊或 Set up job 成功宣稱全套通過。

## 首輪 CI 的既有測試原件問題

run `39646986141` 在 `jcv-ci-1-p4`：`npm test` 64/64 PASS、完整 IMAP 551/551 PASS；job 最後仍 FAIL，因既有 `render/page-v3.test.mjs` 在五個 browser boundary 測試把當輪收據寫回 `migration/industry-map/page-v3-preview/boundary-*-receipt.json` 歷史原件，原件保全步驟正確拒絕 diff。該寫法在 v3.3 source `23049d12` 已存在，本輪沒有改寫或接受那些新收據。

修正只改測試收據輸出：每個測試用系統暫存目錄，`t.after` 清理；保留五組驗證、assertion 與 CI 的原件 diff guard。沒有改 renderer 或歷史原件。開發機只做 `node --check`，browser 行為交最終 CI 重驗。Pi R2 另審這個小差異。

Pi R2 已對測試隔離 exact 差異 **ACCEPT／無阻擋項**（manifest timeoutSec=3600）：[完整報告](evidence/2026-10-22-8908/pi-review-r2.md)、[指紋收據](evidence/2026-10-22-8908/pi-review-r2-receipt.json)。R1 的 runtime／schema／workflow／replay source SHA 全部仍一致；此次只增測試隔離與審查證據。最終整合 HEAD 會重新執行同一專用 CI，成功與否以 PR #13 最新原生 checks 與任務交接為準，不拿首輪測試 PASS 取代 job green。
