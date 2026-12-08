# P4 IMAP v3.2 最終窄結清：Claude 證據複審

- 複審時間：2026-10-11(Sun)；證據時間軸全在 2026-10-10(Sat) UTC。
- 身分：`shared-context.py check` PASS（revision 8，state `a697fa6d…e1b0`）；physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；host `jcv-code-dev`（開發 VM）；branch `feat/imap-v32` HEAD `6d36d3f`。
- 方法：只讀 manifest 列的 20 檔；其他路徑只做唯讀 `sha256sum` 和 `stat` mtime（用來排時間順序）。沒跑測試、瀏覽器、安裝、部署或再派工；沒讀 secrets；沒讀 Pi 的報告（`pi-*` 連 SHA 都沒算）；沒改任何檔，只寫了本報告。
- 遠端 runtime、正式主機、視覺：**都不是我跑的**。下面的「通過」是指收據之間互相對得上、SHA 重算相符、時間順序合理，不代表我獨立在遠端重跑過。

## 判定

**PASS_EVIDENCE_CLOSURE。**

N63 的 F1–F4、N64 的 G4／G5、N66 欠的新 535 回歸和其餘 5 套回歸，證據都已經到位。我重算 SHA 全部相符，時間順序也對得上。沒有阻擋項。

剩下的都是不擋結案的揭露或範圍邊界（§4）。其中只有一項我建議下一次跑之前先做：把這次採認的證據搬到封存位置，因為它們還放在會被同名覆寫的路徑上（§4 R1）。

## 1. SHA 核對（全部唯讀重算）

- manifest 20 檔：20/20 相符。
- sidecar `finalArtifacts` 14 檔、`helperSources` 4 檔、`pinnedInputArtifacts` 3 組（原路徑和 pinned 副本都算了）：全部相符。
- 歷史 progress `fc9bc2ad…`、失敗列原件 `7631ff23…`（封存）、失敗列現路徑 `12eef34e…`、resume3 partial receipt `4294234e…`、tar `69965246…`：全部相符。
- 3 份 replay log（deploy-1 `1011c450…`、deploy-final `a1164da7…`、replay-early `cca6a6b0…`）：相符。
- driver：resume4 `376242ae…`、resume5 `8d69ad2b…`、resume6 `ed1d46c8…`；resume6 source `daa4fa06…`；N66 失敗保全 `c1cacac7…`：全部相符。
- 回歸：`regressions.json` 裡 6 個 log SHA 全部相符。舊回歸 pin 的 receipt `f55b15f1…` 和 4 份保住的舊 log 也相符。sidecar 裡 `priorRegressionPin`／`priorRegressionRecovery` 跟 pinned 檔逐欄相等。
- N64 交易：4 個 source（`557316ab…`／`125192c9…`／`ffb272c0…`／`eec037f2…`）等於工作樹；apply-1、rollback、apply-2 共 9 個 log／native／http 檔 SHA 都等於 `transaction-final.json` 的紀錄；failed-current 的 6 個 proof 相符。
- 矩陣：4 份 receipt 共 8 個 `results.json` 重算後都等於 fingerprint。4 份 receipt 的 27 個 `sourceFiles` 完全相同，跟工作樹逐檔比對 0 drift。
- `scripts/imap/e2e/interaction.test.mjs` = `00e76dc5…d07d`，等於 N66 審過的新版。`checks.mjs` = `a26c3cb7…`，等於 27 來源的紀錄，也等於 N66 記的版本（consumer 沒改）。

## 2. Mandatory closure 狀態

