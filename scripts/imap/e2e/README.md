# IMAP v3.2 可重複端到端驗收

使用 checkout 既有 Node／Playwright；不下載依賴、不呼叫 FinMind。完整離線矩陣：

```sh
node scripts/imap/e2e/run.mjs --out .tmp/imap-v32-matrix --repeat 2
```

每輪 18 fixtures × Chromium／Firefox／WebKit × 9 寬度（320、375、390、414、768、1024、1280、1440、1920）及 390px reduced-motion，共 540 組，另加三個本機故障注入 suites。三引擎依序執行，各有獨立 loopback server；同引擎依序切換情境，同情境預設單 page，`--page-concurrency 1..4` 指定並行上限，永不超過四個；上限大於1時，每個 batch 先讀 /proc/meminfo 的 MemAvailable，低於5GiB只接納1 page，5～8GiB最多2 page，至少8GiB才接納至指定上限（最多4）。前一batch全部完成／context關閉後才重新取樣並接納下一batch；讀取／格式失敗會中止並清理，不回退猜測。receipt另存實際pageAdmissions，未加入results指紋或改操作門檻。每次 browser launch 前與每 case 都重查 20GiB gate。browser launch與每batch前另驗MemAvailable至少3GiB、1分鐘load低於2×os.availableParallelism()；不足只等待資源（每10秒取樣，最多10分鐘），期間不啟動case。sample或期限錯誤fail closed並清理。每case與fault suite另有120秒外層工具期限，包含context/page握手，超過則exit2，未完成輪次不寫PASS收據；原3秒操作／15秒navigation／20秒capture門檻不改。320～414 的 Chromium／WebKit 開啟 isMobile＋hasTouch，Firefox 使用桌機 API；viewport 高度 900。磁碟低於 20GiB exit 2，依任務規則通知 owner；FAIL／兩輪 JSON 不同 exit 1。

具名 fixtures：full、early-snapshot、zero-priority、multiple-priority、tie、signed-top、all-negative、cross-zero、all-zero、null-value、long-name、heat-0／1／5／8／11、early-previous-day、early-mismatch。前兩項使用封存 packet 與 stocks，HTML 由候選 renderer 重建。其餘由隔離的 synthetic judgment／market input 經完整 calculateDirections（schema、adapter、v2 engine、精確估值、排序、席位、缺口、敏感度）及 projectPacket 產生，再驗總分、範圍、名次與 valuationScore。heat fixtures 經 marketSummary 重算。未改 canonical／approval／archive；synthetic 不當作行情或採用研究。前日情境的歷史值仍源於封存，只測日期／讀回界線。所有輸出日期保留西元年及星期。

測試機完整矩陣必須先安裝與候選 bundle SHA 綁定的唯讀 fixtures：

```sh
node scripts/imap/e2e/export-fixtures.mjs /private/fixtures BUNDLE_SHA /private/candidate/payload
node scripts/imap/e2e/run.mjs --fixture-base https://HOST:8443/industry-map-fixtures/BUNDLE_SHA/ --auth-file /private/auth.json --out .tmp/imap-v32-staging --repeat 2
```

具名 cases 此時全部走 HTTPS／Basic Auth；逐 case 記實際路徑、protocol、credentialsConfigured 與 `REMOTE_FIXTURE`。故障注入仍只在 loopback，報告明示此界線。fixture installation、nginx 隔離入口與 rollback 見 ../STAGING.md。不能把本機 fixture PASS 算遠端驗收。

實際 current 全市場／早版另跑：

```sh
node scripts/imap/e2e/run.mjs --url https://HOST:8443/industry-map/ --auth-file /private/auth.json --out .tmp/imap-v32-current --repeat 2
```

