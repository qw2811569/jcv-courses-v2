# IMAP v3.2 resume2：S-01 補修與 scheduler delta 終局靜態複核

## 結論

**STATIC PASS；本輪限定範圍無具體未結項。前報 S-01 靜態結清。** 每個 deferred engine 現在都先完成磁碟 gate，才呼叫 browser launch；engine concurrency=1、page concurrency=1..4、fixture 切換 barrier、失敗清理及完整 results JSON bytes repeatability 門檻均保留。

這不是完整矩陣、native browser、部署或全專案 PASS。Pi 與主責 Codex 同模型，**不是獨立跨模型簽字**。

本輪僅用 `task_read` 讀全部 allowlist 項目，僅寫本報告；未改 code，未執行 shell、測試、browser 或部署。主責於 brief 回報 tools/workers/capture 共 **21 tests、0 FAIL**；此為主責提供的執行結果，不是本人親跑，也未取得原始測試輸出。

## 來源界線

以下 SHA256 為 `task_read` 回傳值：

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/e2e/run.mjs` | `07e16b84c654980aac8bf177cc36847b589884700ca415ea1dfc14b42cbdfc4f` |
| `scripts/imap/e2e/workers.mjs` | `21ca67d471edbb2cf6266f2fbdd71c5624780a989997de94c8fd7c22df74d0ac` |
| `scripts/imap/e2e/workers.test.mjs` | `6d44714084dae998294010ed9bccf032230090ff06db6ef7e1cbc75871b6133e` |
| `scripts/imap/e2e/checks.mjs` | `2090898fd8bc14e371a75f04d28653238ac669e4ec4411a92b91a59e396a7bc8` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume-pi-scheduler.md` | `c331ac7d7ed529a29dfff34de5b64b29de1814d73e0886fa69eb1d305f953633` |

另讀取本報告路徑與 `PI-BLOCKED.json`，工具均回覆原先不存在。沒有要求或嘗試讀 allowlist 外來源；被 runner import 的其他模組內部不在本次簽證範圍。

## S-01 補修：逐引擎 launch 前 gate

定位：`scripts/imap/e2e/run.mjs` 的 `checkDisk`、engine `launchBrowser` factory；`scripts/imap/e2e/workers.mjs` 的 `gatedLaunch`。

- `checkDisk()` await `statfs('/')`，以 `bavail*bsize < 20*1024**3` 判定不足，沿用 STOP 訊息並 throw。
- 每個 engine factory 現在呼叫 `gatedLaunch(checkDisk, () => engine.launch({headless:true}))`；helper 明確先 `await check()`，成功才呼叫 launch callback。不是依賴 iteration-level gate，也不是 launch 後才查。
- gate 位於 server 初始化之後、browser launch 之前；gate 拒絕會經 `workerResources` catch 記錄失敗，finally 等待已初始化 server 清理，且不接納下一 engine。
- iteration 與 page case 的磁碟 gate 仍保留。

`workers.test.mjs` 新增的「every deferred engine rechecks capacity…」以第一／後續 engine gate 拒絕驗證：遭拒者未 launch、已啟動 server 全部 close、後續 engine 未啟動。這是 helper／factory 控制流的受控測試定義；`run.mjs` 的實際接線由本次閱讀確認，不冒充 native 磁碟不足實測。

**處置：前報 S-01 的確定放行缺口已補，靜態結清。** 不要求把共用 VM 磁碟填滿來驗證。

## Scheduler delta

### Deferred engine concurrency=1

外層 `engines.map(engine => () => workerResources(...))` 只建立 deferred callbacks；`taskGroup` 未傳 concurrency，使用預設 1。前一 engine 的 task 與 finally 清理完成才進入下一 engine，沒有預先啟動三個 browser 再逐個 await 的路徑。

### Page concurrency=1..4 與 fixture barrier

