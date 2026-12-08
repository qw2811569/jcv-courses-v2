NO

# R031-C1 exact operator 靜態複審

**目前這組 source 不可產生 YES seal，不可執行 `upload-and-deploy.py`。** 下列 B1–B5 是 operator 的阻擋項，不是要求補 full、quota API 或 P3。修正 operator 後須重新封包、綁 hash、複審；pipeline source 不需因本報告修改。

本次逐檔讀取全部 11 個既存 allowlist 輸入，並確認原 `pi-review.md` 不存在。僅文字審查，未 shell、測試、連線、部署或製作 seal；不是 native 驗收，也不是獨立跨模型簽字。位置以函式／唯一程式片段標識，避免猜行號。

## 真正 blocker 與最小修正

### B1｜HIGH：seal 可空集合通過，未強制綁本次審查輸入

- **位置：** `upload-and-deploy.py`，`seal['operatorHashes'].items()` 迴圈與後續重新 `read_bytes()`。
- **問題：** `{"verdict":"YES","reviewScope":"R031_C1_STATIC_ONLY","operatorHashes":{}}` 即通過目前 seal 判斷；少掉 deploy／verify／本 uploader 亦不會被拒絕。名稱還允許 absolute／`..`。沒有強制本輪 input hash 集合、review 結果內容或窗口身份，因此「存在 seal」不等於受審 exact code。檢查後又重新讀 deploy bytes，送出的也不保證就是檢查的 bytes。
- **最小修正：** 規定封閉、完整、相對且無穿越的必填檔名集合，拒絕空／缺／額外鍵；主責 seal 必綁下方全部輸入 SHA、review 檔 SHA、本輪 authorization／window／static-only scope／候選與回滾身份。先讀取並核對完整 payload，之後僅傳已核對的 bytes。seal 建立者還須檢查 review 真正首項 verdict，不能把本報告 NO 手改成 YES。本 worker 不產生 seal。

### B2｜HIGH：交易鎖提早釋放；驗收與回退不在同一 idle／鎖定區間

- **位置：** `deploy-native.py`，內層 `ExitStack` 結束後的 `receipt['after']=snap()`，及外層 `except` 重新取得 deployment/state locks。
- **問題：** 三個 state flock 在 after／invariants／accepted receipt 前已釋放，自然 watchdog／publisher 可插入；錯誤時連 deployment lock 也先釋放，再非阻塞重取。即使錯誤是本輪可回退的錯誤，另一操作者可能先取得 deployment lock，造成回退取鎖失敗；重新取得 state locks 後亦未重新核三個 unit idle、legacy lock absence 或 inode。這不能保證「等 idle、原鎖、失敗只回本輪 program」；也可能把自然活動當靜態部署失敗。
- **最小修正：** 把 install、完整 after/readback、receipt 與受控 exception rollback 放在同一 deployment＋state lock scope，錯誤處理不要先退出鎖 scope。提交前重驗 unit idle、legacy locks、flock FD 與 path 的 device/inode。若設計確須釋鎖，回退須有完整 fresh idle／inode／CAS 再驗與明確 `ROLLBACK_BLOCKED` 收據，不可保證已 restored。自然 watchdog 驗收另在釋鎖後唯讀進行。
- **窗口相關：** 新日期與 01:05／01:10 的保守截止本身正確；但 `imap-admin-before.py::approval()` 經 `run()` 沒有 subprocess timeout，進場 guard 不是整段執行 deadline。給這次 approval 呼叫與整體交易加有限 timeout／清理預算，並用 mock clock 驗跨 blackout／收窗，不可改 timer 搶窗。

### B3｜HIGH：exact primitive 會刪 foreign 暫存路徑；提交 current 缺最後 CAS

