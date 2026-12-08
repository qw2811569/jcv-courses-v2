# P4 維護手冊：Mac mini（M4／16GB）能跑哪些檢查，重的交 MacBook CI

本頁給 11/30 之後只做維護的人（本人 2026-11-25 指示）。只寫「哪些指令在 16GB 內跑得動」，不改任何程式或 workflow。
量測日期 2026-11-25；量測機器是**開發機（x86，AMD EPYC 7B12，12 vCPU／32 GiB，Linux，Node v24.13.1）**，**不是 Mac**。表裡 Mac 欄是推估，不是實測。
2026-11-26 補：開發機停機後，在 Mac mini（macOS 26.6，Node v24.13.1）實跑了 `npm test`、`npm run test:games:ui` 與 `npm run test:imap`，結果見「Mac mini 實測（2026-11-26）」。重點：`test:imap` 在 macOS 上要先補兩樣環境（Homebrew `flock`、不含 symlink 的 `TMPDIR`），補好後 1907 個過 1906 個、約 4 分鐘；剩下 1 個是只支援 Linux 的斷網檢查，在 Mac 上一定紅，不是程式壞掉。

## 一句話版

- 平常維護跑 `npm test`、`npm run verify:build` 就夠，記憶體都不到 0.5 GiB，加起來不到 20 秒；改到遊戲畫面再加 `npm run test:games:ui`（約 1.5 分鐘，峰值也不到 0.4 GiB）。
- **`npm run test:imap`（產業地圖全套 1907 個測試）以 Linux CI 的結果為準**：開發機實測整組記憶體峰值 6.9～7.95 GiB（兩次），是 16GB 機器一半的量。Mac mini 補好 `flock` 與 `TMPDIR` 後可以跑（2026-11-26 實測約 4 分鐘、1906/1907 過，見「Mac mini 實測」），適合當改程式時的快速回饋，但 Mac 上斷網檢查那 1 個一定紅、整組記憶體也沒量，所以**驗收要看 Linux CI 在同一個 commit 上真的跑完全套並通過**（CI 會跳過，見「交 CI 實際指哪裡」）。
- `npm run check:all` 本身不重（1 分鐘、不到 1 GiB），但它**結果一定是紅的**（已知 18 個紅燈）而且**會改寫兩個已提交的檔案**，跑完要還原，不能 commit。
- 排程、部署、正式機操作都不在 Mac mini 上做（排程放正式機）。

## 「交 CI」實際指哪裡

「MacBook CI」是本人 2026-11-25 指定的目標說法，**repo 的 workflow 目前沒有 MacBook runner**。現況（`.github/workflows/p4-ci.yml`、`imap-market-migration.yml`）：

- PR 進 `migration/standalone-20261007` 會觸發 `P4 lightweight CI`，裡面的 `npm run test:imap` 已經在跑；也可手動 `workflow_dispatch`（`runner` 選 `self-hosted` 或 `hosted`）。
- runner 的選法（`p4-ci.yml` 的 `runs-on`，依序判斷）：fork 來的 PR 一律用 GitHub hosted `ubuntu-24.04`；手動 `workflow_dispatch` 照輸入的 `runner` 選；其他情況看 repo 變數 `CI_HOSTED_AVAILABLE`，`true` 用 hosted（job timeout 25 分），否則用自架，workflow 要求的標籤是 `["self-hosted","jcv-ci-1","p4"]`（30 分）。目前接這些 job 的自架 runner 是 `jcv-mac-ci-jcv-courses`，它在 GitHub 上另外帶 `Linux`、`ARM64` 標籤（runner 本身的標籤，不是 workflow 的派送條件）。
- `test:imap` 那條 job（`imap-tests`）**只在 PR 改到產業地圖相關路徑時才跑**：`industry-map/`、`industry-map-rotation/`、`scripts/imap/`、`scripts/ci/`、`p4-ci.yml`、`package.json`（`p4-ci.yml` 的「Detect IMAP changes」）。沒改到就顯示 skipped，**skipped 不是通過**。要強制跑全套，用 `workflow_dispatch` 手動觸發。
- 注意 PR 觸發的 run 測的是 GitHub 把 PR 暫時合進 base 的合併提交，不是分支 head 本身，所以日誌裡 checkout 的 SHA 跟 PR head 不同是正常的。要驗分支上某個確切 SHA，用 `workflow_dispatch` 選該分支手動跑，核對 run 的 head SHA 就是要驗的那個。
- 所以本頁寫「交 CI」＝「開 PR 讓上面這條 workflow 去跑，確認最新 head 那次 run 的 `imap-tests` 是成功、不是 skipped；要驗確切 SHA 就照上一條手動跑」；要把 runner 換成 MacBook，是之後要另外落實的前提，不是現況。
- 本次沒有驗證這些 runner 的記憶體規格，也沒有驗證 7～8 GiB 的峰值放不放得進 hosted runner；`test:imap` 在開發機上要 14.6～18 分，都在上面的 timeout 內，但那是在高負載機器上量的，只能當參考。

