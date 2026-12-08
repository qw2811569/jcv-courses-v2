# P4 課程獨立 repo — Claude Code 結果（2026-10-07）

結論：`jcv-courses` 已可在任意路徑獨立 `npm ci`／測試／建置，零 `/home/chenkuichen/app/test` 硬依賴。遊戲測試全綠；教材隔離 build 與原 layout 逐 byte 相同；run-all 49 步 31 過 18 紅，18 紅全部在「原 layout＋同樣可攜修補」的 baseline 以相同錯誤行重現，屬來源原有問題，搬遷 regression 為 0（找到 3 個已修）。只到 development readiness；沒有 commit／push／部署／SSH，原 self-media 未動（重新雜湊 4106＋105 檔，0 變動）。機器可讀收據：`migration/claude-p4-result.json`。

## 1. 做法

- **依賴**：新增 `package.json`／`package-lock.json`，pin 原 P1 root 實際解析到的版本（parse5 8.0.0、playwright 1.59.1、jsdom 29.0.1）。5 支檔把 `../../node_modules/parse5/dist/index.js` 改成 `'parse5'`；這個硬路徑在原處其實也找不到（原 `docs/self-media/node_modules` 不存在），所以原始 baseline 這幾步本來就紅。
- **repo root**：`../../../..`（推外層 P1 工作區）全改成 `lib/repo-root.mjs` 的 `REPO_ROOT`。這些用途只有 `.tmp` 暫存／收據、spawn cwd、印相對路徑，沒有讀 P1 程式。
- **瀏覽器**：6 支 check 寫死 Mac Chrome。改用 `lib/chromium-executable.mjs`：有 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 用它，Mac 上有 Chrome 照舊用 Chrome，其他主機用 Playwright Chromium。
- **P5 frozen inputs**：最小閉包 105 檔（P5 97、P3 6、P4 2；26 MB），由 strace 實測 run-all＋10 個 build 入口在原 layout sandbox 開過的檔，加上靜態路徑字面值取聯集；這兩棵樹底下 0 次目錄列舉，所以只複製部分不會改變 readdir 結果。
  - 佈局：`frozen-inputs/self-media-84e7cbd/docs/self-media/{stock-reports,podcast}`，repo 根的 `stock-reports`、`podcast` 是指向它的 symlink，lecture 原本的 `../../stock-reports`、`../../podcast` 不用改。
  - 為什麼留 `docs/self-media` 這層：P5 的 `sync-r80/r82` 會往上找含 `docs/self-media` 的目錄當 root，`research-coverage-view` 則是往上數 7 層。保留原形狀，兩種推導都停在 frozen root；如果攤平，前者會拋錯，或者往上找到外層工作區、寫回原檔。
  - build 會呼叫 P5 sync，它寫的檔只落在 frozen 副本裡，`research-model-manifest.json` 則經 `docs/self-media/lecture` symlink 寫回 P4 自己的檔。實測整輪 run-all 和 build 後 bytes 不變（idempotent），`npm run check:frozen` 仍 PASS。
  - `migration/frozen-inputs.json` 逐檔記 `path`、原 `sourcePath`、sha256、size、owner、`status`（`frozen-noncanonical`／`p4-generated-copy`）、原 git 狀態（61 檔 untracked、5 檔 modified）、consumer、會被課程重寫的檔。canonical 仍在原 self-media。
- **規則與文件**：`CLAUDE.md`（繁中、P4 scope、private 邊界、frozen inputs、遊戲契約，不繼承 P1 規則）；`AGENTS.md` 只指向 CLAUDE.md；另有 `README.md`、frozen README、`migration/p4-release-readiness.md`。

## 2. 修改檔案

- lecture 改了 27 檔（改前／改後 sha256 在 JSON 收據 `modifiedSnapshotFiles`）：
  - 可攜修補 25 支 `.mjs`/`.cjs`：build-classroom-929、build-course-materials、build-score-composition-929、check-929-consistency、check-conditional-surface-mutation、check-content-seams、check-current-course-sync、check-deck-diagram-scale、check-deck-fits、check-figures-render、check-final-checklist、check-flow-layout、check-flow-locations.test、check-outreach-facts、check-owner-requirements、check-owner-status-behavior、check-reading-diagrams、check-recompute-surface-mutation、check-rendered-tag-leak、check-run-all-wiring-mutation、check-tracked-validation-assets、check-user-requirements-consistency、run-all-checks、verify-live-mobile-r46、verify-pen-market-projection.cjs。
  - 2 份 README 改了啟動路徑：`presenter-sync/README.md`、`stock-game-929/real-mode/README.md`。
- 新增：`lecture/新手投資講座/lib/{repo-root,chromium-executable}.mjs`、`scripts/{check-frozen-inputs,verify-isolated-build}.mjs`、`package.json`、`package-lock.json`、`README.md`、`CLAUDE.md`、`AGENTS.md`、`frozen-inputs/`（105 檔＋README）、3 個 symlink，以及 `migration/{frozen-inputs.json, p4-release-readiness.md, claude-p4-result.md, claude-p4-result.json}`。
- 其餘 4079 個快照檔 bytes 未變。`source-snapshot.json` 未覆寫。課程內容、研究數字、私人備課與 archive 都沒改。

