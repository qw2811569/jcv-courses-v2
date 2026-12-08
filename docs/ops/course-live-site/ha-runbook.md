# 課程公開站：HA 安裝、健康讀回與回退（草稿）

給 MacBook Home Assistant 在 mac-mini 執行。本檔為初版安裝草稿；**W2-2 SSD 搬遷與工具鏈對齊請以專案根目錄 [DEPLOY.md](../../../DEPLOY.md) 與 [ops-app-w2-2-proposal.md](ops-app-w2-2-proposal.md) 為準**。正式結果由 HA 寫收據補登；開發端沒有在正式位置安裝或啟動任何東西。

- **不要在 12/4 15:00–16:30（台北）做**：那段是 Podcast EP78 驗收，不重啟服務、不跑重工作。
- 公開入口是 Ops 的 Funnel 443 → `127.0.0.1:18200`，由 Ops／HA 開關。本檔只裝課程自己的 5 個 launchd 服務；不綁 18200，不動、不探測 18080、18081、3000、8088、8443（Q002），也不碰 Podcast、IMAP、PD。
- 任何指令都不要把 `HOST_TOKEN`、`PRESENTER_INVITE`、登入密碼、講者連結印到終端記錄、收據或對話。

## 位置

| 用途 | 路徑（`BASE=~/app/jcv-course-site`） | 權限 |
| --- | --- | --- |
| 受信程式（JC-120 安裝，審查過的 repo SHA，連接器不可寫） | `~/app/jcv-live-adapters/courses/current` | 一般 |
| 安裝設定 | `$BASE/etc/site-install.json` | 0644 |
| 公開教材發布根 | `$BASE/public/`（`releases/<id>/`、`current`、`state.json`） | 0755 |
| 遊戲／翻頁執行版 | `$BASE/runtime/`（同上結構） | 0755 |
| 遊戲／翻頁狀態 | `$BASE/state/{stock-game-929,pen-game,presenter-sync}/` | 0700 |
| 秘密 | `$BASE/secrets/`：`game-929.env`、`game-929-v2.env`、`presenter-sync.env`、`credentials.json` | 目錄 0700、檔 0600 |
| 私人講稿 | `$BASE/private/notes.json` | 0700／0600 |
| 日誌 | `$BASE/logs/<unit>.log` | 一般 |
| 正式內容根（JC-120） | `~/app/jcv-live/courses` | 由 JC-120／Ops 管 |

五個 launchd 名稱：`tw.jcv.course-site.gateway`（127.0.0.1:18201）、`tw.jcv.course-site.game-929`（8794）、`tw.jcv.course-site.game-929-v2`（8797）、`tw.jcv.course-site.pen-game`（8793）、`tw.jcv.course-site.presenter-sync`（8798）。全部只聽 127.0.0.1。

## 安裝

```sh
BASE=~/app/jcv-course-site
NODE=/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin/node
SHA=<助理給的已合併 SHA>
mkdir -p "$BASE"/{etc,public,runtime,logs}
mkdir -m 700 -p "$BASE"/{state,secrets,private}
```

1. **受信程式**：沿用 JC-120 的安裝（`live_root.py install`，見 `docs/ops/course-live-content/`），它把已審 SHA 的 `scripts/course-live/`（含本票 `site/`）、遊戲與翻頁程式裝到 `~/app/jcv-live-adapters/courses/releases/<sha>`，`current` 指向它。本票不另裝一份；下面 `codeRoot` 就填那個 `current`。HA 第一次安裝時也照 JC-120 的步驟建內容根，再跑 build。

2. **安裝設定** `$BASE/etc/site-install.json`（路徑換成實際絕對路徑；`mapRoot` 沒有核准快照前保持 `null`）：

   ```json
   {
     "version": 1,
     "codeRoot": "/Users/chenkuichen/app/jcv-live-adapters/courses/current",
     "contentRoot": "/Users/chenkuichen/app/jcv-live/courses",
     "publicRoot": "/Users/chenkuichen/app/jcv-course-site/public",
     "runtimeRoot": "/Users/chenkuichen/app/jcv-course-site/runtime",
     "stateRoot": "/Users/chenkuichen/app/jcv-course-site/state",
     "secretsDir": "/Users/chenkuichen/app/jcv-course-site/secrets",
     "logsDir": "/Users/chenkuichen/app/jcv-course-site/logs",
     "node": "/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin/node",
     "mapRoot": null,
     "forwardedProto": "https",
     "allowedHosts": ["mac-mini.taila0e378.ts.net", "127.0.0.1:18201"]
   }
   ```

