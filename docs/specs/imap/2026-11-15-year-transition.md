目前跨年仍會停：缺 2027 日曆會使年底發布期限、跨年行情窗口與預測帳本失敗，而且現行規則／簽核在 12/31 到期；本任務備好多年份程式、來源可回驗的 2027 日曆提案與離線測試，尚未採用到研究正本。
本人需要在 2027-01-04 第一個交易日前簽核日曆提案，並確認現行規則與判斷簽核的續期另案在同一期限前完成；本票不代辦續期或修改研究正本。

## 執行與驗收邊界

本文件沿用 JC-54 brief 與 IMAP-R003／自動更新規格 §4.5；不另建產品計畫。研究正本、archive、工作流程、frozen manifest、CLAUDE.md、AGENTS.md，以及 JC-52 的 run-live.mjs／publish.mjs／early-market.mjs 均不修改。不用 FinMind、憑證、遠端主機或 live／preview 命令。

| 單位 | 範圍與前提 | 正件與負件 | 復原 |
| --- | --- | --- | --- |
| U1 盤點與來源提案 | 本文件與 proposals/；一次 Moli 查詢，加上額外明確授權的單次 curl 原件，官方 bytes 必須可回驗 | 每個消費者都有跨年、缺檔與兩年讀取說明；來源不可取得時保留失敗證據，不編造日期 | 文件與提案可撤回；不觸及 research/ |
| U2 多年份日曆 | calendar.mjs、calendar schema、監看封裝器與測試 fixture；保留既有單年 bytes/hash 身分 | 12/30、12/31、1/4 的模式、期限與行情回看；缺年、錯年、錯 SHA、未驗證均依原 G-CAL-01 拒絕；監看套件包含雙年及兩種 schema | 撤回本任務程式 commit，研究日曆不變 |
| U3 帳本與提早預警 | ledger/registration.mjs、daily.mjs 與離線測試；ranking.mjs／recompute.mjs 的原始 bytes 綁量測簽核，所以保留不動 | 20 個後續交易日、到期與結算日跨年正確；12 月缺下一年日曆有明確盲點，且不拖垮既有計算核對 | 撤回本任務程式 commit；保留帳本原件 |
| U4 交付 | 本機指定單檔測試、獨立 reviewer、recipe proof；主機檢查交 Assistant | 不在 sandbox 跑全套；Assistant 代跑 npm test／check:frozen／test:imap，同 HEAD checks 與 PR CI 需全綠 | 不自行合併或部署；Herdr 依既定 merge after checks 處理 |

程式庫圖索引停在 2026-10-08，scripts/ 未納入，且不是本任務工作樹，所以本次盤點以目前工作樹的來源與 rg 結果為準，不更新共享索引。

## 跨年盤點

下表的 `pipeline/`、`schema/`、`ledger/` 均相對於 `lecture/新手投資講座/industry-map/`；行號指本任務程式版本。「兩年」指各年都通過原本的來源驗證後，使用 `imap.calendar-set/v1`（把逐年日曆裝在一起的容器），不是合併或猜測休市日期。1/4 也是本次官方回覆的「國曆新年開始交易日」，但測試窗口日期仍取自獨立的合成 fixture，不能混為正式到期日。

