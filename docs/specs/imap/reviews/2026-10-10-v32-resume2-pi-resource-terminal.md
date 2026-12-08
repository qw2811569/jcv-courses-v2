# IMAP v3.2 resume2：resource-wait／outer deadline 終局靜態複核

## 結論與範圍

**STATIC NOT PASS：有一項明確的 receipt 契約缺口（R-01）。** 資源等待、matrix／probe 外層 deadline、錯誤外傳及清理嘗試的可見接線均存在；但 receipt 未記錄完整 resourcePolicy，browser／probe 的 admission 取樣結果也未保存。另列出 Promise.race 與 cleanup 的殘餘計時界線，不把「await 有期限」簽成「所有背景工作及程序退出均有硬期限」。

本輪只複核前 memory-admission 之後的 delta，不重開產品、前 S-01 或既有產品 FAIL 審查，不新增產品 gate。已讀全部九個 allowlist 路徑；只寫本報告，未改 code、未執行任何命令或測試。**26 tools tests、0 FAIL 是本輪 brief 所述主責親跑結果；本人未跑，亦未取得原始測試輸出。** Pi 與主責同模型，非獨立跨模型簽字；native 完整矩陣仍 pending。

## 可核對來源

SHA256 為 task_read 回傳值；舊 admission terminal 的舊版 hashes／接線描述不覆蓋本輪程式。

| 路徑 | SHA256／狀態 |
| --- | --- |
| `scripts/imap/e2e/run.mjs` | `ed7e6a68c203b0c8f8d5f4d85acd8d8e33510994bb2fde1fc559f98f1e54b17e` |
| `scripts/imap/e2e/workers.mjs` | `105d66a21dd4fac3c384cf629050133808dd598f4a1942eba01769c97501fc64` |
| `scripts/imap/e2e/workers.test.mjs` | `8aeebeb1a9b52b2fbccc871b551c70ea921879f79674a8e3ef6bcfd130c5b30a` |
| `scripts/imap/e2e/README.md` | `67953a1407cda8810e391ad2f4e0bd53ab360c6d410fa73b8a0de8d876527937` |
| `scripts/imap/e2e/checks.mjs` | `2090898fd8bc14e371a75f04d28653238ac669e4ec4411a92b91a59e396a7bc8` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-pi-admission-terminal.md` | `0e230e82c315780c5e7ebcff14fe0fbc6ee23b3f31ff114028fdf1fd61d0c991` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/resume2-native-oom.json` | `5a61c3c6c61f95b1aaaac7718b08068767f7700628c32386f67447da643b90f9` |
| 本報告路徑 | 讀取時不存在 |
| `PI-BLOCKED.json` | 讀取時不存在；未建立 |

沒有需本人決策才能完成此靜態報告的問題。allowlist 外的 capture／probes／server 等內部及新版 native 執行產物未讀，不猜其行為。

## R-01：receipt 未完整記 resourcePolicy／admissions

**定位：** `run.mjs` 的 launchBrowser gate、matrix admission callback、probes 前 resourceAdmission，以及最後的 `receipt.scheduler`。

現有 receipt 記錄 `engineConcurrency`、`pageConcurrency`、`memoryAdaptive`、`resourceAdmission:true`、`caseDeadlineMs:120000`、`resourceWaitDeadlineMs:600000` 與 `pageAdmissions`。matrix 的每批成功 admission 保存 `{iteration,engine,fixture,offset,capacity,availableBytes,load,cpuCount}`，這部分可追溯。

但與本輪要求「receipt 記 resourcePolicy 與 admissions」仍有差距：

- 沒有完整 resourcePolicy 紀錄；至少 3GiB admission 下限、load 必須嚴格小於 2×availableParallelism、10秒 resample 與 5／8GiB capacity tiers 未序列化。布林 `resourceAdmission:true` 不是這些政策的具體值。
- browser launch 與 probe suite 前的 `resourceAdmission(...,1,...)` 回傳值被丟棄；只有 matrix batch 有 admission records，receipt 不能核對前兩類 gate 實際放行時的 sample。

sourceFiles 的 SHA 可綁定來源版本，但不等於要求中的明示 policy／實際 admission 證據。這是工具收據缺口，**不是產品或 OOM root-cause 缺口**。建議主責補存政策值及帶 phase／iteration／engine 的 launch、batch、probe 成功 admission；保留既有 batch offset／fixture 與指定上限，不把非確定性的資源取樣加入 results fingerprint。失敗輪次無需為補收據而產生 PASS。

