# 2027 採用工具的候選輸出位置

本目錄只放候選與工具說明，不是研究 canonical。參見 [工程契約與第二段交件清單](../../2026-11-22-2027-adoption-chain.md)。

總工具 `scripts/imap/adoption-chain-2027.mjs` 的 `prepare` 必須指定本目錄下**尚不存在**的一個子目錄；輸入先回驗，輸出不覆寫。它只產生 open 提案／approval 與 PENDING review，沒有簽核或採用模式。測試假設簽核只存在測試自行新建的暫存 root，不是工具功能。

```sh
node scripts/imap/adoption-chain-2027.mjs prepare \
  --rubric <研究層新規則路徑> \
  --judgment <研究層新判斷路徑> \
  --calendar-proposal docs/specs/imap/proposals/2027-calendar/2027.json \
  --baseline <原 c 的完整歷史計算輸入路徑> \
  --out docs/specs/imap/proposals/2027-adoption/<新的候選批次>
node scripts/imap/adoption-chain-2027.mjs check \
  --directory docs/specs/imap/proposals/2027-adoption/<新的候選批次>
node scripts/imap/adoption-chain-2027.mjs check-review \
  --request <工具產生的審查 request.json> --review <同一 request 的審查路徑>
```

`check` 核對原輸入與全部輸出 path／SHA；`check-review` 核對審查 bytes 與 request 的 subject path／SHA，並讀回所有 subject。它們不產生批准。提案內容／狀態或 review 完稿後 bytes 會變，第二段必須重新固定 proposal SHA、review binding 與 review SHA，獨立重審最終 bytes，才能讓本人簽 exact 採用包。不得將 template 的 SHA 當成完稿 SHA。

每一步另有 PENDING `owner-signature-request.json`，它只有待簽內容，沒有 ownerRuling、decidedAt、本人原話或 adopted 狀態。正式新裁示須填真實 date，並在 renewalAdoptions 收錄最終 `renewalOwnerBinding(approval)` 的全部引用；舊裁示僅有相同 ID／scope 不足以採用。proposal／review 完稿後要重新計算此 binding。

基準輸入必須是完整市場的歷史計算，包含 exact judgmentBytes、rubricBytes 與對應 object、market、filings、evaluationDate、runDate、releaseId、assembled；critical-early 基準直接 G-DIFF-01，不丟掉其 full-market lineage 冒充完整基準。`prepare` 先用原日檢查原批准與基準重算，再輸出 `migration-baseline.json`；其 purpose 是 `CANDIDATE_REBASE_NOT_PUBLISHED`，只是同一歷史行情用新尺計算的基準，未填任何新 approvedAt。它不證明 2027 行情、財報或正式發布。
