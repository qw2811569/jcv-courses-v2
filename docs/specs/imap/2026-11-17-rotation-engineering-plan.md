# 代表公司自動輪替工程計畫

工程計畫已更新為依本人 11/17 晚的簽核施工，後續切片須保留 Q7-B 與 R9 的 exact bytes（確定檔案內容）簽核門；本票沒有實作或啟用輪替。
本人現在不用動手；Q7-B／R9 等工程交齊 manifest（逐檔內容指紋清單）後再簽，簽前輪替與新 carry 一律預設關閉。

## 依據、範圍與已定案界線

- 原計畫由 JC-65 建立；本次 JC-73 只修訂本文件，需求與範圍沿原計畫。本人 11/17 晚已簽的通則及名單以下表為準，不能把通則簽核當作逐檔採用、Q7-B exact 授權或 R9 啟用授權。
- 初版研究來源為 jcv-self-media merge `40b2430` 的 `research/docs/imap/rotation/{README.md,P4-HANDOFF.md,SIMULATION.md,sources.json}`，由 JC-65 唯讀核對。JC-73 另以 `git -C /home/chenkuichen/app/jcv-self-media show b5c7005:<path>` 唯讀讀取 `OWNER-RULINGS.md`、`P4-HANDOFF.md`、`Q7-B-DRAFT.md`（路徑前綴同為 `research/docs/imap/rotation/`）；簽核衝突以此版本人紀錄為準。R1 已核准 20 方向各 2 家共 40 股，不能再寫名單未到；完整逐股研究與可用資格仍待補。
- JC-65 的歷史工程核對固定為 P4 主線 `08dc14c38251d37af2635e6175d06773bd7f8061`。當時開工任務 HEAD、本機 `migration/standalone-20261007`、`origin/migration/standalone-20261007` 都指向此 commit；該次沒有 fetch，不能代表本次主線狀態。以下 H01～H12 保留該次定位，不冒充 JC-73 重驗 runtime；後續開票須核主線差集，有影響再更新定位。
- 交接引用 P4 `860f37c2c63dcac0fd1c06d72dc5bfc3bdec278a`；其後已合 JC-62 `22c2821`、JC-63 `08dc14c`。逐份計算 `sources.json` 所列 32 檔的 SHA256，31 檔相同，只有 `pipeline/filing-carry-policy.mjs` 不同。檔案未變不等於所有周邊入口未變，以下另核新增工具。
- `rotationScore` 是方向內挑代表公司的分數；原地圖的因子、估值、催化總分及方向排名仍沿原規則。每日重算不會自行產生新財報、展延研究效期或跨季採用。
- JC-73 未改程式、schema、測試、研究／封存原件、frozen-inputs、工作流程或規則檔；未跑 live／preview、未讀憑證、未打外部資料源、未連測試機或正式機。共用環境檢查在 sandbox 因 `.shared-context.lock` 唯讀失敗，未取得 PASS；本文件只依本機 Git 與來源，不據此操作環境。

## 交接核對表

下表對應 P4-HANDOFF「來源定位與實際呼叫路徑」的全部 12 列。除另列 repo 相對路徑外，`file:line` 均以 `lecture/新手投資講座/industry-map/` 為前綴，行號固定於上述 P4 HEAD。「屬實」只指既有行為，交接所說的新契約仍未實作。圖索引 generation 為 `2026-10-08T07:36:22Z`，25 個指定關鍵路徑 freshness 均為 `not_tracked`；JC-65 當時直接讀來源，沒有以圖的空結果推論不存在；JC-73 不以此當作當前 runtime 驗證。

