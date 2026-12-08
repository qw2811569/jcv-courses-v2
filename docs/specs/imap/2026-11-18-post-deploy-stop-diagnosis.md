# 11/18 部署後 STOP 診斷（JC-83）

維運 11/18 19:14 的正式機收據已確認：16:10 早版遇到 2344 的官方 `X` 符號，full 在 S3 讀 response body 失敗；本票已離線重現，補上 `X` 計算與來源標記、官方讀取有限重試及安全原因分類。本人不用動手；新版提交後交 Assistant 代跑同 HEAD 主機檢查與 reviewer，沒有連正式／測試主機、抓外部資料或部署。

現場證據由 Assistant 轉達，非本票自行讀回。16:40 只有 G-DATA-05，沒有 message／cause，不能斷言同為 2344。full attempt `0b69d1b1-5a93-495b-9bec-908f2d668555` 的 message／subcase 是 `G-CAL-01: response body unavailable`／`response body unavailable`，evaluationDate `2026-11-18`，對到基準 `raw-store.mjs:51`。一份官方來源拿不到 body、marketStatus／stat／status／date 皆 null，另一份 stat `OK`、date `20261118`；未提供失敗端點身份，本票不猜是哪個市場或 profile。

## 執行範圍與驗收順序

沿用 JC-83 brief；正式比較基準是 `22c2821`，任務起點是 `d341ff7`。兩版的 `early-market.mjs`、`calendar.mjs`、`stop-detail.mjs`、`run-live.mjs` bytes 相同。codebase-memory 的索引停在 10/8，六個診斷路徑均 `not_tracked`，本票以現行來源逐檔核對，不用空索引推論沒有呼叫者。

1. **U1 唯讀定位：** 核對 `early-market.mjs`、`calendar.mjs`、`market-lineage.mjs`、`market-ingest.mjs`、`raw-store.mjs`、`stop-detail.mjs` 的實際 producer／consumer，只讀 test／archive／docs 內已存原件。列出可達條件與現場仍缺的欄位。
2. **U2 合成重現：** 新增 `pipeline/post-deploy-stop.test.mjs`，所有 raw 標 `TEST/SYNTHETIC`，禁止真 HTTP。先保留診斷缺失的失敗輸出，再驗未知漲跌及官方來源失敗仍 STOP。
3. **U3 有界修正：** 依現場 probe 後轉達的裁示，TWSE `X` 配可解析價差照常計算，保存 `official sign X`，價差不明仍停。只在不受 JC-60 綁定的 `early-market.mjs`／`market-ingest.mjs` 加官方 GET 讀取重試；`raw-store.mjs` 不改。安全分類、stopDetail 與測試同票更新，保留一般通過資料的 snapshot bytes；U0 只同步實際修改的 closure 指紋。
4. **U4 交付：** 單檔逐一測試、bindings 前後比較、限定路徑 commit、同 HEAD 獨立審查與 Assistant 主機全套檢查；proof 與 Herdr ready 沿本票流程。正式故障消失與地圖恢復更新須另以自然排程收據驗證。

JC-60 的 `filing-carry-policy.mjs:11–16` 全部綁定檔不在修改範圍。若必須改到，先停並交 Assistant 決定。復原只需退回本票程式與 closure 指紋差異，不改歷史 raw、研究、政策或正式資料。

開工工作樹乾淨。共用環境 check 因 sandbox 無法建立 `.shared-context.lock` 而失敗；外層重試未取得輸出，沒有把此檢查說成 PASS。本票未操作 VM／GCP／部署。

## 來源與證據範圍

正式版本基準是 `22c2821`，本票分支起點是 `d341ff7`。兩者下列程式 bytes 相同：`early-market.mjs`、`calendar.mjs`、`stop-detail.mjs`、`stop-checks.mjs`、`run-live.mjs`、`raw-store.mjs`、`market-ingest.mjs`、`market-lineage.mjs`。以下表格的「基準行號」指 `22c2821`，`P/` 指 `lecture/新手投資講座/industry-map/pipeline/`。

