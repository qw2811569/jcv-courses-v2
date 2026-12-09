# 課程公開站（JC-121）：給 Ops 的路由與介面

公開網址基底：`https://mac-mini.taila0e378.ts.net`。唯一正式入口是 Ops 擁有的 Funnel 443 → `127.0.0.1:18200`（外層）。外層只把明列的 `/invest-class/`、`/industry-map/` 路徑與方法，原 path 轉給 P4 課程入口 `127.0.0.1:18201`（內層，gateway）；MCP 走 Ops 的 18209。本票不綁 18200、不開 Funnel、不改路由器。

絕不當入口、上游或 fallback：`18080`（持倉看板靜態站）、`18081`、`3000`、`8088`、`8443`。`site-config.json` 的 `forbiddenPorts` 把這些埠連同 `18200` 列為禁用，任何服務或課程入口設成它們會直接拒絕啟動。

## 兩張表，分開管

| 表 | 檔案 | 誰用 | 內容 |
| --- | --- | --- | --- |
| 外層逐方法公開清單 | `scripts/course-live/site/outer-routes.json` | Ops 18200 | 格式同 Ops `routes.json` 的 `routes`，可直接採用。以 Ops `c118d15c` 範本為底：多 `materials-brochure`；拿掉兩個萬海 `host.html`；`presenter-pages` 只留 GET。 |
| 內層受信清單 | `scripts/course-live/site/site-config.json` | P4 18201 | 外層每一條都必須在內層存在（載入時檢查）。內層另有只在本機用的路徑：兩個 `host.html`、一支筆主持台與 `control`／`action`、舊中文 PDF 路徑。 |

不要整段前綴轉送，也不要照抄內層表。外層沒列的路徑一律 404，主持控制與根層 `/api/*` 因此根本不對公網提供。

外層 `access` 與實際驗證層：

| 外層 access | 例 | 驗證在哪 |
| --- | --- | --- |
| `public` | 學生頁、`api/state`、`api/join`、公開教材、`/invest-class/api/pen-game/state` | 不驗 |
| `app` | 遊戲 `api/me`、`api/order` 等、`api/host`、`api/host/action`、講者 `deck.html`／`notes.html`、講者 API | Ops 原樣轉 `Authorization`；P4 內層驗講者 Basic（realm `jcv-presenter`），遊戲與講者 API 由原程式驗玩家／主持 token、邀請碼與房間金鑰 |
| `closed` | `/industry-map/` | 外層 404（地圖快照未備） |

轉送時：path 與 query 原樣、保留學生端 `Host`、`X-Forwarded-Proto: https`、`Authorization` 原樣（P4 只把 `Bearer` 往後送，`Basic` 在 18201 驗完就丟）。

## 雙層隔離驗收（真程式、固定 SHA）

`scripts/course-live/site/test/two-layer.test.mjs` 用 Ops 固定提交的 `public_router.py`（唯讀取出）接 P4 的真課程入口與四個服務（子程序，命令同 launchd 樣板），埠全是隔離的臨時埠，秘密全是合成的。兩種外層清單都跑：Ops 範本原樣（只記錄差異）與 P4 `outer-routes.json`（必須全部符合）。加 `JC121_JC120_SHA` 時另走 JC-120 真 build。收據只記身分標籤、方法、路徑、預期與實際狀態碼。

```sh
TMPDIR=/Volumes/JCV-Projects/cache/jc121-tmp \
JC121_OPS_REPO=<jcv-ops git 目錄> JC121_OPS_SHA=<Ops head> \
JC121_JC120_SHA=<JC-120 head> JC121_EVIDENCE_DIR=<證據目錄> \
node --test scripts/course-live/site/test/two-layer.test.mjs
```

## 公開教材清單（`course-public`）

