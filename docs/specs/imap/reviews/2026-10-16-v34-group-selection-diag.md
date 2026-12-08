# v3.4 群組切換診斷與 staging 收尾

日期：2026-10-16(Fri)。本次完成指定 WebKit 80 次與 Chromium 5 次診斷；不替代夜間完整矩陣驗收，v3.4 原 NO-GO 不變。

## 結果與證據邊界

本輪沒有重現 `parallel.group-selection` 的互動例外，因此沒有可回報的新 exception name/message，也沒有失敗瞬間截圖。夜間兩筆真實 exception 已被舊 catch 丟棄，只剩 `interaction failed or timed out`，不能從本輪零失敗還原成 TimeoutError、pointer 遮擋或 element not stable。新 catch 保留舊 `error` 字串，另存去 ANSI／URL 帳密遮罩／第一段且最多 500 字元的 `name`、`message`。門檻、timeout、檢查判定均未改。

本機 33 項單元測試、3 項 native-preflight tests、17 項 deploy-scope checks 與 7 項 forced-command rejection 全部 PASS；開發機未啟動瀏覽器。程式獨立 commit：`e97e4b7`。

## 執行設計

- 執行主機由 Compute 與 native metadata 核對為 `jcv-staging`，instance ID `3948745368206475401`。開發端開工 shared-context check PASS，revision 37。
- 對照組使用 b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59 bundle 對應 source commit `23049d12d463ef56193e40bb554d543f4c171448` 的 renderer／fixture；27 個 render 檔案與 bundle manifest 逐 SHA 相同。b33c3e37 是 bundle SHA，不是 Git commit。
- 實驗組 fixture 由 `e97e4b7` 來源產生；HTML SHA 與夜間失敗 case 完全相同。兩組皆為 frozen `signed-top` synthetic，封存交易日 2026-10-08(Thu)，不是新行情。
- 使用夜間已安裝的 Playwright 1.59.1／WebKit，原 `PLAYWRIGHT_BROWSERS_PATH=/home/chenkuichen/.local/share/imap-v34-acceptance-20261016/browsers`，本輪未安裝套件。
- 同一支本次 harness、完整 `checkPage` 前置與後續檢查；先 1280px，後 1440px；各寬度交錯 v3.3／v3.4 各 20 次，每次新 context／normal motion、900px 高；序列執行，一次一頁。最後 Chromium 1280px v3.4 ×5。
- 同樣維持預設互動 timeout 3000ms、navigation 15000ms、固定 audit Date 2026-10-10(Sat) 12:00:00 +0800，無 force click／timeout 放寬。
- fixture bytes 從開發端非瀏覽器產生後傳入 staging 的獨立私人診斷目錄，以 loopback offline server 載入；跨 origin request 阻擋。本輪是 STAGING LOCAL_FIXTURE 診斷，不是 HTTPS 或部署驗收。
- `attemptMs` 從 group-selection 首次定位第二個 option 到該 attempt 判定；另留整個 case 時間、load1 起迄與 attempt 完成值。DOM 數值為 `locator("*").count()` 的元素數，非含文字／註解的 Node 總數；load/end 各記一次，不冒充失敗當下數值。
- E1 原生 click／picker action 例外會先記完整 Playwright message／actionability log、當下 geometry／load1，再擷取 E1 與重播按鈕可視範圍，才交回原 catch。無失敗的執行不產生失敗截圖。
- 與夜間矩陣的界線：夜間 page-concurrency=2，兩失敗幾乎同時開始；本輪 serial 且未啟用夜間每 100ms 的 observeCase sampler／完整矩陣 probes。此差異不能消除原 FAIL。

## 失敗率與耗時

| browser | width | version | FAIL / N | rate | attempt median ms | attempt min–max ms | load1 min–max |
|---|---:|---|---:|---:|---:|---:|---:|
| webkit | 1280 | v33 | 0/20 | 0.0% | 842.4 | 801.8–943.7 | 0.97–4.98 |
| webkit | 1280 | v34 | 0/20 | 0.0% | 847.3 | 798.1–908.8 | 2.00–5.12 |
| webkit | 1440 | v33 | 0/20 | 0.0% | 874.6 | 848.8–1049.5 | 4.06–5.33 |
| webkit | 1440 | v34 | 0/20 | 0.0% | 883.0 | 846.1–926.5 | 3.97–5.52 |
| chromium | 1280 | v34 | 0/5 | 0.0% | 271.8 | 260.5–310.7 | 2.56–4.22 |

零失敗只是本輪觀測；每組 20 次不能證明不存在間歇失敗。

## 頁面尺寸與原因判斷

| version | signed-top HTML bytes | DOM elements at load | DOM elements at end | HTML SHA256 |
|---|---:|---:|---:|---|
| v33 | 201,515 | 4263 | 4929 | `094a06bc89873cda90ea2180b1e08ff6a2ef4136c0e0239186328218e70229f9` |
| v34 | 280,422 | 5537 | 6203 | `399cd6bd7258a1560a7cb8435a65e071ae179f4f0520b77b0a401cdec9f3961a` |

本 fixture 的 HTML 增加 39.2%，載入時 DOM 元素增加 29.9%；不是把不同頁面的約 198K→287K 或 DOM 約加倍估計直接當實測。兩組同口徑均完成指定次數，沒有得到大小與失敗率的正相關證據，也沒有隔離大小的因果實驗。

夜間原件兩失敗的整個 case telemetry：

| case | began (Taipei) | load1 min / median / max | CPU busy median | CPU PSI some median |
|---|---|---:|---:|---:|
| signed-top-webkit-1280-normal | 2026-10-16(Fri) 02:41:38 +0800 | 2.13 / 3.42 / 4.76 | 94.87% | 66.46% |
| signed-top-webkit-1440-normal | 2026-10-16(Fri) 02:41:38 +0800 | 2.13 / 3.54 / 4.86 | 94.87% | 66.18% |

這些是整個 case 的樣本，不能定位 group-selection 當下，也不能以 load1 未達 8 就推定沒有 CPU contention。暫列 WebKit 兩頁併行／CPU contention／互動同步為候選；尚無真實 actionability exception，不能定案。

