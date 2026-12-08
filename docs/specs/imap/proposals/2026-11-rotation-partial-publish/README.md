# 輪替局部發布規格修訂提案

本提案把可定位到單股的資料缺件改為隔離當股，並以新版契約發布其餘有效方向；政策、來源及日曆等全局錯誤仍整版 STOP。
本人目前不用動手；本提案隨 R5／R9 一起簽，簽核前現行整版停更與代表身分 owner-only 規則照舊有效。

狀態：**pending，尚未生效**。依據為 [JC-65 工程計畫](../../2026-11-17-rotation-engineering-plan.md) U0、R5／R9，以及 jcv-self-media `40b2430` 的 `research/docs/imap/rotation/{README.md,P4-HANDOFF.md}`。本次另納入 RS-36 `5bb01bd` 的 `research/docs/imap/rotation/qa/README.md`，研究建議與本人採用分開。RS-35 `511e150` 的候選池仍待 R1，不能當作採用授權。本提案不修改原規格、舊 schema 或既有 writer（實際寫入發布結果的程式）。

## 待簽 from／to

行號固定對照 P4 `809a3ce` 的 [原規格](../../../2026-10-08-industry-map-autoupdate.md)；這六處原文在本票均未改寫。

| 位置 | From（目前有效） | To（待 R5／R9 批准） | 原因與適用範圍 |
| --- | --- | --- | --- |
| 63，G4 | 任何檢查失敗都不發新版，保留上一版並顯示停更。 | 新輪替通道先分全局 STOP 與逐股隔離；只有後者可產生完整或局部新版。舊通道仍照原 gate。 | `ROTATION_STOCK_*` 不能等同全局失敗；政策／池／來源／日曆不可驗仍不發新版。 |
| 76，非目標 | v1 不發布只有行情、沒有分數的版本；規則失效整版停更。 | 舊 v1 照舊；新通道保留二十方向，有效方向才顯示當日價、分數、估值與排名。待補方向四者皆 null；規則失效仍整版 STOP。 | 局部版有可辨識的新版本與 scope，不把待補方向變成只有今日行情。 |
| 149，公告快照 | 擷取失敗或結果不明時，不假設沒有新季報，整版停更。 | 來源整包可信、可驗且非空時，能定位到單股的缺列／歧義／過期只隔離該股；不能據缺列宣稱公司未公告。 | 保留原 `G-DATA-03` 及 raw SHA，另加逐股原因碼與 code／directionId。整包空件或 SHA 不可驗照舊 STOP。 |
| 227，本人專屬 | 代表股、方向清單與成員、規則、公開路徑只能由 owner-ruling 批准。 | R9 可明簽 exact policy／pool／工程／基準及有效期，委任在已簽池與參數內導出每次 selection／新 judgment；池增刪、規則、方向定義、跨季與展期仍本人另簽。 | 自動選擇沿父授權，不把 owner 改成模型角色；原採用鏈及 Claude 研究審查不被取代。公開路徑仍另案批准。 |
| 315，公告失敗 | 公告快照擷取失敗或結果不明，一律整版停更。 | 同 149 的分流；非空、可驗整包中的單股 absent／ambiguous／stale 可隔離。傳輸失敗、整包無法解析或無法定位的矛盾仍 STOP。 | 可定位性與整包可信度都須有收據，不能只把 `G-DATA-03` 放寬。 |
| 316，規則效期 | 評估日不在規則有效期內，整版停更。 | **維持整版 STOP**，同時要求輪替政策在有效期內、R1～R9 完整且沒有未解問題。 | `ROTATION_RULE_INVALID`／`ROTATION_POLICY_INVALID`；局部發布不延長任何效期。 |

## 原因碼與停止邊界

以下是新版通道的原因碼提案；U0 只固定契約與提案，不實作資料分流。原 gate 碼保存在 `originalReasonCode`，不能覆寫歷史錯誤。資料隔離與全局 STOP 的判定由 U1／U2 提供可重算證據，U5／U8 消費。