| 項目 | 狀態 | 依據 |
|---|---|---|
| N63 F1 被跳過的歷史列進機器收據 | **完成** | sidecar 有歷史 progress 路徑和 SHA；兩列 context 的 index、路徑、`31c2d70…`，狀態標 `MISSING_BYTES_SUPERSEDED_NOT_RESTORED`；被排除的 `fixtures-matrix` exit 2 列有封存路徑和 SHA；resume2–5 四版 helper SHA；resume4、resume6 driver SHA。 |
| N63 F2 同路徑覆寫的輸出釘住 | **完成** | native-before、resume2 名的 preflight／fixtures-http 三檔都有 pinned 副本，SHA 一致；final 系列和 4 個矩陣 receipt 都進了 `finalArtifacts`；`matrixDirectoryPolicy` 寫明「同名，靠封存清空，helper 不強制」；resume3 的兩份 JSON 標成遺失、不宣稱保全。resume5 另外加了 7 個輸出的 `OUTPUT_EXISTS` 預檢。 |
| N63 F3 真 replay／timer post-check | **完成** | `resume4-provenance-finalize.py:20-38` 對 SHA 驗過的 3 份 replay log 真的跑了 guard：`finmindCalls==0`、`networkFallback is False`、`2026-10-08(Thu)`、`LOCAL_PUBLISHED`，另有 `EARLY_REPLAY_MISSING` 保護。before 和 resume6 final 的 timer 都**明確**檢查是 disabled／inactive，不再只比「跟 before 一樣」。sidecar 也明說沒有拿寫死的 `productionTouched` 當證據。 |
| N63 F4 精確列／revision | **完成** | finalize `:15-18`：歷史 context 列必須剛好 2 列、SHA 都是 `31c2d70…`；新跑的 check 要 parse JSON，revision 必須是 8、stateSha 必須是 `a697fa6d…`。歷史 progress SHA 沒變，新 check log 是 `1562c8fa…`。這是事後 post-check，不是寫進 helper 的 gate；但它核的是同一份 SHA 釘住的 progress，所以這次 run 跳過的列確定就是這兩列。 |
| N64 G4 reapply 後 current 矩陣 | **完成** | 時間順序：apply-2 是 19:58:44（http 讀回 19:58:49），`transaction-final` 19:59:09，resume5 從 19:59:09 開始，current-early 第一筆 admission 在 19:59:22.67Z，current-full 在 20:07:14.99Z，全都在 reapply 之後。early 和 full 都是 30×2、0 fail、repeatability PASS，兩輪 fingerprint 相同（early `16548aec…`、full `ca3f877c…`），27 個 source 等於 local-full。checks 都是 3078，跟沒加 header 時失敗那次（每輪 60 fail）的檢查數一樣，表示 cache 斷言有執行、沒被跳過。 |
| N64 G5 收尾 | **完成** | `http-final` PASS（20:15:36）：`current/`、`current/index.html`、`current/data/stocks.json` 三條都是 200＋`no-store`，`status.json` 是 `no-store`，`releases/20261009-1808-68032391/` 沒有 header，未認證和錯帳密都是 401。native-final 的 p2、p2Health、timer、oldEarlyFiles 都等於 before；pointer 停在 full（`20261009-1808-68032391`）；service `success`／`0`／`RestrictSUIDSGID=yes`；replay helper 是 `1a8c1f90…`。回歸跑完後 resume6 又補了一次 native 讀回（20:26:02），跟 native-final 只差 clock，多了 `siteCurrent`／`nginxFiles` 兩個欄位，snippet = AFTER `125192c9…`。 |
| N66 新 535 回歸 | **完成** | `imap-charts-tools` 535/535、exit 0、log `9b074a8a…`。fixture 在 20:21:01 改完；這套跑 164.55 秒、20:25:13 結束，推回去大約 20:22:28 開跑，所以跑的是新 fixture。工作樹 SHA 也等於 N66 審過的 `00e76dc5…`。 |
| N66 其餘 5 套回歸 | **完成** | npm-test 64/64、deploy-scope exit 0、staging-tools 13 個 0 fail、native-identity 3 個 0 fail、current-cache 10 個 0 fail（這就是 N64 要求「新版 10 tests 要對新 SHA 重新留證」那件事）。6 個 log 的 mtime 都在 20:25:13–20:25:30，表示都是這次重寫的。deploy-scope 和 native-identity 的 bytes 跟舊 log 完全一樣，是因為輸出固定不變，不是沿用舊檔。 |
| N66 舊 FAIL 原件 | **完成** | `failed-regression-preserved.json` `c1cacac7…` 被 sidecar 釘住，裡面列的檔我在 N66 那輪已經逐檔核過。 |
| resume6 terminal 完整收尾 | **完成（間接）** | finalize `:8-10` 要求 stage-final 的 status 正確、回歸 PASS 而且剛好 6 套、driver log 裡有 `AUTHORIZED_ACCEPTANCE_STEPS_COMPLETE`，才會寫出 PASS sidecar；driver SHA 現在還是 `ed1d46c8…`。我沒讀 driver 和 resume6 source 的內容（不在 readFiles 裡），6 個 log 的 SHA 是我自己重算的。 |

