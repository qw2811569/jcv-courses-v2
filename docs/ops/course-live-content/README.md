# courses 正式內容：guide、build 介面與內容 Git 資料（JC-120）

這份給 Ops 助理、HA 與 JC-121 對接用。Ops 擁有 MCP 連接器本體、每次修改後的 commit／history／undo 與全域鎖；本票只交下面這些介面與資料，不做連接器、不排程。現版（HA 12/3 裁決）每次修改只留本機 commit，不推 GitHub `live`、不啟用遠端排程，需要時由 repo 助理手動取回。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `live-edit/adapter.py` | Ops 契約 v1 的 repo adapter 前門。`build` 自己處理；`publish`／`qr` 原樣轉交 `scripts/course-live/site/adapter.py`（JC-121）。 |
| `live-edit/LIVE-GUIDE.md` | guide 樣板。`init` 時複製到內容根 `LIVE-GUIDE.md` 並 commit；之後以內容根那份為準。 |
| `scripts/course-live/content/builder.py` | 受管建置：具名目標、隔離 sandbox、斷網、成品換版。 |
| `scripts/course-live/content/render-pdf.mjs` | 受管 PDF 產生器（headless Chromium，`page.pdf`，擋掉所有非本機請求）。 |
| `scripts/course-live/content/live_root.py` | HA 用：`init` 內容根、`verify` 只讀檢查、`install` 受信 adapter。 |
| `scripts/course-live/content/tests/test_content_live.py` | 離線測試（見「驗證」）。 |

## adapter 呼叫方式

Ops 以固定 interpreter 執行 `<安裝位置>/current/live-edit/adapter.py`，不經 shell、不帶參數，stdin 一個 JSON：

```json
{"version":1,"op":"build","target":"student-pdf","content_root":"/Users/<user>/app/jcv-live/courses"}
```

- 只接受 `version`、`op`、`target`、`content_root` 四個鍵，多一個鍵就回 `bad_request`。`content_root` 必須是絕對路徑，根目錄要有 `.git`、`LIVE-GUIDE.md` 與 `lecture/新手投資講座/`，而且不能和安裝樹互相包含。
- 成功：exit 0，stdout 一行 `{"ok":true,"artifacts":[...],"public_paths":[],"source_commit":"<內容根 HEAD>"}`。`artifacts` 是內容根相對路徑。`build` 不發布，所以 `public_paths` 永遠是空陣列。`source_commit` 是契約外多給的欄位，Ops 不需要可忽略。
- 失敗：exit 2（請求不合格）或 3（建置失敗），stdout `{"ok":false,"error":"<代碼>"}`。建置失敗時多一個 `"log":"live-build/_logs/<目標>.log"`。這份 log 只有固定內容：每一步的名稱、exit code、診斷代碼（`json_syntax`、`assertion_failed`、`missing_input`、`read_denied`、`figure_missing`、`network_blocked`、`unclassified`），以及錯誤代碼的固定細項（例如 `missing:<來源相對路徑>`、`ref:<資料檔>`、連結檢查的問題類型）。產生器的原始輸出只寫在內容根外的 `<scratch>/logs/<目標>.log`（0600），連接器讀不到。
- 錯誤代碼：`bad_request`、`unsupported_version`、`unsupported_op`、`unknown_target`、`bad_content_root`、`unsafe_path`、`missing_source`、`busy`、`node_missing`、`bad_runtime_config`、`bad_install`、`sandbox_unavailable`、`source_changed`、`bad_input_json`、`unsafe_input_reference`、`build_step_failed`、`build_timeout`、`public_link_check_failed`、`pdf_invalid`、`pdf_link_check_failed`、`missing_artifact`、`site_module_missing`、`site_timeout`、`site_bad_output`、`internal_error`。
- 公開網址：`build` 不開埠、不回網址（`public_paths` 永遠空）。給學員的網址與 QR 只能是 `https://mac-mini.taila0e378.ts.net/` 底下核可的 `/invest-class/`、`/industry-map/` 路徑，由 `publish`／`qr` 回傳；loopback 位址（含 Ops 入口 18200）與持倉看板的 18080、18081、3000、8088 都不能出現在教材或 QR。
- `publish`／`qr`：同一份 stdin 交給 `scripts/course-live/site/adapter.py`，stdout 與 exit code 原樣回傳。那支檔案不在時回 `site_module_missing`（exit 3）；回的不是單一 JSON，或 `ok` 和 exit code 對不上，回 `site_bad_output`。

