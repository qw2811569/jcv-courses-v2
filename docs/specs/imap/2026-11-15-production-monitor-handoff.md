地圖停兩週沒有收到警報，現有證據指向通知監看尚未完成上線驗收；本案補連續 STOP、網站資料日落後及監看心跳中斷的離線候選，不能把未列出的 unit 當成從未安裝。
本人只需另案核准維運部署監看。

## JC-53 執行與驗收計畫

沿用 JC-53 brief 與既有 monitor deployment contract；本文件是本任務的規格、證據與維運入口，不另建產品計畫。只改 `scripts/imap/` 的監看、測試、封包與候選 unit、本文件和 readiness 監看段落。禁止 SSH、部署、真通知、行情來源、秘密、主流程及研究資料寫入。

| 單位 | 檔案邊界與前提 | 行為、正負驗收及回退 |
| --- | --- | --- |
| U1 現況 | repo monitor/readiness、JC-51 報告、OPS-11 既有收據唯讀 | 分開判讀從未部署、sender disabled、規則缺口；缺證寫未證明，不補現場操作 |
| U2 偵測 | production-monitor、獨立 heartbeat entry、scripts tests | 排程 immutable receipts 連續任意 reason STOP ≥3；current 資料日落後最近已收盤交易日 >2；30 分鐘無心跳。沿用 outbox、ID、重試與恢復；73 次混合 STOP 單一彙總事件，不每次重送 |
| U3 部署包 | monitor-package、contract、新 heartbeat units、readiness | sender 預設 disabled；獨立 10 分鐘 heartbeat timer，沒有主 monitor 依賴；封包逐檔雜湊、mock 驗證、真 sender 開啟與保留 journal 的回退 |
| U4 交付 | 本文件與不入版 proof | 同一離線 repro 舊版失敗／新版通過；單檔 Node/Python 測試；commit 後請 Assistant 代跑主機全套；獨立 Herdr review、CI、ready 分開記錄 |

已知限制：共用環境 `check` 在 sandbox 鎖檔失敗，提權重試未取得結果而取消，沒有 PASS；本案不進行任何 VM／GCP／部署操作。codebase-memory 的 `jcv-courses` 索引為 10/08 主 checkout，`scripts/` excluded/not_tracked，因此所有監看結論改讀本 worktree 原碼，不重建索引。起始主線為 `dc18af9`；Assistant 於 11/16 在主機將本分支 rebase 至含 JC-52 的 `34b1d71`，無衝突，回報 rebase 後 HEAD `adf0aab`。監看接其只讀契約，不修改 JC-52 的 producer。

## 為什麼沒有收到警報：已知與未證明

| 候選結論 | 依據 | 能判定到哪裡 |
| --- | --- | --- |
| (1) 從未部署通知監看 | 10/22 alert acceptance 明寫候選 unit 未安裝／啟用；10/28 deployment closure 仍是 repo 候選；本次修改前 readiness 只有歷史 monitor 提及，沒有專門部署項目 | **正式通知監看未完成上線證明**。不能把這些紀錄推論為直到今天「從未安裝」 |
| (2) 已部署，但 sender 關著 | `production-monitor`／isolated entry／unit／contract 預設 disabled；舊 `monitor.mjs` 只允許 mock sender | **repo 預設關閉已證明；正式有安裝而 disabled 未證明**，收據未讀 monitor ExecStart／drop-in 或 broker flags |
| (3) 已部署且開著，但規則沒涵蓋 | 舊 production monitor 已有 status consecutiveFailures ≥2、full lag >1 交易日、deadline、單次 immutable STOP、孤兒 attempt、額度等規則 | **正式已開 sender 未證明，也不能說舊規則完全抓不到本案**。本案補的是 immutable STOP streak、current 資料日 >2、獨立心跳與彙總；舊 per-attempt 機制會把 73 STOP 建成 73 個事故 |

OPS-11 11/15 原始收據只讀自：
`/home/chenkuichen/.local/share/shepherdr/worktrees/jcv-ops/task-11-task/.tmp/ops11-native/20261115T074338Z-31ed98fd/stdout.txt`。
收據時間 `2026-11-15T07:43:40.284942+00:00`，身分為正式 `jcv-dev`；它是維運既有匯出，不是本案重新連線。`systemctl show` 只查 publisher、watchdog、ledger 三組 service/timer，沒有查通知 monitor／reader／sender。`list-timers --all jcv-imap*` 只列 `jcv-imap.timer`、`jcv-imap-watchdog.timer`。因此**沒有通知 monitor timer 蹤跡**，但收據無法證明 inactive service、user unit 或別名服務不存在。watchdog 呼叫 `pipeline/watchdog.mjs` 更新網站 stale 狀態，沒有接上通知 sender；timer 有跑不等於有人收到警報。

