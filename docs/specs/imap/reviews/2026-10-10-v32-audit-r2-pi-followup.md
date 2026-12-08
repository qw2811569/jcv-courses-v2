# IMAP v3.2 第 2 輪補修複審（Pi）

## 結論：FAIL

**R2-01～07 的原程式根因均已有修法；新增 2 項低嚴重度靜態未結：F01（receipt 範圍標籤）、F02（遠端 fixture 時鐘記錄）。** 依修正清單「任何嚴重度均算未結」判定，不能給整輪 PASS。這不是否定已回報的測試結果，也不是部署失敗判定。

- 唯一修正規格：`docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md`；已讀前次 `2026-10-10-v32-audit-r2-pi.md`。
- 本輪只以 task_read 靜態讀碼，僅寫本報告；未改程式、判斷包、rubric、headline，**未執行測試、瀏覽器、網路、部署或 VM metadata 查核**。
- 使用者回報：498 單元／工具測試通過；登入縮小矩陣兩輪各 654 checks／0 fail、fingerprint 相同。這些是主責回報，worker 未取得／重驗 receipt。完整本機 18 fixtures 兩輪仍 pending；測試機尚未部署，本輪不簽部署或完整矩陣 PASS。
- 本次不是獨立市場驗證；Pi 與 Codex 同模型，**不是獨立跨模型簽字**。未查新行情、未推翻既有研究結論。

下文 `R/`＝`lecture/新手投資講座/industry-map/render/`，`L/`＝同根目錄 `lib/`，`T/`＝`scripts/imap/e2e/`。證據用函式及可搜尋片段，不捏造行號。

## 新增未結

### F01｜低｜receipt 範圍以 CLI 選項判定，縮小／混合矩陣會被標成遠端全部情境

**證據：`T/run.mjs` 的 report.evidence 與 results.push.execution。**

```js
fixtureBase ? 'STAGING_HTTPS_AUTH_ALL_SCENARIOS_WITH_LOCAL_FAULT_PROBES' : ...
execution: fixtureBase ? 'STAGING_HTTPS_AUTH_FIXTURE'
  : name === 'target' ? 'STAGING_HTTPS_AUTH_CURRENT' : 'LOCAL_HTTP_FIXTURE'
```

此處沒有依實際 selected／執行案例計算範圍：

1. 合法的 `--fixture-base ... --fixtures tie` 只選一個具名情境，而且 `if(fixtures.has('full'))` 不成立，根本不跑 local fault probes；report 仍寫 **ALL_SCENARIOS_WITH_LOCAL_FAULT_PROBES**。
2. 同時提供 `--url ... --fixture-base ... --fixtures target,full` 時，target 真正使用 remote current，但 execution 也被 fixtureBase 的第一分支標成 FIXTURE。
3. `--url` 明確允許 `http:`，也未要求 credentials；target 的 execution 卻固定寫 HTTPS_AUTH_CURRENT。fixtureBase 保證 HTTPS，但亦未要求 credentials，因此 AUTH 不能只由 fixtureBase 存在推出。
4. probes 的 result 沒有 execution／path 欄；整份報告雖有 local 字樣，單筆結果不如矩陣案例可直接辨識其本機故障注入範圍。

**影響：** 工具支援的縮小、混合或無登入呼叫會產生過度宣稱的 receipt；與 R2-07 逐 case 標實際範圍、不得把局部／本機結果算成遠端全矩陣的證據原則不一致。不是具名 fixtures 還走本機，也不是指控本輪已發布錯誤 receipt。

**最小修法：** 每筆按 name、實際 URL scheme 與遠端 fixture 路徑分類；local probes 明寫 LOCAL_FAULT_PROBE／本機 path。report 記錄 requested／executed fixture 名單、是否完整18情境、是否真跑 fault suite；用中性 FIXTURE_MATRIX 標籤，或完整覆蓋才寫 ALL_SCENARIOS。區分 credentialsConfigured 與 challenge 已驗；若該模式必須代表 HTTPS＋登入驗收，CLI gate 應要求 HTTPS／credentials。補全部具名、單一 tie、target＋full、HTTP target、無 credentials、沒有 full 的分類測試。