建議修法（本次不實作）：先讓下一次實際失敗留下新 name/message 與 E1 截圖，再依訊息處理。若確認 replay button 的穩定性或遮擋，評估讓 group-selection 比照既有 `parallel.replay-selection` 使用同一套 `centerClick`／native-layout synchronization；若卡在 selector 或 selectOption，則修該步驟的狀態同步。不要先放寬 timeout、force click、刪檢查，或用本輪零失敗覆蓋夜間 NO-GO。

## 收尾與 service 失敗根因

夜間 service 原錯誤是 `REPLAY_FAILED:IMAP_PUBLISH_BUSY`。回到 baseline `fee08f27…` 後，`siteLock` 用 `mkdir(state/publish.lock)`；v3.4 留下同名的 0-byte regular flock 檔案。live `lslocks` 無 IMAP holder，仍會因既有 regular file 而拒絕 mkdir。這是鎖格式跨版本的還原問題，與瀏覽器 group-selection 錯誤分開。

已先停止／drain IMAP service、確認沒有 IMAP runner／writer，取得 admin 與 run/publish kernel locks，再把兩個空鎖檔保留至 `/opt/jcv-imap-staging/backups/v34-20261016-adapter/diag-drained-{run,publish}.lock`；未刪除。adapter 由指定 `before.mjs` 恢復，讀回 SHA `1a8c1f904ccac5db81d577fccba354d09e2999cb23e35a90530dd6e48e438e73`；候選 adapter 另留 `diag-restore-candidate.mjs`。

依序切回原 early `20261008-1520-123da95d`、full `20261009-1808-68032391`，兩次皆通過既有 authenticated HTTP manifest bytes／SHA、路由、MIME、cache 與 access guards。P2 health 200、PID 670／NRestarts 0／unit SHA 不變，timer disabled/inactive；程式 pointer 與 nginx 檔案 SHA 回比夜間開工基線；原 raw/cache 539 項逐 SHA 保留，夜間新增 46 項亦留存（合計 585 項），沒有為了還原刪除原件。未執行 rollback-program 或 pipeline replay；FinMind 0、真 Telegram 0，未主動操作正式機。nginx／P2／防火牆皆未修改。

收尾開始：2026-10-16(Fri) 11:49:38 +0800。VM 讀回 **TERMINATED**；native stop operation endTime=2026-10-16(Fri) 11:51:00 +0800，spend 唯一 running 區間 `2026-10-16T01:01:48.440000+08:00` → `2026-10-16T11:51:00.311000+08:00`，僅該區間變更，沒有填估計 stop。

開發端 shared refresh/check PASS，revision 39、state SHA `89c273a22f3e9dd96869c8fdf0bed8467f5f2da61337e90ebdafd20c62cb3aa7`。本次僅重查 staging Compute；其他 VM／IAM／billing 保留原快照時間，未連正式機。既有非秘密 autosync 原 timer 於 2026-10-16(Fri) 11:52:16 +0800 自然同步 PASS，收據讀回兩端 revision 39／state SHA 相同；本輪沒有手動連正式端。

補查發現 staging 並無 shared-context profile；既有 manual receiver 因 `invalid live profile` 中止，沒有建立／覆寫 live profile。只留下獨立診斷目錄中的非秘密 kit；本次所有實際目標均以開發端 PASS profile＋fresh Compute/native metadata 核對，未把 kit 當兩端同步成功。

## 逐次結果（WebKit 80 次＋Chromium 5 次）