| 公開路徑 | 讀哪裡 | 頁面限制 |
| --- | --- | --- |
| `/invest-class/materials/course-hub.html` | JC-120 成品 `live-build/student-pages/course-hub.html` | sandbox |
| `/invest-class/materials/valuation-ai-ccl.html` | `live-build/student-pages/valuation-ai-ccl.html` | sandbox |
| `/invest-class/materials/classroom.html` | `live-build/materials-920/classroom.html` | sandbox |
| `/invest-class/materials/after-class.html` | `live-build/materials-920/after-class.html` | sandbox |
| `/invest-class/materials/market-observer.html` | 內容根 `lecture/新手投資講座/分享教材/market-observer.html`（沒有 build 目標） | sandbox |
| `/invest-class/materials/arrival.html` | 內容根 `…/分享教材/arrival.html`（沒有 build 目標） | sandbox |
| `/invest-class/materials/brochure-2026-09-20.pdf` | 內容根 `…/新手投資講座-招生簡章-2026-09-20.pdf` | 內層另收舊路徑 `招生簡章-2026-09-20.pdf`（瀏覽器編碼後也可），外層只開 ASCII 路徑 |
| `/invest-class/materials/pen-market-game.html` | 受信程式（安裝樹）`game-live/projection.html`，輪詢改 `/invest-class/api/pen-game/state` | 原 CSP，不設 `frame-ancestors` |
| `/invest-class/materials/pen-game-control.html`（內層、要登入） | 受信程式 `game-live/controller.html` | 外層不開 |
| `/invest-class/oauth/index.html` | 受信程式 `scripts/course-live/site/static/oauth/index.html` | 純靜態 HTML／CSS，零腳本 CSP |
| `/invest-class/oauth/privacy.html` | 受信程式 `scripts/course-live/site/static/oauth/privacy.html` | 純靜態 HTML／CSS，零腳本 CSP |

OAuth 同意畫面用靜態頁的發布與外網驗收手冊見 [oauth-pages/DEPLOY.md](oauth-pages/DEPLOY.md)。

- **綁定來源版本**：publish 開始時讀內容根 git 的 `HEAD`，並要求 `lecture/` 底下沒有未提交改動（否則 `source_uncommitted`）。每個 build 收據的 `source_commit` 都必須等於這個 `HEAD`，否則回 `rebuild_required`，要重建的目標寫在發布根的 `last-publish.json`（`site-tool.mjs status` 會印出）。切換前再讀一次 `HEAD`，來源在發布途中變了就回 `source_changed`、不切換。改稿後沒 build、或 build 失敗只剩舊成品，都不會回成功。
- **讀 build 成品**：有 build 目標的頁，publish 只讀 `live-build/<target>/`，不退回讀 `分享教材/` 舊頁。收據要 `ok`、`target` 相符、`source_matches_commit: true`、40 位 `source_commit`；該檔在收據的 `audience` 必須是 `public`，`sha256` 必須等於實際檔案。任一不符回 `missing_build`／`build_rejected`／`build_mismatch`，上一版照常服務。收據只能否決，不能擴權：收據多列的成品不會發布。發布紀錄（`release.json` 的 `builds`）寫各 target 的 `source_commit`。
- **教材與講者分開**：內容根來的 HTML 一律送 `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads`，沒有 `allow-same-origin`。教材在 opaque origin 跑，讀不到講者頁存在 `sessionStorage` 的房間金鑰與邀請碼，也發不出帶講者身分的同源請求；互動腳本照常執行。內嵌在 classroom 裡的一支筆投影改從受信程式取，公開盤面 `GET /invest-class/api/pen-game/state` 回 `Access-Control-Allow-Origin: *`（唯讀、本來就公開），主持 API 的同源檢查不變。
- **9/29 頁未核准**：`after-class-929.html`、`market-observer-929.html` 從公開清單與 QR 移除，原件保留。講者 deck 第 44 頁的課後 QR 換成「課後連結待核准」文字圖，旁邊的舊站連結換成純文字；本人核准後改 `site-config.json` 的 `deckQr.afterClass` 與公開清單即可。
- 不會發布：私人講稿、`.md`、驗收收據、archive、凍結輸入、state、Git、憑證。來源是 symlink 或不是一般檔就整次失敗。

## publish／qr 介面（OPS-54 契約 v1）

**只有 Ops 受鎖入口能切版**（HA 12/3 裁決；OPS-54「Ops→P4 publish 可信交接 v1」）：Ops 持唯一全域鎖到整次 publish 完成，只對 publish 以 `pass_fds` 交下那一個鎖 fd，request 附 `lock_fd` 號碼（號碼不是授權）。P4 不取第二把鎖：
- `site/adapter.py` 在派工前、`site-tool.mjs` 在讀成品前與切換前，各自照 Ops 參考實作驗（`lock_verify.py`）：該 fd 與受信 `site-install.json` 的 `opsLockPath`（預設 `/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock`）同 inode、鎖檔 marker > 0、該 fd 的共用 offset 等於 marker。不呼叫 flock、不掃 fd、不讀寫該 fd、不接受請求提供的路徑。
- 驗不過回 `not_via_ops_lock`／`lock_not_held`／`not_same_open_file`，不切版。直接呼叫 adapter、`site-tool.mjs op`（只報號碼、沒繼承 fd）都被擋；`rollback --root public` 停用。
- site adapter 只把這個 fd 顯式交給 site-tool，site-tool 只交給驗證程式；qr 不收也不傳 fd。QR 不受影響，指固定公開網址、不綁版號。教材回退＝內容 git 恢復到目標版本後再經 Ops publish，取得新的 `release_id`；遊戲執行版回退是另一件 HA 維運。

