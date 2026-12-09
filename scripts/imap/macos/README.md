# 產業地圖每日行情 producer：macOS（mac-mini）入口

JC-124。舊正式機 `jcv-dev` 用 systemd（`jcv-imap.service`／`jcv-imap.timer`）執行 `scripts/imap/run-production.sh live`。這支 Linux 入口有兩個條件，mac-mini 用不了：主機名必須是 `jcv-dev`，路徑也寫死 `/opt`、`/var/lib`、`/srv`。本目錄是 mac 專用的入口，Linux 入口原樣保留，不改。

**本目錄不安裝、不載入任何東西**：沒有 `launchctl`，不碰正式資料、憑證，也不抓行情。正式安裝、載入和第一次自然排程都由 HA 執行（操作卡見 JC-124 證據目錄）。

## 檔案

| 檔 | 作用 |
|---|---|
| `production-macos.mjs` | launchd 會執行的入口。共四種模式：<br>• `live`：只在排程時段內才跑 producer<br>• `watchdog`：只檢查逾期，不抓行情<br>• `ledger-close`：每日 00:05 結算前一個曆日的日報<br>• `check-config`：只檢查設定，印出路徑 |
| `producer-config.mjs` | 驗證安裝設定，任何一項不確定就拒絕（fail closed） |
| `slots.mjs` | 排程時段，跟 `units/jcv-imap.timer` 逐字對齊（測試會核對） |
| `launchd.mjs` | 把設定轉成三份 plist，只寫到 `--out` 指定的目錄 |
| `export-release.sh` | 把一個已審過的 commit 匯出成不可變的程式根（含鎖定版本的 `node_modules`） |
| `close-swap.mjs` | （JC-124 r2）HA 只換／回退 `tw.jcv.imap.ledger-close`：每個不可逆步驟前重取台北時間、在途程序、run.lock、`.writer`；label 狀態分已載／不存在／查詢錯三種；從「未切、僅卸舊、半載新、已載新」都能回到舊 plist，查不清就停 |
| `close-readback.mjs` | （JC-124 r2）次日只讀讀回：先依檔名挑本場收據；核准 SHA＝收據 `loadedSources`＝受信根實檔；`written=true` 且建立時間經證明才算成功，未知與確認沒寫分開 |
| `handoff.mjs` | 交給 Ops 的只讀收據：行情結果、日報、Ops 匯出前提三段分開列；批號和 manifest 欄留空，由 Ops 填 |
| `test/` | 合成資料離線乾跑：真引擎走真入口，資料源是假的，時鐘是固定的 |

## 和舊 Linux 入口的差異（逐條）

- 呼叫引擎的參數跟正式快照 `opt-jcv-imap/bin/run-production.sh` 第 17 行完全一致，包含 **`--ledger-root`**：
  `run-live.mjs --scheduled --run-date <台北日期> --root <dataRoot> --ledger-root <ledgerRoot> --judgment-bundle-id <id>`
  repo 裡的 `run-production.sh` 少了 `--ledger-root`，以正式快照為準。
- **排程**：平日 15:10、15:40、16:10、16:40、18:30、20:00、22:40，週六 10:00（台北時間）。
  - systemd 設 `Persistent=false`，錯過就不補跑；但 launchd 在睡眠醒來後會補觸發一次，而入口無法分辨「自然觸發」和「醒來補觸發」。所以入口只接受**時段開始後 60 秒內**的觸發，晚到就回 exit 3，什麼都不寫。正式前提：HA 要讓主機在各時段前後保持清醒（不睡眠）。真 launchd 的行為沒有實測。
  - 週日 00:00–07:00 一律拒絕（`IMAP_MACOS_SUNDAY_QUIET`）。
  - 主機時區必須是 `Asia/Taipei`（看 IANA 名稱，`CST` 這個縮寫不算）。不符就回 `IMAP_MACOS_HOST_TZ`（exit 3）。
- **環境**：子程序只拿到最少的環境變數：`PATH` 只含 flock 所在目錄、`/usr/bin`、`/bin`，加上 `IMAP_*` 三個路徑和 `PLAYWRIGHT_BROWSERS_PATH`。憑證只傳路徑，入口從不讀它的內容。
- `site-permissions.py`（替 nginx 群組調權限）在 mac 不需要：gateway 用同一個帳號讀檔，所以不移植。
- 舊的 `jcv-imap-ledger.timer`（每日 00:05）移植成 `ledger-close`。差異：
  - 只接受 00:05:00–00:05:59 的觸發，晚到就拒，不再補寫前幾天的日報（舊版是 `Persistent=true`）；
  - 由入口依時段明確傳入 `--as-of-date <前一曆日>`；
  - 不帶憑證。

