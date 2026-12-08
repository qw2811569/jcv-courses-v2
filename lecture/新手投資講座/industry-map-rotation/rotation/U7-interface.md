# U7 合成帳本介面

輪替帳本已有獨立的合成資料入口；現有發布與舊帳本不接線。
本人不用動手；真採用仍等 R1／R9 的確定內容簽核與 OPS-11 adapter 等價確認。

## 呼叫與隔離

- `runRotationLedger({ policy, purpose: 'synthetic-test', publicationRoot, admissionRequest, now, config, asOfDate })` 在登錄當日消費 U5 的已生效 `current`。先重開整條發布鏈，再用原始 `admissionRequest` 重建 U4／U5，不能只交 selection 或 caller-made snapshot。
- `policy: null`／未提供時直接回 `{ status: 'disabled', events: 0 }`，不讀其他參數、不寫檔。存在但無效的政策拒收；正式政策及 runtime purpose 仍關閉。合成 pending policy 只沿 U4／U5 的 TEST authority 驗證路徑。
- 只有完整、全 active、無 carry、無 pin-invalid 的同日提交可收。新事件寫在 U5 標記的暫存根下 `rotation-ledger/`；舊函式只收到其 `legacy/` 子目錄，裡面只有原白名單事件。新契約 `rotation-snapshot/v1`、`rotation-link/v1` 另存，舊 reader 不會看到。
- 輪替關聯包含 policy／pool／selection／adoption／commit 與 prediction hash，並另列 pin、automatic、owner-override。關聯不能改 prediction v1 的 subject、window、rule 或 source。多個分組只是描述，不能相加當獨立樣本。

## 原股與窗口

沿用未修改的 `registerDiagnostics()`、`reconcilePrediction()` 和 `rankingAccuracy()`。A 是否登錄仍由原量測契約控制；U4 的合成委任不替代正式逐股收件批准。基準為登錄後次交易日，到期為其後二十交易日，不回填。原 code 不必仍是代表股；用保留的全市場原始行情重建舊 market v1，再按原市場與原窗口核對。

U1 原件先經 U4 重開驗證，帳本以只查記憶體表的 `fetchImpl` 重播舊 market 純計算路徑，沒有對外 transport。U1 最小公司表若沒有產業欄，對應的非量測 metadata 留空字串；不參與 A/F/G。舊行情檢查包含單日漲跌限制，仍照原規則拒收，沒有為合成件放寬。

F/G 的同方向同股身分不符仍是 `identity_change`，截止前 pending，截止後 undetermined；A 缺原股／市場改變不拿新股替代。新登錄及首次收件限台北當日；跨午夜可用 `asOfDate` 指定要結清的舊日期，預設為 admissionRequest 的日期。這條路只重開帳本已收件的快照、關聯與 raw hash，不登錄新股、不新增快照或採用；較新的 full／partial current 也不會取代指定日期的資料。沒有指定日期的快照時仍按原缺件規則 pending／undetermined。這裡沒有排程；U8／R9 尚須接日常呼叫、失敗收據與正式遷移。拒收的 partial／carry 整份不提供新觀察。

## 匯出、收件與讀回

- `exportLedger({ ledgerRoot, batchDir, date })` 產生 `imap.rotation-ledger-export/v1`；`batchDir` 沿 JC-63 命名 `batch-YYYYMMDDTHHMMSS+0800-xxxxxxxx`。新來源清單會查兩次，同 hash 的平面／events 路徑合併一次，異 bytes 拒收。
- 新 CLI `scripts/imap/rotation-ledger-export-intake.mjs --inbox <batch> --dest <隔離收件根>` 分派新版。舊 `imap.ledger-export/v1` 仍交原 JC-63 `intakeBatch()`，用 `--legacy-dest` 指定舊批次的隔離目的地。兩種契約不共用事件根。
- 新批次裡的 `legacy/` 子集仍交原 JC-63 `validateBatch()` 核對。所有新關聯及快照也經新版白名單、hash、原件與關聯檢查。收件保存逐檔清單，重跑不重複。
- 新 CLI `scripts/imap/rotation-ledger-export-readback.mjs --commit <完整 SHA> --dest <收件根> --output <根外收據>` 從私有 GitHub 的 `docs/data/imap-rotation-prediction-ledger` 下載指定 commit，檢查 Git blob SHA、完整清單與每檔 SHA256。`--contract legacy` 改交原 JC-63 reader。
- 合成測試注入假的 GitHub API，收據固定 `transport: mock-github-api`、`backupSuccessful: false`。這只證明下載驗證分支及逐檔一致，不能當真 GitHub 備份完成。
- `projectRotationLedger()` 只輸出私有 TEST 投影，逐欄挑選關聯及舊安全投影，並保留原 common-window 去重；不輸出原文、raw、完整研究或內部路徑。投影失敗整份關閉。

## 驗證與回退

單檔：`node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/rotation-ledger.test.mjs`。該檔包含 U0 full／early／有效 carry／STOP bytes 與原 A/F/G 指紋等價組。全套主機檢查及 CI 交外層 Assistant。

準備期回退是移除這些未接線元件，不改原發布、舊 prediction 或量測規則。不共享舊 writer 根；需要共享時另走 R9 的混版拒收與備份遷移。
