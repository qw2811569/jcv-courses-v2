# IMAP v3.3 r2 恢復後驗證

**NO-GO：current early／full首輪共3個WebKit lazy reveal的3秒逾時，兩輪完整JSON不同。指定測試已結束並回滾原v3.2基線，按需關機讀回TERMINATED；本機repeatability PASS。**

定稿：2026-10-13(Tue) 06:51:37 +0800。本輪只做指定凍結候選驗證，未修改runtime／renderer來消除失敗，未降低gate或濾除FAIL。

| 範圍 | 每輪cases／checks | 每輪FAIL | 完整JSON repeatability |
| --- | --- | --- | --- |
| 本機 early-snapshot＋full | 60 matrix＋3 probes／6639 | 0／0 | PASS；與原首輪全部bytes相同 |
| staging current early | 30cases 2981checks／30cases 3078checks | 1／0 | FAIL |
| staging current full | 30cases 2884checks／30cases 3078checks | 2／0 | FAIL |
| staging HTTPS子集 | 36cases 3912checks／36cases 3912checks | 0／0 | PASS |

HTTPS子集：null-value、tie、all-negative、heat-8 × 3引擎 × 390／1280px＋390 reduced-motion，36組／輪；不是完整540組矩陣。WebKit是Linux Playwright，不等於Safari實機。browser在開發VM執行，current與fixture案例均真正經HTTPS／Basic Auth打staging。

## 範圍與 exact artifacts