### F02｜低｜fixtureBase 真用 invocation clock，receipt 卻記成 offline 固定時間

**證據同為 `T/run.mjs`：**

```js
const clock = auditClock({remote:!!remote||!!fixtureBase,explicit:...});
await page.clock.setFixedTime(name==='target'||fixtureBase ? clock : auditClock(...));
// report.clock
!selected.includes('target') && !argv.includes('--clock')
  ? '2026-10-10(Sat) 12:00:00 Asia/Taipei' : clock.toISOString() + ...
```

`--fixture-base`、沒有 target、沒有 explicit clock 是預設遠端18情境的正常用法。matrix 頁面使用遠端 invocation clock；report.clock 卻因沒有 target 寫成固定 offline 時間。tool.test 也明確將 remote auditClock 的契約寫為 invocation time。因此這是可由原碼確認的時鐘記錄不符，不需手算時間戳或實跑才能判斷。

**影響：** 狀態 deadline 檢查、重現與 repeatability 證據的時間基準不可追溯；不能依該欄位聲稱所有案例使用同一固定 offline 時鐘。

**最小修法：** 直接記錄實際設定給各 case 的 clock（完整年份／星期／時區或 ISO）；本機 fault suite 固定 clock 與遠端 matrix clock 分開記錄。至少讓 aggregate clock 的遠端分支包含 fixtureBase。補 fixtureBase 無 target／無 explicit clock、混合 target＋local、explicit clock 的 metadata 測試。不要改行情日或把 synthetic 資料當成當日 live 行情。

## R2-01～07 補修核對

| 原編號 | 靜態判定 | 新原碼證據與待實跑界線 |
| --- | --- | --- |
| R2-01 高／A3 SSR 例外 | 原根因已修 | `R/page-v3.mjs` 對 thresholdLine 單獨 try/catch，輸出 `.chart-error[role=alert]`；A3-text 在 catch 外保留，其他卡不依賴此 renderer 成功。不鬆綁 packet／rubric gate。主責仍須用 renderer throw 證明整頁、文字與其他卡存在；本包 tool.test 未見此專項。 |
| R2-02／A3 假重播 | 原根因已修 | replayA3 保存 a3Markup、重建 DOM、加 fade／延遲、fit 字級，加入 replays Map 並接原生 button。不是只調字級；SSR 底圖仍存在。CSS 另對 A3 reduced-motion／print 停動畫。v32Checks 的 Enter／Space／click 驗 +3 次呼叫，但只量 data-replays；DOM重建／動畫仍應補可觀察證據。 |
| R2-03／唯一第一讀屏錯字 | 原根因已修 | E1 計算 firstCount，hero accessible name 以 `firstCount>1 ? '並列第一' : '第一'` 分流；v32Checks 比對 hero 數與 accessible names。全零／全負多方向同分同樣適用。 |
| R2-04／規則代碼外露 | 原根因已修 | ruleText 公開 interpretation 移除 `（IMAP-R\d+）`，完整 interpretation、negativeRule、majorGapRule 放預設收合 technical details。本輪 rubric 的 IMAP-R011 正是此格式；v32Checks 驗 body 一般 innerText 不含代碼、technical textContent 仍含。未改 rubric bytes。 |
| R2-05／手機 direct anchor | 原根因已修 | 手機 article 加 data-direction-id，不複製桌機 id；expandAnchor 同時開 row／mobile details，依 mobile 父容器 computed display 選可見者 scrollIntoView。已補讀 page-v2.css：≤640px 隱藏 direction-table、顯示 direction-cards，>640px 相反。hashchange、初次 hash、重複 click 同 href 均接 expandAnchor。v32Checks 不再排除手機 direct anchor。 |
| R2-06／noscript 遺失憑證 | 原根因已修 | run 把明確 local server origin 的 httpCredentials 傳 v32Probes；nojs newContext 展開 contextOptions，再覆蓋 JS=false／320 viewport。一般矩陣對各 URL origin 設 credentials、遠端 HTTPS 設 ignoreHTTPSErrors。noscript／故障 suite 明確仍在本機，此呼叫不需遠端 TLS；不當成遠端 noscript 實測。 |
| R2-07／具名遠端矩陣仍跑本機 | 原路由根因已修；新 receipt 問題見 F01／F02 | url 對具名情境優先使用 `new URL(name+'/',fixtureBase)`；fixtureBase 限定 HTTPS／SHA64 路徑。export 比對本機 source／candidate payload 每檔 hash；installer 比對 current candidate、sourceCommit、source inventory 與實際 candidate source，再核對 archive inventory／bytes／hash。Nginx immutable namespace 明設 Basic Auth，未改 site current。安裝及 full／early 真 raw/cache 重播另由主責實跑。 |

