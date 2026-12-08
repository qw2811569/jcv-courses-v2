# IMAP S3 告警候選與驗收（R2 修復 build-r4）

日期：2026-10-22(Thu)。輸入 exact HEAD：`1ef3e776e63f8204370bbd2f55a6b9e8b9a1bbe8`。

**本輪是修復，不是獨立審查或 ACCEPT。Pi 只有檔案讀寫工具，未執行測試、Git/native 核身、部署、正式 socket、FinMind 或 Telegram。真送仍須本人另核部署窗口。** `prior-pi-r2.md` 的 NO 保留：R1 B1/B3 原反例已關閉，R2-B2 completed STOP 漏報仍是本輪修復標的；不把修復算新一輪 NO，也不消除 NO2/NO3 歷史紀錄。

已讀主責 `local-test-r3.log`：47 tests／47 pass／0 fail／0 skip，11975.790824ms，SHA256 `282bb97562eba474a7ee2ec09bc79b903de9e8bdbab2948d659b314e14b085f7`。這是**舊 HEAD fake-only** 收據，沒有覆蓋本輪；其中 STOP 全空斷言正是漏報。R1 35 tests／29 pass／6 fail 的負收據依前審保留（SHA256 `fb5a100067b0e83a598c922b39a5c72c718949bcba9d51b90d838bf24fd04b43`）；本包未提供該原 log 或 sparse 缺件負 log，本 worker 未自行核驗。主責須另存新測試對舊 HEAD 的修前負收據，再在修後 exact commit 重跑。

## 四份交付與操作界線

- `scripts/imap/production-monitor.mjs`：readonly lifecycle 新增 terminal STOP 證據；以 attemptId 持久化 single-failure，與既有 orphan 共用原事故 ID。
- `scripts/imap/production-monitor.test.mjs`：保留原 scripts 回歸核心斷言，僅修正錯誤的 STOP 空事件預期；補 STOP／覆蓋／安全文字／壞 snapshot／原 ID／retention filesystem 案例。
- 本文件及 `docs/specs/imap/reviews/2026-10-22-stability-s3-pi.md`：契約、模式限制、主責驗收與交接。

未改 producer、舊 monitor／測試、unit、workflow、package、計分或每日20次／額度邏輯。候選 unit 仍 sender disabled、十分鐘 Persistent timer、180秒上限，未安裝或啟用。publisher 有效30min 須在部署窗重新核實，不以 source 註解代替 native 證據。

**不要執行任一 monitor CLI 作 smoke。** 舊 CLI 會 SSH，新 CLI 雖 disabled 仍讀預設 runtime。新 CLI live 需 `--enable-live-socket --deployment-approved` 且固定 `/run/jcv-imap-alert/sender.sock`；flags 不是操作授權，本輪禁用。注入 sender 僅限 mock，mock-sent 不冒充 live 接受；import 不啟動 reader、writer 或 transport。

## R2-B2：有 finish 不等於成功

### 真 producer 與漏洞

對照 `pipeline/run-live.mjs` 及 `pipeline/publish.mjs`：`publishAttempted=true` 之後若 `publish()` 在取得 siteLock 前失敗，publish callback/finally 未進入，內層 catch 又因 publishAttempted 不補 status。可產生合法內層 STOP＋matching finish，但舊 full/status 仍 normal/failures0。另一反例是 STOP 後另一 ID 已成功，status/latest 在首次 poll 前回正常。兩者均不能只靠 latest 或 consecutiveFailures 偵測。

### Lifecycle 證據

`readAttemptLifecycle()` 回傳 `unfinished, failed, published, inventoryBytes`。`failed` 僅收：

1. 精確檔名／UUID v4、合法 start 和 finish，same attemptId／startedAt、合法先後時間、report shape/context 均驗證且讀回不變；
2. start `scheduled === true && historicalReplay === false`；
3. finish.report.status **明確等於 `STOP`**。

每筆為 `{attemptId, startedAt, finishedAt, reasonCode}`。reasonCode 僅作 `safeReason()` 白名單查表輸入，不能直接插入訊息。原 report、message、path、error、未知 reason 均不轉發／存入 outbox；unknown reason 只用固定安全 fallback。STOP 證據不需要 release payload 或 status/latest 持續 stopped。

