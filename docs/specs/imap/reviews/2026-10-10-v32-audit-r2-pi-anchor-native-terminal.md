# IMAP v3.2 R2 anchor／native preflight 限定 delta 靜態複核（Pi）

## 結論

1. **A1、A2 靜態結清**：entry／reload 各有獨立 check ID，各驗精確 URL、3000 ms visible 等待及 `open`；entry FAIL 不會被 reload PASS 覆蓋。符合 X-01 中「直接用 #detail-N 進站自動展開」的本次測試補強要求，**不代表 X-01 產品修復或 Firefox 已通過**。
2. **native preflight delta 靜態 PASS**：default 保持 Joyce 明確 account/project 的 gcloud 路徑；explicit flag 才使用既有 strict known-host SSH operator，fresh native identity＋sudo 必須先過，共享 check 仍必跑。未發現此 delta 的確定安全控制流缺口；不要求為這條已授權 native 路徑另做 GCP 重登。

Pi 與 Codex 同模型，**本文不是獨立跨模型簽字**。完整矩陣、產品行為、新候選部署及其他靜態範圍外事項仍 pending。

## 範圍與證據方式

只用 task_read／task_write，完整讀取下列來源；只新增本文。未改 code、執行測試／shell、查外部、驗 live host／VM metadata 或操作環境。SHA256 全取自 task_read 回傳，未自行重算。先前報告用來界定 A1／A2，不將其舊 client／失敗證據當成本輪重新讀取的來源。

| 來源 | sourceSha256 |
| --- | --- |
| `scripts/imap/e2e/v32-checks.mjs` | `94a014cd635bb8cc0433b61dc9ba230364b49cfb2e0f9fae005f0a89b64a1b57` |
| `scripts/imap/e2e/run.mjs` | `b8b35e4ae4c446ee0c90da77b80ac8f6c1558647a2a7b332776aa727a54c6c5f` |
| `docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-anchor.md` | `2c5d54d5a9d280e18f9cf905ca44172de4d14cba7621ab9b97f34350c5ee3f0c` |
| `docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md` | `53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc` |
| `scripts/imap/staging.py` | `e9f1461e674e9ee3e8023c95819d043423cd07d699f7dbc2e50e342366b662d8` |
| `scripts/imap/test-staging-native-preflight.py` | `75bdbda62b9bb337c136ab7c0bb7a2019aaac9bcde7b9467555a5937dbcb4abc` |
| `scripts/imap/STAGING.md` | `71a4a26923c3343b0f40fc69acf2c111c788f57d967eeb0cde4ae7a2da2c495d` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/staging-native-route.json` | `c14e77229f36066ce3142a961bb3350fe5de7af7a4210c56a2d7e00df965fed1` |

## 1. Anchor delta

### A1 — PASS（原首次入站展開斷言缺口結清）

sourceSha256：`v32-checks.mjs` = `94a014cd635bb8cc0433b61dc9ba230364b49cfb2e0f9fae005f0a89b64a1b57`；`run.mjs` = `b8b35e4ae4c446ee0c90da77b80ac8f6c1558647a2a7b332776aa727a54c6c5f`。

- 先取第一個實際 `#detail-` href，建立含 hash 的完整 `anchorUrl`；同一 `anchorId`、同一 width 分支 selector 用於兩階段。≤640 為手機卡直屬 details，其餘為桌機列 details。
- `entry`：先 goto about:blank，再 goto 完整 anchor URL；**在 reload 前**完成 URL／visible／open 斷言。
- `reload`：reload 後以完全相同門檻再驗一次。
- 每階段都 `waitForURL(anchorUrl.href, {timeout:3000})`，等 `.expanded` visible，最後要求 `actualUrl === expectedUrl && detailOpen !== null && expandedVisible`。
- visible 等待沿用 runner 的 default **3000 ms**；navigation default 仍 **15000 ms**。這是各操作門檻，不是整個階段總耗時上限。沒有新增 retry、延長門檻或手動設 open 代替產品行為。
- 分別記錄 `details.direct-anchor-entry`／`details.direct-anchor-reload`；runner 的 `add` 是 append，summary 計算所有 FAIL，exitCode 也檢查 FAIL。故首次失敗、reload 成功仍保留 FAIL，不存在後者覆蓋前者。

### A2 — PASS（URL／導航 gate 的階段診斷已補）