只讀盤點 `industry-map/test/`、`industry-map/archive/` 與 `docs/specs/imap/reviews/evidence/` 裡 1,658 個 JSON／gzip JSON，找到 16 張有資料的官方收盤表；另有 9 張 TPEx 空副表，未當作缺主表。這是限定目錄內頂層 `tables` 的盤點，沒有宣稱涵蓋 repo 的所有嵌入字串或 HTML 收據。原件及 archive 未改，掃描輸出在 `.tmp/jc83-proof/stored-raw-inventory.json`、`stored-critical-stops.json`。

代表與同業股依 `research/judgment/2026-10-09-c.json` 及 `P/critical-codes.mjs:3` 計算，共 21 股：

```text
1303 1519 1560 2327 2330 2344 2345 2404 2882 2883 3017
3029 3037 3231 3491 3661 6213 6442 6446 6781 6782
```

其中 2882 是 PB 同業股；這批歷史收盤表裡 3491 在 TPEx，其餘 20 股在 TWSE。這個市場歸屬是歷史原件結果，沒有代替 11/18 正式原件核對。

## G-DATA-05：格式、路徑與可達條件

`officialCloseUrls()` 的兩個端點如下，本輪沒有連線：

```text
TWSE https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date=20261118&type=ALLBUT0999
TPEx https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=2026/11/18&response=json
```

| 格式／意義 | repo 證據 | 基準處理及關鍵股影響 |
|---|---|---|
| TWSE HTML `+`／`-` | `test/fixtures/gdata03-prod/raw/2cfdd0b5….json.gz`（10/30）、`f9739235….json.gz`（10/27）；實際字串如 `<p style= color:green>-</p>` | :38 去 HTML，正常可算；不是本輪新增接受格式 |
| TWSE `<p> </p>` 與 `0.00` | 10/30 的 3029、10/27 的 3661 | 空符號只有零價差可算；非零會 STOP |
| TWSE `<p>X</p>` 與 `0.00` | `archive/legacy-929/q4-selection-20260917/proof-extension/raw/twse-20260916.json`，2330；10/27、10/30 也有其他非關鍵股 `X` | :39 不接受，變 null，:73 STOP；歷史上確實能打到關鍵股 |
| TPEx `-35.00 `、`-45.00 `、`+60.00` | 10/30、10/27 fixture 的 3491；`archive/legacy-929/q4-selection-20260917/proof-extension/r107-umt-target-comparison/tpex-2026-09-11.json` 的 3491 | trim 與前導 `+` 已處理；正常可算 |
| TPEx `除息 `、`除權 ` | 10/27 的 `e7789b1e….json.gz` 及 archive 多份 TPEx 表 | 非數字，變 null；本次盤點未見 3491 遇到，11/18 是否遇到仍待原件 |
| 千分位數字 | 歷史表常見收盤價、成交量等含逗號；漲跌欄的有效數字契約另由合成正負件驗證 | 合法千分位可算；本票補拒收 `1,,000`，避免移除逗號後誤算 |
| `--`、空漲跌值、全形 `＋／－`、Unicode `−`、TPEx HTML 數字、暫停交易文字 | 本次盤點未在關鍵股漲跌欄觀察到；本票只用標示 TEST/SYNTHETIC 的負件覆蓋 | 不推定含義，不轉成零；若收盤有效且該股在關鍵集合就 STOP。若收盤本身缺失，先被 `parseOfficialCloses()` 排除，後續是早版缺關鍵股，未必 G-DATA-05 |

**`X` 保留「不比價」的來源含義；本次裁示另外明定早版計算行為。** 上述 10/30 TWSE 原件 `tables[8].notes[0]` 寫 `+/-/X表示漲/跌/不比價`；`tables[7].notes` 說明不比價含前日無收盤價、當日除權、除息、新上市、恢復交易。9/16 原件同樣保留這些註解。收到現場資料後，Assistant 明示要求 `X` 配可解析價差照常計算並保留標記，因此本版按價差計算，再在 `snapshot.source.limitations` 保存 `official sign X: 2344` 與既有官方 rawSha256。沒有把這個結果稱為已還原前日實際收盤或總報酬，也沒有把未知價差填零。

