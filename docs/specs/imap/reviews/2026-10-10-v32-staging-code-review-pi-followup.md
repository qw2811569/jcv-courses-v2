# IMAP v3.2 staging 補修複核（Pi）

## 結論

**NOT PASS：S-01、S-03、D-01 結清；S-02 原反例已補，但錯誤路徑仍有 1 項具體 FAIL（S-02-F01）。**

範圍僅限前報四項補修，不重開 renderer／runner 或其他 staging 功能。本次只有 task_read／task_write，未執行測試、shell、網路、VM metadata 或部署。這是 **Pi 同模型 static 複核，不是獨立跨模型簽字**。native pending 不列為 bug。

## 逐項複核

### S-01｜結清：固定 server byte preimage

`scripts/imap/staging-v32-tools.py::apply()` 在建立 backup／寫 target 前，以 `SERVER_PREIMAGE_SHA` 驗 SERVER 原始 bytes；常數與本包 `scripts/imap/staging-nginx-server.conf` 的讀取 SHA 完全相同。該 preimage 只有一個 `server`、`listen 8443 ssl;` 及一個 root-location 錨點。另要求錨點 count 為 1，replace 限定一次。

因此前報的第二 server／第二錨點反例不能通過 preimage gate；不是僅把全域 replace 改成 count=1。local test `test_second_server_or_anchor_rejected_before_any_file_changes` 覆蓋兩個反例，並檢查 target 不變及 backup 尚未建立。

### S-02｜原反例修復；尚留 S-02-F01

已確認以下補修：

- backup 名稱為 `v32-tools-<tar SHA>-<uuid4 hex>`，每次 transaction 獨立；同 tar apply→rollback→apply 不再碰撞，舊收據保留。
- 第一次 target 寫入前持久化 `PREPARED`、完整 `beforeFiles` 及 `plannedFiles` SHA；restore 不再依賴成功後才有的 `afterFiles`。
- `restore()` 先驗完整 scope、全部 current before／planned-after 狀態及 backup bytes，全部通過才開始還原。第三種 drift 在任何 target 還原前拒絕。
- restore 先記 `ROLLING_BACK`，每項還原後持久化 `restoredFiles`，nginx test／reload 後記 `ROLLED_BACK_V32_TOOLS`。重入依實際 bytes 而非僅依進度標記，因此寫檔成功但進度未記、PREPARED 中斷及部分還原皆能接受已知混合狀態。
- 在**錯誤收據可寫**的前提下，apply／restore 兩錯存入 `applyError`／`restoreError`；restore 失敗會輸出包含 backup 的 `tools-rollback` 指令。

#### S-02-F01｜中｜錯誤收據寫失敗會跳過復原與恢復指令

位置：`scripts/imap/staging-v32-tools.py::apply()` 的兩個 exception handler。

```python
except Exception as error:
    receipt['applyError']=str(error);save_receipt(backup,receipt)
    try:restore(backup,receipt)
    except Exception as recovery:
        receipt['restoreError']=str(recovery);save_receipt(backup,receipt)
        raise RuntimeError('TOOLS_RECOVERY_REQUIRED: run tools-rollback '+str(backup)) from error
```

第一個 `save_receipt()` 不在 recovery try 內；若 PREPARED 已存、target 已改、nginx test 失敗，而記錄 `applyError` 時又發生 receipt 寫入錯誤，控制流直接退出，**不呼叫 restore，也不產生 `TOOLS_RECOVERY_REQUIRED`／backup 恢復指令**。同樣，第二個 `save_receipt()` 若失敗，會跳過緊接的恢復指令 exception，且 `restoreError` 未持久化。

這是實碼錯誤路徑，不是 native pending，也不宣稱備份已毀損或 rollback 一定不可用。Python exception context 可能仍顯示先前錯誤；問題是保證的復原處理／收據／工具恢復指令被新的寫入錯誤截斷。

可在既有 `Tools.setUp()` 的 temp fixture 上建立以下**尚未由本 worker 執行**的反例：

1. 保留原 `atomic`，讓所有正常 target 寫入及 PREPARED receipt 寫入成功。
2. mock `run('nginx','-t')` 為設定故障旗標後拋 `NGINX_ORIGINAL_FAULT`。
3. 故障旗標成立後，mock `atomic` 僅在 `path.name == 'receipt.json'` 時拋 `RECEIPT_WRITE_FAULT`。
4. 呼叫 apply：由控制流可推出 receipt 仍為 PREPARED、target 仍是 planned bytes；拋出的最外層錯誤為 `RECEIPT_WRITE_FAULT`，未進入 restore，沒有恢復指令。
5. 解除 fault 後可用該 backup 呼叫 rollback；這應另行驗證，不把它推論為永久不可恢復。

現有 write-fault test 只在 `staging-fixture-admin.py` target 寫入時注入一次錯誤，receipt 始終可寫，故 11 項 PASS 不反駁此反例。

建議補修：將錯誤收據持久化失敗納入獨立處理，無論是否能存 receipt，都應明確提供 backup／`tools-rollback` 路徑及原始 apply、restore、receipt-write 錯誤；不得讓持久化失敗靜默跳過 recovery 分支。若無法安全自動還原，應明確回報需要工具復原，而不是承諾已還原。持久化本身不可能在磁碟不可寫時被保證成功，應有 stderr／exception 的 fallback 診斷。

