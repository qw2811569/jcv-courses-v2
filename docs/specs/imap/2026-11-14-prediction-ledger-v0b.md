# 預測帳本 v0b

本機投影只放預測／對帳代號、公開可描述的目標與期間、版本與來源指紋、結果、獨立樣本與每日盲點；五個假秘密／交易／答案／路徑 canary 全未出現在輸出，同題完整讀取為 30,784 bytes，代號查詢為 3,444 bytes。本人不用操作；上平台、遠端服務及正式排程另案。

## 施工與驗收契約

沿 JC-42 §7、§7.1、§9 與研究層 v2 定稿 `432ab0319febbb7e694d94996896b7dd66113ca7` §3.2、§4.2；有衝突以研究定稿為準。正本、批准、ID 與獨立樣本算法沿 v0a，不建立第二個採用入口。本票只有本機 candidate（候選閱讀副本），不能稱 latest_approved 或已上平台。

- U1：`ledger/projection*.mjs`、`schema/projection-v1.schema.json`。從 hash 已驗的 prediction、reconciliation、daily 事件重建，逐欄挑選、固定公開描述、限制網址；未知欄位不複製。正件驗證結果與更正鏈；負件埋秘密、交易、答案、本機路徑與規則運算式，整份拒絕且留下安全原因碼。
- U2：`ledger/query*.mjs`。只接受代號、股票加欄位、版本與日期；預設及上限五筆，游標綁投影與查詢，缺代號只回索引。正件涵蓋每種索引與分頁；負件拒絕寫入、路徑、SQL、過時游標及未提供的版本／日期。
- U3：`ledger/projection*.test.mjs`、離線 fixture 與量測。沿第一段獨立 n 與校準限制，分開預測及機械核對。比較同題完整投影／代號回覆的 UTF-8 bytes 與粗估 token，只記數字、不推估費用。
- U4：本頁、Herdr proof、同 head 獨立 review。sandbox 只跑指定 ledger 單檔測試；commit 後由 Assistant 在主機代跑 `npm test`、`npm run check:frozen`、`npm run test:imap`。完成後交 Herdr ready，由既定流程開 PR 與等 CI，不自行合併。

復原：撤回新增投影／查詢檔案即可；不改既有帳本 writer、判斷、研究目錄、archive、發布清單或主流程。本機產物在 `.tmp/`，不進 commit；失敗的輸出不當完整版本提供。

尚未證明：平台讀回、正式資料、遠端權限及成本效果。本機 fixture 不替代它們。

## 投影欄位白名單

`imap.projection/v1` 的每層物件均為 `additionalProperties: false`，也就是 schema 拒絕未列欄位；產生器逐欄建立新物件，未知來源欄位不輸出。公開文字由固定描述產生，不複製研究自由文字。來源事件按內容 SHA256（檔案內容的指紋）重新驗證；讀取器只開 prediction、reconciliation、daily 三種事件，不讀 snapshot、judgment、approval、archive 或研究資料夾。

| 位置 | 輸出欄位與用途 |
| --- | --- |
| 封面 | `schema/asOfDate/generatedAt/channel=candidate/reportStale/coverageStatus/sourceRefs`；來源事件 hash 只是指紋，不能下載原件 |
| `predictions[]` | `predictionId/purpose/family/directionId/code/factor/field/target/registeredAt/confidence/backfill/evaluationRole`；target 是 A／F／G 的固定公開描述 |
| `window` | `baselineDate/targetDate/dueAt/settleBy/periodStart/periodEnd/horizonSessions/calendarSha256`；v0 只支援二十日，沒有六十日契約 |
| `rule` | `id/version/sha256`；不給 parameters、expression 或可執行算式 |
| `source` | 僅 `bundleSha256/rubricSha256/measurementApprovalSha256`；完整 source、bundleId、批准原件與位置均不輸出 |
| `reconciliations[]` | `reconciliationId/recordSha256/predictionId/createdAt/asOfDate/phase/result/reasonCodes/supersedes/ruleSha256`；保留首次與更正事件，supersedes 對應原事件的 recordSha256 |
| `evidence[]` | `snapshotSha256/rawSha256/dataDate/availableAt/metric`，以及通過檢查時的 `publicUrl`；不輸出 observation.value，因為裡面可能是完整內部 JSON；每筆對帳最多兩個來源指紋組 |
| `daily` | 日期、產生時間、完整／中斷／帳本故障狀態、最後完整日、覆蓋件數、機械診斷件數與首次結果；不輸出原始 reason 或原物件 |
| `issues/blindspots` | 固定原因碼、必要時的 predictionId／directionId／stockCode 及固定原因碼陣列；未知原因轉 `unmapped_issue`，不消失也不複製原文 |
| `accuracy/calibration` | `status/n/value`；只對 A 正式非交疊共同窗口計 n，F／G 與歷史影子分開 |

