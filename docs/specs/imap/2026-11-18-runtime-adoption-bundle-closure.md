# 採用祖先與簽核原件的封包修正

已修好實際帳本部署包的缺件收錄，離線採用不再因這批缺檔失敗；正式接收仍待維運補上兩份精確例外。
本人不用動手；由維運另票更新真正的接收 gate、保留既有規則並讀回 SHA，再跟下一個部署包上線。本票不替換 OPS-23 的 22c2821 候選包，也沒有部署。

## 授權、證據與界線

沿用 JC-75 brief 與 JC-71 診斷，依序完成：U1 盤點；U2 導出相依與精確接收例外；U3 只含選檔結果的離線正負驗證；U4 保護檔指紋、commit、獨立 review、交 Assistant 主機檢查及 Herdr ready。只修改 `scripts/imap/` 與本文件；復原為退回這些差異，不改任何歷史原件或帳本事件。

- **OPS-24 terminalExists=false（經 Assistant 轉達）**：11/18 00:44 的正式機唯讀查核，保存的 repositoryRoot 為 `/opt/jcv-imap/releases/07ae0af6…`，manifest 前綴 `d95c8432…`。補充查核指出下表八件缺失；pending 內 judgment／rubric SHA 與本機相符；其餘現存固定參照只證明存在／可讀，正式 `referenceHashesChecked=false`，不能宣稱完整簽核 SHA 已驗。pending 307825 bytes／`e044b42e…` 未變、`.writer` 不存在、三種採用事件皆無。本票未重新連線查核這些現場事實。
- 本機來源起點 `a66400ef13485d18ddfa09e662a63d617abe55b9`。圖索引停在 10/08，相關路徑 freshness 為 not_tracked，故以目前程式與 Git 追查，沒有重建共用索引。共用環境 check 在 sandbox 因唯讀 lock 失敗，沒有宣稱 PASS，也沒有 VM 操作。
- repo 中兩份歷史 template manifest 的 SHA 為 `fe8a2684…`、`051e48ae…`，不是 builder 允許的 `0fb5ca5c…`／`c9aba627…`；本票只使用其路徑清單做選檔比較，沒有繞過正式 template 身分檢查。
- `run-live.mjs:174–181` 的 capture 與 `daily.mjs:102–116` 的 retry 都進 `registration.mjs:14–26`，再走 `checkApproval`。c 的 rubric migration 在 `approval-gate.mjs:75–86` 遞迴檢查 b；b 讀 a 作差異基準，但不遞迴檢查 a 的簽核。`approvalEvidence` 則繼續走 a → legacy judgment → assembled 原件。為支援 a／b／c 的選用及完整掃描，不能只補 c 路徑眼前碰到的第一份缺件。

## 相依與收錄盤點

`I` 表示 `lecture/新手投資講座/industry-map/`。下表的程式讀取位置也以 I 為根；`docs/` 路徑相對 repo。修前欄已對兩個 producer 分別實算：原 v3 builder，以及真正帳本 producer `build-deploy-candidates.py` 的 template／replace／tracked Git 清單。兩者缺的都是這八件；修後欄是新選檔函式實算，不是正式部署收據。