驗收須新增兩種 receipt fault：記錄 applyError 時失敗；restore 中途失敗後記錄 restoreError 又失敗。檢查恢復指令、錯誤資訊，以及解除 fault 後可重入且不覆蓋第三種 drift。

### S-03｜結清：既存 artifact 全量比對

`scripts/imap/staging-fixture-admin.py::install()` 的既存 target 分支，現已把 tar 的**全部 members**（含 manifest 原始 bytes）交給 `verify_existing_fixture()`：

- 驗 target 是非 symlink 目錄，逐項拒絕 symlink／非 file、directory 類型。
- 比較完整檔案集合與由 artifact paths 推導的完整目錄集合，額外空目錄亦拒絕。
- 每檔比較 bytes，包括 `fixtures-manifest.json`，不再只核對 payload SHA。

因此前報的 metadata／generator 變更與縮減集合均拒絕；extra file／directory／symlink 也拒絕。完全相同落地 artifact 才冪等成功。此处的 artifact 相同指 manifest／落地 inventory／file bytes 相同，並非要求 tar header 或封裝 bytes 相同。

四項 `ExistingFixtures` tests 覆蓋 helper 的上述反例；並非 install 的完整 metadata／tar／候選驗證 integration test。本次另由實碼確認 install 確實呼叫此 helper，不把 helper 測試冒稱完整安裝驗收。

### D-01｜結清：history 與 v3.2 操作已區分

`scripts/imap/STAGING.md` 已明示 `EARLY_ALREADY_PUBLISHED` 屬 v3.1 歷史行為，v3.2 early 使用隔離 root 重算、匯入新候選並保留原 bytes。tools 操作新增 transaction backup 路徑、同 tar 重裝、PREPARED／部分還原恢復及 known-before／planned-after drift 界線，程式／payload／tools rollback 亦有區分。

文件所述失敗恢復能力仍受 S-02-F01 限制；不另重複計為 D-01 缺陷。

## 本機測試證據與界線

讀取 `docs/specs/imap/reviews/evidence/2026-10-10-v32/staging-tools-local-tests.json`：記載命令 `python3 scripts/imap/test-staging-v32-tools.py -v`、11 tests、0 fail、`LOCAL_TEMPORARY_FILES_NO_VM_NO_NETWORK`。其四筆 source SHA 與本次讀取逐筆一致。

實碼共有 7 項 Tools tests、4 項 ExistingFixtures tests，涵蓋第二 server／錨點、同 tar 重裝、target write、nginx test／reload、restore midway、PREPARED process interruption、第三方 drift，以及 artifact 原反例。Tools 的 witness／run 被 mock；fixture tests 直接測 helper。JSON 附 `logSha256`，但本包沒有該 log 內容，不能獨立核對 log；也不能把提供的測試結果寫成由 Pi 實跑。收據未列 server template 的 source SHA，本次另外確認 template SHA 與 preimage 常數一致。

## 讀取 provenance

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/staging-v32-tools.py` | `347bd956674f01b18fd71cd000504e6595af5fd0ea0d36f069a7cf62fe0c0a7a` |
| `scripts/imap/staging-fixture-admin.py` | `811c459f2362f8a157f1a1577b353cad7c39d8560e283daf6aafc5a1a829ce93` |
| `scripts/imap/test-staging-v32-tools.py` | `91bba9dbccbeec5d2d2d5743d3547d49663b3dc0b4a9afa8ebf2d355415a2ab9` |
| `scripts/imap/staging-nginx-server.conf` | `e7709e8ecfe56d7b0a65470e9cdd4f08f71aa0f63211eb4dc382d9df48157d70` |
| `scripts/imap/STAGING.md` | `c2a99ad664cd28e1c1305afc22bef97df908a8294e2eb91a6bd70d778ab8e7c7` |
| `docs/specs/imap/reviews/2026-10-10-v32-staging-code-review-pi.md` | `ac8342a07dc14598d769756678f022b580d007a9f325e3faadb61ddb0b3d7e55` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/staging-tools-local-tests.json` | `3f16d1b12189fbde4a3d369bdee48def0cd39ccb9d7abc00dcb8540dacd2aabc` |

## 建議主責驗收

先補上述兩種 receipt-write failure injection，在開發環境重跑：

```sh
python3 scripts/imap/test-staging-v32-tools.py -v
```

修正後重新產生測試 JSON／來源 SHA。native 驗收另由主責在明確授權的 staging 窗口執行，並非本次 FAIL 的依據：

```sh
python3 scripts/imap/staging.py status
python3 scripts/imap/staging.py tools-apply /absolute/path/tools.tar --sha256 <FROZEN_TOOLS_SHA>
python3 scripts/imap/staging.py tools-rollback <本次backup完整路徑>
```

再以同 tar 重裝／回滾驗獨立 transaction；在目標 staging 檢查 `sudo nginx -t` 及 include 僅在獨立 8443 server，不輸出秘密。留存 P2 health／PID／restart／unit SHA、timer、program pointer 前後證據。缺少本輪修正後 native 收據、實際 server bytes 與完整測試 log；不猜補、不將缺證列為程式 bug。本文只新增指定 followup，未改 code／原報／測試證據。