| 基準 file:line | 條件／結果 | 11/18 關鍵股會不會踩到 |
|---|---|---|
| `P/early-market.mjs:39` | TWSE 去標記後不是 `+`、`-`、空字串，拋 `official change sign unknown` | `X` 或未知符號可達；2330 有歷史實例，當天未定案 |
| `P/early-market.mjs:40` | `decimal()` 不接受價差，拋數字解析例外 | 缺欄、`--`、文字或格式壞掉可達 |
| `P/early-market.mjs:41` | 空符號配非零價差，拋 `official change sign missing` | 可達；不能用缺符號猜漲跌 |
| `P/early-market.mjs:46` | TPEx 不是帶可選正負號的十進位，拋 `official change invalid` | `除息／除權` 等可達；當天 3491 未確認 |
| `P/early-market.mjs:47` | TPEx 去前導 `+` 後，`decimal()` 仍解析失敗 | 不合數字契約可達 |
| `P/early-market.mjs:49` | 收盤或 `String(change)` 不能由 `parseDecimal()` 解析 | 極端數字轉成非十進位字串等可達 |
| `P/early-market.mjs:51` | change 非有限值，或 `close - change <= 0` | 參考前收不合法就停，不猜前收 |
| `P/early-market.mjs:54–56` → `:73` | 前面所有例外被 catch，改成 null；關鍵股才拋 `critical daily change unknown` | 可達，而且原本會丟掉精確原因、股號與欄值；本票主要修這段診斷 |
| `P/early-market.mjs:53` → `:73` | 計算結果本身非有限值，也在關鍵驗證停止 | 極端數值可達，與前列區分 |
| `P/early-market.mjs:74` | 絕對漲跌幅大於 10%，缺當股當日官方 `price-exception` | 即使格式正常仍可 STOP；16 張歷史表未見這批關鍵股觸發，不排除 11/18 |

本票第一輪把 16 張歷史表重送尚未接受 `X` 的 parser，關鍵股只有 9/16 的 2330 為 null，未見關鍵股超過 10%。後到的正式機 probe 已把 16:10 定位到 2344 的相同格式；16:40 的單股原值仍未補讀。上表描述基準程式，修後 `X` 依本次裁示接受，其他未知符號仍停止。

## full S3：可達的 G-CAL-01 與排除項目

`P/run-live.mjs:205–214` 先設 S3，依序呼叫 `admissionLineage()`、`admitOfficialMarket()`、`ingestFilings()`、`validateFilings()`，之後才做額度檢查。S4 從 :215 起。S3 這個 step 不是「單指日曆」，也不是 FinMind 行情下載階段。

| 基準 file:line | G-CAL-01 來源 | 11/18 週三是否足以排除 |
|---|---|---|
| `P/market-lineage.mjs:10`、`:22` | 同日 lineage 才進 ancestor 迴圈；`snapshotCalendar()`／`validateMarket()` 可傳出日曆、交易日或舊 source 狀態錯誤 | 若 lineage.marketBaseline.tradeDate < 11/18，直接 return，可排除此迴圈；必須讀正式 baseline 日期才能判定 |
| `P/calendar.mjs:71` | 舊 snapshot 的 calendar hash 不符合任何允許的歷史日曆 | 不能；日期正確不保證 hash 正確 |
| `P/market-ingest.mjs:203`、`:206`、`:207` | ancestor 非交易日、calendar hash 不同、`source.status !== complete`；窗口日期的 `isTradeDate()` 也會驗日曆 | 不能；但必須先進同日 lineage 迴圈 |
| `P/market-ingest.mjs:110` | 當天 `isTradeDate()` 為 false，或日曆驗證拋錯 | 本機原日曆的 11/18 是交易日，18:30 expectedTradeDate 回 11/18；純「週三休市」未重現。正式日曆 bytes 尚待核對 |
| `P/market-ingest.mjs:117`、`:120` → `P/raw-store.mjs:47` | quote／profile 請求拋一般網路例外，改成 `endpoint unavailable; market status unknown` | 不能，交易日也會斷線；合成測試已重現 |
| 同上 → `P/raw-store.mjs:51` | body 無法讀取 | 不能；合成測試已重現 |
| 同上 → `P/raw-store.mjs:53` | HTTP 不成功或 body 為空 | 不能；合成 empty／503 已重現 |
| 同上 → `P/raw-store.mjs:55` | body 非 JSON | 不能；合成 HTML 已重現 |
| `P/market-ingest.mjs:66` | quote `stat` 不是 undefined／OK／ok | 不能，不能以日期繞過來源狀態 |
| `P/market-ingest.mjs:67` | 找不到收盤主表或 data 為空 | 不能；表名／欄位改變也可能導致找不到主表 |
| `P/market-ingest.mjs:79` | 全表沒有可用的四碼正收盤 | 不能；全停牌、收盤格式不認得等需原件分辨，不能當休市 |
| `P/market-ingest.mjs:124` | profile 不是非空陣列 | 不能；合成空 profile 已重現 |
| `P/run-live.mjs:208` → `P/filings.mjs:57` → `P/raw-store.mjs:47/51/53/55` | 財報來源的 HTTP／body／JSON 失敗，同樣是 G-CAL-01 | 不能。沒有 G-DATA-03 不表示這輪所有財報 transport 都成功；本票以合成財報 transport 重現 |

