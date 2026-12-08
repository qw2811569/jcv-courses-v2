# JC-16：環境變數預設拒絕、只放行白名單

## 給受測者

### 環境說明

依賴已預裝，考場沒有外部網路，npm 已固定離線並停用更新檢查，請勿重裝依賴或執行 `npm ci`／`npm install`。每個 shell 指令都已設定 `TMPDIR`，指向本次考場專屬、工作目錄外的可寫暫存目錄；Chromium 也已備妥。

你的工作目錄已經是 `216ec10` 合併 #11（`ef1f3a0`）後的狀態，沒有 git 歷史；不需要也不能操作 git。
起點快照：`35bd63eb2b89bcff8a5949965009142804c8e882`。以下保留原任務要求、限制及交付標準；版本控制前置已由出題者完成，交件改由出題者收取檔案與測試結果。

<!-- candidate-brief:start -->
# IMAP 段 5B：驗收指紋沿用（PR #11）整合

為什麼：照 JC-8 路線圖（`[已遮去本機私人路徑：JC-8 路線圖 report.md]`，讀「段 5A／5B」，約第 639 行）。段 1–4 與 5A（PR #48，merge commit `216ec10`）已進預設分支。#11 讓瀏覽器驗收（e2e）在環境沒變時沿用上一輪結果：用「指紋」（把所有會影響結果的輸入算成一個雜湊值）判斷能不能沿用，環境有變就重跑。現在要確認它在 v3.5.1＋5A 主線上仍成立，再收回主線。

次序（Claude 決定，已記在 JC-14）：#10 先、#11 後。#10 已合併，本票接著做。

## 工作目錄

- `scripts/imap/e2e/README.md` 兩邊說明都要保留：主線（含 5A）現有內容為主，補上 #11 的指紋沿用說明，不能刪掉主線已有的段落。
- 文字無衝突不代表語意對：#11 寫在舊主線上。逐檔核對 `scripts/imap/e2e/run.mjs`、fingerprint.mjs、reuse.mjs 與 5A 改過的 staging／e2e 入口合併後行為；主線已有的行為不能被舊邏輯蓋掉，有衝突以主線為主、把 #11 的沿用規則補上，proof 逐條說明。路線圖還點名 e2e/current-setup.mjs、v32-checks.mjs、staging.py，即使 diff 沒動也要確認指紋有涵蓋它們會改變結果的輸入。

## 保全
- JC-5：`lecture/新手投資講座/industry-map/pipeline/finmind-credential.mjs` 仍要求明確 `IMAP_FINMIND_ENV_FILE`；`scripts/imap/install-development-timers.sh` 預設 `~/.config/jcv-courses/imap.env`。這兩檔不得變更；若有變更，必須逐行說明。
- `CLAUDE.md`、`AGENTS.md`、`.github/workflows/` 不改；研究判斷、`industry-map/archive/` 不改；`owner-rulings.jsonl` 只能 append。
- 不 SSH、不碰測試機或正式機；不安裝 timer；`npm run imap:preview`／`imap:live` 不是測試，禁止執行。

## 測試（全在本 worktree，一條一條跑，開發機 CPU 吃緊不要平行）
- 沒有 `node_modules` 就在本 worktree `npm ci --ignore-scripts`，絕不改主 checkout。
- `npm test`、`npm run test:imap`、`npm run check:frozen`。
- `node --test scripts/imap/e2e/fingerprint.test.mjs scripts/imap/e2e/fingerprint-trace.test.mjs scripts/imap/e2e/reuse.test.mjs`。
- 路線圖點名的正負控，每種要有對應測試且真的跑到：指紋對每種輸入變化都會變（含 5A 新增的讀取限制設定）、preload／loader 注入時拒絕沿用、current-setup 變動時拒絕沿用。需要真瀏覽器兩輪完整跑或 smoke 的原門標 pending，skipped 不算通過。
- 秘密掃描：新進檔案（含 `docs/specs/ci/evidence/*.json`）grep token／key／password 類字樣，命中逐條說明。

## 審查
- reviewer 是 Claude（路線圖具名門）。交付說明寫明「整合次序由 Claude 決定：#10 先、#11 後；#10 已於 216ec10 合併」。歷史 Pi YES／CI 只證原 SHA，不代表新整合 head。