登入 challenge 處理也已補：run 僅在 credentials 存在、401 為導航且 pathname 等於本 case 入口時，排除 badRequests；其他 4xx／5xx／requestfailed 仍失敗。未成功登入會在 status selector／case.completed 等處失敗，不因排除初始 challenge 自動 PASS。匿名拒絕、重導後200與候選 bytes 仍待主責 HTTP receipt。

## 正／負／零／同分與新增可讀依賴

- **完整重算路徑成立：** fixtures 每次 read/JSON.parse 新 judgment／cache；synthetic 走 calculateDirections → validateJudgment／validateRubric → adapter → frozen factor engine 的 v2 wrapper → exact computeValuation 對帳 → rank／seat／gaps／headline slots／sensitivity → projector → verifyConsistency。不是直接改 packet total／rank。未新增研究 approval；借用 original judgment identity 只屬測試基底，不能當新簽核。
- **計分：** BigInt 正門檻採 ≥、負門檻採嚴格 <；負分不另扣 research 4分。v2 降序總分／數字 id 穩定排序，同總分同 rank 並跳名次。adapter 帶 exactValuation；assembly 再對估值分項與總和／範圍設 gate。
- **C1：** 第八筆 cutoff 同分納入至最多10個，再按總分／directionId 遞增；正點往上、負空心點往下、零短線。**D1：** 包含0與全部累計 extrema，總分柱共用 yOf；all-negative／cross-zero／all-zero 修法保留。**E1：** 最高總分全部同 hero；選取／重播保留線、六點、名稱整組；unique／tie 名稱已修。
- **fixture：** 18個 names 包括 zero/multiple-priority、真分項同分、signed-top、all-negative、cross-zero、all-zero、null、長名、5種少群熱度與早版邊界。tool.test 另 clone 破壞 total／rank／valuationScore 要求 throw，不混作合法 synthetic。
- **verifyConsistency 邊界與前次相同：** 只驗 schema／coverage、加總範圍、rank、估值分項與 none，不重算所有 fairValue／thresholds／seat。此輪未見宣稱它是通用完整語意 gate 的新程式證據；不能把三種損壞測試泛化成任意破壞皆拒絕。
- **marketSummary 已可讀：** 每股減自己的 TWSE／TPEx benchmark，要求 window start／end 一致，有限值才等權平均；20日排序後最高6／最低6去重。heat synthetic 建同窗口 benchmark 並呼叫它，不是只手改群數。這不是 canonical 全市場數字的行情雙證，也不代表本 worker 已驗全部 ingestion 契約。
- **judgment／headline：** 已讀 `research/judgment/2026-10-09-c.json`，涵蓋 pe/pb/conditional/none 與四季、正常化、本業同窗、情境、日期窗口。render 中文轉換與 technical trigger 分流成立；headline 直接 escape，calculateDirections 只填模板 slot。無 Git diff，不能獨立證明歷史 bytes 未修改。
- **容錯／安全：** CONFIG／DATA／DATE_LABEL 都走 scriptJson，DATE_LABEL 由 weekdayLabel(marketTradeDate) 產生；查询文字用 textContent。chart callback、E1 binding、IO／RO／fonts 隔離保留。七份文字表、noscript、beforeprint、實際 CTM 字級補償有原碼；像素碰撞／字級／列印仍須完整三引擎 receipt。