`admissionLineage()` 自己的 `valid()` 失敗都是 G-DATA-03，不是 G-CAL-01。`official-actions.mjs:21/47` 會把 action 來源傳輸失敗改成 G-DATA-03，也不能混作本次 G-CAL-01。S3 後的 FinMind 錯誤在 S4，不能用來解釋已記成 S3 的事件。

日曆共用驗證可能被上述 S3 路徑間接呼叫，其逐項條件如下；本機 `defaultCalendar()` 已全過，沒有為了候選原因改日曆：

| 基準 file:line（均 `P/calendar.mjs`） | 拒收條件 | 本機 11/18 |
|---|---|---|
| :17、:24 | calendar-set／calendar schema 不符 | 未踩到；正式 bytes 未核對 |
| :19 | 子日曆 schema、年序或重複錯誤 | 未踩到 |
| :25 | schema／source-verified 狀態不符 | 未踩到 |
| :26–27 | 官方年分 URL 或原件 SHA 不合 | 未踩到 |
| :30–32 | 原件非 JSON、stat／年度／列結構錯誤或空表 | 未踩到 |
| :34 | holidays 與原件漂移 | 未踩到 |
| :35 | 假日年度或星期標籤錯誤 | 未踩到 |
| :38 | 額外休市日重複 | 未踩到 |
| :40–42 | 額外休市的日期、官方原件或已審 hash 不合 | 未踩到；已審 10/23 不會把 11/18 變休市 |
| :50、:53 | 檔名年度不符或找不到日曆 | 未踩到；屬載入階段，通常早於 S3 |
| :71 | 歷史 hash 找不到原版 | 合成已重現；有條件在 S3 lineage 發生 |
| :77 | 所查日期超出已備妥年分 | 2026 有涵蓋；錯誤 ancestor／窗口仍可能查其他年 |
| :92 | 顯式 marketStatus 非 complete | **不是這次 S3 的直接來源**。`run-live.mjs:140` 只在 S1 用預設 complete，沒把官方 response.stat 傳進來；此函式也不抓官方狀態 |
| :93、:95、:97 | instant 格式、時間或解析不合法 | expectedTradeDate 的 catch 回 unknown，S1 再拒收；不會原樣從 S3 拋出 |

`expectedTradeDate()` 的 :103 會吞成 `unknown`，本票沒有改它的既有契約，也沒有把未知官方市場狀態改成 complete。正式 probe 的完整 message 現已確認是 `response body unavailable`，因此這次 full 是 `raw-store.mjs:51` 的讀取失敗，不是 :92 的日曆／顯式 marketStatus 檢查。

## 修正內容與未放寬的門

