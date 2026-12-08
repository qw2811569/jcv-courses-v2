# 預測帳本重試採用失敗診斷

最可能原因是 runtime 封包缺少採用祖先鏈末端的 legacy fixture：同一 outboxKey 的靜態來源、封包排除規則與合成重現都支持這個推論，但正式缺檔尚未證明；本次已修正重試吞錯，讓日報留下安全原因碼。
本人不用動手；原因碼修正跟下一個部署包一起由維運上線，正式根因先照下方清單唯讀確認，不在本票部署或補登採用。

## 證據與界線

- OPS-11 提供的現場資訊：11/17 三份日報皆有 `ledger_failed`、`stage=adoption-retry`、outboxKey `09bdde42227931eefdc706311d49099fe1333ee94fc003c22ed58229c1b2ab76`；pending 307825 bytes、內容 SHA 前綴 `e044b42e`；未見對應 intent／completed，也沒有 failure／module-failure 原件。這些是票面收據，本票沒有重新讀正式機。
- 正式來源為 `3b0a86db66401162299c3823e4683941f4f2048e`，tar 前綴 `07ae0af6`。診斷起點為主線 `9fe9799`。沒有正式 pending 原件，不索取、不交外部 AI；合成測試都標為 `TEST/SYNTHETIC`。
- `registration.mjs` 與 `intake-contracts.mjs` 在正式來源與診斷起點 bytes 相同。`registration.mjs` SHA256 為 `38d8c347f556b36fe0ba9ab2db9dd25698b8455e388b58f591f699a2d28f7179`。本次僅修改後者的日報 optional 欄位規則。
- 圖索引停在 10/08，指定路徑 freshness 是 `not_tracked`；本票直接讀來源與 Git 差異，沒有重建共用索引。共用環境 check 在 sandbox 因唯讀 lock 失敗，外層驗證未取得結果後停止等待，沒有宣稱 PASS，也沒有環境操作。

### 靜態 outboxKey 比對

依正式 producer 的公式 `sha256(judgmentBytes + canonicalJson(approval))`，目前 checkout 的 `research/judgment/2026-10-09-c.json` 與 `research/approvals/2026-10-09-c.json` 算出完全相同的 `09bdde42…`。逐對比對本機 judgment／approval，只有這一對命中；再以 `git diff --exit-code 3b0a86d -- <這兩檔及下列祖先>` 確認與正式來源無差異，exit 0。

這證明來源版本能產生相同 key；不能替代正式 pending 內容驗證，尤其不能由 key 推定其中的 `repositoryRoot`、日期或 `rubricBytes`。

| 祖先（`basedOn`，也就是上一版原件的參照） | 路徑與行號 | 參照內容 SHA256 |
| --- | --- | --- |
| c → b | `research/judgment/2026-10-09-c.json:5` | `149df2172374c78361d32e574218a2eb4851a3d5a8e9dbd2c930c2d72bfe36c7` |
| b → a | `research/judgment/2026-10-09-b.json:5` | `9d627e527a60d6d48f5852c60f9a319773d7b93a26ba38689c7b7c66969cf6bc` |
| a → legacy judgment | `research/judgment/2026-10-09-a.json:5` | `cb23f63d7f9c7417bb9ef426a7da4238d21e52891408cea0297a919d6319603c` |
| legacy judgment → legacy assembled | `research/judgment/2026-10-08-legacy929.json:5` | `9bd643e023503f021b927fbdde22b43f59ca1c133c34ebb0cb401b8e5a5a2889` |

表內路徑相對於 `lecture/新手投資講座/industry-map/`。末端原件位於 `test/fixtures/legacy-929-assembled-input.json`；本機四段參照 SHA 全部相符。只記路徑與指紋，不附研究內容。

### 為何優先懷疑末端祖先缺檔

`approvalEvidence` 的 `while (bundle.basedOn)` 沒有限定只讀 judgment，所以會繼續讀到 legacy assembled，見 `ledger/registration.mjs:19–24`。相對地，pipeline 原來的 `checkApproval` 在 c 的簽核路徑只需檢查直接前版和相關簽核參照；a 的直接前版是 legacy judgment，沒有再走到其 legacy assembled，見 `pipeline/approval-gate.mjs:72–89`。

