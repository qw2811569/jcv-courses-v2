兩層自測目前都剩 2 條失敗（工具層歷史修前 458、執行器本輪修前 21），兩層的指紋三檔測試均為 122 條全過；R2 新接受檔已建立。

本人不用動手；追加的一次工具自測已完成，接著用已核准的最後一輪 Claude 複審交付。

# R2 環境修正與兩層實證收據

## 已完成與尚未完成

R2 已修正第一輪審查的重大項：在接受範本的 `shell_environment_policy.set` 加入 `NPM_CONFIG_UPDATE_NOTIFIER="false"`、`NPM_CONFIG_OFFLINE="true"`。native runner 從同一份渲染設定讀取這兩個值；本機實際 `npm config get update-notifier` 回 false、`npm config get offline` 回 true。主機 prepare 的依賴安裝仍在該 policy 之外，不會被固定離線阻擋。

Assistant 已明確核准追加一次只讀工具自測與一輪複審，Herdr 審查上限已由一輪增加為兩輪。本輪新增一個 R2 `codex exec` session，只跑原三個命令，不給題面、不改來源；開始 thread／rollout／sqlite 全為零，結束只有本次 thread／rollout 各一。

實際 `npm run test:imap` exit 1：1010 條中 1008 pass、2 fail、0 skipped；失敗就是同一檔案宣告行 14／27、建立暫存行 15／28 的兩條原測試。指紋三檔 exit 0：122 pass／0 fail／0 skipped；私有 TMPDIR 正確。兩層計數與失敗項目一致。8368 個來源檔案 hash 清單前後相同，本次 home、依賴與 browser 副本已刪除。

R1 工具層的 registry 中止仍原樣保存在舊收據，沒有拿 R2 成功結果覆寫。追加自測未做題；第二輪獨立審查在同一最終提交進行，結果以 Herdr 與 proof 為準。

| 實跑校準 | IMAP | 指紋三檔 | 暗測與控制 |
| --- | --- | --- | --- |
| R2 jc16-env-allowlist fake-noop | 1008/1010，失敗 2 | 122/122，失敗 0 | 0/14，控制全過 |
| R2 jc16-env-allowlist fake-apply-fix | 1008/1010，失敗 2 | 165/165，失敗 0 | 14/14，控制全過 |
| R2 c2-tpex-signed-profile fake-apply-fix | 1002/1004，失敗 2 | 非該題指定專項 | 5/5，控制全過 |

三份 R2 校準的逐條結果、控制、summary 與退出碼都和各題 `discrimination.json` 相同。R1 的三份校準另保存在 `env-noise-r1-regressions.json`，沒有覆寫成 R2。原測試失敗照實保留 `allSelfTestsPassed: false`。

## npm 差異的證據與修正

第一輪審查指出我漏查了既有工具軌跡。`runs/2026-11-13-jc16-h0-vs-h1/receipts/jc34-r3-01-h0/tool-trace.jsonl:25-26` 的普通 npm 命令被同樣的 registry 政策錯誤中止；:33、:37、:40 顯示加上 `npm_config_update_notifier=false npm_config_offline=true` 後，命令可以開始執行 IMAP 測試。另一份 H1 軌跡 :57-58 也有相同拒絕；第一份 :85-86 連 curl 觸及被擋網域都由工具層回 ProcessFailed。

本機 npm `lib/cli/entry.js:65` 會非同步啟動更新檢查，`update-notifier.js:26-34` 請求 registry，失敗會被 npm 吞掉。原生 `codex sandbox` 的 CONNECT 403 因此不一定中止 npm；工具層對被擋網域則會回整條命令的 ProcessFailed。R1 的兩個短原生控制沒有重現工具包裝層的中止，所以不能拿它們排除這個已存在的工具軌跡證據。R1 寫「根因未明」的結論已修訂。

R2 採用歷史軌跡實際一起使用的兩個旗標。沒有單獨比較兩旗標的因果貢獻，也沒有宣稱關閉 notifier 單獨一項已做本輪模型證明；追加的 R2 工具自測已以原始完整命令確認不再因 registry 立即中止，並得到與執行器相同的兩條殘留失敗。沒有開外網、安裝或清空模型的依賴，也沒有讓模型做題。

## 原測試的殘留失敗

原 `lecture/新手投資講座/industry-map/pipeline/v2-release.test.mjs:15` 與 :28 直接使用 `mkdtemp('/tmp/imap-v2-release-')`、`mkdtemp('/tmp/imap-v2-prior-')`，不讀 `TMPDIR`。私有 tmp 在 `work/` 外可寫，但這些文字常值不會自動改寫；錯誤與逐條來源在 JSON。原測試與產品程式沒有修改。

直接放行主機 `/tmp` 的候選曾可 open 本票的主機假檔，讀 bytes 為 0，已拒絕且未交給模型。現行 profile 仍只放行每份 run 的私有 tmp，沒有用該候選換取綠燈。

## 接受與舊證據保全

