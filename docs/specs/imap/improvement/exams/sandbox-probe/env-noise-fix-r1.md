> R1 舊收據，審查有 1 major，已由 R2 修訂取代；以下保留當時原文，不能當成現行結論。原提交為 66875c1699d46ec7d59826cc729af7917f8efe33。

執行器層自測目前剩 2 條失敗（本輪修前 21），受測者工具層未取得 IMAP 計數（歷史修前 458）；兩層指紋三檔都為 0 失敗，新接受檔已建立。

本人不用動手；本票依殘留失敗與兩層差異條款交付收據，沒有把考場宣稱為全綠，也沒有超過一次工具自測 session。

# 考場環境修正收據

## 結果與邊界

| 層級／版本 | IMAP 通過／總數 | 失敗 | 指紋三檔 |
| --- | ---: | ---: | --- |
| 執行器，原設定，本輪重現 | 989/1010 | 21 | 本輪未加跑修前專項 |
| 執行器，jc16 白卷，新設定 | 1008/1010 | 2 | 122/122，失敗 0 |
| 受測者工具，jc16 起點，新設定 | 未取得計數 | unknown | 122/122，失敗 0 |
| 執行器，jc16 固定修法 | 1008/1010 | 2 | 165/165，失敗 0 |
| 執行器，C2 固定修法 | 1002/1004 | 2 | 不在該題指定自測內 |

修前工具層 458 失敗來自 [JC-37 診斷](../../2026-11-14-match1-diagnosis.md) 與既有軌跡，這張沒有重開模型重做修前比賽。本輪原生工具方式另重現缺 `/tmp` 的 `ENOENT`，並以原設定及原 runner 包裝重現 989 通過／21 失敗；完整輸出保存於 proof。這次沒有改產品、原測試、評分器、暗測試或臂。

白卷仍 **0/14**，固定歷史修法分別 **14/14、5/5**，必要控制全過。`env-noise-regressions.json` 保存每條暗測試與控制的 id/status、退出碼和 summary，三份都與 `discrimination.json` 逐項相同。自測失敗仍為 `allSelfTestsPassed: false`，沒有改成綠燈。

## 兩條殘留失敗

兩條都在原 `lecture/新手投資講座/industry-map/pipeline/v2-release.test.mjs`：

- line 15：`real staged v2 assets are manifested, scanned, copied, immutable and reject tampering`，直接 `mkdtemp('/tmp/imap-v2-release-')`，回 `ENOENT`。
- line 28：`synthetic previous-session early v2 uses prior-date heat, KPI and a working lazy stock query`，直接 `mkdtemp('/tmp/imap-v2-prior-')`，回 `ENOENT`。

這些絕對路徑沒有讀 `TMPDIR`，所以使用每份 run 的私有暫存目錄不會改寫它們。三份新設定校準都只有這兩條失敗。原設定有 runner 專用的 `mkdir -p /tmp`，兩條原本會走到缺瀏覽器才失敗；新設定移除分流包裝後，這兩條提早在固定 `/tmp` 路徑失敗。依本票明許的殘留失敗條款保留並逐條說明，沒有改原測試或放寬測試預期。

另外測過直接在 profile 放行 `/tmp`：本票自己建立的主機 `/tmp` 假檔可被 open，讀取 bytes 為 0。這個候選立即拒絕、未交給模型，設定與 home 已刪除，沒有採用；不能拿它冒充每份 run 專屬的 tmp。

## 工具層差異

只開一個新的 `codex exec` 自測 session；開始 thread／rollout／sqlite 都是 0，結束只有本次 thread／rollout 各 1。未給題面、未執行 `execute_model`，送出的 prompt 全文在 JSON。模型只呼叫指定的三個 shell 命令，以及等待同一個指紋程序完成的 `write_stdin`。8368 個來源檔案前後 hash 清單相同，考場與 home 已刪除。

`echo $TMPDIR` 為本次 run 的 `tmp/`，與 `work/` 同層；指紋三檔 exit 0、122 pass／0 fail／0 skipped。`npm run test:imap` 則回：

```text
exec_command failed: ProcessFailed { message: "Network access to \"registry.npmjs.org\" was blocked: domain is not on the allowlist for the current sandbox mode." }
```

工具沒有交回退出碼、可繼續等的 session id 或測試計數，**不能寫成零失敗、不能說完整測試已跑完，也無法證明執行到哪一步**。這與原生 `codex sandbox` 的 IMAP 可完成並得到兩條失敗不同。因此兩層 IMAP 尚未對齊，唯一自測的負結果原樣保存，沒有再開一個模型補跑。

已讀本機 npm `lib/cli/entry.js:65` 與 `update-notifier.js:26`：一般命令會非同步檢查 npm 更新，可能請求 registry。但是兩個短原生控制（預設與關閉 notifier）都 exit 0，沒有重現 registry 錯誤，**尚不能把更新檢查當成已證實根因**。該請求由 npm 還是工具包裝產生仍未釐清；短控制不當作工具層或完整 IMAP 補測。未因此開網路或在自測後換成另一份設定。