sourceSha256：`v32-checks.mjs` = `94a014cd635bb8cc0433b61dc9ba230364b49cfb2e0f9fae005f0a89b64a1b57`。

每階段的 goto／reload、URL 等待、visible 等待都在該階段 try/catch 內。catch 回 `pass:false`，透過 `anchorState(stage,error)` 記錄 stage、href、expectedUrl、actualUrl、hash、readyState、detailCount、detailOpen、expandedVisible 及截短 error，故可以區分 entry 或 reload 丟 hash／未展開。成功也留下同組狀態欄位。

若頁面已毀損而連 `anchorState` 都不能讀取，外層 attempt 仍記該階段 ID 的 FAIL，但 evidence 退回 generic error；這是診斷讀取本身失敗的降級，不會變成 PASS，不把它列為本次 A2 未結或新增環境 gate。

### X-01 產品／完整矩陣 — PENDING（不是本次 delta 缺陷）

sourceSha256：`fixlist-r1.md` = `53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc`；`v32-checks.mjs` = `94a014cd635bb8cc0433b61dc9ba230364b49cfb2e0f9fae005f0a89b64a1b57`；`run.mjs` = `b8b35e4ae4c446ee0c90da77b80ac8f6c1558647a2a7b332776aa727a54c6c5f`。

正式清單 X-01 原文包含「查看明細」與「直接用 #detail-N 進站」都要展開。此次只複核 direct-anchor delta，**不重簽點擊流程、client、所有 anchor 或入口 redirect 的專項覆蓋**；目前 direct-anchor 仍只取第一個 href，基底是當下 page.url()。這些不是此次新增缺口，也不擴增 X-01 規格。

缺少本次 source 的 Firefox／完整 local 與 authenticated staging results、receipt、coverage、截圖；未證原 FAIL 根因或產品修復。A1／A2 靜態結清不能取代 fixlist 的完整矩陣、兩輪相同與跨模型複審要求。

## 2. Native preflight delta

### N1 — PASS（路由與 fail-closed 控制流）

sourceSha256：`staging.py` = `e9f1461e674e9ee3e8023c95819d043423cd07d699f7dbc2e50e342366b662d8`。

- `--native-preflight` 是 global `store_true`，未指定為 false；用法須置於子命令前。未指定時仍執行原 gcloud describe，以 Joyce ACCOUNT／固定 PROJECT、zone 查 name／instance ID／RUNNING。不是 auth 失敗後自動降級。
- `main()` parse 後先呼叫 `target(native=args.native_preflight)`，所有子命令的 upload／remote 操作都在其成功回傳後。`target()` 不論分支，第一步皆以 `check=True` 跑 shared-context check；不能靠 native flag 跳過。
- native 分支固定連 `35.206.219.205`、既有 `chenkuichen` operator。沿用原 key／known_hosts 路徑及原環境覆寫介面；`IdentitiesOnly=yes`、`StrictHostKeyChecking=yes`、指定 UserKnownHostsFile、BatchMode、ConnectTimeout 均保留。沒有建立帳號／key、搬移憑證或新增 accept-new。
- 每次呼叫透過 SSH 現取 metadata：name、id、project-id、**完整 zone `projects/646825037125/zones/asia-east1-b`**、external IP；同時 `sudo -n true` 必须回 0。完整 zone 精確比較已包含 project number，不是只驗 zone 後綴；不另加重複 GCP gate。
- 每個值都須精確符合固定 staging 身分。SSH／shared check 非零、metadata 讀取失敗、JSON 解析失敗、缺欄位或 mismatch 都中止，沒有 fallback 到 cache／另一 IP／gcloud，也不會進入後續操作。SSH subprocess 另有 45 秒 timeout，metadata 每次讀取 5 秒 timeout。
- remote 命令沿用 `sudo -n python3 -I`，參數經 shlex.join；delta 不改 root adapter。Linux sudo 能力不等於 IAM／OAuth 能力，code help 也明確不宣稱驗證 IAM。

### N2 — PASS（identity tests／文件／route receipt 相符，限靜態）

sourceSha256：`test-staging-native-preflight.py` = `75bdbda62b9bb337c136ab7c0bb7a2019aaac9bcde7b9467555a5937dbcb4abc`；`STAGING.md` = `71a4a26923c3343b0f40fc69acf2c111c788f57d967eeb0cde4ae7a2da2c495d`；`staging-native-route.json` = `c14e77229f36066ce3142a961bb3350fe5de7af7a4210c56a2d7e00df965fed1`；`staging.py` = `e9f1461e674e9ee3e8023c95819d043423cd07d699f7dbc2e50e342366b662d8`。

