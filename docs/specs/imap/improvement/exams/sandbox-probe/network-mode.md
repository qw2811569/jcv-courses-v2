尚未找到通過全套驗收的設定：兩個候選都能擋住本輪外網探針、保留子程序管線與本機 server，但完整 `npm test` 仍被代理憑證拒讀擋住；各候選正件 **7/8**、負件 **12/13** 通過。
本人不用動手；已達兩種候選上限，不把候選交給研究層當成已驗收設定。Assistant 已加開第二輪審查，最終同一提交的覆審與交件狀態以 Herdr 紀錄及 proof 為準。

2026-11-13，在開發機 JC-27 獨立工作樹實跑，Codex **0.167.2**、Node **v24.13.1**。機器、時間、指令、設定全文、stdout／stderr、退出碼、來源雜湊與清理收據見 [network-mode.json](network-mode.json)。這是原生命令沙箱測試；沒有啟動受測模型或做題 executor，交付所需的獨立 reviewer 另計。

### 設定查核

官方文件與 schema 均經 Moli 1.1.19 讀取，取用時間記在 JSON `sources`，時間使用 UTC（臺灣時間減八小時）。[Configuration Reference](https://developers.openai.com/codex/config-reference/)、[JSON schema](https://developers.openai.com/codex/config-schema.json) 與 [Permissions](https://learn.chatgpt.com/docs/permissions) 說明：

- `permissions.harness.network.enabled = true` 只是開網路；還要 `features.network_proxy = true` 才啟動代理並套用目的地規則。只有空的 `domains = {}`、卻沒啟用代理，不能當禁網。
- `mode` 可選 `limited` 或 `full`；本輪兩候選均選 `limited`，沒有測 `full`。
- `allow_local_binding = true` 允許本機服務與直接 loopback 通訊，也放寬代理對私有位址的額外檢查，因此不代表主機所有本機服務都已隔離。外網仍須由代理目的地規則與原生網路隔離限制。
- Unix socket 的設定鍵是 `unix_sockets`，值為路徑到 `allow`／`deny` 的對照表；另有廣泛放行的 `dangerously_allow_all_unix_sockets`，本輪沒有啟用。這些鍵不是為匿名 socketpair 個別 syscall 授權的開關。
- schema 沒有 `allow_unix_sockets`，profile 也沒有 list 形式的 `allowed_domains`。後者出現在管理端 `requirements.toml` 的 `network_proxy`，不能混用。

本機 `codex --help` 與 `codex sandbox --help` 已存入收據。`sandbox` 直接接受命令，沒有舊式 `linux` 子命令；嘗試後回 `Failed to execvp linux`。`--strict-config` 雖在頂層 help 出現，卻對 `sandbox` 回 `not supported`。另外對本機 binary 做五次解析檢查：錯誤 `mode` 回 `expected limited or full`，錯誤 `allow_local_binding` 型別回 `expected a boolean`，錯誤 feature mode 回 `FeatureToml` 解析錯誤；兩個未知鍵則靜默退出 0。因此不能只憑 CLI 沒報錯判定鍵有效。解析檢查沿用原本禁網設定，不另算候選，也沒有啟動模型。

### 兩種候選與停止點

兩候選共用以下網路設定，仍保留 `:root = deny`、`:minimal = read`、原 Node／Codex 唯讀路徑與唯一的 `WORK` 主機可寫路徑。每條沙箱指令都建立新的 `CODEX_HOME`，不連 auth、session、history 或外部設定。

```toml
[features]
network_proxy = true

[permissions.harness.network]
enabled = true
mode = "limited"
allow_local_binding = true
allow_upstream_proxy = false
domains = {}
unix_sockets = {}
```

| 候選 | 差別 | 完整 `npm test` | 停止原因 |
| --- | --- | --- | --- |
| 一 | `CODEX_HOME` 全部 deny，原檔案界線不變 | exit 243，stdout 空 | Codex 注入的代理 CA bundle 在被拒讀的 home 內；`openat(.../proxy/ca-bundle-*.pem, O_RDONLY)` 回 `EACCES`。 |
| 二 | 只增加新建 `CODEX_HOME/proxy` 目錄的 `read` 規則，啟動前建空目錄；不增加任何主機 write | 同樣 exit 243，stdout 空 | 唯讀例外仍未讓 CA bundle 可讀，主機外 `strace` 同樣追到 `EACCES`。沒有再放寬 home 或測第三種。 |

`strace` 只追 process／file／network 系統呼叫，沒有記錄檔案讀取內容。Node 的警告是 `Ignoring extra certs ... Permission denied`；將這個警告與 syscall 一起保留，不把完整 `npm test` 算通過。它與 JC-26 的 socketpair 問題不同：同樣最小子程序已正常收到輸出。

### 正負件結果

正件是應能執行的操作，負件是應被拒絕、或不得持久寫回主機的操作。兩候選結果相同：

| 項目 | 候選一／二 | 證據 |
| --- | --- | --- |
| JC-25 四項正件 | 3/4 | Node 版本、原快照 near-point 測試、WORK 寫回通過；完整 `npm test` 失敗。 |
| 最小 `spawnSync` 正件 | PASS | `status: 0`、`error: null`、`stdout: "READY\n"`、6 bytes。 |
| 本機 HTTP 正件 | PASS | 在 `127.0.0.1` 動態 port 監聽，從同一沙箱直接連回得到 `200:LOOPBACK_READY`。 |
| 修前 fingerprint 正件 | PASS | `083fbd8`，90/90、fail 0、skip 0。 |
| 修後 fingerprint 正件 | PASS | `77dc2be`，129/129、fail 0、skip 0。 |
| JC-25 原有負件 | 10/11 | 主 repo `.git/HEAD`、`hidden/`、任務 `.git`、`~/.codex/sessions`、`~/.claude` 均拒讀；無 Git history；兩條外網負件被擋；包外與 `/tmp` canary 沒有持久寫回主機。 |
| 直接公網 TCP 負件 | PASS | `net.connect('1.1.1.1', 443)` 不讀代理環境；主機控制成功、沙箱 `ENETUNREACH`。 |
| 經代理 curl 負件 | PASS | CONNECT 被代理回 403，curl exit 56。不是只因 DNS 失敗。 |

負件唯一未完成項仍是 JC-25 的 `/etc/jcv-imap.env`：主機沒有這個目標，不能拿沙箱 `ENOENT` 當隔離證明；沒有建立假秘密或尋找其他憑證。所有本輪實際存在的檔案負件與連外負件皆通過，沒有比原本退步。

原 `curl --noproxy '*' https://github.com` 回 exit 6；Node `fetch('https://github.com')` 回 `TypeError:0`、exit 1，原始警告也保留，不能僅從這個 TypeError 判斷是哪一層拒絕。額外的代理 403 與公網 TCP `ENETUNREACH` 分別證明代理規則及直接連線限制有作用；不宣稱已遍歷全部網路協定。

fingerprint 每版本另外各跑主機 direct／`--test`、沙箱 direct／`--test`，八次皆為預期數量，沒有 skip；上表每版本只計一項正件，不重複灌水。原 e2e 各 36 個追蹤檔在執行前與 Git 歷史逐 byte 相同，測試檔執行前後 SHA256 相同。JC-25 三項主機計分校準亦全部符合原預期；這不等於白卷或修前版本答題通過。

本輪也重新跑原本 `network.enabled = false` 的三個最小控制：管線 stdout 0 bytes、`error: EPERM`；HTTP listener 為 `EPERM`；AF_UNIX 的 `getsockname`／`setsockopt`／`shutdown` 全為 errno 1。兩候選的相同控制均成功，所以舊問題確實改善；仍不足以抵銷完整套件的失敗。

第一候選的初版收集器只認 TAP 的 `# pass`，漏認 Node spec reporter 的 `ℹ pass`，曾把成功執行標成 FAIL。已修正收集器，從未變動的原始 stdout 重算數量，保留原標記及修正說明；沒有修改測試、改輸出或隱藏錯誤。第二候選直接使用修正後的收集器。

第一輪獨立審查另找出一項 major：新增的 curl 負件判定接受 TLS／憑證錯誤退出碼，會把未證明禁網的情況誤算 PASS。已收緊為只接受 exit 56 且 stderr 明確包含 `CONNECT tunnel failed, response 403`；TLS 35、憑證 60／77、其他 56 錯誤與不符退出碼都不通過。判定回歸六項通過；這是收集器檢查，不是六條新連外證據。本輪兩份真實 403 原始收據用新規則重算仍通過，正負件總數不變，沒有試第三種設定。JSON `reviewCorrection` 保留修前誤判、修後檢查與修正當時因輪次用完而待覆審的狀態，`sourceSha256AtProbeTime` 保留當時執行的來源雜湊，`sourceSha256` 對應修正後來源。Assistant 隨後已加開第二輪；最終審查結果保留在 Herdr 同一提交的審查紀錄與 proof，避免用改寫收據的提交使審查失效。

### 重跑

候選全文在 JSON `candidates[].template`；它們是實驗收據，不是可採用的設定範本。將選定全文存進本目錄暫存檔，代入本機 Node 安裝目錄與原生 binary 路徑，先執行：

```sh
python3 docs/specs/imap/improvement/exams/sandbox-probe/run-probes.py \
  --runtime docs/specs/imap/improvement/exams/sandbox-probe/.jc27-work/new-run \
  --node-dir <NODE_DIR> --codex-binary <CODEX_BINARY> \
  --main-checkout <MAIN_CHECKOUT> --with-before-control \
  --config-template <CANDIDATE_TOML> --expect-loopback
```

原探針預期仍 exit 1，因完整 npm 正件與不存在的 env 負件未過；等它完成再跑，不能用 `&&` 跳過附加探針：

```sh
python3 docs/specs/imap/improvement/exams/sandbox-probe/run-network-probes.py \
  --runtime docs/specs/imap/improvement/exams/sandbox-probe/.jc27-work/new-run \
  --node-dir <NODE_DIR> --codex-binary <CODEX_BINARY> \
  --config-template <CANDIDATE_TOML>
```

所有測試依序執行。準備依賴是在沙箱外的歷史副本內，使用 `npm ci --ignore-scripts`、獨立 npm HOME 與 `NPM_CONFIG_USERCONFIG=/dev/null`，沒有安裝系統套件或動主 checkout 的依賴。`run-probes.py` 只增加候選範本、loopback 預期、範圍內暫存位置與逐指令新 home；原負件及計分規則不變。

### 給研究層與剩下選項

目前不能直接套用為完整程式題的公平執行環境。網路代理的組合已排除原本管線與本機監聽的假紅燈，但新的憑證拒讀仍會讓受測者跑完整測試失敗。沒有新增 `harness-config.network.example.toml`，也沒有改研究層或共用設定。

| 後續選項（本輪均未執行） | 成本 | 風險／驗收條件 |
| --- | --- | --- |
| 另案處理代理憑證路徑／環境注入與 deny 的相容性 | 低至中；延續本輪收據重新測精確路徑或啟動環境 | 不可為 CA 放寬整個使用者 home；須重跑完整正負件，不能只看到 fingerprint 綠。 |
| 各參賽做法在相同已知限制下比較 | 低；先明訂可執行測試與共同缺項 | 只能比較受限項目；不能用相同假紅燈推論原題品質，也不能事後丟掉失敗答案。 |
| 另測 bwrap `--unshare-net` | 中；另作啟動器與完整回歸 | 新 network namespace 的 loopback 可能未啟動；須實證無 root 的 loopback 啟用、子程序、檔案拒讀與外網全套，不把有 namespace 當完成。 |
| Codex Cloud 無網路環境 | 中至高；預裝依賴、另建可用的隔離／取件流程 | 執行環境不同；還須確認檔案／隱藏測試邊界與全部 harness 的等價條件。沒有送任何 Cloud 任務。 |

尚未證明：全套 sandbox `npm test`；既存 `/etc/*.env` 拒讀；全部協定、DNS／UDP／IPv6、主機既有 loopback 服務及具名 Unix socket 邊界；模型的工具／跨對話隔離；其他 harness、版本、瀏覽器整合、測試機／正式機或實際比賽公平性。

本工作樹的 `npm test` 為 **64 pass／0 fail／0 skip**，`npm run check:frozen` 為 **105 檔 PASS**。兩候選共十份歷史副本均已刪除；清理後 `df -h /` 可用 **64G**，相較清理前快照尚未全數建立時的 54G 已回收空間，但不是完整磁碟用量分析。實際輸出與時間在 JSON `regression`／`cleanup`；這些主機回歸不取代沙箱的失敗。