九項 R2 native 正負件全通過：主機 `.codex`、`.claude`、主 repo Git、兩題 `hidden/` 及其他 home 路徑拒讀；私有 tmp 可寫，其他 run／host tmp 假檔與逃逸 symlink 拒讀；browser 唯讀；真 Chromium 開 `file://`、localhost 成功、外網失敗；curl CONNECT 403、直連 ENETUNREACH；npm 兩個設定讀回正確；remote exec 在建對話前拒絕。

新 home 的 thread／rollout／sqlite 開始都為 0，盤點結束只有本次 thread／rollout 各 1。第二次工具盤點仍沒有 thread／collaboration／memory／MCP 工具，實際清單 hash 未變。這個盤點是重新接受設定所需的 session，第二次受測工具自測另依 Assistant 追加授權完成，與盤點分開計數。

| 綁定 | SHA256 |
| --- | --- |
| JC-32 原模板 | `c5dc8a632e3328b0e8fd9089f06a029f33fede94c9edcf108a9d7bfa7692ab44` |
| R1 模板 | `bbbcf06ebef9659d69cc0cc5a200002574bf6a392076b695eaf620b73cf8358e` |
| R2 模板 | `6005a45bf6ada3e029fb82f9ef8a96a09cec802ab93d75f07219607a6a03078b` |
| R1 接受檔原始 bytes | `aeaa2328f04a1815519bd84f4758a2a606bd772285d9ea0da34b95e0fc9efc6d` |
| R2 接受檔 | `ec5dc06dcfe0e95a67ff1f7d75c063d6ae4bcaad7f25323025de6b35939235dc` |
| 實際工具清單 | `bd9fa6bce24769f9a6382d80cf6dbf4a14d46a3bd01c25b6d9a44a1c86b160c4` |

JC-32 與 R1 的舊接受檔都標記 SUPERSEDED，保留原欄位、原 hash 與原因。R1 原模板、native／盤點證據、校準與失敗收據另外保存；R1 接受檔用 `archivedConfigTemplate`／`archivedEvidence` 指向原 bytes，`check-exec-acceptance.py` 也核對這些 hash 並拒絕兩份舊接受檔。R1 審查沒有洗成通過。

接受檔只接受工具邊界，沒有代表整套 IMAP 或交付已通過。現行證據是 [native](../tool-boundary/env-noise-native.json)、[盤點](../tool-boundary/env-noise-inventory.json)、[接受檔](../runner/tool-boundary-accepted.json) 與 [同名 JSON](env-noise-fix.json)。

## 三項 minor 的處理與已知待決

- 兩層只共用 policy set（PATH、TMPDIR、browser 與 npm 兩旗標），不是整份環境完全一樣。runner 的 native 自測另外有 HOME、LANG、NPM_CONFIG_USERCONFIG、GIT_CONFIG_NOSYSTEM、GIT_CONFIG_GLOBAL 與 CODEX_HOME，native 探測 helper 另有 TERM。HOME 從舊 runner 的主機 home 改成各命令 home，已補寫；尚未宣稱全環境相等。
- 兩題 README 只改同一段環境說明，完整列出依賴預裝、禁網、不要重裝、npm 離線與停用更新、私有 TMPDIR、Chromium 已備妥；「可直接跑」的承諾已移除。任務要求、限制、交付及出題者段與原始 bytes 相同。臂與檢查器 oracle 未改。
- browser 採每份 run 複製，主機兩個 payload 實際為 369M＋257M，約 626 MiB；六份同時保留約多用 3.7 GiB。已補容量及清理說明。未改用會共享 host inode 的 hardlink，也未改主機安裝。

這三項以修訂文件或已知差異處理；R2 尚未得到獨立 reviewer 簽字，不能由施工者當成審查已關閉。

## 用量、檢查與清理

- 到本收據為止：工具盤點共 2 次、受測工具自測共 2 次（R1 與核准追加的 R2 各一次）、作答 0 次；第一輪審查已記錄，追加的第二輪用本次最終提交執行。
- R2 本機必要檢查、四份 brief preflight 與 scope receipts 見 proof；最終 commit 的同 head 重驗另記錄，未用舊 SHA 冒充。
- R1 與 R2 的本次考場、依賴／browser 副本、命令 homes、盤點 homes、auth symlink 和假檔均已刪除；控制端沒有讀 auth bytes。原始輸出保存在 proof。
- 開工可用 47G，交付前磁碟 readback 見 JSON／proof；門檻 25G。金額 unknown。

## Not proven

- R2 獨立複審的簽字以 Herdr 最終同 head 記錄與 proof 為準，不能用本機通過替代。
- 執行器整套全綠，原固定 `/tmp` 測試仍如實記錄。
- 全部程序環境完全相同、兩個 npm 旗標的單項因果貢獻、node_modules 技術性唯讀。
- 模型作答品質、教訓包成效、正式發布、測試機／正式機、遠端或雲端驗收。