`--page-concurrency` 預設 1；CLI 與 `taskGroup` 均驗證整數且介於 1..4。每個 fixture 內 `await taskGroup(control, matrixTasks, pageConcurrency)` 使用固定 batch barrier；最多指定數量的 page tasks 同時執行，不是 sliding pool。

成功 task 在 resolve 前 await `context.close()`；fixture 的全部 batches 完成後才走下一次 `server.setFixture()`。full probes 也位於所有 matrix fixture 完成後，並先 `control.check()`。receipt 明列 `{engineConcurrency:1,pageConcurrency}`，與讀到的排程一致。

### 失敗與 cleanup

`workerGroup` 使用 `Promise.allSettled` 等同 batch peers 收尾，再記錄／拋出失敗；不啟動下一 batch。`workerResources` 對 browser/server close 都發起清理並 await allSettled；任一 close 拒絕亦使 engine 拒絕、阻止下一 deferred engine。

page／probe context 仍沒有個別 finally；setup、capture 或 close 的 escaping error 會阻斷 fixture／probe 推進，最後由 browser-wide close 收尾。本次沒有把它列成新增缺口，但也不宣稱每個失敗 context 都完成了獨立 close。close 自身拒絕只能保證已嘗試及失敗可見，不能靜態證明 OS 資源已釋放。

case interaction catch 記為 FAIL，與資源／capture escaping failure 不同：前者可正常收尾並留失敗證據，後者拒絕 group。未見此次 scheduler 接線加入 capture 吞錯或失敗後繼續切 fixture 的路徑。

## 原證據門檻保留

- 每輪 results 按 id 排序；fingerprint 仍取完整 `JSON.stringify(report,null,2)+'\n'` bytes，沒有只比較 summary 或刪 evidence 欄位。
- `repeat>1` 全部 fingerprint 相同才 PASS；不相同仍 FAIL／exit 1，任一 check FAIL 亦 exit 1；repeat=1 明列 NOT_CHECKED。
- 完整 bytes 指 **results.json**；不代表 screenshot PNG bytes 或 receipt 的 elapsedSeconds 也已逐位元比對。
- 每輪輸出 results 前仍重讀 `sourceFiles` 清單並驗 SHA；不相同即 SOURCE_DRIFT 中止。capture 呼叫仍位於 interaction catch 外；其內部未在 allowlist，故不重新簽證 capture 實作。
- 已讀 `checks.mjs`：HTML/SVG inventory、identity／eligibility drift、真 Tab 全 controls 覆蓋、最後真 Shift+Tab 移離，以及 details 中心 hit guard、真 touch/mouse、open/visible/closed 均保留。未因 scheduler 修改重開舊 keyboard/details 結案，也未新增 browser chrome 或完整反向順序 gate。

## Native 未驗與交接

本次尚缺可由本人核對的小矩陣兩輪 `results.json`／receipt、native 三引擎生命週期與清理結果，以及 page concurrency=2/3/4 的實際 browser 行為。主責回報的 21 tests 0 FAIL 不等於上述完整 native 驗收；這些是證據界線，不是本輪新增阻塞項。

建議主責在正確 repo／VM 且磁碟餘裕符合門檻時執行（本人未執行）：

```sh
node --check scripts/imap/e2e/run.mjs
node --check scripts/imap/e2e/workers.mjs
node --test scripts/imap/e2e/workers.test.mjs

# 每輪 9 個 matrix cases（含各引擎 390 reduce）；不代表 full matrix。
node scripts/imap/e2e/run.mjs --fixtures null-value --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-scheduler-p1
node scripts/imap/e2e/run.mjs --fixtures null-value --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --page-concurrency 4 --out .tmp/imap-v32-resume2-scheduler-p4
```

各組分別確認 0 FAIL、兩輪完整 fingerprint 相同、receipt concurrency 正確；若驗收要涵蓋全部允許值，另以獨立輸出目錄跑 page concurrency=2/3。保留原始失敗及清理診斷，不以删欄位或縮小比較資料來製造 repeatability。完整矩陣、native 與部署仍由主責依既有流程驗收。
