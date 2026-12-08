引擎與採用工具已完成候選離線驗證，能表達 2027 新規則、審查綁定與兩步遷移；正式採用仍待真實研究內容與本人簽核。
本人現在不用動手。研究層 12/15 交確定內容後，Assistant 開第二段任務套用真實 bytes，再請本人 1/4 前一次簽 O1～O6 與 JC-54 日曆。

## JC-59 施工與驗收邊界

依 RS-29 merge `1363f20` 的 README「工程依賴」E1～E4 與本票 brief 實作。只改引擎相容、採用鏈工具、schema、測試與本文件；不改研究正本、archive、frozen inputs、工作流程或持久規則。共用環境 check 因 sandbox 唯讀 lock 失敗，主機重試未回傳並已停止；不作環境操作，不宣稱 PASS。

| 單位 | 範圍與前提 | 正負驗收 | 復原 |
| --- | --- | --- | --- |
| U1 | 新 rubric 契約、版本派送、engine／來源標籤／呈現季度；保留舊契約 | 先重現 G-ENG-01；新季度與負分正件；舊兩版本完整計算與呈現 bytes 相同；錯契約／日期仍拒收 | 撤回本票程式 commit，研究正本不變 |
| U2 | 新鏈限定兩步；歷史原件以原歷史日回驗 | 新採用要 owner、新規則 Codex review；資料更新 Claude review；逐欄 diff／path／SHA／效期缺件均 G-ENG-02 | 新鏈未採用前無正式影響 |
| U3 | exact baseline、候選輸入與總工具 | 歷史 baseline→純規則 migration→同規則研究更新；重算及 G-DIFF-01 正負件；不得清 baseline | 刪除新建輸出目錄即可，不覆寫輸入 |
| U4 | 離線樣本、單檔測試、獨立 review、proof | 2027-01-04 假設已簽的測試；主機全套由 Assistant 同 HEAD 代跑；CI 另列 | 候選只在 fixtures／proposals，不可當正式批准 |

完成界線：E1～E4 工具及離線契約完成，真實研究內容、本人簽核、日曆採用、selector／allowlist、正式發布與部署仍屬第二段／E5。

## 兩步採用與歷史保全

第一步從已採用的 negval 判斷產生 `rule-judgment.json`：只換 rubricVersion、bundleId 與 basedOn 工程指標，directions 必須與歷史基準完全相同。舊規則原件固定 SHA，新規則的 `derivedFrom` 指回它。新 approval 使用明確 `renewal.kind=imap.renewal/v1`、`stage=rule-migration`，綁 bundle／rubric／baseline 的 path 與 SHA，不走舊「日期 supersedes」路徑。

新鏈以 `history.evaluationDate`／`history.runDate` 回驗原 approval，日期必須在原 rubric 與 approval 的有效期內，且早於新規則起日。原 c→b 的遞迴檢查、supersedes payload、review 與 SHA 檢查全部照舊執行。離線樣本用 `2026-10-12`；2027-01-04 只拿此結果作歷史合法性證據，不把舊批准或證據認成在 2027 有效。舊 a／b 與其日期 supersedes 原件保留原 bytes，不重綁新 rubric SHA，也不要求重簽；任何歷史來源漂移仍拒收。原 approval／ruling 的可回查歷史依據是續接前提，不能刪除或改狀態來湊通過。

工具依同一歷史行情、財報與評估日，用新規則純重算 `migration-baseline.json`。這是 `CANDIDATE_REBASE_NOT_PUBLISHED` 的計算基準，沒有新 approvedAt，也不是正式發布或 2027 新行情。本人須簽這份 exact bytes；基準仍須可重算、directions 不變、basedOn SHA 與前基準一致。這保留原 G-DIFF-01 條件，沒有清空原 c baseline。

第二步以 migration 判斷為 basedOn，在同一新 rubric 下採用研究層的新 directions。每一欄的 from／to 必須出現在 exact proposal，普通研究必須由 Claude 審，代表股／members／方向／規則仍須本人。Codex 另審規則綁定。兩步均要求本人新裁示涵蓋 `rubricVersion` 與 `renewalBaseline`，approval 的效期不得超過新規則，決定日不得晚於起日或 runDate。資料更新不能冒用 rule-only；同一批次任一中間 approval 缺少就整條拒收。

新 review 需有 `imap-review-binding/v1` 區塊，記錄 role、reviewer、scope、transition，以及 bundle／rubric／baseBundle／baseline／proposal 的 path 和 SHA。reviewer 不得等於提案作者；Codex 與 Claude 各自核對自己的 scope。approval 另綁 review 本檔 SHA，內文 subject 也必須吻合。PENDING、FAIL、SYNTHETIC、錯 path／SHA／scope／身分都不算批准。此契約核對文件與身分欄位，真實獨立審查仍須由第二段實際取得，不能靠填標籤冒充。