既有 `scripts/imap/build-v3-release-bundle.py:24–26` 排除 `/test/`；`scripts/imap/verify-v3-release-bundle.py:18–19` 也會拒絕 repo test 檔。這是封包規則證據，尚未取得 `07ae…` 的逐檔清單，不能宣稱正式 tar 已確認缺檔。

合成案例刪除 temp repository 的末端祖先檔後，原 producer 的簽核仍 PASS，但首次 `captureAdoption` 與 `captureAdoption({ retry: true })` 都拋 `ENOENT`，而且沒有 intent／adoption／completed。這與票面「pending 存在、沒有 intent、日報每天同 key」一致。`ledger/fixtures.mjs:28–29` 原本也特地複製此檔，說明完整 checkout 測試會具備這個 runtime 相依，不能用本機通過推定封包具備它。

## producer 與 retry 契約

以下未特別註明的檔案都相對於 `lecture/新手投資講座/industry-map/`；行號為本票修正後，正式來源 daily 的重試區少一行 import。

- 正式 `pipeline/run-live.mjs:172–179`，目前 `:174–181`：簽核成功後先呼叫 capture；失敗才寫 pending，`wx` 保留第一份。pending 欄位為 `schema/asOfDate/now/input/repositoryRoot`，input 有 `judgment/judgmentBytes/rubric/rubricBytes/evaluationDate/runDate`。
- `ledger/intake-contracts.mjs:33–44`：pending 契約要求 frozen input 的 judgment、兩份 bytes 與兩個日期，允許 producer 額外的 rubric。這是匯入契約，daily 重試只 parse JSON，沒有呼叫這個 validator。
- `ledger/registration.mjs:53–68`：先驗證簽核與完整祖先，再計算 key；首次 capture 才追加 admission intent（把當時採用資格保存成不可覆寫事件）。`retry: true` 跳過建立 intent 與當前資格判斷。
- `ledger/registration.mjs:69–78`：取得 writer lock 後，既有 adoption 只補 completed；否則依最早 intent，或無 intent 時以原 pending 時間與 `aEligibilityUnknown=true` 寫 adoption。沒有 intent 本身不會 throw，也不會憑空補成 A 預測樣本。
- `ledger/daily.mjs:99–116`：先重試 intent，再重試未 completed 的 pending，帶入各自保存的 repositoryRoot／時間。檔名是 producer key，並非內容 SHA；daily 沒有把兩者比較，所以已知 `09bd… != e044…` 不是這條路徑的錯誤。
- `ledger/daily.mjs:162–181`：pendingFailures 原樣放入日報 issues，有失敗就另列 `unregistered_claims`；`:203–212` 將日報追加到帳本，仍維持 `reportStatus=ledger_failed`。

## 例外條件與這筆 pending 的判斷

表中「未證明」表示必須由維運在原機器確認。下列清單涵蓋這個 legacy c 採用在 retry 的程式拒絕條件，以及 Node 檔案讀寫的失敗邊界；2027 renewal 分支不適用這個靜態匹配的 c bundle。

