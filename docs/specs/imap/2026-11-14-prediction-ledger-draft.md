現有判斷有兩類主張可直接用既有快照自動核對；v0 先做門檻計算與有效期核對，並在新簽核時事前登錄排名的二十交易日對照實驗。本人目前不用動手；這是供可攜包合併任務評估的設計草案，採用量測口徑與實作另走既有提案、簽核流程。

# 產業地圖「預測帳本」設計草案

日期：2026-11-14（Asia/Taipei）。範圍：JC-42，只有設計與離線數量盤點。沒有新增帳本服務、排程、資料擷取，也沒有修改判斷或計算命中率。

## 1. 先界定「準」指什麼

帳本把主張、事先選定的判定方法與事後觀測綁在一起，回答「這個依據後來有沒有成立」。同一帳本可以收三種紀錄，但統計必須分開：

| `purpose` | 在回答什麼 | 能否進預測命中率 |
| --- | --- | --- |
| `forecast` | 在結果尚未知時，對指定期間、欄位與門檻提出預測 | 可以，限事前簽核且完整登錄的預測 |
| `fact-check` | 已發生的 Q1→Q2 獲利改善，是否符合當時引用資料 | 不可以；這是依據核實 |
| `calculation-check` | 同一核准輸入下，門檻、分級與有效期是否算對 | 不可以；這是機械一致性 |

排名、席位代表**研究優先序**。現行 rubric 明說未作實證勝率校準；它們不等於「未來會漲」，`財.level=1` 也不是「下一季獲利會成長」。不能把 0／0.5／1 翻譯成 0%／50%／100% 信心，也不能把估值空間當作報酬承諾。

因此本草案的排名實驗只是**新提出、待簽核的代理量測**：檢查研究排序與後續代表股相對表現是否有關聯。代理量測就是選一個可觀察的現象當參考，不能據此宣稱產業判斷、投資勝率或因果關係已被驗證。頁面與可攜包一律用「研究依據驗證」，不提供進出場、持倉、停損、交易成本或策略報酬。

## 2. 七類主張盤點

下表的「可寫成預測」指未來能否先訂截止日與機械規則；不代表現在的歷史文字已具備預測契約。各類都不得臨到結算才選比較期間、門檻或公司。

| 類別與既有欄位 | 能否機械判定；合理到期 | 所需資料、現有快照是否具備 | 口徑與限制 |
| --- | --- | --- | --- |
| A 排名／席位：`scores.rank`、`seat`、`representative`、`members` | **有條件可以**。新增事前契約：代表股未來 20 交易日的還原報酬減所屬市場含息報酬是否 > 0；60 日另立次要實驗 | `market.stocks[].windows[20].totalReturnPct`、`ownBenchmark` 與 `benchmarks[market][20].totalReturnPct` 已有；5／20／60 日都是**向後**窗口，只能選起訖恰好相符的到期快照 | 目前席位是絕對門檻，並非前幾名保證領先。不能把所有 `none` 解讀為看空；同分不硬拆。代表股驗證不能外推整個產業，成員籃子權重現未定 |
| B 四因子：`factors.轉/缺/漲/財.{level,reason,sources}` | **部分可形式化，現不能全自動**。`財`原判斷是已知季報核實；未來 Q3 營業利益 > Q2 必須另外明說，截止日為該季公告期限加固定資料寬限。轉型、缺貨、產品漲價需具名產品、數量／價格及同規格期間 | 月營收、同口徑單季營業利益；金融業須淨收益與本期淨利。**filings/v1 沒留下這些數值，但已抓的原始綜合損益表有累計營業利益、金融淨收益／淨利，能零新增擷取轉接**；月營收另缺，market 股價不能驗產品漲價 | 一般公司比較營業利益金額；金融業兩項都改善才成立。累計金額須減前季累計才能比單季。零分可能是待驗、缺資料或不適用，不能算負向預測；營收上升不能代證轉型、缺貨或獲利改善 |
| C 催化：`event`、`dated`、`profitLink`、`reason` | **需先結構化**。例如「指定產品於 Q4 量產」和「指定季度增加多少營業利益」分成兩筆，事件按窗口末日結算，獲利按對應財報結算 | 公司／MOPS 公告的日期、產品或許可證事件碼、獲利數值；兩個現有快照均無此事件結果。`profitLink` 是傳導證據，不是已實現利潤 | 「未找到事件」不是預測事件不會發生。`validUntil=12/31` 是證據有效期，不能直接當量產承諾日；事件成立也不能證明事件造成股價上漲 |
| D EPS／BVPS 與條件模型：`valuation.eps`、`bvps`、`method` | **同口徑才能**。先鎖期初、期末、基本／稀釋、股數、歸母／本業及容許誤差；財報到齊後結算。2026H2–2027H1 情境最早等 2027Q2 資料完整 | 各季 EPS、淨利、股數、權益及還原橋；filings 只有 `periodEnd`，**沒有 EPS／BVPS**。模型原件可做事實追溯，不能當實際結果 | `eps.periodEnd=2026-06-30` 是舊財報基準，不是 forward EPS 實現截止日。normalized／core-same-window 不能直接對法定 EPS；模型情境未被選為預測時只列假設 |
| E 倍數、PB 錨與假設：`multiple`、`quality`、`pb.mode`、peer、conditional assumptions | **多數不是客觀對錯題**。可核實「某日具名來源給同窗 15 倍」；若另預測未來 PE 落在某範圍，須先定同窗盈利口徑、範圍及日期 | market 有價格，沒有實際同窗 EPS／BVPS；具名倍數來源不在兩快照內。peer-price PB 的每日價格已可重算，但合理性仍是判斷 | `anchored` 表示來源品質，不代表比 `research` 更容易命中。市場給的倍數不能證明研究選倍數是對的；不以股價到達合理價當倍數驗證 |
| F 門檻與估值算式：`fairValue`、`upsidePct`、`thresholds`、`rankingSensitivity` | **現在即可核對**，當日或重播時。核對 `F/(1+t)`、精確等號分級與單一變動的並列／落後；它是計算主張，沒有未來事件期限 | 核准 judgment＋rubric、market.close、assembled 的精確分數與門檻；PB peer 價格亦須同日。既有資料足夠，有缺值則無法判定 | 不能把「價格高於門檻會降分」偷換成「價格會到門檻」。v2 負空間扣分也須依實際 rubric，不能只驗正空間四級 |
| G 有效期／新季報：`validUntil`、`expiry.expired`、`epsWindowStale` | **現在即可核對**，每天。`evaluationDate > validUntil` 才過期；新季報期末 > EPS 基準期末才判窗口待更新 | judgment 所有必要來源有效期、filings 的期別及 evaluationDate 已有；期別不明即無法判定，不能當沒新財報 | 這能驗陳舊依據是否被看見，不能驗準確度。父有效期與必要來源取最早者；過期不能回頭刪掉原預測或改算不中 |

