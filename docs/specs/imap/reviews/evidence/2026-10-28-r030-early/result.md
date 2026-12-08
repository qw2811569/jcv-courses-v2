# IMAP-R030 v3.5 early 唯讀把關

**2026-10-28(Wed)15:10 自然 early 未通過：G-DATA-05，未發布新 early。** 保留中午 full `20261028-1237-a7d126c3`，資料日／fullMarketTradeDate 均為 **2026-10-27(Tue)**；不能當成本輪目標 **2026-10-28(Wed)** 已發布。未重跑、修復或回滾。

觀察入口為本人授權的15:25唯讀把關。shared-context revision107／SHA3f6e7579e472592fb326880bca5e1d0f81016cf24097a2fd27c36bdaef520224 check PASS；physical cwd `/home/chenkuichen/app/jcv-courses`、host jcv-code-dev／instance8145180930410995598／project serious-courage-498515-g0。正式 live Compute 與 native metadata 雙核 jcv-dev／instance6713727124463636319／project jcv-dev-joyce-20260605／IP34.80.207.76。Joyce正常登入；所有gcloud均指定本人brief的account與project。

自然 timer LastTrigger=2026-10-28(Wed)15:10:00 +0800，service TriggeredBy=jcv-imap.timer。InvocationID `756b41f59e7e468096f5fa131a8cce8b`，attempt `bd25ebdf-09cb-44d9-88e7-47df1d855bb1`，scheduled=true、historicalReplay=false、scope=critical-early、dateLabel=2026-10-28(Wed)。attempt原件開始 **2026-10-28(Wed) 15:10:01.466000 +0800**，結束 **2026-10-28(Wed) 15:10:09.624000 +0800**；Result=exit-code／ExecMainStatus=2、MainPID=0，status=STOP／reasonCode=G-DATA-05。writer已自然結束，沒有kill、刪鎖或清status。原attempt start/finish逐bytes/SHA匯出並保留；G-DATA-05只證明該gate拒絕，具體資料缺項與根因未證，不推論程式缺陷。

既有forced reader（pinned HostKeyAlias compute.6713727124463636319）讀latest/status/release/packet。本輪status=stopped、scope=critical-early、reasonCode=G-DATA-05，consecutiveFailures=1；lastAttemptAt=2026-10-28(Wed)15:10:09.615 +0800，lastSuccessAt=2026-10-28(Wed)12:38:03.223 +0800，nextExpectedAt=2026-10-28(Wed)19:30:00 +0800。`earlyConfirmed=true`與earlyComparison沿既有2026-10-27(Tue)early／中午full，不能當作今日early成功。reader active release仍為上述舊full；packet **89,990 bytes**／SHA **f05973ab292f863052d8bd2a4b5f0e816359ec0ae9bcabd952e89913dd83a88d**，與native逐bytes/SHA相符；公開release清單5檔全部bytes/SHA相符。失敗status與原件原樣保留。

正式current仍exact tar `f87b42c5114e9f991b6bd64d077c82c902f4d10591987f8d1bb6885de37d9672`、manifest `538203ef9f2bffa99834bb029005704a1dde2d7fb5248f6738980bb4e13b40aa`、source `6d09874ca91a5fb326236d14dd1997f5e2ae9dfe`；manifest1,364entries逐檔bytes/SHA全符，無drift。與部署收尾safe-final比對16個protected files、P2 MainPID683／NRestarts0／active、counter與三個flock inode均相同。TimeoutStartUSec=30min；counter仍原2026-10-27(Tue)11/40，未歸零或手改；本輪early FinMind actualCalls=0／cacheHits=0／quota=null，未進入付費provider消耗，操作者FinMind API與user_info均0。今日quota可用額度沒有額外查詢；未產生新early manifest，不能冒稱本輪發布免費gate全通或full migration完成，8908／2249沿中午full歷史證據，不重做市場驗收。

15:35自然watchdog InvocationID `eac8a62701504dabaa088036bf1479c0`，Result=success／exit0／MainPID0；15:10之後本次journal無BUSY，P2 health200。三個flock inode：finmind-budget.flock5537、publish.flock52626、run.lock47637，未取得exclusive lock或清鎖。兩timer仍enabled/active，未修改排程；下一既有publisher自然排程15:40不屬本輪15:10驗收。

短效入口採本task全新唯一marker及新keypair、TTL45min，只執行唯讀匯出；未重用已刪bootstrap、不讀/etc/*.env或列印憑證。**2026-10-28(Wed) 15:36:13 +0800** 完成project metadata逐item SHA exact還原，project/instance marker absent，新SSH拒絕，本機keypair刪除。未改helper/unit/IAM/reader；未refresh冒稱部署。

monitor依部署summary維持NOT_INSTALLED_STOP_REMAINS；cap20對publisher40及獨立package/UID/group/ACL/socket/state/rollback兩STOP未解，Telegram0。deployment/rebuild/rollback/timer變更/merge/staging/開發browser均0。本輪僅收斂early負收據與native保全，不驗十交易日或告警。既定18:50 full唯讀把關另觀察18:30自然run；需要修復另案處理，本輪不追加重建或正式寫入。

完整本機非秘密原件：`/home/chenkuichen/.local/share/jcv-p4-scheduled/r030-early-20261028/observation`；摘要與bounded原件見 [early evidence](evidence/2026-10-28-r030-early/summary-final.json)。歷史部署與09:32 reauth負收據保留。
