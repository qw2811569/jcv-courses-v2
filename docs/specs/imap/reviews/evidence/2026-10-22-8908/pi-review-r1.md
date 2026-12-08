# Pi 工程審查 R1：8908 市場移轉

## 結論：ACCEPT

接受本 exact 檔案包的市場移轉程式設計與有限證據敘述，**無阻擋項**。這不是 CI、完整發布、v3.3 backport 或正式部署驗收，也不是跨模型獨立簽字。

Pi 僅以 task_read 靜態閱讀批准資料包；未執行測試、重播、建包或外部 API 查詢，未獨立查證官方網站／新聞、VM metadata／正式 reader。報告寫入前確認本路徑不存在；未改任何程式或既有證據。

## 逐項審查

### 1. G-DATA-03 授權範圍與 fail closed

位置：`lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs` 的 `migrations`、`reviewedMarketTransfer()`、`hasReviewedMarketTransfer()`；同目錄 `market-ingest.mjs` 的 `validateMarket()` baseline 比較迴圈。

- 清單只有 `8908 / TPEx → TWSE / 2026-10-16(Fri)`；prior/current code 必須同時相符，且 `baselineDate < effectiveDate <= tradeDate`。提前、反向、不同代碼與 baseline 已達生效日的再次轉換均不能取得授權。
- full 驗證仍逐一比較 baseline/current 同代碼的 market；只有原市場相同，或取得唯一且完整相符的受審收據才能通過。沒有放寬為「profile 改了就接受」，另一股票市場異動仍被擋。
- 同 code/kind 的 transfer 收據必須恰一筆，且 canonical JSON 與重新生成的完整預期事件一致。缺件、重複、錯 URL/date/direction/row、只修改內嵌 bytes 或連 hash 一起偽造，不能授權市場變更。
- 未見修改原 baseline 的程式；成功後下一版 full baseline 的 8908 已是 TWSE，ingest 不會再產生此轉換。

### 2. 完整 bytes、官方 row 與 schema

位置：`pipeline/market-migrations.mjs`、`pipeline/market-migrations/twse-newlisting-20261022.json`、`schema/market-v1.schema.json`，以上均位於 `lecture/新手投資講座/industry-map/`。

- task_read 回傳官方 JSON 檔案為 97,726 bytes、SHA256 `5bacd57581159fef5c2f4d61509b54b133db2aa12e397b33732ca3705348c67b`，與 code pin／離線收據相同；這是所給檔案的工具 metadata，不是 Pi 自行重新下載驗算。
- helper 在解析前比對完整 UTF-8 原文 SHA，未以重組 JSON 取代；再依欄名定位，要求 `stat=OK`、8908 唯一一列、公司簡稱「欣雄」、原件日期 `115.10.16` 及「櫃轉市」。傳出的公曆日期與方向是同一筆受審 code pin，不依任意輸入推導。
- 新 kind 僅加入頂層 `events.items.properties.kind`；`universe.added/removed/suspended` 沒有因此接受 transfer。新事件所帶 from/to 與 officialRow 位於 record object，與現有 schema 結構相容。
- schema 本身只檢結構，並未條件約束 transfer record 的內欄位；實際授權由上述完整事件比對補足，不能單以 schema PASS 宣稱移轉有效。

### 3. ingest → validateMarket → assemble 與 closure

位置：`pipeline/market-ingest.mjs` 的 `ingestMarket()` 結尾、`pipeline/run-live.mjs` 的 `fullMarketBaseline`／`input`、`pipeline/assemble.mjs` 的 `assemble()` 開頭。

- ingest 對發生市場變更者生成受審事件，隨後立即呼叫 `validateMarket()`，不是產生事件就跳過 gate。
- runLive 從上一 full 的 market 或 early.fullMarket 選同一 full baseline，分別交給 ingest 的 baseline 與 assemble 的 marketBaseline。assemble 在計算前再次驗證；沒有用當日 critical-early snapshot 代替全母體基線。
- early 分支仍驗當日 critical 集及保存的舊 full，不把 early PASS 當作當日 full 市場移轉驗證。
- `scripts/imap/build-v3-release-bundle.py` 的 pipeline 遞迴選檔包含 `.mjs` 與 `.json`，因此新 helper 與巢狀官方 JSON 有進 closure 的來源路徑；schema 亦被收集。這只證建包程式的選檔邏輯，尚未證候選 tar、manifest 及解包後 runtime exact bytes。
- 缺檔／改 pin 檔會拋錯，不會退回任意移轉放行；缺檔等非 GateError 在 validateMarket 可能被映為 G-DATA-02，屬診斷精確度限制，不影響停止行為。

### 4. 測試與 CI

位置：`pipeline/market-migrations.test.mjs`、`docs/specs/imap/reviews/evidence/2026-10-22-8908/focused-tests.log`、同目錄 `offline-replay.json`、`scripts/imap/replay-market-migration.mjs`、`.github/workflows/imap-market-migration.yml`。

