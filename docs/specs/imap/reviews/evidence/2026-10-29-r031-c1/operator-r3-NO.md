NO

# R031-C1 R3 exact static operator 複審

最小修正：補齊 **soft alarm→hard deadline 的無縫交接、子程序群的強制終止，以及 success receipt 的 fail-closed 終態提交**，新增下述負件後重審。不可據本報告產 YES seal 或執行這版 native install；不要求改 pipeline source、跑 full、補 API 或 P3。

已先讀 `r3-notes.md`、`r2-pi-review-NO.md`，再讀 `upload.py::INPUT_NAMES` 全部 27 個輸入。完整輸入 SHA 由 harness 原收據保存，不重抄表格。我只做文字複審，未執行測試、shell、native、部署或產 seal；同模型不作獨立跨模型簽字。

## 尚存的真正 blocker

### 1｜B2：normal alarm 觸發後，hard deadline 尚未接手，失敗收據 I/O 在保護之外

**位置：** `operator.py::main().expired()`、`install()` 的 `except`。

normal `SIGALRM` 只 `raise BudgetExpired(...)`；`setitimer` 是一次性 timer，觸發後不會自動在 180 秒再響。install handler 的順序卻是：

```python
exclusive_write(back/'FAILED', ...)
out = ...
try:
    if ACTIVE_BUDGET: ACTIVE_BUDGET.arm(recovery=True)
```

因此正常 120 秒 alarm 若在 accepted/receipt I/O 或 snapshot 中觸發，控制流會先進行包含 write/flush/fsync 的 FAILED 寫入，**之後**才重新 arm hardEnd。這段寫入若慢或阻塞，遠端既沒有 hard alarm，也沒有採樣 check，能超過宣稱的總 180 秒仍持鎖。若是較早的普通例外，舊 normal alarm 還可能在這次 FAILED 寫入中拋出，直接跳過後面的 recovery handler。SSH 210 秒 timeout 不能修補遠端界線。

**最小修正：** normal alarm 觸發時，在拋出 soft exception 前即依原始 hardEnd 接續 hard timer；一般失敗進 recovery 也須先 arm，再做任何 failure receipt／回復 I/O，不能重設為「從現在另算 180 秒」。硬到期保持非成功終止，不碰 timer 搶窗。

**缺的負件：** 在隔離程序實際走 action/main alarm 路徑，令 normal alarm 觸發後的 FAILED write 延遲跨 hardEnd，證明仍在原總預算內停止、沒有 PASS；另覆蓋普通例外後、FAILED 寫入期間 normal alarm 到期。現有 mock-clock fixtures 把 `signal.setitimer` stub 掉，沒有測到這個交接。

### 2｜B2：wait 到 leader／pipe EOF 不等於整組子程序已停止

**位置：** `operator.py::kill_process_group()`：只有 `p.poll() is None` 才送 TERM，只有 `communicate(timeout=2)` 逾時才送 KILL。

可重現的隔離反例（不是假設惡意 root）：leader 建立同 process group 的孫程序；孫程序忽略 SIGTERM、把 stdio 導向 DEVNULL。action timeout 後 TERM 殺掉 leader，但孫程序仍活著；leader 的 pipes 已 EOF，`communicate()` 立即返回，程式不送 SIGKILL，`run()` 隨即清掉 `ACTIVE_CHILD`。後續 hard handler 也失去該 group 的追蹤。leader 已先退出而孫程序仍持 pipes 時，`poll()` 判斷又會跳過第一輪 group TERM。

現有 `test_remote_alarm_terminates_child_process_group` 的孫程序採預設 TERM 行為，能證明該正例被殺，不能排除上述路徑。

**最小修正：** 用所建立的 pgid 管理例外清理，不以 leader 的 poll/pipe EOF 當 group 消失證據；有限 grace 後對仍存在的本輪 group 強制 KILL，並 bounded wait/reap direct child。保留追蹤直到清理完成；spawn／登記／進入 try 的 alarm 邊界也須避免已啟動卻未納管的空隙。uploader receiver 的對應 lifecycle 一併檢查。

**缺的負件：** 真 child/grandchild fixture 加入忽略 TERM＋獨立 stdio，以及 leader 先退出兩種情形，驗證例外後沒有仍執行的本輪 group 成員，不只驗 leader returncode。

### 3｜B5：failure 優先仍依賴「失敗後一定能再寫一個檔」

**位置：** `install()` 先寫兩份 success receipt，再執行 `check(); time_check('success-final')`；`verify()` 只以 FAILED／failed-json／ROLLBACK_STARTED 的不存在作終態拒絕條件。

現有 final-check 負件只測「最後檢查失敗，而且 FAILED 寫入成功」。若最後檢查失敗後，第一個 `exclusive_write(back/'FAILED',...)` 在建立檔案之前就失敗（例如 ENOSPC／I/O error，或上項 alarm 中斷），handler 直接退出：兩份 success receipt 仍在，沒有任何 failure marker，也沒有 final-success 證據。若本次錯誤只是 budget/final-check，current、approval、snapshot 仍可符合，下一個 fresh `verify()` 就會輸出 PASS。

主責要求 remote exit0 才接受，確實會擋掉當次失敗 install 的 owner 接受；但不能據此宣稱獨立 verifier 已能拒絕所有未完成終態，也不能把這兩份 receipt 當完整原鎖內成功證明。這仍是本題要求的 failure-first receipt 契約缺口。

**最小修正：** 把既有兩份 receipt 明定為 provisional；verifier 必須要求一份只有全部終局檢查通過後才建立、綁本輪 receipt 的成功提交記錄（或等價的 fail-closed 狀態機）。缺終態／進行中一律拒絕，不依賴失敗後成功寫 FAILED 才拒絕。明訂最後提交點，之後不要再安排會推翻該成功判定的隱藏檢查；保留 FAILED 等原始證據及 remote exit0＋獨立 readback 契約。

