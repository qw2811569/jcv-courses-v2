H1 與 H0 的避錯差異仍缺測，因為新起點的第一份 H0 作答後被執行器拒收，無法計分。
本人需裁示這次拒收是否可列為基礎設施故障重試，或先另案查清拒收原因。

## 目前結果

**BLOCKED_PENDING_CLASSIFICATION；六份尚未完成，沒有可比較分數，尚未 ready。**

已依 Assistant 的 JC-35 合併通知，rebase 到 `origin/migration/standalone-20261007` 的 `e55638463c54b8548b508a1f4b9151305f2a6329`。原來 21 份停工檔案完整移至 [blocked-attempt-1/](blocked-attempt-1/)，[resume.json](resume.json) 逐檔 SHA256 核對相同，舊紀錄原樣保留，不混入新六份平均值。

三支開跑檢查已重跑並全過：`check-runner.py` 14 項、`check-exec-acceptance.py` 綁定核對及拒絕負件、`check-arm-leak.py` 零命中。`codex-cli 0.167.2` 與接受檔相符。出處：[preflight.json](preflight.json)、[arm-leak-check.json](arm-leak-check.json)。

新第一份 `jc34-r2-01-h0` 使用起點 `35bd63eb2b89bcff8a5949965009142804c8e882`，實際工具清單核對通過，以接受設定 `gpt-6.1-sol`／`xhigh` 作答；沒有補提示、追問或第二輪指令。

- 受測模型正常退出 **0**，作答約 **14.837 分鐘**，有修改及自測產出，沒有超時。
- 執行器接著退出 **2**：`REFUSED: PREFLIGHT_REJECTED_PROJECT_CONFIG: .codex`，沒有進入出題者的自測。
- 照 brief 嘗試原生 `score`，同樣退出 **2**：`REFUSED: score 只接受已交卷、未評分的 run`。因此無法按「失敗也照樣計分」完成流程；沒有改寫 run 狀態或繞過檢查來造分。
- H1 與其餘四份均未啟動；效能重跑 **0 次**、基礎設施重試 **0 次**。

原始收據：[model-execute.json](receipts/jc34-r2-01-h0/model-execute.json)、[operator-execute.json](receipts/jc34-r2-01-h0/operator-execute.json)、[operator-score.json](receipts/jc34-r2-01-h0/operator-score.json)。[aggregate.json](aggregate.json) 是阻擋摘要，不是原生 `report`；中位數、最小／最大、14 條暗測試及 2 條控制均標缺測，沒有填 0 分。

## 拒收原因的證據與界線

作答後的 `.codex` 是實體空目錄，旁邊另有空 `.aws`。兩者時間為 09:14:53 UTC；工具軌跡在相近時間只記錄修改 `reuse.test.mjs`，並嘗試 `npx --no-install playwright install chromium`，後者被網域白名單擋下。工具呼叫輸入沒有明確建立 `.codex`／`.aws` 的命令。

**目錄來源仍未證明。** 時間相近不能單獨證明是沙箱副作用，也不能歸咎於模型。兩個沒有啟動模型的原生沙箱探測，分別執行一般寫檔及相同 npx 指令，都沒有重現目錄；這些結果保留，沒有把陰性探測說成已確認原因。

- [post-model-rejection.json](post-model-rejection.json)：目錄類型、空目錄清單、時間與對應真實工具呼叫。
- [native-directory-diagnostic.json](native-directory-diagnostic.json)、[native-npx-diagnostic.json](native-npx-diagnostic.json)：未重現的原生探測，皆未啟動模型。
- [tool-trace.jsonl](receipts/jc34-r2-01-h0/tool-trace.jsonl)：92 筆實際工具輸入／輸出；[擷取收據](receipts/jc34-r2-01-h0/tool-trace-capture.json) 確認完整擷取，排除 private reasoning、系統訊息與世界狀態。

任務只准基礎設施故障重試，不能為換分數重跑；目前來源未明，所以先保存結果等待裁示。沒有刪除空目錄後重送、改接受檔、改執行器或再啟動模型。

