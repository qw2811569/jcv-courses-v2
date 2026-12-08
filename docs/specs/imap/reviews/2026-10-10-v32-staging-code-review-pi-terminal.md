# IMAP v3.2 staging S-02-F01 終輪複核（Pi）

## 結論

**STATIC PASS：S-02-F01 結清；本次指定補修範圍未發現具體 FAIL。**

僅複核前報「error receipt 寫入失敗截斷 recovery／恢復指令」補修。S-01、S-03、D-01 維持前報結清，不重開 renderer／runner 或其他 staging 功能。fixture-admin、server template、STAGING.md 的讀取 SHA 均與前報一致。

本 worker 只有 task_read／task_write，**未親跑測試、shell、VM metadata、網路或部署**。這是 **Pi 同模型 static 複核，非獨立跨模型簽字**；結論不是 native／部署 PASS。native auth currently blocked 為使用者提供的現況，本 worker 未驗證，亦不列為程式 bug。

## S-02-F01 補修核對

位置：`scripts/imap/staging-v32-tools.py::apply()` exception handler 及 `rollback()`。

1. **applyError 收據失敗不再跳過 restore。** `save_receipt()` 有獨立 try/except，寫入錯誤加入 `receipt_errors`；其後仍呼叫 `restore(backup, receipt)`。若 receipt 持續不可寫，restore 自己的 `ROLLING_BACK` 收據仍可能阻止自動還原，但這會進入明確 recovery failure 分支，並非宣稱已還原。
2. **restoreError 收據失敗不再截斷 fallback。** restore 異常後記錄 `restoreError`，其 `save_receipt()` 亦獨立捕獲。無論這次收據能否落地，皆拋 `TOOLS_RECOVERY_REQUIRED: run tools-rollback <同一 backup>`，含 `apply=…`、`restore=…`、`receipt=[…]`，並以原 apply exception 作 cause。磁碟不可寫時不承諾持久化成功，改由 exception 明示三類錯誤與復原路徑。
3. **自動 restore 成功但曾有收據錯誤亦可診斷。** restore 正常返回且 `receipt_errors` 非空時，拋 `TOOLS_APPLY_FAILED_RESTORED`，含 backup、原 apply error 與 receipt errors；不會錯報安裝成功，也不會掩蓋收據曾失敗。無 receipt error 時維持重新拋原 apply exception。
4. **rollback restore 異常有同 backup 重入路徑。** `rollback()` 包住 `restore()`，拋 `TOOLS_RECOVERY_REQUIRED: run tools-rollback <backup>; rollback=<錯誤>`，原錯誤保留為 cause。restore 全 scope／current SHA／backup bytes 預驗邏輯未放寬：current 必須是已知 before 或 planned-after；第三種 drift 仍在任何 target 還原前拒絕。

以上正好解除前報兩個未受保護的 error-receipt write 截斷點。診斷指令是既有 `tools-rollback` 入口及 transaction backup，不是建議手動覆寫 target。

## 兩個原反例與提供的測試證據

已讀取 `scripts/imap/test-staging-v32-tools.py`、terminal 測試 JSON 與完整 log。新增測試是在 `atomic()` 的 **receipt.json 實際寫入入口**注入錯誤，不只是 mock 外層 exception 文案。

| 測試 | 靜態核對的故障路徑與斷言 |
| --- | --- |
| `test_apply_error_receipt_failure_always_reports_recovery_and_can_reenter` | PREPARED 與 target 寫入先成功，首次 nginx test 拋 `NGINX_ORIGINAL_FAULT`，之後 receipt 寫入皆拋 `RECEIPT_WRITE_FAULT`。restore 的 ROLLING_BACK 收據亦失敗，最外層仍含 recovery 標記、原 apply／receipt fault 與 backup；解除 atomic fault 後用該 backup rollback，檢查全部 original bytes／缺檔狀態恢復。 |
| `test_restore_error_receipt_failure_preserves_both_faults_and_reenters` | nginx fault 後 restore 已開始，還原 admin 時拋 `RESTORE_MIDWAY_FAULT`，隨後記 restoreError 的 receipt 寫入拋 `RECEIPT_WRITE_FAULT`。斷言 recovery exception 同時含三種錯誤與 backup；解除 fault 後由部分還原狀態 rollback，檢查原件恢復。 |
| `test_third_party_drift_rejected_before_any_restore`（既有） | 成功 apply 後寫第三方 bytes，rollback 拋含 `CURRENT_TOOLS_DRIFT` 的錯誤，並逐檔檢查未發生還原覆寫。 |

