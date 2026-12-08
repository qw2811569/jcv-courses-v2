# Pi exact-source 靜態複核

## 結論：ACCEPT

僅接受本包的臨時休市修正與診斷證據解讀；**無阻擋項**。未執行命令、測試、網路或正式操作，未改 runtime。本次 Pi 與 Codex 同模型，**不是跨模型簽字**，也不是部署／正式發布驗收。

## 六項檢查

1. **失敗定位與根因界線**
   - `early-market.mjs` 依 TWSE、TPEx 順序執行；四份 TWSE raw 摘要均沒有 `date`。`parseOfficialCloses` 先檢查日期，故轉成 `IMAP_EARLY_NOT_AVAILABLE_DATE`，尚未查 TPEx。raw 只證明通過 `fetchJson` 的 HTTP 成功條件，不證明精確 HTTP 200。
   - `market-ingest.mjs` 的日期排序與 Price→Adj 循序、CAS 時序及兩輪 calls/cacheHits 相符：第九個資料 URL 為 `https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&start_date=2026-10-23&end_date=2026-10-23`，沒有 `data_id`，不能歸為單檔 8908 問題。這是順序與落盤證據的推定定位，不是失敗 request/response 的直接封包。
   - `finmind-budget.mjs` 會在 JSON parse、HTTP 與 dataset gate 通過後才存 raw；同一 `FINMIND_RESPONSE_INVALID` 可來自 JSON parse 或 dataset gate。診斷已揭露沒有失敗 body／HTTP metadata，未把空陣列或特定 `msg` 當已知事實。
   - 官方內嵌公告明載 2026-10-23(Fri) 休市，足以確認 **(d) 日曆漏列、當日不應作為交易日請求**。這不等於證明 FinMind 當時具體 wire 失敗機制，也不能排除同時有其他 provider 問題；報告的根因分類應維持此界線。
   - 22:40 的 cache4＋user_info1 與程式在 2026-10-16(Fri) Price refresh gate、送出前拒絕一致；兩個 sidecar 均記錄 refreshes=2。這不是每日 cap40 用盡。

2. **extraClosures 官方原文與 fail-closed**
   - `2026.json` 保存整份 TWSE HTML；其中公告標題及內文明示民國115年當日休市，不是由空行情推論。
   - schema 對 extraClosures／row／source 禁止未知欄位並要求必要欄位；`validateCalendar` 再檢查實際日期 weekday／年度、官方 exact URL、原文 SHA、重複日期，以及 `sha256(canonicalJson(row))` 的 reviewed digest。
   - 整筆 pin 涵蓋日期、名稱、acquiredOn、URL、原文與 hash；單純重算偽造原文 SHA 仍不能通過 reviewed digest。新增日期須另行 source review／pin，不會自動接受。
   - extraClosures 可省略是歷史相容設計，不代表新版 defaultCalendar 可以刪除此項；本次精確檔案 SHA 應隨交付固定。

3. **snapshotCalendar 限縮還原**
   - 先驗新 calendar；若 snapshot hash 不等，僅從 clone 移除 `row.date > snapshot.tradeDate` 的 closure，再比對原 exact canonical hash。snapshot 及傳入 calendar 都不被改寫。
   - 已生效／同日 closure 不會被移除；例如舊無 closure hash 配上 2026-10-27(Tue) 或 2026-10-23(Fri) snapshot，均不能靠此分支還原。
   - 年度 source／holidays／其他欄位 drift 不會被回復，故無法匹配舊 hash 時拒絕。此實作不是通用 calendar migration；未來多次新增 closure 若不能用這個唯一候選還原，也會拒絕而非放寬。

4. **runLive early、請求與 deadline**
   - early 先以 `snapshotCalendar(fullMarketBaseline, calendar)` 驗證歷史 full，再將同一 full 原件傳給後續 input；此處沒有改寫其 calendar hash。
   - 新請求仍用新版 calendar。休市 early 的 scheduled scope 為 skip，零 HTTP；晚間及 2026-10-24(Sat) 10:00 為 full，expectedTradeDate 為 2026-10-22(Thu)。`run-mode.mjs` 明確保留週六例外；沒有新增排程修改。
   - pending deadline 沿用既有 status；skip／early／失敗不主動順延。只有 full 成功路徑產生 tradeDate 之後下一交易日的 deadline，即 2026-10-27(Tue) 19:30；發布失敗仍傳入原 pending deadline。
   - 缺 `assemble.mjs`／`publish.mjs` 與成功 early 整合案例，本包不足以獨立證明後續所有組裝／發布 gate；以上接受的是可見 caller 行為，不宣稱完整發布成功。

5. **回歸攔截能力**
   - 四項新增測試涵蓋休市／週六選日、deadline、request-plan 排除休市、early 零 HTTP、整筆 evidence 篡改與 duplicate、歷史 full exact hash／原件不變，以及 closure 生效後拒絕還原。
   - `focused-final.tap` 記錄 87 pass、0 fail、0 skipped；這是 owner 提供的結果，非本 reviewer 實跑，且檔案沒有附完整命令／HEAD 綁定。
   - 非阻擋補強：加上 snapshot 當日 closure 的拒絕案例、有效但無關的 calendar drift（如年度 source.acquiredOn 改變）、schema 缺欄位／未知欄位案例，以及真正成功 early 從舊 full 經組裝／發布的整合測試。現有 helper 測試不等於後者。

