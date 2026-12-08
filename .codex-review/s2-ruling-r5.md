# S2 R5 BUILD 自報

本輪是 ORIGINAL-LINE BUILD continuation，不是 formal review／signoff。起點
為 `603c200bd7d79136659c5370f7ce51b9ce30d29d`；未執行 browser、真
FinMind、真 Telegram、production／staging／deploy／dispatch／merge。

## 實作 closure

- TWSE → TPEx 反向轉板須由同代碼、同名稱、同生效日的 TWSE 下市與
  TPEx profile 上櫃兩份官方來源共同成立；canonical receipt 保留兩份完整
  URL、hash、原始 bytes、時間與 CAS context，reload／fresh process 走同一
  verifier。單一來源、observation-only、錯誤 ROC 日期及矛盾 TWSE listing
  均 fail closed。
- TPEx 後續頁沿用已驗 initial page headers 解析 top-level `data`；headers
  僅作 receipt metadata，沒有改寫或重 hash 官方 raw bytes。每頁仍各自存
  CAS，年份、total、頁長、重複列、row shape 與 ROC civil date 均驗證。
- 新增可選 `baselineDate` action-window API；未提供時維持 current-year
  三 URL 契約，提供時 TWSE static endpoints 只取一次，TPEx 逐年取完整
  分頁閉包。實際 baseline 由 `resolveOfficialUniverseChanges` 轉交，不從
  snapshot 自選 root 推導。

## 實際檢查結果

- `node --test lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs`
  → 73 pass、0 fail、0 skipped。
- `node --test lecture/新手投資講座/industry-map/pipeline/core.test.mjs lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs lecture/新手投資講座/industry-map/pipeline/market-migrations.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates-compat.test.mjs lecture/新手投資講座/industry-map/pipeline/s2-stability.test.mjs`
  → 191 pass、0 fail、0 skipped。
- `node --test --test-name-pattern='FinMind live adapter contract|ingest failure' lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs`
  → 5 pass、0 fail、0 skipped。
- `node --check`（`official-actions.mjs`、`market-migrations.mjs`）與
  `git diff --check` 均通過。

## 邊界

以上是 cloud self-report，不冒充 coordinator evidence，也不宣稱 S2
formal signoff。未重跑 full ingest 或 aggregate `npm test:imap` browser。
