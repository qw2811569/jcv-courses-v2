# 輪替新入口與啟用交接

新入口已把合成資料的選擇、換手、採用、課堂畫面及隔離帳本接成可恢復流程，現有入口與排程維持原樣。
本人現在不用動手；等研究、真影子與下表附件齊全，再核對 R9 的確定政策、工程、基準與委任有效期，啟用另走部署票。

本文件接續 [既定工程計畫的 U8 與共用驗收](2026-11-17-rotation-engineering-plan.md)，沒有變更計畫或替本人批准。工程只在並列新根 `lecture/新手投資講座/industry-map-rotation/`，下文的 `rotation/` 相對於此根。所有新路徑僅接受 TEST/SYNTHETIC。本文與工程清單都不是正式 policy 或簽核收據。

## 現在可讀回什麼

| 元件 | 行為與邊界 |
| --- | --- |
| `rotation/run.mjs::run()` | 沒有 policy 時，把同一個 options 物件直接交未改動的 `runLive()`，不額外讀 clock、state 或執行新版 sidecar。存在但不合格的政策拒收，不會退回 legacy。沒有安裝 CLI、service 或 timer。 |
| 同日 full | 取得鎖後才讀實際時鐘；資料日期必須是台北當日、cutoff 不得在未來，runMode=full 且 fullStatus=succeeded。跨日重試舊 intent 留 STOP 收據，不能靠改系統週別讓舊決定生效。 |
| `rotation/early.mjs` | 重開兩市場官方格式的合成 raw，核 SHA／日期／取得時間，只展示收盤表。沒有 selection、採用、排名或 state；早版後仍須成功 full 才能換手。 |
| `rotation/publish.mjs` | 沿 U5 單一 current 指標及不可變物件交易，新增真正 U6 畫面、pin 原件與可驗證歷史事件。同包保存 selection、20 個當日 transition、原始 full 證據、採用、前後 state、judgment、baseline、packet 與 page。讀回重新投影畫面並核整條事件歷史。 |
| `rotation/commit.mjs` | 提交與同 intent 重試前重開 admission，按實際時鐘核 carry；prepared／切換前／rename 前再讀時鐘，已過期或跨日就拒絕切 current。current 生效後呼叫 U7。完整 20 active、無 carry／待補／pin-invalid 才登錄；其他整份拒收。帳本暫時失敗回 TEST_PENDING，保留已提交的 publication 與同 intent，重試修復 sidecar，不捏造「發布未發生」。 |
| 執行收據 | 隔離根的 `attempts/<uuid>-start/finish.json`、`latest-attempt.json` 保存開始與結果；主程序被殺而無 finish 可辨 INCOMPLETE。它們不是採用憑據；有效採用仍只由 U5 current 指向的 commit 決定。 |
| `rotation/monitor.mjs` | 新版唯讀監看分 COMPLETE、PARTIAL、PENDING、EARLY_DISPLAY、INCOMPLETE、STOP；另列 stale、carryExpired、ledger 與有效 commit。過期 carry 必定 STOP，歷史原件保留。沒有通知 transport 或正式監看接線。 |
| `rotation/shadow.mjs` | 只整理離線合成收據，用 exact 日曆及 SHA 重建窗口，固定版本與分母，產出換手／待補／失敗恢復待核表。任何 carry 或 failure 摘要都 RETURN，因為摘要本身不能證明 Q7-B 原件或成功恢復；外層仍須重開實際收據。不抓資料、不執行真影子、不批准啟用。 |

Q7-B 在每次 admission／重試重新核對原件與 exact binding。U2 缺列資訊、複製的 carryView、舊 JC-60 A、未簽或過期的新批准都不能代替它。真正跨日須重新取得當日輸入；歷史 current 不能變成今天有效的 carry。

## 工程閉包與確定 bytes

配套 `2026-11-18-rotation-u8-closure.json` 保存完整工程 commit、逐檔 SHA256、`closureSha256`、U4b `carryClosureSha256`、測試／介面／部署交接附件指紋。SHA256 是檔案內容指紋；commit 名稱不能代替逐檔比對。JSON 在包含工程的 commit 之後產生，避免 commit 引用自身。