直接可自動核對的是 F、G 兩類。A 在**量測方法先獲簽核、未來快照被保留**後可用零新增擷取自動結算；B–E 要補契約或資料，不假裝已支援。

### 2.1 現況欄位與資料缺口的證據

- 規格 §4.2 原先描述月營收與季報，但本工作樹的 `schema/filings-v1.schema.json`、`pipeline/filings.mjs:19–46` 實際只輸出 `code/market/periodEnd/period/sourceAsOf/source/epsWindowStale`。三個來源是官方**綜合損益表**，原始回應有累計營收、營業利益、淨利與基本 EPS；金融表另有淨收益。缺口在轉換時沒留下數值，不能說來源沒有數值。`pipeline/raw-store.mjs:22–36` 已按 SHA 保存不可覆寫原始回應；`archive/legacy-929/raw-new/source-manifest.json` 及三份 income JSON 可核對欄位與累計口徑。單季金額須本期年初累計減前期年初累計，必須保留上期原件。月營收沒有包含在這三表；歷史 archive 有月營收原件，也不代表日常 filings 已供給月營收。
- `pipeline/market-ingest.mjs:442–473` 輸出股票與 TWSE／TPEx 的 5／20／60 日窗口及還原基礎；`pipeline/assemble.mjs:59–125` 輸出分數、排名、席位、精確門檻、到期及歸因。現行引擎輸出沒有 `predictionId`、預測目標或信心機率。
- `pipeline/run-live.mjs:191–205` 把 market 存於 `runs/market.json`，並在 `calculations/<releaseId>/inputs.json` 保存輸入（包含 filings）；前者是可更新的工作檔。帳本必須綁後者的不可覆寫 bytes 與雜湊，不能只記「最新 market.json」。本票沒有讀執行環境資料或正式快照。
- `research/rubric/2026-09-27-legacy929.json` 的財務期間仍是 2026Q1→Q2；新包 c 僅改為負空間規則版本，沒有把財的觀察期間改成 Q3。

### 2.2 新資料的明確成本

v0 對帳程序的外部網路能力為零：**新增 FinMind 0 次、其他外部資料源 0 次、AI 0 次**，只讀機械層已接受的完整快照。現行 `marketRequestPlan` 的冷快取計畫是 16 個 FinMind 資料請求（5 個端點日期×價格／還原價共 10，事件 2，兩市場基準×價格／含息共 4）；另有額度查詢與重試，不能把 20 次硬上限減 16 當可用額度。帳本不改預算、重試與停更閘門。

若後續要做 B／D，提案應列以下**規畫成本，不是本次呼叫或已驗證 API 能力**：

| 缺項 | 建議供給方式與增量上限 | 未滿足時 |
| --- | --- | --- |
| 月營收與上年同月比較 | 先保存／轉接已抓的官方市場總表；若目前沒抓，上市、上櫃各一表，規畫每日 2 次官方請求，FinMind +0。需另驗公開端點、欄位、日期與市場覆蓋 | 營收主張 `undetermined: missing_metric` |
| 一般公司營業利益、金融淨收益與淨利、基本 EPS | 已保存的綜合損益表原件可作純轉接，**FinMind +0、官方 +0**。金額以同年同口徑累計相減得單季，Q1 直接用本期；跨年／重編須明確配對。基本 EPS 雖有欄位，不能把累計 EPS 當單季；股數變動時也不能無條件相減，要補相同盈利與加權股數口徑 | 先核原始 hash、幣別、單位、合併／個體、期別及上期原件留存；缺上期不得用最新值冒充。原件齊全即可零擷取核對財因子，EPS 不同口徑另列缺口 |
| BVPS、股數、稀釋及正常化／本業 EPS 橋 | 損益表不足的欄位才另案用公司 XBRL：若 20 代表股均需當期／前期，首次最多 40 份，之後新期最多 20 份官方原件；實際只抓缺項公司。這是規畫上限，不能挪用 FinMind 日上限 | 不保證現有 raw 含全部估值模型所需數字；未核准補件則 undetermined |
| 產品漲價／缺貨／許可／量產／獲利傳導 | 尚無共同結構化 feed，來源量未知；先限核准人工結構化證據，每件具名來源與內容 hash，日常對帳仍純機械 | 不以每日 AI 閱讀新聞補答案，不承諾自動驗證 |

若官方替代資料拿不到、必須增加 FinMind 方案，須另報資料集、每日期／公司請求數、快取與重試後總數；超過既有硬上限就不採用。此草案不批准新擷取。

## 3. 帳本格式

同名 JSON 檔提供 `imap.prediction/v1` 與 `imap.reconciliation/v1` 的結構草案。它只供下一張實作票使用，沒有接進現有 validator。JSON Schema 驗物件形狀；以下跨欄位、來源、時序與統計規則仍須實作者驗證。

### 3.1 預測 `imap.prediction/v1`

一筆代表一個不可事後修改的問題。歷史核實與公式核對也沿用同格式，但 `purpose` 必須分流。