**缺的完整 action 負件：** 兩份 receipt 已存在後注入 final-check failure，同時使 FAILED 建立前拋 OSError；斷言沒有成功 stdout，fresh verify 仍拒絕。另覆蓋兩份 provisional receipt 後、終態提交前的程序中斷。

## R2 四項逐項評估

| R2 項目 | R3 實際 code／fixture | 結論 |
|---|---|---|
| root home checker | operator 固定 `/usr/sbin/runuser -u chenkuichen -- /usr/bin/python3 -I ... check`，先核 uid1001；receiver 亦已使用固定降權 argv。identity fixture 核實際 operator 呼叫 argv。admin 仍先驗可信 metadata、核 SHA，再 exec 同份 bytes。 | 原 root checker blocker 已關閉；receiver 本身未先核 uid1001，與 notes 的涵蓋說法有差，fresh native 身分仍須核實。 |
| 鎖外 OLD 前置 CAS | 鎖外保存 exact pointer；四鎖內比 dev/ino/target、固定 OLD、OLDMAN，才 snapshot/before/approval。原 approval bytes 與 identity SHA 交叉核對。完整 install race fixture 注入 foreign X 及同 target 新 inode，提交前 STOP。 | 原 stale precondition blocker 已關閉。 |
| action 時限／提交前 guard | 120/180 monotonic budget、remote SIGALRM、耗時 snapshot 後及 approval/program switch 前的 wall/budget 重驗、verify/rollback guard 已加入；正常 mutation 留 watchdog >6分鐘。 | 原慢 snapshot 後直接提交的漏洞已修，但本報告第1、2項令 lifecycle／hard bound 尚未閉合。 |
| 尾端例外／receipt | transaction 已移除 yield 後隱藏 check；cleanup、final snapshot/check 在 install try 內；普通尾端失敗落 FAILED 並在原鎖內回復，verify 在出鎖後才 print。 | 普通 cleanup/final-check 路徑已修；failure marker 本身失敗時仍有第3項缺口。 |

## 測試證據與範圍

主責提供的三份 logs 分別為 **22 operator tests、12 action/identity tests、8 seal tests OK**；本 worker 沒有執行，不能把 logs 寫成本人實跑。

`test_actions.py` 確實呼叫完整 install/verify/rollback，不只是 helper：正向 install→verify、完整 rollback、兩種取鎖前 pointer race、cleanup failure、success receipt 後 final-check failure、慢 precommit snapshot、慢 accepted write 後 recovery、verify 慢 snapshot、rollback 跨 hard budget，以及 install/rollback wall 跨 01:40。精確說法是 12 個測試中 **11 個 action orchestration tests＋1 個 identity argv test**，不是12個全部都跑 action。它們使用 temp roots，stub 掉 trusted baseline、manifest/native imports、provider/systemctl 與部分時間機制，適合驗 orchestration，不是 native／exact tar 行為全覆蓋。

seal 路徑仍封閉27-name集合，核 R3 taskId、原 review/receipt/input/output hashes，且傳記憶體中已驗 operator bytes；R1/R2 NO 不會因改 taskId 就被接受。site root/current 的 uid998/gid33、02750/noACL 已有提供的唯讀 metadata；program 與 site pointer owner 分開驗，不要求 chown 正式 site。

candidate manifest 的 task_read SHA 與 MAN 相符；local exact receive 收據記1366 entries、146 literal imports；pipeline 收據仍綁固定 NEW/OLD/source、四改兩增。7份 passive transitive source 快照與 hooked import 結果支持本地無觀測 network/file-write attempts，並記 candidate-cwd approval fixture 通過；不是 OS sandbox 或 native。我未取得 tar/OLD 樹實物，未自行重算 base diff，也不把 regex literal imports 當任意 JS import closure 證明。

## 未驗 native／操作邊界（不是額外 NO 理由）

- R1/R2 未上傳／執行依主責說明記錄，本 worker 未獨立查 native。本輪只 static/full0/API0，P3／monitor／Telegram STOP；不修改 pipeline source。
- fresh quota/full estimate 缺件，quota 收據明列 fresh=false：full PENDING，不為補證打 API。sender.sock 缺件依提供收據：不補 broker、不改 P3。
- 尚缺本輪執行後 native readback：fresh VM/account/shared/token/IAM、可信 owner/ACL/locks/idle、exact receive/manifest/base、15/20秒 native imports/approval、current/approval/receipt 終態、完整 invariant、強制 reader、自然 watchdog、入口撤銷。source review 即使下輪 YES 也不能預宣稱這些已驗。
- 授權窗仍為 2026-10-29(Thu) 23:15 至 2026-10-30(Fri) 02:00；此報告不延長窗口。若無法在安全截止前完成，收窗，另案取得新窗及重綁審查，不改 timer 搶窗。

## 建議主責驗收（本 worker 未跑）

先修 operator/uploader 並補上述隔離負件，在開發機跑：

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r3/test_operator.py
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r3/test_actions.py
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r3/test_upload.py
sha256sum .tmp/r031-operator-r3/{operator.py,upload.py,test_operator.py,test_actions.py,test_upload.py}
```

沿主責原入口重跑 exact-tar／hooked candidate-cwd 驗證；本包無完整 runner 命令，不杜撰。保留舊 NO、診斷及原 receipts，更新 source/tests/logs/input hashes 後重審。不要直接執行 root operator 或 `upload.py install` 當測試；本份 NO 不得包裝為 YES seal。
