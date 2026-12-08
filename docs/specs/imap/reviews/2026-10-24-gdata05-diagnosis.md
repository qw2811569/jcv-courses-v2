# G-DATA-05：2249 初上櫃首日事件缺線

2026-10-24(Sat) R028 保存證據顯示，唯一超過 ±10% 的是 **2249 湧盛的 `dailyChangePct`**，不是8908。原因分類 **(d)：首次上櫃事件未接入 G-DATA-05**；較廣義是興櫃→上櫃序列銜接，但不是題列(b)的8908舊上櫃→新上市遷移。舊版負控與修正版六個市場 gate 的結果分開保留；**本輪沒有部署或正式 full 發布驗收**。

## 原因與證據

`pipeline/market-ingest.mjs` 的 `ingestMarket` 以 `marketRequestPlan` 日曆所選前一交易日的 provider close 計算 `dailyChangePct`；`validateMarket` 的 G-DATA-05 先拒絕未知／非有限漲跌幅，再對 `abs(dailyChangePct) > 10` 要求當日該股官方 `price-exception`。已有 `listing` 只供 G-DATA-03 新增股驗證使用，不能直接當成 G-DATA-05 例外。`early-market.mjs` 的關鍵集亦有同碼，但本次是 full ingest，尚未執行早版或 assemble。

| 資料日／欄位 | 保存值與口徑 | 原件 |
| --- | --- | --- |
| 2026-10-21(Wed) `TaiwanStockPrice[2249].close` | 77.8，興櫃最後成交收盤 | CAS `1be9b71a790c1e442bcaa40f47d0bc661703c6aedad09b800298acbe017e4b8b` |
| 2026-10-22(Thu) `TaiwanStockPrice[2249].close` | 68.2，初上櫃收盤 | CAS `f9ac4854c3499c7b85b281371c60468d5ae641a376b5a0007307231e01e8a153` |
| 2026-10-22(Thu) 計算 `dailyChangePct` | `(68.2 / 77.8 - 1) × 100 = -12.33933162%`，未調整的跨市場收盤對收盤變化 | 唯一超門檻股；此值不是交易所相對掛牌參考價的單日漲跌幅 |
| 2026-10-22(Thu) TPEx 官方 `收盤`／`漲跌` | `68.20`／`+2.20` | CAS `968961200b6563ca6d0aaa53d4378ee122a8a38c7d01a3689e3f871aa1a4a825` |
| 2026-10-22(Thu) TPEx 官方 `DateOfListing` | `20261022`；公司代碼2249 | profile CAS `72143d444ddb8483d03e27f2f4f72e44ebcb52ad7967895bb8edee36fc364662`，出表日期2026-10-23(Fri) |

保存的 profile、當日官方報價及 provider row 見 [trigger-records.json](evidence/2026-10-24-gdata05/trigger-records.json)；這是從父 CAS 擷取的紀錄，父原件未改寫或重新正規化。`sourceBytes` 的 SHA 與原紀錄 membership 均在離線重播時驗證。

