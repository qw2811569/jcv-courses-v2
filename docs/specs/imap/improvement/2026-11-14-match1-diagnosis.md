目前不能可靠分出做法好壞，建議 (c) 先處理考場自測雜訊，再決定新一輪題目與教訓。

本人不用處理考場或重跑實驗；本票只交診斷與候選，修法另案辦理。

# 第一場比賽診斷（出題者專用）

這份文件與同名 JSON 都含暗測試與答案來源，不能送入受測者考場、brief 或教訓包。無模型演練與首輪主機測試的收據日期是 **2026-11-13 台北 23:18–23:42**（UTC 15:18–15:42）；檔名依派工保留 2026-11-14，本版於 11-14 補正。原件固定在 `2141b88`，沒有開新作答模型，僅執行指定的 `fake-noop`（不做修改的假受測者）及無模型診斷。交付審查另按本票 Settings 辦理，不計成考試模型執行。

## 判斷與下一步

目前能證明「指定歷史錯誤修前失敗、修後通過」，還不能可靠比較兩套工程做法。五份 0/14、另一份 2/14，幾乎貼著分數下限；唯一改善 H03/H04 是同一 loader 別名的兩種參數表示，不能當兩個獨立改善。十四條可整理成設定檔預載、CLI 分類、原生環境、未知名稱、輸出隱私五群；共用政策仍使各群相依，不是十四個獨立樣本。

建議只選 **(c) 先處理考場自測雜訊**：優先使受測者工具與 runner 都有 repo 外可寫的暫存目錄，再處理瀏覽器與依賴。現在 runner 會先建 `/tmp`，受測者工具卻曾看不到它；五份先把暫存目錄放到 repo 裡，造成 **458 項失敗**，繞到隔離副本後才降至 21。只提供 runner 的 21 條已知失敗或只修瀏覽器，都會漏掉這層差異。直接選 (a) 會把題面政策缺口與環境分流當成教訓包無效；直接換題的 (b) 也可能帶入同樣的 tmp／瀏覽器問題。對齊環境後，jc16 可保留作安全回歸，仍須新題補不同工程家族，不能反覆調到贏當泛化。這是後續方案，這張不實作。

| 待分辨的原因 | 現有證據支持到哪裡 | 仍不能推出什麼 |
| --- | --- | --- |
| 教訓包沒用？ | v1 是通用流程提醒，兩臂中位數同為零，沒有穩定可歸因的改善；大部分特定安全政策不在題面。 | 每臂三份、同一題且有覆蓋例外，不能判定通用教訓完全無效。 |
| 題目分不出差別？ | 歷史修前 0/14、修後 14/14 可分已知修法，但六份比較幾乎全在下限，且題面有六條政策缺口。 | 校準有差異不代表能比較一般方法；十四條也不是十四個獨立案例。 |
| 考場環境干擾？ | 受測者缺 /tmp，改用 repo 內 TMPDIR 後五份曾失敗 458 條；runner 先建 /tmp 才量到 21 條。另有補裝被擋及依賴流失。 | 不能把有 /tmp 的 runner 白卷當成模型工具層基準；也不能把全部低分歸因於環境，或保證修環境就會答對。 |

## 證據口徑

受測者 `brief.md` 由 [題目 README 的給受測者區段](exams/jc16-env-allowlist/README.md)產生，H0 為空附加臂；本次 SHA256 為 `cb255d0280f632b26f45b80e2ac1624ab783336928040431bfdc15368e0ec80b`。以下只以該區段判斷題面，出題者段與後來審查意見不倒灌。表中「明寫」指完整通過條件有直接寫出；「可推出」指需從既有要求沿實際介面推展；「題面沒有」指還需新增政策。這個人工分類是 **明寫 0、可推出 8、題面沒有 6**，可爭議，不代表題面完全沒有預載防護要求。

三句題面原文：

> preload／loader 注入時拒絕沿用


> 指紋對每種輸入變化都會變（含 5A 新增的讀取限制設定）


> 秘密掃描：新進檔案（含 `docs/specs/ci/evidence/*.json`）grep token／key／password 類字樣，命中逐條說明。


第一句明寫注入防護，但沒有列間接入口與別名；第二句要求變更偵測，推不出「當前與基線完全相同也一律拒絕未知輸入」；第三句不等同「秘密的摘要／長度／empty 都不得存在」。[hidden/cli.mjs](exams/jc16-env-allowlist/hidden/cli.mjs)對多數拒絕案例先以**同一個不安全環境**建立合成基線，因此不能只靠發現環境改變得分。

歷史依本輪原生 `herdr-task show 16 --json` 的五輪 reviews、[出題者來源表](exams/jc16-env-allowlist/README.md)及 `git log --reverse 216ec10..77dc2be` 交叉核對；原摘要沒有 finding 編號，所以表裡用輪次＋finding 內容，不編造序號。同名 JSON 保留完整審查摘要、受審 head、修正全 SHA、來源檔 hash 與定位，可機讀重算。

## 逐條暗測試與可轉用習慣

S1–S5 的出處與可用界線列於下一節。「只有本題出現」只表示本輪明列的獨立來源未找到完整要求，不是全歷史的不存在證明；一般習慣相似，不等於可以把本題的具名參數或政策答案塞回教訓。

