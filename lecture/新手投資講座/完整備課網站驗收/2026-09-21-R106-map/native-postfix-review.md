# R106 post-fix review

核對日期：2026-09-21（Asia/Taipei）

範圍：讀取 `.tmp/r106-map/claude-review.md` 原文後，唯讀核對 R105 observer module、approval input gate 與終版 HTML。真實 module/input/approval 均未修改；EPS 竄改只在 `/tmp/r106-postfix-review.*` 複本完成。

## 三項修正

1. `observer-view.mjs` 的年度表已改為既有 `score-table`／`score-table-wrap` 慣例，沒有 `min-width:620px` 或 inline overflow；每列五個 `td` 都有 `data-label`，輸出共 10 個 `data-label`。
2. 三張年度追蹤卡已改為既有 `score-card-grid`，不再使用無 CSS 的 `.score-grid`。
3. `renderNanyaAnnualComparison()` 會讀 `observer-approval.json`，要求 `status === APPROVED_ANNUAL_DISPLAY_ONLY`，並重算 `external-earnings.json` SHA-256 後比對 `input_sha256`；各 estimate 的 `source_file` hash 也逐一核對。

`observer-approval.json` 狀態為 `APPROVED_ANNUAL_DISPLAY_ONLY`，其 input hash `4b40b8f35af6d457898f6daec78810b34a46cc61c4cbffadd7ff564b8e489deb` 與現有 `external-earnings.json` 重算值一致。

## 驗證證據

- 直接呼叫真實 module 的 `renderNanyaAnnualComparison()`：輸出含 `<table class="score-table">`、10 個 `data-label`，且含 `<div class="score-card-grid">`，PASS。
- 從終版 HTML 擷取 `#nanya-annual-comparison` 區段，與 module 即時輸出 byte-identical，皆 2,140 bytes，PASS。
- 在暫存複本把第一筆 `eps_2027` 改成 `30` 後重新呼叫 module，因 approval input hash 不符而 throw `Nanya annual inputs need review`，負測試 PASS；真實 `external-earnings.json` 未變。
- 終版 `分享教材/market-observer.html` SHA-256 為 `afbac7bdc643ccbae87639b55f21102aa141243480758a17e77531a40b44c376`，與指定終版 SHA 一致。
- 舊南亞 coverage 卡原句已移除，現有句子為「摩根大通對應的年度EPS已補到；永豐EPS、兩者定價倍數與到價期限仍待補。」並連到年度比較節。

本次只確認三項修正、終版 hash 與 input mutation gate；不把這份結果擴張成 VM deploy 或整頁 live GO。
