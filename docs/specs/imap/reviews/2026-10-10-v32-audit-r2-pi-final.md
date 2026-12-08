# IMAP v3.2 第 2 輪最後補修靜態複審（Pi）

## 結論：FAIL（僅靜態）

**前 R2-01～07、F01／F02 及 Claude N-01～16 的原根因均可靜態結清；新增 1 項低嚴重度未結 F03：B1 同座標合併後，圖註仍宣稱「一點＝一方向」。** 依唯一修正清單「新發現任何嚴重度均算未結」，本輪不能給 PASS。不是把完整本機／測試機矩陣 pending 算成新 bug，也不是判定部署失敗。

### 證據與能力界線

- 已讀唯一規格 `docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md`、R2 Pi 前報／followup、Claude R2 報告，以及本報來源表所列最新程式／資料。
- 只使用 task_read／task_write；只寫本報，未改程式、rubric、判斷包或研究 headline。**無 shell、瀏覽器、網路、Git diff、VM metadata；未執行任何測試或部署。** launcher 注入的 cwd／host 不是本 worker 的 live 身分查核。
- 「8 個工具 tests 主責實跑全過」是使用者回報，本 worker 未取得 receipt 或重跑。完整本機與 staging 仍 pending；本報不授予像素、完整矩陣、HTTPS 登入、raw/cache 重播或正式部署 PASS。
- Pi 與 Codex 同模型，**非獨立跨模型簽字**；Claude 前報是另一模型的既有稽核，不代表 Claude 已簽本次 bytes。
- 未查外部行情、未手算時間戳、未推翻已驗研究結論。下述分數僅為 synthetic fixture 的靜態預期，不是新行情。

路徑簡稱：`I/`＝`lecture/新手投資講座/industry-map/`；`R/`＝`I/render/`；`T/`＝`scripts/imap/e2e/`；`D/`＝`docs/specs/imap/reviews/`。使用函式及可搜尋片段定位，不捏造行號。

## 唯一新增未結

### F03｜低｜B1 合併點與「一點＝一方向」圖註矛盾

**原碼證據：**

1. `R/page-v3-chart-data.mjs::chartData` 將相同 `total`、`upside` 收入同一個 `scatterGroups`，`group.names.push(name)` 保留多個成員。
2. `R/page-v3-charts.js` 改為逐 `DATA.scatterGroups` 畫一個 dot／數字徽標／命中圈，readout 用 `names.join('、')` 回傳全組。因此一個可見點現在可以代表多個方向，這個分組本身合理。
3. `R/page-v3.mjs` 的 B1 card 圖註仍固定為：

   ```text
   一點＝一方向；空心表示負估值空間。參考線：總分 50、估值空間 10%；優先席另需可比、無重大缺口。
   ```

**確定可觸發的資料：** `T/fixtures.mjs` 的 `tie` 複製前兩方向四因子與催化，兩者都設定估值空間 40%；這兩個方向的總分與估值空間一致，必然收入同一組。`all-zero`／`all-negative` 更有大量同座標成員。這是由分組條件與 fixture 改動可直接推得的文案矛盾，不需假稱已看截圖。

**影響：** 讀者若按點數理解方向數，會低估重疊成員；圖下同號多個名稱又與「一點＝一方向」互相矛盾。數值／研究排名沒有因此算錯。

**最小修法：** 保留同座標合併、最近點、完整名字與文字表；將圖註改為例如「同座標方向合併為一點；點選可讀完整成員。數字對應下方標示；空心表示負估值空間。」再接原參考線／席位限制。這是 render 圖註修正，不必改研究 headline。

**補驗：** 在 `new-discoveries.mjs` 的編號關聯檢查旁加同座標文案斷言；`tie`／`all-zero`／`all-negative` 同時驗分組成員總數仍等於 scatter 長度、各成員仍可從完整文字表／readout 取得，以及圖註明示合併，不再無條件宣稱一點一方向。現有 numbered-key 檢查只驗號碼與名稱關聯，沒有驗這句文案。

## R2-01～07／F01／F02 逐項結清

「結清」指原靜態根因已解，不是實跑簽字。

