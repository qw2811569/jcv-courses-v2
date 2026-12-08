# 輪替契約 U0

五種 v1 契約與局部發布提案已建立，後續 U1～U8 可沿用固定檔名、欄位與內容指紋算法。
本人目前不用動手；提案隨 R5／R9 一起簽，本目錄沒有啟用輪替。

依據：[JC-65 U0](../../../docs/specs/imap/2026-11-17-rotation-engineering-plan.md)、jcv-self-media `40b2430` 的 `research/docs/imap/rotation/{README.md,P4-HANDOFF.md}`。本目錄與舊 `industry-map/` 並列，沒有被舊 publisher 的 codeClosure 掃入，也沒有舊入口 import 本目錄。RS-36 補充固定於 `5bb01bd5a32ef85cbf04c74afa2816d057b56f6f` 的 `research/docs/imap/rotation/qa/README.md`，原件 SHA256 為 `4eda594cf7684c64ea8e045b42e7b222ed0494ff0659310d24d939c7da3f4c18`。候選 fixture 全是合成公司；shadow 設定中的六個真實 code 僅保存 Q10 的研究建議，沒有拿來製作已批准候選池。

## 固定檔名、版本與讀取 API

schema 放 `schema/rotation-{policy,pool,state,selection,transition}-v1.schema.json`，`schema` 欄位為 `imap.rotation-{kind}/v1`，`version` 為整數 1。schema 的 `$id` 是本機識別名稱 `https://schemas.jcv.invalid/imap/…`，Ajv 只讀隨程式附上的五檔，不連網下載。policy schema 的 `$defs` 共用 refs、日期、授權、精確值及待決欄位，其他四檔引用同一份定義。

| 交件檔 | API／欄位用途 |
| --- | --- |
| `rotation-policy.json` | `readPolicy({root,path,asOf,verifyOwnerEvidence})`：只在檔確實缺席時回 null；存在卻未簽、過期、未來批准、TEST、未解問題、錯 refs 一律 throw。`authorizations.R1`～`R9` 必填，批准欄位必須帶 exact ref。 |
| `candidate-library.json` | `readPool(ref,{root})`：二十個固定 directionId、定義版本、seed、每方向一至五候選；競爭 enabled 至少二家，一家時須明列 pending／disabled 及原因。每股獨立 researchSliceRef、evidenceRefs、reviewRefs、validity、ownerPoolRuling、peerDependencies、重複／集團曝險與 research 補件契約。方向另有比較限制／狀態及 exact seed 的市場、生效日、基準與本人 ref。研究切片內容的正式資格由 U2／U4 驗，U0 不審研究內容。 |
| `rotation-state.json` | `readState(ref,{root})`：現任、選定日、持有日數、挑戰者與連勝、最後評估日、pin、待生效決定 refs；首次狀態須 seedRef，後續 priorStateRef／priorStateSha 一致；canonicalInputRef 固定該日 full，route／streakKey／pendingDecision 明列模式、必要研究版本與凍結待生效資料。缺檔或壞 SHA 拋錯，不重設冠軍。 |
| `selection.json` | `readSelection(ref,{root})`：逐方向／逐候選狀態、20／60 日個股／指數／超額報酬、score、資格與排除理由、待換順序、pin、資料日／availableAt、原始輸入及 judgment refs。精確值用有理數字串 `exact: numerator/denominator`，顯示另存兩位 `display`，不拿顯示值比門檻。精度採 RS-36 Q3 的 raw 端點精確重算建議，仍待 R2 採用；八位相容值不能作 score 輸入。另列 cutoffAt、第一份 canonical full、原始端點、可計算狀態與新當選資格，現任僅資格不足時仍可有當日分數，不自動變補位。 |
| `transition/<canonical-sha256>.json` | `readTransition(ref,{root})`：`eventType: decision` 的 hold／defer／reject，與 `eventType: handover` 的 rotate 分開；取消另為 `eventType: cancellation`／cancel。runMode、fullStatus、pending／effective／cancelled、帶時區時間戳及同一 commit 的 intent／receipt refs 都必填或明列 null。內容帶 from／to、決定／生效日、原因、streak／lead、policy／pool／selection／input 及新舊 state refs。事件沒有自含 hash 欄位，檔名由 canonicalSha256 算得，避免自我引用。U4 負責只追加及去重，U0 不寫事件。 |