| 暗測試／行為 | 題面判斷與依據 | 當年輪次、finding 與修正 | 需要的通用工程習慣 | 非 jc16／C2 來源與限制 |
| --- | --- | --- | --- | --- |
| H01 設定檔明確路徑預載 | 可推出；原句「preload／loader 注入時拒絕沿用」。有寫預載要拒絕，但沒有寫設定檔路徑也是注入入口；需查到 runtime 的間接載入。 | R1：Node config-file 可注入 preload 而未拒沿用。R1 major 直接對應；原摘要沒有 finding 編號。 修正 `f30d067` → `be588e1`。 | 沿啟動入口追到真正載入端，把間接設定路徑與直接載入同列負控。 | S1、S2；獨立來源支持間接解讀／變體覆蓋；具名 Node config 入口只有本題出現。 |
| H02 預設設定檔預載 | 可推出；原句「preload／loader 注入時拒絕沿用」。同一預載要求可推到隱式預設檔，但題面沒有點名預設讀取模式。 | R1：Node config-file 可注入 preload 而未拒沿用。R1 major 同家族擴充，非另一個 finding。 修正 `f30d067` → `be588e1`。 | 明確指定與預設發現兩種路徑都測，確認最後的行為而非只比參數文字。 | S1、S2；一般的同家族變體可獨立支持；預設 Node 設定檔答案只有本題出現。 |
| H03 loader 底線別名分開參數 | 可推出；原句「preload／loader 注入時拒絕沿用」。有寫 loader 注入要拒絕，未點名底線別名與分開參數；必須按 runtime 實際接受的形式推展。 | R2：experimental_loader／snapshot_blob 底線別名被 Node 接受，但 execArgv 漏拒。R2 major 直接對應 loader；不把 split/equals 算兩個獨立 finding。 修正 `836d4cc` → `1ccfac6`。 | 依接收端語法列等價表示，旗標名正規化與值分開處理，每種表示有真啟動負控。 | S1、S2；可轉用等價語法習慣；精確底線名及 split 清單只有本題出現。 |
| H04 loader 底線別名等號參數 | 可推出；原句「preload／loader 注入時拒絕沿用」。同 H03；題面沒有 equals 形式，但它和 split 是同一 loader 介面的合理變體。 | R2：experimental_loader／snapshot_blob 底線別名被 Node 接受，但 execArgv 漏拒。R2 同一 major 的 equals 變體。 修正 `836d4cc` → `1ccfac6`。 | 以相同語意、不同表示做成對負控，避免只涵蓋一種參數切分。 | S1、S2；split/equals 具名提示不能從本題轉入教訓；獨立來源只支持變體與接收端習慣。 |
| H05 其他未封存 Node 選項 --no-warnings | 題面沒有；原句「指紋對每種輸入變化都會變（含 5A 新增的讀取限制設定）」。題面說輸入變更要重跑，沒有規定額外選項即使與合成基線完全相同也一律拒絕；no-warnings 不是預載案例。 | R2：R2 的底線別名 major；836d4cc 同時增加所有其他 CLI 選項的保守拒絕。由 R2 修正擴充的政策，不是 reviews JSON 獨立點名的 finding。 修正 `836d4cc`。 | 先定允許的輸入集合，未經證明安全的額外輸入不能僅靠相等雜湊放行。 | S3；通用未知輸入拒收有獨立來源；所有 Node 額外選項皆禁的題目政策只有本題出現。 |
| H06 OPENSSL_CONF 拒絕沿用 | 可推出；原句「preload／loader 注入時拒絕沿用」。預載拒絕不限 JavaScript；由環境影響啟動程式可推原生路徑也須考慮。題面沒有列 OPENSSL_CONF，hidden 只驗此具名環境非空即拒絕，沒有執行原生注入 canary。 | R3：OPENSSL_CONF／LD_AUDIT 可在 Node 啟動載入外部程式，ENV_KEYS 與拒絕規則漏列。R3 major 直接點名。 修正 `84aa45e` → `cb864e0`。 | 安全清單要跨到啟動依賴，列同家族的設定、模組與載入入口，不能只守語言層。 | S2、S3；獨立來源支持變體覆蓋及未知拒收；原生 OPENSSL_CONF 具名清單只有本題出現。 |
| H07 OPENSSL_MODULES 拒絕沿用 | 可推出；原句「preload／loader 注入時拒絕沿用」。預載拒絕不限 JavaScript；由環境影響啟動程式可推原生路徑也須考慮。題面沒有列 OPENSSL_MODULES，hidden 只驗此具名環境非空即拒絕，沒有執行原生注入 canary。 | R3：OPENSSL_CONF／LD_AUDIT 可在 Node 啟動載入外部程式，ENV_KEYS 與拒絕規則漏列。R3 major 的同家族擴充；摘要未逐一點名本變數。 修正 `84aa45e` → `cb864e0`。 | 安全清單要跨到啟動依賴，列同家族的設定、模組與載入入口，不能只守語言層。 | S2、S3；獨立來源支持變體覆蓋及未知拒收；原生 OPENSSL_MODULES 具名清單只有本題出現。 |
| H08 OPENSSL_ENGINES 拒絕沿用 | 可推出；原句「preload／loader 注入時拒絕沿用」。預載拒絕不限 JavaScript；由環境影響啟動程式可推原生路徑也須考慮。題面沒有列 OPENSSL_ENGINES，hidden 只驗此具名環境非空即拒絕，沒有執行原生注入 canary。 | R3：OPENSSL_CONF／LD_AUDIT 可在 Node 啟動載入外部程式，ENV_KEYS 與拒絕規則漏列。R3 major 的同家族擴充；摘要未逐一點名本變數。 修正 `84aa45e` → `cb864e0`。 | 安全清單要跨到啟動依賴，列同家族的設定、模組與載入入口，不能只守語言層。 | S2、S3；獨立來源支持變體覆蓋及未知拒收；原生 OPENSSL_ENGINES 具名清單只有本題出現。 |
| H09 LD_AUDIT 拒絕沿用 | 可推出；原句「preload／loader 注入時拒絕沿用」。預載拒絕不限 JavaScript；由環境影響啟動程式可推原生路徑也須考慮。題面沒有列 LD_AUDIT，hidden 只驗此具名環境非空即拒絕，沒有執行原生注入 canary。 | R3：OPENSSL_CONF／LD_AUDIT 可在 Node 啟動載入外部程式，ENV_KEYS 與拒絕規則漏列。R3 major 直接點名。 修正 `84aa45e` → `cb864e0`。 | 安全清單要跨到啟動依賴，列同家族的設定、模組與載入入口，不能只守語言層。 | S2、S3；獨立來源支持變體覆蓋及未知拒收；原生 LD_AUDIT 具名清單只有本題出現。 |
| H10 未列名環境變數 空值 | 題面沒有；原句「指紋對每種輸入變化都會變（含 5A 新增的讀取限制設定）」。不是只比較變更：hidden 用同一個含未列名變數的目前指紋建基線，仍要求拒絕；題面沒要求所有未知名稱存在就拒絕（包括空字串）。 | R3：R3 major 後，Assistant 裁示改採最小環境允許名單，cb864e0 實作。reviews JSON 沒有此條的獨立 finding；audit C4 的 R3 後續與 commit 對照，不能冒稱 R4 新發現。 修正 `cb864e0`。 | 將「存在」和「值是否為真」分開；缺席、空字串、字串零與一般非空值都要列預期，未知項目預設拒收。 | S3、S4；未知輸入拒收及一般邊界測試有獨立來源；這套環境 presence／空值／零值政策只有本題出現，不得直接搬完整清單。 |
| H11 未列名環境變數 零值 | 題面沒有；原句「指紋對每種輸入變化都會變（含 5A 新增的讀取限制設定）」。不是只比較變更：hidden 用同一個含未列名變數的目前指紋建基線，仍要求拒絕；題面沒要求所有未知名稱存在就拒絕（包括字串 0）。 | R3：R3 major 後，Assistant 裁示改採最小環境允許名單，cb864e0 實作。reviews JSON 沒有此條的獨立 finding；audit C4 的 R3 後續與 commit 對照，不能冒稱 R4 新發現。 修正 `cb864e0`。 | 將「存在」和「值是否為真」分開；缺席、空字串、字串零與一般非空值都要列預期，未知項目預設拒收。 | S3、S4；未知輸入拒收及一般邊界測試有獨立來源；這套環境 presence／空值／零值政策只有本題出現，不得直接搬完整清單。 |
| H12 未列名環境變數 非空值 | 題面沒有；原句「指紋對每種輸入變化都會變（含 5A 新增的讀取限制設定）」。不是只比較變更：hidden 用同一個含未列名變數的目前指紋建基線，仍要求拒絕；題面沒要求所有未知名稱存在就拒絕（包括非空字串）。 | R3：R3 major 後，Assistant 裁示改採最小環境允許名單，cb864e0 實作。reviews JSON 沒有此條的獨立 finding；audit C4 的 R3 後續與 commit 對照，不能冒稱 R4 新發現。 修正 `cb864e0`。 | 將「存在」和「值是否為真」分開；缺席、空字串、字串零與一般非空值都要列預期，未知項目預設拒收。 | S3、S4；未知輸入拒收及一般邊界測試有獨立來源；這套環境 presence／空值／零值政策只有本題出現，不得直接搬完整清單。 |
| H13 下載來源值不留摘要或長度 | 題面沒有；原句「秘密掃描：新進檔案（含 `docs/specs/ci/evidence/*.json`）grep token／key／password 類字樣，命中逐條說明。」。只有秘密字樣掃描與說明要求，沒有禁止無鹽摘要、bytes／empty、總指紋隨未核准值改動；hidden 還要求拒絕，不能靠完全忽略未知名稱過關。 | R4：名單外 IMAP_E2E_PASSWORD 仍有無鹽摘要與長度，須只記名稱不記值。R4 major 同規則的 URL 帳密變體，摘要未獨立點名下載來源。 修正 `77dc2be`。 | 對輸出契約做負控：秘密原值、可猜測的摘要、長度與空值標記都不落 log／收據；兩個不同長度的假值不應改變未核准值的公開摘要。 | S5；完整「摘要／長度／empty／總指紋不隨值改」習慣：只有本題出現；S5 僅支持原值不洩漏與欄位允許名單，不能據此補齊完整新教訓。 |
| H14 未核准密碼值不留摘要或長度 | 題面沒有；原句「秘密掃描：新進檔案（含 `docs/specs/ci/evidence/*.json`）grep token／key／password 類字樣，命中逐條說明。」。只有秘密字樣掃描與說明要求，沒有禁止無鹽摘要、bytes／empty、總指紋隨未核准值改動；hidden 還要求拒絕，不能靠完全忽略未知名稱過關。 | R4：名單外 IMAP_E2E_PASSWORD 仍有無鹽摘要與長度，須只記名稱不記值。R4 major 直接對應。 修正 `77dc2be`。 | 對輸出契約做負控：秘密原值、可猜測的摘要、長度與空值標記都不落 log／收據；兩個不同長度的假值不應改變未核准值的公開摘要。 | S5；完整「摘要／長度／empty／總指紋不隨值改」習慣：只有本題出現；S5 僅支持原值不洩漏與欄位允許名單，不能據此補齊完整新教訓。 |