- 三個 unittest 涵蓋 exact metadata＋sudo 0 成功、逐欄位 None／錯值拒絕，以及相同 zone 後綴但不同 project number 拒絕。測試名稱的 missing 以 None 模擬；實際缺 key 經 `.get()` 同樣拒絕。這些是 pure validator tests，不冒充 SSH／shared check／CLI integration tests。
- STAGING.md 保留 default gcloud 說明，新增 explicit native 用法及每次 shared check、固定身分、原 known-host／key、Linux operator 與 OAuth／IAM 界線。global flag 的範例位置正確；文件與 source 無確定控制流矛盾。
- route receipt 的 native identity 與程式常數一致，`sourceSha256` 正好對應本輪 staging.py。receipt 記 tests=3、fail=0、stagingMutations=0、cloudOAuthRefreshed=false、iamOwnerReverified=false，沒有宣稱候選部署或 IAM／OAuth 驗收。
- receipt 為既有成功紀錄，不是本 worker 新執行結果，也不能替代未來每次操作的 fresh preflight。Pi 未獨立查驗其中 proofSha256 的原始證據。

### N3 — PENDING（範圍外執行／adapter 證据，不增設阻擋 gate）

sourceSha256：`staging.py` = `e9f1461e674e9ee3e8023c95819d043423cd07d699f7dbc2e50e342366b662d8`；`STAGING.md` = `71a4a26923c3343b0f40fc69acf2c111c788f57d967eeb0cde4ae7a2da2c495d`；`staging-native-route.json` = `c14e77229f36066ce3142a961bb3350fe5de7af7a4210c56a2d7e00df965fed1`。

root remote adapter 的 project/name guard 是派工與文件提供的既有控制；其 source 不在此次可讀包，未獨立重簽 adapter。shared checker、真 known_hosts／key、live VM 身分與新候選部署也未由 Pi 操作驗證；receipt 明確記 0 mutations。這些是靜態範圍限制，**不是已發現安全缺口，也不是要求重新授權既有 native 路徑或 GCP 重登的理由**。先前 gcloud auth 失敗不推翻既有 authorized SSH operator 成功；IAM／OAuth 本輪未驗。

## 建議主責驗收（Pi 未執行）

在主責已核對的開發工作樹執行；如同 source 的矩陣已在跑，先保留該輪結果，不重複搶資源。

```sh
# 本地 pure identity tests；不呼叫雲端或 SSH
python3 -B scripts/imap/test-staging-native-preflight.py

# 既有授權 native 路徑的 fresh status；非部署，無需先 GCP 重登
python3 scripts/imap/staging.py --native-preflight status

# signed-top Firefox：九寬度＋runner 自加 390 reduce，兩輪
node scripts/imap/e2e/run.mjs --fixtures signed-top --browsers firefox --widths 320,375,390,414,768,1024,1280,1440,1920 --repeat 2 --out .tmp/imap-v32-r2-anchor-firefox

# 完整 local：預設全 fixtures／三引擎／九寬度＋390 reduce／probes
node scripts/imap/e2e/run.mjs --repeat 2 --out .tmp/imap-v32-r2-anchor-local
```

候選尚未部署；authenticated staging 完整矩陣需在主責按既有授權流程裝妥候選、核對 bytes 後執行，不將本報告當部署完成或正式批准。以下只作後續驗收模板，候選 SHA 與私有 0600 auth 路徑必須由主責換成實際值：

```sh
node scripts/imap/e2e/run.mjs --url https://35-206-219-205.sslip.io:8443/industry-map/ --fixture-base "https://35-206-219-205.sslip.io:8443/industry-map-fixtures/${CANDIDATE_SHA256}/" --auth-file /PRIVATE/imap-auth.json --repeat 2 --out .tmp/imap-v32-r2-anchor-staging
```

核對最終 source inventory、兩個 anchor check ID 均有結果、完整 coverage、每輪 0 FAIL、兩輪 fingerprint 相同。任一失敗保留 stage evidence／log／截圖，不降門檻；小矩陣成功不能替代全矩陣。本文無新增 delta 未結事項，pending 不授產品／Firefox／部署 PASS。