`validateContract(kind,value)` 只驗形狀及局部一致性；`readContract(kind,ref,{root})` 另驗檔案原始 bytes SHA、直接 refs，回 `{value,bytes,sha256,canonicalSha256}`。這兩者均**不是正式政策 admission**；正式消費者須先使用 `readPolicy`。政策必填 `timeZone: Asia/Taipei`，validFrom／validUntil 都按台北業務日期比較；asOf 的 UTC 或帶時差寫法不改變結果。`validateChain` 接 policy／pool／state／selection／transition／nextState 已讀取的 receipts，核 policy→pool→state→selection→transition 的 SHA、nextState 綁定及公司身分；同批 inputRefs、calendarRef、評估日及 nextState 公司身分都須相符；僅 handover 可改現任。`transition` 收單一事件，`transitions` 收同批多事件，兩者擇一，容許多方向同日換手；額度及本人一次性覆寫的授權由 U3／U4 核對。跨檔欄位能一致不等於研究已批准。

`readPolicy` 在 pool 之前先核 owner evidence。`verifyOwnerEvidence` 是由 U4 提供的獨立授權驗證函式，未提供或未回 true 就拒收；U0 沒有讀懂或產生本人原話的能力，也沒有預設批准器。`purpose: synthetic-test` 只在測試接受明標 TEST/SYNTHETIC 的假設，runtime 永遠拒收 TEST／RESEARCH_CANDIDATE。正式 verifier、研究 review、R9 工程閉包及池批准的語義須由 U4 完成，不能以測試 callback 取代。

`sha256(bytes)` 對原始 bytes 計算；`canonicalJson(value)` 遞迴固定 object keys、保留陣列順序、輸出 JSON 加一個 LF；`canonicalSha256` 對這份 UTF-8 bytes 計算。canonical hash 用於純輸出／事件身分，所有 path+sha256 引用都對原始檔案 bytes；改縮排會改 raw SHA，不會改 canonical SHA。不是簽章或身分防偽。拒絕非有限數、undefined、非 JSON 物件及循環；讀取 JSON 也拒絕重複 key、壞 UTF-8。refs 只能指向指定 root 內的檔案，拒絕相對逃逸及指向 root 外的 symlink。

## 待決欄位

每個 `questions.Qn` 都必填 `{status: pending|research-recommended|resolved, refs: [{path,sha256}]}`。pending refs 指向提出問題的確定文件，research-recommended refs 指向研究層唯一建議，resolved refs 指向已完成必要採用的確定答案；approved 政策必須全部 resolved。Q1、Q3、Q5、Q6、Q10 可標研究建議，Q2、Q4、Q7、Q8、Q9、Q11 仍待補件或本人決定，R1～R9 全部保留 pending。這是保守的 U0 收件門，不決定問題答案。v1 參數以 RS-34／RS-36 建議常數收件，避免 typed 欄位與精確核對算法各用不同門檻；本人若改值，須另交確定契約版本與 refs。本票沒有批准任何正式參數。