| 欄位（除註明外均必填） | 意義與約束 |
| --- | --- |
| `schema`, `id`, `createdAt`, `registeredAt` | 產生與成功登錄時間分開，RFC3339 含時區。先做下述 claimKey／活動窗口去重，再產生 `id=sha256(claimKey＋baselineDate＋targetDate＋measurementApprovalSha256)`；來源包、標題與批准 bytes 不參與預測身分，保留於 source／採用連結。canonicalization 版本由 `rule.version` 鎖定 |
| `source` | `bundleId/bundleSha256/rubricSha256/approvalSha256/approvalDecidedAt/adoptionReceiptSha256/measurementContextSha256`；SHA 均為原件 bytes SHA256，不能用 commit SHA 冒充。measurementContext 綁登錄時已接受的 assembled、行情與完整排序／席位，沒有此上下文不能登錄排名實驗；adoptionReceipt 只有 historical-shadow 可為 null。`lineageSha256[]` 保留基礎與中間判斷包；c 的批准範圍只有 rubricVersion，須沿 basedOn 驗 a／b 及原有授權鏈，不能說 c 一份簽核批准全部新預測 |
| `measurementApprovalSha256` | **另行核准的量測契約**之 SHA。原 judgment 的採用不能自動授權對它新增「會漲」解讀；採用與量測授權均齊才有 forecast。新目標、規則、信心的變更也須提案與有效簽核 |
| `purpose`, `family`, `subject` | 三種用途；A–G 類別；方向 ID、代表股 code、因子（可為 null）。固定當時身分，不用今天名單回寫昨天 |
| `evaluationRole` | `primary/comparison/diagnostic/historical-shadow`；排名優先研究席才標 primary，其他席位 comparison，F／G 為 diagnostic；影子回填一律 historical-shadow。計算主指標必須按此欄篩選，不能把全體代表股混成優先席命中率 |
| `window` | `baselineDate/targetDate/dueAt/settleBy/periodStart/periodEnd/horizonSessions/calendarSha256`；不適用者明確 null。`dueAt` 是最早結算時點，`settleBy` 是資料等候上限，不得等看到結果再延長。2027 日曆未核准就不編造交易日 |
| `dataSelector` | 快照 schema、固定 metric、基準市場與會計／單位口徑 `basis`；只能選白名單欄位，不能接受程式碼、SQL、任意網址或外部 fetch |
| `rule` | `id/version/sha256/operator/rhs/tolerance/parameters`。例如 `relative-return-20d/v1`、`threshold-identity/v1`、`expiry-inclusive/v1`；參數字典見下節，禁止自訂可執行 expression。十進位字串／有理數作精確比較，顯示進位不回流 |
| `confidence` | 真正事前信心 0–1 或 null；需要可回查的簽核依據。沒有信心就 null，只算命中率，不算校準；不由因子分數推算 |
| `claimKey`, `clusterKey`, `cohortKey`, `independenceKey`, `backfill` | claimKey 是主張語意 hash；clusterKey 是共同目標窗口 hash，跨公司共用；cohortKey 是來源版本批次。independenceKey 只作同一主張與窗口的列去重，**不拿列數當獨立樣本 n**。backfill 為 `none/historical-shadow`，影子回填永遠排除正式準確度；完整算法見下文 |

**時間順序**：forecast 的 `registeredAt` 必須不早於 `approvalDecidedAt`，且早於 `baselineDate` 的開盤及目標事件結果可知時點。只靠舊 `observedAt` 或 retroactive `validFrom` 不足證明事前；缺採用時間收據就不能進正式指標。登錄後由對帳觀測補上 baseline 快照的 hash，不修改原預測。

`parameters` 依 rule ID 固定白名單：排名規則只有 `horizonSessions=20`、`benchmarkPolicy=own-market`、`returnBasis=provider-adjusted-vs-official-total-return-index`；門檻規則只有 `valuationInputSha256` 與 `rubricVersion`；到期規則只有 `subjectPath` 與 `validUntil`。F／G 的 eq 是把獨立重算值與凍結 assembled 的對應欄位比較（有效期布林使用字串 true/false），不是檢查價格有沒有碰到某值；rhs/tolerance 為 null，規則鎖定精確同值。未支援 ID、額外參數或 hash 不符列 `unsupported_rule`，不得執行。JSON 目前只開 A／F／G 的 v0 規則；其餘 family 是預留分類，B–E 直接驗證與 60 日規則待後續擴充契約，不能用開放參數偷接。

**語意鍵與登錄算法**：`claimKey=sha256(family＋subject＋purpose＋ruleSha256＋confidence＋相關判斷輸入)`。A 的相關判斷輸入固定為因子等級、催化判斷、估值方法及 EPS／BVPS／倍數組成、rubricSha256、代表股、市場與名單；實際排名／席位凍結於 measurementContext，**不參與語意鍵**，避免只有股價變動也被當成研究變更。標題、採用日期、來源包 hash、measurementContext hash 與市場價格均不入鍵。採用事件到達時先查 claimKey：若語意相同且有尚未結束窗口的 forecast，只追加不可改寫 adoption-link，**不重設 baseline／target、不產生新 id**；語意實質改變才另登新版本並標重疊。若同語意的窗口已結束，有新有效採用事件才可登下一期，不因每天更新自動增筆；原量測契約須先允許這種固定再觀測方式。

`clusterKey=sha256(family＋ruleSha256＋horizon＋basis＋baselineDate＋targetDate)`，不含公司、方向、判斷包，故同窗口各公司及新舊版共用一 cluster；`independenceKey=sha256(claimKey＋baselineDate＋targetDate)`。即使語意變更而有重疊新列，也不因多一個 claimKey 就增加 n。後續直接財務目標以 periodStart／periodEnd 代替行情窗口，同一目標季各公司共用 cluster。

### 3.2 對帳 `imap.reconciliation/v1`

