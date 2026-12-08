# IMAP O1 正式部署收據

2026-10-09(Fri)。狀態 **DEPLOYED_AUTH_ACCEPTANCE_PENDING_TIMERS_NOT_CUTOVER**。正式內容與專用鑰匙已部署；沒有把未登入的 401 或 native 檔案 readback 當成 authenticated HTTP 200。本人 IMAP-R009／R010 授權已核对，主工作樹原有 dirty/untracked 保留、無 commit／branch 刪除。

正式網址：**https://34-80-207-76.sslip.io/industry-map/**。沿用 `/podcast-cron/` 的現有帳密（realm `podcast cron`、`/etc/nginx/auth/podcast-cron.htpasswd`），不新發密碼。本輪只改 IMAP，與 `/invest-class/` 分開。

## 身分與 artifact

- 開工共用 check PASS revision 2；收尾已讀最新 revision 3 並 check PASS，SHA 29bdfdac5789c3e7865e637a85a74f9fd0796d41ef3ae7419343ce567660959f（VM／project／規格不變）；physical cwd `/home/chenkuichen/app/jcv-courses`，開發 native VM `jcv-code-dev`，出口 `34.81.197.227`。
- 指定 account `joyce.lee@cctech-support.com`、project `jcv-dev-joyce-20260605`、zone `asia-east1-b` 的 live API 與正式 metadata 對到 `jcv-dev`／instance ID `6713727124463636319`／IP `34.80.207.76`。所有 gcloud 明確 account/project，instance 命令另指定 zone；project metadata／firewall 為 global API，不接受 zone flag。
- 來源 `feat/imap-p3c1-data-tiers` @ `bcdb3def9a4a61c0dbdbff5602c2cd476042d918`。原核准 tar SHA **59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf**；正式 manifest 1307 entries 逐檔 SHA/bytes 一致。未 checkout repo，未帶 .git/archive/legacy-929/私人備課/secrets。
- 首版 root-owned 程式 `/opt/jcv-imap/releases/59c1cc25`；現行 current 指向 `/opt/jcv-imap/releases/efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996`（R010 selector 擴充，差異載於 o1Extension）；runtime Node v24.13.1、Playwright 1.59.1/headless shell revision1217，開發封裝 artifact SHA **a80c1c9d140c5862492973d79fa394c25c46bca4756f2f7f011c3f1d33ac3d1f**，正式驗 SHA 再解包；未在正式機 npm install/build/test。
- `jcv-imap` nologin；state `/var/lib/jcv-imap` 0700，site `/srv/jcv-imap/site`，service 只可寫這兩處；env 0600 owner=jcv-imap。R008 token 只在正式機內取 P1 `/home/chenkuichen/app/portfolio-dashboard/.env.local` 的單一 FINMIND_TOKEN 行至 `/etc/jcv-imap.env`，只記路徑/存在=true。

## 正式自行擷取與發布

正式首次執行日 2026-10-09(Fri)、行情與評分日 2026-10-08(Thu)，依核准交易日曆，沒有手算 epoch。先 preview、自取行情／公告、20方向 scores 等於開發基準，再同鎖 publish；16個發布 gate PASS。FinMind首版17次、counter从正式空state起算，quota檢查當時 remaining=5970，hard cap20；沒有搬開發raw/cache/counter。

- **首版 releaseId** `20261008-0000-17691cf2`；packet SHA **57740f5b6a44f2e36141824383daf9c2101beb190062025e566677b5bc0dc253**。
- 同步/回滾/部署演練後 **目前 releaseId** `20261008-0000-9fc1df33`；packet SHA **33b4fa0f73a0613126fb6443e57533018aa23b5ec94b845105137a73a9bd52d6**，等於 `current-release.json.files.packet.json.sha256`；native status=`normal`、reasonCode=`OK`、failures=0、notificationPending=false。
- current 與開發基準同樣是20方向 representative／close／scores／valuation／seat／seatExclusions 全相同，差異0。packet的baselineRef／releaseId不同，**不宣稱所有演練後版本bytes等於開發版**。內容不變sync曾產出與開發版相同的 SHA，之後演練已有新版本。
- G-DATA-04 在正式機對20代表股＋deterministic樣本逐股官方close驗證；這是行情的官方＋FinMind對帳，不代表全母體已雙證，也不替代Podcast當日新聞/選題再查。沒有改寫核准研究結論。