## 量測方法

- 每條指令各跑 1 次（`test:imap` 因為第 1 次有一個測試逾時，多跑了第 2 次，兩次都列）。一次一條，不並行。
- 整組記憶體峰值：用 `systemd-run --user --scope -p MemoryAccounting=yes` 把指令放進一個獨立 cgroup（Linux 的資源計量群組），指令結束後讀 `memory.peak`。這個數字包含所有子行程與檔案快取，是「整組」峰值。
- 交叉核對：每 0.2 秒把 cgroup 內所有行程的 `VmRSS` 加總取最大值（`rsssum`）。共用的函式庫記憶體會被重複計算，所以通常比 cgroup 峰值大，可當保守上界。
- `/usr/bin/time -v` 的「最大常駐記憶體」只算**最大單一行程**，單獨看會嚴重低估（`test:imap` 單一行程只有 1.7～1.8 GiB，整組卻有 7～8 GiB），所以表裡主要看 cgroup 峰值。
- 量測當下開發機同時有別票的 agent 與測試在跑，負載（loadavg，1 分鐘）開跑前在 7～25 之間、跑 `test:imap` 期間最高約 36（12 vCPU），**牆鐘時間比乾淨機器偏慢**；記憶體峰值受影響較小。各次開跑前的 loadavg 見表。
- Mac 上沒有 GNU `time -v`；用 `/usr/bin/time -l`（單位是 bytes 的 `maximum resident set size`），整組峰值可用「活動監視器」或 `ps -o rss` 取樣。

## 量測結果

| 指令 | 整組峰值（cgroup）| 保守上界（rsssum）| 最大單一行程 | 牆鐘 | exit | 開跑前 loadavg | 16GB 判定 |
|---|---|---|---|---|---|---|---|
| `npm run check:frozen` | 51 MiB | 7 MiB | 72 MiB | 0.25 s | 0 | 9.8 | 可跑 |
| `npm run verify:build` | 391 MiB | 481 MiB | 387 MiB | 1.6 s | 0 | 7.2 | 可跑 |
| `npm run test:games` | 222 MiB | 330 MiB | 201 MiB | 15.0 s | 0 | 9.8 | 可跑 |
| `npm test`（= test:games + check:frozen） | 244 MiB | 453 MiB | 202 MiB | 16.7 s | 0 | 10.9 | 可跑 |
| `npm run test:games:ui`（Playwright Chromium，一次一條） | 383 MiB | 1276 MiB | 192 MiB | 90.1 s | 0 | 8.7 | 可跑（要先裝 Chromium） |
| `npm run check:all`（49 步） | 894 MiB | 1902 MiB | 324 MiB | 63.6 s | 1（預期，見下） | 23.5 | 可跑，但結果是紅的、會改檔 |
| `npm run test:imap` 第 1 次 | 7090 MiB（6.9 GiB）| 7639 MiB | 1844 MiB | 18 m 06.6 s | 1 | 7.2 | 交 CI |
| `npm run test:imap` 第 2 次 | 8137 MiB（7.95 GiB）| 8534 MiB（8.33 GiB）| 1728 MiB | 14 m 34.4 s | 0 | 15.5 | 交 CI |
| （補充）單一測試檔 `rotation-restart.test.mjs` | 971 MiB | 967 MiB | 982 MiB | 7.3 s | 0 | 18.2 | 可跑 |