| id | start Taipei | result | name / message | attempt ms | case ms | load1 | HTML bytes | DOM load / end |
|---|---|---|---|---:|---:|---:|---:|---:|
| webkit-1280-v33-01 | 2026-10-16(Fri) 11:19:38 +0800 | PASS | — | 879.3 | 23818.4 | 0.97 | 201515 | 4263 / 4929 |
| webkit-1280-v34-01 | 2026-10-16(Fri) 11:20:01 +0800 | PASS | — | 862.5 | 22546.8 | 2.00 | 280422 | 5537 / 6203 |
| webkit-1280-v33-02 | 2026-10-16(Fri) 11:20:23 +0800 | PASS | — | 832.8 | 21500.2 | 3.14 | 201515 | 4263 / 4929 |
| webkit-1280-v34-02 | 2026-10-16(Fri) 11:20:45 +0800 | PASS | — | 866.3 | 22293.3 | 3.37 | 280422 | 5537 / 6203 |
| webkit-1280-v33-03 | 2026-10-16(Fri) 11:21:07 +0800 | PASS | — | 843.9 | 20693.8 | 4.09 | 201515 | 4263 / 4929 |
| webkit-1280-v34-03 | 2026-10-16(Fri) 11:21:28 +0800 | PASS | — | 827.5 | 20881.6 | 3.72 | 280422 | 5537 / 6203 |
| webkit-1280-v33-04 | 2026-10-16(Fri) 11:21:49 +0800 | PASS | — | 801.8 | 20406.6 | 4.24 | 201515 | 4263 / 4929 |
| webkit-1280-v34-04 | 2026-10-16(Fri) 11:22:09 +0800 | PASS | — | 854.2 | 21586.7 | 5.12 | 280422 | 5537 / 6203 |
| webkit-1280-v33-05 | 2026-10-16(Fri) 11:22:31 +0800 | PASS | — | 852.0 | 20850.7 | 4.98 | 201515 | 4263 / 4929 |
| webkit-1280-v34-05 | 2026-10-16(Fri) 11:22:52 +0800 | PASS | — | 899.1 | 21830.8 | 4.19 | 280422 | 5537 / 6203 |
| webkit-1280-v33-06 | 2026-10-16(Fri) 11:23:14 +0800 | PASS | — | 836.6 | 20951.9 | 3.82 | 201515 | 4263 / 4929 |
| webkit-1280-v34-06 | 2026-10-16(Fri) 11:23:35 +0800 | PASS | — | 846.7 | 20952.8 | 3.71 | 280422 | 5537 / 6203 |
| webkit-1280-v33-07 | 2026-10-16(Fri) 11:23:55 +0800 | PASS | — | 832.6 | 20344.8 | 4.22 | 201515 | 4263 / 4929 |
| webkit-1280-v34-07 | 2026-10-16(Fri) 11:24:16 +0800 | PASS | — | 828.8 | 20822.3 | 4.62 | 280422 | 5537 / 6203 |
| webkit-1280-v33-08 | 2026-10-16(Fri) 11:24:37 +0800 | PASS | — | 943.7 | 20928.0 | 3.78 | 201515 | 4263 / 4929 |
| webkit-1280-v34-08 | 2026-10-16(Fri) 11:24:58 +0800 | PASS | — | 820.2 | 21197.1 | 3.94 | 280422 | 5537 / 6203 |
| webkit-1280-v33-09 | 2026-10-16(Fri) 11:25:19 +0800 | PASS | — | 842.3 | 20661.7 | 4.29 | 201515 | 4263 / 4929 |
| webkit-1280-v34-09 | 2026-10-16(Fri) 11:25:40 +0800 | PASS | — | 908.8 | 21421.3 | 4.65 | 280422 | 5537 / 6203 |
| webkit-1280-v33-10 | 2026-10-16(Fri) 11:26:01 +0800 | PASS | — | 845.1 | 21419.8 | 4.98 | 201515 | 4263 / 4929 |
| webkit-1280-v34-10 | 2026-10-16(Fri) 11:26:22 +0800 | PASS | — | 818.1 | 20940.5 | 4.73 | 280422 | 5537 / 6203 |
| webkit-1280-v33-11 | 2026-10-16(Fri) 11:26:43 +0800 | PASS | — | 845.2 | 20589.3 | 4.50 | 201515 | 4263 / 4929 |
| webkit-1280-v34-11 | 2026-10-16(Fri) 11:27:04 +0800 | PASS | — | 844.0 | 21090.4 | 4.13 | 280422 | 5537 / 6203 |
| webkit-1280-v33-12 | 2026-10-16(Fri) 11:27:25 +0800 | PASS | — | 831.1 | 20366.4 | 4.12 | 201515 | 4263 / 4929 |
| webkit-1280-v34-12 | 2026-10-16(Fri) 11:27:45 +0800 | PASS | — | 825.5 | 20901.5 | 4.44 | 280422 | 5537 / 6203 |
| webkit-1280-v33-13 | 2026-10-16(Fri) 11:28:06 +0800 | PASS | — | 832.3 | 20522.6 | 4.25 | 201515 | 4263 / 4929 |
| webkit-1280-v34-13 | 2026-10-16(Fri) 11:28:27 +0800 | PASS | — | 848.0 | 20982.0 | 4.84 | 280422 | 5537 / 6203 |
| webkit-1280-v33-14 | 2026-10-16(Fri) 11:28:48 +0800 | PASS | — | 820.9 | 20359.4 | 4.88 | 201515 | 4263 / 4929 |
| webkit-1280-v34-14 | 2026-10-16(Fri) 11:29:08 +0800 | PASS | — | 865.0 | 20569.2 | 4.27 | 280422 | 5537 / 6203 |
| webkit-1280-v33-15 | 2026-10-16(Fri) 11:29:29 +0800 | PASS | — | 807.2 | 20379.6 | 4.65 | 201515 | 4263 / 4929 |
| webkit-1280-v34-15 | 2026-10-16(Fri) 11:29:49 +0800 | PASS | — | 798.1 | 20799.6 | 4.08 | 280422 | 5537 / 6203 |
| webkit-1280-v33-16 | 2026-10-16(Fri) 11:30:10 +0800 | PASS | — | 866.2 | 20543.8 | 4.15 | 201515 | 4263 / 4929 |
| webkit-1280-v34-16 | 2026-10-16(Fri) 11:30:31 +0800 | PASS | — | 823.3 | 21350.1 | 4.03 | 280422 | 5537 / 6203 |
| webkit-1280-v33-17 | 2026-10-16(Fri) 11:30:52 +0800 | PASS | — | 842.6 | 20518.2 | 3.65 | 201515 | 4263 / 4929 |
| webkit-1280-v34-17 | 2026-10-16(Fri) 11:31:12 +0800 | PASS | — | 885.8 | 21533.8 | 3.37 | 280422 | 5537 / 6203 |
| webkit-1280-v33-18 | 2026-10-16(Fri) 11:31:34 +0800 | PASS | — | 819.9 | 20165.7 | 3.71 | 201515 | 4263 / 4929 |
| webkit-1280-v34-18 | 2026-10-16(Fri) 11:31:54 +0800 | PASS | — | 805.9 | 21569.9 | 3.85 | 280422 | 5537 / 6203 |
| webkit-1280-v33-19 | 2026-10-16(Fri) 11:32:16 +0800 | PASS | — | 887.0 | 21685.7 | 4.39 | 201515 | 4263 / 4929 |
| webkit-1280-v34-19 | 2026-10-16(Fri) 11:32:38 +0800 | PASS | — | 898.3 | 21671.8 | 4.55 | 280422 | 5537 / 6203 |
| webkit-1280-v33-20 | 2026-10-16(Fri) 11:32:59 +0800 | PASS | — | 925.9 | 20741.2 | 4.46 | 201515 | 4263 / 4929 |
| webkit-1280-v34-20 | 2026-10-16(Fri) 11:33:20 +0800 | PASS | — | 849.5 | 20717.2 | 4.90 | 280422 | 5537 / 6203 |
| webkit-1440-v33-01 | 2026-10-16(Fri) 11:33:41 +0800 | PASS | — | 865.1 | 20774.1 | 5.33 | 201515 | 4263 / 4929 |
| webkit-1440-v34-01 | 2026-10-16(Fri) 11:34:01 +0800 | PASS | — | 846.1 | 20971.5 | 5.37 | 280422 | 5537 / 6203 |
| webkit-1440-v33-02 | 2026-10-16(Fri) 11:34:22 +0800 | PASS | — | 857.5 | 20227.1 | 5.31 | 201515 | 4263 / 4929 |
| webkit-1440-v34-02 | 2026-10-16(Fri) 11:34:43 +0800 | PASS | — | 877.4 | 21300.2 | 4.77 | 280422 | 5537 / 6203 |
| webkit-1440-v33-03 | 2026-10-16(Fri) 11:35:04 +0800 | PASS | — | 1049.5 | 20717.1 | 4.69 | 201515 | 4263 / 4929 |
| webkit-1440-v34-03 | 2026-10-16(Fri) 11:35:25 +0800 | PASS | — | 882.4 | 22051.8 | 4.37 | 280422 | 5537 / 6203 |
| webkit-1440-v33-04 | 2026-10-16(Fri) 11:35:47 +0800 | PASS | — | 859.5 | 21410.7 | 4.59 | 201515 | 4263 / 4929 |
| webkit-1440-v34-04 | 2026-10-16(Fri) 11:36:08 +0800 | PASS | — | 907.7 | 21724.0 | 4.38 | 280422 | 5537 / 6203 |
| webkit-1440-v33-05 | 2026-10-16(Fri) 11:36:30 +0800 | PASS | — | 873.2 | 21543.5 | 4.48 | 201515 | 4263 / 4929 |
| webkit-1440-v34-05 | 2026-10-16(Fri) 11:36:51 +0800 | PASS | — | 870.0 | 21310.9 | 4.24 | 280422 | 5537 / 6203 |
| webkit-1440-v33-06 | 2026-10-16(Fri) 11:37:13 +0800 | PASS | — | 891.3 | 21118.2 | 4.58 | 201515 | 4263 / 4929 |
| webkit-1440-v34-06 | 2026-10-16(Fri) 11:37:34 +0800 | PASS | — | 883.6 | 20894.6 | 4.52 | 280422 | 5537 / 6203 |
| webkit-1440-v33-07 | 2026-10-16(Fri) 11:37:55 +0800 | PASS | — | 848.8 | 20532.9 | 4.11 | 201515 | 4263 / 4929 |
| webkit-1440-v34-07 | 2026-10-16(Fri) 11:38:15 +0800 | PASS | — | 909.2 | 21460.9 | 4.89 | 280422 | 5537 / 6203 |
| webkit-1440-v33-08 | 2026-10-16(Fri) 11:38:37 +0800 | PASS | — | 895.6 | 20830.3 | 4.38 | 201515 | 4263 / 4929 |
| webkit-1440-v34-08 | 2026-10-16(Fri) 11:38:58 +0800 | PASS | — | 849.9 | 21873.9 | 4.47 | 280422 | 5537 / 6203 |
| webkit-1440-v33-09 | 2026-10-16(Fri) 11:39:20 +0800 | PASS | — | 890.7 | 20359.5 | 4.36 | 201515 | 4263 / 4929 |
| webkit-1440-v34-09 | 2026-10-16(Fri) 11:39:40 +0800 | PASS | — | 858.1 | 20873.1 | 4.12 | 280422 | 5537 / 6203 |
| webkit-1440-v33-10 | 2026-10-16(Fri) 11:40:01 +0800 | PASS | — | 875.7 | 20892.6 | 4.76 | 201515 | 4263 / 4929 |
| webkit-1440-v34-10 | 2026-10-16(Fri) 11:40:22 +0800 | PASS | — | 890.3 | 21514.9 | 4.46 | 280422 | 5537 / 6203 |
| webkit-1440-v33-11 | 2026-10-16(Fri) 11:40:43 +0800 | PASS | — | 872.7 | 21178.0 | 4.62 | 201515 | 4263 / 4929 |
| webkit-1440-v34-11 | 2026-10-16(Fri) 11:41:04 +0800 | PASS | — | 899.2 | 21997.5 | 4.39 | 280422 | 5537 / 6203 |
| webkit-1440-v33-12 | 2026-10-16(Fri) 11:41:26 +0800 | PASS | — | 932.5 | 21163.8 | 4.28 | 201515 | 4263 / 4929 |
| webkit-1440-v34-12 | 2026-10-16(Fri) 11:41:48 +0800 | PASS | — | 870.7 | 21192.7 | 4.08 | 280422 | 5537 / 6203 |
| webkit-1440-v33-13 | 2026-10-16(Fri) 11:42:09 +0800 | PASS | — | 876.5 | 20433.3 | 4.06 | 201515 | 4263 / 4929 |
| webkit-1440-v34-13 | 2026-10-16(Fri) 11:42:29 +0800 | PASS | — | 853.8 | 21699.6 | 3.97 | 280422 | 5537 / 6203 |
| webkit-1440-v33-14 | 2026-10-16(Fri) 11:42:51 +0800 | PASS | — | 873.4 | 20746.8 | 4.35 | 201515 | 4263 / 4929 |
| webkit-1440-v34-14 | 2026-10-16(Fri) 11:43:12 +0800 | PASS | — | 866.3 | 21029.3 | 4.35 | 280422 | 5537 / 6203 |
| webkit-1440-v33-15 | 2026-10-16(Fri) 11:43:33 +0800 | PASS | — | 867.1 | 20385.7 | 4.56 | 201515 | 4263 / 4929 |
| webkit-1440-v34-15 | 2026-10-16(Fri) 11:43:53 +0800 | PASS | — | 901.9 | 21804.4 | 4.45 | 280422 | 5537 / 6203 |
| webkit-1440-v33-16 | 2026-10-16(Fri) 11:44:15 +0800 | PASS | — | 881.7 | 20483.0 | 5.11 | 201515 | 4263 / 4929 |
| webkit-1440-v34-16 | 2026-10-16(Fri) 11:44:35 +0800 | PASS | — | 873.0 | 21931.6 | 5.17 | 280422 | 5537 / 6203 |
| webkit-1440-v33-17 | 2026-10-16(Fri) 11:44:57 +0800 | PASS | — | 849.5 | 20547.9 | 5.05 | 201515 | 4263 / 4929 |
| webkit-1440-v34-17 | 2026-10-16(Fri) 11:45:18 +0800 | PASS | — | 919.2 | 20976.3 | 4.94 | 280422 | 5537 / 6203 |
| webkit-1440-v33-18 | 2026-10-16(Fri) 11:45:39 +0800 | PASS | — | 870.1 | 21510.2 | 4.78 | 201515 | 4263 / 4929 |
| webkit-1440-v34-18 | 2026-10-16(Fri) 11:46:00 +0800 | PASS | — | 891.4 | 21175.0 | 5.52 | 280422 | 5537 / 6203 |
| webkit-1440-v33-19 | 2026-10-16(Fri) 11:46:22 +0800 | PASS | — | 885.3 | 21045.1 | 4.97 | 201515 | 4263 / 4929 |
| webkit-1440-v34-19 | 2026-10-16(Fri) 11:46:43 +0800 | PASS | — | 896.2 | 21479.6 | 4.90 | 280422 | 5537 / 6203 |
| webkit-1440-v33-20 | 2026-10-16(Fri) 11:47:04 +0800 | PASS | — | 899.8 | 20980.5 | 4.75 | 201515 | 4263 / 4929 |
| webkit-1440-v34-20 | 2026-10-16(Fri) 11:47:25 +0800 | PASS | — | 926.5 | 21937.8 | 4.76 | 280422 | 5537 / 6203 |
| chromium-1280-v34-01 | 2026-10-16(Fri) 11:47:48 +0800 | PASS | — | 260.5 | 17140.0 | 4.22 | 280422 | 5537 / 6203 |
| chromium-1280-v34-02 | 2026-10-16(Fri) 11:48:05 +0800 | PASS | — | 310.7 | 17037.3 | 3.79 | 280422 | 5537 / 6203 |
| chromium-1280-v34-03 | 2026-10-16(Fri) 11:48:22 +0800 | PASS | — | 265.8 | 17165.9 | 3.24 | 280422 | 5537 / 6203 |
| chromium-1280-v34-04 | 2026-10-16(Fri) 11:48:39 +0800 | PASS | — | 296.8 | 16909.9 | 2.82 | 280422 | 5537 / 6203 |
| chromium-1280-v34-05 | 2026-10-16(Fri) 11:48:56 +0800 | PASS | — | 271.8 | 16951.6 | 2.56 | 280422 | 5537 / 6203 |

