# IMAP v3.2 續作：runner 資源控制 delta 靜態複核

## 結論

**STATIC 未通過：確定未結項 1（S-01：20 GiB gate 未逐引擎放在 browser launch 前）。** 其餘限定 scheduler 控制流未發現新的確定缺口。不能因已有 iteration-level gate，就把續作表的「引擎 launch 前先查」記為已完成。

本輪僅 `task_read` 六份來源全文、`task_write` 本報告；未改 code、未跑測試／shell／browser、未操作外部服務或部署。這不是完整矩陣、部署或全專案 PASS。Pi 與 Codex 同模型，**不是獨立跨模型簽字**。

## 來源

下列 SHA256 均為 `task_read` 回傳，不是本人執行命令取得。

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/e2e/run.mjs` | `4a6c17d95cff9d79a1670f9301629ade4f8c0025e799824b9ff8f167c53ef246` |
| `scripts/imap/e2e/workers.mjs` | `61bde14862fb92036ad1336d5f96420d57f2ba8838be66b40e37afe41596c11d` |
| `scripts/imap/e2e/workers.test.mjs` | `7b234a3255c9b86f97f56bd7fbea82e4410c845c63a75a873cde43ca929ae5f9` |
| `scripts/imap/e2e/checks.mjs` | `881034222f8bb99395c1db61c929aa222c0521e3c5b468164a67bf0e40d30700` |
| `docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-keyboard-details-terminal.md` | `1c0b1ea2b5b31f40a9f883021b746c27826ba693fd90ab4979995bf42a50ce4f` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume-status.md` | `ac7ae963839f28422dea00a22571af8d1182438263674e8db4e1cc75cbd1434d` |

## S-01：每次 browser launch 缺少即時磁碟 gate

**精確路徑：`scripts/imap/e2e/run.mjs`。** 定位為 iteration 內的 `initialDisk` 與 engine factory 的 `launchBrowser`。

目前路徑：

1. iteration 建立輸出目錄後，僅查一次 `statfs('/')`，低於 `20*1024**3` 即 throw。
2. 呼叫 `taskGroup(control, engines.map(engine => () => workerResources(...)))`。
3. 每個 engine 的 `workerResources` 先 `await startServer()`，再 `control.check()`，接著執行只含 `.launch({headless:true})` 的 `launchBrowser`。
4. 第二、第三引擎不重查 launch gate；其磁碟檢查直到 browser 已啟動後的 width task 才發生。

**確定的控制流缺口：** 前一引擎的截圖／輸出或其他磁碟使用令空間跌破門檻時，只要前一引擎最後一個 case gate 已通過，下一引擎仍可 launch。第一引擎在 initial gate 與 server 初始化之間空間下降也有同樣缺口。這是可由程式直接確認的放行路徑；不是宣稱已觀察到實際磁碟不足。

**影響：** 違反本輪「browser launch 前 20 GiB gate」的資源上限要求；width-level gate 雖仍能使後續工作 fail closed，卻不能阻止該次 browser 啟動。不得因此推論產品或 keyboard 的根因。

**最小建議：** 在 `run.mjs` 的每個 deferred `launchBrowser` factory 內，先 await `statfs('/')`、沿用相同門檻與 STOP 訊息，通過才呼叫該引擎 `.launch()`。保留既有 iteration／case gates，不改 sourceFiles、capture、fixtures、checks 或兩輪完整 bytes 比較。如此 gate throw 可經既有 `workerResources` catch/finally 關閉已初始化 server，並阻止下一引擎。

驗收至少覆蓋「initial gate 通過，但第一／後續 engine 的 launch gate 不足」：launch 不得被呼叫、已初始化 server 須清理、後續 deferred engine 不得啟動。相關測試影響路徑為 `scripts/imap/e2e/workers.test.mjs`；單純把 `disk` 當 task throw，不能證明 `run.mjs` 的 launch factory 接線正確。本人未修改上述檔案。

## 已確認的 scheduler 控制流

### 引擎 deferred concurrency=1

`engines.map` 建立的是 `() => workerResources(...)`，不是先啟動的 promise。外層 `taskGroup` 未傳第三參數，採預設 concurrency=1；前一引擎 task 包含 `workerResources` 的 finally，全部 resolve 後才會進入下一引擎。因此不是三引擎先 launch、再依序 await。

### 同 fixture width concurrency=4 與情境切換

每個 fixture 的 matrix 包含選定 widths normal 及 390 reduce，內層 `await taskGroup(...,4)` 按固定 batch 啟動，最多四個 case task。這是 batch barrier，不是完成一個便補一個的 sliding pool，但符合最多四個的要求。

