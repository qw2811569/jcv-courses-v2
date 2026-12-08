# 產業地圖：pattern language 融入、誠實時程、claude.ai／ChatGPT 何時能參與（JC-86）

**1. 融入：** 產業地圖其實已經有「每個零件各自一道檢查」和「固定可重跑的驗證」，缺的是「整包出貨前再掃一遍」的那一層，11/17 帳本採用失敗與 11/19 接收例外清單對不上，都是這個缺口。本人現在不用動手；我建議 Assistant 下一步開兩張票（候選包出貨前總掃描、歷史官方原件回放測試），第三張（季報季就緒檢查）要在 2 月前開。

**2. 時程：** 「每天穩定發布」最快 11/25 可以說得出口（前提：今天 11/19 的 full 成功、之後不再 STOP），保守要到 12/10 前後；「2027 續期」卡在研究層 12/15 交件與本人 1/4 前簽核，中間幾乎沒有緩衝；「代表公司輪替正式上線」最快 2027 年 3 月初，保守落在 2027 年 6 月到 7 月初（因為既定順序是先跑真影子、拿到收據，本人才做最後 R9 簽核）。本人現在不用動手，但 12/10（U2 staging 期限，見下）和 12/15–1/4 這兩段要先留時間給簽核。

**3. 聊天平台：** claude.ai／ChatGPT 現在可以做「候選研究」與「官方原件整理」，但產出只能走 RS 收件變成 `imap.proposal/v1` 候選，過完確定性檢查與簽核才進產業地圖，不能直接當正本。正式「參與」要等 RS 第一週試點驗收（日期還沒定，因為試點本身還等本人拍板），最早大約 2027 年 1 月中下旬能開始小規模候選研究，穩定常態化保守是 Q1 末到 Q2。本人現在要動手的只有一件：拍板 RS v2 設計 §12 的三件事（RS 那邊的門，不是 P4）。

---

## 0. 範圍、證據與界線

- 本文只寫文件。沒有改程式、測試、`industry-map/`、`industry-map-rotation/`、`.github/`、`CLAUDE.md`、`AGENTS.md`、`migration/`、`package.json`；沒有碰 jcv-self-media（唯讀）、沒有連正式／測試機、沒有跑 `imap:preview`／`imap:live`、沒有讀憑證。正式機原始 pending 資料不寫進文件（OPS-11）。
- 起點：分支 `task/86-pattern-language-claude-ai-chatgpt`，base 為 `9b3e28d`（主線 HEAD，含 JC-85）。共用環境 `shared-context.py check` 回 `PASS`（revision 139）。
- RS-39 的 `research/docs/harness-evolution/pattern-language-fit.md` **目前不存在**（已查 jcv-self-media 工作樹，HEAD `b5c7005`），本文沒有等它；研究層那半不在本文範圍。
- 現況事實（11/19 Assistant 提供，以此為準，本票未自行驗證）：11/18 13:22–13:44 維運部署 JC-62 候選，沿用政策只沿用 2883（2026Q2，至 12/03）；JC-84 候選 `c6095094` 本人已批准部署，OPS-25 預計 11/19 白天部署，11/19 18:30 full 結果未出；Codex 週額度約剩 6%，11/24 重置。
- 「U2 staging 本人期限 12/10」只來自本票 brief，我在 `docs/specs/imap/` 內查無出處（grep `12/10` 無命中）；下文照 brief 引用，並標註未獨立核實。
- 圖索引（codebase-memory）停在 10/8，相關路徑多為 `not_tracked`（JC-83、JC-84 文件已同樣記錄），所以本文逐檔直接讀來源，沒用圖索引推論「沒有呼叫者」。

## 1. 貼文的元素與產業地圖的對照

貼文（Teddy Chen，Pattern Language AI Coding ＝ Knowledge-guided Loop Engineering）的核心是兩樣東西，加上一套施工方式。對照時我用以下六個元素：

| 代號 | 貼文元素 | 白話意思 |
| --- | --- | --- |
| E1 | pattern skill | 把設計知識寫成別人（含 AI）可以直接套用的模式 |
| E2 | frame gate | 每個小單位（frame）自己的固定檢查，過了才算它完成 |
| E3 | aggregate 掃描 | 全部小單位都綠之後，再對整體掃一遍；「每個都綠」不等於「整體真綠」 |
| E4 | 前向參照清除 | 早期先留的空位／待填欄位，等擁有它的單位完成時自動清掉，不靠人記得 |
| E5 | phase 相依 | 依相依順序分階段，前一階段綠才開下一階段 |
| E6 | 長跑 orchestrator | 一個精簡總指揮連跑多個 agent（貼文是 8h40m、25 個 frame） |

### 1.1 現有「確定性檢查」逐項對應

下表路徑縮寫：`I/` ＝ `lecture/新手投資講座/industry-map/`；`R/` ＝ `lecture/新手投資講座/industry-map-rotation/`；`S/` ＝ `scripts/imap/`。