| 原件路徑 | 讀取／參照位置 | 修前進包 | 修後進包 | OPS-24 缺件 |
| --- | --- | --- | --- | --- |
| `docs/specs/imap/reviews/2026-10-09-p2-claude-review.md` | `pipeline/approval-gate.mjs:67–70、83` | 否 | 是 | 是 |
| `docs/specs/imap/reviews/2026-10-09-periodend-claude-review.md` | `pipeline/approval-gate.mjs:67–70、83` | 是 | 是 | — |
| `I/research/approvals/2026-10-09-a-dates-v2.json` | `pipeline/approval-gate.mjs:30–41；ledger/registration.mjs:16–17（全部 JSON 掃描）` | 否 | 是 | 是 |
| `I/research/approvals/2026-10-09-a.json` | `pipeline/approval-gate.mjs:30–41；ledger/registration.mjs:16–17（全部 JSON 掃描）` | 否 | 是 | 是 |
| `I/research/approvals/2026-10-09-b-dates-v2.json` | `pipeline/approval-gate.mjs:30–41；ledger/registration.mjs:16–17（全部 JSON 掃描）` | 是 | 是 | — |
| `I/research/approvals/2026-10-09-b.json` | `pipeline/approval-gate.mjs:30–41；ledger/registration.mjs:16–17（全部 JSON 掃描）` | 是 | 是 | — |
| `I/research/approvals/2026-10-09-c.json` | `pipeline/approval-gate.mjs:30–41；ledger/registration.mjs:16–17（全部 JSON 掃描）` | 是 | 是 | — |
| `I/research/decisions/owner-rulings.jsonl` | `pipeline/approval-gate.mjs:59` | 是 | 是 | — |
| `I/research/judgment/2026-10-08-legacy929.json` | `pipeline/run-live.mjs:154；approval-gate.mjs:72、86；registration.mjs:19–24` | 否 | 是 | 是 |
| `I/research/judgment/2026-10-09-a.json` | `pipeline/run-live.mjs:154；approval-gate.mjs:72、86；registration.mjs:19–24` | 是 | 是 | — |
| `I/research/judgment/2026-10-09-b.json` | `pipeline/run-live.mjs:154；approval-gate.mjs:72、86；registration.mjs:19–24` | 是 | 是 | — |
| `I/research/judgment/2026-10-09-c.json` | `pipeline/run-live.mjs:154；approval-gate.mjs:72、86；registration.mjs:19–24` | 是 | 是 | — |
| `I/research/legacy-929/pipeline/score-rubric.json` | `rubric/2026-09-27-legacy929.json:116–119、2026-10-09-negval.json:137–146（SHA 綁定來源；capture 不直接讀）` | 否 | 是 | 是 |
| `I/research/proposals/2026-10-09-headlines.json` | `pipeline/approval-gate.mjs:100–102` | 否 | 是 | 是 |
| `I/research/proposals/2026-10-09-negval-adopted.json` | `pipeline/approval-gate.mjs:100–102` | 是 | 是 | — |
| `I/research/proposals/2026-10-09-periodend-adopted.json` | `pipeline/approval-gate.mjs:100–102` | 是 | 是 | — |
| `I/research/reviews/2026-10-09-headlines-codex-review.md` | `pipeline/approval-gate.mjs:67–70、83` | 否 | 是 | 是 |
| `I/research/reviews/2026-10-09-rubric-v2-codex-review-r2.md` | `pipeline/approval-gate.mjs:67–70、83` | 是 | 是 | — |
| `I/research/rubric/2026-09-27-legacy929.json` | `pipeline/run-live.mjs:157；approval-gate.mjs:85–86` | 是 | 是 | — |
| `I/research/rubric/2026-10-09-negval.json` | `pipeline/run-live.mjs:157；approval-gate.mjs:85–86` | 是 | 是 | — |
| `I/test/fixtures/legacy-929-assembled-input.json` | `ledger/registration.mjs:20–24；judgment/2026-10-08-legacy929.json:5–8` | 否 | 是 | 是 |

除了上列二十一份資料原件，離線實跑還讀取以下 repo 檔案，v3 案例由 template 繼承 ledger，實際帳本 producer 則由既有 ledger 掃描收錄，schema 由既有掃描帶入；修前／修後均在集合內，並非本票新增：