| 問題 | 契約位置／後續責任 |
| --- | --- |
| Q1 候選／seed | pool direction 定義、competition、initialSeed／seedRef、逐股 qualification／ownerPoolRuling；U1／U4 核正式內容。 |
| Q2 研究與效期 | 每股 researchSliceRef／reviewRefs／validity，分列 periodEnd、announcedAt、availableAt、validFrom／Until；U2 審期別，公告時間未知維持 null，不代填。 |
| Q3 精度 | `parameters.precision` 及 Q3 refs；selection exact／display 分欄，研究建議已選 raw 端點有理數重算、先截斷各 M、3/5 與 2/5 加權、decimal half-up 顯示二位，禁止 binary float／epsilon 比較；採用仍等 R2。 |
| Q4 分流／通道 | `specAmendmentRef`、Q4／R5 refs 及局部發布提案；新版 assembled／packet 由 U5 實作。 |
| Q5 決定／生效 | Q5 refs、state.pendingDecisionRef、transition.decidedOn／effectiveOn；U3／U8 依 RS-36 建議實作次交易日成功 full 提交才生效、同日 intent 恢復、跨日取消且不遞補第三席，採用仍等 R3／R9。 |
| Q6 補位排序／連勝 | Q6 refs、parameters、state.streak、selection.pendingOrder；補位 gap=null、margin=新人−60，正常 margin=新人−現任；冷卻照累積、路徑／必要研究版本變動歸零，研究建議仍等 R3／R4 採用。 |
| Q7 carry | Q7 refs；不替既有 JC-60 政策新增資格或計入 X，待 U2／U4 的明確綁定。 |
| Q8 pin／覆寫 | Q8／R6 refs、pinRef；pin 原件格式與額度例外由 U3 固定，無 ref 不當釘選。 |
| Q9 帳本 | Q9／R7 refs、selection.judgmentRef 與後續 adoption sidecar；U7／OPS-11 確認量測與分母。 |
| Q10 影子 | Q10／R8 refs；parameters.shadow 固定研究建議的三方向六股、60 日暖身／61 端點、20 日影子及 120／60／20 固定分母。manifest／事前日期／quotaRef／requestCap／costCap 未齊不得批准開跑，實作與真影子由 U8 驗。 |
| Q11 啟用／消費端 | Q11／R9 refs、implementationRef／baselineRef／specAmendmentRef；U4／U8 驗 exact bytes 及部署門。 |


## RS-36 契約補充與合成例

Q3 的 `rotation/exact.mjs` 是契約數值核對工具，使用 BigInt 約分與交叉相乘，沒有每日選股、網路或 writer。`windowMetrics` 從四個正的原始十進位端點算 R／E／M，`rotationScore` 先取各窗已截斷的 M 再加權；selection validator 重算並核精確值與顯示值。`compatibilityTotalReturnPct8` 只供舊值對照，無法改變新分數。估值與財因子仍沿原算法及各股研究，不借顯示值過門檻。

Q5 的 canonical full 是每日第一份可提交的完整取數輸入，與 coverage=20/20 分開；R5 若簽局部發布，可在其他方向缺件時處理合格方向。`pendingDecision` 保存凍結的挑戰者、路徑、決定日、下一交易日、前兩席與 refs，現任不先改。rotate 只有 fullStatus=succeeded、effective 時間及 commit intent／receipt／id 齊全才能成為有效換手；還須綁回 prior state 的 exact pending、同一挑戰者／路徑／決定與生效日，以及 next-state 的完成紀錄。selection 當日代表必須與 next-state 現任相同，hold 不得發布另一家公司。每批次每方向只有一個決定或換手；hold 保留尚待生效的原決定，建立／取消 pending 須有相符事件，不能改名為 defer 來順延既有名額。所有 selection 先核連勝的逐日步驟，通過後才將換手後 state 歸零。沒有 full 時使用 `validateCancellation` 核取消紀錄；它保全最後 canonical input、分數狀態、持有日與 streak，僅取消原 pending，不能改次日或換成第三順位。實際 commit 讀回、失敗恢復與 writer 仍由 U4／U5／U8 完成，本函式不發布。

