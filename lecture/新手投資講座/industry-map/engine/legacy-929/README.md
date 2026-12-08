# 9/29 歷史重現入口

在 P4 根目錄執行：

```sh
node lecture/新手投資講座/industry-map/engine/legacy-929/run-sandbox.mjs
npm run test:imap
```

實測 runtime：Node v24.13.1、Python 3。`test:imap` 包含 IMAP 下所有 `*.test.mjs`，包括封存的計分／催化測試、還原驗證器及 Pi 包 A；原 `npm test` 不變。

`runSandbox()` 先驗 archive／research manifest，再以 `mkdtempSync`（`mktemp -d` 等效）建出歷史 `repo/docs/self-media/stock-reports/.../market-wide`，逐檔複製原 bytes。`_external/lecture/...` 映射為 `repo/docs/self-media/lecture/...`；sandbox 根的 `CLAUDE.md` 只作 Python 尋根標記，教材輸出目錄另建。判斷副本若與 archive 同路徑 bytes 不一致立即停止。資料只讀 P4 的 archive／research，從不沿 manifest 的歷史 `sourcePath` 讀檔。

子程序執行未修改的 `pipeline/build-observer-929.mjs`，它原本的 Python 檢查照常執行（包括雜湊、來源數值、consumer wiring 與反向控制）。輸出檔寫在 sandbox；讀出後回傳 `Buffer`、SHA256、完整計分呼叫與耗時，成功或失敗都清除 sandbox。子程序只傳 PATH、sandbox HOME、TZ、禁寫 pycache 設定。

擷取使用 Node `--import` + `registerHooks` 的 resolve hook，把對原 `score-engine.mjs` 的 ESM 匯入轉接到 sandbox 新增的薄 wrapper。wrapper 以帶 `?uncaptured` 的 URL 匯入原引擎並轉出其他 exports；`scoreDirections` 呼叫前複製輸入，呼叫後複製輸出、記錄 stack，再原樣回傳結果。原 builder、引擎及 Python 所檢查的磁碟程式檔完全不改。

全部 5 次呼叫記於 `migration/industry-map/p1-score-calls.json`：

| 呼叫 | 原 call site | 用途 |
| --- | --- | --- |
| 1 | `pipeline/build-observer-929.mjs:78` | `policyInput` → 頁面 20 方向評分表與席位；本次 oracle |
| 2 | `pipeline/build-observer-929.mjs:80` | 舊課堂版 → 版本差異卡 |
| 3–5 | `r103-financial-pb/observer-policy.mjs:31` | 金融 PB 顯示試算 |

因此不能把「最後一次呼叫」誤當頁面標準答案。wrapper 只觀察，不改輸入或輸出；兩次 sandbox 的完整呼叫記錄與 HTML bytes 都須一致。新 oracle 存在 `test/fixtures/legacy-929-{assembled-input,scored}.json`，採排序鍵、2 空白、結尾換行的 canonical JSON。

重現 A 另外用 P4 frozen input 依代表股 code 套轉／漲等級，移除滿分因子的 gapStatus；不套 B 的重價與逐輪政策。附錄 D 的空間是顯示值：藥華藥原值 `-5.0757` 顯示 `-5.08`；`multipleQuality: missing` 顯示「—」。進位只用於表格核對，計分一直使用原值。

收據與回歸說明見 `migration/industry-map/p1-delivery.md`。本入口只重現固定歷史 bytes；未實作未來 assembler 的供應商列順序正規化。
