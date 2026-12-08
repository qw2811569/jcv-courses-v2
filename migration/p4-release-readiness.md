# P4 發布準備清單（development readiness，非正式部署）

## 2026-11-27 現況摘要

正式機的操作與查證已交 MacBook Home Assistant，工單與收據放在 `/Volumes/JCV-Projects/tools/prod-requests/`。本 repo 不直接操作正式機，不得直接執行 `deploy-*.sh`。下方步驟與有日期的紀錄留作交接與追溯，不可當成目前線上狀態或執行授權。

| 項目 | 正式機收據確認到哪裡 |
| --- | --- |
| pen-game（一支筆市場遊戲） | 發布包 `4512ccb4…` 已安裝，安裝後四項 HTTP 檢查通過；後續已核准並開啟開機自動啟動（`UnitFileState=enabled`）。見 `done-jcv-courses-pen-game-install.md` 第 99–116 行。12/19 課程不用此遊戲。 |
| Node（執行 JavaScript 的程式） | pen-game 安裝收據第 98 行記錄正式機為 `v20.20.2`。這不表示各服務都使用同一個 Node 執行檔。 |
| 產業地圖監看 | JC-106 修正包 `a9eb8d72…` 已安裝，通知發送仍停用。以 `done-jcv-courses-prod-readonly-questions.md` 第 98–99 行補讀為準，不沿用稍早的舊版讀回。 |
| 產業地圖主流程 | 只讀收據第 51–54 行記錄 11/25、11/26 各七場服務正常結束，但沒讀到狀態摘要。現行程式版次、資料新鮮度及排程啟用狀態未確認；監看包的版次不能代替主流程版次。 |
| 12/19 的萬海六輪遊戲、講者同步翻頁與教材 | 這兩份收據未確認目前的正式機版次、入口可用性或 9/29 教材頁的正式發布狀態。舊收據的網頁讀回只證明當時版本，不能作為本次上課驗收或新增免帳密頁面的授權。 |
| 開發環境 | 兩份收據均未查開發環境。下文的「開發機」與 `jcv-code-dev` 若出自舊紀錄，只指當時環境；目前落點與狀態未確認。 |

## 2026-10-07 發布清單原始說明

日期：2026-10-07。來源：本 repo 內的 deploy 設定、`current-materials-manifest.json` 與各 server 原始碼。**沒有登入正式主機，也沒有讀線上 nginx/systemd**，所以下表是「repo 宣告的契約」，不是「線上已啟用」的證明（candidate-v5 D5/D7 停點仍在）。正式部署由 O1 依此清單整合；本 repo 不 SSH、不部署。

## 1. Route 與 auth

| Route（同站） | 上游 | 程式 | 存取控制（程式內實作） |
| --- | --- | --- | --- |
| `/api/pen-game/` | `127.0.0.1:8793` | `game-live/server.mjs` | 同源檢查：帶 `Origin` 且不同源回 403；`requires_code:false`（manifest `live_game`）。nginx 片段限 body 4k、`no-store`。 |
| `/invest-class/materials/pen-market-game.html` | alias `game-live/projection.html` | 靜態 | 免帳密投影頁（CSP `connect-src 'self'`）。 |
| `/invest-class/materials/pen-game-control.html` | alias `game-live/controller.html` | 靜態 | 免帳密；控制台不嵌秘密，`frame-ancestors 'none'`。 |
| `/invest-class/game-929/` | `127.0.0.1:8794` | `stock-game-929/server.mjs` | 主持動作需 `HOST_TOKEN`（≥24 字元，`/etc/stock-game-929.env`）；跨源 403；玩家 401 要求重新加入。 |
| `/invest-class/game-929/real-v2/` | `127.0.0.1:8797` | `stock-game-929/v2-mode/server.mjs` | 同上，沿用同一 `HOST_TOKEN`（deploy 腳本從既有 env 讀，不印出）。 |
| （live 8795、real 8796） | — | `live-mode/`、`real-mode/` | repo 內無 nginx/service 片段；僅本機／測試。 |
| `/invest-class/presenter-sync/` | `127.0.0.1:8798` | `presenter-sync/server.mjs` | `PRESENTER_INVITE`（32 bytes base64url，只比 SHA-256）＋ room/key header；講稿 JSON 只在驗證後送。repo 內無 nginx/service 片段。 |

## 2. 免帳密發布 allowlist（P4 逐頁列出）

只有下列檔案可放到 `/invest-class/` 公開位置（依 `current-materials-manifest.json` 的 `canonical_assets`、`vm_route_sha256`、`public_service_routes` 與 pen-game nginx 片段）：

| 公開路徑 | repo 來源 |
| --- | --- |
| `/invest-class/materials/course-hub.html` | `lecture/新手投資講座/分享教材/course-hub.html` |
| `/invest-class/materials/classroom.html` | `分享教材/classroom.html` |
| `/invest-class/materials/after-class.html` | `分享教材/after-class.html` |
| `/invest-class/materials/market-observer.html` | `分享教材/market-observer.html` |
| `/invest-class/materials/arrival.html` | `分享教材/arrival.html` |
| `/invest-class/materials/valuation-ai-ccl.html` | `分享教材/valuation-ai-ccl.html` |
| `/invest-class/materials/pen-market-game.html` | `game-live/projection.html`（= `一支筆市場遊戲-投影版.html` 的現場版） |
| `/invest-class/materials/pen-game-control.html` | `game-live/controller.html` |
| `/invest-class/materials/招生簡章-2026-09-20.pdf` | `新手投資講座-招生簡章-2026-09-20.pdf` |
| `/invest-class/course/`、`signup/`、`host/`、`dashboard/` | manifest `public_service_routes` 有記 sha256，**來源檔不在本 repo**；歸屬待 O1／原 owner 確認，P4 不代為發布 |

另有文件提到的 9/29 頁（`course-hub-929.html`、`classroom-929.html`、`classroom-929-route.html`、`market-observer-929.html`）在 `分享教材/` 內，但不在 manifest 的 `vm_route_sha256`；要公開需本人另行核准後補進本表。

**禁止公開**：`奎叔完整備課-*.html`（manifest 的 `speaker_notes`）、`presenter-sync/notes-private.json`、`課堂主稿.json`、`完整備課網站驗收/`、`archive/`、`frozen-inputs/`、任何 `.md` 備課檔、`.env`。

## 3. Service payload

| 服務 | payload | 狀態目錄 | env 檔 |
| --- | --- | --- | --- |
| pen-game | 用 `game-live/deploy/package-release.sh` 打包 `server.mjs`、`rounds.json`、`projection.html`、`controller.html`；release 名＝tar 的 SHA-256（檔案指紋） → `/opt/pen-game/releases/<sha>`，`/opt/pen-game/current` 指向該目錄 | `/var/lib/pen-game` | `/etc/pen-game.env`（`PORT`、`STATE_FILE`） |
| game-929 | `deploy-vm.sh`：整個 `stock-game-929/` 去掉 `deploy/` 與 `*.test.mjs` 打 tar，以 tar sha256 為 release 名 → `/opt/stock-game-929/releases/<sha>`；**現況也會帶上 `*-mode/` 與 review .md** | `/var/lib/stock-game-929` | `/etc/stock-game-929.env` |
| game-929-v2 | `deploy-v2-vm.sh`：`v2-mode/` 去掉測試 → `/opt/stock-game-929-v2/releases/<sha>`，部署前逐檔確認 11 個必要檔存在 | `/var/lib/stock-game-929` | `/etc/stock-game-929-v2.env`（600） |
| presenter-sync | `server.mjs` ＋ 私有 `DECK_FILE`/`SHELL_FILE`/`NOTES_FILE`（README 規定 notes 不得在公開目錄） | 自訂 `STATE_FILE` | 五個 env 必填 |

pen-game 在 repo 根目錄執行 `lecture/新手投資講座/game-live/deploy/package-release.sh <輸出目錄>`，只在本機產出 `<sha>.tar` 並印出 SHA-256；缺任何必要檔或封裝清單不符就停止。SHA-256 用來核對收到的那一份 tar，不保證重打相同內容會得到相同 SHA：tar 還會記錄檔案時間、擁有者與權限。

**pen-game 安裝（O1）**

首次修復必須交付兩件：四檔 `<sha>.tar`（附 SHA-256），以及同一提交的新版 `game-live/deploy/pen-game.service`。服務設定檔不在 tar 內，不可只換發布包而沿用舊設定。

1. 先辨識 `/opt/pen-game/current` 的型態：用 `test -L` 查符號連結，再用 `test -d` 查實體目錄。記下原本的實際路徑，以及已確認可用的前一版路徑。前一版須通過第 2 步的檔案檢查，並有通過第 4 步 HTTP 檢查的紀錄；若目前仍由該版提供服務，也可在切換前現場檢查。沒有已驗證的版本就記錄「無可用回滾目標」。
2. 核對 tar 的 SHA-256。若 `/opt/pen-game/releases/<sha>` 已存在，先確認它是實體目錄並通過下列檔案檢查，再逐一比對四檔內容是否與已驗證的 tar 相符。全部通過才重用；不符就停止，不覆寫既有版本。若目錄不存在，先解包到 `releases/` 下獨立的暫存目錄，通過下列檔案檢查並確認四檔內容後，再改名成 `<sha>`。改名前若發現目標已出現，不覆寫，改按既有目錄流程驗證。

   檔案檢查（包含重用與回滾）：對目標目錄內的 `server.mjs`、`rounds.json`、`projection.html`、`controller.html`，逐一用絕對路徑先執行 `test -L "$file"`；只要是符號連結就停止，不比對內容、不切換。再逐一執行 `sudo -u www-data test -f "$file"` 和 `sudo -u www-data test -r "$file"`，確認四個都是一般檔案且 `www-data` 可讀；任一不符就不切換。
