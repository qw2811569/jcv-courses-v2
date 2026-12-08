# 產業地圖 harness 自我進化體檢

總結判定是「混合」：每日更新主要靠固定關卡過濾，開發退修有實質修正，也有教訓寫入規則與後續派工的紀錄，但是持久規則造成後續行為改變與研究品質改善的閉環尚未證明。
本人目前不用動手；本報告只提供體檢證據，兩邊交件後的改進設計留給下一階段。

## 1. 流程地圖與查核界線

### 讀法與證據版本

**harness** 是模型外面控制工作方式的那一圈，包括提示、規則、工具、記憶與審查；提高產業方向的分數，和改善這一圈，是兩件不同的事。以下依共用尺規分級：L0 是擋下或告警後等人處理，L1 是原方法重試，L2a 是同一任務沿審查意見修正，L2b 是多套方法實跑對照後組合，L3 是持久教訓確實改變後續任務的行為。這與 `review-policy.md` 的風險 L1／L2／L3 **不是同一套分級**。

- 檢查日：2026-11-12；程式基準是本任務起點 `019e47b84418df406c4be1708d58bd86ff1a058d`。本文相對路徑與行號均以此版為準，另有標示 commit 者除外。
- 指紋沿用另讀 PR #51 的 `77dc2beb276cfc295ac59561db2757b8f733f996`。22:13 初稿快照時它仍是候選；本輪複查確認已於 2026-11-12 22:17:12 +0800 合入主線（merge `17fc4e2`）。本工作樹仍以 019e47b 為程式基準，所以沒有把該增量當成本工作樹已具備或正式已部署的功能。以下 head 指受查的最新提交，hash／SHA256 是檔案內容的識別摘要，用來確認比對的是同一份資料。
- 環境入口檢查 PASS，revision 131；physical cwd 是 JC-20 指定工作樹，repo 是 `qw2811569/jcv-courses`，host 是開發機。沒有連測試機或正式機。
- 讀取本 repo 的研究、pipeline、lib、schema、render、scripts/imap、review evidence、migration 收據與 Git 歷史；另外即時讀取 Herdr JC-9～JC-16 與 GitHub PR／CI。歷史原件只讀，未重新執行歷史發布。
- `codebase-memory` 索引世代是 2026-10-08，沒有這批 pipeline 符號，`scripts/` 更被排除；coverage 回報 freshness 未追蹤。因此結論使用本工作樹來源與指定 commit，沒有以圖索引的查無結果證明功能不存在。
- 尺規來源是 `/home/chenkuichen/app/.tmp/harness-audit/rubric.md`「每個關卡分級」「交件內容」；Harness² 比較依同目錄 `harness2-README.md:19–37,68–77,140–164`，未跑其 benchmark（基準測試）。尺規的通用「不 commit」由本票明定「只 commit 本報告」取代。

表內路徑縮寫只為方便閱讀：`I/`＝`lecture/新手投資講座/industry-map/`；`P/`＝`I/pipeline/`；`R/`＝`I/research/`；`L/`＝`I/lib/`；`S/`＝`scripts/imap/`；`D/`＝`docs/specs/imap/`。`H/commands.py` 是 `/home/chenkuichen/.local/bin/herdr-task` 內封裝的 `herdr_task/commands.py`，以 Python `zipfile` 唯讀取得，並非本 repo 的程式。

### 從輸入到產出

| 階段 | 真實路徑與產物 | 用到的 harness 元件／目前作用 |
| --- | --- | --- |
| AI 接單、載入約束 | `AGENTS.md:3` 指向 `CLAUDE.md`；`CLAUDE.md:26–45,49–57` 規定判斷權責、真資料禁令、測試、審查與交付 | system prompt（上層工作提示）由 Herdr brief 與 repo 規則提供；guardrails（護欄）限制寫入與正式操作；tool guidance（工具指引）說明哪些指令會取真資料。不是每天由模型改寫規則。 |
| 人工研究與提案 | `R/judgment/`、`rubric/`、`proposals/`、`reviews/`、`approvals/`、`decisions/owner-rulings.jsonl`；規格 §4.5 | memory（持久紀錄）保留裁示、來源及取代關係；subagents（分工助手）及 Codex／Claude 審核角色負責整理、審查。研究判斷不能自動採用。 |
| 日曆、行情、公告 | `P/run-live.mjs:117–195` 串起 calendar、official admission、FinMind budget、early/full、filings | scripts（腳本）做確定性取數、快取、原件存放、預算與驗證；沒有從失敗到自動修改 prompt／skill 的呼叫鏈。 |
| 組裝與計分 | `P/assemble.mjs:44–112,171–213`；`approval-gate.mjs:23–107`；`L/packet-projector.mjs:173–205` | 固定 rubric（評分規則）、數學與來源護欄；產生分數、席位、差異原因及 packet（給頁面與其他程式讀的資料包）。來源不適合公開時可省略並計數，不是每筆都拒收。 |
| 渲染與發布 | `P/publish.mjs:158–203`；`I/render/output-gates*.mjs` | 對實際待發布 bytes 驗隱私、連結、大小、瀏覽器與雜湊，再切 current。失敗保留既有版並寫停止狀態。 |
| 對帳與監看 | `P/early-reconcile.mjs:22–35`；`P/watchdog.mjs:9–21`；`S/production-monitor.mjs:269–307,362–444` | 早晚版本對帳、期限、失敗計數、告警 outbox（待傳通知清單）。會描述問題及有限重送，不會自動修研究方法。 |
| 開發與驗收回圈 | `S/e2e/`、`.github/workflows/p4-ci.yml:75–109`；Herdr review／review-more | 真瀏覽器、故障注入、CI（自動檢查）與人工作者退修。JC-14／JC-16 證明回饋有進入下一次修改，見第 3 項。 |

