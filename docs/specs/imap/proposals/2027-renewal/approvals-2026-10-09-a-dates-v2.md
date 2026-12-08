# 2026-10-09-a-dates-v2.json 續期判定

需要研究層先確認同一判斷包仍可沿用，再由本人簽期限；不能拿舊 review 批准新 bytes。

- 正本：`lecture/新手投資講座/industry-map/research/approvals/2026-10-09-a-dates-v2.json`。本檔與旁邊 JSON 都是 open 草案；沒有寫入 research。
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
| 原件 | `f17a409aad1cd2076594c61a0acc912ccdf7c0a8c940c42cccc6e3a0a0bfae14` |
| 只套上表日期的候選 | `b0e778c25df10674d994ab18c81027e41ce4dfc2b8c316fa1fb2caa0681d1390` |
| 純測試綁定閉包 | `2cd4a6996ddfea784b949aa6730277d8ba1549f1b405e5405645596cf8b88e74` |

純測試閉包只證明程式走到哪一個檢查；包含明標 SYNTHETIC 的審查文字與暫存簽核重綁，不是研究層或本人的真實批准，禁止拿它匯入正本。

- bundleSha256 保持 `9d627e527a60d6d48f5852c60f9a319773d7b93a26ba38689c7b7c66969cf6bc`；日期提案沒有改 judgment bytes。rubricSha256 及所引用 review 的路徑／SHA 必須依最終審過的 bytes 更新。
- supersedes 必須指向原件 exact bytes；其 payload 比對排除日期，但不排除 rubricSha256。因此新增日期 supersession 不能順便換 rubric hash。測試重綁舊紀錄只是實驗，正式採用不得照抄，需研究層／工程層另定可回查的採用鏈。