## 安裝設定（HA 放在 repo 外，0600）

```json
{"version":1,"codeRoot":"<SSD>/releases/<commit>","codeCommit":"<commit>","node":"<固定 node>","flock":"/opt/homebrew/bin/flock",
 "browsersPath":"<放 chromium-headless-shell 1217 的實體目錄>","dataRoot":"<SSD 資料根>","ledgerRoot":"<dataRoot>/prediction-ledger",
 "finmindEnvFile":"<0600 憑證檔路徑>","judgmentBundleId":"2026-10-09-c","logsDir":"<SSD logs>"}
```

以下任一情況都會被拒（exit 4）：
- `codeRoot` 或它的上層有 `.git`（不能從開發 checkout 跑），或入口程式不在 `codeRoot` 裡；
- `.jcv-release.json` 記的 commit 跟設定的 `codeCommit` 不符；
- 任何路徑經過 symlink，或資料根在 `/Volumes/jcv-prod-snapshot`、`/Volumes/jcv-imap-recovery` 這兩個只讀證據卷上；
- `dataRoot/site` 是 symlink（舊 Linux 是 `site -> /srv/jcv-imap/site`）；
- 憑證檔權限不是 0600、擁有者不是本帳號；
- 設定檔裡多了或少了欄位。

## 互斥與停點

- **帳本寫入鎖（JC-124 P1）**：`ledger/daily.mjs` 的 `ledgerSidecar` fallback 只在**自己拿到** `.writer` 時，才寫 failure、`runs/ledger-failures` 和 `ledger_failed` 日報。鎖被別人占用時回 `ledger_busy`，什麼都不寫，也不刪鎖（ledger-close 這時 exit 1）。
  - **唯一明列的例外**（HA 12/5 02:0x 裁定 A）：別人持鎖時，唯一能新增的是 JC-45 的 `adoption-intent`：新建的檔、以實際內容的 SHA-256 命名、原子追加、不覆寫也不刪（`ledger/registration.mjs:61–66`）。正式採用和去重都在鎖內決定。這條契約由 `ledger/jc124-lock-exception.test.mjs` 永久離線測試。
- **mac 專用隔離（不改 JC-45）**：本機上所有帳本 writer（producer 和 ledger-close）都用同一個 `dataRoot/state/run.lock` 排隊，所以只要 `.writer` 存在，就只可能是殘留的鎖或外來程序。
  - live 在啟動引擎之前，看到 `.writer` 存在就拒絕（`IMAP_MACOS_LEDGER_WRITER_PRESENT`，exit 3），什麼都不寫，連 JC-45 的 intent 也不會寫。
  - ledger-close 會先拿 run.lock（nonblock），拿不到就回 `IMAP_RUN_BUSY`。
  - 殘留的鎖不清除，由 HA 處理。
  - 剩下的空窗：入口檢查完之後、引擎寫入 intent 之前，如果有外來程序剛好建立 `.writer`，這段擋不住。這要靠「唯一 writer」這個正式前置來排除。
- **每次啟動留紀錄**：每次執行都寫一份不可變的 `logsDir/launches/*.json`。`handoff.mjs --expect-slot <YYYY-MM-DDTHH:MM>` 會依照預定的班次，挑出唯一一份 launch 紀錄（找不到、或找到不只一份就停，不會用「最新檔」頂替）。只有在這份紀錄跟 attempt、`runs/latest.json`、manifest、current、status 全部對得上時，才報 `published_this_launch`。鎖被占用時報 `retry_later`，對不上時報 `unconfirmed`。

- **producer**：整次執行都持有 `dataRoot/state/run.lock`（引擎自己的 flock），ledger sidecar 也在鎖內。watchdog 用 nonblock 方式拿鎖，拿不到就回 `IMAP_RUN_BUSY`，exit 2，不改任何東西。
- **帳本**：寫入時有 `ledgerRoot/.writer` 鎖。Ops 的 export 看到 `.writer` 存在就回 `ledger_busy`，來源有變動就回 `source_changed_retry_after_writer`。所以 Ops 不應在 producer 時段內匯出。
- **失敗不切版**：發布失敗時 `site/current` 和 `status.json.activeReleaseId` 維持上一版（測試第 5、6 步驗過）。
- **超過核准期限**：2027-01-04 的測試首錯是 `G-CAL-01`（交易日曆還沒涵蓋 2027）。判斷規則和核准也只到 2026-12-31。這些都由既有閘門擋下，不延展、不放寬。換版的負責人是 P4 研究規則的 owner。

## 日報和 Ops 匯出是兩件事

