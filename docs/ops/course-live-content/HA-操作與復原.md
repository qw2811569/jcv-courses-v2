# HA 操作卡：courses 正式內容根與 build adapter

狀態：12/3 已由 HA 安裝，同日搬到 SSD（收據 `/Volumes/JCV-Projects/tools/prod-requests/jcv-courses-JC-121-public-site.md`「正式結果」與「12/3 路徑已搬到 SSD」）。本卡下列路徑是現役 SSD 布局；開發端沒有在正式位置安裝或改動任何東西，不推 `live`。現版每次修改只留本機 commit，不推 GitHub、不啟用遠端排程，需要時由助理手動取回。下列步驟由 HA 在 PR 合併後依原授權執行；12/4 15:00–16:30（台北）不要做。

## 位置

變數與 `README.md`「安裝、初始化與驗證」相同：`LE=/Volumes/JCV-Projects/runtime/live-edit`、`DEST=$LE/course-adapters/courses`、`ROOT=$LE/content/courses`。

| 項目 | 位置 | 誰能寫 |
| --- | --- | --- |
| 正式內容根（SSD） | `$ROOT`（獨立 Git，分支 `live`，`core.ignorecase=false`） | 連接器（Ops MCP） |
| 受信 adapter（SSD） | `$DEST/releases/<SHA>/`，`current` 指向使用中版本 | 只有 HA |
| adapter 入口（SSD） | `$DEST/current/live-edit/adapter.py` | 只有 HA |
| 成品（SSD） | `$ROOT/live-build/<目標>/`，log 在 `live-build/_logs/` | adapter |
| 建置暫存 | `$DEST/current/live-edit/runtime.json` 的 `scratch`；沒寫時是內碟 `~/.cache/jcv-live/courses-build` | adapter |

仍在內碟、且應該留在內碟的：建置暫存與 Playwright 瀏覽器的預設位置（暫存，不是 repo 內容）、Ops 的 `~/.config/jcv-live-edit/` 與 `~/.local/state/jcv-live-edit/locks/global.lock`（Ops 擁有，W2-2 前鎖路徑是固定常數）、站台的 `~/app/jcv-course-site/{etc,secrets,private}`（理由見 `docs/ops/course-live-site/ha-runbook.md`「位置」）。W2-2（v2 #1）換版後，`site-install.json` 與鎖路徑照根目錄 DEPLOY.md 搬到 SSD。開發 repo 與 worktree 都不是正式根。

## 啟用

首次建立與現役更新分兩條，指令都在 `README.md`「安裝、初始化與驗證」。兩條都先跑「安裝受信程式」，看到 `INSTALL_OK <SHA>` 才往下。

**首次建立（`$ROOT` 還不存在）**

1. 確認合併後的 commit（下稱 SHA），並確認 `origin/HEAD` 仍是 `migration/standalone-20261007`。
2. 貼 `course_install`、`course_init` 兩個定義後跑 `course_install && course_init`，要印 `INIT_OK <SHA>`。`origin` 只在 `$ROOT` 原本不存在、`init` 退出 0 且回 `"action": "created"` 時才設；其他結果都不動既有 `origin`。把 `init` 輸出的 `baseline_commit` 記進收據。
3. 跑 `README.md` 的 smoke：`student-pdf` 回 `ok:true`，收據有頁數與 `source_commit`；JC-121 已裝時直接 `publish` 回 `not_via_ops_lock`（未裝時是 `site_module_missing`）。
4. 把 adapter 入口交給 Ops 設定（固定 interpreter＋上表入口，`content_root` 填上表正式內容根）。
5. HA 在 Claude.ai、ChatGPT 各加一次連接器後，兩邊**分別**驗：`guide` 讀得到 `LIVE-GUIDE.md`；`search`／`read` 一個公開詞；`replace` 改一個測試詞；`build` 對應目標並讀回 `live-build/` 有新字；`history` 看得到該次 commit；`undo` 後再 `build` 回到原字。驗完把結果寫進 `tools/prod-requests/` 收據。

**現役更新（12/3 起的現況：`$ROOT` 已存在）**

1. 跑 `course_install`（第 0 步讀到的 `scratch`／`playwright_browsers` 有值就當參數帶上），要印 `INSTALL_OK <SHA>`；把輸出的 `previous` 記進收據。回非零（含 13 `release_exists`）就停。
2. 跑「B. 現役更新」：不跑 `init`、不改 `origin`、不碰 `live`；`verify --root "$ROOT"` 不帶這次的程式 SHA。
3. 站台執行版要跟著換時，照 `docs/ops/course-live-site/ha-runbook.md`「更新」。上課中不換。

## 退回

| 要退什麼 | 怎麼做 |
| --- | --- |
| 某次內容修改 | 連接器 `undo`，或在內容根 `git revert <commit>`；不 reset、不 force。 |
| adapter 版本 | `OLD_SHA=<install 輸出 previous 的最後一段>`，確認 `"$DEST/releases/$OLD_SHA"` 存在後 `ln -sfn "$DEST/releases/$OLD_SHA" "$DEST/current"`，再核 `readlink "$DEST/current"` 與 `runtime.json` 的 `installed_from` 都是 `$OLD_SHA`。舊版目錄留在 SSD 不刪。站台執行版要跟著退時，第 5 步 `runtime` 用 `--source-sha "$OLD_SHA"`，見 `docs/ops/course-live-site/ha-runbook.md`「回退」。上課中不換。 |
| 停用 build | Ops 拿掉 courses adapter 設定；內容根與 `live-build/` 不用動。 |
| 成品壞掉 | 刪 `live-build/<目標>/` 後重新 `build`；成品不進 Git，可重建。 |
| 整個內容根 | 先停 Ops 寫入，把 `$ROOT` 在 SSD 同一層改名保留（例 `$LE/content/courses.<日期>`，不要刪），再 `init` 一個新的；舊根的 commit 可用 `git fetch <舊根> live` 撿回。 |
| SSD 布局有問題 | 只回用 SSD 上保留的獨立版本（`$DEST/releases/<舊SHA>`、改名保留的舊內容根）。不把 repo 或內容複製回內碟；內碟舊副本 12/3 已刪。上課中不回退。 |

## 公開網址界線

- 唯一公開入口是 `https://mac-mini.taila0e378.ts.net/`（Funnel 443 → Ops 的 `127.0.0.1:18200`），只放行核可的 `/invest-class/`、`/industry-map/` 路徑與 Ops 的秘密 MCP 路由，其餘 404。
- 本卡的 build 不開埠、不聽任何連線，也不回公開網址；給學員的網址與 QR 一律由 `publish`／`qr` 回上述 HTTPS 路徑。
- `127.0.0.1:18080`（持倉看板靜態站）、18081、3000、8088 與 Q002 8443 都不是課程服務，不作入口、上游或備援，也不寫進教材或 QR。

## 不在本卡

Funnel 443 與公開入口 `127.0.0.1:18200`（Ops 擁有，18200–18209 預留）、launchd、`publish`／`qr`（JC-121）、GitHub `live` 推送與任何遠端排程（現版不啟用）、Q002 8443、Podcast、IMAP、PD。
