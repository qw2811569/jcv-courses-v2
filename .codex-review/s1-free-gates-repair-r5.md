# S1 free gates repair R5

## 身分與範圍

- 修復起點 HEAD：`cc1b7bb3e485061335580d720087faf88917b135`（本地 checkout：`work`；未 reset epoch）。
- 僅修改 `pipeline/market-ingest.mjs`，並新增本報告；沒有修改測試、research、scoring、workflow 或 limits。
- 本次是 B3 的最小修復，不是 review/signoff，也不改寫 R2 `NO`；後續 R3 仍待獨立審查。

## B3 修復

- `admitOfficialMarket()` 完成 deterministic sample 後，在任何 FinMind `user_info` / provider request 之前，對 sample 中已存在於 official map 的 close 套用既有 `validClose()` 必要條件。
- retained close 若為 rounded-zero、`Number` overflow 或其他 `validClose()` 無效值，直接以原有 anchor 分類 `G-DATA-04: official close mismatch` STOP；沒有將 malformed positive value 轉成 `null`。
- 檢查僅限 deterministic sample；非 sampled stock 不新增 predicate。Sampled noncritical 的 genuine missing official close 仍可不存在於 map，不改 95% coverage、reasoned null 或後段 provider-vs-official equality 契約。
- 原 critical profile/close identity gate 仍在原位置以 `G-DATA-03` 處理缺值；原 admitted object 仍由 consumer 重用。

## 實際執行驗證

1. `IMAP='lecture/新手投資講座/industry-map'; node --test "$IMAP/pipeline/core.test.mjs" "$IMAP/pipeline/data-tiers.test.mjs" "$IMAP/pipeline/market-migrations.test.mjs" "$IMAP/pipeline/s1-free-gates.test.mjs" "$IMAP/pipeline/s1-free-gates-compat.test.mjs"`
   - PASS：178/178，fail 0，skipped 0。
2. `IMAP='lecture/新手投資講座/industry-map'; node --test --test-name-pattern='FinMind live adapter contract|ingest failure' "$IMAP/pipeline/ingest.test.mjs"`
   - PASS：5/5，fail 0，skipped 0。
3. `git diff --check`
   - PASS：無輸出。

## 限制

- 依 brief 未執行 aggregate `test:imap`、browser 或 publication，不宣稱 CI、full publication 或 build signoff。
- 未使用真 HTTP、FinMind、Telegram、secrets、VM、deploy、merge 或 dispatch。
- 開發者未改動 Pi 負責的 `s1-free-gates.test.mjs`；B3 獨立 real `runLive` / direct producer regression 由該測試工作與 coordinator 驗收。
- 本報告只記錄上述實際執行的 no-browser checks，不取代獨立 R3。
