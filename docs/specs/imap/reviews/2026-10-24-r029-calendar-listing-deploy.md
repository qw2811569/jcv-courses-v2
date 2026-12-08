# IMAP-R029 日曆＋2249首日例外部署

**部署與唯一一次 full 正式驗收通過。** 本輪終點 `PASS_FULL_DEPLOY_AND_NATIVE_READBACK`，於 2026-10-24(Sat) 17:37:48 +0800 收窗；沒有第二次 full。

本人裁示 `IMAP-R029` 已追加PR8 `docs/r025-v34-deploy` 並push，commit `8db91a1b62dc90bb08d9e409d6863237aa2625f6`；未改寫舊裁示、不合併。授權今天部署日曆修正與2249新股首日例外，剩餘額度至少20才允許一次full；程式問題回滾25ab1366，資料問題停安全點；2026-10-24(Sat)21:00收窗、避開:05/:35前後2分鐘。

來源 [PR27](https://github.com/qw2811569/jcv-courses/pull/27) exact `9138b82c3ed81d5614b67a419f920c18438b4c31`，base `fix/imap-calendar-on-cap40`。相對正式cap40來源c0cf221，領域差異僅四個日曆runtime檔、market-ingest.mjs與兩個相關測試；診斷文件留在PR來源、測試與CI檔不進runtime tar。其餘payload、檔案集合、mode及symlink保持。

新exact tar **`14e42f490cb19f2cfeff904708b67fa6a6462148a4d62eb7578a708705b01fb7`**，19927040 bytes；manifest `fd6f90992d8b24d3dbf65cf02823c2c6268cefb081ab28bf0330672e25a7854c`，1352 entries。相對原accepted tar25ab1366，1353regular中1347逐bytes相同，只有五個runtime檔與必要manifest改動。manifest更新sourceCommit、五列files及本輪變更說明；不改其他權限、路徑或指令。budget檔逐bytes相同，`DAILY_LIMIT=40`。Private Release `imap-artifacts-20261024` 追加獨立R029 tar及checksum，不覆寫R028；下載bytes與SHA再驗相同。

| runtime差異（industry-map/為根） | 新SHA256 |
| --- | --- |
| pipeline/calendar.mjs | 1d72b8c12f4e0fbf98217fbbb4ab1821b3202fd303f20325399bc7c102f73e5a |
| pipeline/market-ingest.mjs | a522210ec673ef0e0aec7f64991c9d5d7bf3d2ae5777a0b2aff42404e303b965 |
| pipeline/run-live.mjs | 8d9f1739bd052d379ef8a779512f6483d45a86fb71e6d9c9333df0aa6a7d434b |
| research/calendar/2026.json | a3bfd9f91eab39979fbc2f252a7248229813189e314e39f9b1ef07d7bf93ee73 |
| schema/calendar-v1.schema.json | 829775fec22349f685328c542732f5874de276db0b18f0c2193488325e9c81a3 |

Pi既有final wrapper `20261024T030509Z-608032` **ACCEPT**，八個readFiles SHA與輸出報告SHA本輪全部重驗；來源c891e188到最終9138b82只有診斷docs/evidence，受審程式與八輸入exact。沿用靜態接受，不當作獨立跨模型或正式實跑簽字。四個日曆檔亦逐SHA與R028受審來源相同。

本輪另外跑一整次 [專用CI 40080729764](https://github.com/qw2811569/jcv-courses/actions/runs/40080729764)，CI-only `1a870366a1a13d6c98dde66a94e3ada30fb90dd6`。PR27最終HEAD全部7267blobs與modes exact，只額外12個既有workflow/scripts/ci檔。兩job均jcv-ci-1-p4：quick-checks `120833545576`／runner127，imap-tests `120834314344`／runner129；各job真workflow_sha與checkout_sha同本輪CI HEAD。game64/64、IMAP558/558，各fail0/skip0，含Chromium；計數不相加當唯一端到端覆蓋。沿原run排隊等待其他P4工作，不改HOLD/runner/VM，沒有開發機測試替代CI。

正式live metadata jcv-dev／jcv-dev-joyce-20260605／instance6713727124463636319及IP先驗；native operator再次硬核同identity。預檢counter17/40、剩23；帳號quota-only預檢1次剩5795，未讀印credential值。實際安裝前持既有deployment/run/publish/budget flock，再讀當日counter `17/40`，剩 `23`，符合門檻後只啟動一次full。部署 2026-10-24(Sat) 17:23:35 +0800，切program 2026-10-24(Sat) 17:23:37 +0800，完成 2026-10-24(Sat) 17:24:31 +0800，避開watchdog黑窗；原native capacity/receive/manifest/selector/approval gate與root helper沿用，不裝依賴或換unit。

新 release `20261024-1723-576f7536`／scope `full`，資料日 **2026-10-22(Thu)**。正式manifest與全部public檔案bytes/SHA、code closure逐檔吻合；8908公開stocks及inputs為TWSE、所有window ownBenchmark=TWSE，官方market-transfer證據留存。2249首日price-exception與獨立listing receipt均綁定櫃買官方原件，DateOfListing=20261022、代碼2249、sourceBytes SHA與raw來源及紀錄membership通過，保存於新full inputs。`full-verification.json`保存完整官方記錄與SHA；僅處理有原件證明的首日，未泛化後四日或其他企業事件。

既有forced reader另讀回latest/release/packet/status，新release與native bytes/SHA一致且status=normal；初次誤用一般登入帳號被SSH拒絕，依既有備份腳本改用jcv-imap-reader後成功，負收據保留。

保全與讀回：14 protected helper/unit/timer/nginx SHA、有效Timeout30min、原drop-in、兩timer、selector、P2health200/PID/restarts、kernel flock inode均保持，legacy臨時鎖不存在。今日counter由17到34/40，未歸零／手改；新增attempt檔 2 個，oneFullOnly=True。原25ab1366 accepted tar重算SHA相符、回滾備份 `/opt/jcv-imap/backups/r029-listing-20261024T172335` 保留。新approval只追加本輪SHA；新accepted tar也逐SHA驗證。

部署後fresh自然watchdog `67037df69fda48108dbc7f719a41ebfc` Result=success／exit0／無BUSY；詳細時間與native journal見watchdog-after.json。短效入口project metadata逐item SHA exact還原，project/instance marker absent、新SSH拒絕、本機keypair刪除。無reauth、Telegram、merge、開發browser或staging操作。

native receipt refresh與正式autosync兩端真CLI check PASS revision89，state SHA `dc50493fcefb5cdb135e23d77cf469247a585a9386dae23e587cafd559bfb1a6`。其他環境、CI歷史與內容狀態沿原權威，不宣稱此次全部重驗。Canonical證據 `/home/chenkuichen/.local/share/jcv-imap-r029-20261024`；本頁旁 [summary](evidence/2026-10-24-r029/summary.json)、[native](evidence/2026-10-24-r029/native-verification.json)、[tar完整差異](evidence/2026-10-24-r029/tar-file-comparison.json)、[CI](evidence/2026-10-24-r029/ci-acceptance.json)。native大原件、原始CI log／SSH stderr與source.diff用byte-exact gzip保存；原logs尾空白／CRLF造成的diffcheck負收據亦保留；秘密掃描0。

本輪授權交付已完成，後續不同研究／部署另開任務。