## 資源 gate：可見控制流

- `sampleResources` 每次重新讀 `/proc/meminfo` 的 `MemAvailable`，kB 乘1024；缺欄位／read rejection 直接失敗。`resourceCapacity` 再驗有限非負 bytes／load 及正整數 cpuCount，不猜值或回退放行。
- `resourceCapacity` 在 availableBytes <3GiB 或 load >=2×cpuCount 時回傳0，恰好3GiB可放行、恰好2×cpuCount不可放行；cpuCount 來源為 `availableParallelism()`、load 來源為 `loadavg()[0]`。
- `resourceAdmission` 的循環只 check abort、讀資源、算 capacity、印 RESOURCE_WAIT、等待10秒，再取樣；沒有重試 goto、click、checkPage 或 capture。整段（含 resource read／delay）由600000ms boundedTask 包住。
- capacity 為 `min(limit,tier)`：低5GiB為1、5GiB含至8GiB不含最多2、8GiB含以上最多4；3GiB下限先阻止資源不足者進場。每個 batch，包括指定 concurrency=1，均先 admission，和舊 admission terminal 所述「只有大於1才取樣」不同。
- browser 接線為先 checkDisk → resourceAdmission → **再 checkDisk** → launch，故等待後磁碟不足不會啟動 browser。每個 matrix case 也在 batch admission 後、newContext 前 checkDisk；probe admission 後沒有額外 checkDisk，但不在此啟動新 browser，不擴張既有磁碟 gate 範圍。
- engine 外層 `taskGroup` 預設 concurrency=1；batch 由 `workerGroup` allSettled 等待已接納 peers。正常 task 在 resolve 前 await context.close，下一批才重新 admission，沒有跨 batch 預建 context。
- resource read／格式／sample 驗證／deadline 錯誤在 resourceAdmission catch 發布 `control.fail` 並外傳。launch gate 拒絕時，已啟動的 server 由 workerResources finally 清理，browser 尚未 launch；batch／probe 拒絕時則嘗試 browser 與 server cleanup。後續 batch／engine 不再接納。

## 外層120秒與 cleanup：通過項及殘餘界線

**可見通過項：** matrix deferred task 的 boundedTask closure 從 `control.check`、checkDisk、newContext／newPage／clock／route，涵蓋 goto、checkPage、diagnostics、所有 capture、results.push、context.close 與記錄；不是只包 goto。probe closure 亦包含 context／page 握手、route、probeSuite、capture、results.push 及 context.close。資源等待在 case／suite 120秒之外，使用其自己的10分鐘 deadline。

boundedTask timer 的 rejection 發生在 inner case catch／probeSuite 包覆之外，因此不能被降級成 `case.completed` 或 `probes.completed` 的產品 FAIL。matrix 透過 workerGroup、probe 直接透過 workerResources 向外失敗；runner 走 exitCode=2。taskGroup 只有成功才進後續批／engine。未完整輪次不走本輪 results／summary 寫入，也不生成本次最終 receipt；即使某 task 已先 results.push、尚在 context.close，close timeout 仍令整輪失敗。

**殘餘計時與清理限制（不新增產品 gate）：**

1. `boundedTask` 是 Promise.race，不會取消 run。120秒拒絕後，原 task 的 pending newContext／evaluate／capture 等可能仍存在；matrix workerGroup 會先等同批 bounded peers settled 才發布 group failure，故 cleanup 不保證就在單個 timer 到期當刻開始。若原 task 在此間恢復，它沒有逐步 abort check，可能继续操作或追加記憶體中的 results。這不會把該失敗輪次寫成 PASS，但不能宣稱120秒後產品操作已硬停止。
2. resourceAdmission timeout 後已發布 abort；若 pending read／delay稍後回來，循環的 control.check 阻止再次放行。底層 read 本身未取消，正常10秒 delay也不在 timeout 時立即清除；因此「最多10分鐘」是等待者的 rejection deadline，不是所有底層 promise 的強制終止證明。
3. `workerResources.finally` 以 allSettled 同時嘗試 browser.close 與 server.close，包含同步 throw／非同步 rejection；任一拒絕會保持錯誤並阻止後续 engine。但是 close **没有外層 deadline**，startServer／browser.launch 與 gate 的 checkDisk 也未由 case deadline 包覆。若其中永久 pending，runner 可能尚未到最外層 catch，不能簽成「整個程序必在固定時間內 exit2」。本輪未取得 native close 卡死證據，這是可見的不保證界線，不把它冒充已發生故障。
4. 個別 context 沒有獨立 finally；setup／capture 等 escaping failure 依賴 browser-wide cleanup。靜態可確認已嘗試 close，不能證明 OS children 實際消失。Promise.race 的輸家仍有 rejection handler，和「已取消／已清理」是不同概念。