- **位置：** `imap-admin-before.py::atomlink()`：`tmp.unlink(missing_ok=True)`；`deploy-native.py` 的兩次 `ns['atomlink'](...)`、`assert not (B/'releases'/NEW).exists()`。
- **問題：** 任何既存 `/opt/jcv-imap/current.deploy-new`（一般檔、symlink、先前失敗產物）都被無條件 unlink。這是實際刪除 foreign artifact，不是只讀漂移。current 在持鎖初期讀過 OLD，但最後 switch 沒有再次核對原 symlink 字串／target；失敗回退只有 resolve==NEW，不能識別同 target 的 foreign replacement。NEW 的 `.exists()` 也不拒絕 dangling symlink，rename 會覆蓋它。
- **最小修正：** 不修改受保護的正式 admin；本輪 operator 使用已複審的局部 atomlink helper：本輪專屬、排他建立 temporary symlink，只清理由自己建立且身份相符的暫存；遇到任何既存物件停止。所有 no-clobber 路徑用 `lstat`／lexists 語意。持原鎖在提交／回退前比較保存的 exact pointer 身份與預期 bytes／target；不符就記 foreign drift 並停止，不覆蓋。測試須證明原 `current.deploy-new` 逐 byte 不變。

### B4｜HIGH：root 執行與寫入路徑未先驗可信 metadata；verifier 先 exec 未驗 admin

- **位置：** `deploy-native.py::metadata()`、backup/original/ns 初始化；`verify-native.py` 開頭 `exec((B/'bin/imap-admin').read_bytes(), ns)`；uploader 的 remote receive code。
- **問題：** deploy 有 protected **內容** hash，但 metadata 僅採現場 before/after 相等，沒有先斷言 root owner、不可被 group/other 寫入、可信祖先／檔案類型；incoming、releases、accepted、backups、approval file、deployment lock 等關鍵寫入位置亦未完整納入。兩次相等能接受一開始就不安全的 foreign metadata。verifier 更在核任何 admin hash／owner 之前執行其 root Python bytes。uploader 只驗 incoming 這一層，不構成整條可信路徑證明。
- **最小修正：** 所有寫入／exec 前，先對 root code、lock、approval、目的目錄與祖先做明確 `lstat`、預期 uid/gid/mode、symlink policy／ACL 檢查；FD 開啟時用 no-follow 並核 `fstat`，不合即 STOP、不 chmod 修復 foreign tree。verifier 必須先核 exact admin SHA `0e6de078…` 與可信 metadata，再 exec 同一份已驗 bytes。metadata 基線若未提供，主責補唯讀證據，不得猜正確值。

### B5｜HIGH：readback 可給 PASS，但未驗宣稱的完整 static invariants／布林契約

- **位置：** `deploy-native.py::snap()`／success assertions／exception receipt；`verify-native.py` 的鎖區間、`full=(back/'full-result.json').exists()` 與最後 PASS。
- **問題：**
  - deploy 記錄了 `attemptFiles`、program/site previous、service InvocationID 等，但沒有相等判斷；site status bytes 根本未列入 snap。protected baseline 沒涵蓋所列 Timeout drop-in 與 rollback unit。before/after metadata 相等也不是事前批准基線。
  - verifier 的 `ExitStack` 在真正讀 release/latest/counter/status 之前就退出；沒有 deployment lock，也不重驗 protected hashes/metadata、timers、P2/P3 或 service invocation。它不能獨立確認這次完整 static invariants。
  - verifier 不驗 receipt status／authorization／source／`runFull is False`／`rebuildCalled is False`／API/send counts。只看某個 `full-result.json` 不存在，不能證明 full=0；deploy 寫進 receipt 的 0 本身也只是宣告。
  - `isinstance(count['calls'], int)` 接受 Python bool；verifier 僅 `calls<=40`，亦接受負數／布林。這不會在本版直接開啟 full，但不符合有效 counter schema 的驗收宣稱。
  - exception 先寫固定 `DEPLOY_FAILED_SAFE_PROGRAM_RESTORED`，後面才填 `programRestored` 布林，未斷言兩項 restored 真成立；取鎖／CAS／snap 本身失敗則可能沒有該失敗收據。
- **最小修正：** success 與 verifier 使用同一封閉 invariant 集合並在原鎖內比對：完整 pointer、attempt 及失敗證據清單/hash、site status、latest/counter 原 bytes、service invocation/start/exit、protected unit/drop-in/metadata、timer/P2/P3 基線。驗 receipt schema／status／source／所有 static-only 欄位的嚴格型別和值；counter 用 `type(calls) is int`、0..40、limit=40 及有效日期。full=0 由命令路徑審查＋service/attempt/counter 前後證據共同支持，不靠檔案不存在。rollback 狀態必依實際 readback 分成 restored／blocked／incomplete，保留原始錯誤種類及可安全取得的證據，不把未完成當成功。

