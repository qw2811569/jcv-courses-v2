# IMAP v3.3 登入恢復後遠端完整重驗

**最新交付 GO：2026-10-14(Wed) 01:33:51 +0800，[夜間完整重驗](2026-10-14-v33-night-validation.md)。下方為2026-10-13(Tue)白天NO-GO原件，數字與失敗保留。**

## 白天歷史紀錄

**NO-GO。2026-10-13(Tue) 14:25:40 +0800。** current-early 的 admission 未能在 600 秒內取得連續 60 秒 load1<8，harness exit 2（TOOL_DEADLINE_EXCEEDED: resource admission）。三組兩輪未全部完成，沒有可採認的完整 repeatability；各組實際進度見表，不能把已完成部分 0 FAIL 當成 GO。

| 範圍 | 第一輪／第二輪 | 完整 JSON repeatability |
| --- | --- | --- |
| current early | 6/30 cases、0 FAIL，首輪未完成／0/30，未跑、FAIL 未驗 | 未證明 |
| current full | 0/30，未跑、FAIL 未驗／0/30，未跑、FAIL 未驗 | 未證明 |
| HTTPS 子集 | 0/36，未跑、FAIL 未驗／0/36，未跑、FAIL 未驗 | 未證明 |

## 本輪證據與門檻

fresh native metadata／IAM／固定 IP／quota 通過；Joyce 明確 account／project，staging instance `3948745368206475401`、IP `35.206.209.228`，CPU quota 當時 usage 0／limit 32。physical cwd 與 metadata 均為 P4 worktree／jcv-code-dev。第二次完整矩陣重試開工先驗連續 120 秒低負載；harness 每批再次要求連續 60 秒 load1<8，升高即停止准入。原 3 秒操作、120 秒 case、600 秒 admission、磁碟20GiB、MemAvailable3GiB、load1<2×CPU、engine 串行／最多2 pages 維持。

第一批於2026-10-13(Tue)14:05:52 +0800因600秒admission逾時exit2，只完成current early首輪Chromium10/30、0FAIL；沒有完整results／receipt，不採認該批。已回滾、關機並refresh revision20後，另以新的output完整重跑；中止批的原件、10個case觀測與0FAIL紀錄一併封存，見 [aborted-attempt-1-final-summary.json](evidence/2026-10-13-v33-resumed/aborted-attempt-1-final-summary.json)。

完整原件、每 case telemetry 與 screenshots 均保留；低負載只保證准入前連續窗口，case 內觀測見 [final-summary.json](evidence/2026-10-13-v33-resumed/final-summary.json)，不宣稱 case 全程都低於8。新的 PSI guard 只拒絕越界派生值，不以 PSI 的短差分主張時間精準。runtime 77 檔＋frozen score-engine 1檔開工／收尾 SHA 相同；candidate 27 個 renderer 檔與正式 v3.2 manifest 零差異。

沿用本人本輪轉述的 Claude 判讀：low 80／0 FAIL、stress 80／26 FAIL，加上 renderer 零差異，可作負載影響 harness 逾時的工程依據；原三件第一段 reveal 沒有唯一重現仍保留，不把這個工程判讀寫成唯一根因，也不再加 stress 對照。

## Exact artifacts

- 候選 tar：`/home/chenkuichen/.local/share/jcv-imap-v33-candidate-r2-20261013/code.tar`。
- tar SHA256：`b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59`。
- 內含 manifest SHA256：`868980be590c7970e80674579dfa1515fc09b7c58bdc38c1c69b81144f47cf85`。
- 原 tools tar：同目錄 `staging-tools.tar`；SHA256 `0498686dade573b800ae9517c045febb545383121e7768bad27439a7ebd10840`。只供 staging，不帶入正式。

未重建候選／tools、未修改 runtime／renderer。full／early 重播固定 `2026-10-08(Thu)`、FinMind 0。full／early／fixture HTTPS bytes 已驗，且候選 manifest 1348 檔無 drift；browser cases 的完整性以表格為準。HTTPS 子集指定 null-value／tie／all-negative／heat-8、3 engines、390／1280 與390 reduced-motion；不是全部540 cases，Linux Playwright WebKit也不是Safari實機。

## 回滾與按需關機

所有 browser 退出後，實際完成 program rollback → HTTP bytes → 當次 tools transaction rollback → 原 early payload／HTTP → 原 full payload／HTTP。原 program `fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`、原 full `20261009-1808-68032391`、原 early `20261008-1520-123da95d` 恢復；最後 current 為原 full。P2 health 200、MainPID666／NRestarts0／unit SHA 前後相同；timer disabled／inactive。原工具／nginx5檔 SHA 相同、27 raw CAS inventory相同、原與候選 indices 保留，未清 cache。switch 時間與 previous pointers 合法變動，不聲稱所有 runtime status bytes完全相同。

staging stop 後 fresh native 讀回 TERMINATED、固定IP仍附掛原VM；native receipt refresh／check revision 22 PASS。原 shared billing／其他驗收日期保持，這次 PASS 只證本輪範圍。正式僅使用本人要求的唯讀入口確認；沒有正式寫入、真Telegram或FinMind呼叫。

## O1 入口與下一步

**目前不需要本人再登入；週四當時若要求 reauthentication，才請本人登入一次。** `2026-10-13(Tue) 13:55:36 +0800` 已真查專用 deploy `status`／reader `status` 成功，Joyce cloud token有效，testIamPermissions 的 instances.get／setMetadata、projects.get／setCommonInstanceMetadata 全通過。root-owned imap-admin／imap-deploy-gate SHA 與來源一致；本機一般管理 key 不在，沒有現成 root control session 證據。O1 仍需重開既有授權的短效特權窗口，專用四-command gate 本身不能改 approved-bundles。本輪沒有開窗口／上傳管理 key。

另選可維持低負載的開發時段，以同 b33 tar／原 tools、新 output 重新跑 current early 30×2、full 30×2、HTTPS 子集 36×2；本次中止原件保留，不延長 600 秒、不濾除原 FAIL、不使用 partial 代替完整結果。完整通過以前，不把此包排入週四正式窗口。

## 保存

[final-summary.json](evidence/2026-10-13-v33-resumed/final-summary.json)、[remote-phases.json](evidence/2026-10-13-v33-resumed/remote-phases.json)、[rollback-summary.json](evidence/2026-10-13-v33-resumed/rollback-summary.json)、[O1唯讀收據](evidence/2026-10-13-v33-resumed/o1-entry-readonly-summary.json)、[index.json](evidence/2026-10-13-v33-resumed/index.json)。完整log／JSON／telemetry／screenshots／控制腳本封存 `/home/chenkuichen/.local/share/jcv-imap-v33-resumed-validation-20261013T142950/evidence.tar.gz`，SHA256 `b1d2a38b7364233dc818423b554c387b3a789ecc12dad7ba81f3689a859f6058`；161檔逐檔解壓bytes／SHA讀回PASS、0400，原.tmp保留。