| 編號 | 靜態結果 | 最新原碼依據 |
| --- | --- | --- |
| R2-01：A3 SSR 例外中断整頁 | 結清 | `renderPageV3` 對 `chartRenderers.thresholdLine` 單獨 try/catch；錯誤卡有 role=alert，A3-text 在 catch 外，其他卡不依賴其成功。資料／rubric gate 未放寬。renderer throw 的實跑仍由主責補證。 |
| R2-02：A3 假重播 | 結清 | `replayA3` 保存 SSR markup、重建子 DOM、加 fade／delay、fitText，並接原生 button／replays Map。`A3.replay-effect` 現驗 Enter、Space、click 共 +3 與子 DOM 身分改變；不再只有計數器。reduced-motion／print 的 A3 停動畫保留。 |
| R2-03：唯一第一誤稱並列 | 結清 | E1 使用 `firstCount>1` 分流 accessible name「並列第一／第一」；`E1.first-accessible-name` 以 DATA 最高總分人數核對 hero 數及名稱。 |
| R2-04：IMAP-R011 外露 | 結清 | 公開 interpretation 去除本 rubric 使用的 `（IMAP-R\d+）`；完整原文、負分規則／公式仍在預設收合 technical。`copy.technical-rule-hidden` 核對兩種文字來源。 |
| R2-05：手機 anchor 未展開 | 結清 | 手機卡有 data-direction-id；`expandAnchor` 同時開兩副本，再依手機父容器 display 選可見者捲動。page-v2.css 在 ≤640px 隱藏桌表／顯示手機卡；初次 hash、hashchange、同 href click 均接此函式。direct-anchor 檢查包含手機分支。 |
| R2-06：noscript 憑證遺失 | 結清 | run 傳 local server origin 的 contextOptions；`v32Probes` 新 nojs context 展開它。remote＋local 混合時 local server 未啟 auth，probe 也不傳 credentials；純 local auth／fixtureBase-only 則兩者一致。這是本機 fault suite，不冒稱遠端 noscript。 |
| R2-07：具名遠端 fixture 仍跑本機 | 結清（原路由根因） | name=target 使用 remote；具名情境在 fixtureBase 模式使用 `new URL(name+'/',fixtureBase)`。fixtureBase 限定 HTTPS／SHA64 immutable namespace 並強制 credentials；本機 server 只供 local 情境／故障注入。測試機 export/install／真重播 receipt 仍是既定 gate，不是本輪新未結。 |
| F01：範圍標籤過度宣稱 | 結清 | `caseMetadata` 每筆分類 LOCAL_FIXTURE／REMOTE_FIXTURE／REMOTE_CURRENT／LOCAL_FAULT_PROBE，另列 path、protocol、credentialsConfigured；混合 target 不被歸為 fixture，HTTP target 不稱 HTTPS_AUTH。report 改 ACTUAL_EXECUTION_MATRIX；coverage 列 requested／executed 名單、allScenarios、localFaultSuites、executionKinds／clocks。縮小 tie 不再寫全情境或假稱跑故障 suite。credentialsConfigured 不等於已驗 challenge。 |
| F02：遠端 clock 被記成 offline | 結清 | matrix 的 `caseClock` 同時傳 setFixedTime 與 caseMetadata；target／fixtureBase 用 invocation 或 explicit clock，本機 matrix 用 offline 或 explicit clock。local fault suite 固定 `2026-10-10T04:00:00Z` 並記同值；aggregate clocks 從 results 收集。clockLabel 使用程式 UTC 星期與完整 ISO 年份，沒有另一條推測 aggregate 時鐘的分支。 |

`T/tool.test.mjs` 的 metadata test 涵蓋縮小 tie、無 full、mixed target＋full、HTTP／無憑證 target、18情境＋local probe 的雙 clock，以及 explicit clock。fixtureBase 無 credentials 的 CLI 拒絕在 run 原碼存在；沒有把 helper test 當成已實跑該 CLI 的證據。allScenarios 表示 fixture 名稱已執行覆蓋，**不表示所有 checks PASS，也不表示所有執行都在同一環境**；須連同 executionKinds、逐 case 與 summary 解讀。

