# STOP 收據診斷欄位（JC-52）

主流程停下時，內部收據新增檢查分組、子類、已知受影響股票、訊息與流程步驟，方便維運直接定位。
本人目前不用動手；本案只交程式與離線驗證，正式安裝另案核准。

## 範圍與執行單位

沿用 JC-52 brief 與 JC-51 的 C01–C15 分組。JC-51 來源為同機 `task-51-10-30-g-data-03` 的 `docs/specs/imap/2026-11-15-prod-stale-gdata03-diagnosis.md`，讀取版本 `a9fdef1a892198f749bbf8e5e2a63bf28da8909e`。本案不改 gate 條件、門檻、reasonCode、研究判斷、archive、workflow 或 frozen inputs。

- U1：追查 `run-live`、`GateError`、早版轉碼、publish、收據消費者；用同一個離線 runner 案例先證明舊收據缺少欄位。
- U2：只擴充錯誤診斷 metadata 與收據投影；股票只從檢查當地已知代碼取得，沒有證據就留 null。明確列冊的固定檢查訊息才可保存，先過遮罩；任意 runtime 文字不保存。
- U3：用真 runner 與真 gate 的離線 fixture 驗證兩組 G-DATA-03、日曆、早版、遮罩、股票上限及舊消費契約；不啟動 server、不讀憑證、不走網路。
- U4：commit 後交 Assistant 代跑主機完整檢查，再依 Herdr 指定流程獨立審查、proof 與 ready；不自行 push、合併或部署。

每個單位只擁有本文件、新增診斷模組／測試及必要的錯誤附註與 runner/publish 寫收據程式。回退為撤回本案 commit；舊收據不回填、不改寫。驗收以同 HEAD 的主機 `npm test`、`npm run check:frozen`、`npm run test:imap`、獨立 review 與 PR CI 為準；離線成功不代表正式故障已修復。

## 原先資訊在哪裡消失

`GateError` 原本只有帶 gate 前綴的 `message` 與 `code`，沒有股票或分組；`requireGate` 也沒有傳遞診斷的參數。早版 `ingestEarlyMarket` 會把來源錯誤換成 `official unavailable`／`official not yet available`，publish catch 會換成 `publication stopped`。`safeFailure` 最後只回 `{status:'STOP', reasonCode}`，因此 run-live 的內外兩層 catch 都沒有把具體錯誤存入 latest；finish 則把同一份 report 包入 `report`，同樣缺資料。網站 `writeRunStatus` 使用封閉訊息字典，僅供對外概括顯示。

## 格式與欄位

`runs/latest.json` 的 `stopDetail`，與 `runs/attempts/<attemptId>-finish.json` 的 `report.stopDetail` 為同一份物件。只在 STOP report 新增；成功／skip 收據、attempt 外層、busy 收據與 `imap.attempt/v1` 標記不變。repo 原先沒有 attempt/latest 的 JSON Schema 檔，因此沒有修改無關的市場 schema。既有收據沒有這個欄位仍有效。

| 欄位 | 定義與限制 |
| --- | --- |
| `gate` | 最終拋出的 GateError code，與既有 `reasonCode` 相同；非 GateError 為 null，不把 runtime exception 假充具名 gate。 |
| `code` | JC-51 的 C01–C15 條件組，來自 `pipeline/stop-checks.mjs` 固定對照清單；其他 gate 或未知檢查為 null。這是診斷分類，不取代 `reasonCode`。 |
| `subcase` | 清單內原本的精確檢查文字，例如 `missing representative/peer`。轉碼時優先保留已知底層檢查；不靠模糊文字推測分組。 |
| `affectedStockCodes` | 檢查當地實際識別的四碼代號，去重、排序、最多 50 筆；無法確認為 null，不能把全市場或整個 critical set 當成受影響股票。 |
| `affectedStockCount` | 上述檢查已識別代碼的去重總數，截斷前計算；不知道為 null。這不是整次執行所有潛在錯誤股票的總數，因為原流程仍在第一個不通過的檢查停下。 |
| `affectedStockCodesTruncated` | 總數超過 50 為 true；未超過為 false；集合未知為 null。 |
| `message` | 已知檢查的 gate 前綴與固定文字，先遮罩再限 512 字元。未知 free-form 文字為 null；不保存任意 runtime message、stack、原始回應、URL、env 值或憑證路徑。 |
| `messageTruncated` | 寫入訊息是否超過上限；未知訊息未寫入時為 false。 |
| `step` | S1 入口／日曆／scope、S2 簽核／baseline／cache、S3 full 免費官方准入／財報、S4 行情／早版及其財報、S5 組裝與差異、S6 publish；與 JC-51 的順序相同。非 runner 呼叫未提供步驟時為 null。 |
| `missingReason` | 缺值原因，key 對應 `gate`、`code`、`subcase`、`affectedStockCodes`、`message`、`step`。股票原因同時解釋其總數與截斷旗標的 null；已知值沒有對應缺值原因。 |