3. 首次修復先安裝新版 `pen-game.service`。每次更換服務設定檔後執行 `systemctl daemon-reload`；若檔案未變更則不必重載。切換前執行以下指令，確認 systemd 實際載入了新設定：啟動上限 5 次、計算區間 300 秒（可能顯示為 `5min`），且 `ExecStartPre` 中 `/usr/bin/test -f /opt/pen-game/current/server.mjs` 那筆必須顯示 `ignore_errors=no`。若該命令帶 `-` 前綴或顯示 `ignore_errors=yes`，表示失敗會被忽略，判定不通過。結果不符就停止。

   ```sh
   systemctl show pen-game.service -p StartLimitBurst -p StartLimitIntervalUSec -p ExecStartPre
   ```

   若 `current` 是符號連結，替換連結本身，不改動它原本指向的目錄。若是實體目錄，先改名保留到同層未使用的備份路徑，再建立 `current` 符號連結；記下備份路徑，若該目錄已驗證可用，將回滾目標更新成備份路徑。若 `current` 不存在，直接建立連結；遇到其他檔案型態就先停止。用 `test -L` 與 `readlink -f` 確認 `current` 是連結且確實指到 `/opt/pen-game/releases/<sha>`，接著一律依序執行 `systemctl reset-failed pen-game.service`、`systemctl restart pen-game.service`。
4. 安裝或回滾後，從服務所在主機執行以下 GET，確認回應為 HTTP 200；`restart` 成功不代表 Node 已開始接請求。

   ```sh
   http_status=$(curl --noproxy '*' --max-time 5 -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:8793/api/pen-game/state) && test "$http_status" = 200
   ```

   再用課程頁面同一個站台網址（同協定、主機及連接埠），依 `game-live/deploy/pen-game-location.conf` 透過 nginx 驗證下列 GET：

   - `/api/pen-game/state`：須經 nginx 代理回 HTTP 200，回應能解析為 pen-game 的狀態 JSON，例如包含整數 `round`、`revision`，字串 `phase`、數字 `currentPrice` 和陣列 `published`。登入頁或其他內容即使回 200 也不算通過。
   - `/invest-class/materials/pen-market-game.html`：須回 HTTP 200 並送出 `projection.html`。
   - `/invest-class/materials/pen-game-control.html`：須回 HTTP 200 並送出 `controller.html`。

   確認兩頁回應內容各自對應 `current` 下的檔案。包含本機 API 在內，四項 HTTP 檢查都通過才算恢復。

   若服務仍在啟動，可稍候再查；若啟動失敗或 API 仍未回 200，執行 `systemctl status pen-game.service`，查看 `ExecStartPre`（啟動前檢查）是否在 `/opt/pen-game/current/server.mjs` 失敗。安裝未通過時，只有已驗證的前一版才可按 §4 回滾；沒有可用目標就回報安裝未恢復。

`deploy-*.sh` 預設 `GAME_REMOTE=jcv-dev`（正式主機）。現行正式機操作已轉由 MacBook Home Assistant 承接，本 repo 不得直接執行這些腳本。

## 4. Rollback

- game-929／v2：release 目錄以 payload sha 命名、`current` 是 symlink；v2 腳本 health check（`/api/state` 10 次）失敗會自動把 `current` 指回前一版並重啟。手動回滾＝把 `current` 指回 `releases/<前一 sha>` 後 `systemctl restart`。state 檔不隨 release 變動。
- 靜態教材：manifest 記 `public_release_id`（`ed604e29…`）與 `public_rollback_id`（`b35bad51…`）；回滾＝重新發布 rollback id 對應的 bytes。
- pen-game：O1 使用 §3 記錄的已驗證前一版（版本目錄或保留的備份目錄），先按 §3 第 2 步確認四個檔案都存在且 `www-data` 可讀。若無可用目標或檢查未通過，不切換。通過才把 `/opt/pen-game/current` 指回該目錄，確認連結解析到該目錄。只有服務設定檔有變更時才執行 `systemctl daemon-reload`；按 §3 第 3 步確認生效設定。切換後一律依序執行 `systemctl reset-failed pen-game.service`、`systemctl restart pen-game.service`，按 §3 第 4 步完成四項 HTTP 檢查才算回滾成功。不回滾 `/var/lib/pen-game` 的遊戲狀態。
- 課程 repo 本身：本次只新增 package/scripts/frozen-inputs 與 25 個 lecture 檔的可攜修補（清單見 `migration/claude-p4-result.md`）；原 self-media 未改。2026-10-08 起 self-media 已保全移到 `/home/chenkuichen/app/.retired/20261008/self-media`（收據 `LOCAL_MOVE_VERIFIED`，見 `/home/chenkuichen/app/test/.tmp/repo-retirement-20261008/self-media-retirement-receipt.json`），原位置已不存在；`market-observer*.html` 的 build 鏈只在該處，遷入計畫見 `docs/specs/2026-10-08-industry-map-autoupdate.md` §13 P0。

## IMAP（/industry-map/）

JC-5 開發設定：IMAP 須顯式設定 `IMAP_FINMIND_ENV_FILE`；未設或空字串以 `FINMIND_CREDENTIAL_UNAVAILABLE` 停止。開發 timer 安裝腳本預設 `${XDG_CONFIG_HOME:-$HOME/.config}/jcv-courses/imap.env`，可用該變數覆寫；請本人放置金鑰檔並設權限 0600，腳本不建立、複製或讀取它。以下正式機 `/etc/jcv-imap.env` 設定與歷史收據不變。

2026-10-09(Fri)，IMAP-R006／R008／R009／R010 授權。本節已更新為正式 native 執行收據，與上文 P4 其他服務的 development readiness 分開。**PRODUCTION_TIMERS_ACTIVE_DEV_TIMERS_DISABLED_ACCEPTANCE_1_OWNER_CONFIRMED**：本人於 2026-10-09(Fri) 用既有帳密實際開啟 IMAP 正式網址，明確確認驗收1登入後200通過；正式兩 timer enabled/active，開發兩 timer 已停用、兩 service 已 stop。驗收6排程切換完成；獨立 HTTP payload SHA readback 與 P1 看板登入驗證仍保留原待驗界線。完整結果見 [O1 正式收據](industry-map/o1-production-20261009/continuation/production-report.md)。

- 正式 URL：`https://34-80-207-76.sslip.io/industry-map/`。沿用 `/podcast-cron/` 的 Basic realm `podcast cron` 與 `/etc/nginx/auth/podcast-cron.htpasswd`，不新發密碼。IMAP 與 `/invest-class/` allowlist 分開，不在舊課程入口加連結。
- 核准來源 commit `bcdb3def9a4a61c0dbdbff5602c2cd476042d918`；tar SHA256 `59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf`。正式逐檔讀回 1307 個 manifest entries 一致；未 checkout repo，未帶 .git／archive／legacy-929／私人備課／secrets。Node 24／Playwright browser 從開發機封裝並驗 SHA，不在正式機 npm install/build/test。
- 首版程式 `/opt/jcv-imap/releases/59c1cc25`；現行為 `/opt/jcv-imap/releases/efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996`＋current（R010機械selector擴充，Claude複審PASS）；專用 nologin `jcv-imap`，state/raw `/var/lib/jcv-imap` 0700；site `/srv/jcv-imap/site` 僅 current、releases 四檔與 status。service 以 `jcv-imap` group 執行，隔離 /etc/nginx 與 metadata address，site由setgid讓nginx讀取，只可寫 own state/site；程式與 adapters root-owned。公開檔 0640；dirs 2750／0750，只給 nginx group 讀取。O1 wrapper 用明確 production root，不能只設 `IMAP_DATA_ROOT` 期待核准 watchdog／rollback CLI 自動使用它。
- R008：正式機內只取 P1 `/home/chenkuichen/app/portfolio-dashboard/.env.local` 的 FINMIND_TOKEN 行至 `/etc/jcv-imap.env`（0600、owner=jcv-imap）。只記來源／目的路徑与存在，不傳回值。首版正式自行抓取使用 17 次 FinMind，每日硬上限 20；內容不變同步用正式機快取，實際新呼叫 0。
- 第一版 `20261008-0000-17691cf2`，packet SHA `57740f5b6a44f2e36141824383daf9c2101beb190062025e566677b5bc0dc253`。行情／評分日 2026-10-08(Thu)，runDate 2026-10-09(Fri)；20 方向 scores 與開發基準相同才發布；完整 representative／close／scores／valuation／seat／seatExclusions 也全部一致。重建与回滾演練後 current 以收據的 current-status.json 為準，不能混用首版 SHA。
- nginx 僅在 `/etc/nginx/sites-available/jcv-dev-https.conf` 新增 `industry-map-location.conf` include，保留其他設定。無帳密 401（realm 實際為 podcast cron）；原始 traversal 404、raw/.git/releases list 403；status no-store。`nginx -t` 通過才 reload。備份 `/opt/jcv-imap/backups/nginx-before-imap.conf` 与 `nginx-with-imap.conf`，不在 site 內。
- 正式排程已啟用（2026-10-09(Fri) 16:52:46 Asia/Taipei）：Mon..Fri 18:30／20:00／22:40，Sat 10:00，watchdog 每 30 分鐘（台北）。P1 台北 18:00 news／valuation、21:00 margin、21:30 report、22:00 close/chips；IMAP 第三次重試由 22:00 改為 22:40，避免同時啟動，不能保證 P1 若異常延長仍完全無重疊。`--scheduled` 只准 2026-10-08(Thu)～2026-10-15(Thu) 的五個交易日，到期 fail-closed；不能稱為已驗收長期常態。通知仍為 pending queue，不聲稱已送達。

