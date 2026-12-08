# 2026-10-09-c.json 續期判定

需要研究層先確認同一判斷包仍可沿用，再由本人簽期限；不能拿舊 review 批准新 bytes。

- 正本：`lecture/新手投資講座/industry-map/research/approvals/2026-10-09-c.json`。本檔與旁邊 JSON 都是 open 草案；沒有寫入 research。
- 處置：`needs-research-review`；研究內容 owner 為 RS。
- 候選期限：2027-06-30。
- 理由：半年作為重審後的期限上限候選，比延到年底多一次檢視機會；不是證據仍有效的宣稱。研究層不同意保留內容就另提內容更新，不採用本日期候選。

## 逐欄位差異

| 欄位 | from | to |
| --- | --- | --- |
| `validUntil` | `2026-12-31` | `2027-06-30` |

只把上表套入 OS 暫存副本；代表股、方向、成員、分數、理由、來源、EPS、倍數、季度與文字都不改。簽核文件的時間與角色不能冒充新的本人裁示。

## 內容指紋與下游

| bytes | SHA256 |
| --- | --- |
| 原件 | `b89442c2977be7c97a4cf750352337fad73b12ca637b1e9d05c7fabd2fa35837` |
| 只套上表日期的候選 | `483d13013a816211343146373466236bde08b7357275f911678d98e6392841e5` |
| 純測試綁定閉包 | `2800d75e743dc6e8689d88ced0d25f85621e8ab0516039ecdc9a63ad43d832e6` |

純測試閉包只證明程式走到哪一個檢查；包含明標 SYNTHETIC 的審查文字與暫存簽核重綁，不是研究層或本人的真實批准，禁止拿它匯入正本。

- bundleSha256 保持 `52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c`；日期提案沒有改 judgment bytes。rubricSha256 及所引用 review 的路徑／SHA 必須依最終審過的 bytes 更新。
- c 是 owner 的規則採用簽核；舊 R011 和舊 review 不可冒充本次續期授權。需要本人新裁示與新的 hash-bound independent review。
