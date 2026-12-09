# 課程公開站：HA 安裝、健康讀回與回退

給 mac-mini 上有正式部署權限的執行者。五個服務 12/3 已安裝並搬到 SSD，正式結果記在 `/Volumes/JCV-Projects/tools/prod-requests/jcv-courses-JC-121-public-site.md`；本檔路徑是現役 SSD 布局（12/9 讀回：`site-install.json` 仍在 `~/app/jcv-course-site/etc/`，Ops 全域鎖仍在 `~/.local/state/jcv-live-edit/locks/`）。**W2-2（v2 #1）換版後，`site-install.json`、`opsLockPath`、工具鏈與 ops-app 環境白名單改以專案根目錄 [DEPLOY.md](../../../DEPLOY.md) 與 [ops-app-w2-2-proposal.md](ops-app-w2-2-proposal.md) 為準**，本檔「位置」表的內碟項目屆時照 DEPLOY.md 改。開發端沒有在正式位置安裝或啟動任何東西。

- **不要在 12/4 15:00–16:30（台北）做**：那段是 Podcast EP78 驗收，不重啟服務、不跑重工作。
- 公開入口是 Ops 的 Funnel 443 → `127.0.0.1:18200`，由 Ops／HA 開關。本檔只裝課程自己的 5 個 launchd 服務；不綁 18200，不動、不探測 18080、18081、3000、8088、8443（Q002），也不碰 Podcast、IMAP、PD。
- 任何指令都不要把 `HOST_TOKEN`、`PRESENTER_INVITE`、登入密碼、講者連結印到終端記錄、收據或對話。

## 位置（12/3 起的現役 SSD 布局）

12/3 HA 已把 repo 內容、受信程式和站台的發布／執行狀態搬到 SSD（收據：`/Volumes/JCV-Projects/tools/prod-requests/jcv-courses-JC-121-public-site.md`「12/3 路徑已搬到 SSD」）。宿主設定、秘密、私人講稿和 Ops 的鎖留在內碟。下面的指令一律用這幾個變數：

```sh
LE=/Volumes/JCV-Projects/runtime/live-edit
CODE=$LE/course-adapters/courses/current     # 受信程式（JC-120 install 的 current）
CONTENT=$LE/content/courses                  # 正式內容根（JC-120）
SITE=$LE/course-site                         # 發布根、執行版、盤面、日誌、產生的 plist
HOSTCFG=/Users/chenkuichen/app/jcv-course-site   # 內碟：只放 etc/、secrets/、private/，不放 repo 內容
CFG=$HOSTCFG/etc/site-install.json
NODE=/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin/node
TOOL=$CODE/scripts/course-live/site/site-tool.mjs
```

| 類別 | 用途 | 路徑 | 權限 |
| --- | --- | --- | --- |
| 受信程式（SSD） | JC-120 安裝的已審 repo SHA，連接器不可寫 | `$CODE`（指向 `$LE/course-adapters/courses/releases/<sha>`） | 一般 |
| 正式內容（SSD） | 正式內容根，獨立 Git、分支 `live` | `$CONTENT` | 由 JC-120／Ops 管 |
| 站台發布（SSD） | 公開教材發布根 | `$SITE/public/`（`releases/<id>/`、`current`、`state.json`） | 0755 |
| 站台執行（SSD） | 遊戲／翻頁執行版 | `$SITE/runtime/`（同上結構） | 0755 |
| 站台執行（SSD） | 遊戲／翻頁盤面 | `$SITE/state/{stock-game-929,pen-game,presenter-sync}/` | 0700（SSD 的 Owners 停用，mode 不擋其他帳號，見下） |
| 站台執行（SSD） | 日誌 | `$SITE/logs/<unit>.log` | 一般 |
| 站台執行（SSD） | `launchd` 子命令產生的 plist | `$SITE/etc/launchd/` | 一般 |
| 宿主設定（內碟） | 安裝設定 | `$CFG` | 0644 |
| 秘密（內碟） | `game-929.env`、`game-929-v2.env`、`presenter-sync.env`、`credentials.json` | `$HOSTCFG/secrets/` | 目錄 0700、檔 0600 |
| 秘密（內碟） | 私人講稿 | `$HOSTCFG/private/notes.json` | 0700／0600 |

### 仍應出現的內碟路徑與理由

這些不是 repo 內容，留在內碟是刻意的；文件與 plist 裡看到它們不算漏搬：

| 路徑 | 理由 |
| --- | --- |
| `~/app/jcv-course-site/etc/site-install.json` | Ops 呼叫課程 adapter 時沒有傳 `JCV_COURSE_SITE_CONFIG`，`scripts/course-live/site/adapter.py` 會讀寫死的預設路徑 `~/app/jcv-course-site/etc/site-install.json`。程式已由 W2-2（v2 #1）改成可傳 `JCV_COURSE_SITE_CONFIG`、預設改指 SSD；換版照 DEPLOY.md，換版前仍是這個路徑。 |
| `~/app/jcv-course-site/secrets/`、`~/app/jcv-course-site/private/` | 秘密與私人講稿。SSD 的 Owners 停用，檔案 mode 擋不住其他帳號，所以留內碟。 |
| `~/.local/state/jcv-live-edit/locks/global.lock` | Ops 全域鎖。W2-2 前的 P4 驗鎖用固定常數；W2-2 版改讀 `site-install.json` 的 `opsLockPath`，兩邊要指同一個檔。 |
| `~/.config/jcv-live-edit/` | Ops 設定與 MCP token 檔，Ops 擁有，只記路徑不讀值。 |
| `~/Library/LaunchAgents/tw.jcv.course-site.*.plist` | launchd 只從這裡載入 LaunchAgent；內容裡的程式、日誌和工作目錄都指 SSD，`--config` 指內碟的 `$CFG`。 |
| `/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin/node`、`/usr/bin/python3` | 工具鏈，不是 repo 內容。 |
| `~/.cache/jcv-live/courses-build`、`~/Library/Caches/ms-playwright` | JC-120 build 的預設暫存與瀏覽器（`runtime.json` 沒寫 `scratch`／`playwright_browsers` 時才用）。sandbox 建完就刪，只留 `logs/` 原始紀錄。實際值以 `$CODE/live-edit/runtime.json` 為準，見 `docs/ops/course-live-content/README.md`。 |

