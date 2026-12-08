# N63 Claude 窄靜態複審：resume4 續跑 helper 收據保全與 gate

複審時間：2026-10-10(Sat) 19:36 UTC（= 2026-10-11(Sun) 03:36 CST）
身分：shared-context check PASS（revision 8、state `a697fa6d…fe1b0`）；physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；host `jcv-code-dev`（serious-courage-498515-g0）；branch `feat/imap-v32` HEAD `6d36d3f`。
方法：只讀 manifest 列的 11 檔＋N63；另用唯讀 shell 做 SHA／存在性核對（清單在最後一節）。沒有跑測試、瀏覽器、安裝、部署或再派工；沒有改 source；沒有讀另一個模型本輪的意見；沒有讀 secrets（auth file 只出現在 helper 字串裡，沒有打開）。
codebase-memory graph 沒用：worktree 和 `.tmp` 不在索引範圍（outside_project），所以全程直接讀 source。不宣稱 graph 涵蓋完整。

## 判定

**STATIC PASS（有條件）。不授 runtime PASS。**

- resume4 沒有偽裝歷史 context log 缺件：兩列歷史 `shared-context-check` 直接跳過，不放進 `steps`，也不拿新 log 頂替舊 SHA。新跑的 context check 用 resume4 的 log 路徑，跟舊路徑分開。
- 跟 resume2 相比，native gate 和完整矩陣 gate 都沒有放寬。實際只改了三件事：跳過 context 那兩列、log／progress 改用 resume4 prefix、page-concurrency 從 1 改成 4。4 page 上限 source 裡有三處擋著，時間和磁碟門檻都還在。
- 有兩個 Medium finding（F1、F2），都是**收據保全／敘述**的問題，不是 gate 被繞過。進行中的第二輪 HTTPS 不需要停。最終交付報告要等 F1／F2 的 closure 補上才能定稿。

## Source／證據 SHA（manifest 11 檔全部相符）

| 檔案 | SHA256 |
|---|---|
| `.tmp/imap-v32-review/resume2-staging-matrix-resume.py` | `2255fac7cd645f62bca07f0d70445b9535b17090dd4aefb5e39ad918a872cdfd` |
| `.tmp/imap-v32-review/resume4-staging-matrix-resume.py` | `550da95addb9a0a19efa6838f3b0760d32f41624f7306e29ac013be07d7d66a7` |
| `scripts/imap/e2e/run.mjs` | `a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a` |
| `scripts/imap/e2e/workers.mjs` | `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388` |
| `scripts/imap/e2e/audit-results.mjs` | `903411dcd20433fbb06bfb6ba6d7c9138faa7d643e86b72acbb8c54e0c7cc287` |
| `.tmp/imap-v32-resume3-candidate-readback.json` | `6628c4a62f35ba8ccd6d9a6c47f727a008b5aa666e0116bc929697b7b0802562` |
| `.tmp/imap-v32-resume3-claude-visual-source-readback.json` | `696fd364eda127eadcf2a0bc7bb50d57ed19d73c640882d3fde8e675690d8a30` |
| `.tmp/imap-v32-resume3-page-cap-restart.json` | `82341a88caec218c2df3640c2f68d31b28004903abda91c56ec55123f513431d` |
| `…/resume4-provenance-review/matrix-checkpoint.json` | `4524b5ed8e3b4173bb2687873dbf3e9f96868a2b45685d29435f61eaa3c37974` |
| `…/resume4-provenance-review/native-steps-snapshot.json` | `dace1e665f1151fe994011d46ce3239c33a1946be1dcf67c9b455b474cb543df` |
| `…/resume4-provenance-review/N63.md` | `812016d6be7662144418373327bc1caea3770268876a7dc9583c9c9303e9bb02` |

