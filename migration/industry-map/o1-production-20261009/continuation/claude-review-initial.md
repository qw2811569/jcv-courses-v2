## 判定：CONDITIONAL（有條件通過）

沒有 P0。專用鑰匙拿不到 shell，root helper 的 tar 檢查也擋得住我試的攻擊；acceptance（驗收）目前也正確停在「登入驗證尚未完成」。

但有 3 個 P1 必須在「拆掉 gcloud bootstrap 通用 SSH key」之前處理或由本人決定。原因是拆掉之後，要改 root helper 或 systemd unit 就得請本人再重新登入，這正好違背 R010「不想一直重登」的本意。

---

## P0：無

## P1（拆 bootstrap key 前處理）

**1. 正式主機上實際跑的 adapter 跟 repo 版本不一致，repo 裡的版本有已知 bug**
- `migration/industry-map/o1-production-20261009/run-production.sh:19`：watchdog 呼叫 `watchdog.mjs` 時沒帶 root 參數，會掉回 `defaultDataRoot()`，也就是 `$HOME/.local/share/jcv-imap`（`pipeline/raw-store.mjs:10`）。jcv-imap 的 home 是 `/var/lib/jcv-imap`，所以它會盯著錯的目錄，永遠看不到真正的 status。
- 同檔 `:25` 用 `chmod 2750` 設 setgid（讓目錄底下新檔自動繼承群組的權限位元），但 `jcv-imap.service:20` 開了 `RestrictSUIDSGID=true`，這個 chmod 會被擋。
- 上面兩點 brief 說現場已經修了，但 repo 裡沒有現場版本可以複審。`install-key.py:7-9` 也只把 ExecStart 換成 runner，watchdog 和 rollback unit 的現場寫法都沒有原始檔。
- 我能驗證的只有：`scripts/imap/production-maintenance.mjs:9-12` 寫死 `/var/lib/jcv-imap`，這部分正確；但「watchdog unit 真的接到這支 adapter」沒辦法驗證。
- 修法：拆 key 前把現場的 `/opt/jcv-imap/bin/*`、三個 `jcv-imap*.service`、`systemctl cat` 的結果和 sha256 收回 repo。另外建議在 `status` 輸出加上 helper 與 unit 的 sha256，這樣之後只用專用鑰匙就能檢查有沒有漂移。

**2. sync-judgment 只能同步「內容不變」的情況，每週同步判斷包的目的還做不到**
- `scripts/imap/imap-admin:89`：計算 `changed` 時直接讀 `old/<path>`，所以 tar 裡只要有舊 release 沒有的檔案（例如新的 proposal、review、judgment）就會丟 `FileNotFoundError`，結果 DENIED。而且因為 `:84` 的 candidate 已經建立，同一個 sha 重送也會一直失敗。
- `imap-admin:82` 和 `:115` 把 `2026-10-09-b` 寫死，`pipeline/run-live.mjs:49,56` 也寫死。新的判斷包只能繞 deploy-bundle 送，而且每包都得夾帶舊的 `2026-10-09-b` 檔案，否則 approval 會失敗。
- receipt 裡只測過 `contentChanged:false`（`sync-no-gcloud.json`、`restore-after-key-rollback.json`）。
- 修法：拆 key 前二擇一。(a) 修 helper：允許新增檔案、把新檔補進 manifest、bundle id 改由 approval 檔決定，並補測「內容有變」和「有新檔」兩種情況。(b) 明確寫下「下一次換判斷包需要本人再登入一次」，讓本人知道並接受。我傾向 (a)。