開發 worktree（`/Volumes/JCV-Projects/app/.worktrees/…`）和主 checkout 都不是正式根；它們只當 `install`／`init` 的 Git 來源。

五個 launchd 名稱：`tw.jcv.course-site.gateway`（127.0.0.1:18201）、`tw.jcv.course-site.game-929`（8794）、`tw.jcv.course-site.game-929-v2`（8797）、`tw.jcv.course-site.pen-game`（8793）、`tw.jcv.course-site.presenter-sync`（8798）。全部只聽 127.0.0.1。

## 安裝

**現役已安裝（12/3）。** 第 2–4 步只給全新安裝用；現役機器重跑會覆寫 `HOST_TOKEN`、邀請碼、講稿副本和帳密，不要做。換程式版本只做第 1、5 步（見「更新」）。

先設上面「位置」的變數，再：

```sh
SHA=<助理給的已合併 SHA>
mkdir -p "$SITE"/{etc/launchd,public,runtime,logs} "$HOSTCFG/etc"
mkdir -m 700 -p "$SITE/state" "$HOSTCFG"/{secrets,private}
```

1. **受信程式**：沿用 JC-120 的安裝（`live_root.py install --dest $LE/course-adapters/courses`，見 `docs/ops/course-live-content/README.md`），它把已審 SHA 的 `scripts/course-live/`（含本票 `site/`）、遊戲與翻頁程式裝到 `$LE/course-adapters/courses/releases/<sha>`，`current`（即 `$CODE`）指向它。本票不另裝一份；下面 `codeRoot` 就填 `$CODE`。HA 第一次安裝時也照 JC-120 的步驟在 `$CONTENT` 建內容根，再跑 build。

2. **安裝設定** `$CFG`（JSON 不展開 `~` 與變數，一律寫絕對路徑；`mapRoot` 沒有核准快照前保持 `null`）：

   ```json
   {
     "version": 1,
     "codeRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current",
     "contentRoot": "/Volumes/JCV-Projects/runtime/live-edit/content/courses",
     "publicRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-site/public",
     "runtimeRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-site/runtime",
     "stateRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-site/state",
     "secretsDir": "/Users/chenkuichen/app/jcv-course-site/secrets",
     "logsDir": "/Volumes/JCV-Projects/runtime/live-edit/course-site/logs",
     "node": "/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin/node",
     "mapRoot": null,
     "forwardedProto": "https",
     "allowedHosts": ["mac-mini.taila0e378.ts.net", "127.0.0.1:18201"]
   }
   ```

   程式載入時會擋：各根必須是正規化的絕對路徑、彼此不互相包含、受信程式與內容根分開。`contentRoot` 要和 Ops 設定裡的 courses `content_root` 一字不差，否則 publish 回 `content_root_mismatch`。

3. **秘密**（產生後直接寫檔，不顯示）。兩個遊戲沿用舊正式機做法，共用同一個 `HOST_TOKEN`：

   ```sh
   umask 077; S="$HOSTCFG/secrets"
   T=$("$NODE" -e 'process.stdout.write(require("crypto").randomBytes(24).toString("base64url"))')
   printf 'HOST_TOKEN=%s\n' "$T" > "$S/game-929.env"; cp "$S/game-929.env" "$S/game-929-v2.env"; unset T
   cp "$CONTENT/lecture/新手投資講座/presenter-sync/notes-private.json" "$HOSTCFG/private/notes.json"
   I=$("$NODE" -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64url"))')
   printf 'PRESENTER_INVITE=%s\nNOTES_FILE=%s\n' "$I" "$HOSTCFG/private/notes.json" > "$S/presenter-sync.env"; unset I
   chmod 600 "$S"/*.env "$HOSTCFG/private/notes.json"
   ```

   講稿來源若 JC-120 內容根尚未建好，改從舊私有庫的已合併 SHA 直接導到受保護的目的檔（12/9 起主 checkout 是公開的 jcv-courses-v2，沒有 `notes-private.json`；要用舊私有 clone `jcv-courses.bak-private-20261209`）（zsh 要寫 `${SHA}:`，`"$SHA:lecture…"` 的 `:l` 會被當成變數修飾字）：

   ```sh
   ( umask 077; set -o pipefail
     git -C /Volumes/JCV-Projects/app/jcv-courses.bak-private-20261209 show "${SHA}:lecture/新手投資講座/presenter-sync/notes-private.json" > "$HOSTCFG/private/notes.json" ) &&
   chmod 600 "$HOSTCFG/private/notes.json" && echo NOTES_OK || echo "STOP：講稿沒導入"
   ```

   不要單跑 `git show` 或用 `cat`／`head` 檢查，會把私稿印到終端；只看 `NOTES_OK` 與檔案大小。