3. **秘密**（產生後直接寫檔，不顯示）。兩個遊戲沿用舊正式機做法，共用同一個 `HOST_TOKEN`：

   ```sh
   umask 077; S="$BASE/secrets"
   T=$("$NODE" -e 'process.stdout.write(require("crypto").randomBytes(24).toString("base64url"))')
   printf 'HOST_TOKEN=%s\n' "$T" > "$S/game-929.env"; cp "$S/game-929.env" "$S/game-929-v2.env"; unset T
   cp ~/app/jcv-live/courses/lecture/新手投資講座/presenter-sync/notes-private.json "$BASE/private/notes.json"
   I=$("$NODE" -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64url"))')
   printf 'PRESENTER_INVITE=%s\nNOTES_FILE=%s\n' "$I" "$BASE/private/notes.json" > "$S/presenter-sync.env"; unset I
   chmod 600 "$S"/*.env "$BASE/private/notes.json"
   ```

   講稿來源若 JC-120 內容根尚未建好，改從已合併 SHA `git show "$SHA:lecture/新手投資講座/presenter-sync/notes-private.json"` 導入同一檔；不要打開看內容。

4. **登入帳密**（每個 realm 一組；密碼 12 字以上，從 stdin 讀，不回顯）：

   ```sh
   CODE=~/app/jcv-live-adapters/courses/current; TOOL="$CODE/scripts/course-live/site/site-tool.mjs"; CFG="$BASE/etc/site-install.json"
   for realm in presenter host industry-map; do
     read -rs -p "$realm 密碼：" P; echo; printf '%s\n' "$P" | "$NODE" "$TOOL" credential --config "$CFG" --realm "$realm" --user teacher; unset P
   done
   ```

   帳密交給本人存私人備忘錄。`presenter` 給講者筆電與平板；`host` 給一支筆主持台；`industry-map` 給地圖（快照接上前用不到）。

5. **遊戲／翻頁執行版**（換新 QR 與網址；repo 原件不動）：

   ```sh
   "$NODE" "$TOOL" runtime --config "$CFG" --source-sha "$SHA"
   ```

   輸出的 `report` 應看到 `join-qr.svg: regenerated`、`projection.html.display: 1`、`presenter-sync/deck.html` 的 `gameQr: 1`、`afterClassPlaceholder: 1`、`pendingLinks: 1`（第 44 頁課後 QR 未核准，換成文字圖）。若已有盤面，`compatChecked` 列出試開過的服務；回 `state_incompatible` 見下面「盤面不相容」。

6. **第一次發布教材**：只能經 Ops 連接器的 `publish`（Ops 持全域鎖的那條路）。直接呼叫 adapter 或 `site-tool.mjs op` 發布一律回 `not_via_ops_lock`，不切版。
   - 在連接器先 `build` `student-pages`、`materials-920`，再 `publish` `course-public`。Ops 與 P4 依「Ops→P4 publish 可信交接 v1」交接鎖；Ops 回 `busy_try_later` 表示另一個修改／建置／發布正在進行，稍後再試，什麼都沒做。
   - P4 驗鎖用的路徑從受信 `site-install.json` 的 `opsLockPath` 讀取（預設 `/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock`，須與 Ops 設定的 `state_dir/locks/global.lock` 一致）；`site-install.json` 的 `python` 要填絕對路徑（預設 `/usr/bin/python3`）。
   - publish 成功的回覆帶 `release_id`（這次發布產生的版號），請記進收據。回 `missing_build`／`build_rejected`／`build_mismatch`／`rebuild_required` 表示成品不合，舊版照常；重新 build 後再 publish，不要改讀舊頁。
   - build 仍可直接跑（不切版）：

   ```sh
   for t in student-pages materials-920; do
     printf '{"version":1,"op":"build","target":"%s","content_root":"%s"}' "$t" ~/app/jcv-live/courses | JCV_COURSE_SITE_CONFIG="$CFG" /usr/bin/python3 "$CODE/live-edit/adapter.py"
   done
   ```

7. **launchd**：

   ```sh
   "$NODE" "$TOOL" launchd --config "$CFG" --out "$BASE/etc/launchd"
   for u in gateway game-929 game-929-v2 pen-game presenter-sync; do
     plutil -lint "$BASE/etc/launchd/tw.jcv.course-site.$u.plist" &&
     cp "$BASE/etc/launchd/tw.jcv.course-site.$u.plist" ~/Library/LaunchAgents/ &&
     launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/tw.jcv.course-site.$u.plist
   done
   ```

