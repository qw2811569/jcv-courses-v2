**結論：PASS。** 範圍只限 root 隔離和安裝 bytes，沒有新的 P0／P1。auth 仍是 pending，不代表正式環境全部 PASS。

**我核對了：**
- `manifest.json` 列的 10 個檔案，SHA 逐一相符。installer 寫死的 manifest SHA `69df777a…` 也相符。
- `runtime-v2-bundle.tar` 實測是 `efe32531…`，和 `approved-bundles.json` 一致。
- 4 支 py、sh、mjs 的語法檢查都通過。
- forced command 在 `install-key.py` 有兩層：authorized_keys 的 `command=` 加上 sshd 的 `ForceCommand`。所以補上 `restrict,` 之後，key 仍然拿不到 general shell。
- `install-security-v3.py` 的 SHA 是 `dae940c9…`，建議記進收據。

**P2，不擋部署：**
1. installer 沒有自己確認 SOURCE 是 root-owned 0700、不是 symlink，而且同一個檔案讀兩次（line 10 驗 SHA、line 19 才寫入）。中間有空隙可以被換檔，但只要 0700 的前提成立就沒人能換。建議只讀一次 bytes 再寫，並 assert `st_uid==0`。
2. sync 如果 approval 被拒，候選目錄已經 `os.replace` 搬進 `releases/`，`finally` 不會清，每次大約留下 18MB。這和「失敗暫存會清理」的說法不符，而且正式機的 50GiB 是共用盤。
3. `jcv-imap-rollback.service` 沒設 `TimeoutStartSec`，oneshot 預設不逾時。rollback 一旦卡住，imap-admin 手上的 flock 就不放，之後的部署全部被鎖住。
4. 3 支 service 的 `nativeInputUnitSha256` 在本地證據檔找不到出處。值錯的話 installer 會在主機上擋下（fail-closed），但收據應該記下這些值從哪來。
5. 已凍結 bundle 的 purpose 欄位還寫著 "signed"。bytes 不能改，在報告裡更正就好。

**範圍取捨（已授權，只記錄）：** 持 key 的人可以自己寫 review 和 approval 檔，照樣通過 `checkApproval`。