### 揭露項（誠實度檢查：都沒有冒稱保全）

- N63 舊 context bytes：sidecar 標成 `MISSING_BYTES_SUPERSEDED_NOT_RESTORED`，只剩 metadata；新的 check 只能證明現在的狀態。✓
- resume3 那兩份不採認的 JSON：`missingUnacceptedResume3Outputs` 明列，寫「not claimed preserved」。✓
- N65 舊 535 log `4d16b6c3…`：`originalBytesAvailableAtPin:false`，8 個封存搜不到，標成 `METADATA_ONLY`，**也沒有拿來當最終回歸**。其他 4 份舊 log 有 pinned 副本，SHA 相符。「搜不到」是負面結論，就算搜得不夠廣，也不會讓任何東西被誤採認。✓

### 採認範圍（brief 宣稱 vs 證據）

- local 540×2：沿用 2026-10-10(Sat) 10:48Z 起跑那次完整結果（page-concurrency 2），fingerprint `cf2d4d22…` 兩輪相同，這輪重算 hash 相符。N63 當時說「看不出本機用幾個 page」，這次 receipt 的 `scheduler` 欄位寫了，答案是 2。
- staging 540×2：16:21Z 起跑，兩輪都是 `985fc5e9…`（等於 N63 核過的 run-1），58797 checks、0 fail。它是在 cache 修正**之前**跑的，但 fixture 路由在另一個 snippet（`b1cb581b…`），N64 只改 current 那兩個 location；而且 resume5 在修正後 19:59:18 又重跑了一次 fixtures HTTP。所以這份結果不受影響。
- N64 交易：3 筆 receipt 狀態依序是 `INSTALLED`／`ROLLED_BACK`（`rollbackEntrySha256` = AFTER）／`INSTALLED`；8 個 witness 完全相等；apply-1 的 `beforeSha256` = `cab285ab…`。這支工具只在 live snippet 等於 HEAD bytes 時才會動手，所以這也順帶結清了 N64 F11（「live snippet 是否等於 HEAD」那個疑問）。

## 3. N64 Low 項的處置

runbook 寫的界線，跟我 N64 提的 Low 逐條對得上：

- F1 apply 沒重讀 TARGET → runbook 寫「不宣稱能抵抗不遵守 lock 的並行 root 修改」
- F2 apply 還原失敗停在 PREPARED → 「必須讀 exception 與 target，不推斷未動」
- F3 中斷時找 backup → 列了 backup 位置和辨識步驟
- F4 fsync → 「不保證 crash durability」，列為後續 hardening
- F6 rollback 被鄰居健康卡住 → 有人工退路，並註明本工單沒執行過
- F7 verifier 缺 key 會靜默略過 → 「不宣稱通用 verifier 能拒絕缺 key manifest」；這次另外以實際 manifest 和 bytes 核對
- F9 測試缺口 → 「10 項 tests 不代表全部」
- F10 fonts 也 no-store → 接受為測試機的效能取捨

這些都標成「已揭露的操作界線／後續 hardening」，沒有冒稱已經修好。我同意不再要求為這些補程式。

F5（header 是否真的送出）已經由 `http-final` 和矩陣實證結清。F8（`-I` 隔離）只有 runbook 文字，在遠端，我沒辦法驗。G1–G3 這輪沒要求我重核：交易狀態和 witness 我核了；rollback 那一步的負向 header 值放在 `http-rollback.json`，它不在 readFiles 裡，我只核了 SHA，沒看內容。

## 4. 殘餘事項（都不擋 PASS_EVIDENCE_CLOSURE）