八種元件中，**skills**（可重用的作業指引）的 codebase-memory 入口來自 repo 外 `/home/chenkuichen/.codex/AGENTS.md:38–40`，實際指引在 `/home/chenkuichen/.codex/skills/codebase-memory/SKILL.md`；本 repo 的 `AGENTS.md` 沒有這個段落。本次沒有找到 IMAP 每次失敗會自動編修並重新驗證 skill 的產生端。**plugins**（外掛）在本次路徑中沒有找到可據以判定「自行改進」的接線。這是範圍內未證，不代表所有安裝環境都沒有這兩種元件。

### 規格承諾與已實作的差距

規格 §3 圖、§5.4、§13:538 的 P5 提案與審核，承諾到期／新財報能開提案、用真季報完成一輪。但是 `P/assemble.mjs:73–95` 目前可直接證實的是標記過期或 EPS 窗口陳舊、排除優先席；`P/run-live.mjs:191–218` 保存計算與發布，`P/publish.mjs:140–141` 寫的是通知清單。對 pipeline／lib 非測試來源搜尋 proposal，只找到 approval gate **消費已存在的提案**，沒有找到完整自動產生→審核→更新 canonical（正本）的接線。`D/earnings-2026q3-plan.md:64` 也明列季報偵測尚未涵蓋自結、董事會預告、IR 法說。不能把規格有 `auto-financial` 範例、schema（資料欄位與型別規格）存在，當成已完成自動研究循環。

## 2. 關卡表：誰定義「好」，失敗後做什麼

### 計數方式

下表共 **42 個語意關卡／回圈**；同一關卡的多個斷言、兩次呼叫及正反測試不重複算。§7 的 17 個具名發布 gate 各列一次；另列資料恢復、監看、驗收與 AI 工作控制，避免把它們都混成「模型評答案」。有共用 reasonCode 但處理目的不同者另列。這不是程式中所有 `assert` 的筆數，也不是品質成效的加權統計。

**修訂後已證分級：L0 36 個、L1 3 個、L2a 3 個、L2b 0 個、L3 0 個。** 初稿把准入等待算成重試；第一輪修訂曾把規則傳遞升為 L3，第二輪查出派工要求早於規則持久化，缺少採用因果證據，改列 L2a。零表示本次未取得符合尺規的完整證據，不是證明從未發生。L0 關卡之後若另開修復任務，另屬第 38 列的 L2a；不因此把整條每日管線升級。告警送給維運也沒有直接成為產生答案者的下一輪輸入。