| 位置（file:line） | 12/31 → 1/4 前後 | 只缺 2027 檔 | 兩年載入與本任務處理 |
| --- | --- | --- | --- |
| `pipeline/calendar.mjs:15`、`:46`、`:73`、`:89`；`schema/calendar-v1.schema.json:18` | 原本驗證／URL／holiday 前綴／預設檔案全鎖 2026；1 月的 Taipei 民用日期或回看跨界即失敗 | 直接查 2027 仍 G-CAL-01；expectedTradeDate 仍回 unknown，不把週一猜成開市日 | 已改成數字檔名逐年載入，逐檔驗 year、URL、來源 bytes SHA、source.queryYear、holiday list、星期；只有 2026 時仍回原單年物件，不更動其 hash；格式錯誤的來源也保留 G-CAL-01 |
| `pipeline/calendar.mjs:57` | 加入下一年或未來休市後，舊行情仍綁原日曆 hash | 缺該快照需要的日曆就拒收 | snapshotCalendar 只重開能吻合原 hash 的單年／既有年份前綴與歷史 closure 版本；不重算舊 hash |
| `pipeline/run-mode.mjs:8`、`:16` | 原有 15:10 早版、18:30 完整版、假日 skip／週六補跑與完整年份 releaseId 不變 | 2027 的 isTradeDate 拒絕；不默認 full 或 early | 不需改檔；共用日曆選日期所屬年份，測過 12/30、12/31、1/4 與 1/1、1/2 |
| `pipeline/run-live.mjs:60`、`:69`、`:84`、`:132`、`:144`、`:228` | **12/31 完整版完成後計算下一交易日 19:30 時就可能先失敗**；下一期限、五交易日試跑也會跨年；1/4 評估日拒絕則先 STOP | 不必等 1 月，deadlineAfterTradeDate(12/31) 就會觸發 G-CAL-01；既有 status 期限可能只暫時延後碰到缺年 | 不改 JC-52 所有檔；defaultCalendar 無參數仍可載兩年，既有 helper 實測可跨年。五交易日試跑保留「起始交易日算第一天」 |
| `pipeline/early-market.mjs:61`、`:83` | 開市、當日行情與 calendarSha256 均需確認 | 1 月拒收，不把官方空資料當休市證據 | 不改 JC-52 所有檔；容器同樣做完整 hash 綁定，isTradeDate 選對年 |
| `pipeline/market-ingest.mjs:109`、`:199`、`:244`、`:476` | 1/4 即使當年檔可用，仍要回看去年 60 交易日；窗口端點與逐日數量都會碰 2026 | 缺 2027 不能入場；只有 2027、缺 2026 也不能完成回看 | 不需改檔；兩年容器供端點與逐日計數使用。fixture 的 1/4 前 20 日端點為 12/3，前一交易日為 12/31 |
| `pipeline/assemble.mjs:171`、`:173`、`:175`、`:196` | 日曆以外還有規則效期、行情、判斷簽核與舊版差異歸因 | 原有行情日曆檢查仍會拒收；不是補檔便能繞過其他檢查 | 不改；可傳容器，但規則過期仍 G-ENG-03，簽核效期仍 G-ENG-02 |
| `pipeline/publish.mjs:167`、`:188` | 早版沿用去年 fullMarket 時需重開原 hash；本版 manifest 需綁本版整份日曆 | calendar 缺年或 hash 不符仍拒收，不切 current | 不改 JC-52 所有檔；snapshotCalendar 支援舊單年，當前版本的完整 hash 檢查保留 |
| `ledger/ranking.mjs:20`、`:23`、`:26`、`:43` | 下一交易日 baseline，之後 **20 個後續交易日** target，下一交易日 19:30 settleBy；年底登記本來就需下一年 | 不給假的 target／settleBy | 不改檔：原演算法可透過共用日曆跨年。`ledger/rules.mjs:9` 把 ranking.mjs／recompute.mjs 原始 bytes 綁在規則簽核裡，本任務保留其 bytes 與既有量測批准 |
| `ledger/registration.mjs:124` | 缺跨年窗口時，原本會使當次帳本整體失敗，連已可量測的計算核對也受影響 | 現在 A 保留 missing_contract／calendar_unavailable，不建立到期日；F/G 核對繼續 | 只捕捉原 G-CAL-01／calendar_unavailable，其餘錯誤照舊失敗；不開啟 A、不改量測批准或二十日規則 |
| `ledger/accepted-snapshot.mjs:22`；`ledger/daily.mjs:24`、`:35` | baseline／target 快照都要綁已登記窗口的日曆 hash；過 dueAt 才結算，過 settleBy 缺件才 undetermined | 日曆不能重開則仍 calendar_unavailable | 接受能**精確重開原 hash**的歷史日曆，避免日後加入下一年份使舊窗口全部失效；來源漂移與真正缺年仍拒收 |
| `ledger/rules.mjs:34`、`:46`；`ledger/recompute.mjs:85`；`ledger/daily.mjs:190` | 到期掃描用完整 YYYY-MM-DD 民用日期，validUntil 當天仍有效，隔天過期；非交易日也應掃描 | 日期到期核對本身不需日曆；不能因 A 缺日曆而一併停掉 | 不改到期判斷；F/G 的診斷窗口本來不是交易日窗口 |
| `ledger/daily.mjs:159`、`:179`；`ledger/projection.mjs:33`、`:70` | asOfDate 從 12/1 起，盲點報告明寫「下一年日曆缺：2027」；未有行情／A 關閉也會報 | 原因沿用 calendar_unavailable；不更動 gate reasonCode 或報告成功判斷 | 下一年已可驗證就消除預警；外部 projection 沿用安全白名單，只輸出 calendar_unavailable，詳細中文／年份留內部盲點報告 |
| `ledger/units/jcv-imap-ledger.timer:5`、`jcv-imap-ledger.service:7`；`ledger/daily.mjs:23` | 設定每天 00:05 掃前一天，故 asOfDate=12/1 的定時報告在 12/2 00:05 出現，不依賴主流程是否成功 | 缺年預警仍可獨立產生 | 不改排程、不安裝服務；本案未證明正式機 timer 有啟用 |
| `scripts/imap/production-monitor.mjs:252`、`:265`、`:269`、`:393` | 下一班時程、最新完成資料日與落後交易日數會跨年；12/31 深夜找下一班便觸及 1 月 | 呼叫失敗後沿既有 reader-unavailable 警報，不會誤報健康，但失去細分原因 | 不改監看；共用日曆已供兩年。離線測過下一班與 12/31 → 1/4 只落後一交易日 |
| `scripts/imap/monitor.mjs:28`、`:34`、`:61` | 舊 mock-only 監看用當日是否交易判斷缺 early／full | 1 月日曆例外被既有 catch 轉 reader-unavailable | 不改；defaultCalendar 取得同一份多年份日曆 |
| `scripts/imap/monitor-package.py:16`、`:50` | 獨立監看套件要封裝逐年日曆與 calendar-set schema；原本的檔案 URL 解析器不接受日曆目錄 | 少封裝 2027 時，即使程式支援跨年，獨立套件仍只看到 2026 | 已限定只展開 research/calendar/ 的數字年份檔，沿原 regular() 拒絕 symlink，加入 calendar-set schema；不打包 proposals 或其他目錄，不執行部署 |
| `scripts/imap/imap-admin:174` | 管理預檢用現在日期取得 evaluationDate，再檢核判斷簽核 | 預期日 unknown 使預檢拒絕；此任務不執行管理命令 | 不改；同一 defaultCalendar 入口；即使日曆已補仍須有效判斷簽核 |
| `pipeline/run-core.mjs:18`、`fixture-adapter.mjs:29`；`scripts/imap/replay-market-migration.mjs:27` | 開發／封存重播也會做 60 日回看；run-core historical-replay 固定舊日期 | 真正重播 2027 需雙年；既有 2026 歷史輸入不是新年主流程 | 不改；不執行 live/preview。`scripts/imap/audit-p0-offline.mjs:26`、`dry-run-v2-release.mjs:29` 的 2026 日期屬歷史驗收情境，不能改成當下 |
| `pipeline/official-actions.mjs:5`、`:12`；`market-migrations.mjs:12`；`profile-reconciliation.mjs:39` | 公司事件查詢已從 baseline 年枚舉到 tradeDate 年，民國／西元解析保留完整年；舊 profile 保留原 calendar hash | 事件查詢本身不讀交易日曆，但入場仍被上游日曆擋住 | 已可跨年，不改。profile 的來源身分繼續以舊 admission 原件驗證，不把日曆更新當成重寫基準的理由 |

