# 2026-09-27-legacy929.json 續期判定

需要研究層重審：financialFactor 仍指定 2026Q1→Q2，catalystQuarter=2026Q4；不建議原樣續期。日期僅為隔離測試候選，保留既有扣分與權重。

- 正本：`lecture/新手投資講座/industry-map/research/rubric/2026-09-27-legacy929.json`。本檔與旁邊 JSON 都是 open 草案；沒有寫入 research。
- 處置：`needs-research-review`；研究內容 owner 為 RS。
- 候選期限：2027-06-30。
- 理由：半年作為重審後的期限上限候選，比延到年底多一次檢視機會；不是證據仍有效的宣稱。研究層不同意保留內容就另提內容更新，不採用本日期候選。

## 逐欄位差異

| 欄位 | from | to |
| --- | --- | --- |
| `effectiveTo` | `2026-12-31` | `2027-06-30` |

只把上表套入 OS 暫存副本；代表股、方向、成員、分數、理由、來源、EPS、倍數、季度與文字都不改。簽核文件的時間與角色不能冒充新的本人裁示。

## 內容指紋與下游

| bytes | SHA256 |
| --- | --- |
| 原件 | `00a522e7c6a0027e2346e49ee4153b605114b3056354d9066d8ff75b90314ad5` |
| 只套上表日期的候選 | `b58b94793a099a18982f57080bde3fc41441227a59592b501ff2ff83f2aeb4d5` |
| 純測試綁定閉包 | `b58b94793a099a18982f57080bde3fc41441227a59592b501ff2ff83f2aeb4d5` |

純測試閉包只證明程式走到哪一個檢查；包含明標 SYNTHETIC 的審查文字與暫存簽核重綁，不是研究層或本人的真實批准，禁止拿它匯入正本。

- 兩份 rubric schema 都把 effectiveTo 鎖在 2026-12-31；單改日期會使 G-ENG-01 STOP。需要另案核准相容的 schema／規則版本，不能把測試改成放寬驗證。
- 所有綁此 rubric 的 approval.rubricSha256 都需新 exact-bytes 審查；c 的 Codex review 內文也要含新的 rubric SHA，review.path／sha256 需跟著更新。
- legacy 規則被 a／a-dates-v2／b／b-dates-v2 綁定；negval 被 c 綁定。c 還會遞迴驗 b 與 legacy 規則，所以只續 negval 不足。
- negval.derivedFrom 是歷史來源，schema 也綁原 legacy SHA；原 bytes 必須保留可回查，不能默默把歷史身分換掉。日期實驗不改 derivedFrom，所以不聲稱整個 provenance 引用已可採用。
- rubric hash 改變會觸發 ruleChanged；原有 c baseline 不能直接沿用，G-DIFF-01 保留。另案需要獲准的遷移基準及全套驗收。