## 20 方向表

每列行情與評分日完整印年及星期；表值来自首版正式 packet，開發比對全一致。六分項依序估值／財／轉／缺／漲／催化。

| 行情日 | 名次 | 方向 | 代表股 | 收盤 | 總分 | 六分項（估值／財／轉／缺／漲／催化） | 估值空間 | 席位 | 開發比對 |
|---|---:|---|---|---:|---:|---|---:|---|---|
| 2026-10-08(Thu) | 1 | 塑化 | 1303 南亞 | 310 | 59 | 0/10/20/8/7/14 | -22.50% | 條件追蹤 | 一致 |
| 2026-10-08(Thu) | 2 | ODM／伺服器 | 3231 緯創 | 188.5 | 54 | 20/10/10/0/0/14 | 42.76% | 優先 | 一致 |
| 2026-10-08(Thu) | 3 | CCL | 6213 聯茂 | 806 | 47 | 0/10/10/0/7/20 | -14.49% | 條件追蹤 | 一致 |
| 2026-10-08(Thu) | 3 | 半導體製程耗材 | 1560 中砂 | 1010 | 47 | 0/10/10/0/7/20 | -46.73% | 條件追蹤 | 一致 |
| 2026-10-08(Thu) | 5 | 散熱 | 3017 奇鋐 | 3440 | 44 | 4/10/10/0/0/20 | 18.36% | 條件追蹤 | 一致 |
| 2026-10-08(Thu) | 6 | NOR／一般DRAM | 2344 華邦電 | 177 | 37 | 12/10/0/8/7/0 | 33.01% | 觀察 | 一致 |
| 2026-10-08(Thu) | 7 | 藥品／CDMO | 6446 藥華藥 | 1195 | 34 | 0/10/10/0/0/14 | -4.28% | 觀察 | 一致 |
| 2026-10-08(Thu) | 8 | BBU備援電源 | 6781 AES-KY | 1020 | 32 | 12/10/10/0/0/0 | 33.64% | 觀察 | 一致 |
| 2026-10-08(Thu) | 9 | 光通訊／矽光子 | 6442 光聖 | 1785 | 30 | 0/10/0/0/0/20 | 3.30% | 觀察 | 一致 |
| 2026-10-08(Thu) | 10 | 高速交換器 | 2345 智邦 | 2070 | 28 | 8/10/10/0/0/0 | 23.90% | 觀察 | 一致 |
| 2026-10-08(Thu) | 11 | ABF載板 | 3037 欣興 | 1270 | 27 | 0/10/10/0/7/0 | -56.67% | 觀察 | 一致 |
| 2026-10-08(Thu) | 12 | 金融 | 2883 凱基金 | 37.55 | 24 | 0/10/0/0/0/14 | 6.75% | 觀察 | 一致 |
| 2026-10-08(Thu) | 12 | 低軌衛星 | 3491 昇達科 | 1685 | 24 | 0/0/10/0/0/14 | 不適用 | 觀察 | 一致 |
| 2026-10-08(Thu) | 14 | ASIC | 3661 世芯-KY | 4345 | 20 | 0/10/10/0/0/0 | -11.92% | 觀察 | 一致 |
| 2026-10-08(Thu) | 15 | 重電／電網 | 1519 華城 | 692 | 18 | 0/10/0/8/0/0 | -38.14% | 觀察 | 一致 |
| 2026-10-08(Thu) | 16 | 被動元件 | 2327 國巨 | 635 | 17 | 0/10/0/0/7/0 | -24.33% | 觀察 | 一致 |
| 2026-10-08(Thu) | 17 | 醫材／隱形眼鏡 | 6782 視陽 | 230 | 14 | 4/10/0/0/0/0 | 14.05% | 觀察 | 一致 |
| 2026-10-08(Thu) | 18 | 先進封裝 | 2330 台積電 | 2550 | 10 | 0/10/0/0/0/0 | 8.95% | 觀察 | 一致 |
| 2026-10-08(Thu) | 18 | 先進製程廠務 | 2404 漢唐 | 1305 | 10 | 0/10/0/0/0/0 | -11.72% | 觀察 | 一致 |
| 2026-10-08(Thu) | 18 | 資訊服務 | 3029 零壹 | 114.5 | 10 | 0/10/0/0/0/0 | 8.53% | 觀察 | 一致 |


