# S2-ruling-r1 施工報告

- 起點：`f399f82cf4a3b7dd4f089ab2ea565aa7fa14d6e8`。
- 日期：`2026-10-22(Thu)`。
- 結論：**部分實作，整體 BLOCKED，不宣稱 S2 YES。**

## 已實作

- 保留 S1 的 `admitOfficialMarket → officialInputs → ingestMarket` 單次 preflight；沒有 profile 雙抓。live action resolver/CAS verifier 已實作為獨立 adapter，但為避免改寫 S1 已固定的 admission 行為，尚未接入 runLive 成功鏈。
- endpoint-bound parser 支援 IPO、TWSE/TPEx 下市與 TPEx→TWSE，保留舊 8908 exact bytes/pin；name-only change 不阻擋。
- live adapter 要求 exact URL/hash/fetchedAt/index/raw bytes 可由受控 CAS 回查，並產生 tradeDate/baseline context；但尚未接入 runLive，所以不宣稱 snapshot 全鏈已驗收。CAS bytes/URL/fetchedAt tamper 有直接測試。
- TPEx 不猜 paging；不完整 `totalCount` 直接 G-DATA-03。URL closure 有 bounded opt-in 列舉。

## 未實作／BLOCKED

- **TWSE→TPEx 正向 adapter BLOCKED**：缺經確認的官方原件欄位，可證 effectiveDate 與轉板方向。
- **TPEx 多頁／跨年度 BLOCKED**：缺確認的 HTTP paging query contract 與 immutable 每頁原件。
- **runLive direct ingest/validate 與 historical replay action closure BLOCKED**：尚未把 S1 cache 選擇安全改為 profile 後的分階段 closure；沒有允許 plan 外 HTTP。
- filesystem CAS 不是同 UID 攻擊者下的 HTTPS origin authentication；本線沒有宣稱為簽章。
- 未跑 browser、publish aggregate、真 FinMind、Telegram、production/staging 或部署；所有測試 transport 均應為 synthetic injected transport。

## 實跑指令

- `node --test lecture/新手投資講座/industry-map/pipeline/market-migrations.test.mjs`
- `node --test lecture/新手投資講座/industry-map/pipeline/core.test.mjs`
- `node --test lecture/新手投資講座/industry-map/pipeline/core.test.mjs lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates-compat.test.mjs`（第一次在修改中失敗：core addition fallback 漏驗、8908 live action fetch、cache plan 破壞；後續分別修復並重跑。）