`rotation/implementation.mjs::rotationImplementation()` 以 `carryImplementation()` 的原清單為起點，加入 U0～U8 新根的 runtime／schema／畫面資產、舊根既有程式閉包、U7 匯出／收件／讀回與其相對 import、新舊監看。原根只有讀取指紋，沒有修改。測試與文件另列 acceptanceFiles／attachments，不混作 runtime。任何工程變更都須重產清單、重驗並重送簽。

新版 release 的 `codeClosure` 使用 `path-<SHA256(path UTF-8 bytes)> → SHA256(file bytes)`，`inventory` 綁完整 files 陣列的 canonical JSON SHA。完整檔名對照保留在工程 JSON。這樣 U7 不必把含 `credential` 字樣的程式路徑放進預測資料，舊秘密掃描規則仍原樣執行。這是新 rotation release 的確定格式，須連同 R9 簽；不改 legacy manifest。

所有 JSON 的 canonical 形式是鍵名排序、UTF-8、末尾一個 LF，陣列保留列序。簽核收據引用最後 manifest SHA，不將簽核本身寫回 manifest。本文與 manifest 的自身 SHA 在 proof 另列，避免循環。

```sh
node lecture/新手投資講座/industry-map-rotation/rotation/engineering-manifest.mjs --verify docs/specs/imap/2026-11-18-rotation-u8-closure.json
```

產生附件用同工具的 `--commit <完整工程 SHA>`，stdout 就是 exact manifest；它只讀本機指定程式、schema、測試與文件，不執行入口。附件 commit 與 engineeringCommit 分開保存。

### JC-104 接收件 v2

選擇引擎已核對新版切片的代理分和精確估值，組裝結果也能讀回分數與原件位置。本人現在不用簽，等部署前置的附件與驗證齊備後，再簽最後版本。

U4 會重開 JC-103 的收件包與原件。收件結論須為 `PASS` 或 `PASS_PENDING`，整批須對上 R1 核定名單，逐股須有同版切片、仍有效的候選資格、四組證據和獨立審查。組裝結果也附上估值欄及兩股觀察原件的位置。教材沿用因子級距，漲代理得 7 分、缺代理得 8 分。查齊但無代理、獲利時點代理都是 0 分。方向內的輪替排名沿用 20／60 日行情公式。估值以當日收盤重算，收據保存最簡分數，顯示才四捨五入。合成件以 `1900/101`% 通過，`18.81` 和 `1881/100` 都遭拒。

下列「改前」由本票起點 `f710bfa` 的程式和檔案重算。舊交接清單原先記錄 U8 277 檔，後續地圖工程使本票起點成為 278 檔。

| 工程範圍 | 改前檔數與 SHA256 | 改後檔數與 SHA256 |
| --- | --- | --- |
| U4b 沿用讀取程式閉包 | 78 檔 · `2901f667338910812925f3a6bbc853d86397c6a11704d4afd7791df6aeb9d781` | 87 檔 · `0e4190eddbff71111679af63368cc1346bb772e8d472c2cebb3157b7f8387edd` |
| U8 輪替工程閉包 | 278 檔 · `70a3dc6c85bf4429fc56fbd85888c5f11104ccb8264bf63892665c2582b14f73` | 285 檔 · `77dba629d3e70edfcfff35a4af16fd6dbf7b91f000862bd8b045c9568976f7b1` |

新增的是 v2 切片讀取程式與資格 schema，以及它實際讀取的收件程式、名單、schema 和日曆。U4b 多計的兩檔原已在 U8 閉包內。JC-60 綁定的 17 檔逐檔一致，`implementationSha256` 為 `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae`。

#### 部署前置

- 工程內容已換版。正式部署前須用最後版本的工程清單、必備原件和驗收收據送本人簽 R9，並依 Q11 完成原 2027 兩步採用與另行部署授權。
- 如需使用上季財報，Q7-B 須以新 U4b 閉包、正式期限原件和限定現任名單另走簽核。沿用資料依既有門檻排除新代表資格及勝日。

