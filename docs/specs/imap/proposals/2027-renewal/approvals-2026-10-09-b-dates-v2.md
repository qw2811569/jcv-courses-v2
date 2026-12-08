# 2026-10-09-b-dates-v2.json 續期判定

需要研究層先確認同一判斷包仍可沿用，再由本人簽期限；不能拿舊 review 批准新 bytes。

- 正本：`lecture/新手投資講座/industry-map/research/approvals/2026-10-09-b-dates-v2.json`。本檔與旁邊 JSON 都是 open 草案；沒有寫入 research。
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
| 原件 | `459eed2a941c0fc6bc0782a36053fba4ce932baaa67c71ebca5f94b4d922ee48` |
| 只套上表日期的候選 | `f7e0843a2a4931138716c3c74ce976af27dc0a15ea73d68e07d9f72dc06bb971` |
| 純測試綁定閉包 | `3117a0e04ea6159b08b9cec74471150c6cd3b501c71799bd5d84922b16d0baf3` |

純測試閉包只證明程式走到哪一個檢查；包含明標 SYNTHETIC 的審查文字與暫存簽核重綁，不是研究層或本人的真實批准，禁止拿它匯入正本。

- bundleSha256 保持 `149df2172374c78361d32e574218a2eb4851a3d5a8e9dbd2c930c2d72bfe36c7`；日期提案沒有改 judgment bytes。rubricSha256 及所引用 review 的路徑／SHA 必須依最終審過的 bytes 更新。
- supersedes 必須指向原件 exact bytes；其 payload 比對排除日期，但不排除 rubricSha256。因此新增日期 supersession 不能順便換 rubric hash。測試重綁舊紀錄只是實驗，正式採用不得照抄，需研究層／工程層另定可回查的採用鏈。
- b 是 c 的 rule-only 祖先，c 檢查會遞迴要求 b 的簽核在同一個 evaluationDate 有效，不能只續 c。
