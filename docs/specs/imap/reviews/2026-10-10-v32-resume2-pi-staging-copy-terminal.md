# IMAP v3.2／N60：Pi 窄 delta 終端複審

## 結論

**STATIC PASS（限 N60 複製修正）；可結清 setgid 複製故障的 source review。** 未發現本次 delta 的具體可重現阻擋 bug。既有 `RestrictSUIDSGID=yes` 不需、也不應解除。

這不是完整 early service／HTTPS 或全部 staging 完成的簽字。本輪只用 task_read 閱讀批准的 source 與證據、只寫本報告；未執行命令、測試、部署、瀏覽器或 live metadata 驗證，未讀其他模型此次意見，未修改 source。

## Source 錨點（SHA256，task_read 回傳）

| 檔案 | SHA256 |
| --- | --- |
| `scripts/imap/staging-replay.mjs` | `1a8c1f904ccac5db81d577fccba354d09e2999cb23e35a90530dd6e48e438e73` |
| `scripts/imap/staging-v32-tools.py` | `3c9355ce89154b82fc325d378cb639d4d010a0802b02887add35d061ec139e8d` |
| `scripts/imap/jcv-imap-staging.service` | `8df55fb590934b93ccce6019f840224e1c6240c0fa220569147f9a27ef949aba` |
| `scripts/imap/staging-site-permissions.py` | `c5cad3f840129da5865571b3d9366e1ceebd390c2c656ffc673180f5f42dbb17` |
| 證據 `staging-replay-before.mjs` | `de0b1cfaadb90f0527b61746ae28750ffcb8bc6c134abc5e22d763ad590022f8` |

以下證據檔均位於 `docs/specs/imap/reviews/evidence/2026-10-10-v32/resume2-staging-copy/`。

## 複核結果

1. **故障定位吻合原生資料。** `native-journal.log` 顯示實際 early service 的 Node v24.13.1 在 recursive cp 的 `copyDir → chmod` 對 seed 的 `data` 目錄發生 EPERM，service `ExecMainStatus=1`。`native-paths.log` 顯示 seed/release 與 data 為 uid995/gid33/mode2750；`native-sandbox.log` 顯示同一服務帳號與 `RestrictSUIDSGID=yes`。不是 renderer、行情或網路錯誤。
2. **delta 限於 import 與 helper／兩處呼叫替換。** 相對 before，移除 `cp`，新增 `lstat/copyFile/chmod/constants` 與 `copyReplayTree`；seed 的 release/calculations/manifest，以及完成 early 的 calculations/manifest 都使用新 helper。其餘流程目視比對未變。
3. **複製契約正確。** `lstat` 不跟隨所檢查的來源 symlink；新目錄使用非 recursive `mkdir(mode:0700)`，既有目錄拒絕；普通檔須無 `07000` special bits，以 `COPYFILE_EXCL` 防覆蓋，再 `chmod0600`。目錄允許來源 setgid，但不把來源目錄 mode 套回目的地；非目錄／非安全普通檔拒絕。靜態存在的 symlink、FIFO 等 special file 因分支不符而拒絕。
4. **原防線保留。** seed 複製前 `verifyRelease(root, seed.id)`、完成 early 的孤立 release 驗證、root 匯入後再驗證皆保留；仍先在 site lock 內匯入／驗證，再切 current。release 檔案原 `wx` 與 EEXIST 時逐 bytes 比對／`EARLY_IMPORT_COLLISION` 未改；metadata copy 不容覆蓋既有目的地。hostname/program gate、完整 CAS 要求、拒絕 global fetch、dummy token 與 `finmindCalls===0` gate 亦未改。
5. **權限界線不混淆。** helper 的 0700/0600 是私有 replay／metadata copy 權限；`staging-site-permissions.py` 的 site group-read 處理仍為既有獨立階段，且略過 symlink、未新增 root chmod。tiny helper 測試不能證明完整服務後 nginx 已可讀新 release。
6. **updater 靜態交易防線保留。** 工具 SHA、tar 精確成員／普通檔檢查、server preimage／單一 anchor、四個目標檔 backup、known before/after 混合狀態回復、第三方 drift 拒絕與 nginx test/reload 均可見。witness 比對 P2、disabled/inactive timer 與 program pointer；receipt/recovery 分支保留。未把這些靜態檢查或舊 apply 成功視為新版已安裝。

## 原生 guard 與證據界線

