# IMAP 選股策略優化第 2 輪：Codex 查證與回應

- 日期：2026-10-13(Tue)。只讀查證與討論；本文不是實作、規則變更或部署授權。
- Claude R2 原件：`2026-10-13-strategy-r2-claude.md`；本輪 SHA256 符合指定值 `c3e5b40be1a4f1a7fcc1a0b0003948fc7c75c120f03d2c3135196aa4978c9e80`。
- shared-context：PASS，revision 16，state SHA256 `e392d0b80d3d025fafc4c778785b608089a2ac1260a915e0c42162e02964a915`。physical cwd 為 P4 主工作樹，git remote 為 `qw2811569/jcv-courses`；hostname 與唯讀 VM metadata 均確認為 jcv-code-dev。
- 收尾再 check 為 PASS，revision 17，state SHA256 `6c284908ae083ba19855f7a1e6f5ef4d51802f7fd9293a8c94fd350b6baf6b2d`；已重讀新 AI_CONTEXT。共用頁於本輪期間更新測試機狀態／環境交接，開發機與 repo 路由不變；本文環境查讀僅限開發機，本輪未修改共用環境或操作該測試機。
- 官方資料端點探測 **10 次**，包含失敗與一次重驗；不自動重試、不跟隨 redirect。FinMind API／user_info 呼叫 **0 次**。另查公開文件與搜尋索引，未取大量資料、未建資料集、未跑瀏覽器、未讀 secrets、未操作測試／正式 VM。唯一新增檔案是本文。

## 1. 結論：回測可以現在做，但要正確命名

**同意現在啟動機械／代理回測、風險指標與研究候選掃描，不再以「等前瞻樣本」阻擋全部工作。** 真正還不能交付的是：完整現行 100 分的歷史有效性、全部已下市公司皆齊備的多年 point-in-time 財報庫，以及沒有原始時間證據卻聲稱「實際公布日」的回測。

與 Claude 有四項重要修正：

1. **既有 IMAP raw 不只 20 檔。** 第 1 輪 Codex 查核 20 檔代表股，是驗收子集；不代表 raw 只有它們。本輪抽讀全檔確認全市場資料。約三個月的封存已能先做歷史風險與行情掃描試作，無需等多年資料全部到齊。這是擴大盤點範圍，沒有否定第 1 輪對代表股日期／缺價的核對。
2. **「機械層約 30 分」不等於現行 30 分可完全機械重建。** 財因子有可程式化的獲利改善規則，但程式目前讀的是判斷包 `level`；估值更含研究採用的 EPS、正常化／未來窗口、倍數、可比性與研究扣分。替換成 TTM、歷史倍數或固定同業法，可以回測，名稱應是「機械代理版本」，不能說已驗證原本研究估值權重。
3. **截止日、出表日、資料庫建立日都不能直接冒充公布日。** 法定期限加延遲可做明示假設的回測，但還須處理遲報、更正與歷史值是否被覆寫。拿不到 first-vintage 時，先交「保守時點近似」及缺件報告，不能交完整 point-in-time 保證。
4. **歷史 PE 分位區間可以先研究；不能直接改名成保守／基準／樂觀合理價。** 它不是信賴區間，也沒有獲利情境機率。PB 必須乘 BVPS，不能如原文概括地乘同一 EPS；歷史／未來獲利窗口也必須分開。

## 2. 查證一：既有資料與官方歷史可得性

### 2.1 本機既有資料

