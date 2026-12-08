已找到 1 組已核准的真 full F 完整輸入（歷史快照，只供 diagnostic）；G 完整輸入 0 組，原 repo 5 組仍只能 diagnostic，合計 6 組，今日 F／G 正式核對仍各 0 組。
本人目前不用補資料；原件仍由 P4 保管，這組真實 F 輸入可交 RS-24 內部核對，不以 JC-44 原生結果作為輸入交接前提。

# RS-24 F／G 輸入盤點收據

截點：2026-11-14；P4 保管，僅限內部核對，不放進平台投影。
來源 HEAD：`352d9db556f7687b9c7f2de0a06bc431b985f7aa`。JSON 同名檔提供逐組用途、缺件、批准鏈及所有引用的 SHA-256。

## 範圍與方法

- 原五組盤點此 HEAD 已提交的 research、archive/legacy-929、test/fixtures、pipeline，均比對 HEAD bytes 並實跑 `sha256sum`；追加 C6 經同票明確授權唯讀 runtime，另外記錄實際絕對路徑與雜湊。
- 六組是檔案組，不是獨立預測數；C1／C3／C4／C6 有祖先或快照關係。未重跑市場／模型，不讀憑證、`.env` 或任何檔名含 env/token/secret/credential 的檔案，不打外部資料源。
- 上述根目錄共 1593 個 tracked 路徑；未找到 `calculations/`、`runs/`、`releases/` 或現行 `assembled.json` 的已提交快照。另有四個歷史 `inputs.json` 路徑，均是 r94 operating bridge，列入 C2；不能因檔名相同就當 full inputs。這是限定範圍盤點，不代表其他 runtime 位置沒有快照。
- 其餘 archive 原始內容不逐檔研究；圖表／封包／import-plan fixture 不提供 F／G 原始觀測，未計入五組。

## 判定

F 要核准 judgment＋rubric、同日 market.close（含 PB peer）及 frozen assembled 精確欄位。G 要必要來源 validUntil、evaluationDate、filings.periodEnd 與 assembled.expiry 配對。歷史輸入只做診斷；F／G 本身也是計算一致性，不是 forecast。

| 組別 | 身分 | 可做 F | 可做 G | 用途 |
| --- | --- | --- | --- | --- |
| C1 已採用 judgment c 與 a／b／legacy 祖先鏈 | judgment-only | 否 | 否 | 只能 diagnostic |
| C2 legacy-929 估值模型與舊市場獨立重算收據 | 歷史 archive | 否 | 否 | 只能 diagnostic |
| C3 9/18 observer 評分 fixture | fixture | 否 | 否 | 只能 diagnostic |
| C4 10/08 cached-scoring fixture | fixture | 否 | 否 | 只能 diagnostic |
| C5 估值算式正負件 oracle fixture | fixture | 否 | 否 | 只能 diagnostic |
| C6 開發機已保管真 full | full（舊 schema、歷史） | 完整真實輸入已齊 | 只核父層，來源有效期缺 | 歷史 diagnostic；非今日 full／forecast |

### C1 已採用 judgment c 與 a／b／legacy 祖先鏈

可唯讀核對已採用欄位、祖先／批准引用 hash 與 validUntil；完整 F／G 結果未證。

身分：judgment-only；unknown; 無完整 snapshot 身分證據。producer commit／run 未能證實的部分為 `unknown`；JSON 的 `lastChangeCommit` 只證明檔案保管，不當 producer。

| 路徑 | SHA-256 |
| --- | --- |
| `lecture/新手投資講座/industry-map/research/judgment/2026-10-08-legacy929.json` | `cb23f63d7f9c7417bb9ef426a7da4238d21e52891408cea0297a919d6319603c` |
| `lecture/新手投資講座/industry-map/research/judgment/2026-10-09-a.json` | `9d627e527a60d6d48f5852c60f9a319773d7b93a26ba38689c7b7c66969cf6bc` |
| `lecture/新手投資講座/industry-map/research/judgment/2026-10-09-b.json` | `149df2172374c78361d32e574218a2eb4851a3d5a8e9dbd2c930c2d72bfe36c7` |
| `lecture/新手投資講座/industry-map/research/judgment/2026-10-09-c.json` | `52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c` |
| `lecture/新手投資講座/industry-map/research/rubric/2026-09-27-legacy929.json` | `00a522e7c6a0027e2346e49ee4153b605114b3056354d9066d8ff75b90314ad5` |
| `lecture/新手投資講座/industry-map/research/rubric/2026-10-09-negval.json` | `a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633` |
| `lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl` | `78ac13e0a1a18ca0b9c3106745252b36f605a69c31f99858a4ae098a40901314` |