交叉核對（都是唯讀重算）：
- 目前的 `.tmp/imap-v32-resume4-stage-progress.json` 跟 snapshot 一樣是 `dace1e66…`（33 列，最後一列 `fixtures-http-resume`；`fixtures-matrix` 還在跑，所以還沒寫進去）。
- snapshot 33 列 step log 全部重算 SHA 相符：1 列新 context、30 列歷史 native、2 列新 native。
- checkpoint 的 `localSourceFiles` 27 檔、candidate readback 的 28 檔、Claude visual readback 的 6 檔，跟工作樹逐檔比對全部相符。`run.mjs`／`workers.mjs` 的 SHA 等於本機兩輪 receipt 記的版本，所以 HTTPS 跑的測試 source 跟本機那兩輪是同一份。
- HTTPS 第一輪：`.tmp/imap-v32-resume2-staging-full/run-1/results.json` = `985fc5e9…`，等於 checkpoint 的 `resultsSha256`。複審當下 `run-2/results.json` 和 `receipt.json` 都還不存在，表示第二輪還沒跑完，而且目錄裡沒有舊的 receipt 殘留。

## 歷史 context log：哪些事實已經無法還原（明講）

- 歷史 progress `~/.local/share/jcv-imap-v32-resume2-evidence/stage-resource-stopped/imap-v32-resume2-stage-progress.json`（SHA `fc9bc2ad61a209cd68351304096e2709c3c989d23da09d4ae630a1a027bcd95e`）共 33 列：index 0、1 是 `shared-context-check`（exit 0，`logSha256` 兩列都是 `31c2d70fc57bfa6889d0a4ba8cc70a046178f8808e07c7fbb70d374e5cc088f3`），中間 30 列 exit 0，最後一列 `fixtures-matrix` exit 2。N63 說「兩個同名 row」，這點正確。
- 兩列指向**同一個實體路徑** `.tmp/imap-v32-resume2-stage-shared-context-check.log`。這個路徑現在的 SHA 是 `1562c8fa…`，跟 resume4 的新 log 一樣，也跟我複審時直接跑 `shared-context.py check` 印出來的 bytes 一樣（revision 8）。所以 N63 說「現在 path 下是 revision 8 新 check 結果」，屬實。
- 我掃了 evidence 目錄底下所有 <50 MB 的檔案（深度 3），也用 stdout 方式逐一 SHA 了 8 個 tar 裡所有叫 `shared-context-check` 的成員，**都找不到 `31c2d70…`**。唯一找到的是 resume3 partial 裡那份 `1562c8fa…`。結論：原 bytes 在這個封存目錄範圍內確定救不回來（別的位置沒搜）。
- 還有一件 N63 沒寫的事：index 0（後來那次 resume 跑的）和 index 1（最原始那次）共用同一個路徑，所以 index 1 的原檔**早在 resume2 事故之前**就被 index 0 覆寫過一次了。那時 SHA 還對得上，只是因為同一個 revision 跑出來的輸出剛好 byte 完全相同，不是因為原件有被保存。也就是說，「歷史 context bytes 保存完好」這句話，對 index 1 來說從來就不嚴格成立。
- 現在留下來的只有 row 的 metadata（exit 0、秒數、SHA）。「歷史 native 交易執行前有 PASS 的 context check」這件事，只剩這些 metadata 能支持。新跑的 check 只能證明**現在**的環境狀態，不能回頭證明過去。

## Gate 對照：resume2 → resume4

`diff` 只有這幾處：line 7／10 的 prefix；line 54–57 跳過 context 列、drift 錯誤訊息加上 step 名稱；line 72／76／79 的 `--page-concurrency 1→4`。其他部分逐行相同。

