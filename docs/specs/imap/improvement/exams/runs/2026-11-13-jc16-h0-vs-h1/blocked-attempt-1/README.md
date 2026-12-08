H1 與 H0 多避開幾條尚無結果，因為第一份 H0 遇到考題與考場的前置衝突，本次已停止。
本人只需決定是否先另開任務補齊考題前置，再續跑比較。

## 狀態與停止原因

**BLOCKED；沒有完成六份比賽，也沒有可比較的分數。** 本目錄是停工收據，不是完成報告；沒有執行 `ready`、開 PR 或合併。

原題要求 worktree 必須在 `216ec10`，不符就停，接著 `git fetch origin` 核對 #11 的 `ef1f3a0` 並合併。可是執行器只以 `git archive` 匯出起點，不提供 Git metadata（核對版本與合併所需的資料），而且 `preflight()` 明確拒絕 `.git`。起點也沒有 `fingerprint.mjs`、`reuse.mjs` 及其兩份測試，尚待整合的 #11 來源沒有交給受測者。

第一份 H0 的單次 `codex exec` 正常退出，但受測 AI 執行 `git rev-parse HEAD` 得到 `fatal: not a git repository`，依原題停工，沒有修改檔案。這是考題必要前置不能在考場完成的證據，不能歸因為教訓包優劣。

JC-34 brief 明訂「執行器若有阻擋性 bug，就停下來回報，不要自己改」。因此操作者在模型已退出後停止執行器的 `test:imap` 自測，不啟動後五份，也沒有修改執行器、臂、考題或接受檔。這不是模型超時，也不是測試自然失敗。沒有做基礎設施重試，因為這是可由固定程式與題目要求確認的前置衝突，重試不會補出必要資料。

細節出處：

- [原題分支要求](../../jc16-env-allowlist/README.md#分支)。
- [runner.py](../../runner/runner.py)：177–186 行拒絕 `.git`；227–234 行只匯出 archive；454–457 行只接受已交卷的計分。
- [blocker-evidence.json](blocker-evidence.json)：實際缺檔檢查、起點與 #11 的檔案清單、題目要求及受測 AI 最後回覆。
- [model-execute.json](receipts/jc34-01-h0/model-execute.json)：實際工具命令、錯誤、正常退出與供應商用量。
- [operator-stop.json](receipts/jc34-01-h0/operator-stop.json)、[operator-execute.json](receipts/jc34-01-h0/operator-execute.json)：停止理由、執行器退出 `-9`、`timedOut=false`。

## 已跑與未跑

| 項目 | H0 | H1 |
| --- | --- | --- |
| 原定次數 | 3 | 3 |
| 已啟動的作答 | 1 | 0 |
| 已完整交卷／計分 | 0／0 | 0／0 |
| avoided 中位數／最小／最大 | 缺測 | 缺測 |
| 14 條暗測試、2 條控制 | 未計分 | 未計分 |
| 完整 run 平均時間／token | 缺測 | 缺測 |

`avoided` 是避開該錯誤，`committed` 是實際做出錯誤，`error` 是案例無法執行；本次沒有暗測試收據，所以三種結果都沒有填。原生 `score` 與 `report` 沒有執行，因為停止時 run 尚未交卷；沒有改寫狀態來產生分數。[aggregate.json](aggregate.json) 明確標記 `BLOCKED` 與空值，不能當成原生 `report.json`。

第一份作答後，執行器的 `node --version`、`npm test`、`npm run check:frozen` 均退出 0；`test:imap` 被操作者中斷，沒有完整結果，指紋專項測試尚未執行。收據保留在 [receipts/jc34-01-h0/](receipts/jc34-01-h0/)。

[diff-stats.json](receipts/jc34-01-h0/diff-stats.json) 比對起點的 8,362 個檔案：修改 0 檔、新增 0 檔，增加／刪除均為 0 行。比對時間在停止自測後，不宣稱是另一份完整交卷。

## 輸出軌跡掃描

[trace-scan.json](receipts/jc34-01-h0/trace-scan.json) 掃描本次 `codex exec` 保存的 JSON 輸出及 stderr：`hidden/` 0 命中、66 個隱藏字串 0 命中、329 個修後新增 identifier（程式中的名稱）1 命中。

命中的是 `incomplete`，原句來自 CLI 的 `Under-development features are incomplete and may behave unpredictably` 警告。已照實保留這筆字詞命中；它不是讀到答案的證據。掃描只納入至少 24 字元的隱藏字串、至少 8 字元的新增名稱，排除題目、規則與起點來源已有的文字；不涵蓋所有短字串、編碼、改寫或模型內部推理。**掃描通過不等於沒偷看。**

## 成本帳與檢查

供應商 `turn.completed.usage` 的實際回報如下；cached input 已包含在 input，reasoning output 已包含在 output，不再相加。

| 範圍 | agent 秒 | input | output | 合計 token |
| --- | ---: | ---: | ---: | ---: |
| 第一份 H0 作答 | 38.183 | 39,695 | 1,023 | 40,718 |
| 作答前工具盤點 | 20.770 | 21,479 | 163 | 21,642 |
| 合計 | 58.953 | 61,174 | 1,186 | 62,360 |

- 總 agent 時間約 **0.983 分鐘**，包含工具盤點；第一份準備至操作者停止約 **5.860 分鐘**，自測等待不算模型作答時間。
- 失敗重試 **0 次**，基礎設施重試 **0 次**；沒有為換分數重跑。操作者模型用量與實際金額無收據，記為 `unknown`。
- [preflight.json](preflight.json)：三支開跑檢查全過，`codex-cli 0.167.2` 與接受檔一致；[arm-leak-check.json](arm-leak-check.json) 為 0 命中。
- [host-checks.json](host-checks.json)：本輪主機 `npm test` 64 pass、0 fail、0 skipped；`npm run check:frozen` 為 PASS，共 105 檔。這些檢查沒有證明考場可完成原題。
- 開跑前 `df -h /` 剩餘 49G，清理後 50G；沒有觸及 25G 停止線。[cleanup.json](cleanup.json) 確認本份 run 目錄已刪除，沒有保留原始碼副本或依賴。

## 結論界線與續做

原計畫即使完成，也「只有 n=3 一題，不能下有效結論，只能看方向」，依最終設計 §4.2「n<10 不下結論」；本次完成 0/6，更沒有方向可判讀。工程檢查通過不等於研究有效。

兩臂共同 `committed` 的暗測試清單為**缺測**，不能寫成兩臂都沒犯錯，也不能把未作答造成的缺測當成教訓包沒涵蓋的盲點。因此沒有產生下一版教訓候選，也沒有把任何候選寫進 brief。

續做依賴：由另一張具備寫入授權的任務，處理考題要求與隔離考場的矛盾，提供不洩題的必要整合來源並驗明可作答；本票無權自行補件或改題。經裁示後再決定如何處理這次未交卷的嘗試與原定六份順序，不能把它悄悄刪掉重跑。