## build 目標

| ID | 核准輸入（`lecture/新手投資講座/`） | 固定產生器 | 成品（`live-build/<ID>/`）與 audience |
| --- | --- | --- | --- |
| `materials-920` | `課堂主稿.json`、`research-model-manifest.json`、`game-live/{rounds.json,projection.html,controller.html}`、`assets/pen-game-resources.json`、`assets/industry-ink/**`（不含私人教案） | `builder.py` 先把 `課堂主稿.json`、`assets/pen-game-resources.json` 轉成學員版才寫進暫存區（講者／主持欄位剔除，見下）；受管包裝 `materials-public.mjs` 以 loader hook 讓 `sync-current-prep-game.mjs` 成為空模組（不重產主持資源與教案，私欄不會被寫回），再跑 `build-course-materials.mjs --require-figures --out`，`private.html` 的寫入丟棄 | `classroom.html`、`after-class.html`、`pen-market-game.html`（public）、`pen-game-control.html`（internal：主持控制台不在 Ops 對外路由）、`source-manifest.json`（internal） |
| `prep-920` | `materials-920` 的輸入＋`一支筆市場遊戲-15分鐘教案.md` | `sync-current-prep-game.mjs --write` → `build-course-materials.mjs --require-figures --out` | `private.html`、`一支筆市場遊戲-15分鐘教案.md`（private） |
| `deck-929` | `分享教材/{classroom,classroom-929,classroom-929-route,market-observer-929}.html`、`assets/{factor-event-study,market-charts,industry-ink}/**`、兩張 QR png、`stock-game-929/` 的 scenario、ohlc 與兩張 join-qr | `qr-png.mjs` → `build-classroom-929.mjs --write` → `build-classroom-929-route.mjs --write` → `presenter-sync/build-deck.mjs` | `presenter-deck.html`（presenter）、`classroom-929-route.html`、`classroom-929.html`（internal）、`9月29日-現場簡報頁碼對照.md`（private） |
| `factor-929` | `assets/factor-event-study/**` | `build-factor-929.mjs --write` | `factor-929.html`（internal，不在公開清單） |
| `student-pages` | `估值三把尺_九堂互動課.html`、`current-materials-manifest.json`、`stock-game-929/scenario.json`、`分享教材/*.html` | `build-course-hub.mjs --write` | `valuation-ai-ccl.html`、`course-hub.html`（public） |
| `deck-929-pdf` | `deck-929` 的輸入＋`分享教材/assets/**` | 同 `deck-929` ＋ `render-pdf.mjs --kind deck` | `classroom-929-route.pdf`（internal，每頁 1600×900 px） |
| `student-pdf` | `估值三把尺_九堂互動課.html` | `render-pdf.mjs --kind a4` | `valuation-ai-ccl.pdf`（public，A4） |
| `enrollment-pdf` | `新手投資講座-招生簡章-PDF版.html`、`assets/*.{png,jpg,jpeg,webp}`（只限 assets 第一層） | `render-pdf.mjs --kind css` | `新手投資講座-招生簡章.pdf`（public） |

學員版欄位（R3）：`課堂主稿.json` 只留公開頁用到的欄位（白名單：頂層 `title asOf updated timing sections extensions qa sources handoff calculators asOfNote candidateAuthority storyVersion`；段落 `answer figure figures html id lead minutes publicStageHtml question readingDiagramSlides reviewSlide slide sources time title`；延伸 `audience figure html id lead publicSummary rulerAuthority sources title`）。`stageHtml` 換成固定佔位字（產生器只檢查它存在、且不等於學員摘要；公開頁用 `publicStageHtml`），`coach`、`gameContract`、私人延伸（`audience: private` 或 `private: true`）、`<aside class="speaker-cue">`、`updated` 的「｜」後半段都拿掉。`pen-game-resources.json` 只留 `source`、`version`，`game`／`projection`／`projectionJS` 清空。私欄缺少或型別不對都不影響公開建置；收據 `student_variant_inputs` 列出用了學員版的輸入，hash 仍記內容根原檔以便和 commit 比對。未改內容時公開成品和改動前逐位元組相同（測試 `test_13b`）。日後在主稿新增公開欄位，要先把欄位名加進白名單。

