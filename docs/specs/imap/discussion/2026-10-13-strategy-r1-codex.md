# IMAP 選股策略優化 第 1 輪：Codex 查證與回應

- 日期：2026-10-13(Tue)。本人指示：「好三方討論，再由我拍板」。本文是 Codex 查證意見，不是三方定案或執行授權。
- Claude 提案：`2026-10-13-strategy-r1-claude.md`；本輪確認原始 bytes SHA256 為 `89a6ad1928988b8af84afd9b3ab9ba0c556a8efacf93527f80f404ef9a214b16`。
- shared-context check：PASS，revision 15，state SHA256 `ef91f7e82af5f93edc566eb0e55e1973650ab062eee4c27ab5c304687b0b2253`。physical cwd 是 P4 主工作樹，host 是 jcv-code-dev；本輪僅讀本機檔案、小型統計與寫本文，未呼叫 FinMind、未取新行情、未跑瀏覽器、未操作其他 VM。

## 1. 結論與 Claude 的不同

建議先做 **S1 的事件清單＋S2 的證據狀態呈現**。S3 可以定觀察方法、盤點資料，現在不能交付完整的採用後 20／60 交易日檢驗。S4～S6 分階段處理，先保留現行分數、席位與母體。

與 Claude 有四個實質差異：

1. **S2 的語意欄位已存在**：判斷包的 `gapStatus` 與 packet 的 `factorGaps.status` 已分 `pending`／`outlook`／`opposing`／`not_applicable`。先改善頁面與解讀即可，不必先改 packet。仍不能把「反向」或「不適用」合稱「已驗證不好」。
2. **S3 的問題不只是小樣本**：四版 canonical 判斷包主要是同一研究的文字、窗口註記與規則遷移；行情長序列多在判斷前。同日重播、多個 release 或工程 fixture 都不能增加獨立前瞻樣本。
3. **S1 不接受「只有分數變動才要簽」**：現行 §4.5 連文字變更都需提案。日常分級應沿用既有欄位／角色規則；代表股、方向與成員、規則仍由本人核准。若要減省這套程序，必須本人另行裁示。
4. **S4 不應全部硬湊三個價格**：沒有可稽核的同窗口假設就留缺件；保守／基準／樂觀不是信賴區間，不因多兩個數就更準。S5、S6 同樣先有資料與定義，再談擴充。

## 2. 查證位置與證據邊界

以下縮寫讓讀者可以直接回原件；沒有以 frozen-inputs 的副本代替 P3 canonical。