| 欄位 | 意義 |
| --- | --- |
| `id`, `predictionId`, `predictionSha256` | 綁原預測 bytes；對帳 ID 由預測 hash、asOfDate、輸入 hashes、rule hash 與結果產生，相同輸入重跑不新增結果 |
| `createdAt`, `asOfDate`, `phase` | 執行時間、資料截點、`pending/final/amended`；未到期是 pending、`result=null`，不冒充無法判定 |
| `result` | final／amended 只能 `hit`（中）、`miss`（不中）、`undetermined`（無法判定）。中／不中表示預先指定的判定式成立／不成立，並非交易盈虧 |
| `observations[]` | 每個 baseline／target／財報來源的 `snapshotSchema/snapshotSha256/rawSha256[]/dataDate/availableAt/metric/value/basis`，nullable 數值不補零。快照 hash 指實際凍結 bytes，另核 raw 來源鏈；不能拿今日重編資料冒充當時版本 |
| `ruleSha256`, `reasonCodes[]` | 同原契約規則。例：`missing_snapshot/missing_metric/stale_snapshot/ambiguous_period/missing_baseline/identity_change/unsupported_rule/incomplete_window/calendar_unavailable/source_revision/awaiting_data` |
| `supersedes`, `runReceiptSha256` | 首次為 null；資料更正時追加 amended，連前結果 hash、原因及新來源。保留首次判定與重編結果兩套彙總，不靜默改命中率 |

`pending` 只能 result=null；已到期但尚在寬限內、缺資料者仍 pending 並記 `awaiting_data`。到 `settleBy` 尚不齊，必須 final undetermined。補來的資料只能追加 amended，不刪原無法判定；授權撤回另記採用狀態，不抹掉歷史已知結果。

### 3.3 A 類排名代理量測的凍結規則

1. 每個新採用且量測契約有效的包，固定當次全體代表股、分數、競賽排名與席位，以及當時市場；逐方向先跑 claimKey／活動窗口去重，符合新登條件才建立 20 日觀測。分數或席位沒有方向性的列只作比較母體，不假稱看空預測。主指標事前指定為優先研究席代表股的正相對表現比例，先在共同窗口內計算、再按窗口等權平均；沒有優先席就 n=0。其餘席位只列對照分組。
2. baseline 是登錄日期**之後第一個交易日收盤**；到期為 baseline 之後第 20 個交易日收盤，完整日版到齊才計算。只能使用 target 快照中 `windows[20].start == baselineDate` 且 `end == targetDate` 的股票、所屬市場含息基準；不是拿今天向後 20 日湊過去的任意起點。20 日為主窗口，60 日另列，不能挑較好的一個。
3. 觀測 `excessPct = stock.totalReturnPct − benchmark.totalReturnPct`，按已封存快照的小數精度作比較，`>0` 是中、`<=0` 是不中，數值相等不算成功。這是**兩種既有還原／含息口徑的代理比較**，不是已證明完全等價的可投資總報酬。兩個基礎值與 basis 均展示；資料供應商口徑或精度改版即分開 cohort。
4. 排序相關另列 Spearman 等級相關係數，對同分取平均名次，不替同分指定勝負。這不是命中率，也不直接歸因個別因子。代表股調整、轉板造成 ownBenchmark 變動、停牌缺端點、下市、還原資料缺漏，一律依原身分追到到期；無可比資料列 undetermined，不能把失敗公司刪出母體。
5. 倍數／EPS 因子影響排序，但市場相對表現不能告訴我們哪個因子準。分因子命中率只接受 B／C／D 類具有直接目標的 forecast；不把同一個股價結果重複分配給四因子。

## 4. 採用登錄與每日對帳流程

```mermaid
flowchart TD
  A[既有提案與簽核通過] --> B[核對採用收據與量測契約 SHA]
  B --> C[登錄不可改寫的預測及覆蓋清單]
  D[每日機械層完成或失敗收據] --> E[唯讀檢查完整快照與來源 SHA]
  C --> F[依固定時間與規則對帳]
  E --> F
  F --> G[追加結果與每日盲點投影]
  G --> H[可攜包唯讀讀取]
  H --> I[有疑問只提出 imap.proposal/v1]
  I --> A
```

1. **登錄事件**：以判斷包正式被簽核採用的事件為入口，不以 preview、branch commit 或頁面發布代替。驗 `checkApproval` 原有鏈，再驗量測契約。每個欄位都產生「已登錄／非預測／缺契約／缺資料」覆蓋紀錄；沒有可執行預測也要留下零筆原因，避免漏登悄悄消失。新帳本的 outbox 是持久待辦佇列：與採用事件綁定，成功登錄前可重試；不能因故障少記容易失敗的主張。
2. **去重與延續**：依 §3.1 算法先查 claimKey，再決定是否建立窗口及 id；標題／簽核日期修改時，已有未結束同語意窗口便追加 adoption-link，不以新採用日期推移目標。純行情每日更新不觸發登錄；語意不變且窗口結束後，僅在另有新採用事件及原契約允許再觀測時開下一期。有實質修訂則保留原件、另立新版本並標重疊；n 一律按 §5 的不重疊 cluster 算，不能用新版取代為由撤銷不中的舊預測。
3. **執行順序**：機械層結束後讀成功／失敗收據。只有 scope=`full`、當日且既有資料閘門通過的快照能結算；盤後早版、舊 full 附在早版內、fixture、preview、測試回應不得冒充新完整觀測。帳本失敗不修改 current 或原發布規則；它另產生「量測中斷」狀態，不能回報今天無盲點。
4. **到期與停更**：以 Asia/Taipei 日曆逐日掃描，不靠「有交易才跑」決定證據過期。無交易日仍生成一份盲點報告；不用補抓。每日機械層未啟動時，帳本自身的每日檢查讀最後 run receipt，報 `pipeline_stopped`。這是後續實作的獨立每日觸發要求，不宣稱現在已有此排程。
5. **等待政策**：行情 dueAt 為到期日收盤，settleBy 固定為下一交易日 19:30（沿用 full-market 截止時間）；季報為契約指定公開期限後 7 個日曆日。資料公布晚不判不中；超寬限判無法判定。若公開期限或休市更正，追加日曆修訂事件與新舊映射，不回頭挑對自己有利的結算日。
6. **原子與復原**：prediction、reconciliation、daily summary 用內容 hash＋只新增紀錄保存；日索引僅在檔案落盤後原子切換。中斷重跑以去重鍵補齊，範圍鎖避免同日重複結算；修正報告可重算但原事件永留。新版本與舊版本並存，不覆寫原件。

