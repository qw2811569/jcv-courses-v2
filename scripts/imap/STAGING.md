# IMAP 測試環境操作

本包只建立 O1 staging，沒有修頁面 bug，也沒有正式部署授權。日期：2026-10-10(Sat)。

- 站台：`https://35-206-209-228.sslip.io:8443/industry-map/`。測試專用自簽 TLS；開發 VM 的 HTTP 驗證信任 `/home/chenkuichen/.config/jcv-imap-staging/server-cert.pem`，一般瀏覽器首次會顯示憑證提示。
- 控制入口：在開發 VM 執行 `python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py`。每次先跑共用 context check，再用明確 account/project 查目標 VM，root adapter 再核對 native metadata。主機／project／instance ID 均不能由參數改成正式。
- 帳密檔：`~/.config/jcv-imap-staging/playwright-auth.json`（0600，JSON 有 `username`、`password`；Playwright 的 `httpCredentials` 可直接讀此檔）。本人在自己的開發 VM 終端執行 `python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py set-auth`，互動設定自己的帳密，不經對話；新增使用者保留自動驗證使用者。本人帳密另存 `owner-auth.json`（0600）。
- 原包：`/home/chenkuichen/.local/share/jcv-imap-page-v31-candidate-20261010/code.tar`；SHA `771b2c47960f24f4656f22bea363fb8a5223b1dc61007313b986c0e4fe2f183f`。程式 root-owned `/opt/jcv-imap-staging/releases/<tar SHA>`＋相對 `current`／`previous`。
- 狀態/raw/cache：`/var/lib/jcv-imap-staging`（0700）；站台 `/srv/jcv-imap-staging/site`（current、releases、status.json）。獨立 nologin `jcv-imap-staging`，站台 setgid www-data，公開檔 0640、目錄 0750／2750；只有 nginx 可讀公開 payload。
- nginx 對照本機既有正式收據 `v2-production-window2/config-installed.json` 的 `nginxTImapSnippet`，原 SHA `ceb45916b14f312676b23416e3d86ce9e93c4408d73057e86c93d041458b1d2e`。只換 site root、Basic realm、htpasswd 路徑，保持 post-auth 302、route allowlist、font/woff2 與 status no-store。bundle 內早期 nginx template 不代表現行正式設定，因此不用它。
- `jcv-imap-staging.timer` 預設 disabled/inactive；service 只手動觸發歷史重播，systemd 禁外部網路，只有 loopback 可用。重播先驗 exact URL CAS 完整性，絕不回退網路。FinMind loader 只讀測試 dummy 標記，沒有正式金鑰；行情日固定 2026-10-08(Thu)，runDate 2026-10-09(Fri)，不是新行情／雙證研究。
- full 使用原 raw/cache 經原 bundle 的 runLive/assemble/publish/browser gates；early 使用封存官方 TWSE/TPEx 回應與 prior full baseline。service 的時間是明確 historical simulation；receipt 存 simulationNow。手動 switch 的 nextExpectedAt 為無排程的測試值，不能解讀成正式排程。

候選部署（一行，SHA 必須事先凍結）：

```bash
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py deploy /absolute/path/candidate.tar --sha256 <64字元SHA>
```

安裝會驗 tar SHA、manifest inventory、逐檔 bytes/SHA／路徑與類型，只接受 Playwright 兩個指定相對 `.bin` links；root 不執行 bundle 中的 ops。候選 runLive 以專用帳號／sandbox 執行。若 replay 失敗，命令 exit 非零，使用 `rollback-program` 回復上一程式；成功也應執行下列 HTTP bytes 驗證再交測。請勿同時更新 bundle 與 judgment/schema，這是另一工作包。

```bash
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py replay full
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py replay early
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py switch <releaseId>
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py rollback
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py rollback-program
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/staging.py status
python3 /home/chenkuichen/app/jcv-courses/scripts/imap/verify-staging.py /absolute/path/http-receipt.json
```

`rollback` 原子切回 status.previousReleaseId；`rollback-program` 原子切回程式 previous，再重新發布 full。只有一個 bundle 的首次架站沒有上一程式可回滾，可回滾已產生的 payload。v3.1 原 adapter 的 early 已存在時會回 EARLY_ALREADY_PUBLISHED；這是歷史行為。v3.2 `replay early` 改用隔離 root 重算與匯入新候選 early，保留原 early bytes。full 重播用 state/replay-sequence.json 遞增明確模擬分鐘，300 次後停止，避免同 ID collision／跨出封存日期；要重設資料情境需另建隔離 root，不刪原收據。

current full 正常頁面驗收的固定前置（須由 O1 另案安裝本版 staging-admin.py）：先保存候選 full 的 release ID；完成 early 驗收後，在開發端執行下列命令，切回該已保存 full，並讀回確認 2099 current-page test fixture 期限。此步驟不執行 replay，也不證明排程功能。

```sh
python3 scripts/imap/staging.py prepare-current-full SAVED_FULL_RELEASE --clock 2026-10-16T01:00:00+08:00
```

命令先驗 saved manifest 確為 full、audit clock 有時區且早於測試期限，才使用既有 switch；切換後再驗 release ID／full／normal／OK 與 2099 期限。E2E 必須傳相同 `--clock`；每輪開始、啟動 browser 前，工具另以同一 Basic Auth 讀 HTTP status，要求 audit clock 嚴格早於 `nextExpectedAt`，相等／過期／缺值／非法日期／讀回失敗均以 `INVALID_SETUP`、exit 2 中止，成功證據另存 `run-N/current-setup.json`。不得把 early 之後重新 `replay full` 當作此固定前置；replay 會恢復歷史排程期限。

