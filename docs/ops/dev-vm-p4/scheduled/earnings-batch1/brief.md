# [研究][P4] IMAP 財報季第 1 批（2026-10-20 週二審）：整理原件與 changes 提案（IMAP-R019）

依據：主工作樹 `/home/chenkuichen/app/jcv-courses/docs/specs/imap/earnings-2026q3-plan.md` 與 Claude 審查 `docs/specs/imap/reviews/2026-10-13-earnings-plan-claude-review.md`（裁定 1：不縮短 validUntil；裁定 2／IMAP-R020：財因子改滾動，但新 rubric 上線前財維持 2026Q1→Q2，本批**不更新「財」**）。

## 做

1. shared-context check。更新 20 檔 Q3 時間表（官方來源；未知寫未知）。
2. 本批納入：1303 南亞（2026-10-12 自結）、2330 台積電（2026-10-15 法說與實際公布原件），以及截至 2026-10-19(Mon) 有新官方原件的其他家。每家一份私有證據索引（計畫 §「每家更新時必交的證據與提案」欄位）。
3. 依現行 `schema/proposal-v1.schema.json` 人工形成 changes 提案（EPS／估值窗口、因子證據、催化；**不含財**），附候選判斷包 bytes 與 c→候選 diff；無新證據的家不硬湊。
4. 寫 `docs/specs/imap/earnings/2026-10-20-batch1.md`（主工作樹）：逐家狀態（已採用候選／待核閱／未公告）、提案 ID、候選 SHA、要 Claude 審的清單。不改正式判斷包、不部署、不同步正式。
5. FinMind：只用正式以外的研究額度（IMAP-R021 計數器），≤40 次，15:00～23:00 不呼叫；不讀 secrets。

## 回報（繁體中文，短）

納入幾家、提案數、候選 SHA、需要 Claude 審的重點。