- producer 的 sidecar 寫的日報，`asOfDate` 是**執行當天的台北日期**（`run-live.mjs` 118–126 行）。
- Ops 的 `daily_ready`（jcv-ops `54bfafc6`）在時刻 T 匯出時，要找的是 `asOfDate = 台北(T) 的前一個曆日` 的日報。
- 所以週六 10:00 那版的日報（asOfDate 是週六）**不能**滿足週六當天的匯出（要週五的），只能滿足週日 00:15 那次。`handoff.mjs` 會把「行情已發布」和「沒有符合的日報」分開列，不從有發行清單反推有日報。日報只算本次啟動時間窗內產生、而且檔名等於自身雜湊的那份。
- 非 producer 日（例如週日）的日報，只能由 00:05 的 `ledger-close` 產生。

## ledger-close 收據（JC-124 12/6 修正）

12/6 首場收據 `written=null`：舊子程式根本沒回這個欄位。現在收據把四件事分開記，任何一件都不從另一件推論：

| 欄位 | 意思 | 來源 |
|---|---|---|
| `publishedMarket` | 最後一次發布的行情：`releaseId`、`marketTradeDate`（行情日）、`runDate`（發布那天）、`receiptSha256` | `runs/latest.json`（只讀） |
| `marketDay` | `asOfDate` 在**已核准交易日曆**裡是不是交易日、它（含）以前最近的交易日；日曆沒涵蓋（例如 2027）就是 `calendar: unavailable`、兩欄 `null`，不推算 | `research/calendar/*.json` |
| `settlementEvidence` | 帳本有沒有接受一份**同日**完整快照來結算 `asOfDate`；沒有就寫原因（`stale_snapshot`、`missing_snapshot`…） | `ledger/accepted-snapshot.mjs`，規則沒有放寬 |
| `written`／`writeOutcome` | 日報檔有沒有真的由本場寫下 | 子程式回報＋入口重讀實檔 |

`written` 的三種值：

- `true`（`created`）：子程式在自己持有的 `.writer` 鎖內新建了以內容 SHA 命名的檔，而且入口重讀後全部符合：一般檔（不是 symlink）、內容 SHA 等於檔名、schema 是 `imap.daily-blindspot/v1`、`asOfDate` 等於本場應結的前一曆日、`generatedAt` 落在本場起訖之間、檔案建立時間落在本場的檔案系統時鐘窗口內（平台有建立時間才比）。
- `false`：子程式明確回報沒有新寫：`already_present`（完全相同的位元早已存在）、`ledger_busy`、`ledger_unavailable`、`write_failed`，或入口拿不到 run.lock（`run_lock_busy`）。
- `null`（`unverified`，附 `writeReasons`）：無法確認。檔案建立時間或檔案系統時鐘無法證明（`birth_time_unknown`／`fs_clock_unavailable`）、入口重讀時 I/O 失敗（`verify_io_error`，只留錯誤碼）都屬此類（r2）。最終檔已建立但暫存檔清不掉時，以重讀的最終檔判定，另記 `tempCleanupError`。例如子程式沒有可解析的輸出、退出碼異常、檔案不在或雜湊不符、日期不符、檔案是舊的（`generatedAt` 或建立時間在本場之外）。舊的同日日報、`latest`、或只有一個 SHA，都不會讓它變成 `true`。

另列 `otherReportsSameAsOfDate`：同一 `asOfDate` 已存在的其他日報（例如週六 producer sidecar 寫的、或重跑），讓讀的人分得出第一次結算和重跑；它們從不算本場寫入。`loadedSources` 記本場從 `codeRoot` 實際載入的入口、`daily.mjs`、`store.mjs`、`accepted-snapshot.mjs` 的 SHA，證明跑的是哪一版程式，不只是設定寫了哪個 commit。

**週末為什麼仍是 `interrupted`**：週六 10:00 那版的行情日是週五、發布日是週六（`runDate≠date`），依既有規則（規格 `docs/specs/imap/2026-11-17-rotation-engineering-plan.md` H10「只收同日成功 full」）不能當週五、週六或週日的結算快照。所以週六、週日的日報照設計是 `interrupted`，F／G 每日機械核對（`diagnosticRecurrence: daily-asOfDate/v1`，屬已核准量測契約）在沒有快照的日子記 `undetermined/missing_snapshot`；這不是預測樣本，也不進準確度 `n`。日報檔照樣會寫，`written` 照實記。第一份可以是 `complete` 的自然場，是某個平日有同日 full 之後的隔天 00:05。

## 測試

```sh
TMPDIR=<SSD tmp> node --test --test-concurrency=1 scripts/imap/macos/test/macos-producer.test.mjs
```

- macOS 會實際跑 `plutil -lint`；Linux CI 會略過這一步並標示出來。兩邊的結果不能互相代替。
- 測試需要 Playwright Chromium，因為 publish 有瀏覽器閘門。
