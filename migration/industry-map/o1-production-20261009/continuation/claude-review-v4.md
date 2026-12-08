**結論：PASS。這兩點沒有帶來新的 P0/P1。**

- **凍結 hash：** v4 的 10 個檔 SHA 全對，也沒有多出未列的檔。manifest SHA `424a896f…` 和 installer 寫死的值一致；`nativeInputUnitSha256` 和 v3 現有檔案逐字相符；runtime bundle `efe325` 沒動。
- **selector 讀回：** 舊版只放行 `b`，其他 ID 一律擋。`bundle-manifest.json` 缺檔或格式壞掉也會拒絕，也就是出錯就擋、不放行。`test-deploy-scope.py` 14/14 PASS。
- **rollback 45s：** 這個 service 是 oneshot，超時會讓 `systemctl` 回錯，imap-admin 就回 DENIED，不會一直卡著部署鎖。

**P2，不擋：** deploy-bundle 讀回的是原本的 `old_id`。如果這次沒有重寫 `input-manifest.json`，上次留下的舊檔也會通過，所以分不出是不是這次新跑的結果。v3 本來就完全沒有讀回，不算退步。
