# P4 GitHub 機器切換準備收據（JC-39）

三個 job 都已補齊 GitHub 機器的切換條件，不能搬的 job 為零；這次未實跑 hosted（GitHub 提供的機器）。本人目前不用動手；設變數與改可見度留待本人另案確認，本任務不執行。

## 路由與相容性

沿用 OPS-3 `docs/ci-hosted-fallback.md` 的 `&& 'ubuntu-24.04' || fromJSON(...)` 寫法，三個 job 的 `runs-on` 完全相同。固定 `ubuntu-24.04` 是為了保留現有手動路徑與 OPS-3 的 OS 版本，避免 `ubuntu-latest` 更新時連帶改變系統環境。

優先順序如下：

1. `pull_request` 的 head repo 與 `github.repository` 不同時，固定選 `ubuntu-24.04`，不受 repo 變數影響；缺少 head repo 也走 hosted。
2. `workflow_dispatch` 保留原 `runner` 選單：選 `hosted` 走 GitHub，選 `self-hosted` 走原 CI 專用機，即使變數為 `true` 也以手動選擇為準。這沿用 OPS-3 的明確 override（手動指定優先）語意。
3. 其餘事件在 `vars.CI_HOSTED_AVAILABLE == 'true'` 時選 GitHub；沒設、`false` 或其他不匹配的值走 `[self-hosted,jcv-ci-1,p4]`。字串比較遵循 GitHub expression 的大小寫不敏感規則。

使用 `github.event.inputs.runner` 讀取原選單的字串，讓三個 job 能共用同一條 expression。migration workflow 沒有 dispatch 事件，因此該分支不會啟用，也不新增事件。保留原 PR 目標分支、push 分支與 IMAP 路徑條件。quick-checks 維持 5 分鐘；兩個 IMAP job 沿用相同路由條件，hosted 上限為 25 分鐘，self-hosted 保留 15 分鐘，讓 hosted 的冷安裝有餘裕。

下表假設 job 已符合原事件及路徑條件；`p4-ci.yml / imap-tests` 仍須等 `quick-checks` 成功且 `imap-changed == 'true'`。

| Workflow / job | 同 repo PR，變數沒設或 false | 同 repo PR，變數 true | fork PR，變數任意 |
| --- | --- | --- | --- |
| `p4-ci.yml / quick-checks` | `[self-hosted,jcv-ci-1,p4]` | `ubuntu-24.04` | `ubuntu-24.04` |
| `p4-ci.yml / imap-tests` | `[self-hosted,jcv-ci-1,p4]` | `ubuntu-24.04` | `ubuntu-24.04` |
| `imap-market-migration.yml / imap-tests` | `[self-hosted,jcv-ci-1,p4]` | `ubuntu-24.04` | `ubuntu-24.04` |

`p4-ci.yml` 原 push 事件也按變數切換；dispatch 選單的兩個選項分別強制選回對應的機器。migration workflow 仍只接兩個原有目標分支的 PR，不因本次修改而在預設分支 PR 自動執行。

## 乾淨 Ubuntu 的逐 job 依賴與時間估計

所有 job 都明確使用 Node 24（沿用原版，符合 package 的 Node >=22）、`npm ci --ignore-scripts --no-audit --no-fund`、`TZ=Asia/Taipei`、`LANG=C.UTF-8`。Python 3、Bash、Git 與 npm 是標準 Ubuntu runner／setup-node 提供的工具，無外部 Python 套件需求。TZ／LANG 在兩種機器都明確設定，因此「未設變數＝行為不變」是指 runner 路由；環境設定的相容性仍須以本 PR 的 self-hosted IMAP 綠燈驗證。