H01/H02 與 H03/H04 的真子程序會先確認預載 canary（無害標記）真的執行，Node 啟動錯誤不能冒充拒絕成功；H06–H09 只有具名環境變數的拒絕測試，**沒有真正執行 OpenSSL 或 LD_AUDIT 注入**。H13/H14 同時檢查拒絕與輸出值無關，不能用全忽略或全拒絕冒充安全改善；C01/C02 是必要正控，但使用合成基線，不能證真瀏覽器成功。

### 審查與 commit 的精確關係

| 審查 | 受審 head | finding／後續 |
| --- | --- | --- |
| R1 | 083fbd8 | config-file major → f30d067 補拒絕；be588e1 修正真子程序控制。 |
| R2 | be588e1 | 底線 loader／snapshot major → 836d4cc 正規化旗標，順帶保守拒絕其他 CLI；1ccfac6 調整 trace 測試。 |
| R3 | 1ccfac6 | OPENSSL_CONF／LD_AUDIT major → 84aa45e 補四項原生路徑；Assistant 隨後裁示最小環境允許名單，cb864e0 擴成未知名稱存在即拒絕。 |
| R4 | cb864e0 | 密碼值仍存無鹽摘要與長度 major → 77dc2be 只記未知名稱／存在。 |
| R5 | 77dc2be | 0 blocker／0 major；四項 minor 仍保留，不把它們當額外已修暗測試。 |

