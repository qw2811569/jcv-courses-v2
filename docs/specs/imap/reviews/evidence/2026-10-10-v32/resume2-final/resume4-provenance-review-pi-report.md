# N63 Pi 窄靜態複審

## 結論

**STATIC PASS（限 resume2 → resume4 續跑 helper 的收據保全修正與 gate 差異）；不授 runtime PASS。** 未發現此差異放寬成功 native 交易 log SHA、fresh native 比較、完整矩陣、source SHA 或時間／磁碟門檻。以下收據缺件與輸出重用風險必須保留在最終交付，不能改寫成「歷史原件全部保全」。

僅使用 task_read/task_write；未執行測試、瀏覽器、安裝、部署、再派工、索引重建或修改 source。已讀本包兩份 helper、run.mjs、workers.mjs、audit-results.mjs、N63 與五份 JSON 證據；未讀另一模型本輪意見。舊 renderer review 的 readback JSON 僅作歷史 SHA 證據，並非本輪跨模型簽字。

採 bounded source fallback：codebase-memory graph 據任務資訊僅涵蓋 main root jcv-courses、generation 2026-10-08；worktree／.tmp 是 outside_project。本報告不宣稱 graph 或全專案 coverage 完整。

## Findings、closure 與重現界線

### F1 — 舊 context-check log 被覆寫：事故已停止擴大，但原件遺失不可關閉為「已還原」

- resume2 的 `run()` 以 `imap-v32-resume2-stage-<name>.log`、模式 `w` 先執行新 shared-context-check，再逐筆驗 prior 成功 log；同名歷史 log 因而被改寫，後續 SHA gate 停止，符合 N63 所述。
- resume4 新操作改用 `imap-v32-resume4-stage-*` log/progress。歷史成功 row 只有 `name == 'shared-context-check'` 例外：stdout 印出 `HISTORICAL_CONTEXT_CHECK_SUPERSEDED_BY_FRESH_REVISION_8:<舊SHA>`，不把舊 row append 成已驗收原件。其餘成功 row 仍讀 log bytes 驗原 SHA；失敗 row 除 fixtures-matrix 外均停止。
- **Closure：覆寫碰撞的本輪修正成立；歷史原件缺件永久留註。** N63 指明舊 SHA `31c2d70fc57bfa6889d0a4ba8cc70a046178f8808e07c7fbb70d374e5cc088f3` 未能從封存找回；不能由新 revision 8 log 推導舊 bytes 已保全。N63 所述兩個歷史同名 row 未包含於本包原始 prior progress，故本 worker 不能獨立核對其數量。
- fresh check 必須 exit 0；snapshot 記錄的新 context log SHA 是 `1562c8fa8e67083cc39f7c6542d4bb0b189207a930a06f16a1bac3954412c995`，不是舊 SHA。helper 的 revision 8 字樣是 marker，並沒有額外硬編碼 revision/SHA 比較；實際 check 行為在包外，不能宣稱本 worker 已驗其內部實作。
- 可選改善：最終 manifest 增列 machine-readable superseded/missing rows；目前其舊 SHA 在 marker／N63，並不在 helper 的 final steps 中。這是追溯可讀性改善，不是 native gate 放寬。

### F2 — 新 prefix 只避免跨代碰撞，不保證每次 invocation／matrix 目錄全新（非本輪靜態阻擋，runtime closure 待主責）

- helper 仍固定使用 `--out .tmp/imap-v32-resume2-staging-full`、`...-current-early`、`...-current-full`，與 resume2 相同；run.mjs 使用 recursive mkdir，並覆寫 results/receipt。resume4 自己的 log/progress 再次執行也仍會覆寫。
- 重現條件：對已有輸出的同一路徑再啟動同一 helper，沒有 exclusive-create／目錄非存在檢查。因此 N63 的「全新輸出目錄」是本輪操作事實宣稱，不是 source 保證。
- **Closure 要求：主責以停止／封存／逐檔 SHA readback 收據確認舊 partial 未混入、完整兩輪為本輪產出，並勿在現行矩陣運作中重啟 helper。** page-cap-restart.json 有 owned PID/start 與 restart 理由，但沒有停止完成結果、tar 路徑或逐檔 SHA；本包不能獨立證實 N63 所述封存已完成。37-case、N61/N62 partial 均不得採驗收。

