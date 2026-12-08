# P4 瀏覽器驗收省時：Codex 第 1 輪量測與可行性

日期：2026-10-15(Thu)。**建議先做完整指紋／來源綁定＋時間觀測，再試兩引擎並行；不以 user cgroup 取代資源准入，不先刪第二輪或縮寬度。** 這輪是討論與開發機小量實驗，沒有變更發版政策、harness 原件、排程或 CI 控制程式。

## 1. 時間分解：哪些有實測，哪些原件沒有記

完整讀過 [Claude 提案](2026-10-15-browser-validation-r1-claude.md) 與 P1 回覆 `/home/chenkuichen/app/test/.tmp/ci-free-research/p1-reply-to-p4-20261015.md`。physical cwd 為 P4；metadata instance/name 為 jcv-code-dev；共用環境 revision 30 check PASS。

查證來源工作樹：`/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；v3.4：`/mnt/data/worktrees/jcv-courses-v34`。graph 的 e2e subtree excluded，且兩工作樹不在該 index，結構結論均回讀原碼。

| 已保存的實跑 | 矩陣／注入 suites，含兩輪 | wall time | 結果 |
| --- | ---: | ---: | --- |
| v3.2 已接受的本機完整矩陣 | 540×2＋3×2 | 10,960 秒（182.7 分） | 每輪 58,797 checks，0 FAIL，完整 JSON 相同 |
| 2026-10-14(Wed) 夜間 current early | 30×2 | 1,127 秒（18.8 分） | 0 FAIL，兩輪相同 |
| 同夜 current full | 30×2 | 1,021 秒（17.0 分） | 同上 |
| 同夜 HTTPS fixtures 子集 | 36×2 | 1,231 秒（20.5 分） | 同上 |
| 同夜三組合計 | 192 cases | 3,379 秒（56.3 分） | 未含雲端前置、部署／回滾與關機 |

**10/14 夜間收據不是新跑 540×2。** 找到的完整本機基線是 v3.2；該基線沒有 per-case observations，log 也沒有逐 case 時間，無法追補完整 18 fixtures 各自耗時。不能把遠端 192 組的分解冒充完整 1,080 組；也不能據此認定 v3.3 的所有重驗都屬浪費。此處不改既有驗收結論。

以下均是同夜 192 cases 的 observation 區間，單位為「每 case 秒數」；頁面有並行，累加值不等於 wall time。

| 引擎 | cases | 平均 | p50 | p95 | 累計 case-seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chromium | 64 | 19.86 | 18.69 | 33.69 | 1,270.9 |
| Firefox | 64 | 24.33 | 24.50 | 27.87 | 1,557.1 |
| WebKit | 64 | 22.18 | 21.09 | 41.50 | 1,419.6 |

| fixture | cases | 平均秒 | p95 秒 |
| --- | ---: | ---: | ---: |
| target（early／full 混合） | 120 | 22.87 | 31.84 |
| all-negative | 18 | 19.29 | 27.89 |
| heat-8 | 18 | 20.49 | 26.67 |
| null-value | 18 | 20.38 | 26.74 |
| tie | 18 | 23.35 | 45.11 |

| 寬度 px | 320 | 375 | 390 | 414 | 768 | 1024 | 1280 | 1440 | 1920 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cases | 12 | 12 | 72 | 12 | 12 | 12 | 36 | 12 | 12 |
| 平均秒 | 22.53 | 22.61 | 20.35 | 22.73 | 22.95 | 23.33 | 23.27 | 23.07 | 24.85 |

390 包含 normal／reduced-motion；各寬度 fixture 組成不同，不能據此排序寬度成本。現行是 **9 個寬度＋390 reduced-motion**，不是 10 個不同寬度。

| observation phase | 累計 case-seconds | 比例 |
| --- | ---: | ---: |
| setup＋goto＋status | 139.5 | 3.3% |
| initial-settle | 23.6 | 0.6% |
| reveal（含互動期間再 reveal） | 575.8 | 13.6% |
| geometry-and-interactions | 3,426.3 | 80.7% |
| 最終 capture | 82.5 | 1.9% |

**靜態 vs 互動的精確比例：現有原件無法分開。** `checks.mjs` 先 geometry，再查詢、重播、鍵盤；`v32-checks.mjs`／`new-discoveries.mjs` 又交錯靜態讀值與互動，telemetry 共用同一 phase。不能把 80.7% 全算互動。最終 capture 只占約 1.9%，也未涵蓋所有內部工作，不支持「少拍截圖就省一半」。

三組 observation 的時間聯集共 2,383.0 秒；另 996.1 秒（29.5% wall）在觀測區間外，包含准入等待、context/browser 建立／關閉及輸出，**不能全算排隊**。下一步加明確 spans 才能量化每一項；完整統計與原件 SHA 見 [historical-timing.json](evidence/2026-10-15-browser-validation-r1/historical-timing.json)、[full-baseline.json](evidence/2026-10-15-browser-validation-r1/full-baseline.json)。

## 2. 頁面輸出指紋：可行，但沿用的是有條件的既有證據

用 v3.3 同一套 fixture generator／同一份凍結輸入，替換 v3.2／v3.3／v3.4 renderer；每版 18 fixtures，各產生兩次。v3.2 renderer/lib/schema 只從已接受 exact tar 擷取到本輪 scratch，tar SHA `fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`，沒有安裝套件或更改原件。

| renderer | 每版 18 fixtures，兩次全部檔案 bytes | 所有 fixtures 的輸出集合 SHA256 |
| --- | --- | --- |
| v3.2 | 全相同 | `f257434ad0a32ecccaa5bac2dff329860e040911bd8a963e1b76d81d63620b41` |
| v3.3 | 全相同，亦與 v3.2 相同 | 同上 |
| v3.4 | 兩次相同，與 v3.3 不同 | `6d43016aba80e7b500e925e4d20ab9348a6440c0a65e056b8fa5fa0b2053072c` |

逐 fixture hashes：[fingerprints.json](evidence/2026-10-15-browser-validation-r1/fingerprints.json)。v3.3／v3.4 fixture generator 與 18 份直接輸入檔逐檔一致，見 [fixture-inputs.json](evidence/2026-10-15-browser-validation-r1/fixture-inputs.json)。這是固定輸入的兩次實測，不是對所有未來輸入的決定性證明。

建議分成兩份 manifest：

- **瀏覽器實際輸入**：每個 fixture 的 `index.html`（已內嵌 CSS／JS）、`packet.json`、`data/stocks.json`、`release.json`、站層 `status.json`、Inter 字型與其完整資產清單；檔名、bytes、SHA 都納入，新增／刪除檔案也使 key 改變。不去除日期、releaseId 等「看似噪音」欄位。目前 v3 由自有 SVG client 呈現，這條路徑沒有外載 vendor JS；未來有引用就納入，不能只列固定舊清單。
- **沿用資格**：完整 renderer/import 與 fixture 產生鏈來源、測試 harness／斷言／fault suite、lockfile、Node、Playwright＋瀏覽器 build、OS image／系統字型與 fallback、locale/timezone、viewport/mobile/touch/reduced-motion／clock 設定、route/header/auth 契約與既有完整 PASS 收據 SHA。來源或環境不明／漂移、baseline 未全綠或 coverage 不足，一律不沿用。

這比只 hash 27 個 renderer 檔嚴格：renderer 相同但 packet/status/字型/瀏覽器不同仍可能變；固定 fixtures 相同也不證明 pipeline 對真實新輸入行為相同。pipeline 變動仍跑其單元／整合測試與候選實際 payload 煙霧、遠端 current／故障契約。

**v3.2→v3.3 的頁面指紋相同，並不足以直接核准沿用舊完整收據。** v3.3 的 `run.mjs`／`checks.mjs`／observation 等 harness 曾變更，必須另列 delta 驗證或建立新基線；本輪不追溯宣布那次重驗可省。

收據應記 `REUSED_BASELINE`、baseline SHA、沿用條件與本次實跑 coverage；沿用的 540 組不可計入本次實跑數。相同 bytes 不能改寫成「瀏覽器行為不可能不同」。

## 3. cgroup：設定可寫，不等於 CPU 保留或固定互動延遲

開發機為 cgroup v2。`systemd-run --user --scope -p CPUWeight=1000` 的 `cpu.weight` 實讀為 1000；WebKit 的 MiniBrowser／WebProcess 確實在該 scope，nice 均為 19。原 shell 在 `session-66.scope`，user scope 在 `user@1001.service/app.slice`，兩者還有不同上層排程邊界。

`AllowedCPUs=0-3` 指令回成功，但 scope 無 `cpuset.cpus*`，`sched_getaffinity` 仍為 0–11；user 層可用 controllers 只有 cpu/memory/pids，cpuset 未向下開啟。**目前不能宣稱綁核成功。** 實讀見 [cgroup-probe.json](evidence/2026-10-15-browser-validation-r1/cgroup-probe.json)、[cgroup-child-processes.json](evidence/2026-10-15-browser-validation-r1/cgroup-child-processes.json)。本輪沒有改 system/user slices 或其他工作的 affinity。

小量實驗在 2026-10-15(Thu) 約18:21–18:29完成，離00:30截止尚遠；全程nice（實際browser nice=19），僅loopback封存資料。原計畫ABBA，A1觸及180秒上限後保留partial並終止；之後完成B1→A2，未冒稱完成ABBA，也未另外造高負載。沒有fault suites／reduced-motion／完整矩陣，不計入發布驗收。

| 組別 | scope | 同樣full／long-name ×375／1280 | 耗時／FAIL | 開始→結束 load1 |
| --- | --- | --- | --- | --- |
| A1 | 原session、無新增cgroup | 3組完成，第4組未完成 | 185.1秒含清理，2項FAIL，外層期限exit124 | 11.76→26.24（finally快照；case未完成） |
| B1 | user scope，CPUWeight=1000 | 4組完成 | 90.8秒（含啟動程序），0 FAIL | 16.80→9.46 |
| A2 | 原session、無新增cgroup | 4組完成 | 89.4秒（同口徑），0 FAIL | 9.46→7.76 |

B1比A2慢約1.6%，**沒有證明CPUWeight帶來穩定加速**。A1的full 375/1280為35.0/40.7秒，B1為20.8/23.5秒，A2又為20.9/22.6秒；自然負載與順序已足以混淆因果。A1失敗為`keyboard.tab-focus`、`B1.near-points-readout`，第4組未完成；不重試洗掉失敗，也不判產品回歸。單次加權scope CPU用量增量約288.5 CPU秒／89.8秒wall，約3.21顆核平均用量，僅證這段取得CPU；它不是保留額度。原件索引、逐case耗時、失敗證據與斷言間隔見 [webkit-experiment.json](evidence/2026-10-15-browser-validation-r1/webkit-experiment.json)。

CPUWeight 只在階層內按競爭分配比例，受上層資源限制；AllowedCPUs 即使生效，也只限制本組可用核，未排除其他工作使用同核。[Linux cgroup v2 官方文件](https://docs.kernel.org/admin-guide/cgroup-v2.html) 說明此階層與比例機制；需要排他性還得另設有效 CPU partition，屬整台機器資源政策變更。

因此不支持把准入直接換成「已取得 CPU 累計秒數」：I/O 等待、event loop 延遲、搶占／PSI、虛擬機 steal、字型／compositor 都能拖慢互動，累計 CPU 時間無法保證原 3 秒門檻。cgroup 可增加隔離與觀測，是否能取代全機 load gate 要另做受控校準；本輪保持既有發版門檻。

## 4. 對五招表態與 harness 改動範圍

| 提案 | 表態 | 必要改動／原因 | 估時（工程估計，含定向驗證） |
| --- | --- | --- | --- |
| 1 指紋沿用 | 優先做，有條件同意 | 新增指紋／資格 manifest 與 baseline selector，補齊 source closure；`run.mjs` 收據與 `audit-results.mjs` 區分沿用／實跑；缺件 fail closed | 1–2 工作天 |
| 2 user cgroup 保證 CPU | 不採此保證；可作觀測 | wrapper 記 scope、CPU/PSI/throttle、effective affinity；不先換 load gate。若要排他核須環境主責另案 | 觀測 0.5 天；主機政策另估 |
| 3 三引擎並行 | 有條件，先試二引擎 | `run.mjs` engine concurrency／總 page budget、跨 worker abort與清理；`workers.mjs`／tests、receipt及 deterministic merge。先總 pages≤4，不是每引擎各4 | 1–2 工作天 |
| 4 第二輪只重跑互動 | 暫不採為等價驗收 | `checkPage`、`v32Checks`、`newDiscoveries` 混合讀值與動作；須拆 setup／measure／actions／assert、coverage 比較器與mutation驗證。SSR相同不保證第二次字型/layout幾何相同，互動後也要再量幾何 | 2–4 工作天，仍是政策變更 |
| 5 寬度分層 | 暫不刪；先建立風險表 | 真 CSS 斷點為640/641與960，另有≤414 touch分支，並非提案列的裝置寬度。長字換行也會因資料改動而改，不只 CSS 改動才有風險 | 斷點盤點／補樣本 0.5–1 天；縮減另審 |

以上估時有重疊，不應相加當承諾。三引擎並行現行外層 `taskGroup` 預設 concurrency=1；各 engine 已各有 server/browser、每 fixture 內 page concurrency 1–4，沒有必要整套重寫。但若三份 CLI 同時跑，目前各看全機 MemAvailable，可能各接4頁、總共12頁，也缺全域 abort；不能只開三個 shell 就當完成。

以夜間引擎 case-seconds 比例計算，完全無競爭的理論上限是 `4247.6/1557.1 ≈ 2.73×`，不是保證3×，且那是遠端子集的理想模型。完整本機基線已使用2 pages，平行引擎後若同守總page budget，收益更小；本輪未跑全矩陣並行，不能交付「3小時已變1小時」的實測承諾。

P1 的「三引擎拆 job」可用來分段排隊／獨立收據；jcv-ci-1 現行只有一個 P1 lane，同機一次一 job，拆 job 不會變成同時執行。P4 repo 註冊／wake polling、專屬 label、無 P1 cache、瀏覽器版本預裝與預算排程仍屬另案，本輪未動 CI 機，也沒有重新查驗 P1 回覆中的帳單餘額。

## 5. 建議組合、額外省法與交付終點

第一包先做 **觀測＋可審計指紋沿用＋固定成本去重**，約2–3工作天；驗收終點為同版本重算相同、HTML／JS／字型／fixture／status／harness／browser版本任一改動都能使沿用失效，收據不混算coverage，保留原故障 suites／3秒門檻及既有 remote acceptance。v3.4 有實際 HTML/CSS 新增，依目前結論走完整路徑；今晚排程照原門檻，不套本提案。

若資格全相同，建議煙霧先固定 full／early-snapshot／long-name，各320／1280 normal＋390 reduced，三引擎共27組／輪，另3個fault suites；它驗的是新候選接線，不能冒稱新跑完整矩陣。現行 CLI 指定兩寬度仍自動加390 reduced，原提案的18組計數須修正。暫以兩輪共60筆估15–30分鐘，再加既有遠端驗收；這是模型估計，未實跑該組合，不能承諾整體只10分鐘。remote三組本來就實耗56.3分鐘，若維持其政策，仍是明顯下限之一。

另外先省這幾項，比全面降低覆蓋更容易驗證：

- **先等開發端已具備執行資格，再開 staging**；等待不占雲端開機時間。今晚既有排程已設嚴格准入，這是後續控制流程建議，沒有更動它。
- **加 spans 再動最慢項**：明記準入、launch/context、fixture build、geometry、每個互動、keyboard traversal、capture與輸出；目前80.7%混合桶無法支持刪哪一半。小量實驗的 assertion 間隔只能定位疑點，不能冒稱每段純靜態／純互動耗時。
- **預算統一管理**：引擎平行先共用總page上限，再採OS/PSI/事件延遲觀測；不要每個process各自判斷「還有記憶體就再開」。
- **分段保存但嚴格合併**：每個engine／fixture完成就封存source/輸入/clock/環境與結果SHA，續跑時驗一致性、重複／缺case；完整repeatability仍要有兩套完整覆蓋。只重跑失敗是診斷，不能抹除首輪FAIL或取代穩定性證據。
- **測試資產可重用**：沿用已安裝且build匹配的瀏覽器，固定SSR fixture bytes可一次生成後唯讀服務。未量測的套件下載／fixture生成成本不先宣稱能省多少。

第二包才試二引擎並行：小子集成功後跑一次完整同輸入比較，要求總頁上限、0 FAIL、無 orphan、來源收據完整且資源／時間有實益，再決定三引擎。第二輪與寬度縮減留到另輪，以mutation／已知歷史失敗能否抓到作證，不能用「首輪綠」作等價證明。

### 需要本人拍板的事（最多3條）

1. 是否同意以「指紋＋來源／環境資格完全相同」沿用完整基線，並由新煙霧與遠端驗收接續；harness／環境變更不直接沿用。
2. 是否先做上述2–3工作天第一包，續以總pages≤4的二引擎實驗為第二包；本輪先不改兩輪完整性／寬度政策。
3. 第三層完整瀏覽器驗收長期採隔離CI時段或其他資源；若要接入jcv-ci-1，另案核准P4路由、排程公平性與預算，不把現有P1 lane直接當多repo能力。