**所有 matching finish 皆不是 orphan，但只有明確成功／skip 分支才不需失敗事件。** 外層 STOP（無 scope/date）及內層 STOP（有 full/early context）都通知。`IMAP_PUBLISH_BUSY` 是已真正開始後的 STOP，不能與獨立 `busy` receipt 的 lock-busy-not-started 混為一談。未知 terminal status／缺欄位仍 fail closed → reader-unavailable，不猜成功。

### 原 ID 與 outbox

- terminal STOP 新事故沿用 `single-failure` 類型，落盤 `attemptId, startedAt, finishedAt, failureReason`（安全白話）、持久 event ID、固定文字與建立時間。
- 去重跨 `single-failure`（有 attemptId）及既有 `attempt-unfinished` 共用同一 attemptId 索引。兩次失敗不同 ID；重啟／跨午夜／後續成功／receipt 消失不刪事故或換 ID。
- 同 attempt 先已有 orphan，晚 STOP **只補 finishedAt／safe failureReason**；保留原 type/text/createdAt/ID、delivery state、backoff。已 sent/mock-sent 不重送，dispatching/unconfirmed 不盲送；rate/BUSY 到期仍只重試原 ID。原訊息已送時不再發另一封 STOP；未送 orphan 仍用原「完成未確認」文字，不冒稱是新事故。
- lifecycle 在 release snapshot 前獨立驗證；壞 status/latest/run/packet 不抹掉本輪已驗失敗。壞 lifecycle 自身仍安全拒絕，不能以失效證據建事故。
- **歷史 terminal STOP 是一次性事實，不加永久 active，不偽裝為仍在執行。** 目前 active 仍由現況條件及真正無 finish orphan 決定；健康後可 active=[]，但尚未送出的事故仍在 outbox。
- 當 snapshot.run.attemptId 明確綁同一 STOP，per-attempt 事件取代該輪 aggregate single-failure 通知，避免同一已識別 STOP 再建 generic ID；stopped 的 active 條件不被消除。沒有可驗 attribution 的 legacy status-only failure、連續兩次 threshold 等 aggregate 條件仍獨立處理，不從近似時間／count 猜是哪次 attempt。
- journal schema 保持 `imap.monitor/v1`；接受無 terminal 欄位的既有 orphan、無 attemptId 的舊 aggregate single-failure。跨上述兩種 attempt 事件檢查重複 identity；不清 journal 或補造已送證據。

### 模式誠實（不可宣稱精確排除失敗 preview）

真 start **沒有 preview 欄位**，STOP 也沒有 preview 標記。`scheduled=true, preview=true` 的失敗與排程正式失敗可能完全相同。因此本輪採保守契約：**scheduled=true 且非 historical 的合法 STOP 一律通知，失敗 scheduled-preview 同樣告警。** 文字只說「更新回報失敗」，不斷言確實發布、未發布或 SIGKILL。

`scheduled=false` 的 manual/preview、historicalReplay=true 排除於 attempt 事故；明確 `PREVIEW_GATES_PASS_NOT_PUBLISHED`、`NO_EARLY_SESSION`、`EARLY_ALREADY_PUBLISHED`、LOCAL_PUBLISHED 不報 terminal failure，獨立 busy-not-started 亦不報。失敗 mode 不可觀測，不能猜不存在的 preview 欄位；若未來要求失敗 scheduled-preview 精確排除，必須另審 producer 的可驗模式證據，不屬本輪 readonly 修復。

## 既有 R1 修復契約保留

### B1：calendar 毫秒

`productionConditions()` 沿 producer 移除 `toISOString()` 的毫秒尾碼再傳 `expectedTradeDate()`。不修改 calendar 年份／日期 gate。`.987` 健康真暫存 filesystem fixture 必須純條件與 monitor 均 active=[]、無 events/delivery，不准以 reader-unavailable 假通過。

### B2：程序死亡／無 finish

唯讀配對真 `runs/attempts/<UUID>-{start,finish,busy}.json`：

