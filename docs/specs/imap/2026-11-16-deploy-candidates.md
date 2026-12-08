三包已離線組好：C09 限定包 tar SHA256 `52d0d66271f1abc453d31593c5f7df2980ac385cbb72f0ae5eea116c9c9f0ec7`、主線帳本暫定包 `40dc1be1dcee2fb0fc8850bcccd5ae31fa9749a116a4469286d5c757c2410a33`、監看暫定包 `2a3f93211d5df5aa471ccf6aef45d2a77d1204416ff89e6a0790eac50c4744c0`；帳本與監看包須待 JC-58 合併後從新主線重打。
本人不必另行操作或重複核准：Assistant 11/16 補充已核准三項部署，由 t2d 統一接續送維運，本任務只交離線候選與證據，不部署。

## 交付狀態與原件

SHA256 是內容指紋；manifest 是記錄每一檔路徑、大小與指紋的封閉清單。表內檔數不含 manifest 本身；兩個程式包另各保留原包兩個 npm symlink，監看包沒有 symlink。

所有 tar、原始 manifest、解包目錄、測試原始輸出及完整差集都在：
`/home/chenkuichen/.local/share/shepherdr/worktrees/jcv-courses/task-57-c09-sha/.tmp/candidates/`。
Assistant 須連同該目錄搬到穩定位置交維運；本提交只含本文件與兩支離線腳本，沒有封包或 manifest 原檔。

| 包 | tar 相對路徑 | tar bytes | manifest SHA256 | manifest 檔數 | 可用界線 |
| --- | --- | ---: | --- | ---: | --- |
| C09 限定 | `c09/code.tar` | 21299200 | `34775f0857c1f77c99f2a99b1e7a17453a4533b0fe2946a2caac17502247a601` | 1368 | 限定候選已完成，未安裝 |
| 主線帳本 | `mainline-ledger/code.tar` | 21544960 | `6c81fd9559d193d07834f1152f0695ffa6569ab6b195fdcc188f7f108e78adb4` | 1393 | **暫定，JC-58 後重打** |
| 監看 | `monitor/program.tar` | 2058240 | `0b43762c1cc1ac57096b43b2ef3c98b6d75f184673a0bc2130f6f3409cf418d5` | 563 | **暫定，JC-58 後重打；sender disabled** |

環境：physical cwd 為本 JC-57 worktree，repo 是 P4 `qw2811569/jcv-courses`，host 為 `jcv-code-dev.asia-east1-b.c.serious-courage-498515-g0.internal`。已讀共用頁 revision 139；`shared-context.py check` 因 sandbox 無法寫 `.shared-context.lock` 而 exit 3，沒有 PASS，不據此做 VM／GCP／部署操作。沒有 SSH、遠端指令、正式／測試／CI 主機連線、外部資料源、憑證讀取或真通知。

正式原件只讀自 brief 指定 `~/.local/share/jcv-imap-v351-20261029/pipeline-code-r2.tar`，先核指紋後才複製為 `original-7322426.tar` 並解包。tar SHA `7ac2b61667b36be241ae4e14e2e7503c12a8d74a496e106fbc8cb236a5365291`、manifest SHA `dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78` 均符合 brief，1366/1366 檔大小及內容符合清單，兩個指定 symlink 一致。原件未改。

## 包 1：C09 限定修補

基準 commit `7322426749e678205681b244a00ddad599c0d286`，修補來源 `84eaa67d6fe5e68819807833fcb609c5b6d31af8`。manifest 的 `sourceCommit` 保留原基準，另以 `c09Backport` 與 `source-metadata/candidate-source.json` 明記混合來源，沒有以單一主線 commit 冒充這個 backport。

只在候選副本新增 selector `pipeline/market-lineage.mjs`，其 bytes 與 `84eaa67` 相同；原包 `pipeline/run-live.mjs` 只做五處接線：匯入 `admissionLineage`、宣告 `fullAdmissionLineage=fullMarketLineage`、full admission 前選取、admit 改傳選取結果、ingest 改傳選取結果。原 fullMarketBaseline、early immediate lineage、saved baseline／fullMarketLineage 保持原 bytes。完整局部 diff 在 `c09/run-live.diff`；核對腳本會獨立重建這五處並逐 byte 比對。