外部交叉核對：前一日興櫃收盤77.8見 [Yahoo 2026-10-21(Wed) 14:59頁面](https://tw.stock.yahoo.com/quote/2249.TWO)；[2026-10-21(Wed)公告](https://tw.stock.yahoo.com/news/%E6%B9%A7%E7%9B%9B-%E5%85%AC%E5%8F%B8%E8%82%A1%E7%A5%A810-22%E8%B5%B7%E8%BD%89%E4%B8%8A%E6%AB%83%E8%B2%B7%E8%B3%A3-074500651.html)與 [2026-10-22(Thu)當日公告](https://m.moneydj.com/f1a.aspx?a=33330d26-7bcb-42d2-b030-d07873c1b69e&c=MB00)確認終止興櫃並初上櫃。[當日經濟日報](https://money.udn.com/money/story/5612/9831826)亦確認承銷66及收盤68.2；該文「上漲2.32」與官方+2.20不合，該欄不採用。[櫃買官方制度](https://www.tpex.org.tw/zh-tw/mainboard/trading/rules/fluctuation-limit.html)說明初上櫃首五日無漲跌幅限制。本修正只處理有較早全集基線可辨識的**首日**，不擴張到後四日或其他事件。這些來源支持原因判讀，不把計算的-12.3393%寫成官方當日跌幅。

R028 attempt `d3dbe5d5-a3f2-4914-be71-964c501e6ecf`，2026-10-24(Sat)10:30:39–10:30:54，選2026-10-22(Thu)，calls13/cache4、G-DATA-05停止，見 [原 start/finish](evidence/2026-10-24-gdata05/attempts.json)。保存 native journal 同時記錄該次 G-DATA-05；原件 `/home/chenkuichen/.local/share/jcv-imap-r028-20261024/native-after.json` 的 SHA 與匯出清單見 [export-manifest.json](evidence/2026-10-24-gdata05/export-manifest.json)。該次選用的前一交易日是2026-10-21(Wed)，故不是颱風休市造成前一日錯位。修正前 ingest 的第一個失敗為 G-DATA-05；同一封包補線後 G-DATA-01/02/03/04/05 全過，沒有用此結果宣稱所有 provider 資料逐檔雙證完成。

## 最小修正與保護

來源 `c891e188a327764373d882342f2845df42a4b22b`，從 `fix/imap-calendar-on-cap40@63cf35c` 開分支 `fix/imap-gdata05-listing-day`；[draft PR27](https://github.com/qw2811569/jcv-courses/pull/27)以原日曆分支為base。相對該base只改 `market-ingest.mjs` 與 `ingest.test.mjs`；其餘為本輪診斷文件。cap40、日曆、8908遷移、schema、unit與正式設定均未改。

首次ingestion生成首日例外時要求 baseline存在且日期較早、代碼不在 baseline 上市櫃全集（只按code比對，換市場也算已存在）。validator若收到較早baseline亦強制同條件；若是已驗同日full的重跑，producer與validator都要求同代碼同market且舊快照已有完整官方例外鏈，才重新綁定本輪原件，不能讓既有普通股冒充新股。保存full快照在早版的重驗入口沒有舊baseline，因此另要求快照的 `source.rawSha256[universe-market]` 與事件SHA一致，且 `universe.added` 中保有同URL／bytes／SHA／record的完整官方listing證明，讓原證據可自行重驗。所有路徑都要求官方掛牌日等於資料日、精確URL符合股票市場，原件bytes SHA／紀錄membership／代碼／日期均通過既有 `officialEvent(..., 'listing')`。仍要求 `price-exception` 事件型別，G-DATA-03 的新增股 listing 證明獨立保留。±10% 門檻、有限值、原始收盤對收盤計算與其他市場 gate 均保留。

TWSE與TPEx各一個 ingestion 正控，包含改bytes／record、缺事件、錯日期／代碼／URL／路由、掛牌日期前後或缺失、同股既有市場與跨市場、producer無baseline、另一股超門檻、NaN與validator手工注入反例；另測保存full無baseline重驗通過、同日full重跑通過、舊證明移除即拒絕、缺matching added或來源hash不符拒絕。舊版兩正控先以 G-DATA-05 失敗，見 [red](evidence/2026-10-24-gdata05/focused-red.tap)；最終版本兩正控與其中反例通過，見 [final focused](evidence/2026-10-24-gdata05/focused-r3.tap)。它們是合成測試，不充作 live 行情證明。

## 離線、Pi、CI

完整保存請求集20個URL、23個匯出檔（含原attempt與基線inputs）；逐父CAS SHA驗證，在開發機外置暫存root以原 request URL 回應保存 bytes，禁止任何未保存URL。原版 ingest 重現 `price limit exception lacks official record`；最終修正版1985檔通過 G-CAL-01、G-DATA-01至05，唯一超幅2249保留-12.33933162%，8908=TWSE。保存full無舊baseline重驗與以該full為baseline的同日再次ingest也各PASS；移除例外、將普通股改11%、將2249改NaN仍各以G-DATA-05拒絕，見 [replay-result.json](evidence/2026-10-24-gdata05/replay-result.json)。重播未執行 filings／assemble／publish，不是完整pipeline驗收。

最終Pi wrapper `20261024T030509Z-608032` **ACCEPT**，8個readFiles SHA、原source commit與輸出report SHA均已重驗，見 [最終Pi報告](evidence/2026-10-24-gdata05/pi-review-final.md)與 [驗證收據](evidence/2026-10-24-gdata05/pi-verification-final.json)。早期候選Pi收據保留，不代表最終來源接受。Pi是靜態複核，依可信CAS提供原件的前提，不當成獨立跨模型或實跑簽字。

專用CI run [40056855272](https://github.com/qw2811569/jcv-courses/actions/runs/40056855272)，CI來源 `0a71fdc49816c71fc1163f0dc9e8b6456dd5cd23`。沿cap40做法在獨立CI分支僅加入既有12個CI專用檔；來源7228個git blob與mode全部exact，見 [source equality](evidence/2026-10-24-gdata05/ci-source-equality.json)。早期run40056042993與40056582963已由同branch concurrency自動取消，未完成收據保留；本輪只以最終整次run驗收，不拼接不同版job。最終兩job均success：quick-checks `120761639966`／runner124、imap-tests `120762324594`／runner125，兩者均為jcv-ci-1-p4，workflow與checkout SHA均為上述CI來源。game64/64、IMAP558/558，各fail0/skip0，含Chromium；計數不相加當成唯一端到端覆蓋。見 [CI驗收收據](evidence/2026-10-24-gdata05/ci-acceptance.json)及同目錄完整job log。PR後續只追加本輪報告／收據，程式與測試仍exact等於受Pi與CI驗證來源。

## 額度、入口與下一步

研究資料API **0/5**；逐筆帳本為空且有SHA，見 [cross-checks.json](evidence/2026-10-24-gdata05/cross-checks.json)。正式行情API呼叫0；網站搜尋不使用FinMind token或配額。

必要的正式唯讀匯出沿R026/R028短效入口，只讀固定CAS/attempt/已發布inputs；先核live instance6713727124463636319、jcv-dev/project與IP，再於程式內核同一metadata。讀後project metadata逐item hash exact還原，project/instance marker absent，新SSH被拒，本機key pair刪除，見 [access-closed.json](evidence/2026-10-24-gdata05/access-closed.json)。沒有改程式／設定／timer、發起full或任何正式資料API；沒有Telegram、staging操作或merge。開發機browser限制發生偏差，見下段。

本版Pi與專用CI均已通過，可把本修正列入**下次另案部署後的full驗收候選**；仍需部署授權、當時額度／原件與完整發布gate實跑，不能保證沒有後續filings／assemble問題，不能宣稱full或8908發布已驗收。未知/非首日其他企業事件仍可能安全停止，不追加泛化豁免。

## 本輪執行偏差：開發機瀏覽器限制

主責在早期對 `ingest.test.mjs`、`core.test.mjs`、`market-migrations.test.mjs` 執行整檔測試，沒有先追完 ingestion 測試內 `runLive → publish → browserGate → chromium.launch` 的間接呼叫。既有合成發布測試因此在開發機啟動 headless Chromium，**違反本輪明確「開發機不跑瀏覽器」限制**。測試已自然結束、fixture暫存root依既有finally移除；發現後未再於開發機執行此類測試，沒有接觸正式writer或部署。

保留 [該批原始測試紀錄](evidence/2026-10-24-gdata05/development-suite-deviation.tap) 作偏差存證；它是中間版本的114項合成測試，不算最終來源或本輪受允許驗收。最終來源的本機驗證只有 name-filter 的兩個新增ingestion案例與不呼叫publish的CAS重播；完整驗收依專用CI。此報告不宣稱本輪完全遵守所有執行限制，偏差不因後續CI綠而消失。