### F3 — native 與矩陣 gate 沒有因 context 例外放寬（靜態 closure 成立）

- 在 browser matrix 前仍驗 local 兩輪 540 cases、repeatability PASS、0 fail、每輪 results SHA、source SHA；candidate code/fixtures tar、tools tar/source、已接受 copy review source/review SHA 仍保留。
- prior 非 context 成功 log SHA 仍逐筆驗，且最後必須是 fixtures-http；fresh native-resource-preflight 與 fixtures-http-resume 仍必須 exit 0。
- fresh/final 仍比較 p2、p2Health、timer、oldEarlyFiles 與 before；驗 program=`releases/<bundle SHA>`、full activeReleaseId、service Result/ExecMainStatus/RestrictSUIDSGID、replay helper SHA。最終仍切回 full 並跑 HTTP/native-final。
- fixtures HTTPS 要兩輪各 540；current early/full 要兩輪各 30；audit-results 還驗 18 fixtures、allScenarios、3 local fault suites、G2 width ≤360.01、E1 height ≤420.01。run.mjs 由兩輪結果 bytes fingerprint 算 repeatability，且每輪完成前再驗 source。
- **界線：** 本包只有 native steps 的 path/exit/SHA metadata，沒有各 log 原件、native-before/pre/final JSON 或 native-witness.py/staging.py。因此可確認 helper 仍呼叫／比較上述 gate，不能獨立確認 live VM identity、native log bytes 或 witness 內部行為；也不新增歷史 replay 語意驗證（replay_guard 在兩版 helper 中均未呼叫）。

### F4 — 本人 page ceiling 與 deadline 未放寬（靜態 closure 成立）

- 三次 matrix 呼叫僅把 page-concurrency 1 改成 4。CLI 與 taskGroup 都拒絕 >4，engine taskGroup 預設 concurrency=1，故 engine 仍序列。
- RESOURCE_POLICY 維持 maxPages=4；MemAvailable <3 GiB 或 load ≥2×CPU 不 admission；3/5/8 GiB 對應最多 1/2/4 pages（並受呼叫 limit 限制）。這是抽樣 admission，不是 OS 資源預留，也不是固定四頁同跑。
- run.mjs 磁碟 gate 仍是 20 GiB；case/probe 外層 boundedTask 120000 ms，resource wait 600000 ms，沒有降低 assertions 或提高門檻。timeout 是 Promise race 拒絕，不等同已證明所有 OS process 在該瞬間終止。
- checks/probes 等實際斷言 source 不在可讀包中；其「未改」僅能引用 checkpoint 27 檔 SHA 與既有 gate，不能冒稱逐檔重審斷言。

### F5 — 最終 PASS marker 不能代替 regression 完成（既存順序風險）

兩版 helper 都先寫 `imap-v32-resume2-stage-final.json`／印 `STAGING_COMPLETE`，再跑 regressions。regression 若失敗，前述 PASS 檔仍存在。這不是 resume4 新引入的放寬，但最終 runtime closure 必須核對 regressions exit 0、最後 progress 與 `AUTHORIZED_ACCEPTANCE_STEPS_COMPLETE`，不可只看 stage-final status。

## 證據邊界