`scripts/course-live/site/adapter.py`：stdin 一個 JSON `{"version":1,"op":"publish"|"qr","target":"…","content_root":"…"}`，stdout 一個 JSON，成功 exit 0、失敗 exit 1。JC-120 的 `live-edit/adapter.py` 收到 `publish`／`qr` 時轉給本檔。

| op | target | 回傳 |
| --- | --- | --- |
| `publish` | `course-public` | `artifacts` = 實際讀的內容根相對路徑（多半是 `live-build/…`）；`public_paths` = 外層真的公開的頁；`release_id` = 這次發布產生的版號（原值經 site-tool → site adapter → JC-120 adapter → Ops） |
| `qr` | `game-929-v2-player`、`game-929-player`、`after-class`、`course-hub` | `site-output/qr/<target>.svg`、`.png`；落點必須在外層 public 清單 |

固定錯誤碼：`bad_request`、`unsupported_op`、`unknown_target`、`not_installed`、`content_root_mismatch`、`content_root_missing`、`missing_source`、`unsafe_source`、`source_too_large`、`source_drift`、`not_via_ops_lock`、`lock_not_held`、`not_same_open_file`、`source_uncommitted`、`source_unversioned`、`source_changed`、`rebuild_required`、`missing_build`、`build_rejected`、`build_mismatch`、`unsafe_output`、`busy`、`switch_failed`、`switch_incomplete`、`timeout`、`publish_failed`、`qr_failed`、`bad_tool_output`。

**切換一致性**：切換前先把 `switch-journal.json`（切換前的 current／previous 與目標）落盤；接著換 `current`、落盤，換 `previous`、落盤，最後刪日誌並落盤，這一步才算完成。日誌還在就代表切換沒完成：gateway、服務啟動、`status`、下一次 publish／rollback 一律以日誌裡的切換前版本為準，並在下一次 publish／rollback 開頭把兩個 symlink 還原、刪日誌。所以任何一步（含「已替換、未落盤」）失敗都回 `switch_failed`，對外仍是舊版與舊回退目標；還原本身也失敗才回 `switch_incomplete`，日誌保留，對外狀態仍一致。切換完成後的歷史紀錄、舊版清理、暫存清理失敗不影響結果。

**執行版回退**：`rollback --root runtime` 先用目標舊版對現有盤面副本試開，載不進就回 `state_incompatible`、不切換，現行版照常、盤面不動。

## 與共享契約（`live-edit-ops-contract-20261203.md`）不同的地方

已回報助理，契約本身沒改：

1. 課程上游：全部先進 18201，由 P4 逐條擋並轉給 8793／8794／8797／8798。
2. 一支筆：公開只有 `/invest-class/api/pen-game/state`；主持台與 `control`／`action` 只在 18201 內部（要 `jcv-host` 登入）。根層 `/api/pen-game/*` 公網 404。
3. 兩個萬海 `host.html` 不上公網（Ops #68 R1 決定），主持頁走本機 18201；主持 API 仍是 `app`，由原程式驗 `HOST_TOKEN`。
4. 講者 `deck.html`、`notes.html` 在 18201 加 Basic 登入。
5. 招生 PDF 的公開路徑改 ASCII：`/invest-class/materials/brochure-2026-09-20.pdf`。
6. 地圖沒有可核版本：外層 `closed`，內層登入門保留、`mapRoot` 未設時登入後 503。接上前需要 HA／Ops 提供已核准的只讀快照位置。

操作與回退見 [ha-runbook.md](ha-runbook.md)。正式位置（12/3 起）：受信程式、內容根、發布根、執行版、盤面與日誌在 SSD `/Volumes/JCV-Projects/runtime/live-edit/`；安裝設定、秘密、私人講稿與 Ops 鎖留在內碟，清單與理由見 runbook「位置」。
