RS-32 中間版的版本、季度、欄位結構與原始檔雜湊目前對得上工程契約，但判斷包仍因已聲明的缺件拒收；另找到並修正一個工具錯誤訊息問題。
本人現在不用動手；研究層照原排程補件，工程層先釐清檢查入口，完整交件後才另走真實審查與一次簽核。

## 本次範圍與來源

這是 JC-61 的離線格式演練，不是研究內容驗收，也沒有產生正式批准。沿用 [JC-59 工程契約](2026-11-22-2027-adoption-chain.md)，不改研究判斷、效期、SHA、簽核、review 或 G-DIFF-01（歷史基準與逐欄差異檢查）。

- 研究固定來源：`jcv-self-media` merge `b8228857fb7b0141aade4526c46a60694b1dfc5b`；下文研究路徑均相對該 repo。
- 交件目錄：`research/docs/imap/2027-renewal/rs32/bytes/2026-11-16-financial-pass1/`。聲明來源：同一 commit 的 `research/docs/imap/2027-renewal/rs32/README.md` 與交件內 `manifest.json`、`owner-only.json`。
- 工程起點：`40628ac954ebaa8eb59998205f5b9aa6d8d666a8`，也是研究 manifest 固定的 P4 契約來源。
- 只用 `git show` 讀固定 commit，11 檔原 bytes 複製至本 worktree 的 `.tmp/rs32-pass1/`；沒有修改研究 repo。10 份 JSON 與 `SHA256SUMS` 留在 `.tmp/`，均不進本 repo commit。

| 原件 | SHA256（原始檔全部 bytes，含空白及換行） |
| --- | --- |
| `manifest.json` | `9ae229ed7c61ed552f2ef2bef5472bc745dc1af10d77379107a9ae4c6d490cb1` |
| `rubric.json` | `d0818e591691a1a2757cdd201ff1135fac2e53e5845e1e33a779a17280d1127c` |
| `judgment-skeleton.json` | `2d3a8de2a1cb758fed703a09546ea856592f4c22a075511ad73f7efafb55485c` |

## 對口落差與處置

### D1：研究 manifest 與工程 prepared manifest 用途不同，原錯誤訊息無法辨識

實跑：

```sh
node scripts/imap/adoption-chain-2027.mjs check --directory .tmp/rs32-pass1
```

修改前 exit 1，只有 `Cannot convert undefined or null to object`。研究 manifest 有 `sources`、`files`，沒有工程輸出的 `inputs`，所以 `Object.values(manifest.inputs)` 失敗；這不是研究欄位少填，也不是完整判斷驗證結果。

**研究層要做什麼：**不用把 manifest 改成工程輸出格式，也不用將 `judgment-skeleton.json` 改名；`prepare --rubric <path> --judgment <path>` 接受明確輸入路徑，工程 manifest 是之後才產生的不同文件。

**工程層要做什麼：**當 `inputs` 缺少或為 null 時，改報 manifest 路徑、`check` 只接受 `prepare` 輸出，以及研究輸入要走的參數，因為原訊息無法讓交件者知道自己用了錯誤入口。本票已先重現失敗測試，再只修這則訊息。

修改後同一命令仍 exit 1：

```text
.tmp/rs32-pass1/manifest.json: check requires a prepare-generated manifest with inputs; pass research files to prepare via --rubric and --judgment
```

沒有新增 schema 放行、改變 SHA 算法或補造 `inputs`。這則訊息也不表示本中間包現在能 `prepare`；它仍缺完整 judgment 與工程提供的真實歷史 baseline。

### 其餘工程對口目前相符；兩項交接方式需明講

| 項目 | 本輪核對與下一步 |
| --- | --- |
| 版本與季度 | `imap.rubric/v1`、`imap.judgment/v2`、`2027-01-04-negval-q1-candidate`、`2026Q2→2026Q3`、`2027Q1` 目前符合；原 `validateRubric` 通過。沒有改季或改 version 的需求。 |
| 檔名與引用路徑 | 研究 10 份 JSON 全部可解析；manifest 的 9 份 payload 引用與大小相符。`derivedFrom`、`basedOn` 與日曆引用在本 P4 worktree 都能依原 path 讀回且 SHA 相同；不須重新命名研究檔。 |
| 編碼與雜湊 | 10 份 JSON 都是無 BOM 的合法 UTF-8，`SHA256SUMS` 覆蓋全部 JSON 並逐檔相符；manifest 不雜湊自身，外層 `SHA256SUMS` 才包含 manifest，沒有循環雜湊。5 個 P4 契約／原件引用同時符合固定 commit 與目前 worktree。 |
| 原始 bytes 與 canonical JSON | 研究交件使用原始 bytes SHA，與 `prepare` 的輸入讀法相符；不要 parse 後重新排版再比原 SHA。例如 rubric 重新轉成工程 canonical JSON 的 SHA 會是 `c2e7e5153718e53108ac07905eaed6c1fa4aa17f396017634ffb21b971082e56`，與原件 SHA 不同，這不是研究算錯。baseline 則依原 G-DIFF-01 要求 canonical exact bytes；兩者用途不同。 |
| 身分與差異 | 20 方向的 id、direction、status、representative、members 均與原 c 相同；20 筆方向完整 from/to、10 筆 rubric 頂層 from/to 逐筆吻合，沒有漏列或額外身分變更。 |
| 觀測日的放置方式 | `valuation`、`catalyst`、內嵌 `source` 不能新增 `observedAt`；研究已放在 `field-evidence.json` 的 JSON pointer（指回判斷包的欄位位置），120 筆都可解析。工程交接要明講補充檔是審查材料，不會自動匯入 judgment；研究最終件沿用此做法，因為直接塞入封閉物件反而會被拒收。這是既有規格措辭的釐清，未發現本包因此違規。 |
| 財務與來源補充檔 | `financial-inputs.json`、`collection-readings.json` 等供逐欄追溯，不是 `prepare` 的另一種 judgment。研究要把最終結果填進 judgment 對應欄位，因為工具只讀明確指定的 rubric／judgment，不會從補充檔代填未知值。 |

