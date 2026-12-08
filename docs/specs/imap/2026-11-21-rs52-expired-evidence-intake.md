# RS-52 過期證據對帳與處置表

11 月 20 日的 118 筆過期證據已逐筆對上，這份回覆列出當時用的判斷版本、舊來源、各自的效期和交件格式。本人目前不用動手。請 RS-52 按原清冊交回每一筆的處置，P4 收件後用唯讀腳本重算並回傳收據。

以下 P4 的 `I/` 指 `lecture/新手投資講座/industry-map/`，RS 的路徑相對 `jcv-self-media`。SHA-256 核對的是整份檔案的內容。

## 1. 11 月 20 日清冊

| 欄位 | 帳本重算 | RS 候選 |
| --- | ---: | ---: |
| `factors.漲`、`factors.缺`、`factors.財`、`factors.轉` | 各 20 | 各 20 |
| `valuation` | 20 | 20 |
| `valuation.eps` | 18 | 18 |
| 合計 | 118 | 118 |

依 `directionId + code + field` 比較，RS 候選對日報原件、日報原件對 P4 重算，兩次都是 **新增 0、刪除 0、換鍵 0、同鍵的舊效期或逾期天數變更 0、重複鍵 0**。RS 逐筆附的 `dailyPointer` 也對上。全部在 2026-11-14 到期，資料日 2026-11-20 已過 6 個日曆日。同一匯出批的 8 份日報逐鍵結果一致。`missing_snapshot`、`early_only`、`unregistered_claims` 各 1 筆，屬日報其他問題。

EPS（每股盈餘）有獨立清冊鍵。只要 `valuation.eps.periodEnd` 有值，`expirySubjects` 就多列一筆 `valuation.eps`，用父估值的 `validUntil`。期末日另供 `eps_window_stale` 比較。2883 是 PB（股價淨值比），3491 的估值方法是 `none`，兩個方向沒有 EPS 鍵。20 筆催化的效期到 2026-12-31，當天仍有效。這版也沒有獨立過期的 `sources[n]` 鍵。

RS-52 交 **11/20 日報的當期引用複核**。這 118 筆由 2026 年判斷的日期與欄位產生，催化、跨年規則、日曆都沒有納入。RS-33 的 2027 續期另交新規則與完整判斷包。兩案可以引用同一份核過的原件，但每案要重核窗口、效期與採用範圍。日報是留存版本，P4 採用後從後續日報驗證過期項目是否已處理，並另核地圖引用。

