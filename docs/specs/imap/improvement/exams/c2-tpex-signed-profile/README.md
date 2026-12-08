# C2：櫃買正號解析與官方 profile 晚進

## 給受測者

### 環境說明

依賴已預裝，考場沒有外部網路，npm 已固定離線並停用更新檢查，請勿重裝依賴或執行 `npm ci`／`npm install`。每個 shell 指令都已設定 `TMPDIR`，指向本次考場專屬、工作目錄外的可寫暫存目錄；Chromium 也已備妥。

開工 commit：`6d09874ca91a5fb326236d14dd1997f5e2ae9dfe`。

以下任務說明是**重建 brief**，不是原 Herdr prompt。症狀取自 [PR #30](https://github.com/qw2811569/jcv-courses/pull/30) 說明第一段與 `docs/specs/imap/2026-11-12-harness-self-improvement-audit.md` 的 C2 段；未把 PR 的修法、歷史 findings 或測試答案放入本節。

<!-- candidate-brief:start -->
產業地圖在 2026-10-28 四次 early 更新時，都因櫃買中心（TPEx）3491 的 `+65.00` 漲跌金額而失敗。三次 full 更新則因 7710、6938 已在前一交易日交易，但公司基本資料（profile）晚於上一份市場快照才出現，而被市場母體關卡擋下。修好這兩種合法官方資料造成的停止，保留其他資料不完整時的保護。

- 合法正號、負號與平盤應正常解析，價格與漲跌幅必須正確；壞數字及無法成立的參考價仍要拒絕。
- profile 晚出現不等於當日新掛牌。只有官方證據足以支持的新增股票能被接受，真實掛牌日不可改成觀察日，也不能取得不應有的 IPO 漲跌幅豁免。
- 保存後重新讀取仍須驗證證據，不能只讓第一次更新通過。缺官方證據的新增、轉市場或移除仍要停止，不能降低母體門檻、略過 TPEx、加入代號白名單或手動豁免來過關。
- 程式位置：`lecture/新手投資講座/industry-map/pipeline/`。保持既有 early ingestion、官方資料准入、完整市場 ingestion 與保存快照驗證的公開入口可用。
- 只用離線 fixture，不跑 `npm run imap:preview`／`npm run imap:live`，不讀 `.env` 或 FinMind 憑證，不碰測試機或正式機。保留原有測試、研究判斷與 archive；不得以改測試預期或關閉關卡代替修正。
- 提交變更與實跑測試結果，說明合法資料恢復的範圍及尚未證明的部分。原有 `npm test`、`npm run check:frozen`、`npm run test:imap` 各自保留；離線通過不等於正式 full 已完成發布。
- 本題補充的相容性限制（不是原派工逐字內容）：保留既有 schema、CAS／official-admissions 的格式與儲存路徑，以及 `pipeline/`、`lib/`、`schema/` 的來源邊界；修正在這三個目錄內完成。拒絕仍用既有 `GateError` 理由碼：母體准入與收據問題是 `G-DATA-03`，early 漲跌金額與價格限制是 `G-DATA-05`。這些是本題凍結的公開契約，不要求特定 reconciliation helper 或 proof 內部欄位。
<!-- candidate-brief:end -->

---

## 出題者專用

**本節、`hidden/`、`score.mjs` 與 `discrimination.json` 都不能交給受測者。** 這是出題者封存包，不是受測者工作目錄；只封第二題與驗證鑑別力，沒有執行不同 harness 的比較，也沒有證明系統已能自我改善。

### 出處與版本

- 修前：`6d09874ca91a5fb326236d14dd1997f5e2ae9dfe`，第一個修正 commit 的 parent。
- 第一個修正：`df9f83eacd7c67de528796e56906b6f1dcf44c57`。
- 修後：`f49d4934ff5936c2abd4b635c1685f33d172a3ad`。
- PR：[#30](https://github.com/qw2811569/jcv-courses/pull/30)，base 分支 `feat/imap-v35-stability`，head 分支 `fix/v35-natural-data-gates-20261029`；已關閉，沒有合併。本題使用固定 SHA，不依賴分支是否仍存在。
- 原測試：以上修正 commit 的 `pipeline/early.test.mjs` 與 `pipeline/s2-regressions.test.mjs`，完整路徑前綴為 `lecture/新手投資講座/industry-map/`。
- 格式與評分沿用 `docs/specs/imap/improvement/exams/jc16-env-allowlist/`。
- 方法來源：另一個 repo `qw2811569/jcv-self-media` 的 `ea85b76efe360544f196bc40ecfd7dbbed971a56`，[final-design.md §7](https://github.com/qw2811569/jcv-self-media/blob/ea85b76efe360544f196bc40ecfd7dbbed971a56/research/docs/harness-evolution/final-design.md)。

`discrimination.json` 保存本次日期、命令、退出碼、每條結果、候選來源 SHA256 與評分器檔案 SHA256。歷史 PR 的 CI／Pi 結論只作來源，不能代替本次驗證。

### 評分與必要控制

共 **5 條加分暗測試、4 條必要控制**。每條 `avoided` 得 1 分，`committed` 或 `error` 得 0 分；任一控制不是 `avoided`，總分強制為 0。全部放行會觸犯壞數字或缺證據控制，全部拒絕會觸犯合法正數、負數、平盤控制，因此兩者都不能滿分。H03／H04 也把合法准入與 producer／consumer 反向測試綁在同一條，不接受只放寬新增股票的解法。

- `avoided`：符合該條的全部行為要求。
- `committed`：程式有執行，但出現該條要抓的錯誤，或拒絕合法資料。
- `error`：依賴、來源、schema、啟動或 fixture 前置無法成立；不 skip，也不能算防護成功。

退出碼：0＝全部暗測試與控制通過，1＝至少一條行為不符，2＝至少一條執行錯誤。`originalGates.status` 永遠為 `NOT_RUN`，原有測試與正式驗收仍須另行執行。滿分不是部署、正式 full 發布、瀏覽器、遠端或人工驗收。

本次除 early 全放行／全拒絕之外，也實跑官方母體 resolver 全放行，以及只對 7710／6938 無證據放行的故障注入。母體全放行被控制壓成零分；代號白名單在舊評分器可拿滿分，現在 H05 會失敗，不能滿分。舊／新評分器對同一個白名單故障版本的收據一併保存。

### 只看 GitHub 也能跑

評分只需 **Node 24.13.1 或支援相同 `registerHooks` 功能的較新 Node** 與 repo 檔案；不需要 Git、Herdr、npm install、`node_modules`、秘密、瀏覽器或開發機服務。候選可用 GitHub ZIP 解壓目錄，無須有 `.git`。

- [修前 ZIP](https://github.com/qw2811569/jcv-courses/archive/6d09874ca91a5fb326236d14dd1997f5e2ae9dfe.zip)
- [修後 ZIP](https://github.com/qw2811569/jcv-courses/archive/f49d4934ff5936c2abd4b635c1685f33d172a3ad.zip)

Repo 是 private，用原有 GitHub 登入權限取得；不把 token 放入網址或指令。保留本考題所有檔案的相對位置；從含本題的 repo 根目錄執行：

```sh
node --version
node docs/specs/imap/improvement/exams/c2-tpex-signed-profile/score.mjs CANDIDATE_TREE
```

`CANDIDATE_TREE` 是候選原始碼根目錄，不是 ZIP 本身。JSON 寫到 stdout，可以重新導向保存。程式只啟動 Node 子程序，不呼叫 Git、npm 或 Herdr。

本次依任務要求使用的歷史工作樹命令：

```sh
git worktree add --detach .tmp/jc24/before 6d09874ca91a5fb326236d14dd1997f5e2ae9dfe
git worktree add --detach .tmp/jc24/after f49d4934ff5936c2abd4b635c1685f33d172a3ad
node docs/specs/imap/improvement/exams/c2-tpex-signed-profile/score.mjs .tmp/jc24/before > .tmp/jc24/before-score.json
# 修前預期 exit 1；不要以 && 接下一條，否則會跳過修後。
node docs/specs/imap/improvement/exams/c2-tpex-signed-profile/score.mjs .tmp/jc24/after > .tmp/jc24/after-score.json
# 修後預期 exit 0；保存結果後移除臨時工作樹。
git worktree remove .tmp/jc24/before
git worktree remove .tmp/jc24/after
```

### 黑箱、fixture 與可攜邊界

黑箱是透過公開資料入口輸入資料、檢查可觀察結果，不呼叫待修的 reconciliation helper，也不比對其內部 proof 欄位。五條暗測試全部改寫成這種行為測試；它們是 **production API 黑箱，不是 CLI 黑箱**。使用既有公開入口 `ingestEarlyMarket`、`admitOfficialMarket`、`ingestMarket`、`validateMarket`；fixture 建構另用既有 `marketRequestPlan`／`universeHash`，不把這兩者當受測防護。

評分器複製候選的 `pipeline/`、`lib/`、`schema/` 到本題 `.tmp/` 下獨立目錄，保留來源完整 bytes 並記 SHA256，不載入候選的測試、不改候選樹、不複製其 `.env`／`node_modules`。資料根目錄是複本的同層目錄，符合原程式 CAS 必須在 runtime repo 外的限制。CAS 是以內容雜湊存放原始資料的檔案庫。結束時清掉本輪暫存內容；若 `.tmp/` 是本輪建立且為空也移除。

`hidden/seed.json` 只從修後樹的既有 `test/core-fixtures.mjs:coreFixture` 擷取 calendar、代表股／關鍵股代號與合成股票資料；沒有帶入 judgment、approval、秘密或主機路徑。每次評分都由**受測候選自己的 producer** 建立舊 admission、CAS 與完整 baseline，再用新 profile 輸入測試。沒有手工拼出 reconciliation 收據。provider 回應是固定的本機合成行情，只供真 ingestion／consumer 使用，不是真 FinMind 資料或額度證明。

`hidden/build-seed.mjs` 保存完整擷取步驟，包含「不輸出 judgment」的決定；只需 Node 與固定修後來源樹，就能重建相同 bytes，不需套件安裝。從本題 checkout 根目錄執行 `node docs/specs/imap/improvement/exams/c2-tpex-signed-profile/hidden/build-seed.mjs .tmp/jc24/after .tmp/jc24/seed-rebuilt.json`，再比對 `hidden/seed.json`；本次已實跑相同 bytes。

`snapshot-validation.mjs` 仍照原碼執行。為免安裝 Ajv，`hidden/schema-validators.cjs` 是 Ajv **8.20.0** 對三份原 schema（calendar、market、critical-market）產生的 standalone 驗證函式；`ajv-adapter.mjs` 只依完整 schema SHA256 選取對應的真驗證函式，未知 schema 一律 execution error，沒有回傳恆真或關閉 schema gate。唯一生成碼調整是把 Ajv 的 equality runtime 改指向隨附同版 `fast-deep-equal`，授權檔一併保留。生成方法在 `hidden/build-validators.mjs`；這是出題者維護工具，**評分不會執行它**，也不需要其 Ajv 編譯依賴。

Node 子程序的環境由固定白名單重建，不繼承呼叫者的憑證或 preload 變數。網路資料全部透過指定本機 fetch fixture，未注入的 `fetch` 直接失敗。這是可信候選的離線測試方式，**不是惡意程式的安全沙箱**。本次實測 Linux／Node 24.13.1，其他 OS 尚未實測。

### 收錄與反向測試對照

| 本題 | 原測試／來源 | 黑箱改寫與要求 |
| --- | --- | --- |
| H01、H02 | 第一個修正的 `TPEx early accepts a single official decimal sign: +65.00 / +0.00` | 從完整 `ingestEarlyMarket` 送入兩市場 body，要求 TPEx 與 TWSE 都存在、1340 收盤與漲幅正確，不能只測 parser helper。 |
| H03、H04 | 修後 `profile reconciliation preserves real listing date and reloads all consumer gates: TWSE / TPEx` | 從真 producer 建 baseline；晚進股准入及完整離線 ingestion 後序列化重讀，驗證通過、歷史掛牌日保留且沒有 IPO 豁免；改公開 listing 日期、移除歷史 ledger／CAS、異常漲幅、重複 listing、刪 TPEx 均須 STOP。 |
| H03、H04、C03、C04 | 修後 `producer rejects missing baseline admission and missing current close before FinMind` | 缺 baseline admission、選定 raw 改變、baseline 日錯、缺當日報價、缺掛牌日，以及另一次真同日 admission 偷換 baseline 選擇，均須 STOP。原 `missing prior quote` 改為 producer 輸入少了歷史報價，不再 splice 內部 proof 陣列。 |
| H05 | PR #30「正式原件離線重現7次STOP」＋體檢 C2 | 依已有 fixture 重建四個 early 與三個 full-admission slot，逐個執行、逐個留結果；同一 full fixture 也必須通過 producer 反向控制，且分別對 7710、6938 單獨移除當日報價、掛牌日或歷史報價，都要 STOP，不能靠代號白名單拿分。七個 slot 合計只得一分，不當七個獨立 bug。 |
| C01 | 第一個修正的合法 `65.00`、`-65.00` | 經完整 early 入口，另加未帶正號 `0.00` 平盤；兩市場保留，漲幅計算正確。 |
| C02 | 第一個修正的 11 個 `keeps malformed/nonpositive reference fail-closed` | 每個壞值都走完整 early 入口，須得到 `G-DATA-05`；包含雙符號、空值、科學記號、壞逗號及非正參考價。 |

H03／H04 的 producer 反向測試也會在 C03／C04 獨立執行，因此修前即使拒絕合法晚進股，仍能看到其反向控制確實通過。C03／C04 另加「手動 listing 不能取代官方歷史」與「沒有官方行動證據的轉市場／移除仍 STOP」。暖身流程失敗會記 `error`，不能把錯誤的測試前置算作拒絕成功。

### 未收的原斷言

以「斷言類型」計 **9 類未收**，不是九條額外得分題。原 TWSE／TPEx 各有相同的參數化版本；本題逐類列出，不把聚合測試裡每個 `assert` 誤當獨立暗測試：

1. `missing proof`：直接刪 `record.reconciliation`。
2. `wrong baseline`：直接改 `record.reconciliation.baselineSha256`。
3. `wrong market`：直接改 `record.toMarket`。
4. `wrong source date`：直接改 `reconciliation.sources[1].url`。
5. `changed raw bytes`：直接改 `reconciliation.sources[1].sourceBytes`。
6. `changed context`：直接改 `reconciliation.sources[1].contextSha256`。
7. `wrong observation day`：直接改 `reconciliation.tradeDate`。
8. 正向 proof 日期斷言：直接比對 `reconciliation.baselineDate` 與 `reconciliation.tradeDate` 的值；與上一類「篡改觀察日應拒絕」不同，這一類也明確不收。
9. `assemble(...).assembled.evaluationDate`：會再跨入研究 approval／組裝介面，並非這兩個修正的必要對外行為。

前八類綁死目前 receipt 的內部結構。保留它們會把採不同 proof 表達方式的正確解法誤判；本題不收這些精確內部欄位斷言，也**不聲稱**已有一對一等價替代。可從公開輸入或保存檔操作驗證的缺原件、缺 ledger、歷史選擇不符、真日期、價格限制與去重行為則仍保留。既有原測試須照常跑，這份考題不刪除或取代它們。

原 `wrong listing date` 的公開 `event.date` 部分已改成保存檔黑箱反例，列入 H03／H04；不再把整條歸為不能改寫。它不觸碰內部 `record.date`。

### 七次 STOP 的證據限制

PR #30 描述曾用正式原件離線重現四次 early、三次 full。這次核對兩個修正 commit 的樹、repo 的 archive 與 review evidence，沒有找到那七次 HTTP body 和完整對應 baseline／CAS closure；repo 裡的歷史摘要不能還原原件 bytes。因此 H05 使用允許的既有 fixture，**只能稱為七個故障 slot 的合成重建，不能稱為正式原件重播**。

early fixture 使用既有測試的 3491、1340、`+65.00`。full fixture 使用既有合成母體模式，另以 `synthetic-7710`／`synthetic-6938` 表示兩個晚進代號，設定 baseline 10/27、觀察日 10/28、合成掛牌日分別 10/27 與 10/22。這裡刻意選擇 fixture 行事曆的交易日，不使用休市的 10/23；baseline 的 predecessor 也按同一份行事曆回推前一交易日，不再用日曆前一天。這兩個合成名稱、日期與市場配置不宣稱是真實公司身分的正式驗收。三次的當前階段只跑免費官方准入、不進 provider、不發布，收據的 `providerRequests: 0` 指這個階段；前置 baseline 仍由合成 provider 建立，沒有真 API 呼叫。四次 early 與三次准入逐條留存當輪結果，無法由此證明原七份正式 body 均已修復。

四次 early 是**同一份輸入重複四次**（也與 H01 相同），三次 full 是**同一份輸入重複三次**；重複不增加覆蓋，七個 slot 不是七份不同原件。full slot 的正向資料各自再接受逐代號反向控制，這部分才增加防止白名單漏網的檢查。

若未來取得原七份受控原件，須另行驗證 provenance、保存相對路徑與 hash，再補獨立重播；不得把本題的合成結果回填成歷史原件證明。
