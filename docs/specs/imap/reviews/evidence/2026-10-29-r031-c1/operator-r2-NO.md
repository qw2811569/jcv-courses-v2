NO

# R031-C1 R2 exact static operator 複審

本組 operator 尚有下列真正 code blocker，不可據本報告製作 YES seal 或執行 native install。不是因為 full／monitor／Telegram 未驗而否決；不要求修改 pipeline source、補 API 或 P3 broker。R1 未執行依主責說明記錄，本 worker 未獨立查 native。

已依序先讀 `r2-notes.md`、`r1-pi-review-NO.md`，再讀完 `upload.py::INPUT_NAMES` 的 22 個受審輸入。僅文字複審；沒有 shell、執行測試、連線、部署或產 seal，不是獨立跨模型簽字。以下位置用函式及唯一片段定位，不猜行號。

## 最小必要修正

### 1｜B4 未閉合：新增一條未驗可信性的 root Python 執行路徑

**位置：** `operator.py::main()` → `identity_check()`：

```python
run(['/usr/bin/python3','/home/chenkuichen/.config/jcv-development/shared-context.py', ...])
```

uploader 以 `sudo -n /usr/bin/python3 -I - <action>` 執行 operator；上面這支位於使用者 home 的 checker 因而繼承 root 執行。呼叫發生在 `trusted_baseline()` 之前，checker 與其祖先／依賴既不在 root metadata baseline，也沒有已驗 bytes 的 SHA／exec binding。外層 `-I` 不會自動傳給此子程序。它日後回傳 PASS 或對本輪 revision/hash 相符，都不能補回「先 root 執行，再相信輸出」的缺口。

`load_admin()` 的先驗 owner/type/ACL、O_NOFOLLOW 讀取、核 ADMIN SHA、exec 同份 bytes 已修好；不能因此認定所有 root exec 都已封閉。

**最小修正：** shared check 在固定非 root 身分下執行，再核預期結果；或改用另經批准、完整可信鏈及依賴綁定的 root-owned checker。不要把使用者 home 遞迴 chmod/chown 成可信樹。增加測試，證明 untrusted checker 無法以 root 執行；不是只 mock `load_admin()`。

### 2｜B3 未閉合：OLD current 的前置條件仍在 deployment lock 外

**位置：** `operator.py::install()` 的 `NOT_F87_CURRENT`／`OLD_CURRENT_MANIFEST` 位於 `with transaction()` 之前；`r['beforePointer']` 卻進鎖後才重新取得。

可達序列：本輪鎖外看到 OLD → 另一合法部署在本輪取鎖前完成並釋鎖、current 改為 X → 本輪取到四鎖 → 把 X 當作 `beforePointer` → 最後 CAS 比 X 成功並覆寫。`trusted_baseline()` 不驗 current；`verify_content()` 驗固定 OLD 目錄而不是重新確認 current。這不是需要假設惡意 root 在 CAS 兩行之間插入，而是正常互斥鎖使用者也可能產生的 stale precondition。失敗回退還可能以 X 作為「before」，與本窗只從 f87 切換／回 f87 的契約不符。

**最小修正：** 在取得四鎖、確認 idle 後，捕捉一次 exact current 身分，於鎖內要求 target 為固定 OLD 並驗 OLD current manifest；以這份已驗 pointer 作整段提交／回退 expected。若保留鎖外 preflight，鎖內另比它的 dev/ino/target，漂移即 STOP，不重新採納 foreign pointer。增加整個 `install()` 的 fixture：取鎖前換成 X、同 target foreign inode，兩者均零 approval／current 提交。

已修好的部分仍成立：專屬排他 tmp、不刪既存 foreign tmp、identity-aware 清理、same-target CAS、`renameat2(RENAME_NOREPLACE)` 拒絕 dangling destination；現有 helper 單測不涵蓋上述 install orchestration。

### 3｜B2 deadline 僅為採樣檢查，未保護實際提交／收尾

**位置：** `install()` 的 `deadline=time.monotonic()+90`，以及：

```python
check(); guard(commit=True)
require(time.monotonic()<deadline, ...)
require(snapshot()==before, ...)
# 接著才 replace_approval / switch_pointer
```