上述相符只涵蓋這份中間版；尚未收到的最終內容仍須重新驗證。沒有把「當下未發現落差」寫成最終格式通過。

## 預期缺件：逐項對照研究聲明

完整 judgment 驗證直接呼叫 `prepare` 使用的原 `validateJudgment`；沒有改原件或以假值補齊。原驗證器拒收，完整訊息保存在 `.tmp/rs32-input-validation.log`。本工具沒有 `prepare --dry-run`；本輪用相同驗證函式作等效離線輸入預檢，沒有產生採用目錄，也沒有用測試 baseline 代替真實基準。

Ajv（工程使用的 JSON schema 驗證器）列出 808 筆原始診斷；每一筆均依完整欄位路徑歸入下表，未分類為 0。估值的 `oneOf` 會同時列出不適用分支的錯誤，不能把 808 當成獨立缺件數。另僅為解釋訊息，按原件已宣告的 method／PB mode 選分支，保留該分支所有約束、排除彙總與重複診斷後有 379 筆欄位錯誤；這份整理不替代原驗證器、不參與放行。

| 預期缺件 | 原始診斷／整理後欄位錯誤 | 實際欄位與研究原聲明 |
| --- | --- | --- |
| 其他三因子 | 120／120 | 20 方向的轉／缺／漲各缺 `level` 與 `observedAt`，共 60＋60；README 已聲明全部其他因子待補。`pending` 是待補標記，沒有被當成零分。 |
| 來源效期 | 80／80 | 四因子共 80 個 `validUntil=null`；估值、催化各自的效期錯誤列在下面兩類。README 已聲明全部來源效期待補，不能把 rubric 季底自動填到來源。 |
| 金控財因子 | 1／1 | 2883 的 `/directions/15/factors/財/level` 為 null；另 19 家財因子已有候選級別，但仍缺效期與研究審查。README 已聲明金控待補。 |
| 估值 | 527／98 | `valuation` 的 comparable、效期、EPS／periodEnd／multiple，PB 的 BVPS／peerBvps 等仍未知；`unavailable` 分支要求 comparable=false，目前仍為 null。README 已聲明所有估值模型待補，包含 EPS 可比性，不能把既有分支形狀當完成。527 另含不適用分支與彙總診斷，不要求 PE 提交 PB 欄位。 |
| 2027Q1 催化 | 80／80 | 20 方向的 `event`、`dated`、`profitLink`、`validUntil` 各待補；來源與具名獲利傳導也仍待研究。README 已聲明全部催化待補，例行發布日不自動算催化。 |
| 合計 | 808／379 | 所有實際拒收路徑均由已聲明缺件解釋，沒有發現額外未聲明的缺件類別。 |

研究 README 所列的 301 個 schema 錯誤也已本輪重現：Python `jsonschema` 把每個估值 `oneOf` 當一個頂層錯誤，工程 Ajv 會展開候選分支，所以數量不同。核對時只在記憶體移除相對 `$id` 識別 metadata，驗證約束與本檔 `$ref` 都保留。301／808 不是驗證標準不同，也不能以錯誤數較少推論比較接近採用。

金控「八欄」在補充檔另逐格核對：2883／2882 的 2026Q3 `netRevenue`、`netProfit`、`eps`、`bvps` 各四格為 null，合計八格，與聲明完全一致。2882 是 PB 同業依賴，沒有新增評分方向；八格不會一對一變成八個 judgment schema 錯誤。AES-KY／國巨於 11/30 後重查補正、全部來源效期與獨立研究審查也已明列，沒有被本輪格式核對消掉。

