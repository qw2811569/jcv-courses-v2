# IMAP 三項決定的實作方法 第 1 輪：Codex 查證與回應

- 日期：2026-10-13(Tue)，Asia/Taipei。
- 結論：支持常態每日更新、週三使用合格當日早版、沿用 Telegram。建議週四上午一次正式窗口；本週先補失敗紀錄、獨立監看與凍結後 mismatch 的處理，不能把所有 P0 查證延至下週。
- Claude 提案 SHA256 實測一致：`b3d4b9465a2129ef1b2fd63d1d6d4817d2f31f61d9ad71e42249603fcf51245c`。依據裁示帳本 IMAP-R014／R015／R016 第 14–16 行；不重問已定案的三件事。
- 本輪只讀查證並新增本文。沒有改程式、部署、啟停排程、發 Telegram、呼叫 FinMind、讀秘密內容或改 P3。測試與施工工時均為後續估算，非本輪已執行結果；正式存取只用現有 reader，沒有一般 SSH 登入或新增 key。

## 查證基準

路徑簡稱：`P4=/home/chenkuichen/app/jcv-courses`；`W4=/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；`I4=W4/lecture/新手投資講座/industry-map`；`P3=/home/chenkuichen/app/jcv-podcast`；`W3=/home/chenkuichen/app/jcv-podcast.worktrees/imap-packet-consumer`。以下程式行號是本輪所讀版本。

| 項目 | 本輪結果與證據 | 界線 |
| --- | --- | --- |
| 環境 | 已讀 AI_CONTEXT；shared-context check PASS，revision 13，state SHA `d2bc5389029ef8ad98a593cdba14e6b7efc15bb46dbfd3cd2ba0d593e50ad3f7`。physical cwd=P4；hostname 與 metadata 均為 jcv-code-dev／serious-courage-498515-g0。`df -h /`：242G、209G used、33G available、87%。 | 開發機當下容量；不是正式容量。 |
| 程式位置 | W4 HEAD `224749c75772fc5444e83fe4b0e2d30e853caa41`，本輪 status 無 dirty。P4 主工作樹沒有 `industry-map/pipeline`，已有 AGENTS／CLAUDE／release-readiness dirty 與未追蹤資料。 | 實作應從當版 W4 隔離候選起步；本文依指定寫回 P4，不能把缺程式的主工作樹直接打包部署。 |
| 正式唯讀 | 指定 Joyce／正式 project 的 `gcloud compute instances describe`：jcv-dev RUNNING，外部 IP 與 reader 固定目的地一致。2026-10-13(Tue) 01:12:30–31 +0800，reader `status`／`latest` 各 exit 0；耗時 1.061／0.502 秒、16668／222 bytes。 | 兩次取樣，不是長期負載測試；未執行 deploy `status`，因此未主動追加其 deploy audit。 |
| 當下資料 | latest `20261012-2240-0dfecb78`，市場日 2026-10-12(Mon)，packet SHA `33ea5eaf9b6fa12c659e4b563deaa2c60e91987be6677501e1cc20c323b30324`；status full／normal／OK，failures 0、earlyConfirmed=true、earlyMismatch=false；最後成功 2026-10-12(Mon) 22:40:27 +0800。 | 今日早版尚未到排程時間，不能宣稱週二或週三已成功；不重新發布行情數值。 |
| reader 能力 | `W3/docs/imap/ops/imap-reader-gate.py:21–84`：只讀 regular files、上限 5 MiB，命令限 status／latest／packet ID／release ID；沒有 publisher run lock 或部署鎖。本機既有 reader key 與 pinned known-hosts 均 0600，只查 stat。 | 沒有 journal、runs/history、run.lock、FinMind quota 或程序健康入口；不可擴權繞讀。 |
| P3 Telegram | 非秘密旗標 `P3/podcast/data/production-notify/telegram-channel.json` enabled=true；env_file 指向 `/home/chenkuichen/app/test/.env.local`。僅 stat：0600、本使用者可讀；沒有打開此檔。通知 log 只彙總 channel／outcome／at：54 筆 telegram sent，末筆 2026-10-10(Sat) 00:29:46 +0800。 | 設定指向 P1 舊路徑；不能寫成憑證已移到 P3，亦未驗檔內是否齊備／有效。本 shell 兩個 Telegram 變數名稱均 absent，未讀值。舊 sent 不證明本輪送達。 |
| user timer | `loginctl show-user chenkuichen -p Linger -p State`：Linger=yes、State=active。 | 有開機後啟動 user manager 的前提；仍需 unit enable、安裝及重啟驗收，不能現在承諾告警已常駐。 |

## A. 常態化：逐段表態

### A1 移除五交易日限制：同意最小移除；修改到期語義

確切位置是 `I4/pipeline/run-live.mjs:58–61` 的 scheduled 區塊：以 `trialEnd('2026-10-08', calendar)` 計五個交易日，再用 `IMAP_TRIAL_WINDOW_COMPLETE` 擋日期。`trialEnd` 在 30–34 行；現有 `pipeline/live.test.mjs:101–105` 固定驗截止 2026-10-15(Thu)。最小改法只移除這個試跑日期限制；保留 `scheduled` 對 `runScope` 的用途，不能改成全面 `scheduled=false`，也不加略過其他 gate 的旗標。無其他 caller 時再移除已無用途的 trialEnd／舊測試。

**Claude 的「判斷證據到期、新財報都會停更」需要更正。** 規格 `P4/docs/specs/2026-10-08-industry-map-autoupdate.md` §5.4（309–317 行）與 `I4/pipeline/assemble.mjs:73–95` 一致：證據到期／EPS 窗口遇新季報，分數保留、標原因、退出優先席；不是一律整版停更。規則有效期外、approval 不合格、公告抓取失敗／不明才擋發布。`pipeline/core.test.mjs:88–93` 已驗退出席位語義。請 Claude／Pi 複核這個文字修正；本輪不變更既有規則或已驗數字。

常態不代表永久不失效：`calendar.mjs:isTradeDate` 拒年度外日期，只有 2026 日曆；現行規則 effectiveTo、採用 approval validUntil 都到 2026-12-31(Thu)。應另排日曆與規則續期工作，不靠拿掉試跑 gate 解決。判斷包局部有效期也要持續盤點。

### A2 B1 最小版一起做：修改，保留 launched attempt，明列不可觀測部分

建議最小修改範圍如下，包成同一候選；不碰 engine、renderer、packet schema、timer 時段或 research：

| 檔案／責任 | 最小做法 |
| --- | --- |
| `I4/pipeline/run-live.mjs` | 在 `withRunLock` 之前建立獨立 attemptId／startedAt，外層捕捉 busy／lock unavailable；所有 success、STOP、holiday skip、early already published、前置驗證例外皆落紀錄。scope 分 requested／actual；未走到 runScope 就寫 unknown，不把預設 full 當事實。 |
| 新 `I4/pipeline/attempt-history.mjs` | `runs/history/<attemptId>.json` 以排他建立、0600 保存終態；觸發來源、runDate 與完整年／星期、scope、reasonCode／passed gates、開始／結束／outcome、是否 busy。attemptId 不共用市場 releaseId，避免同日重試碰撞。只存白名單安全欄位，不存原 error.message、env、HTTP headers／body。可另有不可變 started 記錄，以識別 killed／逾時而缺終態。 |
| `I4/pipeline/publish.mjs:107–117` | `writeRunStatus` 從 previous 保留 `lastFailure`（attemptId、時間、scope、原 reasonCode）；下一次成功另記 recovery，不抹歷史。started 紀錄不可寫時先阻止新發布；終態 history 落好再更新其公開摘要。若 current 已切換後終態寫入才失敗，明留 journal／recovery-required，不把它說成「沒有發布」或完整可追溯。 |
| `I4/pipeline/watchdog.mjs:14–18` | 明確把 deadlineState 與 run 原因分開；保留 lastFailure。它目前 spread previous 但覆蓋 reasonCode，僅加欄位仍須驗成功路徑的重建 status 不丟欄位。 |
| 對應測試 | `pipeline/live.test.mjs`、`early.test.mjs`、新增 history 測試及 status／watchdog 的既有測試位置；consumer 相容性以 P3 隔離 fixture 驗證新增 status 欄位。 |

限制不能省：`run-lock.mjs:8–20` 的 busy 發生在 callback 之前，故只改 `runLiveLocked` 留不下 busy。systemd oneshot 還 active 時，另一 timer tick 可能根本不啟動新程序；程式紀錄只能證明**實際啟動的 attempt**，不能承諾每個排程 tick 都有 history。O1 同一窗口補讀 journal／unit 狀態定因；缺原失敗 gate 照實保留，不把昨日故障歸因 FinMind 延遲。

本週獨立 monitor 可先改善 watchdog／publisher 共用 run lock 的失明風險；不建議本次順手重構 `scripts/imap/production-maintenance.mjs:10` 的鎖。history 原件仍在 private runtime root，reader 只看去敏摘要；容量／保留界線先定好，不能以常態為名無界增長或刪原件。

### A3 測試範圍：修改，日期測試必須走真 runner，先查三個 P0

支持開發離線 tests＋測試機 full／early 各 30 組 × 2 輪（共 120 組）。這是 current 子集，不是完整 540 組矩陣；測試機僅重播封存 raw/cache、timer 維持 disabled、FinMind 0 呼叫，使用合成日期的案例明標 fixture，不冒充當日行情。

最少需要以下語義驗收：

1. `scheduled=true` 的真 `runLive` 路徑在 2026-10-16(Fri) 與下一個交易日通過其他 gate 後可發布 early／full；新日曆／baseline／官方資料都用隔離 fixture。只測 trialEnd 或 CLI 沒出現舊錯誤碼不算。
2. 規則／approval 到期、公告缺／空／錯日期、關鍵股缺件仍擋且 current 不變；證據到期／新財報仍依原契約退出優先席。驗 holiday／週六 scope，不能把每日更新改成假造休市新交易日。
3. STOP→watchdog deadline→成功、busy、skip、早版重試、前置 throw、killed／寫檔失敗：history 不覆寫、lastFailure 保留、真 run gate 與 deadline 分得開，沒有秘密字串。
4. B14「非空部分 cache→來源完整→重試」與 P-B3 公告失敗／freshness，用封存或 injected fetch **今天先做離線查證**；`early.test.mjs:179–187` 已有公告空資料擋發布測試，但不等於已覆蓋 cache freshness。若重現阻斷明日包或錯收公告，最小修正另列、重審 manifest；不預定全部延至下週，也不先清正式 cache。
5. P-B2 在 P3 本週接線驗收：freeze／consumed 後出現 earlyMismatch，要有阻止受影響主張與新 revision 的流程（見 B）。其責任與 P4 renderer 改版分開。

時間估算：gate-only 候選與 runner 日期測試約 1–2 小時；B1 歷史／status 約再 2–3 小時；離線故障案例與複審預留 2–3 小時；staging 打包、切換／回滾／HTTP bytes 與 120 組預留 1–2 小時。合計約 6–10 小時，不保證連續一次完成。參考當版既有收據：`W4/.tmp/imap-v32-resume2-current-{full,early}/receipt.json` 兩輪各 30 組原耗時 511／458 秒，合計約 16 分鐘；不含此次準備、注入與複審。本輪沒有跑 tests，不能稱候選已綠。

### A4 正式窗口：修改，優先週四上午；需特權但登入是條件式

**反對週三 23:00 開始並承諾「部署當天早晚各成功一次」。** 當天早版已過、22:40 full 還可能在跑；週四上午更容易保留同一天自然排程驗收。

`P4/scripts/imap/imap-admin:106–108,128` 只接受 root-owned `/opt/jcv-imap/approved-bundles.json` 已釘選的 exact tar SHA；reader／deploy key 都不能核准新程式。因此新 bundle **一定要 O1 特權核准窗口**。可沿用已存在、當時有效的 O1 管理 session；若無就安排本人 gcloud 登入一次，由 O1 做受限臨時入口／核准／撤銷。T 是否生效不是部署的必然判斷條件，也不能說今天沒驗跨日就一定現在要重登。現有 reader／deploy SSH 自己不依賴 gcloud。

部署 helper 的 `rebuild()` 會啟動 live service：週四上午 scope 可能是 full、evaluationDate 是前一交易日，不會產出尚未收盤的週四早版。窗口前要檢查 replay raw/cache 完整性與預算；若要保證驗收重播不新增 FinMind，須由 O1 明確封鎖 fetch miss 並留 0-call 收據。之後同日 15:10–16:40 真 early、18:30／20:00／22:40 真 full 為自然日運行驗收，不能拿上午歷史重播替代。

窗口至少保留 60–90 分鐘：核對 live identity／容量／無在跑 publisher與部署、備份原 allowlist／program／payload／status、加入唯一已複審 SHA、部署與 readback／回滾演練、其他既有服務基線、撤臨時權限。不擴讀正式秘密、不順便改 nginx 或 timer。本輪未進特權窗口。

## B. 週三 Podcast：逐段表態

### B1 P3 owner 接線及 17:15 凍結：同意契約，修改「錄音時點」與 mismatch 閉環

`P3/podcast/review/imap-ep63-wiring-2026-10-13/codex-brief.md` 已明列 EP63、當日早版、research／writing／consumed 同 SHA、缺件延後主張與禁止事項；這是已派接線 brief，尚非交付／驗收收據。`deploy/systemd-user-formal/jcv-podcast-recording-refresh.timer` 的 17:15 是**刷新 tick**，不是本人實際錄音時間，也不證明 17:15 完成後續研究、寫稿和 recording-ready。P3 要驗實際 lane 執行順序、當集 registry 與完成時間；不能在原先早間 research 已 consumed 舊包後直接換 SHA。

原 consumer `W3/podcast/tools/prepare-industry-map.mjs:158–162` 只查 normal／OK／failures=0，未檢 `earlyMismatch`；205–212 行在已消費時不抓遠端。因此 Telegram 發告警仍不足以阻止受影響稿件。**本週至少補 P3 pre-consume／錄音 preflight 檢查被凍結 earlyReleaseId 是否遭後續 full 對帳否定；若已消費，保留原件，阻止受影響名次主張並由 P3 明開新 revision。** 凍結不能因監看結果被默默改寫。錄音後才發現時須有更正／下一版回收的 owner 承接，不宣稱能取消已錄事實。此變更需 P3 自己做並驗收，本輪未改 P3。

### B2 週二提供唯讀驗證／週三 16:45 告警：同意，補精確 tick 與預演

本輪現在是 2026-10-13(Tue) 凌晨，latest 仍是週一，不預寫今天早晚成功。週二早版一成功就提供 P3 原 bytes、releaseId／市場日／scope、SHA、status；不必等晚版才驗早版 contract。當晚 full 成功後補對帳；若延遲仍如實交早版與待確認狀態。

週二用已驗早版做隔離 P3 預演：正常早版接受、舊交易日／錯 SHA／status mismatch 拒收、兩 phase 綁定、已 consumed 換版拒絕、mismatch 阻止使用。週三 16:45 是來源失敗的提前告警；當日 16:40 attempt 若仍執行，告警需寫「截止目前未取得」，不能倒推第四次已失敗。10 分鐘 timer 不保證剛好 16:45，須加專門 tick 或明列最晚 16:50；建議專門 16:45 check，17:15 再作最後 refresh。刷新仍無合格包時延後排名主張，其他節目製作照 P3 流程。

### B3 週三不部署：同意

週三 IMAP 正式程式與時段保持當版，集中驗當日早版→P3 freeze→錄音前核對。P3 接線候選與自身 runtime 驗收由 P3 工單處理；不能把 P4 不部署誤寫成 P3 已上線。完整市場熱度／KPI 在早版仍可能是前一交易日，P3 文案須分清早版代表股評分與 full 市場統計日期。

## C. Telegram 告警：逐段表態

### C1 開發機監看：同意位置，修改常駐與健康假設

每 10 分鐘一輪 status＋latest，全天 144 輪、288 個 SSH command；source 無 run lock，最新兩次合計約 1.6 秒，適合本週先用。status 每次約 16 KiB，無需每輪下載完整 packet。依 reader 正式預設的 fixed identity／host alias／pinned hosts 呼叫，不使用 deploy status 的部署鎖與 audit 路徑。latest／status 分兩次讀有切版竞態：ID 不一致只允許一次有界重讀，仍不一致報 unknown，不能拼成正常。

單次 SSH 保留 20 秒總期限、monitor 自己 nonblocking lock、失敗有限重試／退避；reader timeout、認證拒絕、壞 JSON、過久無成功取樣各要事件，不能當「無新失敗」。用市場 calendar 算當日 scope 的 deadline，不能只看 nextExpectedAt（晚間重試可能已把它推到下一交易日），也不能把 lastSuccessAt 等同當日 early 成功。linger 已開但新 unit 尚未安裝；enable／開機恢復與 missed tick 都須另驗。Persistent=true 只補一次錯過，不代表每個漏掉的 10 分鐘 tick 會重播。

外部 monitor 解開 run-lock 盲點，但它跟 P3 sender 都在同一開發機；整機／網路／Telegram 故障時不能自己保證通知。缺摘要可能是故障或延遲，不能由一個沒收到就唯一定位。每天人工／P3 preflight核對最後 monitor 取樣與 sender receipt；不必本週新增第二台機器。

### C2 事件與每日摘要：修改

支持當日早版 deadline、full 19:30 deadline、earlyMismatch、到期／連續失敗及恢復；full 超時不因早版正常就消失，也不等兩次失敗才通知 deadline。觀測到 mismatch 的延遲最長約一輪加 retry，不能稱即時；只讀 latest/status 也可能漏掉兩次取樣間已被覆寫的 transient failure。B1 lastFailure 摘要可改善失敗保留，真正所有事件仍需持久事件歷史／已確認收件游標，列下一階段契約。

R016 帳本目前限定事件告警，**每日摘要是 Claude 新增建議，不併入既定授權默認每天發**。可在後續整合明列為選配；若採用，19:45 只能寫當時已知狀態，因 20:00／22:40 還有重試。建議 23:00 摘要或 19:45 明寫 full 尚待重試；不能保證今天未收到就是告警服務壞掉。

### C3 重用 P3 發送／outbox：同意，修改成 P3 owner 持有 sender 邊界

`P3/podcast/tools/lib/telegram-transport.mjs:11–24,62–81` 可在 Linux/Node 呼叫，只依賴內建 fs／https；成功定義 HTTP 200 且 ok=true，10 秒 timeout。`production-notify.mjs:343–354` 是節目次要通道，入口可能 disabled／缺設定而回空。**不能直接把 Podcast notification 的空陣列當 IMAP 發送成功。**

已有較小入口 `P3/podcast/tools/send-ops-alert.mjs:37–66` 可由 P3 owner 封装使用，但會寫 P3 log／ops-alert state，按標題＋內文去重一小時且持續問題會重送；CLI 不保證 send_failed 就非零退出。P4 monitor 要收到結構化 action／outcome 收據，不能只看 exit 0；IMAP outbox 以 stable eventId 管 pending／sent／failed／recovered，body 不夾每次取樣時間造成去重失效。

需 P3 同意的具體事項：同 bot／chat 的 IMAP 用途、可接受事件與頻率、P3-owned sender adapter／既有入口、runtime user 與憑證留原處的讀取方式、P3 log／dedupe 寫入範圍、重試與維護 owner、本人實收驗收。因設定實際指向 P1 檔，若需改檔權限／位置還涉及其 owner，不能只靠 P3 同意搬 credentials。建議 monitor 只交事件，P3-owned sender 在其原入口讀憑證；不讓 P4 source 解析／複製整份 `.env.local`，也不在本輪建立 adapter。

### C4 本人實收驗收：同意，補失敗路徑

先隔離 mock 驗成功、timeout、HTTP／ok=false、缺憑證／disabled、錯回覆、重複／重啟及 outbox 恢復，均不打 Telegram。真驗收另由 P3 sender 發唯一具 eventId 的測試，本人回覆有收到，保留 sender 接受與本人實收兩份證據；API sent 不等於已讀或工程已承接。再以固定合成 incident 演練一次告警→恢復，事先明標測試，不拿真行情造事故。本輪沒有發送。

## 建議時間表（Asia/Taipei；未執行的施工窗口）

| 日期／時段 | 工作與交付門檻 | 本人／特權需求 |
| --- | --- | --- |
| 2026-10-13(Tue) 上午～14:30 | 三方整合本輪差異；P4 準備 gate+B1 隔離候選、離線查 B14／P-B3；P3 接線與 mismatch／同 SHA 預演；P3 owner 定 sender 邊界。 | 本輪三項裁示不重問。若後續施工範圍需授權，拿具體檔案／manifest／測試候選交本人；不現在開正式管理窗口。 |
| 2026-10-13(Tue) 15:10～16:45、晚間 | 沿既有早版 ticks，首次成功即提供 P3 唯讀原件；16:45 欠件明報。18:30／20:00／22:40 觀察 full／對帳；不加 FinMind 探測。經授權的開發監看／P3 sender 候選若驗好，當日做唯一實收測試。 | Telegram 測試只需本人回覆實收，不需 gcloud 登入；不因 owner 同意 bot 就改 P1 憑證。 |
| 2026-10-14(Wed) 上午～14:30 | 完成 P3 fixture／runtime檢查、registry／lane 時序確認；P4 候選離線回歸與 staging 封存重播／複審可繼續，IMAP 正式不部署。 | 本人無預定登入需求；錄音實際時間由 P3 確認。 |
| 2026-10-14(Wed) 15:10～17:15 及錄音前 | 當日早版 producer；16:45 獨立 deadline check；17:15 refresh，合格當日包 freeze，同 SHA 寫 research／writing／consumed；錄音 preflight 核 mismatch／資料用途。缺件就延後主張。 | 本人使用／錄音；17:15 是刷新時刻，不承諾該秒稿件已可錄。 |
| 2026-10-14(Wed) 17:15～22:40 後 | P3 結果留回執；若 full 對帳否定已用早版，告警並走新 revision／更正承接。P4 凍結候選 exact tar／manifest、Claude 複審 PASS、staging 結果與 rollback 計畫。 | 不安排週三深夜正式部署；不把當日晚版成功當明日候選已驗。 |
| 2026-10-15(Thu) 09:00～10:30（預約；最晚12:00收窗） | O1 前檢、核准 exact SHA、最小部署、native bytes／selector／status／原基線核對與回滾、撤臨時權限。僅候選全部 PASS 才執行。 | **09:00 預留本人一次登入**：先查是否已有有效 O1 授權路徑；需重新登入才請本人當時做，不預先無效重登。必要特權工作由 O1 承接。 |
| 2026-10-15(Thu) 15:10～16:45、18:30～22:40 | 新候選第一次自然同日 early／full 成功、對帳與 monitor／sender readback；19:30 未有 full 就告警並續觀察既有重試。 | 不需再次登入，除非真故障要另開已界定維護窗口。 |
| 2026-10-16(Fri) 14:00 前～22:40 | 14:00 前確認常態候選／SHA 已在位；從15:10早版開始，證明五日限制不再擋，再驗 full／對帳與告警恢復。 | 若週四未成，保留週五09:00～11:00救援窗口；僅需登入時才請本人，不能等15:10才發現白名單沒核准。 |

週四截止前若 B1 候選仍有未解問題，分離已驗的 gate-only bundle 走同樣複審／staging／O1 門檻，優先保障 R014 在週五早版前生效，B1 明列尚未交付；不能臨時只關掉所有 gate 或縮測冒稱合併版通過。若安全候選仍未通過，立即明報 R014 deadline 風險，不帶紅燈硬上。

本輪交付只到本文。待 Claude／Pi 整合到具體施工／驗收工單；不把本人常態與管道決定擴成已執行的正式窗口、P3 寫入或通知。