缺件：

- 最新 c 缺配對 full inputs.json／assembled.json；祖先 b 的已保管真 full 見 C6，不補猜成 c 的輸出。
- F 缺同日 market.close（含 PB peer）與 frozen 精確分數、thresholds、rankingSensitivity。
- G 缺相同 evaluationDate／filings.periodEnd 與 assembled.expiry 對應；舊 fixture 不可補成今日資料。
- legacy929 祖先沒有自己的 imap.approval/v1；a／b 的 mechanical-migration review 不等於補發 legacy 批准。
- P4 原生帳本結果尚未取得；它不是本次 RS-24 真實輸入交接的必要條件。

批准鏈：legacy929 → a → b → c；a／b 採用 `-dates-v2`，原 approval 被 supersedes，不能重算一次採用。a／b 的 `IMAP-R006` 與 c 的 `IMAP-R011` 均有 current／原話旗標／來源定位；收據不抄原話。c 的核准範圍是 rubricVersion，不能當全包新研究批准。

本次逐一核對 judgment 的 basedOn、approval.bundleSha256／rubricSha256、reviews／proposals／supersedes 引用 bytes 的 SHA；全部吻合。只驗引用與 metadata，未執行 approval gate、未重作簽核。JSON `approvalChain` 保留精確定位和雜湊。

c 的 `validUntil` 值域為 2026-11-14, 2026-12-31，EPS `periodEnd` 為 2026-06-30；這些欄位存在不代表已有相同 evaluationDate 的 G 結果。

### C2 legacy-929 估值模型與舊市場獨立重算收據

可追舊估值來源；既有收據驗舊市場公式，不能證明四份估值模型、現行門檻或 G 已通過。

身分：歷史 archive；非今日 full／preview。producer commit／run 未能證實的部分為 `unknown`；JSON 的 `lastChangeCommit` 只證明檔案保管，不當 producer。

| 路徑 | SHA-256 |
| --- | --- |
| `lecture/新手投資講座/industry-map/archive/legacy-929/asic-valuation-inputs.json` | `4d8a95e70eadc1b0a155f4fb2f3955b918cbfd2cc6e2bef49f6db13080254d0f` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/cooling-ccl-valuation-inputs.json` | `ec6f2fe535c464f33d29bdaa7882d3bede4ee3a1dd9edd26133b7f52bb7d1944` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/independent-challenger-inputs.json` | `8995b2210eb85eff650befcd2ac3d1ed07ac1acba4d6421e34a9bc88d4fa722c` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/new-sector-inputs.json` | `fc20e32a80e41da0f28ca357225d85ebad4c6c2e1464c246963dbad402f32641` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/independent-formula-receipt.json` | `b9e61494d863146e9d4bbd23c6efb4656406cac330c17c4ccceddb0ee722f6d7` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/pipeline/verify-market.py` | `fe63fefbaba040227e79597c2f4482506fc91efa3257de50696aefbaeda04c99` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/pipeline/build-market.py` | `600491628cb14725baa101ffaaae8caea4e53b147eb66d846dd48d1cbd88ffc3` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/derived/manifest.json` | `420c963c32bbc47c88d6f18ea71e0841a9ae2badac33d6a7db93e55d00750131` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r94-operating-inputs/3491/inputs.json` | `2ca6382bee3fea1fc0c6376ce61b000d72aea28b35d801515c4d14e302c4c6bd` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r94-operating-inputs/8046/inputs.json` | `ba056d658099bff8f0ec1be0e62867c1c46a54e5df767ee4a7cad83972c6d7f0` |
| `lecture/新手投資講座/industry-map/research/legacy-929/q4-selection-20260917/proof-extension/r94-operating-inputs/3491/inputs.json` | `2ca6382bee3fea1fc0c6376ce61b000d72aea28b35d801515c4d14e302c4c6bd` |
| `lecture/新手投資講座/industry-map/research/legacy-929/q4-selection-20260917/proof-extension/r94-operating-inputs/8046/inputs.json` | `ba056d658099bff8f0ec1be0e62867c1c46a54e5df767ee4a7cad83972c6d7f0` |
| `lecture/新手投資講座/industry-map/research/legacy-929/q4-selection-20260917/proof-extension/r94-operating-inputs/coverage-approval.json` | `5f4e13a4e366662dfc54d8385278582666abe72a3587976f61a7a26c394d4182` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/q4-selection-20260917/proof-extension/r94-operating-inputs/coverage-approval.json` | `5f4e13a4e366662dfc54d8385278582666abe72a3587976f61a7a26c394d4182` |