## 3. 測試（命令／exit／範圍）

| 命令 | exit | 範圍 |
| --- | --- | --- |
| `npm ci` | 0 | 41 packages，全來自 registry |
| `npm test` | 0 | 遊戲／presenter-sync server tests 64/64（真 HTTP、auth、revision、state persist、stale request，都是既有測試）＋ check:frozen |
| `npm run test:games:ui` | 0 | 13/13 Playwright，序列跑 |
| `verify-isolated-build.mjs --compare <baseline build>` | 0 | 6 個產物與原 layout baseline 逐 byte 相同；after-class 與出貨版相同 |
| `npm run check:frozen` ＋ 2 個反向控制 | 0／1／1 | 多 1 byte、多 1 檔都會紅 |
| run-all（最終狀態） | 1 | 31 PASS／18 FAIL，見 §4 |
| tracked-assets、wiring-mutation（scratch index） | 0 | 156 檔閉包 stage 在 `.tmp/verify-index` |
| 換一個絕對路徑的獨立副本：`npm ci`＋`npm test`＋`verify:build` | 0 | 驗完已刪除 |

## 4. run-all 紅燈分類

三組對照：A＝原始未修補、原 layout；B＝原 layout＋同樣可攜修補；新 repo。B 與新 repo 的 pass/fail 逐步一致。最終 18 紅的錯誤行逐行比對，18/18 與 B 相同。

- **來源原有問題（16 項）**：主因是出貨的私人備課頁 `奎叔完整備課-2026-09-15.html` 比主稿與 checks 舊。相關步驟：shipped-materials、conditional-appendix(+mutation)、conditional-surface(+mutation)、content-seams、flow-layout、flow-locations.test、figures-render、doc-counts、valuation-units、cross-doc-facts。其餘：Artifact receipt sha 不符（final-checklist、native-receipt-evidence、owner-status-behavior）；`current-materials-manifest` 宣告的 canonical sha 已過期（manifest-provenance）。依指示不修舊內容。
- **環境（2 項）**：開發 VM 沒裝 Python `pypdf`（outreach-facts），連帶 current-course-sync 讀不到它該產生的收據。
- **4 項只在 A 紅**（build-course-materials、929-consistency、deck-fits、deck-diagram-scale）：原因是原始的 parse5 硬路徑和 Mac Chrome 路徑；修補後在 B 與新 repo 都 PASS。
- **搬遷 regression：找到 3 個，已修**：
  - wiring-mutation 原本要求「巢狀 repo」，獨立 repo 下改成要求檔案屬於 `REPO_ROOT`。
  - tracked-assets 原本拿 symlink 底下的路徑去問 git，現在先解析成真實路徑。
  - wiring-mutation 的 legacy allowlist 變體寫死 basket 的 symlink 路徑，同樣改成先解析真實路徑。

## 5. 已知限制

- tracked-assets 與 wiring-mutation 要等 closure 真的 commit 才會在預設 index 綠；目前只在 scratch index 驗過。驗證時 `git add` 進 scratch index，會在 `.git/objects` 留 154 個未引用 loose object（7.4 MB）。`.git/index` 從未建立。
- run-all 第 1 步會改寫出貨的 `分享教材/after-class.html` 與 `source-manifest.json`，這是原設計。快照裡的 `source-manifest.json` 本來就是過期的，我跑完已還原成快照 bytes。要隔離就用 `npm run build:materials`／`verify:build`。
- 完整 build 的 classroom／private 與出貨版不同，原 layout 也一樣：出貨版是凍結的舊回合，不是搬遷造成。
- `完整備課網站驗收/`、`archive/` 內的歷史收據 script 仍寫死 Mac 路徑與舊 layout。它們是證據，沒改；`capture-r69/r70` 也還是 cwd＝舊 P1 root 的一次性腳本。
- 部署：`deploy-*.sh` 預設 `jcv-dev`，不得在開發期執行。pen-game、presenter-sync 沒有部署腳本。`/invest-class/course|signup|host|dashboard/` 的來源檔不在本 repo。線上 nginx／systemd 都沒驗（D7 停點仍在）。
- frozen inputs 是 2026-10-07 的工作樹 bytes；P5 canonical 之後再變，不會自動同步。
- 證據 log 放在 `.tmp/evidence/`（gitignored，sha256 列在 JSON 收據），原 layout sandbox 已刪，只保留 baseline build `.tmp/trace-root/out-full/`。

## 6. 交 Codex

`npm ci && npm test && npm run test:games:ui && npm run verify:build && npm run check:frozen`。`check:all` 的預期是 18 紅，原因如 §4；要看兩個 index gate 綠，需先 stage closure（或 commit）。路由、auth、allowlist、rollback 見 `migration/p4-release-readiness.md`。
