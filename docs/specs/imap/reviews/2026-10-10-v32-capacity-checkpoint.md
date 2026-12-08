# IMAP v3.2 續作：容量阻擋 checkpoint

本工單尚未完成驗收。原工單、branch `feat/imap-v32` 與 WIP 均保留；沒有部署正式或開 PR。最新狀態與下一步只屬原工單，不另立工單。

| 項目 | 中斷時 | 本次 checkpoint |
| --- | --- | --- |
| 13 檔未 commit 修改、concurrency 限制 | 原件在工作樹 | 保留並分組 commit/push；單引擎，staging 單 page |
| Claude N2-01～04 | 已補修待完整驗證 | 靜態複審與完整本機兩輪通過；完整 HTTPS 仍待 |
| Pi keyboard/details/anchor | small7 中斷 | source findings 已結；本機完整兩輪通過，HTTPS endpoint 待驗 |
| N57 anchor reload 取消 status fetch | 新 FAIL | 原生診斷定位、正常狀態等待補修；Claude/Pi 複審、本機完整兩輪通過 |
| N58 error 診斷缺 status | 新 finding | 保留原 error 的 DOM snapshot 補修、403 expected-failure guard、複審及本機驗證通過 |
| N59 模板展開缺項 | candidate 未建 | 固定 tar/manifest 1345 檔 rehydrate、actual bundle gate、候選封存通過 |
| N60 staging setgid cp EPERM | 真 early service FAIL | 保留 RestrictSUIDSGID 的 private copy；Claude/Pi static、真 native 6 guards、完整 early service、tools 回滾通過 |
| 完整本機矩陣 | 尚未通過 | 每輪 540 matrix＋3 fault cases、58,797 checks，兩輪 0 FAIL，完整 results bytes 相同 |
| 候選／測試機 native | 尚未部署本候選 | deploy→program rollback→redeploy、fresh early replay、payload rollback、126 fixture HTTP bytes、full/early HTTP 通過 |
| 指定回歸 | 待跑 | IMAP 535 tests、games 64 tests、frozen 105 files、deploy scope、tools 13 tests、identity 3 tests 全 PASS |
| 完整 HTTPS 矩陣 | 待跑 | N61：194/1080、0 FAIL 後 load admission 中止；N62：新 1-page 輪 3/1080、0 FAIL 後 disk <20 GiB 中止；兩次皆不採為驗收 |
| current early/full 各 30×2 | 待跑 | 仍待完整 HTTPS fixtures 通過後序列執行 |
| 全部驗收與終局交接 | 待做 | 受開發機容量阻擋；沒有產生全 PASS 報告或宣告結案 |

本機兩輪總計 10,960 秒，fingerprint `cf2d4d22f17c0c6d3cccc3b29df1caacf0ebfb8289ca469d1f6146e11caa5895`。

候選 code tar SHA `fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`；manifest SHA `3083a57ff338757f6c67f5da9831286c9980274366914428e01d9460c371be7f`；bundle source commit `2f8c99b99b83bdada5ed6eaf25c5346e766aeb3d`。staging replay helper 後續獨立工具 source commit `54b10d6d82942c72b5c6933e8d1ddf8fa26dae8b`、tools tar SHA `f47582f6d2db86210bd759ce903800fdfbe386cf0c334303479c80513c83ca26`，不得將它與 code bundle source 混為一談。

2026-10-10(Sat) 15:41:42 UTC fresh native：指定 staging VM metadata／既有 SSH operator／sudo 核對；full `20261009-1808-68032391`、early `20261008-1520-123da95d`；P2 PID 9354、restart 0、health 200、timer disabled/inactive，歷史 early bytes 與原收據一致。原 cloud/IAM snapshot 時間未更新，未宣稱重驗 IAM Owner/OAuth。

7 組舊 `imap-v32-*` 輸出先封存、1,520 檔 hash/link 讀回核對後清理；兩份最小 receipt 留給終局 compiler，完整原件在 archive。清理後 `.tmp` 443 MiB，根目錄約 20.15 GiB；這不是全工單終局 cleanup，不碰其他負責人的 cache／資料或程序。

唯一未結驗收依賴：開發機需穩定磁碟餘裕。原 20 GiB 門檻、120/600s 外層期限、3000ms 操作門檻與 checks 全部保留。使用者容量處理問題待回覆；未自動降低門檻或清理共用磁碟。容量解決後，重驗來源／候選／已完成 native 步驟收據，完整重新跑 fixtures 540×2，再序列 current early/full 各30×2、必要回歸來源核對、終局 report/archive/refresh/commit/push。舊 partial 不能接成 PASS。

證據：[本機兩輪](2026-10-10-v32-resume2-local-checkpoint.md)、[候選](evidence/2026-10-10-v32/resume2-candidate/bundle-receipt.json)、[native](2026-10-10-v32-resume2-stage-native-checkpoint.md)、[回歸](2026-10-10-v32-resume2-independent-regressions.md)、[N61](2026-10-10-v32-resume2-stage-resource-stopped.md)、[N62／cleanup](evidence/2026-10-10-v32/resume2-stage-disk-stopped/receipt.json)。

最新 checkpoint：2026-10-10(Sat) 15:44:58 UTC，27 份 local receipt source SHA 皆吻合、38a5e1c protected diff 空、owned browser/watchers 均已結束；根目錄進一步降至 19.478 GiB。共用環境依最新 native 事實 refresh 至 revision 8，check PASS；驗收範圍明示僅 native deploy/replay/rollback/HTTP，v32MatrixStatus=INCOMPLETE_CAPACITY_BLOCKED，未宣告完整 v3.2 PASS。