| 列 | 交接來源 | 判定 | 目前主線實況與工程影響 |
| --- | --- | --- | --- |
| H01 | `pipeline/run-live.mjs::runLiveLocked()` | 不正確（旁路位置；full 主幹屬實） | `runLiveLocked():135` 先載 judgment／rubric；`174` 核採用、`178` 先 `captureAdoption()`，`184` 讀前版、`190` 選基準。full 路徑為 `207` 官方行情預檢 → `208–209` 財報取得與驗證 → `210–211` cache／配額 → `221` 全市場取價 → `230–232` 兩次 assemble → `246` publish。critical-early 在 `217–219` 核前次 full 並取官方早價，`225` 才取財報。交接後文說 `runLive()` 在 finally 呼叫帳本不正確：實際是 `runLive():94` 的鎖內回呼在 `114` 寫 finish 後，於 `115–124` 非 preview／replay 才呼叫 `ledgerSidecar()`，包含 STOP report；不保證任意外層例外都會走到。新輪替不能把目前提前的 adoption 當作已發布 selection 的採用收據。 |
| H02 | `critical-codes.mjs`；`market-ingest.mjs` 四函式 | 屬實（取價母體需講清楚） | `pipeline/critical-codes.mjs::criticalCodes():3–10` 取代表股及非 fixed PB peer，沒有掃全部 members。`market-ingest.mjs::admitOfficialMarket():109` 在 `143–145` 強制 critical 官方公司／收盤存在；`validateMarket():199` 在 `214` 查 critical 身分、`229–239` 核全市場有效收盤至少 95% 及 critical 價／窗口。`ingestMarket():398` 的 `427–434` 每端點取全市場普通價及還原價，`456–466` 依官方四碼公司母體組 stocks，並非只取代表股。`marketRequestPlan():476–487` 為當日、前日、5／20／60 日起點共五端點；指數另取 61 交易日區間。擴候選主要是擴官方查核與逐股狀態，不能誤作目前根本沒有候選行情，也不能用五點估 20 日成交量。 |
| H03 | `pipeline/filings.mjs` 三函式 | 不正確（零筆已有 JC-60 例外） | `filingsFromResponses():18` 的 `27` 只保留代表股，取的是期別／出表日／來源，沒有取得財務數字。`39–42` 零筆時已嘗試已簽 carry，仍無有效原件或多筆才於 `44` throw `G-DATA-03`；不會用 carry 消除歧義。期別錯／來源過舊等在 `29–32` 就中斷，尚無逐股可用性。`ingestFilings():55–58` 依序取三來源；`validateCarriedFilings():62–73` 重開政策及 raw、重建比對，不信任單貼 carry metadata。整份空來源仍在 `24` STOP。 |
| H04 | `pipeline/assemble.mjs` 五函式 | 屬實 | `calculateDirections():47` 以代表 code 取價／財報；`validateFilings():161–173` 要求 complete、筆數等於 judgment directions 且 code 唯一；`assemble():176–218` 再核行情、財報、批准與基準。`admitDiffIdentity():120–124` 要求前後母體等長及代表 code 存在；`applyDiff():126–153` 依 code 接 previous／mechanical，原因碼只有 price／judgment／expiry／new-filing／rule。`193–205` 還會重算舊代表的反事實結果，不能只換成 directionId lookup 就算完成。`208–210` 現在覆蓋一律填全部已重價。 |
| H05 | `approval-gate.mjs::checkApproval()`；`renewal-admission.mjs::checkRenewal()` | 屬實（比「有 owner 提案就能換」更嚴） | `pipeline/approval-gate.mjs::checkApproval():25` 驗原始 bundle SHA、批准、效期、研究 review／本人依據；`90–91` 先要求前後代表 code 集合相同，直接換股即拒收；`103–109` 對 representative／members／方向名稱／id／規則差異要求 owner scope。`renewal-admission.mjs::checkRenewal():24` 在 `33–36` 要 owner、`43` rule-migration 要 directions 完全不變、`61` earnings 步驟仍限制代表集合，`77–104` 驗差異角色、exact refs 及新本人 decision。現有兩條鏈都沒有自動委任入口，新增欄位不能繞過。 |
| H06 | `lib/judgment-validation.mjs`；`schema/judgment-v2.schema.json` | 屬實 | `validateJudgment():40–46` 要 id 唯一、代表 code 在 members 內，沒有在此限制不同方向不能同股；schema `7` 不收未知頂層欄位，`211–223` 定義單代表 direction 與 members。members 不是逐股完整研究庫，也不等於已授權每日自選；新 selection metadata 應留在有版本的 sidecar（與舊包分開保存的關聯檔）。 |
| H07 | market／filings／assembled／packet schema；`projectPacket()` | 屬實（舊 market 本來就容許部分 null） | 四個 v1 schema 均在 `5` 拒絕未知頂層欄位；`schema/filings-v1.schema.json` 定義 complete，`schema/assembled-v1.schema.json:95–125` 定義 coverage 與 directions；舊 market 允許部分個股價／窗口 null，但 critical gate 仍拒絕缺價，不能據此宣稱方向已能待補。`lib/packet-projector.mjs::projectPacket():196–224` 白名單投影舊 assembled 與 coverage，只額外保留已定義 filingStatus，沒有 policy／selection／待補方向契約。需新版 envelope 與獨立驗證，不能在 v1 偷塞欄位或以 0 代缺值。 |
| H08 | `render/page-v3.mjs` | 屬實，但交接未列完消費端 | `renderPageV3():58–75` 先驗 packet、直接按數字 rank 排列並取第一股做圖；`46–48`、`67–68` 已顯示 JC-60 上季標籤。桌面／手機列與頁首在同一 renderer，尚無方向待補、釘選、換手呈現。必須另核 `render/page-v3-chart-data.mjs`、`page-v3-notes.mjs`、`page-v3-client.js`、`page-v3-charts.js`、`page-v2.mjs:42`、`candidate-page.mjs`、`lib/packet-validation.mjs` 及 `pipeline/publish.mjs::publicFiles():69–80`；監看限制另見下文。 |
| H09 | `filing-carry-policy.mjs` 三函式及政策 schema | 已變動（JC-62） | `pipeline/filing-carry-policy.mjs::filingPolicyBindings():18–21` 仍綁提案與實作閉包；`filingCarryContext():54–107` 核 judgment、policy decision、實作 SHA、舊 full 收據與 raw、目前採用季別；`carriedFiling():109–126` 限原白名單及期限。JC-62 在 `carryDeadline():24–42` 將日曆覆蓋起點由季末改為法定日期，不能沿交接舊 SHA。新增 repo `scripts/imap/filing-carry-policy-assemble.mjs` 與 `docs/specs/imap/2026-11-17-filing-carry-activation.md`：本人已簽方案 A、寬限 3 曆日，並有唯讀組裝／自驗工具。未驗正式安裝或排程成功；輪替新股不因此獲得沿用資格。 |
| H10 | `ledger/accepted-snapshot.mjs`；`registration.mjs` | 屬實 | `readAcceptedSnapshot():8–35` 只收同日成功 full、非 replay、完整 SHA／schema，任一 carry 在 `32` 拒收整份，`48–50` 重驗 raw。沒有新 partial 契約。`registration.mjs::captureAdoption():53–78` 依已批准 judgment／批准 scope 去重，尚未綁 selection；`approvalEvidence():14–26` 沿舊 `checkApproval()` 及 basedOn；`registerDiagnostics():81–136` 僅對同 bundle、成功收件做 F/G 及合格 A 登錄，subject 含 directionId＋代表 code。新版畫面可更新不代表帳本可收件。 |
| H11 | `ledger/ranking.mjs`；`daily.mjs` | 屬實（舊股結算有前提） | `registerRanking():20–59` 凍結 subject.code／市場／研究語義，`29–31` 登錄後次交易日為 baseline，再後 20 交易日為 target。`measureRanking():61–70` 從全市場找原 code、原市場及精確窗口，未要求仍是代表；有完整到期與 baseline 快照才可結算。`rankingAccuracy():72–89` 按 cluster、同方向事前版本與非重疊窗口去重。`daily.mjs::reconcilePrediction():26` 的 A 在 `36–44` 用原股，F/G 在 `46–60` 要同 directionId＋code，換股會 identity_change；`69–72` 到 settleBy 才 undetermined，unsupported_rule 可立即 undetermined。`runLedgerDaily():93` 在 `120–137` 收快照，`141–145` 從已收快照選原／到期／baseline，不會因換股自動結算舊 A；`122–128` 可重驗當日先前已收完整版，不能把新 partial 當 full。 |
| H12 | `ledger/rules.mjs`、`intake-contracts.mjs`、`projection.mjs`、prediction schema | 屬實；JC-63 周邊已增加 | `rules.mjs:10–14` 直接以 ranking／recompute 實作 bytes 建規則指紋，`makeRule():25–38` 及 `ruleSupported()` 綁該指紋；不是只有「可能」綁。`intake-contracts.mjs:5,50–69` 限事件種類並驗快照 v1；`projection.mjs::buildProjection():84`／`projectLedger():127` 明列投影；`schema/prediction-v1.schema.json` 不容任意擴舊 subject／source。JC-63 新增 repo `scripts/imap/ledger-export-intake.mjs::validateArchive():78`、`intakeBatch():135` 及 `ledger-export-readback.mjs::verifyReadback():48`，`ledger/store.mjs::readRecords():28` 同讀平面與 events/ 目錄且依已驗 hash 去重。新增 sidecar／事件時要同步匯出、收件、投影、讀回，保留這條備份路徑。 |

### 核對後增加的施工限制