## 5. 指標、校準與退化警示

### 5.1 分母先固定

- 以**預先指定的 targetDate 落入視窗**為 cohort，並附報告 asOfDate。近 90／180 個日曆日報覆蓋與件數；主要準確度視窗為近 730 日，另列自契約啟用以來累計。因為 20 日不重疊 cluster 在 90／180 日通常湊不到十個，短視窗應保持 insufficient_n，不能為了出結果縮小獨立性要求。20／60 交易日分開；不能用完成日挪走遲到案例。
- 分方向、因子、主張類型、規則版本、判斷包 lineage、期別、資料 basis 報原始 `registered/pending/hit/miss/undetermined` 件數。**n 只代表下述合格、不重疊 cluster 的數量**；不再用 hit+miss 作 n。每個合格 cluster 的命中比例為該群原定納入列的 hit/(hit+miss)，群組命中率為各 cluster 比例的等權平均；每方向每窗口只有一列時才退化成一般命中率。無法判定比例仍按原始結案件數 `undetermined/(hit+miss+undetermined)`，另報 pending 與登錄覆蓋率。
- F／G 的計算一致率、歷史 fact-check 一致率、影子重播、排名相關係數與真正 forecast 命中率各自成表，不相加。不提供一個混合總分宣稱地圖越來越準。
- **唯一的 n 算法**：先按固定查詢分組（方向／因子／版本等）及 clusterKey 歸群；原定納入該群的列須全部 final/amended 且可判中或不中，否則該 cluster 僅報缺漏，不進 n。每方向同一 cluster 若因修訂有多列，只用 baseline 開盤前最後已登錄的版本作主統計，舊列保留並另列修訂敏感度，不事後挑贏家。將合格群按 targetDate、baselineDate、clusterKey 升冪排序，貪婪保留第一群；其後僅在 baselineDate **嚴格晚於**上一保留群的 targetDate 才保留。n＝保留群數，同窗口二十家公司也只算一群；交疊新版本不額外增加 n。這是保守的共同市場窗口單位，不聲稱已證明群與群統計獨立。

**n<10 不下結論**：每個方向／因子子群及新版、舊版比較的兩側，都檢查獨立案例數；不足時只顯示件數、資料覆蓋和 `insufficient_n`，不下「變準／退化」結論，不發準確度退化警示。十例只是本票採用的最低描述門檻，並非統計顯著或保證。

最早能下第一個描述結論的容量估計：A 類若從首個 baseline 起，每次窗口結束都有新有效採用事件，且資料全齊，十個不重疊 20 日窗口最早需 `20＋9×21＝209` 個後續交易日，含首個 baseline 共 210 個交易日，約十至十一個月；沒有再採用或出現缺漏就更久。現有日曆只涵蓋 2026，**不給假精確的 2027 日期**。未來財務類若同季度為一 cluster，十季約二年半；不能把一季二十檔說成二十個獨立案例。

引用界線：任務以「研究最終設計 §4.2」稱此原則；本 repo 的 `docs/specs/imap/improvement/2026-11-14-match1-diagnosis.md`「成本與較省的下一步」記錄，研究固定版 `ea85b76` 的 §4.2 是角色與次數，§6 才是十個獨立案例。本票不跨 repo 讀取或替 RS-19／RS-20 定案，直接把任務要求明文列成本帳本規則，不把該節號當已驗證原文。

### 5.2 信心校準

校準是在問「事前說七成把握的事情，後來是否約七成成立」。只收 confidence 非 null 的正式 forecast；事後補機率不收。固定五箱 `[0,.2),[.2,.4),[.4,.6),[.6,.8),[.8,1]`，每箱沿用同一合格、不重疊 cluster 選法；先在群內算平均 confidence、命中比例及 `mean((p-y)^2)`，再跨群等權平均（最後一項是 Brier score，越小越好），y 為判定式是否成立的 0／1。每箱 n<10 就只列件數；無法判定與 pending 列排除數，不默默刪除。不同 target／rule／basis 不合併；舊資料沒有機率，校準結果為不可用，不能以等級代填。

### 5.3 退化警示草案

以下是**待採用的提醒門檻**，不會自動改分、回滾或拒絕發布：

| 條件 | 提醒與限制 |
| --- | --- |
| 同類、同 horizon／basis／規則，新版命中率比舊版低至少 10 個百分點；兩側各獨立 n≥10；連續兩個週結算日成立且第二次有新到期案例 | `possible_degradation`，附 hit/miss/n、版本與目標期間。只有相同未來目標可成對比較才叫版本對照；若是不同市場時段，只標「跨期下降，原因未明」 |
| 同條件有機率的預測，新版 Brier 比舊版高至少 0.05，兩側 n≥10，且同樣跨兩次週結算有新案例 | 校準可能退化；與命中率分開，不能拿降低自信掩飾沒有改善判斷 |
| 無法判定比例 >20%，已過 settleBy 至少 10 筆；或登錄、來源 hash、排程中斷 | 資料品質／覆蓋警示，**不叫準確度退化**；即使樣本少，hash 破損與停更仍應報事實 |