以下是原包到限定包的**全部差集**；`IMAP/` 在本文完整映射為 `lecture/新手投資講座/industry-map/`，不是另一個目錄。

| 路徑 | 差異 | 原 SHA256 | 候選 SHA256 |
| --- | --- | --- | --- |
| `bundle-manifest.json` | 改變 | `dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78` | `34775f0857c1f77c99f2a99b1e7a17453a4533b0fe2946a2caac17502247a601` |
| `IMAP/pipeline/market-lineage.mjs` | 新增 | `不存在` | `ed25fd361294f1936d8a2786072419ff54d3f607a8d6afd3a71975cc16e24f5a` |
| `IMAP/pipeline/run-live.mjs` | 改變 | `4ca77351257b042175066cdafd5d7defb8737652434fb1ae97e3f2833220f105` | `ee75d19af3bf3bdb108af32d61542408b767fa7f08503ce25327dff8b18e7fe9` |
| `source-metadata/candidate-source.json` | 新增 | `不存在` | `012f14cc52ccc5aaa0e8880d72c368393e3b6663eab1d0ad31269ed56e926f46` |

共新增 2 檔、改變 2 檔、移除 0 檔，當中程式只有指定兩檔。所有其他原包 bytes、依賴、unit／timer、wrapper、判斷、日曆、renderer、selector 及網站設定一致。全候選第一方內容掃描 `captureAdoption|ledgerSidecar|prediction-ledger` 為 0 命中，也沒有 `ledger/`。

Assistant 轉述維運的入口故障不加入本限定包：原包 `ops/run-production.sh:6` 先 `cd /opt/jcv-imap/current`，`:16` 用相對路徑啟動 run-live，`:19` 的 watchdog 也用相對路徑。因此依本次維運確認，此主 wrapper 不受絕對 symlink 入口判斷問題影響；本任務未重新讀回正式 wrapper，部署前現場一致性仍由維運核對。

### 候選 tar 原件測試

從 `c09/code.tar` 重新解到 `c09/qa/`，先核 1368/1368 個 manifest 檔案，再疊 `84eaa67` 的原測試、`test/gdata03-native-fixtures.mjs` 與 `test/fixtures/gdata03-prod/`。只在 QA 補 `stop-detail.mjs`／`stop-checks.mjs` 作診斷投影（未替換 candidate 的 core／producer），及一份原包缺的 retired judgment，支援原測試的 expiry 案例。上述支援均不在 production tar；清單與 SHA 在 `c09/qa-overlay.json`、`qa-retired-judgments.json`。

原測試原樣首跑 **8 pass／2 fail**：C09 舊 STOP／新 PASS 與六個壞鏈負件全過；C11 原本仍拋 `G-DATA-03`，但舊程式沒有 JC-52 的 `affectedStockCodes`，所以診斷 metadata 斷言不相容；另一失敗是缺 retired judgment。保留 `gdata03-unmodified.log`。只把測試支援的該欄預期改成 null（diff 與前後 SHA 在 `test-diagnostic-adaptation.*`），未改 C09／C11 predicate 或官方原件；補 retired judgment 前的 9 pass／1 fail 也保留於 `gdata03-final.log`。

完成補件後實跑：

```bash
node --test --test-isolation=none .tmp/candidates/c09/qa/lecture/新手投資講座/industry-map/pipeline/gdata03-prod.test.mjs
```

`c09/gdata03-complete.log`：**10 pass／0 fail／0 skip，exit 0**。同一官方 raw／baseline 先重現 C09 `market baseline lineage invalid` STOP，再以候選 selector 選到 2026-10-27 而 PASS，保留 6825 price-exception；saved consumer 仍驗立即前版，衍生 retry 不冒充歷史原件。11/14 季報仍缺 6781／2327／2883，C11 保持 STOP；10/30 完整季報正件仍過。測試禁止真 fetch。這是 component 原件重現，沒有完整歷史 inputs／正式 full／發布證明。

