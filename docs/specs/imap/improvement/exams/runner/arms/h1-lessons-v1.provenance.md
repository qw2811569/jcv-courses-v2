# H1 v1 出處與排除記錄（出題者專用）

<!-- H1-PROVENANCE-AUTHOR-ONLY -->

三條為「追到真正讀取端」3 張、「檢查相鄰分支」3 張、「主張連回原件脈絡」2 張；這是不同任務的支持紀錄數，**不是每張都曾被判 major，也不是互相獨立的缺陷數**。防洩題結果見同目錄 `h1-lessons-v1.leak-check.json`。
本人不用動手；本包是待比較的候選，尚未證明能減少工程錯誤。

## 給誰看、來源版本

- 受測者只讀 `h1-lessons-v1.md`。本檔、`h1-lessons-v1.sources.json`、檢查器與檢查結果都屬出題者材料，不附入 brief。
- 遵循 jcv-self-media `ea85b76efe360544f196bc40ecfd7dbbed971a56`，`research/docs/harness-evolution/final-design.md:132–134` 的動作／反例／來源、三條／1,200 中文字與 preexisting 歸因要求。任務寫 §6，實際這三行在 §5「教訓生命週期」；§6 是長期品質，本次依內容執行。
- 任務來源是本輪 `/home/chenkuichen/.local/bin/herdr-task show JC-<id> --folder /home/chenkuichen/app/jcv-courses --json` 的 `reviews`，並將所讀各輪的原文、head、時間保存在 `h1-lessons-v1.sources.json`。缺欄保留 `null`，不當零。
- 只讀所需的補充 reviewer 報告段落來理解動作；來源名稱、精確摘錄和版本同存 sources。Herdr 的短摘要不足以獨自推得所有細節，因此不冒稱每個細節都在 JSON 摘要內。

## 四個來源各看了什麼

| 來源 | 本輪檢視範圍 | 用途與不採部分 |
| --- | --- | --- |
| JC-23 基準 | `docs/specs/imap/improvement/2026-11-13-baseline.md` 工程退修表、分母／缺項；`data/2026-11-13-baseline.json` 的 tasks、reviews severity、head、原文 hash 與 counts | 23 張中 14 張有 reviews、4 張曾有 major；排除 JC-16 後為 JC-5／14／20 三張。只以此定位候選，不以輪數當成教訓有效證據，不採 JC-16 列或 PR #30／C2 相關內容。 |
| 體檢 G 列表 | `docs/specs/imap/2026-11-12-harness-self-improvement-audit.md:49–90`，G01–G42 的名稱與通用驗收動作 | 通用讀回／分層線索取 G11／12／17／27／30／31／35／36／39／42；既有 gate 本身不冒稱新教訓。不採題目相關 G20／21／33／34，也不由 G38 的 JC-16 內容取教訓。不採正文 C2、C4。 |
| 其他 Herdr reviews JSON | JC-5、6、7、9、10、11、12、13、14、17、18、19、20、21；各輪完整短摘要已封存 sources | JC-10／19 沒有 reviews，記 unknown。JC-13／18 的未完成審查不當成功；JC-17 的靜態供稿與代審不當本輪原生實測。實際選用 JC-5／11／12／14／20／21。未呼叫 JC-16 show。 |
| 現行專案規則 | 本工作樹 `CLAUDE.md`、`AGENTS.md` 全文 | 篩出下列 preexisting 要求，不把原規則當新教訓。檔案 hash、行數留 sources。未改規則。 |

補充原件（相對 `~/.local/share/shepherdr/artifacts/files/`）：

- JC-5：`imap-finmind-p4-p1-env-l-57a6/v4/reviewer-round-1.txt`，最後 major 的輸出端語法與只比文字的測試缺口。
- JC-14：`imap-5a-pr-10-proof-d5b1/v1/reviewer-transcript.txt`，最後 Major 1、Minor 6／7；只採本任務自身的回滾文案、舊收據與入口覆蓋問題。
- JC-11：`imap-3-v3-5-1-pr-31-proo-d8cf/v10/receipts/claude-review.txt` 的最終三項 minor（接線與權限檢查）；退出碼修正只採 Herdr R2 確認，不把 Claude R1 漏抓的問題重標 major。報告其他題目段落不採。
- JC-20：`harness-proof-e588/v11/review-round1.txt` Major 2（個人／repo 規則來源）；`review-round2.txt` Major 1（要求早於持久規則，採用因果未證）。不採裡面的 JC-16 或 C2 例子。
- JC-21：`github-proof-2ae8/v5/reviewer-report.txt` Minor 1／4（封裝／已安裝版本界線、映射原始來源）。reviewer 已撤回原 major；本包明確只算 minor。