不能直接拿 a→b→c 的同一批歷史主張當新版三次勝負。需要版本對照時，在新版本開始前凍結一個共同、未來的目標清單；舊規則只讀影子輸出不改舊判斷，並標 `shadow-control`。同目標成對比較與正式歷史 cohort 分開；若新舊規則定義不同、缺舊版本事前預測或只剩事後選樣，就報 `not_comparable`。每次改判定規則都升版，門檻不得為了消警示臨時調低。

## 6. 每日盲點清單

每日報告即使沒有到期預測也要產生。它包括 `asOfDate/generatedAt/lastSuccessfulFullRunAt/reportStatus/coverage`、來源輸入 hashes 與下列項目；報告過期本身也可被可攜包識別，不能「沒有讀到」解釋成零問題。

| 每日項目 | 分母與呈現 |
| --- | --- |
| `unregistered_claims`、`missing_contract`、`missing_metric` | 按採用包全體方向／欄位統計，列未支援 B–E 的具體資料，不能只看已登錄表 |
| 因子／催化／估值／必要來源過期、財務觀察期間落後、EPS 窗口過時 | 列 subject、欄位、validUntil、差幾天、filings 最新期別；未知日期與未公布分開。有效期含當日 |
| `pipeline_stopped`、`stale_snapshot`、`early_only`、`ledger_failed` | 列最後成功 full 日期、原失敗原因及逾期時間；不啟動／修復正式排程 |
| `pending_overdue`、`undetermined` 及其比例 | 固定 target cohort，分 missing snapshot／會計口徑／身分改變／資料延遲等原因；停牌、下市不從分母消失 |
| `insufficient_n`、缺 confidence、cohort 不可比 | 報筆數、獨立案例數與不能作的結論；不拿其他方向湊滿十筆 |
| `source_revision`、簽核鏈／hash／登錄缺口 | 列內部識別與處理狀態；保留首次、修正版結果與覆蓋變化，防資料重編造成假改善 |

## 7. 與既有權限及可攜包的關係

帳本對機械層、判斷層和封存原件都是唯讀；它只寫自己的量測紀錄。**IMAP-R003、規格 §4.5 的提案→簽核不變**。AI 看見不中、缺資料或退化提醒，只能提出 `imap.proposal/v1`；不得自動改 `level`、EPS、倍數、成員、代表股、席位規則或到期日。代表股、方向／成員與規則仍走本人專屬裁示；不能拿本草案當授權。

給 claude.ai／ChatGPT 的是**明列欄位的唯讀投影**，不是整份研究目錄打包。可攜包不直接回寫帳本，也不持有發布權：

| 可放（需最小化與檢查） | 不可放 |
| --- | --- |
| prediction/reconciliation 的 opaque ID、purpose、方向與股票 code、factor、公開可描述的目標／期間／規則、事前 confidence、結果、原因碼 | judgment、approval、研究模型與 archive 原件 bytes；完整 reason/source 物件、internalRef、本機路徑、raw 回應、作者對話原話 |
| 判斷包／規則／量測契約的 hash 與版本；來源公開資料日期、通過公開投影檢查的 https 引用；asOfDate／availableAt | 金鑰、token、cookie、憑證檔、帶認證 query 的 URL；本人交易、持倉及個人活動；考題答案、暗測試、grader 私有資料 |
| 分組件數、獨立 n、可展示的命中率／校準與不足原因、每日盲點、來源修訂與報告過期狀態 | 自由文字整段複製、未核准的私人來源、可執行 rule.expression、寫入／採用／發布操作能力 |

projection 採欄位 allowlist，未知欄位不輸出；公開網址去除秘密與非核准 query，文字另做敏感來源及答案 canary 檢查。原件 hash 只是可追溯指紋，不是下載位置；對外連結不可指向私有來源。雲端修改以提案 ID、目標 source SHA、欄位 from/to 及可公開證據送回原簽核路線，重複／過時 base 拒收，兩平台不能各自變成 canonical。

### 7.1 儲存與讀取

**正本仍是 git 裡已簽核的判斷檔；SQLite（或既有 DB）只作可重建的查詢層。**帳本與對帳結果由單一 writer 寫入 DB：採用接收、預測登錄、機械結算共用一條受控寫入佇列與交易，其他程序只讀。資料表至少分開 adoption、prediction、reconciliation、daily-blindspot，以 ID／SHA 唯一鍵去重；原始事件只追加，更正以 supersedes 接回舊版本，summary／索引可刪後重算。第 4 節的只新增與原子索引是資料語意，不要求多個 AI 各自維護一堆 JSON 檔。

重建從 git 簽核正本及其明確引用的不可變輸入開始：判斷／規則／批准、量測契約、採用與登錄時間收據、各期完整快照、原始對帳／更正事件均需按 hash 保存；**只有 judgment 檔不能重建歷史行情、當時信心及真正登錄時間**。DB 不得成為這些不可重得事實的唯一副本。後續實作應把非秘密的量測事件納入受版本管理的 manifest 與備份，快照維持既有封存引用；缺任一來源就報無法完整重建，不以今天資料補造歷史。此處只設計儲存關係，本票不建 DB、不搬資料、不新增備份作業。

多個 AI 不直接寫 git 正本、資料庫或共享檔案，只經受控 API 送 `imap.proposal/v1`（含 base SHA、欄位 from/to、提案 ID）；仍由既有簽核入口採用後才輪到單一 writer 更新查詢層。讀取 API 與提案 API 分權，桌面 AI 沒有任意 SQL、檔案路徑或資料庫寫入能力。可攜包可離線帶走相同白名單投影，但不夾帶 DB 或研究原件。

桌面版 AI 優先**用 ID 精確查詢回小答案**：例如 directionId、股票 code＋判斷欄位、predictionId，並可指定 bundleSha256／asOfDate；回覆只含該主張、結果、必要公開證據指紋與盲點。預設不超過 5 筆、超過則回游標分頁，缺 ID 先回索引選項，不退回整頁。語意搜尋只查**已通過 §7 投影白名單的研究摘要文字**，不得索引整個 research/；明確排除 owner-rulings、reviews、archive、原件、交易、考題答案與暗測試。語料在建索引前、回傳精簡段落與 ID 時均做同一白名單／canary 檢查，再用 ID 讀結構化事實，不能以語意相似度替代精確金額、日期或結算。