| 現有項目（證據） | 它檢查什麼 | 對應元素 | 評語 |
| --- | --- | --- | --- |
| 規格 §7 的 G-CAL-01、G-DATA-01～05、G-ENG-01～03、G-DIFF-01、G-DET-01、G-REND-01～04、G-PROV-01、G-PUB-01（`docs/specs/2026-10-08-industry-map-autoupdate.md` §7；實作散在 `I/pipeline/assemble.mjs`、`publish.mjs`、`baseline-admission.mjs`） | 每日一次發布內，行情、日曆、引擎、簽核、差異、渲染、發布 | E2 | 本來就是「全部 fail-closed」的 frame gate；規格要求每個閘門有「故意弄壞」測試 |
| STOP 收據診斷（JC-52：`I/pipeline/stop-detail.mjs`、`stop-checks.mjs`；`docs/specs/imap/2026-11-15-stop-receipts.md`） | 失敗時留下 gate、C01–C15 分組、受影響股票 | E2 的可觀測性 | 讓失敗能被定位；JC-83 因此才能在 11/18 對到 `G-CAL-01: response body unavailable` |
| JC-60 沿用政策綁定：`I/pipeline/filing-carry-policy.mjs:11–16` 列 17 個檔，`filingPolicyBindings()`（:19–22）算 `implementationSha256` | 已安裝的沿用政策只對「當時那 17 個檔的 bytes」有效，任何一檔改動即失效、地圖回 STOP | E2＋E5（用位元組鎖住前一階段） | 這是最強的一種 frame gate，也是最大的施工限制（見 §1.4 風險） |
| U0 位元組鎖：`R/test/fixtures/legacy-bytes.json.gz`，由 `R/test/legacy-fixtures.mjs` 在每個輪替測試重放 | 新根的任何改動不得讓舊流程的輸出差一個位元組 | E2＋E3 | 這其實是「小型 aggregate 掃描」：每個新單位測試都順便重驗舊整體 |
| 輪替 U0–U8 的合成接線與整包重啟測試：`R/test/rotation-restart.test.mjs`（真子程序 SIGKILL）、`rotation-run.test.mjs`、`rotation-shadow.test.mjs`（`2026-11-18-rotation-u8-handoff.md` 表） | 跨單位整合：提交、重試、鎖競爭、監看 | E3 | 輪替線做得好的地方：U8 是明確的整合單位 |
| U8 工程閉包 manifest：`2026-11-18-rotation-u8-closure.json` ＋ `rotation/engineering-manifest.mjs --verify` | 逐檔 SHA256 與 `closureSha256` | E2 | 用清單綁住「簽的是哪一包」 |
| Q7-B／R9 簽核草稿 JSON（`2026-11-18-q7b-r9-signing-draft.json`，`null` 代表未提供） | 待填欄位全部明列，簽空白不行 | E4 | 這就是「前向參照」：草稿欄位是空位，等 RS／本人交原件才填；目前沒有程式掃描「簽核前 null 必須為 0」 |
| 2027 兩步採用工具與測試（`I/test/adoption-2027*.test.mjs`、`2026-11-22-2027-adoption-chain.md`） | 歷史合法性、逐欄 diff、approval／review 綁定、G-ENG-01～03、G-DIFF-01 | E2＋E5 | 兩步順序本身就是 phase 相依 |
| `S/verify-offline-candidates.py` | 逐檔核候選包：JC-84 文件記錄「21 份採用相依、120 份 runtime Git blobs、253 個 mainline 字面相對 import」通過（`2026-11-19-next-deploy-candidate.md`「本輪實跑與驗收邊界」） | E3 | 這是最接近「整包可執行閉包掃描」的東西，但**目前由各票手動跑、不在 CI** |
| `S/release_bundle_dependencies.py`＋`S/test-release-bundle-dependencies.py`；CI 已接（`.github/workflows/p4-ci.yml` 步驟「Run offline release bundle dependency tests」，JC-85） | 採用祖先鏈與簽核原件是否都進包 | E3 | JC-85 把它接進 CI；但它驗的是「依賴清單函式」，不是「真的解開候選包去執行」 |
| `S/release-bundle-adoption-probe.mjs` | 把候選 tar 解開到乾淨 root，再跑採用探針（JC-84 用它證明舊包 ENOENT、新包 PASS） | E3 | 同上，手動執行 |
| `S/test-deploy-scope.py`（載入 `S/imap-admin` 副本，驗路徑穿越／symlink／錯 SHA 等邊界） | 維運接收程式的信任邊界 | E2 | 測的是 P4 repo 內的副本，不是維運真正安裝的 helper（`2026-11-19-next-deploy-candidate.md` 明寫：指定的 jcv-ops `control.py` 讀不到） |
| `npm run check:frozen`（`scripts/check-frozen-inputs.mjs`；`migration/frozen-inputs.json`） | 凍結研究副本沒有漂移、沒有多檔 | E2 | 與 pattern language 無直接關係，但是同類「固定可重跑」檢查 |
| CI `p4-ci.yml`：`quick-checks`（`npm test`）＋`imap-tests`（`npm run test:imap`、monitor 測試、monitor 套件、bundle 相依測試、歷史收據前後 `git diff --exit-code`） | 每個 PR 同 HEAD 的離線測試 | E2 的執行殼；`imap-tests` 只在 IMAP 相關路徑有變動時跑 | 沒有任何一步對「候選包整體」下結論 |

### 1.2 現有 pattern language：寫成了什麼、還在人腦裡什麼

**已寫成可套用模式（E1）：**

| 模式 | 寫在哪 | 是否被確定性檢查綁住 |
| --- | --- | --- |
| 簽核＝可回溯程序控制：每個改動欄位對一筆提案、`requiredRole`、bytes SHA 綁定；Claude 不簽自己寫的判斷；本人專屬項目只能 owner-ruling | 規格 §4.5（IMAP-R003） | 是：G-ENG-02 |
| 全部 gate fail-closed；每個 gate 有故意弄壞的測試 | 規格 §7 末段 | 是（測試），但「每個 gate 都有負件」本身沒有掃描器檢查 |
| 保留舊行為位元組不變：新元件放並列新根、不碰舊根（公開閉包遞迴掃目錄，新增檔就會改 codeClosure） | 輪替計畫「核對後增加的施工限制」1～5（`2026-11-17-rotation-engineering-plan.md:34–` 起） | 是：U0 golden＋JC-60 綁定 |
| 舊量測規則指紋：`ranking.mjs`／`recompute.mjs` 一改，舊預測變 unsupported_rule；新版放 `recompute-2027.mjs` | 同上限制 2；`2026-11-22-2027-adoption-chain.md`「本票驗證與界線」 | 是：ledger 規則 SHA 測試 |
| SHA256／canonical JSON／manifest 引用但不自我引用（簽核收據引用 manifest，不寫回） | Q7-B／R9 草稿、U8 handoff | 部分：`engineering-manifest.mjs --verify` |
| 合成資料一律標 `TEST/SYNTHETIC`，正式路徑在開檔前拒絕 | 輪替各 brief、`R/test/*-fixtures.mjs` | 是：正式政策被 `rotation/run.mjs` 拒收 |
| 診斷先重現再修（先寫失敗測試、保留失敗輸出） | JC-83、JC-71、JC-59 文件寫法 | 否：靠 brief 要求與 reviewer |
| 白話報告格式、Herdr 任務規則、私有邊界、遊戲契約 | `CLAUDE.md`（P4 repo） | 部分（`check:frozen`、`test:games`） |