推送前另跑交付檔秘密／帳密／個資掃描，收據為 `.tmp/v34-diag-20261016/final-secret-scan.json`（記錄各交付檔 SHA；合成 reserved example.test／host 測試字串獨立人工核對）。

## 原始證據與 SHA256

原始 JSON／診斷程式／截圖均留在未 commit 的 `.tmp/v34-diag-20261016/`。原夜間 exact tar 未重建／覆寫，SHA 仍是 `de4f9c08db65c10b2a2ee8faf83e44ad53f644b31338fa56f8ea31f5c1fe48c3`。

| path (relative to .tmp/v34-diag-20261016/) | SHA256 |
|---|---|
| `raw/evidence/results.json` | `e6b1e3863f6ee2a23b31e927e314f71f1da7f4f4d42b530624c04489f3b0fe3f` |
| `raw/evidence/attempts.jsonl` | `c5fa5b93baed862bf86c8fd731508ea56f182677afb90ae05a5a1d362012dd28` |
| `remote-evidence.tar.gz` | `10f3a46a65c49b70ea80eeed8012f7bce70a1e3f1c2e1e9958dcb1f26403c0c3` |
| `raw/transport-manifest.json` | `6f45a22e037c28ce812900fb7e14ca8a047d9c1c64eaf3755cee827fc624f794` |
| `collection-receipt.json` | `99a11449e0977bb5008772b28d4451cd1543097f53b10228dedc7b8e59350d96` |
| `diagnostic-inputs.tar` | `b92ae5e7b680da4fc4b5340d17c153c7638c5f68f793403a5566cc89ba517bf7` |
| `run.mjs` | `46fa4aca83d4453d42cb7dc70f59c594478aec1582d45e562cba6f15fa928af6` |
| `local-verification.json` | `087d93c0118296601bd392b646afd715b475643c3ec680eecf29ea5a2a5c3ee8` |
| `code-secret-scan.json` | `8edf278881e67788226db8da317c294f0906c7f4e30e2c71dde42cbff771e184` |
| `v33-render-provenance.json` | `7855bcbb94f1f04beda0702e4a35b90f33295b44ed8d3691da5295545b139d2a` |
| `night-failure-summary.json` | `fe712406376631fab2c32a8ab39e44614f3c726d4c3526642825aed18d78936e` |
| `night-input-comparison.json` | `30f08bc4539bb1b12596bab63eb34deed28e30a0ad5e4e30aa4e575fb291d31c` |
| `service-journal.log` | `1f5b01ad34f8dc87c884fb405da5f9e3361c67c2c6204e5d6670216ebfe98011` |
| `service-lock-root-cause.json` | `5537a01cad88e85459269b11c739d42bcbb1086fe273663953f0a6de8bb3d337` |
| `restore-native.stdout` | `9d6f56fef6f6e0d7565ae774f64112ba0259cb880f637006d4f1b07dea6e663c` |
| `early-http.json` | `0e35480f708e3bb0b0b0034a236b168eb36bd21fe2b161ae08dfa852328f7d0a` |
| `full-http.json` | `6aee6b30486e16befb37a6b3f18803be5dcd06a6ad72b35cc853fb14a904ba91` |
| `before-cleanup-comparison.json` | `a57dc08356c2a6c5ed850adb42bac5b47115656f61d258c672d694c81ce1128c` |
| `baseline-comparison.json` | `56e03f569d1b0e39bc52de75d24a09db9894ce8e8aef7c10ab3fc3f6954a54d1` |
| `cloud-final.json` | `f2aec95d38dfcc16babaafdca3a1f9da004a2087c1050737abc75c0e2ed5d40c` |
| `spend-stop-native.json` | `93b6b136ce020e2487a7c18938e798940e335bc6bced1ed964eaac8e8b48c9de` |
| `shared-final-check.json` | `f6fcc6c37759613860d8f4f9902687944e56d8fd48529856391f4f989b202271` |
| `shared-refresh-receipt.json` | `224bb70630e10a498af099389ffb202cd1d99f78c0473f726d8e410e4b7e5d91` |
| `shared-autosync-final.json` | `9054b9c80a00f4ec64f875fc535b09b31a397c521a6c02b5cd121c537399d026` |
| `retained-env-native.json` | `13f70712bf7bfc208384ed3076d4f47e3e142166eb3e405b8df05e15668a80af` |
| `raw/environment/browser-versions.json` | `e5216e928417a8ef7c183db482d016ad9bbd096c9a7814885aecf344c341f809` |
| `raw/environment/package-changes.json` | `190258ad3975ce719b854246cddd19d8e89f7501c979adc7e543d5deda4eb687` |