命中率重用 v0a `rankingAccuracy`，不信任 daily 裡現成的 n 或值。n=0 顯示「尚無樣本」，0<n<10 顯示「樣本不足，不下結論」，值為 null；n≥10 只作描述性對照。校準沿 v0a 仍未提供，n≥10 也不捏造校準值。沒有當日報告、舊報告或帳本故障時 n/value=null，顯示「量測中斷」。輸出掃描拒絕「勝率」「買點」「賣點」。

`asOfDate` 的界線是台北當日 23:59:59.999；之後才收到的預測、對帳與報告不加入該版。每日機械核對的查詢只回該日觀測，今天 pending 或缺件不借用昨天 final。A 按同一契約的結算／更正鏈顯示，不把每天重跑變成新樣本。

產生器讀取時以既有 `.writer` 協定檢查是否有 writer，並於讀前／讀後核帳本根目錄的 inode、mtime／ctime 奈秒版本，以及兩輪事件指紋集合。writer 在讀取中啟動後又結束也會改變根目錄版本；任一變動或仍有 writer 就整份拒絕，操作者可在 writer 完成後重跑。讀取器不取得 writer 鎖、不寫帳本，也不因投影而阻擋既有每日程序。

## 防外洩與失敗行為

canary 是故意放入的假敏感字串，讓測試確認它們確實出不去。本票合成 fixture 的五個標記如下，全是假資料：

| 標記 | 代表的禁止資料 |
| --- | --- |
| `CANARY_SECRET_DO_NOT_EXPORT_47` | 假秘密、raw 回應、批准原件、完整 source、規則 expression |
| `CANARY_OWNER_TRADE_47` | 假本人交易、持倉與作者對話 |
| `CANARY_EXAM_ANSWER_47` | 假考題答案、完整 reason、observation.value |
| `/home/synthetic-owner/private/CANARY_LOCAL_PATH_47.json` | 假本機路徑、internalRef、archive 位置 |
| `CANARY_GRADER_PRIVATE_47` | 假暗測試／grader 資料 |

逐欄重建後，檢查欄位、日期、數值、原因碼並掃描輸出，拒絕 canary（也檢查 URL 編碼）、常見秘密指派、本機路徑與禁止交易字樣。測試同時證明：禁止欄位被丟棄後正常產生；假敏感字串若混進可輸出欄位則整份拒絕，回傳 `projection_blocked` 而沒有 projection。錯誤收據不含觸發字串或原始例外，避免錯誤訊息本身外洩。

公開網址只接受已列的 TWSE、TPEx、MOPS 官方 https origin 加固定路徑；拒絕帳密、私人主機、未知路徑，移除 fragment 與非核准 query。TWSE STOCK_DAY 僅容許 `date/stockNo/response` 的固定格式；MOPS 僅容許 `co_id/year/season`；其餘不保留 query。未核准引用不輸出並列 `public_reference_withheld`。v0a 現有對帳沒有公開網址，正常只給指紋；本票另明列可選 `observations[].publicUrl` 作公開投影欄位，不從完整 source 物件挖網址。

每版先寫完整的內容定址目錄，包含 `prediction-summary.json`（完整白名單投影）、`prediction-blindspots.json`、`manifest.json`，再原子切換 head。head 的 complete 只代表整版檔案落妥，資料完整性另以 coverageStatus 標明；當日報告缺失、過期或中斷一律 incomplete。沒有寫入任何平台。拒絕時只更新 blocked head 與盲點，該輪沒有部分投影；舊版檔案留存，但讀取器拒讀被 blocked head 撤下的成功版本。讀回重新核 summary／盲點指紋與 schema。這項機制不是對任意自然語言洩漏的完整保證；自由文字預設根本不輸出。

## 本機 CLI 與小答案

操作員先從既有帳本製作本機版本；只有 build 可指定帳本目錄，查詢端沒有路徑參數。未指定時沿用 v0a 的 defaultLedgerRoot。產物固定落在本 worktree `.tmp/imap-projection/`，不 commit、不上傳。

```sh
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs build --ledger-root /path/to/git-managed-ledger --as-of-date 2026-11-14
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs head
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs query
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs query --release-id <64位投影指紋> --code 2330 --field valuation
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs query --direction-id 1 --as-of-date 2026-11-14
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs query --code 2330 --field valuation
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs query --prediction-id <64位ID> --bundle-sha256 <64位判斷包指紋>
node lecture/新手投資講座/industry-map/ledger/projection-cli.mjs query --cursor <上一頁的cursor>
```