| 編號／位置 | 「好」的判準與制定者 | 失敗後動作 | 已證級別 | 證據 |
| --- | --- | --- | --- | --- |
| G01 日曆 G-CAL-01 | 核准交易日與官方休市原件、日期／hash 一致；owner 核定契約 | 日期未知或漂移則 STOP，不由空行情猜休市 | L0 | `P/calendar.mjs:11–40`；`P/run-live.mjs:120–126` |
| G02 日期 G-DATA-01 | provider、個股、視窗與交易日／星期一致 | STOP，不補成期待日期 | L0 | `P/market-ingest.mjs:202–218,232` |
| G03 數值／coverage G-DATA-02 | 關鍵股有限正收盤；其他股可有附原因的 null；母體有效收盤至少 95%；基準視窗有效 | 不合格 STOP；合法缺值保留可見 | L0 | `P/market-ingest.mjs:219–250`；規格 §7 |
| G04 母體／事件 G-DATA-03 | code 唯一、代表股齊全；每筆增減／跨市場有官方證據 | STOP，不改研究方向或手補豁免 | L0 | `P/market-ingest.mjs:209–214,262–381` |
| G05 官方對帳 G-DATA-04 | 關鍵股與固定 seed 抽樣的收盤完全一致 | STOP；不是自動調整來源權重 | L0 | `P/market-ingest.mjs:252–260`；規格 §7 |
| G06 漲跌異常 G-DATA-05 | 一般 ±10% 外必有該股當日官方例外 | STOP；有來源才接受例外 | L0 | `P/market-ingest.mjs:382–389`；`P/early-market.mjs:69–79` |
| G07 結構與引擎 G-ENG-01 | schema、日期、因子／估值契約；總分等於分項，現行 v2 範圍 −20～100 | 拋錯或 STOP，不重寫判斷 | L0 | `L/judgment-validation.mjs:11–46`；`P/assemble.mjs:35–72`。舊規格 §7 的 0 分下限不代表現行 v2 |
| G08 簽核 G-ENG-02 | bundle/rubric bytes、提案 from/to、有效角色／scope、review PASS、裁示狀態 | 拒收；不自動找另一位審查人求 PASS | L0 | `P/approval-gate.mjs:23–105`；規格 §4.5 |
| G09 規則期限 G-ENG-03 | evaluationDate 落在規則有效期 | STOP，不延長規則期限 | L0 | `P/run-live.mjs:150–155`；`P/assemble.mjs:173–174` |
| G10 差異歸因 G-DIFF-01 | 舊版可重算；差異歸 price／expiry／filing／judgment／rule；改規則需 owner | 無法解釋的漂移 STOP；反事實重算用來歸因，不是試多個 harness | L0 | `P/baseline-admission.mjs:7–33`；`P/assemble.mjs:122–150,181–199` |
| G11 確定性 G-DET-01 | 同輸入兩次組裝／投影／渲染 bytes 相同 | 拒收，不挑較滿意的一次 | L0 | `P/assemble.mjs:153–155,206–212`；`P/publish.mjs:169–170` |
| G12 頁面 G-REND-01 | HTML 可解析、無 JS error、指定寬度不溢位；頁面日期／rubric 相符 | 拒收，等作者修復 | L0 | `I/render/output-gates.mjs:34–51`；`I/render/page-v3.mjs:56–58` |
| G13 隱私 G-REND-02 | 實際公開 bytes 無私有路徑、檔名與 canary（測試用敏感標記） | 拒收，不把錯誤細節外傳 | L0 | `I/render/output-gates.mjs:10–15`；`P/publish.mjs:175–187` |
| G14 連結 G-REND-03 | https、無帳密／秘密 query；本地資產與 CSP（瀏覽器連線政策）有效 | 拒收不安全頁面；packet 內不公開來源另省略並計數 | L0 | `I/render/output-gates.mjs:20–29`；`output-gates-v2.mjs:8–12`；`L/packet-projector.mjs:157–192` |
| G15 大小 G-REND-04 | HTML ≤400000 bytes、stocks gzip ≤600000 bytes；固定預算 | 拒收，不自動改摘要方法 | L0 | `I/render/output-gates.mjs:17` |
| G16 出處 G-PROV-01 | 公私 manifest／投影白名單、輸入與程式 hash、early 的 full lineage | 拒收，不自行換基準 | L0 | `P/publish.mjs:85–109,164–188`；`L/packet-projector.mjs:195–205` |
| G17 發布 G-PUB-01 | 寫入後 bytes/hash 與驗過的候選相同，release 不碰撞 | 不切 current；finally 記 stopped | L0 | `P/publish.mjs:191–203` |
| G18 證據／估值到期席位 | 已過 validUntil 或更新季報使 EPS 窗口陳舊 | 分數保留、排除優先席並顯示原因；未見自動完成研究提案 | L0 | `P/assemble.mjs:21–33,73–95`；第 1 項接線查核 |
| G19 早版／全市場對帳 | 同日關鍵收盤與全部方向分數相同 | 不同記 earlyMismatch、通知；full 仍可發布，不做 harness 修正 | L0 | `P/early-reconcile.mjs:22–35`；`P/publish.mjs:135–141`；規格 §6.1 對帳列 |
| G20 profile 補入核對 | 原 baseline 選用的歷史 profile/CAS、兩日官方成交、真掛牌日一致 | 無法解釋就拒收；成功產生受控事件，沒有學新規則 | L0 | `P/profile-reconciliation.mjs:28–83` |
| G21 官方 admission／CAS | 重開 trusted admission 與原始 bytes；CAS 是按內容雜湊保存的原件 | 缺 ledger、來源不屬該次選擇或 hash 錯即 STOP | L0 | `P/market-ingest.mjs:274–303,404–417`；`P/profile-reconciliation.mjs:44–50` |
| G22 FinMind 預算／帳號 quota | 每日固定 limit；帳號保留 reserve；送出前記次數 | 額度不足／未知則停，不加額度 | L0 | `P/finmind-budget.mjs:31–58,82–90`；`P/finmind-policy.mjs` |
| G23 未驗快取 refresh | sidecar 的 unverified 觸發同 URL 每日最多兩次 refresh | 重新取數、原方法重驗；超額停止 | L1 | `P/finmind-budget.mjs:69–96`；`P/run-live.mjs:213–214` |
| G24 排程續跑 | 固定 early／full 時窗，程式／判準不變 | 後一時窗再試；不把前次錯誤轉成新方法 | L1 | `S/units/jcv-imap.timer:4–12`；`P/run-live.mjs:140–148` |
| G25 publisher 等鎖 | 同一資源鎖有界等待，其他角色預設 nonblock | 執行前等待准入；到期 busy，不是失敗答案重跑 | L0 | `P/run-lock.mjs:15–49`；`P/run-live.mjs:77–84,89–114` |
| G26 watchdog／異常條件 | 期限、單／連續失敗、stale full、對帳、額度及 unfinished | 標 stale／告警，文字要求維運查核，沒有自修指令 | L0 | `P/watchdog.mjs:9–21`；`S/production-monitor.mjs:269–307` |
| G27 monitor reader | 固定命令、有限 bytes、檔案型別、release/status/packet 綁定，讀前後無 race | reader-unavailable／拒讀；不修改 producer | L0 | `S/monitor-reader.mjs:10–45`；`S/production-monitor.mjs:44–97,205–240` |
| G28 monitor outbox 容量 | 寫入前 JSON 不超過 16 MiB，state 型別有效 | 拒寫，不裁掉未確認事件換綠燈 | L0 | `S/production-monitor.mjs:21,350–355,367–385` |
| G29 確定可重試的通知 | rate_limited／BUSY、重試期限與每輪傳送上限 | 原事件按退避規則再送；沒有改模型或告警判準 | L1 | `S/production-monitor.mjs:430–440` |
| G30 未確認送達 | sent 或 deduped/prior sent 才視為已傳；不確定可能已送 | unconfirmed 保留，不自動重送；pending 不等於本人讀到 | L0 | `S/production-monitor.mjs:431–444`；`D/2026-11-12-jc11-integration.md:29–37` |
| G31 e2e 行為與兩輪重現 | 真瀏覽器矩陣、故障注入、全部檢查與兩輪 JSON 一致；幾何門檻是驗收政策 | exit 1／2、保留失敗，沒有自動修前端或提示 | L0 | `S/e2e/README.md:3–30`；`S/e2e/run.mjs:146–159` |
| G32 e2e 資源等待 | 可用記憶體／負載、磁碟、工具期限 | 執行前有界等待准入；磁碟／未知／逾期中止，不是失敗答案重跑 | L0 | `S/e2e/workers.mjs:1,29–47`；`S/e2e/run.mjs:27–40` |
| G33 指紋完整性／drift（另讀增量） | 指紋是輸入／環境的內容摘要；來源、工具、字型、環境、CLI 可確認且起訖一致 | unknown／注入／drift 拒沿用或拒出收據；不學新規則 | L0 | `77dc2be:S/e2e/fingerprint.mjs:18–31,156–174,215–247`；JC-16 Proof §逐檔結論、§保全與原件界線 |
| G34 基線沿用／smoke（另讀增量） | 完整兩輪逐列 PASS 基線＋目前指紋相同＋同環境 smoke（小範圍實跑） | 不合格 FULL_RUN_REQUIRED；沿用不算新執行，不代表優化研究品質 | L0 | `77dc2be:S/e2e/reuse.mjs:35–108,113–120`；JC-16 Proof §保全與原件界線 |
| G35 封包／權限／native 驗收 | native 是到目標系統實際讀回；驗 imports、檔案範圍、依賴、UID／ACL／socket 與原具名發布門 | 缺件 STOP／pending，需獨立操作授權；本票未操作 | L0 | `S/monitor-package.py:29–87`；`S/monitor-permissions.py:12–27`；`D/reviews/2026-10-29-v351-r031-c1-deploy.md:9–16` |
| G36 CI／frozen 保全 | 鎖定依賴、原必要 suite、凍結輸入 hash、原收據前後不變 | failed／skipped 不能代 PASS；修復另進開發回圈 | L0 | `.github/workflows/p4-ci.yml:65–73,95–109`；`CLAUDE.md:26–28,34–38` |
| G37 具名研究／規則審查 | 本人定偏好與專屬範圍；獨立 AI 角色核對語意、來源鏈與差異 | 已有 FAIL 意見→作者修正→重審 PASS；單線，仍需派工與具名角色 | L2a | `R/reviews/2026-10-09-rubric-v2-codex-review.md`「作者需處理的差異」；同名 `-r2.md`「逐項理由核對」；規格 §4.5 |
| G38 工程審查退修 | reviewer 具體漏洞＋正反重現＋新 head；major 需修 | JC-14／JC-16／JC-11 均有真修正後再審；不是純換答案 | L2a | 第 3 項 C3–C5；Herdr 各票 `reviews` 的 head 與報告 |
| G39 Herdr ready 同版審查 | 有記錄的受審 commit；另有純 base merge 等例外 | 未審新 head 拒 ready；程式不驗報告語意正確性 | L0 | `H/commands.py:443–473,509–549` |
| G40 review-more 額度 | 只有 Assistant、用完輪次後才能追加一次 | worker／reviewer 不能自加，停等決策；加輪不會自動改 prompt | L0 | `H/commands.py:552–579`；JC-14／JC-16 追加輪次紀錄 |
| G41 review-policy 風險分級 | intake 依後果分類；驗收門／權限／決策等屬風險 L3；具名跨模型門保留 | 未知從嚴、CI 紅不抹除、作者不可降級；不是學習分級 L3 | L0 | installation.json 指定的 `workflow/review-policy.md`「L3 硬觸發器」「誰分類與如何交付」「舊票遷移」 |
| G42 教訓寫入規則與派工 | 缺依賴經驗成為規則／brief 的修正要求；但同要求在持久化前已存在 | 可見經驗回饋與跨任務傳遞，尚不能歸因為後續讀取持久規則所致；依尺規「只寫入未證讀取」保留 L2a | L2a | `CLAUDE.md:38`；`AGENTS.md:16`；Herdr JC-2 details、JC-6／7／9／10／11／12／14／16 prompt；JC-14 Proof `report.md:101`、JC-16 Proof `integration.md:27`；詳第 3 項持久化查核 |

