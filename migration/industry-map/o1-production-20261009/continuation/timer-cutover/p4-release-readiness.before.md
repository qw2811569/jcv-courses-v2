# P4 發布準備清單（development readiness，非正式部署）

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
| pen-game | `game-live/` 的 `server.mjs`、`rounds.json`、`projection.html`、`controller.html` → `/opt/pen-game/current`（repo 無 deploy 腳本） | `/var/lib/pen-game` | `/etc/pen-game.env`（`PORT`、`STATE_FILE`） |
| game-929 | `deploy-vm.sh`：整個 `stock-game-929/` 去掉 `deploy/` 與 `*.test.mjs` 打 tar，以 tar sha256 為 release 名 → `/opt/stock-game-929/releases/<sha>`；**現況也會帶上 `*-mode/` 與 review .md** | `/var/lib/stock-game-929` | `/etc/stock-game-929.env` |
| game-929-v2 | `deploy-v2-vm.sh`：`v2-mode/` 去掉測試 → `/opt/stock-game-929-v2/releases/<sha>`，部署前逐檔確認 11 個必要檔存在 | `/var/lib/stock-game-929` | `/etc/stock-game-929-v2.env`（600） |
| presenter-sync | `server.mjs` ＋ 私有 `DECK_FILE`/`SHELL_FILE`/`NOTES_FILE`（README 規定 notes 不得在公開目錄） | 自訂 `STATE_FILE` | 五個 env 必填 |

`deploy-*.sh` 預設 `GAME_REMOTE=jcv-dev`（正式主機）：開發期間不得執行；要用須由 O1 改指測試主機並核准。

## 4. Rollback

- game-929／v2：release 目錄以 payload sha 命名、`current` 是 symlink；v2 腳本 health check（`/api/state` 10 次）失敗會自動把 `current` 指回前一版並重啟。手動回滾＝把 `current` 指回 `releases/<前一 sha>` 後 `systemctl restart`。state 檔不隨 release 變動。
- 靜態教材：manifest 記 `public_release_id`（`ed604e29…`）與 `public_rollback_id`（`b35bad51…`）；回滾＝重新發布 rollback id 對應的 bytes。
- pen-game：repo 無 release 腳本；回滾需 O1 依同樣 release/current symlink 方式補做。
- 課程 repo 本身：本次只新增 package/scripts/frozen-inputs 與 25 個 lecture 檔的可攜修補（清單見 `migration/claude-p4-result.md`）；原 self-media 未改。2026-10-08 起 self-media 已保全移到 `/home/chenkuichen/app/.retired/20261008/self-media`（收據 `LOCAL_MOVE_VERIFIED`，見 `/home/chenkuichen/app/test/.tmp/repo-retirement-20261008/self-media-retirement-receipt.json`），原位置已不存在；`market-observer*.html` 的 build 鏈只在該處，遷入計畫見 `docs/specs/2026-10-08-industry-map-autoupdate.md` §13 P0。

## IMAP（/industry-map/）

2026-10-09(Fri)，IMAP-R006／R008／R009／R010 授權。本節已更新為正式 native 執行收據，與上文 P4 其他服務的 development readiness 分開。**DEPLOYED_AUTH_ACCEPTANCE_PENDING_TIMERS_NOT_CUTOVER**：正式內容與限制鑰匙已部署；既有帳密登入後的 HTTP 200／P1 看板驗收仍待安全驗證入口，故正式 timer 尚未啟用、開發 timer 尚未停用。完整結果見 [O1 正式收據](industry-map/o1-production-20261009/continuation/production-report.md)。

- 正式 URL：`https://34-80-207-76.sslip.io/industry-map/`。沿用 `/podcast-cron/` 的 Basic realm `podcast cron` 與 `/etc/nginx/auth/podcast-cron.htpasswd`，不新發密碼。IMAP 與 `/invest-class/` allowlist 分開，不在舊課程入口加連結。
- 核准來源 commit `bcdb3def9a4a61c0dbdbff5602c2cd476042d918`；tar SHA256 `59c1cc25d36aaaa87943e4eac892d916958c59c19d34369b2f0b20150920dedf`。正式逐檔讀回 1307 個 manifest entries 一致；未 checkout repo，未帶 .git／archive／legacy-929／私人備課／secrets。Node 24／Playwright browser 從開發機封裝並驗 SHA，不在正式機 npm install/build/test。
- 首版程式 `/opt/jcv-imap/releases/59c1cc25`；現行為 `/opt/jcv-imap/releases/efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996`＋current（R010機械selector擴充，Claude複審PASS）；專用 nologin `jcv-imap`，state/raw `/var/lib/jcv-imap` 0700；site `/srv/jcv-imap/site` 僅 current、releases 四檔與 status。service 以 `jcv-imap` group 執行，隔離 /etc/nginx 與 metadata address，site由setgid讓nginx讀取，只可寫 own state/site；程式與 adapters root-owned。公開檔 0640；dirs 2750／0750，只給 nginx group 讀取。O1 wrapper 用明確 production root，不能只設 `IMAP_DATA_ROOT` 期待核准 watchdog／rollback CLI 自動使用它。
- R008：正式機內只取 P1 `/home/chenkuichen/app/portfolio-dashboard/.env.local` 的 FINMIND_TOKEN 行至 `/etc/jcv-imap.env`（0600、owner=jcv-imap）。只記來源／目的路徑与存在，不傳回值。首版正式自行抓取使用 17 次 FinMind，每日硬上限 20；內容不變同步用正式機快取，實際新呼叫 0。
- 第一版 `20261008-0000-17691cf2`，packet SHA `57740f5b6a44f2e36141824383daf9c2101beb190062025e566677b5bc0dc253`。行情／評分日 2026-10-08(Thu)，runDate 2026-10-09(Fri)；20 方向 scores 與開發基準相同才發布；完整 representative／close／scores／valuation／seat／seatExclusions 也全部一致。重建与回滾演練後 current 以收據的 current-status.json 為準，不能混用首版 SHA。
- nginx 僅在 `/etc/nginx/sites-available/jcv-dev-https.conf` 新增 `industry-map-location.conf` include，保留其他設定。無帳密 401（realm 實際為 podcast cron）；原始 traversal 404、raw/.git/releases list 403；status no-store。`nginx -t` 通過才 reload。備份 `/opt/jcv-imap/backups/nginx-before-imap.conf` 与 `nginx-with-imap.conf`，不在 site 內。
- 正式排程準備：Mon..Fri 18:30／20:00／22:40，Sat 10:00，watchdog 每 30 分鐘（台北）。P1 台北 18:00 news／valuation、21:00 margin、21:30 report、22:00 close/chips；IMAP 第三次重試由 22:00 改為 22:40，避免同時啟動，不能保證 P1 若異常延長仍完全無重疊。`--scheduled` 只准 2026-10-08(Thu)～2026-10-15(Thu) 的五個交易日，到期 fail-closed；不能稱為已驗收長期常態。通知仍為 pending queue，不聲稱已送達。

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

僅在該收據 PASS 及 Claude 複審完成後，由 O1 啟用正式 timers；再於 jcv-code-dev 停用開發 timers、確認 service 沒在執行，保存並移除四個已停用的開發 unit，以解除 worktree 依賴。保留研究資料、worktree 和 repo 分支。本輪若還缺登入驗證，這些步驟不得寫成已執行。

```bash
# 正式機：已驗身分的 O1 管理入口
sudo systemctl enable --now jcv-imap.timer jcv-imap-watchdog.timer
# 開發機
systemctl --user disable --now jcv-imap.timer jcv-imap-watchdog.timer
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