1. **舊政策的實作綁定會被普通改檔碰掉。** JC-60 的閉包列在 `pipeline/filing-carry-policy.mjs:11–16`，包含 run-live、filings、assemble、packet projector、page-v3、accepted-snapshot 等。即使新 if 分支預設不走，修改這些檔案仍改 SHA，可能讓原有效 A 變回 STOP。準備階段採獨立的新模組與入口，保持這些檔案 bytes 不變；若要改舊入口或共用綁定演算法，須另提出相容遷移及新 exact 綁定簽核，不能手改既有政策 SHA。
2. **舊量測規則不能隨新選股改版。** `ranking.mjs` 與 `recompute.mjs` 的任何改檔會改 `makeRule()` 的實作指紋，可能令舊預測變 unsupported_rule。第一版用新 adapter 接舊純計算；若觀察／統計契約改變，新增版本與本人量測批准，保留舊實作路徑，不重簽舊 A/F/G。
3. **來源精度未等於研究提案的未四捨五入值。** `market-ingest.mjs:42–47` 的 `percent()` 雖用有理數計算，輸出前已 `displayFixed(..., 8)` 再轉 Number。因此 U1／U3 必須明確保存原價端點與精確報酬，R2／Q3 已選原 raw 端點精確重算、3/5 與 2/5 加權、先截斷 M、顯示才 half-up。U1／U3 須以此核對邊界，不以八位來源值替代精確值，也不修改舊市場快照數字。
4. **完整覆蓋也寫在監看裡。** repo `scripts/imap/monitor.mjs:27`、`scripts/imap/production-monitor.mjs:224–233` 只認舊 scope，且要求 directions＝repriced＝20、notRepriced 為空。新版即使能渲染，未接新 reader 仍會被當故障。U8 必須交新監看契約與離線收據，維運實際啟用另案，不在此票連主機核對。
5. **新增檔案也會改舊發布閉包。** `pipeline/publish.mjs:144–157` 遞迴掃整個 IMAP 目錄，排除 archive／test；在原目錄新增未接線的模組或 schema，也會改內部 manifest 的 codeClosure。為守住無 policy 的 bytes 等價，準備期新元件放同 repo 的並列目錄 `lecture/新手投資講座/industry-map-rotation/`，不改舊 IMAP 根的被掃描檔案。新入口以 import 使用未改動的舊入口；若後續票要把新元件搬回舊根或修改舊 consumer，必須等 R9 的明確遷移批准，不能先合入再宣稱無影響。

## 本人簽核狀態

下表原始列的出處均固定於 **jcv-self-media commit `b5c7005`**，檔案為 `research/docs/imap/rotation/OWNER-RULINGS.md`，節名「原話來源與生效範圍」，並附該列 anchor；不是另造 ownerRuling。來源是 Assistant 選項卡約 20:35～20:45 的轉錄，只有日期精度的 `decidedAt`，約 20:40 不可當工程 cut-off 或正式 `approvedAt/effectiveFrom`。本票不產生 approved policy、ownerRuling 或本人原話。

| 項目 | 本人結論與仍保留的門 | 出處（上述檔案／節名／commit，逐項定位） |
| --- | --- | --- |
| R1 規則 | 照建議，每方向本人核准 2～5 家與業務定義，逐股研究與可比限制保留。 | `OWNER-RULINGS.md#r1-rule`，`b5c7005` |
| R1 名單 | RS-35 原表 20 方向定義、限制與 40 股（含原代表）全核准；名單不等於 seed 或換股啟用。 | `OWNER-RULINGS.md#r1-list`，`b5c7005`；另見同檔「R1 確定內容與機讀欄位」 |
| R2 | 照建議，原 raw 端點精確重算、3/5 與 2/5 加權、先截斷 M、顯示才 half-up；財因子≥0.5、估值可比／空間≥0、證據有效才新當選。 | `OWNER-RULINGS.md#r2`，`b5c7005` |
| R3 | 照建議，同新人 5 日且差≥8、週最後交易日 full 決定、次交易日成功 full 生效、正常冷卻 20 交易日；採 Q5 取消不順延／不遞補及 Q6 狀態邊界。 | `OWNER-RULINGS.md#r3`，`b5c7005` |
| R4 | 照建議，同生效日最多 2 方向，補位新人≥60 連 5 日、週決定，可免冷卻；採 Q6 margin／排序與版本歸零。 | `OWNER-RULINGS.md#r4`，`b5c7005` |
| R5 | 照建議，Q4 A 局部發布；單股隔離、固定 20 卡、active X／20，全局完整性仍 STOP。 | `OWNER-RULINGS.md#r5`，`b5c7005` |
| R6 | 照建議，Q8 A 收盤 full 生效；池內 pin 含首尾≤20 交易日且不跨政策期，進入／解除／到期重算；一次覆寫占額度，逐筆仍須 exact 批准。 | `OWNER-RULINGS.md#r6`，`b5c7005` |
| R7 | 照建議，Q9 A 只記關聯；舊 A 原股／窗口／rule SHA 不改，F/G 原契約；partial／carry／pin-invalid 整份拒新預測及觀察，OPS-11 確認另待。 | `OWNER-RULINGS.md#r7`，`b5c7005` |
| R8 | 照建議，方向 1 ODM／伺服器、3 散熱、11 ABF 載板試點六股，60 交易日暖身與固定 20 日影子窗口／分母／退回門；尚未試跑。 | `OWNER-RULINGS.md#r8`，`b5c7005` |
| R9 | 未簽，待工程交 exact SHA；不得填正式 approved／adopted、建立免逐次簽核委任或啟用。 | `OWNER-RULINGS.md#r9`，`b5c7005` |
| Q4 | A 局部發布，from/to 取捨已隨 R5 簽；確定 schema／通道／reader／監看及修訂 SHA 留待 R9。 | `OWNER-RULINGS.md#q4`，`b5c7005` |
| Q7 | **B 另簽輪替沿用**。`b5c7005` 當時只批准走 B；本次續令補簽三試點／最多三檔等範圍，見下段。exact judgment／工程／逐股絕對期限仍未簽；carry 不計 active 或新勝日。 | `OWNER-RULINGS.md#q7`，`b5c7005`；範圍補簽出處另列下段，不冒稱已在此 commit |
| Q8 | A 收盤 full 生效，逐筆 pin／覆寫／超額例外與 cut-off 驗證保留。 | `OWNER-RULINGS.md#q8`，`b5c7005` |
| Q9 | A 只記關聯，不代簽 OPS-11，不批准逐股帳本收件或變更量測。 | `OWNER-RULINGS.md#q9`，`b5c7005` |
| Q11 | A 原採用先、輪替另啟用；2027 原兩步採用與 O1～O6 各門保留。 | `OWNER-RULINGS.md#q11`，`b5c7005` |

**Q7-B 最新範圍補簽（優先於 `b5c7005` 的草案狀態）**：範圍已簽（本人選項卡，經 t1h0 轉達；研究層原件待 RS 補登）。來源為 2026-11-17 晚本任務收到的 Assistant t64 續令，轉述本人經維運 t1h0 簽「照草案：3 試點、最多 3 檔」；白名單 3231 緯創／3017 奇鋐／3037 欣興，每方向最多 1 檔、全圖最多 3 檔、只沿用緊接上一季、法定公告期限後最多 3 個曆日。這是簽核狀態與來源紀錄，不另造 ownerRuling、卡片 ID 或精確時間，也不把尚未補登的原件冒列為 `b5c7005` 內容。**exact bytes 仍未簽**：U4 交 carry-binding manifest 後，經 Assistant 轉研究層與本人簽 Q7-B 及 R9；在那之前程式一律預設關閉。