### 「好」並不只是一個 PASS

1. **資料與程序正確性**有大量客觀約束。官方收盤、分母、來源 hash、數學、公開 bytes 與新 head，比「模型覺得答案好」更可檢查。L0 在這裡是必要保護，不等於無價值或應該放寬。證據：G01–G17；`P/publish.mjs:175–203`。
2. **研究內容的好壞**由本人與具名研究審查者定義。現行 rubric 明說權重採本人偏好、**未作實證勝率校準**（`R/rubric/2026-10-09-negval.json:67–81`）。來源存在、角色與格式過關，不證明因果解釋、倍數選擇或未來選題品質正確；schema 只能限制資料形狀（`I/schema/judgment-v2.schema.json:35–63`）。
3. **審查者也會漏。** JC-14 的 1010 項測試全過仍被找到回滾漏洞；JC-16 已修前一個 major，下一輪仍出現另一個。跨模型降低共同盲點的機會，不能保證完美；歷史 Pi／Codex 同模型也不冒作跨模型簽字（JC-14 Proof「細節」；JC-16 `reviews[1..5]`；`CLAUDE.md:55`）。
4. **Goodhart 風險**是把「過關」當成品質本身。具體風險有：引用／格式合格但內容未證；`P/approval-gate.mjs:65–68` 對受綁定審查文字檢查 PASS，不是辨識審查人的技術身分；用少數合成案例或局部 0 FAIL 冒稱整體完成；為省驗收而忽略環境輸入。現有防線有作者與審查者分離、same-head（審查與測試綁同一提交）、負件保留、逐列重算及 unknown 拒沿用，但規格 §4.5:223–229 已明說單一帳號簽核只是程序控制。
5. **長期品質不是完全沒規劃，但是尚未證實接回正式閉環。** `D/discussion/2026-10-13-strategy-r2-synthesis.md:14–22` 已修正「代理回測等於人工判斷有效」等錯誤；`D/reviews/package1-inputs/2026-10-backtest-preregistration.md` §8–10 有主效果、成本、開閱台帳與負結果保留。`review-policy.md:45` 也要求一般風險（風險分級 L2）的免審交付每五張抽一張，屬抽樣品質管理；同段明說沒有新增抽查排程器，本票未取得已執行的抽查／趨勢結果。`D/reviews/2026-10-13-preregistration-pi-review.md:3–14,82` 明列只審方法、不授權第二包，且人工判斷、學員理解、Podcast 選題不由該代理回測回答。本次未找到「事後被推翻比例／錯誤類型趨勢→更新方法→後續任務品質改善」的已驗收鏈。consecutiveFailures、測試數與 CI 綠燈是運行／驗收訊號，不是上述品質指標。

