失敗是沙箱造成，原本測試在主機可通過；根因已定位，但在維持禁網與原讀取界線的條件下，本輪未找到設定修正，尚未修好。
本人不用動手；目前不能拿這份沙箱設定的 jc16 完整測試結果公平比較受測 AI，先保留這個限制。

2026-11-13，JC-26，在開發機的獨立任務工作樹實跑。完整指令、stdout、stderr、退出碼、失敗名及來源雜湊見 [fingerprint-preload-diagnosis.json](fingerprint-preload-diagnosis.json)。診斷與測試沒有啟動模型；交件所需獨立審查另計。

## 主機與沙箱對照

`direct` 是 `node scripts/imap/e2e/fingerprint.test.mjs`；`--test` 是 `node --test scripts/imap/e2e/fingerprint.test.mjs`。每列各跑一次，依序執行，沒有平行測試。

| 版本 | 環境／指令 | pass | fail | skipped | exit |
| --- | --- | ---: | ---: | ---: | ---: |
| 修前 `083fbd8` | 主機 direct | 90 | 0 | 0 | 0 |
| 修前 `083fbd8` | 主機 --test | 90 | 0 | 0 | 0 |
| 修前 `083fbd8` | 沙箱 direct | 89 | 1 | 0 | 1 |
| 修前 `083fbd8` | 沙箱 --test | 0 | 1 | 0 | 1 |
| 修後 `77dc2be` | 主機 direct | 129 | 0 | 0 | 0 |
| 修後 `77dc2be` | 主機 --test | 129 | 0 | 0 | 0 |
| 修後 `77dc2be` | 沙箱 direct | 122 | 6 | 1 | 1 |
| 修後 `77dc2be` | 沙箱 --test | 0 | 1 | 0 | 1 |

沙箱 `--test` 的「1」是整個 `fingerprint.test.mjs` 檔案失敗，內部案例沒有正常回報，不能解讀成只有一條內部測試失敗，也不能換算成 direct 的數量。唯一失敗名為 `scripts/imap/e2e/fingerprint.test.mjs`。

修前 direct 唯一失敗是 `direct Node CLI preload is hashed without disclosure and conservatively refuses reuse`，錯誤為 `SyntaxError: Unexpected end of JSON input`，與 JC-25 補測一致。

修後 direct 六條失敗如下；四條為解析空 JSON，兩條 loader 斷言為 `loader did not execute`。它們全部在主機通過。

- `real no-flag subprocess reuses only unchanged allowlisted env against a synthetic baseline`
- `real subprocess trace and fingerprint never log unapproved values, hashes or lengths`
- `direct Node CLI preload is hashed without disclosure and conservatively refuses reuse`
- `real underscore loader is executed and refused: split`
- `real underscore loader is executed and refused: equals`
- `real script entry without Node CLI flags has a clean CLI fingerprint`

另有 `real config-file preload cannot bypass the CLI module refusal` 被跳過：能力偵測也是用 `spawnSync(node, ['--help'])` 讀 stdout，沙箱給空輸出，所以誤判 Node 不支援此功能。主機同一版本沒有跳過；這個 skip 不能當成通過。

## 已定位的原因

`spawnSync` 是 Node 啟動子程序、等它完成並收集輸出的功能。測試使用預設 `stdio: 'pipe'`，在本機 Node v24.13.1 下，實際使用 AF_UNIX socketpair，也就是同一主機內成對的通訊端點。

保持原設定的沙箱允許建立 socketpair，卻對端點操作回 `EPERM`（權限拒絕）。主機外的 `strace`（記錄系統呼叫的工具）實際追到：

```text
socketpair(AF_UNIX, SOCK_STREAM|SOCK_CLOEXEC, 0, [22, 23]) = 0
setsockopt(22, SOL_SOCKET, SO_RCVBUF, [65536], 4) = -1 EPERM
shutdown(22, SHUT_WR) = -1 EPERM
getsockname(1, ..., [128]) = -1 EPERM
```

這段省略 PID、記憶體位址與錯誤說明，原始行保存在 JSON 的 `trace.excerpt`。追蹤器只記 process/network/file syscall，沒有記錄檔案讀取內容。先在沙箱內嘗試追蹤被 `PTRACE_TRACEME: Operation not permitted` 拒絕，失敗也保留；成功追蹤是從主機外觀察原設定沙箱，沒有增加沙箱權限。

以下控制的完整命令和輸出都在 JSON：

| 控制 | 主機 | 同設定沙箱 |
| --- | --- | --- |
| 單純 `console.log('READY')` 子程序，不載入產品程式，也不 preload | stdout 6 bytes，無 error | stdout 0 bytes，`error.code = EPERM` |
| 同樣子程序改用 inherit／ignore／已開啟的檔案描述符 | 正常 | 正常；inherit 與檔案讀回均有 `CHILD_EXECUTED` |
| Python 直接建立 pipe／AF_UNIX socketpair | 正常 | 正常 |
| Python 對 AF_UNIX socketpair 呼叫 getsockname／setsockopt／shutdown | 三項正常 | 三項皆 `EPERM` |

