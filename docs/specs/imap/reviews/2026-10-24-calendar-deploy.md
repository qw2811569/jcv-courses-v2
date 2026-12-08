# IMAP-R028 臨時休市日曆單獨部署：full未過，安全退回cap40

**本輪部署未驗收。** 2026-10-24(Sat)10:30:38切到新候選後，唯一一次正式full正確選到 **2026-10-22(Thu)**，但被 `G-DATA-05` 擋下；10:30:54已還原原程式及approval。沒有新full release，**8908＝TWSE發布驗收仍未通過**。只確認日曆選日修正有效，不把Pi／CI綠或回復成功當成正式發布成功。

本人裁示 `IMAP-R028` commit `90d7009493c705787efa3b7684fba6684dd9fec9` 已追加PR8的owner-rulings並push，未重寫舊裁示。授權窗2026-10-24(Sat)10:20–14:00；10:00原排程不攔、只允許一次full；失敗回現行。本輪開始部署10:30:35，避開watchdog :05/:35前後2分鐘，未改timer。

候選 [draft PR26](https://github.com/qw2811569/jcv-courses/pull/26)，分支 `fix/imap-calendar-on-cap40`／source `63cf35c2dd2deabe76a4b20931625376c0e0d898`。從正式cap40來源c0cf221建立，cherry-pick PR24修正時排除診斷報告，留下五個日曆／測試檔；逐檔SHA與PR24受審2f500325及最終54ecc9a6相同。PR24實際歷史已先帶入cap40，本輪仍依brief另建來源並驗證，未照文字猜測。budget模組SHA `d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750`、`DAILY_LIMIT=40`與正式完全相同。

新exact tar：**`f470f5cc2c620dcc2c48606348a0c35151ea211ae99e148d1ef0c3cc8011ad4c`**，19,927,040 bytes；manifest `7eb1e4ec41298b10ccbaeeb3bc4999f89a5e67e8096080eadb2cc941c459d201`。相對原tar `25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be`，1353 regular中1348逐bytes相同，僅下列四個payload及必要manifest變動；symlink／mode／檔案集合保持。測試與12個CI專用檔不進tar。manifest只更新四列files、sourceCommit與本輪變更說明，不改權限／路徑／指令。已備份 [Private Release imap-artifacts-20261024](https://github.com/qw2811569/jcv-courses/releases/tag/imap-artifacts-20261024)，tar及SHA256SUMS下載後逐bytes相同。

| payload差異（industry-map/為根） | 新SHA256 |
| --- | --- |
| pipeline/calendar.mjs | 1d72b8c12f4e0fbf98217fbbb4ab1821b3202fd303f20325399bc7c102f73e5a |
| pipeline/run-live.mjs | 8d9f1739bd052d379ef8a779512f6483d45a86fb71e6d9c9333df0aa6a7d434b |
| research/calendar/2026.json | a3bfd9f91eab39979fbc2f252a7248229813189e314e39f9b1ef07d7bf93ee73 |
| schema/calendar-v1.schema.json | 829775fec22349f685328c542732f5874de276db0b18f0c2193488325e9c81a3 |

Pi wrapper `20261024T003517Z-880711` **ACCEPT**，七個readFiles SHA與輸出receipt均重驗；沿用PR24修正內容相同的原接受界線。同模型靜態複核，不是跨模型／實跑簽字。[專用CI run40045796432](https://github.com/qw2811569/jcv-courses/actions/runs/40045796432)兩job success：quick-checks `120727102581`／runner116、imap-tests `120752585069`／runner117，均jcv-ci-1-p4。game64/64與IMAP556/556，各fail0／skip0，包含Chromium；suite計數不相加當唯一端到端覆蓋。真workflow／checkout皆 `f1fe50a7e66652ef83ab09ec942eabf4815bd1fb`；此CI-only樹只多12個workflow/scripts/ci檔，1768來源檔與部署來源exact。曾因他方全域HOLD排隊；owner10:01解除後沿原run自然收齊，未動HOLD／runner／VM、不用開發機測試替代CI。

10:00自然full未攔：attempt `a69c326e-dd95-4e6a-96f6-c9a8dea0585e`，2026-10-24(Sat)10:00:01–10:00:09，舊日曆選2026-10-23(Fri)，以FINMIND_RESPONSE_INVALID停止；actualCalls4／cacheHits6，counter4/40。start／finish原件與reader一致，無新release。

10:20唯讀預檢：正式metadata jcv-dev／jcv-dev-joyce-20260605／instance6713727124463636319與nativeIP核對；原program25ab1366、manifest47c7a9a5；Timeout30min、兩timer active、P2health200。當日4/40剩36，10:21:23帳號user_info剩5771，足夠本輪一次full。帳號quota-only預檢1次，不查資料端點、不記錄token；正式pipeline另依自己的quota／budget gate執行。

10:30:35–10:30:54正式操作：保留原root helperSHA0e6de078，沿其capacity／receive／verify_manifest／selector／approval閘門，1352manifest項逐SHA驗證，正式再次核對只有四個calendar payload差異與budget40；短持deployment/run/publish/budget既有kernel flock，只追加新SHA及原子切program，不換helper/unit／不安裝依賴。釋放state locks後沿原native rebuild啟動既有service一次。新attempt `d3dbe5d5-a3f2-4914-be71-964c501e6ecf` 正確選2026-10-22(Thu)，G-DATA-05停止，calls13／cache4，counter4→17/40；未建立新full release。原safeFailure只保留reasonCode，**不能由此斷言是哪個資料列、哪個provider或哪一條G-DATA-05子條件**。本輪未做新診斷／修數／放寬gate或第二次full。

失敗後安全回復已驗：current回原25ab1366／manifest47c7a9a5，原accepted tar重算SHA相符，approval原bytes還原、新SHA不在allowlist。1352manifest項、14個protected helper/unit/timer/nginx SHA、drop-in原bytes與有效Timeout30min、selector、兩timer、P2health200/PID/restarters、kernel flock inode及reader完整public bytes保持；不刪／replace鎖。失敗attempt／raw/cache／counter17/40與既有failures/deadline保留，沒有洗回綠燈。reader仍 `20261022-1510-9c72fb63` critical-early，資料2026-10-22(Thu)、full截至2026-10-15(Thu)。失敗候選與incoming／root0700備份 `/opt/jcv-imap/backups/r028-calendar-20261024T103035` 保留但不批准，不覆寫舊原件。

2026-10-24(Sat)10:35自然watchdog Result=success／exit0／無BUSY，InvocationID `e2d3c2903f3949608f6921a1be57365b`。這證明回復後巡查正常，不代表full成功；既有過期deadline使網站維持stale，lastFailure保留G-DATA-05。短效project metadata逐item SHA exact還原，project/instance marker absent、新SSH Permission denied(publickey)、本機key pair已刪。無reauth／Telegram／開發browser／staging／merge；既有deploy/reader鍵保留。唯讀status初次以錯誤stdin協定被IMAP_COMMAND_INVALID拒絕，隨後依既有SSH status入口成功讀回，負收據保留。

native receipt refresh與兩端真CLI check／autosync **PASS revision88**，state SHA `4c1e82db387b477de6bab450bf3f1ae0c966bea1ca4a34395653aae75e2489f4`。本輪只刷新P4失敗與安全點證據；其他cloud/billing/CI維護快照沿原權威，不宣稱重驗。原件canonical `/home/chenkuichen/.local/share/jcv-imap-r028-20261024`；[summary](evidence/2026-10-24-r028/summary.json)、[rollback proof](evidence/2026-10-24-r028/rollback-verified.json)、[完整SHA比較](evidence/2026-10-24-r028/tar-file-comparison.json)、[CI驗收](evidence/2026-10-24-r028/ci-acceptance.json)；native前後大原件以逐bytes相同gzip及原SHA保存。

下一工單限G-DATA-05唯讀診斷：沿失敗attempt／CAS／validation找到具體原始資料列與對應子條件，再核官方存證、資料日與口徑，區分資料／既有gate／程式問題，給最小修正及審查。不得用空行情推休市、改研究包或減弱assertion；R028的一次full已用，不再重建或重新套用候選。本輪終點為 **FULL_REJECTED_SAFE_PROGRAM_RESTORED**，部署與8908 full仍未接受。

交付包格式核對：原git diff存證的context空白行被git diff --check視為新增檔尾端空白；負收據保存在evidence-normalization.json，原source.diff bytes留在private canonical並以逐bytes相同source.diff.gz交付。沒有修寫原diff或受審來源。