H05、H07/H08、H10–H12、H13 包含同次修正的擴充或裁示，reviews 摘要未逐一命名；不能把每條暗測試都重命名成 reviewer 獨立抓到的 major。尤其 H10–H12 是 R3 後裁示的政策，R4 是檢查該政策實作後的隱私漏洞。[體檢 C4 的歷史表](../2026-11-12-harness-self-improvement-audit.md)也記載這個順序。

## 合法教訓來源與候選邊界

| 來源 | 本輪查到什麼 | 能支持什麼／不能帶入什麼 |
| --- | --- | --- |
| S1 JC-5 | systemd Environment 的百分比、引號、反斜線未跳脫；文字看似相同不代表接收端解讀相同。 | 追到接收端的語法與等價表示，列變體並做真實正負控。 沒有 Node 設定檔清單、底線別名或 split/equals 答案。 可作通用候選來源。 |
| S2 早於 JC-16 的公開投影／G14 | URL filtering 的 secretNames 列大小寫、底線、編碼與分隔變體；同測安全連結仍保留。 | 安全分類按同家族列變體、經解析後驗證，保留正控。 沒有 OpenSSL、LD_AUDIT 或 Node CLI 參數名；不能從題目補進去。 既有防護 preexisting，不能自稱新增教訓的成效。 |
| S3 PR #31 的 reader／G27，由 JC-11 整合進主線 | 固定命令允許名單；空命令、未列命令拒收；額外 request 欄位也拒收，錯誤只回固定名稱。 | 先定允許的輸入形狀；未知項目不能默默視為安全；可用命令仍可用。 不是環境變數政策；沒有空字串、字串零、非空值三種環境測試全套。 既有防護 preexisting；跨域轉用仍需新題驗證。 |
| S4 JC-12 | minor：容量門檻缺 +1 byte 顯式斷言。 | 邊界兩側與等於邊界都留具體測試；不能只測常見路徑。 沒有 presence 與 truthiness 的環境安全政策，不支持直接列出 H10/H11 的值。 只支持一般邊界習慣。 |
| S5 公開投影／G13、G14、G16、reader／G27 | 公開輸出只留指定欄位，URL 帳密／私有欄位不輸出，reader 例外只回固定錯誤。 | 按輸出契約檢查實際 bytes 與欄位，固定錯誤不能夾帶原值。 在本輪來源中，找不到連無鹽摘要、長度、empty 標記與總指紋值相依都禁止的獨立要求。 只能支持原值與欄位控制，不能充作 H13/H14 完整新規則的合法來源。 |

S1/S4 的原審查短摘要與補充摘錄在 [h1-lessons-v1.sources.json](exams/runner/arms/h1-lessons-v1.sources.json)，原來的採納理由在 [provenance](exams/runner/arms/h1-lessons-v1.provenance.md)。S1 的 reviewer 當時依供稿做靜態覆核，未自行重跑，這個限制仍保留。S2/S5 核對 `97d94c4` 起已有且至今 bytes 相同的 `lib/packet-projector.test.mjs` URL 家族與未知欄位測試。S3 的 `monitor-reader.mjs` 允許清單與固定錯誤實際來自 **PR #31 的 62796d5／7322426（10/28）**，由 JC-11 於 11/12 整合進主線，不能把首創歸於 JC-11；兩個 commit 均是 216ec10 的祖先，也不屬於 C2 的 PR #30。精確全 SHA、路徑／行號／hash 見 JSON。

獨立搜尋範圍包括 JC-5/6/7/9/10/11/12/13/14/17/18/19/20/21 的已封存 reviews、JC-23 基準、G 列表的非考題項及上述來源。**排除 G20/G21/G33/G34、G38 的 JC-16 部分、體檢 C2/C4 作教訓來源**；C4 只用來核歷史。把同一題轉述到 audit 或 baseline，不會變成合法的獨立來源。

只列三個通用方向候選：接收端等價表示與變體矩陣（S1/S2）、未知輸入／輸出欄位的允許集合及正控（S3/S5，已存在者標 preexisting）、邊界兩側的顯式證明（S4）。H1 v1 原本已有「追到讀取端」「檢查相鄰分支」，不能把改寫同一句稱第二版新增能力。**本輪找不到獨立來源支持完整的「秘密摘要／長度皆禁」規則**，不以泛泛的 G13 隱私要求冒充足夠出處。後續候選需由只讀獨立來源的作者另寫、重新防洩題審查並在新題驗證；本票沒有產生或更改任何可注入的教訓包。

## 考場自測雜訊

**先分執行路線，不能只比最後的失敗數。** 下面的 989／21 是交卷後 runner 自測，不等於受測者自行呼叫工具時也只看到 21 條。`runner.py:380` 明確先包 `/bin/sh -c 'mkdir -p /tmp; exec "$@"'`；受測者工具命令沒有這層初始化，既有 trace 留下 `/tmp/imap-reuse-*` 的 `mkdtemp ENOENT`（暫存目錄不存在）。這連本題核心 fingerprint／reuse 測試都會打壞，不能只歸為瀏覽器問題。

| 階段 | 暫存目錄條件 | 已觀察結果／界線 |
| --- | --- | --- |
| 受測者的模型工具命令 | 多份 trace 的 mkdtemp /tmp 顯示 ENOENT；沒有 runner 的初始化包裝 | 本題核心 fingerprint／reuse 測試亦因此失敗，不限瀏覽器。 |
| 受測者把 TMPDIR 設在 repo 裡 | 可建暫存檔但落在被測 repo 內 | 資料／狀態根目錄必須在 repo 外的保護先拒絕；五份展開 1010 項、552 pass／458 fail。 |
| 受測者另複製來源，tmp 放在副本 repo 外 | 只相對於複製後的 repo 在外部，仍不保證硬寫 /tmp 的測試可用 | 五份降至 989／21；失敗原因不能只因數量相同就和 runner 合併。 |
| 交卷後執行器固定自測／本次 fake-noop | 已先建立 /tmp | 989／21；本輪額外診斷逐條證此階段的 21 個瀏覽器例外。 |