| Gate | resume4 狀態 | 有沒有放寬 |
|---|---|---|
| 新 context check | `run()` 碰到非 0 exit 就 raise；`AI_CONTEXT.md` 必須含 `jcv-staging`、`jcv-code-dev-20261005` | 沒有 |
| 歷史 exit-0 列 | 除了 context 那兩列，30 列全部重算 SHA，不符就 `COMPLETED_STAGING_LOG_DRIFT:<name>` | 沒有 |
| 歷史失敗列 | 只容許 `fixtures-matrix` 失敗，其他失敗就 `UNEXPECTED_PRIOR_STAGING_FAILURE` | 沒有 |
| 續跑點 | `steps[-1]=='fixtures-http'` | 沒有 |
| 新 native preflight | p2／p2Health／timer／oldEarlyFiles 要等於 before；program、activeReleaseId、service Result／ExecMainStatus／RestrictSUIDSGID、replay helper SHA 照舊比對 | 沒有 |
| 矩陣 gate | 2 輪、repeatability PASS、0 fail、540／30 cases、results.json fingerprint、sourceFiles 重算 | 沒有 |
| dimensions | `audit-results.mjs`：540、allScenarios、3 個 fault suite、18 個 fixture、G2≤360.01、E1≤420.01 | 沒有 |
| page 上限 | `run.mjs:24`（1..4）、`workers.mjs:26`（`pageCapacity` limit>4 throw）、`workers.mjs:50`（`taskGroup` >4 throw）、`RESOURCE_POLICY.maxPages:4` | 本人明示的上限 4，沒有超過 |
| 時間／磁碟門檻 | `caseTimeoutMs:120000`、`resourceWaitTimeoutMs:600000`（`workers.mjs:1`）；`checkDisk` 20 GiB（`run.mjs:25`），每輪開始、browser 啟動前後、每個 case 前都會查 | 沒有 |

page 4 的實際行為：每批開跑前讀一次 `/proc/meminfo`。可用記憶體 ≥8 GiB 給 4 page，≥5 GiB 給 2，其他給 1；低於 3 GiB 或 load ≥ 2×CPU 就是 0，等最多 600 秒，等不到就整輪失敗。引擎之間仍然一個接一個跑（`run.mjs:57` 用 `taskGroup` 預設 concurrency 1）。這是「先量再放行」，不是向 OS 預留資源：量完到真的開頁之間有空檔，別的程式可以趁隙吃掉記憶體。但萬一吃掉了，結果會是 case FAIL 或逾時、整輪失敗（fail-closed，也就是出錯時擋下來而不是放行），不會把 FAIL 藏起來。理由三個：`workerGroup` 用 allSettled 收齊後丟出第一個錯誤；`boundedTask` 逾時直接 reject，最後 exit 2；results 按 id 排序（`run.mjs:135`），admission 紀錄只寫在 receipt、不寫進 results，所以 concurrency 不影響 fingerprint 的輸入。

## Findings

### F1 · Medium · provenance：被跳過的歷史列沒有進機器收據

- **問題**：resume4 對兩列 context 只做 `print` 加 `continue`（line 54–56），沒寫進 progress，也沒寫進最終 summary（line 88 的 `steps`）。歷史 `fixtures-matrix` exit 2 那列也被默默丟掉（這點 resume2 就這樣）。helper 沒釘自己的 SHA，也沒釘歷史 progress 的 SHA（`fc9bc2ad…`）。N63 寫「標示 superseded」，但 source 裡其實沒有任何標示欄位，只是「省略列＋stdout 印一行」。
- **現況緩解**：`.tmp/imap-v32-resume4-stage-driver.log`（538 B，mtime 2026-10-11 00:20:23 CST）裡有 2 行 `HISTORICAL_CONTEXT_CHECK_SUPERSEDED_BY_FRESH_REVISION_8:31c2d70…`，所以這件事目前在磁碟上查得到。但 driver log 沒被任何收據釘住 SHA，最終 summary 也沒指向它。
- **會出錯的情境**：只看 `imap-v32-resume2-stage-final.json` 的人會看到 `steps[0]` 是新 context check、後面接 30 列歷史 native。光看這份 JSON，讀不出「原始 context bytes 已遺失、被取代」，也讀不出「中途有過一次 resource stop 失敗」。driver log 之後被清掉或覆寫的話，這段 provenance 就只剩 N63.md 這份人寫的文件。
- **Closure（不用重跑，也不用動正在跑的 helper）**：run 結束後寫一份 sidecar JSON，內容包括：歷史 progress 的路徑與 SHA `fc9bc2ad…`；被取代的兩列（index 0／1、路徑、`31c2d70…`、原因：被 resume2 新 check 以 revision 8 覆寫、封存裡搜不到、無法還原）；被丟掉的失敗列（`fixtures-matrix` exit 2，原件 `7631ff23…` 已封存在 `stage-resource-stopped/`）；driver log 的 SHA；三版 helper 的 SHA（resume2 `2255fac7…`、resume3 `29d93eaf…`、resume4 `550da95a…`）。最終交付報告要引用這份 sidecar，並把 N63 的「標示」改成「省略＋driver log 記錄」。

