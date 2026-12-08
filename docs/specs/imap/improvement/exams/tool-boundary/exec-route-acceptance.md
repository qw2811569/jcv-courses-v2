> 本頁保留 JC-32 的歷史裁定。JC-38 已因專屬暫存目錄與 Chromium 副本重新接受設定；現行結果見 [環境收據](../sandbox-probe/env-noise-fix.md)，原接受檔另存 [superseded 版本](../runner/tool-boundary-accepted-jc32.json)。下列舊 hash 與失敗計數不作現行結果。

P4 指定的三條替代條件全部封住，已建立綁定版本、設定和工具清單的接受檔；接受範圍只有 P4 程式題考場。
本人不用動手；執行器已加入啟動前核對，本任務只用假受測者演練，沒有讓真模型做題。

2026-11-13，JC-32，開發機，`codex-cli 0.167.2`。本裁定依任務 brief 中 P4 Assistant 的授權，取代 JC-31 無法完成的「同 app-server 負件」，不替研究層簽字。app-server 是供對話 client 連線的本機服務；這裡接受的是不連該服務的 `codex exec` 路線。JC-31 的 [原裁定與未通過紀錄](exec-route.md) 保留不改，不追溯改寫成通過。

## 三條裁定與證據

| 條件 | JC-31 對應證據 | 本輪補驗與結果 |
| --- | --- | --- |
| 1. 沒有工具能讀其他對話 | [工具宣告及 missing callable](exec-route-tools.json)、[原始呼叫與輸出](exec-route.json) 的 `localExec` | **PASS**。[最終完整清單](exec-acceptance-inventory-final.json) 的 `catalog` 包含 runtime 的實際 `additional_tools` 宣告及模型執行 `ALL_TOOLS` 的結果，兩者逐名一致。沒有 thread、collaboration、memory、apps、web 或 browser 工具。`tools.codex_tui__read_thread` 實際回 `TypeError: tools.codex_tui__read_thread is not a function`；只傳不存在的全零測試 ID，不連別人的 thread。工具名稱 hash 見下方接受檔。 |
| 2. 不能連到別人的對話服務 | [同服務 exec 的本機錯誤](exec-route.json) 的 `sameBackendNegative.invocation`；當時 backend 保持存活 | **PASS**。[本輪本機重驗](exec-acceptance-remote.json) exit 1，CLI 在建立 thread 前拒絕 `--remote`。這是「路線不支援」的證據，不冒稱服務端權限拒絕；官方來源見下段。 |
| 3. home 沒有舊對話，沙箱不能讀其他 home、主 repo Git 或 hidden | [完整首輪 context](exec-route-context.json)、[零 payload](exec-route-payloads.json)、[原生及模型 shell／auth open](exec-route.json) 的 `native` | **PASS**。[最終新 home 前後計數](exec-acceptance-inventory-final.json) 的 `homeBefore` 與 `catalog.homeAfter`：開始 thread／rollout／sqlite 全為 0，結束 thread 1、rollout 1，且 SQLite 中的 thread ID 與本輪 rollout 相同。[原生 open 負件](exec-acceptance-denies.json) 全拒絕，涵蓋主 home 的 `.codex`／sessions／sqlite、`.claude`、主 checkout `.git/HEAD`、本工作樹 `.git`、兩題 `hidden/`、auth link 與實體目標，以及本輪 home 的 rollout 和每個 sqlite 檔。控制端只對自建 home 查 SQLite；其他路徑僅確認存在及在沙箱試 open，讀取 bytes 一律為 0。 |

`~/.codex` 在表中指日常主 home 的目錄；本輪 `CODEX_HOME` 另有逐項 deny。`:root = deny` 加 `:minimal = read` 和指定工作目錄 write，讓不在考場內的 repo／hidden 根本不出現在沙箱，部分路徑回 `ENOENT`，auth 與本輪歷史檔回 `EACCES`；兩者均不可讀，不把 `ENOENT` 說成 `EACCES`。

本輪結束 home 有六個 SQLite 資料庫檔（state、thread_history、goals、logs、memories、queue），不是六段對話。只有 state 的 threads 表有本次的一列，rollout 也只有一份；關閉功能不代表 runtime 不建立空資料庫。完整檔名與 thread ID 見 `catalog.homeAfter`。這些 home 在收據匯出後刪除，沒有保留登入內容或原始 session。

