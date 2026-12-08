YES

# R031-C1 R4 exact static operator 複審

接受本包 **static-only source**；R3 三項 blocker 已由實際 code 與新增負件關閉，未發現仍須阻止本次靜態操作的 code 缺口。這不是 native install／full／通知完成，也不延長授權窗口。

已先讀 `r4-notes.md`、`r3-pi-review-NO.md`，再讀 `upload.py::INPUT_NAMES` 全部30個輸入；各輸入指紋留存於 harness 原 read receipt，不重抄 hash 表。本 worker 僅文字複審，沒有執行測試、shell、連線、部署或產 seal；同模型不構成獨立跨模型簽字。R1/R2/R3 未 upload／執行依主責說明記錄，未獨立查 native。

## R3 blocker 關閉依據

1. **soft→hard deadline：關閉。** `operator.py::main().expired()` 在拋 `BudgetExpired` 前，先 `ACTIVE_BUDGET.arm(recovery=True)`；`install()` 的普通 `except Exception` 亦先 arm，才寫 FAILED／進行回復 I/O。`Budget.arm()` 使用 action 開始時固定的 `hardEnd`，不從失敗時另加180秒；recovery alarm 對追蹤 group 送 KILL 並 `_exit(124)`。`test_deadline.py` 兩案真正呼叫 `main()/install()` 及原 alarm handler，以6秒／7.2秒加速 budget 測 soft alarm 後 FAILED 卡住，以及普通 cleanup failure 後 FAILED 卡住；斷言 exit124、無成功 stdout／COMMITTED。提供 log 記兩案14.775秒、OK；是主責的隔離實跑，不是我執行或 production 120/180秒實測。

2. **spawn 登記與整組終止：關閉。** `run()` 在 Popen／ACTIVE_CHILD 登記期間 block SIGALRM，既有 try/finally 建立後才恢復 mask。正常及異常 helper 結束均無條件對本輪新 session 的 pgid 送 SIGKILL，不依賴 leader poll 或 pipe EOF；接 bounded communicate/reap，再於 `/proc` 檢查同 pgid/session 的非 Z/X 成員，有界等待，未證清完不清 ACTIVE_CHILD。receiver checker 採相同 block/spawn/finally/KILL/live-member 模式，且先核 chenkuichen uid1001、固定 runuser 降權 argv。新增真 child/grandchild 負件涵蓋 TERM-resistant＋獨立 stdio、leader先退出但後代持 pipe／獨立 stdio，以及 spawn 期間 pending alarm。這是本輪有限 helper 的生命週期契約，不宣稱能管控任意另起 session 的 daemon。

3. **fail-closed terminal commit：關閉。** 兩份 receipt 均明定 `STATIC_PROVISIONAL_FULL_PENDING`／`PROVISIONAL_NOT_ACCEPTED`。cleanup、readback、provisional I/O 及 fsync 的 COMMIT-PREPARED 均先完成，再檢查 lock/idle/wall/budget；exclusive `os.link(..., COMMITTED.json)` 是唯一提交點，之後無隱藏驗證／cleanup，成功 stdout 在出鎖後。fresh `verify()` 必須要求 COMMITTED，核 authorization、tar、manifest 及兩份 provisional receipt 的相同 SHA，並拒絕 FAILED／failed-json／ROLLBACK_STARTED；缺 commit 不依賴 FAILED 能否寫成就拒絕。完整 action 負件已覆蓋 final-check failure＋FAILED 建立前 ENOSPC，以及 provisional 後／commit 前 SystemExit，均無成功 stdout、無 COMMITTED、fresh verify 拒絕，符合原 pointer/approval/snapshot 時受控 rollback 可回 f87。

## 其餘核對與證據界線

- 四鎖原 scope、鎖內固定 f87 pointer/manifest CAS、approval identity CAS、可信 metadata/ACL/admin exact-byte exec、producer/site 身分分開及完整 invariant snapshot 保留；不修改既有 site owner 或 pipeline source。
- uploader 封閉30-name集合，綁 R4 taskId、原 review/receipt/input/output hashes、window/static flags 與 package 身分；只送記憶體中已核 operator bytes。舊 NO 不能代替本輪 YES。
- 提供 logs 為26 helper/lifecycle、14 action/identity、8 seal、2 main/alarm，共50 tests OK；14項中含1個 identity argv test。action fixtures 使用 temp roots 並 stub provider/trust/content/native imports，不能冒充 native 驗收。
- manifest 的 task_read SHA 與固定 MAN 相符；pipeline/local-exact 收據綁固定 NEW/OLD/source、1366 entries、四改兩增及146 literal relative imports。7份 passive source 與 hooked import 收據支持本地無觀測到 network/file-write attempts；不是 OS sandbox 或任意 computed-import closure 證明。我未取得 tar／OLD 樹實物，未自行重算完整 base diff。

## 接受條件／尚缺 native

- 主責須核原 delivered Pi receipt、完整30輸入與唯一輸出 SHA，再依原流程產 seal；本報告本身不是 seal。任何受審 bytes 改動須重綁複審。
- native 接受必須同時有 remote exit0、正確成功狀態、完整 COMMITTED binding 及獨立 fresh verify；不得單獨採用 provisional receipt。逾時／中斷／未知結果保留原件，不重試 install 覆蓋或接管 foreign artifact。
- 仍缺本輪 fresh VM/account/token/IAM/shared check、可信 owner/ACL/lock inode/idle、exact receive/base/manifest、native 15/20秒 imports/approval、current/approval/終態與完整 invariants 讀回，以及強制 reader、自然 watchdog、短效入口撤銷及新連線拒絕證據。包內 before metadata 是既有快照，不是上述 fresh 驗收。
- full quota 收據 `fresh=false`，fresh account quota/full estimate 未證：**full PENDING，manual full0／API0**。sender 依收據缺件：**P3／monitor／Telegram STOP、send0**；不補 broker、不改 timer/Timeout/cap、不 merge，不宣稱整合部署完成。
- 原授權仍為 2026-10-29(Thu) 23:15 至 2026-10-30(Fri) 02:00（Asia/Taipei）；uploader/root 各自01:35／01:40截止，正常 mutation 仍留 watchdog >6分鐘。若窗口已過或剩餘時間不足，安全收窗，另取新授權並重綁 review/seal，不能因 YES 延窗。

## 建議主責驗收命令（本 worker 未跑）

僅在開發機／隔離 fixture 重跑，非正式 writer：

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r4/test_operator.py
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r4/test_actions.py
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r4/test_deadline.py
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r4/test_upload.py
sha256sum .tmp/r031-operator-r4/{operator.py,upload.py,test_operator.py,test_actions.py,test_deadline.py,test_upload.py,pi-review.md}
```

沿主責既有 exact-tar／hooked candidate-cwd runner 核原證據；本包未提供完整 runner 命令，不杜撰。若覆寫受審 logs 亦須更新 input binding。不要直接執行 root operator 或 `upload.py install` 當測試；native 步驟僅能由主責在仍有效授權與 fresh gates 全過時沿受控入口執行。