| 可搬的 job | 工作與補齊的依賴 | self-hosted 時間參考與來源（hosted 安裝額外時間未量） |
| --- | --- | --- |
| `p4-ci.yml / quick-checks` | admission/bootstrap 的 stub 測試、Bash 語法、遊戲 HTTP 測試、105 個 frozen inputs；不使用瀏覽器，因此不安裝 Chromium 或字型。 | 約 1–2 分鐘；[2026-11-12 run](https://github.com/qw2811569/jcv-courses/actions/runs/43232798871) 的 job 為 14:01:19–14:02:22 UTC，63 秒。 |
| `p4-ci.yml / imap-tests` | 離線 IMAP、臨時 localhost Chromium、monitor 假傳輸／臨時 Unix socket、package 與權限正負件。hosted 先執行 `npx --no-install playwright install --with-deps chromium`，由 Playwright 1.59.1 的 Ubuntu 24.04 dependencies 一併安裝 `fonts-wqy-zenhei` 中文字型；self-hosted 保留原本只下載 Chromium 的無特權步驟。 | 約 13 分鐘；[同一 run](https://github.com/qw2811569/jcv-courses/actions/runs/43232798871) 為 14:03:43–14:16:31 UTC，768 秒。 |
| `imap-market-migration.yml / imap-tests` | 同上，另含 `npm test`。hosted 的 Chromium OS 依賴與中文字型使用相同步驟，self-hosted 不新增 sudo；不是 github-hosted 時預設保留原 Chromium 安裝步驟。 | 約 12–13 分鐘；[2026-11-11 run](https://github.com/qw2811569/jcv-courses/actions/runs/43076085392) 為 18:18:06–18:30:09 UTC，723 秒。 |

這些是近期 **self-hosted 實測的同速估計**，不是 hosted 量測或計費數字。hosted 的冷下載、安裝與速度仍未實跑量測；因近期 IMAP 已需 12–13 分鐘，兩個 IMAP job 只在 hosted 把 timeout 放寬至 25 分鐘，self-hosted 仍為 15 分鐘，quick-checks 仍為 5 分鐘。放寬後的 hosted 時限是否足夠也尚未實跑證明；不為了本次收據消耗私有 repo 的 hosted 額度。

**不能搬的 job：已查，無。** CI 涉及的 systemd／runner／權限測試使用 stub、合成 facts、臨時資料與 socket；不安裝真實服務，不接正式通知或 FinMind，也不依賴 VM 專用秘密。此結論不代表正式 systemd、正式資料或 native（真實主機）驗收已在 hosted 通過。

## fork PR 與公開前界線

- 兩個 workflow 都沒有 `pull_request_target`，沒有 `secrets` context，只有 `permissions: contents: read`；checkout 保留 `persist-credentials: false`，npm 不跑 lifecycle scripts。
- fork PR 的三個 job 在本版 expression 中都強制選 GitHub 機器，不讀 repo secrets。Playwright 透過 sudo 安裝 OS 套件的步驟只允許 `runner.environment == 'github-hosted'`。
- 這是所修改 workflow 的路由保護；PR 可以改 workflow，所以這條條件不能取代 runner 存取／派工層的限制。依 OPS-4，**不可只合入此 PR 就把 repo 公開**。
- 本任務沒有修改 runner 註冊、CI 專用機、ruleset、branch protection、可見度、變數或 secrets，也沒有觸發 hosted／手動工作流。

公開前仍由本人／O1 另案處理，這裡只列待辦：

1. 按 OPS-4 完成內容、歷史與發布面的公開風險核准，再由本人確認可見度變更。
2. 在實際切換前核對已採用本版 workflow，再設定 `CI_HOSTED_AVAILABLE=true`；本人／O1 決定與可見度變更的順序，避免私有期間意外消耗 hosted 額度。
3. 在 runner 註冊／派工層移除或隔離公開 repo 對自有 VM 的存取，確認可修改的 PR workflow 或手動 override 不能繞回 VM；本開關不是這一層的防線。
4. 盤點所有仍帶 self-hosted workflow 的 branch／tag；包含 `feat/imap-v34`、`feat/imap-v35-stability` 及 OPS-4 提及的 `p4-refdata-shadow.yml`，不能把列舉當成完整清單。核對各入口是否仍使用及應採用哪版 workflow；這些分支的回補、退役與 runner 存取不在本票施工範圍。
5. 公開後依核准政策驗收一個 fork PR 的實際 runner、唯讀權限及完整測試；在此之前不宣稱 repo 整體已可安全公開。

## 本輪驗證與收據

- 開發環境驗證 PASS，revision 131；僅在 JC-39 worktree 施工。
- `actionlint v1.7.12`：兩份 workflow PASS，沒有 ignore 規則。下載核對官方 release 的 SHA256。
- PyYAML 解析實際修改前後 YAML，再用 GitHub 的 `@actions/expressions 0.3.61` 解析及執行原文 `runs-on`。38 組適用路由案例，並以相同案例額外驗證 IMAP 的 25／15 分鐘 timeout，共 62 個斷言。路由案例涵蓋變數未設／false／其他值／true、同 repo PR、push、fork、缺 head repo、兩個 dispatch 選項。修改前 20/38 符合新需求，修改後 38/38；三個 job 的 variable-true 與 fork-unset 負件均已先重現。這是條件模擬，不是 GitHub 實際分派證明。
- 主機 `npm test`：64 pass、0 fail、0 skip，並含 frozen inputs 105 檔 PASS；另外 `npm run check:frozen` PASS。
- 原 admission 11 tests、bootstrap 4 tests 及三份 bootstrap shell 語法檢查 PASS；未在本機跑完整 `test:imap`。
- PR 由 Herdr ready 推送建立，預期變數未設時仍由 `jcv-ci-1-p4` 執行；必須以本 PR 同 head 的 `quick-checks` 與 `imap-tests` 全綠、runner labels 與 skipped hosted 安裝步驟回讀為準，結果補入任務 Proof artifact。上面的歷史 run 只用來估時間。
- 靜態安全檢查、指令原始輸出、條件模擬器、近期 API 時間收據及獨立 Claude 審查報告（首輪提出 1 major、4 minor；修後 head 仍待新增審查輪次）由同一 Proof artifact 保存，不加入程式 commit。

## Not proven

- 未實跑 GitHub-hosted、fork PR、改公開後流程、冷快取時長及 hosted 額度；沒有設定切換開關。
- 本 PR 不會觸發 migration workflow 原有的兩個目標分支，該 job 只有本輪靜態／條件驗證，沒有本 PR 的原生執行收據。
- 未處理其他 branch／tag 的 workflow、外部派工控制或 runner 註冊，也未完成 OPS-4 的公開風險核准。
- 未做正式／native／部署驗收；離線 fixture 綠燈不代表那些驗收通過。