細節：

- `test:imap` 第 1 次 1907 個測試過 1906、失敗 1 個：`U8 real SIGKILL at prepared/switched/…`，錯誤是 `AbortError: The operation was aborted`，也就是它自己的 timeout，這個測試花了 492 秒。第 2 次 1907 個全過。同一個測試檔單獨跑只要 7 秒、也過，所以這次紅燈判斷是整機負載太高造成逾時（這次跑完時的 15 分鐘平均 loadavg 是 23.1，開跑前只有 7.2，所以中間升高了），不是程式壞了；但這代表**在吃緊的機器上跑全套會看到假紅燈**，這是它該交 CI 的另一個理由。
- `check:all` 的 exit 1 是預期的：49 步裡紅 20 個。其中 18 個就是 `migration/claude-p4-result.md` §4 記的已知紅燈（不重抄清單）；另外 2 個（`check-tracked-validation-assets`、`check-run-all-wiring-mutation`）是**連帶紅**：第 1 步會改寫已提交的 `分享教材/source-manifest.json`，這兩個檢查要求「已提交內容等於跑檢查時的檔案」，於是同一輪裡一起變紅。把檔案還原後單獨跑這兩個都是 PASS。所以看到「20 紅」是正常，不是新壞掉。要看有沒有新紅，就比對紅燈步驟名稱是否仍是那 18＋2。
- `test:games:ui` 的 `cgroup` 峰值（383 MiB）比 `rsssum`（1276 MiB）小很多，是因為 Chromium 多個行程共用同一份程式碼，`rsssum` 重複計算。16GB 內實際用量看 cgroup 欄。

## Mac mini 實測（2026-11-26）

在 Mac mini 的 worktree 裡用 `npm ci --ignore-scripts` 裝好依賴，Node v24.13.1（nvm），一次跑一條。`/usr/bin/time -l` 的 `maximum resident set size` 只算最大單一行程（見「量測方法」），所以不能跟上表的 cgroup 整組峰值直接比。

| 指令 | 結果 | 牆鐘 | 最大單一行程 |
|---|---|---|---|
| `npm test` | 64＋11 個全過，`check:frozen` 105 檔，exit 0 | 16.3 s | 220 MiB |
| `npm run test:games:ui`（Playwright Chromium 147） | 13 個全過，exit 0 | 79.2 s | 213 MiB |
| `npm run test:imap`（什麼都沒補） | 1907 個裡 505 個失敗，exit 1 | 未計時 | 未量 |
| `npm run test:imap`（只補 `TMPDIR`） | 1907 個裡 250 個失敗，exit 1 | 165.5 s（大量測試提早失敗，不能當全套時間） | 1.44 GiB |
| `npm run test:imap`（補 `TMPDIR`＋Homebrew `flock` 0.4.0） | 1907 個裡 1906 過、1 個失敗（斷網檢查），exit 1 | 246.3 s | 1.79 GiB |

`test:imap` 在 macOS 失敗的三個原因，都是環境差異：