**研究建議 vs 本人選擇：Q7 研究建議 A，本人選 B。** 不再以 A「永不另簽」作最終設計，也不能反向把 B 視為已准沿用。U2 的拒絕是已完成的安全預設；U4 補獨立新授權後才可能開通。研究附錄原將 carry 分在 U2／U4，本計畫依 JC-70 現況把新的讀取與驗證集中到 U4，避免重開 U2 或借舊 A 的批准。

進度依 JC-73 brief 記錄：U0（JC-66）已合併，U1（JC-69，`d7562ce`）已合併；U2（JC-70）已完成「輪替一律不沿用、舊 JC-60 證據只供唯讀診斷」的調整，合併待外層流程確認。本票不重跑它們的功能驗收。下列切片保留其責任與後續驗收，不再當作 U0 尚待開票。

## R1～R9 與規格衝突

R1～R8 通則及名單已簽，所有輪替正式採用仍要等 R9；Q7-B 新 carry 還須獨立 exact 批准，R9 不能簽空白 SHA。R5 已批准局部發布的行為取捨，但 **R9 尚未批准確定契約及工程**。現行 `docs/specs/2026-10-08-industry-map-autoupdate.md:63,76,149,315–316` 要求資料不明或規則失效整版停更，`227` 的代表身分 owner-only 由 R9 新委任處理。本計畫不是該規格的生效修訂；U0 的 from/to 提案須由 U5／U8 補確定 schema、scope／版本、消費者與回退 SHA 供 R9，不能只註記「放寬 G-DATA-03」。整體規則／政策／池損壞、日曆錯、來源整包空件／SHA 不可驗仍整版 STOP；可定位單股的缺列／歧義／過期才逐股隔離。

局部發布保留全部 20 張方向卡，只為有合格現任資料的 X 個方向算當日有效排名；待補方向的當日價、分數、排名、估值為 null，另列最後完整日期。缺一個挑戰者只隔離該股，現任無法計算才讓方向待補，仍按 R3／R4 補位，不任選另一股。Q7-B 若另簽成功，carried 現任可展示有來源的上季原值，但 `active=false`、有效排名／現行分數／gap=null，carry 計數另列，不計 active X 或新勝日。顯示 coverage 不等於全市場 95% 行情覆蓋，也不等於帳本可收完整快照。

## 切片順序與每片驗收

每片由一張後續 Herdr 工程票單獨擁有，未經另票授權不施工。下列檔名原為 JC-65 建議邊界；U0～U2 已有交付者以其合併契約為準，U3～U8 開票先核差集，不假定所有檔案仍未建立。**切片內新增的** `rotation/`、`schema/`、`test/`、`render/` 都相對並列新根 `lecture/新手投資講座/industry-map-rotation/`；對照的既有檔案仍位於原 IMAP 根。既有檔案標為「對照」者只讀；以並列新路徑避免碰掉已簽閉包及 manifest。規模包含實作及離線正負件，未估部署工時。引用的「驗收面」名稱對應研究 P4-HANDOFF 原表。

### U0 契約、規格變更提案與關閉保證（中）

目標是固定輸入／輸出、R 授權欄位、完整與局部發布邊界及舊版比較樣本，讓後續票可直接實作。檔案為新 `rotation/contracts.mjs`、`schema/rotation-{policy,pool,state,selection,transition}-v1.schema.json`、`test/rotation-contracts.test.mjs`、獨立合成 fixture；另在後續票明列的 docs/specs/imap 提案路徑寫 R5／R9 修訂，對照舊 judgment／packet schema 及 JC-60 閉包。**預設關閉**：不修改既有入口、schema、政策、研究原件或 writer；無輪替政策時不載候選、不多抓資料、不寫輪替檔，舊輸出逐位元組相同。正件取「採用與基準／發布與重啟」：固定交易日、時鐘、releaseId 的既有無 carry／有效已簽 carry／原 STOP fixture，各自保留 assembled、packet、頁面 bytes、reasonCode 及舊規則指紋；新版 policy→pool→切片→輸入→state→selection refs 完整可驗。負件為未簽、假簽、未來批准、過期、未知版本、錯 SHA、額外欄位拒收；檔案缺席可走舊路，但存在且無效不可靜默回退選冠軍。依賴無；可先用明標 TEST 的合成授權驗 schema，R5／R7 通則與 R1 名單已簽，正式 exact 契約仍等 R9；Q7-B 擴充由 U4 在新根承接，不改已簽舊 schema。

### U1 全候選行情及依賴集合（大）

目標是用同日全市場五端點及同市場指數評估已簽池，補上所有候選、估值 peer 與未到期舊預測原股的證據需求。檔案為新 `rotation/candidate-market.mjs`、`rotation/price-dependencies.mjs`、新版 candidate-market schema 及單檔測試；對照 `critical-codes.mjs`、`market-ingest.mjs`、`early-market.mjs`、`raw-store.mjs`、`market-lineage.mjs`，不把現有全市場抓取改成逐候選大量請求。**預設關閉**：只有新路徑讀候選庫，原 critical set、採樣、request plan、快取／預算及結果 bytes 不變；不在準備票接 live。正件取「公式與同窗／缺件隔離」：TWSE／TPEx 各比自身指數，原價／還原價／原 raw refs、可用時間及精確值可重算，候選＋PB peer 都查官方，舊代表離席後仍在全市場與 raw。負件測缺單股／peer、停牌、跨市場、不滿窗口、NaN、公司行動不明只排當股；全局錯日期／日曆、CAS（按內容指紋保存原件的儲存區）或 provider 整體不可驗、95% 全市場門失敗仍 STOP；不從五端點估 20 日流動性。依賴 U0；合成池可先做，R1／R2／R5 通則已簽，接真池仍等下文 exact policy／ownerRuling、逐股研究與 seed 綁定，啟用等 R9。

### U2 候選財報逐股狀態及 JC-60 隔離（大）