| 新原因碼 | 範圍 | 發布與狀態 |
| --- | --- | --- |
| `ROTATION_POLICY_INVALID`／`ROTATION_POOL_INVALID`／`ROTATION_STATE_INVALID` | 政策、池或 state 缺簽／損壞、未知版本、錯引用／SHA、過期 | 整版 STOP；現存無效政策不得靜默改走自選或重建初始代表。政策檔確實缺席才可走未修改的舊路。 |
| `ROTATION_CALENDAR_INVALID`／`ROTATION_RULE_INVALID` | 交易日、評估日、規則或全局窗口無法確認 | 整版 STOP，不能把全局缺一天當成個股缺件繼續連勝。 |
| `ROTATION_SOURCE_EMPTY`／`ROTATION_SOURCE_UNVERIFIABLE` | 必要來源整包空、整包格式壞、raw／CAS SHA 不可驗、無法定位的資料矛盾 | 整版 STOP。CAS 是依內容指紋保存原件的儲存區；讀不到可信原件就不能發布。 |
| `ROTATION_MARKET_COVERAGE_INVALID` | 原全市場有效行情未達 95% 或全局官方查核不成立 | 整版 STOP；畫面 X／20 不能拿來取代全市場門檻。 |
| `ROTATION_STOCK_ABSENT` | 可驗非空來源中缺單股／必要端點／peer 列 | 隔離當股，保留 code、市場、raw refs 與資料日。peer 是估值需要的同業，缺它時影響依賴它的候選。 |
| `ROTATION_STOCK_AMBIGUOUS` | 能定位到單股的多筆或來源矛盾 | 隔離當股，不選第一筆，不靠上季 carry 消除歧義。 |
| `ROTATION_STOCK_STALE` | 單股來源、研究、財報／EPS 窗口過期 | 隔離當股，不借別股研究、不展期。 |
| `ROTATION_DIRECTION_PENDING`／`ROTATION_PIN_INVALID` | 現任無法計算或釘選股失效 | 保留方向卡與身分，四種當日結果 null，列待補原因與最後完整日期。釘選失效不自動改釘其他股。 |

缺一名挑戰者只排除該股，現任仍可計算時該方向照常排名；現任不可計算才使方向待補。方向內全缺時也不借用其他方向的公司。補位仍等 R3／R4 的週決定、連勝及生效日額度，不能因缺件即刻挑最高分。RS-36 Q6 已明確建議，現任只有財因子或估值的新當選資格不足、但研究及計算有效時，仍用其可算 score 比八分，不改走補位。JC-60 的白名單、期限及 exact 綁定獨立有效；Q7 尚待本人，研究建議第一版不把舊 A 掛到輪替衍生包，carry 現任待補且不計 active X，舊路有效 A 原 bytes 不變。

## 新版本與局部畫面

提議新版 envelope（資料包外層格式）的名稱固定如下，實際 schema 由 U5／U7 新增。本票的五種輪替 sidecar 先使用各自 `imap.rotation-{policy,pool,state,selection,transition}/v1`、`version: 1`；sidecar 是與舊資料包分開保存的關聯檔。

| 消費資料 | 新版本／通道提案 | 契約要求 |
| --- | --- | --- |
| assembled | `imap.rotation-assembled/v1` | `channel: rotation`；`scope: rotation-full` 或 `rotation-partial`；始終二十方向，逐方向 `availability`、最後完整日期及原因。 |
| packet | `imap.rotation-packet/v1` | 同 scope，白名單公開投影；帶 `selectionRef/rotationPolicyRef/poolRef` 的可公開識別資訊，不公開內部路徑、批准原文與 review。 |
| manifest／status | `imap.rotation-release/v1`／`imap.rotation-status/v1` | 同一提交身分綁 policy、pool、input、prior state、selection、transition、adoption 與各輸出 bytes；區分局部版及整體 STOP。 |
| adoption sidecar | `imap.rotation-adoption/v1` | 關聯新判斷包與已生效 selection。精確語義待 Q9／R7／R9，不擴寫既有 prediction v1。 |

只有成功 full 的同日輸入可推進輪替決定；`critical-early` 不做換手決策，維持既有通道。新版 `rotation-full` 表示二十方向都能計算，仍不自動代表帳本可收件。公開 URL、current 指標的實體位置與正式切換由 Q11／R9 及另案部署批准；本提案不新增公開路徑。

局部發布必須同時符合：

- 桌面、手機及頁首都保留二十方向，顯示「有效 X／20」及待補名單，X 的定義是有合格現任資料且可完成原方向計算的方向數。
- 僅對這 X 個方向計算當日排名。待補方向的 `close/scores/rank/valuation` 為 null，既有身分仍可顯示，但不得把昨日價、分數或排名當今日值。每卡列最後完整日期；從未完整則 null 並明示尚無完整資料。
- 允許 19／20 與 0／20。0／20 只有在全局輸入可信、逐方向均有可定位的缺件證據時成立；二十張卡都待補，圖表無有效點，不能除以零或取第一股硬畫。
- 保存最後完整榜單與原基準；當日局部版不能覆寫或冒充完整歷史。coverage 的 X／20、全市場 95% 與帳本收件資格是三種不同檢查。
- 任一方向待補、carry 或 pin-invalid，整張新版快照不新增預測或觀察；舊 A 仍按原股與原窗口處理，F／G 保留原身分規則。盲點與 pending／undetermined 都保留，不用畫面更新冒稱帳本成功。

## 受影響消費端與接線門

