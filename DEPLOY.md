# W2-2 部署與驗證手冊（`jcv-courses` + `ops-app` SSD 對齊）

本手冊供 MacBook Home Assistant（HA）在 `mac-mini` 正式機執行，將課程公開站設定（`site-install.json`）、執行期快取（`scratch`、`ms-playwright`）、正式 Node／Python 工具鏈、以及 `ops-app` 環境白名單與無 AI 本機 CLI 完整對齊 SSD `/Volumes/JCV-Projects/runtime/`。

---

## 1. 變更總覽、前置依賴與排程窗禁忌

- **納入變更項目**：
  1. `jcv-courses`：預設 `site-install.json` 路徑與 `opsLockPath` 對齊 SSD；`live-edit/runtime.json`、`builder.py`、`live_root.py` 對齊 `_toolchains` Node、SSD `scratch` 與 `ms-playwright`；`LIVE-GUIDE.md` 與 `public-links.json` 校正。
  2. `ops-app`（提案 patch，見 [docs/ops/course-live-site/ops-app-w2-2-proposal.md](docs/ops/course-live-site/ops-app-w2-2-proposal.md) 與 [ops-app-w2-2.patch](docs/ops/course-live-site/patches/ops-app-w2-2.patch)）：`store.py` 新增 `adapter_env` 非秘密路徑白名單＋穩定 Python symlink 支援；`deploy.py` 新增無 AI 本機受鎖 CLI（`build`、`publish`、`qr`、`undo`）。
- **前置依賴**：
  - 須先完成 **W2-1**，確認 `/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node` 已建置且可用。
  - 若 `ops-app` 尚未納入 git，須在本手冊階段 A 先於 `mac-mini` 將 `/Volumes/JCV-Projects/runtime/live-edit/ops-app` 收進本地 git。
- **排程窗與操作禁忌**：
  - **避開時段**：Podcast 週三／週五放料窗、IMAP 平日 15:00–23:00 與 00:05 排程窗、以及課程彩排／上課時段。
  - **不新增 launchd 排程**（僅重產／重載既有的 7 支服務：`com.jcv.live-edit.{mcp,router}` 與 `tw.jcv.course-site.{gateway,game-929,game-929-v2,pen-game,presenter-sync}`）。
  - **不使用 `sudo`**；**不動 Tailscale Funnel 443 設定**；**不讀取、不印出任何憑證或 token 值**。

---

## 2. 前置檢查（唯讀、不印秘密）

在 `mac-mini` 依序執行以下唯讀檢查（每條單獨執行）：

1. **確認 SSD 與工具鏈就位**：
   ```sh
   /Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node -v
   /opt/homebrew/opt/python@3.14/bin/python3.14 --version
   ls -ld /Volumes/JCV-Projects/cache/ms-playwright /Volumes/JCV-Projects/runtime/live-edit/
   ```
   預期：Node 為 `v24.13.1`，Python 為 `3.14.x`，SSD 目錄存在。