缺件：

- 歷史資料，不是今日 full 或 forecast。
- 四份估值模型不在該 formula receipt 的 source_hashes，不能宣稱已由它重算。
- 缺現行 F／G 的批准 judgment＋rubric、同日完整 inputs／assembled、來源有效期及 evaluationDate／filings 對應。
- r94 inputs.json 是歷史營運橋，不是 calculations/<releaseId>/inputs.json；coverage approval 只准歷史比較，不准改分數或 future EPS。

既有收據記錄 `status=PASS`、`scope=full-formula-recomputation`、checks=144122、failure_count=0、`economic_assumptions_verified=false`。本次沒有重跑那 144122 項公式，只重驗它的 144 個 source_hashes 與 verifier_sha256，全部吻合。

它以 Decimal 獨立重算舊 market 報酬、相對基準、財務衍生欄位、分組統計與研究佇列，沒有核對現行 IMAP 的 fairValue／thresholds／rankingSensitivity／expiry。四份估值模型不在該收據 source_hashes 內，不能宣稱這四模型已受該收據驗證。

### C3 9/18 observer 評分 fixture

只能比較舊評分 fixture；檔名 assembled-input 與現行 imap.assembled/v1 格式不同。

身分：fixture；非 full／preview；內嵌 APPROVED_FOR_OBSERVER 不是現行批准。producer commit／run 未能證實的部分為 `unknown`；JSON 的 `lastChangeCommit` 只證明檔案保管，不當 producer。

| 路徑 | SHA-256 |
| --- | --- |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json` | `9bd643e023503f021b927fbdde22b43f59ca1c133c34ebb0cb401b8e5a5a2889` |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-prices-0918.json` | `3e1d0fded8cdbe6fb9d8e9ffcecdf6f0a4eccf7c2202f25ab4046c79736013a8` |
| `lecture/新手投資講座/industry-map/test/fixtures/legacy-929-scored.json` | `00cfa22dc45c79ab78ee35184408ceceeb3057660cc20fa101e782efe98ec9a6` |
| `lecture/新手投資講座/industry-map/archive/legacy-929/pipeline/score-rubric.json` | `66270785f1fb3064ab04a571e1e33461545995dc28875126d13039cb6803efef` |

缺件：

- 缺真 full market／filings／evaluationDate 與發布 receipt。
- 缺現行核准 judgment＋rubric 與 assembled.expiry／精確門檻整套對應。

### C4 10/08 cached-scoring fixture

market.close、filings.periodEnd 可供離線診斷；不能與 C1 拼成真實 full 收據。

身分：fixture；無 scope／full 發布證據。producer commit／run 未能證實的部分為 `unknown`；JSON 的 `lastChangeCommit` 只證明檔案保管，不當 producer。

| 路徑 | SHA-256 |
| --- | --- |
| `lecture/新手投資講座/industry-map/test/fixtures/rubric-v2-20261008.json` | `fc48ae88928020b4e1dbb75ab3fc8037f1a3127496486f3d32a4356c41e25865` |

缺件：

- 缺被 sourceInputsSha256 指向的原始 inputs 路徑與 producer run。
- market 沒有 imap.market/v1 完整封套、原始來源 hash、全市場 windows／benchmarks 契約。
- date／market.tradeDate 為 2026-10-08，filings.observedOn 為 2026-10-09；無同日完整 assembled 對應。

`schema=imap.cached-scoring-input/v1`；date／market.tradeDate=2026-10-08，filings.observedOn=2026-10-09，20 筆 filings.periodEnd=2026-06-30。缺 evaluationDate／assembled／完整 market 封套。`sourceInputsSha256=2bafb5bce8c83707489058577078c8b9adb80e600c0930025c46f4bcc7f09473` 的原始 inputs 路徑與 run 不明。

### C5 估值算式正負件 oracle fixture

可診斷估值公式與邊界分級；不能算真實研究輸入或 G 觀測。

身分：fixture；synthetic test cases；非 full／preview。producer commit／run 未能證實的部分為 `unknown`；JSON 的 `lastChangeCommit` 只證明檔案保管，不當 producer。

| 路徑 | SHA-256 |
| --- | --- |
| `lecture/新手投資講座/industry-map/test/fixtures/valuation-cases.json` | `1f7158e926bb623f118796de601069db71b6f39b9b9cadc3cd545ceaa2576d01` |
| `lecture/新手投資講座/industry-map/test/fixtures/valuation-cases-v2.json` | `41c9991018a6dcd226b3ac608549ce3186af4ce944646238b7315703b50d6b45` |
| `lecture/新手投資講座/industry-map/test/oracle/valuation_oracle.py` | `b0d32bd8089653130b7d849ce85643979ddfc7c4798397086bb2b94c47efc053` |