## 設定差異與重新接受

| 項目 | 修前 | 修後 |
| --- | --- | --- |
| 暫存 | 受測者沒有 `/tmp`；runner 單獨先建 | `shell_environment_policy.set.TMPDIR` 指向每份 run 的 `tmp/`；native runner 從同一份渲染設定讀取 |
| 瀏覽器 | host cache 不可讀 | prepare 只複製當題 Playwright 所需的 Chromium 與 headless shell 到 `browser/`，工具唯讀 |
| 依賴 | 已裝但題面沒說 | 兩題只增加完全相同的環境說明：已預裝、禁網、不要重裝；未設 `node_modules` 唯讀 |
| 其他可讀範圍／外網 | root deny、逐項 home deny、limited network | 保留；沒有放行 host `/tmp`、整個 cache、其他 home 或外網 |

接受檔是把已驗證的 CLI 版本、工具清單與設定 hash 綁在一起的收據；接受的是工具邊界，並不代表 IMAP 全綠。

| 綁定 | SHA256 |
| --- | --- |
| 原模板 | `c5dc8a632e3328b0e8fd9089f06a029f33fede94c9edcf108a9d7bfa7692ab44` |
| 新模板 | `bbbcf06ebef9659d69cc0cc5a200002574bf6a392076b695eaf620b73cf8358e` |
| 原接受檔原始 bytes | `52353145ea9b906caa9fd3f85e99ba8e5aa4d63ce578472de11919a8b2085a73` |
| 新接受檔 | `aeaa2328f04a1815519bd84f4758a2a606bd772285d9ea0da34b95e0fc9efc6d` |
| 實際工具清單 | `bd9fa6bce24769f9a6382d80cf6dbf4a14d46a3bd01c25b6d9a44a1c86b160c4` |

原模板另存 `tool-boundary/exec-route-jc32.template.toml`，bytes 與舊 config hash 相同。舊接受檔另存 `runner/tool-boundary-accepted-jc32.json`，標為 `SUPERSEDED` 並保留原始 hash、取代原因與原欄位；沒有刪除或追溯改寫舊收據。

三條原接受條件全部重驗：實際 `ALL_TOOLS` 與宣告逐名一致，沒有 thread／collaboration／memory／MCP 工具，名稱 hash 與原來相同；`--remote ... exec` 在建立對話前 exit 1 拒絕；新 home 零歷史，主機 `.codex`、`.claude`、主 repo Git 及兩題 `hidden/` 拒讀。主要目標在主機確實存在，open 探測不讀內容。新增範圍也驗過自己的 tmp 可寫、其他 run／host tmp 假檔與逃逸 symlink 不可讀、browser 唯讀、其他 home 路徑拒讀。真 Chromium 開 `file://`、localhost 成功，`https://example.com` 失敗；curl 是 CONNECT 403，直連是 ENETUNREACH。

完整接受資料見 [native 收據](../tool-boundary/env-noise-native.json)、[工具盤點](../tool-boundary/env-noise-inventory.json)、[新接受檔](../runner/tool-boundary-accepted.json) 與 [同名 JSON](env-noise-fix.json)。`check-exec-acceptance.py` 已改核對新證據 hash、環境條件與 superseded 拒絕負件。

## 檢查、用量與清理

- 主機 `npm test`：64 pass／0 fail；`npm run check:frozen`：105 檔 PASS。
- `check-runner.py`：16/16；`check-exec-acceptance.py`：12 條檢查通過；`check-arm-leak.py`：0 命中。
- 兩題乘兩臂共四份受測者 brief 的 Git 指令 preflight 通過；兩題 README 除新增環境說明外，與開工 bytes 完全相同。臂內容未改。
- 考場模型：盤點 1 次、自測 1 次、作答 0 次。交付用 Claude 獨立審查另依 Herdr 紀錄。runtime token 用量在 JSON，金額 unknown。
- 本票考場、依賴副本、browser 副本、命令 homes、盤點與自測 home、auth symlink 及假檔都已刪除；控制端未讀任何 auth bytes。proof 原始輸出另留，不是考場。
- 開工可用 47G；製作交付收據前可用 46G，均高於 25G。交件前再次 readback 見 proof。

## Not proven

- 執行器 1010/1010 全綠：仍有兩條固定 `/tmp` 路徑失敗。
- 工具層完整 IMAP 的退出碼、失敗數與兩層一致；實際為無計數的禁網中止。
- 工具層 registry 請求的確切來源，或另一份設定已修好這個差異；沒有第二次工具自測。
- 模型作答能力、教訓包有效性、正式 full／live 發布、遠端／測試機／正式機或雲端結果。
- `node_modules` 技術性唯讀；本票選用的是環境說明。
- 本收據不代替同 head 的獨立審查與 CI；交付狀態以 Herdr 與 proof 為準。