部署後不要讀 IMAP 認證檔或 P2 config。只查 P2 `127.0.0.1:9528/api/health`，保留 HTTP code、service MainPID／NRestarts／unit SHA 前後證據。正式 SSH、正式帳密與 FinMind 都不屬於此入口。

首次 bootstrap 的來源為本目錄 `staging-bootstrap.sh`、staging adapter／replay／nginx／systemd／permissions 檔。此次準備封存包與 SHA 在 `/home/chenkuichen/.local/share/jcv-imap-staging-setup-20261010`，native 驗證在 `migration/industry-map/staging-20261010/`。共享資料的 VM／帳單舊快照保留原日期，IMAP 新驗收另附 checkedAt；未重驗正式狀態。

v3.2 測試專用隔離資料情境：`/industry-map-fixtures/<candidate tar SHA>/<fixture>/`，由 `staging-fixtures.conf` 提供 HTTPS＋同一測試 Basic Auth，current/status 不切換。每份七個公開測試檔由 `scripts/imap/e2e/export-fixtures.mjs` 產生，`staging-fixture-admin.py` 驗候選 SHA／tar／完整逐檔 SHA／固定檔案清單；部署 manifest 與原包分開。此入口只裝在獨立 8443 測試 server，不能放到正式 route。

v3.2 早版重播在 `/var/lib/jcv-imap-staging/candidate-early/` 新建隔離 state，以已驗 full baseline 複製種子，使用原 CAS cache 經 runLive 完整重算／發布 gates，再驗 bytes 並匯入一個新的 early release。保留原 early release，simulationNow 由 sequence 加 datetime 分鐘；early 120 次／full 300 次上限，0 FinMind／無網路 fallback。程式更新只更換 staging 的 `bin/staging-replay.mjs`，變更 SHA、原件備份與回滾要留在本輪收據。

v3.2 隔離測試工具由 SHA 固定的三檔 tar 安裝（staging-replay.mjs、staging-fixture-admin.py、staging-fixtures.conf）：

```sh
python3 scripts/imap/staging.py tools-apply /private/tools.tar --sha256 TOOLS_SHA
python3 scripts/imap/staging.py install-fixtures /private/fixtures.tar --sha256 FIXTURES_SHA
python3 scripts/imap/staging.py tools-rollback /opt/jcv-imap-staging/backups/v32-tools-TOOLS_SHA-TRANSACTION_ID
```

updater 只增加獨立 8443 server 的 fixture include、更新早版 adapter，原檔與缺檔狀態保存在 root-only backup。更新失敗會還原並 nginx -t／reload；rollback 先檢查目前檔案 SHA，避免覆蓋後續異動。記錄 P2 PID／restart／unit SHA、timer disabled/inactive、program pointer 前後相同。不安裝依賴、不搬帳密、不變更其他站台。程式回滾仍用 `staging.py rollback-program`；只回滾公開 payload 用 `staging.py rollback`／`switch RELEASE`。fixture 檔與 cache 原件都保留。

每次 tools-apply 回傳獨立 transaction backup；同一 tar 回滾後可重新安裝，舊收據保留。PREPARED／部分安裝或還原失敗都用該次回傳的 tools-rollback 路徑；只接受已知 before／planned-after bytes 的混合，第三種異動拒絕復原。server 必須符合已驗 8443 單一檔案 preimage SHA；額外 server／錨點會在變更前拒絕。既有 fixture 只接受整份 manifest／files／directory inventory byte-identical 的重裝。

既有 GCP OAuth 重新驗證失敗時，本任務可使用已授權、已釘住 known-host 的 Linux operator，先讀新 native metadata 與 sudo 能力，再操作同一測試機：

```sh
python3 scripts/imap/staging.py --native-preflight status
python3 scripts/imap/staging.py --native-preflight deploy /private/candidate.tar --sha256 CANDIDATE_SHA
```

同一旗標可用於 tools／fixture／replay／switch／rollback；每次固定35.206.209.228、name/project/instance ID/zone/external IP，並維持 shared-context check 與遠端 root adapter 第二道驗證。SSH key與known-host使用原授權檔的 P4 專用副本，不新增登入身分、不 SSH 正式。這只證明現有 Linux operator 能力，不代表 GCP OAuth 已更新或 IAM Owner 重新驗證；一般 gcloud 操作仍需原明確 account/project與有效登入。地址或主機身分不符就拒絕，不猜新IP。

SSH 檔案放在 `/home/chenkuichen/.config/jcv-courses/staging-ssh/`（目錄 0700）：`vm-ed25519` 0600、`vm-ed25519.pub` 0644、`known_hosts` 0600。P4 自己保管，不進 repo；不再依賴 P2 的暫存目錄，P2 原檔保留不動。`IMAP_STAGING_SSH_KEY`／`IMAP_STAGING_KNOWN_HOSTS` 仍可覆寫私鑰／主機指紋檔路徑。

出候選包前總掃描（JC-89，離線，只讀 tar）：`python3 -B scripts/imap/preflight-candidate.py <候選 code.tar> --baseline <目前已部署包 code.tar> --receipt <收據.json> --rejects-out <拒收清單.txt>`。一次跑乾淨環境 import 閉包＋採用探針、JC-60 綁定 implementationSha256（預設 `c7c194e7…`，可用 `--expect-implementation-sha256` 改）、`verify-offline-candidates.py` 的 tar／manifest 驗證、原生接收拒收清單（只是 repo 端 `imap-admin` 規則算得出的下限，真正正式機 `control.py` 的 `EXTRA_PATHS` 要維運對；可用 `--ops-extra-paths` 比對）、與基準包的差集表。收據的 `receiptSha256` 可用 `--verify-receipt <收據.json>` 重算。全 PASS 才算過；測試 `python3 -B scripts/imap/test-preflight-candidate.py`。