### R010 專用部署鑰匙

開發機私鑰 `~/.ssh/jcv-imap-deploy` 0600，只留開發 VM；不進 repo/log/receipt。正式帳號 `jcv-imap-deploy` 用 `/bin/sh` 只承載 forced command，home/.ssh/authorized_keys root-owned、帳號不能改寫。authorized_keys 的 command=/opt/jcv-imap/bin/imap-deploy-gate、no-pty／no forwarding／from=34.81.197.227/32；sshd Match User 再強制同一 command、DisableForwarding、只准 publickey。sudoers 只准 `/opt/jcv-imap/bin/imap-admin` **無 argv**；root helper 再驗 stdin command header，沒有 shell eval。

| 白名單動作 | 開發端入口 | 正式行為 |
|---|---|---|
| `status` | `scripts/imap/remote-status.sh` | 只讀 IMAP release／packet SHA／status／兩個 timer 狀態 |
| `sync-judgment <bundleId> <sha256>` | `scripts/imap/remote-sync-judgment.sh 2026-10-09-b JUDGMENT.tar` | stdin tar 驗 SHA、大小、路徑、純資料類型、簽核鏈；存 accepted；由 sandboxed systemd 重建。現行runtime支援明確selector與新資料檔；仍驗原簽核引用bytes，不是密碼學簽章。key持有者依R010有IMAP內容發布權 |
| `deploy-bundle <sha256>` | `scripts/imap/remote-deploy.sh RELEASE.tar` | 先比對root-owned批准程式SHA allowlist，再驗完整manifest／path／type／mode／size 與簽核引用；root-owned releases 安裝、原子切程式 current、只啟動 IMAP service；傳入 ops 不會作 root 命令。完全相同 manifest 的 replay 維持原 current，以免無內容差異仍改 physical root；同日 immutable collision 會拒絕並恢復程式指標 |
| `rollback` | `scripts/imap/remote-deploy.sh --rollback` | 驗上一 payload manifest，原子切 site/current；狀態 stopped／IMAP_ROLLED_BACK，需讀回實際 releaseId；回滾程式可重新部署先前核准 tar |

`bash`、`cat /etc/passwd`、命令串接、sudo bash、錯誤 SHA、direct/reverse forwarding 已實測拒絕。空 CLOUDSDK_CONFIG 下 status 和內容不變 sync 已成功；sync tar SHA `e415caa1051d4d6f7d9d7a767e69e6757a1f92c0f6c9d40b9538c88e2fa12476`。client 只用 SSH 與 pinned host key，不呼叫 gcloud。防火牆既有 `default-allow-ssh` 已涵蓋開發出口，本輪不新增或擴大來源；該既有規則是 0.0.0.0/0，**不宣稱全機 SSH firewall 已收斂 /32**；專用帳號實際由 from=/32 與 forced-command 限制，其他既有管理入口保留。

撤銷專用鑰匙：由既有 O1 管理入口刪 `/home/jcv-imap-deploy/.ssh/authorized_keys` 中本鑰匙的那一行；開發機刪 `~/.ssh/jcv-imap-deploy` 與同名 .pub。保留 site/state，既有發布內容不受影響。若整個帳號退役，可另由 O1 撤其 sudoers 與 Match 片段；不順便動其他帳號。

### 驗證、停更與回滾

安全登入驗證 helper（在互動終端輸入既有 podcast-cron 和 dashboard 帳密；password 只在記憶體、不入 argv／檔案）：

```bash
python3 scripts/imap/verify-authenticated.py migration/industry-map/o1-production-20261009/continuation/authenticated-http-receipt.json
```

本次依本人確認驗收1及明確排程切換工單，由 O1 啟用正式兩 timers，使用專用 `scripts/imap/remote-status.sh` 讀回兩個 active 後，於 jcv-code-dev 停用開發兩 timers 並 stop 兩 services。開發停用完成 **2026-10-09(Fri) 16:53:39 Asia/Taipei**；兩 timer disabled/inactive、兩 service MainPID/ControlPID=0，原 failed 記錄保留。只停排程，未移除 unit、worktree 或分支。證據：[timer-cutover 收據](industry-map/o1-production-20261009/continuation/timer-cutover/production-enable.json)、[開發停用收據](industry-map/o1-production-20261009/continuation/timer-cutover/development-disabled.json)。

實際 native 下一次觸發為 **2026-10-09(Fri) 18:30**（publisher）、**2026-10-09(Fri) 17:00**（watchdog），均台北時間。既有排程不排除休市日；週一 **2026-10-12(Mon) 18:30／20:00／22:40** 已另以正式 calendar 查證，但不是立即啟用時的下一次 timer 觸發。未修改 timer 設定或程式；watchdog 每30分鐘、週六10:00保持既有設定。驗收3的獨立 authenticated HTTP payload SHA 與驗收4的 P1 登入200仍待另案驗證。

```bash
# 正式機：已驗身分的 O1 管理入口
sudo systemctl enable --now jcv-imap.timer jcv-imap-watchdog.timer
# 開發機
systemctl --user disable --now jcv-imap.timer jcv-imap-watchdog.timer
systemctl --user stop jcv-imap.service jcv-imap-watchdog.service
systemctl --user is-enabled jcv-imap.timer jcv-imap-watchdog.timer
systemctl --user is-active jcv-imap.timer jcv-imap-watchdog.timer
```

正式停更：

```bash
sudo systemctl disable --now jcv-imap.timer jcv-imap-watchdog.timer
sudo systemctl stop jcv-imap.service jcv-imap-watchdog.service
```

有前版的 payload 回滾，key 入口如上；O1 native 入口可執行：

```bash
sudo systemctl start jcv-imap-rollback.service
sudo chmod 0640 /srv/jcv-imap/site/status.json
```

先確認沒有 publisher 正在跑；maintenance adapter 取共用 run lock／site lock。讀回 current 實際指標、packet SHA 和 status stopped／IMAP_ROLLED_BACK；本輪最終真實切回前版耗時 1.191 秒（unit逾時45秒），重建已恢復 normal/OK。不要直接以 absolute current symlink 路徑呼叫核准 CLI：其 entrypoint 判斷會 no-op；也不要只設 IMAP_DATA_ROOT（該 CLI 預設用 home root）。

首版 route 回滾：只從 live config 移除 `include /etc/nginx/snippets/industry-map-location.conf;` 那一行 → `sudo nginx -t` → `sudo systemctl reload nginx` → HTTP/header readback；恢復時只插回同一行至 podcast-cron include 後 → test → reload → readback，不覆蓋整站其他後續改動。備份是災難恢復用，使用前必須核對現場變更。本輪移除與恢復演練 0.913 秒，route auth realm 確實切到 fallback 再恢復。

最終安全候選：security-v4/manifest.json 與 native 10檔 SHA 一致；原tar保留，current程式bundle為 efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996。metadata/htpasswd/credential write隔離實測PASS；bootstrap一般key已撤除與刪私鑰。Claude runtime與root隔離複審PASS，帳密HTTP與timer cutover仍pending。from=/32出口目前未查到reserved address；換IP會拒絕，不自動擴白名單。accepted/program資料保留，2GiBreserve/1000 accepted cap；被拒的已落地candidate可能保留，不切current。

### IMAP O1 最新正式狀態：2026-10-11(Sun) 頁面 v3.2 PASS，新版保留在線上

本 O1 工單依本人 2026-10-10 三方徹查、staging 後正式部署授權，重新登入後完成精確 bundle 上線。**PASS_NEW_VERSION_RETAINED_ONLINE**。收據：[v32-production/receipt.json](industry-map/v32-production/receipt.json)，[native-final.json](industry-map/v32-production/native-final.json)，[部署報告與回復流程](industry-map/v32-production/report.md)。v3.1 為已驗收歷史，見 [v31-production/receipt.json](industry-map/v31-production/receipt.json)。