## 新舊監看的確定差異

`scripts/imap/monitor.mjs`、`scripts/imap/production-monitor.mjs` 的改動行數都是零。新版 reader 全在新根 `rotation/monitor.mjs`，不把 rotation scope 塞進舊 reader。測試保留舊 full condition JSON bytes 與兩檔內容 SHA，U0 golden 另比對舊 assembled／packet／所有公開檔／STOP 碼／採用與 A-F-G 指紋／程式閉包。

## 離線驗證與證據位置

每個新增 `.test.mjs` 都呼叫既有 `test/legacy-fixtures.mjs` 的四組 U0 bytes 驗證，含有效 JC-60；沒有改 golden gzip。`run` 測試另驗 absent-policy 的 options 身分及零額外讀取。這些是固定業務輸入的離線驗證，不把真執行的隨機 attemptId 與時間說成相等。

| 測試檔 | 正負件 |
| --- | --- |
| `rotation-run.test.mjs` | 同包讀回與 U7 去重；週五決定／週一生效；早版到 full；完整／局部／全待補／全局 STOP；failed full；時鐘跨日；Q7-B 未簽／過期／跨日；舊監看輸出。 |
| `rotation-restart.test.mjs` | 真子程序 SIGKILL，分別在 prepared、switched、publication-committed、ledger-completed；讀到 INCOMPLETE 後以同 intent 恢復，只有一次採用；真第二程序鎖競爭與死亡後釋鎖。 |
| `rotation-shadow.test.mjs` | 60／20 固定窗口、固定 120／60 分母、缺日不縮分母、同 intent 去重、未來證據、版本／state／scope 漂移與假恢復拒收。 |
| 既有 `rotation-publisher.test.mjs` | U6 接線後重跑 U5 原正負件，包含部分寫入、rename／CAS／SHA 失敗與實際程序中斷。 |
| 既有 `rotation-ledger.test.mjs`、`page-rotation.test.mjs` | U5 儲存新版頁面與工程閉包後，核帳本收件／投影／備份分支及畫面。 |