完整 snapshot 會遍歷 producer/site 並做多次 systemctl；它若耗時跨過 deadline／blackout／收窗，後面兩個實際 mutation 不會重新驗時間，仍會提交。提交後的第二次 deadline 檢查也在 accepted tar 寫入、fsync、兩份 success receipt、cleanup 和 transaction 尾端 check 之前。獨立 `verify()`／`rollback_locked()` 更只有 main 入口的 guard，沒有整段 deadline 或實際回退前的 guard。uploader 的 SSH 180 秒 timeout 不是遠端程序／子程序群已停止及已安全回復的證明。

所以不能採納 notes 所稱「transaction90s截止、整體入口與收尾早於本人02:00」作 code 保證。現有 window 測試只測 `guard(n)`，timeout 測試只測單一直接子程序。

**最小修正：** 共用每 action 的有限時間預算，涵蓋 snapshot/readback/subprocess 與清理／回復保留；在最後耗時驗證之後、真正 mutation 之前再次驗 wall window、watchdog reserve 與剩餘預算，success 決定前也驗。verify／rollback 使用相同界線；timeout 要涵蓋實際子程序生命週期，不以殺本地 ssh 當遠端回復。加入 mock clock／slow snapshot、accepted write、verify／rollback 跨窗負件，證明過期後不提交、不發 PASS，也不改 timer 搶窗。

### 4｜B2/B5 尾端失敗可落在成功收據之後、受控 exception rollback 之外

**位置：** `transaction()` 的 `check(); yield check; check()`，以及 `install()` try 內先寫 `deployment.json`／`accepted/receipt.json` 並 `print(r)`，最後才 `finally: ns['cleanup']()`，再離開 transaction。

正常路徑的尾端 `check()` 若因 unit busy、lock inode drift 或 systemctl timeout 失敗，例外是在 install 的 try/except 已結束後才拋出；cleanup 失敗亦不會由前面的 except 處理。此時已持久化的 status 仍是 `STATIC_PROGRAM_INSTALLED_FULL_PENDING`，沒有對應 `deployment-failed.json` 或 BLOCKED/INCOMPLETE 收據。`verify()` 也會先 print PASS，才做 context 尾端 check。退出碼可以是失敗，但成功收據／stdout 已先產生，與「完整原鎖內驗收及嚴格 receipt」不符。

**最小修正：** 把 cleanup、最後鎖／idle／時間／readback 驗證放進受控失敗處理，成功輸出延到所有必須通過的檢查完成後。若可能已寫 success receipt 後失敗，須以可辨識的最終 failure/blocked/incomplete 結果使讀者不能再把它當 accepted；保留產物，不刪失敗證據。增加完整 action fixture，在 cleanup 與最後 check 注入錯誤，斷言沒有提前 PASS、且收據如實記載回復／受阻狀態。

## B1–B5 修正評估與已有證據

- **B1：本次靜態可接受。** seal 強制封閉 22-name 集合，綁 authorization/window/static flags/new/old tar/manifest、所有 input hashes、原 review 與原 receipt hash；核 YES、delivered、taskId、read/output hashes、writtenByTool。核後傳的是記憶體中 `payload['operator.py']`，沒有重新讀送出檔。主責才可在有效新 review 後產 seal，本 worker 不產。
- **B2：大幅改善但未閉合。** install、after、exception rollback 的確都在四鎖 context，獨立 verify/rollback 亦取得四鎖；O_NOFOLLOW、FD/path inode、idle/legacy checks 已有。仍有上述 precommit 時間與尾端失敗邊界。
- **B3：primitive 已改善，但 install 的原始 OLD 前置 CAS 尚有上述漏洞。** foreign regular/dangling tmp 與 destination 保全已有 helper tests。
- **B4：admin exact-byte exec 與 incoming receiver 根路徑可信鏈已改善。** baseline 明列 producer 原 UID998、state gid33/run.lock664；不要求把正式 writer metadata 改成 root。新增 root checker 執行路徑仍須處理。
- **B5：snapshot 和欄位契約明顯改善。** 包含完整 D/site regular hashes、symlink bytes、空目錄 metadata、previous pointers、四鎖 inode、嚴格 counter、protected helpers/unit/drop-in/P3 bytes+metadata、publisher invocation/start/exit、timers/P2/P3，並做 before/after exact equality。receipt 的 identity/status 與 False flags／type(int)==0 檢查正確，不再以 full-result 不存在當 full0 證明；但終局失敗不能留下可誤用的 success 結果。