| 條件與拋錯位置 | 這筆現場會不會踩到 | 新日報原因碼 |
| --- | --- | --- |
| pending 讀不到、不是檔案、讀取被拒，`daily.mjs:112` | 未證明；能看見檔名不等於排程帳號讀得到 bytes | `ENOENT/EACCES/EPERM/EISDIR` 等白名單檔案錯誤 |
| pending JSON 壞掉，`daily.mjs:112`；null／缺 input，`:114`、`registration.mjs:15` | producer 會寫完整 JSON；原件完整性未證明，合成壞件已重現 | `invalid_json`／`invalid_input` |
| evaluationDate／runDate 缺少、型別或日期無效；judgment 與 judgmentBytes 不符，`approval-gate.mjs:27–28` | 原 producer 已過同門，靜態格式相符；保存 bytes 未讀，未證明 | `approval_reference_unavailable` 或 `G-ENG-02` |
| repositoryRoot 不存在、不可讀、指到不完整舊 release；approvals 任一 JSON 壞掉，`approval-gate.mjs:30–35,112–115` | 次要候選，未證明；producer 用模組所在絕對路徑，`run-live.mjs:32`（正式 `:30`），不是每日 timer 的新 current | `approval_reference_unavailable` |
| 沒有或有多份未被 supersede 的 adopted approval，`approval-gate.mjs:36–53` | 未證明；新 release 更動簽核或祖先時可能發生，不是只換新 release 就必然發生 | `approval_missing_or_ambiguous`／`G-ENG-02` |
| supersedes 參照缺件／越界／SHA 不符；前件不存在、同檔、role 不同、決議倒序、範圍改變或重複 supersede，`approval-gate.mjs:9–15,38–48` | 未證明；初次 pipeline gate 已通過不能證明重試時舊 root 仍完整 | `approval_reference_unavailable`／`approval_reference_hash_mismatch`／`G-ENG-02` |
| rubricBytes 與 approval 綁定 SHA 不符，`approval-gate.mjs:54` | 未證明；key 不含 rubricBytes，不能只由相同 key 排除 | `G-ENG-02` |
| approval 對原 evaluationDate 已不適用，或決議晚於原 runDate，`approval-gate.mjs:55–58` | 不會只因今天 11/17 而過期：retry 用原 input 日期。原件日期／後續簽核變動仍未證明 | `approval_outside_validity_window`／`approval_decision_after_run_date` |
| owner-rulings 缺件／JSON 壞掉、缺 basis、原話／evidence 空白、ruling 已 superseded 或 active scope 不符，`approval-gate.mjs:59–66` | 未證明；可能發生在舊 root 被替換或不完整時 | `approval_reference_unavailable`／`G-ENG-02` |
| review 缺失／hash 不符／無 PASS 或含 FAIL；basedOn 缺件／越界／hash 不符／kind 不支持，`approval-gate.mjs:9–15,67–73` | 未證明；hash 改動合成案例已重現，不能把後版檔案充當舊簽核 | `approval_reference_unavailable`／`approval_reference_hash_mismatch`／`G-ENG-02` |
| rubric migration 缺 owner／scope／rule basis／hash-bound review、來源版本不允許、舊 rubric 缺件、遞迴 checkApproval 失敗；非 rule-only 缺 migration review，`approval-gate.mjs:75–89` | c 屬既有 negval 規則遷移，原 gate 通過；重試相依完整性未證明 | `approval_reference_unavailable`／`approval_reference_hash_mismatch`／`G-ENG-02` |
| 代表股成員改變、changed field 缺 adopted proposal／id／scope、role 不符或自審，proposal JSON／schema 不符，`approval-gate.mjs:90–109` | 原 gate 已通過；原件或參照遭後續更動才可能踩到，未證明 | `approval_reference_unavailable`／`approval_reference_hash_mismatch`／`G-ENG-02` |
| gate 之後再讀 approval 時檔案消失、JSON 壞掉或找不到相同 approval，`registration.mjs:16–18,55` | 未證明；可能是競態，不能由三份日報斷言 | 檔案錯誤／`invalid_json`／`approval_unavailable` |
| 額外祖先鏈越界、重複 SHA；末端參照缺檔、SHA 不符、JSON 壞掉，`registration.mjs:19–24` | **最高優先候選**：相同 key 靜態鏈會讀 test fixture，封包規則排除 test；正式缺件仍未證明 | `lineage_invalid`／`ENOENT` 等／`lineage_hash_mismatch`／`invalid_json` |
| input bytes 無法做 hash、approval JSON／scope 不能序列化，`registration.mjs:55–57`、`core-data.mjs:4` | 合法 producer 的 JSON 不會有循環或 BigInt；原件欄位型別未證明 | `invalid_input` 或 `adoption_retry_failed` |
| `.writer` 已存在；ledgerRoot 無權限／唯讀／無空間，`store.mjs:10–14` | 未證明。單純首次 lock 失敗應已留下 intent，所以與「沒有 intent」較不相符；不能排除兩次用不同 ledgerRoot。若 lock 一直存在，daily 最後取鎖也會失敗，通常轉 outer failure，而不只是正常 daily issue | `EEXIST/EACCES/EROFS/ENOSPC` 等 |
| adoption／intent 事件 hash 不符、JSON 壞掉或讀取失敗，`registration.mjs:69–73`、`store.mjs:28–42` | 未證明；retry 有可達讀取點。主線多讀 `events/<kind>`，正式版只讀 flat kind，不改事件 bytes | `ledger_record_hash_mismatch`／`invalid_json`／檔案錯誤 |
| append adoption／completed 的 mkdir／暫存 write／hard link／比對／unlink 失敗，或 finally rmdir 失敗，`registration.mjs:70,74–77`、`store.mjs:14,16–25` | 未證明；可能部分事件已寫入才 throw。不能因此偽造完成、刪除鎖或改寫 pending | 檔案錯誤或 `adoption_retry_failed` |
| legacy pending 沒有 admission intent，`registration.mjs:72–76` | **本身不會 throw**，合成正件證明可採用但保留資格未知。不可把沒有 intent 當成「永不可重試」 | 無失敗碼；資格仍 unknown |
| pending 沒有 market／filings／snapshot／release manifest，或後續 release 換了計算 SHA，`registration.mjs:14–79`、`daily.mjs:118–138` | **不在 capture retry 內讀取**。missing_snapshot、early_only、G-DATA-03 可同時出現，但不能直接解釋這個 stage 的 exception | 仍是各自原有日報 issue |
| daily 的 asOfDate／now 無效、defaultConfig 無法載入、completed／intent 清單壞掉或 intent 排序異常，`daily.mjs:94–102` | 在每筆 catch 之外，會走 sidecar fallback，不能直接產生票面這個帶 outboxKey 的 retry issue。retry 不拿當天時鐘重算 A 資格 | 原有 outer failure，未在本票擴充 |
| 初次 `unknownPendingAdoption` 掃到另一份壞 pending，`registration.mjs:38–49,58–66`；原本動態 import 失敗，`run-live.mjs:178` | 能解釋初次沒有 intent，但 **retry=true 不走該掃描**；daily 已載入 capture，動態 import 原始故障也不能單獨解釋持續 retry 失敗 | 原始 exception 已遺失，未證明 |