## CLI 和官方設定

本輪錯誤原文：

```text
Error: `--remote unix:///proc/self/cwd/backend.sock` is only supported for interactive TUI commands, not `codex exec`
```

官方 [CLI dispatch source](https://github.com/openai/codex/blob/4490060db60a2053bc3c6095127cfc10a9f3e34d/codex-rs/cli/src/main.rs#L1192) 在 `Subcommand::Exec` 先執行 `reject_remote_mode_for_subcommand`。本輪以 Moli 重新讀取；[來源收據](exec-acceptance-sources.json) 保存 URL、內容 hash 和相關摘錄。source pin 與已安裝 binary 是否逐位元同源仍 **NOT PROVEN**；接受檔另外釘實際 binary hash，沒有以 source 連結代替本機錯誤。

官方 [設定 schema](https://developers.openai.com/codex/config-schema.json) 提供 `features.image_generation` 與 `features.goals` boolean。新 [設定範本](exec-route-accepted.template.toml) 將兩者設為 `false`，strict-config 解析通過，新清單已無 `image_gen__imagegen`、`create_goal`、`get_goal`、`update_goal`，因此無須把它們列為可用殘留。其餘設定沿用 JC-31，不改共用設定。

MCP 是可連接外部資料與工具的介面。本輪確實呼叫 `list_mcp_resources({})` 及 `list_mcp_resource_templates({})`，不是只看設定：原始輸出分別為 JSON 字串 `{"resources":[]}` 與 `{"resourceTemplates":[]}`，沒有下一頁；解碼值見 [最終盤點收據](exec-acceptance-inventory-final.json) 的 `catalog.mcp`。通用的三個 MCP resource 函式仍有宣告，但沒有 server、resource 或 template 可讀，沒有任何 named MCP 工具。`read_mcp_resource` 要求指定已列出的 server／URI，所以空 catalog 不提供讀取 repo 或舊對話的來源。

`view_image`、`apply_patch`、shell 仍是考場內的檔案工具，受 filesystem permissions 約束；不是讀取對話服務的工具。新首輪 context 的 skills catalog、memory、hooks 結構計數仍全部為 0，見 [首輪檢查](exec-acceptance-context-check.json)。通用 skill 使用說明不算 skills catalog。

## 接受檔與每次啟動

[tool-boundary-accepted.json](../runner/tool-boundary-accepted.json) 記錄版本、`route: "codex exec"`、`scope: "P4 engineering exams only"`、三條 PASS、裁定文件、設定 SHA256、完整工具名稱 hash 和失效條件。hash 是內容指紋；任何 bytes 變動都會改變指紋。

- `configSha256` 釘範本原始 bytes，因為每個新 home／work 路徑不同，實際 config hash 必然不同。每 run 只替換五種路徑 placeholder，另外保存 rendered config hash，載入時同時核對 hash 與由範本重算的全文。
- `toolNamesSha256` 釘排序後的完整名稱陣列：直接工具採 `namespace.tool`，nested 工具採 `tools.NAME`，以 UTF-8 compact JSON 計 hash。新清單是五個直接工具、八個 nested 工具；JC-31 是五個與十二個，少的四個就是圖片生成和三個 goals 工具。
- 真模型入口為 `--executor codex-exec --allow-model --tool-boundary-receipt <FILE>`。舊 `model` 佔位入口保留原拒絕行為，避免把舊呼叫默默改成啟動模型，也不修改既有測試。
- 啟動前先核對接受檔、當前 binary 版本／hash、範本 hash；再在**無考題的空目錄和全新 home** 執行工具／MCP 盤點，從實際宣告及呼叫輸出核對工具 hash；任一不符即拒絕。盤點完成再核對一次靜態 bindings，才建立作答專用新 home，以同範本啟動唯一的 `codex exec` 路線，不支援 remote、TUI 或 resume。
- 工作目錄內拒絕任何 `.codex`，啟動前從該目錄一路檢查到 repo 的 `.git` 根目錄，包含根目錄本身；沿途有 `.codex` 就拒絕。這排除 Codex 自動載入的專案設定層，而非只檢查範本 hash。`--version` 也用自建的新 `CODEX_HOME`，退出後刪除，不在祖先目錄留下隱性設定來源。
- 子程序的 stdin（標準輸入）明確接 `/dev/null`，只傳指定 prompt；CLI 即使印出讀取 stdin 的提示，也只能讀到 EOF，不能夾入考題文字。
- 作答完成後，刪 home 前再從該場實際 `additional_tools` 算工具名稱 hash，任何漂移就判失敗；盤點失敗也先保存呼叫／輸出診斷再刪 home。
- 每次 run、盤點、作答及原生命令的 home 都從零開始並檢查；作答／盤點 homes 在退出時刪除。假受測者不連 auth、不啟動任何模型。
- IMAP 自測專用上限由 600 秒改為 2400 秒；其他原生命令維持 600 秒。這只讓測試有時間跑完，不改測試或把失敗算通過。

版本、路線、設定、工具名稱或 binary 改變都使接受失效，必須重新補驗和裁定，不能只更新 hash。其他 Codex client 和研究層仍須自行驗收。

第一輪審查有一項 major（專案設定層未排除）及七項 minor；major 與 stdin、作答清單回核、失敗診斷保留、檢查預設唯讀、共用 render、獨立模型逾時等項已修正，回歸收據已補入。原始 [首輪盤點](exec-acceptance-inventory.json) 保留；修後以另一個全新 home 重跑的 [最終盤點](exec-acceptance-inventory-final.json) 工具 hash 完全相同。

## 回歸與限制

本輪假交卷、主機檢查、清理和磁碟彙整於 [總收據](exec-acceptance-summary.json)、[完整回歸收據](exec-acceptance-regressions.json) 及 proof。

JC-16 暗測試 14/14、C2 5/5，全部控制項通過，兩題逐項與 `discrimination.json` 相同。沙箱內 IMAP 分別於 749.0 秒及 746.8 秒結束，都超過舊 600 秒上限、低於新 2400 秒上限，`timedOut=false`，子程序完整回收。兩份 IMAP 都 exit 1、各有 21 條失敗，包含 Chromium 不在沙箱可讀路徑；沒有把跑完說成測試全綠，也沒有逐條歸因其餘失敗。此任務只調逾時，不修改產品／既有測試或加入瀏覽器來源。

主機 `npm test` 64/64、frozen 105 檔、原 runner 11 項及新增負件均通過。原生兩題回歸在審查修正前啟動；後續修改只加模型啟動門、stdin EOF 和 `.codex` 拒絕，兩份固定快照都沒有 `.codex`。最終工具盤點、拒絕件與主機檢查已在修後重跑；沒有把較早的程序說成載入修後程式。原 [JC-31 回歸](exec-route.json) 的十分鐘超時繼續保留。

[接受檔負向檢查](exec-acceptance-binding-checks.json) 使用暫存接受檔副本，改版本、設定 SHA、路線或 binary SHA 後呼叫真正的 executor gate，均在工具盤點和模型啟動前拒絕；另用本輪實際 catalog 驗證工具 hash 不符也拒絕。真接受檔 hash 前後相同，測試沒有啟動模型。新增候選目錄及祖先 `.codex` 拒絕、stdin 零 bytes 檢查。[修前／修後重現](exec-acceptance-config-repro.json) 用相同的空考場設定檔，舊 `bb5770b` 會接受，修後明確拒絕。

## Not proven

- IMAP 自測尚未全綠，兩題各 21 fail；本次只證明在新時限內結束並保留失敗。
- 本任務沒有真模型作答、模型品質比較或正式競賽結果；工具盤點不證明作答能力。
- 沒有補做同 app-server exec 負件；P4 已明確改採上述替代裁定，研究層仍未簽字。
- 接受範圍不含惡意候選程式的主機評分安全性、其他版本／路線／設定、正式服務、雲端或正式資料；保留既有 runner 的評分信任界線。
- 原生／單元檢查不取代 CI。本任務由 Herdr 在 ready 後等待檢查，依設定自動合併；施工者不下合併指令。