目標是把財報來源整包可信度與每股可用性拆開，不把「官方資料集沒有列」寫成「公司未公告」。檔案為新 `rotation/candidate-filings.mjs`、`rotation/carry-adapter.mjs`、candidate-filings schema 及合成 raw／逐股測試；對照 `filings.mjs`、`filing-carry-policy.mjs`、JC-62 組裝工具及說明，舊 parser／沿用 loader 不改。**預設關閉**沿 U0，舊零筆／多筆／carry 行為及綁定 SHA 不變。正件取「缺件隔離／JC-60」：available＝唯一且同股同市場、期別／來源日／研究有效；absent＝可信來源中無該股；ambiguous＝多筆或可定位該股的矛盾；stale＝來源／研究效期或 EPS 窗口過舊，各帶原 reasonCode、raw SHA、資料日／availableAt，狀態可重算。財因子、EPS／BVPS、倍數及催化仍來自該股已審研究切片，不聲稱 parser 抓到財務數字。**已完成的拒絕預設（JC-70）**：輪替路徑一律不沿用，舊 JC-60 證據只供唯讀診斷，不授權候選或新 judgment。多筆不能取第一筆；舊政策套新 judgment／新股／錯實作／過期都拒絕，缺一股不讓別股停止，整包空件／不可驗仍 STOP。U2 不承擔 B 的白名單、上限與期限啟用；新 carry manifest 的讀取、source／target 雙綁定及驗證交 U4。U4 未交付或未簽時仍沿 U2 拒絕。依賴 U0、U1 的股／peer 身分；真實季度／逐股研究及 exact 接線依下文門檻，不能重用 JC-60 舊批准當新授權。

### U3 純選擇引擎與 rotation-state（大）

目標是讓同 policy／pool／資料／前狀態／日曆輸入得到相同 selection 與 next-state bytes；純函式內不讀網路、檔案、系統時鐘或隨機數。檔案為新 `rotation/select.mjs`、`rotation/state.mjs`、`rotation/pin.mjs` 及分支測試，使用 U0 schema，狀態持久化交 U8。**預設關閉**：不呼叫引擎、不讀／寫 state，legacy 入口原樣。正件取「公式與同窗／換手狀態／上限與補位／pin與恢復」：Ew＝股 w 日報酬減自身市場指數百分點，Mw＝min(100,max(0,50＋Ew))，score＝0.6×M60＋0.4×M20；新當選需財因子≥0.5、估值可比且空間≥0、研究有效、epsWindowStale=false。恰 5 日、恰 8 分、週最後交易日決定、次交易日成功收盤 full 才生效；待生效項若當日失格即取消、不順延／不遞補；生效日為持有第 0 日，滿 20 交易日才正常解鎖。三方向達標按現任無資料優先、連勝日數、今日差距、directionId 選兩個；剩下者保留累積但每日再驗。現任不能算分時以新人≥60 分連 5 日補位，週節奏／額度相同，可免冷卻。池內 pin 含首尾≤20 交易日且不跨政策期，進入／解除／到期重算；一次性覆寫占額度、收盤 full 提交生效。負件測 7.999、4 日、59.999、缺一交易日／全局批次、換領先者、不同 pool／policy 拼連勝、同日重跑、非週末交易日、19 日冷卻、pin-invalid 不自動解、state 缺失／錯 SHA 不重設冠軍；同分先現任再 code 字典序。初始 seed 由本人指定，不能空 state 選最高分。依賴 U0～U2；合成件可先做，R2～R6 通則已簽，精度採原端點有理數與 3/5、2/5，不以 display 值比較。Q6 路徑 margin／排序／版本歸零依同版研究已簽規則，開票須帶其標準答案，不自行填另一套。真池須經 U4 exact 綁定，U3 先以合成池驗證；實際採用等 R9。carried 不新當選或累積新勝日；normal→carry 舊 normal streak 歸零，合格新人≥60 當日可起 replacement 第 1 勝，持續 carry 不清新人 replacement 勝日；carry→available 時 replacement→normal 歸零，再驗 gap≥8 當日第一勝；到期仍缺件不因缺件原因變動重置新人。pin 仍阻擋補位，不為湊五日展期（`Q7-B-DRAFT.md`「與 JC-60 舊 A 及現任資格的關係」，`b5c7005`）。

### U4 委任採用鏈、換手紀錄與方向基準（大）

目標是以本人父授權導出新 judgment，保留舊包 bytes，並把方向歷史與每次 fromCode／toCode 明列。檔案為新 `rotation/admission.mjs`、`rotation/transition.mjs`、`rotation/diff.mjs`、`rotation/baseline.mjs` 及 SHA／反事實測試；對照 `approval-gate.mjs`、`renewal-admission.mjs`、`assemble.mjs::applyDiff()`，不改舊 gate 或拿模型 role 代替 owner。**預設關閉**：舊判斷仍只走原 `checkApproval()`，代表／members owner-only 原負件照樣失敗，舊 baseline／approval／archive 不覆寫。正件取「採用與基準／發布與重啟」：owner policy→exact pool→逐股已審研究→當日 input→prior state→selection→新 bundleId judgment→新 baseline 可確定重建；按不變 directionId 接歷史，先重算舊股在同日的價格／效期／財報影響，再分換股與規則變動，輪替原因使用新版 `representative-rotation`，舊股反事實缺資料時明列不可計算，不捏造價差歸因。每日 hold／defer／reject 與真正換手事件分型、內容定址、只追加。負件測池外、未簽、過期研究、錯 refs、未來批准、僅改 representative、缺基準、破壞前狀態及重試事件重複；任一步失敗不推進已生效 state。依賴 U0～U3；合成 exact refs 可先做，真採用要 R1 exact 池／逐股資格與 R9，R7 已選純關聯但 OPS-11 等價確認仍待；Q11 A 要先完成 2027 原兩步採用與 O1～O6，再另啟用輪替，不把輪替塞進必須保持 directions 不變的 rule-migration。

**U4 新增 Q7-B carry-binding 責任**：在並列新根新增獨立的 manifest reader／validator（確定檔名與 schema 在 U4 交付，不在本票建立），讀取新 carry decision→manifest→有限 exact target judgments，驗 source 與 target 雙綁定、父 policy／pool／selection、工程閉包、逐股 raw、白名單、每方向與全圖上限、相鄰上一季與絕對期限；不得僅信 U2 診斷欄位或舊 A。理由是 U4 已擁有衍生 judgment、委任與拒收不前進 state 的權責，能在同一門驗有限清單，不改 U2 安全預設。只輸出經驗證的 carry 狀態給 U3／U5，純選擇引擎不讀檔；未簽時只跑 TEST 合成件，正式 carry 拒絕。

**範圍已簽（本人選項卡，經 t1h0 轉達；研究層原件待 RS 補登），exact bytes 待簽**：directionId 1／3231／TWSE、3／3017／TWSE、11／3037／TWSE，僅各方向仍為現任的原代表；每方向 1 股、全圖最多 3 股；只沿用同股緊接上一季，不串接 carried 來源。法定公告期限後最多 3 曆日。依草案準備待簽附件時，自可驗法定公告期限翌日 00:00 起至第 3 曆日 23:59:59.999（Asia/Taipei），不是首次缺列或簽核日起重算。實際起點取新批准可用時間與原起點較晚者，終點取三曆日、新 carry／輪替政策、研究／證據效期與同事件舊 A 已簽終點的最早者；逐股填含時區絕對時間，新季可驗立即停止，無有效交集拒絕。上述白名單、數量、相鄰季與三曆日範圍已由本次續令補簽；精確附件、逐股法定依據／絕對起迄與工程內容仍須 exact bytes 簽核。草案細節出處為 `Q7-B-DRAFT.md`「建議的最小白名單與上限」「期限草案」（`b5c7005`），範圍補簽出處為前述 t64 續令，兩者分開追溯。