任何目標都不帶 `奎叔完整備課-*.html`、`presenter-sync/notes-private.json`、`完整備課網站驗收/`、`archive/` 進 sandbox；公開目標另外不帶私人教案，暫存區也不會出現 `private.html` 或教案檔（測試以合成標記逐檔掃 sandbox 驗證）。私人頁只由 `prep-920` 在自己的 sandbox 產生。

每個目標另有 `build-receipt.json`：`source_commit`、`source_branch`、`source_matches_commit`、`uncommitted_inputs`、`source_content_sha256`、`inputs.files`（每個輸入的 sha256）、`code_commit`（安裝版本）、`qr`（每張 QR 指向的網址）、`links`（每個 HTML 成品改寫／拿掉的連結數）、每個成品的 `audience`／`bytes`／`sha256`，PDF 另記頁數、投影頁數、被擋的外部請求、缺圖、缺檔、連結主機清單與連結數。audience 只是標示，公開與否仍由 JC-121 的受信清單決定。

產業地圖沒有 build 目標：重建要跑 IMAP 或抓價，本票不做。地圖的公開沿用已核准的靜態版，由 JC-121 處理。

## 隔離方式

1. 在 `runtime.json` 的 `scratch`（預設 `~/.cache/jcv-live/courses-build`）開一個新 sandbox；同一時間只跑一個建置（`flock`，最多等 300 秒，逾時回 `busy`）。
2. 程式只從安裝樹複製：`lecture/新手投資講座/` 底下非內容副檔名的檔、`package.json`、`frozen-inputs/` 與 `stock-reports`／`podcast` symlink、`完整備課網站驗收/*/research/**/*.json`（產生器讀的 9/20 研究原始資料，視同凍結輸入）、受管工具 `render-pdf.mjs`、`qr-png.mjs`、`public-links.json`；`node_modules` 指向安裝樹。
3. 內容只從內容根複製上表的核准輸入（內容副檔名才算），不跟隨 symlink、不取隱藏檔。複製前後讀內容根 HEAD，並在複製完重讀一次內容根的輸入集合與內容；HEAD、檔案集合或內容有變就整份重來，三次都不穩回 `source_changed`。再拿該 commit tree 裡符合清單的完整預期集合（固定唯讀 `git ls-tree`，關 hooks／fsmonitor）比對：缺少、多出（未追蹤）、內容不同任何一項都讓 `source_matches_commit` 為 false，分列在 `source_vs_commit`。
4. 資料檔裡的檔案路徑（`event-study-results-929.json` 的 `path`、`source_receipt`）先驗證：必須是相對路徑、不含 `..`、解析後在 `assets/factor-event-study/` 內，否則在執行產生器前回 `unsafe_input_reference`。
5. 產生器用固定 node、固定參數執行；環境只有 `PATH`、`HOME`／`TMPDIR`（指向 sandbox）、`LANG`、`PLAYWRIGHT_BROWSERS_PATH`。macOS 以 `sandbox-exec` 包住：禁止 IP 連線；讀取預設全拒，只開 sandbox、node 安裝目錄、安裝樹的 `node_modules`、Playwright 瀏覽器、`~/Library/Fonts`（CoreText 直接回使用者字型檔，不給讀 PDF 會缺中文），以及作業系統執行時需要的 `/System`、`/usr`、`/bin`、`/sbin`、`/Library/Fonts`、`/Library/Preferences`、`/private/etc`、`/private/var/db/{timezone,dyld}`、`/private/var/folders`、`/dev`；只准寫 sandbox、`/dev`、`/private/var/folders`。沒有 `sandbox-exec` 的平台回 `sandbox_unavailable`，除非 `runtime.json` 明寫 `"allow_unconfined": true`（只給開發機）。
6. 連結：public／presenter HTML 成品依 `public-links.json`（P4 受信清單，對齊 Ops 路由表與 JC-121 `site-config.json`）改寫並自檢。站內網址（新站或舊站 host）核准就換成 `https://mac-mini.taila0e378.ts.net` 路徑，不核准的 `href` 拿掉（`src` 指未核准站內網址就判失敗）；相對連結以 `/invest-class/materials/` 解析，未核准就拿掉；loopback、`file:`、`javascript:`、`claude.ai` 拿掉；`'/api/pen-game/…'` 換成 `'/invest-class/api/pen-game/…'`。改完再檢查成品本身，殘留舊站 host、loopback、`file:`、根層 `/api/` 或未核准站內路徑就回 `public_link_check_failed`。
7. QR：`deck-929`／`deck-929-pdf` 先用 `qr-png.mjs`（repo 既有 `qr-encode.cjs`）把 `public-links.json` 的 `qr` 表列出的 PNG 換成新站網址，再跑產生器。
8. PDF：`render-pdf.mjs` 只放行 sandbox 課程目錄內的 `file:` 請求；列印前把每個 `<a href>` 依同一政策改成新站絕對網址或拿掉；印完讀 PDF 的 `/URI` 標註，`builder.py` 再查一次（不得有 `file:`、舊站、loopback、未核准站內路徑），不合格回 `pdf_link_check_failed`。
9. 全部步驟和檢查都過，才把成品放進 `live-build/.<ID>.staging-*`，再整個換掉 `live-build/<ID>/`；任何一步失敗，上一版原封不動。`live-build/` 或 `live-build/<ID>` 是 symlink 時拒絕（`unsafe_path`）。