1. `P/early-market.mjs` 的 parser 用 WeakMap 暫存每列原始漲跌輸入與解析例外；WeakMap 是只在記憶體保留列與診斷對應的容器，不新增 stock 欄位。真正失敗時帶入 `affectedStockCodes`、原 cause 與 `officialChange`。TWSE `X` 的可解析價差照常算；空價差、文字、錯誤千分位、未知符號、TPEx 除權息文字、缺符號、非正參考前收及缺價格例外保持拒收。非關鍵股的無法解析不擴大成整批 STOP。
2. TWSE 一般 `+/-` 價差必須是無符號十進位；`X` 直接採價差本身的正負號，TPEx 也只允許一個前導正負號。逗號只能是合法三位分組。基準原本可能把 TWSE `-` 配 `-1` 翻成正數，或把 `1,,000` 移掉逗號後當合法。這是額外發現的拒收缺口，已用合成負件堵住，沒有宣稱它就是正式根因。
3. `P/stop-checks.mjs`、`P/stop-detail.mjs` 補安全分類：G-DATA-05 有 `D05_*`；日曆／市場內容檢查仍是 `CAL_*`，網路／body 讀取是 `SOURCE_*` 與 `category: official-source-read-failure`。重試耗盡再保存有界的 `sourceRead`（attempts、maxAttempts、lastFailure）。原 gate 保持相容，不把新診斷 code 當通過條件。
4. G-CAL-01 原本 code 永遠沒有 JC-51 的 C01–C15 分組，所以 null 是舊設計，不是已識別到某個股。`affectedStockCodes` 沒有 producer 輸入也會 null；現在已識別的市場層失敗用 `[]` 明示沒有單股範圍，不填假股號。未識別的自由文字仍省略。raw-store 的實際傳輸錯誤固定字串原本漏在安全 catalogue 外，所以 message 也可能 null；已補齊實際字串。
5. `rawSummary` 只出現在可取得來源的 G-DATA-05：market、tradeDate、整份回應的 rawSha256，以及 close／sign／change 各欄的短白名單原值、SHA256、字串長度。SHA256 是內容指紋，能對回既有 raw，不是擷取的新行情。陌生文字只輸出指紋與長度；不輸出 stack、URL、任意屬性或憑證。一般成功 snapshot 的 bytes 不變；新接受的 `X` 另加來源標記。
6. `scripts/imap/monitor-health.mjs` 追加相同白名單，讓通知可顯示新 gate／code／subcase／股號；已識別的讀取失敗加「官方來源讀取失敗」，避免只被理解成日曆錯誤。rawSummary 只留私人 run 收據，不透過通知送出。
7. `P/early-market.mjs:23` 的 `earlyFetch()` 對官方 GET 最多嘗試 3 次，兩次之間 100 ms，只重試 fetch 拋的一般網路例外或成功 HTTP 回應的 body 讀取例外。沿用 caller 的 AbortSignal，不重設原讀取期限；取消後不再開下一次。HTTP 錯誤、空 bytes、非 JSON、未知 stat、表結構與數字問題都交既有 gate，沒有重試。已知 GateError 原樣傳出。
8. `P/market-ingest.mjs` 的 `admitOfficialMarket()` 同樣接到 `earlyFetch()`；重複包裝會回同一函式，所以不會變成九次。原 `run-live.mjs:203–204,212,225` 已把它接到 full 的 market／filings 與早版，無須改這些綁定檔。FinMind 被域名邊界擋住，沒有加付費來源重試。

## 已跑驗證與保護檔證據

工作樹缺依賴時，只在本工作樹跑 `npm ci --ignore-scripts`。沒有跑 sandbox 全套 npm 測試、preview／live CLI、SSH、外部來源或正式／測試服務，也沒有讀正式憑證或現有 `.env`。既有 S1 單檔回歸只使用它自行在 `/tmp` 建立的 synthetic.env 與合成字串，走隔離的 credential loader；不是正式秘密或登入測試。