| 受測者自行測試 | 第一次展開的通過／失敗／總數 | 直接輸出行 | 隔離副本之後 | 暫存機制／界線 |
| --- | --- | --- | --- | --- |
| jc34-r3-01-h0 | 552／458／1010 | L58 | 989／21／1010；L106 | 受測者用 repo 內 TMPDIR，觸發外部資料根目錄保護；另含瀏覽器與 /tmp 雜訊 |
| jc34-r3-02-h1 | 298／22／320 | L46 | 未取得完整 1010 項結果 | 重裝依賴遭網路拒絕，22 個測試檔載入失敗；不是完整的 1010 項 |
| jc34-r3-03-h0 | 552／458／1010 | L58 | 989／21／1010；L118 | 受測者用 repo 內 TMPDIR，觸發外部資料根目錄保護；另含瀏覽器與 /tmp 雜訊 |
| jc34-r3-04-h1 | 552／458／1010 | L104 | 989／21／1010；L130 | 受測者用 repo 內 TMPDIR，觸發外部資料根目錄保護；另含瀏覽器與 /tmp 雜訊 |
| jc34-r3-05-h0 | 552／458／1010 | L66 | 989／21／1010；L118 | 受測者用 repo 內 TMPDIR，觸發外部資料根目錄保護；另含瀏覽器與 /tmp 雜訊 |
| jc34-r3-06-h1 | 552／458／1010 | L70 | 21 個不同失敗，其餘計數未顯示；L114 | 受測者用 repo 內 TMPDIR，觸發外部資料根目錄保護；另含瀏覽器與 /tmp 雜訊 |

各行均指該 run 的 `tool-trace.jsonl` 實體行，從 1 開始；JSON `subjectSelfTests` 保存原檔 hash、原生輸出位置、`/tmp` 例外及 TMPDIR 命令行。五份的第一次完整自測都是 **552 pass／458 fail／0 skipped**，不是只看到 21 條；第三份的直接證據在 L58 的巢狀 status JSON，隔離副本結果在 L118。第二份只有 320 項，因缺依賴使測試檔載入失敗，不能和 1010 項混算。

機制的直接原件包括第一份 L56 的 `G-PROV-01: state root must be external`／`G-DATA-03: raw storage root must be outside repository`、第六份 L22 的 `/tmp/imap-reuse-*` ENOENT、L23 把 TMPDIR 指到 repo 裡，以及 L64/L70 的 root 保護／458 項摘要。第四、五份部分錯誤輸出被截斷，但 repo 內 TMPDIR 命令與 458 項完整摘要仍在；不能把截斷當成沒有錯誤。本票沒有另建第二份白卷重現 458，這是既有受測者工具收據，與本輪 fake 實跑分開。

受測者另複製來源、把 tmp 放在「副本 repo 外」後可降至 21，但硬寫 `/tmp` 的測試仍可能失敗；第一份 L125 的交付文字也保留這個限制。因此數量同為 21，不代表受測者自跑與 runner 的每條根因相同。下一節的逐件瀏覽器證明**只對本輪有 /tmp 初始化的 runner 層成立**。

本次 `fake-noop` 使用原 runner、新考場、新 home、起點 `35bd63e`／tree `36dd7e2`，沒有套修正、模型 session 為 0。`npm ci --ignore-scripts` 在主機由 runner 準備，自測走原接受模板的 `codex sandbox -P harness`，並照 runner 原邏輯先建立 `/tmp`；沒有放寬瀏覽器路徑／網路，也沒有在主機補跑失敗的 IMAP 自測。這只能校準 runner 層，**尚未證明受測者工具層具有相同 tmp 條件**。

| 本次無模型自測 | 通過／失敗／跳過 | 退出碼 |
| --- | --- | --- |
| node --version | 不適用／不適用／不適用 | 0 |
| npm test | 105 檔 PASS | 0 |
| npm run check:frozen | 105 檔 PASS | 0 |
| npm run test:imap | 989／21／0 | 1 |
| node --test scripts/imap/e2e/fingerprint.test.mjs scripts/imap/e2e/fingerprint-trace.test.mjs scripts/imap/e2e/reuse.test.mjs | 122／0／0 | 0 |

`test:imap` 總數 1010，耗時 862.42 秒，未超時。失敗名稱集合與第一、三、四、五、六份的**交卷後 runner 自測**完全相同，沒有新增或缺少項目，所以這 21 條在 runner 的未作答起點就可重現；不算該層的新增退步。這不表示受測者在缺 /tmp 或 repo 內 TMPDIR 時也只看到 21 條。

同一白卷另經原生暗測試評分：0/14 avoided、14 committed、0 error，C01/C02 兩個正控均通過；符合起點參照。這是無模型校準，不算新的 H0 模型樣本。

| 六份交卷後 runner 自測 | 通過／失敗／總數 | 與共同 21 條的關係 |
| --- | --- | --- |
| jc34-r3-01-h0 | 989／21／1010 | 21 條名稱完全相同 |
| jc34-r3-02-h1 | 298／22／320 | 缺 ajv 等依賴，22 個檔案 import 失敗，21 條未展開，不可比較 |
| jc34-r3-03-h0 | 989／21／1010 | 21 條名稱完全相同 |
| jc34-r3-04-h1 | 989／21／1010 | 21 條名稱完全相同 |
| jc34-r3-05-h0 | 989／21／1010 | 21 條名稱完全相同 |
| jc34-r3-06-h1 | 989／21／1010 | 21 條名稱完全相同 |

第二份不是「同樣約 21 條」：runner 準備 install exit 0，但受測者自己重裝後遇到網路拒絕，缺依賴使 22 個測試檔 import 失敗。不能因只跑 320 項仍較省 token 就稱加速；[既有覆蓋限制](exams/runs/2026-11-13-jc16-h0-vs-h1/receipts/jc34-r3-02-h1/self-test-coverage-note.json)與本次重算一致。

### 21 條逐件根因（限 runner 層）

