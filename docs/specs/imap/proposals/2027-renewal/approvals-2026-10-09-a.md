# 2026-10-09-a.json 續期判定

不續期：已被 dates-v2 取代，保留原始 bytes 供 supersedes 回查，不把歷史紀錄當現行簽核。

- 正本：`lecture/新手投資講座/industry-map/research/approvals/2026-10-09-a.json`。本檔與旁邊 JSON 都是 open 草案；沒有寫入 research。
- 處置：`not-renew-superseded`；研究內容 owner 為 RS。
- 候選期限：不提出原樣續期。

## 逐欄位差異

| 欄位 | from | to |
| --- | --- | --- |
| 無 | 保留原檔 | 不變 |

只把上表套入 OS 暫存副本；代表股、方向、成員、分數、理由、來源、EPS、倍數、季度與文字都不改。簽核文件的時間與角色不能冒充新的本人裁示。

## 內容指紋與下游

| bytes | SHA256 |
| --- | --- |
| 原件 | `3a42119151220a1cde07a481d5a95db256186f0c16540acba57694015d868dae` |
| 只套上表日期的候選 | `3a42119151220a1cde07a481d5a95db256186f0c16540acba57694015d868dae` |
| 純測試綁定閉包 | `1924a0f93e5b097dae09faa5c8cc2fdab93d3ab313cc7ee5476699a99da2e100` |

純測試閉包只證明程式走到哪一個檢查；包含明標 SYNTHETIC 的審查文字與暫存簽核重綁，不是研究層或本人的真實批准，禁止拿它匯入正本。

- bundleSha256 保持 `9d627e527a60d6d48f5852c60f9a319773d7b93a26ba38689c7b7c66969cf6bc`；日期提案沒有改 judgment bytes。rubricSha256 及所引用 review 的路徑／SHA 必須依最終審過的 bytes 更新。
- 此檔被 dates-v2 的 supersedes 引用。它本身不再是被選用的有效簽核，12/31 不會單獨造成 validity STOP；仍須保留其 bytes 與 scope 供祖先鏈驗證。
