# N64／F1 rollback recovery 補修窄複審

**結論：STATIC PASS；F1 在本次 source 範圍內已結。** 不授權 runtime、remote、部署或正式操作。

只讀下列五份新版 source；未讀其他 reviewer 意見，未執行 shell／測試／網路，未再派工。brief 所述「10 本機 tests PASS」屬主責陳述，本 worker 未獨立驗證執行結果。

## 具體 finding

- **F1（原 rollback 失敗缺 recovery）：已補。** `staging-current-cache.py::rollback()` 在 mutation 前讀取並驗證入口 `entry` bytes／SHA（只接受 BEFORE／AFTER），取得 `before` witness；先持久化 `ROLLING_BACK`、`rollbackBefore`、`rollbackEntrySha256`，才進入 `atomic(TARGET, raw)`。準備 receipt 寫入失敗不會修改 target。
- mutation、nginx test/reload、後置 witness（含 drift）、成功 receipt 寫入均在同一 `try`；其中任一 `Exception` 會走 `atomic(TARGET, entry)` → `reload_nginx()` → `witness() == before`。恢復的是 rollback 入口，不是無條件覆寫成 original；因此入口為 AFTER 的失敗 rollback 不會被誤當成成功 rollback。
- recovery 失敗時嘗試記錄 `ROLLBACK_RECOVERY_REQUIRED`、`rollbackError`、`recoveryError`，並拋出含 backup folder 與兩個錯誤的 `CACHE_ROLLBACK_RECOVERY_REQUIRED`。folder 內 `original.conf` 保留供人工處理。recovery 成功但失敗 receipt 無法保存時，拋出 `CACHE_ROLLBACK_RESTORED_RECEIPT_ERROR`（含 folder、rollback／receipt 錯誤）；正常保存失敗結果後仍拋出 `CACHE_ROLLBACK_FAILED_RESTORED`。這些分支不回傳成功、不由 CLI 印成功 result。
- `test-staging-current-cache.py` 靜態可數出 10 個 test methods；新增四項分別覆蓋 rollback reload 失敗、neighbor drift、recovery reload 失敗與 final receipt 失敗。前三個可恢復情境中的 reload／drift，以及 final receipt 失敗測例，皆有入口 bytes 還原斷言；recovery 失敗測例有 backup 錯誤與失敗 receipt 欄位斷言。
- cache 改動 scope 維持兩個 current location 的 `no-store`；`staging-nginx-location.conf` 的 source SHA 等於程式 AFTER。`verify-staging.py` 保留 current entry／index／stocks cache 檢查與 HTTP bytes 檢查。resume source 不構成本次 cache 補修的實跑證据或授權。

本輪未發現阻擋 F1 靜態結案的新 finding。

## sourceSHA（task_read 回傳 SHA256）

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/staging-current-cache.py` | `557316aba7b11c5746252734c9d9330791aa968c1c3929a5bfe0a7733e5f0b0f` |
| `scripts/imap/staging-nginx-location.conf` | `125192c9238d662b15f447ea3d763148ce69b16aeb6ca6c1cb9bac5848bf939a` |
| `scripts/imap/verify-staging.py` | `ffb272c0a3a9f54c89f04e0cb42d9663f1d6b3e0ebdd17c44f6ec5db8b924607` |
| `scripts/imap/test-staging-current-cache.py` | `eec037f2c18c398345afe19083f09df54c44ecb47550536378096dcdaa05d3c7` |
| `.tmp/imap-v32-review/resume4-staging-matrix-resume.py` | `550da95addb9a0a19efa6838f3b0760d32f41624f7306e29ac013be07d7d66a7` |

## 未解風險／驗收交接

- 尚缺本 worker 可核對的本機測試執行 receipt；未證明 live nginx reload、實際 metadata、鄰接服務或 HTTP 行為。
- 現有新增 tests 未直接注入 target atomic 失敗、witness 拋例外、recovery witness drift、失敗結果 receipt 再次保存失敗；source 上均有相應 catch／檢查，但不冒充這些分支已實跑。
- recovery 失敗分支若同時無法保存 receipt，該次保存例外會被忽略；拋出的 RuntimeError 仍帶 rollback／recovery 錯誤與 backup 路徑。此時不能只依磁碟舊 receipt 判定成功，需保留 exception 診斷；不阻擋本次 F1 窄範圍結案。
- 不保證 SIGKILL／斷電等非 `Exception` 中斷的自動恢復。

建議主責在開發 repo 核對上述 sourceSHA 後跑：

```sh
python3 scripts/imap/test-staging-current-cache.py -v
```

保留 exit code 與 10 個測例結果。任何 staging apply／rollback／HTTP 驗收須另外取得 runtime 授權；本報告不提供該授權。