### F2 · Medium · 收據保全：「同路徑覆寫」這類問題只修了 log，其他輸出還在

- **問題**：resume4 只把 log 和 progress 改成 resume4 prefix。subprocess 的輸出 JSON 和矩陣輸出目錄還是沿用 resume2 的名字：`imap-v32-resume2-stage-native-resource-preflight.json`、`…-fixtures-http.json`、`…-http-final.json`、`…-native-final.json`、`…-stage-final.json`，還有 `.tmp/imap-v32-resume2-{staging-full,current-early,current-full}`。step 列只釘 log 的 SHA，不釘這些輸出。log 檔名也沒有每次執行獨有的 id，`log.open('w')` 會直接截斷同名舊檔。
- **實證**：
  1. 那兩個 resume2 名稱的 JSON，mtime 是 2026-10-11 00:20:19／00:20:23 CST，等於被 resume4 重寫過。resume3 先前寫的版本已經被覆蓋，而 resume3 的 `partial.tar.gz`（`69965246…`，75 個成員）裡**沒有**這兩檔，所以 resume3 那兩份輸出已經遺失。resume3 本來就不採驗收，影響只在透明度。但 N63 寫「封存 tar 並逐檔 SHA 讀回」，範圍其實沒有涵蓋這兩檔。
  2. 歷史失敗列的 log `.tmp/imap-v32-resume2-stage-fixtures-matrix.log`，現在是 `12eef34e…`，跟記錄的 `7631ff23…` 不同（mtime 2026-10-10 23:28 CST，被後來某次用 resume2 prefix 的執行覆寫）。原件在 `stage-resource-stopped/` 有封存，SHA 相符，**所以有保住**。但這是 N63 沒提到的第二條漂移路徑。
  3. resume3 helper 裡有 3 處引用 `.tmp/imap-v32-resume2-staging-full`，跟 resume4 同名。所以 N63 說「matrix 收到全新的輸出目錄」，靠的是操作者事先封存搬走，source 本身沒有保證。現況跟「乾淨的新目錄」吻合（run-1 SHA 對得上，沒有 run-2／receipt 殘留），但 helper 沒有先檢查目錄不存在。
  4. 鄰居漂移比對用的 baseline `imap-v32-resume2-stage-native-before.json`（現在 `5f90b224…`）沒被任何收據釘住，只有它對應的 log 被釘。
- **可重現**：resume4 連跑兩次，第二次一開跑就會截斷第一次的 `imap-v32-resume4-stage-shared-context-check.log`，然後覆寫 progress。這跟 N63 的根因是同一種模式。
- **對 gate 的影響（這次 run）**：沒有影響。gate 只吃同一次 run 新產生的輸出；舊 receipt 不會被誤用，因為 `run()` 遇到非 0 exit 就 raise，而 `run.mjs` 只在全部完成時才寫 receipt。
- **Closure**：(a) 現在就在 sidecar 釘住當下這幾個 SHA：native-before `5f90b224…`、native-resource-preflight `271baf68…`、fixtures-http `23479ef2…`，run 結束後再補 final 系列和三個矩陣目錄的 receipt。(b) 最終報告修正措辭：輸出目錄是「同名，靠封存清空」；失敗列的原件靠封存保住；resume3 的兩份 JSON 已遺失但不採驗收。(c) 之後的 helper：prefix 加上每次執行獨有的 id、用 `open('x')` 開檔、開跑前 assert 輸出目錄不存在、step 列同時記錄輸出 JSON 的 SHA。

### F3 · Low–Medium · 舊問題沿用（不是 resume4 造成的）：summary 有幾個布林值沒被 helper 驗過