寫入與 OS 錯誤是類別清單，沒有用錯誤碼假裝知道具體壞檔。未列入白名單的 exception 一律記 `adoption_retry_failed`，不猜成 `missing_snapshot`。

## 本次修正與驗收計畫

沿用 JC-71 的工作順序與驗收，不另建產品計畫：U1 核對兩版來源與可達失敗條件；U2 用合成 producer 形狀保留失敗收據；U3 只補原因分類、日報契約與測試；U4 核對保護檔指紋、獨立審查、交 Assistant 主機檢查，再由 Herdr ready 開 PR／等 CI。正式根因未確認時停在唯讀欄位清單，不修改 adoption 語意。

`ledger/adoption-retry-errors.mjs:5–30` 只會回傳常數 `reasonCode/exceptionClass`。GateError 的已知固定訊息可細分；其餘 G-ENG-02 保留 gate code。OS 錯誤只准白名單 code，類別以內建 `instanceof` 判斷，不相信任意 `error.name`。不保存 message、stack、path、cause、input 或 approval 內容。

兩段 retry catch 同樣追加這兩欄，原 `code/stage/outboxKey` 與失敗狀態不變。`ledger/intake-contracts.mjs:18–27` 的 daily schema 以 optional 欄位追加 enum；舊日報未帶欄位仍可匯入，新資料不接受任意內容混進這兩欄。`projection.mjs:32–42` 仍只投影既有白名單，不把維運診斷欄位送到讀者查詢；原因從原始 daily 事件查，不擴大對外契約。

沒有修改 registration、pending、adoption、completed、鎖、研究原件、封包或任何正式服務。沒有因為每天失敗就自動丟棄／封鎖這筆 pending，因為缺檔與讀取權限可能可恢復；在原件未確認前不能永久跳過它。復原只需退回本票原因碼與契約的程式差異；新增的診斷事件按原帳本規則保留，不能刪改歷史 bytes。

### 實跑收據