新裁示還須有真實 `date` 與 `renewalAdoptions`：每一步完整記錄 `imap.renewal-owner-binding/v1`，含 stage、bundle／rubric／baseline 引用、全部 proposal／review 引用與效期。只有 ID／scope 相同不足以授權；裁示日必須晚於歷史基準 runDate 且不晚於 approval.decidedAt，不能借 IMAP-R011 充新授權。工具只產生 `owner-signature-request.json` 的 PENDING 請求，不產生正式裁示。身分比較先作 Unicode NFKC、去頭尾空白、英文小寫及空白正規化，避免同一作者改大小寫或加空白自審。

新鏈不能以 `baseline=null` 進入首次採用。首次可使用 approval 所綁的 exact baseline；若主流程仍持有原 c 的 active baseline，只有它的完整 bytes SHA 與已簽 rule-migration 的原 baseline 完全一致，才可讀入兩步鏈所簽的 migration baseline。原 active baseline 保全並經原 G-DIFF-01 重算檢查；這條有條件的新路徑由 run-live 的免費預檢及 assemble 共用，不需先發布過期研究的中間版本，也不重寫 active 計算檔。

已採用同一 judgment 後，每日更新例外另讀回 runtime 的 current 指標、該 release 的 exact calculations/inputs.json 與已發布 packet；三者必須與傳入基準及其投影完全相同，才可沿用前次完整且可重算的同包基準。僅自行重算同包、缺發布證據或篡改 packet 仍 G-DIFF-01。舊鏈的檢查路徑不變。

## 給研究層的確定交件格式

12/15 交件請提供 UTF-8 JSON 原 bytes 與各檔 SHA256；不要只交文字建議或只改效期。schema 仍為 `imap.rubric/v1`／`imap.judgment/v2`。候選與正式輸入分開；研究層不代填本人裁示或批准。

| 檔案／欄位 | 必交內容與驗收 |
| --- | --- |
| 新 rubric | version=`2027-01-04-negval-q1-candidate`；effectiveFrom=`2027-01-04`、effectiveTo=`2027-03-31`；financialFactor.periods=`2026Q2→2026Q3`；catalystQuarter=`2027Q1`；majorGaps 的事件缺口為「缺2027Q1事件」。保留四因子權重、正負級距、精度、席位與同分規則。財因子與 valuation.basis 文字按 RS-29 N02～N08。其他季度一律另案，不能自動滾季。 |
| rubric provenance | `derivedFrom={version,path,sha256}` 指原 negval；SHA=`a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633`。basedOn 歷史來源不變；changesFromPrevious 列最終逐欄變更；ownerRuling 由本人真實裁示填入，候選可留待件標記。 |
| 新 judgment 頂層 | schema、全新且唯一 bundleId、相同新 rubricVersion、basedOn `{kind:"judgment-v2",path,sha256}` 指工程提供的原歷史判斷 bytes、directions。工具保留 input-judgment 原件，僅將輸出的 research-judgment.basedOn 改指新 migration；兩者 SHA 都列入 manifest，這個指標變更需審查。 |
| directions 身分 | id、direction、status、representative `{code,name}`、members；本段原則沿用，若研究要改，另列 owner-only 理由與逐欄提案，不得混成一般研究更新。 |
| factors | 轉／缺／漲／財各有 level、reason、sources、observedAt、validUntil；0／0.5 時保留契約要求的 gapStatus；財因子須回查 Q2／Q3 同口徑單季原件，金融業用淨收益與淨利雙條件。 |
| valuation | method、comparable、quality、sources、validUntil、legacyBasis；PE／conditional 交 EPS 的十進位字串 value、window、periodEnd，multiple.value／sourceTier，conditional 另交 scenario。PB 交 bvps、pb.mode／value 或 peer／peerBvps。數值／模型／倍數來源一起重驗，不把 periodEnd 改名當更新。 |
| catalyst 與來源 | event／dated／profitLink／reason／sources／validUntil，依 2027Q1 真實新證據判斷。每份來源有 label、HTTPS url 或 internalRef，並交觀測／效期與具名事件資料；未知日期寫待補，不把舊 Q4 真偽平移。headlineTemplate 只使用既有 close／fairValue／upsidePct 插槽。 |
| 差異與待決 | 對原歷史 directions 的完整 from／to；普通內容 Claude、規則綁定 Codex、身分／方向／規則本人。效期取來源及最早重驗點，未取得者保留待新財報／缺口，不保證恢復 priority。 |
| JC-54 日曆 | 原候選 `docs/specs/imap/proposals/2027-calendar/2027.json` SHA=`96e176cbfe07092069095ff845366b6264f9d617ede03733ccc4bc0522228522`；工具固定 bytes 並驗來源綁定，O5 採用與 E5 發布另案。 |

## 第二段任務的步驟