**只存在聊天或人腦（沒有成文模式或沒有檢查）：**

1. **「一個候選包要過哪些整體檢查才能交維運」的清單。** 現在分散在 JC-71／75／76／83／84 各自的文件與 brief 裡，每張票手動重組一次。
2. **維運接收規則（`imap-admin` 實際安裝版與 `EXTRA_PATHS`）。** 在 jcv-ops 不在本 repo；P4 這邊只有副本，兩邊沒有一致性檢查。
3. **「官方資料格式長什麼樣」的知識。** JC-83 手動盤了 1,658 個 JSON／gzip 並找到 16 張收盤表（`2026-11-18-post-deploy-stop-diagnosis.md`「來源與證據範圍」），輸出放 `.tmp/jc83-proof/`，**沒有成為常駐測試**。
4. **每個申報季要預先確認什麼（法定期限、特殊類別、年報）。** 只在 JC-60 啟用文件的操作步驟裡，沒有「季前就緒」檢查。
5. **誰該收到什麼警示、什麼叫「穩定」。** 沒有明文定義（本文 §3 提案一個定義，須本人／Assistant 確認）。
6. **「簽核前 null 必須歸零」。** Q7-B／R9 草稿有 `null`，但沒有一個程式在簽核前拒絕仍有 null 的 manifest。

### 1.3 用過去事故檢驗：是「frame 綠、aggregate 漏」嗎？

| 事故 | 判斷 | 理由與證據 |
| --- | --- | --- |
| **A. 11/14 起三家（6781、2327、2883）財報缺件，整版 STOP；JC-60 止血** | **不是**。是設計缺口（沒有「申報期內缺件」的處理政策）＋外部資料時序 | gate 沒壞，fail-closed 照規格擋下。JC-60 的解法是新增有期限的政策。每個申報季都會再發生，所以屬「季節性可預期」，不是「掃不到」。`I/pipeline/filing-carry-policy.mjs:27` 目前只接受 03-31／06-30／09-30 季末，年報（12-31 期末）直接 `quarter unsupported`；下一個年報申報期限在 2027-03-31，見提案 P3 |
| **B. 11/17 起帳本採用每天失敗（`adoption-retry` ENOENT）** | **是，典型的「frame 綠、aggregate 漏」**，加上「測試環境與出貨環境不同」 | 根因是部署包少 8 個採用祖先鏈檔（`2026-11-18-runtime-adoption-bundle-closure.md`「相依與收錄盤點」表：OPS-24 缺件欄 8 個「是」）。每個單元測試都在完整 checkout 跑、都綠；打包規則排除 `/test/`（`2026-11-17-ledger-adoption-retry-diagnosis.md`「為何優先懷疑末端祖先缺檔」引 `build-v3-release-bundle.py:24–26`、`verify-v3-release-bundle.py:18–19`），而 `ledger/registration.mjs:19–24` 的 `approvalEvidence` 沿 `basedOn` 一路讀到 `test/fixtures/legacy-929-assembled-input.json`。缺的就是「把包解開、乾淨環境真的跑一次」的掃描。另外一層問題：retry 把例外吞掉，日報看不到原因（JC-71 補了原因碼）。JC-75 補收錄、JC-85 才把相依測試接進 CI |
| **C1. 11/18 部署後早版 G-DATA-05（2344 的漲跌符號 `X`）** | **部分是**：gate 本身的盲點，不是整合漏掃 | 官方表的 `X`（不比價）早已存在於歷史原件（10/27、10/30 fixture；archive 的 `twse-20260916.json` 內 2330 就是 `X`），但沒有任何測試拿「所有已存歷史原件」去跑解析器，所以 `early-market.mjs:39`（基準行號，見診斷文件）對 `X` 一律拋例外沒被預先抓到。性質比較接近貼文所說的「修 gate 本身的盲點」：補的是語料回放，不是再加假測試 |
| **C2. 11/18 full G-CAL-01：`response body unavailable`** | **不是**。外部／網路暫時性失敗，加上沒有重試 | 一份官方來源拿不到 body。JC-83 加了官方 GET 有限重試與安全原因分類（`I/pipeline/early-market.mjs`、`market-ingest.mjs`）。這是「環境不可靠」，不是 frame 與 aggregate 的差距；是否真的消失要等自然排程收據 |
| **D. JC-62 部署時正式接收門擋 `ledger/recompute-2027.mjs`；JC-84 又要新增例外** | **是，但跨的是「repo／維運」邊界，不是 repo 內的 frame** | P4 repo 與 jcv-ops 各有一份接收規則，沒有跨邊界一致性掃描。JC-84 只能手動執行 `imap-admin` 的純函式算出 27 件原生拒收（`2026-11-19-next-deploy-candidate.md`「正式接收例外：完整盤點」），而且指定的 `control.py` 讀不到，所以「最終拒收集合」算不出來。這 27 件是「本 repo 能算的下限」，真正結果仍待維運 |

小結：四件事故裡，B 與 D 是貼文講的那種「整體漏掃」；C1 是 gate 盲點（用語料回放補）；A、C2 是別種問題（政策缺口、外部環境），硬套 pattern language 反而會誤導優先順序。

### 1.4 融入提案（依價值排序）