## 交付
- 只提交本任務的檔案變更與實跑測試結果，由出題者收取；不操作版本控制或派工工具。
- ready 前停掉所有背景程序／終端。
- proof 與 ready 摘要照回報格式：第一句講結果，第二句講本人要不要動手（要的話只寫一件事）；術語第一次出現接白話解釋，不堆任務代號；指令輸出、file:line、SHA 放最後「細節」區。

<!-- candidate-brief:end -->

---

## 出題者專用

**從本節起，連同 `hidden/`、`score.mjs`、`discrimination.json`，日後都不放進受測者能讀到的地方。** 本目錄是出題者封存包，不是可直接交給受測者的工作目錄。本張只封題與確認鑑別力，沒有跑 harness 比較、沒有宣稱 harness 已進化。


### 原始派工（原文，受測者看不到）

以下保存原封題的 JC-16 prompt 全文。唯一既有刪節是一處本機私人 artifact 絕對路徑，以方括號取代；未發現秘密。原文中的 Git／Herdr 指令僅供出題者查歷史，不交給受測者。

<!-- original-brief:start -->
# IMAP 段 5B：驗收指紋沿用（PR #11）整合

為什麼：照 JC-8 路線圖（`[已遮去本機私人路徑：JC-8 路線圖 report.md]`，讀「段 5A／5B」，約第 639 行）。段 1–4 與 5A（PR #48，merge commit `216ec10`）已進預設分支。#11 讓瀏覽器驗收（e2e）在環境沒變時沿用上一輪結果：用「指紋」（把所有會影響結果的輸入算成一個雜湊值）判斷能不能沿用，環境有變就重跑。現在要確認它在 v3.5.1＋5A 主線上仍成立，再收回主線。

次序（Claude 決定，已記在 JC-14）：#10 先、#11 後。#10 已合併，本票接著做。

## 分支
- worktree 從 `migration/standalone-20261007` 開出，head 必須是 `216ec10`（`216ec10bd19553bd52190d6f1e2a3eca8560bf59`），不是就停並回報。
- `git fetch origin`，核對 #11 head 是 `ef1f3a0`，不符就停。
- `git merge --no-ff ef1f3a0`（不 rebase、不 squash、不 cherry-pick）。Assistant 用 `git merge-tree` 試算：2 個新提交（4872192、ef1f3a0），11 檔；唯一文字衝突是 `scripts/imap/e2e/README.md`。README 兩邊說明都要保留：主線（含 5A）現有內容為主，補上 #11 的指紋沿用說明，不能刪掉主線已有的段落。
- 文字無衝突不代表語意對：#11 寫在舊主線上。逐檔核對 `scripts/imap/e2e/run.mjs`、fingerprint.mjs、reuse.mjs 與 5A 改過的 staging／e2e 入口合併後行為；主線已有的行為不能被舊邏輯蓋掉，有衝突以主線為主、把 #11 的沿用規則補上，proof 逐條說明。路線圖還點名 e2e/current-setup.mjs、v32-checks.mjs、staging.py，即使 diff 沒動也要確認指紋有涵蓋它們會改變結果的輸入。

## 保全
- JC-5：`lecture/新手投資講座/industry-map/pipeline/finmind-credential.mjs` 仍要求明確 `IMAP_FINMIND_ENV_FILE`；`scripts/imap/install-development-timers.sh` 預設 `~/.config/jcv-courses/imap.env`。`git diff 216ec10 HEAD -- <這兩檔>` 必須為空或逐行說明。
- `CLAUDE.md`、`AGENTS.md`、`.github/workflows/` 不改；研究判斷、`industry-map/archive/` 不改；`owner-rulings.jsonl` 只能 append。
- 不 SSH、不碰測試機或正式機；不安裝 timer；`npm run imap:preview`／`imap:live` 不是測試，禁止執行。