## 已看到的正確設計／條件性接受部分

以下不是目前整組 YES，也不是 native 結果：

- NEW tar、MAN、SRC、OLD 與交付 manifest／brief 身份一致；不是只把舊 R030 operator 改 SHA。正式 identity/hostname、新窗、OLD current／manifest、rollback accepted tar、effective Timeout=30min 都有 gate。保守截止早於本人 02:00 收窗，不是舊日期誤用。
- 內容驗證鏈有外部固定 tar SHA、固定 manifest SHA、sourceCommit、1366/1364 entries、四個 changed＋兩個 added 且禁止 removed、base symlink 比較。這些是執行時 gate；我未取得 tar、OLD manifest／實際樹，不能冒稱已自行驗完整 base diff。
- exact `receive()` 用 uncompressed tar、128 MiB stream、10000 members、256 MiB expanded 上限；拒絕 absolute／`..`／重名、hardlink/device 等；symlink 只許兩個固定 node_modules bin pair。沒有呼叫 extractall，也沒有使用 tar uid/gid/mode。目錄 members 在 scope 前 `continue`，但不實際建立它們；不能誤報「tar 內所有 directory member 亦驗 scope」。路徑 normalization／alias 與父子衝突仍應做離線負件。
- `verify_manifest()` 核 schema、每檔 size/hash/type 與 regular-file closure。`supports_selector()` 只做 b／o1Extension 支援判斷，不是 selector schema 驗證本身；後續 `approval()` 才走既有 gate。
- `approval()` 的 gate/calendar import 實際從 `cwd=BASE/current`（OLD）載入；資料 root 傳 candidate。對這個 exact diff，gate/calendar/schema 檔案預期未改，故不是本輪獨立 blocker；須由完整 base bytes 比對成立支持，不能宣稱「已在 candidate cwd native 驗其全部 gate」。其依賴 source 未在本包，無法再審 checkApproval/calendar 實作。
- relative import 掃描有 containment＋檔案存在檢查，但僅 regex 掃 `.mjs`、排除 node_modules，且 **沒有 `assert imports==146`**。記錄數量不等於已證完整 JS import closure（computed imports、require、.js／package resolution 不在其涵蓋）。主責補 exact tar 的離線解析／closure 收據；若合約要求固定 146，再加入該 assert，並精確命名驗證範圍。
- `finmind-policy.mjs` 是純 `DAILY_LIMIT=40` export；budget 重新 export 同值，檔內沒有頂層呼叫 `createBudgetFetch/checkQuota`。它會遞迴 import core/cache/raw/lock 模組；本包未提供那些 source，不能只因此檔無頂層 I/O 就證明整個 transitive graph passive。operator 的實際 policy/budget import 已降權至 jcv-imap 且有 30 秒 timeout，是正確方向；仍應用離線隔離 fixture 證明零 network／零 producer 寫入。
- approval append 有 original bytes CAS；rollback 亦在整份 JSON 等於 original+NEW 時才撤本輪 append，不會遇到已識別的 approval drift 後仍無條件覆蓋。program rollback 有 NEW target 判斷。B2/B3 尚未解決，所以不能升格為完整交易 CAS 保證。
- 本 operator 沒有呼叫 admin `main/rebuild/permission/select`、service start、site rollback 或 monitor 安裝；錯誤路徑不重跑 full，不還原 site/state/timers/P2/P3。`cleanup()` 僅處理 receive 登記的本輪 temp tar/tree，rename 後 candidate、accepted／原 incoming tar 與既有 attempts/raw/state 留存；未發現遞迴刪正式 state 的路徑。仍須對固定 temporary pointer 的 B3 修正。

## 明確未驗、且不得為此越界補驗