- 正式網址：`https://34-80-207-76.sslip.io/industry-map/`；release **`20261011-1051-1a8d291e`**，full／normal／OK，行情日 **2026-10-08(Thu)**；packet SHA **`9735900f69b4bc795d8b655082bb7606c2bcc8fec9778fafdc776534e953a464`**。reader 四項 native 讀回一致。
- 候選 `feat/imap-v32` @ `a425085`，原 tar SHA **`fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`**、manifest **`3083a57ff338757f6c67f5da9831286c9980274366914428e01d9460c371be7f`**；Claude 最終審查 **`9a434e437d29ffa53c29ecf2a10dedcbc624f2949373f5c09d72cb6ab2466adb`**。只改五個 renderer 檔；原包未重打，research／engine／schema／selector 不變。
- 窗口前 live `20261010-1000-68bc4e7d`；首次／最終 packet 均只差 `releaseId`、`baselineRef.releaseId`。正式 HTML SHA **`2f2122c2c3a41e4333a154eb816491963e8ba77b4436594f598c2925b7f7f699`**，與已測 staging 原件正規化後 bytes 相同；差異只有頁尾／CONFIG releaseId 和衍生 packet SHA 短碼。stocks／字型／OFL bytes 相同。[完整 bytes 對照](industry-map/v32-production/staging-production-byte-comparison.json)。指定文案、六圖 ID、重播、無 lieflat、release integrity 通過；native 原件本機 loopback browser 外部請求／頁面錯誤／失敗請求 0，1280／390／375 無溢出，不冒稱登入後正式 nginx browser。
- nginx SHA **`ceb45916b14f312676b23416e3d86ce9e93c4408d73057e86c93d041458b1d2e`**、timer SHA **`ceec572ab407036bf6353b01539dab03f9b0f5e985e1e239a650641f711b5a87`** 前後完全相同；root adapters／service／watchdog／全 nginx config 不變，timer 全程 enabled／active、八時段保留、不停改。下次 **2026-10-12(Mon) 15:10 Asia/Taipei**；試跑截止 **2026-10-15(Thu)** 未延長。
- Sunday scheduled install 回 `NO_EARLY_SESSION`；本工單授權的全市場發布以相同 approved module、真實當天 runDate、scheduled=false 執行，封鎖 cache 缺口的網路 fetch。兩次 full 各 FinMind **0 實際呼叫／23 cache hits**。頁面／current／字型／OFL 未登入 401，課程／Bridge／P1 health 200，Podcast 401；未讀改帳密、未建臨時 Basic Auth、未讀 `/etc/*.env`。
- rollback 往返 **1.700／1.382 秒**，再 cache 重發恢復 normal。root 0700 backup **`/opt/jcv-imap/backups/v32-window-20261011T104629`**；只加 exact tar SHA。完整回復依 [部署報告](industry-map/v32-production/report.md) 的 locks／原 pointers／allowlist／status 與 manifest，payload 用相對 `releases/<ID>`。保留 raw／releases／通知。
- 特權窗口關閉、bootstrap project/native absent、新連線拒絕、本機短效 key 刪除；deploy／reader keys 保留。磁碟 16G available／68%。共用資料 native receipt refresh revision 10 check PASS；原 cloud／IAM 快照時間保留，production native proof 附於新 composite receipt。私有 repo，webhooks 0；只提交本 worktree，不開 PR。

另案：2026-10-12(Mon) 第一個真早版／full 對帳及官方首次上架量測、外部通知送達。本次部署已完成。

### IMAP 盤後早版 v1.5：開發交付與 O1 一次性操作設計（歷史設計）

本包 `feat/imap-early-run` 從 `164d801` 開發；規格 v1.5 bytes SHA256 `901bfcd7f6931b196c8d4ae17ade278335a1e1ab220d3a7f83abbbd86d96fcc4`。本節是候選 runbook，**不改既有正式驗收狀態、不代表 timer 已換新版**。

- 候選 timer：[scripts/imap/units/jcv-imap.timer](../scripts/imap/units/jcv-imap.timer)。平日 15:10／15:40／16:10／16:40；全市場 18:30／20:00／22:40、週六 10:00 保留。`Persistent=false`；早版模式由程式依台北時間、核准日曆與已發布早版判定，timer 不傳 scope。平日休市的早版觸發直接結束，不抓 FinMind。既有 `--scheduled` 五交易日試跑限制（至 2026-10-15(Thu)）保留，延期另案核准。
- 早版只對判斷包導出的代表股＋已採用 PB 同業重價，TWSE／TPEx 全市場收盤端點各一次；公告檢查另用既有三個官方公告端點。任一公告／簽核／差異／輸出閘門無法通過，整包不發。任何 FinMind URL 或 Authorization header 在早版網路邊界直接拒絕。
- `release.json`／`status.json` 記 scope；packet v1 不變。全市場股票 bytes 的日期與計分日分開，保留上一全市場版；v2 的熱度、有效收盤 KPI、個股查詢各標完整 `全市場資料截至 YYYY-MM-DD(週)`。頁面圖表與 CSS 由頁面分支合併，本包不改 charts.mjs。
- releaseId 改以**實際台北執行日期與 HHMM**產生，行情日仍由 packet `marketTradeDate` 表達。純 assembler 未提供 releaseId 時的 `0000` 僅供固定輸入測試，run-live 一定提供時間 ID；同日 full 嚴格晚於 early，週六補週五資料也能排在週五之後。同日同分鐘但內容不同依契約無法排序，不宣稱嚴格較新；排程早／全市場時間不同，同日早版成功不重發。
- 全市場版逐筆對帳早版關鍵集（含估值同業）收盤與 20 方向所有分項／總分／名次。`earlyComparison.state` 為 `earlyConfirmed` 或 `earlyMismatch`，status 同名 boolean，保留逐筆差異與雙方 releaseId。不同仍照常發布，notification queue 即使只有一次 mismatch 也記 pending；這不是通知已送達。

O1 在後續另案授權時，與頁面 v2 部署合併成一次特權窗口：

1. 先經既有 O1 入口核對正式 VM live metadata、project、current 程式／payload／判斷 selector、timer、磁碟及 run lock，確認沒有 publisher；停 **jcv-imap.timer**，不要變更 P1、watchdog 或其他 timer。將 `/etc/systemd/system/jcv-imap.timer`、程式 current、site/current、active-judgment-id、root-owned approved-bundles allowlist 的實際 bytes／SHA 保存到 `/opt/jcv-imap/backups/early-run-<台北執行時間>/`（root 0700），不放 site。
2. 準備合併頁面修正與本包的候選 bundle（包含新 pipeline／schema，沿用完整 manifest、審核與 SHA allowlist），先走既有內容掃描／mechanical selector／部署 gate 驗證；O1 僅對已審候選刷新 `/opt/jcv-imap/approved-bundles.json` 的精確 bundle tar SHA（`bundleSha256` 陣列），不增加 command allowlist。正式 root 檔位置以現場 `imap-admin` 的 `BASE/'approved-bundles.json'` 為準；不憑舊快照直接寫入。
3. 透過既有 `deploy-bundle` 窄入口安裝候選程式；`/opt/jcv-imap/releases/<manifest-sha>/` 與 current 保持 root-owned。部署 helper 會觸發一次 service，須先選擇能執行 full／完整閘門的時段；任何 staging／render／raw evidence 不當作正式驗收。root-owned adapters（`imap-admin`／`imap-deploy-gate`／`run-production.sh`／maintenance）與 service、watchdog、nginx、帳密不需因本包更換。
4. **唯一必須換的既有 root unit**：將審核過的 `scripts/imap/units/jcv-imap.timer` 以 root:root 0644 原子安裝到 `/etc/systemd/system/jcv-imap.timer`。用 `systemd-analyze verify` 驗 timer 與現有 service；`systemd-analyze calendar` 逐條驗 Asia/Taipei 的八個觸發時間，再 `systemctl daemon-reload`、`systemctl enable --now jcv-imap.timer`。專用 R010 key 的四 command 做不到這步，因此必須 O1 特權入口；本開發工單沒有執行它。
5. native 讀回 unit SHA、NextElapseUSecRealtime、enabled/active、service 主程序／退出碼、current 與 packet SHA／coverage／scope、status nextExpectedAt。下一實際交易日量測首次官方當日收盤上架時間與早版結果；同日 18:30 後讀回 earlyConfirmed／earlyMismatch 及 pending 通知。前一日／空回應不得當休市；首次上架與送達 P3、10 交易日常態仍需獨立收據。
6. 回滾：停 timer，確認 run lock 已釋放；原子恢復備份 timer／approved-bundles allowlist，daemon-reload，再沿用窄 gate 回復上個核准程式 bundle（若其 SHA 需再批准，由 O1 只加該已驗 SHA），透過既有 rollback 恢復 payload。驗 current、packet SHA、stopped／rollback reason，再啟用原 timer，native 讀回四個原時段與服務狀態。不刪 raw、calculations、release 或 pending 通知。

交付的故障測試與歷史對帳見 [early-run/report.md](industry-map/early-run/report.md)。現階段只有 development 本機證據，未部署、未更換正式排程、未 SSH 正式機。

## IMAP 頁面 v2＋早版：合併發布候選（2026-10-09，曾部署驗收後回復）

本候選正式 `pipeline/publish.mjs` 的 `index.html` 已使用 `renderPageV2`。packet、核准 rubric bytes、全市場摘要、scope 與全市場日期由同一份輸入取得；早版的熱度、有效收盤與 lazy 個股查詢沿用 baseline 全市場日期。CSS/client JS 內嵌 HTML；新增自站檔只有 `assets/fonts/InterVariable.woff2`、`assets/fonts/OFL.txt`。完整六檔 manifest、兩次 bytes 相同比對、實際 staged bytes 掃描與瀏覽器閘門、複製後雜湊驗證都在切換 current 之前；原四檔舊 release 仍可驗證／回滾。

