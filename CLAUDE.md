# jcv-courses（P4 課程與互動教學）

一律繁體中文回覆；技術名詞、code、指令、錯誤訊息保持原文。

## 11/27 起：開發位置與派工流程（優先於下方生成段）

- 開發在 mac-mini。Repo 的主工作目錄是 `/Volumes/JCV-Projects/app/jcv-courses`，不在裡面施工；任務 worktree（獨立工作目錄）放在 `/Volumes/JCV-Projects/app/.worktrees/`。開發機 jcv-code-dev 已退役，文件裡的 `/home/chenkuichen/...` 只供歷史參考。
- Node 使用 `/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin`；mac-mini 預設的 Node v15 太舊。
- 本人已知 mac-mini 上沒有 `AI_CONTEXT.md` 與 `shared-context.py`。下方「讀不到就停下」只適用於 VM／GCP／部署；跑 GitHub CI 或本機測試不在此限。
- 派工以 `/Volumes/JCV-Projects/tools/PI-WORKFLOW.md` 為準：
  - 助理用 Pi 套 Claude，寫施工單、派工並收審查結果。
  - 執行者用 Pi 套 Codex，照施工單改檔、跑測試、開 PR，不自行合併。
  - 審查由 Codex 以唯讀方式執行，回報各級問題的數量。
- 下方生成段（JCV-HERDR-20261127-v4）已對齊新流程；以下是本 repo 的補充：
  - 小改（L1／L2）免 Codex 審查。大改（L3）須經 Codex 審查。分不清級別就當 L3。
  - 審查最多 2 輪；第 2 輪結束時沒有 blocker、只剩 major，自動准第 3 輪。第 2 輪還有 blocker，或第 3 輪仍未達合併門檻，就停下並把未解的問題列給本人。
  - 合併的完整條件（確認最新 base 是 head 的祖先、head 改變要重跑 CI 並重做必要審查等）以下方生成段為準。仍禁止部署、force push、關閉原驗收門或擴大 scope。
- 正式機的事交 MacBook Home Assistant：照 README 把請求寫成檔案，放在 `/Volumes/JCV-Projects/tools/prod-requests/`。
- **12/12 起課程正式機一律派 t8（jcv-ops）**（本人：「課程這條線今天起止損」）。安裝、換版、退回、launchd、改正式機設定都由 t8 動手；課程助理（t10）只寫施工卡、回答 t8 的問題，不碰正式機。JC-129 12/16 安裝也由 t8 做。

<!-- jcv-shared-context:begin v1 -->
## 共用環境資料（開工必讀）

- 開工先讀 `/home/chenkuichen/.config/jcv-development/AI_CONTEXT.md`：VM、GCP project、帳號、repo 角色／owner 與驗收界線的唯一共用頁（由同目錄 `state.json` 產生，勿手改）；並跑 `python3 /home/chenkuichen/.config/jcv-development/shared-context.py check` 以來源／hash 驗證，非 `PASS` 視同讀不到（見第四條）。
- 讀完先確認 physical cwd（`pwd -P`）、repo ID 與目前 host，再讀本 repo 規則。本入口：P4 課程與互動教學，physical `/home/chenkuichen/app/jcv-courses`。
- 共用頁只管環境事實，不覆蓋本 repo 的專案規則與領域界線。本 repo 舊文件裡的主機／規格／驗收快照與共用頁衝突時，以共用頁（本人最新選定）為準。
- 共用頁不存在或讀不到：回報缺項；涉及 VM／GCP／部署的操作停下，不憑舊文件或記憶猜。
<!-- jcv-shared-context:end -->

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

<!-- jcv-work-order:begin -->
<!-- generated from qw2811569/jcv-agent-bridge:workflow/AGENTS.shared.md; sha256=44525a13a47f4f004cd8966060858a11109f628c0c3ffd469c225a1d2e6b4b81 -->
## 共用 Herdr 任務規則

規則版本：JCV-HERDR-20261127-v4。載入驗證碼：HERDR-20261127。
本段由 P2 `workflow/AGENTS.shared.md` 產生，勿在各 repo 手改。

- 各 repo 由 `asst-<repo>`（Pi 套 Claude）派工，執行者用 Pi 套 Codex 施工，Codex 只讀審查。同一來源不重複派工。
- 沿用既有 issue／施工清單與授權範圍。任務附目標、必要背景、程式位置、驗收、依賴及短續做紀錄；只存結論與證據位置，不複製聊天歷史、不另行重企畫產品。
- 一個執行者同時一張任務，在該票獨立分支／worktree 施工；不得回退他人修改或擴大寫入範圍。跨 repo 配合交由對方的 `asst-<repo>` 另行派工。
- 審查依 `~/.config/jcv-workflow/installation.json` 的 sourceRoot 下 `workflow/review-policy.md`（JCV-REVIEW-20261127-v2）分級：有效 L1/L2 在原必要同 head checks／證據完整時免逐票 AI review；L3 保留一次合格獨立 review。未知或影響不明從嚴，施工者不得自行降級；原指定 Claude／跨模型／領域門保留，同模型獨立 review 不算跨模型簽字。
- 執行者交付需 commit、PR、實跑測試、proof 及短續做紀錄，最後一行回報 `DONE <PR 網址>`，不自行合併。有效 L1/L2 免逐票 Codex 審查；L3 由 Codex 只讀審查，須達 0 blocker、0 major。第 2 輪仍有 blocker 就交本人；若只剩 major（無 blocker），自動進第 3 輪，第 3 輪仍有 blocker 或 major 才交本人。CI 與必要審查只對同一 head SHA 有效；head 變更須重跑完整 CI 並重做必要審查。免審不免 CI／native／原負件或其他原驗收門。
- 本人授權助理在同一 head SHA 的 CI 全綠、通過原驗收門且符合上一條的分級審查要求後自動合併。先跑 `gh pr update-branch <N>`；若更新失敗（如衝突、權限不足），停止、不合併。合併前須立刻重新 fetch，確認最新 base 分支（多數 repo 是 `origin/main`） 是該 PR head 的祖先，並確認同一 head 的 CI 全綠。若該 repo 的 CI 已有 up-to-date 檢查，同一 head 的這項檢查也必須為綠。不得跳過任何已有但缺少結果或未通過的檢查。上述條件都通過才跑 `gh pr merge <N> --squash --match-head-commit <sha>`；否則先 `gh pr update-branch <N>` 再重新驗證。已知限制：伺服器端沒有分支保護，從確認到合併之間仍有短暫空窗，base 分支可能前進。不得自行部署、force push、關閉原驗收門或擴大 scope。缺依賴一次列明，沿用已授權範圍，不反覆要求同一批准。
<!-- jcv-work-order:end -->