| phase | 欄位與驗證 |
| --- | --- |
| start | schema:imap.attempt/v1、attemptId、startedAt、state:started、runDate、evaluationDate、scheduled、historicalReplay；兩日期可 null，否則嚴格 YYYY-MM-DD；旗標 boolean |
| finish | 同 schema/id/startedAt、state:finished、finishedAt、report；必有 matching start，時間有序非未來，report identity/context 配對 |
| busy | 同 schema/id/startedAt、status:STOP、reasonCode:IMAP_RUN_BUSY、state:lock-busy-not-started；不可混同 ID start/finish |

固定根／固定檔名、一般檔、O_NOFOLLOW；拒絕 traversal、symlink、未知 lifecycle 欄位、壞日期／ID、孤立 finish、超量／超大／競態。start/busy4KiB、finish256KiB；opendir 最多8192檔，超限 fail closed，不截舊事故。immutable receipts 與 inventory 均讀回比對。不碰 publisher run.lock/publish.flock、不探 PID、不寫 producer。

start.startedAt 在進 run lock 前建立，start 在鎖內寫；最多5分鐘 lock wait 已含 service 總時間。scheduled 非 historical 的 start **滿30分鐘無 finish** 才排 orphan，健康舊 full/status 不能遮蔽。29m59.999s 不報。另一 ID 成功不能完成舊 start；原 orphan 無 finish 仍 active，不能靠新成功發 recovered。合法晚 matching finish 清 orphan active，原事故仍保留。

同樣無法區分 scheduled-preview 在 finish 前死亡，故只說「完成未確認」；不聲稱確實發布失敗或程序被 kill。

### B3：candidate／啟用／retention

strict `site/current → releases/<id>` 重建 latest，沒有實體 site/latest.json 契約。歷史 full 僅接受：本輪驗證 current、合法 status.previousReleaseId、或配對 LOCAL_PUBLISHED finish。成功 return 在 switchCurrent/finally 之後；另驗 releaseId/scope/date、matching start context、固定本機 target、staging UUID 及 G-PUB-01。`release-path` 只合成期望路徑，不要求退休 payload 存在，也不按 report.path 開檔。

served inventory 只證 candidate bytes，preview/STOP/skip/latest 成功字樣單獨均不是啟用證據。被採用 full 的 payload 必須仍在且驗過 SHA/bytes/schema/coverage。保留 full 跨多 early、skip、週末；legacy 歷史缺 current/previous/成功 receipt 則保守報無可驗 full，不造收據。

**retention 只刪 served 歷史、保留 internal receipts。** 本輪補真 filesystem fixture：合法成功 finish/internal manifest 保留，舊 served directory 真移除，新 current early＋previous full 健康，snapshot/monitor 仍通過。不強讀已退出 inventory 的退休 packet。沒有為此放寬成功驗證；若真正需要的唯一 full 已退休／不可驗，stale 仍應報。

## 其餘唯讀契約

候選 producer 根 `/var/lib/jcv-imap`、S3 自有根 `/var/lib/jcv-imap-monitor` 仍是候選配置，不是本輪 native 已驗事實。

- internal/public manifest schema、release ID/scope/date、雙 manifest packet 資訊一致、public 原 SHA/bytes、完整 packet SHA/bytes/schema、20方向／20重估；ID 驗實際日期及 HHMM，不硬等於 marketTradeDate。
- status schema normal/stopped/stale、scope、安全 reason 格式、failure count、booleans/times、active/previous ID；失敗 status.scope 可不同於仍服務 release。
- calls date/calls/limit 固定20，舊日期當日用量視0；拒未來日期／非法計數。quota used/limit/remaining/reserve/checkedAt 一致、非未來，只讀 cached receipt，不呼 user_info。
- run 無 schema marker：UUID attemptId、finmind actualCalls(0–20)/cacheHits/quota，若有 finmindCalls 須一致。日期標籤含完整年份＋星期；外／內 STOP、skip、early-already、LOCAL_PUBLISHED／PREVIEW 各依真 producer shape；busy 不冒充 latest，未知 status 拒絕。
- snapshot 後重讀 calls/quota/run/inventory/status/latest/attempt inventory；另選 full 的 bytes 亦重讀。跨檔非交易、不能保證捕捉 ABA。path-based lstat/O_NOFOLLOW 不是 openat 沙箱；可信祖先 ownership/readonly ACL、producer 原子 mutable 更新與 release 不可變性都是部署前提。
- 缺件、壞 UTF-8/JSON/shape/SHA/bytes／競態轉安全 reader-unavailable，不輸出例外或路徑、不回滾既有發布。SHA 僅一致性，非行情雙證。

