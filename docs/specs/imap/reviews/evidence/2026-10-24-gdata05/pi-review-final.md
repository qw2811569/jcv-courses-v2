# G-DATA-05 最終候選靜態工程審查

## 結論：ACCEPT（限本檔案包之靜態工程審查）

已完整讀取指定八檔，未發現本次首日例外邏輯的阻擋項。這不是測試通過、行情雙證、正式發布驗收或獨立跨模型簽字。未執行 shell、測試、網路、部署或再派工；只新增本報告。

## 生命周期判讀

以下路徑均相對於 `lecture/新手投資講座/industry-map/`。

1. **首次 full producer — `pipeline/market-ingest.mjs` / `ingestMarket`**
   - 原生 listing 只在有 baseline、該 code 不在 baseline 任一市場、官方上市櫃日期落在 baseline 之後且不晚於當日時生成；只有日期等於當日才附加 price-exception。
   - 無 baseline 不會自行產生授權。普通既有股、無舊證明的跨市場股與較晚 baseline 不能經此路徑取得首日例外。
   - daily 仍由實際前收與當日收盤計算；未改寫報酬、未放寬 `Math.abs(dailyChangePct) > 10`，有限數檢查仍在。

2. **保存 full 的無 baseline 重驗 — `officialListingDayException`、`pipeline/run-live.mjs`、`pipeline/publish.mjs`**
   - 新 helper 不是「官方 profile 就通過」：須為該市場精確 URL、price-exception、原件 bytes/hash 相符、原件中存在相同 record、代號及官方上市櫃日等於受驗日；另須 `source.rawSha256['universe-' + market]` 相符，且 `universe.added` 有同 URL/bytes/hash/record 的有效原生 listing。
   - `runLiveLocked` 早版路徑與 `publish` 早版分支確實會在不傳舊 baseline 下重驗 prior full；自足證據鏈能滿足這兩個可見 consumer。
   - `run-live` 保存的 inputs 帶有完整 fullMarket/market，沒有在保存時剝除上述事件、addition 或來源 hash。現有 market schema 允許這些既有欄位，不需新增 schema 屬性。

3. **同日後續 full 重跑**
   - producer 限 baseline 同日、同 code 同 market，且舊 baseline 本身已有自足官方例外鏈，才重建本輪 listing/price-exception；本輪仍需自己的 profile 證據。
   - validator 亦檢查舊鏈，並非只在 producer 檢查。遞迴呼叫以 `baseline=null` 結束，不會沿歷史 baseline 無限遞迴。
   - 移除舊 price-exception 會拒絕；舊 addition、來源 hash、bytes 或 record 不符亦會由相同 helper 拒絕。

4. **邊界與既有功能**
   - 日期由官方 record 再核對，不能把前後日期或其他股票事件挪用為當日例外；不擴張到後四日。
   - G-DATA-03 對新增、移除、跨市場的驗證仍另行執行。8908 仍經 `pipeline/market-migrations.mjs` 的指定代號、方向、日期及原件 pin 檢查，不會因新 profile 路徑自動變成核准遷移。
   - 原有直接官方 price-exception 分支仍保留；以上嚴格 listing 證據鏈是新增路徑的要求，不代表移除了原有事件機制。
   - `pipeline/early-market.mjs` 的 critical-early 驗證未取得新的首日豁免；本次相容性是早版引用的「保存 full」可重驗，不是讓 critical-early 自行產生首日例外。

## 測試檢視與待驗證事項

`pipeline/ingest.test.mjs` 的 TWSE/TPEx 兩測試涵蓋首次 producer、JSON 保存後無 baseline 重驗、同日重跑，以及既有股/跨市場、缺日期、非首日、事件/來源/record/added 被破壞、另一檔超幅及 NaN 等反例。測試內容與新路徑相符，但本 worker 沒有執行。

非阻擋補強建議：增加較晚 baseline、同日不同 market、舊 baseline 的 added/source/bytes 分別損毀，以及「另一市場的精確 profile URL」反例。目前這些邊界由程式條件保護，測試尚未逐一明列。

主責仍須完成：
- 受控保存 CAS 的首次 full → 保存 snapshot 無 baseline 重驗 → 同日 full 重跑，確認實際 2249 原件、原始報酬及證據鏈；靜態合成測試不能代替此項。
- 專用 CI 跑完整既有驗收，尤其 run-live/publish/早版引用與 8908 遷移回歸。
- 保留已揭露的開發機 Chromium 誤啟動負紀錄；本次 ACCEPT 不撤銷或否認該偏差。

建議命令（由主責在獲准環境執行）：

```sh
# 僅兩個不含 publish 的新測試
node --test --test-name-pattern='G-DATA-05 ingests byte-bound IPO-day exception for (TWSE|TPEx)' lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs

# 僅限專用 CI：此整檔含合成 publish，會進入 browserGate
node --test lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs
```

完整專案 CI 與真 CAS 三路徑重播請沿既有受控入口；本檔案包未提供其命令，不能編造。

## 審查標的 SHA-256

| 相對路徑 | SHA-256 |
|---|---|
| `pipeline/market-ingest.mjs` | `a522210ec673ef0e0aec7f64991c9d5d7bf3d2ae5777a0b2aff42404e303b965` |
| `pipeline/ingest.test.mjs` | `13667050322b37793a06d9d786113470e42d05144bcff70ff66d7ed5781737b3` |
| `pipeline/early-market.mjs` | `23a9362da57421526d705537309acf3a705027ee30de83725e4365bd51e37775` |
| `pipeline/market-migrations.mjs` | `5e6efa1396559c4032e02694234f481b4307824b7b17883fdfc4245214910044` |
| `test/core-fixtures.mjs` | `68d5a3ce3adb6ae18caa5195a961a408acbb33530183d2f059effc32f851a644` |
| `schema/market-v1.schema.json` | `14b6d36494868c72bc8ef438cc8111c697f65dea1d9341b9ec2b1a98998761c1` |
| `pipeline/run-live.mjs` | `8d9f1739bd052d379ef8a779512f6483d45a86fb71e6d9c9333df0aa6a7d434b` |
| `pipeline/publish.mjs` | `7dfc689ac342eebc4e607c855901860fb8236e51e9beabd75dd88a1a509f9c27` |

限制：未提供基準版 diff，不能獨立證明「只改兩檔」；未提供 CAS 原件、其受控信任入口實作、8908 pinned JSON、assemble/snapshot-validation 實作、CI 收據或 VM metadata，因此不宣稱已驗證這些檔案外事實或完整執行結果。
