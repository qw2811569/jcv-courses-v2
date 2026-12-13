# AGENTS.md

本 repo 的專案規則只有一份：讀 [CLAUDE.md](CLAUDE.md)。Codex／其他 agent 一律照它，不另立規則。

## 共通工作規則

共通工作規則（角色、審查、合併、部署、機器與資料）看 `/Volumes/JCV-Projects/tools/WORKFLOW.md`。本檔只寫這個 repo 自己的規則。

## 工作樹、雲端與回報

- **工作樹測試**：任務 worktree（`/Volumes/JCV-Projects/app/.worktrees/`）沒有 `node_modules` 時，`npm test`、`npm run check:frozen`、`npm run test:games` 照樣能跑；2026-11-11 實測 64 pass／frozen 105 檔。`npm run test:imap` 需要 `ajv` 等依賴，當次主 checkout（主工作目錄）的 `node_modules` 也缺 `ajv`，所以只在任務 worktree 內執行 `npm ci --ignore-scripts`，絕不改主 checkout。
- **Codex Cloud（雲端執行環境）**：P4 使用 `jcv-p4-review`，ENV_ID（環境識別碼）為 `6ad196b90ed08191afe81fb87aa1692e`；送件用 `codex cloud exec --env <ID> --branch <分支> "<brief>"`，brief 是送件說明。
  - 2026-11-12 試跑：Node 22、`node_modules` 已裝、`check:frozen`／`test:games` 通過、可連外網，但沒有 Chromium；需要瀏覽器的測試先跑 `npx --no-install playwright install chromium`。
  - CLI（命令列工具）讀不到雲端回覆文字，所以結果要寫進檔案，再用 `codex cloud diff <task>` 取回。
  - 只適合「只改程式＋跑測試」；需要秘密、`~/.config`、本機服務、測試機或正式機的工作留本機。雲端拿不到秘密，brief 不放秘密。
- **回報格式（本人 2026-11-12）**：給本人的訊息、ready 摘要與 proof 第一段，第一句講結果（做完什麼、成功沒），第二句講本人要不要動手；要的話只寫一件事。術語第一次出現就接一句白話解釋，不堆任務代號和英文縮寫；指令輸出、file:line、SHA 放後面的「細節」區。