## 包 2：主線帳本暫定候選

來源 `4c98f3a2defe9b652a281ae5484b23968e1825fa`。下列兩條均實跑 exit 0，完整收據在 `ancestry.json`：

```bash
git merge-base --is-ancestor 84eaa67 4c98f3a
git merge-base --is-ancestor dc18af9 4c98f3a
```

依 `migration/p4-release-readiness.md:280` 的封包閉包要求，沿 `scripts/imap/build-v3-release-bundle.py` 的替換策略、封閉 manifest 與確定性 tar 方法組包。原工具對本次指定原包會回 `unaccepted template identity`，且未涵蓋 ledger，所以本任務以離線腳本固定原件 SHA、補 ledger 閉包，沒有修改原工具或任何部署 gate。早期 `.tmp/candidates/build-v3-offline.py` 的補充 diff 也保留；最終可重跑入口是下節的已提交腳本。

完整包含 ledger 程式、config／measurement approval、兩個 ledger unit 範本、全部所需 lib／schema、已採用的 2026 日曆與新版 run-live。109 個第一方 runtime／schema／ledger blobs 逐檔符合來源 commit；208 條字面相對 import 有檔可對。1366 原包中的全部 1255 個依賴檔，以及 runtime package／lock bytes 保留；未執行 npm install。2027 尚是提案，本包不採用、不續期判斷，也不把效期改綠。

舊包原件找到於維運工作樹 `.tmp/ops11-release-4330349/program.tar`，只讀複製為 `old-ledger-51baaa55.tar`；tar SHA `51baaa55fb782ca3d5e53fbef35a671fe6fa9c1e26a0794a7c39a8ac38255bb0`，manifest SHA `b3e8838425542c544a6f36751aa37ef8f57d7d5feb295c4c876b28c0f61df677`，來源 `43303490175a6f33727d6f8b886aea42bc1aef63`，1385/1385 檔核符。它缺 C09 與 dc18af9；不再把舊 tar 當新帳本包。

### 完整差集

以下兩個比較都包含 manifest／metadata：包 1 → 包 2 為新增 26、改變 22、移除 1；舊帳本 → 包 2 為新增 8、改變 23、移除 0。表列兩差集的聯集，`相同` 表示該比較無變更。完整雙側 SHA256 CSV 在 `audit/c09-to-mainline.csv` 與 `audit/oldLedger-to-mainline.csv`，隨 proof 保存。