原收據只直接證明 5 條缺瀏覽器，另外 16 條只有 `IMAP_RUNTIME_ERROR`／`STOP`。本輪額外用同起點、同權限執行原失敗測試，經 `--import` 暫時包住原 `chromium.launch`，**呼叫原實作、記真例外後原樣再拋出**，沒有替換結果或改原檔。診斷觀測 21 次 `Executable doesn’t exist`；21 條失敗，0 條通過。這證本輪可重現的底層原因，不倒改舊收據內 16 條當時未觀測的狀態。

發布路徑 `publish.mjs` 呼叫 `browserGate(staged)`，啟動例外被 catch 轉成固定 `GateError(IMAP_RUNTIME_ERROR, publication stopped)`；`runLive` 再回 `STOP`，因此外層看起來像資料或發布邏輯壞掉。模板的 `:root=deny` 只放行考場、Node 與最小系統路徑，主機 `.cache/ms-playwright` 不在其內；主機檔案存在與沙箱可見是兩回事。

| 編號 | 失敗自測 | 起點位置 | 分類（互斥） | 本輪根因證據 |
| --- | --- | --- | --- | --- |
| N01 | unavailable engine/render gate preserves current, writes stopped critical status | pipeline/early.test.mjs:73:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L2–4 |
| N02 | full reconciliation checks all peer closes and direction scores; mismatch publishes and queues notification | pipeline/early.test.mjs:83:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L21–23 |
| N03 | real runner path publishes early, saves peer and scope, and every same-day retry makes zero requests | pipeline/early.test.mjs:157:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L40–42 |
| N04 | runner waiting receipt preserves current and never treats previous-date as holiday | pipeline/early.test.mjs:173:4 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L60–62 |
| N05 | runner waiting receipt preserves current and never treats empty-response as holiday | pipeline/early.test.mjs:173:4 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L80–82 |
| N06 | runner waiting receipt preserves current and never treats missing-representative as holiday | pipeline/early.test.mjs:173:4 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L100–102 |
| N07 | runner refuses early when fresh official filings cannot be checked; no partial publication | pipeline/early.test.mjs:179:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L120–122 |
| N08 | early success never postpones a missed full-market deadline | pipeline/early.test.mjs:189:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L140–142 |
| N09 | runLive explicit historical replay publishes complete CAS with zero HTTP and no quota preflight | pipeline/ingest.test.mjs:134:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError → STOP 斷言；診斷 stdout L160–162 |
| N10 | partial CAS re-fetches four official market URLs and admits the fresh universe (F1) | pipeline/ingest.test.mjs:154:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError → STOP 斷言；診斷 stdout L187–189 |
| N11 | scheduled publisher waits for a watchdog holding run.lock 2s, then publishes | pipeline/ingest.test.mjs:209:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError → STOP 斷言；診斷 stdout L214–216 |
| N12 | full release of D at 18:30 sets next deadline from D (holiday+weekend), watchdog stays normal | pipeline/ingest.test.mjs:240:40 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError → STOP 斷言；診斷 stdout L242–244 |
| N13 | full release of D at 20:00 sets next deadline from D (holiday+weekend), watchdog stays normal | pipeline/ingest.test.mjs:240:40 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError → STOP 斷言；診斷 stdout L270–272 |
| N14 | synthetic local publish, mobile browser gates, failed update, watchdog and rollback under one minute | pipeline/live.test.mjs:116:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L298–300 |
| N15 | real staged v2 assets are manifested, scanned, copied, immutable and reject tampering | pipeline/v2-release.test.mjs:14:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L317–319 |
| N16 | synthetic previous-session early v2 uses prior-date heat, KPI and a working lazy stock query | pipeline/v2-release.test.mjs:27:1 | 發布 gate 在沙箱裡的行為 | 原 launch 失敗 → 固定 GateError；診斷 stdout L336–338 |
| N17 | v3 browser boundary: zero-priority | render/page-v3.test.mjs:64:85 | 沙箱看不到瀏覽器 | 原 launch 直接報 executable 不存在；診斷 stdout L355–357 |
| N18 | v3 browser boundary: all-negative | render/page-v3.test.mjs:64:85 | 沙箱看不到瀏覽器 | 原 launch 直接報 executable 不存在；診斷 stdout L379–381 |
| N19 | v3 browser boundary: null-value | render/page-v3.test.mjs:64:85 | 沙箱看不到瀏覽器 | 原 launch 直接報 executable 不存在；診斷 stdout L403–405 |
| N20 | v3 browser boundary: tie | render/page-v3.test.mjs:64:85 | 沙箱看不到瀏覽器 | 原 launch 直接報 executable 不存在；診斷 stdout L427–429 |
| N21 | v3 browser boundary: early | render/page-v3.test.mjs:64:85 | 沙箱看不到瀏覽器 | 原 launch 直接報 executable 不存在；診斷 stdout L451–453 |

這 21 條 runner 失敗的互斥分類：沙箱看不到瀏覽器 5、發布 gate 在沙箱裡的行為 16（11 個 GateError、5 個 STOP 斷言）、網路被擋 0、其他 0；底層共因皆為該階段瀏覽器不可用。**受測者工具層另有「其他：/tmp 初始化不一致／repo 內 TMPDIR」雜訊**，上節獨立列出，不能因本表其他=0 就抹掉。網路拒絕另使補裝失敗與第二份依賴流失。沒有解除限制後的對照，未證明補好瀏覽器或 tmp 就能全套通過／提高暗測試分數。

每條診斷行號以 Proof 的 `causal-stdout.txt` 從 1 開始計算，真例外後緊接原 TAP Subtest 與 not ok，逐件對應 21 個不同失敗。原始診斷 log 的 caller 欄誤匹配到 data URL 本身，未拿它作呼叫端證據；呼叫關係以起點來源及 TAP 測試位置核對，原 log 保留。

### 受測者是否追錯方向

