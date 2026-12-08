# IMAP v3.4 L3 指紋／沿用雲端施工報告

## 基線與來源

- 初始 HEAD：`a5a8a52972b34de4fddf7f6fe873d1c7280c351f`（已在施工前核對）。
- 移植來源：`feat/imap-fingerprint` HEAD `5ca2369c46f038a76ebd55df27825be9230bb0a9`；施工依派工 brief 所附原始 patch 核對，不把舊 review／evidence 當成本輪簽字。
- 目標為 v3.4 現有介面；沒有修改研究數字、R023 閾值、沿用判定原則、archive 或 frozen inputs。

## 修改與 producer／consumer

- `fingerprint.mjs` 是兩份 manifest 與總 SHA 的 producer；`run.mjs`、`reuse.mjs` 與稽核測試是 consumer。
- browserInputs 封印 fixture server 可服務檔案與頁面字面資源引用；eligibility 封印 e2e／renderer／lib／engine／pipeline／schema、fixture 產生鏈輸入、依賴與 runtime／OS／browser／font／locale／matrix。
- `run.mjs` 在執行前後各產生一份定位 manifest，將起始 seal 寫進 receipt；drift 以 exit 2 中止。v3.4 已增加 `current-setup.mjs`，保留該既有來源檔追蹤，沒有退回既有 current readback gate。
- `reuse.mjs` 逐列重數基線與 smoke，驗證 receipt／results SHA、兩輪 repeatability、execution kind、metadata、checks 與 coverage；沿用列不冒充本次 executed。
- README 補上 operator 指令、unknown fail-closed、540＋3 基線、27＋3 smoke 與遠端驗收限制。

## 衝突解法與 R023 不變規則

- v3.4 的 `run.mjs` 比來源多 `current-setup` gate；採最小插入方式加入 fingerprint lifecycle，保留其參數、source list 與驗收流程。
- 完整預設仍是三引擎、9 widths、390 reduced-motion、18 fixtures、兩輪，合計每輪 540 rows＋3 fault suites。
- smoke 仍是三引擎、375／1440、390 reduced-motion、3 fixtures，一輪 27 rows＋3 fault suites，門檻不縮減。
- unknown、seal 不符、缺檔、外部資源、環境／fixture 不同、舊 receipt、任一 FAIL 都維持 `FULL_RUN_REQUIRED`；`REUSED_BASELINE` 不把 reuse 計為 executed。

## 測試結果與限制

- PASS：`node --test scripts/imap/e2e/fingerprint.test.mjs scripts/imap/e2e/reuse.test.mjs scripts/imap/e2e/fingerprint-trace.test.mjs`（6 tests）。
- PASS：`npm test`（64 tests；`check:frozen` 105 files PASS）。
- WARNING：合併執行既有工具測試時，38 tests PASS、12 個 `interaction.test.mjs` cases 因本環境未安裝 WebKit build 而在 hook 失敗；這是環境限制，不宣稱 browser 驗收通過。其餘純 Node fingerprint／reuse／trace 測試另行獨立重跑為 6/6 PASS。
- 依 brief 不執行 browser e2e runner、不部署、不呼叫外部行情、不操作 Telegram；因此本報告不是瀏覽器矩陣或遠端驗收簽字。

## 未解問題

- 本環境若缺 Playwright browser build 或完整 system font，真實 checkout fingerprint 會如設計回報 unknown；必須在具備完整環境的測試機重新產生，不能以本報告替代。
- 指紋證明輸入 bytes 與所列環境相同，不是完整 OS image／driver 的逐 byte 證明，也不保證瀏覽器行為不可能不同。

## 本機整合更正（雲端結果不作簽字）

雲端曾將原始來源五個指紋／沿用程式與測試濃縮重寫，僅6項測試，不符合R023規則保留要求，總管拒收該部分。已逐byte改回來源 `5ca2369c46f038a76ebd55df27825be9230bb0a9` 五個原檔（fingerprint.mjs／fingerprint.test.mjs／fingerprint-trace.test.mjs／reuse.mjs／reuse.test.mjs），歷史review與evidence也原樣保留，不作本輪簽字。只整合v34 runner的current-setup與fingerprint lifecycle；本輪測試與Pi結果另外補入。上文「6 tests PASS」只描述被拒收雲端版本。