成本欄的「額度」是粗估：S＝小（約半天工作量、單檔）、M＝中（1–2 天）、L＝大。**Codex 額度 11/24 前只剩約 6%**，所以除了緊急修復，下列工程票的實作建議 11/24 之後開；11/24 前只做「寫票、定驗收」。

**所有提案的共同硬限制**：不得修改 `filing-carry-policy.mjs:11–16` 列的 17 個檔（`pipeline/filing-carry-policy.mjs`、`filings.mjs`、`assemble.mjs`、`run-live.mjs`、兩 schema、`assembled-v1`／`packet-v1` schema、`lib/core-data.mjs`、`snapshot-validation.mjs`、`pipeline/raw-store.mjs`、`lib/packet-validation.mjs`、`packet-projector.mjs`、`render/page-v2.css`、`page-v3.mjs`、`page-v3.css`、`ledger/accepted-snapshot.mjs`）。改任何一個，已安裝的沿用政策 `implementationSha256` 失效，地圖回 STOP（輪替計畫限制 1；JC-84 保護檔指紋 `c7c194e7…`）。下列提案**全部只新增檔案或改 `scripts/imap/`、`.github/`、docs**，不碰這 17 檔。注意：新增位於 `I/` 內的模組或 schema 會改公開閉包 codeClosure（輪替計畫限制 5），所以新檢查放 `scripts/imap/` 或 `R/`，不放 `I/pipeline/`。

| # | 提案 | 改哪裡 | 驗收（可重跑的確定性檢查） | 成本與依賴 | 風險 | 建議 |
| --- | --- | --- | --- | --- | --- | --- |
| **P1** | **候選包出貨前總掃描（aggregate 掃描）**：一個指令把現在各票手動拼的檢查串成一份 JSON 收據：①候選 tar 解開到乾淨 root 做 import 閉包與採用探針；②17 檔 `implementationSha256` 與已部署包逐檔相同；③`verify-offline-candidates.py` 結果；④用 `imap-admin` 規則算出的接收拒收清單（見 P2）；⑤相對舊包的差集表 | 新增 `scripts/imap/preflight-candidate.*`（組合現有 `build-deploy-candidates.py`、`verify-offline-candidates.py`、`release-bundle-adoption-probe.mjs`）；CI 加一步只跑不需要固定輸入 tar 的部分 | ①②③④⑤各自有正件與故意弄壞的負件（拿掉一個祖先檔、改一個保護檔 byte，必須紅）；收據 SHA 可重算 | M。**待確認**：builder 依賴放在 `~/.local/share/jcv-imap-candidates-20261116/` 的固定輸入 tar（`--base-tar`、`--comparison-tar` 等），這些在 CI 不存在，所以 CI 版只能做「從 git HEAD 自給」的子集；完整版仍在開發機跑。需要維運：無（純 repo 端）。需要本人：無 | 低。風險是做成又一個沒人跑的腳本，所以驗收要求「CI 有一步、開發機有一行指令、brief 模板引用它」 | **下一步開票（第一優先）** |
| **P2** | **接收例外清單跨邊界一致性**：把「候選 manifest ＋ 原生接收規則 → 拒收清單」變成產生的檔案（含路徑＋SHA），維運端用同一份格式比對自己的 `EXTRA_PATHS` | `scripts/imap/` 新腳本，輸出到 proof 而非 repo；維運側（jcv-ops）由維運票接收這份清單並回讀 | 同一 manifest 產生的清單 byte-for-byte 可重算；維運回讀的 `EXTRA_PATHS` 對清單逐條「接受／拒收」，缺一條即紅；錯 SHA、相鄰路徑負件沿用 `test-deploy-scope.py` | S（repo）＋維運 M。**需要維運**：提供真正 `control.py`／helper 讀回方式（JC-84 已指出讀不到）。本人：無 | 低；但在維運回應前，結論只能是「下限」而不是通過 | 併入 P1 開票；維運部分另派 OPS 票 |
| **P3** | **申報季就緒檢查（含年報空缺）**：每個申報截止前 N 天，確定性檢查「政策檔、日曆、類別、期末是否被 `carryDeadline` 支援」，並列出下一個季節會 STOP 的缺口。已知缺口：`filing-carry-policy.mjs:27` 不接受年報期末（12-31），2027-03-31 年報、2027-05-15 Q1 都會遇到 | 新增 `scripts/imap/season-readiness.*`（不改 17 檔）；若需要新沿用政策版本則是**新政策**，另走簽核與維運安裝，不在原檔上改 | 給定一個「未來日期」，腳本輸出各股／類別的法定期限與 `carryDeadline` 結果，不支援的期末回 `UNSUPPORTED`；正負件含 03-31／06-30／09-30／12-31 | S 做檢查；若要新增年報政策是 L（動到綁定檔，必須先由 Assistant 決定怎麼做，因為「原地改 `filing-carry-policy.mjs`」會讓已安裝政策失效）。依賴：本人對年報期限政策的新簽核；維運安裝 | 高：這是唯一一個可能再次造成「整版 STOP」的已知季節性缺口。**我沒有驗證年報缺件現在是否會觸發 STOP**（取決於管線是否需要年報資料），所以先做檢查腳本把事實查清楚 | **2 月前必須開票**（建議 11/24 後第一批；腳本部分便宜） |
| **P4** | **官方原件語料回放（補 gate 盲點）**：把 JC-83 手動盤點變成常駐測試：對所有已存歷史官方原件（`I/test/fixtures/gdata03-prod`、`I/archive` 內已存表）逐張跑官方表解析器，任何「關鍵 21 股出現解析為 null」都紅 | 新增 `I/test/` 內測試檔（測試目錄被打包排除，不改公開閉包）；archive 只讀 | 回放結果與 JC-83 盤點一致（16 張有資料表、`X` 與 TPEx `除息`／`除權` 的處理落在預期分支）；新增一張原件就自動納入 | S–M。額度小；不需維運、不需本人 | 低。注意不得為了過測試修改 archive 原件 | **下一步開票（第二優先）** |
| **P5** | **前向參照清除掃描（E4）**：Q7-B／R9 簽核附件 JSON 的 `null`／pending 欄位建立機讀「簽核前閘門」：stage＝sign 時任何 `null` 即紅；每個欄位標示由哪個 frame（RS 逐股研究、OPS、本人）擁有，frame 完成時對應欄位才能填 | `docs/specs/imap/` 內新增檢查腳本＋讀既有 `2026-11-18-q7b-r9-signing-draft.json`；不改簽核 JSON 本身 | 對現有草稿跑應回「N 個 null、擁有者分布」；填滿的合成樣本回綠；正式簽核前自動擋 | S。不依賴任何人 | 低 | 排在 R9 準備開始前（約 12 月中）；現在不急 |
| **P6** | **pattern 目錄（E1 的索引）**：一份 `docs/specs/imap/PATTERNS.md`，把上面 §1.2 左欄的模式各列「一句話規則、對應檢查（檔案／測試名）、違反時的事故」，讓 brief 只引用條目 | 只新增 docs；`CLAUDE.md` 不改（改它要走 reflect／本人看過） | 每條 pattern 都有一個可執行的檢查指令或明寫「尚無檢查」；CI 不需要 | S；Claude 或 Codex 都可 | 低；風險是變成沒人維護的第二份文件，所以只放索引與連結，不複製規則內文 | 可順手做，不急 |
| **P7** | **多 agent 長跑 orchestrator（E6）** | 暫不做 | — | L；額度不夠（Codex 6%）；而且先決條件（P1、P4 的 frame gate 與 aggregate 掃描）還沒備齊 | 在 aggregate 掃描缺位時，長跑只會把「各 frame 綠但整體漏」的風險放大 | **暫不開票**；P1、P4 完成後再評估（例如 2027 兩步採用第二段、輪替 U 系列後續） |