**3. 部署鑰匙的信任邊界比 R010 字面上寬**
- `imap-admin:102-115` 只檢查 tar 跟它自帶的 manifest 前後一致，沒有比對任何「已核准的程式閉包 hash」；sha 是送出端自己算的。R009 寫的是「只部署核准的程式閉包」。
- 部署進去的程式以 jcv-imap 身分執行，而且 `jcv-imap.service:9` 設了 `Group=www-data`，有對外網路，`/etc/jcv-imap.env` 裡放的是 P1 正式環境的 FinMind token，也能連到 metadata server（GCP VM 內建、可能發 service account token 的端點）。
- 串起來的意思是：開發 VM 上任何一個 agent 只要能讀 `~/.ssh/jcv-imap-deploy`，就可能讀到其他服務屬於 www-data 群組可讀的檔案（例如 htpasswd，要看實際權限），或把 FinMind token 送出去。如果正式 VM 有掛 service account，還能拿到 GCP token。
- 正式 VM 有沒有 service account、htpasswd 的權限，我都不能查（禁 gcloud／管理 SSH），所以這點是「未驗證的風險」，不是「已證實的漏洞」。
- 修法，由輕到重：
  - (a) 服務改成 `Group=jcv-imap`，靠 site 目錄的 setgid 讓 nginx 讀得到，服務本身不必加入 www-data 群組。rollback unit（`install-key.py:15`）和 approval 的 `runuser -g www-data`（`imap-admin:65`）一起改。
  - (b) 加 `InaccessiblePaths=/etc/nginx` 和 `IPAddressDeny=169.254.169.254`；主機檢查改到 root runner 或 `ExecCondition=+`。
  - (c) 由 O1 查正式 VM 的 SA scopes，以及 `sudo -u jcv-imap -g www-data test -r <htpasswd>` 的結果。
  - (d) 要不要把程式 manifest sha 鎖進 root-owned allowlist，跟 R010「不重登」互相衝突，交本人決定。

## P2

- `imap-admin:37`：`tarfile.open(tar)` 會自動解壓，我實測 gzip tar 會被接受。128MB 的壓縮炸彈會先吃掉 CPU，之後才輪到 size 檢查。改用 `'r:'` 只收不壓縮的 tar。
- `imap-admin:27,36,111`：失敗時暫存檔不清。我實測每次被拒會留下 2 個（tar 最大 128MB 加 verify 目錄），sync 成功也會留下 verify 目錄。正式機只有 50 GiB，要在 `finally` 清掉，`releases/` 和 `accepted/` 也要有保留策略。
- `imap-admin:83-87`：sync 的 candidate 只用 judgment sha 當 key。如果中間部署過新程式，重送同一包會切回用舊程式建的 candidate，等於程式被無聲降版。key 應該改成「舊程式 manifest sha 加 judgment sha」。
- `imap-admin:16-18`、`install-route.py:18-19`：root 執行 `os.chmod` 時會跟著 symlink 走。site 目錄樹是 jcv-imap 自己的，所以有 TOCTOU 空隙（檢查完到真的 chmod 之間，別的程式可以把檔案換成 symlink），root 就可能去 chmod 別的檔案。這些檔案本來就是 jcv-imap 的，改用 `runuser -u jcv-imap` 執行 chmod 即可，不需要 root。另外這裡設 `2750` 跟現場的 `=0750` 目的不一致。
- `imap-admin:49-50`：設定 `m.mode` 和 uid 的程式其實沒有作用（實際是手動解壓再 `chmod 0644`），註解會誤導讀者。
- `imap-admin:1`、`imap-deploy-gate:1`：shebang 沒加 `-I`。目前 `/opt/jcv-imap/bin` 只有 root 能寫，所以算縱深防禦。
- `install-key.py:28`：建議改用 `restrict` 加白名單；目前靠 `.ssh` 屬於 root 才擋住 user rc。
- `install-key.py:30-32,42`、`install-route.py:13`、`http-rollback.py:14,24`：都是先寫入正式檔、再驗證。萬一驗證失敗，壞掉的 sudoers 或 sshd 設定已經生效，影響整台主機。改成寫暫存檔、驗證、再 rename。
- `install-initial.py:28-30`：`/etc/jcv-imap.env` 的擁有者是 jcv-imap、權限 0600，等於服務可以改寫自己的憑證。改成 `root:jcv-imap 0640` 或用 `LoadCredential`。另外這是複製一份，P1 輪換 token 時 IMAP 會無聲失效。
- nginx 範本 `nginx-location.conf.template:4`：`$request_uri` 會連 query string 一起比對。實測 `?x=..` 回 404。正則改成 `^/industry-map/[^?]*(...)`。
- `production-maintenance.mjs:12`：rollback 也要搶 run lock。正式跑批最長 20 分鐘，期間 rollback 會被 DENIED；而拆 key 後，撤掉 route（HTTP 層 rollback）需要本人重登。這兩點要寫進 runbook。
- `install-key.py:28`：`from="34.81.197.227/32"`，我用 metadata 確認這就是開發 VM 目前的外部 IP。如果是臨時 IP，VM 重開後鑰匙會失效（不會被濫用，只會連不上）。要確認是否已保留為固定 IP。
- `test-deploy-scope.py:27`：只測 sync-judgment 的 `receive()`。deploy-bundle 的 manifest 閉包、gzip、暫存清理、新檔案同步都沒測到。