1. Assistant 收齊研究層確定 rubric／judgment bytes，確認內容、效期、角色與新裁示待件，並取得目前應採用的 exact 完整歷史計算輸入。先核對 bundle／rubric 原件與歷史批准，不憑正式 selector 的舊快照猜來源。
2. 用[總工具](proposals/2027-adoption/README.md)的 `prepare` 指定全新子目錄，產生兩步判斷、open proposals／approval templates、PENDING reviews、exact baseline、recompute、manifest 與 owner-summary。`check` 應回 MATCH_PENDING_SIGNATURES；此時仍不可採用。
3. 把實際提案作者填入，取得真正獨立的 Codex／Claude 審查。所有 proposal 狀態或內容、reviewer、review 內容的變動都會換 SHA，必須固定最後一版 proposal／binding／review bytes；用 `check-review` 與完整 gate 核對 path／SHA，再以 `renewalOwnerBinding(finalApproval)` 重算給本人簽的 `renewalAdoptions`。不能拿模板或本票假設 review 當成真的批准。
4. 同一次簽核流程中，由本人提供真實新裁示、決定日與採用範圍；工程固定最後的 bundle／rubric／review／proposal／baseline 清單後，再交本人簽 O6。簽完不再改這些 bytes。本人一次審 O1～O6 加 JC-54，缺 exact bytes 就保留 O6 待件，不預填 owner_words 或採用狀態。
5. 另案授權後才將同一 final bytes 寫 canonical，依規定更新 allowlist／selector、採用日曆與登錄帳本；完整過期／未來資料、錯角色／SHA、祖先、baseline 負件都重跑。任何來源或內容更動均使原審查失效，重新固定版本。
6. 依第二段範圍完成整合、原生讀回與正式發布／部署驗收；本票的離線 PASS 不能替代它們。

## 本票驗證與界線

`test/adoption-2027.test.mjs` 先以原程式重現新 version 的 rubric 常數錯誤；修正後同一測試通過，並檢查負估值精確邊界。quarter 從 rubric 讀取；來源標籤、缺口、三種 renderer 與帳本獨立重算器都辨認新 version，舊兩版本不會因新派送改輸出。

`test/fixtures/2027-adoption/legacy-golden.json` 在程式修改前記錄舊兩版本：完整 directions（分項、總分、名次、估值、席位、來源）與三種 renderer HTML 的全部 bytes 指紋。修改後逐一比對 SHA256 與 byte length 相同，不只抽查幾個數字。

兩步離線樣本在 2027-01-04 的「假設已簽」情境通過 G-ENG-01／02／03 與 G-DIFF-01；獨立帳本 oracle 另重算分數與估值。第一步的舊方向仍 expiredEvidence，第二步只有明標測試的新證據免除此標記。新簽核、效期、SHA、review、歷史證據及逐欄角色負件仍 G-ENG-02；規則外日期 G-ENG-03；清基準／錯基準／重算不符 G-DIFF-01。舊 JC-55 c baseline 的 G-DIFF-01 負件仍由 renewal regression 保留。

`test/adoption-2027-lineage.test.mjs` 另用既有 `gdata03-prod` 歷史原件 fixture 驗行情來源鏈。原件壓縮／解壓 bytes 全部先核 SHA，再在新暫存 CAS 重建私有 root／context 引用；不連正式機、不取新行情。第二輪審查指出原 rebase 只重建計算欄位，會丟 marketBaseline／evidenceRoot／fullMarketLineage；已先實跑重現 G-DATA-03，再改為保全完整原 baseline metadata，只覆寫新判斷、規則與重算結果。修正後以首次提早更新所用的同一 validateMarket 呼叫回驗，原來源鏈與重算來源鏈均通過，原行情 bytes 不變。這是歷史原件的離線消費者回驗，不是正式讀回或部署驗收。

帳本的規則指紋包含 `ledger/recompute.mjs`／`ranking.mjs` 原始 bytes，連新增 version 字串也會改到已簽 A 批准的 rule SHA。主機全套曾因此出現 8 個帳本回歸；已保留失敗收據並以 activation 單檔重現。兩份舊實作還原為原 bytes，舊 A／F／G SHA 與正式 measurement approval 均保全。新 2027 F 重算放在 `recompute-2027.mjs`，只有該版 F 的 rule SHA 另綁這份額外實作；A／舊 F／G 仍使用原指紋。新 F 依新 rubric 驗證後共用既有獨立負分數學，不改輸入 bytes，也不導向 producer 或 legacy 零分引擎。`ledger/renewal-compat.test.mjs` 核對主線 `3b0a86d` 的舊原件指紋、既有 A 批准，以及假設已簽的新鏈 capture→A 登錄→新 F 逐家重算，錯用舊 F SHA 仍拒收。沒有改簽核正本、改綁原批准或關掉 hash 檢查。

本機只執行離線單檔與 `check:frozen`。最終 HEAD 的主機 `npm test`／`npm run check:frozen`／`npm run test:imap` 由 Assistant 代跑，結果留在 Herdr proof；PR CI 分開驗證。不在 sandbox 跑全套，不執行 preview／live 或外部資料抓取。

尚未證明：真實新研究可採用、本人新批准、真實獨立研究／規則 review、正式 baseline 採用、JC-54 日曆採用、allowlist／selector、正式帳本讀回、跨年正式發布與部署。