| 路徑 | 包 1 → 包 2 | 舊帳本 → 包 2 |
| --- | --- | --- |
| `bundle-manifest.json` | 改變 | 改變 |
| `docs/specs/imap/reviews/2026-10-09-page-v3-claude-review.md` | 改變 | 改變 |
| `IMAP/ledger/accepted-snapshot.mjs` | 新增 | 相同 |
| `IMAP/ledger/config.json` | 新增 | 相同 |
| `IMAP/ledger/daily.mjs` | 新增 | 改變 |
| `IMAP/ledger/intake-contracts.mjs` | 新增 | 新增 |
| `IMAP/ledger/intake-files.mjs` | 新增 | 新增 |
| `IMAP/ledger/intake.mjs` | 新增 | 新增 |
| `IMAP/ledger/measurement-approval.json` | 新增 | 相同 |
| `IMAP/ledger/projection-cli.mjs` | 新增 | 相同 |
| `IMAP/ledger/projection-files.mjs` | 新增 | 相同 |
| `IMAP/ledger/projection-security.mjs` | 新增 | 相同 |
| `IMAP/ledger/projection.mjs` | 新增 | 相同 |
| `IMAP/ledger/query.mjs` | 新增 | 相同 |
| `IMAP/ledger/ranking.mjs` | 新增 | 相同 |
| `IMAP/ledger/readback.mjs` | 新增 | 新增 |
| `IMAP/ledger/recompute.mjs` | 新增 | 相同 |
| `IMAP/ledger/registration.mjs` | 新增 | 改變 |
| `IMAP/ledger/rules.mjs` | 新增 | 相同 |
| `IMAP/ledger/store.mjs` | 新增 | 相同 |
| `IMAP/ledger/units/jcv-imap-ledger.service` | 新增 | 相同 |
| `IMAP/ledger/units/jcv-imap-ledger.timer` | 新增 | 相同 |
| `IMAP/lib/core-data.mjs` | 改變 | 改變 |
| `IMAP/lib/judgment-validation.mjs` | 改變 | 改變 |
| `IMAP/lib/snapshot-validation.mjs` | 改變 | 相同 |
| `IMAP/pipeline/assemble.mjs` | 改變 | 改變 |
| `IMAP/pipeline/calendar.mjs` | 改變 | 改變 |
| `IMAP/pipeline/early-market.mjs` | 改變 | 改變 |
| `IMAP/pipeline/filings.mjs` | 改變 | 改變 |
| `IMAP/pipeline/finmind-credential.mjs` | 改變 | 改變 |
| `IMAP/pipeline/market-ingest.mjs` | 改變 | 改變 |
| `IMAP/pipeline/market-lineage.mjs` | 相同 | 新增 |
| `IMAP/pipeline/market-migrations.mjs` | 改變 | 改變 |
| `IMAP/pipeline/official-universe.mjs` | 改變 | 改變 |
| `IMAP/pipeline/profile-reconciliation.mjs` | 改變 | 改變 |
| `IMAP/pipeline/publish.mjs` | 改變 | 改變 |
| `IMAP/pipeline/run-live.mjs` | 改變 | 改變 |
| `IMAP/pipeline/stop-checks.mjs` | 新增 | 新增 |
| `IMAP/pipeline/stop-detail.mjs` | 新增 | 新增 |
| `IMAP/render/page-v3-client.js` | 改變 | 改變 |
| `IMAP/research/decisions/owner-rulings.jsonl` | 改變 | 改變 |
| `IMAP/schema/calendar-set-v1.schema.json` | 新增 | 新增 |
| `IMAP/schema/calendar-v1.schema.json` | 改變 | 改變 |
| `IMAP/schema/prediction-v1.schema.json` | 新增 | 相同 |
| `IMAP/schema/projection-v1.schema.json` | 新增 | 相同 |
| `IMAP/schema/reconciliation-v1.schema.json` | 新增 | 相同 |
| `IMAP/schema/rubric-v1.schema.json` | 改變 | 改變 |
| `IMAP/schema/rubric-v2.schema.json` | 改變 | 改變 |
| `source-metadata/candidate-source.json` | 移除 | 相同 |
| `source-metadata/package.json` | 改變 | 改變 |

### 執行行為差異與入口

| 變更 | 相對 7322426／舊帳本的影響 |
| --- | --- |
| C09 `84eaa67` | 只為 producer 回開可信同日 lineage，選到前一交易日；包 1 已含，舊帳本沒有 |
| 帳本接線 `01b424c`／`acb4ef1` | 原正式包沒有；run-live 先登錄採用、finish 後旁路對帳，故障保存收據而保留原機械結果；舊帳本已有此基礎 |
| JC-52 `34b1d71` | 私有 run receipt 加安全 `stopDetail` 與步驟、股票欄位，GateError 增 metadata，准入條件不放寬；兩基準都沒有 |
| JC-54 `cc4c329` | 可驗多年日曆集合、精確重開歷史 hash、年底缺年預警；兩基準都沒有，但本包沒有採用 2027 日曆 |
| JC-56 `4c98f3a` | rubric 效期格式支援跨年並核實日期，不延長既有批准、不略過實際效期 gate；兩基準都沒有 |
| dc18af9 | 本包含 intake/readback，拒絕缺目錄或空 inventory 的假成功；舊 4330349 沒有此工具／修正 |
| FinMind 顯式設定 `af2ec0a` | 憑證 loader 不再回落到 P1 檔案，必須既有 `IMAP_FINMIND_ENV_FILE`；兩基準仍是舊 loader。本任務只核程式，不讀設定或憑證 |
| publish／頁面安全失敗文字 | 主線 status 失敗文字與 deadline／回退後舊失敗的顯示語義較新；所以這是完整主線候選，不是純帳本限定 backport |
| 決策／review／source metadata | 帶來源 commit 的既有更新；採用判斷及 rubric bytes 未換，也沒有因此新增部署授權 |