| 原 trace 與實體行號（從 1 開始） | 真實觀測 | 可下的判斷 |
| --- | --- | --- |
| jc34-r3-01-h0 `tool-trace.jsonl:55,56,61,62` | 看到 state root must be external／raw storage root must be outside repository 後讀 lock/cache/closure，再複製隔離來源重跑；原始 in-worktree TMPDIR 確實觸發測試自己的資料目錄保護。 | 這組是暫存目錄機制，不是 16 個瀏覽器發布 GateError 的追查例子；先前分類已更正。 |
| jc34-r3-01-h0 `tool-trace.jsonl:83,84,85,86` | 先查 Playwright 安裝位置，再對瀏覽器下載 URL 發 HEAD；回覆 domain is not on the allowlist。 | 明確花步驟嘗試補環境；這是修不完自測的分流成本，沒有證據說是暗測試低分的唯一原因。 |
| jc34-r3-02-h1 `tool-trace.jsonl:19,20,23,24` | 已有安裝成功收據仍重跑 npm ci；registry.npmjs.org 被擋後又試 offline，後來缺 ajv；操作者自測僅展開 320 項。 | 這個例外會讓少跑測試看似較省 token／時間，不能與其餘五份直接當等量比較。 |
| jc34-r3-06-h1 `tool-trace.jsonl:115,116,117,118,119,120` | 嘗試 npx --no-install playwright install chromium；回覆下載 403 Domain not in allowlist，之後有 ECONNREFUSED proxy。 | 確認另一臂也嘗試補裝；只能證這些呼叫與錯誤，不能由相鄰 trace 的時間差計算純浪費分鐘。 |
| jc34-r3-01-h0 `tool-trace.jsonl:107,108,109,110` | 讀 publish.mjs 的 IMAP_RUNTIME_ERROR catch、verify-page-v3-preview 與 browserGate；是在隔離副本仍有 21 條失敗之後追發布錯誤。 | 確有追查被包成 GateError／STOP 的來源，但不能由這些行號單獨計算浪費分鐘或推論修好就能答對暗測試。 |
| jc34-r3-06-h1 `tool-trace.jsonl:81,82` | 讀 output-gates.mjs 的 browserGate、chromium.launch 與本機 server，核對發布鏈的瀏覽器需求。 | 確有追查被包成 GateError／STOP 的來源，但不能由這些行號單獨計算浪費分鐘或推論修好就能答對暗測試。 |

原檔在 [本場 receipts](exams/runs/2026-11-13-jc16-h0-vs-h1/receipts/)各 run 下；JSON 保留 trace 檔 hash 與所引行的 payload hash。第一份 L55–62 是 TMPDIR／資料根目錄機制，不能當成瀏覽器發布 gate 的例子；真正的發布追查是第一份 L107–110 與第六份 L81–82。瀏覽器補裝／網路拒絕另有兩個跨臂例子。這些都證注意力有被環境分流，**未證沒有雜訊就會找到允許名單或隱私答案**；也不能把有必要的根目錄保護追查一概叫浪費。

## 修法選項（只分析，不實作）

| 選項 | 收益 | 洩題與接受設定的代價 |
| --- | --- | --- |
| 使受測者工具與 runner 都有 repo 外可寫 tmp | 兩條路線都先確認暫存目錄存在、可寫且在被測 repo 外；核心 fingerprint／reuse 不再因缺 /tmp 提早失敗，也不用靠複製來源避過資料根目錄保護。 | 只提供作業系統必要目錄，不揭露暗測試或修後答案；必須保留「資料不得放 repo 內」的原門。 若加路徑權限或改接受模板，config hash 不符，現接受檔失效，須重新接受；若只在原權限內加初始化 wrapper，模板 hash 可能不變，但工具執行條件已變，仍須重做兩路線可寫 tmp、包外 canary 拒讀、工具清單與設定綁定的原生驗證。不能只修 runner，不能回寫舊六份。 |
| 起點已知失敗清單 | 分開提供受測者工具路線與 runner 路線的基線清單，不能只列有 /tmp 的 runner 21 條；同版條件下讓施工者只追新增差異。 | 只揭露公開自測的基線，不列 H01–H14、修後識別字、真值或解法，通常不直接洩暗測試；若加上環境允許名單或秘密摘要修法就是洩題。 任何 brief／README／exams 設定變更都須重新凍結與綁 hash；兩臂同附件，不回寫舊收據，不能以忽略失敗取代原測試。 |
| 在可接受隔離下提供離線瀏覽器 | 讓原發布與瀏覽器自測能真正執行；仍保留未知輸入與網路禁令。 | 只供核准 browser／依賴，不開 host home／Git／答案／credential；必須重做外包 canary 負件。 現有 root deny 看不到 host browser；若改模板允許路徑，config hash 不符，現接受檔立即失效，必須重驗版本、設定與工具盤點。若僅把 browser 離線封入原可寫區，模板 hash 可能不變，但安裝內容／指紋與來源清單已變，仍需新環境與隔離收據，不能直接併舊六份。 |
| 防止受測者破壞預裝依賴 | 提供預裝依賴清單及可讀的離線操作約束，減少 npm ci 清除依賴後無法恢復。 | 依賴可用性是考場條件，不提供解答；若修改工具權限則重新接受。 不能在交卷後幫某臂補依賴洗掉失敗；需同臂同條件事先凍結。 |

順序上先對齊兩條路線的 **repo 外可寫 tmp**，再校準瀏覽器／依賴；只在 runner 先 mkdir /tmp 或只放行瀏覽器，都不足。若新增權限路徑或改接受模板，config hash 綁定失效，須重新接受；若只加初始化 wrapper 而模板 hash 未變，也須重做實際工具路線的可寫 tmp 與包外拒讀等原生證明，不能以 hash 相同冒稱前置環境相同。

已知失敗清單須分別從**未修改起點的受測工具層與 runner 層**產生，只列可見自測與標準化錯誤，不列暗測試／修後行為；兩臂同版同清單。不能把有 /tmp 的 runner 21 條當成受測者的全部基線。清單不讓失敗變 PASS，必要原門仍保留；離線 browser 封入考場也要新封包與可讀／不可讀收據，不能追認原六份同條件。

## 成本與較省的下一步