## 3. 近 30 天「失敗後」的實際案例

取樣窗為 2026-10-14～2026-11-12；六案依任務指定的資料失敗、人工退修、CI 紅燈挑選，**不是隨機樣本，也不能用通過率推論整體改善率**。10/13 的方法與負載研究只作補充，不混進六案。以下 RED／GREEN 指保存的修前失敗／修後通過，沒有冒稱本票重新取真行情或重跑歷史模型。

### C1：10/23 臨時休市，原方法連跑仍失敗

- **失敗原件：**四次 early 日期不可用；full 18:30、20:00 是 `FINMIND_RESPONSE_INVALID`，22:40 轉 `FINMIND_REFRESH_LIMIT`。最終 15/40 次，不是每日 cap40 用完；失敗 HTTP body 未保存，因此不能追認精確 HTTP／msg。證據：`D/reviews/2026-10-23-finmind-invalid-diagnosis.md:9–35` 與其 evidence 的 start/finish、`attempt-summary.json`。
- **實際後續：**受派工的開發 AI 查官方公告、修改核准的 extraClosures、來源 hash 與 snapshotCalendar 相容；保存初始三項與舊 full 相容性 RED，再取得 focused 87 與 CI 556 PASS。Pi 做靜態複核，沒有接受空行情來過關（同報告:42–68 的 review 與 Codex 交接）。本人另授權 10/24 R029 部署，歷史紀錄有一次 full、新 release、資料日 10/22、budget40 原樣（`D/reviews/2026-10-24-r029-calendar-listing-deploy.md:5–29`）。本票未重驗正式現況。
- **分級：**自然重跑是 L1／額度擋下是 L0；另由開發 AI 診斷、改程式並接受審查的工程回圈是 L2a。不是每日 runtime 自己學會臨時休市，也不能把 cap40 當修好日期錯誤。

### C2：10/28 TPEx 正號與延後 profile，修原因而非放寬所有資料