JC-51 報告位於 `task-51-10-30-g-data-03/docs/specs/imap/2026-11-15-prod-stale-gdata03-diagnosis.md`：10/31–11/14 現存 73 次 STOP，54／14／5 分別為 G-DATA-03、G-CAL-01、早版未就緒；10/30 仍有發布。OPS-11 current 是 `20261030-2000-df56be70`，但 releaseId 的日期不能代替實際 `marketTradeDate`；這批收據沒有網站 packet／release 的資料日，**正式學員目前所見資料日未證明**。部署時必須由 reader 驗 current、status、manifest、packet 的一致性後讀取。

### repo 現有的完整路徑

- `monitor.mjs` → `read-production.mjs`：開發端舊候選，reader 會 SSH，sender 強制為 `mock-alert-sender.mjs`；development installer 會安裝 user timer，但不證明正式通知。**本案沒有執行任一 CLI／installer**。
- `production-monitor.mjs` → `monitor-reader.mjs` → 固定本機 Unix socket：新版正式候選。獨立 root reader 只開放固定查詢；state 固定讀 `/var/lib/jcv-imap`，網站 bytes 固定讀實體 `/srv/jcv-imap/site`，不跟隨 state/site symlink；成功收據仍比對 producer 原有 `/var/lib/jcv-imap/site/releases/<id>` 邏輯身分。monitor UID 不讀 producer／實體網站、不取鎖或寫 publisher。
- sender disabled 不送；mock 只回模擬接受；live 必須同時帶 `--enable-live-socket --deployment-approved`，才連固定 `/run/jcv-imap-alert/sender.sock`。該 socket 的外部 P3 broker 才負責 Telegram；P4 沒有直接 HTTP、收件者或憑證接線。
- 舊有事件：reader 完整性、30 分鐘 attempt 未完成、單次 STOP、status 連續失敗、早版／full 到期、full 太舊、deadline、早/full 差異、每日次數不足、帳號額度不足及舊額度。沿用持久 outbox、固定 event ID、最多每 poll 6 筆、限速／BUSY backoff、不明結果不自動重送及恢復通知。

## 新規則與文字

1. **任意 reasonCode 連續至少 3 次 STOP。** 只從 start/finish 配對的 `scheduled=true`、`historicalReplay=false` 收據推導，依 startedAt 排序，不依檔名、mutable status counter 或 latest。manual／historical STOP 不計；正常終止的 skip、經驗證的實際成功發布（含手動／重播）及尚未完成的排程會截斷連續序列。相同 reasonCode 當然也會觸發。三次門檻後，同段 STOP 的 reason 變動或跨午夜不新增事故；兩段 STOP 中間有非 STOP 會各有一筆。第一次看到一整批 73 次時只新增一筆彙總；若逐次看到前兩次，原有單次失敗通知仍保留，第三次升級一筆，之後不逐次通知。
2. **網站 current 落後 >2 個交易日。** 用經驗證 current packet 的 `marketTradeDate`，透過既有 `research/calendar/2026.json`／`expectedTradeDate`／`isTradeDate` 計算最近已收盤交易日，假日、週末與收盤前不多算一天；正好 2 天不觸發此規則。舊 full >1 天規則仍保留，因此「未觸發新門檻」不表示沒有舊版 full 警報。超年份或資料壞掉仍 reader-unavailable，不猜交易日。
3. **主監看完成心跳超過 30 分鐘未更新。** 主 poll 完成 journal／sender 處理後原子寫 `heartbeat.json`；另一個每 10 分鐘執行的 observer 有自己的 outbox／flock／timer，不依賴主監看或 reader 啟動。缺、壞、未來時間的心跳也報，恢復後只報一次恢復。已知最後資料日會註明「最後心跳核對值，目前未再確認」。此設計仍無法自行通知整台主機、兩個 timer 或共用 sender 一起停止的情況，外部主機監看未在本案實作。

STOP 彙總優先收納重疊的 missing／stale／deadline／reader 症狀，網站過期事件也收納重疊的 missing／full-stale／deadline；額度與其他 unfinished attempt 仍獨立。active conditions 仍完整保留，真正恢復需全部異常解除且有新的成功發布時間；不刪歷史事故、不把 mock-sent 當真送，舊 journal 的 pending／unconfirmed 不會被清空。升版時若一段歷史 STOP 的每個 attemptId 已有既存事故（含 sent／mock-sent／unconfirmed），不另建彙總 ID；既有 ID、文字、狀態與重試證據保留。新的 stale 只引用本段尚未恢復的 STOP／失敗 status；已成功發布前的 STOP 與 normal status 保留的 lastFailure 不當成本次原因。