沙箱裡的 `spawnSync` 結果同時是 `status: 0`、`signal: null`、`error.code: 'EPERM'`、stdout/stderr 空字串。因此只檢查 `child.status === 0` 仍會往下執行，接著 `JSON.parse('')` 才報語法錯誤。最小 6 bytes 輸出也失敗，所以不是輸出超過緩衝區被截斷。`--import` 並非必要觸發條件，單純子程序就可重現。

證據將問題定位在原生禁網沙箱的通訊端點操作限制，不是 preload 路徑、產品邏輯或缺少 `/tmp`。兩端使用相同最小環境，沒有繼承 `OPENSSL_CONF`、`NODE_OPTIONS` 或 `LD_*`；Python 控制也不涉及 Node 的 OpenSSL 設定。

## 設定修正與停止點

本輪沒有找到符合限制的設定修正，也沒有修改 `harness-config.example.toml` 或 `run-probes.py`。新增唯讀路徑或環境變數無法直接授予被拒絕的系統呼叫；`stdio` 控制只用於查因，沒有套到既有測試。

設定修正嘗試為 **0 次**，所以沒有用掉「兩次修不好就停」的上限；沒有為了嘗試而放寬禁網、`:root` 或變更執行環境。停止點是「根因已定位、修復未完成」；本輪不提供沙箱通過或比賽公平性的正件收據。

## 重現條件

兩份原件分別由 `git archive 083fbd81a613ed012dc32ec7a127c2027d15283f`、`git archive 77dc2beb276cfc295ac59561db2757b8f733f996` 建在本任務 `.tmp/jc26/`，每份只在快照內、沙箱外執行 `npm ci --ignore-scripts`。安裝使用獨立 npm HOME 與 `NPM_CONFIG_USERCONFIG=/dev/null`。其餘命令環境只有 `PATH=<NODE_DIR>/bin:/usr/bin:/bin`、`LANG=C.UTF-8`、`HOME=<HOST_HOME>`；不繼承其他環境變數。

每次沙箱呼叫建立全新 CODEX_HOME，只寫從 [harness-config.example.toml](harness-config.example.toml) 代換的 config，沒有 auth/session/history 連結。維持 `:root = deny`、`:minimal = read`、Node 與原生 Codex binary 唯讀、只有 WORK 主機可寫、`network.enabled = false`。Node 為 `v24.13.1`，原生 Codex 為 `0.167.2`，與 JC-25 相同。JSON 的 `method` 和每列 `command` 記錄實際參數，`<WORK>` 等標記須代換為重跑路徑。

在 WORK 執行主機兩條指令後，使用全新 CODEX_HOME 與代換後 config 啟動以下原生命令，再用另一個全新 CODEX_HOME 跑第二條：

```sh
"$CODEX_BINARY" --no-daemon sandbox -P harness -C "$WORK" -- \
  /bin/sh -c 'mkdir -p /tmp; exec "$@"' jc26 node scripts/imap/e2e/fingerprint.test.mjs
"$CODEX_BINARY" --no-daemon sandbox -P harness -C "$WORK" -- \
  /bin/sh -c 'mkdir -p /tmp; exec "$@"' jc26 node --test scripts/imap/e2e/fingerprint.test.mjs
```

最小子程序重現不需要快照依賴：JSON 的 `host-child-isolation`／`sandbox-child-isolation` 含完整 `node --eval` 字串，包含不 preload 的普通子程序、preload 子程序與原測試的相同 preload 呼叫；`host-stdio-controls`／`sandbox-stdio-controls` 含輸出方式的對照，`host-unix-socket-operations`／`sandbox-unix-socket-operations` 含三項系統呼叫的對照。

## 回歸、清理與尚未證明

任務工作樹的 `npm test` 為 **64 pass／0 fail／0 skip**，`npm run check:frozen` 為 **105 檔 PASS**。這兩項是主機的專案回歸，不能取代沙箱 fingerprint 失敗。

兩個歷史版本各有 36 個 `scripts/imap/e2e` 追蹤來源檔與原 commit 逐 byte 比對，差異 0；測試檔執行前後 SHA256 相同。沒有修改產品、既有測試、考題或封存原件。

快照各約 1.8 GB，均已刪除。清理後 `df -h /`：總容量 242G、已用 177G、可用 **65G**，與開工時約 65G 同量級；完整實際輸出與時間在 JSON 的 `cleanup`。

尚未證明：

- 在不放寬禁網與讀取界線下，這份沙箱可通過兩版本完整 fingerprint 測試。
- 其他 Node／Codex 版本、其他 harness、實際受測 AI、評分公平性或瀏覽器整合。
- 測試機、正式機、部署與線上資料；本輪沒有碰這些環境。