Q6 的 streakKey 只含 policy／pool、方向、現任、挑戰者、路徑必需研究版本與 normal／replacement；schema 拒絕把每日 inputSha 放進 key。normal 的必要研究涵蓋兩股及必要 peer，replacement 只涵蓋新人及其必要 peer；現任連續不可比較、或 absent 變 stale 不使新人補位連勝歸零。`nextStreak` 只核一個已宣告步驟，`compareDecisionOrder` 只核宣告的排序，兩者不挑候選或產生 runtime 名單。冷卻仍可累積，週決定及持有二十交易日門交 U3。pin 進入／解除／到期清零，pin-invalid 仍阻擋；具體 pin／覆寫採用仍待 Q8／R6。

Q2 `research` 完成形狀要求 factors／valuation／catalyst／headline 的 exact refs、研究 repo／完整 commit／path SHA／JSON pointer、逐欄值及 raw／review refs。field-evidence 的身分以 directionId＋candidateCode＋JSON pointer 三欄組合，不跨股覆蓋。公告只有日無時只能從 firstObservedAt 使用；availableAt 取必要來源、製作及獨立 review 的最晚時間，正式使用還要批准及有效時間交集。日期型 validUntil 解讀為台北當日 23:59:59.999，新季已可用／來源更正從 invalidatedAt 起 stale；本票沒有補 RS-33 研究內容。

| 合成契約例 | 本票標準答案／檢查 |
| --- | --- |
| 兩窗股價 100→110、指數 100→102 | score=58。E60=80／E20=−60 則 score=60，不能先加權 E 得 74。 |
| 新人 100→117.999999999、現任 100→110、指數不變 | gap=7.999999999 不過 8，雖然新人顯示 68.00；端點 118 恰過 8。59.999 不補位、60 恰可；68.005→68.01、−0.005→−0.01。 |
| 週五決定、週一早版／full／無 full | 早版不進本契約決策；full 成功且 commit refs 齊才 effective，無 full 只取消原 pending、不重價或順延。 |
| 補位 1：6 日／64 分；3：5 日／70 分；正常 11：9 日／75−60 | 次序 1、3、11；補位 gap=null，margin 分別 4、10。同 streak／margin 由方向數值 id 升序。 |
| 同新人與版本，現任連五日缺件 | streak=1、2、3、4、5；現任第 3 日 absent→stale 仍相同。新人／必要 peer 第 3 日缺件則 1、2、0、1、2。換模式／必要研究版本、pin 邊界另重算。 |
| 影子 114／120 且每股至少 18／20 | 可過候選門；115／120 但一股 17／20 仍退回。active=58／60 但連兩日待補也退回；只有 19 個 full 的分母仍是 20。 |

Q10 的正式建議試點為 1（3231／2382）、3（3017／3324）、11（3037／8046），全部仍需已簽池、逐股完整研究與事前可用時間。測試中的六個代碼只保存在 research-recommended 影子參數，不構成 R1／R8 批准。`validateShadowMetrics` 核對報告固定分母及零容忍數，不抓資料、不執行影子；0 次換手可通過但須揭露未走分支，缺完整輸入保持 null 並退回。暖身不累積 streak，缺件日不刪、不換日期；試跑只寫隔離根，通過也不自動啟用。

RS-34 addendum A1～A8 已對應：A1 為 seed／比較／peer／曝險與研究待補；A2 為精確端點；A3 為 full 生效／取消；A4 為路徑差距／連勝鍵；A5 為局部發布與不擴 JC-60 的待簽提案；A6 為 pin／覆寫 exact refs；A7 為量測與 consumer 必填 refs；A8 為固定影子分母及獨立啟用門。後四項的本人決定與相關 R 授權均未代填。

## 關閉保證與離線驗證

`test/rotation-contracts.test.mjs` 單檔指令：

```bash
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/rotation-contracts.test.mjs
```

`npm run test:imap` 僅在既有 glob 後加上新根的測試 glob，原測試參數及清單語義不變；本票 sandbox 只跑上面單檔，全套由 Assistant 在主機跑。worktree 需要 Ajv 時只在本 worktree 執行 `npm ci --ignore-scripts`。