命令逐檔執行，不平行開測試，也不在 sandbox 跑全套：

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/rotation-run.test.mjs
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/rotation-restart.test.mjs
node --test --test-isolation=none lecture/新手投資講座/industry-map-rotation/test/rotation-shadow.test.mjs
```

本輪逐檔輸出、真 browser 圖與獨立審查放 Herdr proof；不 commit proof 檔。主機 `npm test`、`npm run check:frozen`、`npm run test:imap` 由 Assistant 對最後 HEAD 代跑，PR 的 `imap-tests` 必須 success。沒有實際回報前維持待驗，不能以本表代替收據。

## 影子準備

依 [影子規格](2026-11-18-rotation-u8-shadow.md)。日期 pending；只固定 R8 方向 1／3／11 各兩候選的範圍，不在工程建立真名單、真 policy 或 seed。合成 fixture 用虛構代碼，既有 Q7-B fixture 只用白名單代碼驗分支，所有數值與批准都是合成。它們沒有市場穩定性或真 20 日影子的證明力。

## R9 現在還缺什麼，逐項更新

下表逐項對應 [Q7-B／R9 草稿](2026-11-18-q7b-r9-signing-draft.md#r9-現在還缺什麼)，不把欄位待填改成 approved。

| 原缺項 | U8 後狀態與解除條件 |
| --- | --- |
| 真池與 policy exact bytes、R1／本人原件、正式批准時間及委任 | 仍 pending。RS／Assistant／本人交同版原件；pending TEST policy 不轉正式。 |
| 逐股完整研究、獨立 review、效期、availableAt、必要 peer | 仍 pending，RS 提 exact refs。工程沒有產出研究或用摘要替代。 |
| seed、初始 state、baseline、原代表生效日／市場 | 合成重建與提交鏈已接；真原件及本人指定仍 pending。不能從空 state 選冠軍。 |
| 法定依據、例外類別、calendar、季度期限 | Q7-B 合成期限拒收分支已接；各股正式原件與絕對起迄仍 pending。 |
| 資料源／額度授權、request／cost cap | 仍 pending。本票零真資料請求；不以 fixture 推估已用額度。 |
| R5 from/to 及 U5～U8 consumer／監看／回退清單 | 確定工程清單、本文與既有六列 from/to 提案已齊，待 R9 簽；正式 runtime authorizer／包裝與排程仍另票，不把本票 pending 門拆掉。 |
| 60 日暖身／20 日影子日期、分母、缺件／退回門、真收據 | 規格與離線工具已交；日期、正式版本 refs、缺件比率門檻批准與真收據仍 pending。 |
| OPS-11 等價、帳本收件／備份讀回 | U7 已接同包 full，partial／carry 整份拒收，恢復測試可重試。OPS-11 外部確認、真匯出／收件／GitHub 下載讀回仍 pending；mock transport 不算備份。 |
| 主機檢查、同 HEAD 審查、PR CI | 交外層 Assistant／Herdr，以 proof 和 PR 同 HEAD 收據為準；本文件不預填成功。 |
| 本人最後 R9 exact 簽核、2027 兩步採用、O1～O6／部署／啟用 | 全部仍是獨立門。本人只在附件補齊後簽確定內容；本票沒有正式啟用授權。 |

## 排程切換程序，只交接、不執行

1. 先完成 Q11 A：2027 原兩步採用，保留原 rule-migration 的 directions 不變約束，再另開輪替啟用票。O1～O6 各自驗收，不以影子或 R8 通則跳過。
2. 維運在另案取得 fresh 共用環境 PASS、實際 unit／wrapper／release／current／帳本備份與 hash。repo 的安裝腳本用 `jcv-imap.service`、`jcv-imap.timer` 與 watchdog；這是來源定位，不代表本票查過線上名稱或狀態。
3. 以本文 engineering manifest 的 exact commit 與每檔 SHA 準備隔離候選包，不修改 legacy release。新根可部署為未啟用的候選元件；本版存在 policy 時只准 synthetic-test，正式 policy 仍拒絕，不能直接把 timer 指向它宣稱啟用完成。
4. 正式資料／批准 reader、持久隔離根及 entry wrapper 必須在後續票交確定 bytes，經 R9 重新綁其完整閉包；不可用 TEST verifier、合成 receipt 或移除 purpose gate 取代正式驗證。新舊資料根、state、帳本與公開路徑分開，保留認證範圍。
5. 主機／CI／真影子／OPS-11／R9／部署授權全齊後，由維運停舊排程並確認 writer 已退出，保全最後 legacy full、輪替初始 state、policy／pool／baseline 與回退指標。按已簽 wrapper 切換入口；不改舊 `run-live.mjs`。
6. 維運對新入口做同日 full、早版不得換手、partial／carry 帳本拒收、重啟／鎖競爭／監看／失敗恢復 native 讀回。核 current、commit、頁面、state、採用及帳本，確認單一 writer 後才開新排程；不並行跑兩條正式 writer。

## 回退程序

準備期：沒有接正式入口，所以回退只撤候選元件；現有排程、舊 site/current、JC-60 與正式帳本完全不需改動。

啟用後的另案維運：停新 writer 並確認鎖已釋放，備份不可變 objects／intents／commits／completed、current、attempts、selection／transition／採用與隔離帳本，逐檔 SHA 下載讀回。以可驗的最後完整提交確認已生效 state；prepared 或缺 finish 不能當作未採用，switched 後先核 write-ahead record 再補 sidecar，不能重複採用。

退回最後仍有效、已批准的 legacy 單代表 release／judgment／baseline／wrapper，按原部署門恢復舊入口。政策、研究或規則過期時維持 STOP；不能以回退延長有效期。舊 A 仍照原 code／市場／窗口／rule SHA 結算，不用新代表補舊結果；JC-60 舊 A 的啟用、移除與到期仍走它自己的授權。保留失敗原件，不刪失敗收據來製造通過。
