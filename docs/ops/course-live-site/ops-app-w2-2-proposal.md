# `live-edit` `ops-app` 修改提案（W2-2）

## 背景與交付方式

`live-edit` 的 `ops-app`（`store.py`、`deploy.py`、`mcp_server.py`、`public_router.py`、`lock_handoff.py`）目前僅存於 mac-mini 的 `/Volumes/JCV-Projects/runtime/live-edit/ops-app`，尚未納入任何 GitHub repo。

依 W2-2 施工邊界，本提案不跨 repo 修改正式機，而是在 `jcv-courses` 附上：
1. 完整可套用的 unified diff：[patches/ops-app-w2-2.patch](patches/ops-app-w2-2.patch)（對照 `.agy-context/pack-courses/live-edit-runtime/` 的唯讀副本產生，未改動任何脫敏欄位）。
2. 獨立隔離驗證測試：[test_ops_app_proposal.py](../../../scripts/course-live/site/test/test_ops_app_proposal.py)，支援在 mac-mini 直接指定 `OPS_APP_RUNTIME_DIR=/Volumes/JCV-Projects/runtime/live-edit/ops-app` 跑完整實機前驗收。

請 HA 在 mac-mini 先將 `/Volumes/JCV-Projects/runtime/live-edit/ops-app` 收進 git 並建立回退 tag，再套用此 patch。

---

## 修改內容與安全不變式

### 1. `store.py`：統一 `adapter_env` 非秘密路徑鍵白名單
- **解決的問題**：`Store.run_adapter()` 原本固定重建只含 5 個鍵的乾淨環境（`PATH`、`HOME`、`LANG`、`LC_ALL`、`PYTHONDONTWRITEBYTECODE`），導致課程的 `JCV_COURSE_SITE_CONFIG` 與自媒體的 `PLAYWRIGHT_BROWSERS_PATH`、`LIVE_EDIT_NODE` 等設定無法從 `config.json` 傳給受管 adapter。
- **白名單鍵（`ADAPTER_ENV_ALLOW`）**：僅允許以下 5 個非秘密路徑鍵：
  - `JCV_COURSE_SITE_CONFIG`
  - `PLAYWRIGHT_BROWSERS_PATH`
  - `LIVE_EDIT_NODE`
  - `JCV_LIVE_NODE`
  - `JCV_LIVE_SCRATCH`
- **驗證邊界（`validate_adapter_env` + `validate_deployment`）**：
  - 支援在 `server.adapter_env`（跨 repo 共用，如 `PLAYWRIGHT_BROWSERS_PATH`、`LIVE_EDIT_NODE`）及 `repos.<name>.adapter_env`（單 repo 覆蓋，如 `courses` 的 `JCV_COURSE_SITE_CONFIG`）設定。
  - 所有鍵名必須在 `ADAPTER_ENV_ALLOW` 內；任何秘密鍵或未核准鍵一律拒絕並拋出 `ValueError`。
  - 所有值必須為不含 NUL／換行、不以 `/` 結尾、不含 `..`、已正規化的絕對路徑，且 `validate_deployment()` 同時檢查其正規路徑與 `realpath` 皆不得落在任何可編 `content_root` 之內。

### 2. `store.py` + `deploy.py`：支援穩定的 Homebrew Python 3.14 symlink
- **解決的問題**：`resolve_interpreter()` 原本拒絕任何 symlink，迫使 `com.jcv.live-edit.{mcp,router}` 的 launchd plist 綁死 `/opt/homebrew/Cellar/python@3.14/3.14.5/...` 小版號，`brew upgrade` 後即中斷。
- **改法**：
  - 新增 `configured_interpreter()`：驗證為已正規化絕對路徑且指向可執行一般檔，保留設定路徑（可為 `/opt/homebrew/opt/python@3.14/bin/python3.14`）。
  - `resolve_interpreter()` 改回傳 `os.path.realpath(configured_interpreter(value))`，維持 `mcp_server.py` 啟動時 `os.path.realpath(sys.executable) == expected` 的原有驗身不變式。
  - `deploy.py` 的 `render-launchd` 改寫入 `configured_interpreter()`，使 plist 固定指向穩定路徑；`check-plists` 以 `os.path.realpath()` 比對執行檔與 `server.python`。

