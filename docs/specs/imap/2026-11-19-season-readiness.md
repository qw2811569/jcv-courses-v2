# 申報季就緒檢查：年報（12-31 期末）缺件會不會讓地圖整版停更（JC-88）

**1. 結論：會。** 2027 年第一家代表公司的年報（12-31 期末）出現在交易所財報資料、而另有代表公司還沒申報的那天起，只要仍缺任何一家，地圖就整版 STOP（`G-DATA-03`），而且沒有任何「沿用上季」的退路；結束日是最後一家代表公司申報完（年報法定期限 repo 內查無原文，傳聞 2027-03-31，標 pending）。證據強度：機制是**強**（程式＋兩份真官方原件），「哪天開始」是**弱**（取決於交易所何時換季，現有原件裡沒有任何年報資料，我也不能連外抓）。
**2. 本人現在不用動手**；要不要做修法，是 2 月前要決定的事（見 §5），我建議 12 月底前由 Assistant 排進 2027 續期之後第一張票，不要等到 2 月。

## 0. 範圍與驗證

- 只加：`scripts/imap/season-readiness.mjs`（檢查）、`scripts/imap/season-readiness.test.mjs`（8 個測試）、本文件、`.github/workflows/p4-ci.yml` 在 `imap-tests` 加一步。沒有改 `industry-map/`、`research/`、`archive/`、`CLAUDE.md`、`package.json`。
- JC-60 綁定的 17 個檔 0 byte 改動；`filingPolicyBindings().implementationSha256` 改前改後都是 `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae`（測試也把它寫成守門斷言）。
- 沒連正式機／測試機、沒跑 `imap:preview`／`imap:live`、沒讀憑證、沒打外部資料源。證據只來自 repo 內程式與 `test/fixtures/gdata03-prod/` 的兩批真官方原件（10/30 與 11/14 抓的 TWSE／TPEx 財報 JSON）。
- 圖索引（codebase-memory）停在 10/8，本文逐檔直接讀來源。

## 1. 診斷：2027-01-01～2027-05-15 管線每天要什麼

路徑縮寫：`I/` ＝ `lecture/新手投資講座/industry-map/`。

### 1.1 管線根本不「選季」，是交易所資料給什麼季就用什麼季

| 事實 | 證據（file:line） |
| --- | --- |
| 財報來源只有 3 個交易所開放資料 URL（上市一般業、上市金控、上櫃一般業） | `I/pipeline/filings.mjs:6-10` |
| 每列自帶 `年度`／`季別`，期末由它直接換算 `03-31／06-30／09-30／12-31`；沒有「今天該要哪一季」的邏輯 | `filings.mjs:28-30` |
| 只留代表公司的列；每家股票依期末排序後必須**恰有一筆**；**沒有列**視為缺件，多筆也視為 ambiguous（`found.length === 1`） | `filings.mjs:27`、`:38` |
| 缺件→先試沿用政策；沒有／不適用→`G-DATA-03`「filing missing/ambiguous representative」整版 STOP | `filings.mjs:39-44` |
| 來源整包空或不是陣列也 STOP；出表日期必須落在觀察日同月 1 日之後（否則 `G-DATA-01`） | `filings.mjs:24`、`:32` |
| 財報在管線裡**只**用來記 `periodEnd`、`period`、來源雜湊；**沒有任何財報數字進管線**。EPS／淨值來自簽核過的 judgment（`v.eps.value`），只拿 `filing.periodEnd > eps.periodEnd` 判斷「EPS 窗口過期」 | `filings.mjs:33`；`I/pipeline/assemble.mjs:68-70`、`:79` |
| 所以 **Q4 單季數字不是管線算的**（沒有「年報減前三季」這種邏輯）；它若需要，由研究層在 judgment 裡寫 | 同上；全目錄無此計算 |
| 日常與回放路徑都是同一個 `ingestFilings`＋`validateFilings` | `I/pipeline/run-live.mjs:208-209`、`:225`；`assemble.mjs:161-174` |

### 1.2 真原件證明：交易所一次只放一個季別，換季後未申報的公司整列消失

我讀了 fixture 裡兩批真原件（`test/fixtures/gdata03-prod/manifest.json` 的 `acceptedFilings` 與 `latestFilings`），用 20 檔代表公司對照：

| 抓取時間 | 上市一般業 | 上市金控 | 上櫃一般業 | 20 檔代表公司 |
| --- | --- | --- | --- | --- |
| 2026-10-30 | 1052 列，**全部 115Q2**，出表日期 1151030 | 13 列，全部 115Q2 | 889 列，全部 115Q2 | 20 檔都在 |
| 2026-11-14 | 995 列，**全部 115Q3**，出表日期 1151114 | **1 列空殼**（年度、季別、公司代號全是空字串，出表日期 1151114） | 640 列，全部 115Q3 | 缺 2327、6781（上市一般業）、2883（金控，只有空殼） |