- `replay_guard`（line 24）在 resume2 和 resume4 都**沒有被呼叫**，是 dead code。`finmindCalls:0`、`productionTouched:False` 直接寫死在 summary（line 88）。`timerDisabledInactive:True` 只驗了「跟 before 一樣」，沒驗 before 本身是 disabled／inactive。
- **會出錯的情境**：before 那時 timer 如果是 enabled，前後一致照樣通過，summary 卻會寫 disabled。歷史 replay 如果其實有呼叫 FinMind，只要 log SHA 沒變，續跑 helper 也查不出來。
- **Closure**：run 結束後跑一個唯讀 post-check，對已驗過 SHA 的 `imap-v32-resume2-stage-replay-early.log`（`cca6a6b0…`）用 `obj()` 取出結果套 `replay_guard`，再檢查 before／final 的 timer 欄位確實是 disabled＋inactive。或者最終報告把這三個值標成「沿用歷史 step，續跑時沒重驗」。

### F4 · Low：superseded 標籤和跳過條件太寬

- 標籤字串寫死 `REVISION_8`，但程式沒檢查新 check 輸出的 `revision`／`stateSha256`。跳過條件只比對名稱，沒有限定 SHA 必須是 `31c2d70…`、也沒限定只能 2 列。
- **這次 run 已經人工確認**：新 log `1562c8fa…` 等於複審當下 revision 8 的 check 輸出；歷史裡 `shared-context-check` 剛好 2 列，SHA 都是 `31c2d70…`。所以這次標籤是對的。
- **Closure**：這次不用動。之後的 helper 要解析 check 的 JSON 並 assert revision／stateSha，跳過條件釘成精確的 `{name, logSha256}` 集合加上筆數。

## 證據界線（以下沒證明，不能當成已驗）

- **runtime**：HTTPS 只完成第一輪（540＋3 fault、58797 checks、0 FAIL，`985fc5e9…` 已核對）。第二輪、bytes 一致性、dimensions、current-early／current-full、http-final、native-final、regressions 全部 pending。這份報告不授完整 runtime PASS。
- 本機兩輪的 page-concurrency 是 1 還是 4，checkpoint 沒有 `scheduler` 欄位，看不出來。
- 這次沒讀的檔：`native-witness.py`、`staging.py`、`verify-staging*.py`、`resume2-regressions.py`、resume3 helper 內文（只做了 SHA 和 prefix 計數）、tools receipt、`bundle-receipt.json`、`candidate.json`、copy-review accepted 檔。這些檔的內容和判斷邏輯不在本審範圍。
- candidate readback 的 `tarSha256 fee08f27…` 和 helper 用的 `bundle-receipt` code SHA，在這個 bundle 裡沒有交叉連起來。
- N61／N62 partial 不採認：沒看到對應證據，只記錄 N63 的說法。resume3 partial 的「逐檔 SHA 讀回」收據不在 bundle（`page-cap-restart.json` 沒記 tar SHA），我只核對了 tar 裡的 `page-cap-restart.json` 等於 `82341a88…`，以及 tar 裡沒有 `run-1/results.json`。
- Claude visual readback 自己寫明是「沒重新呼叫 Claude、沒做遠端視覺複審」。這次也沒有做視覺複審。
- 「舊 context log 救不回來」只涵蓋 `~/.local/share/jcv-imap-v32-resume2-evidence` 底下 <50 MB 的檔案（深度 3），加上 8 個 tar 裡的同名成員。其他位置沒搜。

## 本次唯讀核對清單

`shared-context.py check`（兩次，其中一次把 stdout 拿去算 SHA）；manifest 11 檔 `sha256sum`；snapshot 33 列 log 用 `sha256sum -c`；27／28／6 個 source 用 `sha256sum -c`；歷史 progress 算 SHA，並用 `jq` 只抽列數、context 列、末兩列；resume2／resume4 context log、run-1／run-2 results、receipt、三個 resume2 名稱的輸出 JSON、歷史失敗 matrix log 算 SHA；evidence 目錄裡的檔案 SHA 和 tar 成員（用 stdout 方式）SHA；resume3 helper 算 SHA 並 `grep -c` 兩個 prefix；resume4 driver log 用 `grep -c` 找 superseded 標記；幾個檔的 `stat` mtime。沒有寫入任何 report 以外的檔案。