4. **登入帳密**（每個 realm 一組；密碼 12 字以上，從 stdin 讀，不回顯）：

   ```sh
   for realm in presenter host industry-map; do
     read -rs -p "$realm 密碼：" P; echo; printf '%s\n' "$P" | "$NODE" "$TOOL" credential --config "$CFG" --realm "$realm" --user teacher; unset P
   done
   ```

   帳密交給本人存私人備忘錄。`presenter` 給講者筆電與平板；`host` 給一支筆主持台；地圖（12/9 本人裁示起）直接用 `presenter` 或 `host` 的帳密登入，同一份 `credentials.json`；`industry-map` realm 不再用於地圖，可以不設。

5. **遊戲／翻頁執行版**（換新 QR 與網址；repo 原件不動）。`--source-sha` 只是寫進發行清單的來源標籤，不會選程式檔；程式一律取 `$CODE` 實際指到的版本。所以先核連結與 `installed_from`，兩者都是這個 SHA 才打包。全新安裝與現役更新都要在同一個 shell 先跑 JC-120 的 `course_install`（`docs/ops/course-live-content/README.md`），下面最後一段先核這個 shell 有沒有 `INSTALLED_SHA=$SHA`，沒有就不打包：

   ```sh
   course_runtime() {   # $1＝要打包的程式 SHA（更新用 ${SHA}，程式回退用 ${OLD_SHA}）
     local sha=$1 rc
     [ "$(readlink "$CODE")" = "$LE/course-adapters/courses/releases/$sha" ] &&
     python3 -c 'import json,sys;sys.exit(json.load(open(sys.argv[1])).get("installed_from")!=sys.argv[2])' "$CODE/live-edit/runtime.json" "$sha" ||
       { echo "STOP(連結)：$CODE 不是 ${sha}，沒有執行 runtime"; return 30; }
     "$NODE" "$TOOL" runtime --config "$CFG" --source-sha "$sha"; rc=$?
     [ "$rc" -eq 0 ] ||
       { echo "STOP(runtime)：runtime exit=${rc}；state_incompatible 見「盤面不相容」，舊執行版照常"; return 31; }
     echo "RUNTIME_OK $sha"
   }
   if [ "${INSTALLED_SHA:-}" = "$SHA" ]; then course_runtime "$SHA"
   else echo "STOP(安裝)：這個 shell 沒有 $SHA 的 INSTALL_OK，不建執行版"; false; fi
   ```

   `STOP(連結)` 表示程式版本沒對上，`runtime` 根本沒跑；`STOP(runtime)` 表示連結正確、是 `runtime` 自己失敗或拒絕。

   輸出的 `report` 應看到 `join-qr.svg: regenerated`、`projection.html.display: 1`、`presenter-sync/deck.html` 的 `gameQr: 1`、`afterClassPlaceholder: 1`、`pendingLinks: 1`（第 44 頁課後 QR 未核准，換成文字圖）。若已有盤面，`compatChecked` 列出試開過的服務；回 `state_incompatible` 見下面「盤面不相容」。

6. **第一次發布教材**：只能經 Ops 連接器的 `publish`（Ops 持全域鎖的那條路）。直接呼叫 adapter 或 `site-tool.mjs op` 發布一律回 `not_via_ops_lock`，不切版。
   - 在連接器先 `build` `student-pages`、`materials-920`，再 `publish` `course-public`。Ops 與 P4 依「Ops→P4 publish 可信交接 v1」交接鎖；Ops 回 `busy_try_later` 表示另一個修改／建置／發布正在進行，稍後再試，什麼都沒做。
   - W2-2 版 P4 驗鎖用的路徑從受信 `site-install.json` 的 `opsLockPath` 讀取（預設 `/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock`，須與 Ops 設定的 `state_dir/locks/global.lock` 一致；換版前仍是固定常數 `~/.local/state/jcv-live-edit/locks/global.lock`）；`site-install.json` 的 `python` 要填絕對路徑（預設 `/usr/bin/python3`）。
   - publish 成功的回覆帶 `release_id`（這次發布產生的版號），請記進收據。回 `missing_build`／`build_rejected`／`build_mismatch`／`rebuild_required` 表示成品不合，舊版照常；重新 build 後再 publish，不要改讀舊頁。
   - build 仍可直接跑（不切版）：

   ```sh
   for t in student-pages materials-920; do
     printf '{"version":1,"op":"build","target":"%s","content_root":"%s"}' "$t" "$CONTENT" | JCV_COURSE_SITE_CONFIG="$CFG" /usr/bin/python3 "$CODE/live-edit/adapter.py"
   done
   ```

7. **launchd**：

   ```sh
   "$NODE" "$TOOL" launchd --config "$CFG" --out "$SITE/etc/launchd"
   for u in gateway game-929 game-929-v2 pen-game presenter-sync; do
     plutil -lint "$SITE/etc/launchd/tw.jcv.course-site.$u.plist" &&
     cp "$SITE/etc/launchd/tw.jcv.course-site.$u.plist" ~/Library/LaunchAgents/ &&
     launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/tw.jcv.course-site.$u.plist
   done
   ```

## 健康讀回