語意索引若用 embedding（把文字轉成向量以比對意思），預設只在本機對核准投影預建；外部供應商須另案核准，絕不傳白名單以外文字。這是**可選讀取端功能**，不在每日登錄／機械對帳的執行路徑；每日帳本 AI 0 次的承諾不包含另案的索引建置／語意查詢，其模型、tokens 與成本須另外列帳，目前未知。v0 即使完全不啟用語意索引，ID 查詢仍可用。

token 影響是**容量估計，尚未量測**：假設一次整頁／多檔讀取回 12,000 tokens，ID 查詢只回 300–800 tokens，則單次回覆少約 93%–98%；若原本已只讀 800 tokens，則不能套用此降幅。SQLite 本身不省模型 tokens，省的是 API 裁切與避免重讀；工具說明、提問、歷史上下文及多次查詢仍另計。下一張實作票應記同題完整讀取與 ID 查詢的實際輸入／輸出 tokens、查詢次數、延遲與漏答率，沒有實測前不宣稱成本已下降。

## 8. 歷史回填數量試算（只算數量與可行性）

截點為 **2026-11-14**；只讀本工作樹，未取正式機／測試機／外部資料。基底 commit 為 `82376fc16024db93acbfdb5adb85622f4d0d1e09`。盤點口徑與重跑程式如下，**沒有判斷任何一筆中或不中**。

### 8.1 盤點結果

| 範圍／單位 | 數量 | 可以回填什麼，不能聲稱什麼 |
| --- | --- | --- |
| `research/legacy-929/MANIFEST.json` 所列歷史判斷原件 | 91 檔 | 這是文件數，不是 91 個獨立預測。選用其中 `pipeline/direction-score-inputs.json` 的 20 方向作結構盤點，不窮舉每份自由文字裡的所有假設 |
| 十月 judgment 檔 | 4 包×20 方向＝80 方向列 | legacy929→a（標題）→b（18 個 EPS 基準期末）→c（rubricVersion）；不能當 80 個獨立案例 |
| legacy 輸入＋四包合計 | 100 方向列，代表股聯集 20 檔 | 是來源覆蓋，不代表 100 個可結算預測；舊輸入與已採用重現版部分因子不同，不機械混成同一版本 |
| 取最新 c 的四因子 | 80 個因子欄位，其中正等級 39，財 19 正／1 零 | 財的 20 筆可列歷史依據核實候選，原期間 Q1→Q2 已結束；不是 20 筆未來預測。原件覆蓋與同口徑數值仍須逐筆核對，本票沒做命中判定 |
| c 催化有 event=true | 9 個方向（其中 profitLink=true 4） | 9 筆可結構化的事件候選，Q4 尚未結束；不能直接把有效期當事件截止日，三個 boolean 也不算三個獨立預測 |
| c 估值輸入 | PE 16、PB 1、conditional 2、none 1 | 有估值的 19 方向可做計算核對；EPS 輸入共 18，其中明寫 2026H2–2027H1-scenario 6，four-quarter 10、normalized 1、core-same-window 1。6 個情境窗口尚未結束，其餘不能用 2026-06-30 當預測實現期 |
| c 因子／估值 validUntil | 因子 80、估值 20 均為 2026-11-14 | 有效期**含當日**，在此截點過期數為 0，11/15 才過期；這不是預測到期或命中結果。20 催化皆 12/31 到期 |
| 可直接回填且列入正式準確度的 forecast | **0 筆；已到期可正式對帳 0 筆** | 四包均沒有事前目標、判定規則與登錄收據；不能在 11/14 回頭創造當時預測。不是說歷史沒有價值，而是不能把事後規則算成預測能力 |

批准紀錄有 5 份：a 與 b 各一份日期修訂及原版，c 一份。日期修訂有 supersedes，不能當新採用兩次。這裡只數檔案與欄位；未對每一歷史批准重做整條程序驗真，不把「status=adopted」直接當完整簽核通過。

### 8.2 如果只做歷史影子重播，容量有多少

為測新管線，可**事後指定、明確排除正式指標**的兩個來源批次：legacy 以 manifest 的 frozenFor=9/29 作假定登錄日（不是 price_date=9/18），十月以最後 c 的決定日 10/09 作假定登錄日。兩者都沒有本帳本的事前登錄證明。

| 影子批次 | 假定 baseline | 二十交易日到期／候選觀測數 | 六十日 |
| --- | --- | --- | --- |
| legacy 20 方向 | 2026-09-30 | 2026-11-02／20 筆 | 2026-12-29，尚未到期 |
| 十月 c 20 方向 | 2026-10-12 | 2026-11-11／20 筆 | 超出現有 2026 日曆，**不推算 2027 到期日** |

所以影子重播容量為 **40 筆二十日觀測，按日曆都已到期；已證明有合格到期快照可結算仍為 0 筆**。它們是同一 20 檔的兩個批次，不能稱四十個獨立案例，也不是優先席命中筆數。本票未讀執行根目錄，不能聲稱正式機沒有資料。所盤點 `archive/legacy-929/raw/price-*.meta.json` 有 62 個日期，最晚 9/16，單憑這批封存不能結算上述 11 月端點；另有零散舊報價也不能冒充當時 full 快照。若後續有原本保存的 calculations 輸入，先驗 hash、20 日 start/end 與 basis 再納入影子重播，**不額外抓歷史行情**。

以上 40、20、9、19、6 是不同用途／重疊欄位的盤點數，不相加成總預測數。本票沒有把舊排名套成新規則、沒有寫帳本、沒有改任何判斷檔。

### 8.3 可重跑的輕量盤點

在 repo 根目錄執行，只用 Python 標準函式庫，讀固定檔案、不連網、不解壓全 archive：

