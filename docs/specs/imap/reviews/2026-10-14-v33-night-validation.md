# IMAP v3.3 夜間完整遠端重驗

**GO。2026-10-14(Wed) 01:33:51 +0800。** 同一 b33 候選、原 tools、原 r4 門檻；三組兩輪完整 0 FAIL，每組 results.json 全部 bytes 相同，可列入 2026-10-15(Thu) 09:00 O1 窗口。GO 範圍是候選遠端驗收與窗口排程，正式部署仍由 O1 另案執行。

| 範圍 | 第一輪／第二輪 | 完整 JSON |
| --- | --- | --- |
| current early | 30 cases、3078 checks、0 FAIL／30 cases、3078 checks、0 FAIL | 相同 |
| current full | 30 cases、3078 checks、0 FAIL／30 cases、3078 checks、0 FAIL | 相同 |
| HTTPS 子集 | 36 cases、3912 checks、0 FAIL／36 cases、3912 checks、0 FAIL | 相同 |

## 門檻與證據

fresh native metadata／IAM／固定 IP／quota PASS，physical cwd 是 P4 worktree，metadata 是 jcv-code-dev；Joyce 明確 account/project。開工連續 120 秒 load1<8 PASS，每批准入連續 60 秒 load1<8；load1<2×CPU、MemAvailable≥3GiB、磁碟≥20GiB、3 秒操作／120 秒 case／600 秒 admission、engine 串行、最多 2 pages 都保持。最晚 06:30 收尾的期限已加於本次控制腳本，未放寬 harness。

完整 JSON／每 case observations／screenshots／低負載原件保留。低負載是准入保證，case 內負載與派生 PSI 限制見 [final-summary.json](evidence/2026-10-14-v33-night/final-summary.json)，不宣稱 case 全程低於8。原三件第一段 reveal 未唯一重現照實保留，沿用已接受的負載敏感性工程判讀，未追加 stress。沒有改 renderer/runtime；77 個 IMAP＋1 個 frozen score-engine 開工／收尾 SHA 相同，27 個 renderer 檔與原 v3.2 逐 byte 相同；候選遠端 manifest 1348 檔無 drift。

| 範圍 | 准入最高 load1 | case 內曾 ≥8 | 取樣錯誤 |
| --- | ---: | ---: | ---: |
| early | 7.63 | 10/60 | 0 |
| full | 7.47 | 8/60 | 0 |
| HTTPS 子集 | 7.58 | 4/72 | 0 |

歷史重播固定 `2026-10-08(Thu)`；FinMind 0、network fallback false。early/full/fixtures HTTPS bytes 全部已驗；HTTPS 子集為 null-value／tie／all-negative／heat-8、3 engines、390／1280 及390 reduced-motion，共36；不是全部540 cases，Linux Playwright WebKit不是Safari實機。

## Exact artifacts

- 候選 tar：`/home/chenkuichen/.local/share/jcv-imap-v33-candidate-r2-20261013/code.tar`
- tar SHA256：`b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59`
- 內含 `bundle-manifest.json` SHA256：`868980be590c7970e80674579dfa1515fc09b7c58bdc38c1c69b81144f47cf85`
- 原 staging tools：同目錄 `staging-tools.tar`，SHA256 `0498686dade573b800ae9517c045febb545383121e7768bad27439a7ebd10840`；只供 staging。
- 回滾 tar：`/home/chenkuichen/.local/share/jcv-imap-page-v32-candidate-resume2-20261010/code.tar`
- 回滾 tar SHA256：`fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`
- 回滾 manifest SHA256：`3083a57ff338757f6c67f5da9831286c9980274366914428e01d9460c371be7f`

## 回滾、關機與預算

瀏覽器退出後 program rollback → HTTP bytes → 當次 tools transaction rollback → 原 early payload／HTTP → 原 full payload／HTTP，最後 current 為原 full。原 program／full／early恢復，P2 health200、PID／NRestarts／unit SHA前後相同、timer disabled/inactive；tools/nginx五檔SHA相同、27個raw CAS inventory相同、原與候選indices保留、未清cache。合法switch時間／previous pointers不要求bytes完全相同。