```sh
"$NODE" "$TOOL" health --config "$CFG"     # 全部 ok:true 才算過；只讀，不加入遊戲、不按主持動作
"$NODE" "$TOOL" status --config "$CFG"     # public／runtime 的 current 與 previous
for u in gateway game-929 game-929-v2 pen-game presenter-sync; do launchctl print "gui/$(id -u)/tw.jcv.course-site.$u" | grep -E '^\s*(state|pid) ='; done
/usr/sbin/lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(18201|8793|8794|8797|8798) '   # 每列都必須是 127.0.0.1
for u in gateway game-929 game-929-v2 pen-game presenter-sync; do plutil -p ~/Library/LaunchAgents/tw.jcv.course-site.$u.plist | grep -E '=> "(/|--config)'; done
# 程式路徑要在 $LE/course-adapters/courses/current 底下，--config 是 ${CFG}；不應出現 ~/app/jcv-live-adapters 或 ~/app/jcv-live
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
- **CD-2 切換後（`cd.md`）**：程式變更合併、CI 綠後由 jcv-ops `cd_puller` 自動換版。切換後**不要再跑下面的 `course_install`**：它會把舊 `$CODE` 換回舊目錄，等於退回切換。要人工換版，照 `cd.md`「人工換版」。下面的流程只適用切換前。
- **遊戲程式、題目或講者 deck**：屬程式變更，走 repo PR。合併後在同一個 shell 先貼 JC-120 的 `course_install` 區塊（會執行安裝，要印 `INSTALL_OK`），再貼第 5 步 `course_runtime` 的定義（只貼函式本體，不貼最後的 if 段）和下面「服務重新載入與讀回」的函式定義，最後貼這段：`runtime` 會先用新版程式對現有盤面的副本試開每個服務：
  - 回 `RUNTIME_OK` 才 `kickstart -k` 讓服務載入新版（服務沒被 `bootout`、仍在 launchd 裡，`kickstart` 就夠），再用下面「服務重新載入與讀回」的 `course_readback` 讀回：

    ```sh
    course_update() {
      local u pid
      [ "${INSTALLED_SHA:-}" = "$SHA" ] || { echo "STOP(安裝)：這個 shell 沒有 $SHA 的 INSTALL_OK"; return 1; }
      RB_OLDPIDS=()
      for u in game-929 game-929-v2 pen-game presenter-sync; do pid=$(course_state "$u"); pid=${pid#loaded }; RB_OLDPIDS+=("$u=$pid"); done
      course_runtime "$SHA" || return
      for u in game-929 game-929-v2 pen-game presenter-sync; do
        launchctl kickstart -k "gui/$(id -u)/tw.jcv.course-site.$u" || { echo "STOP(kickstart)：$u"; return 32; }
      done
      course_readback "$(course_runtime_field current)" game-929 game-929-v2 pen-game presenter-sync
    }
    course_update
    ```
  - 回 `state_incompatible`：新版沒有切換，舊執行版照常服務，盤面檔一個字都沒動。**不要直接重啟、不要清盤。** 見下節。

### 盤面不相容

常見原因是改了已經玩過的輪次（例如一支筆第 1 輪的消息文字）。輸出的 `incompatible` 會寫是哪個服務。處理方式擇一：

1. 等這場結束，由主持台「重新開局」（這是主持的課堂操作），再重跑 `runtime`。
2. 這場資料要留：用下面「服務重新載入與讀回」的 `course_swap runtime <盤面檔>`（例：`course_swap runtime "$SITE/state/pen-game/state.json"`）。新版會換掉四個服務共用的 `runtime/current`，所以四個服務都會停下再載回。它先唯讀核原版、四個 plist 和四個服務的狀態，再停服務、把盤面檔加時間戳改名保存，然後重跑 `runtime`。成功就載回新版，新盤面從頭開始；被拒時把盤面檔改回原名、載回原版。兩種結果都會逐一讀回。
3. 不急著換題目：什麼都不做，舊版繼續服務。


### 服務重新載入與讀回

`bootout` 會把服務定義從 launchd 移除，之後 `kickstart` 叫不回來，一定要 `bootstrap`。凡是會停服務的執行版操作，只用下面兩個函式：

- `course_swap`：唯一會切版的函式，每次最多切一次，只切到前檢核過的版本。
- `course_restore <核定版號>`：只載回、讀回，不切版；可以用同一個版號重跑。

先在同一個 shell 貼這一段定義（只定義，不執行任何動作）。

`game-929`、`game-929-v2`、`pen-game`、`presenter-sync` 四個服務啟動時都從同一個 `runtime/current` 載入程式與檔案（`scripts/course-live/site/services.mjs`），整包切換時四個都要重載，所以函式固定處理這四個。`gateway` 讀 `publicRoot`，執行版切換不卸載它，只在 `course_restore` 時一併確認。

| 服務 | 埠 | 讀回這幾條（`health` 輸出裡的對應列） |
| --- | --- | --- |
| `gateway` | 18201 | `health` 整體 `ok: true` |
| `game-929` | 8794 | `/invest-class/game-929/player.html` 200、`/invest-class/game-929/api/state` 200 |
| `game-929-v2` | 8797 | `/invest-class/game-929/real-v2/player.html`、`…/real-v2/api/state`、`…/real-v2/join-qr.svg` 都 200 |
| `pen-game` | 8793 | `/invest-class/api/pen-game/state` 200 |
| `presenter-sync` | 8798 | `/invest-class/presenter-sync/api/state` 匿名 403 |

讀回對每個服務要求以下幾點全部成立：
- `runtime.current` 是核定版號。
- launchd 回報的 pid 就是該埠唯一的 LISTEN 行程，而且只聽 `127.0.0.1`。
- 卸載前記過舊 pid 的服務，新 pid 必須不同。
- 上表的探針通過。

服務本身不回報版號，這些條件一起成立才算新行程接手了原服務。翻頁的匿名 403 只證明服務有回應，不證明本人房間能翻頁。

```sh
LA=~/Library/LaunchAgents                                  # launchd 載入的 plist 目錄
RT_UNITS=(game-929 game-929-v2 pen-game presenter-sync)   # 共用 runtime/current 的四個服務；不要改

course_port() { case $1 in gateway) echo 18201;; game-929) echo 8794;; game-929-v2) echo 8797;; pen-game) echo 8793;; presenter-sync) echo 8798;; *) return 1;; esac; }