成功 case 在 task resolve 前 `await context.close()`；整個 fixture 的所有 batches resolve 後，才會執行下一次 `server.setFixture`。probes 的 full fixture 切換亦在所有 matrix tasks 完成後，並先 `control.check()`。沒有在仍有正常 case context 存活時切 fixture 的成功路徑。

case／probe 的 context 沒有個別 finally：setup、capture 或 close throw 時，該 task 不會走完個別 close。**本輪不另立一項違規**：這些 escaping errors 會使 group 拒絕，阻止下一 fixture／probe，並由 engine 的 `workerResources` finally 等待 browser-wide close；不是帶著失敗 context 繼續下一情境。若日後把錯誤吞掉後繼續排程，此推論即不再成立，必須重新複核。

### failure 停止新 batch，等待同 batch 與資源清理

`workerGroup` 使用 `Promise.allSettled`，在同 batch 全部 task settled 後才拋失敗並寫入 control；`taskGroup` 不會在此期間啟動下一 batch。引擎外層 catch 記錄 failure，finally 對 browser/server close 皆發起清理並 await `Promise.allSettled`，即使其中一個 close 拒絕也會等另一個完成。引擎失敗後下一 deferred engine 不會啟動。

control 不會在第一個 width rejection 的瞬間立刻記錄；但在本次結構中，不存在繞過同 batch barrier 啟動下一 batch 的路徑，故不以「未取消已啟動 peers」新增問題。已啟動 peers 收尾不等於接納新的 batch。

## 不變的證據門檻與 keyboard scope

- `run.mjs` 中 matrix capture 位於 case interaction catch 之外，capture throw 不會被轉成 `case.completed` 後繼續產出成功 receipt；probe 最終 capture 同樣會向外傳播。未見此次 scheduler 接線新增 capture fallback／吞錯。本輪沒有獲准讀 `capture.mjs`，不重新簽證其內部實作或前後 bytes。
- `sourcePaths` 仍包含 runner、workers、檢查／capture／fixture／server 等工具及所列 renderer／pipeline／研究來源；每輪寫 results 前逐檔重讀並驗 SHA，不相同即 `SOURCE_DRIFT` 中止。沒有因並行調整略過清單內來源。
- `results` 仍按 id 排序，完整 `JSON.stringify(report,null,2)+'\n'` bytes 做 fingerprint；兩輪不一致仍 repeatability FAIL／exit 1，FAIL check 同樣保留。沒有刪除 keyboard rect、seen 或其他證據欄位來製造穩定性。
- `checks.mjs` 仍以固定 HTML/SVG inventory、真 Tab、身分／eligibility drift、全 controls 覆蓋及最後真 Shift+Tab 移離作成功條件。保留 terminal 報告的頁面鍵盤合同，不新增 browser chrome、末端 forward Tab 或全反向順序 gate。
- details 實際中心 hit guard、touch/mouse 真輸入、open/visible/closed 及 best-effort 診斷仍在；不由 scheduler 問題重開已結清 D1/K1/K2/K3，也不把舊 timeout 當產品根因。

## 現有測試與缺少資訊

`workers.test.mjs` 已有 start／launch／task／disk／兩種 close failure、concurrency=1/4、停止下一 task，以及 peer 在 probes 前觀察 cleanup failure 的測試。這些是讀到的測試定義，**不是本輪執行 PASS**；其中 `disk` 是 task 階段 throw，並非逐引擎 launch gate 的實測。

缺本次修改後 scheduler 實跑結果、小矩陣兩輪 JSON／receipt 與 capture 等未批准來源的前後 lineage；因此不宣告完整工具／矩陣或部署完成。這些僅記錄證據界線，不要求新的外部 gate，也不阻礙交付本輪確定靜態項。續作表的資源控制列應保留未驗狀態，待 S-01 修正與主責驗收。

## 建議主責驗收命令（本人未執行）

主責確認正確 repo／VM、修正 S-01 並確保有磁碟餘裕後：

```sh
node --check scripts/imap/e2e/run.mjs
node --check scripts/imap/e2e/workers.mjs
node --test scripts/imap/e2e/workers.test.mjs

# 限定小矩陣；另含各引擎 390 reduce，不代表 full matrix。
node scripts/imap/e2e/run.mjs --fixtures null-value --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --out .tmp/imap-v32-resume-scheduler-small
```

小矩陣每輪 9 個 matrix cases；保留原始失敗、清理診斷與兩輪 results.json，確認 0 FAIL 且完整 fingerprint 相同。另以受控測試驗證 launch gate 的不足分支及同 batch failure 的清理 barrier；不可為測此分支把共用 VM 磁碟實際填滿。完整矩陣與既有測試環境驗收仍由主責依原流程另行安排，本報告不授予任何完整矩陣或部署 PASS。