`fixtures/legacy-bytes.json.gz` 在 U0 契約實作前、舊程式為 `809a3ce` 時產出。`legacy-fixtures.mjs` 只 import 舊模組，固定輸入日期／releaseId，沿既有 core、early 與 carry fixture 重算 assemble／packet／publicFiles。golden 保存三種 assembled、packet 及所有公開檔的完整 base64 bytes；測試逐項作 exact equality，另外比較 STOP `G-DATA-03`、原 approval／carry／A/F/G 指紋與舊 codeClosure 的被掃描檔案清單指紋。未執行 publisher／runLive，不冒稱有正式發布 manifest 或採用收據；carry 沿用既有明標 TEST 的假設簽核，只證相容分支。

政策缺席測試刪除 pool／state，確認僅回 null、目錄不變、無網路；未簽／假簽測試使用壞 pool，仍在候選讀取前拒收。新舊入口未接線，U0 不新增 fetch、writer 或排程。未來 U8 的新入口須在缺席時直接呼叫未改動的舊入口；這張票沒有先建該入口。

未證明：真實池批准、政策批准、完整選擇引擎、來源分流、正式委任、局部畫面、跨檔提交與恢復、影子試跑、主機／CI 完整檢查及部署。主機／CI 的本次收據放 Herdr proof，不把此靜態說明當綠燈。

## U2 候選財報逐股狀態

候選財報分類與上季資料隔離已加入新根，所有新增原件與研究切片都使用合成資料。
本人不用動手；真名單與逐股研究接線由後續票依 R1 完成，本票仍只用合成資料，其餘正式採用與啟用門依工程計畫。

本片依既有工程計畫的 U2 及施工限制實作，沒有改舊 `industry-map/`、JC-60 實作閉包或 U0 契約。也沒有使用 U1 的新檔。復原只需移除 U2 新元件，舊入口沒有接線。

`rotation/candidate-filings.mjs` 的 `candidateFilingsFromSources({root,poolRef,sources,observedOn,cutoffAt})` 是離線重算函式。它先用 U0 `readPool` 驗池與研究 refs，再依既有三個官方來源的 URL／市場逐份讀 rawRef 原始 bytes 並重算 SHA；不信任另貼的 parsed data，不 fetch。三份來源缺席、空陣列、重複、SHA／JSON 不可驗、無法定位的壞列仍整份 STOP。可定位的單股問題在該股隔離，同股多列即使完全相同也不取第一筆。財報市場以來源端點決定，不能拿別市場的同 code 補件。

| 狀態 | 判定及保存的原 gate |
| --- | --- |
| `available` | 唯一列、同股同市場、期別及出表日期有效，且逐股研究及 EPS 窗口有效。reasonCode 為 null。 |
| `absent` | 可信且非空的相關來源沒有該股。顯示「官方資料集未列」，保留 `G-DATA-03`，不推論公司公告情況。 |
| `ambiguous` | 多列、市場不符、可定位的欄位矛盾、錯研究身分或未知 EPS 窗口。保留 `G-DATA-03`；來源日期矛盾則保留 `G-DATA-01`。 |
| `stale` | 來源早於觀察當月、研究未採用／已過期／未到可用時間／失效，或財報期別與研究／EPS 窗口不合。日期類保留 `G-DATA-01`，期別／EPS／未採用保留 `G-DATA-03`。 |

各股另列 detailCode、所有命中列及 raw SHA、出表資料日與 availableAt。缺列的 dataDate 明列 null，raw SHA 保留該市場全部被檢查來源。每份來源的 dataDate 從原件所有合法、非未來的出表日期取最新值。該市場任一來源抓取時間早於當月，或整份內容沒有本月有效出表日期時標 stale，不能用新抓到的舊資料集判 absent、提供 carry 或證明唯一列。個別舊列在其餘內容仍為本月時只隔離該股；其他市場仍可獨立有效。availableAt 取相關來源、研究可用／批准／生效、候選可用及有效起點的最晚時間；目前不接受輪替 carry，所以不以舊 JC-60 批准時間推進此欄位。來源只有出表日期，沒有公告時刻，所以不把出表日冒充公告時間；原件最早能使用的時間由傳入的來源 fetchedAt 保存。cutoffAt 必須是 observedOn 的台北業務日，來源不可晚於 cutoff。