U4 必留負件：舊批准跨包、2382／3324／8046 借權、第四股、非相鄰季、carried 作來源、多列／矛盾、獨立研究過期、缺當日價／必要 peer、期限不明／已過、source／target／工程 SHA 漂移皆拒；未列 target judgment 不 carry，父 R9 未簽不採用。只在可信非空最新來源對該股零列、其他資料與研究均有效、有未 carry 的 accepted full 上季原件時可驗新授權，不能以 carry 修復全局錯誤。簽核附件與責任見下表。


### U5 局部 assembled／packet 與發布交易（大）

目標是保留 20 方向並明確表示有效 X／20；單股失格只影響該股，現任不可計算才讓該方向待補，其餘方向可更新。檔案為新 `rotation/assemble.mjs`、`rotation/packet-projector.mjs`、`rotation/publish.mjs`、新版 assembled／packet／manifest／status schema 及離線 publisher 測試；對照舊 assemble／publish／projector／snapshot validators，U0 提案列出正式名稱與通道，不冒稱沿用 v1。**預設關閉**：舊 publisher 與 site/current 原路不變，合成輸出只寫隔離測試根；有已簽 policy 也要等 U8 整合門才可接 writer。正件取「缺件隔離／發布與重啟」：缺列原件得到 19／20、全部方向缺件得到 0／20，完整 raw 可驗時仍保留各卡及待補原因；只對 active 排名，缺件分數／排名／估值 null，歷史完整榜單及基準保全。selection、transition、採用 intent／收據、manifest、頁面與 state 使用同一提交身分，先寫不可變候選再以可恢復的提交紀錄／current 指標確認生效。負件測全局壞來源仍 STOP；部分寫入、writer 競爭、CAS／SHA 漂移、rename 失敗、切換後崩潰重開均不留下無紀錄換手、不重複採用、不把 partial 標 full。發布前未齊 U6／U7 的畫面與帳本 adapter 時不得接通正式發布。依賴 U0～U4；合成件可先做，R5／R7 行為已簽，正式修訂 SHA 與採用／啟用等 R9。新增 active／carried／其他待補互斥計數，來源季與截止時間隨同提交；17 active＋3 carried 僅為待驗規格例，不把 carry 加入有效排名。

### U6 桌面表格、手機卡與頁首（中）

目標是讓讀者辨認有效方向、待補、釘選、前任／換手日及上季資料，不把舊價誤認今日。檔案為新 `render/page-rotation.mjs`、`page-rotation.css`、對應圖表／互動 adapter、browser fixture 與畫面測試；對照 page-v3 及 H08 所列 helpers，保留舊 renderer bytes。**預設關閉**：U5 只在新版路徑呼叫；沒有已簽 policy 時頁首、桌面表格、手機卡及資產清單都與舊路相同。正件取「缺件隔離／pin與恢復／JC-60」：390×844 與 1280×800 截圖，各驗 20／20、19／20、0／20、有效 pin、pin-invalid、carry、已換股及無優先席，頁首與每卡日期／coverage 一致；全缺時不取 first row 做圖、不除以零，圖表與文字表只用有效方向，缺件仍有卡。負件測 null 不轉零、不沿用昨日 rank 為今日、peer 缺價有白話原因、不洩漏內部 owner／review 內容；舊 full 與 critical-early 畫面 golden bytes 不變。依賴 U0、U5；合成件可先做，文案依已簽 R5／R6／R7，正式呈現等 R9；carry 原值逐欄留來源日／季與期限，active X／20、carried、其他待補分列且不得重複計數，驗 17 active＋3 carried 與跨日到期畫面。若後續圖表設計有資料圖，該票另依 course-chart-editorial，不在本票重畫。

### U7 帳本、收件、投影及備份相容（大）

目標是舊預測仍照原股與原窗口核對，新股只作事前登錄，partial／carry／pin-invalid 整份不進新預測或觀察。檔案為新 `rotation/ledger-adapter.mjs`、`rotation/ledger-contracts.mjs`、`rotation/ledger-projection.mjs`、版本化關聯 sidecar 與端到端合成測試；匯出入口用 repo 新 `scripts/imap/rotation-ledger-export-{intake,readback}.mjs` 分派新契約並沿用舊工具核舊批次。對照原 `ledger/{accepted-snapshot,registration,daily,intake-contracts,projection,intake-files,projection-files,store}.mjs` 與 JC-63 工具，準備期不改這些已被 codeClosure 掃描的檔案，不讓舊 reader 接未知事件；保持 prediction v1 bytes，不改 `ranking.mjs`／`recompute.mjs` 指紋來源。**預設關閉**：無有效輪替政策時新 adapter 不登錄事件，原 A/F/G 規則與測試輸出相同。正件取「帳本／JC-60／採用與基準」：先登錄 A 股，換 B 股，到 A 原 target 用仍保留的全市場 A 原 code 與 baseline／到期 raw 結算；B 只有成功採用與完整可收快照後才登錄，baseline／target 沿原 prospective 窗口。F/G 換股保留 identity_change、pending 到截止 undetermined；重跑、重疊窗口、跨方向同股不灌大獨立樣本，輪替版本及 pin／自動分組另列。新事件通過新版白名單、私有投影、匯出→收件→下載後逐檔 hash 讀回；JC-63 平面／events 雙目錄去重保留。負件測只存 selection 無 adoption 不能登錄、partial 假 full／任一 carry／pin-invalid 全拒收；不改舊 prediction 主體／期限／rule SHA、不回填、舊股缺價／市場改變依原 pending／undetermined，不以新股補結果；新增欄位不能直塞 v1。依賴 U0、U4、U5，U6 無程式相依但整合前需齊；合成件可先做，R7／Q9 A 已定純關聯，真採用仍等 exact R1／R9 與 OPS-11 adapter 等價確認；本版不另造量測或逐股收件授權。若需修改原收件／writer 以共享事件根，必須另外列入 R9 遷移票，先驗混版拒收及備份，不在準備期先改舊路。

### U8 新入口、消費端接線、影子驗收與啟用交接（大）