缺件：

- 缺真實 judgment／approval、完整行情／季報快照及 assembled 對應。
- 不能以合成正負件通過宣稱真 F／G 驗收。

## 開發機 runtime 已保管

C6 已找到最小一組可交接的真 full F 完整輸入，releaseId=`20261008-0000-989c3048`；查到即停。原件留在 P4，不複製進 repo。此處的「可做 F」指真實完整輸入已齊，不代表本票已獨立重算通過；因為是歷史資料，核對用途仍只能 diagnostic，今日正式 F／G 各 0 組。

### 精確定位與實算 SHA-256

| 角色／路徑 | SHA-256 |
| --- | --- |
| producer run receipt：`/home/chenkuichen/.local/share/jcv-imap/runs/latest.json` | `f333bad91e16e6bfff34fefbe0bb0b0a78e179ae03b8558bbba7ade3708e17a6` |
| inputs：`/home/chenkuichen/.local/share/jcv-imap/calculations/20261008-0000-989c3048/inputs.json` | `2bafb5bce8c83707489058577078c8b9adb80e600c0930025c46f4bcc7f09473` |
| assembled：`/home/chenkuichen/.local/share/jcv-imap/calculations/20261008-0000-989c3048/assembled.json` | `989c3048ef8d4d49a44d09a6a71e1d49925d34cd3d1be140e9481154bb43b61d` |
| manifest：`/home/chenkuichen/.local/share/jcv-imap/manifests/20261008-0000-989c3048.json` | `9c0b7a0f793d0356abaf1b6a06d9c2675f1f81449e2df85b3a5f8f8899e0f17a` |
| approved judgment：`/home/chenkuichen/.local/share/shepherdr/worktrees/jcv-courses/task-46-rs-24/lecture/新手投資講座/industry-map/research/judgment/2026-10-09-b.json` | `149df2172374c78361d32e574218a2eb4851a3d5a8e9dbd2c930c2d72bfe36c7` |
| approved rubric：`/home/chenkuichen/.local/share/shepherdr/worktrees/jcv-courses/task-46-rs-24/lecture/新手投資講座/industry-map/research/rubric/2026-09-27-legacy929.json` | `00a522e7c6a0027e2346e49ee4153b605114b3056354d9066d8ff75b90314ad5` |
| published release：`/home/chenkuichen/.local/share/jcv-imap/site/releases/20261008-0000-989c3048/release.json` | `4813fae3998b514d37e135625db42eac4281c9fc1675027fb6bae2cdc47bea8a` |

### full 身分、producer 與批准鏈

- producer run receipt：上表 `runs/latest.json`，`status=LOCAL_PUBLISHED`、`cacheComplete=true`，releaseId 與 manifest／inputs／已發布 release 相同。這是可變 latest 的本次實算指紋，檢查前後 hash 相同；交接時須再驗，漂移即拒用。
- 舊版本沒有 `scope` 欄位。manifest 的 producer codeClosure 綁定 `publish.mjs`、`run-live.mjs`、`assemble.mjs`；三個檔案 bytes 都在相容 commit `bcdb3def9a4a61c0dbdbff5602c2cd476042d918` 吻合，這不是斷言整次 run 的 HEAD。真正 producer commit 仍 `unknown`，但 producer run receipt 已定位。
- 同 hash 的 producer 尚無 critical-early 分支；全市場 `universe.n=1982`、stocks=1982（上市 1089／上櫃 893）、`provider=finmind`、source.status=complete，完整資料／批准 gates 均在收據。已發布四個 payload 的 bytes／hash 也符合 manifest；不是只用資料夾名或自稱 full 判定。
- 同 hash producer 將 preview 回報為 `PREVIEW_GATES_PASS_NOT_PUBLISHED`；本次為 `LOCAL_PUBLISHED` 且已有相符發布 payload，因此不是 preview。23 個被引用原始 CAS 解壓 bytes 的 hash 全符合；只做記憶體驗證，不輸出原始內容。
- 批准採用 C1 的 b：`2026-10-09-b-dates-v2.json`（supersedes 原 b）、rubric=`2026-09-27-legacy929`。runtime 的 judgmentBytes／rubricBytes 與 repo、manifest、assembled 參照 SHA 全同；採用範圍、reviews／proposals／owner ruling 的定位與雜湊見 JSON C1。收據含 `G-ENG-02`；本票不冒稱重新執行完整 approval gate。