`--url` 預設只測 target 30 組／輪；若加具名 fixtures，這些仍是本機情境，報告標明。target 使用啟動時間、離線固定 2026-10-10(Sat) 12:00 Asia/Taipei，兩輪共用 clock。故障注入不修改遠端 current。目標必須是 /industry-map/；禁止 URL 帳密／query／fragment。測試 TLS 可忽略自簽錯誤，但 native verify-staging.py 另以 pin certificate 驗 TLS、auth、HTTP bytes、payload SHA。

current full 必須先依 [STAGING.md](../STAGING.md) 的 `prepare-current-full SAVED_FULL_RELEASE --clock ISO_DATE_TIME` 切回已保存 full 與 2099 current-page test fixture 期限，再在測試機用同一 `--clock` 跑上述 current 命令。A3.replay-effect 與 parallel.group-selection 都透過既有 `centerClick` 執行真實命中測試，兩輪都必須通過。每輪 target 在任何 browser launch 前讀回 status，audit clock 必須嚴格早於 `nextExpectedAt`；過期、相等、非法／缺值或 HTTP 讀回失敗均為 `INVALID_SETUP`、exit 2，不產生該輪矩陣結果。成功前置另存 current-setup.json，不進 results 指紋；2099 僅測正常 current 頁面，不作排程驗收。

帳密只讀 0600 JSON（username／password），或既有環境變數；不放 repo、不印帳密或 headers，報告全部過 redaction。credentials 限各 context 的明確 origin。離線指定 auth-file 會啟用本機 Basic Auth，noscript context 同樣沿用登入。

斷言包括實際文字 bounding rect 碰撞、computed font-size × CTM ≥10px、容器界線／比例、資料與 packet 一致、七圖文字表／原生重播按鈕、A3 真重播、E1 整組選取與重播保留、唯一／並列第一 accessible name、B1／C1／D1 完整讀值、負值／跨零／全零、直接錨點與手機副本展開、Tab 焦點與無 trap、狀態燈／早版 mismatch、延遲查詢／搜尋／篩選／分页、兩位小數。注入 suite 驗 status 故障、非法值警示與 —、合法 null／數字字串、HTML canary、API 缺少／throw、單圖錯誤隔離、未捲動 beforeprint、停用 JavaScript 文字表。

輸出 run-N/results.json／summary.md／screenshots 與 receipt.json。FAIL 帶重現與截图；每筆記實際 UTC 時鐘與執行種類，coverage 列實際完整18情境與故障suite數，不把縮小矩陣稱完整驗收。兩輪完整 JSON bytes 相同才是 repeatability PASS，截圖與耗時不納入指紋。幾何驗收不代替 Claude 視覺複審／本人實機。程式庫／工具契約：

```sh
node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs scripts/imap/e2e/interaction.test.mjs scripts/imap/e2e/near-point.test.mjs scripts/imap/e2e/replay-mutation.test.mjs scripts/imap/e2e/fingerprint.test.mjs scripts/imap/e2e/reuse.test.mjs scripts/imap/e2e/fingerprint-trace.test.mjs
```

完整兩輪後另從已記錄 computed DOM 值稽核 G2≤360px／E1≤420px與540矩陣＋3故障suite覆蓋：

```sh
node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-matrix .tmp/imap-v32-dimension-audit.json
```

截圖前 settle 明確等待 document.fonts.ready 並完成有限動畫；攝影保留該完成狀態，不再注入動畫停用樣式，以避免 WebKit utility-world 的重複字型等待卡住。font.loaded、computed×CTM 與其他產品斷言保持不變。任何引擎工具例外／磁碟gate會中止同輪其他引擎，未完整的輪次不產生PASS收據。

probe 的功能例外可記為 FAIL；捲動／字型等待／攝影例外由 CaptureError 保留為工具故障，跨 worker 中止並 exit 2，不落未完成輪次的 results／receipt。一次性錯誤不能被二次成功攝影降級。

