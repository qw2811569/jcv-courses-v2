# IMAP v3.2 resume2：memory-aware batch admission 終局靜態複核

## 結論與 scope

**STATIC PASS；本次 memory-aware batch admission delta 無確定未結缺口。** 前 S-01 已 STATIC 結清，本輪不重開。預設 page concurrency=1 不變；指定上限 2..4 時，每個 batch 開始前重新讀取 MemAvailable，依 5／8GiB 門檻限制接納數，前 batch 完成後才進下一 batch；讀取、格式或非法 capacity 失敗會發布 abort 並走 engine 資源清理。

本結論只涵蓋以下 allowlist 中可見的接線與控制流，不是 native browser、完整矩陣、產品、部署或 root cause 驗收。Pi 與主責同模型，**不是獨立跨模型簽字**。本人只使用 task_read／task_write，已讀全部九個 allowlist 路徑；只新增本報告，未改 code、未執行測試或 browser。brief 所述 **23 tools tests 由主責親跑**，本人未跑，也未取得原始測試輸出，不在此簽為執行 PASS。

## 讀取來源

SHA256 均為 task_read 回傳值：

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/e2e/run.mjs` | `3a61c04f7e6b6eab1abaebb107bc893c8a9f7ee00e9155c8d24635eb36dcb6d1` |
| `scripts/imap/e2e/workers.mjs` | `16e78ed264eb2809de7f9f1af55abeb7adb3800990a44c36da22b3cc4783be8f` |
| `scripts/imap/e2e/workers.test.mjs` | `1e36dcd8274dd9a744f44fa2573ba9846d2551578374579fca9a3e0adf9c219e` |
| `scripts/imap/e2e/checks.mjs` | `2090898fd8bc14e371a75f04d28653238ac669e4ec4411a92b91a59e396a7bc8` |
| `scripts/imap/e2e/README.md` | `859a6e76a33aeb2eb8ed4cfd75a8b3c1af79d84c7bf51dd4b051f3c6fe410597` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-pi-scheduler-terminal.md` | `c1da9ecfd81736bfe0a91eda80541c9734f571839489029dc5e75a2d45e72058` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-resource-findings.md` | `a4e987a95849d7881339ff5e6813df6434da5c7058ef188a03f0616317615af8` |

另讀本報告路徑與 `PI-BLOCKED.json`，原先均不存在。未讀 allowlist 外模組或原始執行產物；沒有需阻塞本次靜態複核的缺資訊，故未建立 PI-BLOCKED.json。

## Admission 接線與 barrier

定位：`run.mjs` 的 matrix `taskGroup` 第四參數、`workers.mjs` 的 `pageCapacity`／`taskGroup`／`workerGroup`。

- CLI 預設 `--page-concurrency 1`，整數範圍仍為 1..4。只有上限大於 1 才提供 admission callback；預設單 page 不新增 MemAvailable 讀取要求。
- callback 每次 `await readFile('/proc/meminfo','utf8')`，以 `MemAvailable` 的 kB 數值乘 1024 轉 bytes；缺少符合格式的欄位即 throw，不猜值或回退放行。
- `pageCapacity` 驗證 availableBytes 有限且非負、limit 為 1..4 整數，再回傳 `min(limit, tier)`：低於 5GiB 為 1；5GiB（含）至 8GiB（不含）最多 2；8GiB（含）以上至指定上限，最多 4。NaN／Infinity 等會拒絕。
- `taskGroup` 先 await admission 並驗回傳 capacity 為整數且在 1..concurrency，才 slice／呼叫本 batch 的 deferred tasks。admission 前與後均有 `control.check()`。
- batch 以 `workerGroup` 的 `Promise.allSettled` 等待所有 tasks；成功 page task 在 resolve 前 await `context.close()`。只有前 batch 成功收尾，才增加 offset、重新取樣並開下一 batch，沒有 sliding pool 或預先建立下批 context 的路徑。
- 同 fixture 的全部 batches 完成才切換 fixture；engine 外層仍使用預設 concurrency=1，前 engine 的 finally 清理完成才啟動下一 engine。既有 launch 前磁碟 gate、每 case 磁碟 gate 與 probes 前 abort check 保留。

這是每批取樣的 admission policy，不是記憶體預留，也不保證 batch 執行中 MemAvailable 不下降。

## 拒絕與 cleanup

讀取 rejection、格式 throw、`pageCapacity` 拒絕及非法 callback capacity 均落入 `taskGroup` admission catch：先 `control.fail(error)`，再 throw `control.error`，不啟動該 batch。錯誤向外進入 `workerResources` catch／finally；browser 與 server close 都會被發起，並以 allSettled 等待，cleanup rejection 亦保持可見並阻止後續 engine。

前 batch 若有 escaping failure，group 等待同批 peers 結束後拒絕，不再取樣或接納下批。成功 batch 才能宣稱 context 已逐一 close；失敗 page setup／capture 等仍沿用 browser-wide cleanup，不能宣稱每個 context 都走獨立 finally。close 失敗只能靜態確認已嘗試清理，不能證明 OS 資源實際釋放。

`workers.test.mjs` 的新增測試定義涵蓋：

1. limit=1..4 與 1／4.99／5／7.99／8GiB 的 tier 邊界、負數／NaN／Infinity 拒絕。
2. 每批 admission 時 active=0、completed 數與 offset 相符；受控 headroom 依序接納 1／2／4，結果順序與指定上限保留。
3. admission throw／capacity=5 時未啟動 page task，control.error 已設定且 browser／server 都嘗試 close。

測試不直接模擬 runner 的 `/proc/meminfo` 解析；該接線與格式失敗路徑由本次靜態閱讀確認。以上是測試定義，不是本人執行結果。

## 原門檻與證據隔離

- matrix 操作 timeout 仍為 3000ms、navigation timeout 為 15000ms；未見 admission 以加長 timeout、retry 或吞掉 FAIL 補救。`checks.mjs` SHA 與前 scheduler terminal 記錄完全相同，該檔產品斷言未改；allowlist 外 renderer、v32-checks、capture 等內部不重新簽證。
- 實際 `{iteration,engine,fixture,offset,capacity,availableBytes}` 只累積至 `pageAdmissions`，最後放入 `receipt.scheduler`；`report`／case results 沒有加入這些取樣資料。receipt 同時記錄指定 pageConcurrency、engineConcurrency=1 及 memoryAdaptive。
- results 仍按 id 排序，fingerprint 取完整 `JSON.stringify(report,null,2)+'\n'` bytes。兩輪比較沒有縮為 summary、刪除 evidence 或排除原有欄位；receipt 不是 results 指紋比較對象。
- 每輪寫 results 前仍重讀 sourceFiles 並核對 SHA，SOURCE_DRIFT 即中止；run.mjs／workers.mjs 仍在清單中。新版 source hashes 會反映新版來源，不能把跨版本 fingerprint 不同當成本輪兩次執行比較。
- admission 工具錯誤會進 runner 外層 catch、exit 2，不生成本輪完成 results 或最終成功 receipt；已完成前輪或舊輸出不會因此自動刪除，仍應保留並辨識其範圍。check FAIL／repeatability FAIL 的既有 exit 1 行為保留。

## 原 FAIL 與未驗界線

resource-findings 記載多 page WebKit 操作逾時與 MemAvailable 約 1GiB 同時出現；**不是唯一 root cause 證明**。本輪不把 admission policy 當成該 FAIL 已修復或可撤銷的證據，原 FAIL 應保留。其小矩陣數字是既有文件記載，本人未讀原始 receipt／results，不能獨立確認。

尚缺本人可核對的新版 native admission receipt、兩輪完整 results 及 browser 清理實證；MemAvailable 單次取樣也不能消除執行中資源壓力或其他 WebKit／產品失敗。這些是 scope／未驗風險，不是新產品驗收 gate，亦不阻塞本次 STATIC PASS。完整單 page 矩陣依既有主責流程仍待驗收。

## 建議主責驗收（本人未執行）

```sh
node --check scripts/imap/e2e/run.mjs
node --check scripts/imap/e2e/workers.mjs
node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs

# 既有小矩陣補測；不代表完整產品驗收，不需刻意製造低記憶體。
node scripts/imap/e2e/run.mjs --fixtures null-value --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-admission-p1
node scripts/imap/e2e/run.mjs --fixtures null-value --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --page-concurrency 4 --out .tmp/imap-v32-resume2-admission-p4
```

核對 receipt 的指定上限與逐批實際 capacity（高 headroom 時小矩陣仍可能不足四個 tasks），以及兩輪完整 results fingerprint、全部 FAIL 與 source drift 診斷。不得用後續成功覆寫或刪除舊 FAIL；本報告不新增完整矩陣／部署放行條件。