- matrix-checkpoint（2026-10-10(Sat) 19:30:05 UTC）記錄 local 兩輪各 543 cases/540 matrix、58797 checks、0 FAIL，fingerprint 同為 `cf2d4d22f17c0c6d3cccc3b29df1caacf0ebfb8289ca469d1f6146e11caa5895`。這是 receipt 摘錄，未提供兩份完整 results bytes 供本 worker 重算。
- HTTPS 第一輪同樣 540 matrix＋3 **LOCAL_FAULT_PROBE**、58797 checks、0 FAIL，results SHA `985fc5e96526daba58a2d3e53a7aeaf03f9d64a292c8ecc39276522e38db9b31`；不能描述成 543 組全部遠端測試。第二輪、current early/full、regressions 明示 PENDING。
- candidate readback 記錄 28 檔、tar SHA `fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`；歷史 renderer readback 的六檔 SHA 與 candidate／checkpoint 對應值一致。這只證明本包記錄彼此一致，不是本 worker 重新讀 tar／renderer bytes，也不是新遠端 visual review。
- N63 稱未操作正式、未刪共用 cache、未 commit/push；本 worker 沒有 live filesystem／VM 查證能力，僅引述。沒有外部行情查詢，也未手算時間戳。

## 本次讀取檔案 SHA256

以下為 task_read 回傳的檔案 SHA，不是手算或自行執行 hash：

| 路徑 | SHA256 |
| --- | --- |
| `.tmp/imap-v32-review/resume2-staging-matrix-resume.py` | `2255fac7cd645f62bca07f0d70445b9535b17090dd4aefb5e39ad918a872cdfd` |
| `.tmp/imap-v32-review/resume4-staging-matrix-resume.py` | `550da95addb9a0a19efa6838f3b0760d32f41624f7306e29ac013be07d7d66a7` |
| `scripts/imap/e2e/run.mjs` | `a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a` |
| `scripts/imap/e2e/workers.mjs` | `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388` |
| `scripts/imap/e2e/audit-results.mjs` | `903411dcd20433fbb06bfb6ba6d7c9138faa7d643e86b72acbb8c54e0c7cc287` |
| `.tmp/imap-v32-resume3-candidate-readback.json` | `6628c4a62f35ba8ccd6d9a6c47f727a008b5aa666e0116bc929697b7b0802562` |
| `.tmp/imap-v32-resume3-claude-visual-source-readback.json` | `696fd364eda127eadcf2a0bc7bb50d57ed19d73c640882d3fde8e675690d8a30` |
| `.tmp/imap-v32-resume3-page-cap-restart.json` | `82341a88caec218c2df3640c2f68d31b28004903abda91c56ec55123f513431d` |
| `.tmp/imap-v32-review/resume4-provenance-review/matrix-checkpoint.json` | `4524b5ed8e3b4173bb2687873dbf3e9f96868a2b45685d29435f61eaa3c37974` |
| `.tmp/imap-v32-review/resume4-provenance-review/native-steps-snapshot.json` | `dace1e665f1151fe994011d46ce3239c33a1946be1dcf67c9b455b474cb543df` |
| `.tmp/imap-v32-review/resume4-provenance-review/N63.md` | `812016d6be7662144418373327bc1caea3770268876a7dc9583c9c9303e9bb02` |

## 建議主責驗收（待既有完整矩陣結束，不另啟 browser／helper）

```sh
sha256sum .tmp/imap-v32-review/resume{2,4}-staging-matrix-resume.py scripts/imap/e2e/{run,workers,audit-results}.mjs
node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-resume2-staging-full .tmp/imap-v32-resume4-staging-dimensions-readback.json
```

核對三份 matrix receipt 的兩輪 case 數、0 FAIL、相同 fingerprints，逐檔重算 results/source SHA；核對 fresh/final native JSON 比較及原 log SHA、partial 封存讀回收據、最終 regressions exit 0。現行 helper 已會呼叫 `.tmp/imap-v32-review/resume2-regressions.py`，不要並行重跑；只有既有流程未執行且主責確認不衝突時，才另跑 `python3 .tmp/imap-v32-review/resume2-regressions.py`。舊 context log 缺件仍須在最終報告明示，不能由任何新驗收命令補成歷史原件。
