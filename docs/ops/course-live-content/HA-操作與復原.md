# HA 操作卡（草稿）：courses 正式內容根與 build adapter

狀態：草稿，尚未在正式環境執行。本票沒有安裝、沒有建立正式內容根、沒有推 `live`，也沒有連線 Claude.ai 或 ChatGPT。現版每次修改只留本機 commit，不推 GitHub、不啟用遠端排程，需要時由助理手動取回。下列步驟由 HA 在 PR 合併後依原授權執行；12/4 15:00–16:30（台北）不要做。

## 位置

| 項目 | 位置 | 誰能寫 |
| --- | --- | --- |
| 正式內容根 | `~/app/jcv-live/courses`（獨立 Git，分支 `live`） | 連接器（Ops MCP） |
| 受信 adapter | `~/app/jcv-live-adapters/courses/releases/<SHA>/`，`current` 指向使用中版本 | 只有 HA |
| adapter 入口 | `~/app/jcv-live-adapters/courses/current/live-edit/adapter.py` | 只有 HA |
| 建置暫存 | `~/.cache/jcv-live/courses-build`（`runtime.json` 的 `scratch` 可改） | adapter |
| 成品 | `~/app/jcv-live/courses/live-build/<目標>/`，log 在 `live-build/_logs/` | adapter |

## 啟用

1. 確認合併後的 commit（下稱 SHA），並確認 `origin/HEAD` 仍是 `migration/standalone-20261007`。
2. 照 `README.md`「安裝、初始化與驗證」跑 `install`、`init`、`verify`。`verify` 要 `"problems": []`。
3. 跑 `README.md` 的 smoke：`student-pdf` 回 `ok:true`，收據有頁數與 `source_commit`；`publish` 在 JC-121 安裝前回 `site_module_missing`。
4. 把 adapter 入口交給 Ops 設定（固定 interpreter＋上表入口，`content_root` 填上表正式內容根）。
5. HA 在 Claude.ai、ChatGPT 各加一次連接器後，兩邊**分別**驗：`guide` 讀得到 `LIVE-GUIDE.md`；`search`／`read` 一個公開詞；`replace` 改一個測試詞；`build` 對應目標並讀回 `live-build/` 有新字；`history` 看得到該次 commit；`undo` 後再 `build` 回到原字。驗完把結果寫進 `tools/prod-requests/` 收據。

## 退回

| 要退什麼 | 怎麼做 |
| --- | --- |
| 某次內容修改 | 連接器 `undo`，或在內容根 `git revert <commit>`；不 reset、不 force。 |
| adapter 版本 | `ln -sfn <dest>/releases/<舊SHA> <dest>/current`（`install` 輸出的 `previous`）。舊版目錄保留不刪。 |
| 停用 build | Ops 拿掉 courses adapter 設定；內容根與 `live-build/` 不用動。 |
| 成品壞掉 | 刪 `live-build/<目標>/` 後重新 `build`；成品不進 Git，可重建。 |
| 整個內容根 | 先停 Ops 寫入，把 `~/app/jcv-live/courses` 改名保留（不要刪），再 `init` 一個新的；舊根的 commit 可用 `git fetch <舊根> live` 撿回。 |

## 公開網址界線

- 唯一公開入口是 `https://mac-mini.taila0e378.ts.net/`（Funnel 443 → Ops 的 `127.0.0.1:18200`），只放行核可的 `/invest-class/`、`/industry-map/` 路徑與 Ops 的秘密 MCP 路由，其餘 404。
- 本卡的 build 不開埠、不聽任何連線，也不回公開網址；給學員的網址與 QR 一律由 `publish`／`qr` 回上述 HTTPS 路徑。
- `127.0.0.1:18080`（持倉看板靜態站）、18081、3000、8088 與 Q002 8443 都不是課程服務，不作入口、上游或備援，也不寫進教材或 QR。

## 不在本卡

Funnel 443 與公開入口 `127.0.0.1:18200`（Ops 擁有，18200–18209 預留）、launchd、`publish`／`qr`（JC-121）、GitHub `live` 推送與任何遠端排程（現版不啟用）、Q002 8443、Podcast、IMAP、PD。