| 縮寫 | 本輪實讀位置 |
| --- | --- |
| P4 | `/home/chenkuichen/app/jcv-courses`（本文交付處） |
| W4 | `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；查核起點 HEAD `befc58c784f989676a587da0c0c1d088a383cc4b` |
| I4 | `W4/lecture/新手投資講座/industry-map` |
| A4 | `I4/archive/legacy-929`，原件封存，唯讀 |
| D4 | `/home/chenkuichen/.local/share/jcv-imap`，既有本機 raw／calculation／release 封存 |
| V4 | `/home/chenkuichen/.local/share/jcv-imap-v2-release-20261009-final`，既有 v2 封存 |
| P3 | `/home/chenkuichen/app/jcv-podcast`，consumer 源碼與已凍結 packet，唯讀 |

P4 主工作樹未含目前完整的 pipeline、archive、judgment，因此改查既有 W4，未切 branch、未搬檔、未改它。結構探索先使用 codebase-memory，P4 索引 generation 是 2026-10-08(Thu)，P3 是 2026-10-07(Wed)；coverage 回報 IMAP 未追蹤、scripts／P3 tools 被排除，以下結論均改由對應原檔與 `rg` 查證，未以 graph 的空結果推定不存在。

核心錨點：

- `I4/research/judgment/2026-10-09-c.json`：SHA256 `52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c`。
- `I4/research/rubric/2026-10-09-negval.json`：SHA256 `a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633`。
- `I4/schema/packet-v1.schema.json` 與 P3 的同名 schema 本輪 bytes SHA 相同：`d15c36781bd3e0e18808134844599945e1342690779e371753ae7db127f8eaac`。
- `P4/docs/specs/2026-10-08-industry-map-autoupdate.md` §4.5、§4.7、§8.1 是簽核／packet／consumer 邊界的依據。

## 3. S3：現有版本與行情究竟能做什麼

### 3.1 判斷／分數版本

`I4/research/judgment/` 可讀四版，每版都是 20 方向。**版本 ID 是字串識別碼，不等於當天可交易的訊號時間。**

| bundle ID | 規則 | 相對前版的實際差異 | 可以作何用途 |
| --- | --- | --- | --- |
| `2026-10-08-legacy929` | `2026-09-27-legacy929` | 課堂研究轉入 judgment v2；因子 observedAt 包含 2026-09-18(Fri)、2026-09-27(Sun)、2026-09-29(Tue) | 歷史重現與來源核對，不能假裝全部在 2026-09-18(Fri) 已知 |
| `2026-10-09-a` | `2026-09-27-legacy929` | 12 個 headlineTemplate 改為可每日重價的文字；分數輸入未更新 | 文案版本，不是新研究樣本 |
| `2026-10-09-b` | `2026-09-27-legacy929` | 18 筆 EPS 加 periodEnd；EPS 數值未更新 | 窗口有效性／新財報退出優先席的檢驗 |
| `2026-10-09-c` | `2026-10-09-negval` | 方向內容與 b 相同，換 rubricVersion，採負估值空間扣分 | 同資料比較規則影響；不算另 20 個獨立訊號 |

`research/approvals/` 的 a／b 日期修正版及 c 批准日皆為 2026-10-09(Fri)，validFrom 回溯至 2026-10-08(Thu)。**回溯生效不能當成當時已可取得資訊**；前瞻研究起點要取實際採用／首次可取得時間，另記有效行情日。

另有封存的 `A4/q4-selection-20260917/proof-extension/{r89-observer,r90-observer,r91-q4-audit}/observer-score-inputs.json`：各 20 方向、price_date／evidence_freeze 都指向 2026-09-18(Fri)。r89 為 `RESEARCH_ONLY_PENDING_REVIEW`，r90／r91 為 `APPROVED_FOR_OBSERVER`；這是研究修訂鏈，並非連續三日訊號。`D4/historical-replay-20260918.json` 也是 retrospective replay，不能當成當日已發布。

實際 bytes 可回查的行情版例子：

| 市場日 | 檔案／收據 | 能證明的範圍 |
| --- | --- | --- |
| 2026-10-08(Thu) | `P4/migration/industry-map/o1-production-20261009/continuation/first-packet.json`（b）；`W4/.tmp/imap-v32-o1-production/reader-packet.json`（c）；`V4/sequence/site/releases/*/packet.json` | 可比較同日規則／版本與早全版；重複發布不增加研究樣本 |
| 2026-10-08(Thu) | `P3/podcast/data/industry-map/versions/6be166798e40a95300cb2120da29e4d7ce2c932f5988349fb78e2e0b0a4db2bb.json` | P3 有一份可讀凍結版，c／negval；不是未來報酬資料庫 |
| 2026-10-12(Mon) | `W4/.tmp/imap-incident-20261012-readonly/release.json`，release `20261012-1540-bb3a2a8f` | 已封存的早版 manifest 顯示 c／negval、20/20 重價；該資料夾沒有 packet 原件，不能從 manifest 補造 20 筆行情或分數 |

本表是已讀封存的盤點，不是重新查讀正式機，也不是所有 runtime 的完整 release inventory。c 的現有 2026-10-08(Thu) packet 確為 1 priority、2 watch、17 none；2026-10-12(Mon) 未重算、不追加分數分布主張。

### 3.2 行情封存與品質限制

| 資料 | 本輪原檔查核 | 對 S3 的限制 |
| --- | --- | --- |
| `A4/raw/price-*.json.gz` | 62 個日檔，2026-06-22(Mon)～2026-09-16(Wed)；逐檔回傳日期與檔名相符，20 檔現行代表股均唯一；61 日收盤皆有限正數 | 全在 canonical 採用前。2026-07-15(Wed) 的 3491 收盤為零值，未定因，該筆不可直接算報酬；本輪未計算報酬 |
| `A4/raw/adj-*.json.gz` | 同樣 62 個檔名；61 日有效資料止於 2026-09-15(Tue)，20 檔均唯一且收盤有限正數；2026-09-16(Wed) data 為空 | 檔案存在不等於可用行情；provider 調整價也不等於精確股利再投資報酬 |
| `A4/derived/manifest.json`、`stocks.json` 與 benchmark raw | derived 截點為 2026-09-15(Tue)；TAIEX 價格序列 61 日止於該日，另有上市／櫃買分開的 benchmark 定義 | 這是先前 5／20／60 日的回顧統計，不是判斷之後的績效 |
| `A4/q4-selection-20260917/proof-extension/r72-fixed-model-reprice-20260918.json` | 2026-09-18(Fri) 官方重價封存，33 筆模型、其中 20 方向代表股；另有逐公司或官方日資料原件 | 單日重價與零散日期，無完整後續 20／60 日窗口 |
| `D4/calculations/20261008-0000-989c3048/inputs.json` | market snapshot 有個股與 benchmark 的 5／20／60 日 windows；20 日是 2026-09-08(Tue)→2026-10-08(Thu)，60 日是 2026-07-14(Tue)→2026-10-08(Thu) | 仍是往前看；packet 只投影當日 close，未輸出完整序列、成交額或波動率 |

**可行性結論：現在可做來源／版本對齊、同日規則敏感度、缺件與樣本成熟度報告；不能做完整的採用後 20／60 交易日描述性檢驗，更不能校準勝率或調權重。** 目前所查來源沒有完整可用的前瞻窗口；不能把研究後知資料套回六月訊號，也不能拿舊的 60 日漲幅當成 S3 的未來 60 日結果。

需要補齊的是：每個訊號首次可取得時間與 exact packet SHA、之後交易日價格／公司行動／除權息口徑、同市場 benchmark、停牌／缺價處理與實際成熟日期。交易日用封存且已驗的 calendar 計算；本輪不手算 epoch，也不補取資料。正式對外報酬仍須依資料誠實鐵律完成官方／第二來源與相應日期新聞交叉確認，raw SHA 與年份檢查不能替代雙證。

額度：**本輪新增 FinMind 呼叫為 0**。先重用正常發布已封存的合格資料不增加 API 用量；但「日後必要資料都能零額度補齊」尚未證明。缺檔若要回填，需另定 exact 缺日期／代碼／dataset 與預算，遵守既有每日 20-call 保護；不默認開一輪 20／60 日回填。

S3 的方法先凍結再看結果：同日只採一個決策版本，早／全版相同不重複計樣；分清舊規則與 negval、代表股更換與母體；個股對上市／櫃買各自 benchmark；20／60 **交易日**窗口、成熟／缺件數與分組樣本數一起報告。描述性只說關聯；共同市場與重疊窗口不能當成獨立勝率證明。

## 4. S2／S4／S5：packet 與 P3 的實際影響

現行路徑是 `I4/pipeline/assemble.mjs:calculateDirections` → `lib/packet-projector.mjs:projectPacket` → P4 schema／release bytes → P3 `podcast/tools/prepare-industry-map.mjs:remoteCandidate/validPacket` → freeze → `lib/industry-map-binding.mjs` 的 brief／consumed 綁定 → recording gate。P3 用自己的 schema 副本，不會隨 P4 檔案自動更新。

| 提案 | 可沿用的部分 | 超出現行契約的部分／P3 影響 |
| --- | --- | --- |
| S2 | `factorGaps` 已有四種狀態、label、可選 reason；`majorGaps`／`seatExclusions` 可解釋現在被排除的原因。頁面 `page-v3.mjs:gaps` 目前主要組合 label，尚未逐項呈現下一個驗證事件 | 只把既有 reason／狀態顯示清楚，packet schema 可不變。若加入結構化 `nextEvent`、日期或第五種 status，現行 `additionalProperties:false`／enum 會拒收；要協同更新 assembled、projector、兩端 schema 與 consumer 驗證。升席還要總分／估值／可比／缺口／到期都過，不能保證補一項證據就升席 |
| S4 | `scenarios[]` 契約允許核准的 `stress`／`sensitivity` fairValue 與 upside、不進分數；但現行 assembler 初始化為空，已讀 c packet 也全為空。可先呈現既有 `rankingSensitivity`，基準仍是 `valuation.fairValue` | 正式的保守／基準／樂觀區間不是既有 scenario 的自動同義詞。新增 valuation 區間或情境門檻欄位會被 schema 拒收；新增情境仍需判斷採用／assembler 投影接線，若改判斷包就改 judgment SHA，不能直接把兩個端點塞進去。PB peer-relative 模型的基準還隨同業收盤變，不是固定單一價 |
| S5 | full snapshot 有 20 日窗口，若欄位合格可先描述已有漲幅；不把「已漲多」自動說成風險或賣出訊號 | 現行 packet 無 riskFlags、成交額序列、波動率。流動性／波動需合格日序列與窗口定義；旗標增欄會被 P3 schema 拒收。早版保留的 full 熱度可能是舊市場日，不能算成錄音日同日風險 |

共同影響不能只算「加欄位」：

- projector 使用 `DIRECTION_FIELDS` 白名單；在 assembled 偷加欄位可能根本不會進 packet。即使放進了，strict schema 也會阻擋。不得以放寬所有 `additionalProperties` 或借用 headline 偷渡結構化數據來省工。
- P3 `industry-map-policy.json` 釘住 c 的 judgment SHA 與 negval rubric SHA；新判斷包即使 schema 不變，也須由 P3 owner 審查 policy 與預期情境，否則發生 judgment-mismatch／schema-invalid。
- packet bytes 的任何變動都須重新綁 release manifest SHA；已有 research／writing／consumed 的當集不可隨意換版。本輪只列影響，不改 P3，也不把本機 schema 相同當成 live consumer 驗收。
- `applyDiff` 的 tracked 欄位目前是 scores、seat、seatExclusions、expiry。只改事件解釋／scenario／風險而數字不變，不能依賴現有「今日變化」自然出現研究更新；需另定研究更新摘要語意，避免用假分數變化充當 Podcast 增量。

## 5. 現行「待驗」比例與每項下一個驗證事件

統計母體只取 c 判斷包的 **20 方向 × 4 因子＝80 格**；不把催化三個布林、估值或整個方向狀態混入分母。

| 因子 | pending | outlook | opposing | not_applicable | 完整成立（level 1） |
| --- | ---: | ---: | ---: | ---: | ---: |
| 轉 | 11 | 5 | 0 | 3 | 1 |
| 缺 | 14 | 3 | 2 | 1 | 0 |
| 漲 | 16 | 3 | 1 | 0 | 0 |
| 財 | 0 | 0 | 1 | 0 | 19 |
| 合計 | 41 | 11 | 4 | 4 | 20 |

- 狹義 pending＝41/80＝**51.25%**，涉及 18/20 方向；pending＋outlook＝52/80＝**65%**，20/20 方向都有至少一項未完整驗收。
- 0 分也恰有 41 格，但口徑不同：33 pending＋4 opposing＋4 not_applicable；另外 8 個 pending 已採 level 0.5。因此「0 分都是待驗」與「待驗都沒得分」都不成立。
- 11/20 方向催化 event／dated／profitLink 都是 false；5/20 有事件與窗口但無 profitLink；4/20 三項皆 true。這是另一個分母，不併入 65%。
- 判斷包沒有 `nextEvent`／`expectedDate` 機器欄位，80 個因子的 validUntil 都是 **2026-11-14(Sat)**。那是證據到期，不是公司的公告日，也不能推論有 80 個事件會在該日發生。

下表涵蓋全部 41 pending 與 11 outlook。P＝pending、O＝outlook；「半」表示已採 level 0.5。事件是從現有 reason／catalyst 推得的**待研究檢核項**，不是新增已簽核判斷或已確認行事曆。各項實際公告／法說日期均待補；Q3／Q4 只是包內窗口，不能虛填某一天。

| 方向／代表股 | 未完整驗收因子 | 下一個可驗證事件／資料（逐因子對應） |
| --- | --- | --- |
| ODM／伺服器 3231 緯創 | P 缺、漲；O 轉 | 缺：成品未交訂單／交期／可供量；漲：同規格售價與成本拆分；轉：平台交貨後的新業務營收與本業獲利橋 |
| 高速交換器 2345 智邦 | P 轉半、缺、漲 | 轉：800G／系統整合占比與利潤；缺：交換器實際供需缺口；漲：同規格售價。Q3 放量不能自動當 Q4 新事件 |
| 散熱 3017 奇鋐 | P 缺；O 轉 | 缺：產品交期／缺口；轉：包內 Q4 ASIC 水冷量產後的產品收入及獲利占比。原漲因子 opposing 不列作待驗 |
| NOR／DRAM 2344 華邦電 | O 缺、漲 | 缺：中高容量 NOR 供給／良率／認證與交期實績；漲：報價展望轉實際成交價與成本。原轉為不適用，不要求硬補新引擎 |
| CCL 6213 聯茂 | P 轉半、缺、漲半 | 轉：低損耗材料量產與獲利占比；缺：CCL 成品缺口而非原料風險；漲：售價／產品組合／原料成本拆分。Q4 產能與利用率實績可協助查核 |
| 光通訊 6442 光聖 | P 漲 | 漲：同規格光被動產品實際售價；頻寬升級不等於漲價。原缺為原料卡出貨的反作用 |
| ASIC 3661 世芯-KY | P 轉半、缺、漲 | 轉：N3 爬坡後量產統包收入與持續利潤；缺：服務可供量／投片供需，而非風險敘事；漲：同服務價格與組合拆分 |
| BBU 6781 AES-KY | P 轉半、缺、漲 | 轉：BBU 新業務占比與單組利潤；缺：合格供給與訂單差額；漲：單位容量同口徑售價。包內尚缺可稽核 Q4 原件 |
| 製程耗材 1560 中砂 | P 缺；O 轉、漲 | 缺：滿載時客戶是否仍買不到／交期；轉：擴產與產品線升級的產品別利潤橋；漲：ABU 調價實際成交與公司披露，不只投顧報導 |
| 先進封裝 2330 台積電 | P 轉、缺、漲 | 轉：可辨識的新業務收入／獲利結構；缺：CoWoS 等當期缺口量與交期；漲：同產品定價。例行股利不是新催化 |
| ABF 3037 欣興 | O 轉、漲 | 轉：高階 AI 組合與本業利潤橋，隔開業外；漲：ABF 同規格實際報價。原料壓力的缺 opposing 保留原意 |
| 重電 1519 華城 | P 漲；O 缺 | 漲：同規格設備調價／成本；缺：長交期與產能／在手訂單對照。舊簡報的年度建廠預期不能補作已確認 Q4 日期 |
| 廠務 2404 漢唐 | P 轉、缺、漲 | 轉：新服務或業務占比與利潤，不只是原有在手工程；缺：服務交付供給缺口；漲：同服務合約價格／成本。全年認列背景非 Q4 新事件 |
| 被動元件 2327 國巨 | P 轉、缺、漲半 | 轉：新品引擎的收入／本業利潤；缺：實際產品缺貨而非利用率題材；漲：價格、組合、投入成本分拆 |
| 藥品 6446 藥華藥 | P 轉半、缺、漲 | 轉：ET 核准後新增銷售／利潤；缺：特定產品供給差額；漲：同品淨售價。包內另記中國 ET 預計 2026 年 11 月取證，僅月份／預期，未有精確日期或 Q4 收入認列 |
| 金融 2883 凱基金 | P 轉、漲 | 轉：新基金／業務管理費與獲利；漲：先定金融業可比的具名價格改善資料，再驗。缺已屬不適用；不能拿籌資額當獲利 |
| 資訊服務 3029 零壹 | P 轉、缺、漲 | 轉：新產品／客戶收入與利潤橋；缺：服務交付供給與需求差額；漲：同服務價格／成本。包內法說無 Q4 具名事件 |
| 醫材 6782 視陽 | P 轉、缺、漲 | 轉：新產品／客戶帶來的實際獲利；缺：產品供給缺口；漲：同品價格。歷史季度圖不當成未來 Q4 事件 |
| 塑化 1303 南亞 | P 漲半；O 缺 | 漲：電子材料同規格成交、組合、銅價／成本拆分；缺：高利用率之外的未交訂單／交期。包內 2026 年 10 月投產預期只給月份，利潤仍需實績 |
| 低軌 3491 昇達科 | P 缺、漲；O 轉 | 缺：產品訂單與可供量／交期；漲：同品實際價格；轉：AI RF 併購後可持續本業利潤，拆併表與一次性項目。Q4 訂單高峰要等實績，不預先加分 |

補充現成材料：`A4/.../r118-candidate-basket/basket.json` 的五筆候選有自然語言 `next_check`，其中現行代表股只有緯創、華邦電、世芯-KY 三檔，另兩檔是技嘉、勤誠。可當研究起點，不能說 20 方向的日期／逐因子事件已備齊，也不能重新把過去的 9 月檢核事項說成未來公告。

## 6. S1～S6 表態與補充

| 項目 | 表態 | 建議與簽核邊界 |
| --- | --- | --- |
| S1 | 修改後同意 | 固定週一整理本週可驗事件，週二依既有程序審；財報／法說／認證／供需證據到來時才提分數變更，不為週更硬改判斷。沿用現行角色簽核；如要「文字免簽」或改固定責任與時程，需本人批准程序變更 |
| S2 | 同意，縮小第一階段 | 先展示既有四種狀態、reason、目前席位缺件；零分不等於公司差。事件先在私有研究清單建，未確認日期填未知；要入判斷包仍走提案／簽核。新增狀態、升席判準或公開資料範圍需本人裁示 |
| S3 | 同意方法；反對現在交付勝率／調權重 | 先建前瞻樣本台帳與成熟度報告，保留規則。描述性分組也要報缺件與小樣本，不以 4×20 計獨立樣本。權重／門檻變更本人專屬；新增行情回填／額度另案 |
| S4 | 修改後同意 | 只在同一估值方法／窗口下提供有來源的敏感度，先呈現已有排名敏感度；估值情境須補接線與批准，不強制全 20 檔三點。基準算法／EPS／倍數採用走現行程序；計分、席位若改採區間需本人簽核。不同 PE／PB／PS 不平均或取交集 |
| S5 | 修改後同意 | 先定每項旗標的窗口、單位、缺件與市場日；資料不完整顯示未知，不當作無風險。近 20 日漲幅可先呈現原指標；流動性與波動先確認序列。若旗標影響排序／席位就是改規則，需本人簽核；純展示仍需來源與相容性審查 |
| S6 | 同意季度檢視；暫緩全方向擴為 2～3 檔 | 先由需求挑少量方向試研候補；既有 basket／33 筆模型只是來源，不自動合格。候補顯示也可能增加 critical set／早版資料要求與研究負擔；加入 members、代表股或方向都需本人簽核。20 方向契約與 baseline 不能悄悄變成 40～60 筆席位 |

**S7：補一份「首次可取得時間」與驗證台帳。** 每個提案綁來源時點、包 SHA、實際採用時間、預期事件、驗證條件、未知日期、事件後結果。這是 S1 能追待驗、S3 不偷看未來的共同基礎；先私有、以必要欄位維持，不自建另一套分數。本輪只提案，不建立台帳或改原件。

**S8：把研究更新與價格換級分開說清楚。** Podcast 最有價值的增量可能是「新原件出現但判斷仍待驗」，不必只有排名變化。維持 packet 作為 IMAP 數字唯一入口，研究脈絡依 P3 editorial recheck；不能為了讓「今日變化」有內容，降低證據門檻或塞入未採用情境。

## 7. 需要本人拍板的事

1. **第一階段優先序**：是否先做 S1＋S2＋S7（事件台帳、四種證據狀態與原因），沿用既有計分／簽核／20 方向，S8 研究摘要由 P3 owner 另接；不採「只有分數變動才簽」。
2. **S3 的驗證口徑**：是否採先凍結方法、累積真正前瞻 20／60 交易日成熟樣本、先報缺件與描述性結果；這輪不調權重／門檻、不以舊回顧行情充績效、不追加 FinMind 回填。
3. **S4～S6 的範圍**：是否先限有來源的既有排名敏感度與不入分資料呈現，暫緩全方向三點估值／候補擴充；凡新基準、旗標門檻或母體變更，另提完整方法、研究工作量與 P3 契約影響後再裁示。