| 路徑（相對 I） | 讀取位置 | 修前／修後 |
| --- | --- | --- |
| `ledger/config.json` | `ledger/rules.mjs:15` 的 defaultConfig | v3：template；帳本：既有 ledger 掃描 |
| `ledger/measurement-approval.json` | `ledger/rules.mjs:16` | v3：template；帳本：既有 ledger 掃描 |
| `ledger/ranking.mjs`、`ledger/recompute.mjs` | `ledger/rules.mjs:10` 的 implementationBytes | v3：template；帳本：既有 ledger 掃描 |
| `ledger/recompute-2027.mjs` | `ledger/rules.mjs:13` | v3：template；帳本：既有 ledger 掃描 |
| `schema/approval-v1.schema.json`、`schema/proposal-v1.schema.json` | `lib/snapshot-validation.mjs:15` | 掃描／掃描 |
| `schema/judgment-v2.schema.json`、`schema/rubric-v1.schema.json`、`schema/rubric-v2.schema.json`、`schema/rubric-2027-q1.schema.json` | `lib/judgment-validation.mjs:7–11` | 掃描／掃描 |
| `schema/packet-v1.schema.json` | `lib/packet-validation.mjs:18` | 掃描／掃描 |

Node 模組由選檔目錄本身載入；npm 依賴亦放在同一集合，沒有以 checkout 的 import 補上缺件。完整實際讀取清單留在 proof 的 `adoption-proof.json`；這是 fs API 讀取追蹤，不把它冒充 Node loader 的完整系統呼叫追蹤。

## 修法

`release_bundle_dependencies.py::adoption_dependencies` 由 adopted approval 的 bundle SHA 找出可選 judgment，目前為 a／b／c；保留 approvals 目錄全部 JSON，因為 gate 會掃描每份。對 JSON 裡所有 `path + sha256` 參照遞迴讀取與驗 SHA，因此涵蓋 basedOn、supersedes、reviews、proposals、rubric basedOn／derivedFrom；judgment 的 rubricVersion 另載對應 rubric，owner-rulings 亦納入。這是保守相依集合：被 supersede 的 approval 與 rubric 的 SHA 綁定來源一併保留，不只留最後有效簽核。純歷史註記 `turnDefinitionSource` 帶 `#L105`、沒有 SHA，不當成 runtime 原件，不擴收 archive。

前版只修 v3 builder，沒有接到真正帳本 producer，這是 R1 blocker；本輪已接受並修正。`build-deploy-candidates.py::main` 現在實際呼叫 `ledger_files`，由 `source_paths` 把舊有選檔聯集 `adoption_dependencies_from_source(tracked, read_blob)`。相依與原件 bytes 均來自 `--source-commit` 的 Git blobs，不從未提交的 checkout 偷補。v3 builder 與它共用相同的導出程式。

`verify-offline-candidates.py::main` 亦實際呼叫 `verify_adoption_references`：從同一 `--source-commit` 的 Git blobs 導出全部二十一份相依，逐件斷言 mainline payload 存在且 SHA 相同，不能只靠 manifest 自己列的 hash。取 tracked 清單使用 `git ls-tree -r -z --name-only`，避免 Git 替中文路徑加引號而漏讀。新增 verifier 正件，以及每份相依分別刪除／改 bytes 的四十二個負件，全部按預期拒絕。

原版帳本選檔與抽取後 helper 的 AST 比較相同；在沒有補 ledger/test 的合成 base 上，replace 由 140 增至 148，只新增八件、移除零件，其餘 payload bytes 完全相同。v3 的兩份歷史 manifest 比較仍保留為另一條 producer 的證據（115 → 123）；不能以 v3 綠燈冒充帳本 producer 已驗。實際總檔案數還含繼承 npm 與 metadata，不能把 replace 數當正式 bundle 檔數。

`imap-admin::RUNTIME_ANCESTORS` 只列以下原本 scope 會拒收的兩件，沒有放寬目錄：

- `I/test/fixtures/legacy-929-assembled-input.json` → `9bd643e023503f021b927fbdde22b43f59ca1c133c34ebb0cb401b8e5a5a2889`
- `I/research/legacy-929/pipeline/score-rubric.json` → `66270785f1fb3064ab04a571e1e33461545995dc28875126d13039cb6803efef`