### 3. `deploy.py`：無 AI 本機受鎖 CLI（`build`、`publish`、`qr`、`undo`）
- **解決的問題**：`site-tool.mjs rollback --root public` 已停用，平時教材發布與回退依賴 Claude／ChatGPT MCP 連接器；若 AI 額度耗盡或外部連接器中斷，須有純本機受鎖工具完成發布與緊急回退。
- **CLI 介面**：
  ```sh
  python3 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py <build|publish|qr|undo> \
    --config ~/.config/jcv-live-edit/config.json [--repo courses] [--via mcp|store] ...
  ```
  - `--via mcp`（預設）：讀 `config.json` 的 `server.token_file`（驗 `0600`），打本機 `127.0.0.1:18209/mcp/<token>` JSON-RPC `tools/call`；拒絕非 loopback 與禁用埠（`18080`/`18081`/`3000`/`8088`/`8443`）；全程不印出 token 或 `/mcp/` 路徑。僅在 `connect()` 階段連不上時回 `mcp_unreachable`（exit 2）並提示改加 `--via store`；請求送出後若逾時或斷線則回 `mcp_timeout`／`mcp_transport_error`，明確要求先檢查公開頁與 `history`/`status` 再決定是否重試（遵守 `PUBLISH_RULES`）。
  - `--via store`：直接載入 `store.Store(config)`，走同一把 `global.lock`（`flock` + `lock_handoff.stamp` + `pass_fds`），絕不繞過全域鎖或直接操作 `publicRoot`。
  - `check-config` 輸出增列 `adapter_env_keys`（只印鍵名，不印設定值以外資訊）；`validate_deployment()` 亦驗證 `server.python` 與 `adapter_env` 值（含拒絕 `'/'`）皆不落在任何 `content_root` 內。

---

## 建議的 `~/.config/jcv-live-edit/config.json` 調整範本（不含秘密）

> **注意**：`server.python` 改為 `/opt/homebrew/opt/python@3.14/bin/python3.14` 必須在套用 `ops-app-w2-2.patch` **之後**才生效；未套用 patch 前舊版 `store.py` 會拒絕 symlink。

```json
{
  "server": {
    "python": "/opt/homebrew/opt/python@3.14/bin/python3.14",
    "state_dir": "/Volumes/JCV-Projects/runtime/live-edit/state",
    "adapter_env": {
      "PLAYWRIGHT_BROWSERS_PATH": "/Volumes/JCV-Projects/cache/ms-playwright",
      "LIVE_EDIT_NODE": "/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node"
    }
  },
  "repos": {
    "courses": {
      "adapter_env": {
        "JCV_COURSE_SITE_CONFIG": "/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json"
      }
    }
  }
}
```
（其餘欄位 `token_file`、`routes_file`、`public_origin`、`repos.*.root`、`adapter`、`targets` 維持既有設定或依各專案工單搬至 SSD。）

---

## 無 AI 緊急教材回退三步速查卡

當 AI 額度耗盡或 MCP 連接器離線，但必須緊急回退課程公開站時（無人同時編輯的窗口）：

1. **查看最近 commit**（唯讀）：
   ```sh
   git -C /Volumes/JCV-Projects/runtime/live-edit/content/courses log -n 10 --oneline
   ```
2. **步驟 1 — 內容還原至目標 commit**：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py \
     undo --config ~/.config/jcv-live-edit/config.json --repo courses --commit <目標SHA> --mode restore
   ```
3. **步驟 2 — 重建受影響目標**（例如 `student-pages`、`materials-920`）：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py \
     build --config ~/.config/jcv-live-edit/config.json --repo courses --target student-pages
   ```
4. **步驟 3 — 經 Ops 受鎖通道重新發布，並讀回頁面核對 `release_id`**：
   ```sh
   /opt/homebrew/opt/python@3.14/bin/python3.14 -B /Volumes/JCV-Projects/runtime/live-edit/ops-app/deploy.py \
     publish --config ~/.config/jcv-live-edit/config.json --repo courses --target course-public
   ```
   > 若 `mcp_server` 剛好停機（回 `mcp_unreachable`），於上述三條指令加上 `--via store` 仍會經由同一把 `global.lock` 執行。

---

## 套用前隔離驗證方式（mac-mini 與 MacBook 通用）

```sh
OPS_APP_RUNTIME_DIR=/Volumes/JCV-Projects/runtime/live-edit/ops-app \
  python3 -m unittest scripts/course-live/site/test/test_ops_app_proposal.py -v
```
在 MacBook 未指定 `OPS_APP_RUNTIME_DIR` 時，測試會自動使用 `.agy-context/pack-courses/live-edit-runtime/` 的副本並先對隔離複本套用 `ops-app-w2-2.patch`，完整驗證 `adapter_env` 白名單、symlink interpreter、與本 repo `live-edit/adapter.py` → `site/adapter.py` → `lock_verify.py` → `site-tool.mjs` 端到端交接，以及 `--via store` / `--via mcp` 的 `build`/`publish`/`qr`/`undo` 與零秘密輸出。