- 工作樹 `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；branch `feat/imap-v33-continuous`；開工 HEAD `befc58c784f989676a587da0c0c1d088a383cc4b`。
- 候選 runtime source `23049d12d463ef56193e40bb554d543f4c171448`；沿用 Claude r2 實作 PASS，未修改 runtime／判斷／schema，也未重新宣稱 Claude 已核可遠端驗收。
- exact tar `/home/chenkuichen/.local/share/jcv-imap-v33-candidate-r2-20261013/code.tar`，SHA256 `b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59`。
- 內含 `bundle-manifest.json` SHA256 `868980be590c7970e80674579dfa1515fc09b7c58bdc38c1c69b81144f47cf85`；77 個 IMAP 檔案逐檔與 checkout 相同。
- exact tools tar 同目錄 `staging-tools.tar`，SHA256 `0498686dade573b800ae9517c045febb545383121e7768bad27439a7ebd10840`；三檔 inventory／SHA 與前輪工具收據相同，本次真apply／rollback／reapply，收尾已還原。
- 開工既有八個 staging 端點檔 dirty 是O1端點恢復留下的IP更新；逐行核對後一併交付，避免新preimage gate與Git中的舊template不一致。另修正測試tools updater並新增交易回歸；候選tar／工具tar不重建、不改寫。

## 開工停機與按需重開

共用 revision 15／check PASS；physical cwd 屬 P4，hostname 與 native instance/name 均確認為開發機 jcv-code-dev。開工 `/dev/root 242G / used216G / avail26G / 90%`，MemAvailable 約21GiB，load1 11.71。門檻保持磁碟至少20GiB、MemAvailable至少3GiB、load1低於2×CPU、引擎依序、最多2 pages；不降低操作／capture／case／admission期限。

明確 Joyce account／`jcv-code-dev-20261005` 的 live Compute describe 兩次回 `STOPPING`，稍後轉 `TERMINATED`。instance ID `3948745368206475401`，關機前 IP `35.206.209.228`；不能用05:20恢復快照當作當下仍可達。

native audit原件記錄Joyce帳號於`2026-10-13(Tue) 05:23:44 +0800`發起`v1.compute.instances.stop`，`2026-10-13(Tue) 05:24:35 +0800`完成；開工`staging.py status` exit1／`STAGING_METADATA_MISMATCH`，身份gate正常拒絕停機狀態。隨後共用入口更新revision16／check PASS，交接`2026-10-staging-static-ip-on-demand.md`載明本人裁示「有測試才開機、完成即關機」及固定IP。因此依既有授權start測試VM，再驗native身份、sudo、P2 health200及timer disabled/inactive；不改計費、IP、IAM、SSH、firewall或credentials，收尾必須stop並讀回TERMINATED。

舊tools updater的nginx preimage不含新IP與已安裝fixture include。遠端原件保留後，證明只還原IP及移除既有include就回到原固定SHA；新template無include SHA `1ad33ce9e79cac8c37cfedcad45d06dbd356cdc625f4585159b76dfbaa0506f6`、實際既有route SHA `7ed85ce4e70d00f9fdd50d05321c7cb845fd379adf07b169effad155804a8134`均固定。只允許這兩種完整bytes；已有route保持原件、不重複加入include。14項交易／故障回歸與3項native identity回歸PASS，真tools apply→rollback→reapply均成功、P2／timer／program unchanged。

候選deploy full與隔離early historicalReplay成功，日期固定`2026-10-08(Thu)`、FinMind0、networkFallback=false。full `20261009-1811-132cda33`、early `20261008-1522-123da95d`；HTTPS pinning／auth／HTTP bytes均PASS。18 fixtures、126檔安裝與全部HTTP bytes驗證PASS；current不受fixture安裝改動。遠端manifest1348檔逐檔SHA／bytes無drift；service專用帳號、IPAddressDeny全IPv4／IPv6，只允許loopback。

## 本機第二輪

補跑前核對第一輪 results 的全部 sourceFiles SHA，無drift。CLI沿用既有矩陣入口與同一固定clock：

```sh
node scripts/imap/e2e/run.mjs --fixtures early-snapshot,full --repeat 1 --page-concurrency 2 --out .tmp/imap-v33-recovery-20261013/local-round2
```

本輪以新的output保留原未完成第二輪。60 matrix＋3 probes、6639 checks、0 FAIL，exit0；與原首輪全部JSON bytes相同，SHA `7e34df6d1f6c20e5c3a063a0ae1461ad2ee7b862f58d1799110ea140768d42d2`。單輪工具receipt的`NOT_CHECKED`未改寫，另以`local-repeatability.json`記錄跨執行PASS。沒有調整gate或濾除FAIL。

## 遠端early失敗原件

首輪30cases／2981checks／1FAIL。`target-webkit-1440-normal`先通過clock原始task來源，隨後在`checkPage`的七圖`revealChart`準備迴圈逾時`page.waitForFunction: Timeout 3000ms exceeded`，尚未進入geometry／資料斷言；page-error／console／network failed與external皆無新增失敗。收據未記是哪個chart，因此不能聲稱已定位唯一根因。該階段曾有load27～32與resource等待樣本，只能列相關觀測，不能證明CPU為唯一原因。完整JSON、FAIL截圖與log保留，不採認此run、不以後續成功消除原失敗。full首輪WebKit768／1024同樣在該準備迴圈3秒逾時；early第二輪0FAIL、full第二輪0FAIL，都沒有與失敗首輪相同的完整JSON。三個失敗batch的admission記錄均低於CPU gate且記憶體合格，並非繞過gate；仍缺case內連續telemetry與具體chart定位。

## 今日早版

`2026-10-13(Tue) 05:26 +0800`實際forced-command reader核對latest／status／固定releaseId的release與packet，packet bytes／SHA／schema相符；仍是`20261012-2240-0dfecb78`，`2026-10-12(Mon)` full，packet SHA256 `33ea5eaf9b6fa12c659e4b563deaa2c60e91987be6677501e1cc20c323b30324`。這不是今日早版。

05:30自然monitor readback成功、active incidents為空、sender仍mock，releaseId仍為上述昨日包。當日15:10～16:40窗口尚未到，`2026-10-13-early-release.md`不存在；沒有創造今日releaseId或成功文件。既有frozen monitor與worktree保留，窗口到且reader成功後才會wx寫真原件。

`2026-10-13(Tue) 06:40:17 +0800`再次forced-command reader核對，仍是同一個昨日full、同一packet SHA／88931bytes、normal／OK／consecutiveFailures0；今日early與成功文件仍未取得。

## 實際回滾與按需關機

所有瀏覽器程序退出後才執行program rollback→HTTP bytes→當次tools transaction rollback→原early payload切換／HTTP→原full payload切換／HTTP→native readback。原程式fee08、原full 20261009-1808-68032391、原early 20261008-1520-123da95d皆恢復／驗證；最後current為原full。

P2關機前health200、MainPID666／NRestarts0／unit SHA與開機後基線相同；IMAP timer disabled/inactive。四個tools／nginx檔案恢復當次before SHA。27個raw CAS完整inventory相同，既有indices逐檔SHA保留；重播新增indices照實留存。runtime status的時間／previousReleaseId與program previous pointer會因switch／rollback更新，沒有宣稱全部status或所有pointer bytes與開工完全相同。CAS、calculation、manifest、attempt、candidate／fixture、transaction backups及原件不刪。

依按需規則stop測試VM，native Compute讀回TERMINATED；固定IP資源IN_USE仍附掛同一VM。native receipt refresh／check revision18 PASS，原v3.2／CI／IAM／帳單驗收保持原日期；新PASS只證關機與回滾／環境來源完整性，不是v3.3候選GO。正式未部署、未發真Telegram、FinMind0。

## O1 續接界線

本包不能排進2026-10-15(Thu)09:00正式窗口。先定位WebKit reveal的具體chart與唯一根因；原3秒／120秒case／600秒admission、磁碟20GiB與CPU／memory gates均保持，重驗current early／full各30×2與HTTPS子集，全為0FAIL且每組完整JSON相同，才重新評估GO。若改runtime／renderer則重建exact tar／manifest並重新Claude複審；不得直接沿用本次NO-GO包作正式核准。

精確tar／manifest／工具tar見上方；回滾規則見[既有回滾文件](2026-10-13-v33-rollback.md)。當日frozen mock monitor及worktree保留，窗口後只在真reader的日期／scope／normal／OK／bytes／SHA合格時wx寫早版原件；現在仍未取得今日early releaseId／SHA。

## 收據與保存

[final-summary.json](evidence/2026-10-13-v33-remote/final-summary.json)記實際兩輪cases／checks／FAIL／SHA、失敗重現、native rollback與最終VM狀態；[index.json](evidence/2026-10-13-v33-remote/index.json)逐檔bytes／SHA。results.json.gz保留原始JSON全部bytes，解壓後SHA與各run fingerprint相同；FAIL截圖為timeout後真capture，不能單靠它還原當下具體chart。

完整log／results／全部screenshots／生成fixtures／控制腳本另封存於`/home/chenkuichen/.local/share/jcv-imap-v33-remote-validation-20261013T065357/evidence.tar.gz`，SHA256 `153603a4f74d3937bcbffec1728a06032ba3ddb7fdad2a31f12d46171a08372c`；586檔逐檔解壓readback PASS，400唯讀，原.tmp原件未刪。詳[archive-readback.json](evidence/2026-10-13-v33-remote/archive-readback.json)。

## 同任務續驗（2026-10-13(Tue) 09:37:05 +0800）

維持NO-GO；觀測harness已經Claude複審，完整本機對照及登入／native operator阻擋見[續驗報告](2026-10-13-v33-reveal-validation.md)。原remote失敗原件與既有回滾驗收保留，不以後續校準消除。

## 登入恢復後續接（2026-10-13(Tue) 14:25:40 +0800）

NO-GO。current-early 的 admission 未能在 600 秒內取得連續 60 秒 load1<8，harness exit 2（TOOL_DEADLINE_EXCEEDED: resource admission）。三組兩輪未全部完成，沒有可採認的完整 repeatability；各組實際進度見表，不能把已完成部分 0 FAIL 當成 GO。 本頁前輪失敗原件保留，最新交付見[續驗報告](2026-10-13-v33-resumed-validation.md)。