收據的resourcePolicy直接序列化workers的同一凍結常數；resourceAdmissions保存browser／matrix batch／probe-suite成功gate的iteration、engine與完整UTC年／星期取樣，pageAdmissions另保留batch相容欄位與admittedTasks。這是gate與已接納batch的證據，不代表OS記憶體預留，probe-suite內noscript的第二context仍受原max4上限。全部資源取樣／政策僅收據，不進results指紋。外層期限只使等待者拒絕並進入既有cleanup，未證所有Promise被取消或OS退出有硬期限。

`setFixedTime` 保留 Date 控制；Playwright 1.59.1 同時替換 main-world time APIs，故同步只使用 `__pwClock.builtins` 的 originals。註冊 audit clock 的頁面若缺 original RAF／timer 即 fail closed，不退回 fake；未模擬 NoScript 頁面用原生 APIs。升版須重驗此 installed 契約。

`settle` 預設等待字型、七個原始 timer tasks、finish 有限動畫；這是 layout setup，不是 frame／paint 證據。`revealChart` 捲動 actual chart，以原3秒／25ms polling等自然 lazy DOM繪圖或error，再settle；geometry、keyboard與isolated-failure probe皆共用此前提。`clock.native-layout-source` 只證 original task 來源。

`centerClick` 的 scroll／layout／兩次相隔task之rect一致／enabled／viewport／actual hit／真 mouse或touch input合計3秒；query.more、E1 replay與details／anchor共用，不force、不retry。E1曲線點另驗所屬g命中及viewport並限3秒。取樣穩定不等於期間連續靜止，效果仍由原功能斷言核對。逾時阻擋後續未派發步驟，不保證取消已在途協定命令。

`capture` 才用original RAF七callbacks，並將scroll、同步、字型讀回與真screenshot限制在20秒總預算；callback不是每次compositor paint證明，像素來自真screenshot。navigation15秒／case120秒不變。

重播必須有本次child/style/class DOM寫入，含reduced情境；仍核對count／animationRestart。近點要求本次trusted click後readout寫入與packet獨立完整群組名稱／總分／估值，相同值合法寫入可PASS。observer／listener在成功與失敗finally皆清理，另限500ms；雙重失敗保留原錯誤及cleanup錯誤。

## 指紋沒變就沿用完整基線（IMAP-R023）

`fingerprint.mjs` 產生兩份 manifest＋總指紋，`run.mjs` 把它封進 receipt.json 的 `inputFingerprint`（不進 results.json，兩輪 bytes 指紋不變），結束前重算，不同就 `FINGERPRINT_DRIFT` exit 2。

- browserInputs：每個 fixture 由本機 server 可回應的全部檔案（index.html 內嵌 CSS／JS、packet、stocks、release、站層 status、Inter 字型與 OFL），逐檔 path／bytes／SHA，不剝日期或 releaseId；新增／刪除檔都會改變指紋。另掃全部 HTML／CSS／JS／SVG 的字面資源引用及所有 srcset 候選：引用 server 沒有的檔（例如將來的 vendor JS）或外部 origin 資源 → unknown。
- eligibility：harness／斷言／fault suite 整個 `scripts/imap/e2e/`、renderer／lib／engine／pipeline／schema 整目錄、從入口走 import 與 `new URL(…, import.meta.url)` 的閉包、fixture 產生鏈讀的研究與封存檔、package.json／lockfile；Node `process.versions`（含 ICU／tz）、已安裝 node_modules 全內容（含 symlink 目標）、playwright／playwright-core 版本、browsers.json 與各瀏覽器實際平台 revision（含 revisionOverrides）安裝目錄全檔內容雜湊；OS（platform、kernel、glibc、/etc/os-release、dpkg／rpm 套件清單、CPU 型號數）、fc-list 字型清單與字型檔 bytes、fc-match 依序 fallback、/etc/fonts；Intl locale／timezone、所有存在環境變數的名稱、允許名單內變數的值摘要（名單外不記值、摘要或長度）；矩陣設定（引擎、寬度、fixtures、輪數、門檻、clock、page concurrency、auth 與模式）。
- 任何欄位讀不到（null）、缺檔、外部資源 → 不沿用。