- `preflight-native.json`／`safe-before.json` 是主責提供的 2026-10-29(Thu) 23:17 左右收據；本 worker 未重取 metadata/IAM/token/shared check，也未驗 live root ownership、ACL、磁碟、locks、idle 或 native import。
- `full-quota-gate.json` 清楚標 `fresh=false`、cache 為 2026-10-27(Tue)、`apiCalls=0/fullAttempted=false`。fresh account quota/full estimate 未證：**full PENDING、full=0**。不要為補證打 FinMind API、不重設 counter、不測正式 writer。
- sender.sock 不存在依提供 native 收據成立；monitor 安裝與 Telegram **STOP**，不補 P3 broker、不改 P3。
- 缺：tar/OLD manifest 實物及完整 base/import closure 收據、transitive passive import source/隔離證據、`access` transport 實作及權限邊界、root metadata/drop-in 完整批准值。清單外均未讀，不猜。不是要求在本 worker 加權或取得 credential。

## exact 審查輸入指紋

SHA256 為 `task_read` 回傳的檔案指紋；沒有執行本地 hash 命令或虛構 composite hash。共同前綴：`.tmp/r031-operator-review/`。

| 檔名 | SHA256 |
|---|---|
| deploy-native.py | ba6518f63821620d9ca12e38a3d950e5513597115cdab22b02b37594022b3a78 |
| verify-native.py | 90bb80a9bc229a54ba8cf0c0ed24452d88eed1b0d30f952eb659a08f12359c95 |
| upload-and-deploy.py | bcd01f06b630dde3e42c9590d7804ead25b3363481b4cb5be39f8a0e8e1c3a7c |
| imap-admin-before.py | 0e6de078e2b4a06ebdc16d4e970f7eba922b6af947d240517591f343ec89c577 |
| candidate-manifest.json | dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78 |
| finmind-policy.mjs | f7fb0945c9b904a408b4449ae11c6fc6444f27537141761996861dcf0ddf6f46 |
| finmind-budget.mjs | 88b911350da5cfbd4edbf354034f86650be0639c924916e65f1f456ed63d278a |
| safe-before.json | aa467fb8a6f8f781820351b8d86b0d52d803151a43517c16b630e5f8196d8d57 |
| preflight-native.json | a0633e4ef1996684f04e869045be8c6bd62ff0c4616c72fe2b3b74a72c2c3532 |
| full-quota-gate.json | 0d5cfcdc0dc6db9f13f080120d325e7025c5bf2c52fe8c87f32b616ab300f7a0 |
| brief-approved.md | 2f3f0ee9721d8b08db0469915e8b64427e874843ac62994f7ee24e863cb8fb31 |

## 建議主責驗收（本 worker 未執行）

先在開發／隔離 fixture、非正式 writer 跑：

```sh
sha256sum .tmp/r031-operator-review/{deploy-native.py,verify-native.py,upload-and-deploy.py,imap-admin-before.py,candidate-manifest.json,finmind-policy.mjs,finmind-budget.mjs,safe-before.json,preflight-native.json,full-quota-gate.json,brief-approved.md}
python3 -I -c 'import ast,pathlib; p=pathlib.Path(".tmp/r031-operator-review"); [ast.parse((p/n).read_bytes(), filename=n) for n in ("deploy-native.py","verify-native.py","upload-and-deploy.py","imap-admin-before.py")]; print("SYNTAX_ONLY_PASS")'
node --check .tmp/r031-operator-review/finmind-policy.mjs
node --check .tmp/r031-operator-review/finmind-budget.mjs
```

上述 syntax/hash 不等於行為驗收。主責新增隔離 operator 測試後，跑其 unittest/pytest 正負件；目前包內沒有可確認的測試入口，故不杜撰命令檔名。至少覆蓋：空／缺／錯 hash／穿越 seal；已驗 bytes 後檔案更換；foreign temporary file／dangling symlink 不變；busy／替換 lock inode；提交與回退 CAS drift；各階段失敗及 rollback 取鎖失敗；原 state/site/attempts 不變；bool/負 counter；receipt 假旗標；admin hash/owner/type 不符先拒絕且零 exec；過窗／approval timeout；policy transitive import 零網路零寫入。

修正 source 後重審與主責 seal 全數通過，才可在有效授權窗口沿原受控入口做 static native install/readback；本報告不提供立即 root 執行建議。不要直接執行這版 deploy/verify/uploader 充當測試。最終若只有 static 通過，只能報 static program installed/full pending，不能報 full、通知或整合部署完成。