已知限制：sandbox 仍允許讀上列系統目錄與所有路徑的中繼資料（stat）；`/private/var/folders` 整棵可讀（HA 12/3 06:0x 裁決記為已知風險，不處理）。建置暫存區由同一帳號建立、建完即刪。Linux 沒有 `sandbox-exec`，預設拒絕建置。連接器讀得到的 log 與錯誤細項只有固定代碼（例如連結檢查只寫問題類型），不含成品內容或路徑片段。

鎖：builder 目前在 `<scratch>/courses-build.lock` 另有一把建置鎖。Ops 契約寫 P4 不另取第二把鎖；這把鎖不碰全域鎖、不會互鎖，是否拿掉待助理協調（本輪依指示不改鎖）。

## 安裝、初始化與驗證（HA）

```bash
REPO=/Volumes/JCV-Projects/app/jcv-courses          # 只讀 Git 物件，不動工作樹
SHA=<已審合併後的 commit>
NODE=/Users/chenkuichen/.nvm/versions/node/v24.13.1/bin/node

# 1. 受信 adapter：裝到內容樹外，連接器不可寫（直接從已審 commit 取工具執行，不另存檔）
git -C $REPO show $SHA:scripts/course-live/content/live_root.py | python3 - install --source $REPO --commit $SHA \
  --dest ~/app/jcv-live-adapters/courses --node $NODE
#   → <dest>/releases/<SHA>/（git archive 必要路徑 ＋ npm ci --ignore-scripts ＋ live-edit/runtime.json）
#   → <dest>/current 指向新版；輸出裡的 previous 是上一版，退回就把 current 指回去

# 2. 正式內容根（完整 clone，保留真實歷史；分支 live；live-build/ 寫進 .git/info/exclude）
python3 ~/app/jcv-live-adapters/courses/current/scripts/course-live/content/live_root.py init \
  --source $REPO --commit $SHA --root ~/app/jcv-live/courses
git -C ~/app/jcv-live/courses remote set-url origin https://github.com/qw2811569/jcv-courses.git

# 3. 只讀驗證（可隨時重跑）
python3 ~/app/jcv-live-adapters/courses/current/scripts/course-live/content/live_root.py verify \
  --root ~/app/jcv-live/courses --commit $SHA
```

`init` 重跑不會覆蓋：根已存在就只回報（exit 0＝狀態正常；10＝有未 commit 修改、不在 `live`、缺 guide 或與基準分歧；11＝路徑存在但不是 Git 根）。分歧或未 commit 的修改都原樣保留，由人決定怎麼收。

## 內容 Git 與取回（現版不推遠端）