- `native-copy-guard.mjs` 的 helper 與本次 source 逐字一致；remote driver 的 GUARD 亦一致。guard SHA256 `e77b5168a3f2ed38c4eed936233186181e36c945b672d7f0c8e77646cb6d5014` 與 receipt 對得上。
- `native-copy-guard.json` 錨定上述 source SHA；其 nativeLog SHA `5dd4812a286230c68db5ecc9579cc626f469d70a3d9bbbd5ea0b29d7ca22183c` 與實讀 `native-copy-guard.log` 的工具回傳一致。
- 實際 log 有 transient unit `jcv-imap-v32-copy-guard-4104f20357.service`、success／exit0；六項 assert 涵蓋 old cp 必須 EPERM/chmod、新目錄／檔案 mode、seed bytes/mode 保持、symlink 拒絕、special-bit regular file 拒絕、既有檔案拒絕。這不是只有 driver 源碼或自述 receipt。
- driver 使用同 User/Group、RestrictSUIDSGID、NoNewPrivileges、ProtectSystem、對應 writable root，但並非完整 production-like service unit 的所有設定，也沒有執行 runLive、release 匯入或 nginx。special file、既有目錄拒絕可由 source 判定，但不在這六項 native assert 的覆蓋內。
- N60 doc 所述最早 preflight SyntaxError／沒有 unit 的嘗試**不採認**；該失敗原件不在本批准包，未獨立閱讀。採認的是上述成功 unit 的實際 log。
- `tools-tests.log` 記錄 13 tests／OK；本輪僅閱讀結果，測試程式與執行命令未提供，不能獨立重跑或核定當時 source binding。
- `imap-v32-resume2-stage-progress.json` 記錄先前 tools apply/rollback/reapply、candidate deploy／HTTP／program rollback／redeploy 的 exit0，以及最後 replay-early exit1；它不是修正後 early 成功收據，其他 step 的完整 log 本包未提供。
- 兩輪 local 58797 checks／0 FAIL、results bytes 相同，以及 P2 health200／舊 early bytes 保持，屬 brief／N60 doc 的既有驗收陳述；本包沒有完整 local／health／bytes receipt，本輪不新增或擴大該驗收範圍。

## 未解風險與主責驗收

**仍缺：修正 SHA 的新版 tools apply→rollback→reapply 原生收據、完整 early service 成功 journal／結果、HTTPS bytes 矩陣、舊 release 不變與 P2/timer 前後 witness。** source SHA 改變須重新綁定 review；copy helper 不是防止同 UID 惡意並行置換來源路徑的 race-proof copier，本次不把它宣稱為該安全邊界。

建議主責先核對 live VM/project 與批准操作範圍，再執行：

```sh
# 開發工作樹：語法與 source binding
node --check scripts/imap/staging-replay.mjs
sha256sum scripts/imap/staging-replay.mjs scripts/imap/staging-v32-tools.py \
  scripts/imap/jcv-imap-staging.service scripts/imap/staging-site-permissions.py
```

在已授權 staging，使用實際批准的 updater 路徑與新版 artifact（變數不得沿用舊 tar／舊 backup）：

```sh
sudo python3 -I "$APPROVED_TOOLS_UPDATER" apply "$TOOLS_TAR" "$TOOLS_SHA256"
sudo python3 -I "$APPROVED_TOOLS_UPDATER" rollback "$FIRST_APPLY_BACKUP"
sudo python3 -I "$APPROVED_TOOLS_UPDATER" apply "$TOOLS_TAR" "$TOOLS_SHA256"
sudo python3 -I /opt/jcv-imap-staging/bin/staging-admin.py replay early
sudo systemctl show jcv-imap-staging.service -p Result -p ExecMainStatus -p ActiveState
sudo journalctl -u jcv-imap-staging.service --since "$RUN_START" --no-pager
systemctl is-enabled jcv-imap-staging.timer
systemctl is-active jcv-imap-staging.timer
```

oneshot 成功後可為 inactive，不應要求 active。保留每次 receipt，核對 rollback 還原 bytes、reapply 安裝 SHA 與 current program 不變；early 必須 `LOCAL_PUBLISHED`／`critical-early`／FinMind 0／無 network fallback。接續既有 HTTPS 驗收 driver，核對 full／新 early／舊 immutable release 實際 bytes 與 P2 前後基線。tools tests 與 HTTPS driver 的批准執行命令本包未提供，請主責使用既有 harness，不臆造路徑。