目標是把前面離線元件接成同版流程，交可部署的確定 bytes 與回退說明；仍不在工程票自行部署。檔案為新 `rotation/run.mjs`、`rotation/commit.mjs`、離線整合／重啟測試、監看新版 adapter 及部署交接文件；repo `scripts/imap/monitor.mjs`、`production-monitor.mjs` 的新版 reader／封裝清單須另列確定改動。`pipeline/run-live.mjs` 舊入口保留；新入口無政策時直接呼叫未改動的 legacy `runLive()`，不得多抓資料／寫 state／改舊版 sidecar 語義，無政策等價驗收包含有效 JC-60。**預設關閉**：現有排程不切新入口；研究 shadow 使用獨立根與 state，不寫 site/current 或正式帳本，不影響 legacy。正件取「發布與重啟／回測與影子」：同包 selection／transition／採用／畫面可讀回；官方早版只能展示，只有成功 full 的同日輸入推進一次換手狀態；同 input／prior state 重試事件 id 相同；週決定與次交易日生效分開保存。新監看可辨完整／局部／待補與整體 STOP，舊 full 監看原結果不變；中斷、鎖競爭、重啟、時鐘跨週、早版→full 都有負件。依賴 U0～U7；離線合成整合可先做，實際 20 交易日 shadow 等 R1 exact 池、有效逐股研究與 review、已簽 R2～R8 的確定工程／seed／日曆／資料來源及額度授權；正式切入口、發布及委任採用一定等 R1～R9 與另案部署授權。依 R8 固定方向 1／3／11 六股，凍結 60 交易日暖身及 20 交易日影子窗口／分母／退回門、point-in-time（當時已能取得的資料）版本；日期仍待補，產出換手表／待補比率／失敗與恢復收據，再讓本人簽 R9 exact 工程／政策／基準 SHA。合成 fixture 只證分支，不能充作 20 日影子或市場穩定性證據。Q7-B exact bytes 未簽或已過期時影子也不得 carry；同 intent 重試不重複，跨日到期不續用。Q11 A 保留原兩步採用先、輪替另啟用，不以影子或 R8 通則跳過 O1～O6。

### 共用驗收與回退

- 每片均重驗 U0 的無 policy 等價組：完整版、早版、有效 carry、既有失敗件；固定業務輸入／時鐘下比較 assembled、packet、頁面 bytes、錯誤碼、原採用／量測指紋及 manifest 的輸入／程式閉包。準備元件放舊閉包以外，這些結果才可守住逐位元組相同；若做不到，該片不能以「預設關閉」通過。執行收據本來就有隨機 attemptId／執行時間，等價比較固定這些測試輸入，不把兩次真執行的隨機欄位冒稱相同。
- U0～U7 的新路徑先只在合成 fixture 可達；每票在主機依 scope 跑單檔測試與 schema 驗證，再由 Assistant 跑必要全套。U5／U8 要有程序中斷與並行寫入負件；U6 要有真 browser 畫面收據；U7 要跨收件與備份讀回，不只測 `measureRanking()`。
- 準備期回退為移除未接線的新元件，不變更現有發布。啟用後先停新 writer、保存不可變 state／selection／transition／採用紀錄與最後提交指標，再由另案維運回到最後仍有效的已批准單代表鏈；若研究或政策過期，保持 STOP，不能靠回退復活效期。舊 A 繼續依原股處理，JC-60 啟用／移除依其獨立授權，不隨輪替回退修改。
- U5 的跨檔交易須在切 current 前後都能按 commit id／priorStateSha 恢復，不能要求多個檔案「一起 rename」當作已具原子性。若帳本 writer 暫不可用，保留可重試 intent 與盲點；正式有效 state 何時提交須依 R7／R9 契約驗證，不沿用目前提前 capture 即視為成功。

## R1 已簽名單與真資料接線門檻

依 `OWNER-RULINGS.md`「R1 確定內容與機讀欄位」（`b5c7005`），20 方向各 2 家的名單與定義已簽；40 股 `usableForRotation=false` 與 20 方向 `autoCompetitionEnabled=false` 仍保留。不能因 price 可取得、名單 metadata approved 或本計畫合併就改成可用。

U3 之後由 U4 統一核 policy 檔與 ownerRuling 的 exact 綁定：機讀 policy／pool 的 repo、完整 commit、path、完整 SHA256，對應 `OWNER-RULINGS.md#r1-list` 的來源版本／內容指紋及本人範圍，逐股完整研究／獨立 review／有效期／availableAt／市場／peer，逐方向 seed 的生效日／市場、baseline／初始 state、calendar 皆齊。只有名單簽核不能從空 state 選冠軍。正式 policy 的可驗批准時間、起迄及 R9 委任尚待簽；不得把日期精度的轉錄直接填成精確時間。

在上述 exact 綁定、資格、資料取得／額度授權與對應階段批准齊前，U3～U8 維持 TEST 合成池。齊後只能依新票授權接真資料：U3 讀 U4 已驗池，U5／U6 讀同版 selection／policy，U7 驗成功採用與完整快照，U8 僅在已凍結試跑範圍使用；正式採用／切入口另等 R9、Q11 原採用順序與部署授權。真影子可在最終 R9 前取得收據，但不得冒充正式啟用或借舊 A 開 carry。

## R9 與 Q7-B 待交簽核附件

出處固定為 `P4-HANDOFF.md`「RS-38 本人簽核後交接」及 `Q7-B-DRAFT.md`「exact judgment、工程與批准附件」「送本人再簽的精確文字」（皆在 `research/docs/imap/rotation/`，jcv-self-media `b5c7005`）。以下是**待產出附件要求，不是已存在的正式 schema／policy**；工程不得填假 SHA 或 approved。每檔用 repo／完整 commit／path／完整 SHA256，不收目錄、萬用字元或短 commit 代替內容指紋。