### 日曆以外的既存到期依賴

| 到期正本（相對 industry-map/） | 欄位 | 到期日 |
| --- | --- | --- |
| `research/rubric/2026-09-27-legacy929.json` | effectiveTo | 2026-12-31 |
| `research/rubric/2026-10-09-negval.json` | effectiveTo | 2026-12-31 |
| `research/approvals/2026-10-09-b.json` | validUntil | 2026-12-31 |
| `research/approvals/2026-10-09-c.json` | validUntil | 2026-12-31 |

`pipeline/run-live.mjs:163`／`assemble.mjs:173` 與 `approval-gate.mjs:55` 分別保留 G-ENG-03、G-ENG-02 的效期檢查。

因此本案只證明**程式能用合格的兩年日曆計算**；沒有延長研究規則或批准明年判斷包，也不能宣稱跨年主流程已可發布。Assistant 需要另列研究規則／判斷包續期任務，沿用原簽核程序；本任務不修改這些正本。

## 官方日曆來源與簽核

沿用 2026 正本的官方端點，2027 使用：[TWSE 市場開休市日期 JSON](https://www.twse.com.tw/rwd/zh/holidaySchedule/holidaySchedule?response=json&queryYear=116)。查詢參數 queryYear 使用**民國 116**，回覆的 queryYear 則必須是**西元 2027**，不能只改 URL 或外層 year。

2026 參照原件的 source.url 為同端點 queryYear=115，source.acquiredOn=2026-10-09，source.sha256=`7fefe785ea7155a5004a2eb74486ad865ea5c4b5f02ee0cffbbdacb1ca2ea390`；source.bytes 保留原始 JSON 字串。另有獨立審過的 10/23 臨時休市證據，不得搬成 2027 假日。

本次 sandbox 的 Moli 查詢在 DNS 階段失敗（Temporary failure in name resolution）；Assistant 放行後，同一個非 sandbox 查詢於 2026-11-15T23:40:40+08:00 成功，HTTP 200、Content-Type=application/json;charset=UTF-8。已檢查回覆 stat=ok、queryYear=2027、total=29、data 29 筆且所有日期都屬 2027，官方標記 2027-01-04 為「國曆新年開始交易日」，因此**已確認公布，不是尚未公布**。

Moli 存下的 JSON 只有序列化 HTML／pre，沒有 body_base64，所以未把它當原始 HTTP bytes。經額外明確授權後，唯一一次 curl 原件由 **Assistant 主機代取**，取得時間為 **2026-11-16T01:00:36+08:00**；HTTP 200、Content-Type=application/json;charset=UTF-8，原始 body 共 **3463 bytes**，本機重算 SHA256=`5e534be7086049d6cfaa8ea949f32265cc8c58d4745571569d734059c7d038c8`，與 Assistant 交付值一致。取得後未再抓取官方。

原件、提案與取得收據均已備齊：[`twse-2027.raw.json`](proposals/2027-calendar/twse-2027.raw.json)、[`2027.json`](proposals/2027-calendar/2027.json)、[`receipt.json`](proposals/2027-calendar/receipt.json)。提案沿用 2026 格式，保留 26 筆休市資料；source.bytes 的 UTF-8 bytes 與原件逐 byte 相同。提案 status=source-verified 只表示來源可回驗，伴隨收據的簽核狀態仍為 open／requiredRole=owner，沒有自動採用。

收到官方回覆後的取用與驗證順序：

1. 只做一次無憑證 HTTPS GET，保存未正規化的 UTF-8 HTTP body、URL、HTTP status、完整取得時間 acquiredAt（含時區）與 SHA256。Moli 若能給 body_base64 就解回原 bytes；若只給序列化 DOM，不能冒充原始 bytes，改以 curl 保存 HTTP body。原件與提案都放 `docs/specs/imap/proposals/2027-calendar/`。
2. 驗證 HTTP 200、JSON stat=ok、queryYear=2027、data 非空，且各日期與交易開始／最後交易日標記均屬 2027。空內容、錯年或官方尚未公布時，保留原回覆與其 SHA，不能變成 source-verified 日曆。
3. 依既有規則排除「開始交易日／最後交易日」標記，其他列逐日產生 holidays，label 由 weekdayLabel 產生。來源 source.bytes 必須等於原件 decode 後字串，source.sha256 必須同原檔 SHA；source.acquiredOn 是完整 acquiredAt 的台北日期，完整時間另留收據。
4. 以 `validateCalendar(proposal)` 驗證 schema、year 對端點、bytes SHA、官方回覆年份、假日列表與星期，再與 2026 組容器測跨年。提案狀態與本人簽核放伴隨收據；source-verified 只表示來源內容可回驗，不是 adopted。
5. 日曆提案需本人簽核，**必須在 2027-01-04 第一個交易日前完成**；因 12 月帳本窗口及 12/31 發布期限已需要下一年，應在預警出現後儘早安排採用任務。只有另案拿到有效簽核，才可把 exact 提案 bytes 放入 research/calendar/2027.json 並完成主機驗收。本案不寫入正本；上述規則與判斷簽核續期也須另案於同一期限前完成。

本次已確認公布，所以不啟動「每週查一次是否公布」待辦，也不臆測慣常公布月份。未來年度若正式回覆確定未公布，維運／下一張任務才每週查一次同一端點；來源讀取失敗與「尚未公布」應分開記錄。

## 預警位置與相容方式

選每日帳本盲點報告，是因為它本來就獨立掃描、主流程停住或假日仍能產生報告，且 ledgerSidecar 原本就不反向拒絕機械發布。預警不更動 manifest、packet、行情結構、發布 gate 或 reasonCode；安全投影保留原 calendar_unavailable 白名單，詳細中文不擴張外部欄位。

只在登記入口將缺日曆的 A 窗口留成 missing_contract，避免它把 F/G 計算核對一起拖垮。已批准的 A 演算法、量測簽核 bytes、20 日門檻、dueAt 與 settleBy 不變。新增年份後，新行情綁整個已驗證容器；舊行情與已登記窗口只在能重開原 hash 時相容，真正的來源漂移仍拒絕。

## 離線測試證據

2027 fixture 只在 `test/fixtures/calendar/synthetic-2027.json`，title 與 README 明標合成；只有元旦休市及測試用開市標記，不是官方全年日曆。下表日期全是此 fixture 的計算結果，不能拿來當正式到期日。

| 合成登記日 | baseline | 20 個後續交易日 target／dueAt | settleBy（下一交易日） |
| --- | --- | --- | --- |
| 2026-12-30 | 2026-12-31 | 2027-01-29 14:00 +08:00 | 2027-02-01 19:30 +08:00 |
| 2026-12-31 | 2027-01-04 | 2027-02-01 14:00 +08:00 | 2027-02-02 19:30 +08:00 |
| 2027-01-04 | 2027-01-05 | 2027-02-02 14:00 +08:00 | 2027-02-03 19:30 +08:00 |

Node 測試命令使用 `node --test --test-isolation=none <下列單檔>`；Python 監看測試只跑指定單項，提案另有純離線回驗命令。不在 sandbox 執行全套測試。

| 單檔 | 實跑結果與證明範圍 |
| --- | --- |
| `pipeline/calendar-year.test.mjs` | 修改前同一核心重現 0/4，錯誤為 G-CAL-01／calendar schema invalid；修改後擴為 9/9，包含模式、跨年期限、60 日回看、監看、缺年／錯年／錯 SHA／未驗證／未審臨時休市與原 hash |
| `ledger/calendar-year.test.mjs` | 4/4；真正經原 registerRanking 建立每組 20 筆窗口，驗 dueAt 前 pending、到期結算、缺年不拖垮 F/G、12 月獨立預警與 projection 可讀，以及新年份加入後的原 hash 相容 |
| `pipeline/calendar-closures.test.mjs` | 4/4；既有颱風休市、來源審核、零 HTTP skip、歷史 fullMarket |
| `pipeline/publish-calendar-compat.test.mjs` | 4/4；發布驗證保留本版 hash、舊版來源、baseline、filings 與批准閘門；此為本機 sentinel 驗證，不是正式發布 |
| `ledger/activation.test.mjs` | 10/10；原量測批准仍可啟用，未知／關閉的採用不被提升為預測 |
| `ledger/projection.test.mjs` | 13/13；盲點安全投影既有契約 |
| `scripts/imap/monitor-package.test.py MonitorPackage.test_calendar_directory_closure` | 修正前 MONITOR_PACKAGE_INVALID；修正後驗證雙年日曆與兩種 schema 均納入依賴、提案排除、symlink 拒絕。此單項不啟動子程序；完整封裝驗證仍交 Assistant 主機執行 |
| `node docs/specs/imap/proposals/2027-calendar/verify.mjs` | PASS_SOURCE_PROPOSAL_NOT_ADOPTED；核對官方原件 3463 bytes／SHA、提案來源逐 byte 相同、26 筆休市與 3 筆交易日標記、來源取得時間、兩年模式與 60 日回看。externalCalls=0、researchWrites=0，不表示本人已簽核或正式發布 |
| `ledger/ledger.test.mjs` | 29/30；唯一失敗為 sandbox 子程序 `spawnSync python3 EPERM` 的無網路程序測試，並非計算 assertion；不在 sandbox 重試，由 Assistant 主機全套補驗 |

原始輸出放本任務 `.tmp/jc54/` 與 Herdr proof，不進 commit。共用環境 check 在 sandbox 因 `.shared-context.lock` 唯讀失敗，本輪尚無 PASS 收據；未做 VM／GCP／部署操作。

### 尚未證明與下一步

- 官方原件、SHA 與完整日曆提案已離線回驗；尚待本人簽核與另案採用，Moli 的 DOM 內容沒有當成原始 bytes。
- Assistant 在最終 HEAD 代跑 `npm test`、`npm run check:frozen`、`npm run test:imap`；PR CI、Herdr 獨立 review 與 recipe proof 的結果另附正式交付收據。
- 2027 研究規則／判斷包續期、本人的日曆簽核與採用、正式 timer／發布端到端：均未執行，不能用合成 fixture 或本機通過代替。
