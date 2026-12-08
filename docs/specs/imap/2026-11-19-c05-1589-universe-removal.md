# 11/19 完整版停更與永冠-KY 下市

11/19 停更最可能是公司基本資料表已移除永冠-KY，但當次證交所下市表尚未收錄 1589。公開報導對下市日期的證據強，對當次下市表缺列的推論屬中等，仍需維運讀回當天原件。
本人不用動手。維運可在安全窗讀回原件，並把可用的修正隨下一個部署包上線。

## 已查到的原件

- 證交所 2026-10-08 公告經中央社與經濟日報報導，永冠-KY 因未依限公告財報，自 2026-04-07 起停止買賣，滿六個月未補正，於 2026-11-18 終止上市暨停止公開發行。10-12 另一則報導是 10-14 起併案列為變更交易方法且停止買賣。這三個日期各有不同作用。公開資料由 Assistant 在沙盒外查得，本次 Moli 在沙盒內遇到 DNS 錯誤。 [中央社 10-08（Yahoo 轉載）](https://tw.stock.yahoo.com/news/%E8%AD%89%E4%BA%A4%E6%89%80-%E6%B0%B8%E5%86%A0-ky-11-18%E7%B5%82%E6%AD%A2%E4%B8%8A%E5%B8%82%E6%9A%A8%E5%81%9C%E6%AD%A2%E5%85%AC%E9%96%8B%E7%99%BC%E8%A1%8C-095916941.html) [經濟日報 10-08](https://money.udn.com/money/story/5710/9803798) [經濟日報 10-12](https://money.udn.com/money/story/5710/9810029)
- 09-18 封存的 TWSE 公司基本資料第 139 行列出 1589、`永冠-KY`、`永冠能源科技集團有限公司`，並記載 2012-04-27 上市。ISIN 上市原件與封存股票清單也相符。這證明歷史身分，11-19 實際比較的基準資料仍要讀回。 [TWSE 09-18 公司基本資料](../../../lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/raw/r73-twse-company-basics-listed-20260918.json#L139) [ISIN 封存](../../../lecture/新手投資講座/industry-map/archive/legacy-929/raw/isin-listed-rows.json#L1248) [股票清單](../../../lecture/新手投資講座/industry-map/archive/legacy-929/derived/stocks.csv#L139)
- 10-23 封存的 TWSE 下市表有 265 列，欄位為 `Code`、`Company`、`DelistingDate`，最新一列日期為 115/09/01，1589 沒出現在表內。同期 TPEx 公司表、2025／2026 終止上櫃表與 TWSE 新上市原件都沒有可用的 1589 異動列。本機 `industry-map/test/` 與 `docs/specs/imap/` 也找不到 11-19 的比對原件。這份 10-23 下市表比公開公告晚 15 天，可證明當時沒有預先列入，11-19 是否補上仍待查。 [封存來源與 SHA](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations/official-20261023/manifest.json#L26) [TWSE 下市原表](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations/official-20261023/twse-delisted.json#L1)
- 票內正式讀回 `20261119T104421Z-dbc22c0a` 指出 S3／G-DATA-03／C05，子項為 `official universe removal lacks effective announcement`，問題代號為 `1589`。這個子項由舊清單有股、當天兩市場合併後的清單缺股觸發，且程式找不到可採用的下市事件。帳本的 `interrupted` 則是缺當日快照的結果。 [移除判定](../../../lecture/新手投資講座/industry-map/pipeline/official-universe.mjs#L59) [帳本狀態](../../../lecture/新手投資講座/industry-map/ledger/daily.mjs#L204)

## 1589 配不到事件的原因

| 可能原因 | 證據強度與程式位置 |
| --- | --- |
| 下市表缺列或尚未更新 | **中，優先查。** 10-23 已公開下市時程，原表仍沒有 1589。11-19 來源與更新時間未讀到。S3 讀的是 TWSE 下市表、TWSE 新上市表與 TPEx 終止上櫃表，沒有公告新聞來源。 [官方來源清單](../../../lecture/新手投資講座/industry-map/pipeline/official-actions.mjs#L12) |
| `Company` 使用公司全名或全形寫法 | **中，程式缺口已重現。** 舊 TWSE 規則只認基準 `name`，而 TPEx 有 `officialName` 時用該欄。封存公司表確實同時有簡稱及全名。11-19 的 `Company` 寫法未知。 [舊名稱條件與修正](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs#L46) |
| 生效日晚於交易日，或落在基準日以前 | **低，就 11-19 而言。** 公開生效日為 11-18，若正式資料日確為 11-19，生效日自然早於資料日。基準的實際交易日仍未知。區間是 `baselineDate < date <= tradeDate`，所以基準日若已是 11-18 但仍有 1589，同日下市也會被排除。 [日期條件](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs#L74) [完整版基準選取](../../../lecture/新手投資講座/industry-map/pipeline/run-live.mjs#L184) |
| 日期寫法或列格式沒被認出 | **低。** TWSE 已存原件用 `115/09/01`。測試證實 `1151118` 與 `115/11/18` 都可解為 2026-11-18。有效代號搭配無效日期會先觸發解析錯誤，通常會留下不同子項。代號前後有空格或欄名改變而使列被跳過，仍可能造成這個 C05。 [民國日期解析](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs#L12) [下市列解析](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs#L33) |
| 只有停止買賣、暫停交易或變更交易方法 | **低，1589 在 11-19 已是公開報導所載的下市後。** 如果用另一個交易日重播，4-07 或 10-14 的措施本身無法成為下市事件。正式有原件與基準的路徑在快照讀回仍要求 `delisting`，不能直接套用無官方驗證資料時的舊停牌分支。 [舊分支](../../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs#L264) [正式讀回](../../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs#L365) |
| 市場別判錯，或公司表缺列／列沒有通過解析 | **歷史市場證據強，當次原件未知。** 歷史原件支持 TWSE。來源決定 `market`，原列代號須是四位數。另一市場若仍有同代號的有效公司列，會進轉市分支。若兩表都沒合格列，才會走這個移除子項。 [公司表轉換](../../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs#L122) [基準與當日差集](../../../lecture/新手投資講座/industry-map/pipeline/official-universe.mjs#L53) |

11-18 未見這個子項，原因無法從 11-19 收據倒推。若 11-18 full 跑到 S3 且當時 TWSE profile 還有 1589，就不會走移除分支。也可能 11-18 full 在其他步驟中止。維運若保有該日 full 的原生結束收據，可用同一支探針比對當天的 `attempt.status`、`stopCode` 與兩市場 profile 候選列。

## 維運唯讀指令

在本版程式根目錄執行。第一個參數是含 `raw/` 和 `indices/` 的資料根，第二個參數是正式機原生結束收據的絕對路徑，檔名格式為 `runs/attempts/<UUID>-finish.json`。請用 11-19 18:30 full 的原生收據。票內的讀回包編號用來找收據，原生檔名中的 ID 由 `run-live` 產生。

```bash
node scripts/imap/probe-universe-removal.mjs "$IMAP_DATA_ROOT" "$IMAP_ATTEMPT_FINISH" 1589
```

探針只將 JSON 印到 stdout。它使用收據的 `startedAt` 和 `finishedAt` 查找允許的官方來源，驗證 `indices/<sha>.json` 及 `raw/<sha>.json.gz` 的 SHA256 和原件長度，再顯示該股原列。STOP 沒有存各次抓取的 URL／SHA 或當時基準版號，CAS（依內容指紋存原件）的索引也沒有 attempt ID。所以探針保留該時間窗內每個候選，`exactAttemptSources` 固定為 `unknown`。同 URL 有多份時，每份仍列出，彙總欄位為 `unknown`。候選為空表示未能讀到可識別的索引。下市表的 `parseStatus: parsed` 搭配 `rawRows: []` 表示該份原件缺列。若有列缺代號，探針仍會列出可識別的原列，該份原件是否已讀全則為 `unknown`。基準市場或名稱缺失時，相關條件會標 `unknown`。如果有效日期等其他已知條件足以否決，該列的比對結果仍是 `false`。 [CAS 寫入格式](../../../lecture/新手投資講座/industry-map/pipeline/raw-store.mjs#L21) [收據寫入格式](../../../lecture/新手投資講座/industry-map/pipeline/run-live.mjs#L94) [STOP 報表欄位](../../../lecture/新手投資講座/industry-map/pipeline/run-live.mjs#L248)

| 請維運核對 | 預期或分支 |
| --- | --- |
| `attempt.tradeDate` 與 `baseline.tradeDate` | 預期當日為 `2026-11-19`，基準以原件為準。若 `site/status.json` 的最後一次失敗時間和原因仍落在本次收據，探針以其中的 active release 讀 `calculations/<release>/inputs.json`，並用 manifest 的 SHA 確認資料。早版取其攜帶的 `fullMarket`，完整版取 `market`。若狀態已被改寫，可在最後加一個有當次證據支持的 `BASELINE_RELEASE_ID`。 |
| `baseline.row` | 預期 `1589`、`永冠-KY`、`永冠能源科技集團有限公司`、`TWSE`。若正式基準另有寫法，請保留原值。 |
| `profiles.TWSE/TPEx` | 預期 11-19 兩邊均無有效列。`contains: unknown` 也可能是表內缺代號，或四位數代號列缺簡稱或產業。可識別的 1589 原列仍列在 `rawRows`。若 `rawRows` 非空且 `contains: false`，查原始代號格式。若兩表都有有效的 1589，核對候選是否真屬本次及市場別。 |
| `officialActions` 中的 TWSE 下市表 | 查 `rawSha256`、`fetchedAt`、`Code`、`Company`、`DelistingDate`，以及逐列 `checks`。合理有效日為 11-18。顯示 `acceptedByLegacyMatches: false` 且 `acceptedByCurrentMatches: true`，同時只差名稱條件，就用本票修法。需要對照其他來源有沒有矛盾，因為這兩個欄位只表示列的條件。 |
| 缺列、日期或市場不合、仍不明 | 若已驗證的 TWSE 原件缺列，或只有未生效／停牌公告，這版繼續 STOP。另開票檢查語意已驗證的官方公告來源與正式快照讀回。若已存在真實有效列且舊比對也通過，先查是否選錯基準或是否有同 URL 多份抓取。原件缺失時請維運從既有封存取回，避免用現在的官表推回當晚的結果。 |

## 程式修正與授課影響

同代號、事件種類、市場與有效日期區間仍須一致。當原本的精確名稱找不到時，TWSE 可精確比對基準保存的公司全名，或把簡稱以 Unicode NFKC 正規化後比對。簡稱比對可辨認全形字母與部分相容字形，也會忽略前後空白。`-KY` 字尾仍須相符。TPEx 繼續使用原本的精確名稱比對。新接受的事件保存 `record.officialRow` 與 `record.nameMatch`，快照重讀會重驗這兩個欄位。原本的精確名稱仍優先，兩筆互相矛盾的候選若都靠新規則才成立則會擋下。 [名稱與收據驗證](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs#L39)

本案的 1589 已下市，在驗證過的下市日之後可從當日公司全集移除。它未列在 judgment `2026-10-09-c` 的 20 個代表公司或採用的 PB 同業代號內，所以此股移除不會直接使方向失去代表公司或同業價格。日後若遇到仍上市且有正式停牌公告的非關鍵股，可另案讓該股標記停牌且排除當日計算。代表公司或採用的 PB 同業若無當日成交價，現有關鍵股檢查會擋下，需另案處理價格依賴。現有下市表原件僅有下市日，缺可用來重驗提早停牌、復牌或公告生效時間的欄位。 [採用判斷](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json) [關鍵股定義](../../../lecture/新手投資講座/industry-map/pipeline/critical-codes.mjs#L3) [關鍵股收盤檢查](../../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs#L144)

## JC-91 的 TEST／SYNTHETIC 歷史範例

以下保留 JC-91 當時的單檔測試輸出。名稱、基準日與原件皆為合成，`afterBaselineDate` 是當時的欄位。

```json
{
  "tradeDate": "2026-11-19",
  "baseline": {
    "tradeDate": "2026-11-13",
    "row": {"code": "1589", "name": "TEST-KY", "officialName": "TEST 能源有限公司", "market": "TWSE"}
  },
  "exactAttemptSources": "unknown",
  "profileContains": {"TWSE": false, "TPEx": false},
  "officialAction": {
    "url": "https://openapi.twse.com.tw/v1/company/suspendListingCsvAndHtml",
    "rawSha256": "7c55c7d52fa176dd04fe3472a80ce2859241e71f495f957b0321f7d5501f5395",
    "officialRow": {"Code": "1589", "Company": "TEST 能源有限公司", "DelistingDate": "1151118"},
    "checks": {"code": true, "kind": true, "afterBaselineDate": true, "onOrBeforeTradeDate": true,
               "fromMarket": true, "toMarket": true, "legacyName": false, "name": true,
               "nameMatch": "baseline-official-name"},
    "acceptedByLegacyMatches": false,
    "acceptedByCurrentMatches": true
  }
}
```

```bash
node --test --test-isolation=none scripts/imap/probe-universe-removal.test.mjs
node --test --test-isolation=none --test-name-pattern='JC-91 TEST/SYNTHETIC' 'lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs'
```

JC-91 的合成正件用同一份 TWSE 原件重跑，名稱比對修正後通過官表收件、持久化快照讀回與組版。當時缺列、尚未生效、基準日當天、其他公司名稱或市場不符皆保留 C05 與股票代號。審查補件涵蓋 TWSE 簡稱相容字形、TWSE 與 TPEx 全名精確比對、公司表欄位不足、CAS 索引只有 JSON `null`、下市表缺代號或名稱，以及基準市場未知。

JC-60 的 `filingPolicyBindings().implementationSha256` 前後均為 `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae`。U0 的凍結檔只更新 `pipeline/market-migrations.mjs` 的 closure 指紋，也就是既有檔案的內容雜湊。將新值換回後，整份解壓內容逐位元組相同。

```diff
- pipeline/market-migrations.mjs 5d338956f17aa252638f5a8da81b05a2988199c23e10bec39dfa4e1a62c1d2c9
+ pipeline/market-migrations.mjs c945f38e91e3ba7a96cd8c989f27ed8198d91664d8306cdccb622f0894eed5e2
```

## 真因（OPS-27 讀回）與修法

維運逐字讀回正式原件，確認 11/19 晚上完整版停更是因為下市生效日等於基準日 2026-11-18，被舊程式的日期條件排除。
本人現在不用動手，維運會把修法隨下一個候選包上線，部署前會以選項卡請本人決定。

11/19 18:30 那場比對的基準版是 `20261119-1510-e9fb9747`，當天證交所和櫃買中心的公司基本資料表都已移除 1589，證交所下市表則有 1589 永冠-KY，生效日是民國 115/11/18。當時探針回 `acceptedByCurrentMatches: false`。讀回收據為 OPS-27 `20261119T191402Z-956d9311`，`probeSha256` 前綴為 `83cc98d1…`。

生效日當天存下的公司資料仍可能列著該股，所以這次讓下市生效日可等於基準日。舊區間已有合格下市列時，仍優先採用並產出相同收據。只有舊區間配不到時，才用基準日的下市列。早於基準日、晚於當日交易日或缺下市列，仍會停在 C05 並列出受影響的代號。上市、轉市、停牌與漲跌幅例外沿用原有日期規則。

- `market-migrations.mjs:46` 定義下市含基準日，`:61` 與 `:67` 逐列比對，`:70` 保留舊區間的優先順序，`:84` 篩選候選。 [日期比對](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs#L46)
- `official-universe.mjs:59` 判定公司清單移除，沿用同一個事件比對，缺合格收據仍回 C05。 [公司清單比對](../../../lecture/新手投資講座/industry-map/pipeline/official-universe.mjs#L59)
- `market-migrations.mjs:99` 從原件按同一優先順序重算收據。 [收據重播](../../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs#L99)
- `market-ingest.mjs:276` 驗證舊格式快照的下市日期，`:376` 與 `:409` 驗證有官方來源的快照收據。基準日下市要從同次收件的所有官方異動原件重新選取，包含櫃買中心的分頁。如果另一頁有符合舊區間的下市列，快照就不能換成基準日收據。 [快照讀回](../../../lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs#L376)
- `probe-universe-removal.mjs:168` 用同一個逐列比對，輸出基準日、交易日、事件日期與 `checks.meetsBaselineDate`。JC-92 的同日合成列在這個欄位回 `true`，11/17 回 `false`，缺基準日回 `unknown`。`:183` 保留舊規則的對照結果。 [探針判定](../../../scripts/imap/probe-universe-removal.mjs#L168)