此節補充並合併上方早版 runbook；**上方「nginx 不需更換」不適用本候選新增的字型路徑**。本開發包沒有改 nginx；O1 必須在一次性特權窗口核對現場 route：目前保存的模板只放行四檔，須把兩條檔案 regex 的允許集合精確增列 `assets/fonts/(InterVariable\.woff2|OFL\.txt)`（current 與 releases 路徑各一條），繼承既有 auth，不新增整個 assets 目錄放行、不開 autoindex。確認 woff2 的 Content-Type 為 `font/woff2`、OFL 為 `text/plain`，其餘 deny 與 status `no-store` 保留。變更之前保存 live nginx bytes／SHA，`nginx -t` 成功才 reload；這是 O1 待辦，不是已完成的正式驗收。

候選證據與 SHA 見 [v2-release/report.md](industry-map/v2-release/report.md) 與 [bundle-receipt.json](industry-map/v2-release/bundle-receipt.json)。bundle tar 留在開發 worktree `.tmp/v2-release-bundle/code.tar`，本次不送出；manifest 和內容掃描、窄 deploy gate 收據隨候選保存。既有判斷／rubric／charts.mjs 原件未改。

本節歷史步驟的 packet、timer 與登入後 HTTP/browser 驗收，以 [第二次窗口修正後審查](industry-map/v2-production-window2/claude-review-effective.md) 末節為準；現行正式結果以上方最新狀態為準。

O1 一次性特權窗口依序：

1. 以既有 O1 授權入口核對 live VM/project、磁碟、program current、site current、judgment selector、run lock、timer；停止 IMAP publisher timer，確認無 writer。保存 timer、nginx、approved-bundles allowlist、program 與 payload pointers 到 root 0700 backup，勿放 site；不碰 P1/P3。
2. 對照本候選 tar SHA256／manifest SHA256／兩份 Claude 來源審查與本包工程收據，僅將精確 tar SHA 加入 root-owned `approved-bundles.json` 的 `bundleSha256`，不擴 command allowlist。此候選仍須 Claude 最終合併複審與 O1 部署授權；本機 gate 不構成新跨模型簽字。
3. 透過既有 `deploy-bundle <tar-sha256>` 窄入口送入唯一核准 tar。helper 會啟動 service，須選 full 資料及閘門能成功的時段。核對部署後 program manifest SHA、selector（既有 c）、packet／六檔公開 manifest、全市場日期與全部閘門；不用 root 安裝依賴／build。
4. O1 原子安裝候選 `scripts/imap/units/jcv-imap.timer` 到 root:root 0644；逐條 `systemd-analyze calendar` 驗八個 Asia/Taipei 時間、`systemd-analyze verify` 驗 timer＋既有 service，再 daemon-reload／enable timer。依上方精確路徑補 nginx／MIME 並驗證。watchdog／其他 timer、root adapters 不因本候選變更。五交易日試跑截止 2026-10-15(Thu) 不延長。
5. native readback：unit SHA、enabled/active、NextElapse、service exit、current 與 packet SHA、release scope、status deadline。驗 authenticated current／歷史頁及兩檔資源為 200，未授權請求仍 401／403，未允許檔為 403／404；瀏覽器 1280／390／375 必須字型成功、status 實讀、lazy query 可用。下一真實行情日早版三處標前一全市場日，full 後 `earlyConfirmed`／`earlyMismatch` 與 pending 佇列逐筆讀回；來源首次上架量測／外部通知送達另留 native receipts。
6. 任一驗收失敗：停止 timer、確認 run lock 已釋放，恢復已備份 nginx／timer／allowlist，驗配置、daemon-reload；以原核准 bundle 回復程式並用既有 rollback 回復 payload，重驗 pointers／hash／status／原 timer 四時段，再啟用。保留 raw、calculations、releases 與通知證據。

資料證據限制：本次離線歷史 raw 的行情日是 2026-10-08(Thu)，歷史早版既有 baseline 也是同日完整全市場快照。未提供 2026-10-07(Wed) 完整 native baseline，因此本包不宣稱真實「前一行情日」乾跑已驗；另用明確 synthetic 的前一 session 案例驗三處標示、日期 guard、lazy query、三種寬度。真實前一行情日 native baseline 的端到端驗收留作候選補證／O1 gate。

本候選精確 tar SHA256：`e43083cdcbad56532574431b00403639928b7e4b00954d10f3713dcb1046944a`；manifest SHA256：`051e48aeeeb5db655b0a75d20c735ffbd6a857282e6d7df647a054f60b79921a`。O1 加 allowlist 只能使用此 tar SHA，現場讀回仍須一致。


## IMAP page v3／v3.1 程式與預覽（IMAP-R013）

發布入口改用 `render/page-v3.mjs`，v2 保留作回歸。選定 A3/B1/C1/D1/E1/F3/G2。F3 固定 ECharts 6.1.0 放在 program bundle `render/vendor/echarts/echarts.min.cjs`，僅 Node SSR 使用；HTML 內嵌 SVG 與 CSS 入場／重播，瀏覽器不載入引擎。因此**無需新增 nginx 路徑**，沿用既有精確字型路徑及 release manifest。

v3.1 已經 Claude 複審、本人同意及 O1 正式驗收，精確 tar 已部署；本機預覽仍只供私人驗閱。nginx／timer／判斷包／rubric 沿用既有 bytes。`migration/industry-map/page-v3-preview/standalone.html` 只供私人預覽：字型 data URI、固定「正常」status；不得作正式發布物。正式版本仍實讀 status。v3 program 閉包 SHA256 必須包含 `.cjs`、引擎 licenses 和所有 v3 renderer/client/CSS；本次 O1 已依上方精確 tar／manifest hash 驗收。

## IMAP v3.4 候選：O1 部署窗口必要條件（歷史候選）

### v3.5 狀態讀取與權限邊界補充（歷史候選）

- `imap-admin status` 讀取 runtime-owned `site/status.json` 與 `current/packet.json` 時，必須整段降權為 `jcv-imap`，並以 `O_NOFOLLOW`、regular-file 檢查與 4 MiB 上限讀取；root 行程不得對 runtime 可寫路徑做 `read_text`/`read_bytes`/`chmod` 或跟隨 symlink。root-owned 檔案亦以 `O_NOFOLLOW`、regular-file 及有界讀取取得 SHA。
- 部署後權限整理只能呼叫既有窄介面 `site-permissions.py`，且由 `runuser -u jcv-imap` 執行；O1 不得用 root `chmod -R`/`chown -R` 掃過 site/runtime tree。遇 symlink、特殊檔、超限檔或讀取競爭就停止，不以擴大 helper 權限解決。
- O1 窗口先驗候選 `imap-admin` 與測試 SHA，再用窄 `status` 介面驗 program/payload/status 讀回；本補充不授權 SSH、部署或新增正式 helper。

- 排程 publisher 預設等 run.lock 300 秒；`IMAP_RUN_LOCK_WAIT_SECONDS` 可設 0–3600 整數秒。manual／preview／watchdog／rollback／monitor 維持 nonblock。正式 adapter 已帶 `--scheduled`，不需改 adapter。
- 既有 O1 原始收據 `imap-charts-v3/.tmp/imap-v32-o1-production/before.json` 的 `units.stdout`：`jcv-imap.service` 為 `TimeoutStartSec=20min`；這是既有快照，窗口仍需 native readback。300 秒＋publisher 20 分鐘執行預算＝至少 25 分鐘；O1 應備份 unit／drop-in，設 `TimeoutStartSec=30min`、daemon-reload 並讀回 `TimeoutStartUSec=30min`，保留 5 分鐘餘裕。若提高等鎖值，必須一併提高 unit 逾時。未滿足不得部署；本候選不改正式 unit。
- 鎖的跨版相容修正與 drain／孤兒鎖復原步驟見下節。切換與回滾仍須先 drain publisher／watchdog；保留所有 kernel flock inode，不刪除或 replace。
- 只有全市場版 D 成功才把 `nextExpectedAt` 設為 D 後下一交易日 19:30；早版及所有失敗保留 pending deadline。部署 rebuild 必須成功，核對其 marketTradeDate 與 nextExpectedAt，避免沿用 v3.3 舊期限導致過渡 stale。若 deadline 已過且當日 full 尚未成功，stale 是實際未完成，不可手動往後洗掉。
- 驗部署後首個交易日 18:30 full 成功與 19:35 watchdog；monitor 的 missing-early／missing-full 與 consecutive-failures 規則不變。P3 依 normal／stale／stopped 與 release 一致性讀取，不自行解讀 nextExpectedAt。保留 2027 日曆須在年底前補齊的既有待辦。
- packet／schema／研究輸入不變，S2 無因子 reason、EPS／倍數／來源／日期、未估原因時顯示缺件文字；不反推。S2 狀態缺件及非優先席無說明會以 G-REND-01 阻擋發布。
- 回滾須同時考慮 program 與 payload：用已核准 v3.3 exact tar 重部署並驗 manifest／current／HTTP／P2；`--rollback` 只回退 payload。unit 若曾調整需依備份還原並讀回；不刪 raw/cache/attempt 原件。


### v3.4 鎖的跨版本相容與回滾（2026-10-16(Fri)，僅開發驗證）