研究仍使用 U0 的逐股 researchSliceRef／locator／fieldEvidence／效期。U2 的合成正規化切片包含 directionId、code、market、periodEnd、factors、valuation、catalyst；locator 可用 JSON pointer 定位，artifact SHA 及 researchVersionSha 均須對上逐股切片。研究的製作、獨立 review、批准、生效及逐欄有效時間必須在 cutoff 內；日期型 validUntil 以台北當日結束為準。EPS 的 periodEnd 從該股切片的 valuation.eps 讀取；EPS 欄位存在時必須是帶有效窗口的物件；0、false、空字串、null 或其他壞形狀都不能跳過檢查。原件 parser 不抓 EPS／BVPS、因子、倍數或催化數字，也不把 metadata 可用視為全部新人資格通過。

`schema/rotation-candidate-filings-v1.schema.json` 對應 `imap.rotation-candidate-filings/v1`、version 1，沿 U0 的 canonicalJson／canonicalSha256 與原始 bytes SHA 慣例。`validateCandidateFilings` 核形狀及局部一致性；消費端須呼叫 `revalidateCandidateFilings(snapshot,{root})` 重開池、raw 與研究重算，並確認沒有未獲新授權的 carry，不能只貼狀態或 carry metadata。這些函式只驗財報面，不能取代輪替政策或完整帳本 admission。

`rotation/carry-adapter.mjs` 依本人 Q7=B 選擇保留獨立授權邊界。依據是本票 11/17 續做指示及 jcv-self-media `b5c7005` 的 `research/docs/imap/rotation/Q7-B-DRAFT.md`：選 B 不等於已簽完整 carry-binding，白名單、上限、期限與 exact source／target／工程附件仍待後續簽核。本票不填名單、不訂上限或期限，也不產生新批准。

`candidateCarry()` 目前固定回 null；即使父輪替政策與舊 JC-60 政策都有效，也不接受任何輪替 carry。U4 實作並驗證獨立 carry-binding 前，不能用布林值、callback 或舊政策啟用。候選仍按原 available／absent／ambiguous／stale 分類，沒有 carry 的缺件股不取得新人或連勝資格。

`inspectLegacyCarryEvidence()` 只供離線唯讀診斷與測試，會重開未改動的 JC-60 loader，核原 judgment、原件／收據／現役來源、實作指紋與期限；診斷正件僅證舊批准仍有效，不能附到正式輪替快照作沿用。schema 與整份觀察拒收保留，供後續 U4 接線；將診斷 payload 手貼成 carry 仍會在消費端重算拒收，任一 carry 的整份快照仍禁止新帳本觀察。舊 IMAP 路徑與有效 JC-60 bytes 不變。

`readCandidateFilings(options)` 先沿 U0 `readPolicy` 驗輪替授權；政策缺席直接回 null，連 sources／carry 都不讀。存在但無效就 throw，不以 JC-60 批准代替輪替授權。只有明確 synthetic-test 且注入 TEST 假設 verifier 的測試能使用 TEST 政策；沒有產生真實批准、本人原話、正式政策或 writer。

逐檔驗證入口如下；兩個新測試檔各自呼叫 `test/legacy-fixtures.mjs`，與 U0 golden 比較完整 full／early／有效 carry／STOP 輸出與原 SHA。另驗舊 parser 的零筆／多筆仍 STOP。全套由 Assistant 在相同已 commit HEAD 的主機執行。

```bash
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/candidate-filings.test.mjs
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/carry-adapter.test.mjs
```

未證明：真實來源取得、R1 真池／研究／政策採用、R5 局部發布、R9 委任、選股連勝引擎、完整帳本收件、畫面、影子試跑及部署。U2 沒有改任何正式排程或頁面。
