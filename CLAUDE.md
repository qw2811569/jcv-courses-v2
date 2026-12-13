# jcv-courses（P4 課程與互動教學）

一律繁體中文回覆；技術名詞、code、指令、錯誤訊息保持原文。

## 共通工作規則

共通工作規則（角色、審查、合併、部署、機器與資料）看 `/Volumes/JCV-Projects/tools/WORKFLOW.md`。本檔只寫這個 repo 自己的規則。

## 開發位置與本 repo 補充

- 開發在 mac-mini。主 checkout 不施工；任務 worktree（獨立工作目錄）放在 `/Volumes/JCV-Projects/app/.worktrees/`。舊文件裡的 VM 路徑只供歷史參考。
- Node 使用 `/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin`；mac-mini 預設的 Node v15 太舊。
- 改動大小分不清時當大改處理，要經審查。審查和合併照 WORKFLOW.md；仍禁止部署、force push、關閉原驗收門或擴大 scope。
- 正式機的事寫成請求檔，放在 `/Volumes/JCV-Projects/tools/prod-requests/`。
- **12/12 起課程正式機一律派 t8（jcv-ops）**（本人：「課程這條線今天起止損」）。安裝、換版、退回、launchd、改正式機設定都由 t8 動手；課程助理（t10）只寫施工卡、回答 t8 的問題，不碰正式機。JC-129 12/16 安裝也由 t8 做。

## 範圍
- 本 repo 只管 P4：`lecture/新手投資講座/` 的教案、簡報、私人備課、學員教材、pen-game／929 遊戲（server、前端、deploy 設定）、presenter-sync，以及產業地圖自動更新（IMAP，`lecture/新手投資講座/industry-map/`；研究判斷的界線見「研究輸入」）。
- 不歸這裡：P1 看板／行情引擎、P2 Agent Bridge、P3 Podcast 製作線與週三系列狀態、P5 研究 canonical。不要把 P1 root 的規則、腳本或依賴搬進來。
- 正式主機、nginx 整站設定、部署執行由維運（O1）整合；本 repo 只交 route、auth、發布清單與 rollback 說明（`migration/p4-release-readiness.md`），不在這裡 SSH／部署。

## 私有邊界
- 整個 repo 是 private：私人備課（`奎叔完整備課-*.html`、講稿、`notes-private.json`）、驗收收據、archive 不得公開。
- 只有 `migration/p4-release-readiness.md` 列出的 `/invest-class/` 指定頁可免帳密；發布不等於公開，不能順便開放其他檔。
- 不讀、不複製、不 commit secrets（`HOST_TOKEN`、`PRESENTER_INVITE`、`/etc/*.env`）。

## 研究輸入
- `stock-reports/`、`podcast/` 是指向 `frozen-inputs/self-media-84e7cbd/` 的 symlink，內容是 P5／P3 的凍結副本，**不是 canonical**；清單與 SHA256 在 `migration/frozen-inputs.json`。
- 不在副本裡改研究數字或結論；要更新，先在 P5 canonical 改，再重新擷取並重寫 manifest。`npm run check:frozen` 必須綠。
- 例外只限產業地圖自動更新（IMAP）：判斷 canonical 在 `lecture/新手投資講座/industry-map/research/`（研究內容 owner 仍屬 P5），不受上兩條約束；改判斷走提案→簽核（規格 `docs/specs/2026-10-08-industry-map-autoupdate.md` §4.5，本人裁示 IMAP-R003）。`industry-map/archive/` 是原件封存，不得改寫。

## 遊戲契約
- API 路徑、port、auth 與 state 檔格式不改：`/api/pen-game/`（8793）、`/invest-class/game-929/`（8794；live 8795、real 8796、real-v2 8797）、`/invest-class/presenter-sync/`（8798）。
- 改遊戲先跑 `npm run test:games`；碰到 UI 再跑 `npm run test:games:ui`（瀏覽器測試一次一條）。

## 指令
- `npm ci` → `npm run install:browsers`（無 Mac Chrome 時用 Playwright Chromium；可設 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`）。
- `npm test`、`npm run verify:build`（隔離 outdir）、`npm run check:all`（run-all 49 步；已知來源原有紅燈見 `migration/claude-p4-result.md`）。
- 改產業地圖先跑 `npm run test:imap`（離線 fixture 加 Chromium 檢查）；`npm test` 不含它，CI 另跑一條。
- `npm run imap:preview`／`imap:live` 不是測試：兩者都會讀 FinMind 憑證、打真實資料源，可能扣共用額度（`--preview` 只是不正式發布）。驗證只用 `test:imap`。
- **工作樹測試**：任務 worktree（`/Volumes/JCV-Projects/app/.worktrees/`）沒有 `node_modules` 時，`npm test`、`npm run check:frozen`、`npm run test:games` 照樣能跑；2026-11-11 實測 64 pass／frozen 105 檔。`npm run test:imap` 需要 `ajv` 等依賴，當次主 checkout（主工作目錄）的 `node_modules` 也缺 `ajv`，所以只在任務 worktree 內執行 `npm ci --ignore-scripts`，絕不改主 checkout。
- **Codex Cloud（雲端執行環境）**：P4 使用 `jcv-p4-review`，ENV_ID（環境識別碼）為 `6ad196b90ed08191afe81fb87aa1692e`；送件用 `codex cloud exec --env <ID> --branch <分支> "<brief>"`，brief 是送件說明。
  - 2026-11-12 試跑：Node 22、`node_modules` 已裝、`check:frozen`／`test:games` 通過、可連外網，但沒有 Chromium；需要瀏覽器的測試先跑 `npx --no-install playwright install chromium`。
  - CLI（命令列工具）讀不到雲端回覆文字，所以結果要寫進檔案，再用 `codex cloud diff <task>` 取回。
  - 只適合「只改程式＋跑測試」；需要秘密、`~/.config`、本機服務、測試機或正式機的工作留本機。雲端拿不到秘密，brief 不放秘密。
- **回報格式（本人 2026-11-12）**：給本人的訊息、ready 摘要與 proof 第一段，第一句講結果（做完什麼、成功沒），第二句講本人要不要動手；要的話只寫一件事。術語第一次出現就接一句白話解釋，不堆任務代號和英文縮寫；指令輸出、file:line、SHA 放後面的「細節」區。