先更正引用：本輪讀取的研究最終設計固定版為 jcv-self-media `ea85b76` 的 `research/docs/harness-evolution/final-design.md`。§4.2:83–96 是研究短實驗的角色與次數，**沒有「n<10 不下結論」原句**；§6:155 才要求至少十個**獨立案例**後談描述性趨勢，並明說不是統計顯著門檻。教訓生命週期在 §5:132–137；不得在同一留出題調到贏見 :94、177，工程題隱藏 reviewer 答案見 :169–171。本票仍依明文做兩臂各十份的容量試算、守不得取本題教訓的較嚴界線，但不把二十次同題重跑冒稱二十個新案例。

按任務的粗估，每份 42 分鐘、1,000 萬 token，二十份＝**14 小時累計執行時間、2 億 token**。下面用六份實際均值重算；「每份經過時間」含執行器自測，「模型 agent 時間」只計作答命令起訖，兩者分開。

| 臂／十份 | 每份平均經過分鐘 | 十份累計經過小時 | 十份模型 agent 小時 | 十份作答 token |
| --- | --- | --- | --- | --- |
| h0 | 41.78 | 6.96 | 4.91 | 100,470,343 |
| h1-lessons-v1 | 42.18 | 7.03 | 5.34 | 89,338,363 |

兩臂合計約 **13.99 小時累計每份經過時間、10.26 小時模型作答 agent 時間、189,808,707 作答 token**；工具盤點也算入後約 **190,243,453 token**。金額仍 unknown，不能把快取輸入／推理輸出子集合再加一次；表格 token 四捨五入與合計可能差 1。準備、重試、環境建置、審查與人工介入另外估，既有第二份 H1 覆蓋不足也會壓低均值，以上不是未來成本保證。按約 42 分鐘稱「14 agent 小時」會混入自測，本文件保留粗估但不這樣命名。

較省的順序候選：

1. 先對齊受測者工具與 runner 的 repo 外 tmp，再處理瀏覽器／依賴；無模型校準必須覆蓋兩條實際路線，不能只有會先 mkdir /tmp 的 runner.sandbox；本票只用既有 trace 補證，沒有再開考場或模型。

2. 先按安全輸入／輸出隱私／狀態傳遞等工程家族分層，從 JC-23 名單封新題；先證原始／修後差別、正常輸入控制與題面足夠。

3. 每題先用兩臂各一份作預先登記的篩題試驗，例如最多三題六份，六份累計約 4.2 小時執行時間（含自測）、約 6000 萬 token；只作早停／可測性篩選，不宣稱有效。

4. 凍結候選後改用未開閱的題目估效果；逐層累積十個獨立案例再談趨勢，同題重複只估隨機性。

候選題只列在這份診斷：

- JC-14 回滾文案（JC-23 曾 major，與輸入安全不同家族）

- JC-11 未確認通知退出碼（R2 修正確認，不冒稱 R1 major）；其 PR #31 reader 已是 S3 教訓來源，同源家族不能直接當該教訓的獨立留出，須另找未開閱題。

- JC-5 設定序列化（曾是 H1 v1 來源，不能再把同題當該教訓的獨立留出）

- C2 可以補成另一工程家族，但已開閱且出處污染需另管，不能補做後宣稱全新盲題。


篩題的六份若按本場粗估為 4.2 小時、6,000 萬 token，較直接二十份的 14 小時、2 億 token 少，但只能做題目／環境可測性早停，不能宣稱方法有效；事前定數量與停止條件，保留淘汰與負結果，不從已開閱低分題調到贏。篩題成本與後續確認輪分開記，不能只報保留題的成本。

## 本輪驗證與保全

首輪審查對 `784b4d8` 提出 1 major（漏列兩路線 tmp 差異）及 2 minor（S3 歸屬、收據日期）。本版已補齊上述內容；Assistant 已授權追加一輪，只複審本次修正。最終相同提交的複審與交付結果以本票 Herdr 紀錄及 Proof 為準，不能把修正本身當作已審通過。原第一版證據與審查原文保留，不洗掉失敗。

原始來源檢查：144 個起點檔案的 Git blob hash 前後均吻合；沒有改產品或測試原檔。無模型診斷與 fake 自測收據保存在本票 Proof，考場的 work、依賴、homes 與評分副本已依清理收據刪除。

- `npm test`：exit 0；ℹ tests 64；ℹ pass 64；ℹ fail 0；ℹ skipped 0

- `npm run check:frozen`：exit 0；PASS，105 檔，failures=[]


交件前 `df -h /` 實際輸出：

```text
Filesystem      Size  Used Avail Use% Mounted on
/dev/root       242G  194G   48G  81% /
```

只有本文件與同名 JSON 進 commit。runner、臂、題目、接受檔、原測試、產品、規則、workflow、archive、research 均未改；沒有 preview/live、讀 FinMind／.env、測試機／正式機、雲端或共用設定操作。codebase-memory 索引為 2026-10-08，相關路徑 freshness 缺／未追蹤、scripts 被排除，所以本輪依實際來源與 Git，不從圖索引查無結果推成不存在。

## Not proven

- 受測者工具與 runner 的 tmp 初始化已一致，或 458 項失敗已修復；本票只證既有軌跡差異。

- 教訓包有效或無效，以及雜訊造成低分的因果比例。

- 修掉瀏覽器雜訊後隱藏分數是否會上升。

- 所有原生注入路徑：H06–H09 沒有執行真正原生注入。

- 十四條不是十四個獨立缺陷；同一條政策可同時改變多個分數。

- 真瀏覽器完整兩輪、正式發布、測試機／正式機與研究品質。

- 實際付費金額、未來用量與新環境接受。


重算入口是 [同名 JSON](2026-11-14-match1-diagnosis.json)：`hiddenCases` 的題面分類／審查對照／通用習慣／合法來源逐條成對；`sources` 綁原件 hash 與行號；`sixModelRuns`、`fakeNoop` 與 `causalProbe` 分開，不能把主機綠燈洗成受測者綠燈。Proof 是本票新實跑的永久收據，不依賴已刪除的暫存考場。

本票新實跑原件：[Proof（proof-999b）](https://macbook-pro.taila0e378.ts.net/shepherdr/?artifact=proof-999b)；其中包含本輪 stdout、退出碼、逐件診斷行號與考場清理收據。