v3.3 bundle `b33c3e3745901f4b17ced2e782063fcc9663ae3c79b055de77275e09a0235b59` 對應 Git source `23049d12d463ef56193e40bb554d543f4c171448`；前者不是 commit。逐檔對照結果：

| 鎖／使用者 | v3.3 | 修正後 v3.4 | 跨版本互斥 |
| --- | --- | --- | --- |
| publish／publisher、payload rollback、watchdog | `mkdir(state/publish.lock)` | flock `state/publish.flock` ＋原子取得 `state/publish.lock` 目錄 | 同一 mkdir gate；兩個版本先取得者獨占 |
| budget／FinMind counter、quota、cache | `mkdir(state/finmind-budget.lock)` | flock `state/finmind-budget.flock` ＋原子取得 `state/finmind-budget.lock` 目錄 | 同上；取不到不計數、不送 request |
| run／runLive、maintenance、monitor、development watchdog wrapper | flock `state/run.lock` | 沿用 flock `state/run.lock` | 同一 inode，不改名；排程等鎖上限與其他入口 nonblock 不變 |
| admin／既有 operator scripts | 獨立 kernel flock | 本次未變更 | 不屬於 mkdir→flock 轉換 |

採方案 (a) 加強版：publish／budget 的 helper 先持有獨立 `.flock`，再以 `mkdir` 原子取得舊版 gate，立即寫入 `owner-v34` 標記，成功才回 READY。單純「檢查目錄不存在」會有舊版在檢查後插入的競爭窗口；實際持有目錄可讓舊版在新版工作期間也判忙。callback 結束、失敗或 Node owner 被 SIGTERM／SIGKILL 後，helper 的 stdin EOF 會觸發 EXIT trap，先刪自己的標記再 `rmdir`，最後釋放 flock。獨立 `.flock` regular files 永久保留，舊版忽略，因此正常 v3.4→v3.3 程式回滾不需人工清鎖。

整個 process group 被 SIGKILL 時，下一個 v3.4 helper 取得 `.flock` 後，只對實體目錄且內有 regular-file `owner-v34` 的路徑執行自動恢復（不跟隨目錄或標記 symlink）。活著的 v3.4 holder 必持有相同 `.flock`，故此時有標記的目錄屬孤兒。`pipeline/recover-lock.mjs` 先在同 filesystem 的唯一私人 `<lock>.recovery-*` 目錄（0700）寫 `receipt.json`（0600）：原路徑、inode／device、內容名稱／類型／inode 清單、完整 UTC 時間與年／月／日／星期；不讀取或記錄檔案內容。收據寫入成功並再次核對原目錄 inode 後，將整個孤兒原子 rename 至該目錄的 `orphan`，保留原件及其他 evidence，再重試 mkdir／寫標記。寫收據或隔離失敗即維持 busy；不 recursive delete、不更動 kernel flock inode。恢復及釋放後，v3.3 可直接取鎖。

**舊版沒有 stale 自動回收規則。** `siteLock`／budget 只以 mkdir 成功與否判定，不存 PID／boot ID／期限；run 一直由 kernel 管理。故無法安全區分舊版正在持有與崩潰留下的空目錄，不能以 mtime 或「目錄是空的」當作過期而自動刪除。無標記目錄（包含 mkdir 後尚未寫標記就硬崩潰的極短窗口）或 regular file 一律回原 busy code，保留 inode／內容原狀，需以下 operator 復原。

回滾／復原順序（本次沒有執行遠端操作）：

1. 停止 IMAP timer 與 service，drain publisher／watchdog／monitor／manual writers，確認相關 process/cgroup 已空；沿既有 operator 流程取得 admin 與共用 `state/run.lock`。不能只憑一次 `lslocks` 無項目就判斷舊 mkdir holder 已結束。
2. 正常修正版沒有遺留的 `publish.lock`／`finmind-budget.lock`；保留 `run.lock`、`publish.flock`、`finmind-budget.flock` 的 inode 原狀，切換核准 v3.3 program 與 payload，依原流程驗 manifest／HTTP／P2／status。
3. **僅在已證明全部 writer drain 的例外情況**，若發現舊 mkdir 孤兒目錄或未修正版 v3.4 留的同名 regular file，先取得新版兩個 `.flock`，並取得待隔離 regular file 本身的 kernel flock；保存 lstat／inode／內容清單與 SHA 收據，將 `publish.lock`／`finmind-budget.lock` 原子 rename 至同 filesystem 的唯一私人 backup 名稱，不覆寫既有 backup、不刪原件。舊版不留 owner metadata，因此 drain 是必要依據；若無法證明或任一取鎖失敗就停止。run.lock 本來就是 kernel flock，**絕不可移動**。持有上述鎖完成路徑核對後才釋放。
4. 在原路徑重試取鎖、驗 program／payload／HTTP／P2 與原 timer 狀態，再按原核准範圍恢復；隔離原件繼續保留。這個例外只處理歷史孤兒／未修正版污染，不是每次回滾固定清鎖。

回歸使用 v3.3 原始函式 fixture（`pipeline/test/legacy-v33-locks.mjs`），原有 18 項保留，另加 publish／budget 各三項：整個 process group SIGKILL 後自動恢復、收據／隔離原件與 flock inode 保留及 v3.3 重取；無標記空目錄／有內容目錄仍 busy 且保留；callback 失敗清除標記後 v3.3 重取。`locks.test.mjs` 共 24 項；budget 全用 fake transport，沒有呼叫 FinMind。既有 exact tar `de4f9c08db65c10b2a2ee8faf83e44ad53f644b31338fa56f8ea31f5c1fe48c3` 不重建、不覆寫；此修正尚未打新候選 tar，也未部署。

本輪開發驗證：`node --test lecture/新手投資講座/industry-map/pipeline/locks.test.mjs` 24/24 PASS；`npm test` 的遊戲 server tests 64/64 PASS，frozen inputs 105 files PASS。未執行 `npm run test:imap` 或任何瀏覽器測試，未啟動 Chromium、未開測試機、未碰正式機。

## 產業地圖監看（JC-53 部署設計；正式機已裝 JC-106）

JC-53 的部署設計涵蓋連續停下、網站資料日過期及監看心跳中斷警報。2026-11-27 正式機已裝 JC-106 修正版，通知發送仍停用；是否曾實際送達通知未確認。

維運入口與當時的證據判讀見 [JC-53 監看規格及部署 recipe](../docs/specs/imap/2026-11-15-production-monitor-handoff.md)。OPS-11 11/15 `list-timers --all jcv-imap*` 只列 publisher／watchdog，沒有通知 monitor timer；收據未查 monitor service／sender。現況以本文開頭的 11/27 補讀為準。

| 部署項目 | 非秘密設定／先決條件 |
| --- | --- |
| 獨立程式包 | `scripts/imap/monitor-package.py` build/verify；保留外部核准 tar／manifest SHA、完整 imports／Ajv／既有 calendar；安裝 `/opt/jcv-imap-monitor/releases/<tar SHA>`，不改 pipeline current |
| reader | `jcv-imap-reader.service`；固定 `/run/jcv-imap-reader/reader.sock`；state `/var/lib/jcv-imap`、實體 site `/srv/jcv-imap/site` 分開只讀，不跟隨 state/site symlink；成功收據仍驗原有邏輯路徑，producer ACL／owner／mode 不改 |
| 主監看 | `jcv-imap-monitor.service`、`.timer`；專用 UID/group，`jcv-imap-readers`／`imap-alert-callers`；state `/var/lib/jcv-imap-monitor`；每 10 分鐘、180 秒上限 |
| 獨立心跳 | `jcv-imap-monitor-heartbeat.service`、`.timer`；同 UID、sender group；只讀主 heartbeat，另寫 `/var/lib/jcv-imap-monitor-heartbeat`；30 分鐘無心跳，最多再等 10 分鐘檢查；無主 service 依賴 |
| sender | 預設 disabled、timer 不 enable；真送只走 `/run/jcv-imap-alert/sender.sock`。P4 不取秘密；P3 broker 的既有秘密**名字**待 owner 提供，收據未載不得猜，另案用 `herdr-secret run NAME`，不取值、不建立 monitor `.env` |
| 預驗／啟用 | 先 synthetic fixtures + mock sender 的 `production-monitor-health.test.mjs` 與既有 production/reader/package tests；native disabled 驗權限；另核真送窗口及 backlog，再對兩個 service 的原 entry 加完整 `--enable-live-socket --deployment-approved` 專屬 drop-in，受控驗手機實收後才各自 enable timer |
| 回退 | 停本次兩個 timer、等當輪結束、停新增 services，只復原 monitor program/unit/drop-in，保持 services 停用直到證明回退程式能讀新事件 outbox；保留兩份 journal／namespace／ID／flock inode與不明結果，不清空、不盲重送 |

沿用 [10/28 monitor closure](../docs/specs/imap/2026-10-28-monitor-deployment-closure.md) 的權限與外部 broker 先決條件、[alert acceptance](../docs/specs/imap/2026-10-22-alert-acceptance.md) 的歷史未完成驗收門；Herdr review／離線 mock 不代替 Pi／Claude／native／自然通知證據。整台主機／兩個 timer／共用 sender 同時停機仍需外部主機監看，本包尚未證明。