P4 repo 副本的 receive 在 tar 解開前核對常數 SHA，verify_manifest 再核對一次；即使攻擊件把 manifest 也改成自己的 SHA，仍拒收。sync-judgment 的 scope 沿舊規則。`verify-v3-release-bundle.py` 直接使用載入 imap-admin 後的同一份常數，既有 test／archive／私人檔拒絕規則保留，另與候選 checkout 比對 selector 與每份相依 SHA，確認完整集合均在 manifest；移除 a 的兩份 approval 也會拒收。

## 本輪離線驗證

`python3 -B scripts/imap/test-release-bundle-dependencies.py -v`：R1 完整修正後 10 tests 通過。測試沒有 accepted 原 tar，故在選檔邏輯層驗證，沒有繞過原 tar／C09／old-ledger 的固定 SHA 檢查，也沒有重打正式候選。真正帳本 producer 的新增測試使用明標 TEST/SYNTHETIC 的 base：歷史 manifest 可取得成員與本 worktree Ajv 依賴，**不額外補 ledger/test 檔案**；ledger runtime 必須由帳本 builder 自身收錄。`ledger_files` 正是 main 用來產生 payload 的函式，測試將其每份 bytes 放進 temp root，斷言檔案集合恰等於 payload、實際讀取集合包含於其中。原 v3 測試的繼承 ledger template 另行保留，不能代替這個新案例。

- 新舊集合只差上述八件；真正帳本 producer 的合成集合共 691 件（原 v3 合成集合為 685 件）。選檔結果逐件複製進 OS temp root，斷言目錄檔案恰等於集合，沒有額外從 checkout 補資料。
- 修前 c 的 checkApproval PASS，但 approvalEvidence 與 capture retry 因缺 legacy judgment 出現 ENOENT；adoption／intent／completed 皆為零。補齊八件後 a／b／c 的 checkApproval、approvalEvidence 與 capture retry 全通過，各寫一份 adoption／completed，沒有補造 intent，資格仍 unknown。重試兩次不重複採用。另從完整目錄只移除末端 assembled，重現原始 terminal ENOENT。
- 從 staged runtime 實際追蹤到 119 個 fs API 讀取路徑，全部在選檔集合；其中 32 個為非 npm 路徑。legacy score-rubric 為 SHA 綁定來源保留，capture 不直接讀它。
- 八件正確 bytes 逐件通過 P4 repo 副本的 receive／verify_manifest（不是正式 gate 收據）；兩份例外原件 SHA 錯誤、相鄰 test、改名 test／legacy 路徑及 archive 路徑均拒收。verifier CLI 對相鄰 test 檔真實回報 `ValueError: scope`，未寫 PASS 收據。
- `python3 -B scripts/imap/test-deploy-scope.py` 通過；其 timeout 子測試沿原腳本使用替代 runuser，不宣稱 native UID 隔離。
- `node --test --test-isolation=none lecture/新手投資講座/industry-map/ledger/adoption-retry.test.mjs`：9 pass／0 fail／0 skip。
- 從 baseline Git bytes 重算的 filingPolicyBindings implementationSha256 與目前函式輸出，均為 `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae`；proposal SHA 仍 `bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165`。所有 industry-map 檔案未改，所以 codeClosure 與 U0 fixture 不需同步。

## 舊 pending 的條件式自然恢復

已唯讀核對 OPS-24 最終文件（jcv-ops `d171425`，由 Assistant 指定）及其 `imap-ledger/ops24-references.json.in`。八個缺件的完整路徑與本機 SHA 逐件符合該固定參照；正式缺件沒有可計算 SHA，不把它說成 SHA 不符。核對收據 `ops24-eight-verified.json` 含診斷文件本身的 SHA。沒有 commit 或修改對方文件，也沒有讀正式 pending 原文。