## 健康讀回

```sh
"$NODE" "$TOOL" health --config "$CFG"     # 全部 ok:true 才算過；只讀，不加入遊戲、不按主持動作
"$NODE" "$TOOL" status --config "$CFG"     # public／runtime 的 current 與 previous
for u in gateway game-929 game-929-v2 pen-game presenter-sync; do launchctl print "gui/$(id -u)/tw.jcv.course-site.$u" | grep -E '^\s*(state|pid) ='; done
/usr/sbin/lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(18201|8793|8794|8797|8798) '   # 每列都必須是 127.0.0.1
```

`health` 的期望值：教材（含 ASCII 招生 PDF）、兩個遊戲頁與 `api/state`、v2 `join-qr.svg`、`/invest-class/api/pen-game/state` 回 200；`after-class-929.html` 回 404（未核准）；presenter `api/state` 匿名 403；`deck.html`、`pen-game-control.html`、`/invest-class/api/pen-game/control`、`/industry-map/` 匿名 401；根層 `/api/pen-game/*`、`/mcp/x`、traversal、私人講稿、`notes-private.json` 回 404。探針只打課程入口 18201，不碰其他服務。

Ops 把 18200 接好、Funnel 443 開好後，HA 從 tailnet 外（手機行動網路）再讀一次：

```sh
O=https://mac-mini.taila0e378.ts.net
for p in /invest-class/materials/course-hub.html /invest-class/game-929/real-v2/player.html /invest-class/game-929/real-v2/api/state /invest-class/api/pen-game/state /invest-class/materials/brochure-2026-09-20.pdf /invest-class/presenter-sync/deck.html /industry-map/ /api/pen-game/state /invest-class/game-929/real-v2/host.html /; do
  printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' "$O$p")" "$p"
done   # 期望 200 200 200 200 200 401 404 404 404 404（地圖外層 closed、主持頁不上公網）
```

## 課堂入口（私下交付，不寫進收據）

- 學生 QR：投影頁 `…/real-v2/projection.html` 上的動態 QR；或用 `qr` 產生的 `site-output/qr/game-929-v2-player.png`。都指向 `https://mac-mini.taila0e378.ts.net/invest-class/game-929/real-v2/player.html`。
- 主持：主持頁不上公網。在 mac-mini 本機開 `http://127.0.0.1:18201/invest-class/game-929/real-v2/host.html#token=<HOST_TOKEN>`（Host 必須是 `127.0.0.1:18201`，已在 `allowedHosts`）。要從教室筆電開，另走受限的內部連線（例如 SSH 轉 18201），不要把它加進 Ops 外層。
- 講者筆電：`…/invest-class/presenter-sync/deck.html#room=<43 字>&key=<43 字>&invite=<PRESENTER_INVITE>`；平板：`…/notes.html#room=<同>&key=<同>`。room／key 各用 32 random bytes base64url 先產好存私人備忘錄。開頁會先跳 `jcv-presenter` 登入。

## 更新

- **教材**：連接器改內容根（每次修改都會 commit）後，先對受影響的目標 `build`，再經連接器 `publish`（只有這條路能切版，成功回 `release_id`）。publish 只發布「成品收據的 `source_commit` 等於內容根目前 `HEAD`」的版本：
  - 回 `rebuild_required`：有目標沒重建，或重建失敗只剩舊成品。`"$NODE" "$TOOL" status --config "$CFG"` 的 `lastPublish.rebuildTargets` 列出要重建的目標；重建成功後再 publish。
  - 回 `source_uncommitted`：`lecture/` 有沒 commit 的改動；回 `source_changed`：發布途中來源又變了。都不切換。
  - 失敗時舊版照常服務、回退目標不變。
- **遊戲程式、題目或講者 deck**：屬程式變更，走 repo PR。合併後照 JC-120 重新 install，再跑第 5 步 `runtime`。`runtime` 會先用新版程式對現有盤面的副本試開每個服務：
  - 回 `ok:true` 才 `launchctl kickstart -k gui/$(id -u)/tw.jcv.course-site.<unit>` 讓服務載入新版。
  - 回 `state_incompatible`：新版沒有切換，舊執行版照常服務，盤面檔一個字都沒動。**不要直接重啟、不要清盤。** 見下節。

### 盤面不相容

常見原因是改了已經玩過的輪次（例如一支筆第 1 輪的消息文字）。輸出的 `incompatible` 會寫是哪個服務。處理方式擇一：