- **R1 建議下次跑之前先做：把採認證據封存。** 這次採認的 6 份回歸 log、4 個矩陣目錄、http-final／native-final，都還在固定名稱 `imap-v32-resume2-*` 底下。`resume2-regressions.py`、`run.mjs --out` 再跑一次就會用 `open('w')` 把它們截斷。這種覆寫這個工單已經發生兩次了（N63 的 context log、N65 的 535 log）。SHA 釘住只能偵測到檔案變了，救不回 bytes。下一次再跑同一套腳本之前，先把這些檔複製到唯讀封存，並記下 SHA。這是一次性的複製，不是要改 helper。
- **R2 回歸收據沒記被測 source 的 SHA。** `regressions.json` 只釘了 log。「跑的是新 fixture」這件事，我是用 mtime 順序加上現在的 SHA 推出來的，不是收據直接寫的。不擋。
- **R3 交付報告措辭要照 sidecar 寫。** `imap-v32-resume2-stage-final.json` 的 summary 裡仍然有 resume5 `:96` 寫死的 `finmindCalls:0`、`productionTouched:False`、`p2Unchanged`、`timerDisabledInactive`。最終交付報告引用這幾個值時，要指向 sidecar 的 `runtimePostCheck`，不要指向 stage-final；N63 原本寫的「標示 superseded」要改成「省略＋driver log 記錄（sidecar 已列）」。交付報告不在本輪 bundle 裡，這條是給定稿時用的。
- **R4 sidecar 裡有兩段文字是舊快照。** `priorRegressionPin.status` 寫 `…NEW_RUN_PENDING`，`priorRegressionDisclosure` 寫「requires current driver completion」，那是 pin 當下的原文。新回歸已經完成，要看 `regressionTerminal` 那段才知道。只影響閱讀，不影響證據。
- **R5 有兩個檔沒被直接釘 SHA。** dimensions 輸出 `imap-v32-resume2-staging-dimensions.json`（19:59:19）沒進 sidecar；它的證據是 resume5 progress（`8742bc6b…`，有釘）裡 `fixtures-dimensions` 那列 exit 0。resume6 那次 native 讀回（20:26:05），是在 driver log 最後寫入（20:25:30）之後產生的，是哪個指令、哪份 log 產生的沒有記錄；內容只有它自己的 SHA 被釘。
- **R6 helper hardening 留給以後。** invocation id、`open('x')`、把精確跳過條件寫進 helper 本身，這次都沒做（`futureHelperHardening` 已揭露）。resume5 的 `replay_guard` 還是 dead code，但 finalize 的 post-check 已經補上。不再要求。
- **R7 範圍邊界。** nginx server conf 的 SHA 從 before（14:01Z）的 `e7709e8e…` 變成 final 的 `30418be5…`。這不在鄰居 gate 的比對欄位裡，看起來是較早的 fixture 路由 stage 步驟改的；這個 bundle 沒證明原因，也不屬於 N63／N64／N66 的 closure 項。正式主機沒碰過，這點只能靠 staging 身分 gate 和 sidecar 的範圍聲明支持，我沒辦法證明「沒發生」。
- **R8 共用頁要更新。** staging 的 nginx snippet 已經變成 AFTER。照共用頁規則，完成環境變更的主責要用 native receipt refresh `state.json`，然後再跑 check。共用頁現在 IMAP 那段還停在 2026-10-10(Sat) 15:41:42Z 的驗收。這件事不是本 review 的工作。

## 5. 複審期間工作樹有變動

複審期間有別的 session 改了工作樹：5 個 `boundary-*-receipt.json` 不再顯示為已修改，另外新增了 `docs/specs/imap/reviews/2026-10-11-v32-final-delivery.md`、`…-codex-final.md`、`evidence/2026-10-10-v32/resume2-final/`。我沒碰這些檔，也沒讀，它們不在 readFiles 裡。寫完報告後我重新核了一次：manifest 20 檔、27 個矩陣 source、4 個交易 source、`interaction.test.mjs` 都是 0 drift，所以上面的結論不受影響。R3 說的措辭問題，要對那份新的 final-delivery 文件另外核。

## 6. 本輪沒做

沒有重新跑遠端測試或 HTTP 探測，沒有開瀏覽器，沒有做視覺複審。沒讀 resume6 terminal 的 source 和 driver log 內容、`http-*`／`native-*` 交易讀回的內容、results.json 的內容、tools／candidate／copy-review receipt、Pi 的任何檔。沒有改檔，也沒有更新 memory。