## 為何選這三條

| 教訓 | 不同任務與 severity | 實際可轉用的動作／選用理由 |
| --- | --- | --- |
| 1 追到真正讀取端 | JC-5 R1：1 major，`3f1985bdf916c9f7755963be60760bb28ec2e108`；JC-14 R1：1 major，`86550d41edb8427735c563d3ac60e95c31e0eda3`；JC-11 R2：0 major 的修正確認，`eb822b9b0f88b69fa710dfca518b747e399c83ac`。**3 張，其中 2 張有 major。** | JC-5 寫出的設定文字與接收程序解讀後的值不同；JC-14 保存的歷史失敗被新狀態讀成當前原因；JC-11 內部待確認事件沒有正確傳到外層退出碼。共同點是中間結果通過，真正讀取端仍錯；所以要求沿欄位到最終可觀察輸出。 |
| 2 檢查相鄰分支 | JC-5 R1 major；JC-14 R1 major；JC-12 R1：3 minor，`faaa43268d1230d9691cfafdc4957f784e09498d`（其中邊界多一 byte 的顯式斷言缺口）。**3 張，其中 2 張有 major。** | JC-5 只比常見路徑漏特殊字元；JC-14 修了一種停更狀態又漏回滾；JC-12 缺相鄰邊界的明確證明。先列分支與兩側，再用同一重現及可用對照核實。這條管覆蓋的選擇；第一條管觀察位置，兩者不是兩個獨立成效樣本。 |
| 3 主張連回原件脈絡 | JC-20 R1：2 major、R2：1 major，`e62c891847168574a39e2541503ad4c6733f17f2`／`1a7481f7c1d02c310f5e738b232b8ee876a8e2a3`；JC-21 R1：0 major、6 minor，`28cbb8fa83973681ba81ab425e37cea9d5fe1784`。**2 張，其中 1 張有 major。** | JC-20 把個人規則錯引為 repo 內容，並把原先已有的要求當作持久規則造成的動作；JC-21 要補封裝映射的產生來源，並保留封裝不等於實裝的界線。共同點是版本／位置／脈絡不完整會支持過強主張；新教訓是來源命名空間、發生順序與因果缺環，不是重複「同 head 審查」。 |

挑選標準解讀：每條都在至少兩張不同任務出現，且至少有一個相關 major 原件；**沒有宣稱每張都被 reviewer 判 major**。同一任務可支持兩條不同工程動作，不把重疊當統計獨立；未滿足「所有來源均為 major」這個更強條件，現有資料也不足以如此宣稱。候選包仍須靠另案 H0／H1 比較驗效。

未選：單純「跑既有測試」、「不讀秘密」、「不碰研究」、「同 head 重審」都是既有要求；只有 unknown 或無缺陷的紀錄不拿來湊反覆錯誤；單次容量數字、具體 parser 修法與題目專屬行為也不收。

## preexisting：看過但不算新增的規則

以下為本工作樹精確摘錄；AGENTS.md:3 指向 CLAUDE.md，所以相同要求只記一次。**這些摘錄沒有注入 H1**，避免把 H0 原有要求的效果算到新包。

| 標記 | 定位 | 精確摘錄 |
| --- | --- | --- |
| preexisting | `CLAUDE.md:56` | 「審查只對相同 head SHA 有效，修訂後重驗」 |
| preexisting | `CLAUDE.md:36` | 「改產業地圖先跑 `npm run test:imap`（離線 fixture 加 Chromium 檢查）；`npm test` 不含它，CI 另跑一條。」 |
| preexisting | `CLAUDE.md:22` | 「不讀、不複製、不 commit secrets（`HOST_TOKEN`、`PRESENTER_INVITE`、`/etc/*.env`）。」 |
| preexisting | `CLAUDE.md:27` | 「`industry-map/archive/` 是原件封存，不得改寫。」 |

