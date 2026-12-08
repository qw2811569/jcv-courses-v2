# IMAP P3b-1 作者交付（待 Claude 審核）

- 日期：2026-10-09(Fri)；作者 Codex；分支 `feat/imap-p3b1-periodend`，基底 `97d94c4bdb9ddcc261e0b9f87fbd5f8b7dbf63dc`。
- 提案 `industry-map/research/proposals/2026-10-09-periodend.json`：18 個 EPS 欄位，每欄一筆，`author: codex`、`requiredRole: claude`、`status: open`。
- 候選 `industry-map/research/judgment/2026-10-09-b.json`：綁定 `2026-10-09-a.json` 原始 bytes SHA256；除 bundleId／basedOn 外，只新增 18 個 `valuation.eps.periodEnd`。全部為 `2026-06-30(Tue)`。
- `p3b1-periodend-provenance.json`：方向、原模型來源 SHA256、JSON pointer／實際文字行號、原文片段、原值、期別與判定值；來源分離者另驗 upstream hash／EPS 連結。逐筆擷取，不以預測窗口終點或月營收日期代替財報期別。
- `p3b1-manual-items.json`：0 筆。凱基金與國泰金兩個 PB 期別原本已填；3491 `method: none` 不需要。
- 本包不新增 approvals 或 adopted 簽核；候選包在正式 approval gate 仍被 `G-ENG-02` 擋下，屬預期待審行為。

## 匯入差異

六份指定檔案 byte-identical 帶入，來源、舊值與目的值 hashes 見 `p3b1-import-receipt.json`。主工作樹當時已有 8 筆裁示，含最新 IMAP-R008 及 R007 的 superseded_by 更新，超過 brief 的 7 筆；依 byte-identical 要求保留完整來源。沒有讀取或使用金鑰。

## 本機驗證與限制

- Schema、proposal、來源 readback、只改期別、離線重建 bytes 相同與待審 gate：6 個新增測試全部通過。
- `npm run test:imap`：287／287 PASS，0 fail、0 skip。
- `2026-09-18(Fri)`：20 方向評分、排名、缺口及估值分數區間與 legacy-929-scored 相同；候選全部計算輸出與 a 包完全相同。
- **不能宣稱全部估值數字逐格相等**：a 包已有未四捨五入估值空間精度差異（最大 0.016643550624131365 個百分點）；1519 的顯示值為 -40.62%，legacy 為 -40.64%。本包保留基底 EPS，沒有引入新差異。若「逐格」涵蓋估值空間顯示值，該項嚴格要求仍需 Claude 處置基底既有差異，這裡不改 valuation／legacy／引擎。

詳細驗證收據為 `p3b1-validation-receipt.json`。以上只證明開發機離線候選；下一步由 Claude 審核期別及既有估值精度差異，再決定採用。