## 條件、文字與排程

單次失敗即入 outbox，不等兩次；連續兩次另加 threshold，stale／過期 deadline／earlyMismatch 分別告警。交易日早版16:45、full19:30；當日 full 可滿足早版。full 距已完成交易日 >1 session 或無可驗 full 告警，週末／休市不多算，跨年缺 calendar fail closed。

daily20 不變；剩餘小於估計17通知。**full17含 quota 查詢，只是現行模型，不是實測成本或 cache 保證。** cached account quota 低於 estimate+reserve 或非當日另告警，monitor 不額外查額度。

nextSchedule 沿既有 timer：平日15:10/15:40/16:10/16:40早場、18:30/20:00/22:40 full，週六10:00 full；休市早場 skip、晚場及週六可嘗試前交易日重播，不保證成功。固定繁中訊息含安全原因、完整年份＋星期及「**事件建立時的下一次排程**」；rate/BUSY 延遲送仍用原文字，不把舊排程當成送出時未來。不含 raw error、路徑、憑證或未知 reason code。

## 持久 outbox／sender（不變）

ID=`imap-s3:<持久namespace>:<序號>`；事件與 active 同一 atomic journal，0700目錄／0600檔、file+directory fsync。送前先落 dispatching；crash 後 unconfirmed，不換 ID 盲重送。午夜不 expire、恢復不刪事故。recovered 仍須無 active、normal/failures0、lastSuccessAt 不早於 aggregate incidentSince；它不是先前事故已送達證明。

| 回覆 | 結果 |
| --- | --- |
| sent／deduped prior_status=sent | event_key 必綁原 ID SHA；live 才記 sent，僅 transport 接受，非本人已讀 |
| mock 接受 | mock-sent；跨非 mock 轉 unconfirmed，不算 live 接受、不自動補送 |
| rate_limited | 原 ID、尊重 retry_after_seconds 且至少60秒 |
| BUSY/BROKER_BUSY | 原 ID，10分起退避、上限1小時 |
| disabled | 原 ID 保留退避，不是成功 |
| timeout/network/error/claimed/error dedup/壞回覆/dispatching crash | unconfirmed，人工核對，不自動重送 |
| ready/dry_run/缺prior/錯hash | 不當成功 |

AF_UNIX newline `{action:"send",event_id,text}`，16KiB request／4KiB response 白名單；預設15秒、最多20秒、每輪最多6筆，候選 unit 整輪180秒。journal 壞件／時鐘倒退非零停、不清空。pending/journal 不是送達證據。

## 一小時 SLA 與尚未證明

起點仍是**故障發生**，含未寫 status/latest 的死亡。無 finish：30min 上限＋最多10min poll＋180秒工作（另少量 timer 精度）設計約43min；合法 terminal STOP 下一 poll 即建事故，後續成功不能遮蔽。這是設計預算，**不是 native SLA PASS**。

自然 timer、FS耗時、broker可用、backlog及 rolling6/h、30/day 都可能影響接受。限速／通道不明／at-most-once 無法保證1h，一律 FAIL/PENDING，不把排隊算接受。8192 attempts（finish 最多256KiB且讀回）、1024 releases、8MiB單檔讀取門檻及 outbox16MiB 讀寫上限不是整體容量／180秒性能證明；outbox 不壓縮，完整混合 backlog 壓測仍待辦。

### 16MiB outbox 寫前容量子項（2026-11-04）

`durableJson` 與讀取共用 `MAX_OUTBOX_BYTES`。先把 JSON 與尾端換行序列化為單一 UTF-8 Buffer，超限立即回 `MONITOR_STATE_INVALID`，尚未進入該 helper 的 mkdir／open／temp／rename；實際落盤沿用同一 Buffer。原 outbox 的 ID、文字與 bytes 保留，不截斷或刪事故，也不提高上限。外層原有的 root／lock 操作仍保留，這不是整輪零 filesystem 操作的保證。

