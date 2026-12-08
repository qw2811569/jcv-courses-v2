# N64 current-route Cache-Control delta — Claude 獨立靜態複審

- 複審者：Claude Code（claude-opus-5-5），跨模型；未讀 Pi／其他模型報告（`pi-report.md`、`pi-followup-*` 未開）。
- 時間：2026-10-10(Sat) 19:56:10 UTC 定版 SHA。
- 環境：physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`，host `jcv-code-dev`（開發 VM），`shared-context.py check` PASS revision 8，state `a697fa6d…e1b0`。
- 本次未做：沒有跑測試、沒有開瀏覽器、沒有 SSH／遠端、沒有安裝／部署／再派工、沒有讀 secrets、沒有更新 memory、沒有改任何來源檔。唯一寫入就是本檔。
- **結論：STATIC PASS（目前來源版本，沒有阻擋級 finding）。這不是 runtime PASS。** 下面的 Low 項與 §5 驗收 gate 要由主責在真 apply→rollback→reapply 時補證。

## 1. 審查對象與 SHA（來源在審查中途被換掉）

manifest 釘的兩個檔在 2026-10-11 03:54:16 +0800（我讀完第一版之後）被主責改了，所以兩版我都讀了，結論分開寫：

| 檔案 | manifest 釘的 SHA256 | 定版時的 SHA256（本報告結論依據） |
|---|---|---|
| `scripts/imap/staging-current-cache.py` | `d0e077b88dc9068607fe7688f8cc223c2cd21ef1eccfdf2130f68a3c9da68ec0`（141 行） | `557316aba7b11c5746252734c9d9330791aa968c1c3929a5bfe0a7733e5f0b0f`（162 行） |
| `scripts/imap/test-staging-current-cache.py` | `ed39e1a87833d4620d5f70ab7f0782a9ba0014df636123cbe08c2a631db6217c`（6 tests） | `eec037f2c18c398345afe19083f09df54c44ecb47550536378096dcdaa05d3c7`（10 tests） |
| `scripts/imap/staging-nginx-location.conf` | `125192c9…f939a` | 同左，沒變 |
| `scripts/imap/verify-staging.py` | `ffb272c0…4607` | 同左，沒變（HEAD 版是 `d07a8792…ef94`） |
| `.tmp/imap-v32-review/resume4-staging-matrix-resume.py` | `550da95a…66a7` | 同左，沒變 |

- 舊版 `d0e077b8`：沒有阻擋項，但有 F0（rollback 失敗時沒有還原）。新版 `557316ab` 已補上。
- brief 寫的「六本機 transaction tests PASS」只對應舊版 `ed39e1a8`。新版是 10 tests（`eec037f2`），**我沒跑**，PASS 要由主責對新 SHA 重新留證。

為了核對，我額外唯讀看了這些（都不是 secrets，也不是其他模型的意見）：`git show HEAD:` 的 snippet 與 verify-staging、`scripts/imap/staging.py`（metadata 常數）、`staging-admin.py`／`staging-v32-tools.py`／`staging-fixture-admin.py`（lock 路徑）、`staging-bootstrap.sh`、`staging-nginx-server.conf`、`staging-fixtures.conf`、`e2e/run.mjs:89-92`，以及 resume gate 讀的三個 receipt 裡的 `files`／`sourceFiles` 路徑清單。

## 2. 已關閉（靜態證實）

- **C1 BEFORE／AFTER 精確**：`git show HEAD:scripts/imap/staging-nginx-location.conf | sha256sum` = `cab285ab…7f2f85` = `BEFORE`；工作檔 = `125192c9…f939a` = `AFTER`。從工作檔拿掉兩行 header 會得到 BEFORE，而且兩個 anchor 在 BEFORE 裡各只出現 1 次（`index index.html;` 出現 2 次，但 anchor 1 是把 alias 那行一起比，所以不會誤中 releases 那段）。`patch()` 前後都驗 SHA，所以只要多一個 byte 就停（`staging-current-cache.py:68-76`）。
- **C2 修正對症**：e2e `run.mjs:90-92` 檢查 `status.json`、`current/`、`current/data/stocks.json` 三條路徑，而且 response 必須是 200；`current/` 與 stocks 的條件是 `/no-store|no-cache|max-age=0/`。加的值是 `no-store`，所以剛好對上 brief 說的「current/ 與 stocks 每個 case 兩個 FAIL」。e2e source、斷言、timeout 都沒動（resume gate 的 `sourceFiles` 清單裡沒有本次改的 4 個檔，所以 `SOURCE_DRIFT`、`TOOLS_SOURCE_DRIFT`、`STAGING_REVIEW_DRIFT` 都不會被觸發）。
- **C3 nginx 語意正確**：`location = /industry-map/current/` 裡的 `index` 會做 internal redirect（換到另一個 location 重新比對）到 `/industry-map/current/index.html`，200 回應實際上是 regex location 送的，所以 **兩個 location 都要加** header：regex 那個負責 200，exact 那個負責它自己產生的 401／403／404。`add_header` 有個坑：location 裡一寫 `add_header`，就不再繼承外層的 `add_header`。但 repo 的 `staging-nginx-server.conf` 和外層 `location ^~ /industry-map/` 本來就沒有 `add_header`，所以不會弄丟別的 header。`releases/` 不加是合理的，因為 release 內容不可變，e2e 也不檢查它。
- **C4 只會在 staging 上跑**：要求 `euid==0`，而且短 hostname 必須是 `jcv-staging`。metadata 的 name／id `3948745368206475401`／project／zone `projects/646825037125/zones/asia-east1-b`／IP `35.206.219.205` 五個值和 `staging.py:20-21,31,41` 的常數一致。在開發 VM（`jcv-code-dev`）或正式 VM（`jcv-dev`）上會 `STAGING_ONLY` 直接停。
- **C5 lock 一致**：`/opt/jcv-imap-staging/admin.lock` 和 `staging-admin.py:15,148`（PROGRAM）、`staging-v32-tools.py:105`、`staging-fixture-admin.py:63` 是同一把 lock，所以本工具和 release switch／fixtures／tools 的交易會排隊、不會同時改。
- **C6 apply 失敗會還原**（`557316ab:89-108`）：先寫 PREPARED receipt 再動 TARGET。失敗時寫回原始 bytes、reload、再驗 witness。還原本身也失敗就丟 `CACHE_RECOVERY_REQUIRED:<folder>`。如果是 `nginx -t` 失敗，代表新設定根本沒載入，還原後硬碟上的檔和 nginx 正在用的設定一致。連最後一次寫 receipt 失敗也會整筆還原，等於全有或全無。
- **C7 rollback 失敗會還原（新版才有，關閉舊版的 F0）**（`557316ab:112-149`）：rollback 開始前重讀 TARGET（`entry`），失敗就還原成 entry，失敗狀態分成 `ROLLBACK_FAILED_RESTORED`／`ROLLBACK_RECOVERY_REQUIRED`，錯誤訊息都帶 backup folder。新增的 4 個 test 覆蓋了 reload 失敗、neighbor drift、還原也失敗、最後 receipt 寫入失敗。
- **C8 rollback 範圍**：`folder.parent == BASE/'backups'` 是逐字比對路徑，`Path` 不會把 `..` 化簡掉，所以 `…/backups/../backups/x` 或相對路徑都會被拒。名字必須 fullmatch `current-cache-[a-f0-9]{32}`，不能是 symlink。receipt 裡的 backup／target／兩個 SHA 都要對，original.conf 必須是 BEFORE，TARGET 必須是 BEFORE 或 AFTER，否則不碰檔案。
- **C9 receipt 沒有秘密**：witness 只記 P2 MainPID／NRestarts／ActiveState／unit SHA、health 狀態碼、timer、program pointer、status.json SHA。錯誤字串最多帶 `nginx -t` 指令。verify-staging 的 Basic Auth 只放在 request header，不寫進 receipt。

## 3. Finding（目前版本 `557316ab`／`eec037f2`／`ffb272c0`）

沒有 Blocker 或 High。以下都是 Low，可以等驗收時順手補，或寫進 runbook，不阻擋 STATIC PASS。

- **F1 Low｜apply 沒在換檔前重讀 TARGET**（`staging-current-cache.py:81-90`）。TARGET 讀進來之後，中間還要跑一次 witness（要打網路、跑 systemctl），然後才 `atomic(TARGET, planned)`。如果這段時間有人沒拿 lock 就以 root 手動改了 snippet，那次手改會被蓋掉。rollback 已經有重讀（`:120-121`），apply 沒有，兩邊不一致。修法：在 `atomic(TARGET, planned)` 前加 `require(digest(TARGET.read_bytes()) == BEFORE, 'SNIPPET_PREIMAGE_RACE')`。
- **F2 Low｜apply 還原失敗時，receipt 停在 PREPARED**（`:101-102`）。rollback 的同類情況會盡量把狀態寫成 `ROLLBACK_RECOVERY_REQUIRED`（`:137-141`），apply 沒有。結果事後只看 receipt 的人會以為「準備好了、還沒動手」，但其實 TARGET 可能已經被換掉過。錯誤訊息裡有 folder，所以能救，只是 receipt 會誤導。修法：比照 rollback，盡量存一次 `APPLY_RECOVERY_REQUIRED`。
- **F3 Low｜中斷時找不到 backup 路徑**（`:84-90`、`:162`）。folder 只在最後 `print(json.dumps(result))` 時才印出來。如果 ssh 斷線（SIGHUP 會直接殺掉 process，Python 的 `except Exception` 接不到）或按 Ctrl-C（`KeyboardInterrupt` 也不是 `Exception`），TARGET 可能已經換掉但還沒 reload，receipt 停在 PREPARED。rollback 不看 status，所以救得回來，但要先自己 `ls /opt/jcv-imap-staging/backups/current-cache-*` 找路徑。另外，`APPLY_FAILED_RESTORED` 那條路是直接 `raise` 原錯誤，訊息裡沒有 folder（rollback 那邊有包）。修法：mkdir 之後立刻把 folder 印到 stderr；遠端用 `setsid`／`systemd-run` 或 `nohup` 跑，避免被斷線打斷。
- **F4 Low｜沒落盤保證**（`:39-46`、`:86`）。`original.conf` 用 `write_bytes`，沒有 fsync；`atomic()` rename 之後也沒 fsync 目錄。如果剛換完 TARGET 就斷電，ext4 的延遲寫入可能讓 original.conf 變成空檔。不過 rollback 會檢查 `digest(raw)==BEFORE`，所以只會停下來、不會寫錯 bytes，而且 BEFORE 可以從 git HEAD `cab285ab` 重建。另外 `atomic()` 寫暫存檔失敗（例如 ENOSPC，磁碟滿）時，`/etc/nginx/snippets/tmpXXXX` 會留著。檔名沒有 `.conf`，server conf 也是明確 include 單一檔名，所以 nginx 不會讀到它，只是留下垃圾檔。修法：write 後 fsync original.conf、rename 後 fsync 父目錄，失敗時 unlink 暫存檔。
- **F5 Low｜`INSTALLED_CURRENT_CACHE` 不代表 nginx 真的在送這個 header**（`:59-61`、`:92-95`）。`systemctl reload nginx` 只負責送出 reload 訊號，送出就回 0，真正換設定是之後非同步發生的；witness 也沒檢查 HTTP header 或 nginx master 的狀態。所以這個 receipt 只證明「檔案換了、nginx 收到 reload 指令、鄰居沒變」，要靠 §5 的 HTTP 讀回才能證明 header 真的出來了。可以順便在 witness 加 `systemctl show nginx -p MainPID,ActiveState`（但 reload 前後 master PID 應該不變，比對時要注意這點）。
- **F6 Low｜rollback 被鄰居健康狀態卡住**（`:119`）。`witness()` 要求 P2 health 200、timer 是 disabled／inactive，否則丟 `NEIGHBOR_BASELINE`，連 TARGET 都不碰。在 P2 剛好也壞掉的緊急情況下，這支工具就沒辦法撤掉 header。header 本身無害，所以不急，但 runbook 要寫手動退路：拿 `admin.lock`，然後 `install -m 0644 <folder>/original.conf <TARGET>`、`nginx -t`、`systemctl reload nginx`，再補一筆 receipt。
- **F7 Low｜verify-staging 可能靜默略過**（`verify-staging.py:57`）。header 檢查掛在 `for name in manifest['files']` 迴圈裡，如果 release manifest 沒有 `index.html` 或 `data/stocks.json` 這兩個 key，檢查就直接跳過，而 `:66` 抓 stocks 那次又沒驗 header。另外新增的 `/industry-map/current/` GET 會讓 receipt 的 `checks` 多一列，如果下游有比對 check 數量或 receipt 指紋，要一起更新。修法：先 `require` 這兩個 key 存在。
- **F8 Low｜`-I` 可能沒生效**（`:1`）。shebang 的 `-I`（isolated mode，不讀環境變數、不把 script 目錄放進 import 路徑）只有直接執行檔案時才有效。用 `sudo python3 path` 跑會失去隔離，而且 script 所在目錄會被放進 `sys.path`。修法：見 §5 G1。
- **F9 資訊｜測試缺口**：沒有 test 覆蓋 apply 的 `CACHE_RECOVERY_REQUIRED`（連續兩次 reload 失敗）和 `CACHE_RESTORED_RECEIPT_ERROR`；`BACKUP_SCOPE`／`RECEIPT_SCOPE` 拒絕和 `..` 路徑沒測；`test_reload_failure_restores_original` 沒斷言 receipt 是 `APPLY_FAILED_RESTORED`。identity／witness／lock／argv 只能在遠端驗。
- **F10 資訊｜regex location 連 fonts、`packet.json`、`release.json` 都會 `no-store`**，每次載入都要重抓字型。這只是 staging 的效能取捨，不影響正確性，也不影響正式環境。
- **F11 資訊｜snippet 第 1 行註解過期**：寫著「Replace both placeholders…」，但 HEAD 和工作檔裡已經沒有 placeholder 了。另外，live snippet 是不是真的等於 HEAD bytes，靜態沒辦法證明：bootstrap 是從 `/tmp/imap-staging-ops/industry-map-location.conf` 安裝的，repo 裡找不到這個上傳對應。這件事交給 apply 的 `SNIPPET_PREIMAGE` 擋：不相等就在動任何東西之前停下，不會誤改。

## 4. 舊版 `d0e077b8` 的 F0（已由 `557316ab` 關閉）

- **F0 Medium（已關閉）**：舊版 rollback 先寫入 BEFORE 再 reload／witness，中間沒有 try。只要 reload 或 witness 失敗，硬碟上的檔就是 BEFORE，但 nginx 可能還在用 AFTER，receipt 停在 `ROLLING_BACK`，錯誤訊息也沒有 folder。新版 `:124-148` 加上還原成 entry、分類 receipt 狀態、錯誤帶 folder，並由 4 個新 test 覆蓋。我是靜態對照確認關閉，**沒有執行那些 test**。

## 5. 驗收 gate（給主責接下來的 runtime 流程；全部做到才算 runtime PASS）

- **G1 上傳的工具要驗身分**：在 staging 上先對工具算 `sha256sum`，必須等於當下定版的 SHA（現在是 `557316ab…`；再改就要重新複審）。檔案放在 root-owned 的目錄，用 `sudo /usr/bin/python3 -I <path> apply` 跑，不要放在可寫的 `/tmp` 子目錄、也不要用 `sudo python3 path`。
- **G2 每一步都要從 HTTP 讀回**，因為工具的 receipt 不證明 header 真的有送出（F5）。用已固定的 auth／cert，不能把帳密寫進 log。
  - apply 後：`/industry-map/current/`、`current/index.html`、`current/data/stocks.json` 的 `Cache-Control` 都必須是 `no-store`，`status.json` 仍是 `no-store`，`releases/<id>/` 沒有這個 header。
  - rollback 後：current 那幾條必須**沒有**這個 header，status.json 仍是 `no-store`，而且 TARGET 的 sha 必須是 `cab285ab…`。注意：新版 `verify-staging.py` 在 rollback 後一定會 FAIL `CURRENT_ENTRY_CACHE_MISMATCH`，所以 rollback 這一步要用負向 probe，或記錄「預期中的 FAIL」，不能拿它當 PASS 證據。
  - reapply 後：重複 apply 後的檢查，TARGET sha 必須是 `125192c9…`。
- **G3 留下 3 筆 receipt 並核對狀態**：apply-1 `INSTALLED_CURRENT_CACHE`、它的 rollback `ROLLED_BACK_CURRENT_CACHE`（含 `rollbackEntrySha256 = AFTER`）、apply-2 `INSTALLED_CURRENT_CACHE`。每一筆的 before／after witness 都要相等，program pointer 和 status.json SHA 不能變。
- **G4 矩陣重跑**：reapply 之後重跑完整的 current early 30×2，再 switch 到 full 跑 30×2。兩邊都要 `fail=0`、`repeatability=PASS`、兩次 run 指紋一致；`cache./industry-map/current/` 和 `cache./industry-map/current/data/stocks.json` 的值要是 `no-store`；e2e source 的 SHA 要跟 `.tmp/imap-v32-resume2-local-full/receipt.json` 的 `sourceFiles` 一致。
- **G5 收尾檢查**：最後跑 `verify-staging.py`，要拿到 PASS（含新增的兩個 cache 斷言）。native-final 的 P2、P2 health、timer disabled／inactive、oldEarlyFiles 要跟 before 一致，pointer 要停在 full，replay helper SHA 不變，然後跑回歸。正式主機全程不碰。
- **G6 中斷時的處理**：如果 apply／rollback 中途斷掉，先 `ls /opt/jcv-imap-staging/backups/current-cache-*` 找出這次的 folder，再用 rollback 收回（它接受 PREPARED／ROLLING_BACK 狀態）。不要手動 `cp` 蓋檔，除非遇到 F6 的情況，而且要拿 lock、照 runbook 做。

## 6. 範圍聲明

- 只審 N64 新增／改動的檔。N63（resume4／helper 的歷史 context log、兩個不採認的 JSON 遺失）依指示沒有重開。resume4 只用來確認 gate 會不會被本次改動觸發：不會；另外它的 `http-final`（`:81`）在 apply 之前一定會因新斷言 FAIL，所以它不能原樣重跑，要接在 G1–G3 之後。
- 我沒有回滾或修改任何人的檔；工作樹不是我獨佔的。