白話：兩次快照顯示交易所像一張「最新一季公告牆」，同一份資料裡只有一個季別，11/14 那份已換成 Q3，**還沒申報的公司不是顯示舊季，而是不在清單裡**。「第一家申報就整面換季」只是對這個現象的推論，兩次快照之間發生了什麼我看不到，列在未證明。11/14 的三家缺件就是這樣來的。金控那邊沒人申報時還會丟一列全空的假資料，剛好能通過「非空」檢查（`filings.mjs:24`），接著 2883 就被判缺件。三份來源的出表日期都落在抓取當月（上市 1151114、上櫃 1151113，上櫃比抓取日早一天），所以 `filings.mjs:32` 的「同月」檢查在這兩個日子沒誤擋；月初第一天若來源仍是上月出表日期，會是另一條 `G-DATA-01` 路徑（未驗證）。

這兩批原件只能證明：10/30 抓取時全是 Q2，11/14 抓取時已是 Q3，換季發生在兩次抓取之間（10/30～11/14）；沒有更細的時點，也不能推出「比法定期限早幾天」。

### 1.3 12-31 期末：同一機制，只是沿用退路也被擋掉

1. 到交易所換成 115Q4（期末 2026-12-31）那天，沒申報的代表公司整列消失 → `filings.mjs:38-39` `found.length===0`。
2. 試沿用：`filingCarryContext` 沒有政策檔（`readFileSync` 拋錯）或任何綁定不符，一律回 `null`（`I/pipeline/filing-carry-policy.mjs:55-68`、`:106`）；有政策檔也一樣——
   - 政策只綁**單一** `decision.targetPeriodEnd`（現行是 2026-09-30，且 `validUntil` 約 12/03）；`carriedFiling` 在 `observedOn <= targetPeriodEnd || > carryUntil` 時回 `null`（`:115-116`）。
   - 就算新政策把目標設成 2026-12-31，`carryDeadline` 直接拋 `quarter unsupported`（`:27`），被 `carriedFiling` 的 `catch` 吞掉（`:126`），結果同樣是回 `null`。
3. `filings.mjs:44` 的 `requireGate(found.length === 1, 'G-DATA-03', …)` 失敗 → 整版 STOP。

此外 JC-60 的政策還綁了 judgment 位元組雜湊（`policy.judgmentSha256`，`:68`）：2027 續期換了 judgment，舊政策本來就會失效，所以年底後任何沿用都得**重簽新政策**，不是只修 12-31 一條。

### 1.4 逐日回答

| 日期區間 | 管線要的季（＝交易所當時服務的季） | 缺件時會走哪條路 | 判定 |
| --- | --- | --- | --- |
| 2027-01-01 ～ 交易所換成 115Q4 之前 | 仍是 115Q3（期末 09-30），所有代表公司都在 | 沒有缺件 | **不 STOP**（若換季尚未發生；需當日原件確認） |
| 交易所換成 115Q4 ～ 20 檔全部申報完 | 115Q4（期末 12-31） | 沿用 `quarter unsupported`／無政策 → `G-DATA-03` | **只要有一檔未申報就 STOP；起始日未知（換季日由交易所決定，且 04-01 之後交易所也可能仍在服務年報，腳本因此同時列兩個情境）** |
| 全部申報完 ～ 04-01 前 | 115Q4 | 不缺件 | 不 STOP |
| 04-01 起 ～ 2027-05-15 附近 | 期末 03-31 的 Q1 資料開始換季（換季日未知；一般公司法定日 05-15 是週六，順延 05-17） | 03-31 是 `carryDeadline` 支援的季末，但**沒有針對 Q1 簽過的政策** → 仍 STOP | **同樣的季節性缺口**，只是這次需要的是新政策、不需要改程式 |

## 2. 可重跑檢查

```
node scripts/imap/season-readiness.mjs --date 2027-02-15
node scripts/imap/season-readiness.mjs --date 2027-05-14 --categories cats.json --calendar office-days.json
```

輸出 JSON：該日最新季末（`expectedPeriodEnd`）與前一季末（`fallbackPeriodEnd`）兩個情境（`scenarios`，可用 `--served-period-end` 指定實際看到的季別）、20 檔各自的類別、法定期限、`carryDeadline` 結果（`SUPPORTED`／`UNSUPPORTED`）、缺件時結局（`STOP_G-DATA-03` 或「只有政策已安裝才沿用」）、是否在「缺件即 STOP」窗口。`summary.verdict` 有三種，`summary.worstCaseVerdict` 取兩個情境較高者（例如 04-01 之後若交易所仍服務年報，仍是風險）：`RISK_STOP_IF_ANY_REP_MISSING_NO_CARRY`、`CARRY_POSSIBLE_IF_POLICY_INSTALLED`、`NO_SEASONAL_RISK_AFTER_CARRY_WINDOW`。