## Claude N-01～16 逐項結清

| 編號 | 靜態結果 | 修法／檢查依據 |
| --- | --- | --- |
| N-01：B1 名稱脫鉤 | 原根因結清；另有 F03 | 同座標合組、圖中數字徽標居於該組點中心；HTML native button legend 顯示「標示：」、同號與未截短完整名字。legend button／命中圈都有完整 readout，SVG click 以最近座標覆蓋相鄰命中區選錯的情形。B1 viewBox 高度改300。`B1.numbered-key-association` 驗中心坐標、號碼、成員與 Enter。不是把名字當 x 軸刻度。 |
| N-02：E1 滿分與刻度文案矛盾 | 結清 | 保留共同 0～20／估值 −20～20 映射；副標明寫共同刻度，圖註列轉20、缺16、漲14、財10、催化20、估值±20且不是達成率；與 rubric 一致。`E1.scale-copy` 對照此定稿。 |
| N-03：三圖觸控範圍太小 | 結清（尺寸修法） | B1 hitRadius ≥12.5/CTM scale；C1／D1 minHit ≥25/CTM scale 且至少40 SVG單位，兩邊尺寸下限均為25 CSS px。新 touch-targets 檢查實際 rect≥24並 click／tap 讀值；B1 同座標分組與最近點處理重疊。三引擎實際尺寸仍待矩陣，不假稱已量測。 |
| N-04：G2 中央／底部重複文案碰刻度 | 結清 | SVG 只保留中央方向數，刪中央第二句及底部重複讀法；一刻說明在副標，順時針說明在圖註。numeric-label-glyph-collision 含中央文字／刻度交叉檢查。 |
| N-05：G2 圖例對比 | 結清（顏色修法） | 圖例字统一 INK，原刻度色改以獨立 swatch 表示，不把淡色拿來寫字；text-contrast 檢查逐層合成實際背景與 fill、門檻4.5。沒有將靜態色碼當成實測對比 receipt。 |
| N-06：E1 選取名稱撞下限 | 結清（布局修法） | 選取 label 移 y=214；E1 viewBox 高240，未裁內容，保留 max-height420。selected-text-overlap 對第一／第二／最後方向的選取態跑 geometry，而非只量預設隱藏名稱。 |
| N-07：C1 負估值圖註漏第9／10名 | 結清 | 圖註以 `data.top.some(...)` 篩成員，不再 rows.slice(0,8)。annotation-members 按相同 cutoff／最多10筆納入規則核對名單。 |
| N-08：負數標籤壓圖元／D1 零線 | 結清（布局修法） | C1 負數文字改 yOf(n)+20；D1 負向段放下端，並用字框檢查 zero line，必要時上移。numeric-label-glyph-collision 檢查數字與點／線。不推定三引擎零碰撞。 |
| N-09：D1 全零標題不通順 | 結清 | `chartTitles` 六分項全零時先回「六項都沒有得分（0 分）」；不誤把總分為0但正負互抵當全零。 |
| N-10：0群指向空文字表 | 結清 | divergingSvg 的0群可見句只寫沒有資料；F3 textRows 添加同句及資料日一列，不再空 tbody。empty-state 檢查0群必有1列。 |
| N-11：F3 孤字斷行 | 結清（CSS修法） | `.chart-card .claim{text-wrap:balance}` 已加，沒有改標題研究含義；實際三引擎重拍仍交 Claude，不把 CSS 存在當目視 PASS。 |
| N-12：公開方法英文key／等級亂序 | 結清 | ruleText 把 anchored／research 映為外部定價／研究假設；textMap 對數字key按數值排序；maxMajorGaps=0 明寫沒有重大缺口。原公式仍僅在 technical。 |
| N-13：空 technical／間距 | 結清 | rankingSensitivity 非空才產生該 technical details；`.technical{margin-bottom:16px}` 留間距；新檢查找空附註。 |
| N-14：代號與名稱黏連 | 結清 | renderStocks 用 `stock.code + ' ' + stock.name`，仍走 textContent；query.code-name-spacing 對2330核對。 |
| N-15：前日KPI仍說今天 | 結清 | 全市場資料日不同時選「該日有收盤價…」，仍加 fullMarketLabel；prior-date-kpi 核對說明與完整資料日。 |
| N-16：tie／multiple-priority 相同 | 結清 | multiple-priority 第二方向改估值空間30%，tie 保留兩方向40%；全部仍完整重算。工具 test 驗多個 priority 且總分集合不止一值；tie 驗前兩 scores（含 breakdown）完全相等與 rank1。詳見下節。 |