- 同一個合成重現檔，修改前 **8 tests：1 pass／7 fail**，失敗斷言是新原因欄位缺失及 optional 欄位未驗證；例外本身仍確實發生。修改後原 8 例全綠，再加原因分類安全測試後 **9 pass／0 fail／0 skip**。這是「失敗被正確記錄」轉綠，沒有把缺檔採用變成成功。
- 指令：`node --test --test-isolation=none --test-reporter=tap lecture/新手投資講座/industry-map/ledger/adoption-retry.test.mjs`。temp root 以 `TEST-SYNTHETIC-jc71-` 命名；測試涵蓋末端祖先缺失、整個 repositoryRoot 缺失、review hash 改變、壞 JSON、缺 input、intent 路徑、跨日相同失敗、不動 pending、未偽造 adoption、舊格式相容及例外內容不外洩。
- 新原因碼正件不依賴 mock；直接呼叫 capture 與 daily。分類安全測試另以合成 Error／GateError 注入敏感 canary，證明只有固定常數輸出，不能拿這一項代替正式資料驗收。
- 既有 daily producer 匯入測試，限定單例 `--test-name-pattern='existing daily producer output'`：1 pass，驗證事件原 bytes 可經 intake；`ledger/filing-carry.test.mjs`：1 pass。完整主機檢查由 Assistant 在同 HEAD 執行，PR CI 另驗，兩者不能由上述單檔測試替代。
- `filingPolicyBindings()` 改前／改後 `implementationSha256` 同為 `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae`；proposal SHA 同為 `bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165`，diff exit 0。`filing-carry-policy.mjs:11–16` 全部綁定檔，以及 `ranking.mjs/recompute.mjs` 均不改。
- 原始輸出留在本任務 `.tmp/jc71-proof/`，不 commit，交付以 Herdr recipe proof 保留。沒有執行 sandbox 全套 npm 測試、preview／live、SSH、外部資料源或憑證讀取。

## 維運下一步（只讀，不把原件交回 AI）

維運在原正式機、使用原排程身分與權限，只查以下欄位與檔案存在／可讀／SHA，不需要輸出研究全文、exception stack 或任何秘密。不要執行 capture、daily、修復、搬移、刪除或改寫 pending 來診斷，因為那些操作會追加事件。

1. 先確認目標 pending 的 bytes 長度仍是 `307825`、SHA 前綴仍是 `e044b42e`；記完整 SHA 到內部收據。檔名應保留 `09bdde42….json`，不能按內容 SHA 改名。若不符，先報來源變動，不繼續假定同一筆。
2. 只讀 `schema`、頂層欄位名稱、`repositoryRoot`、`asOfDate/now/input.evaluationDate/input.runDate`；對 `input.judgmentBytes` 與 `input.rubricBytes` 只算 SHA、驗 JSON 和 bytes/object 相符。預期 judgment SHA 為 `52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c`；不符就不能沿用本票靜態鏈推論。
3. 解析保存的 `repositoryRoot` 的實際目的地，記是否存在、排程帳號是否可 traversable／readable，以及是否指向當時 release。不要自行換成 current；只換路徑不能證明簽核仍相同。
4. **優先查保存 root 下的 `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json`。** 若不存在、其他簽核原件存在，即支持本票首要候選。若存在，預期 SHA 為 `9bd643e023503f021b927fbdde22b43f59ca1c133c34ebb0cb401b8e5a5a2889`。接著對照 `07ae…` 的部署 manifest 是否列入這個路徑；回報 `missing/readable/hash-match` 即可，不交內容。
5. 若末端完整，依上表驗 c／b／a／legacy judgment SHA，再查 c 的 approval、其 supersedes／reviews／proposals／owner-rulings 與 rubric SHA，逐個記 `exists/readable/hash-match`；日期用 pending 原 input 日期判斷。這可以區分 `approval_reference_unavailable`、`approval_reference_hash_mismatch`、`lineage_hash_mismatch`。
6. 只讀 ledgerRoot／排程設定的非秘密路徑，確認 pipeline 與 timer 是否讀同一帳本；列 `.writer` 是否存在和目錄權限／可用空間，不刪 lock。不重跑 writer。查 adoption／intent／completed 對應 key 的存在與原件 SHA，含 flat 與主線 `events/` 的差別，不能拿備份匯出路徑當 runtime 路徑。
7. 原因碼版按另案部署後，在**自然發生**的下一份 daily 原件只讀 `issues` 內這個 outboxKey 的 `reasonCode/exceptionClass`。`ENOENT + Error` 仍要以第 3–5 步定位缺哪個檔，不能只看 code 就定案。若失敗發生在外層 sidecar，本票新增欄位不保證保存在 fallback 日報，需另查 outer failure 收據。

正式缺件、原始 exception、正式根因修復、部署、預測補登與可對答案能力的恢復都尚未證明。若維運確認缺檔，保留原 pending 與原 bundle 收據，交由既有封包／部署權責安排修正；本票不跳過祖先驗證、不補造採用，也不動 JC-60 的綁定檔或啟用政策。