若主責的「bounded」要涵蓋背景工作停止或程序退出硬上限，現有 race／cleanup 尚不足；應以工具取消／清理測試處理，不用放寬產品操作 timeout 代替。本報告的明確契約 finding 為 R-01，不據此新增產品放行條件。

## 原門檻、完整 bytes 與 source drift

matrix 明示 `setDefaultTimeout(3000)`、`setDefaultNavigationTimeout(15000)`；probe 明示3000ms default timeout。`checks.mjs` SHA 與前 admission review 相同，產品斷言未在此檔變動。capture 的20秒內部期限及 probe navigation 個別設定在 allowlist 外，缺其來源可核對；不宣稱本人重驗過它們，也未見本輪可讀 delta 放寬門檻。

report 仍為完整 `{schema,sourceFiles,evidence,coverage,summary,results}`，results 先按 id 排序；fingerprint 仍取完整 `JSON.stringify(report,null,2)+'\n'` bytes。資源等待／取樣只在 console 與 receipt，不混入 results evidence 或刪減比較欄位。每輪寫 results 前重讀 sourceFiles 檢查 SHA，run／workers 都在清單中，SOURCE_DRIFT 直接 exit2。產品 FAIL 或兩輪完整 fingerprint 不同維持 exit1。

失敗不會自動清除相同 out 目錄裡的舊 receipt／前輪 results；建議使用獨立輸出目錄並核對本次 exit code，不把歷史檔案當本次完整 PASS。這是既有輸出辨識風險，非本輪新產品 gate。

## native OOM 證據與未驗範圍

提供的 native JSON 記載 `2026-10-10(Sat) 04:07:10 UTC` kernel `global_oom`，殺掉 `chrome-headless` PID 2629575；completedCases=0，matrix 握手未完成／未取得驗收。它證明 global OOM 及被殺的程序名稱／PID，**沒有證明該 PID 對 matrixPid 2629261 的精確祖系，也沒有證明全部既有個別 FAIL 的唯一 root cause**。後附 memory／load snapshot 不是可推定的 kill 瞬間資源值。

3GiB／load gate 是取樣 admission，非記憶體預留；放行後系統仍可出現資源下降／OOM。本輪不撤銷舊 FAIL，不把等待政策或主責 tools tests 算作 native 完整矩陣 PASS。尚缺新版完整兩輪 results／receipt、實際 timeout 後 browser children 清理證據；這些為未驗範圍，不要求受限 worker 越界讀檔。

## 建議主責驗收（本人未執行）

```sh
node --check scripts/imap/e2e/run.mjs
node --check scripts/imap/e2e/workers.mjs
node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs

# 獨立輸出路徑；小矩陣不代表完整產品驗收。
node scripts/imap/e2e/run.mjs --fixtures full --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-resource-p1
node scripts/imap/e2e/run.mjs --fixtures full --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --page-concurrency 4 --out .tmp/imap-v32-resume2-resource-p4

# native 資源允許後，沿用完整矩陣／既有 audit；仍 pending。
node scripts/imap/e2e/run.mjs --out .tmp/imap-v32-resume2-resource-full --repeat 2
node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-resume2-resource-full .tmp/imap-v32-resume2-resource-dimension-audit.json
```

既有 workers tests 定義涵蓋不足記憶體／load 等待後放行、resource read 永久 pending 的 deadline／server清理，以及 page握手 deadline 等同批peer後清理並阻止下一engine；未執行結果不在此簽證。建議額外用受控假 clock／deferred mocks 核對 resource read rejection／非法 sample、probe 外層 deadline、等待後 disk denial，以及 race 輸家延遲完成／close永久 pending 的行為；不需刻意製造 native OOM。補齊 R-01 後核對各 phase admissions 與完整 resourcePolicy、完整 results bytes／source drift／exit code，並保留舊 FAIL。
