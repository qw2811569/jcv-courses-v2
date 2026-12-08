# 2026-10-23(Fri) 正式 FINMIND_RESPONSE_INVALID 診斷

根因分類 **(d)：程式凍結日曆漏掉臨時休市**。當日因薔琵颱風休市，並非當日交易行情尚未上架；沒有證據指向 8908 使用舊市場 dataset，也沒有證據支持把空陣列當合法交易行情接受。

官方雙證：[TWSE 當日休市公告](https://eshop.twse.com.tw/zh/)、[當日新聞：股匯期休市四天](https://money.udn.com/money/story/5607/9832480)。另有[臺銀證券公告](https://www.twfhcsec.com.tw/News/NewsContent?ID=1502&List=%E6%9C%80%E6%96%B0%E6%B6%88%E6%81%AF)。官方 HTML 原始 bytes、HTTP 200 與 SHA 已保存；年度行事曆 API 此刻仍未列這個臨時休市日，僅重抓年度表無法修復。

## 全部自然 attempts

| 開始時間（Asia/Taipei） | scope | reasonCode | actualCalls | cacheHits |
| --- | --- | --- | ---: | ---: |
| 2026-10-23(Fri) 15:10:01 +0800 | critical-early | IMAP_EARLY_NOT_AVAILABLE_DATE | 0 | 0 |
| 2026-10-23(Fri) 15:40:03 +0800 | critical-early | IMAP_EARLY_NOT_AVAILABLE_DATE | 0 | 0 |
| 2026-10-23(Fri) 16:10:01 +0800 | critical-early | IMAP_EARLY_NOT_AVAILABLE_DATE | 0 | 0 |
| 2026-10-23(Fri) 16:40:01 +0800 | critical-early | IMAP_EARLY_NOT_AVAILABLE_DATE | 0 | 0 |
| 2026-10-23(Fri) 18:30:01 +0800 | full | FINMIND_RESPONSE_INVALID | 10 | 0 |
| 2026-10-23(Fri) 20:00:01 +0800 | full | FINMIND_RESPONSE_INVALID | 4 | 6 |
| 2026-10-23(Fri) 22:40:01 +0800 | full | FINMIND_REFRESH_LIMIT | 1 | 4 |

完整 start/finish、journal、counter、CAS metadata 與短效入口收尾見 [evidence](evidence/2026-10-23-invalid/attempt-summary.json)。正式只讀，未重跑、未改 timer／上限／設定／raw／counter，未通知、部署或回滾。

## 哪個請求失敗

full 的精確請求順序與成功 CAS／計數共同推定定位到第九個資料 URL（不是失敗封包的直接記錄）：
`https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&start_date=2026-10-23&end_date=2026-10-23`。
這是**全市場**請求，沒有 `data_id`，不是單獨 8908。18:30 為 user_info 1 次＋成功資料 8 次＋此請求 1 次＝10；20:00 為 user_info 1 次＋歷史資料 refresh 2 次＋此請求 1 次＝4，其餘 6 次為 cache。兩輪最後成功落盤都是 `TaiwanStockPriceAdj` 的 2026-10-22(Thu)，然後應查 2026-10-23(Fri) 的 `TaiwanStockPrice`。正式 `market-ingest` 循序執行，不並行。

**證據限制：**失敗 response 在 wire／dataset gate 之後才 storeRaw；現機未保留當時失敗 body 或 HTTP metadata。只能定位 URL，不能追認當時具體 HTTP status、`msg`、是否空陣列或非 JSON。HTTP JSON response.ok 檢查後的 `status !== 200`、data 非陣列／空陣列，以及更前面的 JSON.parse 失敗都可用同一 reasonCode；不能由 reasonCode 單獨二選一。

四次 early 先查 TWSE 的 `MI_INDEX?response=json&date=20261023&type=ALLBUT0999`，已存 raw 都是 71 bytes：`{"stat":"很抱歉，沒有符合條件的資料!","type":"ALLBUT0999"}`，沒有 `date`，所以 parseOfficialCloses 的日期檢查轉成 `IMAP_EARLY_NOT_AVAILABLE_DATE`；尚未走 TPEx。當時通過 fetchJson 的 HTTP 成功條件，但原件沒有保存精確 HTTP code，不能追稱 HTTP 200。

## 22:40 與限制 gate

`FINMIND_REFRESH_LIMIT` 在 `finmind-budget.mjs`：`needsRefresh`＝該 URL sidecar.status 是 unverified，且當日 refreshes 必須 `< 2`；countCall 前擋下，故該次資料請求沒有送出。成功／失敗 refresh 都在 transport 前累計。2026-10-16(Fri) 的 Price 與 Adj 已被舊 G-DATA-03 污染為 unverified，18:30／20:00 各重抓一次，22:40 在其中較早的 **TaiwanStockPrice / 2026-10-16(Fri)** 就停。這是兩次同 URL refresh gate，不是每日 40 cap。

最終 counter 2026-10-23(Fri) **15/40**，三輪 full 分別 10、4、1；22:40 只有 user_info 1 次及 cache4。reader 仍 `20261022-1510-9c72fb63` critical-early，market 2026-10-22(Thu)，full 2026-10-15(Thu)，status stale / failures10。沒有今天 early 或新 full；8908=TWSE 發布未驗收。

## 研究抽樣

沿批准 P1 `audit-kb-availability.mjs` 的 exported queryFinMind caller 與 source SHA 執行單筆診斷（未執行 main 的其他 probes）。effective ledger 狀態 ACTIVE；最初 config 的 PROPOSED_NOT_ACTIVE 是初始值，不代表有效狀態。
2026-10-23(Fri) 23:25:40 的 send 被錄音日 gate 在 debit／HTTP 前拒絕，ledger seq7 `RECORDING_OR_REGISTRY_GATE`；原 guard 明確封鎖 Wed/Fri。**實際 FinMind send 0、debit 0，未重試、未改 gate／registry／日期。**因此本次沒有取得 FinMind 的即時 response。P1 caller 的 Response.json 只做摘要觀察，不改送出路徑；token 只存在 runtime，不寫檔／stdout／argv。短暫 dependencies symlink 已移除。

## 修正與驗收界線

分支從 `fix/imap-8908-market-migration` 的 3b8e259 建立，先保留已正式接受的 cap40 runtime 差異（c0cf221），再修 calendar。新增可選 extraClosures schema，完整官方原文與日期／weekday／來源 SHA／整筆 reviewed digest 綁定；未知日期、換來源／原文／hash／重複均拒絕，不從空行情推斷休市。

新請求按修正日曆，2026-10-23(Fri) early skip，晚間及 2026-10-24(Sat) 10:00 既有 full retry 指向 2026-10-22(Thu)；不改排程。2026-10-22(Thu) full 成功後的 next deadline 應為 2026-10-27(Tue) 19:30。既有 stale deadline **不手動延後**。

舊 full snapshot 必須保留原 calendar hash；snapshotCalendar 只允許移除 snapshot 日期之後新增的 reviewed closure 來恢復**原 exact hash**，不改舊原件，無法匹配就拒絕。

本機僅離線 Node 資料測試（無 browser），初始 3 項 RED 與舊 full 相容性 RED 已保留；最終 focused 87 項結果見 TAP。完整 CI 交 jcv-ci-1，Pi review 與原生 CI 收據將追加。未部署；僅修 calendar 不代表正式 full／8908 發布成功。後續部署必須另案授權。

## Pi 靜態審查

Pi wrapper run `20261023T152741Z-fa6c90` 對 source `2f500325b2b066051f751d29d34903d3a90aa713` **ACCEPT／無阻擋項**，readFiles SHA 全部讀回一致。[審查原文](evidence/2026-10-23-invalid/pi-review.md)、[指紋收據](evidence/2026-10-23-invalid/pi-review-receipt.json)。同模型靜態複核，不是獨立跨模型／實跑／正式驗收；成功 early 的完整組裝與發布仍交 CI 既有 suite，新增歷史 helper 測試不冒充真發布。

[功能 draft PR #24](https://github.com/qw2811569/jcv-courses/pull/24)；[CI 專用 draft PR #25](https://github.com/qw2811569/jcv-courses/pull/25)。CI 分支合入目前 default 只為解 browser receipt 測試的等價衝突，保留候選的隔離寫法；IMAP pipeline/schema/lib/render `.mjs` 與 calendar bytes 維持 source exact。default 的既有評圖 PNG 與 owner-rulings 追加保留在 CI 整合樹；不是「只多12檔」的整樹相同宣稱。原生 run `39978681795`，最後狀態另附。

## 最終 CI 與交付界線

2026-10-23(Fri) 23:39 收齊原生 run **39978681795 SUCCESS**：quick-checks job **120499934781 / runner110**；imap-tests job **120501853108 / runner111**，均 `jcv-ci-1-p4`。遊戲 64/64；完整 IMAP **556/556**（包含 Chromium），兩組 fail0／skip0，歷史收據 before/after diff guard 都成功。這些是分開的 suite 計數，不相加當獨立端到端覆蓋。

兩 job 實際 workflow/checkout 都是 PR merge `c900468b4d89195056ee097466b65eaf8be6400a`；其 tree 與 CI head `53787e6873a844c3a3ad6c17b03d4f641c9da4c3` 相同。80 個關鍵 IMAP source 與功能受審 commit `2f500325b2b066051f751d29d34903d3a90aa713` exact。[原生收據](evidence/2026-10-23-invalid/ci-acceptance.json)、[逐檔相等](evidence/2026-10-23-invalid/ci-source-equality.json)、[完整壓縮 logs](evidence/2026-10-23-invalid/ci-complete.log.gz)。

功能分支後續僅追加報告、Pi/CI 收據與 whitespace/date-label 正規化；runtime 未再改，不重跑相同測試。Pi readFiles 的後續文件差異在收據另列；原始負收據與原始 log 仍保留於私有診斷封存。

**待本人決定：是否另案授權部署本日曆修正。**本任務不部署、不回滾、不改上限或排程。正式仍使用舊日曆，因此 2026-10-24(Sat) 10:00 原 full 排程仍會把 2026-10-23(Fri) 當交易日；不承諾該輪成功。當時失敗 response body／精確 HTTP/msg 不可追溯，今夜研究抽樣也被錄音日 gate 拒絕，不能補造成已取得。8908=TWSE full 發布仍未驗收；後續部署與自然發布必須另驗。

精簡交接：`/home/chenkuichen/app/test/.tmp/codex-handoffs/2026-10-imap-finmind-invalid-20261023.md`。下一個部署任務請開新對話，先讀交接與本報告。
