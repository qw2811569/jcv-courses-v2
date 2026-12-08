# IMAP G-DATA-05 R2 靜態工程複審

## 結論：ACCEPT（僅程式候選靜態審查）

未發現本輪必修阻擋。這不是測試、離線重播、CI、部署或正式發布驗收；沒有執行 shell、測試、瀏覽器、網路或再派工。主責揭露的先前整檔測試啟動 Chromium 偏差仍存在，本審查不撤銷或淡化該紀錄。

## 審查檔案及版本

已完整讀取以下檔案（共同前綴 `lecture/新手投資講座/industry-map/`）：

- `pipeline/market-ingest.mjs`：SHA256 `dcb73adba0fe48a29932d0e0daffac5a2fd3f45c3e98cd2791ecb289180437a0`
- `pipeline/ingest.test.mjs`：SHA256 `b61ce7f55eff515cf5620b5e67d78ad7d938ba87877827df398032a98d316c87`
- `pipeline/early-market.mjs`
- `pipeline/market-migrations.mjs`
- `test/core-fixtures.mjs`
- `schema/market-v1.schema.json`
- `pipeline/run-live.mjs`
- `pipeline/publish.mjs`

亦讀取本報告路徑，工具回覆原先不存在，因此未覆蓋既有報告。未取得 git 基底或 diff，不能獨立證明相對指定 commit 僅修改兩檔；本結論針對上述實際讀入內容。

## 主要判讀

### 1. Producer 沒有把首日例外擴張成一般漲跌放行

`market-ingest.mjs::ingestMarket` 僅在 baseline 存在、日期嚴格早於交易日、該 code 不在 baseline 全集、官方 profile 的上市／上櫃日期恰等於交易日時新增 `price-exception`。查全集 code 而非 code+market，故既有同股跨市場也不會自動取得此例外。

原 `percent(priorClose, close)` 計算與 `dailyChangePct` 保留；沒有改成相對承銷／參考價，也沒有提高 ±10% 門檻。非有限報酬仍先被 G-DATA-05 拒絕，不能因 listing 例外跳過 NaN 檢查。新例外不授權第一日之後四個交易日。

### 2. Validator 的新增原件鏈符合 R2 要求

`officialListingDayException` 同時要求：

- `price-exception` 種類及 stock.market 對應的精確 profile URL；不同市場、路由、query 都不能替代。
- 有 baseline 時，日期較早且全集沒有同 code。
- `source.rawSha256['universe-' + stock.market]` 等於事件 hash。
- 將事件當作 listing 驗證時，`officialEvent` 檢查 sourceBytes 的 SHA256、JSON 原 record membership、原生欄位的 code 及 listing 日期。
- `universe.added` 有同 URL、hash、sourceBytes、canonical record，且該 added 自己也通過完整官方 listing 驗證。

因此只有 profile 事件、缺 added 收據或缺 source 綁定不足以走新增分支。原來供其他企業事件使用的 `officialEvent(..., 'price-exception')` 分支仍保留；那是既有授權方式，不是本次新增的首日自動放行。

### 3. 無 baseline 保存快照重驗有實際 caller 依據

`run-live.mjs::runLiveLocked` 的 critical-early 分支會對 `fullMarketBaseline` 呼叫 `validateMarket`，但未傳更舊 baseline。`publish.mjs::publish` 的 critical-early 分支亦同。保存 calculations 的 inputs 又將 `baseline` 設為 null。R1 一律要求 validator 帶 baseline，確實會阻擋含此例外的已保存 full 快照。

R2 無 baseline 時仍保留上述 source＋added＋原件內容鏈，與 caller 生命週期相容；producer 無 baseline 的限制並未一起放寬。`early-market.mjs` 的當日 critical 行情驗證沒有改用此 full-market helper，也沒有因此擴張早版當日例外。

### 4. G-DATA-03 與 8908 遷移仍獨立

新增股仍須在 baseline 比對中有有效 listing；移除／停牌及同 code 市場變更仍走原 G-DATA-03 規則。`market-migrations.mjs` 對 8908 的 TPEx→TWSE 遷移仍限定受審日期、方向、原件固定 hash、官方列與事件精確一致。首日 helper 不替代該移轉驗證，也不自動為既有 8908 產生 listing-day 例外。

未讀到該 migration JSON 原件（不在 allowlist），因此只確認模組邏輯，未獨立重驗其實際 bytes。

## 測試靜態覆蓋

`ingest.test.mjs` 的 TWSE／TPEx 兩組正控均會驗證 raw daily return 保留及原生 listing 證據。反例包含缺日期、過去／未來日期、無事件、錯 code／URL／官方路由、sourceBytes／record 變更、缺 added、source hash 不合、baseline 已有同 code（含不同市場）、ingestion 缺 baseline、其他股超限及 NaN。另有無 baseline 保存 snapshot 正控及缺 added 負控。

非阻擋補強建議：將現有 mutation table 也以 `baseline: null` 重跑，尤其 source hash 不合、不同市場的精確官方 URL、與合法 code/date 相符但不在 sourceBytes 內的 record。現有 source hash 負控只直接跑有 baseline 路徑；共用程式條件靜態正確，但無 baseline 的完整負控矩陣尚未直接覆蓋。另可新增不進入 publish/browser 的保存 JSON round-trip 重驗測試。

## 信任邊界與未解風險

- SHA256＋自含原件證明內容一致性，不是官方數位簽章。URL 是收據欄位；取得真實官方內容仍依賴受信任 fetch/CAS 與保存 inputs 的完整性。無 baseline 重驗不能自行重新證明歷史全集不存在該 code；此事由 producer 先前驗證負責。若有人能一致改寫 snapshot 的 source、events、added 及 hashes，這些自含欄位不能充當外部防偽證明。這是 R2 保存快照信任模型的界線，不宣稱任意不受信任 JSON 已被認證。
- 首日例外證明當日可以超限，不保證該股任意有限價格／報酬都正確；其他數值與官方抽樣 anchor 防線仍照原設計運作，沒有新增逐股官方價格雙證。
- 非首日不限幅及其他企業事件未擴張處理，仍可能被閘門擋住；屬本次明確限制，不要求擴 scope。
- 缺實際 CAS、官方 profile／收盤原件、當日新聞存證、離線重播入口與診斷及本版 CI 收據。本審查不能獨立確認主責所述 1985 股、2249 根因、六閘門 PASS、實際 8908 分類或 API 呼叫數；上述實跑結果須由主責另附證據。

## 建議主責驗收

在 repository root，依當輪授權執行不含 publish 的首日定向測試：

```sh
node --test --test-name-pattern='^G-DATA-05 ingests byte-bound IPO-day exception for (TWSE|TPEx)$' 'lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs'
```

專用 CI 應對本版同一候選重跑整檔及既有完整 IMAP workflow，不拼接 R1 綠燈。整檔命令如下，**不要在本輪禁止瀏覽器的開發機執行**，因既有 runLive/publish 測試會走 browserGate：

```sh
node --test 'lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs'
```

完整 workflow 的精確命令未在允許檔案中，不能杜撰。另請沿主責既有 CAS 離線重播入口驗證原版拒絕／本版六閘門通過、raw return 不變、8908=TWSE，以及保存 full 快照序列化後無 baseline 重驗與上述負控；保持零外網／零研究 API／不走 publish 或 browser。實際命令與本版輸出請留存。
