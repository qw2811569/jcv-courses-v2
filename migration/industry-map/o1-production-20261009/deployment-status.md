# IMAP O1 正式部署：內容與專用鑰匙已部署，登入驗收待補

2026-10-09(Fri)。狀態 **DEPLOYED_AUTH_ACCEPTANCE_PENDING_TIMERS_NOT_CUTOVER**。IMAP-R009／R010 授權已執行；上一輪 gcloud reauthentication 停點已解除，不需重問部署授權。

完整 native 結果、20方向表、驗收1–6、專用鑰匙限制與撤銷：[production-report.md](continuation/production-report.md)。結構化摘要：[production-receipt.json](continuation/production-receipt.json)。

- 正式入口 https://34-80-207-76.sslip.io/industry-map/ ，沿用 podcast-cron 現有帳密，無帳密401已驗。
- 核准 source bcdb3def9a4a61c0dbdbff5602c2cd476042d918；原 tar SHA 59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf；正式逐檔manifest驗證一致。
- 首版正式自取 2026-10-08(Thu)，執行日2026-10-09(Fri)，20方向與開發基準全相同；首版release 20261008-0000-17691cf2，packet SHA 57740f5b6a44f2e36141824383daf9c2101beb190062025e566677b5bc0dc253。
- 演練後current 20261008-0000-9fc1df33，packet SHA 33b4fa0f73a0613126fb6443e57533018aa23b5ec94b845105137a73a9bd52d6；manifest一致、status normal/OK、20方向仍一致。
- 新key status、內容不變sync、原bundle deploy replay、真current rollback及restore已驗；bash/cat/命令串接/sudo/錯誤sha/direct與reverse forwarding拒絕；私鑰只留開發VM，無secret回傳。
- nginx route回滾0.913秒；新key payload回滾最終1.191秒；課程頁、Bridge health、P1 /healthz 前後200，既有route設定保留。

**缺項**：沒有既有帳密的安全credential helper，尚未真驗IMAP登入後200／日期與P1看板登入後200。已有互動驗證工具 `scripts/imap/verify-authenticated.py`；不能以native頁檔案讀回或fallback401代替。

依原工單「全部上線驗證成功後」：正式timers已安裝未啟用；開發timers未停用（無停用時間）；四個開發unit/worktree依賴尚未退役。拿到authenticated PASS與Claude複審後，完成timer切換與native收據。同一部署任務在原對話接續。

上一輪access-blocker-receipt.json／local-closure-receipt.json／predeploy-public-http.json保留作歷史證據，不能把它們當本轮production結果。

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