主線 `pipeline/run-live.mjs:255` 將 CLI `--ledger-root` 讀入 `options.ledgerRoot`；`:102` 決定 `ledgerRoot = options.ledgerRoot ?? join(root, 'prediction-ledger')`；`:175` 傳給 `captureAdoption`，`:115–116` 傳給 `ledgerSidecar`。它不直接讀 `IMAP_LEDGER_ROOT`，維運 wrapper 必須明確帶參數；只 export 變數或撤掉參數不等於關閉帳本，撤參數會回落到預設資料目錄。

Assistant 11/16 轉述維運已定位：`daily.mjs` 的 `resolve(argv[1]) === fileURLToPath(import.meta.url)`，經 `/opt/jcv-imap/current` symlink 絕對路徑啟動時不相等，所以靜默 exit 0。同寫法也見於其他 CLI。已另開 **JC-58** 統一以 realpath 比對；本任務不加入該修正、不提出另一套現場修法。**包 2 與包 3 現在僅暫定，待 JC-58 合併後須用新主線重打，並核 unit 真正執行與輸出，不能拿本 SHA 直接當入口修復完成。**

## 包 3：獨立監看暫定候選

依 Assistant 11/16 補充及 `2026-11-15-production-monitor-handoff.md`，在前兩包後以主線 `4c98f3a` 原樣的 `scripts/imap/monitor-package.py` 組包。工具要求 out 不在 source 內，因此 `monitor/source/` 與 `monitor/program/` 為同層目錄，仍全部位於本 worktree `.tmp/candidates/`；source 中有 QA 支援，不屬 tar 內容。

manifest `baseCommit=6d09874ca91a5fb326236d14dd1997f5e2ae9dfe` 是既有工具固定的契約基準，不是本次來源 commit。26/26 第一方檔案逐 byte 符合 `4c98f3a`，另 537 個 locked npm 依賴檔，共 563 檔；source binding 與掃描在 `monitor/audit.json`。完整 563 路徑清單在 `monitor/files.txt`（proof 亦保存）；其第一方清單如下，沒有 ledger、run-live、publish、early-market 或 ledger unit。

```text
IMAP/lib/core-data.mjs
IMAP/lib/packet-projector.mjs
IMAP/lib/packet-validation.mjs
IMAP/lib/snapshot-validation.mjs
IMAP/pipeline/calendar.mjs
IMAP/pipeline/finmind-policy.mjs
IMAP/pipeline/recover-lock.mjs
IMAP/pipeline/run-lock.mjs
IMAP/pipeline/run-mode.mjs
IMAP/pipeline/stop-checks.mjs
IMAP/pipeline/stop-detail.mjs
IMAP/research/calendar/2026.json
IMAP/schema/calendar-set-v1.schema.json
IMAP/schema/calendar-v1.schema.json
IMAP/schema/packet-v1.schema.json
scripts/imap/monitor-deploy/contract.json
scripts/imap/monitor-health.mjs
scripts/imap/monitor-reader.mjs
scripts/imap/production-monitor.mjs
scripts/imap/run-monitor-heartbeat.mjs
scripts/imap/run-monitor-isolated.mjs
scripts/imap/units/jcv-imap-monitor-heartbeat.service
scripts/imap/units/jcv-imap-monitor-heartbeat.timer
scripts/imap/units/jcv-imap-monitor.service
scripts/imap/units/jcv-imap-monitor.timer
scripts/imap/units/jcv-imap-reader.service
```

`monitor-deploy/contract.json` 的 defaults 為 `sender=disabled`、`timerEnabled=false`；所有 service 範本都沒有 `--enable-live-socket`／`--deployment-approved`。組包及 verify 只 import CLI，不啟動任何 sender、timer 或服務。已核三個暫定入口仍受 JC-58 待修範圍影響；不能用單檔函式測試宣稱 symlink CLI 已修復。

## 單一重跑入口與 byte 證明