stop後fresh native讀回TERMINATED，固定IP仍附掛原VM；native receipt refresh/check revision 25 PASS。開機取native operation insertTime、關機取endTime，datetime換算+08:00；已追加並閉合預算config中 `jcv-staging（測試，按需）.running`，只改該陣列，區間 `2026-10-14(Wed) 00:33:55 +0800` → `2026-10-14(Wed) 01:33:28 +0800`；[開機收據](evidence/2026-10-14-v33-night/spend-start-native.json)／[關機收據](evidence/2026-10-14-v33-night/spend-stop-native.json)。其他共用事實的驗收日期保留。沒有正式寫入、真Telegram或FinMind呼叫。

## 2026-10-15(Thu) 09:00 O1 窗口

可排入。本人需要在09:00在位，允許O1重開既有授權的短效特權窗口，完成approved-bundles這個一般deploy key做不到的步驟；當時Joyce若要求reauthentication，才由本人登入一次。本輪Joyce測試project操作成功；正式入口／權限沿用2026-10-13(Tue)唯讀收據，沒有夜間重開正式窗口或把舊快照當當下證據。

1. O1開工重新查native正式VM/project/IP、Joyce token與權限、shared check、root-owned imap-admin/imap-deploy-gate來源SHA，保存既有program/site current/previous、selector、timer、P2 health與HTTP bytes；來源漂移或登入失效先停。
2. 對上列兩份tar與manifest重算SHA，保存 `/opt/jcv-imap/approved-bundles.json` 原bytes、SHA、owner/mode；在短效特權窗口只向其 `bundleSha256` 陣列追加b33全SHA，保留原核准項與fee08回滾SHA，其餘欄位不改。以同目錄atomic replacement保留root ownership/mode，重新parse/readback；四-command gate只允許status/rollback/deploy-bundle/sync-judgment，不能用它改approved-bundles。O1保存追加與核准收據並關閉短效管理入口。
3. 再由既有wrapper `bash scripts/imap/remote-deploy.sh /home/chenkuichen/.local/share/jcv-imap-v33-candidate-r2-20261013/code.tar` 送exact tar；核對DEPLOY_ACCEPTED、accepted tar/manifest、program pointer、reader發布日期/scope/bytes/SHA、route/auth與P2基線。tools tar不進正式；真sender/Telegram接線另案。
4. 若部署／rebuild失敗，先依admin自動還原pointer讀回；若切換後驗收失敗，用已核准fee08 exact tar經同wrapper重部署，驗program manifest/pointer及HTTP。`remote-deploy.sh --rollback`只還原payload，不能冒充program回滾。redeploy不可用時，由仍在位O1短效特權窗口還原開工保存的program/site指標及必要設定，驗bytes與P2；保留CAS/indices/attempts/accepted receipts。最後approved-bundles依開工備份撤回本次新增項並讀回，timer恢復開工狀態。

## 保存與歷史

前次白天兩批NO-GO保留於 [登入恢復後原報告](2026-10-13-v33-resumed-validation.md)，本輪使用新output，不合併partial或刪除FAIL。本輪 [final-summary.json](evidence/2026-10-14-v33-night/final-summary.json)、[remote-phases.json](evidence/2026-10-14-v33-night/remote-phases.json)、[rollback-summary.json](evidence/2026-10-14-v33-night/rollback-summary.json)、[index.json](evidence/2026-10-14-v33-night/index.json)。

完整原件封存 `/home/chenkuichen/.local/share/jcv-imap-v33-night-validation-20261014T013408/evidence.tar.gz`，SHA256 `321905b002e28994792240c42bd9370cca044c7c23bb63c6e3c8d17197e29792`，323檔逐檔解壓bytes/SHA讀回PASS、0400，原.tmp保留。