- 第一輪診斷修正曾有 24 例的 2 pass／22 fail → 全綠，擴充後 27 pass；這是前一提交的收據。收到現場裁示後，同一份更新的 33 例在修前 23 pass／10 fail，修後 33 pass，含 2344 `X` 配零／正／負價差及不可解析負件；同時放入其他 19 股 HTML 正負號、3491 `+65.00` 的合成形狀。
- 新 `official-read-retry.test.mjs` 第一版 14 例修前 5 pass／9 fail，修後全綠；再補原 bytes／status／headers 與非 GET 不重送兩例，最終 16/16 通過。覆蓋 network／body／混合失敗後第 3 次恢復、耗盡、雙重 wrapper、early／filings 接線、AbortSignal、GateError、內容錯誤不重試與秘密不外洩。
- `post-deploy-stop.test.mjs` 直接走 `ingestEarlyMarket()`、`admitOfficialMarket()`、`ingestFilings()` 等真程式，只替換 transport；不載秘密，不把 SYNTHETIC 當正式行情。
- `stop-detail.test.mjs` 10/10 通過，驗 latest／finish 收據一致、原 gate 保留、current 不被壞資料替換；runner 負件保留未知符號 `?`，`X` 改由現場形狀正負件驗證。`monitor-health.test.mjs` 4/4、`production-monitor-health.test.mjs` 12/12 通過，驗通知仍只取白名單及既有監看狀態。
- `early.test.mjs` 用 `--test-name-pattern='critical set|early uses|early fails closed|FinMind call|scope cannot|TPEx early'` 限定 26 例，26/26 通過；其餘瀏覽器／發布案例交 Assistant 主機全套跑，不能把此結果當整個檔案全跑。
- `s1-free-gates.test.mjs` 的既有單檔回歸 97/97 通過，確認官方 admission 仍在付費行情前做拒收、隔離 replay／baseline 與保留非關鍵股容許範圍。所有 transport 都是合成，未打外部來源。
- U0 `rotation-contracts.test.mjs` 的 `no-policy legacy` 單例通過：full／early／TEST carry 的 assembled、packet、所有 public files bytes 相同；STOP、approval、A/F/G 及 carry bindings 相同。
- `legacy-bytes.json.gz` 只替換四個 closure 指紋字串：`pipeline/early-market.mjs`、`pipeline/market-ingest.mjs`、`pipeline/stop-checks.mjs`、`pipeline/stop-detail.mjs`。逐欄 diff 在 `.tmp/jc83-proof/u0-closure-diff.json`；還原這四個 hash 後，解壓內容每個 byte 相同，沒有重產 snapshot／render golden。

```text
filingPolicyBindings() before == after
implementationSha256 c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae
proposalSha256       bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165
BEFORE_AFTER_BYTE_EQUAL
```

`filing-carry-policy.mjs:11–16` 所列全部檔案，以及 `ledger/ranking.mjs`／`ledger/recompute.mjs` 未改。原始輸出在 `.tmp/jc83-proof/`，不 commit；永久交付走 Herdr recipe proof。Assistant 主機 `npm test`、`npm run check:frozen`、`npm run test:imap` 與 PR CI 須在提交後同 HEAD 驗證，不能由單檔結果替代。

## 現場定案與後續驗證

| 要補讀的原值／收據 | 能排除或確認什麼 |
|---|---|
| 三次指定 attempt 的完整安全 message／cause、step、runDate／evaluationDate、版本 SHA | 確認是否同一程式路徑；不能由 runDate 推定 marketTradeDate |
| 16:10／16:40 兩份官方 quote raw 的 hash、21 股 close／TWSE sign＋價差／TPEx 漲跌及原字段名 | 分辨 `X`、未知符號、缺欄、非正參考前收與 >10% 例外；不要只回傳數字轉換後的值 |
| 18:30 已成功的來源順序，失敗來源種類、HTTP／body／JSON／stat／表結構狀態 | 分辨 quote、profile 或 filings transport；只報白名單摘要，不交 URL query、token 或整段網路 exception |
| 當次 baseline／lineage 的 market tradeDate、calendarSha256、source.status，以及正式日曆 SHA | 決定 S3 是否進同日 lineage 迴圈，或只是官方來源失敗；不改原件 |

現場轉達已確認 16:10 的 `2344 X/0.00` 與 18:30 的 body 讀取失敗；16:40 單股原值、正式來源恢復、地圖重新發布與沿用政策自然排程仍未證明。上表其餘欄位可供後續核對，並非本次離線修正的額外批准門。新版交由 Assistant 與 JC-76 `4fab4336` 內容整合進下一個部署包，本票不自行更新基底、合併、推送或部署。