整合 5A 後，另明列 `staging.py`、`staging-admin.py`、`imap-admin` 的完整來源，涵蓋安全讀取的檔案大小上限、subprocess 期限及輸出上限；這些設定目前是來源常數，沒有另讀環境變數。`current-setup.mjs` 與 `v32-checks.mjs` 由整個 e2e 目錄納入。沿用僅限本機完整矩陣，不能取代遠端 current 的 status／期限讀回，也不能把本機指紋當成遠端部署狀態證明。

```sh
node scripts/imap/e2e/fingerprint.mjs --out .tmp/imap-fingerprint.json
node scripts/imap/e2e/reuse.mjs decide --baseline .tmp/imap-v33-matrix          # REUSE_ALLOWED exit 0／FULL_RUN_REQUIRED exit 1＋原因
node scripts/imap/e2e/run.mjs --widths 375,1440 --fixtures full,early-snapshot,all-negative --repeat 1 --out .tmp/imap-smoke
node scripts/imap/e2e/reuse.mjs receipt --baseline .tmp/imap-v33-matrix --smoke .tmp/imap-smoke --out .tmp/imap-reuse-receipt.json
```

基線必須是本 receipt 格式的完整兩輪：repeatability PASS、每輪 0 FAIL、results.json SHA 與 receipt 相符、逐列重數 540 組＋3 故障 suite、每列有 checks 且全 PASS、只有 LOCAL 執行種類、`inputFingerprint` 封印有效且矩陣為完整預設；R023 之前沒有 `inputFingerprint` 的收據一律 `FULL_RUN_REQUIRED`。煙霧為三引擎×375／1440（run.mjs 另自動加 390 reduce 列）×full／early-snapshot／all-negative 一輪，門檻同完整版，共 27 組＋3 故障 suite；其環境與 fixture 輸入須同本次指紋。

`REUSED_BASELINE` 收據記基線 receipt SHA、各輪 results SHA、基線與本次指紋、沿用條件、本次實跑煙霧 coverage；沿用的 540 組／輪只放 `reused`，`countedAsExecuted:false`，不計入 `executed`。指紋相同只證明輸入未變，不代表瀏覽器行為不可能不同；測試機遠端驗收仍須另跑，第二輪與寬度維持完整，不縮減。

複審補強：必需類別／fixture 清單缺失或為空也視為 unknown；讀目錄失敗不採部分清單，symlink 會追蹤目標 bytes（斷鏈／循環拒絕）。所有環境變數都記名稱，但只有允許名單內的值才記內容摘要與長度；名單外只存 `{allowlisted:false}`，不讀取值、不存原文、摘要、長度或空值狀態。內容摘要不是加密，不能拿來保護可能被字典猜中的密碼。能不能沿用依下方最小允許名單判斷，不以危險變數黑名單逐一比對。Node CLI flags 亦封存摘要，`--import`／`--require`／loader 入口以 UNSEALED_CLI_MODULE 拒絕。Node 的 `--experimental-config-file`（分開參數或 `=` 寫法）、`--experimental-default-config-file` 與 `--snapshot-blob` 也可能載入未封存的程式，所以一律以同一理由拒絕，不只比對設定路徑字串。`reuse.mjs --fingerprint` 僅為與即時計算結果比對的匯入證據，不能取代目前 checkout 指紋。

基線自行比較兩輪 results SHA，不只信 repeatability 欄位；核對具名 fault suite、row metadata 與逐列 counts。拒絕收據的 statement 不宣稱已沿用。trace 守門測試保留 module-load 讀取，並在 manifest 自己讀檔前封存觀測，避免空清單由 inventory 讀取填綠。