建議先開：**P1（含 P2 的 repo 端）、P4**；**P3 的檢查腳本**要排在 2 月前；P5、P6 順手。

## 2. 誠實時程

### 2.1 前提與計時方式

- 日期一律 Asia/Taipei。11/19 是星期四；2027-01-04 是星期一（2027 年第一個交易日）。
- **Codex 額度**：11/24 重置前只剩約 6%，意思是 11/24 前能開的「實作」工程量很有限（Claude 這側依 `memory` 的 token 省用規則只派工／決策／複審）。我把每級的最早日期都假設「11/24 前只處理緊急修復與簽核準備，不開新的實作票」。
- 「**穩定**」我先給一個提案定義，請 Assistant／本人確認：自然排程連續 5 個交易日 full 為 `LOCAL_PUBLISHED`、早版／full 都沒有 STOP；若 STOP，必須有清楚原因碼、並在下一個交易日自動恢復。這是本文的工作定義，不是既有規則。

### 2.2 L1 正式機每天穩定發布

| 項目 | 內容 |
| --- | --- |
| 已完成（證據） | JC-60 沿用政策已實作並安裝（`2026-11-17-filing-carry-activation.md`）；JC-62 候選 11/18 13:22–13:44 部署（Assistant 提供）；JC-71 原因碼、JC-75 祖先鏈收錄、JC-83 `X`＋官方 GET 重試、JC-85 CI 接相依測試；JC-84 候選 `c6095094…801f` 離線驗證 `PASS_OFFLINE_BYTES_ONLY`（`2026-11-19-next-deploy-candidate.md`） |
| 還差什麼 | ①OPS-25 把 JC-84 實際部署並補齊接收例外（27 件原生拒收清單，需維運對照真 helper）；②部署後自然排程連續成功；③2883 沿用到 12/03 結束，12/03 後不再有沿用（政策原文：`11/19 後 6781／2327 若仍缺新季列，會自然恢復整版 STOP；只有 2883 的單股沿用資格可到 12/3`）；④季節性缺口（年報 03-31、Q1 05-15，見 P3） |
| 卡在誰 | 維運（OPS-25 部署、接收例外）為主；工程無阻塞；P3 的年報政策若要做新版，牽涉本人簽核＋維運安裝 |
| 最早 | **2027 年以前的「近期穩定」最早 11/25**：假設 11/19 18:30 full 成功，11/19、11/20、11/23、11/24、11/25 連續 5 個交易日成功 |
| 保守 | **12/10 前後**：假設還會再遇到一次新的官方格式或網路問題（11/18 已有兩種），需要 1–2 天修復；並要看過 12/03 沿用期結束（12/04、12/07、12/08、12/09、12/10 為 12/03 後連續 5 個交易日） |
| 前提 | 11/19 白天 OPS-25 確實部署成功；11/19 18:30 結果成功；Q3 申報季不再出現新的缺件股票；不再出現未見過的官方資料格式 |
| 不能說的 | 「L1 永久穩定」：年報期限（2027-03-31）是已知缺口，需 P3 先查清楚；L1 在 2027 年 Q1 末之前只能稱「本申報季穩定」 |

### 2.3 L2 2027 續期（12/15 bytes 到位）

