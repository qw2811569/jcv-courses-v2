# IMAP v3.2 resume2：R-01 receipt 契約補修終局靜態複核

## 結論與範圍

**STATIC PASS（僅前 R-01 receipt 契約缺口已補齊）。** 本版以同一凍結 `RESOURCE_POLICY` 驅動實作並寫入 receipt，保存 browser／matrix／probe-suite 成功放行 sample；batch 保留原 `pageAdmissions` 並記實際 `admittedTasks`。取樣時鐘含完整西元年及 UTC 星期，政策／sample 不加入 results 指紋，browser 等待後仍重查磁碟才 launch。

只複核前報 R-01 補修，不重開產品、既有 resource gate／deadline 或舊 FAIL；前報 Promise.race 不取消、cleanup 無硬期限仍是殘餘界線，不列新 bug。README 已明示不保證 OS 記憶體預留、Promise 全部取消或 OS 退出硬期限。

已完整讀取本輪七個 allowlist 路徑（兩個尚不存在的可寫檔亦已確認）；只新增本報告，未改 code、未執行命令或測試。Pi 與主責同模型，**不是獨立跨模型簽字**。無需補問才能完成此靜態複核，未建立 `PI-BLOCKED.json`。

## 本輪來源

SHA256 均為 `task_read` 回傳值，不沿用前報的舊版程式 hashes。