## 來源 SHA256（task_read 回傳；不是 Git／部署 inventory）

| 路徑 | SHA256 |
| --- | --- |
| R/page-v3.mjs | 0155a1997c892f2da01bedf98f16f4bafa594b519e738ad846e43867be1f5bb5 |
| R/page-v3-charts.js | 910f537dd27ef4df338af46b620913d0e518b635173c1bae459d24df9364df26 |
| R/page-v3-client.js | 2a49e59fc665c817b3195f8277c92306cb25583eda88210e4028c0f1a9732960 |
| R/page-v3-chart-data.mjs | d7b09c53f59aac4288ea3549a091e3edbb2d9bbf50ded947887fa37143c663f9 |
| R/page-v3.css | 7cecb0b2656a5e614bc4972de4aa38da432e5bf5d86244ba370dfae6773cd718 |
| R/page-v2.css | 421871e51af0d49ab50cd7aba7292cddc3be4c0c033d47b49e3c79a6581a72db |
| R/charts.mjs | e42cf1ecdca730ea53d0624a50fbf156f5ef6cc3f615d04de7fb046ef5085405 |
| R/market-summary.mjs | e1fe4e61a470c6ce6653ffb9b030104ab964045586956c325956b73f469164df |
| T/fixtures.mjs | ce2f44ed783cf3d6b6a83d1d92beb40b4ff8cc4b538de32f748985dd120265a2 |
| T/checks.mjs | 63e67c73e894e8346101d90f365890e2f911bad6bcb541c4450ef76c4c902357 |
| T/v32-checks.mjs | a2fa5b846bfe477483ffb74a7ed1fc5edd3d37dd81b4af576f4dfb07909a76e3 |
| T/geometry.mjs | 2bd8e656e6f0e4a5574b68c1f8ce860c524a75cfb6a697d8c7cb91bc125f9574 |
| T/probes.mjs | 9765ca7c700dbdf3a144edb5ef938529100d4a030015d2378b2e525bb936241b |
| T/run.mjs | 3b5c5d4c54c5882aec10a5fed670bf9e971f079040e372073adf07a5b66fb5e7 |
| T/tool.test.mjs | e94163c96e7914d86d52fc1a3944cb9d4d46f7a4bf3e2441359bb5eb29372fad |
| T/export-fixtures.mjs | 1f3c993e27d42c361ef829e273dbd85e8773d4b518260c5a0a65c448e7343fd1 |
| scripts/imap/staging-fixture-admin.py | 445fb23b75a1eae79ef892c0a08d6d8c460c91a86e6afa9c8994a65ff40a9fc9 |
| scripts/imap/staging-fixtures.conf | 8b1b779b5c4d97c9cb292cfc5b912a3eda42c88e2ab6f1291bf1e148180b9dc4 |
| scripts/imap/staging-replay.mjs | de0b1cfaadb90f0527b61746ae28750ffcb8bc6c134abc5e22d763ad590022f8 |
| scripts/imap/staging-v32-tools.py | 4b7d470bea5e539995ac1877318cecba8fcf91d7ec90a7bbfbb2c22486ca2186 |

以下路徑相對於 `lecture/新手投資講座/industry-map/`：