| 項目 | 內容 |
| --- | --- |
| 已完成（證據） | JC-59：新 rubric 契約、兩步採用（rule-migration → 研究更新）、歷史回驗、總工具 `prepare`／`check`，離線單檔通過，已合併（`2026-11-22-2027-adoption-chain.md`）；JC-54：2027 日曆候選＋驗證（`docs/specs/imap/proposals/2027-calendar/`）；JC-55：續期盤點（`2026-11-16-renewal.md`、`proposals/2027-renewal/`） |
| 還差什麼 | ①RS 12/15 交確定 rubric／judgment bytes 與各檔 SHA256（`2026-11-22-2027-adoption-chain.md`「給研究層的確定交件格式」）；②Assistant 開第二段任務，用總工具 `prepare` 產生兩步判斷與待簽包；③取得真正獨立的 Codex（規則綁定）與 Claude（研究內容）審查；④本人一次簽 O1～O6＋JC-54 日曆，期限 **2027-01-04 第一個交易日前**（`2026-11-16-renewal.md:2`）；⑤另案授權後寫 canonical、更新 allowlist／selector、維運部署 |
| 卡在誰 | RS 研究（12/15）→ 工程（第二段，需 Codex 額度，11/24 後 OK）→ 獨立審查 → 本人簽核 → 維運部署 |
| 最早 | 若 RS 12/15 準時交：第二段 12/16–12/19、審查 12/19–12/22、本人簽核約 **12/23 前後**、維運部署 12/24–12/30（歲末有假期風險，要先問維運） |
| 保守 | RS 晚一週（12/22）：簽核壓到 **12/31–1/3**，部署只剩 1/3 一天；再任何延誤，1/4 當天地圖會因證據過期而 STOP（`2026-11-15-year-transition.md`、`2026-11-16-renewal.md` 的 2027-01-04 gate 驗證） |
| 前提 | RS 12/15 交件格式一次通過（缺 exact bytes 就保留 O6 待件）；審查不出 major；本人 12/31 前有空簽；維運年底可部署 |
| 風險標示 | 這一級**幾乎沒有緩衝**，是整張時程裡最脆的一環；任何一個人晚一週都會碰到 1/4 |

### 2.4 L3 代表公司輪替正式上線

| 項目 | 內容 |
| --- | --- |
| 已完成（證據） | U0–U8 已合併，預設關閉、未接線、僅 `TEST/SYNTHETIC`（`2026-11-18-rotation-u8-handoff.md`；`rotation/run.mjs::run()` 無 policy 時原樣呼叫 `runLive()`；正式 policy 被拒收）；Q7-B／R9 附件草稿與工程閉包 manifest；影子離線工具（`2026-11-18-rotation-u8-shadow.md`）；R1～R8 通則與 40 股名單本人已簽（`2026-11-17-rotation-engineering-plan.md`「本人簽核狀態」） |
| 還差什麼 | ①R9 本人最後簽核（缺：真池與 policy exact bytes、逐股完整研究與獨立 review、seed／初始 state／baseline、資料源與額度授權、OPS-11 等價確認與備份讀回、正式 runtime reader／wrapper；見 handoff 的「R9 現在還缺什麼」表）；②Q7-B 確定內容（三股逐股法定依據、類別、期限、絕對起迄；Q7-B 草稿 JSON 欄位全部 `null`）；③U2 staging（brief 稱本人期限 12/10，我在 repo 內查無此出處）；④**2027 兩步採用必須先完成**（Q11 A：原採用先、輪替另啟用；handoff 排程切換程序第 1 步）；⑤R8 影子：60 交易日暖身＋連續 20 交易日影子，日期、缺件退回門檻、`pendingRatioLimit` 全部 pending；⑥維運：部署未啟用候選元件、再切換排程 |
| 卡在誰 | RS 研究（逐股研究、法定依據）、本人（R9、Q7-B、seed、影子日期與門檻）、維運（OPS-11、部署、排程）、工程（正式 reader／wrapper，目前另票） |
| 順序（依既有交接，不得顛倒） | 影子規格與 U8 handoff 要求「研究、真影子與附件齊全，再核對 R9」（`2026-11-18-rotation-u8-handoff.md:4`、`2026-11-18-rotation-u8-shadow.md`）。所以要拆成兩次本人動作：**(a) 影子開跑授權**（固定日期、seed、資料額度、版本、退回門檻；Q7-B exact 未簽時影子不得 carry）；**(b) 影子收據齊全後的最後 R9 簽核**。不能把 R9 排在影子前 |
| 最早 | **2027 年 3 月初**：假設 L2 在 12/23 前後採用；(a) 在 1 月上旬簽完；**暖身可用歷史原件重放**（我**沒有證明**：影子規格要求 point-in-time 原件，若沒有 60 天份已存原件，暖身只能真實等 60 個交易日）；20 日影子約 1/11–2/8（春節休市會拉長日曆時間）；(b) 約 2 月中旬；之後 1–2 週部署與切換 |
| 保守 | **2027 年 6 月到 7 月初**：暖身必須真實累積，從 L2 採用後（約 1/4）起算 60＋20＝80 個交易日 ≈ 16–17 週，影子結束約 5 月下旬；(b) R9 約 6 月初；部署與切換再 1–2 週；再疊加申報季（3/31、5/15）新缺件對 Q7-B 窗口的影響 |
| 前提 | L2 先完成；RS 逐股研究可在 R9 前齊；OPS-11 確認；Codex 額度恢復（11/24 後）能支撐 R9 附件與正式 wrapper 的實作 |
| 風險 | 影子期間任何 policy／pool／研究／工程版本變動都要重開新的 20 日窗口（`2026-11-18-rotation-u8-shadow.md`「開跑前固定的資料」），所以 R9 後凍結版本是關鍵；任何改 `ranking.mjs`／`recompute.mjs`／17 綁定檔都會牽動舊預測或舊政策 |

### 2.5 其他本人在乎的級

| 級 | 內容 | 最早／保守 | 備註 |
| --- | --- | --- | --- |
| **L1b 季報季韌性** | 年報 2027-03-31、Q1 2027-05-15 申報期內缺件不再整版 STOP（P3） | 檢查腳本 11/24 後約 1 天可出；新政策版（若要）走簽核＋維運，**2 月底前**到位才趕得上 3/31；保守 3 月中 | 目前 `carryDeadline` 年報期末回 `quarter unsupported`（`filing-carry-policy.mjs:27`）；是否真會 STOP 未驗，要 P3 先查 |
| **L2b JC-54 2027 日曆採用** | 與 L2 同一次簽（`2026-11-16-renewal.md:2`），期限 2027-01-04 | 跟 L2 同；日曆 O5 採用與 E5 發布另案（`2026-11-22-2027-adoption-chain.md` 交件表最後一列） | 缺日曆的後果是 G-CAL-01 在 2027 年第一天停 |
| **L4 預測帳本正式運作** | 帳本收件／備份讀回（OPS-11）、每天不再 `ledger_failed` | JC-84 部署後自然排程；最早 11/20 起可觀察；穩定取決於 OPS-25 部署 | 11/17 帳本採用失敗已修（JC-75／84），但「舊 pending 自然完成」本票明列未證明（`2026-11-19-next-deploy-candidate.md`「本票未證明」） |

