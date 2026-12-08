# IMAP v3.5 L1 雲端開發報告

## 基線與範圍

- initial HEAD：`a5a8a52972b34de4fddf7f6fe873d1c7280c351f`（已於開工時以 `git rev-parse HEAD` 核對）。
- 只修正 IMAP status producer/consumer/render status、`scripts/imap/imap-admin` 安全讀取與 readiness 步驟；未改 rubric、財因子、研究數字/結論、archive 或 frozen inputs。
- brief 指定的 `docs/specs/imap/reviews/2026-10-14-v33-go-claude-review.md` 不存在於此 initial HEAD；已以 `find`/`rg` 核對，沒有臆測其內容。

## 修改與 producer/consumer

1. Producer：`pipeline/publish.mjs` 在 `lastFailure` 保留內部 `reasonCode`/`attemptedAt`，新增最長 160 Unicode code points 的 `message`。原錯誤文字先清控制碼；路徑、URL、credential/token/secret 形狀一律丟棄並改用安全通用說明。`run-live.mjs` 將真實 error message 傳至此邊界處理。
2. Consumer/renderer：`page-v3-client.js` 只接受有界 `lastFailure.message`，並以 DOM `textContent` 顯示；不解析 HTML，舊 status 沒有 message 時保留通用文案。
3. Root boundary：`imap-admin status` 將 runtime-owned site 檔的完整讀取降權給 `jcv-imap`，附 `O_NOFOLLOW`、regular-file 與 4 MiB 上限；root-owned 檔的 digest 亦拒絕 symlink/特殊檔/無界讀取。既有 command 介面不變，沒有實裝新 helper。
4. Runbook：readiness 明定禁止 root recursive chmod/chown runtime tree，必須沿用降權窄 helper，異常檔案 fail closed。

## 測試結果與限制

- `node --test .../pipeline/continuous.test.mjs`：固定 fixture，驗證 status 訊息保留、遮罩與 160 字上限。
- `node --test --test-name-pattern='status failure copy' .../render/page-v3.test.mjs`：PASS，只執行靜態 renderer/client 邊界測試。曾因參數順序錯誤使整檔測試啟動，5 個 browser boundary case 因本環境沒有 Playwright Chromium 而失敗；未下載、未開瀏覽器，其餘 7 個 Node case 當次通過。
- `python3 scripts/imap/test-deploy-scope.py`：固定本機 fixture，驗 regular file，並驗 symlink、超限與特殊檔 fail closed；不讀 secrets、不連外、不呼叫正式 helper。
- 未執行 VM/GCP、SSH、部署、FinMind/外部行情、Telegram 或瀏覽器測試。
- `npm test`：PASS（64 個 games tests 與 frozen-input manifest 105 files）。`python3 -m py_compile scripts/imap/imap-admin scripts/imap/test-deploy-scope.py` 與 `git diff --check`：PASS。

## 未解問題

- 缺少 brief 所指 v3.3 go review 原檔，總管收件時仍應確認是否需從其他 worktree 補入，不應由本線作者重建其內容。
- 正式主機上的 user，filesystem ownership 與 `runuser` 路徑僅能在已授權 O1 窗口做 native readback；本次未部署，不宣稱正式驗收。