缺值原因固定為 `NOT_A_RECOGNIZED_GATE_ERROR`、`CHECK_NOT_IN_JC51_CATALOGUE`、`NO_JC51_DATA_GROUP`、`CHECK_NOT_IN_SAFE_CATALOGUE`、`CHECK_DID_NOT_IDENTIFY_STOCKS`、`INVALID_STOCK_IDENTIFIERS_OMITTED`、`UNRECOGNIZED_FREE_FORM_TEXT_OMITTED` 或 `RUN_STEP_UNAVAILABLE`。例如來源整份空白時，程式知道檢查失敗，但無法由空回應認出個別股票，所以股票欄為 null。

早版或 publish 的 wrapper（把底層錯誤轉成上層錯誤）使用 Error cause 留住原本檢查；`gate` 仍是外層原因碼，`code`／`subcase`／`message` 可描述底層。像早版重複代號，原本仍回 `IMAP_EARLY_NOT_AVAILABLE_EMPTY`，但新增 `code=C01` 與 `subcase=duplicate official code`；沒有改成另一個 reasonCode。某些既有 verifier 會吃掉 helper exception 並回 false，仍依上層最終失敗的檢查分類，不編造被吃掉的細節。

## 秘密與消費相容性

網站 `publicFailureMessage` 是封閉的公用訊息字典，沒有適合重用的任意字串遮罩。因此新增最小 `redactStopMessage` 遮罩 URL、Bearer、env／token／password 指派、JWT 與本機路徑，並支援呼叫者提供的 canary（測試用假秘密或已知秘密字串）。遮罩之後仍只允許固定檢查清單的 literal 訊息，因為沒有任何通用正則能保證認出任意秘密。未知字串直接省略，股票也只接受四碼代號；不讀 `process.env` 或憑證以做遮罩。

`safeFailure` 原有的 status/reasonCode 投影完全不變。`publish.writeRunStatus` 與網站 `site/status.json` 繼續使用原公用字典，沒有傳入 stopDetail。`scripts/imap/production-monitor.mjs` 的 `validateRun` 只驗已知 report 欄位；`readAttemptLifecycle` 驗 attempt 外層 exact keys，report 可加欄。測試將真 runner 生成的 latest／finish 交給原 reader／lifecycle 驗證，並驗移除 stopDetail 的舊格式仍可讀。busy 外層 exact keys 不新增。帳本 `ledger/daily.mjs` 只讀 receipt 的 scope/status/runDate/reasonCode；新欄位不參與計算。OPS 的固定 JSON 讀取通道仍回原 bytes，沒有更改其命令、路徑或大小上限；部署於正式機的探針版本仍須另案驗證。

## 維運日後怎麼讀

在有權讀取的主機上執行（本案沒有連線或執行正式指令）：

```sh
jq '{status,reasonCode,stopDetail:(.stopDetail // null)}' /var/lib/jcv-imap/runs/latest.json
jq '.report | {status,reasonCode,stopDetail:(.stopDetail // null)}' /var/lib/jcv-imap/runs/attempts/<attemptId>-finish.json
```

先看 `gate`／`code`／`subcase`／`step`，再以股票代號查當次已選定的原件；`null` 要連 `missingReason` 讀，不解釋成「沒有問題股票」。需要比較多次執行時看 immutable finish，因為 latest 會被下一次執行取代。舊版已遺失的歷史資訊不能由本次修改恢復。

## 驗證與交付界線

新單檔測試只用合成市場與財報，原 canonical 判斷唯讀，不更動簽核／研究檔。測試阻擋 global fetch，輸入 transport 僅從固定文件回應；不跑 live/preview CLI、不啟 server、不讀憑證。日曆 STOP 的同一測試先在舊程式失敗於 `stopDetail.gate === undefined`，新增記錄後通過；其餘涵蓋 C01（早版轉碼）、C06、C11、早版空來源、publish 轉碼、股票上限／未知與遮罩負件。收據中的股票與資料數字均為合成測試，不是正式失敗根因。

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map/pipeline/stop-detail.test.mjs
```

完整主機測試與 CI 結果記在本票 proof／ready details，不用舊測試結果替代。本案未證明正式停更根因、正式機已安裝、正式下一次執行會成功，或學員頁面已更新。