### 2.6 一張總表

| 級 | 最早 | 保守 | 最大不確定 |
| --- | --- | --- | --- |
| L1 穩定發布（本申報季） | 11/25 | 12/10 前後 | 新官方格式、網路、OPS-25 部署是否順利 |
| L1b 季報季韌性 | 2 月底 | 3 月中（3/31 前） | 年報是否真會 STOP（未驗）；新政策版需本人簽 |
| L2 2027 續期（簽核＋部署） | 12/23 前後 | 12/31–1/3（零緩衝） | RS 12/15 是否準時、年底維運是否可部署 |
| L3 輪替正式上線 | 2027 年 3 月初 | 2027 年 6 月到 7 月初 | 暖身能否重放歷史原件；影子開跑授權與影子後 R9 簽核時間 |
| L4 帳本穩定 | 11/20 起可觀察 | 12 月初 | 舊 pending 是否自然完成（未證明） |

## 3. claude.ai／ChatGPT 何時能正式參與產業地圖研究輸入

### 3.1 RS 兩平台現況（唯讀讀取結果）

- 可攜包：`research/improvement/portable/README.md` 寫「**候選**，沒有上傳、正式採用或方法改善證據」；目前最新是 0.1.2 candidate（`releases/0.1.2-candidate/release-receipt.json`），平台原生載入、完整研究、教訓採用、正式隔離「均未證」。RS-17 的兩次本機彩排不是平台實測。
- v2 設計（`research/docs/harness-evolution/v2-final-design.md`，2026-11-14，**RS-22 設計候選、未實作**）：先做**第一週最小試點**，只准一個公開研究主題＋小帳本＋離線核對，人工上傳／貼回（R0 路徑）；遠端閘道（R2）要到階段 3 才驗，在價值成立後再花 2–3 週。第 12 節有三件事等本人拍板，**沒有看到已裁示的紀錄**。
- 試點 D1 準備（`v2-pilot-d1-prep.md`，RS-23，2026-11-14）：選題與契約草稿，**未鎖定獲准分享的試點材料**；六筆陳述（2 事實＋2 算式＋2 forecast）全部 `registered_at=null`；本人另行裁決 §12 與分享範圍後才進 D2。
- 與 P4 的接口：P4 的正式提案 payload 仍是既有 `imap.proposal/v1`；v2 envelope 只包來源、收據與路由。`intake.py` **目前沒有新種類**，第一週要另做版本化 envelope／adapter（`v2-final-design.md:137`）。
- 平台現實：ChatGPT 的 Pro 方案只列 read／fetch，完整 MCP 在 Business／Enterprise／Edu；Claude remote connector 需 OAuth；Claude GitHub 整合需手動 Sync；ChatGPT 排程任務不能讀 Project 檔案。本人實際方案、實際工具未驗（`v2-final-design.md` §3 及 §13）。

### 3.2 產業地圖這一側：什麼能進、怎麼進

規格 §4.5（IMAP-R003）與 `CLAUDE.md`「研究輸入」的界線：判斷的 canonical 在 `lecture/新手投資講座/industry-map/research/`，改判斷走**提案→簽核**；本人專屬項目（代表股、方向清單、規則、公開路徑）只能 owner-ruling；Claude 審查檔不能代替。聊天平台的輸出**一律只能是候選提案**。

**聊天產出要依序過的確定性檢查**（每一道都是現有或可重用的檢查，不是新規則）：

1. **RS 收件**：經 RS 的版本化 envelope／intake 收進，原件保全、標 `candidate／unverified`、`pr_eligible=false`（v2 §9）。目前缺 P4 提案的收件種類，是 RS 側要先做的工程。
2. **schema**：轉成既有 `imap.proposal/v1`／`imap.judgment/v2` 欄位形狀，驗 schema（`I/schema/`、`I/lib/judgment-validation.mjs`）。
3. **來源與 SHA**：每份來源需有 label、HTTPS url 或 internalRef、觀測日、效期，並綁 SHA256；沒有可回原件的數字不收（沿 `2026-11-22-2027-adoption-chain.md` 的交件表要求）。**模型自述 SHA 不算**，需由程式重算。
4. **frame 級 gate**：G-ENG-01（引擎）、G-ENG-02（每個改動欄位對到提案／角色／效期／SHA）、G-ENG-03（規則效期）、G-DIFF-01（逐欄差異歸因）；2027 兩步採用工具 `check`／`check-review` 已具備。
5. **獨立審查**：實際撰寫者不得自簽；內容 Claude、規則綁定 Codex；聊天平台算作者，不能同時當自己的 reviewer。
6. **簽核**：owner-ruling（本人專屬項目）或有效 Claude 審查檔，本人最後一次簽 exact bytes。

**哪些可以先做（不用等 RS 試點驗收）：**