誠實邊界：
- 一般／第一上市 45 天、金控 60 天，出處是 `carryDeadline` 的 `days` 表；**年報法定期限 repo 沒有原文，一律輸出 `pending`，並寫「要本人或 Assistant 提供原文出處」**。
- 預設日曆只排除週六日；國定假日要維運提供（pending）。
- 類別（一般／第一上市／金控）預設用啟發式（2883＝金控、名稱含 `-KY`＝第一上市），輸出每檔的 `categorySource`；要精確請用 `--categories` 傳入。
- 腳本**不能**預測交易所哪天換季，也不判斷正式機是否已安裝政策。

## 3. 測試

`scripts/imap/season-readiness.test.mjs`，10 個，全部合成（TEST／SYNTHETIC）代表公司，另一條讀真 judgment：期末選擇（四種季末、跨年、12/31 當天、03-31／04-01 邊界）、09-30 生產值（11/16→11/19、金控 11/30→12/03）、12-31 UNSUPPORTED＋pending、法定日前一天／後一天／carryUntil 次日（Q3 與 2027 Q1）、無效日期、換季日未知情境（`servedPeriodEnd`）、日曆涵蓋不足須拒絕而非冒充年報缺規則、守門（`carryDeadline` 對 12-31 仍拋 `quarter unsupported`、`implementationSha256` 未變）、預設 20 檔。CI `imap-tests` 多一步 `node --test --test-concurrency=1 scripts/imap/season-readiness.test.mjs`。

## 4. 未證明

- 交易所什麼時候把資料換成 115Q4、以及觸發條件（第一家申報？多數申報？固定日？）：現有原件沒有任何年報資料，Q3 也只知道換季發生在 10/30～11/14 之間。換季若發生在多數公司申報完之後，窗口就很短；若比法定期限早很多，窗口可長達數週。
- 年報法定期限的原文與金控是否不同（pending）。
- 正式機當下有沒有安裝任何政策（本票不連正式機）。
- 2027 續期 judgment 的 `sha256` 是否一定改變（我推定會，因為續期就是換 judgment；沒有逐檔驗）。

## 5. 可選修法（只列、不實作）

共同限制：`filing-carry-policy.mjs`、`filings.mjs`、`assemble.mjs`、`run-live.mjs` 都在 JC-60 的 17 個綁定檔裡，**改任何一個都會讓已安裝政策（`c7c194e7…`）失效**；因為政策本來就會在 12/03 與 2027 續期換 judgment 時過期，這個代價在年底後其實可接受，但必須排在「新政策」一起做。

| 方案 | 做什麼 | 成本 | 要誰簽／裝 | 最晚上線 |
| --- | --- | --- | --- | --- |
| A（建議）｜新版沿用政策 v2 | 另立新程式版本讓 `carryDeadline` 支援 12-31（年報期限由本人給原文）；同時做成「每季簽一份政策、重用同一套程式」，Q1 不必再改碼；新增離線測試與 JC-60 同等級的組裝演練 | 一張工程票約 2～3 個工作天＋獨立審查；一次簽核；維運安裝一次 | 本人簽政策（沿用範圍、寬限日、年報期限原文）；維運安裝新程式與政策檔 | 以「交易所可能 2 月上旬換季」保守估：**2027-01-29 前裝好**；2027 續期 1/4 的 judgment 要先落定，政策才綁得到新 judgment；最晚不能晚於換季日 |
| B｜只用既有程式、每季事故式簽新政策 | 不改碼；缺件發生後才比照 JC-60 簽政策。**對年報無效**（`quarter unsupported`），所以只適用 Q1 | 每次約 5 天（11/14→11/19 的實際長度）＋期間整版停更 | 本人簽、維運安裝 | 不適用年報；Q1 缺件日當天就停 |
| C｜不修，接受停更窗口 | 年報季每天看 `season-readiness` 輸出與交易所資料；一旦停更就走 A | 授課期間地圖可能停更數天到數週 | 本人決定接受 | 無 |
| D｜讓財報缺件不再是 STOP gate | 改 `filings.mjs` 的缺件語意（例如缺件只標示「上季」不擋版） | 動規格 §7 G-DATA-03 語意，要提案→簽核→複審，風險最高 | 本人簽規格變更＋維運安裝 | 同 A |

我的建議：先做 A，且寫成可重用的「每季一份政策」；2027-01-04 續期完成後第一週開票，**2027-01-29 前**裝好。若本人想省事選 C，要接受最壞情況是 2 月至 3 月間出現數日整版停更。

## 6. 下一步（給 Assistant）

1. 主機代跑 `npm test`、`npm run check:frozen`、`npm run test:imap`（本票只在 sandbox 跑過單檔）。
2. 12 月底前把 §5 決策排進 2027 續期之後；順便向維運要國定假日日曆與年報期限原文，補到腳本的 `pending`。
3. 2027-01-15 起每週跑一次 `season-readiness.mjs --date <今天>`，同時看當日交易所三個來源的季別。