新增 synthetic／fake-sender 回歸涵蓋恰好16MiB可寫可讀、多byte enqueue 使首次持久化超限1byte，以及 sender 回覆後才超限的不同時序。首次持久化被拒時 sender 必須為0、原檔 SHA與 bytes不變、無tmp殘留，下一合法poll仍可讀。若 `dispatching` 已落盤且 sender 已被呼叫，超限只保留最後成功落盤的 `dispatching`；以真正新 Node 程序重啟後須轉 `unconfirmed`，沿原ID且不重送，不能宣稱 sender0 或未送達。

舊 source `fd917ba4f1f0bd8e3466c849ab1eeb5e9c468529c1e01eb0b84b6ea51d91b88a` 配同一批新測試的負件已保存：合法 journal 16,776,616 bytes 被寫成16,777,408 bytes，sender曾呼叫1次，下一poll回 `MONITOR_STATE_INVALID`。原始 RED、修後回歸與同head全檢留在工單 `P4-18-outbox-write-cap` 收據；原S3審查額度、NO收據與必要Claude待審保留，不把本子項升為 native權限、真送、自然timer或一小時SLA通過。

#### JC-6 完成定義核對（2026-11-12；起點 a15c6ee）

| 完成定義 | 已有／本次補／仍缺 | 可核對位置 |
|---|---|---|
| 讀寫共用 16MiB；UTF-8 bytes 含換行，寫前 guard；exact 合法、+1 拒絕 | 已有 | `production-monitor.mjs:21,350–354,368`；`outbox16MiB：恰好上限的合法 journal 可完整寫入並讀回`、`outbox16MiB：多byte事故使首次持久化超限1byte時保全原件且sender0` |
| 超限 throw `MONITOR_STATE_INVALID`；保全原 bytes／SHA／ID／文字且無 tmp | 已有 | `durableJson` 在自身 mkdir／open／rename 前檢查；首次超限測試比對全部 bytes 與 SHA diagnostic，檢查 tmp；外層 root／lock 操作界線如上 |
| 首次 enqueue 超限 sender 0；合法後續 poll 可讀原 journal | 已有 | 首次超限測試的 `calls === 0`、`next.status === 'checked'` |
| sender 返回後超限保留 durable dispatching；新程序轉 unconfirmed、不重送且沿原 ID | 已有 | `outbox16MiB：sender回覆後超限保留dispatching，真重啟轉unconfirmed且不重送`；另驗新 PID、重啟 sender 0、delivery 空 |
| 繁體 multi-byte 邊界、沿用 fixture／temp／monitorFake，原斷言保留 | 已有 | `fillJournal(..., true)` 與三項容量測試；移除 a15c6ee 新增區塊並還原 import 後，測試逐 byte 等於 guard 前版本 |
| 舊 source 配相同新測試 RED，且重現下一 poll 失讀；目前 source PASS 原輸出 | 本次補 | JC-6 proof artifact 的 `red-inputs.json`、`red-outbox.txt`、`pass-outbox.txt`；舊 source 取自 `bed4b54`，SHA256 如上，兩份測試 SHA256 相同 |
| 必要 Claude exact-head 審查 | 仍缺 | 保留待審；本次 Herdr Codex reviewer 不取代 Claude 簽核 |

本次容量重跑：舊 source 為 1 PASS／2 FAIL，確實將 16,776,616 bytes 寫成 16,777,408 bytes、sender 1、下一 poll `MONITOR_STATE_INVALID`；目前 source 三項全 PASS，首次超限保持原檔 bytes／SHA、sender 0 且下一 poll checked，sender 返回後的超限則保留 16,777,216 bytes 的 dispatching。RED 隔離副本必須帶入 frozen score-engine 與 syntheticApproval 使用的 review 原件；首次缺少 import closure 的失敗另存，不算容量 RED。

核對未發現功能缺口，因此本次僅補文件；`production-monitor.mjs`／`production-monitor.test.mjs` 逐 byte 等於 a15c6ee。`scripts/ci/` 的 11 個檔案內容、blob 與 mode 等於 eca42b48；僅跑兩項 Python 測試與三項 `bash -n`，不執行 CI 安裝／註冊／網路腳本。完整測試原輸出與 `git diff --stat` 隨 JC-6 proof 保存。8k/1k、native／自然通知／一小時門與正式驗收仍缺，均不屬本次範圍。