Node 接受旗標名稱中的底線別名（例如 `--experimental_loader`、`--snapshot_blob`），但 `process.execArgv` 保留原拼法，所以分類前只把名稱的 `_` 轉成 `-`，不改參數值或路徑，摘要仍封存原始 bytes。已知載入程式入口以 UNSEALED_CLI_MODULE 拒絕；其他 Node CLI 選項也沒有沿用白名單，一律以 UNSEALED_CLI_OPTION 拒絕，避免未封存的 ICU／OpenSSL 路徑或 eval 程式造成漏算。這是保守限制，包含 `--no-warnings` 等無害旗標；仍可完整重跑，但不能沿用。這裡指 `node` 與腳本名稱之間的選項，不影響腳本名稱之後的 `run.mjs --out` 等既有參數。

環境預設拒絕沿用。唯一允許的名稱是 `HOME`、`USER`、`LOGNAME`、`SHELL`、`LANG`、`LANGUAGE`、`LC_[A-Z_]+`、`TZ`、`TERM`、`PWD`、`PATH`；每個值都納入指紋，包括 PATH／LANG／LC_*／TZ。名單外任一變數只要存在，不論值為空、`0` 或其他內容，一律以 UNAPPROVED_ENV_VARIABLE 拒絕沿用。因此 NODE_OPTIONS／LD_PRELOAD／OPENSSL_CONF／LD_AUDIT、GCONV_PATH、NODE_EXTRA_CA_CERTS、其他 LD_*、Playwright／瀏覽器環境選項也沒有例外。一般 shell 常有額外變數，預期會要求完整重跑，這是保守限制，不會降低驗收；CLI 與環境均符合允許規則也仍須滿足完整基線、煙霧測試等其他沿用條件。

要建立可能沿用的本機基線，基線、smoke 與 decide／receipt 必須共用相同的精簡環境；不要經過會加入 npm_* 變數的 npm 包裝。以下 shell function 先固定 Node 的絕對路徑，再由 `env -i` 清空繼承的 `_`、SHLVL 等額外變數，僅傳入列明的設定。這是待實跑的操作方式，不代表三引擎完整矩陣已通過：

```sh
NODE_BIN="$(command -v node)"
imap_e2e_clean() {
  /usr/bin/env -i HOME="$HOME" PATH="/usr/local/bin:/usr/bin:/bin" LANG=C.UTF-8 TZ=Asia/Taipei "$NODE_BIN" "$@"
}
imap_e2e_clean scripts/imap/e2e/run.mjs --out .tmp/imap-clean-full --repeat 2
imap_e2e_clean scripts/imap/e2e/run.mjs --widths 375,1440 --fixtures full,early-snapshot,all-negative --repeat 1 --out .tmp/imap-clean-smoke
imap_e2e_clean scripts/imap/e2e/reuse.mjs decide --baseline .tmp/imap-clean-full
imap_e2e_clean scripts/imap/e2e/reuse.mjs receipt --baseline .tmp/imap-clean-full --smoke .tmp/imap-clean-smoke --out .tmp/imap-clean-reuse.json
```

使用者層的 fontconfig（預設 `~/.config/fontconfig/conf.d`、`~/.config/fontconfig/fonts.conf`、`~/.fonts.conf.d`、`~/.fonts.conf`）尚未逐 byte 納入；`fc-list`／`fc-match` 現有欄位也不包含 hinting／antialias 等全部渲染屬性。這是既有字型設定信任邊界，HOME 相同不代表這些檔案未變；有改動或無法確認時不要沿用，必須完整重跑。指紋仍不是整個 OS image 或使用者設定的簽章。

run.mjs 另保存 fingerprint-start.json／fingerprint-end.json（逐檔 tree entries）供 drift 定位；放在 --out 指定的 .tmp 輸出下，不進 results.json、不列為輸入。本次沒有排除任何執行期檔案；mtime 原本就不屬於內容指紋。OS 套件清單不是整個 OS image 的逐 byte 簽章；未受套件管理的系統 library／driver 原地覆寫仍是信任邊界。
