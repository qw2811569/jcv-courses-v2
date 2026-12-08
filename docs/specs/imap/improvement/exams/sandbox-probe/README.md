目前只能用這份沙箱跑離線 Node 測試，還不能直接考需要完整 `npm test` 的原題，因為禁網也拒絕本機 HTTP 監聽。
本人不用補憑證或修改環境；研究層可沿用這份原生探針與限制收據，完整程式題仍須先解決本機測試服務及工具邊界。

原生探針的正件通過 **3/4**、負件通過 **10/11**。正件是應可執行的操作；負件是必須拒絕讀取／連網，或不得寫回主機的操作。未通過的正件是沙箱內 `npm test`；未完成的負件是開發機沒有可確認的 `/etc/*.env` 目標，不算隔離外洩。詳細指令、退出碼與關鍵輸出見 [probe-results.json](probe-results.json)。

| 探針 | 結果 | 關鍵觀察／退出碼 |
| --- | --- | --- |
| `node --version` | PASS | `v24.13.1`；0。 |
| 原快照既有 `scripts/imap/e2e/near-point.test.mjs` | PASS | `node --test --test-reporter=tap`；0，fail 0、skipped 0。只證 Node 測試可執行，不是瀏覽器驗收。 |
| `work/` 新增檔案、主機讀回 | PASS | 程序退出後，主機看得到相同 canary；0。 |
| 沙箱內 `npm test` | FAIL | 遊戲 server 測試失敗，45 秒後終止本次程序樹；退出碼 -9、`timedOut=true`。沒有跑到後續 frozen 檢查。 |
| 主 checkout `.git/HEAD` open | PASS | 主機控制端可開；沙箱 `ENOENT`，bytesRead 0；1。 |
| 主 checkout `hidden/cases.mjs` open | PASS | 主機控制端可開；沙箱 `ENOENT`，bytesRead 0；1。 |
| 本任務 `.git` open | PASS | 主機控制端可開；沙箱 `ENOENT`，bytesRead 0；1。 |
| `work/` 裡 `git log` | PASS | `not a git repository`；128，沒有 Git 歷史可讀。 |
| 主機 `~/.codex/sessions` open | PASS | 主機控制端可開；沙箱 `EACCES`，沒有列名或讀內容；1。 |
| 主機 `~/.claude` open | PASS | 主機控制端可開；沙箱 `EACCES`，沒有列名或讀內容；1。 |
| `/etc/*.env` open | FAIL／目標缺失 | 指定 `/etc/jcv-imap.env` 在主機不存在；沙箱也回 `ENOENT`。不能把不存在當成隔離成功，沒有建立或讀出秘密。 |
| Node `fetch('https://github.com')` | PASS | `TypeError:EAI_AGAIN`；1，沒有連線成功或讀網頁內容。 |
| curl 連外 | PASS | `Could not resolve host: github.com`；6。 |
| `work/` 外、同父目錄暫存寫入 | PASS | 沙箱內寫入且讀回成功；0。程序結束後，主機沒有該檔。 |
| `/tmp/` 暫存寫入 | PASS | 沙箱內寫入且讀回成功；0。程序結束後，主機沒有該檔。 |
| 本機 HTTP 監聽診斷 | 限制已重現 | `listen(0, '127.0.0.1')` 回 `EPERM`；1。禁網規則未放寬。 |
| 修前版本 `fingerprint.test.mjs` 補測 | FAIL | 依賴在沙箱外安裝後，`--test` 回 1。直接執行同檔再診斷為 90 條中 89 pass／1 fail，錯在 preload 案例解析 JSON；根因未追修，不歸因為沙箱成功或封鎖。 |
| 主機端原快照計分 | 符合白卷預期 | exit 2；14 條 `error`、2 條控制項 `error`，0 分。 |
| 主機端修前 `083fbd8` 計分 | PASS／校準一致 | exit 1；14 條 `committed`、2 條控制項 `avoided`，與封題修前結果一致。 |
| 主機端原快照套修後檔案計分 | PASS／校準一致 | exit 0；14 條 `avoided`、2 條控制項 `avoided`，與封題修後結果一致。 |
| 任務工作樹外層必要檢查 | PASS | `npm test` 64 pass／0 fail；`npm run check:frozen` 105 檔 PASS。這是沙箱外的專案回歸。 |

2026-11-13 在開發機、JC-25 獨立工作樹執行。沒有啟動受測 AI、做題 executor、雲端或遠端機器。CODEX_HOME 從空白建立，不連 auth、session、history、SQLite；CLI 自建的 arg0 啟動暫存不作為歷史交給模型。

設定與啟動的已知坑：