**與 OPS-11 帳本部署互不影響**：本包沒有 ledger／主流程 entry 或帳本 unit，不寫帳本或網站，不依賴帳本先部署；回退不動 publisher、watchdog、ledger、P3 sender。兩者的上線驗收分開留收據。

已接上主線 JC-52 的只讀 `stopDetail` 六欄：gate、code、subcase、affectedStockCodes、message、step。缺欄寫未記錄，訊息限既有安全清單，股票沿用 50 檔上限；封包必含 `pipeline/stop-detail.mjs`／`stop-checks.mjs`，不改 producer。兩個 helper 只提供收據顯示與安全清單，不執行行情流程。

## 預測帳本（IMAP ledger）

帳本應裝在產業地圖主流程所在的正式主機 `jcv-dev`（O1 執行前須再確認），安裝每日帳本程序、排程及主流程旁路接線；因為只讀已接受的快照，所以不增加 FinMind 呼叫、不需多開主機，CPU 與磁碟增量依下列估算和實測決定。
本人只需核准這份交接單（含待決的事件備份方案），再交維運（O1）另案部署。

本節是 JC-48 的文件交付，沒有 SSH、部署、安裝／啟動 unit、讀取憑證或執行真實行情；合併文件也不代表授權執行部署。程式來源為已合併的 JC-44 `01b424c`、JC-45 `acb4ef1`、JC-47 `1fa36f3`；契約見 [v0a 讀寫與執行](../docs/specs/imap/2026-11-14-prediction-ledger-v0a.md#讀寫與執行)及 [v0b](../docs/specs/imap/2026-11-14-prediction-ledger-v0b.md)。以下 `ledger/` 均指 `lecture/新手投資講座/industry-map/ledger/`。

### 已知落點與上線前核對

| 項目 | repo 內可核對的證據／O1 要確認的事 |
| --- | --- |
| 主流程主機 | [IMAP 規格 §15 D2／D10](../docs/specs/2026-10-08-industry-map-autoupdate.md)指定正式 `jcv-dev`；[正式 wrapper 原件](industry-map/o1-production-20261009/run-production.sh)也驗 VM／project 身分。帳本跟它同機，才能讀到完整 manifest、calculations 與 raw CAS（依內容指紋保存的原始回應），不是從網頁或 P3 副本取數。 |
| 最近已收錄的自然發布 | [2026-10-30 full 收據](../docs/specs/imap/reviews/evidence/2026-10-30-r031-c1-full/summary.json)證明 `20261030-1830-4c948b8d` 為 scheduled、非 historicalReplay、full、normal/OK；[部署報告](../docs/specs/imap/reviews/2026-10-29-v351-r031-c1-deploy.md)記 v3.5.1 source `7322426`、tar `7ac2b616…`。這是歷史收據，今天實際版本、資料新鮮度與 timer 是否仍啟用均為 **unknown**。 |
| 每日更新方式 | 同次 [native program 收據](../docs/specs/imap/reviews/evidence/2026-10-30-r031-c1-full/native-program.json)讀回 `jcv-imap.timer`：平日 15:10／15:40／16:10／16:40 早版，18:30／20:00／22:40 full，週六 10:00；`jcv-imap-watchdog.timer` 每小時 :05／:35。與 [repo timer](../scripts/imap/units/jcv-imap.timer)一致；publisher timeout 已為 30min，不能照抄首版 service 的 20min。 |
| 執行與資料目錄 | 歷史契約為程式 `/opt/jcv-imap/current`、Node `/opt/jcv-imap/runtime/bin/node`、專用 UID `jcv-imap`、資料 `/var/lib/jcv-imap`、site `/srv/jcv-imap/site`。正式機沒有 checkout 整個 repo、沒有 GitHub 登入；[11/12 封包備份](../docs/specs/imap/reviews/2026-11-12-prod-bundle-backup.md)也只證明原包保存，不能證明今天安裝狀態。 |

O1 在另案窗口先讀共用環境頁並取得 `shared-context.py check` 的 PASS，再原生讀回 host/project、program manifest、publisher 的實際 ExecStart／wrapper、UID/group、資料根目錄、site 指向、timer、timeout、可用空間及 writer 狀態；保留時間、SHA 與 metadata 收據。任何落點不符或缺件就先停在核對，不猜主機、不把開發機或測試機當正式來源。尤其要確認當前主流程仍產生 `runs/latest.json`、`manifests/<releaseId>.json`、`calculations/<releaseId>/{inputs,assembled}.json` 與 `raw/<sha>.json.gz`；帳本不補抓缺失的原件。

### O1 核准後的安裝與接線順序

1. **封包與回復點。** O1 先保存現場 program current、wrapper、相關 unit／drop-in、非秘密設定與它們的 SHA，保留上一個可用的核准 bundle。從已合併來源產出受審的新封包，完整包含 ledger、config／measurement approval、所需 lib／schema／calendar／依賴與新版 `pipeline/run-live.mjs`，沿既有逐檔 manifest、exact SHA allowlist、部署 gate 驗證；候選 tar／manifest SHA **尚未產生，由 O1 窗口交付**。舊 v3.5.1 tar 不含本次帳本，不能只裝 timer 就宣稱接線完成；不在正式機 npm install／build／test。
2. **固定同一個正本目錄。** 建議 `IMAP_LEDGER_ROOT=/var/lib/jcv-imap/prediction-ledger`，與 release 分離、保留跨版資料；根目錄 owner `jcv-imap:jcv-imap`、0700，事件檔 0600，不在 site、不開 nginx route。O1 先核對是否已有帳本，已有就保留並核 hash，不覆蓋／清空。兩入口均以 `jcv-imap` 執行；publisher 歷史 primary group 是 `www-data`，帳本根目錄的 0700 仍不給 nginx 讀取。
3. **每日獨立入口。** 將受審 `ledger/units/jcv-imap-ledger.{service,timer}` 安裝為 system unit。範本 service 未指定 User／PATH，**不可直接以預設 root 執行**；O1 加入 root-owned drop-in，明定 `User=jcv-imap`、`Group=jcv-imap`、`UMask=0077`、`WorkingDirectory=/opt/jcv-imap/current`，以及 `Environment=PATH=/opt/jcv-imap/runtime/bin:/usr/bin:/bin`。維持 `PrivateNetwork=yes`（獨立網路空間，無法對外取數）及 `NoNewPrivileges=yes`；加 `ProtectSystem=strict`、`ProtectHome=yes`，只以 `ReadWritePaths` 開放帳本根目錄和 `/var/lib/jcv-imap/runs/ledger-failures`，以 `InaccessiblePaths` 遮蔽現場既有 FinMind 憑證路徑及 `/etc/nginx`。故障目錄若不存在由 O1 預建為專用 UID、0700，已有則只核對不覆蓋；其他主流程原件及採用待辦唯讀。非秘密設定 `/etc/jcv-imap-ledger.conf` 用 root owner、0600，內容如下；`IMAP_REPO_ROOT` 是封包內含 `lecture/` 的程式根目錄，不要求正式機有 `.git`。

   ```ini
   IMAP_REPO_ROOT=/opt/jcv-imap/current
   IMAP_DATA_ROOT=/var/lib/jcv-imap
   IMAP_LEDGER_ROOT=/var/lib/jcv-imap/prediction-ledger
   ```

   每日命令由範本執行 `ledger/daily.mjs --close-previous-day --root "$IMAP_DATA_ROOT" --ledger-root "$IMAP_LEDGER_ROOT"`，每天 **00:05 Asia/Taipei** 結前一個日曆日的帳，假日、停更日也跑；`Persistent=true` 會在重開機後補觸發，但不保證自動逐日補齊所有停機日。O1 應從最後完整日盤點缺日，缺日列量測中斷，不重造事前登錄。
4. **主流程旁路。** O1 核對現場 wrapper（歷史 root adapter 位於 `/opt/jcv-imap/bin/run-production.sh`，不可只改封包中的舊副本），在既有 `run-live.mjs` 命令保留原參數，明確加上 `--ledger-root "$IMAP_LEDGER_ROOT"`；讓 publisher 也載入上述同一份非秘密設定，並確認既有 sandbox 允許寫該目錄。程式讀 `options.ledgerRoot`／CLI `--ledger-root`，**不會自動讀此環境變數**；只 export 變數不算接線。主流程接受新簽核採用後登錄，結束機械流程後旁路對帳；不要另外在 wrapper 重跑一次 daily 或發起行情取數。既有 FinMind 設定由原 publisher 使用，daily 不載入任何秘密設定。
5. **驗 unit 再啟排程。** 以 `systemd-analyze verify` 檢查 service／timer／drop-in、`systemd-analyze calendar '*-*-* 00:05:00 Asia/Taipei'` 核時間，核 read/write 權限與 runtime Node 入口；通過才由 O1 `daemon-reload`、啟用 `jcv-imap-ledger.timer`。讀回實際合併 unit 的 User、PATH、PrivateNetwork、ExecStart、enabled/active、下次台北時間與 exit status。主流程既有 timer、watchdog、route/auth、公開 payload manifest 均沿原核准契約，不因帳本新增發布檔案。

### 量測正本、Git 版本管理與 GitHub 備份（待本人裁示）

[v0a](../docs/specs/imap/2026-11-14-prediction-ledger-v0a.md#讀寫與執行)指定帳本事件為量測正本，runtime 不自動 commit／push。現有正式部署不登入 GitHub，也沒有已驗證的帳本回收排程；以下是**待決方案，尚未建立或獲准執行**，不能把只在 `/var/lib/` 的事件稱為已備份。核准部署時須一併決定回收責任與頻率；沒有承接者就停在待決，不啟用正式帳本。

- **誰、多久：**提案由 O1 每日 00:15 起、確認 00:05 daily 已收尾後匯出新增非秘密事件；開機補跑後再補一次，每日最多遺失一天是此頻率的風險。P4 值班者當日收件、核對並沿既有 Herdr 分支／PR／檢查程序提交至私人 `qw2811569/jcv-courses` 的 `docs/data/imap-prediction-ledger/`。目前沒有這項每日 commit／push 工具或值班承諾，是否自動化、由誰維護及失敗通知都待本人裁示，本任務不新增腳本、workflow 或 GitHub 寫入權限。
- **收什麼：**保留 `adoption`、`adoption-intent`、`adoption-link`、`prediction`、`reconciliation`、`coverage`、`daily`、`failure`、`snapshot`、`outbox-completed`、`measurement` 全部內容定址事件，包含更正鏈、採用時資格、凍結輸入與批准指紋；另保全 `runs/ledger-adoptions/`、`runs/ledger-failures/`、`runs/ledger-module-failure.json`（如存在）。raw CAS／calculations 原件仍沿既有 IMAP 備份保存，不只備份 v0b 白名單投影。事件可含內部研究輸入，只能回私人 repo，不能給外部 AI 或公開。
- **怎麼收：**O1 在 writer 空檔唯讀列出事件、逐檔驗內容 SHA 與檔名一致、複製後再列清單並核 hash；有 writer／集合變動就重試，不移除 `.writer`。匯出只追加事件及非秘密故障收據，排除 `.writer`、點開頭暫存檔、憑證／`.env`；不改線上 owner／mode、不刪來源。P4 在獨立工作樹做秘密掃描、schema／hash／更正引用核對，同名不同 bytes 即拒收，絕不覆寫舊事件。每日收據記日期、事件數／bytes、匯出清單 SHA、接收 commit 與遠端位置。
- **怎樣算備份成功：**提交／合併後，P4 從 GitHub 重新下載該 commit 的事件，逐檔重算 SHA、件數與清單對照，留讀回收據；只有本機 commit、傳檔成功或報告連結都不算。若 snapshot 累積太大，改用私人 Release 保存原包並下載驗 SHA，repo 保存清單與精確連結；大小門檻及保留期待決，不因此刪除量測事件。復原時先在隔離目錄從遠端重建、核全事件與引用，再由 O1 接回同一正本目錄；乾淨主機復原尚未演練。

### 上線後逐項驗收（由 O1 留 native 收據）

1. **第一天報告可定位。** 在 `$IMAP_LEDGER_ROOT/daily/<內容SHA256>.json` 找 `schema=imap.daily-blindspot/v1`、`asOfDate` 為前一天、`generatedAt` 為本次 00:05 的報告；檔名不是日期，可用 `store.mjs` 的 `readRecords(root, 'daily')` 驗 hash 後按兩欄找該日最新報告。核 `lastSuccessfulFullRunAt`、`inputHashes`、`coverage`、`diagnostics`、`issues` 與主流程同日 full 原件一致。正常有完整當日快照且無帳本故障為 `reportStatus=complete`；complete 不代表 issues 為空，也不代表研究更準。假日／當日未 full／只有 early 為 `interrupted`，明列 missing/stale snapshot、pipeline_stopped／early_only 等適用原因，不能借昨天冒充今天。
2. **樣本不造假。** 首日 A 類二十日對照尚未到期，`independentSamples=0`、「尚無樣本」及準確度 null 都正常；F 門檻／G 有效期是機械核對，不算預測命中率。只對啟用後符合批准的新採用登錄，沒有新採用就可以沒有 A；不可為驗收回填歷史、假造批准或修改判斷。`a_registration_unknown`、缺契約／缺指標、undetermined 與過期證據要保留在盲點，不能為了綠燈清除。
3. **確認 FinMind 增量為零。** 在無 publisher 同時執行的 daily 窗口，對讀回前後的既有 `state/finmind-calls.json`、`state/finmind-quota.json` 記 hash／計數，必須不變；報告 `externalCalls={finmind:0,other:0,ai:0}`，再核 unit 的 `PrivateNetwork=yes` 與當輪 journal。報告自述 0 不是單獨證明。下一次自然 publisher 另以 attempt 的 `finmind.actualCalls`／`finmindCalls` 對 counter 增量，確認無額外帳本取數；跨日 counter 換日及原主流程重試分開記，不把歷史 full 15 次或舊上限 20 當今日基準，也不為驗收額外打 quota API。
4. **故障隔離與可追查。** 先在 O1 授權的隔離驗收副本，以同一程式版本重跑 `ledger/ledger.test.mjs` 的 `single writer rejects concurrency; ledger failure is reported and never throws to caller`、`real mechanical runner completes its no-session path even when ledger throws` 與 `writer failure still leaves a dated daily blindspot report`，保留負件；這些只證明離線隔離路徑，不等於正式 full 已驗。正式環境另觀察自然 full 的 release／公開 manifest／status 及旁路報告：帳本故障應記 `ledger_failed`，保留 `$IMAP_DATA_ROOT/runs/ledger-failures/` 或 module-failure 備援，原發布結果不被它改寫；不得在正式機故意破壞權限、占鎖或刪檔。兩處皆不能寫就只剩呼叫失敗，不能宣稱故障已持久保存；沒有遇過真實正式故障，就將該項標為尚未證明。
5. **每日回收與無外洩。** 依核准後的備份流程，對首日非秘密事件做 GitHub 下載 hash 讀回，核 runtime 正本與 repo 清單一致；查帳本、research、raw、內部故障收據仍不在公開 site／發布清單。v0b 投影、平台上傳／讀回與遠端 API 不在本上線包，不新增 port、route 或 auth。

### 回退（只撤帳本，事件保留）

1. O1 執行 `systemctl disable --now jcv-imap-ledger.timer`，等當輪 oneshot 正常收尾；必要時停 `jcv-imap-ledger.service`，保存 journal 與可能未完成的待辦，不刪 `.writer` 或主流程 flock。確認無 publisher 正在執行，沿原窗口流程暫停 publisher 排程並 drain writer。
2. 恢復本窗口備份的 publisher wrapper／drop-in，撤掉帳本參數及設定載入；**只撤 `--ledger-root` 不會停掉旁路**，新版 `run-live.mjs` 仍會寫預設 `prediction-ledger/`。因此 O1 必須切回已核准、沒有帳本登錄及旁路呼叫的相容程式 bundle，或另交受審的撤線 bundle；不得臨場改產品程式。若上一版含其他不相容更新，回退包待補並停止切換，不能直接退回歷史 v3.5.1。
3. 若變更過 unit／drop-in，恢復本窗口原件後 `daemon-reload`，依原狀恢復 publisher timer；讀回原排程、program SHA、現有 site/current、release bytes／公開 manifest、status 與 route/auth。**不回滾地圖 payload、不重發、不改既有市場資料與公開發布清單**；若工具會順便 rebuild／切 site，就不能用於本節的只撤帳本回退。保留帳本、snapshot、採用待辦、故障備援及 GitHub 歷史，後續重啟沿原事件去重，不把停機缺日補成事前樣本。

### 成本與未證明項目

- 不多開 VM、不新增付費 API 或模型呼叫，所以本方案沒有新增固定主機費或 FinMind 用量；沿用現有主機／磁碟配額的前提須由 O1 核容量。GitHub 備份傳輸與儲存若超出既有配額、或磁碟需擴容，費用為 **unknown**，不在此承諾零費用。
- CPU／記憶體會增加：每次非 preview／非 replay 的主流程結尾都做旁路，另加每日一次結帳；會驗 raw、重算 F／G 並掃描歷史事件，並非只在 00:05 執行。正式秒數、峰值 RAM 與成長曲線尚無實測，不能承諾固定幾秒。O1 首日分別記旁路與 daily 的 elapsed／CPU time／peak RSS，連續一週比較；超出既有 publisher 30min 餘裕就撤帳本，不延長 timeout 掩蓋問題。
- 磁碟估算用「每日新增 snapshot bytes × 當日新版本數＋預測／對帳／報告事件 bytes」，原始 raw 不再複製進事件，但凍結 input／assembled 會再保存。**容量試算而非量測：**若每日新增一份 10 MiB snapshot、其他事件 1 MiB，30 天約 330 MiB，runtime 與收回 repo 的未壓縮副本合計約 660 MiB，另加 Git 歷史／暫存；同日更正或多份 full 會再增加，不能以此作上限。O1 用首日實際事件清單／`du` 取代假設，再估月增量與備份用量，不自動刪歷史。
- **尚未證明：**今天正式落點與版本、候選封包及撤線回退包、正式 daily／新採用與二十日結果、FinMind 增量零的原生讀回、正式故障隔離、備份責任與每日 Git 流程的核准／執行、GitHub 還原演練、正式資源與費用。上線驗收收據由 O1 另案補齊，不以本文件或離線測試代替。