## 驗收1–6

| 驗收 | 結果 | 實際證據界線 |
|---|---|---|
| 1 無帳密401、既有帳密200、日期字樣 | **PARTIAL** | 正式 route realm=podcast cron 的401已驗；日期字樣的native payload存在；既有帳密登入後200尚缺安全登入入口，未冒充通過 |
| 2 raw/traversal/releases-list/.git拒絕 | **PASS** | raw/.git/releases list403；原始 ../、encoded ../、跨目录404；curl --path-as-is |
| 3 packet SHA/manifest/status | **PASS_NATIVE；HTTP_AUTH_PENDING** | native bytes SHA等於public manifest，status normal/OK；帳密保護的HTTP200读回待驗 |
| 4 既有服務前後 | **PARTIAL** | 課程頁、Bridge health、P1 /healthz 前後200；P1 /401保護不變，但P1登入後看板200未驗 |
| 5 回滾≤60秒 | **PASS** | 首版route移除/恢復0.913秒；專用key最終實際current回上一版1.191秒，status stopped/IMAP_ROLLED_BACK，隨後重建恢復normal/OK |
| 6 readiness/停用/回滾文件 | **文件PASS；CUTOVER_PENDING** | `migration/p4-release-readiness.md` 已更新真入口與回滾、撤銷；開發timer尚未停用，不補填停用時間 |

nginx僅增one include，regex量詞範本加引號后 `nginx -t` PASS才reload；備份在site之外。route回滾只移除/恢復该include，其他site設定讀回完全相同。watchdog與rollback使用O1adapter明確root，避免核准CLI的symlink entrypoint no-op／預設home root。publisher、watchdog native Result=success／ExecMainStatus=0。

## R010限制鑰匙

私鑰在開發VM `~/.ssh/jcv-imap-deploy`，0600；沒有輸出私鑰或放repo/log/receipt。專用帳號 `jcv-imap-deploy`，root-owned home/authorized_keys防自改；authorized_keys forced command、no-pty/no-port-forwarding/no-agent-forwarding/no-X11-forwarding/from=34.81.197.227/32；sshd Match再次強制、DisableForwarding、password及interactive auth停用。sudo只准roothelper無argv，helper重新驗stdin command＋tar。

白名單：`status`、`sync-judgment <bundleId> <sha256>`、`deploy-bundle <sha256>`、`rollback`。無shell eval，tar拒絕越界path、absolute path、hardlink、任意symlink、extra file、SUID mode；限制大小/entry數、驗SHA與manifest；root systemctl只能三個IMAP unit，不接收任意service名。資料sync只允許research簽核/判斷與reviews純資料；現行runtime已改為明確判斷包selector；一般簽核引用是流程及bytes驗證，不是密碼學簽章。

- `bash`、`cat /etc/passwd`、命令串接/換行、sudo bash、錯誤SHA：exit126、無機密內容。
- direct `-W` 與 reverse `-R` forwarding：exit255、administratively prohibited／remote forwarding failed。
- 空 CLOUDSDK_CONFIG 的 status＋一次內容不變sync成功，client不呼叫gcloud；sync tar SHA **e415caa1051d4d6f7d9d7a767e69e6757a1f92c0f6c9d40b9538c88e2fa12476**，contentChanged=false，實際FinMind新呼叫0/cacheHits23。
- 原核准bundle經新key deploy replay成功；回滾實際切換與恢復已驗。最終五支 adapters、三 service、兩 timer 的本機凍結 SHA 與正式讀回一致，見 adapter-unit-readback-final.json。
- 最終本機 archive／manifest／selector 邊界 14 測試 PASS（archive-scope-tests-v4.json）；正式拒絕測試另見 key-denial-final.json。本機 fixture 與正式測試分別留證。
- 既有 default-allow-ssh 已涵蓋開發出口，本輪不增/不擴來源；既有sourceRanges=0.0.0.0/0，**未宣稱全機防火牆收斂/32**。專用key實際from=/32；保留其他原管理入口。

撤銷：正式O1入口移除 `/home/jcv-imap-deploy/.ssh/authorized_keys` 本key那一行，開發刪 `~/.ssh/jcv-imap-deploy`＋.pub；不刪site/state，不動其他帳號。一般gcloud bootstrap key的撤銷另有收据，不與專用key混淆。

## 排程、停點、接續