| 消費端 | 必須另票補的支援 |
| --- | --- |
| `pipeline/{run-live,assemble,publish}.mjs`、`lib/{snapshot-validation,packet-projector,packet-validation}.mjs` | U1～U5／U8 用新入口及 adapter 消費新版；舊檔在準備期保持 bytes，不在舊 v1 塞 null／額外欄位。 |
| `render/page-v3.mjs`、`page-v3-chart-data.mjs`、`page-v3-notes.mjs`、`page-v3-client.js`、`page-v3-charts.js`、`page-v2.mjs`、`candidate-page.mjs` | U6 新 renderer／adapter 統一處理 null、X／20、歷史日期及全缺情境，桌面 1280×800 與手機 390×844 驗證。 |
| `scripts/imap/{monitor,production-monitor}.mjs` | U8 新版 reader 分清完整／局部／待補／STOP；原監看要求 repriced=20，未接線前不能拿局部版發布。 |
| `ledger/{accepted-snapshot,registration,daily,intake-contracts,projection,store}.mjs` 及 JC-63 匯出／收件／讀回 | U7 新版 adapter 與 sidecar；完整來源、採用及備份均可重建，原 A/F/G 指紋不改。partial／carry／pin-invalid 整份拒收。 |
| `pipeline/filing-carry-policy.mjs` 及 JC-60／JC-62 組裝鏈 | 保留舊政策閉包。新 judgment 或實作需另簽 exact 綁定，不能手改舊 SHA 或自動增加名單。 |

U5 在 U6／U7 未齊時不得接 writer；U8 在監看及恢復契約未齊時不得切正式入口。R5 批准分流行為，R9 批准本修訂 exact refs、政策／池／工程／基準及有效期；R1～R9 全部門與二十交易日影子驗收仍各自保留。

## RS-36 待本人決定及 addendum

Q3、Q5、Q6、Q10 的唯一研究建議已寫進 U0 契約及合成例，仍待相應 R 項採用；Q1 只完成欄位盤點，Q2 研究內容留 RS-33 補件。以下五題沒有代填 ownerRef、decidedAt、approvedAt 或 adopted；policy 的 questions／authorizations 必須保留 pending 或確定原件 refs。

| 題目／addendum | 本提案列入的研究建議，尚未批准 |
| --- | --- |
| Q4／A5 | 局部發布保留政策／池／state／日曆／整包來源／CAS／SHA／95% 全市場門的全局 STOP。0／20 明示全部方向待資料、每卡原因與最後完整榜單，不產生今日排名或首股圖。 |
| Q7／A5 | 第一版不承接 JC-60 舊 A 到衍生包；carry 不計 active，不累積勝日。normal→replacement 清原 streak，新人合格當日從補位第一勝重算；現任恢復則轉 normal 再清零。另簽 carry 是後續選項，不能擴舊批准。 |
| Q8／A6 | 建議 pin 與一次性覆寫均在指定日成功 full 提交生效。pin 含首尾最多二十交易日、不跨政策期；code 須等於提交後現任，釘另一股須同時有換股授權。進入／解除／到期清 streak，pin-invalid 不自選。覆寫先占當日兩席，取代 pending 須記 superseded；超額另有 exact exceptionRef、指定日／方向／上限／終時，不得永久豁免。這些指令格式由 pinRef／pendingDecisionRef／Q8 refs 保全，U3／U8 依本人決定實作。 |
| Q9／A7 | 建議 sidecar 純關聯，舊 prediction v1 bytes 及 A/F/G 指紋不變；OPS-11 另驗 adapter。partial／carry／pin-invalid 全拒新收件，同日先前完整快照只可重驗原件使用，不能補登後生效新股。統計同列全部到期與可結算覆蓋，不隱藏 undetermined。 |
| Q11／A8 | 建議先走 2027 原兩步採用，輪替另簽另啟用；O1～O6 與 R1～R9 分開，R9 要政策、池、逐股研究／review、工程、seed／基準、日曆、R5 修訂、R7 確認、R8 影子及全部必需 consumer 的 exact refs。缺任一門維持單代表，部署另案。 |

A1 已反映在比較限制、seed、peer／曝險與逐股 pending 欄位；A2 保存 raw 有理數端點且顯示才 half-up；A3 明分 pending／effective／cancelled、次日 full 提交與跨日不順延；A4 明分 gap 與 route margin，補位現任持續缺件不清新人的勝日；A8 的試點、60 日暖身、20 日事前影子、120／60／20 固定分母及零容忍門均已納入契約草案。合成件只驗這些定義，不能當真影子或本人已簽。

## 回退與本票驗證界線

準備期回退是撤回並列新元件與本提案，舊 IMAP 原件不需修改。正式啟用後的回退另案先停新 writer，保全不可變 state／selection／transition／adoption、最後提交指標及未完成 intent，再恢復最後仍有效的已批准單代表鏈；過期研究或政策仍 STOP。舊 A 不換股、不改 rule SHA，JC-60 不隨輪替回退改動。

本票只以合成正負件驗 U0 契約、RS-36 精確數值及狀態欄位，並以既有 fixture 比較舊 assembled／packet／render bytes、STOP 原因及指紋；沒有實作局部發布、來源隔離、完整選擇引擎、委任採用、真影子或部署。policy `questions` 明分 pending、research-recommended 與 resolved；研究唯一建議不等於本人採用，R1～R9 仍全部待簽。