提供的 JSON 記載 `python3 scripts/imap/test-staging-v32-tools.py -v`、**13 tests／0 fail**、`LOCAL_TEMPORARY_FILES_NO_VM_NO_NETWORK`；log 列出相同 13 項 `ok`、`Ran 13 tests` 與 `OK`。JSON 的五筆 source SHA 均與本包讀取 SHA 相符；`logSha256` 與工具回傳的 log SHA 相符。

因此可確認「提供的證據與本包程式／測試一致」，**不能寫成 Pi 親跑**。Tools tests 使用 temp paths，witness／run 被 mock；ExistingFixtures 四項測 helper，並非 VM 或完整 install integration 驗收。

## 證據 provenance

SHA256 取自 task_read 回傳，未由本 worker 執行 hash 命令。

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/staging-v32-tools.py` | `3c9355ce89154b82fc325d378cb639d4d010a0802b02887add35d061ec139e8d` |
| `scripts/imap/test-staging-v32-tools.py` | `0dfcab8ba9a939549f5dd1cb37aac325cef9fe116ecc63b2bdb73234e0947956` |
| `scripts/imap/staging-fixture-admin.py` | `811c459f2362f8a157f1a1577b353cad7c39d8560e283daf6aafc5a1a829ce93` |
| `scripts/imap/staging-nginx-server.conf` | `e7709e8ecfe56d7b0a65470e9cdd4f08f71aa0f63211eb4dc382d9df48157d70` |
| `scripts/imap/STAGING.md` | `c2a99ad664cd28e1c1305afc22bef97df908a8294e2eb91a6bd70d778ab8e7c7` |
| `docs/specs/imap/reviews/2026-10-10-v32-staging-code-review-pi-followup.md` | `39c2c80e69f3a4d7f74d95c228e12e85b4e9b02db0c506f9b8471e008622b93f` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/staging-tools-local-tests-terminal.json` | `37b9d4f90bac343c22d00cf4cca0324a183c8ff9f877f3a21d6237acb0bab5d5` |
| `.tmp/imap-v32-staging-tools-terminal-tests.log` | `22b936666f88faae49f57239ac8e22363a8cb37e4ddc7b78848c200a0633e806` |

## 界線、缺證與主責驗收

- 持續 receipt I/O failure 時可能停留在 planned／部分還原狀態；明示 recovery 並在解除故障後重入才是本次保證，不是磁碟故障下必定自動還原。
- 「首次錯誤收據短暫失敗、隨後 restore 成功」及「直接 rollback 時 receipt-write 失敗」兩分支本次以控制流靜態核對；提供的 13 tests 沒有各自專用注入測試。可增補分支測試，不構成本次具體 FAIL。
- 缺本輪修正後 native auth／metadata／tools apply-rollback 收據、實際 nginx server bytes 與 P2／timer／program 前後證據；不以歷史 staging PASS 代替，也不把缺證當作 bug。

主責先在核對過 repo／host 的開發環境重跑（本 worker 未執行）：

```sh
python3 scripts/imap/test-staging-v32-tools.py -v
```

native auth 解除阻塞且 staging 窗口獲明確授權後，主責另行核對 live metadata／account／project、凍結工具 tar SHA，再執行：

```sh
python3 scripts/imap/staging.py status
python3 scripts/imap/staging.py tools-apply /absolute/path/tools.tar --sha256 <FROZEN_TOOLS_SHA>
python3 scripts/imap/staging.py tools-rollback <本次backup完整路徑>
```

再以同 tar 重裝／回滾驗獨立 transaction；在目標 staging 執行 `sudo nginx -t`，留存獨立 8443 include、P2 health／PID／restart／unit SHA、timer disabled/inactive、program pointer 前後證據。不得在正式主機做此驗收，不輸出帳密。

本次僅寫本 terminal review，未改 code、測試、前報或證據檔。