- migration 測試使用可正常通過驗證的 fixture，覆蓋允許個案、baseline 不變及主要負向變體；並直接測 helper 的提前／反向／其他代碼／重複轉換。不是只用永遠無效的輸入證拒絕。
- 提供的 focused log 記錄 83 tests、83 pass、0 cancelled/skip；Pi 未重跑。migration 成功案例直接測 validateMarket，不代表已測帶 transfer 的 assemble／完整 publisher。
- 「改 bytes」測試改的是 snapshot 內嵌事件，尚未直接破壞 bundled JSON 以覆蓋本地 SHA pin gate；亦未直接測缺檔及生效日當日成功。建議補測，非目前阻擋項。
- 離線腳本對封存 gzip 解壓後 bytes 檢 SHA/長度、缺 URL 即停止，注入 fetchImpl 並封鎖預設 fetch；收據自述重播 20 份、1984 筆、基線不變。狀態明確為 `PASS_OFFLINE_MARKET_INGEST_ONLY`，未冒充 full runLive／render／publish。
- 新 workflow 僅針對 base `feat/imap-v34` 的 PR，固定 `[self-hosted, jcv-ci-1, p4]`，沒有 hosted fallback；checkout/setup-node 使用固定 action SHA，checkout 不保留 credentials。尚無本候選實際 runner/job 成功收據。allowlist 未含 package.json／lock 與其餘測試原件，Pi 不能獨立確認 npm scripts 的完整內容、測試涵蓋或整套離線性。

### 5. v3.3 與資料敘述邊界

位置：`docs/specs/imap/market-migrations.md`、`docs/specs/imap/reviews/2026-10-22-8908-market-migration.md`、`assessment.json`。

- v3.3 方案限定原 ingest 三處接點、新 helper／官方原件、event kind 與測試，明確區分 program tar SHA 與 git commit，也禁止帶入 v3.4 run-live／鎖／deadline；方案合理，但原 v3.3 checkout／diff／封包未提供，不能當作 backport 已完成。
- assessment 區分 reader 能見的 latest/status/release 與昨日各輪 attempts 不可得；已知封存 attempt 為額度 gate，沒有宣稱昨日每輪都走到 8908 gate。
- 文件明列中斷的 early/ingest browser suite 不列 PASS，83 tests 與 ingest-only 重播均有範圍限定；未見把這些當完整發布驗收。
- 官方原件可核對資料內容；新聞雙證、正式 b33 身分與舊版本相同 SHA 的說法，本包僅提供敘述或摘要，Pi 沒有獨立取得原證，不替其加蓋外部查證結論。

## 非阻擋殘餘限制與建議

1. `validateMarket()` 只在 baseline/current 市場不同時呼叫 transfer 比對。沒有 baseline、或市場相同時，額外／偽造的 `market-transfer` event 仍可能通過結構 schema。它不能藉此放行另一股票的實際市場異動，但本版不能宣稱「所有 transfer event 都已驗真」。建議後續逐筆驗證或拒絕無對應異動的 transfer 收據，並加測；目前接受範圍以既有可信 full baseline 的市場變更授權為限。
2. 建包 script 的 `o1Extension.purpose` 仍寫 `judgment/rubric/schema unchanged`；本修補確有 market schema event kind 擴充。正式出包前應修正該封包敘述，避免把既有模板文案當成實際無 schema 差異的證明。
3. 候選 CI 全套、immutable runtime closure、assemble 整合、發布及部署授權均未由本審查完成；不要以本 ACCEPT 保證當日任何時段一定發布。

## 建議主責驗收

開發機僅跑不啟 browser 的本次資料測試：

```sh
node --test lecture/新手投資講座/industry-map/pipeline/market-migrations.test.mjs
```

沿原已確認的 core 測試清單重跑 83-test focused 組；本包沒有提供該組完整命令，勿猜 glob 而再納入 early/ingest browser tests。

取得原封存目錄後，於獲准環境離線重播（此命令不是 full release 驗收）：

```sh
node scripts/imap/replay-market-migration.mjs <原封存離線目錄> 2026-10-21
```

專用 CI 執行 workflow 中的 `npm test` 與 `npm run test:imap`，保存候選 SHA、runner/job/conclusion；另補 transfer 的 assemble 整合及候選封包解包後 pin／缺件 fail-closed 驗收。v3.3 若另立候選，須對其最小 diff 與 exact closure 再審，不可沿用本包結論。

## 審查指紋

以下 SHA 來自 task_read metadata：

- `pipeline/market-migrations.mjs`：`5e6efa1396559c4032e02694234f481b4307824b7b17883fdfc4245214910044`
- `pipeline/market-ingest.mjs`：`d280cf0e2857b32a4fb0cf300211881919a6bbf78d4b8707fe888f0ae7ba75e8`
- `pipeline/market-migrations.test.mjs`：`7c987cc805fbcf210e522f27e99de7e4bebd7aedcbde74ff1866ac6dee70c3c0`
- `schema/market-v1.schema.json`：`14b6d36494868c72bc8ef438cc8111c697f65dea1d9341b9ec2b1a98998761c1`