| 路徑 | SHA256 |
| --- | --- |
| pipeline/assemble.mjs | 99e788c0340239dc1eee7581821e72432a3d3a5ae940a7379f2c5076e898ad5c |
| engine/score-engine-v2.mjs | 538852822ca17a7d7e9fd3b0225cd4452853523ee177cc79899fb5cc3d8e3cc3 |
| lib/valuation-math.mjs | 7ffb1dcc711369c0d68c1655c0220e6effd81ae6bd4894b98caf0cb1bf2b440e |
| lib/to-legacy-score-input.mjs | 03da869691cde2c1852cf8d63296304a0ae7f75049166d2b36c96fcd0a49ef9b |
| lib/judgment-validation.mjs | 81fea82913eb0fb01b45dc3523c837cf8705c91dc1cac04eb01d2148f4cac894 |
| lib/core-data.mjs | 53eab8aa87eab4858681e3086c6a96574fdf09d69e0c7648d58ab1856662bba5 |
| lib/packet-projector.mjs | 9d2798811fa591ed0b11a59f823721593ee2cd435c1f4c3f417fb2297c4d4005 |
| lib/packet-validation.mjs | 836c2fcf36f860f1563534add65a9e0b7fda98d7a0cd76845f4bb140eab5b3c8 |
| schema/packet-v1.schema.json | d15c36781bd3e0e18808134844599945e1342690779e371753ae7db127f8eaac |
| research/rubric/2026-10-09-negval.json | a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633 |
| research/judgment/2026-10-09-c.json | 52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c |
| test/fixtures/rubric-v2-20261008.json | fc48ae88928020b4e1dbb75ab3fc8037f1a3127496486f3d32a4356c41e25865 |

前次報告 SHA256：`7a169d52db312ac47722b5f30f6b69addbc98511beeae4bf130f209aaec68cee`；修正清單：`53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc`。

## 主責驗收建議（本 worker 均未執行）

先修 F01／F02 並補 metadata 測試，再保留／重跑完整矩陣兩輪；縮小矩陣不替代完整驗收。

```sh
node --test scripts/imap/e2e/tool.test.mjs
node scripts/imap/e2e/run.mjs --repeat 2 --out .tmp/imap-v32-r2-followup-local
node scripts/imap/e2e/run.mjs --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-followup-local-auth
```

測試機候選安裝、full＋早版真 raw/cache 重播、fixture export/install 與 nginx 驗證成功後，由主責填入已驗 candidate SHA64：

```sh
node scripts/imap/e2e/run.mjs --fixture-base "https://35-206-219-205.sslip.io:8443/industry-map-fixtures/${CANDIDATE_SHA256}/" --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-followup-staging-fixtures
node scripts/imap/e2e/run.mjs --url https://35-206-219-205.sslip.io:8443/industry-map/ --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-followup-staging-current
```

私有 auth 路徑為占位，使用既有0600檔，不貼憑證。current 命令只驗 target；fixtureBase 命令才驗18情境。另補 ≤640px（尤其640邊界）與桌機 hashchange／同鏈結重點擊、A3 renderer throw／重播 DOM與動畫、匿名401／登入200／noscript200、未捲動列印與 reduced-motion。主責確認三引擎兩輪0 FAIL、相同 fingerprint、全部情境真的覆蓋，再交視覺複審。

### 缺少資訊／未解風險

- 缺完整矩陣、截圖、candidate bundle／fixture manifest、安裝／回滾與 HTTP bytes readback receipt；部署、FinMind零呼叫、timer與P2鄰居未變更需主責實證，本 report 不取代它們。
- 缺 Git diff／歷史 judgment bytes；可給本包 hash，不能證明 canonical 歷史不變。
- frozen score engine、ECharts vendor、e2e server/security、其他 schema／approval／publish／ingestion 依賴不在 read allowlist；未越權讀取，不聲稱完整供應鏈或研究簽核 gate 已獨立複核。
- F01／F02 是本輪新增靜態未結；其餘 pending 是明示的實跑／資料來源界線，不冒充已通過或新市場驗證。