1. **暫存目錄是 symlink（捷徑）**：macOS 的 `os.tmpdir()` 在 `/var/folders/...`，而 `/var` 本身是指向 `/private/var` 的 symlink。產業地圖程式為了安全會拒絕 symlink 路徑，所以報 `Error: symlink_rejected`、`Symlinked root ancestor`。把 `TMPDIR` 設成不含 symlink 的真實路徑後，失敗數從 505 降到 250。
2. **macOS 沒有 `flock` 指令**：`industry-map/pipeline/run-lock.mjs` 會啟動外部的 `flock`（帶 `--nonblock` 或 `--wait`，再加 `--conflict-exit-code 75`）做檔案鎖。macOS 預設沒有，啟動失敗就報 `IMAP_LOCK_UNAVAILABLE: flock unavailable`。`brew install flock`（discoteq 版 0.4.0）有這些參數，裝好後這類失敗全部消失。注意 `IMAP_LOCK_UNAVAILABLE` 還有兩種意思：`invalid lock wait`（呼叫端給的 `waitSeconds` 不合法）和 `lock handshake failed`（鎖握手失敗），要看冒號後面的訊息，不要一律當成「沒裝 flock」。另外，`flock` 有啟動但在握手前就結束（例如參數不認得），報的是呼叫端指定的忙碌代碼（例如 `IMAP_RUN_BUSY`），不是 `IMAP_LOCK_UNAVAILABLE`。
3. **斷網檢查只支援 Linux**：`industry-map/ledger/deny-network.py` 用 Linux seccomp（核心層的系統呼叫過濾）擋網路，只認 `x86_64`、`aarch64`。macOS 回報 `arm64`，所以 `ledger/ledger.test.mjs` 的「no-network process runs complete reconciliation」報 `KeyError: 'arm64'`。這個補不了，只能在 Linux 驗。

結論：Mac mini 上 `npm test`、`test:games:ui` 都能跑，而且很輕；`test:imap` 補好環境後也能當快速回饋，但驗收仍看 Linux CI（目前的自架 runner `jcv-mac-ci-jcv-courses`，GitHub 上的標籤是 Linux、ARM64）。

## 判定規則

1. **整組峰值 > 8 GiB（本頁的 GB 一律指 GiB，1 GiB＝1024 MiB），或需要 Chromium 多分頁／多瀏覽器並行 → 交 CI。** 理由：Mac mini 16GB 是統一記憶體，macOS 本身與其他 app 先佔掉約 4～6 GB（估計值，沒在 Mac 上量），單一任務安全可用大約 8～10 GB；超過 8 GiB 就會開始 swap（用硬碟頂記憶體），測試會變得極慢，還可能因逾時出假紅燈（上面 U8 就是例子）。Chromium 每多開一個分頁／瀏覽器行程就多數百 MB，並行時會線性往上加，所以並行的一律交 CI。
2. **峰值 4～8 GB，或牆鐘超過 10 分鐘 → 勉強**：只在 Mac 上沒別的 app 時才跑，且優先改成只跑相關測試檔。`test:imap` 兩次實測是 6.9 與 7.95 GiB（保守上界 8.33 GiB），貼著 8 GiB 線，開發機牆鐘 15～18 分鐘，兩項都落在這一格或邊緣，所以驗收保守以 CI 為準；Mac mini 實測只要約 4 分鐘（記憶體整組沒量），可在沒開別的 app 時當快速回饋。其他指令都在「可跑」。
3. **峰值 < 4 GB 且 < 10 分鐘 → 可跑。**
4. Mac M4 的記憶體是推估：峰值預期與上表同量級（Node 的記憶體用量與 CPU 架構關係不大；Chromium 在 macOS 通常略大一些，保守抓上表的 1.0～1.3 倍）；但 Mac mini 只量了最大單一行程（`test:imap` 1.79 GiB），整組峰值仍不知道，不能據此說 Mac 上更好或更差。牆鐘時間 2026-11-26 已在 Mac mini 量過 `npm test`、`test:games:ui`、`test:imap`（見「Mac mini 實測」），都比開發機快或持平（`test:imap` 246.3 秒）；整組記憶體峰值仍是推估。

## 常見維護情境：各跑哪些

