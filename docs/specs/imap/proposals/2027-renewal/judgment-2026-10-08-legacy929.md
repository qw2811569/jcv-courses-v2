# 2026-10-08-legacy929.json 續期判定

需要研究層重審：100 筆四因子／估值已於 2026-11-14 到期，20 筆 Q4 催化於 12/31 到期；IMAP-R019 禁止自動展延。periodEnd 只是會計期末，不能改日期冒充更新財報。

- 正本：`lecture/新手投資講座/industry-map/research/judgment/2026-10-08-legacy929.json`。本檔與旁邊 JSON 都是 open 草案；沒有寫入 research。
- 處置：`needs-research-review`；研究內容 owner 為 RS。
- 候選期限：不提出原樣續期。

## 逐欄位差異

| 欄位 | from | to |
| --- | --- | --- |
| 無 | 保留原檔 | 不變 |

只把上表套入 OS 暫存副本；代表股、方向、成員、分數、理由、來源、EPS、倍數、季度與文字都不改。簽核文件的時間與角色不能冒充新的本人裁示。

## 內容指紋與下游

| bytes | SHA256 |
| --- | --- |
| 原件 | `cb23f63d7f9c7417bb9ef426a7da4238d21e52891408cea0297a919d6319603c` |
| 只套上表日期的候選 | `cb23f63d7f9c7417bb9ef426a7da4238d21e52891408cea0297a919d6319603c` |
| 純測試綁定閉包 | `cb23f63d7f9c7417bb9ef426a7da4238d21e52891408cea0297a919d6319603c` |

純測試閉包只證明程式走到哪一個檢查；包含明標 SYNTHETIC 的審查文字與暫存簽核重綁，不是研究層或本人的真實批准，禁止拿它匯入正本。

- 四份 judgment 每份都有 120 筆 validUntil：100 筆 2026-11-14、20 筆 2026-12-31。這四份是版本重複，不是 80 家公司；每份 20 個方向。
- 不提出延長這些日期；IMAP-R019 已明訂逐家公司財報更新，不自動展延舊證據。過期只退出 priority，保留分數與 expiredEvidence。
- b／c 各 18 筆 EPS periodEnd，加上 2 筆 BVPS periodEnd，都是 2026-06-30；a／legacy 的 18 筆 EPS periodEnd 原本缺欄，若作主流程輸入會 G-DATA-03 STOP。
- 需要研究層重審 Q3／跨年資料與 Q4 催化，另給逐欄位內容更新；本任務沒有查新財報，不能宣稱公司實際已公布。
- 未改 bundleId 或 bytes，所以 bundleSha256、basedOn、既有 approval.bundleSha256 及 active-judgment-id 都不應因本草案變動。若研究層之後另產生新 bundle，這些引用、逐欄提案與簽核就須整組更新；active selector 是正式機實況，本案未讀取。