以下是另外已聲明的採用前依賴，**本輪未執行到這些 gate，不能說已經逐一拒收或通過**：工程確認完整 exact 歷史 baseline 與原批准鏈、本人 O1～O6／JC-54 新簽核、普通研究 Claude 審查及規則綁定 Codex 審查。`owner-only.json` 已聲明 baseline 與審查待件；它們不是要研究層代造的缺件。

## 可直接轉給研究層

1. 本輪以 merge `b8228857f` 的 financial-pass1 原 bytes 核對，rubric、版本／季度、原始 SHA、歷史引用及完整 from/to 均相符；judgment 依你們聲明的缺件拒收，沒有新增未聲明的缺件類別。
2. 不必把研究 manifest 改成工程 manifest，也不用改 skeleton 檔名。P4 `check` 只查 `prepare` 的輸出；原本看不出用途的錯誤訊息已修正。最終 rubric／judgment 仍由工程用明確 path 傳入 `prepare`。
3. 請照原排程補金控八欄、全部來源效期、其他三因子、估值與 EPS 可比性、2027Q1 具名催化；AES-KY／國巨 11/30 後再查補正。未知保持待補，勿填零、false 或統一季底來湊格式。
4. 保留 sidecar 補充檔的觀測日與原件定位；不要新增 judgment schema 不接受的 `observedAt`。補充財務／來源檔不會自動匯入判斷，最終結果仍須填進 judgment 對應欄位。
5. 最終交新的 UTF-8 原 bytes 與 SHA256，不先重排版再沿用舊 SHA；變更後重新固定完整 from/to。完整 baseline 由工程確認，真實獨立研究審查及本人簽核另走原採用鏈，不由研究層代填。

這份清單已整理成可轉交文字；本票未另外發送到研究 repo 或其 Assistant。

## 驗證、收據與完成界線

| 執行單位 | 邊界、驗收與復原 |
| --- | --- |
| U1 原件離線演練 | `.tmp/rs32-pass1/` 原件、copy receipt、原 CLI 拒收、原驗證器及逐筆分類；原件不寫入 canonical，不留採用產物。暫存證據不 commit。 |
| U2 訊息修正 | 只改 `scripts/imap/adoption-chain-2027.mjs` 與 `test/adoption-2027-diagnostics.test.mjs`；先失敗後通過，同時確認 exact bytes 改排版仍 G-ENG-02。回復本票該兩檔即可撤回訊息修正。 |
| U3 交付 | 本文件、Herdr proof、同 HEAD 主機必要檢查、獨立 review 與 PR CI；本票不自行合併或部署。 |

本輪本機實跑：

- `node --test --test-isolation=none lecture/新手投資講座/industry-map/test/adoption-2027-diagnostics.test.mjs`：修改前 1 pass／1 fail；修改後 2 pass／0 fail。紅轉綠測試名稱：`check explains that a research manifest is not prepare output`。
- 同檔 `check still hashes exact UTF-8 bytes and rejects prepared input drift`：原始 bytes 正件通過，改排版的同語義 JSON 仍 G-ENG-02。
- `node --test --test-isolation=none lecture/新手投資講座/industry-map/test/adoption-2027.test.mjs`：47 pass／0 fail；涵蓋原簽核、review、效期、SHA、G-DIFF-01 負件及舊版完整輸出不變。測試假設簽核只在測試暫存 root，不是本包批准。

完整本機收據：`.tmp/rs32-copy-receipt.json`、`.tmp/rs32-audit-summary.json`、`.tmp/rs32-schema-errors.json`（808 筆逐筆分類）、`.tmp/rs32-actionable-errors.json`（379 筆）、`.tmp/rs32-python-schema-errors.json`（301 筆）、`.tmp/rs32-diff-crosscheck.json`；原輸出為 `.tmp/rs32-check-before.log`／`rs32-check-after.log`、`.tmp/rs32-input-validation.log`、`.tmp/rs32-offline-audit.log`、`.tmp/rs32-diagnostics-before.log`／`rs32-diagnostics-after.log`、`.tmp/rs32-adoption-regression.log`。本地稽核程式 `.tmp/rs32-offline-audit.mjs` 只做本輪整理，沒有納入採用工具。

共用環境檢查在 sandbox 因唯讀 `.shared-context.lock` 失敗，主機重試未回傳並停止等待；不宣稱環境驗證通過。本票不做 VM／GCP／SSH／部署操作，不讀憑證、不跑 preview／live、不連外部資料源。依 brief，主機 `npm test`、`npm run check:frozen`、`npm run test:imap` 留給 Assistant 在相同 HEAD 代跑；其結果、獨立 review 與 PR CI 分開記錄在 Herdr proof，不能由上述單檔通過替代。

Not proven：完整真實研究可採用、來源 HTML 原件讀回與數字正確性、來源效期合理性、真實歷史 baseline／批准鏈、本次研究的獨立 Claude／Codex 審查、本人新簽核、日曆採用、正式發布、帳本正式讀回與部署。沒有新規則或持久記憶的教訓提案需要另寫。