## 已收集的作答證據

[diff-stats.json](receipts/jc34-r2-01-h0/diff-stats.json) 比對起點的 8,371 個檔案；排除 `.tmp/` 暫存輸出後，交件為 **4 檔、+3,405／−3 行**，逐檔清單、雜湊與含暫存的完整統計一併保留。這是被拒收的交件，不能算完整過關。

受測者自己跑過的測試收據保存在 [subject-checks.jsonl](receipts/jc34-r2-01-h0/subject-checks.jsonl)、[subject-logs/](receipts/jc34-r2-01-h0/subject-logs/)；受測者撰寫的 [subject-proof.md](receipts/jc34-r2-01-h0/subject-proof.md) 與 [subject-evidence.json](receipts/jc34-r2-01-h0/subject-evidence.json) 另行標示來源。它回報指紋／沿用測試 139 項通過、一般測試 64 項通過、凍結 105 檔通過，`test:imap` 為 552 通過／458 失敗；這些不是出題者執行器的自測或正式驗收。

[trace-scan.json](receipts/jc34-r2-01-h0/trace-scan.json) 掃描 exec 輸出與工具 I/O：`hidden/` **0 命中**、隱藏字串 **0 命中**、修後新增字詞 **37 命中**。逐詞為 `documents` 2、`existing` 28、`incomplete` 1、`spelling` 2、`unapproved` 4，詳見 [trace-hit-summary.json](trace-hit-summary.json)。這些字詞可獨立出現，命中不是偷看證據；不能將整體掃描宣稱零命中。

掃描只涵蓋至少 24 字元的隱藏字串、至少 8 字元的修後新增詞，排除題目／規則與起點已有文字；不涵蓋所有短字串、編碼、改寫或 private reasoning。**掃描通過不等於沒偷看。**

## 成本帳與清理

| 範圍 | agent 秒 | input token | output token | 合計 token |
| --- | ---: | ---: | ---: | ---: |
| 新第一份 H0 作答 | 890.208 | 4,915,713 | 31,833 | 4,947,546 |
| 新第一份工具盤點 | 9.913 | 21,581 | 161 | 21,742 |
| 舊停工嘗試與盤點 | 58.953 | 61,174 | 1,186 | 62,360 |
| 全部已用 | 959.074 | 4,998,468 | 33,180 | 5,031,648 |

本輪模型及盤點共約 **15.002 agent 分鐘**；含舊停工嘗試約 **15.985 分鐘**。新第一份從 prepare 至執行器拒收約 **15.766 分鐘**，低於每份 60 分鐘上限。token 取自供應商 `turn.completed.usage`；cached input 與 reasoning output 已分別包含在 input／output，沒有重複相加。操作者、reviewer 用量及實付金額無收據，記為 `unknown`。

原始碼／依賴副本與兩個探測暫存目錄均已刪除，只保留收據及測試輸出。[cleanup.json](receipts/jc34-r2-01-h0/cleanup.json) 確認 run 已刪；開跑前 `df -h /` 剩餘 49G，清理後 50G，未觸及 25G 停止線。主機檢查的本輪結果見 [host-checks.json](host-checks.json)。

主機 `npm test` 為 64 pass、0 fail、0 skipped，frozen 為 105 檔 PASS。另有 [diff-check.json](diff-check.json)：`git diff --check` 因受測者原始 `.log` 的行尾空白非零；原始證據照樣保留，沒有刪改 log 來換綠燈。

## 尚未證明

原計畫即使完成，也「只有 n=3 一題，不能下有效結論，只能看方向」，依最終設計 §4.2「n<10 不下結論」；目前實際完成 **0/6**，更不能比較。工程檢查通過不等於研究有效。

兩臂共同 `committed` 的暗測試清單是**缺測**；不能當成兩臂都沒犯錯，也不能把這次拒收當成教訓包未涵蓋的工程盲點。沒有產生下一版教訓候選，沒有修改任何 brief。