```python
import collections, datetime as dt, hashlib, json
from pathlib import Path
p = Path('lecture/新手投資講座/industry-map')
load = lambda f: json.loads(f.read_text())
files = sorted((p / 'research/judgment').glob('*.json'))
legacy = load(p / 'research/legacy-929/pipeline/direction-score-inputs.json')
bundles = [load(f) for f in files]
rows = load(p / 'research/judgment/2026-10-09-c.json')['directions']
print('legacy files', len(load(p/'research/legacy-929/MANIFEST.json')['files']))
print('legacy rows / Oct rows', len(legacy['directions']), sum(len(b['directions']) for b in bundles))
print('representatives', len({d['representative']['code'] for b in [legacy]+bundles for d in b['directions']}))
print('methods', dict(collections.Counter(d['valuation']['method'] for d in rows)))
print('eps windows', dict(collections.Counter(d['valuation'].get('eps', {}).get('window', 'no-eps') for d in rows)))
print('factors / positive', sum(len(d['factors']) for d in rows), sum(v['level'] > 0 for d in rows for v in d['factors'].values()))
print('financial levels', dict(collections.Counter(d['factors']['財']['level'] for d in rows)))
print('catalyst event / profitLink', sum(d['catalyst']['event'] for d in rows), sum(d['catalyst']['profitLink'] for d in rows))
print('valuation expired at 11/14', sum('2026-11-14' > d['valuation']['validUntil'] for d in rows))
for f in files:
    print('source sha256', f.name, hashlib.sha256(f.read_bytes()).hexdigest())
calendar = load(p/'research/calendar/2026.json')
closed = {r['date'] for r in calendar['holidays'] + calendar.get('extraClosures', [])}
def next_session(day):
    while True:
        day += dt.timedelta(days=1)
        if day.year != calendar['year']:
            raise ValueError('calendar_unavailable')
        if day.weekday() < 5 and day.isoformat() not in closed:
            return day
for issued in ['2026-09-29', '2026-10-09']:
    baseline = next_session(dt.date.fromisoformat(issued))
    target = baseline
    for _ in range(20):
        target = next_session(target)
    print('shadow only', issued, str(baseline), str(target), 'observations=20')
meta = sorted((p/'archive/legacy-929/raw').glob('price-*.meta.json'))
print('bounded legacy price dates', len(meta), meta[0].name, meta[-1].name)
```

來源包 SHA256：

| 判斷包 | bytes SHA256 |
| --- | --- |
| 2026-10-08-legacy929 | `cb23f63d7f9c7417bb9ef426a7da4238d21e52891408cea0297a919d6319603c` |
| 2026-10-09-a | `9d627e527a60d6d48f5852c60f9a319773d7b93a26ba38689c7b7c66969cf6bc` |
| 2026-10-09-b | `149df2172374c78361d32e574218a2eb4851a3d5a8e9dbd2c930c2d72bfe36c7` |
| 2026-10-09-c | `52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c` |

## 9. 分期與可攜包接點

以下是單人粗估工作日，含離線正反件及審查，不含等待簽核、正式部署或累積成熟案例；本票沒有授權執行。

| 期別 | 最小工作與驗收 | 工作量 |
| --- | --- | --- |
| v0 契約與登錄 | 凍結 A 的 20 日代理量測及 F／G 核對；建立採用事件接點、schema、SHA／時序檢查、去重、覆蓋清單；缺量測簽核拒絕 forecast，未改欄位不增加獨立 n | 2–3 日 |
| v0 對帳與盲點 | 純讀既有 full 快照，固定窗口／baseline／basis，三態結算、寬限、更正追加、停更也每日報告；分開 forecast／診斷；禁止網路的負件、早版拒收、同輸入重跑一致 | 2–3 日 |
| v0 投影與驗收 | allowlist 投影、個資／秘密／答案 canary、n<10 不下結論、20／60 日分流、舊版未達可比條件不宣稱退化；可用歷史影子重播驗管線但不報準確度。**合計 5–8 日** | 1–2 日 |
| v1 直接依據驗證 | 補月營收及同口徑財務數值轉接、D 類 EPS 期間／股數橋、B／C 的具名可驗規則；先做資料覆蓋再收未來預測 | 額外 4–7 日；產品事件 feed 未知另估 |
| v2 共同維護 | 與 RS-19／RS-20 對齊檔名、版本、hash manifest、過期標記與唯讀讀取；回流只收 proposal，不收 canonical 直接覆寫。再做共同未來目標的版本對照與校準 | 額外 2–3 日；真實成熟樣本時間另等 |

可攜包輸入建議用 `prediction-summary.json`、`prediction-blindspots.json` 兩個白名單投影，封包 manifest 列 schema 版本、來源 SHA、asOfDate、generatedAt 與有效期；原帳本和原件仍留 P4。RS 可拒收舊封包、顯示資料缺漏、產生改進提案；不能宣稱「每日對帳」就代表每天都有新的獨立成功案例。

後續合併任務需確認的口徑只有一項：是否採用 A 類二十日代表股相對表現作為研究排序的**代理量測**。這不阻擋本設計草案交付，也不要求本人現在裁示；若不採用，v0 保留 F／G 與盲點，預測準確度持續顯示尚無可用樣本。

## 10. 本票驗收界線

- 已交付：主張盤點、schema 草案、零新增擷取流程、分母／校準／退化與盲點規則、唯讀投影邊界、可重跑歷史數量試算、分期估算。
- 本票檢查：主機 `npm test`、`npm run check:frozen`；schema JSON 解析與結構交叉檢查、文件內盤點程式實跑。實際輸出與審查結果放任務 proof，不把模擬 schema 當正式實作證明。
- 尚未證明：每日帳本實際運作、任何預測命中率或校準、原件逐筆財報核實、線上資料完整性、退化改善、可攜包往返採用、正式部署。沒有跑 `imap:preview`、`imap:live` 或 `test:imap` 全套。
