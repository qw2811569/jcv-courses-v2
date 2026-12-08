# IMAP R028 G-DATA-05 靜態工程複審

## 結論：ACCEPT（僅限本檔案包的靜態工程審查）

未發現本次首日例外實作的阻擋缺陷。這不是測試、CAS 重播、外部行情雙證、CI 或部署驗收；上述項目均未由本 worker 執行或見證。

## 已完整閱讀的檔案

以下路徑除報告外，均位於 `lecture/新手投資講座/industry-map/`：

| 路徑 | 讀取時 SHA256 |
| --- | --- |
| `pipeline/market-ingest.mjs` | `a6cb848bac54fcf47ece5d7a580882133514adbf0138a2ddf7461769d2965911` |
| `pipeline/ingest.test.mjs` | `ade3a16c92fc97e325169a6c3dd6042b270522c6184f6b85d48c09242a4aaacd` |
| `pipeline/early-market.mjs` | `23a9362da57421526d705537309acf3a705027ee30de83725e4365bd51e37775` |
| `pipeline/market-migrations.mjs` | `5e6efa1396559c4032e02694234f481b4307824b7b17883fdfc4245214910044` |
| `test/core-fixtures.mjs` | `68d5a3ce3adb6ae18caa5195a961a408acbb33530183d2f059effc32f851a644` |
| `schema/market-v1.schema.json` | `14b6d36494868c72bc8ef438cc8111c697f65dea1d9341b9ec2b1a98998761c1` |

亦讀取 `.tmp/gdata05-pi-review.md`，工具回報原先不存在；本輪只新增此報告，未修改程式或測試。

## 關鍵判讀

1. **沒有一般性放寬 ±10%。** `validateMarket` 仍先檢查 daily return 是有限數字，超過門檻才接受原有官方事件或新增 `officialListingDayException`。NaN 不會因上市事件獲准。`ingestMarket` 仍以原始前後收盤計算 daily return，沒有拿參考價覆蓋、截斷或歸零。
2. **新增授權窄於一般 listing。** 生成與驗證兩端均要求 baseline 較早、該代碼不在 baseline 全集、官方上市／上櫃日期等於當天。查找 baseline 只按 code，不按 market，因此同股換市場也不能冒充新股。validator 並非只相信 ingestion 已處理過。
3. **官方 profile 的語義與原件一致性有檢查。** 新 helper 要求 stock.market 對應的精確 profile URL，再透過 `officialEvent` 檢查 event code/date、sourceBytes 的 SHA256、JSON 內 record membership，以及原 record 的公司代碼與上市日期。不是只看 URL、外層 event.date 或任意文字。既有一般 `price-exception` 分支不會把正常 native profile record 直接當成授權，故仍須走 baseline 限制。
4. **G-DATA-03 仍獨立執行。** 首日 price-exception 不替代 `universe.added` 的 listing 證明；新增股仍須有 baseline 區間內的官方 listing。既有股 market 改變仍須 `hasReviewedMarketTransfer`，不是新 profile 即可通行。
5. **8908 路徑在可見程式中保留。** `market-migrations.mjs` 仍將該股限定為受審的 TPEx→TWSE 遷移，包含固定原件 hash、官方列與精確事件比對；新 helper 對 baseline 已有該代碼時返回 false。未讀到 migration JSON 原件，不能據此宣稱遷移重播已通過。
6. **早版與 schema 相容性未見問題。** early scope 仍直接走 `validateCriticalMarket`，不自動套用這個 full-market 首日例外。既有 market schema 已容納 price-exception 的必要證據欄位，不需為本次擴張 schema。

## 測試反例評估

`pipeline/ingest.test.mjs` 對 TWSE／TPEx 各有 ingestion 正控，斷言保留原始 daily return、產生 byte-bound 事件及 G-DATA-03 listing。並涵蓋：

- 缺事件、改 sourceBytes 而不改 hash、改 record、錯 event date/code、非官方 URL、官方路由加 query。
- 上市日期缺失、前一天、後一天，以及改原件日期並重新計算 hash 後仍不得通過 listing 語義檢查。
- baseline 已有同市場／另一市場的同股；ingestion 與 validator 都有反例。
- 缺 baseline；ingestion 與 validator 都有反例。
- 另一檔股票 -11%、上市股 NaN。

對本次變更已具實質回歸保護，未見必須補測才能解除的阻擋。可選補強：baseline 日期等於／晚於 tradeDate；換成另一市場的「正確官方 profile URL」；sourceBytes 中不存在、但自身 code/date 看似有效的 record。現有條件靜態上會拒絕這些情況，現有測試尚未逐一直接證明。

## 限制與未解風險（非本次阻擋）

- sourceBytes＋hash＋record membership 證明內部一致性，**不是來源簽章**；協同改寫 bytes、record 與 hash 不屬於目前能偵測的單欄位竄改。新 helper 也沒有另外要求 event.rawSha256 等於 snapshot.source.rawSha256 的 universe 項目。因此 ACCEPT 以 ingestion／既有受控 CAS 提供可信原件為前提，不代表任意手工 snapshot 都具官方真實性。
- 首日可有不限幅行情；此例外不保證首日所有有限行情值都正確。既有 close、window、抽樣官方 close 檢查仍在，但不等於逐檔雙證。
- 非首日（含首五日的後四日）、其他企業事件仍沿原閘門，可能安全拒絕合法超幅行情。這是明確限界，不要求擴張本輪範圍。
- 缺 baseline commit／diff，不能獨立確認「相對 63cf35c 只改兩檔」。缺 raw-store、snapshot-validation、calendar 實作、migration JSON、真實 CAS 原件、新聞與 CI 收據，不能宣稱其執行結果或外部證據已驗。本包中合成 fixture 不當作 live 證據。

## 建議主責驗收

在實際 P4 repo 根目錄執行（本 worker 未執行）：

```sh
node --test 'lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs'
node --test 'lecture/新手投資講座/industry-map/pipeline/'*.test.mjs
```

另跑既有專用 CI 的完整 IMAP 驗收，並以原受控 CAS 離線重播同一 baseline：留存原版 G-DATA-05 拒絕、修正版六 gate 通過、新增股 listing 證據、8908=TWSE、daily raw return 不變及零網路呼叫收據。離線重播／完整 CI 的精確專案命令未包含於本檔案包，請沿既有入口，不臆造新命令。此審查不授權部署。