| 情境 | 在 Mac mini 跑 | 交 CI／不要在 Mac 跑 |
|---|---|---|
| 改課程文字（教案、簡報、學員教材） | `npm run verify:build`；再跑 `npm run check:all`，**只比對紅燈步驟名稱是否仍是已知的 18＋2**，跑完只還原那兩個檔（見「`check:all` 跑完一定要還原」）；**先確認自己沒有改到那兩個檔，有就別跑 `check:all`，改用 `verify:build`**；`npm test` | 要看版面的視覺回歸交 CI |
| 改遊戲（pen-game／929 server 與前端） | `npm run test:games`；碰到畫面再加 `npm run test:games:ui`（一次一條，不要同時開別的瀏覽器工作） | 部署不在這裡做 |
| 改產業地圖程式（`industry-map/`、`industry-map-rotation/`） | 只跑改到的測試檔：`node --import ./lecture/新手投資講座/industry-map/test/shard-preload.mjs --test <改到的 .test.mjs>`（單檔實測 1 GiB 以內、數秒到數十秒）。注意：加了 `shard-preload.mjs` 只會跑該檔的**第 0 片**；`industry-map/test/shard-config.mjs` 的 `SHARDED` 列出的大檔被拆成 2～4 片，其餘片是旁邊的 `<檔名>.shard<k>of<n>.test.mjs`，要完整跑就把那幾片一起列進 `--test`，並加 `--test-concurrency=1` 讓它們一次跑一個（不加的話 Node 會同時跑多個檔，記憶體會疊加，不能用單檔數字估）。不在 `SHARDED` 裡的檔案沒有分片，直接跑就是完整的。Mac 上先補好 `flock` 與 `TMPDIR`（見「Mac 上要先備好的環境」） | 驗收：`npm run test:imap` 全套以 Linux CI 為準，確認 `imap-tests` 成功而不是 skipped |
| 凍結輸入更新（`frozen-inputs/`） | `npm run check:frozen`（0.25 秒）＋ `npm test`；規則見 repo 根目錄 `CLAUDE.md`「研究輸入」 | — |

## `check:all` 跑完一定要還原

第 1 步會改寫 `lecture/新手投資講座/分享教材/after-class.html` 與 `source-manifest.json`（原設計，詳見 `migration/claude-p4-result.md` §5）。跑完用 `git status` 看，再用 `git checkout -- <那兩個檔>` 還原，**不得 commit**。若不想動到工作樹，用 `npm run verify:build`（隔離輸出目錄）。

## 已知紅燈

`check:all` 的 18 個已知紅燈與原因：見 `migration/claude-p4-result.md` §4，不在這裡重抄。注意該節 18 紅裡有 2 個是環境缺 `pypdf`（見下），在裝好 `pypdf` 的機器上會少紅；另有 2 個連帶紅（上面「細節」）不在那 18 個裡。

要判斷這一輪是否多了新的失敗，用 `npm run check:all:baseline`。它照樣跑 `check:all` 的步驟，也會改寫上節的兩個檔案，跑完一樣要還原。差別在於它會讀 `lecture/新手投資講座/checks/known-red-baseline.json`（已知紅燈清單）；一般的 `npm run check:all` 不讀這份清單。

看最後的摘要：

- **已知紅**：步驟在清單裡，且本次失敗的 `sha256` 指紋和清單相同。指紋由步驟結束碼和整理過的輸出算出；已知紅仍然是失敗的步驟。
- **`NEW`**：步驟失敗，但清單裡沒有這一步。**`CHANGED`**：清單裡有這一步，但失敗指紋不同，即使 `needle`（原本錯誤的關鍵句）還在，也算失敗。
- **`GREEN`**：清單裡的步驟這次有跑且通過。不曾執行的步驟不列入這四類。

完成比較時，結束碼 `0` 表示沒有 `NEW` 或 `CHANGED`，不代表全過；`1` 表示至少有一筆 `NEW` 或 `CHANGED`。如果在比較前就出錯（例如改寫鎖被佔用），也可能以 `1` 結束；這時沒有比較結果，要看錯誤輸出。結束碼 `2` 表示 `--baseline` 參數無效，或基準檔讀不到、格式不符，會在跑檢查前停止。

程式只讀基準檔，不會自動更新，也沒有檢查誰能編輯這份檔案。依基準檔內的說明手動維護：看到 `GREEN` 就刪除對應項目；看到 `CHANGED`，先確認是刻意改動造成的，才把報告的「現在 sha256」填回該項。不要為了讓結果變綠就把 `NEW` 加進清單。

## 不是測試、禁止在維護機跑