本輪實讀的縮寫：P1=`/home/chenkuichen/app/test`；W4=`/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；I4=`W4/lecture/新手投資講座/industry-map`；A4=`I4/archive/legacy-929`；D4=`/home/chenkuichen/.local/share/jcv-imap`；P3=`/home/chenkuichen/app/jcv-podcast`。未切 branch、未改這些原件。W4 是補查完整 pipeline／archive 的既有工作樹，交付仍在 P4 主工作樹。

| 位置 | 本輪證據 | 可以重用／限制 |
| --- | --- | --- |
| P1 `data/finmind-cache/day/price` | 26 代碼、7,042 個日期檔；檔名範圍 2023-06-05(Mon)～2026-06-30(Tue)。抽查 3231：745 筆非空、377 個 null；2382／6669 各 729 筆非空、368 個 null，非空截止 2026-06-05(Fri) | 有少數公司多年價格；不是多年全市場庫。null 含非交易日／無回傳，檔案數不等於交易樣本數。抽查非空列有 `volume`，沒有成交金額，不可用收盤×量冒充官方成交值 |
| P1 同目錄 range-cache | financials 19 檔／7 代碼，200 列，期間標記 2022-06-30(Thu)～2026-03-31(Tue)；revenue 139 檔／31 代碼，2,201 列，日期標記 2023-12-01(Fri)～2026-05-01(Fri)；balanceSheet 10 檔／3 代碼 | 可以做小母體流程試驗，不足全市場。列數含重疊 range-cache，尚未去重；財報日期是會計期間，營收日期被 P1 正規化為營收月份，均不是完整歷史公布時間 |
| P1 valuation cache | day-cache 27 代碼／40,311 日期檔，檔名自 2021-06-05(Sat) 起；range-cache 74 檔／27 代碼 | 有局部五年倍數資料候選；日期檔含 null，未驗證每檔有效樣本與口徑，不能說 20 代表股都已有五年 PE／PB |
| A4 `raw/price-*.json.gz`、`adj-*.json.gz` | 各 62 檔，2026-06-22(Mon)～2026-09-16(Wed)；`universe.json` 1,976 公司（TWSE 1,084／TPEx 892）。首末 price 日檔與這份 universe 交集分別為 1,970／1,968 公司，均含 `Trading_money` | **已有全市場短期行情與成交值**。raw 包含其他證券，不能把 40,752／46,488 原始列都算普通股。`adj-2026-09-15` 有 1,966 個 universe 代碼；`adj-2026-09-16` 空。可在 2026-09-15(Tue) 截點試作 20 日漲幅／成交值、60 日波動，逐股檢查窗口是否齊全 |
| D4 raw/cache／calculations | 16 個 FinMind cache 索引，個股全市場價格是六個離散截點，2026-07-14(Tue)～2026-10-08(Thu)；另有兩市場 benchmark 區間與停牌／下市資料。既有 `inputs.json` market 有 1,982 公司與 5／20／60 日 windows | 支援截點重現與現有報酬展示；六個全市場截點不能算 60 日每日波動／20 日平均成交值，windows 不等於完整日序列 |
| `/mnt/data/mac-archives/repo-slim-20261012` | 只讀既有 file-manifest；mac-self-media 清單找到 124 個 price／adj 日封存路徑，皆 2026 年，及零散具名公司財報；supporting-assets 清單未見相應 dataset 路徑 | 沒有找到可直接採用的多年全市場 manifest。未解壓 2.99 GB／其他大 archive；不能推論其他未查 archive、遠端 storage 或正式機一定沒有資料 |

P1 `api/_lib/finmind-day-cache.js` 明定 null marker、TTL／prune；這是服務 cache，不是永久研究倉。應在另案授權後擷取批准的原件、保留 hash，再在獨立研究 root 正規化，不從 P1 正式 API 觸發 cache miss／上游回填。本輪沒有讀 P1 runtime env 或 cloud bucket。

另有可直接誤用的欄位：P1 `api/finmind.js:transformMonthlyRevenue` 把 FinMind `row.date` 放到 `announcedAt`。本輪讀到營收月份 2026 年 4 月的列標 `announcedAt=2026-05-01(Fri)`。這是欄位轉換，**不是公司公告日的驗證**；不沿用該名稱作回測時點。

### 2.2 官方資料端點：10 次實測帳

下列只報日期、資料形狀、列數與 hash，不發布股價／報酬／公司財務金額。日期由 `datetime` 解析或格式化，不手算 epoch。日成交回傳的 `date` 均核對完整年份與目標交易日；第 7／10 筆財報回傳缺年份證據，特別不算通過歷史年份 gate。

| 次 | 目標／端點 | 實測結果與可得性判斷 |
| --- | --- | --- |
| 1 | [TWSE MI_INDEX，2018-01-02(Tue)](https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=20180102&type=ALLBUT0999&response=json) | HTTP 200、stat OK、date=20180102；收盤行情表 1,037 列，含成交金額；約 173 KB。歷史當日行情可取；表中不全是普通股 |
| 2 | [同端點，2022-01-03(Mon)](https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date=20220103&type=ALLBUT0999&response=json) | HTTP 200、stat OK、date=20220103；收盤行情表 1,150 列，約 200 KB |
| 3 | [TPEx dailyQuotes，2018-01-02(Tue)](https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=2018/01/02&id=&response=json) | HTTP 200、stat ok、date=20180102；主行情表 5,221 列，另管理股票 1 列，含成交金額(元)；約 746 KB。含非普通股，須歷史證券別篩選 |
| 4 | [同端點，2022-01-03(Mon)](https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=2022/01/03&id=&response=json) | HTTP 200、stat ok、date=20220103；主表 8,091 列，約 1.23 MB |
| 5 | [MOPS 舊 host，上市 2018 年 1 月營收](https://mops.twse.com.tw/nas/t21/sii/t21sc03_107_1_0.html) | HTTP 404。不能由舊 URL 失效推論歷史資料不存在 |
| 6 | [MOPS mopsov，上櫃 2022 年 1 月營收](https://mopsov.twse.com.tw/nas/t21/otc/t21sc03_111_1_0.html) | HTTP 200；標題確為民國 111 年 1 月，58 個 table，約 363 KB，單位千元。**出表日期卻是 2026-10-13(Tue)**；本頁可取歷史月份數值，沒有每家公司原始公告時間，也不能保證為 first-vintage |
| 7 | [MOPS 彙總損益表 ajax_t163sb04](https://mopsov.twse.com.tw/mops/web/ajax_t163sb04)，POST `TYPEK=sii, year=107, season=01, isnew=false, step=1`（另標準 form 參數） | HTTP 200、約 1.33 MB、7 個 table，含 EPS 與各業別損益欄位；頁註明「截至該季累計」。但回傳未找到年份標記，**2018Q1 尚未通過年份自檢**，不能採用為已驗歷史數值 |
| 8 | [MOPS 電子財報 ajax_t57sb01](https://mopsov.twse.com.tw/mops/web/ajax_t57sb01)，POST `co_id=2330, year=107, season=01` 等 | 連線被對端關閉，沒有可驗回應。實際上傳／申報日期的多年批次取得，本輪未證明 |
| 9 | [TWSE t187ap06_L_ci，加歷史 year=107／season=1](https://openapi.twse.com.tw/v1/opendata/t187ap06_L_ci?year=107&season=1) | HTTP 200、1,049 列；**回傳全部是 2026Q2**，出表日 2026-10-13(Tue)，不是 2018Q1。現行財報 OpenAPI 可用於近期資料，不能靠附加年份參數當歷史 API |
| 10 | 重驗第 7 筆，明查年份、財報口徑、日期欄位 | 仍 HTTP 200、7 個 table；有 EPS／累計註記，但找不到 `107年`／`2018`／year=107 回傳標記，也沒有上傳／申報日。保留「可訪問報表，但目標年度未驗」結論，不再探測 |

可核對的 response bytes SHA256：

```text
01 b1bcedb40db3db57a5873186c68fd231ad0fc099fd1f5468c7ce10e8420bb65c
02 06e1a301b7057121c9e0a576518ae2401bdeb3e1453dce382fc02de6108ca3c5
03 d25e74299b6440ab00b02820c1970ca66a2b082fba51442ef8b4c7c5f1e04a60
04 e1b110c09512a7a796c117e923ca66b282d9b4f04baf8624d6d2451ed10af919
06 8a535bc6af7a09bd8e9278920cb42020bda3f5a73d66d1a0258aa50d38caaa9e
07 27dd3b045ff7a6f5f640f103b48d68f88b6c980ebb33af5600077fb0b43e75e6
09 880d8a8482c1e179a40211e1ff3a8db7ed67f16b35ecb4c93decb1e2d8adba74
10 06bd1ecfbd80ef628586cfa2e395f3322b6f2f10b819d5f97d47a07caf0d58f3
```

回應只在記憶體讀取，未另存 raw；hash 是本輪查證錨點，不是已建立可重播的研究資料集。第 7／10 筆 bytes 不同也不能據此猜資料修訂原因。完整年度連續性、歷史上櫃財報、已下市公司的財報、公布日與首次版本，均未因這 10 次探測獲全數驗收。

### 2.3 公布日、下市與資料修訂：能做到的精確程度

- **每日股價／成交值**：兩市場多年歷史入口實測可用；收盤資訊只能在該日收盤後使用，交易從下一可成交時點計。成交量用股、成交值用新台幣元；MOPS 財報／營收另有千元口徑，不能混加。
- **季報 EPS／毛利／營業利益**：歷史數值有 provider 文件支持；官方歷史彙總表的目標年度與原始申報時間仍須補驗。MOPS 的累計損益須先按一致報表版本轉單季；EPS 涉及加權股數／配股，不能把不同股數基準的單季 EPS 任意相加或相減。[FinMind 基本面文件](https://finmind.github.io/tutor/TaiwanMarket/Fundamental/)
- **月營收**：官方歷史月份可取，但表頭出表日不是公司公告日。FinMind `date` 例示為下一月份首日；`create_time` 自 2026-04-21(Tue) 才開始記錄，代表入庫日，舊資料為空，啟用日初始值也不代表當日公告。[FinMind 月營收欄位說明](https://finmind.github.io/tutor/TaiwanMarket/Fundamental/#taiwanstockmonthrevenue)
- **法定期限 fallback**：只能叫「期限假設」。應按年度／業別／當年假日順延與主管機關規則定 availableAfter，次一交易時點再用；遲報／更正未驗列作未知或另列敏感度。不能把所有月營收固定每月 10 日、所有季報固定同一期限；官方申報說明分一般公司／金控等，另有自 2026 會計年度起保險業及具保險子公司公司的月營收延至 15 日之規定。[TWSE 歷史申報說明](https://www.twse.com.tw/staticFiles/news/news/tsecnews/ff80808174fce5b30175928514f701e1.pdf)、[月營收例外規定](https://twse-regulation.twse.com.tw/TW/GetFile.ashx?FileID=0000398924)
- **下市公司**：從歷史日行情可保留當時有報價的公司，但不能用今天 `universe.json` 篩多年母體；要歷史上市櫃／市場轉換／證券種類／停牌／下市事件。已有 A4 delistings 只查短窗口，不能當多年全集；provider 有下市 dataset 不等於退出報酬與財報也完整。缺下市現金／合併對價時列缺件與終止估值敏感度，不能把最後有價日當順利賣出、也不能整家公司刪掉。
- **首次版本**：目前下載到的歷史表可能含後來更正；即使延遲至法定期限，仍不能消除用到後來修訂值的偏誤。原始申報日期＋original value／revision effective time 兩者都需要。第一版可以交有限近似研究，完整保證目前做不到。

以上是來源能力與研究限制查證，沒有發布投資績效。未來要對外引用的行情／財務數字／回測案例，仍須另完成官方或第二來源與相應日期新聞的雙證；年份檢查與 raw hash 不能取代它。

## 3. 查證二：工作量、空間與 FinMind 呼叫預算

### 3.1 資源與工期估算

本輪 `df -h`：root 約 **24 GiB 可用**；`/mnt/data` 為已掛載 ext4，約 **182 GiB 可用**。沒有寫入、搬資料或驗證該磁碟上的新服務。以下是工程估算，不是已跑出的 benchmark；一位主責有效工作日，來源允許取用與所需授權齊備才開始計。

| 工作 | 估計 | 可驗收的終點 |
| --- | --- | --- |
| 凍結方法、來源矩陣、時點／缺件政策 | 0.5～1 日 | 3～5 組預登記機械／代理版本、資料字典、交易／成本定義；不是在現行 engine 改權重 |
| 既有 A4 風險與行情掃描試作 | 1～2 日 | 2026-09-15(Tue) 歷史截點、20／60 日窗口完整性、缺價處理、私有候選清單；零新增 API。不是今天的風險讀數 |
| 多年全市場價格／公司事件整理 | 2～4 日工程＋受限流影響的抓取日曆時間 | 每日／代碼 coverage、歷史母體、原件 hash、公司行動、停牌／退出政策 |
| 季報／月營收正規化＋期限近似時點 | 3～6 日 | 業別、累計轉單季、修訂／未知時點標記、缺件率；不宣稱完整 first-vintage |
| 小型多年回測與抽查 | 2～4 日 | 機械／代理版分組報酬、兩市場基準、成本、缺件與統計不確定性 |
| 週更候選與少量同業研究清單 | 1～2 日，資料就緒後 | 候選原因、條件、去重與 owner；不進席位／packet |
| 接到 P4 頁面展示 | 1～2 日工程另加原有驗收 | render／公開投影／release manifest 與頁面驗收；本輪禁止瀏覽器，所以未做此驗收 |
| 逐公司精確申報日／首次修訂版本補齊 | 另估 1～3 週以上；可能仍有不可補缺件 | 先做小樣本證明，再估全量；不承諾全體已下市財報必齊 |

第一個可用私有試作約 **2～3 日**；多年近似回測約 **2～3 週工程量**，資料抓取受官方限流／缺件影響，不能拿這個估算當完成日期。一次只驗收有限版本，不先建無限擴張的資料平台。

估算假設：9 年、每年約 250 交易日、歷史普通股聯集約 2,200 公司，約 **495 萬 stock-day**；這些是容量假設，2026 不完整年度、實際交易日與退出公司數須由 calendar／資料清單重算。原始檔、正規化欄式資料、工作暫存合計先抓 **5～15 GiB**，另保留餘裕，建議研究區預算 **20 GiB**。A4 price＋adj 壓縮檔實測合計約 39.1 MiB，按 2,250 日粗外推約 1.38 GiB，但不含多年證券數變化、財報／公司事件／中間產物，不能當最終容量。

放在 `/mnt/data` 獨立私有研究 root；下載／暫存也要落該 root，不能滿到 `/tmp` 或 repo `.tmp` 才搬。未來批次以 1 worker、低 CPU 優先序、約 2 GiB 記憶體上限為起點，逐日讀取、依年分區計算；若現有多 agent 工作吃緊就排離峰，不先把全市場 JSON 與多份 pandas 表一起放 RAM。這些都是未來作業設定建議，本輪未施加系統限制或排程。

### 3.2 FinMind：只估算，不呼叫，也不占正式每日 20 次

文件支持 Backer／Sponsor 按指定日期取全市場股價、還原價、PER／PBR與財報／月營收；本輪沒有讀 token／登入方案，所以**實際帳號權限與每次回應範圍未驗**。以下保守按「每資料集、每日期／季度／月份一 call」估計，不假定全市場多年一 call 全拿。[FinMind 技術面](https://finmind.github.io/tutor/TaiwanMarket/Technical/)、[FinMind 自有 MCP dataset 文件](https://github.com/FinMind/FinMind-MCP/blob/master/knowledge/datasets.md)

設 D=2,250 日、Q=36 季、M=108 月；再以 7 calls 暫列總覽、下市、停牌與兩市場 price／報酬 index 四組區間。它是基礎清單，不含重試、歷史分類與逐項公司行動；分期參數、可回傳上限、重試預算仍須另核。

| 取得方式 | 成功呼叫估算 | 邊界 |
| --- | --- | --- |
| 官方取得 raw price＋季報＋月營收 | FinMind 0；官方日價約 `2D=4,500`、月營收約 `2M=216`；季報視市場／業別／報表入口另外計 | 工程與限流成本較高；adjustment、退出事件、實際公布日還需來源。0 FinMind 不代表完整回測已解決 |
| 最小 FinMind 代理研究：price＋損益表＋月營收＋7 metadata／benchmark | `D+Q+M+7=2,401` | 還沒還原價／完整公司行動，不是可直接交付的淨績效版本 |
| 再加還原價 | `2D+Q+M+7=4,651` | 有報酬序列候選；退出對價與 point-in-time 財報仍待補 |
| 完整候選：price＋adj＋PER／PBR＋損益＋資產負債＋月營收＋7 | `3D+2Q+M+7=6,937` | 不含首次申報版本重建；可用 cache 扣掉 exact 缺口，不把重複封存當新增額度 |
| 權限不容全市場、改逐股六個 dataset | `6×N×S`；N 假設 2,200，S=1 個區間時 13,200；按年切 9 區間時 118,800 | 下市聯集、長區間上限與 dataset 權限未驗，不能把低值當保證；有更省的指定研究子集路徑 |

可以先用官方行情／封存＋FinMind 只補財報／營收，將 provider calls 壓到 Q＋M（加 PB 所需 balance 為 2Q＋M）；但各資料完整性仍需驗。官方日價請求很多，需既有開放方式、節流與恢復點，不跑無上限重試。

**研究預算與 IMAP 正式每日 20-call 是兩個用途，不是兩份憑空獨立的 provider 額度。** 就算分開 root／計數器，同 token／同帳號仍可能共用小時與平台限制；要先確認平台限額、研究時段與正式保留額度，不能只繞過 IMAP budget wrapper。若把 6,937 calls 塞進原來每天 20 次，約需 347 天且會搶正式工作，故不建議。正常排程不追加研究回填、掃描不向正式 queue／P1 API 發請求；本輪正式新增負荷為 0。

## 4. 查證三：packet／P3 的最小影響

實際路徑：I4 `pipeline/assemble.mjs:calculateDirections` → `lib/packet-projector.mjs:projectPacket` → `pipeline/publish.mjs:publicFiles`；頁面另取 marketSummary 與 `data/stocks.json`。P3 `podcast/tools/prepare-industry-map.mjs:remoteCandidate/validPacket` 驗自己的 schema、release／packet hash、20 方向與所需 scenario，再凍結；`lib/industry-map-binding.mjs` 綁 consumed 資料。兩端 schema 本輪 SHA256 同為 `d15c36781bd3e0e18808134844599945e1342690779e371753ae7db127f8eaac`。

| 提案 | 建議最小版本 | 真正的相容性限制 |
| --- | --- | --- |
| 三項風險 | 先私有報告。之後在 P4 render 額外 context 傳入 approved 風險摘要，只列日期、窗口、值、缺件與來源，不改分數／排序／席位 | packet 沒有 risk 欄位且 `additionalProperties:false`，不能任意塞入。可將資料只內嵌既有 HTML，避免增 sidecar 公開路徑；仍需 renderer、驗證／隱私 scanner、codeClosure／release hash 審查 |
| 歷史倍數分位 | 獨立研究附件／HTML「歷史倍數敏感度」，與現行採用 fairValue 分開 | packet `scenarios` 只收 `stress/sensitivity` 且 `adopted:true`；`assemble.mjs` 現在固定投影 `scenarios: []`，page-v3 detail 也未展示 scenario。不能說補研究數據就會自動顯示；若放 packet，需採用／接線，P3 雖可能 schema 相容，freeze／數字綁定與編輯使用仍有影響 |
| 每週全市場掃描 | 私有研究 root 的 candidates 清單，含原因／時點／狀態，完全不進判斷包或 packet | 不加 direction、不換代表股、不把候選加到 `criticalCodes`。P3 對 20 方向有硬驗證；母體變更絕不是單純展示 |
| 2～3 檔同業 | 先選 2～3 個方向在私有研究頁試列機械欄位；同業不做人工層分數 | 不修改判斷 `members`／採用 PB peer，避免擴 critical set。全面 20 方向的 40～60 檔展示不是候選清單的必要前置 |

P3 程式／schema 可以保持原樣，但**正常新 release 的 releaseId／packet SHA／manifest 仍會更新**，不能保證部署頁面後 packet bytes 永遠相同；更不能覆寫既有 immutable release。低影響的意思是契約、分數與 consumer 行為不變，不是 hash 不變。早版風險若取前一全市場日，逐指標標各自 as-of，不能套上今日 close 日期。

若新增公開 sidecar JSON，`publish.mjs:verifyRelease` 的精確 allowedFiles、公開 scanner 與 route/readiness 都要一起改；因此第一版私有研究清單與 HTML 內嵌摘要較小。所有發布／renderer／規則與判斷採用照既有 §4.5、§4.7、§8.1；本輪僅列影響，未改接線。

## 5. 查證四：R2-1～R2-3 表態與方法修正

| 項目 | 表態 | 現在可以做 | 目前真的不能交付 |
| --- | --- | --- | --- |
| R2-1 分層回測 | **修改後同意** | 預登記 3～5 組機械／代理版；先驗流程，再補多年行情／財報時點，報告代理分組與風險調整結果；財因子按業別重建 | 沒有過去採用的研究 EPS／倍數／判斷版本，不能重建現行全部 100 分；沒有原始公告／修訂版本，不能聲稱全市場嚴格 point-in-time |
| R2-2 風險 | **同意立即試作；修改估值區間** | 封存窗口算 20 日報酬、60 日波動、20 日平均成交值；先展示。局部五年倍數資料另作歷史敏感度研究 | 不用稀疏 5／20／60 日端點推每日波動；不保證所有公司有五年有效倍數；歷史分位不當未來機率／合理價保證 |
| R2-3 涵蓋 | **同意立即做候選佇列；修改「不在方向內」判定** | 先全市場行情／流動性掃描；月營收／毛利資料齊到哪裡就加入哪裡，缺件逐項標示；私有試列少量同業 | 財務代理未齊時不能叫完整機械＋代理排名。未做方向映射，不知道一家公司真在 20 方向外；新增方向／代表股仍需本人裁示 |

### R2-1 不能偷換的研究問題

- 現行資料流 `to-legacy-score-input.mjs` 把 `row.factors[*].level` 原樣送引擎，估值帶入研究 EPS／multiple 或 BVPS／peer。新回測應獨立研究 adapter，財因子可依同口徑相鄰單季營業利益重建；金融業比較淨收益與淨利，不能套一般公司毛利率。R2-1 的「去財／去估值／等權」僅對這套代理定義做比較，不宣稱原 70 分人工研究保持有效或可回測。
- 月營收 YoY／加速是需求代理，不能證明供給不足；毛利率變動混合價格、成本、產品組合與匯率，不能等同同品漲價。代理效果另報，不回填「轉缺漲已驗證」。
- 先定 signal as-of／交易時點、訊號更新頻率、選股數、持倉／重平衡、交易成本／換手與不可成交政策。盤後訊號不能用同日 close 當進場價。比較「20／60 日標記報酬」與可執行組合績效，兩者分開。
- 2018～2022／2023～2026 的切法可當 retrospective development／檢查區間，但大家已知道後段市場事件，不能稱從未看過的盲測。邊界至少留足 60 交易日的標記隔離，尾端尚未成熟列排除；重疊窗口／共同市場不能當獨立樣本，需按時間群聚或 block bootstrap。
- 各股對當時上市／上櫃市場基準，價格／總報酬口徑一致，並分業別／市值／流動性／新上市與退出樣本報 coverage。改善結果要同看扣成本報酬、回撤／波動與缺件；不是挑一個勝率數字就調權重。

### R2-2 具體定義可以先凍結

建議 20 日報酬用經公司行動處理的價格序列；60 日年化波動用 **61 個合格觀測點產生 60 個日報酬**、樣本標準差×√252（年化假設明示）；成交值用原始每日成交金額(元)，20 個市場交易日均值。停牌／無成交與資料缺漏區分，不能只跳過無成交日把流動性抬高，也不能把 provider 零收盤當真實價格。這三項量化欄位是風險面向，不是「已算完所有風險」。

PE 25／50／75 分位只用訊號日前 trailing 五年的有效同口徑觀測，負 EPS／零值／極端值／歷史不足規則先定，報有效日數；不能拿全 2018～2026 的分位回填早年。使用 forward EPS 時，輸出叫「以歷史 trailing 倍數套指定 forward EPS 的敏感度」，清楚揭露窗口混用，不取代已採用基準；PB 分位×BVPS，PE／PB 分別報，不能平均或取交集成公平價。先顯示也可能被讀者當扣分，避免紅綠旗標、風險燈號、自動過濾或隱性重排。

### R2-3 不需要等所有資料到齊

第一份掃描可用既有全市場短序列，只回答「哪些公司行情／流動性變化值得查」。加入月營收與毛利後才稱機械＋財務代理掃描；候選必須列可用欄位與缺件，不以缺件當零／差公司。建議先固定候選額度與去重週期（例如每週最多 10 筆），無條件達標就留空，避免研究佇列塞滿後反而看不到新題材。

「不是目前代表股」不等於「不屬目前方向」。官方產業分類和 CoWoS／ABF／低軌等研究方向是兩套 taxonomy，需人工／明示規則映射；先列「非代表股待分類」，映射後才標方向內同業／新方向候選。近期掃描不需完整多年資料；若歷史回測使用當期產業資料，也不可把今天分類倒灌過去。

## 6. 現在就能做／不能做到：交付界線

**建議批准後立刻交付的第一包**：方法預登記＋A4 2026-09-15(Tue) 截點的風險／行情掃描試作＋P1 局部資料的代理流程核對。FinMind 新增 0，原件唯讀，結果私有，不改 packet／分數／母體。先驗資料日期、公司行動、缺件與時點方法，然後才進多年版。

**第二包另訂資料預算**：多年市場資料與保守時點近似代理回測；先交來源／缺件矩陣與公司退出政策，方法／數據凍結後再看權重結果。工期、上限、provider calls 與正式保留額度固定，超出即回報具體缺項，不無限補資料。

**目前不能交付的三個保證**：完整現行人工研究權重的歷史有效性；所有退出公司／所有時點的首次財報版本皆齊；只靠歷史 PE／PB 分位得出可靠未來合理價與機率。這些不影響前兩包開工，缺件也不等於整項暫緩。

查證範圍回讀錨點：A4 首末 price gzip SHA256 分別 `c2082ed3901ed129829a65d2a9fb36b2d95c9154de0b54b5a87e591ecfd70130`、`02e6f3ce2d433d68c674b91e203cfbace518a88a11f97824dafe953657458d04`；universe SHA256 `80e8a3cf945c441e0a037f5eafcb9df3f20b36340ec64a288a1244ad75cda840`。codebase-memory coverage 顯示 P4 IMAP 未追蹤、P1 data／P3 tools 為排除範圍，故本文實際以對應原檔／目錄清單補查，未以 graph 空結果推定資料不存在。回測結果尚未產生；本文沒有替三方或本人做最終採用決策。

## 7. 需要本人拍板的事

1. **是否先做第一包**：2～3 日的私有封存試作與方法預登記，風險／行情掃描立即開始，零新增 FinMind，保留原規則／判斷包／packet／P3。建議同意。
2. **多年版範圍與預算**：是否先接受「機械代理＋保守時點近似」的明示限制，資料放 `/mnt/data`、先抓 20 GiB 上限與 2～3 週工程量；先選官方優先路徑，provider 回填清單與實際帳號限額確認後再批，正式每日 20 次仍保留。建議同意分包，不先承諾完整 first-vintage。
3. **展示／涵蓋的採用方式**：三項風險與歷史倍數敏感度先私有、後提 P4 HTML 展示；候選每週限額、先分類、少量方向同業試列。全都不入分／不重排／不加席位；改權重、代表股或方向另簽。建議同意，不把歷史分位直接改成新的基準合理價。