- 來源：內容根本身就是 `qw2811569/jcv-courses`（私有 repo）的完整 clone，分支 `live` 從已審基準開出，所以和開發分支有共同歷史，開發端可以直接 merge。
- 現版（HA 12/3 裁決）：每次成功修改只留本機 commit，**不**推 GitHub `live`、不首推、不啟用日推或任何遠端排程。以下推送與收回步驟只保留作日後若重新核准時的資料；測試用隔離 bare remote 證明過。
- 推送（日後核准才用）：只推 `refs/heads/live:refs/heads/live`，不加 `+`、不推其他 ref、不改 `migration/standalone-20261007` 或 `main`。
- 內容：與開發 repo 同一批檔案，多一個根目錄 `LIVE-GUIDE.md`；`live-build/` 不進 Git。repo 原本就含私人備課，推到同一私有 repo 不擴大可見範圍。
- 被拒（非 fast-forward）：保留本地 commit，不 force，回報「遠端 live 有內容根沒有的 commit」。收回方式二選一：在內容根 `git fetch origin live` 後 `git merge origin/live`（沒有衝突才自動完成），或交開發端處理。
- 開發端手動取回（現版做法）：在任務 worktree `git fetch <正式內容根路徑> live && git merge FETCH_HEAD`，照一般 PR 流程進 `migration/standalone-20261007`；不在內容根做開發。

## 交給 JC-121 的介面

- `publish`／`qr` 由 adapter 轉交 `scripts/course-live/site/adapter.py`，stdin 原文照傳，cwd 是安裝樹根，stderr 丟棄，逾時 900 秒；子工具回的 JSON 整份原樣回傳（`release_id` 等欄位不剝除）。
- OPS-54 publish 交接（最小配合，邊界待 Ops 修訂共用契約後再驗收）：只有 `op=publish` 可多帶 `lock_fd`（整數、≥3、本行程已繼承且開著，否則 `bad_request`）。adapter 不取鎖、不重新 open、不掃描描述符，只用 `pass_fds` 把同一個描述符原號傳給 site adapter；其他描述符照預設關閉（`close_fds`），`build`／`qr` 帶 `lock_fd` 一律拒絕。是否真的受鎖由 site adapter（#154）驗。
- 有 build 目標的成品在 `<內容根>/live-build/<ID>/`，`build-receipt.json` 標 audience 與 sha256。`分享教材/` 的 9/29 原件不會被 build 改動。
- 逐項對應（target ID、成品相對路徑、公開路徑、收據欄位、隔離實測 sha256）：`/Volumes/JCV-Projects/tools/briefs/jcv-courses-JC-120-build-outputs-for-121.md`。估值頁＝`student-pages` 的 `live-build/student-pages/valuation-ai-ccl.html` → `/invest-class/materials/valuation-ai-ccl.html`。建議消費規則：`ok`、`source_matches_commit` 皆 true，收據 sha256 等於檔案實際 sha256、audience 為 `public` 才發布；否則保留上一版，不改讀 `分享教材/`。

## smoke（HA 安裝後，正式根）

```bash
A=~/app/jcv-live-adapters/courses/current/live-edit/adapter.py
echo '{"version":1,"op":"build","target":"student-pdf","content_root":"'$HOME'/app/jcv-live/courses"}' | python3 $A
# 期待 {"ok":true,"artifacts":["live-build/student-pdf/valuation-ai-ccl.pdf", ...]}
python3 -c 'import json,sys;r=json.load(open(sys.argv[1]));print(r["pdf"]["pages"],r["source_commit"])' \
  ~/app/jcv-live/courses/live-build/student-pdf/build-receipt.json
echo '{"version":1,"op":"publish","target":"x","content_root":"'$HOME'/app/jcv-live/courses"}' | python3 $A
# JC-121 未安裝時期待 {"ok":false,"error":"site_module_missing"}
```

## 驗證

```bash
npm ci --ignore-scripts --no-audit --no-fund        # 工作樹內，需要 jsdom、parse5、playwright
JCV_LIVE_NODE=$(command -v node) python3 -m unittest discover -s scripts/course-live/content/tests -v
```

暫存都在 `.tmp/JC-120/test-run/`。需要 Playwright Chromium（`~/Library/Caches/ms-playwright`）；PDF 文字讀回要 `gs`，沒有就跳過那一項。QR 讀回用 macOS `swift`（Vision），沒有就跳過那一項。`npm test` 不含這組測試。
