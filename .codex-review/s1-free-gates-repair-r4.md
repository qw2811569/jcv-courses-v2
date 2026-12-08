# S1 free gates repair R4

## 身分與範圍

- 修復起點 HEAD：`aa13f5d9ad194fdfe3433fcc0ed00ec31dcf79de`（本地 checkout：`work`；未 reset epoch、未執行 build signoff）。
- 僅修改 `pipeline/run-live.mjs`、`pipeline/baseline-admission.mjs`、`pipeline/assemble.mjs`，並新增本報告。
- 未修改 `s1-free-gates.test.mjs` 或其他測試；未執行 browser、aggregate `test:imap`、VM、network、真 FinMind／Telegram、secrets、deploy、merge、dispatch、quota、scoring 或 research 工作。

## 修復

### B1 — live filings transport

- 將完整 CAS admission 的 market 與 filings transport 分離。
- market 保留既有 `cacheComplete ? replay.fetch : earlyFetch(fetchImpl)` 行為。
- filings 僅在 `historicalReplay && cacheComplete` 時使用 replay；一般 live 即使完整 CAS 仍讀當次官方 filings。
- admission 後沿用同一份 `admittedFilings`，consumer 不會再抓第二次；既有 budget、market CAS stats/counters 與 provider gates 未移動。

### B2 — 免費 diff population / identity admission

- 從既有 `applyDiff` population 與 representative-code 條件抽出純函式 `admitDiffIdentity`，保留 `G-DIFF-01`、原 population/identity 訊息與 provider-derived attribution 的後段位置。
- `admitBaseline` 在 baseline 自身 hash/reproducibility admission 後、quota 前，以 current judgment 與 baseline judgment 執行同一 predicate。
- 同集合的 judgment 內容變更、owner-approved rubric migration、same-day/critical-early lineage均未被一概拒絕。
- `calculateDirections` 函式區塊與起點 HEAD 的 SHA-256 同為 `6b4e936693781c252a5c3f708d9f7203d8bee83dcc6641e1c292b90bafcd72fa`（6,040 bytes），保持 byte-identical。

## 驗證收據

1. `IMAP='lecture/新手投資講座/industry-map'; node --test "$IMAP/pipeline/core.test.mjs" "$IMAP/pipeline/data-tiers.test.mjs" "$IMAP/pipeline/market-migrations.test.mjs" "$IMAP/pipeline/s1-free-gates.test.mjs" "$IMAP/pipeline/s1-free-gates-compat.test.mjs"`
   - PASS：174/174，fail 0，skipped 0。
2. `IMAP='lecture/新手投資講座/industry-map'; node --test --test-name-pattern='FinMind live adapter contract|ingest failure' "$IMAP/pipeline/ingest.test.mjs"`
   - PASS：5/5，fail 0，skipped 0。
3. `git diff --check`
   - PASS：無輸出。
4. 上述 Python block hash check。
   - PASS：HEAD/worktree hash 與 byte count 完全相同。

## 剩餘限制

- 依 brief 未跑 browser 或 aggregate `npm run test:imap`，因此不宣稱 full publication coverage 或 build/獨立工程 YES。
- 本輪沒有真 HTTP；B1/B2 的新真 `runLive` regression tests 由 Pi 的獨立測試工作負責，需由 coordinator 在 old/new source 與 dedicated native CI（含 browser）驗收。
- 未做 deploy、正式 publish、merge 或跨模型簽核。