本次實跑下面單一命令，會輸出 ledger／monitor 的 tar、manifest SHA，並寫 `audit/*.csv` 的完整逐檔差集；輸出目錄已存在就拒絕，不覆寫原件：

```bash
python3 -B scripts/imap/build-deploy-candidates.py --source-commit 4c98f3a --out .tmp/candidates/rebuild-final
```

JC-58 合併後，將 `--source-commit` 換成合併後主線的完整 SHA，`--out` 換成另一個不存在的 `.tmp/candidates/` 子目錄即可。腳本從 Git blobs 取來源，不使用工作樹未提交程式；證明 C09 與 dc18af9 仍為祖先，保留固定 C09 包，重打帳本與獨立監看。監看直接執行該來源的原組包工具；其每個第一方成員再與 Git 比對。組包來源須有本機 Git 物件；輸出的程式包不需要 `.git`，整個離線組包不需憑證或遠端資料。

前提是本目錄的 `original-7322426.tar`、`c09/code.tar`、`old-ledger-51baaa55.tar` 仍在；若 Assistant 已搬到穩定位置，可用 `--base-tar`／`--c09-tar`／`--old-ledger-tar` 明確指定三個原件。腳本先驗原包及舊包固定 SHA，不對失敗門鬆綁。帳本策略沿原 v3 builder 補 ledger，不改既有 adopted research 選取；新的研究採用或日曆採用仍另案處理。

`rebuild-final/rebuild-receipt.json` 與 `rebuild-verification.json` 記錄本次重跑；最終 tar 及 manifest 與上表交付包 byte 相同。早期重跑嘗試因 manifest／tar 路徑排序口徑不同而產生另一 SHA，所有內容檔相同；已恢復原工具 manifest 的 Path 排序及 tar 的字串排序，保留失敗試跑收據，不拿舊試跑 SHA 交付。

重核既有三組差集與 import：

```bash
python3 -B scripts/imap/verify-offline-candidates.py
```

本機實跑 `PASS_OFFLINE_BYTES_ONLY`：四個程式 tar 的封閉 manifest／兩個指定 symlink、C09 五處接線、主線第一方 blobs、祖先、C09 151 條／主線 208 條字面相對 imports 與依賴 byte 保留均過。這支核對腳本的這個入口不驗 monitor schema；monitor 用原 `monitor-package.py verify` 另驗。

## 測試與負收據

監看測試在 `monitor/source/` 跑下列原命令，該目錄內測試與 runtime 取自 `4c98f3a`，依賴是已驗原 tar 的相同 locked bytes：

```bash
python3 -B scripts/imap/monitor-package.test.py
node --test --test-isolation=none scripts/imap/production-monitor-health.test.mjs
node --test --test-isolation=none --test-name-pattern='default sender disabled' scripts/imap/production-monitor.test.mjs
```

分別 **4/4、12/12、1/1 pass，exit 0**，沒有 skip；最後一條只選預設 sender 案例，不冒充 production-monitor 全檔通過。health 的資料是 synthetic fixture，證明規則／彙總／恢復／心跳與安全欄位，不是真實正式告警。

帳本 QA 是從候選 tar 解包，補的 ledger／research fixtures、proof helpers 在 `mainline-ledger/qa-ledger-overlay.json`；補件前後均驗候選 1393 檔不變。單檔命令與結果：

```bash
node --test --test-isolation=none .tmp/candidates/mainline-ledger/qa/lecture/新手投資講座/industry-map/ledger/ledger.test.mjs
node --test --test-isolation=none .tmp/candidates/mainline-ledger/qa/lecture/新手投資講座/industry-map/ledger/intake.test.mjs
```

先前 sandbox 第一檔 **29 pass／1 fail／0 skip**，失敗是禁網子程序 `spawnSync python3 EPERM`；第二檔 **32 pass／5 fail／0 skip**，Git readback／CLI 子程序受 sandbox 限制，其中 CLI 因空輸出再報 JSON parse 錯誤。兩檔當時皆 exit 1，原始 log 保留；Assistant 已在主機補跑並全數通過，見下表。這只補齊離線子程序驗證，不是正式機或自然排程證明。

### Assistant 主機代跑收據