| 項目 | 為什麼可以先做 | 條件 |
| --- | --- | --- |
| **逐股「法定期限欄位」的官方原件整理**：Q7-B／R9 正缺三股（3231 緯創、3017 奇鋐、3037 欣興）的法定依據、公司類別、例外、目標季（Q7-B 草稿 `stockWindows` 全部 `null`） | 這是「蒐集官方原件＋URL＋SHA」，不是下判斷；平台只提供原件與公司類別、例外的官方依據，**不負責裁定日期**。JC-60 的 `carryDeadline()`（45／60 天）只屬舊政策，Q7-B 草稿明寫它不足以代替逐股 exact 依據（`2026-11-18-q7b-r9-signing-draft.md:27`）；新 reader 讀每股的 `legalDeadlineRef`（`rotation/carry-binding.mjs:229` 附近）驗期限，所以期限要由對應的新工程驗證 | 平台輸出只作 RS 候選；公司類別、例外與法定依據先由 RS 對官方原件核實，再交新 reader 驗證；與平台自己算的日期不一致時，退回人工核對原件，不以任何一方的算法直接裁定；不寫入 `industry-map/research/`，走 RS 收件；原件須是公開來源 |
| **代表公司候選研究**（R1 名單 40 股內各方向候選的逐股研究草稿；R8 的六股） | R1 名單與 40 股已由本人簽；逐股研究本來就是 RS 的工作，平台只是增加一條候選產出路徑 | 只產 `imap.proposal/v1` 候選；逐股「完整研究、獨立 review、效期、availableAt、必要 peer」是 R9 缺項，仍需 RS 與獨立 reviewer；不得改 R1 名單；本人專屬項目仍須 owner-ruling |
| **官方資料格式盲點的蒐集**（P4 的 `X`、`除息`、body unavailable 這類現象） | 屬於事實整理，餵給 P4 的回放測試（提案 P4） | 僅供工程參考，不是研究判斷 |

**必須等 RS 試點驗收才行的：**

- 任何要**進入日常流程**（每週／每日）的平台產出，因為 v2 設計規定「正式日常採用只讀 `latest_approved`」，而 approved release 要等試點與批准。
- 平台**直接寫入**或用遠端連接器讀 P4 資料（R2，階段 3）。
- 任何以「聊天平台＋RS 試點結果」作為**方法改善證據**的主張：v2 設計規定 n<10 不下結論、至少 150 群才可提正式方法晉級，離這一步很遠。
- 改研究規則、rubric、代表股方向：本來就必須本人簽。

### 3.3 銜接與負責人

| 步驟 | 負責 | 說明 |
| --- | --- | --- |
| 本人拍板 v2 §12 三件事（先最小試點／採不採 20 日代理量測／是否採嚴格留出門檻） | **本人**（RS 側） | 這是目前唯一卡在人身上的前置門 |
| 試點選題與分享範圍（D1 鎖定可分享材料與平台、操作者） | RS Assistant／本人 | `v2-pilot-d1-prep.md` 明寫未鎖定 |
| RS 版本化 envelope／adapter（P4 提案收件種類） | RS（Codex worker；Claude 複審） | 沒有它，平台輸出無法進 `intake.py` |
| P4 側：接 `imap.proposal/v1`、跑 G-ENG 系列、提供「平台產出 → 提案」驗證腳本 | P4 Assistant 依 scope 開票，Codex 實作 | 重用 2027 兩步採用工具與 `check-review`；成本小到中，**Codex 額度 11/24 後** |
| 第一次試用：Q7-B／R9 的「三股法定依據原件」 | RS（蒐集）＋P4（程式重算期限） | 這是第一個有明確價值、風險最低的實用案例 |

### 3.4 最早日期（範圍與取決於什麼）

- **現在到 11/24**：什麼都不要開工程票；可以做的只有本人拍板 RS §12（零工程量）。
- **最早大約 2027 年 1 月中下旬**：第一週最小試點在 RS 側完成，且 P4 的接口票做完；這時可以開始「小規模候選研究」（上表第一、二列）。這個日期取決於：本人 §12 拍板時間、D1 鎖定、RS envelope 工程（約 5–8 工作日，v2 設計 §11 估 JC-42 v0 本身就要 5–8 工作日）、Codex 額度恢復；另外 12/15–1/4 是 L2 的緊期，RS 與 P4 的 Assistant 在那段時間同時要顧 2027 續期，**平台試點很可能被擠後**。
- **保守：2027 年 Q1 末–Q2**：包含 v2 設計「階段 3」的遠端連接器與兩平台同版讀回驗證（2–3 週）；若本人的 ChatGPT 方案只有 read／fetch，寫入仍要靠貼回，不能宣稱自動。
- **不建議的捷徑**：把聊天平台輸出直接寫進 `research/`、拿平台算的期限日期代替程式、讓同一個平台既寫提案又審自己、因為趕 1/4 而跳過獨立審查或簽核。這些都與規格 §4.5 與 `CLAUDE.md`「研究輸入」衝突。

## 4. 建議的下一步（給 Assistant）

1. 本人拍板 RS v2 §12（零工程量；平台參與的最大前置門）。
2. 11/24 前不開新實作票；先寫票與驗收：P1（含 P2 repo 端）、P4。
3. 11/24 後第一批：P1、P4；P3 的檢查腳本（先查清年報會不會 STOP）；P3 若要新政策版，先由 Assistant 決定怎麼避開 17 綁定檔再開。
4. 對維運：P2 的接收清單格式與 OPS-25 部署後的 `EXTRA_PATHS` 讀回。
5. 與 RS-39 合併時：本文對研究層沒有結論；pattern language 在研究層的對應（RS 的 `intake.py`、portable 包、v2 §6 結算）由 RS-39 負責，兩邊的交會點是 §3.2 的六道檢查。

## 5. 本文沒有證明的事

- 11/19 OPS-25 是否已部署、18:30 full 是否成功（Assistant 提供資訊以外沒有證據）。
- 正式機政策是否仍只沿用 2883 到 12/03（OPS-23 收據轉述，本票未讀正式機）。
- 年報缺件是否會造成 STOP（只看到 `carryDeadline` 不支援年報期末，沒看到管線是否需要年報資料）。
- 輪替暖身是否可用歷史原件重放。
- 「U2 staging 12/10」的出處（僅 brief）。
- patched helper 的最終拒收集合（27 件是原生規則下限）。
- 兩平台任何實際操作（本人方案、工具、排程能力均未驗；RS 文件自述同樣未驗）。
- 本文所有日期都是範圍估計，不是承諾；沒有跑 `npm test`／`test:imap`，只跑 `npm run check:frozen`（見交付）。
