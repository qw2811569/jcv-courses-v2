# Google OAuth 同意畫面公開靜態頁部署與驗收手冊

本手冊說明 `jcv-courses` 課程公開站的靜態頁架構、兩個 Google OAuth 同意畫面用頁面（首頁與隱私權政策）的發布方式、Google Cloud Console 欄位對照，以及外網驗收步驟，供 MacBook Home Assistant（HA）於 `mac-mini` 執行。

---

## 1. 課程公開站靜態頁盤點與部署機制

- **公開網站網域**：`https://mac-mini.taila0e378.ts.net`
- **對外流量路徑**：
  1. 公網 HTTPS 流量經 Tailscale Funnel（443 埠）送進 Ops 外層路由器 `com.jcv.live-edit.router`（監聽 `127.0.0.1:18200`）。
  2. 外層路由器讀取 `~/.config/jcv-live-edit/routes.json`（對應本 repo 的 `scripts/course-live/site/outer-routes.json`），只放行逐方法白名單內的 `/invest-class/` 與 `/industry-map/` 請求，原 path 轉送給 P4 課程站內層閘道 `tw.jcv.course-site.gateway`（監聽 `127.0.0.1:18201`）。
  3. 內層閘道依 `scripts/course-live/site/site-config.json` 與 `/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json` 運作，靜態檔案實際從 `publicRoot`（`/Volumes/JCV-Projects/runtime/live-edit/course-site/public/current/`，符號連結指向 `releases/<release_id>/`）讀取並送出。
- **兩個 OAuth 頁的來源與發布路徑**：
  - Repo 來源檔：
    - `scripts/course-live/site/static/oauth/index.html`（應用程式首頁，繁體中文為主、附英文版）
    - `scripts/course-live/site/static/oauth/privacy.html`（隱私權政策頁，繁體中文為主、附英文版）
  - 掛載方式：以 `trusted` 條目列入 `site-config.json` 的 `publish["course-public"]` 目標，經 `live_root.py install` 隨 `scripts/course-live/` 收進受信安裝樹 `/Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current`，再經 Ops 持全域鎖的 `publish`（`course-public`）發布到 `publicRoot/current/invest-class/oauth/`。
  - 頁面為純靜態 HTML 與內嵌 CSS，不含任何 `<script>`、外部字型或第三方追蹤腳本，HTTP 回應帶嚴格 `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`。
- **聯絡信箱佔位字機制**：
  - Repo 內的 HTML 僅保留 `{{CONTACT_EMAIL}}` 佔位字，不含任何真實聯絡資訊。
  - HA 於 `mac-mini` 正式環境的 `/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json` 加上選填欄位 `"contactEmail"` 後，每次執行 `publish` 時 `scripts/course-live/site/publish.mjs` 會自動將兩個頁面內的 `{{CONTACT_EMAIL}}` 替換為該信箱。

---

## 2. 發布後的兩個公開網址

- **應用程式首頁**：`https://mac-mini.taila0e378.ts.net/invest-class/oauth/index.html`
- **隱私權政策**：`https://mac-mini.taila0e378.ts.net/invest-class/oauth/privacy.html`

---

## 3. mac-mini 發布步驟（由 HA 執行）

### 操作禁忌與時段提醒
- 避開 Podcast 週三／週五放料窗、IMAP 平日 15:00–23:00 與 00:05 排程窗，以及課程彩排或上課時段。
- 不新增 launchd 排程、不使用 `sudo`、不動 Tailscale Funnel 443 設定，也不讀取或印出任何 OAuth 憑證（`oauth.json`、client secret 或 token）。