- `npm run imap:preview`、`npm run imap:live`：兩者都會讀 FinMind 憑證、打真實資料源，可能扣共用額度（`--preview` 只是不正式發布，不是離線）。驗證產業地圖一律用 `test:imap`（離線 fixture）。
- `deploy-*.sh`（`lecture/新手投資講座/stock-game-929/deploy/deploy-vm.sh`、`deploy-v2-vm.sh`）：預設目標是正式機 `jcv-dev`，部署由維運（O1）整合，維護機不執行。
- 排程（timer／cron）、SSH 正式機：排程放正式機，Mac mini 不開。
- 不讀、不複製、不 commit 秘密（`HOST_TOKEN`、`PRESENTER_INVITE`、`/etc/*.env`、FinMind 憑證）。

## Mac 上要先備好的環境

| 缺什麼 | 哪裡會用到 | 怎麼補 |
|---|---|---|
| Node ≥ 22（CI 用 24；本次量測用 v24.13.1） | 全部 | 裝 Node 22 或 24。2026-11-26 這台 Mac mini 的預設 `node`（`/usr/local/bin/node`）是 v15，太舊；nvm 裡已有 v24.13.1，跑之前先 `source ~/.nvm/nvm.sh && nvm use 24` |
| 不含 symlink 的 `TMPDIR` | `test:imap` 與單檔 imap 測試 | `mkdir -p /private/tmp/p4-imap-tmp && export TMPDIR=/private/tmp/p4-imap-tmp`（見「Mac mini 實測」第 1 點） |
| `flock` 指令 | 產業地圖的檔案鎖測試 | `brew install flock`，確認 `/opt/homebrew/bin` 在 PATH 上（見「Mac mini 實測」第 2 點） |
| Linux seccomp | 斷網檢查那 1 個測試 | macOS 補不了，交 Linux CI（見「Mac mini 實測」第 3 點） |
| `npm ci --ignore-scripts` | `test:imap` 與單檔 imap 測試必須（缺 `ajv` 等依賴）；`npm test`、`check:frozen`、`test:games` 沒有 `node_modules` 也能跑（見 `CLAUDE.md`「工作樹測試」），但 `test:games:ui`、`check:all` 要 Playwright | 在 repo／worktree 內執行，不要在別的目錄跑；不要動別的 checkout |
| Playwright Chromium | `test:games:ui`、`check:all` 的版面步驟、`test:imap` 的 Chromium 檢查 | `npm run install:browsers`（或 `npx --no-install playwright install chromium`，約 112 MiB 的 headless shell）；已有 Chrome 時設 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`（部分舊腳本預設找 `/Applications/Google Chrome.app/...`） |
| Python 套件 `pypdf` | `check:all` 的 `check-outreach-facts.mjs`（與連帶的 `check-current-course-sync.mjs`）；缺它會多 2 個環境紅燈 | `/usr/bin/python3 -m pip install pypdf`（該腳本在 macOS 會先試 `/usr/bin/python3`，再試 PATH 上的 `python3`）。開發機本次量測時也沒有裝，所以上表 `check:all` 的 20 紅包含這 2 個 |
| `git`、`gh` | 還原檔案、看 CI 結果 | 照常 |

## 還沒證明的

- 有幾個數字是當下在終端看到、沒存成原始檔：各次開跑前的 loadavg（取自 `measure` 腳本的終端輸出）、跑 `test:imap` 期間觀察到的 loadavg 最高約 36、Chromium headless shell 約 112 MiB（安裝訊息）、「還原後單獨跑那兩個連帶紅的檢查都 PASS」。其餘表內數字都有原始 `time -v`／cgroup／取樣檔。
- Mac M4 的整組記憶體峰值仍沒量：2026-11-26 已在 Mac mini 用 `/usr/bin/time -l` 實跑 `npm test`、`npm run test:games:ui`、`npm run test:imap`（見「Mac mini 實測」），但 `time -l` 只量最大單一行程，不是整組。`test:imap` 在 Mac 上跑完沒有當機，但整組用了多少記憶體不知道。
- 開發機負載偏高（見上），牆鐘時間偏慢；乾淨機器上 `test:imap` 可能更快，但記憶體峰值預期變化不大。
- MacBook CI 本身的規格與是否能跑完 `test:imap` 沒在這份量測內驗證。