部署、native VM 身分／UID/group／readonly ACL（含 attempts）／socket權限與 broker版本／絕對node入口／sandbox／完整import closure（含 schema/Ajv/flock helper/sh/cat）、性能與crash durability、有效publisher30min、自然timer、真送／手機實收／十交易日均未證。獨立 Pi R3 與 Claude 真跨模型複審另行進行；修復者本輪不是獨立簽字。

## 主責驗收（開發 checkout；Pi 全未跑）

先以**本輪測試＋舊 HEAD source**保存修前負 log，尤其是 inner STOP、後續成功覆蓋、兩 ID／壞 snapshot；再套修後 source 保存 exact commit、完整去敏 log。不要用舊47 pass代替。

```bash
node --check scripts/imap/production-monitor.mjs
node --check scripts/imap/production-monitor.test.mjs
node --test --test-concurrency=1 scripts/imap/monitor.test.mjs scripts/imap/production-monitor.test.mjs
npm test
systemd-analyze calendar '*-*-* *:00/10:00 Asia/Taipei'
systemd-analyze verify scripts/imap/units/jcv-imap-monitor.service scripts/imap/units/jcv-imap-monitor.timer
```

完整 browser suite `npm run test:imap` **只在既有 CI**跑，且須核實顯式 scripts step 實際執行（test:imap 只選 lecture 子樹，不能替代）。systemd verify 的候選 UID/node/opt 缺件與語法錯誤分開，不去正式機補。

必驗增量：inner STOP＋健康舊 status＋latest STOP 必有 failure／無 orphan；STOP 後另一 ID 成功再首次 poll 仍有原失敗；outer/inner STOP safeReason、四種壞 snapshot、兩 ID／重複 poll、rate 後成功／跨午夜／新程序原ID與原文字；晚 STOP 對舊 orphan 的 sent/mock-sent/dispatching/unconfirmed/rate/BUSY／跨非mock語意；manual/historical 排除、明確 preview-success/skip/busy 不報、unknown 拒絕；retention 真刪舊served但保留合法成功finish且 current/full 健康。

原47核心斷言、六原反例、非零毫秒、30min前長跑、隔離子程序SIGKILL／SIGTERM模擬timeout、候選vs真啟用、SHA/bytes/symlink/race、quota/daily20/holiday、原ID重啟／sender wire／crash/recovery 均保留；只改錯誤 STOP 全空斷言。SIGTERM 是 harness 模擬，不是 native publisher/systemd timeout。

## 另核部署窗、回退與十交易日

1. owner 核 native metadata、repo exact pins、完整 runtime closure、去敏 hashes、前後 timer；不得讀印秘密或只部署單支 mjs。
2. 核專用 UID/group、readonly producer/attempts、自有 journal write、socket group/mode、node入口及 sandbox，不給 producer write、不刪鎖、不碰P3 flags/credentials/ledger。
3. 先隔離 fake，再經核准 disabled reader；另驗 readonly snapshot、retention/容量／180秒性能及有效publisher30min／自然poll。
4. 本人另核單一真送窗口：固定socket、單一受控 event、不啟timer、不派整批backlog；留 event_id／text SHA／event_key／安全回覆與時間。timeout/error/claimed即停，不換ID或刪ledger。
5. 本人手機回覆與時間獨立記錄，缺回覆 PENDING；一次真送不是十交易日。live flags／自然timer另核准。
6. 失敗只撤本次接線／ACL／unit、停止新timer未來觸發、必要時等sender收尾；保留journal/namespace/ID/結果/lock inode，不回滾他線或既有發布、不盲送。

本人核准開始後按 calendar 列十個連續交易日（完整年份＋星期），逐日留早/full期限、啟用證據及 verified SHA/scope/date、自然timer、故障時間（含無status死亡）、首次偵測/outbox ID、transport接受／本人實收、下一排程與未解事件。每次單次失敗量測「故障 → 偵測/outbox → transport接受」≤1h；限速／不明／通道故障記FAIL/PENDING，後續成功不刪事故。滿十日與通知均符合，才由本人接受上線。本文件不是部署或上線簽字。