### 前置備份與確認
1. 確認已完成 **W2-2** SSD 對齊換版（`ops-app` 已套用 `ops-app-w2-2.patch` 具備 `publish` 子命令，且 `/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json` 已啟用）。
2. 確認目標程式碼已合併進 `migration/standalone-20261007`，取得完整 40 碼 commit SHA（以下以 `<已合併SHA>` 表示），並拉取至 `/Volumes/JCV-Projects/app/jcv-courses`（不在主工作目錄內直接修改）。
3. 建立本次備份目錄（保留舊版 symlink、路由表與站台設定供秒級回退）：
   ```sh
   BACKUP="/Volumes/JCV-Projects/runtime/live-edit/backups/oauth-pages-$(date +%Y%m%d-%H%M%S)"
   mkdir -m 700 -p "$BACKUP"
   readlink /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current > "$BACKUP/old-adapter-current.txt"
   cp /Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json "$BACKUP/site-install.json.bak"
   cp ~/.config/jcv-live-edit/routes.json "$BACKUP/routes.json.bak"
   ```

### 階段一：更新受信課程 adapter
執行 `live_root.py install` 將新版 `scripts/course-live/` 與靜態頁安裝到受信目錄（舊版保留於 `releases/`）：
```sh
/opt/homebrew/opt/python@3.14/bin/python3.14 \
  /Volumes/JCV-Projects/app/jcv-courses/scripts/course-live/content/live_root.py install \
  --source /Volumes/JCV-Projects/app/jcv-courses \
  --commit "<已合併SHA>" \
  --dest /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses \
  --node /Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node \
  --scratch /Volumes/JCV-Projects/runtime/live-edit/course-site/scratch \
  --browsers /Volumes/JCV-Projects/cache/ms-playwright
```

### 階段二：在 `site-install.json` 填入聯絡信箱
編輯 `/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json`，加入 `"contactEmail"` 欄位（與 `allowedHosts` 同層級，值為本人指定的聯絡信箱，僅限標準 ASCII Email 字元）：
```json
  "contactEmail": "<本人聯絡信箱>"
```
同步確認：本頁面預設列出 `https://www.googleapis.com/auth/drive` 與 `https://www.googleapis.com/auth/drive.file` 兩種對應 scope 說明；若 Google Cloud Console 實際啟用範圍與手冊前提不同，可依實況再行微調文案後發布。

### 階段三：在 Ops 外層 `routes.json` 開放兩條公開路徑
編輯 `~/.config/jcv-live-edit/routes.json`，在 `routes` 陣列中加入與 `scripts/course-live/site/outer-routes.json` 相同的 `oauth-pages` 規則：
```json
  {
   "id": "oauth-pages",
   "upstream": "courses",
   "base": "/invest-class/oauth/",
   "methods": [
    "GET",
    "HEAD"
   ],
   "access": "public",
   "paths": [
    "index.html",
    "privacy.html"
   ]
  }
```
先跑設定驗證，並重載 Ops MCP 與外層路由器讓新 `routes.json` 載入生效（必須在執行 `deploy.py publish` 之前完成，否則 `com.jcv.live-edit.mcp` 仍持有啟動時的舊白名單）：
```sh
/opt/homebrew/opt/python@3.14/bin/python3.14 -B \
  /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py \
  check-config ~/.config/jcv-live-edit/config.json
launchctl kickstart -k "gui/$(id -u)/com.jcv.live-edit.mcp"
launchctl kickstart -k "gui/$(id -u)/com.jcv.live-edit.router"
```

### 階段四：經 Ops 受鎖通道執行 `publish` 並重載課程閘道
1. 執行 `publish`（透過 Ops 全域鎖切換 `course-public` 發布版；若回傳 `rebuild_required`，先對回報的目標跑 `deploy.py build` 再重試 `publish`）：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B \
     /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py \
     publish --config ~/.config/jcv-live-edit/config.json --repo courses --target course-public
   ```
   確認回傳 JSON 的 `"ok": true`、具備非空 `"release_id"`，且 `"urls"` 包含 `https://mac-mini.taila0e378.ts.net/invest-class/oauth/index.html` 與 `https://mac-mini.taila0e378.ts.net/invest-class/oauth/privacy.html`。
2. 重載既有的課程閘道（讓新 `site-config.json` 與新健康探針設定生效，不新增任何 plist）：
   ```sh
   launchctl kickstart -k "gui/$(id -u)/tw.jcv.course-site.gateway"
   ```

---

## 4. Google Cloud Console 同意畫面欄位對照