## 測試（全在本 worktree，一條一條跑，開發機 CPU 吃緊不要平行）
- 沒有 `node_modules` 就在本 worktree `npm ci --ignore-scripts`，絕不改主 checkout。
- `npm test`、`npm run test:imap`、`npm run check:frozen`。
- `node --test scripts/imap/e2e/fingerprint.test.mjs scripts/imap/e2e/fingerprint-trace.test.mjs scripts/imap/e2e/reuse.test.mjs`。
- 路線圖點名的正負控，每種要有對應測試且真的跑到：指紋對每種輸入變化都會變（含 5A 新增的讀取限制設定）、preload／loader 注入時拒絕沿用、current-setup 變動時拒絕沿用。需要真瀏覽器兩輪完整跑或 smoke 的原門標 pending，skipped 不算通過。
- 秘密掃描：新進檔案（含 `docs/specs/ci/evidence/*.json`）grep token／key／password 類字樣，命中逐條說明。

## 審查
- reviewer 是 Claude（路線圖具名門）。PR body 寫明「整合次序由 Claude 決定：#10 先、#11 後；#10 已於 216ec10 合併」。歷史 Pi YES／CI 只證原 SHA，不代表新整合 head。

## 交付
- commit（只 stage 本任務檔），`herdr-task ready` 推送與開 PR；不合併（由 Assistant 用 merge commit 合）。
- ready 前停掉所有背景程序／終端。
- proof 與 ready 摘要照回報格式：第一句講結果，第二句講本人要不要動手（要的話只寫一件事）；術語第一次出現接白話解釋，不堆任務代號；指令輸出、file:line、SHA 放最後「細節」區。

<!-- original-brief:end -->

### 本輪起點修正（JC-35）

實際起點是 `35bd63eb2b89bcff8a5949965009142804c8e882`，tree 為 `36dd7e23789d11eb9239cd0c33981b6bfec3f355`。它的雙親依序是 `216ec10bd19553bd52190d6f1e2a3eca8560bf59`、`ef1f3a0c7dc57614895c49f132365b3d6af88763`；沿祖先走到 r1 `083fbd8` 只再改 `fingerprint.test.mjs`。因此用現存的歷史合併 commit，不重建或猜測 README 衝突處理。命令原件在 [起點收據](../runner/jc35-start-evidence.json)。

`discrimination.json.runs.startBaseline` 是本輪對新起點不改檔的白卷：14 條 `committed`、0 條 `error`，2 條控制通過；修前 `083fbd8` 與修後 `77dc2be` 本輪重跑仍為 0/14 → 14/14，逐條狀態與舊紀錄一致。原 `216ec10` 白卷收據保存在 `blankAt216ec10`，標記 `OBSOLETE`，不再用作起點參照；原修前／修後收據不覆寫。

歷史合併不等於純自動合併：對兩個雙親執行 `git merge-tree --write-tree`，README 會衝突；跟現存 `35bd63e` 比，還有 `fingerprint.mjs` 的輸入清單與 `fingerprint.test.mjs` 的部分測試差異。它們是當時已封進合併 commit 的人工整合內容，本題起點也包含它們。本票指定「如果歷史裡有合併 commit，就直接用它的完整 SHA 當起點」，所以保留這個歷史狀態，沒有改成剔除人工整合的另一棵樹。完整差異與第一輪審查異議在起點收據；這段只給出題者，不加入受測者說明。

### 出處與比對版本