### N-16／正負零資料一致性

- 前兩方向四因子／催化在 fixture 中複製同一組；依 judgment 第一方向與 rubric 的分項，非估值部分為轉10、缺0、漲0、財10、催化14。40% anchored 估值20分，30%為16分，因此 **tie 的靜態預期54／54且六分項全同；multiple-priority 的靜態預期54／50**。兩者估值空間≥10%、估值可比，催化 event 已複製；priority 判定仍由 calculateDirections 的缺口／有效期／財報排除共同決定，不只手改 seat。
- fixture 每次 JSON.parse 新 judgment／cache，不寫回 canonical；synthetic 仍走 calculateDirections→adapter／exact valuation／v2 frozen engine wrapper→rank／seat／gaps／headline slots／sensitivity→projectPacket→verifyConsistency。未製造新研究 approval。
- 同分排序／rank、C1 正負空心／零標記、D1 完整累計 extrema／總分柱、E1 所有第一名與重播保留選取的原碼仍保留。all-zero／all-negative／cross-zero／signed-top 未退回只改 packet 分數。
- verifyConsistency 的既有邊界不變：schema／coverage、加總／範圍、rank、valuationScore相等與none；不等於任意 fairValue／threshold／seat corruption 都會拒絕。三種損壞 clone 與合法 fixture 分開，不能泛化研究簽核 gate。
- 最新 newDiscoveries 已由 v32Checks 呼叫，v32Checks 由 checkPage 呼叫；run 的 sourceFiles 加入 metadata／new-discoveries並在每輪落報前驗 SOURCE_DRIFT。新增斷言不是未接線的孤立函式。

## 來源 SHA256

以下全部取自本次 task_read 回傳；**是任務檔案包 SHA256，不是 Git commit、部署 inventory 或 HTTP readback hash**。本輪沒有可驗的最新 Git／candidate sourceCommit，不能以之前報告的 commit 代替。

| 路徑（簡稱如上） | SHA256 |
| --- | --- |
| R/page-v3.mjs | 45cba3f96189e7121cbdee3799d82ba4e5aa1fda72a41359a6fec16b375123d1 |
| R/page-v3-charts.js | 60c41a9ba53d4229d7c3d34325ff62085c2588ec1c78773cb9e6196f2413e0f0 |
| R/page-v3-chart-data.mjs | 8e201dc2a53ff2e1b5d42da07b268399b6fa1fe86cfd7119ded21d83851f94fa |
| R/page-v3-client.js | 573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5 |
| R/page-v3.css | 7c481b6f1a558e7713a05333a81dd2d4a0cd073b0b687b028c8c792f505b8860 |
| R/page-v2.css | 421871e51af0d49ab50cd7aba7292cddc3be4c0c033d47b49e3c79a6581a72db |
| T/fixtures.mjs | 10ac5e5ecf0ac0c1e63faf05629f506b0e60a7b505363818f40985b60fa7a1c5 |
| T/metadata.mjs | 3d716b81d26ad87ca4a7b6fa3686802298ad2ee218deb87798345b37ad20bb09 |
| T/run.mjs | 3e69aaa05859a2ce42af8aa8dbcf27efec4a9416b18ab5d32c615e8334ef2170 |
| T/tool.test.mjs | 1f277e3ba8b383052d4ea36d54e313eb21f7c9b11e1b93a24bc552eceb94886a |
| T/checks.mjs | 63e67c73e894e8346101d90f365890e2f911bad6bcb541c4450ef76c4c902357 |
| T/v32-checks.mjs | 182633d12dd6d907fa045888addee06d3801df77f76d5d77ee7f545326e5dc00 |
| T/new-discoveries.mjs | 5acf368fb627147617448547912b232f470b859f940bf3a1c6e33561e5162c4d |
| T/geometry.mjs | 2bd8e656e6f0e4a5574b68c1f8ce860c524a75cfb6a697d8c7cb91bc125f9574 |
| T/probes.mjs | 9765ca7c700dbdf3a144edb5ef938529100d4a030015d2378b2e525bb936241b |
| T/server.mjs | 6c277f8540f92937b0dd123b9d950122eb0d200f9f34d09f1a500d654e23e0be |
| T/security.mjs | b8eccd1a98f5f99dffd2375dc189e85d89f42b07457a1791a703c6270a598837 |
| I/pipeline/assemble.mjs | 99e788c0340239dc1eee7581821e72432a3d3a5ae940a7379f2c5076e898ad5c |
| I/engine/score-engine-v2.mjs | 538852822ca17a7d7e9fd3b0225cd4452853523ee177cc79899fb5cc3d8e3cc3 |
| I/research/rubric/2026-10-09-negval.json | a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633 |
| I/research/judgment/2026-10-09-c.json | 52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c |
| D/2026-10-10-v31-fixlist-r1.md | 53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc |
| D/2026-10-10-v32-audit-r2-pi.md | 7a169d52db312ac47722b5f30f6b69addbc98511beeae4bf130f209aaec68cee |
| D/2026-10-10-v32-audit-r2-pi-followup.md | 2249b178019379a69b80a30f620a23bd5ce88dacd2cba0805cf03ba4260c5ef6 |
| D/2026-10-10-v32-audit-r2-claude.md | 7c89036ef87d8e16982b5b79ca1d43d99183ffe8d13cd24ba17a4ae3fc005129 |