跨 SSH 傳輸後依 manifest 逐 bytes／SHA 驗證 6 個檔案；remote archive 503,162 bytes。

## 保留的瀏覽器與 OS 套件

下次驗收沿用既有 browser path。本輪沒有解除安裝；以下實際安裝的 browser 原件保留（registry 中未安裝的 Canary/Beta 不算）：

| browser | version | build / path |
|---|---|---|
| chromium | 147.0.7727.15 | `/home/chenkuichen/.local/share/imap-v34-acceptance-20261016/browsers/chromium-1217/chrome-linux64/chrome` |
| firefox | 148.0.2 | `/home/chenkuichen/.local/share/imap-v34-acceptance-20261016/browsers/firefox-1511/firefox/firefox` |
| webkit | 26.4 | `/home/chenkuichen/.local/share/imap-v34-acceptance-20261016/browsers/webkit-2272/pw_run.sh` |
| ffmpeg | registry revision 1011 | `browsers/ffmpeg-1011` |
| chromium headless shell | 147.0.7727.15 | `browsers/chromium_headless_shell-1217` |

夜間 OS package changes 共 225 項，全數保留。下表照原 `package-changes.json` 列出，`—` 表示夜間原本未安裝；本輪以 dpkg-query 逐項讀回 225 個 after 版本，0 drift；browser executable 三條皆存在，Playwright 1.59.1。本輪未再安裝。

