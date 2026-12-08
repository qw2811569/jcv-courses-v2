# 產業地圖（IMAP）

依本人裁示 **IMAP-R003**，產業地圖的判斷 canonical、程式與原件封存放在 P4 這個自足子目錄；研究內容 owner 仍屬 P5。規格為 [產業地圖自動更新 v1.2](../../../docs/specs/2026-10-08-industry-map-autoupdate.md)（由主工作樹另案整合），本人裁示原件由主工作樹的 `research/decisions/owner-rulings.jsonl` 管理。

執行時必須顯式設定 `IMAP_FINMIND_ENV_FILE`，未設或空字串回 `FINMIND_CREDENTIAL_UNAVAILABLE`，不猜路徑。開發 timer 安裝腳本預設指向 `${XDG_CONFIG_HOME:-$HOME/.config}/jcv-courses/imap.env`（可用同名環境變數覆寫）；金鑰檔由本人放置、權限 0600，腳本不建立、複製或讀取它。正式機仍沿用 `/etc/jcv-imap.env`。

- `research/legacy-929/`：91 份歷史判斷資料，沿用 P0 的子路徑與 `_external/` 布局，原樣遷入成為 IMAP 判斷 canonical 的基礎。`MANIFEST.json` 保留 P0 provenance；變更判斷須走規格 §4.5 提案與簽核。
- `archive/legacy-929/`：market-wide 全部 1,412 份原件及來源 repo 外部 2 份依賴，僅供不可改寫的歷史封存。`RESTORE-MANIFEST.json` 列相對路徑、bytes、SHA256 與外部對照；`SECRET-TRIAGE.json` 保留 Claude 綁定原件雜湊的秘密審查。
- `archive/verify-restore.mjs`：Node ≥ 22、僅內建模組；驗 inventory、bytes、SHA256 與秘密審查清單綁定。只讀還原目錄，不使用 provenance 中的來源路徑或舊 Git HEAD。

GitHub private 分支是站外副本。還原 PASS 證明 bytes 完整，未證明歷史程式可重新執行或輸出可重現。封存不進既有每日教材 build、frozen inputs、網站發布清單；archive 內的程式不作測試入口，不部署。不得刪除原保全。

在乾淨 clone 執行：

```sh
node lecture/新手投資講座/industry-map/archive/verify-restore.mjs
node lecture/新手投資講座/industry-map/archive/verify-restore.mjs lecture/新手投資講座/industry-map/research/legacy-929 MANIFEST.json
node --test lecture/新手投資講座/industry-map/archive/verify-restore.test.mjs
```

本階段不建立後續 engine／lib，也不建立或修改 `research/decisions/`。本分支是 Codex 實作候選，完成後交 Claude 跨模型複審。