- **失敗原件：**四次 early 對 3491 的 `+65.00` 解析失敗；三次 full 因 7710／6938 晚進 profile，被母體 gate 擋下。證據：[PR #30 的說明](https://github.com/qw2811569/jcv-courses/pull/30)，「正式原件離線重現7次STOP」段。
- **實際後續：**只接受一個合法正號；profile 要重開 baseline 當時選用的 admission／CAS，保留真掛牌日，不給 IPO 價格例外。Pi R1 NO 指出歷史選擇未綁定，R2 才 YES；修後四次 critical market、三次免費 admission PASS，完整 full 發布仍未由該離線試跑證明。證據：同 PR；`P/early-market.mjs:42–56`；`P/profile-reconciliation.mjs:28–83`。
- **效果界線：**後續 10/30 原生觀察有 full 與同日早晚對帳；也保留 8908 provider 缺行情的限制（`D/reviews/2026-10-29-v351-r031-c1-deploy.md:64–89`）。因此有工程改善證據，沒有「所有資料都完整」的證據。
- **分級：**自動准入仍 L0；開發任務修 parser／收據約束並驗證是 L2a，不是 L2b。兩來源對帳不等於兩套 harness 比較。

### C3：11/12 JC-14 第一輪 major：回滾文案顯示歷史錯誤

- **失敗原件：**受審 `86550d4`，Claude 第一輪 1 major／6 minor。真 rollback 形狀保留 lastFailure，頁面拿舊錯誤解釋目前的 `IMAP_ROLLED_BACK`；原完整測試已過。
- **實際後續：**`fa30409` 修正原因一致性判斷；相同新增回歸修前 exit1、修後 exit0；相同注入狀態的瀏覽器前後讀回也改正。Assistant 加第二輪，Claude 對最終 head 無 blocker／major。這是本機真 renderer 加封存資料，**不是遠端回滾**。
- **分級：L2a。** 證據：Herdr `JC-14.reviews[1..2]`；[PR #48](https://github.com/qw2811569/jcv-courses/pull/48)；JC-14 Proof `imap-5a-pr-10-proof-d5b1/v2/report.md:39–49,95–104`。

### C4：11/12 JC-16 連續四輪 major：從逐項補洞到改預設規則

| 輪次／受審 head | 找到的失敗 | 下輪實際改動與驗證 |
| --- | --- | --- |
| 1／`083fbd8` | Node config-file 可注入 preload，仍可能沿用 | `be588e1` 補 config／snapshot 拒絕與真子程序負控 |
| 2／`be588e1` | 底線別名 experimental_loader／snapshot_blob 漏拒 | `1ccfac6` 正規化旗標名稱、未知 CLI 保守拒絕；同一新增測試修前 12 FAIL |
| 3／`1ccfac6` | OPENSSL_CONF／LD_AUDIT 仍能改啟動程式 | 先補四項負控；Assistant 隨後裁示環境改採最小允許名單，`cb864e0` 實作；真子程序正負控保留 |
| 4／`cb864e0` | 名單外值的摘要／長度仍可能洩漏弱秘密 | `77dc2be` 對未知變數只記名稱、不讀值；新增 getter／canary 等四項修前 FAIL、修後 PASS |
| 5／`77dc2be` | 沒有 blocker／major，仍有四項 minor | 最終串行測試 165 PASS；完整真瀏覽器兩輪、smoke、遠端與真沿用仍待原門 |

**分級：L2a，有實質 harness 修改。** 改的是控制驗收行為的 scripts 與環境政策，不能說只是換一個答案；但是各版是沿上一輪問題逐次修，不是多候選同任務 Probe 後 Compose。改允許名單由 Assistant 裁示，沒有證明 worker 自主找出並採用。每輪追加額度也由 Assistant 決定，不是自動無限重試。

證據：Herdr `JC-16.reviews[1..5]`；[PR #51](https://github.com/qw2811569/jcv-courses/pull/51)；JC-16 Proof `imap-5b-pr-11-proof-2638/v6/integration.md:29–52`；`77dc2be:S/e2e/fingerprint.mjs:156–174,239–244`。本報告沒有複製第四輪含舊測試標記的原始 reviewer 全文，也沒有讀任何真秘密。

### C5：11/12 JC-11：審查發現「通知未確認，程式卻成功退出」

- **失敗原件：**GitHub 在 `bcdba8b` 指出 isolated CLI 未沿用 notificationPending 對應的失敗 exit code；原 Claude 第一輪沒有抓到。
- **實際後續：**真 CLI 子程序配 fake I/O，四案例修前 3 fail／1 pass；`87e3f73` 補回退出碼，`eb822b9` 調整測試 loader 相容性，修後全過，再取得第二輪 Claude 同 head 審查。沒有變更通知重送或假造已送達。證據：`D/2026-11-12-jc11-integration.md:29–37`；Herdr `JC-11.reviews[1..2]`；[PR #44 的審查與討論](https://github.com/qw2811569/jcv-courses/pull/44)。
- **分級：L2a。** 本次即時查 PR #44 的兩項 checks 為 SUCCESS；這證明該 head 的 CI，不能取代真 systemd、P3 sender 或本人實收。

### C6：11/12 CI 紅燈：瀏覽器安裝環境不相容

- **失敗原件：**[run 43114707578](https://github.com/qw2811569/jcv-courses/actions/runs/43114707578) 的 head `9c35b8d`，quick-checks 成功，但 imap-tests 在 Install Chromium only 失敗：`Playwright does not support chromium on ubuntu26.04-x64`。IMAP 測試步驟因此 skipped，不能說產品測試已失敗或已通過。
- **實際後續：**紅燈那次是 workflow_dispatch（手動觸發）並手動選 hosted，才跑在 GitHub 代管機；該版 runner 輸入預設其實是 self-hosted，並非手動觸發就自動走代管機（`9c35b8d:.github/workflows/p4-ci.yml:6–12,26,79`）。[run 43116550769](https://github.com/qw2811569/jcv-courses/actions/runs/43116550769) 是不同 head `862dcb0` 的例行 pull_request 執行，實際 runner 為 jcv-ci-1-p4 專用機，結果成功。`862dcb0` 另保留疊層 PR 的觸發、15 分鐘測試預算與 monitor 接線，但**沒有修 Chromium 的 OS 不相容**。兩次執行證明不同環境下的結果，不能證明後者是針對該紅燈的同件修復或原代管環境已修好。獨立 JC-13／PR #46 才將 hosted 選項釘為 ubuntu-24.04；預設仍是專用 runner（`.github/workflows/p4-ci.yml:75–98`）。
- **分級：**固定 CI gate 是 L0；換環境以原方法執行屬 L1 類型，但兩次不同 head 的執行沒有構成已證的因果修復鏈。有界工程改動的開發回圈屬 L2a。沒有證據顯示模型從 CI 紅燈自動修改 harness，亦未證 hosted 釘版後相同負件已實跑轉綠。

### 開發回圈與跨任務持久化：已見什麼、還缺什麼

Herdr JC-9／11／12 的 reviews 留下 minor 與 native pending；JC-13 第一輪因 bwrap（限制審查程序可讀寫範圍的沙箱工具）不能執行而明記「審查未完成」，第二輪才由 Assistant Claude 讀同 head；JC-10 與 JC-15 在本次 list 的物件沒有 reviews 欄，不能解讀成「零問題」或「沒審過」。JC-14／16 的逐輪 head 及具體修改支持 L2a，不能只數最後一個 PASS。

**可見跨任務傳遞，但持久規則的採用因果未證：工作樹測試依賴教訓。** 時序不能從 JC-7 開始：Herdr JC-2 建立於 11/11 18:20 +0800，details 已記共享依賴缺 ajv；JC-6 在 11/12 01:05 的 brief 就要求只在本工作樹 `npm ci --ignore-scripts`，當時工作者是 Codex。JC-7 隨後將這條教訓寫進 `CLAUDE.md:38`、`AGENTS.md:16`，PR #41 於 11/12 02:49:50 +0800 合併。之後 JC-9／10／11／12／14／16 的 brief 都帶入同一要求；JC-14 Proof `report.md:101`、JC-16 Proof `integration.md:27` 記錄工作樹內 test:imap 1010 PASS。上述時序與 worker 身分可由 Proof 的完整 `herdr-native-list.json`、[PR #41](https://github.com/qw2811569/jcv-courses/pull/41) 重查；第 42 列證據清單包含 JC-2 及全部相關 brief。

缺少的是這一環：**後續執行是讀取哪一版持久規則後，才改變了原先行為。** 因為同一派工者在持久化前就已把相同要求放進 JC-6，後續 brief 分不出是讀規則所得，還是派工者沿用原有上下文；持久化前後的要求並沒有變。另 JC-14／16 的 worker 是 Pi，本票沒有證明它開工會讀 `AGENTS.md`，不能套用 Codex 的載入行為。因此目前只證規則寫入與派工要求的傳遞，依尺規未證讀取的持久教訓先算 L2，本表歸入單線回饋 L2a，不算已證 L3。這不是要求先有成效比較才准判 L3，而是連「讀入後造成行為改變」本身仍缺證。

若後續補足採用證據，還要另查三件事：①本票有具日期的問題摘要與後續執行收據，但沒有 11/11 最初缺依賴的完整失敗 log；②未見這條教訓有到期／效果驅動的淘汰機制；③沒有同條件前後比較，不能把後續測試通過當成節省時間或提高研究品質。這些效果與維護問題不替代前述採用證據。

還有未達採用證據的持久知識：`review-policy.md:55–65` 的判例與 CI 返工補充，會把過去問題寫進規則，屬 L3 候選；但本票未追到某一條判例被後續 IMAP 任務讀入後改變動作的完整對應，因此不另加已證 L3 筆數。第 41 列評的是目前風險 gate 的失敗處理，不等於否認文件有教訓。`R/decisions/owner-rulings.jsonl:1,3` 與 `P/approval-gate.mjs:34–64` 另有取代／部分有效範圍，這是授權管理，不是依品質效果淘汰教訓。

補充反例也有檢查：10/13 的 reveal 診斷做了同一 source 的 low／stress 交錯 ABBA 對照（低／高負載按 A、B、B、A 次序交錯），160 cases 中 low 0 FAIL、stress 26 CASE FAIL，且揭露 low 內26個負載資格不符、PSI（Linux 資源壓力指標）衍生率問題與 NO-GO（`D/reviews/2026-10-13-v33-reveal-validation.md:9–34`）。這是有價值的行為實驗，並非刪掉不滿意的結果；但操弄的是負載，沒有多套 harness 候選及其組合，故未算 L2b。三方策略討論同樣不等於多候選實跑。

## 4. 總結判定

**混合：產業地圖有實際的工程優化、規則與派工的教訓傳遞紀錄；但方法修改主要發生在另外的開發 AI 退修任務，尚未證明讀取持久規則造成後續行為改變，每日產品線也未形成 Harness² 式遞迴自我改善。**

判斷理由不是 L0 列數較多，而是失敗資訊的去向：`P/run-live.mjs:213–218` 把失敗寫成報告／狀態，monitor 把它交維運；真正改變方法的 C1–C5，另有開發 AI 的診斷、審查或 Assistant 裁示。C4 確實改了 harness scripts，足以否定「一律只是踢答案」；G42 也留下了規則與 brief 的改進紀錄。但目前不能把「相同要求持續出現」歸因為「持久規則已讓後續任務學會改變」，更沒有完整多方案對照、效果導向的教訓更新及研究品質回證。

## 5. 與 Harness² 相比最大的三個缺口

1. **沒有已證的多候選 Propose–Probe–Compose 鏈。** 這是「提出幾套方法、同任務實跑、比較後組合」的回圈；本次看到的是固定 gate、反事實分數歸因、低高負載診斷、三方文字討論及逐輪修正，各自有價值，但不具備整條鏈。最接近的研究規劃是預登記 `D/reviews/package1-inputs/2026-10-backtest-preregistration.md:53–69` 的 W1–W5 固定權重比較；第二包未授權，沒有取得該設計已實跑、對照後組合的結果，所以未算 L2b（`D/reviews/2026-10-13-preregistration-pi-review.md:3`）。其他證據：`P/assemble.mjs:193–199`；C4；第 3 項補充反例；Harness² README:27–37,140–158。
2. **教訓有保存與傳遞，採用歸因、效果驗證及淘汰閉環未證。** G42 的要求在持久化前後都存在，派工上下文與讀規則兩種來源尚未分辨；Pi 實際讀取規則也未證。其他判例僅有持久內容，採用證據同樣不足。另未取得同條件前後成效比較，或依結果修訂／淘汰教訓的機制；裁示 supersedes 是授權取代管理，不等於效果驅動的淘汰。C1 連失敗 response 都缺，限制事後比較。證據：`P/approval-gate.mjs:34–64`；第 3 項時序與採用查核；`D/reviews/2026-10-23-finmind-invalid-diagnosis.md:27`；Harness² README:31–33,161–163。
3. **通過關卡與研究品質之間仍缺效果證據。** 現有大量可驗數學、來源、權限與畫面正確性，也有代理回測預登記；但是 rubric 明示未校準、代理方法不得冒稱人工研究驗證，完整自動提案採用與長期推翻／修訂品質未證。因此尚不能用測試增加、review PASS 或行情成功發布，推論研究方法越來越好。證據：`R/rubric/2026-10-09-negval.json:69`；`D/discussion/2026-10-13-strategy-r2-synthesis.md:16–21`；第 1 項接線查核及第 2 項「長期品質」。

以上只描述缺口，沒有在本票決定新架構、門檻或修法，也沒有將 Harness² 的基準成績當成本 repo 的效益證據。

## 6. 未證明與可重查位置

- **正式現況與部署效果未重驗。** R029／R031-C1 是歷史原件；本票沒有 SSH、重建、回滾、裝 timer、送通知、取 FinMind 或執行 preview/live。
- **沒有新 model-backed benchmark 或模型費用／token 成效比較。** 本票只讀 Harness² README，沒有以 demo 或上游成績替 IMAP 背書。
- **自動研究提案→獨立審查→簽核→新判斷包→正式讀回未取得完整新一輪證據。** expiry 標記、通知與 proposal schema 不抵這項。
- **L2b 實跑、L3 採用因果與完整研究品質學習閉環未證。** 可確認開發退修 L2a、規則寫入與 brief 傳遞已存在；但沒有確認後續讀取持久規則才改變行為。不能把內容重述升格成完整自主研究進化，亦不能由本次有界搜尋否定所有其他學習可能。
- **指紋沿用的真正三瀏覽器兩輪基線、smoke、遠端與 REUSED_BASELINE 收據未證。** PR #51 的最終守門測試是局部證據，合成單元基線不抵實跑。
- **審查完整性不能由報告字串保證。** Herdr 會記錄 head 與輪次，未直接理解 findings；單一 GitHub 帳號仍需程序控制。第一輪無 major 不代表沒有漏洞，C5 已提供反例。
- **沒有長期研究品質改善率、本人／讀者推翻率、跨任務錯誤率與對照成本效益的驗收結果。** 已有代理研究方法，不把「本次未取得正式結果」寫成「從未規劃」。
- **本票驗證範圍：**只新增本報告；凍結輸入檢查與 diff 檢查的本輪輸出、42 列分級重算、六案清單、Herdr 審查快照及報告雜湊放 JC-20 Proof。未重跑產品 IMAP／完整 e2e；歷史失敗修復依保存的原件與 Git／PR 對照，與本輪新檢查分開。

外部工作控制的精確來源：`/home/chenkuichen/.config/jcv-workflow/installation.json` 指定 `/home/chenkuichen/.local/state/jcv-work-orders/worktrees/P2-claude-resume-20261105/workflow/review-policy.md`，版本 `JCV-REVIEW-20261104-v1`；Herdr 程式以 `herdr-task` 內 `herdr_task/commands.py:443–579` 為準。本輪讀取的 JC-9～JC-16 reviews、brief 與 PR head 是快照；日後 task／PR 變動，應核對快照所指的 head，不能拿新狀態倒寫本次結論。