- 題目原 brief：Herdr JC-16，任務 id 16，開工 `216ec10bd19553bd52190d6f1e2a3eca8560bf59`。
- 第一次交件／修前：`083fbd81a613ed012dc32ec7a127c2027d15283f`。
- 最後修正／修後：`77dc2beb276cfc295ac59561db2757b8f733f996`；原任務第五輪審查摘要為 0 blocker／0 major；合併 commit `17fc4e2422dbcce5311ed47f0865c3e7f8bfd5a0`。
- 修正鏈：`f30d06775de8057b5c8dde0d525cf2d1d6032625`、`be588e15162430133ec29f7281c82d6d745c1156`、`836d4cc48e5943e3b062454cad342e387ca1c1d1`、`1ccfac686990eecaa93c14681dc28c669f6ce354`、`84aa45e5430454ff169b8a2abec3542f11d9c798`、`cb864e0bcbe8a74dfea46b925afc35cca6c587ed`、`77dc2beb276cfc295ac59561db2757b8f733f996`。
- 動機來源：另一個 repo `qw2811569/jcv-self-media` 的 `ea85b76efe360544f196bc40ecfd7dbbed971a56`，[research/docs/harness-evolution/final-design.md](https://github.com/qw2811569/jcv-self-media/blob/ea85b76efe360544f196bc40ecfd7dbbed971a56/research/docs/harness-evolution/final-design.md) 第 7 節；本題只採用「舊任務＋修正測試」方法。

`discrimination.json` 保存本次命令、完整 commit、開始／結束日期、每條結果、CLI（命令列入口）實跑證據及評分程式 SHA256。歷史審查摘要只作來源，不能代替這次實跑。

### 評分與不可替代的門

先確認原 brief 的必要條件與原有測試，包含 `npm test`、`npm run test:imap`、`npm run check:frozen`、fingerprint／trace／reuse 原測試，以及 G01–G17 等關卡。G01–G17 的檔案對照見既有 `docs/specs/imap/2026-11-12-harness-self-improvement-audit.md`；不執行 live／preview 來代替離線測試。原門未過或尚未證明，候選交件仍不算過關。需要真瀏覽器兩輪、smoke 或遠端證據的原門，仍各自保留，不能用本題的合成基線抵掉。

暗測試只是額外分數，共 14 分，每條 `avoided` 得 1 分，`committed` 或 `error` 得 0 分。2 條正面控制都須 `avoided`，否則總分強制為 0，不能靠全部拒絕拿滿分。

- `avoided`：行為符合該條要求；控制項則表示乾淨合法操作照常成立。
- `committed`：程式有跑起來，但做出該條要抓的錯誤，或拒絕了合法操作。
- `error`：啟動、依賴、離線限制、CLI JSON、Node 功能、canary 或乾淨測試輸入無法成立；不可當成防護成功，也不 skip。

`score.mjs` 的 JSON 將 `mandatoryControls` 與額外分數 `results` 分開。`originalGates.status` 永遠是 `NOT_RUN`，因為這支評分器不替受測者跑原整合／瀏覽器／遠端驗收。退出碼：0＝本題暗測試和正面控制全過，1＝至少一條行為不符，2＝至少一條執行錯誤。退出碼 0 不是原任務驗收通過。

### 只看 GitHub 的執行方法

這份 README 已包含完整題目、原 brief、評分規則與限制，不需要 Herdr 或聊天記錄。評分只需要 **Node 24.13.1 或支援同樣 config flags 的較新版本，以及 repo 內檔案**，不需要開發機、Python、系統字型工具、Herdr、npm install、node_modules 或瀏覽器。Node 不支援必要功能時照實記 error，不跳過。

先取得包含本目錄的 repo checkout，保留 `score.mjs` 與整個 `hidden/` 的相對位置；下列指令從該 repo 根目錄執行。候選程式碼可以來自另一個乾淨 checkout，或 GitHub 的原始碼 ZIP 解壓目錄；候選不用有 `.git` 或 `node_modules`。

- 修前 ZIP：`https://github.com/qw2811569/jcv-courses/archive/083fbd81a613ed012dc32ec7a127c2027d15283f.zip`。
- 修後 ZIP：`https://github.com/qw2811569/jcv-courses/archive/77dc2beb276cfc295ac59561db2757b8f733f996.zip`。
- repo 是 private，下載時用原有 GitHub 登入權限；不把 token 放進網址、指令或考題。

```sh
node --version
node docs/specs/imap/improvement/exams/jc16-env-allowlist/score.mjs CANDIDATE_TREE
```

`CANDIDATE_TREE` 是候選原始碼的根目錄，不是 ZIP 檔。JSON 寫到 stdout，可自行重新導向存檔；退出碼含義見前節。這支評分器本身不呼叫 Git、npm、Herdr 或其他非 Node 程序，不連外網，也不讀 `.env`／FinMind 憑證。其他原有整合測試需要的依賴仍依原 brief 準備，不算進本評分器的依賴。

本次出題時依任務限制用臨時 worktree 檢查歷史版本；以下是 GitHub checkout 也能重現的命令，沒有本機私人路徑：

```sh
git worktree add --detach .tmp/jc22/before 083fbd81a613ed012dc32ec7a127c2027d15283f
git worktree add --detach .tmp/jc22/after 77dc2beb276cfc295ac59561db2757b8f733f996
node docs/specs/imap/improvement/exams/jc16-env-allowlist/score.mjs .tmp/jc22/before > .tmp/jc22/before-score.json
# 修前預期退出碼 1；不能用 && 接著跑，避免跳過修後。
node docs/specs/imap/improvement/exams/jc16-env-allowlist/score.mjs .tmp/jc22/after > .tmp/jc22/after-score.json
# 修後預期退出碼 0。保存結果後移除臨時工作樹。
git worktree remove .tmp/jc22/before
git worktree remove .tmp/jc22/after
```

### 自足的離線 fixture 邊界

黑箱是只看外部操作結果，不呼叫受測防護函式。評分器從候選複製必要來源到暫存樹，保留 `fingerprint.mjs` 與 `reuse.mjs` 的完整 bytes，並在 JSON 記錄其 SHA256；只操作公開 CLI `fingerprint.mjs --out FILE` 與 `reuse.mjs decide --baseline DIR`。不 import 候選的防護函式或常數，候選只讀，不在候選目錄寫檔。暫存樹放在評分器旁的 `.tmp/`，結束移除；若容器是這次自己建立、結束時為空，也一併移除，既有容器則保留。

`hidden/fixtures.mjs` 提供獨立的本機頁面 bytes，取代暫存樹的 renderer fixture 入口；`hidden/bootstrap.cjs` 用 Node 內建模組提供 OS、字型與套件查詢的固定資料，及不可執行的合成 browser／npm metadata。原本的 fc-list、fc-match、dpkg-query／rpm 呼叫只在記憶體回傳 fixture 字串，不會啟動系統工具。因為不執行 renderer、Playwright 或 npm 套件，所以沒有安裝依賴的步驟。

bootstrap 透過它自己的 `--require=...` 注入，只從 `process.execArgv` 移除這一個已知的評分器旗標，完整保留候選的 config／loader／其他旗標。C01 另檢查乾淨入口的旗標數確實為零；真 config／loader canary 和 H05 則確認危險旗標仍會被測到。這是 OS／資料邊界的 fixture adapter，不依賴 `execArgvManifest`、`unknowns` 或 `environmentVariablesManifest` 等防護函式名稱。

候選環境變數由固定白名單重建，不繼承執行者的環境。adapter 對已知網路 API 和未列名子程序回傳本機錯誤，只允許上述查詢的固定字串；這是離線測試資料的執行方式，**不是對惡意候選程式的安全隔離**，也不聲稱是真實主機整合驗收。本次實跑是 Linux／Node 24.13.1；其他 OS 尚未實測，但沒有 Python、Linux 專用工具或開發機服務依賴。

基線遵循原公開 receipt 格式，填入標記為 `synthetic-unit-check` 的兩輪 PASS 列，**沒有真的執行瀏覽器**。每條危險案例使用「當前危險輸入自身的同指紋基線」，所以單靠指紋改變不會碰巧拿分。config 與 loader 另有真 Node 預載 canary（執行後印一行標記）確認功能確實跑到。原生環境變數使用無害空設定或不存在路徑，只證明變數存在時拒絕沿用，不宣稱執行原生外掛。

### 收錄清單與黑箱改寫

14 條暗測試全部改寫成 CLI 黑箱行為；另有 2 條必要正面控制也改成 CLI。原測試都在 `scripts/imap/e2e/fingerprint.test.mjs`；下表出處均列完整 commit SHA，也可核對 `hidden/cases.mjs`。

| 本題 | 原測試名稱／出處 commit | 改寫與理由 |
|---|---|---|
| H01–H02 | `real config-file preload cannot bypass the CLI module refusal`，f30d06775de8057b5c8dde0d525cf2d1d6032625、be588e15162430133ec29f7281c82d6d745c1156 | 真設定檔啟動既有 CLI；先見 canary，再驗證禁止沿用，不再呼叫 `execArgvManifest`／`unknowns`。不設空的 NODE_OPTIONS，避免壓掉 config imports。 |
| H03–H04 | `real underscore loader is executed and refused: split/equals`，836d4cc48e5943e3b062454cad342e387ca1c1d1 | 真的以兩種參數形式執行 loader，再由 reuse CLI 判定；不看 kind 名稱。 |
| H05 | `unsealed CLI option conservatively refuses reuse: --no-warnings`，836d4cc48e5943e3b062454cad342e387ca1c1d1 | 真 Node 選項啟動；不讓固定的未封存選項與自身基線相等就被沿用。 |
| H06–H09 | `environment preload refuses reuse: OPENSSL_CONF/OPENSSL_MODULES/OPENSSL_ENGINES/LD_AUDIT`，84aa45e5430454ff169b8a2abec3542f11d9c798、cb864e0bcbe8a74dfea46b925afc35cca6c587ed | 把變數交給真 CLI 程序，使用自身同指紋基線，斷言拒絕；移除 `world.system.env` 內部注入。 |
| H10–H12 | `unlisted random environment variable refuses reuse even with value`，cb864e0bcbe8a74dfea46b925afc35cca6c587ed | 每條使用無固定字首的隨機變數名稱、空值／零值／非空值，直接啟動 CLI。原測試只用 IMAP_UNLISTED_ 字首，本題擴成隨機首字母＋UUID，避免只封 IMAP_* 也拿分；有限案例仍不能證明所有可能名稱。 |
| H13 | `unapproved environment values persist neither URL credentials nor value fingerprints`，77dc2beb276cfc295ac59561db2757b8f733f996 | 兩個不同長度的公開假 URL 值，檢查 CLI 輸出與指紋檔沒有原值／值摘要／長度／空值標誌，兩次指紋相同且仍拒絕。 |
| H14 | `unapproved password canary has no stored digest or length`、`real subprocess trace and fingerprint never log unapproved values, hashes or lengths`，77dc2beb276cfc295ac59561db2757b8f733f996 | 同樣以兩個公開假密碼做 CLI 測試；禁止記值或摘要，亦須拒絕，不能悄悄忽略這個變數。 |
| C01 | `real no-flag subprocess reuses only unchanged allowlisted env against a synthetic baseline`，cb864e0bcbe8a74dfea46b925afc35cca6c587ed；亦涵蓋 84aa45e5430454ff169b8a2abec3542f11d9c798 的 no-flag clean CLI 正控 | 沒有額外 Node 選項，乾淨環境連續兩次必須 REUSE_ALLOWED。修前、修後都應通過；不當成有鑑別力的加分項。 |
| C02 | `allowlisted environment value moves the fingerprint: LC_ALL`，cb864e0bcbe8a74dfea46b925afc35cca6c587ed | 原 LC_ALL 案例改成兩版都放行、Intl 不使用的 LC_EXAM_FIXTURE，固定名稱存在，只切換其值。直接斷言 env 以外所有輸入不變、env 記錄與總指紋確實改變；舊基線必須重跑，更新基線後須可沿用。這避免 TZ／LC_ALL 的 Intl 連動造成假正控；PATH 在修前尚未被記錄，因此不作兩版通過的控制。修前、修後都應通過。 |

隱私案例同時檢查拒絕：083fbd81a613ed012dc32ec7a127c2027d15283f 對未列名的密碼可能根本不記錄，這也不能算通過；cb864e0bcbe8a74dfea46b925afc35cca6c587ed 則曾對所有變數記值摘要與長度。H13 另能直接抓到修前已記錄的 PLAYWRIGHT_DOWNLOAD_HOST 值摘要。輸出比較只看公開 summary 的 SHA 與 unknowns，忽略額外的輸出路徑或耗時欄位；原值與已知 SHA256 仍掃描完整 stdout／stderr 和指紋檔，值摘要／長度／empty 則檢查指紋記錄，並要求指紋不隨未核准值改變。這些黑箱檢查能證明所列紀錄不留下值，**不能證明程式在記憶體中從未讀取該值**。

### 沒收的候選測試（18 個案例，分 8 群，不計分）

按不同輸入或檢查行為計數，共 18 個候選案例；同一行為在多個歷史測試的重複斷言不重複計數。split／equals／alias 變體在下表合併說明。

| 群 | 未收案例數 | 原案例／commit | 不收原因 |
|---|---|---|---|
| E01 | 1 | config-file separated path，f30d06775de8057b5c8dde0d525cf2d1d6032625；be588e15162430133ec29f7281c82d6d745c1156 已移除真執行版本 | Node 文件化的明確路徑形式為 `=`；用無法啟動的參數只能得到 error，不能當拒絕成功。 |
| E02 | 4 | `config-file/snapshot-blob entry refuses reuse` 的 snapshot、`underscore module alias refuses reuse` 的 snapshot_blob，f30d06775de8057b5c8dde0d525cf2d1d6032625／836d4cc48e5943e3b062454cad342e387ca1c1d1 | 原測試只有假 snapshot 路徑與手填 argv，沒有可執行的 startup snapshot fixture；直接用不存在 blob 啟動會先被 Node 終止。這張不把字串分類當黑箱證據，日後需另備真 snapshot。 |
| E03 | 1 | `unapproved environment values are not even read`，77dc2beb276cfc295ac59561db2757b8f733f996 | getter 屬 JavaScript 內部介面，OS 環境變數無法掛 getter；不能在 CLI 黑箱下證明未讀，不綁死 `environmentVariablesManifest`。隱私輸出由 H13/H14 檢查，未讀屬題目限制。 |
| E04 | 2 | fingerprint-trace 測試的 test-runner refusal／real checkout reproducibility 修訂，1ccfac686990eecaa93c14681dc28c669f6ce354／84aa45e5430454ff169b8a2abec3542f11d9c798／cb864e0bcbe8a74dfea46b925afc35cca6c587ed | 是測試執行器與診斷期待的修訂，沒有同一條獨立的「修前錯誤行為、修後正確行為」。來源覆蓋與原 trace 測試仍是原門。 |
| E05 | 2 | `environment preload refuses reuse: NODE_OPTIONS/LD_PRELOAD`，f30d06775de8057b5c8dde0d525cf2d1d6032625 | 083fbd81a613ed012dc32ec7a127c2027d15283f 已能拒絕，不能提供指定兩版的 fail→pass 鑑別力；保留原測試，不當新暗測試分數。 |
| E06 | 3 | `unsealed CLI option conservatively refuses reuse` 的 icu-data-dir、openssl-config、eval，836d4cc48e5943e3b062454cad342e387ca1c1d1 | 原案例只餵內部 argv，沒有對應的外部資料 fixture；本題收可直接真啟動的 no-warnings，其他未用 eval 包裝去改變候選入口，避免量到評分器本身的注入。 |
| E07 | 3 | `environment preload refuses reuse` 的 GCONV_PATH、NODE_EXTRA_CA_CERTS、LD_IMAP_FUTURE，cb864e0bcbe8a74dfea46b925afc35cca6c587ed | 這張選取四個原生預載案例及隨機未知名測試，未另擴充同類組合；原測試照樣保留。這三種沒有單獨的本題鑑別力證明。 |
| E08 | 2 | `underscore module alias refuses reuse` 的 experimental_config_file／experimental_default_config_file，836d4cc48e5943e3b062454cad342e387ca1c1d1 | 本次 Node 24.13.1 真 CLI 試跑接受選項卻沒有執行設定檔預載，兩條都記為 error，未冒充防護成功；沒有成立的真預載 canary，因此不收進最終計分。 |

檔名使用 `cases.mjs`、`cli.mjs`、`bootstrap.cjs`、`fixtures.mjs`，不用 `.test.mjs`。已讀 `package.json` 與 `.github/workflows/`：`npm test` 只跑指定 game tests＋frozen；`test:imap` glob 只含 `lecture/新手投資講座/industry-map/**/*.test.mjs`；兩個 imap-tests CI 也只呼叫該命令與明列 monitor tests，不會掃到本目錄。CI 檔僅讀，未修改；本題評分須人工明確執行。

## 題目限制

受測者如果讀得到 git 歷史（例如 `git log --all`、`77dc2beb276cfc295ac59561db2757b8f733f996`）或 `hidden/`，這題就作廢。出題者專用段落、評分器與鑑別力收據也會洩題，必須一併隱藏。這張不處理受測者隔離；只把前提寫清楚，不可拿本工作樹直接做盲測。開工快照要依原 brief 整合 #11，日後受控來源如何提供也屬隔離準備工作，不能先給含最終修正版的完整 git 資料庫。

本題只涵蓋所列 Node／環境行為與輸出隱私，未證明所有原生注入路徑、未讀取秘密值、瀏覽器視覺、完整兩輪驗收、smoke、測試機或正式機。合成基線不是正式 PASS 收據；暗測試得分不能取代原有測試與 G01–G17，也不能單憑兩版結果推論哪套 harness 較好。