## Receipts 有沒有誇大

- **17 次 FinMind：成立。** `first-fetch-receipt.json` 是 `actualCalls 17`、`cacheHits 0`。quota 的 `used 30` 比 17 多，因為這把 key 跟 P1 共用。但正式機今天實際跑了 7 次（release id 數得出來），中間 4 次的呼叫數沒有 receipt，所以「今天總共只打 17 次」還沒證明。
- **20 方向一致：成立。** 差異為 0；而且正式機產出的 release id（`17691cf2`、`f923f9ae`、`2ea238a1`、`989c3048`）跟開發 VM 完全相同，代表結果是可重現的。
- **nginx 只改 1 行 include：成立。** 另外有新增 snippet 檔和備份檔。移除、還原都有 `nginx -T` 回讀，`siteConfigurationRestored:true`。
- **回滾真的切換 current：成立（檔案層）。** 回滾後 packet sha 變成 `3f1af008`，等於 `3192bb1b` 那份。帶登入的 HTTP 層還沒驗。
- **新鑰匙不靠 gcloud：成立。** 我自己在 PATH 沒有 gcloud 的環境重跑 status，結果 OK，`packetSha256 c5ecd8c4…` 跟 receipt 一致，兩個 timer 都是 inactive。
- **watchdog 用正式 root：repo 無法證明**，見 P1-1。
- **措辭不精確：**
  - `deploy-key-replay.json` 寫 `DEPLOY_ACCEPTED`，但 manifest 相同，程式實際上沒有切換；應補 `programSwitched:false`。
  - `first-run-output.txt` 顯示 node 當時是 `-rwx------ root`，這份 receipt 無法證明首次發布是用 jcv-imap 身分跑的。
  - `deployment-status.md:3`（`ACCESS_BLOCKED_NOT_DEPLOYED`）、`verification-summary.json`、`bundle-receipt.json` 都還是舊狀態，要更新或標為 superseded。

## 登入驗證未完成時，驗收擋得對不對

對。不帶帳密時，`/industry-map/` 底下全部是 401（realm `podcast cron`）、403 或 404；`/` 是 401（realm `jcv dashboard`）；course-hub、bridge health、`/healthz` 都是 200。401 本來就不該算部署成功，不啟用 timer、不停用開發 timer 也正確。

要補一個時間風險：watchdog 也沒開。如果 **2026-10-12(Mon) 19:30** 前還沒完成驗證，頁面會停在 2026-10-08 的資料，但 status 仍然顯示 `normal`，沒有任何東西會把它標成過期。

## 有沒有現成的安全驗證 helper

沒找到。開發 VM 沒有 `~/.netrc`，P1／P2／P3 的 scripts 裡也沒有 basic-auth 驗證 helper。規格 §8.1 提到的「Podcast 只讀機器帳號」還只是規劃。

建議做法，全程沒有任何 agent 碰到密碼：
1. 本人自己用瀏覽器登入 `/industry-map/`（`podcast cron` 的帳密）和 `/`（`jcv dashboard`），並確認頁面上的日期字樣。
2. O1 在拆 bootstrap key 之前，用管理 SSH 讀 nginx access log 裡這兩筆的 `200`、`$remote_user`（只有帳號名）和時間，當作「登入後 200」的證據。

## 這次實際做了哪些唯讀檢查

**做了：**
- `shared-context.py check` 結果 PASS；確認 cwd 是 `/home/chenkuichen/app/jcv-courses`，host 是 `jcv-code-dev`。
- 讀了 brief 列的所有程式、install 腳本、unit 檔、nginx 範本和 receipts；也用 `tar -tvf` 看了 release tar 的內容清單。
- 跑 `test-deploy-scope.py`，結果 PASS。另外在 scratchpad 寫了攻擊測試，只呼叫 `receive()`，沒有改 repo：hardlink、fifo、`./` 重複路徑、其他 symlink、safe link 底下塞檔、超過大小上限都被拒；gzip 被接受；setuid 會被降成 0644。
- 在 PATH 沒有 gcloud 的環境跑 `remote-status.sh` 一次，只做 status。
- 用 `curl --path-as-is` 不帶帳密打了 21 個 GET。
- 讀了本機 metadata 的外部 IP 和 instance name。

**沒做：** 沒跑 gcloud、沒用管理 SSH、沒 rollback／sync／deploy、沒碰 timer、沒讀 `~/.ssh` 檔案內容或任何秘密、沒派工，repo 也沒改任何檔案。
