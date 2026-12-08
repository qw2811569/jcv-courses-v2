# 輪替影子窗口與離線收據規格

60 交易日暖身與固定 20 交易日影子的離線核對工具已備妥，本票沒有跑真影子。
本人現在不用動手；研究與資料額度附件齊全後，再由 Assistant 提固定日期、版本與缺件退回門檻給本人核對。

依工程計畫 R8，只固定方向 1 ODM／伺服器、3 散熱、11 ABF 載板各兩股的已簽範圍。真代碼、seed 與逐股資格從待交的同版 R1 exact pool 讀入，本工程不建立真池。六候選不擴成全圖四十股的研究試跑。二十方向畫面的完整性另有分母，不能拿試點三方向推估全圖穩定性。

## 開跑前固定的資料

| 欄位 | 本次值或條件 |
| --- | --- |
| firstShadowDate／lastShadowDate | pending；一次凍結連續 20 個交易日，不能事後挑掉失敗日或換起日。 |
| warmupFrom／warmupUntil | pending；首個影子日前連續 60 交易日，另保留更前一個價格端點，以便重算 60 日報酬。 |
| calendarRef | pending；逐日列交易日、假日與臨時休市的 exact 版本。`calendarSessions` 是凍結交易日日序，`versions.calendar` 與 `window.calendarSha256` 都須等於其 canonical JSON SHA。工具依同一日序重建暖身、價格起點與二十日窗口，逐欄比對，不能只交長度正確的日期陣列。工具不猜未來交易日。 |
| seed／initialState／baseline | pending；本人指定原代表、生效日／市場，不能暖身後挑最高分當起點。暖身用來建立連續窗口及狀態，所有輸入仍只限當時可得。 |
| policy／pool／research／review／peer | pending；每份 repo、40 位 commit、path、64 位 SHA、availableAt、有效期。R1 名單已簽不代表逐股可用。 |
| implementation | 使用 U8 engineering manifest 的確定閉包；正式 reader／wrapper 改動後須重出版本。 |
| 資料源與額度 | pending；端點、用途、每日 request cap／總 cost cap、停止門與 owner；未授權不抓真資料。 |
| pendingRatioLimit | pending；不得用工程任意數字替本人簽。未填時工具一律 RETURN；合成件填 0 只驗零缺件分支。 |

point-in-time 是只用當時已能取得的原件：保存原公告／取得時間、raw SHA、首次可用時間、研究／review／批准 availableAt、修訂版本與絕對有效區間。cutoff 後才可用的資料不得回填前日。更正原件另存新版本，不能覆寫舊日；換政策、池、研究或工程版本須開新固定窗口，不能把前後樣本混作一份 20 日報告。

Q7-B exact 未簽或過期，真影子也不得 carry；只許保留缺件原因。研究、peer、法定期限、source／target、同事件舊 A 終點的交集仍要逐股重驗。R9 前取得真影子只表示另外授權的研究觀察，不能發正式採用或寫 site/current／正式帳本。

## 固定分母與報表

- 候選可用性：6 股 × 20 日＝120 candidate-days。缺一日仍算 6 個缺件，不能縮分母。同股跨方向的重複出現不擴成獨立研究樣本。
- 試點方向待補：3 方向 × 20 日＝60 direction-days。pending／carried／active 互斥；carried 另列，不混入 active 或抹掉未取得當季資料的比率。`pendingDirectionRatio=pendingDirectionDays/60`，並同報 carriedDirectionDays／60。
- 全圖工程覆蓋：20 方向 × 20 日＝400 direction-days，另表記錄全圖 active／carried／pending。離線試點工具不憑六股收據推算另外十七方向。
- 換手表：directionId、fromCode／toCode、decisionDate、decisionSelectionSha、effectiveDate、eventSha、intentSha、priorStateSha／nextStateSha、route、原因、pin／自動分組。週決定與次交易日生效各有欄位，重試沿相同 eventSha。

## 日收據格式

每個 full 日都有一份不可變收據，使用 `rotation/shadow.mjs::shadowReport()` 的欄位：

```text
date, cutoffAt, intentSha, priorStateSha, nextStateSha
versions: policy, pool, seed, research, calendar, implementation（完整 SHA）
inputs[]: sha256, availableAt（每份來源的完整原件清單，截止前可用）
candidates[6]: directionId, code, status=active|pending|carried
directions[3]: directionId, status=active|pending|carried
turnover[]: directionId, decisionDate, decisionSelectionSha, effectiveDate, eventSha
failure: 原失敗碼或 null
recoveredBy: 恢復 intentSha 或 null
recoveryOf: 原失敗 intentSha 或 null
```

主流程 start／finish、U5 manifest／record／pointer、原始 selection／transition／採用、頁面 SHA、U7 接受／拒收／待重試收據另以 exact refs 連接日收據。失敗與恢復必須雙向引用已存在的 intent；不能填一句「已恢復」。同日相同 bytes 重試只算一次，異 bytes 同日收據拒收，改日到期不能續用昨天的 carry。

工具輸出 `window`、`versions`、`receiptDays`、`missingDays`、固定 `denominator`、候選／方向待補數與比率、carried 數、`unverifiedCarryDays`、`turnover`、`failures`、`returnGate`。所有本票輸出都有 TEST/SYNTHETIC、realShadow=false、activationApproved=false。

## 退回門與驗收方式

缺日不刪除，照固定分母補入缺件，RETURN。任何未來資料、版本漂移、斷裂 state、scope／同 intent 異 bytes 或跨日重用 intent，立即拒收整份報告。

這個摘要工具不重開 Q7-B 批准、來源 raw 或 U8／U5 完成原件，所以任何候選或方向標 carried 都列 `unverifiedCarryDays` 並 RETURN；`approved=true`、期限字串或 caller-made 證據無法解除。實際新入口仍由 U4b 重開 exact 綁定，並在提交前核實際期限，與摘要計數工具分開。

凡有 failure 都 RETURN，恢復引用僅列為 `recoveryStatus=requires-original-readback`，不能靠自指、循環引用、另一個同樣失敗的日收據或 `TEST_COMMITTED` 字串宣告恢復成功。真正的失敗／恢復原件須由外層逐一重開 U8 start／finish、U5 commit／completed 及 U7 收件；本工具沒有實作該原件驗收，所以即使摘要互相引用也不會自動放行。這不影響另外實跑的 U8 SIGKILL 與恢復測試收據。缺件比率門檻未簽或超標也一律 RETURN。可保留原窗口補完整原件，不移動窗口；窗口重開須另列理由與完整舊結果。

真實收據全齊後，RS 核研究／PIT 與缺件解釋，工程核三方向換手／全圖覆蓋與失敗恢復，維運核隔離、帳本／備份與 native 讀回，再交本人決定 R9。`TEST_ACCOUNTED` 只代表合成收據的離線計數分支通過，不能當市場穩定、真影子完成或啟用批准。
