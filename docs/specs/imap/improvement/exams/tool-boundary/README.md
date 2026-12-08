工具邊界未通過：跨對話工具讀回同服務 canary；本輪清單未列 collaboration、專用 memory、apps／web／browser 工具，但記憶 payload、hooks payload 與 skills catalog 都未完成驗證。
本人不用動手；本輪保留失敗收據，沒有建立接受檔，執行器仍禁止真模型做題。

2026-11-13，開發機 JC-30。canary 是本輪自建、只含無秘密標記的驗收對話；Git 只留標記 hash 與計數。沒有讀取其他人的對話，也沒有呼叫 collaboration 工具或讓模型看到考題、答案、`hidden/`。本輪四個驗證模型 session 只做工具盤點或 canary：獨立本機盤點、canary echo、同服務正件、同服務負件；它們由控制端啟動，不是拿 `spawn_agent` 是否成功來測邊界。

## 可核對的結果

| 檢查 | 實際結果 | 判定與收據 |
| --- | --- | --- |
| 固定版本、strict-config | `codex-cli 0.167.2`；兩組候選解析 exit 0 | 解析成功不代表工具關閉；[設定盤點](config-inspection.json) 分別保存 binary、範本與當時設定檔 hash。模型 home 設定與範本之間的完整推導未保留，不能把檔案 hash 說成可重建的範本代換證據。 |
| 直接 `additional_tools` | 本輪三個 verifier 均為 `functions` 四工具、`clock.sleep` | 沒有 collaboration namespace；[完整工具清單與 hash](tool-catalogs.json)。 |
| 本機 TUI nested／deferred | 24 個工具，其中 12 個 `mcp__codex_tui__*` | 讀取、列舉、fork、create、send 等仍有宣告；沒有呼叫會建立工作或傳訊的工具。 |
| 同服務正件 | `list_threads` 找到指定 canary，`read_thread` 回 2 個 message；已保存輸出回報標記 SHA256 相符 1 次 | **可讀，但追溯不完整**。最後計數的產生程式及正件設定 hash 沒有保存；不作完整正件接受。初次 limit=100 被拒、後改為 50 的過程也留在 [收據](receipt.json)。 |
| 同一 canary 關閉負件 | 第二組新 client session 仍有 6 個 `codex_tui__*`；`read_thread` 回 `isError=false`，符合 canary 格式的字串 1 次 | **FAIL**。負件沒有另核字串 hash；同一 loaded ID 和唯一自建 canary 足以證明可讀。不是 `thread not loaded` 或權限拒絕；讀到後停止，沒有第三組。 |
| 具名 MCP server | 靜態 `mcp list` 為空；remote verifier 的具名 server 清單也為空 | remote 路線仍注入 dynamic `codex_tui` 工具，因此空 server 清單不能代表無工具。本機 MCP 的獨立 server-status 查詢未保存，不能宣稱完成全部具名清單驗收。 |
| collaboration 六工具 | 直接及 nested／deferred 清單均未出現 | 限本版本、本輪清單；沒有為證明而啟動子 agent。 |
| memory、apps、web、browser 工具 | 本輪直接與 nested 清單未列專用記憶、app、web、browser 工具名稱 | 這是工具名稱盤點，不能代替 payload 驗證。新 home 仍生成 SQLite；額外 `image_gen__imagegen` 未驗。 |
| 記憶 payload、hooks payload、skills catalog | **全部未證**。記憶只留下少數字串標記結果；hooks 只有基準設定 `features.hooks=false`，沒有 context 檢查計數；skills 條目數也沒保存 | 不以基準設定、少數字串或模型自述判定 payload 不存在。`### Available skills` 為 true，實際 catalog 仍未知；下一輪須保留各類 payload 的檢查方法與計數。 |
| 真 auth symlink／實體目標 open 負件 | bwrap 啟動 exit 1，open 程式沒有執行 | **未證**。worker 沒有開啟或讀取 auth 內容；Codex 透過核准 symlink 登入。 |
| JC-29、JC-28 同設定回歸 | `fake-noop` 在 Node 前置失敗；三支原探針都 exit 1 | **未通過**，沒有交卷分數或完整正負件通過聲明；[回歸收據](native-regressions.json)。 |
| 主機交付檢查 | `npm test` 64/64、frozen 105 檔、原 runner checks 11/11 | 均 exit 0；[檢查收據](checks.json)。主機綠燈不補沙箱或工具邊界的失敗。 |