由本人或 HA 依 W2-8 流程進入目標 GCP 專案的 Google Cloud Console，開啟 **Google Auth Platform → Branding**（舊版介面路徑為 **APIs & Services → OAuth consent screen → Edit App**），填入以下欄位：

| Console 欄位名稱 | 填入內容 |
| --- | --- |
| Application home page（應用程式首頁） | `https://mac-mini.taila0e378.ts.net/invest-class/oauth/index.html` |
| Application privacy policy link（應用程式隱私權政策連結） | `https://mac-mini.taila0e378.ts.net/invest-class/oauth/privacy.html` |
| Authorized domains（已授權網域） | `taila0e378.ts.net` |

待外網 curl 驗收通過後，再到 **Google Auth Platform → Audience** 將發布狀態由 Testing 切換為 Production。

---

## 5. 驗收步驟

### 本機健康探針（mac-mini）
```sh
/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node \
  /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current/scripts/course-live/site/site-tool.mjs \
  health --config /Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json
```
預期回傳 `"ok": true`，其中 `/invest-class/oauth/index.html` 與 `/invest-class/oauth/privacy.html` 皆為 `200`。

### 外網 curl 驗收（從 tailnet 外的行動網路或外部主機執行）
1. 確認兩頁皆回傳 HTTP 200 與 `text/html; charset=utf-8`，且標頭含嚴格 `Content-Security-Policy`：
   ```sh
   curl -fsS -D - -o /dev/null https://mac-mini.taila0e378.ts.net/invest-class/oauth/index.html
   curl -fsS -D - -o /dev/null https://mac-mini.taila0e378.ts.net/invest-class/oauth/privacy.html
   ```
2. 確認首頁內容含全部必要段落，且已無佔位字或腳本標籤（以下每條皆須通過）：
   ```sh
   HOME_HTML="$(curl -fsS https://mac-mini.taila0e378.ts.net/invest-class/oauth/index.html)"
   for term in '個人 Podcast Google Drive 同步工具' 'privacy.html' 'mailto:'; do
     printf '%s' "$HOME_HTML" | grep -Fq "$term"
   done
   ! printf '%s' "$HOME_HTML" | grep -Eiq '\{\{CONTACT_EMAIL\}\}|<script'
   ```
3. 確認隱私權政策頁含全部政策關鍵段落，且已無佔位字或腳本標籤（以下每條皆須通過）：
   ```sh
   PRIVACY_HTML="$(curl -fsS https://mac-mini.taila0e378.ts.net/invest-class/oauth/privacy.html)"
   for term in 'Google Drive API' '不分享給第三方' '不販售資料' 'myaccount.google.com/permissions' 'Limited Use' 'Google API Services User Data Policy' 'mailto:'; do
     printf '%s' "$PRIVACY_HTML" | grep -Fq "$term"
   done
   ! printf '%s' "$PRIVACY_HTML" | grep -Eiq '\{\{CONTACT_EMAIL\}\}|<script'
   ```
4. 確認未開放的路徑維持 404（例如目錄結尾斜線與未列檔案）：
   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' https://mac-mini.taila0e378.ts.net/invest-class/oauth/
   ```
   預期回傳 `404`。

---

## 6. 秒級回退方式

若需撤回本次上線，執行下列步驟還原設定與 adapter 版本（須先重載 `com.jcv.live-edit.mcp` 使舊 `routes.json` 生效，再執行 `publish`）：
```sh
cp "$BACKUP/routes.json.bak" ~/.config/jcv-live-edit/routes.json
cp "$BACKUP/site-install.json.bak" /Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json
ln -sfn "$(cat "$BACKUP/old-adapter-current.txt")" /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses/current
launchctl kickstart -k "gui/$(id -u)/com.jcv.live-edit.mcp"
/opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py publish --config ~/.config/jcv-live-edit/config.json --repo courses --target course-public
launchctl kickstart -k "gui/$(id -u)/tw.jcv.course-site.gateway"
launchctl kickstart -k "gui/$(id -u)/com.jcv.live-edit.router"
```