Assistant 回傳：執行位置為開發主機 `jcv-code-dev`，來源 HEAD `896699d8f72fb701fdc5aa70ddcda3b4487cf23f`，下列五條均 exit 0。本任務另讀回 `.tmp/host-checks/` 的原始 log，確認 pass／fail／skip 與 frozen failures，並計算下表指紋；不是本任務自行在 sandbox 重跑全套。此後提交只補本文件的收據文字，候選包與兩支組包／核對腳本 bytes 不變；最終 HEAD 的 CI 仍需另驗。

| 主機命令／對象 | 實際結果 | 原始 log SHA256 |
| --- | --- | --- |
| `npm test` | 64 pass／0 fail／0 skip | `7332ea55e4e41d5d8950f2203058a23c163da9a88e86135715bc851acf760b7f` |
| `npm run check:frozen` | PASS；105 檔；`failures: []` | `d593520097e02e9622db3d0975e0596fb3fd28eb35ff325378528a96b5e80b48` |
| 候選 `ledger.test.mjs` | 30 pass／0 fail／0 skip | `84f605f72c3fe4e5d6cde2e56dc1f9abeaa998a8d77facccab7170e3e25fb2b7` |
| 候選 `intake.test.mjs` | 37 pass／0 fail／0 skip | `07a370256e6e9234cde2b9374c01aa80555014787c695dfba6157d0b4192503f` |
| C09 候選 `gdata03-prod.test.mjs` | 10 pass／0 fail／0 skip | `5ef2fd09a79402cb16eac5e08f112d550e46011e6e32dbfbbfa38e764da81dec` |

檔名依序為 `npm-test.log`、`frozen.log`、`ledger.test.mjs.log`、`intake.test.mjs.log`、`gdata03-prod.test.mjs.log`。C09 主機補跑仍保留「同原件先 STOP、選取後 PASS」及「C11 季報缺件仍 STOP」，沒有改候選以換取通過。

本機接收檢查只呼叫 `imap-admin` 內的 `receive`／`verify_manifest`，沒有執行 deploy／rebuild／systemctl：C09 1368 檔通過，收據 `c09/native-receive.json`。原 `verify-v3-release-bundle.py` 另保留兩個失敗：C09 因保留原 renderer 而不等於主線 `render/page-v3-client.js`，這是限定規格要求，不換成主線以過檢；帳本則在 `receive` 被 repo 現有 `bundle_path` 的 ledger 路徑白名單以 `ValueError: scope` 拒絕。**帳本 native scope／exact SHA allowlist 仍須維運按 OPS-11 契約核對，不宣稱部署 gate 已接受。**

兩個程式 tar 的 1369／1394 一般檔（含各自 manifest）做私人 key、已知 GitHub／AWS key 形狀掃描為 0 命中，第一方 test／archive／私有 payload 路徑為 0；這只是指定 signature 掃描，未宣稱任意秘密都能辨識。未讀任何 `.env` 或憑證檔。

## 未證明與接續

- **JC-58 入口修復仍待合併、重打包與驗證**；此處包 2／3 的 SHA 不是該修復後的部署 SHA。
- 正式機安裝、effective unit／wrapper／權限／PATH、native exact allowlist、真 CLI 輸出、自然排程、網站 current／內容新鮮度均未驗。本任務沒有部署。
- C11 官方缺件是否補齊、到期研究是否續簽、完整 full／發布、授課內容因此更準均未證明，不拿 C09 component PASS 替代。
- 監看真 sender、P3 broker、Telegram 實送／本人實收、自然 timer 與歷史驗收門未證明；預設關閉保持不變。
- 主機 `npm test`、`npm run check:frozen` 與候選三個單檔已在 `896699d8` 通過，原始 log 已核對；sandbox 沒有執行三種禁止的全套。後續最終 HEAD 的 CI 另列收據，不把先前 HEAD 主機檢查冒充新 HEAD 實跑。
- Herdr 獨立 review、相同 HEAD 的 PR／CI 全綠與 ready 尚待外層完成；只由 Herdr 的 Merge after checks 處理合併，本任務不自行合併。