`run-live.mjs:181` 的 outboxKey 是 `sha256(judgmentBytes + canonicalJson(approval))`，不含 repositoryRoot、發布日期或 now。因此新 release 用相同 c judgment 與同一份 approval，原 `09bdde42227931eefdc706311d49099fe1333ee94fc003c22ed58229c1b2ab76` 不變。單獨部署新包不會修好舊 root；要等新 release 的自然流程通過原有簽核及 capture。

新增合成測試使用兩份只含實際帳本 producer 選檔結果的 old／new release，以及同一份 runtime／ledger：舊 pending 保留 11/17 的 input 日期、時間與缺八件的 old repositoryRoot；新 capture 使用 11/18 的 input 日期與 new repositoryRoot，沒有改寫 pending。

1. 先跑 daily，確認舊 pending 的 retry 為 ENOENT、尚無 adoption。
2. 以正式 producer 同形狀呼叫 `captureAdoption`（retry 預設 false），新 root 檢查通過，寫入一份 intent／adoption／completed。completed 的 outboxKey 完全等於上述 key。
3. 再跑兩天 daily，`daily.mjs:100、111` 的 completed 集合使它不再進舊 pending 的 capture。追蹤新 capture 與這兩次 daily，舊 root 的 readFile／readdir 次數為零；adoption／completed 各仍只有一份。
4. pending bytes 及保存的 old repositoryRoot 逐字未變，舊 root 的末端檔仍不存在。原資格保留 `aEligibilityUnknown=true`，不是回填 11/17 的預測或補成 A 有效樣本；採用時間是新發布時刻。

這條路徑的前提是：同一 judgment bytes／canonical approval、仍在原簽核可用日期、新 root 完整且 capture 成功，以及新舊流程使用同一持續帳本／runtime。OPS-24 對正式 `sameLedger=true` 是現場收據；本機不代替上線後自然發布驗收。若 selector／approval 改變、有效期間已過、帳本不同或 capture 仍失敗，不能推定舊 pending 自然完成，交維運／本人裁示，不改 root、不刪改 pending、不放寬 gate。

## R1：真正接收 gate 與維運待辦

R1 reviewer 另引用正式 helper 的歷史 SHA 前綴 `0e6de078…`／Git `21e3411`，不同於 P4 repo base 的 `d27876fc…`；這是 reviewer 提供的原件證據，本票未重新讀正式機，不能將 repo 副本當作同一份工具。

本輪唯讀追到 OPS-23 已審來源 `jcv-ops 6084033c3135606673ba5c159e2ce04fed28339c`（從其 task-23-jc-62 worktree 讀取，兩份控制來源 bytes 與該 Git commit 相同）：

1. `imap-carry/outer-operate.py:81–97` 把 common／baseline／package／control 組成 native controller，stage 才傳候選 tar。
2. `imap-carry/control.py:225–254` 解 tar 並求 `desired`。`desired` 在 `:188–198` 讀保存的 `/opt/jcv-imap/bin/imap-admin` bytes，只在 `bundle_path` 插入既有 carry 三個精確路徑；不是從 P4 repo 安裝最新副本。
3. `control.py:250–254` 執行這份 patched helper 的 `bundle_path`／`verify_manifest`；`:260–262` 才安裝產生的控制 bytes。因此這條帳本 stage 路徑不走 P4 `verify-v3-release-bundle.py`，也不走 P4 `imap-deploy-gate` 的 receive。
4. 歷史 OPS-11 的 `imap-ledger/stage-program.py:356–390` 同樣保留當時 native helper、只補精確 ledger paths 再 import verify_manifest。P4 `scripts/imap/imap-deploy-gate:5–21` 是另一條 forced-SSH command parser，呼叫 native admin；它本身沒有 payload 路徑／SHA allowlist，這次不改它。

**維運待辦，P4 未修改 jcv-ops 或正式機：**下一張維運票須在真正 helper 與產生／保全它的 controller 增加以下兩個精確例外，既有 ledger、carry、私人檔、test、archive 及其他 scope 規則照舊。只加路徑而不驗固定 SHA 不算完成：