6. **cap40 與無部署**
   - 包內 `finmind-budget.mjs` 明確為 `DAILY_LIMIT = 40`；每日計數與同 URL refresh<2 是不同 gate，未放寬無效行情驗證。
   - 本次只寫本 review。診斷及 brief 聲明未部署；本包沒有 live counter／timer／部署 manifest 的原生收據，因此不另聲稱已獨立驗過正式不變、最終 counter15/40 或 reader 狀態。正式 full／8908=TWSE 發布仍未驗收。

## 非阻擋證據缺口

- 已讀官方完整 HTML，但新聞／第二來源只有診斷中的連結，沒有原文收據；不宣稱 reviewer 已完成外部雙證。
- `research-probe-result.json` 只直接記錄 gate 拒絕，沒有取得行情。ledger seq7、debit0、實際 send0 的原生明細不在包內，不能把這次 probe 當成 FinMind response 的第二證。
- `attempt-summary.json` 實際是七輪摘要，沒有診斷所稱完整 journal／counter／CAS metadata／入口收尾原件；CAS 與 refresh另由本包摘要交叉。建議 owner 補正式唯讀收據索引，但不影響本次日曆 source 修正的靜態接受。
- schema validator、assemble、publish、timer source、CI workflow 與 baseline diff 不在讀取包中；沒有完整 repo／部署差異證明。

## 本次來源 SHA256

以下為 task_read 回傳的檔案 SHA256，非 reviewer 執行 hash 命令。路徑基底 `lecture/新手投資講座/industry-map/`：

| 相對路徑 | SHA256 |
| --- | --- |
| pipeline/calendar.mjs | `1d72b8c12f4e0fbf98217fbbb4ab1821b3202fd303f20325399bc7c102f73e5a` |
| pipeline/run-live.mjs | `8d9f1739bd052d379ef8a779512f6483d45a86fb71e6d9c9333df0aa6a7d434b` |
| pipeline/run-mode.mjs | `4946885fdbed00b771ed0cdbbbaa71e8a812decd41cdeede363190da17a21392` |
| pipeline/calendar-closures.test.mjs | `df683b19f67fec44b54d5842bf575d71ba6e41400c43ba441ef7956bb0851a1d` |
| schema/calendar-v1.schema.json | `829775fec22349f685328c542732f5874de276db0b18f0c2193488325e9c81a3` |
| research/calendar/2026.json | `a3bfd9f91eab39979fbc2f252a7248229813189e314e39f9b1ef07d7bf93ee73` |
| pipeline/market-ingest.mjs | `d280cf0e2857b32a4fb0cf300211881919a6bbf78d4b8707fe888f0ae7ba75e8` |
| pipeline/early-market.mjs | `23a9362da57421526d705537309acf3a705027ee30de83725e4365bd51e37775` |
| pipeline/finmind-budget.mjs | `d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750` |
| pipeline/cache-validation.mjs | `adb7862cbfeca142bd37f53d75484dc09b9250b48e83d0f11af2787867ef05ba` |
| pipeline/raw-store.mjs | `bb2fe5b1b407e5c8f524c26e2b39ef149bdee67a291e18be24bb88b0207c495f` |
| lib/core-data.mjs | `53eab8aa87eab4858681e3086c6a96574fdf09d69e0c7648d58ab1856662bba5` |
| lib/packet-projector.mjs | `9d2798811fa591ed0b11a59f823721593ee2cd435c1f4c3f417fb2297c4d4005` |

診斷 `docs/specs/imap/reviews/2026-10-23-finmind-invalid-diagnosis.md`：`5e6525d5094addd998d040277815d62d846d45aacd70e9ce2e0307f2fa875271`。

證據基底 `docs/specs/imap/reviews/evidence/2026-10-23-invalid/`：

| 檔名 | SHA256 |
| --- | --- |
| attempt-summary.json | `2ac6ae309abde3a9f323ae241ed3d5c25ea104eb94c2b0233c7bf8469b9ecd19` |
| raw-indices-today.json | `9cfb91c9e06e4ee41ca2f16786d524a62859ab575f5f2ad482b7426188e41488` |
| refresh-state-today.json | `4be199ef0ce2958282027d1a521959080c4de70042d0519648424aab2c562f29` |
| official-raw-summary.json | `d3d783b66ebe21ec6ad64ae3321adddec71e78c7daf6eb15f703671dc3131cb6` |
| research-probe-result.json | `82edc1771fcbbeae3e149b1dcd5a2045399d50ace24166accb066d86370a20ae` |
| focused-final.tap | `ff1acef401b112b674b78c951d63c7a9929ce7eb52c8327248d754e5b9810463` |

## 建議主責驗收

在開發 repo 跑（本 reviewer 未執行）：

```sh
git diff --check
node --test 'lecture/新手投資講座/industry-map/pipeline/calendar-closures.test.mjs'
```

另重跑原 focused87 命令並保存 exact HEAD／命令／結果；本包缺原完整命令，不猜造。完整 browser suite **只在 jcv-ci-1** 走既有批准 workflow，保存同 HEAD 原生收據；本包缺 workflow 指令。補強成功 early 整合與上述負例後，確認歷史 full bytes/hash、既有失敗 deadline、cap40 與週六 full 規則均保留。正式部署／重跑／發布需另案授權，不屬於 ACCEPT 範圍。