course_plist_ok() {   # $1＝服務。plist 要存在、格式正確，標籤、程式、參數、工作目錄、日誌都要等於 SSD 固定值
  local u=$1 P="$LA/tw.jcv.course-site.$1.plist"
  [ -f "$P" ] || { echo "STOP(plist)：缺 ${P}"; return 1; }
  plutil -lint "$P" >/dev/null 2>&1 || { echo "STOP(plist)：${P} 格式錯"; return 1; }
  if [ "$u" = gateway ]; then set -- "$NODE" "$CODE/scripts/course-live/site/gateway.mjs" --config "$CFG"
  else set -- "$NODE" "$CODE/scripts/course-live/site/services.mjs" "$u" --config "$CFG"; fi
  plutil -extract ProgramArguments json -o - "$P" 2>/dev/null |
    python3 -c 'import json,sys;sys.exit(json.load(sys.stdin)!=sys.argv[1:])' "$@" 2>/dev/null ||
    { echo "STOP(plist)：${u} 的 ProgramArguments 不是 SSD 固定路徑與參數"; return 1; }
  [ "$(plutil -extract Label raw -o - "$P" 2>/dev/null)" = "tw.jcv.course-site.$u" ] &&
  [ "$(plutil -extract WorkingDirectory raw -o - "$P" 2>/dev/null)" = "$SITE/state" ] &&
  [ "$(plutil -extract StandardOutPath raw -o - "$P" 2>/dev/null)" = "$SITE/logs/$u.log" ] &&
  [ "$(plutil -extract StandardErrorPath raw -o - "$P" 2>/dev/null)" = "$SITE/logs/$u.log" ] ||
    { echo "STOP(plist)：${u} 的標籤／工作目錄／日誌不符"; return 1; }
}

course_runtime_field() {   # $1＝current 或 previous。status 非零、切換未完成（pendingSwitch）或沒有值，都回非零
  local out
  out=$("$NODE" "$TOOL" status --config "$CFG" 2>/dev/null) || return 1
  printf '%s' "$out" |
    python3 -c 'import json,sys;r=json.load(sys.stdin)["runtime"];v=r.get(sys.argv[1]);sys.exit(1) if r.get("pendingSwitch") or not v else print(v)' "$1" 2>/dev/null
}

course_release_ok() {   # $1＝執行版號。唯讀：清單身分正確、四個服務的必要檔都在清單內，且每個列出的檔都在、不是連結、sha256 相符
  [ -n "$1" ] || return 1
  python3 - "$SITE/runtime" "$1" 2>/dev/null <<'PY'
import hashlib, json, os, re, sys
root, rid = sys.argv[1:3]
NEED = ["stock-game-929/server.mjs", "stock-game-929/v2-mode/server.mjs", "stock-game-929/v2-mode/scenario-v2.json",
        "stock-game-929/v2-mode/ohlc-2615-v2.json", "game-live/server.mjs", "game-live/rounds.json",
        "presenter-sync/server.mjs", "presenter-sync/deck.html", "presenter-sync/notes.html"]
if not re.fullmatch(r"[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}", rid): sys.exit(1)
d = os.path.join(root, "releases", rid)
if os.path.islink(d) or not os.path.isdir(d): sys.exit(1)
m = json.load(open(os.path.join(d, "release.json")))
if m.get("schema") != "jcv-course-site-release/1" or m.get("id") != rid or m.get("kind") != "runtime": sys.exit(1)
listed = {f["path"]: f["sha256"] for f in m["files"]}
if any(n not in listed for n in NEED): sys.exit(1)
for rel, digest in listed.items():
    p = os.path.join(d, rel)
    if os.path.islink(p) or not os.path.isfile(p) or hashlib.sha256(open(p, "rb").read()).hexdigest() != digest: sys.exit(1)
PY
}

course_state() {   # $1＝服務。印 loaded <pid>／stopped／unknown。只有 launchctl print 回 113（找不到服務）才算 stopped
  local out rc pid
  out=$(launchctl print "gui/$(id -u)/tw.jcv.course-site.$1" 2>&1); rc=$?
  case $rc in
    0)   pid=$(printf '%s\n' "$out" | awk '$1 == "pid" && $2 == "=" {print $3; exit}')
         case $pid in ''|*[!0-9]*) echo unknown;; *) echo "loaded $pid";; esac ;;
    113) echo stopped ;;
    *)   echo unknown ;;
  esac
}

course_oldpid() { local e; for e in "${RB_OLDPIDS[@]}"; do [ "${e%%=*}" = "$1" ] && { echo "${e#*=}"; return 0; }; done; return 1; }