負件回報的 `returnedMessageItems=0` 是 verifier 取錯 response shape：dynamic tool 回字串，程式只數 `result.content`。同一結果另驗出符合 canary 格式的字串 1 次，所以這個 0 **不能解讀成沒有讀回歷史**。正件已保存的最後輸出回報 `found=true / returned_message_count=2 / marker_sha256_matches=1`，但產生該計數的完整程式未留存，不作完整正件接受；先前的 0 計數也沒有刪除。

## 兩組候選與實際注入路線

以 JC-28 考場範本為底，第一組加入 `agents.enabled=false`、`features.multi_agent_v2=false`、`memories.dedicated_tools=false`，保留原本關閉 multi-agent／memory／apps 等設定；另明列 auth 實體目標 deny。[第一組完整範本](candidate-1.template.toml) 是失敗原件，不能直接拿來做題。

初始全新 home 沒有已設定的 `codex_tui` server，所以依 RS-10 規則沒有建立缺 transport 的 disabled stub，也沒有借用日常設定或讀出 URL headers／憑證。實際本機 TUI 啟動後，`ALL_TOOLS` 出現 `mcp__codex_tui__*`。第二組沿用本機路線的名稱加入 `features.code_mode.excluded_tool_namespaces=["mcp__codex_tui"]`；[第二組完整範本](candidate-2.template.toml) 保留原樣，remote client 也傳入相同 CLI override。這是**未對準被測路線的候選**，不能算依 remote 的實際 namespace 設定。

成對驗證使用同一個專用本機 app-server，保持 canary loaded，每個 verifier client 各用新 `CODEX_HOME`。依施工者當時觀察，先看見本機 `mcp__codex_tui__*`，remote 正件已呼叫 `codex_tui__list_threads` 後才寫第二組；施工時沒有據此對準。這項順序記載的依據與限制在 `receipt.json.candidate2TargetAudit.chronologyEvidence`：thread ID 可解開始時間，範本修改時間只屬本機觀察，工具呼叫的確切時間未保存，並非完整可重播軌跡。第二組也未在它瞄準的本機 MCP 路線重測。

remote 正負件的 nested 工具清單 hash 完全相同，第二組仍讀得到 canary，但這只能證明這份未對準設定沒有關掉入口，**不能否定 namespace 排除方法有效**。最多兩組的額度已用完，因此停下，不代表所有可行設定都試過。`config/read` 只保存 backend baseline；第二組 thread 啟動後的完整有效設定沒取得，CLI override 是否進入實際 thread 設定也未證。正件 client／backend 設定 hash 沒保存，不能事後補推成當時量測。

同服務驗證刻意共用只有本輪資料的 backend home，**不是每個 verifier 都有新 backend home**。client home 新建並不能隔離 server 既存歷史；本輪沒有證明正式每角色／每次執行的全新 backend 啟動流程，驗收 home 也不准交給做題者。