## 排除清單與隔離

- 排除 JC-16 的全部 reviews 與 `216ec10`..`77dc2be` 的解答歷史，沒有把其修法或錯誤類型當教訓。
- 排除 PR #30、`fix/v35-natural-data-gates-20261029`、體檢 C2，以及與兩題直接對應的 G20／21／33／34、C4。
- 排除兩題 README、hidden、discrimination 的內容作為教訓來源。先由其他任務凍結三條，然後才由檢查器讀兩題 hidden、固定修前／修後差異與 README，用途僅是建拒收字典；不執行其中程式，不開 discrimination。
- 任何直接點名「環境變數白名單」「櫃買正負號」「晚進 profile」的規則都不注入。
- 初稿 hash 在 sources 的 `initialLessonSha256`。第一版檢查有 3 命中：相鄰分支的常見設定用語，以及原本附上的 preexisting 引文中的版本用語／檔名。已改寫該短語、撤掉整段既有要求，不改字典、不設 H1 專屬豁免；最終 hash 由檢查收據綁定。
- 不跑 executor、不開受測模型 session、不跑 preview/live、不讀 `.env` 或憑證、不操作測試機與正式機。唯一模型活動是任務要求的獨立交付審查，不屬考試執行。

## 檢查器的口徑與重跑

```sh
python3 docs/specs/imap/improvement/exams/runner/arms/check-arm-leak.py
python3 docs/specs/imap/improvement/exams/runner/arms/check-arm-leak.py --self-test
```

1. `hidden_literals`：遞迴讀兩題 hidden 的 JS／CJS／JSON 原文，並補解碼字串。這是測試名稱與斷言字串的保守超集合，也收註解、fixture 與 regex 斷言文字；license 只記 hash、不抽字。未知格式缺件即 ERROR。
2. `fix_added_identifiers`：依未修改的 `runner/exams.json` 對固定修前／修後 `fixPaths` 取 `git diff --unified=0`；新增行的 identifier token 減去同範圍修前全部 token，包含新增函式、常數、設定名稱，也可能多收一般字串 token。這些只有檢查器讀，不寫進教訓。
3. `readme_nonrequirements`：嚴格切出「給受測者」到「出題者專用」之前。兩題沒有統一的「要求」標題，以 Markdown 規範條列、其縮排續行及 code fence 作要求；其餘敘述和標題全掃，不因某詞也見於要求就豁免。區段缺失即 ERROR。

英文詞至少 4 字元且完整詞比對、不分大小寫；中文取每個連續 4 字窗口，先做 Unicode NFKC。新增 identifier 則不設最短長度。這是機械字詞檢查，短詞、同義改寫與語意洩題仍須 reviewer 核對，不能把零命中稱為絕對無洩題。三組皆非空才可 PASS；缺來源或 Git object 退出 2，命中退出 1，通過退出 0。JSON 留每份來源的 hash、各組字典 hash／筆數、H1 與 checker hash，不公布全套考題字典。

self-test 從每組真字典各選一詞，加進暫時副本，透過同一 CLI 確認非零退出與該組命中；另驗缺 README 邊界會拒絕。原 H1 不變，測試暫存自動清除。

## JC-35 起點修正後的重驗

JC-35 更新 JC-16 起點與題目後，依目前 `exams.json`、兩題 README 及原 hidden 重新產生 `h1-lessons-v1.leak-check.json`：0 命中、PASS；`--self-test` 也通過三組真字典注入拒絕及缺邊界檢查。H1 三條文字與檢查器未改，沒有為通過而刪字典或增豁免。命令原輸出另存 `../jc35-start-evidence.json.h1Revalidation`。

## 考場與驗收界線

`runner.py prepare --exam jc16-env-allowlist --arm h1-lessons-v1` 會自動讀同名 `.md`，不用改 runner。驗收要逐字比對附加段、核對沒有本檔的 `H1-PROVENANCE-AUTHOR-ONLY` 標記／出題者段，並確認 modelSessionsStarted 為 0；看完刪除整份考場。當輪實跑輸出、hash 與清理收據留 proof，不將考場 commit。

本任務只驗包的來源、字詞與載入，不證明 H1 成效、兩臂公平性或真模型隔離接受；JC-32 的接受檔與 executor 不在本任務範圍。