主責提供 `tests.log` 顯示 21 operator tests OK，`upload-tests.log` 顯示 8 uploader tests OK；本 worker **沒有執行**。現有測試主要是 helper 級，沒有呼叫完整 install/verify/rollback；四個上述缺口沒有被這批綠燈排除。

`local-exact-tar-recheck.json` 記錄本地 exact receive、1366 entries、146 literal relative imports；`pipeline-receipt.json` 綁 exact tar/base 與四改兩增，其餘 bytes/symlinks exact。`passive-source-snapshot.txt` 所列 policy/budget 的 transitive graph 無頂層 writer/API 呼叫；hook fixture 收據為 policy/budget40、無觀測到 network/file-write attempts，並記 approval candidate-cwd fixture 通過。這是主責的 local/instrumented 證據，不是 OS sandbox 或 native；regex 146 不是任意 computed imports／完整 JS 解析的證明。未取得 tar/OLD manifest 實物，不冒稱自己重算全部 manifest/base diff。

## 範圍與未驗（不是額外 NO 理由）

- 只接受本窗 static operator review。NEW `7ac2b616…`、MAN `dd9852f1…`、source `73224267…`、OLD `f87b42c5…` 身份與 approved brief 相符；實際授權窗口為 2026-10-29(Thu) 23:15 至 2026-10-30(Fri) 02:00。這份複審不延長窗口。
- fresh account quota/full estimate 缺件；提供 quota 收據明列 fresh=false，full PENDING／full=0。禁止為本 review 補 API 或 full。
- sender.sock 缺件依主責收據，monitor／Telegram STOP、send0；不補 broker、不改 P3，不宣稱整合部署完成。
- native fresh identity/shared/token/IAM、live metadata/ACL/locks/idle、實際 manifest/base diff、native 15/20 秒 imports/approval、切 current、原鎖內 readback、強制 reader、自然 watchdog、入口撤銷均待 owner 在修正重審且仍有效的授權內驗收。
- 缺 live site current/previous 的 owner 證據；`pointer()` 對 site/program 一律要求 root，實跑前須核現有 site pointer 是否符合，不能臨時 chown 正式 site 來讓 gate 過。

## exact 主要指紋

以下 SHA256 是 task_read 回傳值，不是本 worker 執行 hash 命令所得；全部 22 輸入的完整 read hash 應由 harness 原 receipt 封存，不能只以本表取代 seal 集合。

| 檔案（共同前綴 `.tmp/r031-operator-r2/`） | SHA256 |
|---|---|
| operator.py | 8f7b230fb316ce003affc4a65e28561a93ba3cd2dc74c8f5732faa50d3888deb |
| upload.py | 116a9ddc7ffdeb17f49784cc74441d61462b9f42d00a4bbbfc1106bab3707828 |
| baselines.json | 179041d9c02785ea16d119851e5f48b83fb0660fa99465518b636084041d3038 |
| imap-admin-before.py | 0e6de078e2b4a06ebdc16d4e970f7eba922b6af947d240517591f343ec89c577 |
| test_operator.py | d023b3813a983a9e835c46ad97871dd7ab3c17786932df97d8d97f3f58e28e49 |
| tests.log | 005a3adc916b16e3448ab37a244028bb8665c8baccd8989b827f095001eb996d |
| test_upload.py | 4d73dc2f6129b534236b5a30eefae781cb4550b1a4b2e7a2e16854bd03ec4deb |
| upload-tests.log | d000e33f826ed4c13aa886558f5073e4ae89e9cef2c7e058807ab8a1a11e3c89 |

## 建議主責驗收（本 worker 未跑）

只在開發機／隔離 fixture，先修正 operator 並新增上述 action 級負件，再跑：

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r2/test_operator.py
PYTHONDONTWRITEBYTECODE=1 python3 -I .tmp/r031-operator-r2/test_upload.py
sha256sum .tmp/r031-operator-r2/{operator.py,upload.py,baselines.json,test_operator.py,test_upload.py}
```

另重跑原 exact-tar receive/manifest/base/import 與 hooked candidate-cwd approval 驗證；本包沒有完整 runner 命令，請沿主責原入口，不杜撰。更新 source/tests/logs 與所有 input SHA 後重新複審；本份 NO 不得包裝為 YES。不要直接執行 `upload.py install` 或 root operator 當測試；若原窗已過，須另取得新窗並重綁 window/review/seal。