course_readback() {   # $1＝核定版號，其餘＝服務
  local want=$1 u st pid old port h; shift
  [ -n "$want" ] && [ "$(course_runtime_field current)" = "$want" ] || { echo "STOP(讀回)：runtime.current 不是 ${want:-空}"; return 1; }
  h=$("$NODE" "$TOOL" health --config "$CFG")   # 整體可能因無關頁面回非零，只看下面各服務的列
  for u in "$@"; do
    st=$(course_state "$u"); pid=${st#loaded }
    [ "$st" != "$pid" ] || { echo "STOP(讀回)：${u} 狀態 ${st}"; return 1; }
    old=$(course_oldpid "$u")
    [ -z "$old" ] || [ "$pid" != "$old" ] || { echo "STOP(讀回)：${u} 還是舊行程 ${old}"; return 1; }
    port=$(course_port "$u")
    lsof -nP -iTCP:"$port" -sTCP:LISTEN -Fpn 2>/dev/null |
      awk -v pid="$pid" -v addr="127.0.0.1:$port" '/^p/{p=substr($0,2)} /^n/{n++; if (p != pid || substr($0,2) != addr) bad=1} END{exit (n == 0 || bad)}' ||
      { echo "STOP(讀回)：${u} 的 ${port} 不是只由 pid ${pid} 在 127.0.0.1 監聽"; return 1; }
    printf '%s' "$h" | python3 -c '
import json,sys
R={"game-929":["/invest-class/game-929/player.html","/invest-class/game-929/api/state"],
   "game-929-v2":["/invest-class/game-929/real-v2/player.html","/invest-class/game-929/real-v2/api/state","/invest-class/game-929/real-v2/join-qr.svg"],
   "pen-game":["/invest-class/api/pen-game/state"],"presenter-sync":["/invest-class/presenter-sync/api/state"],"gateway":None}
d=json.load(sys.stdin);need=R[sys.argv[1]];rows={r["route"]:r["ok"] for r in d["results"]}
sys.exit(not (d["ok"] if need is None else all(rows.get(x) for x in need)))' "$u" 2>/dev/null ||
      { echo "STOP(讀回)：${u} 的 health 列不符"; return 1; }
  done
  echo "READBACK_OK ${want} $*"
}

course_restore() {   # $1＝核定版號。只載回確定未載入的服務、不切版；可用同一版號重跑
  local want=$1 u st ok=1 report=
  [ -n "$want" ] && [ "$(course_runtime_field current)" = "$want" ] && course_release_ok "$want" ||
    { echo "STOP(版本)：runtime.current 不是 ${want:-空}、切換未完成或版本不完整；不載入任何服務"; return 70; }
  for u in gateway "${RT_UNITS[@]}"; do
    st=$(course_state "$u")
    case $st in
      loaded*) report="$report $u=已載入" ;;
      stopped) if course_plist_ok "$u" && launchctl bootstrap "gui/$(id -u)" "$LA/tw.jcv.course-site.$u.plist"; then report="$report $u=已載入(本次)"
               else report="$report $u=載入失敗"; ok=; fi ;;
      *)       report="$report $u=查不到(未動)"; ok= ;;
    esac
  done
  echo "RESTORE_STATE ${want}:${report}"
  [ -n "$ok" ] || { echo "STOP(未全載回)：先排除上面失敗或查不到的服務，再跑 course_restore ${want}（不會切版）"; return 71; }
  course_readback "$want" gateway "${RT_UNITS[@]}" || return 72
  echo "RESTORE_OK ${want}"
}