每則新文字都包含異常起點、停止 reasonCode、學員地圖資料日及 stopDetail 位置；無可驗證來源時寫未證明／未記錄。stale-only 起點是 release 後第一個缺新版交易日的既有 full 期限 19:30，表示新鮮度缺口起點，不冒充實際 throw 時間。STOP 彙總寫第一筆 startedAt 與事件建立時最後 reason；原文字與 event ID 不因後續 reason 變動改寫。STOP 恢復文字保留該段事故的首筆 startedAt 與最後 reason；其他恢復文字保留監看發現時間，地圖日期讀恢復後的 current。

JC-52 已於 `34b1d71` 合併；監看只讀 optional `stopDetail`，直接顯示六個原欄位：`gate`（外層已知 GateError 代碼）、`code`（C01–C15 組別）、`subcase`（實際檢查原文）、`affectedStockCodes`（最多 50 個四位股票碼）、`message`（安全檢查訊息）、`step`（S1–S6）。缺欄／null／未識別值逐欄寫「未記錄」；明確空股票陣列顯示 `[]`，不當成缺欄。

安全清單直接 import JC-52 的 `pipeline/stop-checks.mjs`，並沿用 `stop-detail.mjs` 的 message／stock 上限與遮罩函式，不另抄清單、不改 producer。`message` 只接受與該清單可重建文字完全相符的值；wrapper 的 `gate` 與內層檢查訊息可不同，例如 early 外層保留 calendar／data 內層訊息。任意 free-form message、stock 混入非法值、未知 step／gate／group 均不外傳；stack、URL、path、token、額外屬性與整份收據仍不送。producer 已截斷的股票清單不擅自補股票。封包閉包包含這兩個只讀 helper，漏任一檔驗證必敗。

## 維運部署包（候選，沒有部署）

readiness 的「產業地圖監看」是部署入口；基礎權限與舊必要驗收沿用 [monitor deployment closure](2026-10-28-monitor-deployment-closure.md)、[alert acceptance](2026-10-22-alert-acceptance.md)。本任務的 Herdr review 不取代歷史仍缺的 Pi／Claude、native 權限、真送／手機實收與自然 timer 驗收。正式 sender 名稱、版本、flags、可用性均未從本案收據證明；缺任何先決條件就停在候選。

| 項目 | 安裝內容與非秘密設定 |
| --- | --- |
| program | `monitor-package.py` 產生獨立 tar、manifest/import closure、npm locked dependencies；`/opt/jcv-imap-monitor/releases/<tar SHA>`，current 由維運切換，dirs0555／files0444。不要只複製一支 mjs |
| reader | `jcv-imap-reader.service`，固定 `/run/jcv-imap-reader/reader.sock`，producer state `/var/lib/jcv-imap`、實體 site `/srv/jcv-imap/site` 只讀；契約源於既有 install-initial.py 的 state/site symlink 與 OPS-11 的實體 site 路徑，部署仍須核對。拒絕把任意 symlink 當 siteRoot；不更動 producer ACL／owner／mode |
| 主監看 | `jcv-imap-monitor.service` + `.timer`，專用 `jcv-imap-monitor` UID/group；`jcv-imap-readers`、`imap-alert-callers` supplementary groups；`/var/lib/jcv-imap-monitor` 0700，outbox／heartbeat／flock 0600 |
| 心跳監看 | `jcv-imap-monitor-heartbeat.service` + `.timer`；同 UID，只有 sender group；自身 state `/var/lib/jcv-imap-monitor-heartbeat` 0700；主監看 state 只讀；無 Requires 主監看／reader |
| 執行依賴 | `/usr/bin/node >=22`、`/usr/bin/flock`、`/bin/sh`、`/usr/bin/cat`；每個 service 180 秒；主 poll 每 10 分鐘，心跳 observer 每小時 05／15／25／35／45／55 分 |
| sender 與秘密 | 兩個 service 預設 disabled，timer 預設不 enable。P4 不需要秘密名字，也不讀任何 `.env`；唯一外部依賴是 P3 broker 固定 socket。broker 的秘密名稱在 P4／OPS-11 收據**未記錄**，須由 P3 owner 在另案提供既有名稱，維運才用 `herdr-secret run NAME -- <既有 broker 指令>`，不得自創變數名／取值／搬到 monitor |

### 打包、mock 預驗、啟用與回退順序

以下是交維運另案的 recipe，本案只執行離線測試與 build/verify，未安裝、reload、enable 或 start。