正式timers已安裝，**尚未啟用**；平日18:30／20:00／22:40、週六10:00（Asia/Taipei）；watchdog每30分鐘。P1台北18:00／21:00／21:30／22:00批次，IMAP第三次重試改22:40；錯開啟動時間，不宣稱異常延長也完全不重疊。核准scheduled window到2026-10-15(Thu)五個交易日即停，notification channel仍pending queue，沒有送達聲明。

開發timers **未停用，停用時間＝未執行**；尚未移除worktree依賴，保留所有分支。原因是原工單要求全部上線驗證成功後再做；目前真缺項是安全credential verifier，不是部署授權。工具 `scripts/imap/verify-authenticated.py` 可在互動終端使用既有podcast-cron及dashboard帳密，password只在記憶體，receipt無秘密。拿到PASS後O1啟用正式timers、停用開發timers並保存/解除四個unit的worktree依賴，再native readback。沒有要求本人再次批准R009/R010。

Claude真複審由既有launch-claude wrapper發出，結果與provider模型見claude-review-output.json；狀態以該收據為準，不將派出等同完成。

## 最終 R010 修正與 Claude 複審

- 初版 tar 59c1cc25… 原件保留。為 R010 新增一個純機械的判斷包 selector（不改引擎/研究數字），current程式 bundle SHA **efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996**；正式program `/opt/jcv-imap/releases/efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996`。manifest o1Extension 明列與原commit的差異，不冒稱所有bytes仍等於原commit。Claude runtime複審PASS（claude-review-v2.md）；default b 的20方向回歸一致。
- 五支adapters、三service、兩timer凍結在 security-v4/manifest.json；installer驗manifestSHA/逐檔SHA/現場unit前版SHA後安裝，來源root-owned0700。正式10檔讀回一致（adapter-unit-readback-final.json）。Claude root隔離/安裝bytes及最後selector讀回/45秒rollback timeout複審PASS，見claude-review-v3.md、claude-review-v4.md。這不等於帳密HTTP驗收全部PASS。
- root-owned code allowlist只准原件與此版。key是IMAP內容同步/發布權（R010既有授權）；一般approval/owner-ruling/review引用鏈並非密碼學簽章，不能抵擋持key者自造這些檔案，相關「signed」用字已在本報告更正。
- runtime Group=jcv-imap，IPAddressDeny=169.254.169.254/32、InaccessiblePaths=/etc/nginx、ProtectSystem=strict。實際cgroup probe：metadataDenied=true、htpasswdReadable=false、credentialFileReadOnly=true（runtime-boundary-receipt.json）。www-data可讀新payload且SHA對manifest（native證據，非authenticated HTTP）。正式VM native interface為IPV4_ONLY。
- selector支援新增檔案，manifest納入新檔；candidate綁舊程式manifest＋完整tarSHA。舊runtime只准b，不能假裝已選新ID；rebuild後核對actual input-manifest與packet判斷ID。14個archive/manifest/selector局部邊界測試PASS；未製造新的研究批准包，正式演練仍用內容不變b。
- tar只收uncompressed，temp finally清理；不刪舊program/site/raw/accepted，2GiB空間reserve與1000distinctaccepted上限。被拒的已搬到releases的候選可能保留，未切current，受空間reserve限制。保留原研究/分支。
- 最終拒絕/新key rollback/restore再驗PASS：key-denial-final.json、key-rollback-final.json、restore-after-rollback-final.json。今天native FinMind counter17/20，所有後續重建實際FinMind呼叫0。
- bootstrap一般管理鑰匙最終已从native authorized_keys與project metadata撤除，其他3行native keys保留，本機私鑰/公鑰刪除；一般登入exit255，新專用key status仍OK（bootstrap-revocation-final.json、after-bootstrap-revocation-final.json）。
- 開發出口34.81.197.227目前沒有查到reserved address（development-address-reservation.json）；不擅自修改GCP固定IP。若將來出口改變，from=/32會fail-closed，需O1更新綁定。
- 既有帳密驗證helper未找到；native access log也沒有本輪IMAP/P1登入200（existing-auth-access-log-receipt.json）。正式timers仍disabled/inactive，開發兩timer仍enabled/active，未解除worktree依賴，停用時間無。下次期限2026-10-12(Mon)19:30，若驗收仍未完成，需O1手動跑watchdog，不能把停在10/8的payload當新日期。