| package | before | retained after |
|---|---|---|
| adwaita-icon-theme | — | 46.0-1 |
| dictionaries-common | — | 1.29.7 |
| emacsen-common | — | 3.0.5 |
| glib-networking-common | — | 2.80.0-1build1 |
| glib-networking-services | — | 2.80.0-1build1 |
| glib-networking:amd64 | — | 2.80.0-1build1 |
| gstreamer1.0-libav:amd64 | — | 1.24.1-1build1 |
| gstreamer1.0-plugins-bad:amd64 | — | 1.24.2-1ubuntu4 |
| gstreamer1.0-plugins-base:amd64 | — | 1.24.2-1ubuntu0.5 |
| gstreamer1.0-plugins-good:amd64 | — | 1.24.2-1ubuntu1.8 |
| gtk-update-icon-cache | — | 3.24.41-4ubuntu1.3 |
| hicolor-icon-theme | — | 0.17-2 |
| humanity-icon-theme | — | 0.6.16 |
| hunspell-en-us | — | 1:2020.12.07-2 |
| libaa1:amd64 | — | 1.4p5-51.1 |
| libabsl20220623t64:amd64 | — | 20220623.1-3.1ubuntu3.2 |
| libaom3:amd64 | — | 3.8.2-2ubuntu0.2 |
| libaspell15:amd64 | — | 0.60.8.1-1build1 |
| libass9:amd64 | — | 1:0.17.1-2build1 |
| libasyncns0:amd64 | — | 0.8-6build4 |
| libatomic1:amd64 | — | 14.2.0-4ubuntu2~24.04.1 |
| libavc1394-0:amd64 | — | 0.5.4-5build3 |
| libavcodec60:amd64 | — | 7:6.1.1-3ubuntu5 |
| libavfilter9:amd64 | — | 7:6.1.1-3ubuntu5 |
| libavformat60:amd64 | — | 7:6.1.1-3ubuntu5 |
| libavif16:amd64 | — | 1.0.4-1ubuntu3 |
| libavtp0:amd64 | — | 0.2.0-1build1 |
| libavutil58:amd64 | — | 7:6.1.1-3ubuntu5 |
| libblas3:amd64 | — | 3.12.0-3build1.1 |
| libbluray2:amd64 | — | 1:1.3.4-1build1 |
| libbs2b0:amd64 | — | 3.1.0+dfsg-7build1 |
| libcaca0:amd64 | — | 0.99.beta20-4ubuntu0.2 |
| libcairo-gobject2:amd64 | — | 1.18.0-3build1 |
| libcairo-script-interpreter2:amd64 | — | 1.18.0-3build1 |
| libcdparanoia0:amd64 | — | 3.10.2+debian-14build3 |
| libchromaprint1:amd64 | — | 1.5.1-5 |
| libcjson1:amd64 | — | 1.7.17-1 |
| libcodec2-1.2:amd64 | — | 1.2.0-2build1 |
| libcolord2:amd64 | — | 1.4.7-1build2 |
| libdav1d7:amd64 | — | 1.4.1-1build1 |
| libdc1394-25:amd64 | — | 2.2.6-4build1 |
| libdca0:amd64 | — | 0.0.7-2build1 |
| libde265-0:amd64 | — | 1.0.15-1ubuntu0.2 |
| libdecor-0-0:amd64 | — | 0.2.2-1build2 |
| libdeflate0:amd64 | — | 1.19-1build1.1 |
| libdirectfb-1.7-7t64:amd64 | — | 1.7.7-11.1ubuntu2 |
| libdv4t64:amd64 | — | 1.0.0-17.1build1 |
| libdvdnav4:amd64 | — | 6.1.1-3build1 |
| libdvdread8t64:amd64 | — | 6.1.3-1.1build1 |
| libegl-mesa0:amd64 | — | 25.2.8-0ubuntu0.24.04.4 |
| libegl1:amd64 | — | 1.7.0-1build1 |
| libenchant-2-2:amd64 | — | 2.3.3-2build2 |
| libepoxy0:amd64 | — | 1.5.10-1build1 |
| libevent-2.1-7t64:amd64 | — | 2.1.12-stable-9ubuntu2.2 |
| libfaad2:amd64 | — | 2.11.1-1build1 |
| libfftw3-double3:amd64 | — | 3.3.10-1ubuntu3 |
| libflac12t64:amd64 | — | 1.4.3+ds-2.1ubuntu2 |
| libflite1:amd64 | — | 2.2-6build3 |
| libfluidsynth3:amd64 | — | 2.3.4-1build3 |
| libfreeaptx0:amd64 | — | 0.1.1-2build1 |
| libgav1-1:amd64 | — | 0.18.0-1build3 |
| libgdk-pixbuf-2.0-0:amd64 | — | 2.42.10+dfsg-3ubuntu3.3 |
| libgdk-pixbuf2.0-common | — | 2.42.10+dfsg-3ubuntu3.3 |
| libgfortran5:amd64 | — | 14.2.0-4ubuntu2~24.04.1 |
| libgles2:amd64 | — | 1.7.0-1build1 |
| libgme0:amd64 | — | 0.6.3-7build1 |
| libgomp1:amd64 | — | 14.2.0-4ubuntu2~24.04.1 |
| libgraphene-1.0-0:amd64 | — | 1.10.8-3build2 |
| libgsm1:amd64 | — | 1.0.22-1build1 |
| libgssdp-1.6-0:amd64 | — | 1.6.3-1build3 |
| libgstreamer-gl1.0-0:amd64 | — | 1.24.2-1ubuntu0.5 |
| libgstreamer-plugins-bad1.0-0:amd64 | — | 1.24.2-1ubuntu4 |
| libgstreamer-plugins-base1.0-0:amd64 | — | 1.24.2-1ubuntu0.5 |
| libgstreamer-plugins-good1.0-0:amd64 | — | 1.24.2-1ubuntu1.8 |
| libgtk-3-0t64:amd64 | — | 3.24.41-4ubuntu1.3 |
| libgtk-3-common | — | 3.24.41-4ubuntu1.3 |
| libgtk-4-1:amd64 | — | 4.14.5+ds-0ubuntu0.10 |
| libgtk-4-common | — | 4.14.5+ds-0ubuntu0.10 |
| libgudev-1.0-0:amd64 | — | 1:238-5ubuntu1 |
| libgupnp-1.6-0:amd64 | — | 1.6.6-1build3 |
| libgupnp-igd-1.6-0:amd64 | — | 1.6.0-3build3 |
| libharfbuzz-icu0:amd64 | — | 8.3.0-2build2 |
| libhunspell-1.7-0:amd64 | — | 1.7.2+really1.7.2-10build3 |
| libhwy1t64:amd64 | — | 1.0.7-8.1build1 |
| libhyphen0:amd64 | — | 2.8.8-7build3 |
| libiec61883-0:amd64 | — | 1.2.0-6build1 |
| libimath-3-1-29t64:amd64 | — | 3.1.9-3.1ubuntu2 |
| libinstpatch-1.0-2:amd64 | — | 1.1.6-1build2 |
| libjack-jackd2-0:amd64 | — | 1.9.21~dfsg-3ubuntu3 |
| libjbig0:amd64 | — | 2.1-6.1ubuntu2 |
| libjpeg-turbo8:amd64 | — | 2.1.5-2ubuntu2 |
| libjpeg8:amd64 | — | 8c-2ubuntu11 |
| libjson-glib-1.0-0:amd64 | — | 1.8.0-2build2 |
| libjson-glib-1.0-common | — | 1.8.0-2build2 |
| libjxl0.7:amd64 | — | 0.7.0-10.2ubuntu6.1 |
| liblapack3:amd64 | — | 3.12.0-3build1.1 |
| liblc3-1:amd64 | — | 1.0.4-3build1 |
| liblcms2-2:amd64 | — | 2.14-2ubuntu0.1 |
| libldacbt-enc2:amd64 | — | 2.0.2.3+git20200429+ed310a0-4ubuntu2 |
| liblerc4:amd64 | — | 4.0.0+ds-4ubuntu2 |
| liblilv-0-0:amd64 | — | 0.24.22-1build1 |
| liblrdf0:amd64 | — | 0.6.1-4build1 |
| libltc11:amd64 | — | 1.3.2-1build1 |
| libmanette-0.2-0:amd64 | — | 0.2.7-1build2 |
| libmbedcrypto7t64:amd64 | — | 2.28.8-1 |
| libmfx1:amd64 | — | 22.5.4-1 |
| libmjpegutils-2.1-0t64:amd64 | — | 1:2.1.0+debian-8.1build1 |
| libmodplug1:amd64 | — | 1:0.8.9.0-3build1 |
| libmp3lame0:amd64 | — | 3.100-6build1 |
| libmpcdec6:amd64 | — | 2:0.1~r495-2build1 |
| libmpeg2encpp-2.1-0t64:amd64 | — | 1:2.1.0+debian-8.1build1 |
| libmpg123-0t64:amd64 | — | 1.32.5-1ubuntu1.1 |
| libmplex2-2.1-0t64:amd64 | — | 1:2.1.0+debian-8.1build1 |
| libmysofa1:amd64 | — | 1.3.2+dfsg-2ubuntu2 |
| libneon27t64:amd64 | — | 0.33.0-1.1build3 |
| libnice10:amd64 | — | 0.1.21-2build3 |
| libnorm1t64:amd64 | — | 1.5.9+dfsg-3.1build1 |
| libogg0:amd64 | — | 1.3.5-3build1 |
| libopenal-data | — | 1:1.23.1-4build1 |
| libopenal1:amd64 | — | 1:1.23.1-4build1 |
| libopenexr-3-1-30:amd64 | — | 3.1.5-5.1build3 |
| libopenh264-7:amd64 | — | 2.4.1+dfsg-1 |
| libopenjp2-7:amd64 | — | 2.5.0-2ubuntu0.5 |
| libopenmpt0t64:amd64 | — | 0.7.3-1.1build3 |
| libopenni2-0:amd64 | — | 2.2.0.33+dfsg-18 |
| libopus0:amd64 | — | 1.4-1build1 |
| liborc-0.4-0t64:amd64 | — | 1:0.4.38-1ubuntu0.1 |
| libpangocairo-1.0-0:amd64 | — | 1.52.1+ds-1build1 |
| libpangoft2-1.0-0:amd64 | — | 1.52.1+ds-1build1 |
| libpgm-5.3-0t64:amd64 | — | 5.3.128~dfsg-2.1build1 |
| libpipewire-0.3-0t64:amd64 | — | 1.0.5-1ubuntu3.3 |
| libplacebo338:amd64 | — | 6.338.2-2build1 |
| libpocketsphinx3:amd64 | — | 0.8.0+real5prealpha+1-15ubuntu5 |
| libpostproc57:amd64 | — | 7:6.1.1-3ubuntu5 |
| libproxy1v5:amd64 | — | 0.5.4-4build1 |
| libpulse0:amd64 | — | 1:16.1+dfsg1-2ubuntu10.1 |
| libqrencode4:amd64 | — | 4.1.1-1build2 |
| librabbitmq4:amd64 | — | 0.11.0-1ubuntu0.2 |
| libraptor2-0:amd64 | — | 2.0.16-3ubuntu0.1 |
| librav1e0:amd64 | — | 0.7.1-2 |
| libraw1394-11:amd64 | — | 2.1.2-2build3 |
| librist4:amd64 | — | 0.2.10+dfsg-2 |
| librsvg2-2:amd64 | — | 2.58.0+dfsg-1ubuntu0.1 |
| librubberband2:amd64 | — | 3.3.0+dfsg-2build1 |
| libsamplerate0:amd64 | — | 0.2.2-4build1 |
| libsbc1:amd64 | — | 2.0-1build1 |
| libsdl2-2.0-0:amd64 | — | 2.30.0+dfsg-1ubuntu3.1 |
| libsecret-1-0:amd64 | — | 0.21.4-1build3 |
| libsecret-common | — | 0.21.4-1build3 |
| libserd-0-0:amd64 | — | 0.32.2-1 |
| libsharpyuv0:amd64 | — | 1.3.2-0.4build3 |
| libshine3:amd64 | — | 3.1.1-2build1 |
| libshout3:amd64 | — | 2.4.6-1build2 |
| libsnappy1v5:amd64 | — | 1.1.10-1build1 |
| libsndfile1:amd64 | — | 1.2.2-1ubuntu5.24.04.1 |
| libsndio7.0:amd64 | — | 1.9.0-0.3build3 |
| libsord-0-0:amd64 | — | 0.16.16-2build1 |
| libsoundtouch1:amd64 | — | 2.3.2+ds1-1build1 |
| libsoup-3.0-0:amd64 | — | 3.4.4-5ubuntu0.9 |
| libsoup-3.0-common | — | 3.4.4-5ubuntu0.9 |
| libsoxr0:amd64 | — | 0.1.3-4build3 |
| libspa-0.2-modules:amd64 | — | 1.0.5-1ubuntu3.3 |
| libspandsp2t64:amd64 | — | 0.0.6+dfsg-2.1build1 |
| libspeex1:amd64 | — | 1.2.1-2ubuntu2.24.04.1 |
| libsphinxbase3t64:amd64 | — | 0.8+5prealpha+1-17build2 |
| libsratom-0-0:amd64 | — | 0.6.16-1build1 |
| libsrt1.5-gnutls:amd64 | — | 1.5.3-1build2 |
| libsrtp2-1:amd64 | — | 2.5.0-3build1 |
| libssh-gcrypt-4:amd64 | — | 0.10.6-2ubuntu0.5 |
| libsvtav1enc1d1:amd64 | — | 1.7.0+dfsg-2build1 |
| libswresample4:amd64 | — | 7:6.1.1-3ubuntu5 |
| libswscale7:amd64 | — | 7:6.1.1-3ubuntu5 |
| libtag1v5-vanilla:amd64 | — | 1.13.1-1build1 |
| libtag1v5:amd64 | — | 1.13.1-1build1 |
| libtheora0:amd64 | — | 1.1.1+dfsg.1-16.1build3 |
| libtiff6:amd64 | — | 4.5.1+git230720-4ubuntu2.5 |
| libtwolame0:amd64 | — | 0.4.0-2build3 |
| libudfread0:amd64 | — | 1.1.2-1build1 |
| libunibreak5:amd64 | — | 5.1-2build1 |
| libv4l-0t64:amd64 | — | 1.26.1-4build3 |
| libv4lconvert0t64:amd64 | — | 1.26.1-4build3 |
| libva-drm2:amd64 | — | 2.20.0-2ubuntu0.2 |
| libva-x11-2:amd64 | — | 2.20.0-2ubuntu0.2 |
| libva2:amd64 | — | 2.20.0-2ubuntu0.2 |
| libvdpau1:amd64 | — | 1.5-2build1 |
| libvidstab1.1:amd64 | — | 1.1.0-2build1 |
| libvisual-0.4-0:amd64 | — | 0.4.2-2build1 |
| libvo-aacenc0:amd64 | — | 0.1.3-2build1 |
| libvo-amrwbenc0:amd64 | — | 0.1.3-2build1 |
| libvorbis0a:amd64 | — | 1.3.7-1build3 |
| libvorbisenc2:amd64 | — | 1.3.7-1build3 |
| libvorbisfile3:amd64 | — | 1.3.7-1build3 |
| libvpl2 | — | 2023.3.0-1build1 |
| libvpx9:amd64 | — | 1.14.0-1ubuntu2.3 |
| libwavpack1:amd64 | — | 5.6.0-1build1 |
| libwayland-client0:amd64 | — | 1.22.0-2.1build1 |
| libwayland-cursor0:amd64 | — | 1.22.0-2.1build1 |
| libwayland-egl1:amd64 | — | 1.22.0-2.1build1 |
| libwayland-server0:amd64 | — | 1.22.0-2.1build1 |
| libwebp7:amd64 | — | 1.3.2-0.4build3 |
| libwebpdemux2:amd64 | — | 1.3.2-0.4build3 |
| libwebpmux3:amd64 | — | 1.3.2-0.4build3 |
| libwebrtc-audio-processing1:amd64 | — | 0.3.1-0ubuntu6 |
| libwildmidi2:amd64 | — | 0.4.3-1build3 |
| libwoff1:amd64 | — | 1.0.2-2build1 |
| libx264-164:amd64 | — | 2:0.164.3108+git31e19f9-1 |
| libx265-199:amd64 | — | 3.5-2build1 |
| libxcb-xkb1:amd64 | — | 1.15-1ubuntu2 |
| libxcursor1:amd64 | — | 1:1.2.1-1build1 |
| libxinerama1:amd64 | — | 2:1.1.4-3build1 |
| libxkbcommon-x11-0:amd64 | — | 1.6.0-1build1 |
| libxss1:amd64 | — | 1:1.2.3-1build3 |
| libxvidcore4:amd64 | — | 2:1.3.7-1build1 |
| libyajl2:amd64 | — | 2.1.0-5build1 |
| libyuv0:amd64 | — | 0.0~git202401110.af6ac82-1 |
| libzbar0t64:amd64 | — | 0.23.93-4build3 |
| libzimg2:amd64 | — | 3.0.5+ds1-1build1 |
| libzix-0-0:amd64 | — | 0.4.2-2build1 |
| libzmq5:amd64 | — | 4.3.5-1build2 |
| libzvbi-common | — | 0.2.42-2 |
| libzvbi0t64:amd64 | — | 0.2.42-2 |
| libzxing3:amd64 | — | 2.2.1-3 |
| ocl-icd-libopencl1:amd64 | — | 2.3.2-1build1 |
| timgm6mb-soundfont | — | 1.3-5 |
| ubuntu-mono | — | 24.04-0ubuntu1 |