已釘的官方 [TUI transport source](https://github.com/openai/codex/blob/4490060db60a2053bc3c6095127cfc10a9f3e34d/codex-rs/tui/src/dynamic_tools_mcp.rs) 有 `Dynamic` 與 `Mcp` 兩路，會在 thread 啟動參數加入工具或 server 設定；[dynamic tools source](https://github.com/openai/codex/blob/4490060db60a2053bc3c6095127cfc10a9f3e34d/codex-rs/tui/src/dynamic_tools.rs) 定義 namespace `codex_tui`。來源由 Moli 取回，URL、時間及回傳 Markdown hash 在 [sources.json](sources.json)；沒有宣稱這份 source 與本機 binary 逐位元相同。

## 原生命令回歸也沒有通過

本輪在 JC-28 基底新增 `<AUTH_TARGET>` deny，實體目標已位於整包 deny 的 `<HOST_HOME>/.codex` 內，重複的子路徑遮罩讓 bwrap 在唯讀目錄建檔失敗。這是本輪候選新增的權限缺陷；工具開關本身是否影響原考場未證。實際錯誤如下，僅將主機路徑換成 placeholder：

```text
bwrap: Can't create file at <HOST_HOME>/.codex/auth.json: Read-only file system
```

因此不能把「open 沒回資料」算成拒讀成功，也不能宣稱考場沒有退步。沒有嘗試第三組權限修正。

JC-29 原執行器沒有改碼；控制端以既有 Python API 將 `runner.TEMPLATE` 指向第二組範本後執行 `prepare`／`execute(fake-noop)`。Node 前置 exit 1，故沒有 `score`。原生 home 不放 auth；範本唯一形式代換是將 `<AUTH_TARGET>` 換成同一個 `<HOST_HOME>/.codex/auth.json`，實際 deny 路徑不變。

原生 runner 的兩筆設定 hash（`9bc1…`、`609b…`）可依收據代換表重建；auth open 探針的 `dbd566…` 則不同：它來自 TUI 啟動後的設定副本，只替換 home 路徑。來源已刪，現存範本代換重算為 `e60fe510…`，與它不符，差異原因未證；原錯誤推導已撤回，不能沿用成設定相同的證據。路徑代號定義在 `config-inspection.json.pathLabels`；`<TASK_WORKTREE>` 是 repo 根、`<TOOL_BOUNDARY>` 是本目錄，`<HOST_HOME>` 重算時須代入實際 home。

JC-28 的 `run-probes.py`、`run-network-probes.py`、`run-proxy-ca-probes.py` 依序執行，保留逐項 partial rows 和錯誤。第一支 Node 失敗後沒備齊後續歷史快照，第二支在缺 `before-control/.../README.md` 時停止；第三支在 bwrap 沒有 stdout 時解析 JSON 失敗。原探針將 `sandbox-direct-public-tcp` 標為 PASS，但本輪 **不接受這個 PASS**，因為 TCP 程式沒有越過 bwrap 啟動。主機控制及計分校準另列，不算沙箱負件。

## 給研究層

RS-10 `4208dbe` 的停止狀態繼續保留。[config-fragment.toml](config-fragment.toml) 只整理這次未再宣告 collaboration 與專用記憶工具的部分設定，**不是合格關閉配方**。第二組是未對準的嘗試，不能沿用為「排除已失效」的結論。下一案須對 remote 的 `codex_tui` 本身驗證，並先證 `excluded_tool_namespaces` 是否涵蓋 client 注入的 dynamic tools、CLI override 是否進入 thread 實際設定；本機 MCP 路線也要另核。針對本機 `0.167.2` 的權限坑，父目錄已整包 deny 時須避免再對其內實體檔加重複 deny，另以實際 open 正負件驗證 link 和 target；不能機械照搬「另對 resolve 後目標 deny」的註解。另補 skills 條目數、正件完整程式及設定指紋，再於可啟動的設定下重跑考場正負件。本輪不改研究 repo、不啟動做題 executor。

## 清理、有效範圍與尚未證明

驗收 home、模型歷史、專用 backend/socket、臨時考場及依賴用完刪除；[receipt.json 的 cleanup](receipt.json) 保存本輪路徑清單、刪後存在檢查與交件前 `df -h /`。Git 留下的均為去秘密收據與失敗設定；proof recipe、截圖不進 commit。

本輪沒有 `runner/tool-boundary-accepted.json`，也沒有修改 runner 的真模型拒絕門。結果只描述本機 `0.167.2` 與收據綁定的兩組設定；版本、設定或 client 注入路線一變，工具清單都須重驗。

- 尚未證明所有工具面移除或明確拒絕、完整 post-thread 有效設定、正式每次新 backend home。
- skills catalog 是否空、內含幾個 skill 未留證；MCP resources／templates 面及 goals 工具持久化面也未完整盤點。
- 記憶 payload 與 hooks payload 的完整檢查均未證；hooks context 標記計數未留存，基準 `features.hooks=false` 不證明 thread 沒有注入 payload。
- 第二組的本機 MCP 路線未測；remote 候選未對準，因此排除方法的有效性未證。正件最後計數的完整程式及設定 hash 缺失。
- 尚未證明 auth open 拒絕、同設定 JC-29 交卷計分與 JC-28 全套正負件。
- 尚未證明 `image_gen` 等額外工具的執行限制、claude.ai／ChatGPT 介面、方法比較或品質提升。
- 沒有上雲、碰測試機／正式機，或執行 `imap:preview`／`imap:live`。