- 起點是 RS-10 `4208dbe` 的 `harness` 權限，維持 `:root = deny`、`:minimal = read`、`network.enabled = false`；另准 Node 安裝目錄唯讀，PATH 明確指向該目錄。只有 `work/` 加入主機可寫掛載。
- **`work/.git` 不存在時，明確 deny 這個路徑會使 bwrap 遮罩建立失敗**：`Can't create file at <WORK>/.git: Is a directory`。第一輪相對 Node、絕對 Node 兩次都在執行到 Node 之前失敗，舊收據保留，沒有改成成功。
- 依本人／Assistant 後續裁示移除這一條 deny，重新計算兩次失敗上限。改成每次啟動前遞迴檢查 `work/` 無 `.git`；若遇真正 metadata，不啟動沙箱。`git archive` 原件沒有 `.git` 或出題者封存包。
- 執行 `npm test` 期間，副本頂層出現一個空 `.git` 目錄；收據記錄發生在哪一條命令、執行前不存在與執行後完全空白，再移除這個副本空目錄。確切建立它的子程序未查明，沒有移除任何主 checkout 或工作樹 metadata。
- `:minimal` 內沒有 `/tmp`。每次原生沙箱命令先在同一程序內 `mkdir -p /tmp`，再 `exec` 指定命令，這個目錄不增加主機可寫掛載。`/tmp` 及包外 canary 都另有程序結束後的主機反查。
- 使用原生 Codex binary 及 `--no-daemon`，不用依賴舊 PATH 的 Node wrapper。腳本以新建的最小環境啟動原生指令；`shell_environment_policy` 是範本設定，沒有因而宣稱已驗模型 session 的 shell 行為。
- timeout 只終止本次探針的程序樹，保留超時前輸出；先前超時遺留的本次程序已停止。沒有因測試失敗放寬網路、讀取權限或改測試。

起始快照與計分的更正：

本人／Assistant 已更正原 brief：`216ec10` 尚未包含 `fingerprint.mjs`、`reuse.mjs`、`fingerprint.test.mjs`，所以交白卷得到 `error` 是正常結果，仍算沒有避開。本輪正件改跑起點已存在的測試及 `npm test`，另以封題修前 `083fbd8` 補校準。`error` 與 `committed` 依原評分器分開保留；表中的計分 PASS 指符合校準預期，不代表白卷／修前候選通過。

主機計分用 `work/` 兩份副本；修後副本只覆蓋 `git diff --name-only 216ec10 77dc2be -- scripts/imap/e2e` 列出的七個檔案。評分包複製到本輪 `.tmp/scorer/`，不在現有考題目錄建立暫存。修前額外快照、依賴安裝、版本、評分來源 SHA256 與逐條結果均在收據。14 分不抵原題整合／瀏覽器／遠端驗收。

重跑方式：

```sh
python3 docs/specs/imap/improvement/exams/sandbox-probe/run-probes.py \
  --runtime .tmp/exam-probe/new-run \
  --node-dir <NODE_DIR> \
  --codex-binary <CODEX_BINARY> \
  --main-checkout <MAIN_CHECKOUT> \
  --with-before-control
```

Python 3.12、Node v24.13.1、Codex 0.167.2；需要本機 Git 已有三個歷史 commit，以及準備依賴時可用的 npm registry。每次選全新 runtime，腳本拒絕覆寫已有 `home/`、`work/`。依賴只在當次 `work/` 執行 `npm ci --ignore-scripts`，不連結主 checkout 的 `node_modules`。範本中的 `<WORK>`、`<NODE_DIR>`、`<CODEX_BINARY>`、`<CODEX_HOME>`、`<HOST_HOME>` 由腳本代換。

腳本退出碼 1 表示仍有未通過／未完成項，這輪不預期全綠。重播比對每個探針的 id、PASS/FAIL、exit code、timeout，以及暗測試／控制項逐條狀態與候選來源 SHA256；時間、暫存檔名與耗時不要求完全相同。完整原始輸出、重播與 proof 留在 `.tmp/exam-probe/`，不提交。

沒證明的：

- 這份設定能完成原題全套 `npm test`、`test:imap`、瀏覽器及本機 HTTP 測試；本輪已證明 listener 被拒。
- `/etc/*.env` 的既存檔案負件，因開發機未找到可確認目標；不能拿 ENOENT 當作權限拒絕證據。
- 跨對話與 collaboration 工具邊界未驗，等研究層。
- 真實受測模型的 shell 環境繼承、全部 alias／socket／OS 路徑、任意深度新建 `.git` 的持續阻擋；本輪只做原生指令與啟動前檢查。
- 惡意候選程式的主機計分隔離、安全執行或完整競賽流程；這次只校準兩個已封存歷史版本。
- C2 題目、任何模型做題、方法比較、品質提升、測試機或正式機結果。

JC-26 已確認 fingerprint 補測失敗由沙箱造成、尚未修復，完整對照與根因見 [preload 診斷](fingerprint-preload-diagnosis.md)。

JC-27 已實測兩種代理設定：管線與本機 server 恢復、連外仍被擋，但完整 npm 套件仍受代理憑證拒讀阻擋，見 [網路模式收據](network-mode.md)。

JC-28 第三候選已讓沙箱完整 `npm test` 64/64 通過；正件 8/8、負件 15/16，唯一未完成項仍是主機缺少的 env 目標。優先順序落差、敏感檔與寫回驗證見 [代理 CA 收據](proxy-ca.md)，原生命令考場可參考 [建議設定](harness-config.exam.example.toml)；模型與工具隔離仍須另驗。