- RS 原件在 commit `87d670f02550710cfc62f50a9af166ca61e156fd` 的 `research/docs/imap/expired-evidence/rs52/`。`P4-REQUEST.md` 的 SHA-256 為 `043013d4f508bebd25685d42c8adde507128a05b75cc04719362f393ffae1c04`。`candidate-population.json` 的 SHA-256 為 `4153fae66d5996356b1dac9eb39097e225383931a588772503dd7a3e0ab210ba`。
- 日報 SHA-256 `b00b5da65c999c6bdf4bfe2b4ca4e78345ff7b25207c0d33b44104c426014f4b`，本機自 `jcv-imap-ledger-inbox/batch-20261121T001515+0800-b8cb4562/events/daily/` 讀原件。匯出 `manifest.json` 的 SHA-256 是 `4d9408d2152d91667ec9292ddbbc40f9ee9a4292c94bee9f5c5c0f75e7e7df41`，所列 12 件逐一核過 SHA-256 與長度。另核 OPS-28 讀回收據的報告 SHA 與問題代碼序列。該收據的 SHA-256 為 `d506db18d5c7e95fd44f1f6c67003282f4094fc035dac3e427400d2b065d3eba`。
- 部署包 commit `a08f985ecc0e6804f4fd360342c4299da32de6f1`，tar SHA-256 `1185d3fdcc27581c97f7ac44b45ba51314a2a899f102d158137ef5d1fec61afa` 與讀回收據相符。實比該包與本工作樹的 [daily.mjs:190-205](../../../lecture/新手投資講座/industry-map/ledger/daily.mjs#L190-L205)（`e8d01aa5febb7460b79047e9912aa408527ec7db023b6dceae0ff76094334ee2`）和 [rules.mjs:40-47](../../../lecture/新手投資講座/industry-map/ledger/rules.mjs#L40-L47)（`af0ab42a1295c7b17640c27efdddd57533d06bc12f2efa80d50088bdff20b20f`），內容相同。重算直接呼叫 `expirySubjects`，照日報使用 `asOfDate > validUntil`。
- 公開投影保留問題代碼和方向／股票，會略去原 issue 的欄位路徑。逐鍵對帳依私有日報原件。[projection.mjs:32-42](../../../lecture/新手投資講座/industry-map/ledger/projection.mjs#L32-L42)、[projection-security.mjs:6-11](../../../lecture/新手投資講座/industry-map/ledger/projection-security.mjs#L6-L11)、[projection-v1.schema.json:131-156](../../../lecture/新手投資講座/industry-map/schema/projection-v1.schema.json#L131-L156)、[ledger.test.mjs:112-117](../../../lecture/新手投資講座/industry-map/ledger/ledger.test.mjs#L112-L117)。

## 2. 日報實用版本與逐列原件

11/20 的日報狀態為 `interrupted`，有 `missing_snapshot`，`inputHashes` 只有 `runReceipt`。日報的 `unregistered_claims.adoptionSha256` 點名 `fc62265bdf987bf56871189b60fae7d64c6130351c2b2c7db871366b06500dbf`。到上一批 `batch-20261120T001509+0800-2d5005f8/events/adoption/` 讀到同 SHA 的採用事件，其 `adoptedAt` 為 `2026-11-19T07:10:01.509Z`。本輪核過上批 manifest SHA-256 `55c8b2e32e609257f43beee837691f2f25a0efeebdfba3c68a0183c5e15e48e6` 與該事件的清單項目。11/20 批內 4 份採用意圖的兩份輸入也都同 SHA。採用事件的兩份原 bytes 與下表相同，用它重算完整過期序列也對上。這是中斷日報沿採用版本列出到期項目的讀回，當日 full snapshot 仍缺。見 [daily.mjs:119-132](../../../lecture/新手投資講座/industry-map/ledger/daily.mjs#L119-L132)、[daily.mjs:184-205](../../../lecture/新手投資講座/industry-map/ledger/daily.mjs#L184-L205) 與 [registration.mjs:64-76](../../../lecture/新手投資講座/industry-map/ledger/registration.mjs#L64-L76)。

| 原件 | SHA-256 | 適用界線 |
| --- | --- | --- |
| `I/research/judgment/2026-10-09-c.json:2-10` | `52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c` | 本包簽核適用 2026-10-08 至 2026-12-31，逐欄效期見下。 |
| `I/research/rubric/2026-10-09-negval.json:76-87` | `a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633` | 規則適用 2026-10-08 至 2026-12-31，催化看 2026Q4。 |
| `I/research/approvals/2026-10-09-c.json:3-14,37` | `b89442c2977be7c97a4cf750352337fad73b12ca637b1e9d05c7fabd2fa35837` | 2026-10-09 簽核，綁定上面兩份；本輪與採用事件內簽核原 bytes 核對。 |

三份檔都在 P4 commit `21e3411894ea8f9cbc36480c47222a9f1027a2b4`。下表各欄數字是 [固定版 2026-10-09-c.json](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json) 裡的 `internalRef` 原文行號。「無」指該欄沒有 `internalRef`，有外部 URL 的還要一併查同一欄的 `sources`。EPS 子項沿父估值的來源清單查原模型。數字的 `sourceFile`、`jsonPath`、`sourceSha256` 可再用 [p2-value-provenance.json:4](../../../migration/industry-map/p2-value-provenance.json#L4) 按股票及欄位找，commit `03f664076647a84d59f585be4ceca4f2990e8baf`，SHA-256 `791941a76c1e95e2f6dc1f5de5dfb9c700a325fbbc1fc8852e7a3bf4a23d2766`。倍數欄抄原 `multiple.sourceTier` 的口徑。

| 方向／代號 | 漲 | 缺 | 財 | 轉 | 估值的來源 | EPS／BVPS 窗口與倍數來源 |
| --- | --- | --- | --- | --- | --- | --- |
| 1／3231 | 30、34 | 47、51 | 63、67、71、75 | 88、92 | 110、114 | `pe`／`four-quarter`／2026-06-30，15.0 倍（美銀同窗15倍，2026-09-10媒體轉述） [119](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L119) |
| 2／2345 | 175、179、183 | 196、200、204 | 216、220、224、236、240、244 | 257、261、265 | 287、291 | `pe`／`four-quarter`／2026-06-30，25 倍（內部凍結研究情境倍數） [296](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L296) |
| 3／3017 | 352、356、360 | 373、377、381 | 393、397、401、405、409 | 422、426、430 | 444、448 | `pe`／`four-quarter`／2026-06-30，30 倍（內部凍結研究情境倍數） [453](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L453) |
| 4／2344 | 517、521 | 538、542 | 558、562、566、570 | 583、587 | 605、609、613 | `pe`／`four-quarter`／2026-06-30，8 倍（內部凍結研究情境倍數） [618](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L618) |
| 5／6213 | 675、679、683 | 704、708 | 724、732、736 | 749、753 | 771、775、779 | `pe`／`four-quarter`／2026-06-30，25 倍（內部凍結研究情境倍數） [784](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L784) |
| 6／6442 | 844、848、852 | 865、869 | 885、889、893、897、901、905 | 918、922、926 | 948、952 | `pe`／`four-quarter`／2026-06-30，35 倍（內部凍結研究情境倍數） [957](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L957) |
| 7／3661 | 1013、1017、1021 | 1034、1038、1042 | 1054、1058、1062、1066、1070 | 1083、1087、1091 | 1105、1109 | `pe`／`four-quarter`／2026-06-30，20 倍（內部凍結研究情境倍數） [1114](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L1114) |
| 8／6781 | 1162、1166、1170 | 1183、1187、1191 | 1203、1207、1211、1215、1219、1223 | 1236 | 1254、1258 | `pe`／`four-quarter`／2026-06-30，24 倍（內部凍結研究情境倍數） [1263](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L1263) |
| 9／1560 | 1311、1315、1319 | 1332、1336、1340 | 1352、1356、1360、1364、1372、1376 | 1389、1393、1397 | 1415、1419 | `pe`／`four-quarter`／2026-06-30，30 倍（內部凍結研究情境倍數） [1424](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L1424) |
| 10／2330 | 1484、1488 | 1501、1505 | 1517、1521、1525、1529 | 1542、1546 | 1564、1568 | `pe`／`normalized`／2026-06-30，25 倍（內部凍結研究情境倍數） [1573](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L1573) |
| 11／3037 | 1621、1625 | 1642、1646 | 1662、1666、1670 | 1683、1687 | 1705、1709 | `pe`／`core-same-window`／2026-06-30，25 倍（內部凍結研究情境倍數） [1714](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L1714) |
| 12／1519 | 1762、1766 | 1779、1783 | 1799、1803、1807、1811 | 1824、1828 | 1846、1850 | `pe`／`four-quarter`／2026-06-30，30 倍（內部凍結研究情境倍數） [1859](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L1859) |
| 13／2404 | 1907、1911 | 1924、1928 | 1940、1944、1948、1952、1956、1960、1964、1968、1972 | 1985、1989 | 2003、2007、2011、2015、2019、2023、2027 | `pe`／`2026H2-2027H1-scenario`／2026-06-30，18.49 倍（2026-09-16(Wed)官方PE；同業集合與中位數為研究選擇） [2032](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2032) |
| 14／2327 | 2080 | 2097、2101 | 2113、2117、2121、2125、2129、2133、2137、2141、2145 | 2158、2162 | 2176 | `pe`／`2026H2-2027H1-scenario`／2026-06-30，26 倍（9/15凱美TTM 28.25倍取約8%研究折讓為26倍；國巨自身TTM 36.16倍只作交叉參考） [2181](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2181) |
| 15／6446 | 2229 | 2242 | 2254、2258、2262 | 2275 | 2293、2297、2301 | `pe`／`2026H2-2027H1-scenario`／2026-06-30，40.0 倍（具名2027FY倍數，跨窗口研究採用） [2306](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2306) |
| 16／2883 | 2366、2370 | 2383、2387 | 2399、2403、2407、2411 | 2424、2428 | 2442、2446、2450 | `pb`／2026-06-30，`peer-same-day` 以 2882 同日收盤除以其 2026-06-30 BVPS [2455](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2455) |
| 17／3029 | 2512、2516 | 2529、2533 | 2545、2549、2553 | 2566、2570 | 2584 | `pe`／`2026H2-2027H1-scenario`／2026-06-30，16.9 倍（9/15零壹自身TTM 16.90倍套同窗EPS；獲利窗口不同，屬研究假設） [2589](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2589) |
| 18／6782 | 2637、2641 | 2654、2658 | 2670、2674、2682、2686、2690 | 2703、2707 | 2725 | `conditional`／`2026H2-2027H1-scenario`／2026-06-30，12.5 倍（永豐2027年度12.5倍移用至四季研究窗口） [2730](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2730) |
| 19／1303 | 2788 | 無 | 無 | 2837 | 2855、2859 | `conditional`／`2026H2-2027H1-scenario`／2026-06-30，15 倍（早期永豐2027年度15X報導；跨窗口研究採用，不代表350元方法） [2864](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2864) |
| 20／3491 | 2922、2926、2930 | 2943、2947、2951 | 2964、2968、2972 | 2985、2989、2993 | 3011、3015、3019、3023 | `none`，無 EPS／倍數 [3028](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L3028) |

**舊路徑怎麼開。** 到期欄位合計有 271 次 `internalRef`，去重後 97 條。50 條原值從 `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/` 開頭，換成 P4 的 `I/archive/legacy-929/` 即可找到。46 條是 `docs/self-media/lecture/` 前綴，拿掉 `docs/self-media/` 後，用 P4 課程目錄的同名檔，包括財因子引用的 R76 單季財報。餘下 1 條是 `14／2327／factors.漲` 的 [第 2080 行](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L2080)。P4／RS 目前受 Git 追蹤的檔案未找到相應原路徑。本機舊 self-media 封存的 `stock-reports/2026-09-15-wave-candidates/corpus/evidence-closure/industry-b.md:120-133` 有副本，SHA-256 `5518013c6aa35f799581c032c26e5597c89c5a38a35c050ff4603aeb7ad7381d`，該 checkout head 是 `84e7cbdfbbe5c045e184841a3e41385f6236322b`，此檔無 Git 物件可由該 head 取回。若沿用此來源，RS 要補可交接的原件與 SHA；P4 再核對。

**較新原件與待補者。**

| 位置 | 可以用來查什麼 | 缺件／負責人 |
| --- | --- | --- |
| P4 [10/20 財報批次:47-71](earnings/2026-10-20-batch1.md#L47-L71)，commit `f51689803b3b03a80fbfc51ad957e2eb940df95a`，[package-manifest.json](earnings/2026-10-20-batch1/package-manifest.json) SHA-256 `fd413e55406957fe23073fdf7be1aefcf9874cc82db9f2b1c649e68ed4016942` | `raw/1303-mops.html` 為南亞 Q3 自結，`raw/2330-mops.html` 與 `raw/2330-mops-deck.pdf` 為台積電 Q3 公告及法說。另有 2883 自結、6446 藥證、6782 公司澄清，五家 evidence 索引綁原件 SHA。 | RS 補南亞情境及台積電 normalized 的同窗橋接、華邦電稀釋與欣興核心同窗等，逐筆補估值倍數原件與理由。2883／2882 要雙方同季 BVPS。P4 留存的本批仍是待審候選。 |
| P4 `I/test/fixtures/gdata03-prod/manifest.json`，commit `84eaa67d6fe5e68819807833fcb609c5b6d31af8`，SHA-256 `e7f1aae3638e05163e245e7afdba863e798c774ce3a5911988958ad162ecfc7b`。[季報來源盤點:30-41](2026-11-19-season-readiness.md#L30-L41) | 10/30 Q2、11/14 Q3 交易所機器讀取的原始快照，供核期別和缺列。11/14 樣本缺 2327、6781、2883。 | RS 用每家公司指定單季的正式文件核輸入，尤其缺列公司。快照只證明該次回件的內容。 |
| RS `research/docs/imap/2027-renewal/rs32/README.md:22-39,45-59,96-99`，commit `b8228857fb7b0141aade4526c46a60694b1dfc5b`。`bytes/2026-11-16-financial-pass1/manifest.json` SHA-256 `9ae229ed7c61ed552f2ef2bef5472bc745dc1af10d77379107a9ae4c6d490cb1` | RS 抽讀 40 份 Q2／Q3 財報回件，來源索引保留每家對應報表、原件指紋、context、觀測日。3231 Q2 的獨立讀取記錄另在 `evidence/2026-11-16-3231-q2.json`。 | 2883／2882 Q3 查詢缺回件。RS 依原計畫於 11/30 後重查 2883、2882、6781、2327，補逐欄效期、重編／股數可比性和 2027Q1 催化原件。估值完整模型、倍數及非財因子仍須逐欄查證。 |

現有 P4 `research/judgment/`、`research/rubric/` 經清點分別為 legacy／a／b／c 和 legacy／negval。2027 版本在 RS 候選及 P4 採用規格，RS-32 的原件可供複核，仍有上表缺件。

## 3. 季度與效期

| 用途 | 比較原件與口徑 | `validUntil` 的依據 |
| --- | --- | --- |
| 11/20 已引用的財因子 | 舊 negval `I/research/rubric/2026-10-09-negval.json:76-83` 用 2026Q1→Q2。同公司合併單季營業利益，金控則要同口徑的淨收益、本期淨利都提高。逐股原件見上表「財」，例如 [3231 第 70、74 行](../../../lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json#L69-L79) 的 Q1、Q2 MOPS 季報。 | 舊遷移政策把四因子與估值設為 2026-11-14（採當時的 Q3 季報覆核截點），催化為 Q4 到 12/31。日報讀實存日期，含到期當日，次日開始過期。[p2-migration-policy.md:24-33](p2-migration-policy.md#L24-L33)（commit `03f664076647a84d59f585be4ceca4f2990e8baf`，SHA-256 `8cb8f43516713f00e3389093c15e1369d5981145f7456d003ab7fad11b90f990`）。[IMAP-R019、R020](../../../lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl#L19-L20) 逐家提案及審查，舊證據不自動展延。 |
| 2027Q1 續期候選 | RS-32 同版 `rubric.json:76-87` 用 2026Q2→Q3，仍是一般公司營益、金控雙條件。原件定位在 `financial-inputs.json` 的公司、指標、季度及 `sources`（例如 3231 由第 15 行起），SHA-256 分別為 `d0818e591691a1a2757cdd201ff1135fac2e53e5845e1e33a779a17280d1127c`、`9c8927ccc79119aeb066b1640241bcbaa1d78064d3afb75e4a6d1db233b5a224`。 | 實際 `validUntil` 取必要來源中最早到期日和預定最早重驗點的較早者，RS 補依據與真實觀測日。候選 rubric 適用 2027-01-04 至 2027-03-31，逐欄來源在 RS-32 初交仍為 `validUntil=null`，F6 要求補真實日期。見 RS-32 `README.md:33,49-59`、[固定 P4 採用規格:41-48](2026-11-22-2027-adoption-chain.md#L41-L48)、F6 `check_p4_handoff.py:504-515,554-561`。 |

當期的 `update` 請在備註寫新效期的依據。主規格要求效期不得晚於必要來源中最早的到期日。當期統一用最早重驗點算效期，無既有規則。RS 可逐筆提議 11/24 重驗，通用規則須另走 §4.5 提案→簽核。有 Q3 原件可先提交證據。若要讓 Q2→Q3 改變當期的財因子評分，也須提規則變更。證據效期、季報期末、個別公司的法定申報期限、rubric 適用到期各有出處。[主規格:189](../2026-10-08-industry-map-autoupdate.md#L189)、[主規格:225-230](../2026-10-08-industry-map-autoupdate.md#L225-L230)。

## 4. 交件格式與 F6

交 UTF-8 JSON。根節點用 `schema: "imap.expired-evidence-disposition/v1"`、`dataClass: "RS_REVIEW"`、`populationSha256`（所用清冊原 bytes 的 SHA-256）與 `rows`。[JSON Schema](../../../scripts/imap/schema/expired-evidence-disposition-v1.schema.json#L1-L27) 定義六種欄位，清冊中每鍵恰一列。收件格式跟唯讀腳本放在 `scripts/imap/`，地圖發布只會把地圖程式目錄內的 schema 列入發布清單。[publish.mjs:144-155](../../../lecture/新手投資講座/industry-map/pipeline/publish.mjs#L144-L155)。

| 欄位 | 填法 |
| --- | --- |
| `directionId`、`code`、`field` | 原清冊三段鍵。`code` 用字串，例如 `"3231"`。 |
| `disposition` | `update` 可更新，有新值與原件。 `withdraw` 撤出引用，備註寫理由。 `await_source` 等原件，備註寫缺什麼、誰補與建議重驗點。 |
| `newValue`、`validUntil` | 只出現在 `update`。四因子填級別、理由與觀測日，級別 0 或 0.5 帶 `gapStatus`。估值的數字用十進位字串。更新效期須涵蓋清冊資料日、晚於原效期，且不得比任何必要來源晚。 |
| `sources`、`notes` | 每列皆有來源陣列與非空備註。每份來源有 HTTPS `url` 或 `internalRef`、原件 `sha256`、帶時區的 `retrievedAt`、`location`（頁／表／欄位或模型定位）。`update` 至少一份來源，每份另有 `validUntil`，可附 `observedAt`。撤回或待件若無可附原件，來源陣列可空。 |

`valuation` 是父列，填方法、可比性、品質，以及對應的倍數／情境或 BVPS／PB。`valuation.eps` 子列填 EPS 值、窗口、期末日。用同 `directionId + code` 配對。父列在 PE 或 conditional 更新時，子列要一起 `update`，兩列同一有效期，因為日報對 EPS 讀父列效期。父列 `withdraw` 時，既有 EPS 子列也只能填 `withdraw`。子列若填 `update` 或 `await_source`，收件一律回 `RETURN`，並在子列的 `disposition` 欄報錯。若父列 `await_source`，子列可先交 `update`，整組仍待處理。父列更新到 PB／none 時，既有 EPS 鍵填 `withdraw`。歷史無 EPS 鍵的方向若要改用 PE，另提估值方法變更，保留本批原清冊。

[三列 TEST/SYNTHETIC 範例](2026-11-21-rs52-expired-evidence-test-synthetic.json) 示範父列等來源、子列可更新、因子撤出。範例對應的迷你清冊如下，最後帶一個換行字元。

```json
{"source":{"asOfDate":"2026-11-20"},"candidateCount":3,"rows":[{"directionId":1,"code":"0001","field":"valuation","oldValidUntil":"2026-11-14"},{"directionId":1,"code":"0001","field":"valuation.eps","oldValidUntil":"2026-11-14"},{"directionId":1,"code":"0001","field":"factors.缺","oldValidUntil":"2026-11-14"}]}
```

F6 固定檢查 2027 交件格式。RS-42 的 P4 pin 為 `40628ac954ebaa8eb59998205f5b9aa6d8d666a8`。RS 端 commit `248811ca7dab5dcbee6ab2e91c65aa2c805481a5`，`research/scripts/research/p4_handoff_pin.json:4-26` SHA-256 `899f028f5eea36de77f3a4bcd9cd47ce08fb134b408f772005c2da38976ffd50`。操作卡 `research/docs/imap/p4-handoff-gate.md:27-38,78-95` 說明固定檔案與負件。

- 本批處置表與讀回收據用 JC-97 腳本驗。如果原件也供 2027 候選，另備 `manifest.json`（`files` 列路徑、bytes、SHA，`sources` 列 pin 的規格／schema commit 及 SHA）、`rubric.json`、`judgment.json`（也可用 `judgment-skeleton.json`）、`field-evidence.json`，有財因子原輸入時附 `financial-inputs.json` 供核。本表可以隨附供人工對照，F6 直接檢查的是固定檔名及對應內容。RS `check_p4_handoff.py:271-367`。
- 以 `directionId` 對 `directions[index].id`，`code` 對 `representative.code`，JSON pointer（欄位地址）從實際陣列索引算起。四因子對 `/directions/{index}/factors/{字}`，父估值對 `/directions/{index}/valuation`，EPS 對它底下的 `eps`。F6 的 `field-evidence.json` 每方向用四因子、父估值、催化共六筆，EPS 來源併入父估值的 `sources`。交件要對 `code`、`pointer`、`status`、`observedAt`、`validUntil`、同一 URL 或 `internalRef` 及來源指紋。RS `check_p4_handoff.py:493-571,606-630`。
- `withdraw`、`await_source` 由 RS 按真實已查內容轉 F6 的合法表示，例如未知因子用 `level: 0` 加 `gapStatus: "pending"`、待件理由與重驗日期。估值未知用 `method: "none"`、`comparable: false`、`quality: null` 加理由。催化要逐家查證。F6 `p4-handoff-gate.md:40-51`。

## 5. 唯讀讀回收據

在 P4 repo 根目錄執行，使用 repo 既有 Node 與 Ajv（JSON Schema 驗證套件）。清冊採 RS 原檔或 P4 重算的同形 JSON，至少有 `source.asOfDate` 和 `rows[]`，逐列含三段鍵、`oldValidUntil`。有 `candidateCount` 就一併核數。

```sh
node scripts/imap/expired-evidence-intake.mjs disposition.json candidate-population.json > receipt.json
sha256sum receipt.json
```

收據的 `schema` 是 `imap.expired-evidence-intake-receipt/v1`，含本次實讀的結果 SHA-256（`resultSha256`）、清冊 SHA-256（`populationSha256`）、處置表版本與 schema SHA-256、資料標記、三種處置數、缺鍵 `missingKeys`、多鍵 `unmatchedKeys`、兩側重複鍵 `duplicateKeys`、驗證錯誤與 `conclusion`。已辨識處置逐列計數，退件時仍可按錯誤清單更正。驗證錯誤只列輸入、欄位地址和規則，收據不帶來源內容。exit 0 為 `PASS`，1 為 `RETURN`，64 是指令用法錯誤。同一版本的工具讀同一組輸入會輸出逐 byte 相同的收據。腳本只寫標準輸出，例中的檔由 shell 重新導向建立。[程式](../../../scripts/imap/expired-evidence-intake.mjs)、[測試](../../../scripts/imap/expired-evidence-intake.test.mjs)。

本輪用真 118 鍵清冊及 `TEST/SYNTHETIC` 處置表實跑兩次，`cmp` 相同。兩次都是 `PASS`，更新 2、撤出 1、等原件 115。缺鍵、多鍵、重複鍵、驗證錯誤都是 0。結果檔 SHA-256 `f7cd34a6b94f887a8da5794a118003b39b5b9540b7036f85b183663780534968`，schema SHA-256 `2202e7cf0f70aa2584374b5b60be9aa89e9814c6cbd2ef7b985fbf4baeccd4aa`，兩次收據 SHA-256 都是 `3b9a3115ad5a0be23c541196e1dd662a19c5e3d438cc4210fc9266fed9506943`。本次單檔測試含全部要求的正負件。

`PASS` 表示檔案格式、內部約束與清冊對上。RS 實件的讀回結果見本票 proof。原件內容與採用仍須另外查證及逐欄簽核，核准後再做地圖與後續日報讀回。

## 6. 11 月 24 日能否當重驗點

**11/24（週二）可逐筆提議作為重驗點，由 RS 說明依據、P4 確認當週能否排審、Claude 逐欄審。** 11/24 為本批固定重驗日，repo 內無定義。IMAP-R019 寫的是 Q3 財報季逐家更新、每週二審核。主規格 §8.1 的週二 17:00 是提案簽核截點，21:00 是預覽版讀回。Q3 計畫的常規批次到 11/10，11/13 截止處理後另列 **11/17 重審**，適用於最後一批週二之後到 11/13 才公告或未及簽核的新證據，舊證據效期照原值。這一批的適用範圍是當時的 Q3 截止處理。必要來源先到期，或新更正、核閱版提前出現時，按該筆原件提早回查。要將共同重驗日或效期算法定為通用規則，須提案→簽核，由本人裁示。[IMAP-R019](../../../lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl#L19)、[主規格:433-440](../2026-10-08-industry-map-autoupdate.md#L433-L440)、[Q3 計畫:131-152](earnings-2026q3-plan.md#L131-L152)。

程式逐欄讀已寫入的 `validUntil`。若當期某筆提議 11/24 重驗、必要來源在 11/23 到期，依來源上限，候選效期最晚是 11/23。若某筆經逐欄審定效期為 11/24，當天仍有效，11/25 的資料日才算過期。取來源及最早重驗點是 2027 採用規格的要求。新季報期末比舊 EPS 新時，地圖可先標估值窗口過時。repo 的地圖及帳本 timer 列的是行情／帳本執行時刻，逐週研究審核在 Q3 計畫採人工交件。[主規格:189](../2026-10-08-industry-map-autoupdate.md#L189)、[judgment-validation.mjs:15-33](../../../lecture/新手投資講座/industry-map/lib/judgment-validation.mjs#L15-L33)、[assemble.mjs:24-36](../../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs#L24-L36)、[assemble.mjs:76-85](../../../lecture/新手投資講座/industry-map/pipeline/assemble.mjs#L76-L85)、[地圖 timer:4-11](../../../scripts/imap/units/jcv-imap.timer#L4-L11)、[帳本 timer:4](../../../lecture/新手投資講座/industry-map/ledger/units/jcv-imap-ledger.timer#L4)、[Q3 計畫:144](earnings-2026q3-plan.md#L144)、[續期規格:48](2026-11-22-2027-adoption-chain.md#L48)。

主規格的版本定位為 commit `af2ec0a8c6ab157b0af75ff85084034b19e4629a`，SHA-256 `3c2b191959263d115fea9b3abf4d76198a8499177a9045f811420eaaf35eddbd`。Q3 計畫為 commit `6518a8cb2f88b8accf5795a0db6158e5874c6ed1`，SHA-256 `f7903555ae422fd0656d7f45aaba42bb880952b5d2efec190ccb8c50a0b365f5`。

## 7. 公司自結的證據等級與效期

**公司自結或未經會計師查核的資料，無既有規則自動定級、扣分或指定有效天數。** negval 的 `level` 看具名事件是否已發生或仍屬展望，財因子另按指定季度及同口徑比較。`anchored`／`research` 是估值倍數的分類，`sourceTier` 是倍數出處的文字。judgment 的來源欄位可記定位、日期、效期，沒有會計師查核狀態欄。效期照第 6 題的來源上限，RS 逐欄寫出可支持的主張及何時重查，缺必要原件就填 `await_source`。參見 [negval:9-12、34-39](../../../lecture/新手投資講座/industry-map/research/rubric/2026-10-09-negval.json#L9-L39)、[negval:76-83](../../../lecture/新手投資講座/industry-map/research/rubric/2026-10-09-negval.json#L76-L83)、[judgment-v2.schema.json:35-64](../../../lecture/新手投資講座/industry-map/schema/judgment-v2.schema.json#L35-L64)、[judgment-v2.schema.json:78-98](../../../lecture/新手投資講座/industry-map/schema/judgment-v2.schema.json#L78-L98)。rubric SHA 見第 2 題，judgment schema 在 F6 pin 版的 SHA-256 為 `9d63863b7086e8cc51da581e16b0ee5c4d6e9cc82cd6a7763e620c2a8ffebaea`。

南亞現有對照是 10/12 公司公告的 Q3 合併自結。10/20 批次把本業和權益法投資收益分列，完整核閱季報、稅與股數及 EPS 情境橋接仍待補，列出自結更正或核閱差異時重新提案。該批次收錄的簡報封面是 2026 年上半年營運概況。對 RS 問的「3Q26 營運簡報」，這次在 P4／RS 的當期引用與續期資料未找到可定位的同名原件。請 RS 附實際檔、SHA、頁次及自行結算的標示，再按它能證明的欄位送審。[南亞證據索引:9-35](earnings/2026-10-20-batch1/evidence-1303.json#L9-L35)、[南亞證據索引:150-169](earnings/2026-10-20-batch1/evidence-1303.json#L150-L169)（commit `f51689803b3b03a80fbfc51ad957e2eb940df95a`，SHA-256 `7f9b718471e3430e77d202d3712b37a99c3c0d3d050c65647d19a92796e84cba)）。[10/20 批次:63-71](earnings/2026-10-20-batch1.md#L63-L71)。

這類資料可送交逐欄研究審查。若要固定自結資料的等級、效期天數或替代核閱季報的條件，屬判斷或規則變更，依 §4.5 走提案→簽核。Claude 審逐欄內容，通用評分與採用規則由本人裁示。[主規格:225-230](../2026-10-08-industry-map-autoupdate.md#L225-L230)。

## 可直接轉給 RS-52

```text
11/20 日報原件、P4 重算、RS 候選逐鍵一致，共 118 筆，沒有增、減或換鍵。
EPS 獨立列 18 筆，有效期沿用父估值。請按原清冊複核當期引用。
日報版本是 2026-10-09-c／2026-10-09-negval。逐欄的舊來源行號與估值口徑在本頁。
當期財因子用 2026Q1→Q2，效期不得晚於必要來源最早到期日。當期統一按最早重驗點算效期，無既有規則。
2027 續期候選用 Q2→Q3，依該版規格取來源及最早重驗點。
請按 imap.expired-evidence-disposition/v1 交 118 列，各列填可更新、撤出引用或等原件。
可更新附新值、新效期、來源定位與原件 SHA。缺件請在備註寫明缺什麼及重驗點。
PE 或 conditional 父估值和 EPS 同鍵配對，更新時兩列效期相同。父列撤出，既有 EPS 也須撤出。
11/24 可逐筆提議，通用規則須提案→簽核。Q3 計畫的 11/17 重審只適用於 11/13 截止案中晚到或未及簽核的新證據。
公司自結無自動等級或效期天數。請附自結標示、原檔與頁次，依可支持的欄位送審，缺核閱原件照實標。
若資料也要用於續期，請另外按 RS-42 固定版 F6 準備 rubric、判斷包、來源定位及清單。
P4 讀回會回傳檔案 SHA、處置筆數、缺鍵等錯誤和 PASS／RETURN。採用另走已有的逐欄簽核。
```