| 路徑 | SHA256／讀取狀態 |
| --- | --- |
| `scripts/imap/e2e/run.mjs` | `25b0048fa3cdb9c670b50694cd3d414d88c2776acd6e4d2aeaa48f4ae12c7d39` |
| `scripts/imap/e2e/workers.mjs` | `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388` |
| `scripts/imap/e2e/workers.test.mjs` | `8aeebeb1a9b52b2fbccc871b551c70ea921879f79674a8e3ef6bcfd130c5b30a` |
| `scripts/imap/e2e/README.md` | `d1165af33364d5073dac4c568c8b5f5dd379e89b9246a3eb7e318374ebc9ede8` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-pi-resource-terminal.md` | `90b5cbcd4f4db8d62242b97c7a6e85b96be92a29d816da2434e6f4211735fe27` |
| 本報告路徑 | 讀取時不存在；本輪新增 |
| `PI-BLOCKED.json` | 讀取時不存在；未建立 |

前 resource-terminal 是舊版 finding 的依據，不是本輪 native 證據；其 allowlist 外資料與執行結論未由本人重新驗證。

## R-01 關閉證據

### 1. 政策由實作與 receipt 共用

`workers.mjs` 匯出 `Object.freeze(...)` 的 `RESOURCE_POLICY`，`run.mjs` 匯入同一物件，最後寫入 `receipt.scheduler.resourcePolicy`：

| 政策欄位 | 值／用途 |
| --- | --- |
| `maxPages` | 4；最高容量 tier |
| `minAvailableBytes` | `3*1024**3`；低於 3 GiB 不放行 |
| `twoPageAvailableBytes` | `5*1024**3`；至少 5 GiB 可至 2 pages |
| `fourPageAvailableBytes` | `8*1024**3`；至少 8 GiB 可至指定上限、最多 4 pages |
| `loadLimitPerCPU` | 2；load 必須嚴格小於 `2*cpuCount` |
| `resourcePollIntervalMs` | 10000；預設等待後重新取樣 |
| `resourceWaitTimeoutMs` | 600000；資源等待者期限 |
| `caseTimeoutMs` | 120000；matrix case／probe-suite 外層期限 |

`pageCapacity`／`resourceCapacity`、預設 resource delay／deadline 與 runner 的 case／suite deadlines 使用上述常數。receipt 的 `caseDeadlineMs`、`resourceWaitDeadlineMs` 也直接取同一物件，非另抄政策值。live CPU 來自每次 sample 的 `availableParallelism()`，load 為 `loadavg()[0]`。

### 2. 三種 phase 保存成功放行 sample

`resourceAdmission` 成功回傳 `{capacity,...sample}`；runner 將以下紀錄寫入 `scheduler.resourceAdmissions`：

- **browser：** `phase:'browser'`、`iteration`、`engine` 與成功 admission 全部欄位；位於等待完成、第二次 `checkDisk` 成功後、實際 launch 前。
- **matrix：** `phase:'matrix'`、`iteration`、`engine`、`fixture`、`offset`、`admittedTasks` 與全部 admission 欄位。`admittedTasks = Math.min(admitted.capacity,matrix.length-offset)`，區分容量與尾批實際任務數。
- **probe-suite：** `phase:'probe-suite'`、`iteration`、`engine` 與全部 admission 欄位；位於 full fixture suite 的 bounded task 前。

同一 matrix row 同時 push 到原 `pageAdmissions` 與新 `resourceAdmissions`，原 batch 的 fixture／offset／capacity／資源 sample 仍保留，並增加 phase／實際任務數。browser／probe 請求容量為 1；此數值不是 OS 預留或 suite 內 context 數的證明。

每次 `sampleResources` 新建 `Date`，`clockUTC` 使用 `toISOString()` 加 UTC `weekday:'short'`，因此含完整西元年與星期；`availableBytes`、`load`、`cpuCount` 同步保存在成功 admission。等待樣本仍由 `RESOURCE_WAIT` 記錄，receipt 保存的是成功放行樣本，不假稱所有等待歷程或工作已完成。

### 3. 指紋隔離與等待後磁碟 gate 保持

`results.json` 的 report 仍只組成 `{schema,sourceFiles,evidence,coverage,summary,results}`；fingerprint 仍雜湊完整 `JSON.stringify(report,null,2)+'\n'`。`resourcePolicy`、`resourceAdmissions`、`pageAdmissions` 只加入最終 receipt，不把非確定性的資源時鐘／sample 放進 results。run／workers 仍受 `sourceFiles` SHA 與寫出 results 前的 SOURCE_DRIFT 檢查約束。

browser 控制流明確是 `checkDisk → resourceAdmission（可等待）→ checkDisk → 保存 admission → launch`。matrix batch 放行後，每個 deferred case 仍在 `newContext` 前 `checkDisk`。probe 不在此 launch 新 browser；不因本次 receipt 修補另擴張前輪已確認的磁碟 gate 範圍。

### 4. 文件界線已明示

README 最後一段明講：政策與資源樣本僅在 receipt、非 OS 記憶體預留；probe-suite 的 noscript 第二 context 仍受原 max4 上限；外層期限只使等待者拒絕並進入既有 cleanup，未證所有 Promise 被取消或 OS 退出有硬期限。這與可見實作及前報殘餘界線一致。

## 執行證據與未解界線

- **僅 brief 提供、本人未見原始產物：** 上一版 native 小矩陣兩輪各 969 checks、0 FAIL、相同 fingerprint，耗時 389 秒，實際 capacity 1／2。這不是本輪最新版、也不是全矩陣 PASS。
- **本輪狀態：** 主責最新版 26 tools tests 再驗中；本人未親跑，不宣稱已取得最新版 26 tests PASS。讀到的 workers tests 有 gate／deadline／cleanup 等測試定義，不能以定義代替執行結果。
- **缺的證據：** 本輪最新版 tests 原始輸出、native receipt／兩輪 results 與全矩陣執行產物；allowlist 外工具內部未讀。缺這些不妨礙關閉本次具體靜態 R-01，但不可升格為執行驗收。
- **沿用殘餘界線：** Promise.race 不取消底層工作；cleanup、browser launch 等未證程序退出硬上限；成功 sample 不預留資源、不保證其後無 OOM。失敗重用 out 目錄可能留下舊產物，驗收應使用獨立目錄並核對 exit code。上述均非本輪新增 finding。

## 建議主責驗收（本人未執行）

```sh
node --check scripts/imap/e2e/run.mjs
node --check scripts/imap/e2e/workers.mjs
node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs

# 最新版小矩陣；不可稱全矩陣驗收。
node scripts/imap/e2e/run.mjs --fixtures full --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --page-concurrency 4 --out .tmp/imap-v32-resume2-receipt-small
```

核對新 receipt 的完整 policy、三種 phase、每筆完整年／UTC 星期及資源欄位；matrix rows 與 pageAdmissions 一致，`admittedTasks` 對應 capacity／尾批剩餘任務，兩輪 results 完整 bytes 指紋一致。高容量未實際出現時如實記錄，不要求為此製造資源壓力。

若要取得最新版完整矩陣驗收，資源允許後另跑既有流程（不是本次 STATIC PASS 的新增 gate）：

```sh
node scripts/imap/e2e/run.mjs --out .tmp/imap-v32-resume2-receipt-full --repeat 2
node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-resume2-receipt-full .tmp/imap-v32-resume2-receipt-dimension-audit.json
```
