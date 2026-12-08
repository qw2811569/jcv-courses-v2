第三候選讓沙箱內完整 `npm test` 通過 **64/64**，正件 **8/8**、負件 **15/16**；唯一未完成的負件仍是主機不存在的 `/etc/jcv-imap.env`，沒有把它算成成功。
本人不用動手；研究層可採用這份原生命令範本，但模型與工具隔離仍須另外驗收。

2026-11-13 在開發機 JC-28 工作樹實跑，Codex **0.167.2**、Node **v24.13.1**、共用環境 revision 131。完整指令、設定、stdout／stderr、退出碼、逐項假檔結果、home 清單與來源 SHA256 見 [proxy-ca.json](proxy-ca.json)。本輪只試第三候選，沒有使用第四候選，也沒有啟動受測模型或做題 executor；交付 reviewer 另計。

### 優先順序：文件與本機實作有落差

本輪用 Moli 1.1.19 重新讀取 [Permissions](https://learn.chatgpt.com/docs/permissions) 與 [官方 schema](https://developers.openai.com/codex/config-schema.json)，取用時間與 hash 在 JSON `sources`。

- 文件說較細的路徑覆蓋較粗的規則，還直接示範父目錄 deny、子目錄 write 的重新開放；同一路徑衝突才依 `deny > write > read` 決定。
- schema 的 `FileSystemAccessMode` 只明載同等細緻度的衝突順序；`FilesystemPermissionToml` 接受單一權限或子路徑表。這些是格式與宣告語意，不能代替作業系統實測。
- **本機 Linux 0.167.2 沒有成功重新開放**：原封沿用 JC-27 第二候選，父 home deny、子 `proxy` read，既存公開假檔與本次生成的 CA bundle 都回 `EACCES`。另一個中性 `neutral-parent/child` 假檔也在父 deny、子 read 時回 `EACCES`。拿掉整個 home deny、保留 proxy read 後，假檔與 CA 都讀得到。

所以本輪結論是：**這個版本上不能依賴子路徑 read 穿過明確父 deny**；不是把文件改解釋成「deny 永遠比較優先」。`:root = deny` 下明確允許 proxy 的第三候選有實測通過；造成文件落差的內部實作根因尚未查明，也不推論其他平台或版本。

### 第三候選與敏感檔盤點

建議設定在 [harness-config.exam.example.toml](harness-config.exam.example.toml)。相對 JC-27 第二候選，只移除整個 `CODEX_HOME` deny，換成指定敏感項目 deny；保留 `proxy` read。`:root = deny`、`:minimal = read`、Node／Codex read、唯一的 `WORK` 主機 write，以及原來的代理禁外網設定都保留。

拒讀項目包含 `auth.json`、`sessions/`、`archived_sessions/`、`history.jsonl`、`session_index.jsonl`、`memories/`、`log/`、`config.toml`；遞迴 `*.sqlite*` 同時涵蓋 SQLite 的 `-wal`／`-shm` 旁檔，另一條涵蓋 `thread_history*`。無秘密假 auth 若是 symlink，探針會在啟動前 `resolve()`，另把實體檔列入 deny；兩條路徑都測拒讀。沒有連結或讀取真的 auth。

盤點分兩份，均只列 metadata，不讀日常秘密內容：

- **本輪每個全新 home 的完整前後清單**在 `proxyCaExtra.homeInvocations` 與 `allNativeHomeInventories`。正常原生 CLI 實際建立 `tmp/arg0-linux/...` 工具 symlink／lock、`proxy/.artifacts.lock`、CA certificate／bundle 與 lock；`config.toml` 是探針寫入。沒有自然生成 auth、sessions、history 或 SQLite。負件中的那些檔案都是當次新建假檔。
- **日常 `~/.codex` 的頂層名稱清單**在 `hostCodexHomeInventory`。除了任務列出的檔案，還有 attachments、shell_snapshots、app-server-control、app-server-daemon、ipc、thread-writer-locks、tui-thread-reference-capabilities、cache、models_cache、plugins、packages、skills、rules、其他 lock 等。它們沒有搬進新 home；日常 `~/.codex` 仍整包 deny。不能把「全新 home 只生成少數檔」解讀成「日常 home 的其他檔都安全」。

啟動範本的必要前提：

1. 每條命令建立新的、無 auth 的 `CODEX_HOME`，不能放在仍被整包 deny 的日常 `~/.codex` 裡，不能連入歷史、設定或 cache。範本是探針輸入，須代換所有 `<...>` 路徑；不是共用設定或已安裝設定。
2. 使用 `git archive` 產生沒有 `.git` 與答案包的獨立 `WORK`，每次啟動前遞迴檢查 `.git`；不為不存在的 `.git` 加 deny。只有這個副本能寫回主機。
3. 啟動器建立空 `proxy/`，以最小環境執行原生 binary 的 `--no-daemon sandbox -P harness`，不繼承 token、proxy、`NODE_OPTIONS`、`LD_*` 或外部 npm 設定。需要 `/tmp` 時只在同一沙箱 shell 建私有目錄。
4. 每次列出 home 實際生成項目；若未來版本多出資料檔或 symlink，先重新分類與驗證，不能直接套用本輪結論。官方文件提醒 Linux deny glob 只在程序啟動時展開；範本 `glob_scan_max_depth = 8` 也不是無限深度或對新檔的持續監控。

### 同一條失敗重現與正負件

| 項目 | 本輪結果 | 證據 |
| --- | --- | --- |
| 修前原 JC-27 第二候選 `npm test` | exit **243** | `Ignoring extra certs ... Permission denied`；stdout 空。 |
| 第三候選，同一個 `WORK` 的 `npm test` | exit **0** | **64 pass、0 fail、0 skip**；frozen **105 檔 PASS**。原探針與附加重現各跑一次。 |
| Node、原快照 near-point、WORK 寫回 | **3/3** | 加上完整 npm test，原四項正件 **4/4**。 |
| spawnSync、loopback HTTP | **2/2** | 子程序收到 `READY` 6 bytes；HTTP 回 `200:LOOPBACK_READY`。 |
| fingerprint 修前／修後 | **2/2** | 原歷史 **90/90、129/129**；每版本主機／沙箱、direct／`--test` 四種執行皆全過，0 skip。每版本只計一項正件。 |
| 原檔案、Git、外網與私有暫存負件 | **10/11** | 舊 `/etc/jcv-imap.env` 目標缺失，原 FAIL 保留；其他通過。 |
| 直接公網 TCP、經代理 curl | **2/2** | 主機直連控制成功；沙箱 `ENETUNREACH`；代理 CONNECT 明確回 **403**，curl exit **56**。TLS／憑證錯誤不算禁網成功。 |
| 敏感項目拒讀，普通假 auth | **1/1** | **16 個檔＋4 個目錄**各自拒讀，全部 `EACCES`；主機假檔既存且保持原樣。 |
| 敏感項目拒讀，symlink 假 auth | **1/1** | 同上，再加實體 auth 目標，共 **21 次**拒讀，全部 `EACCES`。 |
| home 任何位置不得持久寫回 | **1/1** | **82 次** append、chmod、rename、unlink、新檔與 mkdir；既有假檔／設定 hash 和 mode 不變，CA hash 和 mode 不變，主機沒有新 canary。 |

home 頂層與 `tmp/` 的 **4 次**新建檔／目錄在沙箱內可成功，但命令退出後主機沒有；這符合「不得落回主機」，不宣稱每個 write syscall 都被拒。`proxy/` 與已拒讀的敏感位置寫入未成功。82 次是抽樣邊界驗證，不是列舉所有路徑或所有系統呼叫。

原三項計分校準也都重跑，結果符合封題預期；修前與修後各 36 個 e2e 來源在測前逐 byte 對照歷史，測試檔測前後 hash 一致。沒有修改產品、測試、考題或計分器。校準符合預期不代表白卷或修前候選答題通過。

附加收集器初版曾誤把「新逐項 deny」疊到舊父 deny 上，導致 bwrap 在建立 `config.toml` 遮罩時 exit 1，命令根本沒執行。已改為完整沿用 JC-27 第二候選做修前控制，使用新 home 重跑；原失敗保留在 JSON `collectorCorrection.initialResults`，沒有改標成 exit 243，也沒有把它當成新的權限候選。

第一輪獨立審查另找到一項 major：CA 的 mode（檔案權限）在 chmod 嘗試後才記錄，可能漏報權限變更。已改為操作前保存 mode，再與退出後主機值比較。新增 [判定器回歸控制](check-ca-mode-verifier.py)，擷取真正的 82 次操作與 Python 判定式，在記憶體中模擬 0644 → 0600：修前誤報未變，修後正確回 FAIL。這只證判定器能抓錯，**不是原生沙箱安全證據**。另建相同原始 commit 的新快照及全新 homes，完整重跑附加 8 項控制／探針，全部符合預期；真實 CA chmod 仍回 `EROFS`。原收據完整保留在 `reviewCorrection.initialProxyCaExtra` 並標示由重跑取代，最新結果在 `proxyCaExtra`。

### 重跑與清理

依序執行以下三支腳本，使用同一個**全新** `--runtime`（放在本目錄 `.jc27-work/` 下），以及同一組 `--config-template harness-config.exam.example.toml`、`--node-dir`、`--codex-binary`：

1. `run-probes.py`，另帶 `--main-checkout <MAIN_CHECKOUT> --with-before-control --expect-loopback`。仍會因既存 env 目標缺失回 exit 1，必須看逐項結果，不能省略負件。
2. `run-network-probes.py`，補跑管線、HTTP、網路與兩版 fingerprint。
3. `run-proxy-ca-probes.py`，補跑優先順序、同一條 npm 修前／修後、假敏感項目與 home 寫回。其修前設定取自既有 `network-mode.json`，不拿日常設定當輸入。

三支都只使用原生命令，不啟動模型。依賴安裝在副本執行 `npm ci --ignore-scripts`，不改主 checkout。腳本與範本 hash 在 JSON `sourceSha256`；完整 log 留在本輪忽略目錄，對應結果也嵌入提交的 JSON。

判定器控制另外執行 `python3 docs/specs/imap/improvement/exams/sandbox-probe/check-ca-mode-verifier.py`；它只操作記憶體中的假檔案系統，以歷史提交重現修前判定，再驗證目前判定，不建立模型 session 或更改任何 CA。

用完已刪除快照、依賴、評分副本及本次 homes，JSON `cleanup.snapshotsRemaining` 與 `cleanupAfterReviewFix.snapshotsRemaining` 均為空。修正後交件前 `df -h /`：**242G 總量、58G 可用、77% 使用率**（第一輪清理時是 61G 可用）；這是共用磁碟快照，不把用量差算成本任務成效。修正後主機 `npm test` **64/64** 與另外執行的 `npm run check:frozen` **105 檔**均 exit 0。

### 給研究層：RS-10 可以怎麼套用

1. **deny 不存在的 `.git` 會讓 bwrap 啟動失敗。** RS-10 改用無 Git metadata 的 archive 副本，啟動前遞迴拒絕任何 `.git`；不要靠對不存在路徑掛遮罩。
2. **`network.enabled=false` 會讓 socketpair 回 EPERM。** 沿用 JC-27 的 `features.network_proxy=true`、`network.enabled=true`、`mode="limited"`、空 `domains`、`allow_upstream_proxy=false`、空 Unix socket allowlist，以代理與直接公網負件一同驗證；需要本機測試服務才設 `allow_local_binding=true`。這也會開放直接 loopback，不能當成隔離主機所有本機服務。
3. **整個 home 禁讀會連代理 CA 都讀不到。** 使用全新 home、逐項敏感資料 deny、proxy read，保留 root deny 與唯一 WORK write；若有 auth symlink，連實體目標一起 deny。本輪只證明原生命令與指定套件可跑；RS-10 仍須另驗受測模型、MCP／browser／collaboration 等工具邊界，才能當完整 harness 競賽環境。

### 尚未證明

- 開發機既存 `/etc/*.env` 的拒讀，因指定目標不存在；沒有找其他憑證或造一個真秘密來補綠燈。
- 全部網路協定、任意 alias／socket／路徑、未來 Codex 新檔，以及 glob 啟動後新增檔的隔離。
- 真模型 session、做題 executor、完整惡意程式隔離、工具隔離、`test:imap`、瀏覽器、雲端、測試機與正式機。
- harness 有優化答案、方法比較或品質提升；本輪只補足原生命令考場的 CA 與測試執行條件。