1. 等這場結束，由主持台「重新開局」（這是主持的課堂操作），再重跑 `runtime`。
2. 這場資料要留：先 `launchctl bootout "gui/$(id -u)/tw.jcv.course-site.<unit>"` 停該服務，把盤面檔改名保存（例如 `mv "$BASE/state/pen-game/state.json" "$BASE/state/pen-game/state.<日期>.json"`），重跑 `runtime`，再 `launchctl bootstrap` 該服務；新盤面從頭開始。
3. 不急著換題目：什麼都不做，舊版繼續服務。

## 回退

| 情況 | 做法 | 狀態 |
| --- | --- | --- |
| 教材改壞（內容回退） | 在連接器用內容 git 把來源恢復到目標版本（`history` 找步驟、`undo` 或以新 commit 恢復，保留歷史），重新 `build`，再經連接器 `publish`，記下新的 `release_id` 並讀回頁面。git 恢復本身不改公開網站；`site-tool.mjs rollback --root public` 已停用（回 `not_via_ops_lock`） | 不動 |
| 執行版（QR、deck、遊戲程式）有問題（遊戲維運回退，和教材回退無關）。**上課中不回退；要回退先停遊戲寫入**（主持暫停、`launchctl bootout` 受影響的服務），再跑 | `"$NODE" "$TOOL" rollback --config "$CFG" --root runtime`。它會先用舊版試開現有盤面：回 `ok:true` 才 kickstart 受影響的服務；回 `state_incompatible` 表示新版題目已寫進盤面、舊版載不進，**沒有回退**，現行版照常，處理方式同「盤面不相容」 | 不動 |
| 程式版本有問題 | 照 JC-120 把 `~/app/jcv-live-adapters/courses/current` 換回前一版，重做第 5 步（會再試開盤面）並 kickstart | 不動 |
| 只停本票服務 | `for u in gateway game-929 game-929-v2 pen-game presenter-sync; do launchctl bootout "gui/$(id -u)/tw.jcv.course-site.$u"; done`；Ops 移除課程路由 | 保留 |

`rollback --root runtime` 不帶 `--to` 時回到 `previous` 指的版本，完成後 `current`／`previous` 對調。`status` 回報實際服務中的版號；若 `pendingSwitch: true`，代表上次切換沒完成、仍服務舊版，下一次 publish 或 rollback 會先自動還原，也可以直接再跑一次 rollback／publish。回退後請用 `curl` 讀一頁核對內容（例：`curl -s -H 'Host: 127.0.0.1:18201' http://127.0.0.1:18201/invest-class/materials/course-hub.html | head`）。清空遊戲盤面是主持台「重新開局」，不是回退。不要用 `tailscale serve reset`；Funnel 443 的開關照 Ops 的收據。

## 已知風險（HA 12/3 裁決不修程式）

- **連續兩次磁碟寫入失敗**：切版時刪掉切換日誌後目錄落盤失敗，緊接著補寫日誌也失敗，會回 `switch_incomplete`，學生可能已看到新版，而且沒有可讀的切換紀錄。單次落盤失敗已有隔離收據證明回報與指標一致。遇到 `switch_incomplete`：先 `status` 讀實際版號並用 `curl` 讀頁面核對，再經連接器重新 publish 想要的版本。
- **上課中回退執行版**：相容檢查到重啟之間玩家又寫入，舊版可能起不來。規則：上課中不回退；要回退先停遊戲寫入。

## 現場項（開發端沒驗，HA／本人補登）

- 真手機掃投影 QR 與紙本 QR、多支手機同時玩一場（課堂人數，免壓測）。開發端只用 Playwright 兩個隔離瀏覽器身分驗過，不等於兩支手機。
- Funnel 443 外網、行動網路下的 HTTPS 與 Host。
- mac-mini 重開機後 5 個服務自己起來：這些是 LaunchAgent，要該帳號已登入（自動登入）；不是的話改用 LaunchDaemon＋`UserName`，另案處理。
- 一支筆主持台在 Safari／Chrome 的 Basic 登入（頁面在 `/invest-class/materials/`、API 在 `/invest-class/api/pen-game/`，目錄不同，瀏覽器可能多跳一次登入）。12/19 不用一支筆。
- 地圖：要等 HA／Ops 提供已核准的只讀快照目錄，再設 `mapRoot` 並重啟 gateway。
- 12/18 真機彩排、12/19 上課。

收據請寫 `tools/prod-requests/`：公開網址、5 個 launchd 名稱、`health` 結果、外網讀回、手機實測、回退方式。不含任何秘密或講者連結。