| 交付 | 哪個切片產出／彙整 | 必備檔案 SHA 與 manifest 欄位 |
| --- | --- | --- |
| R9 父政策與池 | U4 彙整，沿用 U0 契約；研究層補已審原件 | `rotation-policy.json`、`candidate-library.json`（確定路徑由工程交）、逐股 research／review；`schema/version/status/validFrom/validUntil/ownerRuling/approvedAt/poolRef/implementationRef/baselineRef/parameters`、ownerPoolRuling、qualification／evidence／validity。只交待簽候選，不在本票或缺批准時填 approved。 |
| R9 seed 與基準 | U3 交初始 state／selection，U4 交 seed／baseline／衍生 judgment 與 refs | 每方向 code／market／effectiveFrom、baselineSha、priorStateSha、policySha／poolSha、calendar／季度與有效期；輸入 raw、研究／review、selection→judgment→baseline 可重建。原代表核名單不代 seed 授權。 |
| R9 工程及契約 | U4 建逐檔實作 manifest，U5／U6／U7 提供 consumers，U8 彙整最終閉包 | U0 schemas／contracts、U1 行情、U2 candidate-filings／carry-adapter、U3 選擇／state／pin、U4 admission／transition／diff／baseline／新 carry reader、U5 assemble／projector／publish、U6 renderer／資產、U7 ledger adapter／收件／投影／備份、U8 run／commit／監看所有實際影響檔案 SHA；完整工程 commit／codeClosure 指紋；R5 from/to 修訂文件、新 schema／scope／channel／reader／監看／回退版本 SHA。工程變更須重出清單再核。 |
| R9 驗收與委任 | U7 取得 OPS-11 等價確認，U8 收齊提交 | 無 policy legacy bytes 等價、相容／拒收／恢復／回退收據，真 20 日影子報告、缺件比率與分母／失敗恢復；可驗批准時間與起迄、規則內每次免逐次簽核的明確委任；原 O1～O6／2027 兩步採用與部署門仍獨立。 |
| Q7-B 新授權與有限目標 | U4 組裝獨立 carry-binding manifest，U3 提 selection、U5 提候選輸出 | 新 decision 的 ownerRef／批准時間／用途／版本；父 policy／R1 pool／research／review／seed／state／baseline／calendar refs；逐個 target 的 `bundleId/path/sha256/directionId/code/market/researchRef`、selection／父委任 refs。未列入的新 judgment 必須拒絕或另提擴簽，不能「所有衍生者」。 |
| Q7-B 來源、範圍與期限 | U4 讀 U2 診斷及逐股原件後驗證，U8 補整合收據 | source judgment 的 bundleId／path／SHA、未 carry accepted full receipt／packet／filings／raw 的 path／SHA／日期／期別；source 與 target 雙綁定。白名單 directionId／code／market、每方向／全圖上限、相鄰季限制，逐股 expectedQuarter／carriedFromQuarter、法定期限原件／calendar、同事件舊 A 終點、含時區 effectiveFrom／effectiveUntil 與效期交集。白名單／上限／相鄰季／三曆日標範圍已簽，研究層原件待 RS 補登；manifest exact bytes、逐股法定依據與絕對起迄仍待簽。 |
| Q7-B 工程與正負件 | U4 清單涵蓋 U2～U8，U8 彙整 | 上列實際工程與 schema／contracts 閉包每檔 SHA；active／carried 分列、帳本拒收、重試／跨日到期、consumer／回退與 legacy bytes 收據。R9 仍需另簽，Q7-B 不能代替它。 |

工程交付待簽 manifest 的 exact bytes 及其 SHA，**經本 space Assistant 轉研究層核對，再交本人簽**；不由 worker 偽造 ownerRuling 或自簽。批准收據另引用 manifest SHA，不把自身 SHA 放回自身形成循環。本人改白名單、上限、期限或任一 exact 內容，工程重出 manifest SHA 再送簽。Q7-B／R9 可分別審，兩門都齊才可能正式沿用；任何門缺件、失配、過期均預設關閉。舊 JC-60 A 的 bytes、白名單及期限不改，不倒灌新權限、不延長／重開同事件寬限。

## 後續切片待辦清單（U3～U8）

| 切片 | 因本次簽核新增或改變的驗收條件 |
| --- | --- |
| U3 | 依已簽 R2～R6／Q5／Q6／Q8 驗原端點精度、取消不順延／不遞補、full 生效、pin 進入／解除／到期與版本歸零；carry 不參賽、不計新勝日，replacement 切換／持續／恢復／到期邊界逐一驗。真池只收 U4 exact 綁定結果，缺 seed 不自選。 |
| U4 | 承接 B 的 manifest 讀取驗證與有限 target 清單、source／target／工程雙向指紋、已簽範圍的白名單／上限／相鄰季／三曆日，及待簽 exact 起迄與效期交集；舊 A 拒用，任何失配不前進 state；交 R9／Q7-B 待簽附件，未簽仍拒絕。R1 exact pool／ownerRuling 與逐股 review 齊才解除合成池門。 |
| U5 | 依 R5／Q4 A 保留 20 卡、active X／20 與 carried 互斥計數，缺值 null、全局錯仍 STOP；來源季／期限與 selection／採用／畫面同提交。R5 修訂 exact SHA、通道及 consumer 清單交 R9，缺 R9 不接 writer。 |
| U6 | 手機／桌面驗 17 active＋3 carried、0 active、待補／pin-invalid、跨日到期，carry 原值與來源日／季／期限清楚；不拿舊值填有效排名，舊畫面 bytes 不變；不公開內部批准。 |
| U7 | R7／Q9 A 只記關聯，舊 A 原股／窗口／rule SHA、F/G 原契約；partial／任一 carry／pin-invalid 整份拒收，OPS-11 adapter 等價確認與匯出讀回仍須取得，不因 B 放寬。 |
| U8 | R8 三方向六股、60 日暖身／固定 20 交易日影子窗口與分母／退回門凍結，補 seed／研究／日曆／資料與額度授權；驗同 intent 重試及跨日 carry 到期。彙整 consumers／監看／回退 SHA、真影子與恢復收據交 R9；Q11 A 原採用先、輪替另啟用，未簽 B exact bytes 不開 carry，未簽 R9 不正式啟用。 |

以上是後續票必跑的正負驗收，不是 JC-73 已執行或功能已完成的宣稱。

## 本票驗證與接續交付

JC-65 的 12 列來源核對與 32 檔指紋比較為歷史證據；JC-73 的證明限於唯讀取得 `b5c7005` 三份原件、逐項簽核與計畫差異核對，以及本次 `git diff --check`、`npm run check:frozen` 收據。依 brief 不跑全套測試，也不跑 live／preview，不把後續測試寫成通過。只 commit 本文件，依指定 reviewer 作一次唯讀獨立審查並記錄同 HEAD review round；proof 附實跑收據與 Not proven，PR 由 `herdr-task ready` 建立，合併交 Herdr 的 merge after checks，worker 不下合併指令。

接續 U3～U8 使用本版計畫與既有合併契約；JC-70 合併由外層確認，後續先核主線差集及 exact 閉包，不重做產品企畫。R9／Q7-B 附件完成後經 Assistant 轉研究層與本人，現在不用本人動手。

## 修訂紀錄

- 2026-11-17：JC-73 依 jcv-self-media `b5c7005` 的 `OWNER-RULINGS.md`「原話來源與生效範圍」「R1 確定內容與機讀欄位」、`P4-HANDOFF.md`「RS-38 本人簽核後交接」、`Q7-B-DRAFT.md` 各附件與切片節，更新 R1～R8／Q4／Q7-B／Q8／Q9／Q11 已簽與 R9 未簽界線；保留 U2 拒絕、由 U4 承接 B，列出 U3～U8 待辦、exact 交付與預設關閉門。

- 2026-11-17：依本任務 Assistant t64 續令（本人選項卡，經維運 t1h0 轉達），將 Q7-B 三試點原代表、每方向一檔／全圖三檔、緊接上一季及法定期限後最多三曆日改記範圍已簽；研究層原件待 RS 補登，不回填為 `b5c7005` 已載，exact bytes／R9 未簽及預設關閉門保留。