2. **唯讀盤點舊 `site-install.json` 與 `~/.config/jcv-live-edit/{config,routes}.json` 的路徑與路由欄位**（只印非秘密路徑鍵名與路由摘要，不讀 `.env`、`credentials.json`、`token_file` 或 `mcp_token_file` 內容）：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -c '
   import json, os
   paths = (
       "/Users/chenkuichen/app/jcv-course-site/etc/site-install.json",
       os.path.expanduser("~/.config/jcv-live-edit/config.json"),
       os.path.expanduser("~/.config/jcv-live-edit/routes.json"),
   )
   for p in paths:
       if not os.path.isfile(p):
           print("MISSING:", p)
           continue
       d = json.load(open(p, encoding="utf-8"))
       print("===", p, "===")
       if "version" in d:
           for k in ("codeRoot", "contentRoot", "publicRoot", "runtimeRoot", "stateRoot", "secretsDir", "logsDir", "mapRoot", "opsLockPath", "node", "python"):
               print("  %s: %s" % (k, d.get(k)))
       elif "routes" in d:
           print("  public_origin: %s" % d.get("public_origin"))
           print("  upstreams: %s" % d.get("upstreams"))
           print("  mcp_token_file: %s" % d.get("mcp_token_file"))
           print("  routes: %s" % [(r.get("id"), r.get("access")) for r in d.get("routes", [])])
       else:
           srv = d.get("server", {})
           for k in ("python", "state_dir", "routes_file", "token_file", "public_origin"):
               print("  server.%s: %s" % (k, srv.get(k)))
           for r, spec in (d.get("repos") or {}).items():
               print("  repos.%s.root: %s" % (r, spec.get("root")))
               print("  repos.%s.adapter: %s" % (r, spec.get("adapter")))
               print("  repos.%s.adapter_env_keys: %s" % (r, sorted((spec.get("adapter_env") or {}).keys())))
   '
   ```
   檢查重點：確認原本哪些目錄仍在 `/Users/chenkuichen/app/jcv-course-site` 或 `/Users/chenkuichen/app/jcv-live/courses` 或內碟 `~/.local/state/jcv-live-edit`，以及 `presenter-sync.env` 的 `NOTES_FILE` 路徑鍵（僅確認路徑，不印 `PRESENTER_INVITE`／`HOST_TOKEN`）。

3. **記錄現行基線（換版前必須確認目前狀態）**：
   ```sh
   /Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/scripts/course-live/site/site-tool.mjs health --config /Users/chenkuichen/app/jcv-course-site/etc/site-install.json
   /Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/scripts/course-live/site/site-tool.mjs status --config /Users/chenkuichen/app/jcv-course-site/etc/site-install.json
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py smoke-mcp ~/.config/jcv-live-edit/config.json
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py funnel-status --tailscale /opt/homebrew/bin/tailscale
   ```

---

## 3. 備份

建立時間戳備份目錄（不複製 `.env` 值進任何報告或 repo）：

```sh
BACKUP="/Volumes/JCV-Projects/runtime/live-edit/backups/w2-2-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 -p "$BACKUP/LaunchAgents" "$BACKUP/config"
cp ~/Library/LaunchAgents/tw.jcv.course-site.*.plist "$BACKUP/LaunchAgents/"
cp ~/Library/LaunchAgents/com.jcv.live-edit.*.plist "$BACKUP/LaunchAgents/"
cp /Users/chenkuichen/app/jcv-course-site/etc/site-install.json "$BACKUP/config/site-install.json.bak"
cp ~/.config/jcv-live-edit/config.json "$BACKUP/config/live-edit-config.json.bak"
readlink /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current > "$BACKUP/old-adapter-current.txt"
```

將 `/Volumes/JCV-Projects/runtime/live-edit/ops-app` 收進本地 git 並建立回退 tag：

```sh
git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app init -b main
git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app add store.py deploy.py mcp_server.py public_router.py lock_handoff.py
git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app commit -m "chore: import pre-w2-2 runtime ops-app baseline"
git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app tag pre-w2-2
```
（若 `ops-app` 已在 git 內，直接確認工作樹乾淨並打 `git tag pre-w2-2`。）

> **保留舊目錄**：`/Users/chenkuichen/app/jcv-course-site` **先不刪除**，採先複製到 SSD 驗證、後切 plist，之後再轉唯讀保留 7 天供秒級回退。

---

## 4. 分階段換版步驟

### 階段 A：驗證並套用 `ops-app` patch

1. 在 `jcv-courses` 合併後的工作樹（或已拉取本 PR commit 的檢出目錄）執行預檢，指向正式 `ops-app` 複本（在隔離暫存目錄預先試套並跑全部單測）：
   ```sh
   OPS_APP_RUNTIME_DIR=/Volumes/JCV-Projects/runtime/live-edit/ops-app \
     /opt/homebrew/opt/python@3.14/bin/python3.14 -m unittest scripts/course-live/site/test/test_ops_app_proposal.py -v
   ```
   預期全部 `OK`。

2. 確認預檢通過後，正式套用 patch 至 `/Volumes/JCV-Projects/runtime/live-edit/ops-app`：
   ```sh
   git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app apply --check /Volumes/JCV-Projects/app/jcv-courses/docs/ops/course-live-site/patches/ops-app-w2-2.patch
   git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app apply /Volumes/JCV-Projects/app/jcv-courses/docs/ops/course-live-site/patches/ops-app-w2-2.patch
   git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app commit -am "w2-2: add adapter_env allowlist, stable python symlink, and no-AI deploy CLI"
   ```

### 階段 B：搬移 `site-install.json` 與尚在內碟的課程站目錄至 SSD

1. 建立 SSD 目錄骨架並保持權限邊界：
   ```sh
   SSD_SITE="/Volumes/JCV-Projects/runtime/live-edit/course-site"
   mkdir -p "$SSD_SITE"/{etc,public,runtime,logs,scratch}
   mkdir -m 700 -p "$SSD_SITE"/{state,secrets,private}
   mkdir -p "$SSD_SITE/etc/launchd"
   mkdir -m 700 -p /Volumes/JCV-Projects/runtime/live-edit/state
   ```
2. 若前置檢查發現 `public`、`runtime`、`state`、`secrets`、`private` 仍有檔案在 `/Users/chenkuichen/app/jcv-course-site`（尚未搬上 SSD 者），使用 `cp -a`（保留 symlink 與 `0600` 權限）複製至 `$SSD_SITE/`，並核對權限：
   ```sh
   chmod 700 "$SSD_SITE/secrets" "$SSD_SITE/private" "$SSD_SITE/state"
   chmod 600 "$SSD_SITE/secrets"/* "$SSD_SITE/private/notes.json"
   ```
   （同時確認 `$SSD_SITE/secrets/presenter-sync.env` 內的 `NOTES_FILE` 指向 `$SSD_SITE/private/notes.json`，不留在 `/Users/chenkuichen/app/`。）
3. 若 Ops `state_dir` 原先在 `~/.local/state/jcv-live-edit`，於暫停 MCP 寫入的空窗用 `cp -a ~/.local/state/jcv-live-edit/. /Volumes/JCV-Projects/runtime/live-edit/state/` 複製鎖目錄與權限（`0700`）。
4. 寫入新 `/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json`（路徑依前置檢查實況填入實際存在的 SSD 內容根與 `mapRoot`，以下為標準結構）：
   ```json
   {
     "version": 1,
     "codeRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current",
     "contentRoot": "<前置檢查確認之 SSD courses 內容根>",
     "publicRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-site/public",
     "runtimeRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-site/runtime",
     "stateRoot": "/Volumes/JCV-Projects/runtime/live-edit/course-site/state",
     "secretsDir": "/Volumes/JCV-Projects/runtime/live-edit/course-site/secrets",
     "logsDir": "/Volumes/JCV-Projects/runtime/live-edit/course-site/logs",
     "opsLockPath": "/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock",
     "node": "/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node",
     "python": "/opt/homebrew/opt/python@3.14/bin/python3.14",
     "mapRoot": "<保持既有 mapRoot 或 null>",
     "forwardedProto": "https",
     "allowedHosts": ["mac-mini.taila0e378.ts.net", "127.0.0.1:18201"]
   }
   ```

### 階段 C：安裝新版 `jcv-courses` adapter（對齊 SSD `runtime.json`）

設 `SHA` 為本 PR 合併至 `migration/standalone-20261007` 後的完整 40 碼 commit SHA：

```sh
/opt/homebrew/opt/python@3.14/bin/python3.14 /Volumes/JCV-Projects/app/jcv-courses/scripts/course-live/content/live_root.py install \
  --source /Volumes/JCV-Projects/app/jcv-courses \
  --commit "$SHA" \
  --dest /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses \
  --node /Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node \
  --scratch /Volumes/JCV-Projects/runtime/live-edit/course-site/scratch \
  --browsers /Volumes/JCV-Projects/cache/ms-playwright
```

確認產出的 `/Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/live-edit/runtime.json` 含 SSD `node`、`scratch`、`playwright_browsers` 三個欄位。

### 階段 D：更新 `~/.config/jcv-live-edit/config.json` 並重載 `com.jcv.live-edit.{mcp,router}`

> **必須在階段 A 套用 patch 之後**，才可將 `server.python` 改為 `/opt/homebrew/opt/python@3.14/bin/python3.14`。

1. 更新 `~/.config/jcv-live-edit/config.json`（保留既有 `token_file`、`routes_file`、`public_origin` 與其他 repo 設定，僅更新以下欄位）：
   - `server.python`: `"/opt/homebrew/opt/python@3.14/bin/python3.14"`
   - `server.state_dir`: `"/Volumes/JCV-Projects/runtime/live-edit/state"`
   - `server.adapter_env`:
     - `"PLAYWRIGHT_BROWSERS_PATH": "/Volumes/JCV-Projects/cache/ms-playwright"`
     - `"LIVE_EDIT_NODE": "/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node"`
   - `repos.courses.adapter`: `"/Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/live-edit/adapter.py"`
   - `repos.courses.adapter_env`:
     - `"JCV_COURSE_SITE_CONFIG": "/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json"`
2. 驗證設定並重產 2 份 `ops-app` plist（staging 目錄建於 `$BACKUP/launchd-staging`，避免在 `ops-app` git 工作樹留下未追蹤目錄）：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py check-config ~/.config/jcv-live-edit/config.json
   mkdir -p "$BACKUP/launchd-staging"
   rm -f "$BACKUP/launchd-staging/com.jcv.live-edit."*.plist
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py render-launchd \
     --install-dir /Volumes/JCV-Projects/runtime/live-edit/ops-app \
     --config ~/.config/jcv-live-edit/config.json \
     --routes ~/.config/jcv-live-edit/routes.json \
     --log-dir /Volumes/JCV-Projects/runtime/live-edit/logs \
     --out "$BACKUP/launchd-staging"
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py check-plists \
     "$BACKUP/launchd-staging" \
     --install-dir /Volumes/JCV-Projects/runtime/live-edit/ops-app \
     --config ~/.config/jcv-live-edit/config.json
   ```
3. `plutil -lint` 驗證後重載 `mcp` 與 `router`：
   ```sh
   plutil -lint "$BACKUP/launchd-staging/com.jcv.live-edit.mcp.plist"
   plutil -lint "$BACKUP/launchd-staging/com.jcv.live-edit.router.plist"
   cp "$BACKUP/launchd-staging/com.jcv.live-edit."*.plist ~/Library/LaunchAgents/
   launchctl bootout "gui/$(id -u)/com.jcv.live-edit.mcp"
   launchctl bootout "gui/$(id -u)/com.jcv.live-edit.router"
   launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/com.jcv.live-edit.mcp.plist
   launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/com.jcv.live-edit.router.plist
   ```

### 階段 E：重產並重載 5 份 `tw.jcv.course-site.*.plist`

```sh
NODE=/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node
TOOL=/Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/scripts/course-live/site/site-tool.mjs
CFG=/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json
"$NODE" "$TOOL" launchd --config "$CFG" --out /Volumes/JCV-Projects/runtime/live-edit/course-site/etc/launchd
for u in gateway game-929 game-929-v2 pen-game presenter-sync; do
  plutil -lint "/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/launchd/tw.jcv.course-site.$u.plist"
  cp "/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/launchd/tw.jcv.course-site.$u.plist" ~/Library/LaunchAgents/
  launchctl bootout "gui/$(id -u)/tw.jcv.course-site.$u"
  launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/tw.jcv.course-site.$u.plist"
done
```

---

## 5. 健康驗證（全部必須通過）

1. **課程公開站健康探針 21/21**：
   ```sh
   /Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node \
     /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/scripts/course-live/site/site-tool.mjs \
     health --config /Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json
   ```
   預期：`"ok": true`，21 條 `results` 全數 `ok: true`。

2. **MCP 與外層路由驗證**：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py smoke-mcp ~/.config/jcv-live-edit/config.json
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py funnel-status --tailscale /opt/homebrew/bin/tailscale
   ```
   預期：`smoke-mcp` 兩步皆 `status: 200` 且 `tools: 13`；`funnel-status` 回報 `"443_only_ours": true`。

3. **無 AI 本機 CLI 實測 `enrollment-pdf` build（驗證 SSD Chromium 與 SSD scratch）與 `qr`**：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py \
     build --config ~/.config/jcv-live-edit/config.json --repo courses --target enrollment-pdf
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py \
     qr --config ~/.config/jcv-live-edit/config.json --repo courses --target course-hub
   ```
   預期兩者皆回 `ok: true`，且 `live-build/enrollment-pdf/build-receipt.json` 的 `pdf.pages >= 1`、`pdf.problems` 為空。

4. **殘留舊路徑與 `PRODUCTION-INVENTORY` 掃描（零殘留）**：
   ```sh
   grep -En '/Users/chenkuichen/app/|/\.nvm/|Cellar/python@3\.14/' \
     ~/Library/LaunchAgents/tw.jcv.course-site.*.plist \
     ~/Library/LaunchAgents/com.jcv.live-edit.*.plist \
     /Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json \
     /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/live-edit/runtime.json
   ```
   預期無任何輸出；重掃 `PRODUCTION-INVENTORY` 時 5 支 `course-site` 與 2 支 `live-edit` 服務**零 `INTERNAL_APP`、零 `/.nvm/`**。

5. **Loopback 監聽檢查**：
   ```sh
   /usr/sbin/lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(18200|18201|18209|8793|8794|8797|8798) '
   ```
   預期每列皆僅綁定 `127.0.0.1`。

---

## 6. 秒級回退

### 狀況 A：課程服務或 `site-install.json` 異常
1. 將備份的 5 份 `tw.jcv.course-site.*.plist` 覆蓋回 `~/Library/LaunchAgents/`：
   ```sh
   cp "$BACKUP/LaunchAgents/tw.jcv.course-site."*.plist ~/Library/LaunchAgents/
   for u in gateway game-929 game-929-v2 pen-game presenter-sync; do
     launchctl bootout "gui/$(id -u)/tw.jcv.course-site.$u"
     launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/tw.jcv.course-site.$u.plist"
   done
   ```
2. 若須退回舊版 adapter 程式，切回備份的 SHA symlink：
   ```sh
   ln -sfn "$(cat "$BACKUP/old-adapter-current.txt")" /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current
   ```

### 狀況 B：`ops-app` 或 `com.jcv.live-edit.{mcp,router}` 異常
```sh
git -C /Volumes/JCV-Projects/runtime/live-edit/ops-app checkout pre-w2-2
cp "$BACKUP/config/live-edit-config.json.bak" ~/.config/jcv-live-edit/config.json
cp "$BACKUP/LaunchAgents/com.jcv.live-edit."*.plist ~/Library/LaunchAgents/
launchctl bootout "gui/$(id -u)/com.jcv.live-edit.mcp"
launchctl bootout "gui/$(id -u)/com.jcv.live-edit.router"
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/com.jcv.live-edit.mcp.plist
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/com.jcv.live-edit.router.plist
```

### 狀況 C：無 AI 時緊急教材回退三步卡（日常營運）
```sh
/opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py undo --config ~/.config/jcv-live-edit/config.json --repo courses --commit <目標SHA> --mode restore
/opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py build --config ~/.config/jcv-live-edit/config.json --repo courses --target <目標>
/opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py publish --config ~/.config/jcv-live-edit/config.json --repo courses --target course-public
```
（若 `mcp_server` 剛好停機回 `mcp_unreachable`，上述三指令加上 `--via store` 仍經由同一把 `global.lock` 執行。）

---

## 7. 自然驗收窗（7 天）

1. 換版完成後，將原內碟 `/Users/chenkuichen/app/jcv-course-site` 改為唯讀保留 7 天（不刪除）：
   ```sh
   chmod -R a-w /Users/chenkuichen/app/jcv-course-site
   ```
2. 連續觀察 7 天：
   - 7 支服務無非預期退出的循環重啟。
   - 至少完成一次正常的教材 `build` → `publish`（經 MCP 或 `deploy.py`）且 `site-tool.mjs health` 維持 21/21 綠燈。
   - 使用 `lsof +D /Users/chenkuichen/app/jcv-course-site` 確認無任何行程開啟舊目錄檔案後，再行封存移除。