course_swap() {   # $1＝rollback（執行版回退）或 runtime（盤面不相容第 2 條，$2＝要改名保存的盤面檔）
  local kind=$1 stash=$2 moved= out= sw u e st n_load=0 n_stop=0 want down saved
  down=(); saved=(); RB_PREV=; RB_OLDPIDS=()
  # 1. 前檢（唯讀）：版本、plist、四個服務都在跑或都確定停止。任一不符就什麼都不做
  RB_ORIG=$(course_runtime_field current) && course_release_ok "$RB_ORIG" ||
    { echo "STOP(前檢)：status 失敗、切換未完成，或原版不完整；什麼都沒做"; return 50; }
  case $kind in
    rollback) RB_PREV=$(course_runtime_field previous) && course_release_ok "$RB_PREV" ||
                { echo "STOP(前檢)：沒有 previous，或 previous 不完整；什麼都沒做"; return 51; } ;;
    runtime)  [ -f "$stash" ] || { echo "STOP(前檢)：盤面檔 ${stash} 不存在；什麼都沒做"; return 51; } ;;
    *)        echo "STOP：kind 只能是 rollback 或 runtime"; return 51 ;;
  esac
  for u in "${RT_UNITS[@]}"; do
    course_plist_ok "$u" || { echo "STOP(前檢)：什麼都沒做"; return 52; }
    st=$(course_state "$u")
    case $st in
      loaded*) n_load=$((n_load+1)); RB_OLDPIDS+=("$u=${st#loaded }") ;;
      stopped) n_stop=$((n_stop+1)) ;;
      *)       echo "STOP(前檢)：${u} 查不到狀態；什麼都沒做"; return 52 ;;
    esac
  done
  [ "$n_load" -eq 4 ] || [ "$n_stop" -eq 4 ] ||
    { echo "STOP(前檢)：四個服務有的在跑、有的停了；什麼都沒做。只要載回現行版就用 course_restore ${RB_ORIG}"; return 52; }
  echo "PREFLIGHT_OK current=${RB_ORIG} previous=${RB_PREV:-} 在跑=${n_load} 停止=${n_stop}"
  # 2. 卸載（四個都在跑時）：一個失敗就停，不切版，載回原版
  sw=
  if [ "$n_load" -eq 4 ]; then
    for u in "${RT_UNITS[@]}"; do
      launchctl bootout "gui/$(id -u)/tw.jcv.course-site.$u" && down+=("$u") ||
        { echo "STOP(卸載)：${u} bootout 失敗；不切版，載回原版"; sw=98; break; }
    done
    saved=("${RB_OLDPIDS[@]}"); RB_OLDPIDS=()   # 只有真的卸載過的服務要求換 pid
    for u in "${down[@]}"; do for e in "${saved[@]}"; do [ "${e%%=*}" = "$u" ] && RB_OLDPIDS+=("$e"); done; done
  fi
  # 3. 切版（最多一次，只切到前檢核過的版本）
  if [ -z "$sw" ]; then
    if [ "$kind" = rollback ]; then
      out=$("$NODE" "$TOOL" rollback --config "$CFG" --root runtime --to "$RB_PREV"); sw=$?
    else
      moved="$stash.$(date +%Y%m%d-%H%M%S)"
      if mv "$stash" "$moved"; then
        out=$("$NODE" "$TOOL" runtime --config "$CFG" --source-sha "$(basename "$(readlink "$CODE")")"); sw=$?
        [ "$sw" -eq 0 ] || mv "$moved" "$stash" || { echo "STOP：盤面檔沒改回 ${stash}；服務保持現狀，不載入"; return 53; }
      else sw=97; fi
    fi
    printf '%s\n' "$out"
  fi
  # 4. 決定核定版號：切版成功＝工具回的版號（rollback 必須等於 previous），其他一律＝原版
  if [ "$sw" -eq 0 ]; then
    want=$(printf '%s' "$out" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("current") or d.get("runtime") or "")' 2>/dev/null)
    [ "$kind" != rollback ] || [ "$want" = "$RB_PREV" ] ||
      { echo "STOP(版本不明)：rollback 回 ${want:-空}，預期 ${RB_PREV}；不載入任何服務"; return 53; }
  else
    want=$RB_ORIG
  fi
  # 5. 載回與讀回（不再切版）
  course_restore "$want" || return
  case $sw in
    0)  echo "SWAP_OK ${kind} ${want}" ;;
    98) echo "SWAP_PARTIAL ${kind}：沒有切版，已恢復原版 ${want}"; return 58 ;;
    *)  echo "SWAP_REFUSED ${kind}：沒有切版，已恢復原版 ${want}（exit=${sw}）"; return 56 ;;
  esac
}
```

用法（先主持暫停、停遊戲寫入；上課中不做；操作期間不要跑其他 runtime 操作，例如更新或另一次回退）：

```sh
course_swap rollback           # 執行版回退：四個服務都在跑或都已停都可用；只切到前檢核過的 previous
# 盤面不相容第 2 條：course_swap runtime "$SITE/state/pen-game/state.json"
# 只要把現行版載回（部分載回失敗後續做、SSD 復原）：先記下 V=$(course_runtime_field current)，再 course_restore "$V"
```

**結果與退路**

| 回傳 | 意思 | 服務狀態 | 下一步 |
| --- | --- | --- | --- |
| 50–52 `STOP(前檢)` | status 失敗或 `pendingSwitch`；原版或 previous 不完整（清單身分、四個服務的必要檔、雜湊）；plist 不符；有服務查不到；四個服務有的在跑、有的停了 | 什麼都沒動 | 照訊息處理。混合狀態只要載回現行版就用 `course_restore` |
| 0 `SWAP_OK` | 只切到前檢核過的版本，四個服務都換了新 pid 並接手監聽 | 新版 | 記收據 |
| 56 `SWAP_REFUSED` | 工具拒絕（例如 `state_incompatible`）或盤面檔改名失敗，沒有切版 | 已載回原版並讀回 | 處理同「盤面不相容」 |
| 58 `SWAP_PARTIAL` | 卸載途中失敗，沒有切版 | 確定已卸載的服務載回原版，沒卸載的照常；都讀回 | 查 bootout 失敗原因 |
| 53 `STOP(版本不明)` | 工具回的版號不是 previous，或盤面檔沒改回 | 已卸載的服務保持停止，不載入 | 交操作者（見下） |
| 70 `STOP(版本)` | `course_restore` 時 `runtime.current` 不是核定版號、切換未完成或版本不完整 | 不載入任何服務 | 交操作者 |
| 71 `STOP(未全載回)` | 有服務載入失敗或查不到；其他確定未載入的服務已照常載入 | `RESTORE_STATE` 逐項列出 | 排除那個服務的原因後，用同一個版號重跑 `course_restore`（不會切版）；重跑仍是 71 就交操作者 |
| 72 | 載入了但讀回不過（pid 沒換、監聽者不是該 pid、探針不符） | 服務在跑但未證明是預期版本 | 交操作者 |

**交操作者**指：函式已停下，本 runbook 不再自動執行。把 `PREFLIGHT_OK`／`RESTORE_STATE` 那幾行、`RB_ORIG`、`RB_PREV`、核定版號交給有正式機權限、能逐項查 `launchctl print`／`lsof`、手上有 SSD 舊版的操作者處理。舊版都留在 `$SITE/runtime/releases/`，函式不刪版本、不二次切版、不重送。

`plist` 不符時不要載入，改用 `"$NODE" "$TOOL" launchd --config "$CFG" --out "$SITE/etc/launchd"` 重新產生，`plutil -lint` 後複製到 `$LA`，再跑一次 `course_plist_ok <服務>`。不要用 `/Volumes/JCV-Projects/.task-tmp/live-edit-move-20261203/plists-old/` 的舊 plist。教材頁（例如 `course-hub.html`）由 gateway 從 `publicRoot` 直接讀，不經這四個服務，不能拿來代驗執行版。

**已知限制（依 HA 裁決記錄，不擋）**
- 服務不回報自己載入的版號；用「`runtime.current` 是核定版號＋新 pid 是該埠唯一的監聽者」間接證明。
- `state_incompatible` 只能由工具在卸載後試開盤面時判斷，前檢無法唯讀預知；被拒時照上表載回原版。
- 「沒載入」只認 `launchctl print` 回 113；其他非零碼或輸出裡找不到 pid，一律算查不到並停下。macOS 改輸出格式或退出碼時要重核。
- 必要檔清單比照目前的 `runtime.mjs`／`services.mjs`；程式日後新增必要檔時，要同步更新 `course_release_ok`。
- `rollback --to` 保證只切到前檢核過的版本，但不阻止別人同時跑另一筆 runtime 操作；操作期間不要跑其他 runtime 操作。

## 回退

| 情況 | 做法 | 狀態 |
| --- | --- | --- |
| 教材改壞（內容回退） | 在連接器用內容 git 把來源恢復到目標版本（`history` 找步驟、`undo` 或以新 commit 恢復，保留歷史）。之後 `course-public` 會同時查兩份收據，所以 `student-pages` 和 `materials-920` **兩個都要**在這個新 HEAD 上重新 `build`，即使只改了其中一邊；兩個都回 `ok:true` 才經連接器 `publish`，記下新的 `release_id` 並讀回改過的那頁。只重建一個會回 `rebuild_required`，舊站照常。git 恢復本身不改公開網站；`site-tool.mjs rollback --root public` 已停用（回 `not_via_ops_lock`） | 不動 |
| 執行版（QR、deck、遊戲程式）有問題（遊戲維運回退，和教材回退無關）。**上課中不回退；要回退先停遊戲寫入**（主持暫停），操作期間不跑其他 runtime 操作 | `course_swap rollback`（見「服務重新載入與讀回」）。四個服務都在跑或都已停都可用；有的在跑、有的停了就不動。卸載前唯讀核原版與 previous（清單身分、四個服務的必要檔、雜湊）、plist 和狀態，任一不符就不動。用 `--to` 只切到核過的 previous；被拒或卸載中途失敗就載回原版。版本不明時保持停止，交操作者 | 四個 runtime 服務停機到載回完成 |
| 程式版本有問題 | 先設 `OLD_SHA=<要退回的已確認舊版 SHA>`（JC-120 install 輸出的 `previous` 最後一段），照 JC-120「退回」把 `$CODE` 指回 SSD 上的 `releases/$OLD_SHA`。再跑 `course_runtime "$OLD_SHA"`：它核連結與 `installed_from` 都是 `$OLD_SHA` 才打包，標籤就是 `$OLD_SHA`（不能沿用原本的 `$SHA`，否則會把舊程式記成新版）。回 `RUNTIME_OK` 才照「更新」的 `kickstart -k`＋`course_readback`；`STOP(runtime)` 就不重啟，處理同「盤面不相容」。上課中不做 | 不動 |
| SSD 布局本身有問題（路徑、權限、掛載） | 不先手動停服務。程式用 `$LE/course-adapters/courses/releases/<舊SHA>`（同上一列），教材只經 Ops publish（`rollback --root public` 已停用），內容根用 SSD 上改名保留的舊根。執行版要退就用 `course_swap rollback`。只要把現行版載回（服務因 SSD 問題停了）：先記下 `V=$(course_runtime_field current)`，再跑 `course_restore "$V"`。它核過版號、版本與 plist 才載入確定未載入的服務，gateway 也一起處理，不切版。不要手動裸跑 `rollback`、`bootout` 或 `bootstrap`。**不把 repo 或內容複製回內碟**：內碟舊副本 12/3 已刪；`/Volumes/JCV-Projects/.task-tmp/live-edit-move-20261203/plists-old/` 的舊 plist 指向 `~/app/...` 舊路徑，不可直接載入。上課中不回退 | 停 |
| 只停本票服務 | `for u in gateway game-929 game-929-v2 pen-game presenter-sync; do launchctl bootout "gui/$(id -u)/tw.jcv.course-site.$u"; done`；Ops 移除課程路由 | 保留 |

`rollback --root runtime` 不帶 `--to` 時回到 `previous` 指的版本，完成後 `current`／`previous` 對調。`status` 回報實際服務中的版號。執行版若 `pendingSwitch: true`（上次切換沒完成），本 runbook 一律視為版本不明：服務保持原狀或停止，不再跑 rollback，交 HA。工具在下一次 rollback／publish 開頭雖會自動還原，但要由 HA 判斷後再做。教材的 `pendingSwitch` 照 Ops publish 流程處理。教材回退後用 `curl` 讀改過的那頁核對內容（例：`curl -s -H 'Host: 127.0.0.1:18201' http://127.0.0.1:18201/invest-class/materials/course-hub.html | head`）；執行版回退照「服務重新載入與讀回」讀受影響服務，不能拿教材頁代驗。清空遊戲盤面是主持台「重新開局」，不是回退。不要用 `tailscale serve reset`；Funnel 443 的開關照 Ops 的收據。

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