### G 優先核對後，改交完整 F 輸入

- evaluationDate／market.tradeDate=2026-10-08；runDate／filings.observedOn=2026-10-09。filings 共 20 筆，periodEnd 都是 2026-06-30，與這次 assembled 同組；不偷改成同日或今日資料。
- judgment 的父層 validUntil 共 120 欄，factors／valuation 為 2026-11-14、catalyst 為 2026-12-31。用原 evaluationDate 重算父層 expiry.expired 與 EPS 期別的 epsWindowStale，20／20 列符合 frozen assembled。這是本票輕量診斷，不是 JC-44 原生結果。
- `sources[].validUntil` 共 0 欄，沒有每件必要來源的獨立有效期，所以不把父層日期冒稱逐來源完整 G。G 只保留上述可核的父層／季報旗標。
- 因此依「G 優先、其次 F」改交 F：19 個有估值的 direction 都有完整核准 valuation、market.close、assembled fairValue／upsidePct／thresholds／scores／rankingSensitivity。最小選 directionId=1；路徑與欄位在 JSON C6，收據不抄價格或估值內容。本票未重算 F，足夠的是已保管完整真實輸入。

### 查找範圍與停止點

先看本人指定五個根目錄的直接項目；r031-full 的本地資料以驗證摘要／producer source snapshot 為主，沒有把摘要當原始 inputs。另只列 `~/.local/share/jcv-imap-*` 的名稱、直接 calculations 子項與現存 runs/latest metadata；不逐根遞迴掃描。`/mnt/data/jcv-imap-research` 僅看 package1-run1/run2、phaseA/B/C 子項名稱。最後選用 `~/.local/share/jcv-imap` 的上述一組，hash／配對核對成功後停止。逐根檢查深度見 JSON runtimeCustody。

JC-44 原生結果與今日 full 都沒有取得；依追加指示，它們不阻擋這組歷史真 full F 輸入交 RS-24。

## P4 原生結果與恢復條件

**P4 原生帳本核對結果：JC-44 合併後可用**。本票沒有可交付的原生 F／G 結果路徑；依同票追加指示，這是另列能力，並非 RS-24 本次完整真實輸入的交接前提。

下列入口取自 JC-44 已 commit 候選 `e2bf46b9db2f98e22c3b24df4bcd1d4322c4d964` 的 `docs/specs/imap/2026-11-14-prediction-ledger-v0a.md` 與 `ledger/accepted-snapshot.mjs`／`ledger/store.mjs`；不把候選當已合併能力，也未執行。合併後先核對指令未變。

```sh
node lecture/新手投資講座/industry-map/ledger/daily.mjs --root <accepted-data-root> --ledger-root <git-managed-ledger-root> --as-of-date <YYYY-MM-DD>
```

上述 `<...>` 是待 P4 定位的實際目錄／日期，不是已保管輸入。可用條件：

- JC-44 合併並通過其原驗收；本票不合併、不安裝或執行候選核對器。
- 另有授權時，P4 以既存 accepted-data-root 定位同日 full LOCAL_PUBLISHED receipt、manifests/<releaseId>.json、calculations/<releaseId>/{inputs,assembled}.json、raw/<sha256>.json.gz。
- 原批准鏈、judgment／rubric bytes、原始 CAS 與 manifest hash 全部一致；evaluationDate、market.tradeDate、filings.observedOn、runDate 同日。
- 真採用／登錄紀錄與完整快照齊全才可核對；只出缺件或停更報告不是 F／G 通過。
- 結果保留實際 SHA 及路徑交 RS；歷史重播持續標 diagnostic，不變成 forecast。

輸出定位：

- `<git-managed-ledger-root>/reconciliation/<sha256>.json`。
- `<git-managed-ledger-root>/daily/<sha256>.json`。
- `<git-managed-ledger-root>/snapshot/<sha256>.json`。

這些是合併後輸出契約，不是本次已產出檔案；不得拿 `runs/market.json` 的可變最新檔代替凍結輸入。

## 驗收界線

本票僅新增此 Markdown 與同名 JSON。主機 `npm test`、`npm run check:frozen`、逐檔雜湊／引用核對與同 head 審查結果另留 Herdr proof。C6 已證明歷史真 full F 完整輸入定位與綁定；未證明 F 獨立重算通過、逐來源完整 G、今日資料／forecast、JC-44 合併／每日運作、部署、跨 App 驗收或預測準確度。
