# IMAP 待優化項目 第 1 輪：Codex 查證與回應

- 日期：2026-10-12(Mon)；最後正式 status 取樣：23:25:18 +0800。
- 結論：B1 **尚未定因**；已讀回當日 22:40 全市場版成功及 `earlyConfirmed`，但未取得原失敗 journal、lock、runs/latest。不能據此歸因 FinMind 上架晚，也不能把「20:00 無新 attempt」寫成「timer 未觸發」。
- Claude 提案 SHA256 已核對：`cfec8f99c1512625209934586ad1b9bb69192c1b22b4a631f32543c0b998f1a1`。
- 本文是 Codex 第 1 輪意見，待 Pi 審查與 Claude 整合；不是三方共識或施工／合併／部署授權。
- 本輪只查證及寫討論／交接文件；未部署、未重跑、未清 lock／cache、未改 timer／IAM／帳密／其他 repo，未呼叫 FinMind API，也未傳送通知。公開文件查閱不等於取得當日行情；本文不重發布股價或評分數字。

## 查證基準與證據索引

本文路徑簡稱：`P4=/home/chenkuichen/app/jcv-courses`；`W4=/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；`P3=/home/chenkuichen/app/jcv-podcast`；`W3=/home/chenkuichen/app/jcv-podcast.worktrees/imap-packet-consumer`；`P2=/home/chenkuichen/app/jcv-agent-bridge`；`H=/home/chenkuichen/app/test/.tmp/codex-handoffs`；`I4=W4/lecture/新手投資講座/industry-map`（所有 `I4/` 路徑依此展開）。

| 證據 | 本輪指令／來源與輸出摘要 | 能證明的範圍 |
| --- | --- | --- |
| E01 環境 | 已讀 `~/.config/jcv-development/AI_CONTEXT.md`；`python3 ~/.config/jcv-development/shared-context.py check` → PASS，revision 13，state SHA `d2bc5389029ef8ad98a593cdba14e6b7efc15bb46dbfd3cd2ba0d593e50ad3f7`。`pwd -P` → P4；hostname 與 metadata → `jcv-code-dev`／`serious-courage-498515-g0`。`df -h /` → 242G、已用 209G、可用 33G、87%。 | 本次開發位置及當下容量，非正式容量。 |
| E02 正式 VM | `gcloud compute instances describe jcv-dev --zone=asia-east1-b --account=joyce.lee@cctech-support.com --project=jcv-dev-joyce-20260605 --format='json(name,status,networkInterfaces)'` → RUNNING、外部 IP `34.80.207.76`。 | 指定正式 VM live metadata；未改 cloud。 |
| E03 正式 status | `bash P4/scripts/imap/remote-status.sh` → program `fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`、current `20261012-2240-0dfecb78`、packet SHA `33ea5eaf9b6fa12c659e4b563deaa2c60e91987be6677501e1cc20c323b30324`。lastAttempt／lastSuccess 都是 `2026-10-12(Mon) 22:40:27.336 +0800`；scope full、normal／OK、failures 0、earlyConfirmed true、earlyMismatch false、notificationPending false；publisher／watchdog timers active。nextExpected `2026-10-13(Tue) 19:30 +0800`。 | 已恢復的狀態；不證明原失敗原因、歷次觸發、通知送達或行情雙證。 |
| E04 reader | 依 `W3/podcast/tools/prepare-industry-map.mjs:sshReader()` 的既有固定 key／HostKeyAlias／known-hosts 參數，唯讀 `latest` exit 0；release／packet SHA／statusReleaseId 同 E03，marketTradeDate `2026-10-12(Mon)`。 | reader 仍可用且市場日符合本次目標。最初未傳 remote command 被 gate 拒、一次漏 HostKeyAlias 被 strict checking 拒；改用現有 consumer 原參數後成功，未更改 SSH 設定。 |
| E05 journal 缺口 | `gcloud logging read`：指定 E02 的 account／project、resource `gce_instance`、UTC `2026-10-12(Mon) 07:00:00` 至 `15:30:00`（台北 15:00 至 23:30），搜尋 `jcv-imap`／`IMAP`，含及不含 syslog/journal logName 篩選皆回 `[]`。本機現有正式專用 key 是 deploy／reader，沒有先前已撤的 O1 一般管理 key；未使用會建立 key 或寫 metadata 的 `gcloud compute ssh`。 | 本輪沒有取得匹配 Cloud Logging，**不等於沒有 journal 或服務沒有跑**。既有受限入口不能讀 journal、lock、runs/latest。 |
| E06 原事故與正式收據 | `W4/.tmp/imap-incident-20261012-readonly/report.md`、`o1-readonly.py`；`W4/migration/industry-map/v32-production/{receipt.json,report.md}`；`H/2026-10-imap-v32-o1-deployment.md`。 | 原事故報告於 `2026-10-12(Mon) 21:38 +0800` 記下 18:30 failure 與 watchdog 覆蓋；正式部署／撤 key 是先前收據，不冒充本輪 journal。 |
| E07 GitHub 與 git | `gh api repos/qw2811569/jcv-courses` → private、default_branch `migration/standalone-20261007`；`.../hooks` → `[]`；`.../actions/workflows` → total_count 0；`.../pulls?state=open` → `[]`。`git ls-remote --heads origin` 沒有 main，v32 tip `224749c75772fc5444e83fe4b0e2d30e853caa41`；migration tip `2c542fac390f40705ba66ceb5c8424fc90ec78fa`。 | 當下直接 repo webhook／Actions／open PR 狀態；不把這當作所有 GitHub Apps／外部輪詢的完整盤點。 |
| E08 合併規模 | `git rev-list --count migration/standalone-20261007..feat/imap-v32` → 68；`git diff --shortstat migration/standalone-20261007...feat/imap-v32` → 2,642 files、3,960,259 insertions、2 deletions。archive 1,418 files、docs 471、migration 452。`merge-base --is-ancestor migration/standalone-20261007 feat/imap-v32` exit 0。唯讀 `ls-files`／`hash-object` 比對主工作樹未追蹤重疊檔：89 個，81 同 bytes、8 不同。`du -sh W4` → 2.3G。 | 現有 committed base 可 fast-forward，沒有兩方 committed tree 分歧；**dirty／untracked 整合問題仍存在**。未 checkout、merge 或寫 git objects。 |
| E09 P3 | `git -C P3 branch -avv`、`ls-remote` → consumer `f75af97d5f1f2704dc8c66cf0b687fc43aec3792`；P3 主工作樹／remote migration tip `a7471f0775acc0d5bda64bf7e543c339afece032`。consumer 為其 ancestor 的檢查 exit 1。`H/2026-10-imap-packet-consumer-20261009.md`、`W3/docs/imap/README.md`、`H/2026-10-podcast-production-reliability.md`。 | consumer commit 尚未成為主線 ancestor；不能排除等效改寫／cherry-pick，也不證明目前已安裝 timer。交接明確接線未驗。 |
| E10 通知 | `P3/podcast/tools/lib/{production-notify,telegram-transport}.mjs`；只彙總 `P3/podcast/data/production-notify/log.jsonl` 的 channel／outcome／at：telegram sent 54 筆，末筆 `2026-10-10(Sat) 00:29:46.978 +0800`；macOS disabled 42、failed 6。`P2/docs/DEVELOPMENT-HANDOFF.md`、`.tmp/m2b-20261011/phase-{a,b,c}*-receipt.json` 是歷史／local-only 證據。當下 Bridge service active、9528 `/api/health` 回 `{"ok":true,"warning":false}`、GET `/api/telegram` HTTP 404；current 指向 release `e7daaa710286`。`P1/scripts/notify-alert.mjs`（P1 即 `/home/chenkuichen/app/test`）有 gh issue 去重及失敗出口。 | P3 有既有 Telegram transport 成功紀錄；不是本輪發送、不是 IMAP 接線、不是本人已讀。Bridge health 不證明 Telegram 可用；P1 issue 機制不證明手機送達。未讀通知 credentials。 |
| E11 gcloud／OU | `2026-10-12(Mon) 23:20:37 +0800` 起，指定 Joyce／開發 project：四項 auth override properties 都 unset/false，非互動 `auth print-access-token` exit 0，token 不輸出／不另存。用同一現有授權只 GET Directory `users/joyce.lee%40cctech-support.com?fields=orgUnitPath` → HTTP 403、PERMISSION_DENIED、ACCESS_TOKEN_SCOPE_INSUFFICIENT。`H/2026-10-o1-gcloud-option-t.md`；`/home/chenkuichen/app/test/.tmp/p1-gcloud-auth/option-t-20261011/` 只有 readback template，未找到完成的 `policy-readback.json`。 | 當下可用的人員憑證，不證明 Workspace admin、OU／T 生效或跨 24h。未新增 scope、未登入、未讀 credentials.db。SDK 原有 cache 正常續期不等於更改 policy。 |
| E12 索引限制 | codebase-memory `list_projects`／P4 `index_status`／`search_graph`／`check_index_coverage`：P4 generation `2026-10-08(Thu) 07:36:22 UTC`；run-live／run-lock／watchdog missing，scripts excluded。已補讀 W4 源碼及 P4 受限入口。P2 graph 提供 Telegram route 正面線索，coverage 查過後補讀原碼；未用截斷 graph 結果證明完整性或不存在。 | 本文以 current source＋native readback 為主；沒有重建索引或將 graph 0 results 當不存在。 |

## 逐項回應

### B1 全市場失敗與 20:00 attempt：修改，P0

同意先取得原 gate、保留失敗原因；反對現階段把事故定因為 FinMind 晚上架或直接改成 19:30。E03／E04 證明 22:40 成功，不能倒推 18:30 原因。FinMind 官方文件標示 `TaiwanStockPrice`、`TaiwanStockPriceAdj` 平日預定 17:30 更新，同時說實際時間以 API 為準；這只是服務說明，**本輪未取得當日實際可取時間**。[官方技術面文件](https://finmind.github.io/tutor/TaiwanMarket/Technical/)

E05 的 journal／lock／latest 缺口照實保留。後續 O1 若有既有有效管理入口，唯讀取 `journalctl`、`systemctl show`、`lslocks`、`/var/lib/jcv-imap/runs/latest.json`、input manifest、當日 call／quota 與 raw index 的 fetchedAt；可參考 E06 `o1-readonly.py`，本輪未在正式執行。latest 本身會被 22:40 覆寫，定因仍須歷史 journal／原件。

源碼證據：`I4/pipeline/run-lock.mjs:withRunLock` 在取得 lock 前拒 busy，callback 不執行，沒有新的 attempt；`P4/scripts/imap/production-maintenance.mjs` 的 watchdog 也包同一 run lock。因此「20:00 無新 attempt」至少仍可能是 lock 拒絕、unit 當時仍 active、timer／wrapper／其他 gate，不能只選一個。watchdog 在 21:30 取得鎖亦不證明 20:00 的狀態。

`I4/pipeline/watchdog.mjs` 把 reasonCode 換成 `IMAP_DEADLINE_MISSED`；`run-live.mjs` 把報告覆寫到 `runs/latest.json`。建議保留不可變 attempt 歷史，分開 `lastFailure`（runId、時間、原 gate）與 `deadlineState`，並留下 busy／skip 的觸發結果；不是只增一欄又被下一次成功清掉。時段變更需先證據、staging，再走正式操作授權；技術調時與錄音 deadline 不混為一件事。

### B2 通知：修改，P0

優先評估 **既有 P3 Telegram 管道**，因 E10 有實際 transport 成功紀錄；不必先假設要新增 bot／帳號。P4 應交事件契約給管道 owner，不能把 P3 私有設定／credentials 搬過來。Bridge 目前只驗到 health，Telegram endpoint 404；不可列為已可用 IMAP sender。GitHub issue 可留工程稽核，Email 本輪無可用 SMTP／送達證據；macOS notification 在 VM 收據中多為 disabled，不能當主要通知。

同意主要告警集中三類，但 `earlyMismatch` 應即時，deadline missed 不必等到「連續兩次失敗」。門檻依交易日與 scope 計算，避免休市、早版可用或試跑正常到期被當事故。每個 incident 要 eventId／去重、可重試送出、sender receipt 與未確認狀態；成功後可補一則恢復結案。`notificationPending=false` 不等於已送達，`notifications/pending.json` 單檔覆寫也不是可靠 outbox。驗收要分 API 接受、本人實收、工程承接 ACK；本輪不發測試訊息。

### B3 Podcast 接線：修改，本週若要使用則 P0

同意由 P3 owner 承接，P4 支援 reader／packet。E09 確認原分支仍在，但不能把「合併」當成全部接線。交接對本週的安排仍是**建議**：`2026-10-13(Tue)` 20:00 預取；`2026-10-14(Wed)` full producer 後 freeze；README 記的舊 P3 17:15 tick 與 19:30 producer／deadline 不相容。E03 本次 full 直到 22:40 才成功，更不能保證 20:05 已有當日 full。

未找到已驗收的本週目標 EP、常態 timer 與 IMAP input_refs 綁定收據；P3 營運交接仍有自己獨立的施工／部署未完項。先請 P3 owner 在其工單定目標 EP／freeze 截點，research、writing 與 consumed 綁同一 packet SHA；缺當日合格 packet 明報延後排名主張。合併／啟用不在本輪授權，也不能以 reader 成功或 `ready` 替代 recording-ready／行情雙證。

### B4 早版時間：修改，P2

同意量測；15:40 成功只能叫「首次被本排程成功取得」，不能叫官方首次上架。每次記官方端點、實際 fetchedAt、回傳交易日／星期、完整性與 gate；由上次未就緒到本次成功的區間表達可取時間，不製造精確上架時刻。

證據：E06；`I4/pipeline/early-market.mjs`、`raw-store.mjs:storeRaw` 有來源與 fetchedAt；`W4/scripts/imap/units/jcv-imap.timer` 現有 15:10／15:40／16:10／16:40 ticks。十交易日量測需先解決 B13 的試跑期間，不為量測額外呼叫 FinMind。

### B5 頁面用語：修改，P1

同意分層日期／scope；建議「今日分數已更新（早版）；全市場版尚未完成」，並各標交易日、最後成功時間與未完成原因。只有已知程序正在執行時才寫「更新中」，避免等待／已失敗也看似在跑。earlyMismatch 需顯著阻擋相關排名用途，不能被早版成功文案遮掉。

證據：E06 原事故對 native release／renderer 的查證；`I4/render/client/` 與 `pipeline/early-reconcile.mjs`；E03 現在已恢復 full。這是狀態契約建議，本輪未登入正式 browser，不宣稱看到當下 UI 瑕疵。

### B6 合併與 worktree：修改，P1

目標應先寫「合併至**目前預設分支**」，不能先稱 P4 main。E07 沒有 main、repo hooks 0、Actions workflows 0；既有 IMAP 部署由 `scripts/imap/remote-deploy.sh` 明確送 bundle 至受限 `imap-deploy-gate`，沒有查到本 repo push／PR 自動呼叫這條路徑。仍不能排除未盤點的外部 GitHub App／poller，也不在本輪建立 main／PR／改預設分支。

E08 表示 committed tree 可 fast-forward，合併量卻包含大量原件／收據。主工作樹 8 個未追蹤重疊檔與候選 bytes 不同：`docs/specs/imap/reviews/2026-10-09-page-v3-claude-review.md` 及 `scripts/imap/{STAGING.md,imap-admin,staging-nginx-location.conf,staging-replay.mjs,staging.py,test-deploy-scope.py,verify-staging.py}`；另外 AGENTS／CLAUDE／release-readiness 原有 dirty。**這不是已重現的 merge conflict，卻是不能直接 checkout／覆寫的整合風險。**

建議先做來源／dirty preservation manifest，在隔離候選整理一個可審 PR：明列 archive、程式、判斷、驗收證據，保留原件 hash 與授權。通過當版 checks、clone 重建、審查及合併後才討論回收；2.3G worktree 的 `.tmp` 還放事故查證材料，不能因未追蹤就刪掉。實際 merge 另依本人決定，不借本討論施工。

### B7 財報季更新流程：修改，P1

同意先準備來源清單／提案／簽核節奏，但要逐股逐證據更新，不以「10 月底／整包到年底」作唯一排程。當前 `2026-10-09-c` 判斷原件的 validUntil 同時有 `2026-11-14(Sat)` 與 `2026-12-31(Thu)`；新財報日期亦可能早於 validUntil。先 inventory periodEnd／latest filing／valuation window／來源有效期，處理 `new-filing` 與 `expiry`，不自動改估值或分數。

證據：`I4/research/judgment/2026-10-09-c.json` 的唯讀欄位彙總；`P4/docs/specs/2026-10-08-industry-map-autoupdate.md` 的 §4／§7、新財報及到期規則；CLAUDE.md 的 IMAP-R003 提案→簽核。研究 owner／內容決策仍由 Claude／P5 承接。

### B8 摘要白話：同意，P2

改寫走判斷提案→簽核，保留 period、情境、估值與缺件語義；不能把「待補」改成像已驗完成，或把 base 改成保證。UI 單純固定標籤與判斷包文字先分清，避免每次介面修改誤改研究。

證據：P4 CLAUDE.md 的研究例外／IMAP-R003；`I4/research/judgment/2026-10-09-c.json`、`research/rubric/2026-10-09-negval.json`；Claude 原提案 B8。尚未提出新文案，不改原件。

### B9 gcloud 重驗：修改，P1，但不是 IMAP 每日執行的已證根因

E11 只確認當下憑證有效；OU 查詢被現有 scope 拒絕，不能確認 OU／Trusted／Exempt trusted apps，也不能說本人沒點過或「約 16 小時」已量測。先前選 T 的工單仍缺完成 policy readback、實際 loginAt、期間未再登入與 >24h 收據。

Google 官方文件確認 Cloud session control 依 OU 套用、Trusted exemption 可豁免重驗、變更可能最多 24h 傳播；它不證明本網域已設。[Google Cloud session control 官方說明](https://knowledge.workspace.google.com/admin/security/set-session-length-for-google-cloud-services?hl=en)

沿既有 T 決定續接：管理員提供已選 OU／client／exemption 的非秘密讀回即可，不新增帳號／admin scope。驗收用既有 `verify-gcloud-session.py`，在真正 loginAt 已知後才跑 25h／48h；若要重開機後可續驗，排程與收據需另在開發環境授權，不能混成正式 IMAP timer 修復。正式 publisher 的 FinMind／systemd 路徑與操作人員 gcloud 登入是不同依賴。

### B10 小瑕疵：同意，P3

併入下次 UI 工單，先用確定 viewport／資料 scope 重現 E1 留白與重播操作需求，再提出可比較截圖；不以刪按鈕掩蓋必要的版本／情境能力。

證據：Claude 原提案 B10；`W4/migration/industry-map/chart-candidates/` 與 `v32-production/browser-native-loopback.json` 為先前候選／native 驗收，本輪沒有取得新正式 browser 證據，不能把兩個瑕疵定為本輪已重現。

### B11 Codex sessions：修改，P3

容量值得管理，但反對直接套「保留 7 天」。本輪 `du -sh ~/.codex/sessions` 確為 15G；E01 尚有 33G 可用，不需要把 IMAP 討論擴成刪除操作。先區分活躍對話、已交接、需追事故原件，再提出冷壓縮／保留與復原方案；不能把歲數等同可刪。

證據：本輪 du／df；P4 AGENTS.md 的完成交接與既有冷壓縮入口；P2 DEVELOPMENT-HANDOFF 說 sessionRetention 目前只報告、不刪。實際刪除範圍要另案本人同意；本輪未壓縮／刪除，也未搬去 /mnt/data。

### B12 販售前置：同意延後

先列會員帳號／到期與撤銷、正式網域、資料及內容的展示／再散布授權、產品用途及責任文字、支援／故障承接。這是待查依賴，不宣稱現有 FinMind／官方來源權利已涵蓋付費再散布，也不提供法律定論。每日可靠度與錄音流程先驗完再做會員系統。

證據：`P4/docs/specs/2026-10-08-industry-map-autoupdate.md` §8.2、D4／IMAP-R006；P4 CLAUDE.md 私有邊界；E03 僅證明試跑入口與版本。會員／網域／契約／正式販售未驗。

## 新增項目

### B13 試跑到期與可承諾期限：新增，P0

現行 `I4/pipeline/run-live.mjs:trialEnd` 以 `2026-10-08(Thu)` 起五交易日限制 scheduled run；正式交接明列截止 `2026-10-15(Thu)`。試跑結束後即使 timer 仍 active，程式也會擋後續發布；B1／B4 的十交易日量測及後續課程使用，不能默認已有延長授權。

先決定五日結案驗收與是否另案延長，列每日成功／失敗、原原因、早晚對帳、通知、P3 是否真消費；到期要顯示「試跑已結束」，不要混作來源故障。不自動延長、不以一個成功夜間版作常態 PASS。證據：E06、run-live.mjs 的 `IMAP_TRIAL_WINDOW_COMPLETE`、正式 timer 與 E03 的 nextExpected。

### B14 延遲資料、cache 與重試預算：新增，P1（先隔離驗證）

重試可能仍命中同一份非空但不完整的資料，不能假設「來源晚到→再跑就好」。`I4/pipeline/finmind-budget.mjs` 在 provider status 200／data 非空後，以 URL→raw SHA 存 cache，讀 cache 未設 freshness 期限；完整性／當日市場 gate 在後續 `market-ingest.mjs:validateMarket` 才驗。`raw-store.mjs:prepareCacheReplay` 的 complete 是 URL 原件齊全，不等於當日資料合格。這是源碼可見風險，**尚未證明是本次事故根因**。

先用封存／隔離 fixture 重播「早取部分資料→來源晚到→第二次 attempt」與 quota／timeout／budget lock；保留 immutable raw，針對未通過語義 gate 的 cache 指標提出有界重新驗證方案，不清正式 raw/cache。每日上限 20、user_info／timeout 也計次、共享 P1 quota 保留，十交易日量測不能額外無界探測。驗收要證明 stale cache 不困住後續重試，且不超預算；不是先增加 calls 或降低資料 gate。

## 建議順序與需要補齊的證據

1. B1＋B2＋B13：原失敗證據、可靠告警、試跑有效期間；B14 可先用隔離原件查風險。
2. 本週若使用則 B3 升 P0；不能在未定錄音截點／packet scope 前承諾準時。B5 可和可靠度修正一起準備。
3. B6／B7／B9 分別有自己的合併、研究、管理員證據門檻；其餘排後，B12 維持只列前置。

未解證據缺口由承接者補：O1 原 journal／lock／run 歷史與當日 FinMind 實際可取區間；通知 owner 的 IMAP 事件送達／承接；P3 owner 的本週接線／EP／freeze；GitHub 外部 integration 盤點；管理員 T 的非秘密讀回。缺證不冒充通過，不為填表改環境。

## 需要本人決定的事

1. **本週使用及試跑期間**：本週三是否一定使用 IMAP 排名、可接受的資料截點／scope；`2026-10-15(Thu)` 到期後是否另案延長。三方先提出具體條件與驗收表，再請本人定案。
2. **通知管道**：優先沿既有 Telegram 是否符合本人每天接收習慣；需本人實收一次、指定工程承接，不能只驗 API。
3. **T 設定讀回**：是否已由本人／管理員完成既有兩項設定；請提供 OU／client／Trusted／exemption 與實際重登時間的非秘密摘要，才可驗跨 24h。P4 PR／merge 等候三方提出可審候選後另案，不把討論當授權。
