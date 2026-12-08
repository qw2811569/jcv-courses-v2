# IMAP v3.2／N-57 resume2：Pi anchor/network delta 靜態複審

## 結論

**STATIC PASS（僅本輪 anchor/status 同步 delta）**。所讀程式與診斷收據支持：先等當前文件完成正常 status 讀回，再由測試刻意 unload；完整帶錨點入站／reload 後也等新文件讀回。未發現本 delta 引入的具體阻擋 bug，未發現以過濾取消或放寬 timeout 掩蓋真網路失敗。

這不是完整驗收 PASS。Pi 本輪只透過 `task_read` 靜態讀取、以 `task_write` 寫本報告，沒有執行 browser、測試、shell、安裝、部署或修改來源；沒有參考另一模型同輪報告。已結 layout findings 不重審。execution root 依 brief 為 `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；worker 只有檔案包，未自行驗證 live VM metadata／實體工作樹。

## 1. 競態證據與界線

- `before.json`：僅 status response 控制延遲 500ms。request 7 在 17361ms 發出；17588ms `details.direct-anchor-entry` 已 PASS、`readyState=complete`、明細展開，但尚無 request 7 完成事件；17617ms 該請求出現 `NS_BINDING_ABORTED`，接著 request 9／重新入站。這支持「測試下一個 reload 取消上一頁 pending status fetch」，不是正常網路失敗應被忽略的理由，也不證明其他資源 load 是唯一根因。
- `after.json`：同為 500ms 延遲，request 7 在 18289ms 完成，18398ms 才記 entry PASS；request 9 在 18429ms 開始。reload 的 request 10 在 19075ms 完成，19181ms 記 reload PASS。兩次 evidence 均有 `statusText: 正常：早版已核對`；23259ms 結束，`failedRequests=[]`、`failedChecks=[]`。
- `source.json` 的修後 `v32ChecksSha256` 與本輪工具回傳來源 SHA 相同。`run.mjs`、`checks.mjs`、client SHA 也與 `stopped-full.json` 所列停止前來源相同；這三個檔案的收據支持 unchanged。未取得修前 `v32-checks.mjs` 整檔，不能聲稱自行做過完整逐行 diff。
- `stopped-full.json` 記載第一輪 540 matrix＋3 fault suite、58,797 checks、0 FAIL；第二輪 `heat-8-firefox-414-normal` 的 `network.failed` 為 status.json 取消。它標示 `VERIFIED_ARCHIVE_CONTROLLED_STOP_NOT_ACCEPTANCE`，**不得計作完整兩輪 PASS**。

## 2. 真網路失敗是否保留

**保留。** `scripts/imap/e2e/run.mjs` 仍將每個 `requestfailed` 推入 `badRequests`，沒有依 status.json 路徑、`NS_BINDING_ABORTED`、browser 或 anchor 階段排除；4xx/5xx 也仍記錄。唯一可见 HTTP 例外是既有 credentials 導航 401 條件，不是本 delta 的取消過濾。`network.failed` 仍要求 `badRequests.length===0`，跨 origin 阻擋與 `network.external` 也仍存在。

client `refreshStatus()` 每次先將 class reset 為 `status`，然後依序 `await fetch`、檢查 `response.ok`、`await response.json()`、校驗 release／deadline／狀態，只有 normal 分支加 `.ok`；fetch、HTTP 或 JSON 失敗不會由本次 refresh 設為 `.ok`。因此新增 gate 不會把 loading 期間殘留的「正常」文字當成本次成功。讀回失敗／非 normal 時，`statusReadback()` 在既有 3000ms 上限失敗，anchor attempt 記 FAIL，而非跳過檢查後仍 PASS。

`page.setDefaultTimeout(3000)`、navigation timeout 15000ms 與兩個新增 `waitForFunction(...,{timeout:3000})` 的設定清楚可見；未放寬 timeout。client 的 `setInterval(refreshStatus,30000)` 保留。等待 product 自行 fetch 的結果，不注入 class／文案，不 stop polling，也不清空失敗陣列。

## 3. direct anchor 語意是否保留

**保留，且增加狀態讀回條件。**

- entry 仍先 `goto('about:blank')`，再 `goto(anchorUrl.href)`，不是只改目前頁面的 hash，也不是用既有開啟明細冒充首次完整入站。
- reload 仍呼叫真正的 `page.reload()`；沒有替代成 hash 導航或 DOM 展開。
- `anchorUrl` 保留來源 URL 並設定原連結 hash；仍等精確 URL，PASS 要求 `page.url()===anchorUrl.href`。
- width≤640 仍定位對應 direction-id 手機卡的直屬 details，桌機仍定位該 detail row 的 details；必須有 `open` attribute 且 `.expanded` 真正 visible。
- evidence 保留 expected/actual path、hash、readyState、detailCount、detailOpen、expandedVisible，新增 `statusText`；PASS 額外要求 `/^正常/`。client 本來的 `expandAnchor()` 初始化／hashchange 行為未改。

等待 `.ok` 是在完整導航發生之後，沒有在測試內呼叫 `expandAnchor()` 或設 `details.open`，所以明細失敗仍會暴露。pre-unload 的 gate 若失敗，該 stage 不會完成導航並將記 FAIL；這是 fail-closed，不是弱化 direct-anchor 驗收。

## 4. 未解風險／不能外推的範圍

1. `.ok` 是 product 狀態讀回 gate，**不是整頁 network-idle 證明**。從 gate 返回到 unload 之間仍有排程窗口；若 30 秒輪詢恰開始，或既有 refresh 發生重疊，不能只憑 `.ok` 保證任何 pending request 都不存在。單頁診斷支持已重現的 entry→reload 競態改善，不能證明所有矩陣時序；這不是已證實的新 delta bug。真正取消依然會被 `network.failed` 捕捉，應由完整重跑確認，而非新增 filter。
2. 本次 normal anchor gate 不適用於刻意 delayed/stopped/fault 頁面。runner 正常矩陣走 `checkPage()`，fault suite 走獨立 `probes()/v32Probes()`；本包沒有這些 probe 原件，未重新審核故障 suite 內容，需主責保留故障回歸。
3. runner 的 `network.failed` 判定仍在 captures／context.close 之前，不能據此宣稱涵蓋關頁時所有晚到事件；這是 unchanged 的驗收取樣邊界，不是本輪新增問題。
4. 缺修後三引擎 smoke、完整 local/HTTPS 兩輪、回歸實跑收據。native 診斷的執行腳本／完整命令與 browser 版本不在所讀包內；封存 tar 與 1043 檔原件亦未由 Pi 開啟或重新算 hash。下列 archive SHA／第一輪 fingerprint 是收據記載，不冒充本人實驗。

## 5. 已讀原件與 SHA256

以下相對路徑皆相對於上述 execution root；SHA 由 `task_read` 隨整檔回傳，不是手算或自行執行 hash。未讀其他模型報告。

| 原件路徑 | SHA256 |
| --- | --- |
| `scripts/imap/e2e/v32-checks.mjs` | `2b8ada221061d9467f39296e2167294d4f2d1c38bf4386bfd60b59347b0411f1` |
| `scripts/imap/e2e/checks.mjs` | `a26c3cb7be6e944463e58ff527e5fbbea9896511c4a477a1fa583c406cf06bb1` |
| `scripts/imap/e2e/run.mjs` | `a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a` |
| `lecture/新手投資講座/industry-map/render/page-v3-client.js` | `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-anchor-network.md` | `f16372091c6006f5e872e950379c2e6d9ebbbeed9aa7d98aa7597466c995cec9` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/resume2-anchor-network/source.json` | `45179e5becc1fd6d1e2536069c0d7664f09363795542dd02d5dcf5a2993db53a` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/resume2-anchor-network/before.json` | `c683b050a649a4109872cd063369007dfc621c025463f95fe1291d8785db2a93` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/resume2-anchor-network/after.json` | `d1f874482e68ed29a243c02afb2d7d6f2008be0b9a54a6fa9380811ac839a71e` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/resume2-anchor-network/stopped-full.json` | `15df43eb1b52afd493f059a359f3dce358d2eb9c4f802509d47726b9b94b36d7` |

停止前完整原件封存位置（僅引用收據）：

- `/home/chenkuichen/.local/share/jcv-imap-v32-resume2-evidence/first-full-attempt-stopped.tar.gz`
- archive SHA256：`fa8243fecefa3f2bf02bbf4f49ca121d42e84c6beb9b875c12835b3f8c42c6c3`
- 第一輪 fingerprint：`4201551ca17e7e34ddf3b29f9f5c1ef652bb5e3143f814fe894340f5c71f5457`
- 修前 v32 checks SHA（只見於 stopped-full 收據）：`9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87`。

## 6. 建議主責驗收（Pi 未執行）

先核對工作樹／來源 SHA、協作與資源准入，使用新 output 目錄保留舊證據；不更動正式站。以下 CLI 參數均取自已讀 `run.mjs`：

```sh
# 三引擎縮小 smoke：覆蓋出錯 fixture／414 與桌機，另自帶 390 reduce；full 觸發 fault suite。
node scripts/imap/e2e/run.mjs --fixtures full,heat-8 --browsers chromium,firefox,webkit --widths 414,1280 --repeat 1 --page-concurrency 1 --out .tmp/imap-v32-resume2-anchor-smoke

# 全本機矩陣＋fault、完整兩輪；default fixture/width/browser 選擇不縮減。
node scripts/imap/e2e/run.mjs --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-anchor-local-full
```

HTTPS 需主責提供／核對已授權 fixture bundle SHA、0600 auth 檔路徑與合適 audit clock，不能從共享快照猜值。下式為模板，不是可直接執行的實值命令：

```sh
node scripts/imap/e2e/run.mjs --fixture-base 'https://<已授權測試HOST>/industry-map-fixtures/<BUNDLE_SHA256>/' --auth-file '<既有0600-auth檔>' --clock '<已核對ISO_DATE_TIME>' --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-anchor-https-full
```

檢查每次輸出 `receipt.json`／`run-N/results.json`：完整 coverage、兩輪各 0 FAIL、repeatability PASS、sourceFiles 無 drift；不得將 smoke／單頁診斷代替完整矩陣。確認 entry/reload 正常文案、真 URL／明細語意及 `network.failed` 仍零失敗；如再見取消，交付具體時序診斷，不濾錯。另跑原工單既有 regression；其精確命令不在可讀包內，請主責採用原工單已定入口，本報告不杜撰。