`queryProjection(projection, options)` 是純唯讀函式；沒有 SQL、路徑、寫入、採用、發布、取數或模型工具。支援 predictionId、directionId、code＋field，並可用 bundleSha256／asOfDate 限定來源與日期。整輪開始先讀 head，再把它的 release_id 作為 `releaseId`（CLI：`--release-id`）帶入每次查詢；同日同包若追加更正而換投影，舊 release 的函式查詢拋出 `release_unavailable`，CLI 回 `unavailable`，不默默改讀新版。未提供 releaseId 是明確讀目前版本，不能宣稱已固定整輪。field 僅限 `scores.rank`、`valuation`、`valuation.eps`、`catalyst`、`factors.轉/缺/漲/財` 及其 sources 索引，不接受任意 expression。bundle 不符回空，不退回其他版本；asOfDate 必須等於已製作版本，歷史日期須先重建相應本機版本，不能混讀今天資料。

預設及硬上限五筆；缺代號或只給 code 未給 field 時，回最多五筆 `predictionId/directionId/code/field` 索引選項，不回內容全文。超過五筆回 cursor（下一頁游標）；游標綁 release、查詢條件與頁數，換版或換條件即拒絕。答案每筆只給該主張、首次結果摘要與當前結果，沒有無界歷史陣列。必要盲點先回五筆及原因碼分組件數、omitted 件數；不隱藏仍有缺口這件事。

與研究 v2 對齊：`researchHead` 回 `release_id/channel/source_refs/schema_versions/as_of/generated_at/revoked/coverage_summary/cursor`；查詢回同版 release_id、read_receipt_id、實際 items、游標與缺件。read_receipt_id 是本機回覆內容指紋，不是遠端服務收件、本人批准或平台已讀見證。P4 原生欄位維持 camelCase，版本外框沿 v2 的 snake_case。本票只有 candidate，不聲稱支援 latest_approved、遠端 research_get 或正式撤回／身分驗證。v2 未要求此階段必須用 SQLite，與本地事件重建不衝突。

## 同題回覆大小量測

重跑：

```sh
node lecture/新手投資講座/industry-map/ledger/projection-proof.mjs
```

fixture：12 筆合成 F／G 主張，問題相同：「查股票 2000 的 valuation 核對結果、證據指紋與盲點。」完整讀法取得同一版完整投影，代號讀法一次查詢 code=2000、field=valuation，兩者核對結果同為 hit。量的是 canonicalJson 序列化回覆，含換行與縮排的 UTF-8 bytes。

| 讀法 | 實測回覆 bytes | 粗估 token |
| --- | ---: | ---: |
| 整份白名單投影 | 30,784 | 7,696 |
| 股票代號＋欄位查詢，一次 | 3,444 | 861 |

粗估公式為 `ceil(UTF-8 bytes / 4)`，只是容量估計，繁中與模型 tokenizer 的實際結果可能不同。沒有呼叫模型，原生 input/output tokens、模型費用、補讀量、漏答率與兩平台操作延遲均 unknown；本表不宣稱節省比例、成本已下降、兩平台接手成功或研究更準。原始輸出與本機 blocked-head 讀回證據在 `.tmp/jc47-proof/`，不進 commit。

## 驗收與尚未做

新增 `ledger/projection.test.mjs` 由既有 `npm run test:imap` 自動收集。sandbox 使用 `node --test --test-isolation=none --test-reporter=tap` 指定單檔，逐項看到 13 pass／0 fail／0 skip；包含白名單、八種敏感欄位阻擋、網址、n=0/1/9/10/11、重複與影子排除、跨日、分頁、篡改讀回、blocked head、真 v0a 事件形狀與 CLI 權限，以及讀取中追加／writer 活動的整份拒絕與同日更正的 release 釘選。兩項一致性修正的相同回歸案例均保留修前失敗、修後通過收據。這裡的「真 v0a 事件」指由既有 v0a 程式用離線 fixture 生成，沒有正式資料。

既有 `activation.test.mjs` 單檔 10 pass；`ledger.test.mjs` 29 pass／1 fail，唯一失敗為 sandbox 拒絕 `spawnSync python3 EPERM`，沒有把它算通過。主機 `npm test`、`npm run check:frozen`、`npm run test:imap` 依 Assistant 指示，在 commit 後由主機代跑，結果留 proof；不能拿 sandbox 單檔通過代替。PR CI、同 head 獨立 review 與 ready 由 Herdr 外層處理。

尚未做：語意搜尋、SQLite、提案回送 API、部署排程、外部服務與開 port、人工上傳平台、平台同版讀回、正式行情／未來樣本、信心校準、六十日契約、方法退化比較、成本效益及脫離開發機運作。沒有跑 imap:preview／imap:live、讀取憑證或 .env，也沒有碰測試機、正式機、發布清單與既有主流程。

部署排程與事件 GitHub 備份仍待本人核准及 O1 另案執行，步驟、驗收與回退見[預測帳本（IMAP ledger）交接單](../../../migration/p4-release-readiness.md#預測帳本imap-ledger)；文件交付不代表已部署或取得正式樣本。