| 完整 repo 路徑 | 固定 SHA256 | 要修改的規則位置 |
| --- | --- | --- |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json` | `9bd643e023503f021b927fbdde22b43f59ca1c133c34ebb0cb401b8e5a5a2889` | jcv-ops `imap-carry/control.py:188–198` 的 helper 產生邏輯；`:253–254` 會驗實際 gate。P4 對應參考為 `scripts/imap/imap-admin:9–12、109–110、134–136、147–154`。 |
| `lecture/新手投資講座/industry-map/research/legacy-929/pipeline/score-rubric.json` | `66270785f1fb3064ab04a571e1e33461545995dc28875126d13039cb6803efef` | 同上；六件其他 research／review 原件已在原 scope，無須加目錄例外。 |

維運不可把 P4 `imap-admin` 整份覆蓋 native helper，因為正式版本還帶有既有 ledger／carry 精確路徑與控制保全。應在已核 SHA 的實際 helper 上加上述 path→SHA 常數，讓 `bundle_path` 只放行兩個名字，讓實際 stage 呼叫的 `verify_manifest` 獨立驗常數 SHA；若同 helper 仍供 forced-SSH `receive` 使用，也在解開前核同一 SHA。其他相鄰 test、改名路徑與常數路徑錯 bytes 均須拒收。P4 的對應實作／負件只供參考，不是 native 放行證據。

下一張維運票須把 controller／helper／rollback 保全及新包 tar／manifest／檔數／delta 的核准身份一起綁定，完成正負件、安裝及 native SHA 讀回。本票不更新或削弱既有控制 pins，不重打 OPS-23 的 22c2821／51b3d69e 候選，不執行任何正式操作。未重新讀正式 helper 的 line number／SHA，不用 repo 行號冒充現場讀回。靜態來源追蹤與確切待辦保存在 proof `r1-actual-gate-trace.json`。

## R1：Python 3.10 相容性

R1 major 已接受：`hashlib.file_digest` 是 Python 3.11 才有，前版不能在 3.10 的正式 helper 使用。本輪 `imap-admin::stream_digest`（`:31–34`）每次讀 65536 bytes，累加 `hashlib.sha256().update`，receive 改呼叫它；不變更常數 pin 或失敗規則。

本機為 Python 3.12.3，未安裝 Python 3.10。新增案例以 `ast.parse(..., feature_version=(3, 10))` 檢查所有本票 Python 檔語法，並在 `file_digest` 不可用的情境實跑兩份原件的 receive，以及跨多個 chunk 的 SHA 比對，全過。這是 3.10 語法與 API 缺失回歸證據，不宣稱原生 3.10 已跑。可在有 Python 3.10 的開發／CI 環境執行：`python3.10 -B scripts/imap/test-release-bundle-dependencies.py ReleaseDependencies.test_python310_gate_without_file_digest`；不在正式機執行整套測試或安裝依賴。

## 尚未證明與後續

- 主機 `npm test`、`npm run check:frozen`、`npm run test:imap` 留給 Assistant 在 commit HEAD 代跑；sandbox 未執行全套。
- 最終 HEAD 獨立 review、PR CI 與 Herdr merge-after-checks 是外層門，見 proof 最新收據，不能由本機單檔通過代替。
- 尚未以原始 pinned tar 跑完整候選 build／tar gate。正式 root-owned admin 與維運 controller 的精確例外仍為下節的維運待辦；本 repo 綠燈不表示它們已更新或能接收新包。
- 正式舊 pending 保存的是舊 repositoryRoot；單獨重試它仍會缺檔。下列合成測試只證明後續新發布可在相同 key／持續帳本條件下完成，尚未證明正式自然發布已發生或預測能對答案。
- 沒有 SSH、測試／正式機連線、preview／live、外部資料源或憑證存取，沒有改真帳本、研究原件、JC-60 綁定檔或工作流程。