1. 從合併後受審 SHA、乾淨且只在此 worktree 安裝的 locked dependencies 打包。out 必須是 repo 外尚不存在的私人目錄：

   ```bash
   python3 scripts/imap/monitor-package.py build REPO --out OUTSIDE_REPO/program
   python3 scripts/imap/monitor-package.py verify EXTRACTED_PROGRAM --manifest-sha APPROVED_MANIFEST_SHA
   ```

   build 回傳 tar／manifest SHA；維運須以外部核准值驗逐檔 hash／bytes／mode、import closure，再檢查主機、UID、socket identity、sandbox、readonly producer 與有效 publisher 30 分鐘界線。不在正式機 npm install/build/test。
2. **先離線 mock。** 在開發驗證機的相同 head 跑 `node --test --test-isolation=none scripts/imap/production-monitor-health.test.mjs`，注入既有 mock sender，驗 73 次分布、只報一次、恢復、交易日及心跳；再跑既有 production／reader／package 測試。所有資料為 synthetic，不把它當正式內容驗收。安裝候選後先不 enable timer、不帶 live flags，用 disabled reader/poll 留 native 權限與心跳收據；未能驗證則不前進。
3. **開真 sender 要另案核准。** P3 owner 先提供既有 broker accepted SHA、非秘密只讀 check 回覆、秘密名稱／收件者管理責任；缺件不啟用。維運只對本次兩個 monitor service 各加專屬 drop-in：先清空 `ExecStart=`，再以原絕對 entry 加完整 `--enable-live-socket --deployment-approved`。不改 P3 broker flags／ledger／credential，不讓主 monitor 讀 producer。若 disabled/mock 預驗已建立事故，保留 state 與 IDs；mock-sent 轉 live 會成 unconfirmed 而不重送，不能靠換 namespace／清 journal 製造真送。
4. 由另案受控真送驗原 ID／文字／安全回覆、本人手機實收及期限；timeout／error／claimed 即停，不換 ID 或盲重試。確認既有 backlog 不會突然真送後，才由維運分別 enable 主 timer 與獨立 heartbeat timer，readback effective ExecStart、timer、last trigger、兩份 heartbeat/outbox。歷史十交易日門保留，未完成不宣稱正式通知驗收。
5. **回退**：先停本次兩個新 timer 未來觸發，讓當輪收尾；停本次 monitor／heartbeat／reader service，只還原本次 unit/drop-in 與 monitor current，保持回退的 monitor services 停用，直到核對回退程式能讀新事件類型；舊程式不認新型 outbox 時不可直接重啟，也不清 state 來勉強啟動；保留兩份 outbox、namespace、IDs、結果、心跳及 flock inode，不刪 UID／state，不重送未知事件。原 publisher、watchdog、site current、帳本 unit／state、P3 sender 與秘密都不動；最後比對它們及 producer ACL 的前後收據。

**與 OPS-11 帳本部署互不影響**：本包不包含 ledger、run-live/publish/early-market 或 ledger unit，不寫 prediction-ledger／網站；部署順序無相依。共用主機與 P3 sender 的可用性仍需維運核對，但不能把帳本成功當監看已上線，或為監看回退帳本。

## 驗證與尚未證明

本輪真實執行輸出保存於 Herdr proof 的命令收據；主機全套與獨立 review 要綁最終 commit，不以單檔通過替代。sandbox 不跑 `npm test`、`test:games`、`test:imap`；舊 production tests 的 AF_UNIX／新 Node subprocess 在 sandbox 會 EPERM，完整測試交 Assistant 代跑。正式安裝、sender 配置、Telegram 實送、手機實收、自然 timer、十交易日與整機停機外部監看均尚未證明。

## 第一輪獨立審查修正

`7201a5d` 的第一輪有 3 major（沒有 blocker/minor），均先以三個新增離線案例重現失敗，再修正：固定 physical siteRoot 接線並保留邏輯收據路徑；已由舊 attemptId 事故涵蓋的歷史 STOP 不重報；恢復後再 stale 不引用舊 STOP／lastFailure。新舊目錄分離仍保留 no-follow、bytes/SHA、current/status 一致性與 readonly 邊界。這是修正紀錄，第二輪／主機全套與正式驗收仍需各自收據。

第二輪 `0fc4355` 仍有 1 major：合法 `scheduled=false` 的成功發布沒有截斷排程 STOP，會擋恢復並污染之後 stale 起點。已新增「三次／一次 STOP → 手動實際發布 → 恢復 → 之後再 stale」同一反例，修前失敗；修正以通過既有 path／staging／G-PUB-01 驗證的 `LOCAL_PUBLISHED` 作事故邊界，無論是否排程／重播。manual／historical STOP 仍不計入失敗。當時兩輪額度用完而停下；Assistant 於 11/16 將上限增加到三輪，最後手動發布修正及 JC-52 六欄整合須綁同一最終 HEAD，通過最後一輪獨立審查與 Assistant 的主機全套；未滿足不送 ready、不部署。