## 主責驗收建議（本 worker 均未執行）

先補 F03 圖註／斷言，保留現有修法；確認 P4 實體 repo／開發 VM 身分及最終 source inventory 後執行：

```sh
node --test scripts/imap/e2e/tool.test.mjs
node scripts/imap/e2e/run.mjs --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-local-auth
```

測試機候選與 immutable fixture namespace 經既有 export/install／full＋早版真 raw/cache 重播驗收後，再填入已驗 candidate SHA64：

```sh
node scripts/imap/e2e/run.mjs --fixture-base "https://35-206-219-205.sslip.io:8443/industry-map-fixtures/${CANDIDATE_SHA256}/" --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-staging-fixtures
node scripts/imap/e2e/run.mjs --url https://35-206-219-205.sslip.io:8443/industry-map/ --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-staging-current
```

`/PRIVATE/imap-auth.json` 是占位，主責使用既有0600私有檔、不貼憑證。current 命令只驗 target；fixtureBase 才覆蓋18情境，本機故障注入另標 LOCAL_FAULT_PROBE。須核對 coverage／逐 case protocol、path、credentialsConfigured、clock與實際 HTTP challenge／200 receipt，不把配置憑證當登入雙證。

要求三引擎、預設9寬度＋390 reduced-motion、全部情境兩輪0 FAIL／fingerprint一致，並重拍 Claude 指定 N-01／02／03／05 及 E1 選取／負分／0群／長名稱畫面。A3 renderer throw、手機640邊界與 hashchange／同連結、noscript登入200、未捲動列印仍沿既定 gate 實跑。

### 缺少資訊／剩餘風險（不是假新 bug）

- 缺完整本機／staging receipt、最新候選 manifest／HTTP bytes、三引擎截圖與 Claude 新簽字；不能簽像素或正式部署。
- 缺最新 Git diff／歷史 canonical bytes與sourceCommit，不能獨立證明歷史 headline 不變；本次 worker 沒有寫它們。
- 本輪未重審 staging installer／nginx 等前輪鏈路，未取得安裝／回滾、timer、FinMind零呼叫或P2鄰居未變更的native證據；保留既定環境驗收界線，不重列為程式新發現。
- frozen factor engine／vendor與其餘未讀依賴不在本輪獨立驗證範圍；純計算測試不等於研究新簽核或行情雙證。
- **真正新增靜態未結只有 F03。** 修正後再以最終 bytes 複核，不能由本報先授 PASS。
