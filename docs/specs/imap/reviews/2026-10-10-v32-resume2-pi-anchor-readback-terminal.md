# IMAP v3.2／N-58：Pi anchor error-readback 最後 delta 靜態複審

## 結論

**STATIC PASS（僅 N1／N-58 診斷讀回 delta）；N1 可靜態結清。** 缺 `#status` 時已不再由 diagnostic locator 等待後二次拋錯：`readyState`／`statusText` 由同一次 `page.evaluate()` 讀取，缺節點為 `null`，原始 timeout 留在 evidence。未發現本 delta 引入的具體阻擋 bug。

本結論不是完整 local／HTTPS／regression PASS。Pi 只使用 `task_read`／`task_write`，沒有執行 browser、tests、shell、install、deploy、source edits 或再派工；只讀自己的前份 anchor-network-terminal，沒有讀另一模型複審。execution root 依 brief／receipt 為 `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；受限檔案包不能自行核對 live VM metadata／實體工作樹。

## 1. N1 修補及成功路徑不變

最新 `scripts/imap/e2e/v32-checks.mjs` 中：

```js
const {readyState,statusText}=await page.evaluate(()=>({readyState:document.readyState,statusText:document.getElementById('status')?.innerText??null}));
```

- 沒有對缺席的 `#status` 呼叫 locator `innerText()`；DOM 查找立即得到 `null`，不額外引入 selector timeout。catch 仍回傳 `pass:false`，並由 `anchorState(stage,error)` 保留 `String(error.message).slice(0,1500)`，不是 generic error。
- 正常分支仍要求精確 `page.url()===anchorUrl.href`、details open、expanded visible 及 `/^正常/.test(evidence.statusText)`；`null` 不符合正常 prefix。沒有把缺節點或 timeout 轉為 PASS。
- pre-unload／導航後 `statusReadback()` 均保留 `.ok` gate 與 `{timeout:3000}`。entry 仍先 `about:blank` 再完整 `goto(anchorUrl.href)`；reload 成功路徑仍是真 `page.reload()`；手機／桌機定位與展開等待不變。
- `run.mjs` SHA 與 Pi 前份報告一致：operation timeout 3000ms、navigation timeout 15000ms、4xx/5xx 與所有 `requestfailed` 記錄、`network.failed` 零失敗要求都保留，沒有新增 status cancellation filter。
- client SHA 也與前份一致：刷新先重設 status class，正常讀回才加 `.ok`，HTTP／JSON／讀回錯誤不加 `.ok`，`setInterval(refreshStatus,30000)` 保留。

本輪未取得前版 v32-checks 整檔，不能冒充自行完整 diff；以上以最新整檔、前份 Pi 靜態結論與本輪收據交叉核對。

## 2. 原生 controlled-403 證據核對

`receipt.json` 的來源 SHA 與工具回傳最新 v32-checks SHA 完全相符；其三個 proofFiles SHA 均與實讀 native 原件相符。`native.json` 與 `native.log` 關鍵時序一致：

| elapsedMs | 事件／結果 |
| --- | --- |
| 1789 | 初頁延遲 500ms 的 status requestfinished |
| 1801 | `navigation-error-armed` |
| 15377 | 導航到 about:blank |
| 15394 | request 6 首次完整 anchor 入站被受控 403 HTML 替代 |
| 15430 | 實際 `/industry-map/current/#detail-1` 導航完成 |
| 18476 | `details.direct-anchor-entry` FAIL，保留原 3000ms timeout |
| 21488 | `details.direct-anchor-reload` FAIL，保留原 3000ms timeout |
| 24492 | 錯誤頁 `keyboard.tab-focus` FAIL |
| 24496 | expected-failure guard PASS，兩個 anchor failures |

兩個 anchor evidence 均有：`expectedPath=actualPath=/industry-map/current/#detail-1`、`hash=#detail-1`、`readyState=complete`、`statusText=null`、`detailCount=0`、`detailOpen=null`、`expandedVisible=false`、`error=page.waitForFunction: Timeout 3000ms exceeded.`。這直接支持缺 status／details 頁面仍 FAIL，且診斷沒有再次 selector timeout 而丟失原錯誤。

**重要界線：reload stage 在錯誤頁的 pre-unload status gate 就失敗，trace 沒有第二次 reload 導航。** 證据支持 entry 入站後錯誤讀回，以及 reload stage 的前置失敗讀回；不能宣稱已獨立覆蓋「實際 reload 導航後再回 403」場景。這符合既有 fail-closed 流程，不是本 delta 新 bug。

`native.mjs` 明確在初次 status 讀回後 arm，不以 request count 猜首次 anchor 入站；403 body 不含 status／details。guard 檢查兩個 anchor 均 FAIL、null、count 0、complete 及原 timeout。前兩次 request-count 注入只命中 reload、guard FAIL，依 receipt 不採認；其原 traces/logs 不在本包，Pi 未查驗。trace 的 phase 名稱由上一 assertion 更新，故 403 顯示 `query.code-name-spacing`；實際 URL/hash、about:blank 與事件序列仍可確認首次 anchor 入站。

此 native harness 只記錄 `requestfailed`，沒有正式 runner 的 HTTP response 壞狀態收集；因此 `failedRequests=[]` **不代表 403 通過 `network.failed`**。正式 runner 仍會收集 403。expected-failure guard PASS 不是正常矩陣 PASS；也不將錯誤頁的局部 layout PASS 當正常驗收。

## 3. 未解範圍

- 缺最新 `bcf5f7…` 成功路徑三引擎 smoke、完整 local／HTTPS 兩輪與 regression 實跑收據，仍須主責驗收。
- brief 所述舊 `2b8ada…` heat-8 smoke（414 normal／390 reduce、兩輪各 6 cases／651 checks／0 FAIL、完整 bytes 一致、208 秒）是前版證據；本包沒有該 smoke 原件，不採作最新 delta 的執行證明。
- `.ok` 仍不是全頁 network-idle 保證；30 秒輪詢與 unload 排程窗口等前份風險未由此診斷消除。真取消仍應被 `network.failed` 捕捉，不能濾錯。
- DOM evaluate 在 execution context 已毀損／page closed 等情況仍可能失敗；本修補針對「活著的錯誤頁缺節點」，不宣稱所有導航失敗都可讀回。沒有本輪新增具體重現，故不重開 N1。
- 本工單不定論底層 WPE 唯一根因；不外推正式環境、部署或完整驗收。

## 4. 最新來源 SHA256 與已讀證據

SHA 均為 `task_read` 回傳，不是 Pi 執行 hash。下列來源相對於 execution root：

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/e2e/v32-checks.mjs` | `bcf5f7daaee9591c3463ef7866442e3e245e5d73bbad3764ac0d1ae923a45b9e` |
| `scripts/imap/e2e/run.mjs` | `a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a` |
| `lecture/新手投資講座/industry-map/render/page-v3-client.js` | `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5` |

另讀：

- `docs/specs/imap/reviews/2026-10-10-v32-resume2-pi-anchor-network-terminal.md`：`8e0ad3273740c17adf005b1f1d619a4b3f2f1d3f638eb7c9d174eb0817501cbc`
- `docs/specs/imap/reviews/2026-10-10-v32-resume2-anchor-error-readback.md`：`a59cfa5e127129eb71fb794401cd6aba403eb99e49a6f65896bd8a3c37af1945`

以下在 `docs/specs/imap/reviews/evidence/2026-10-10-v32/resume2-anchor-error-readback/`：

| 檔案 | SHA256 |
| --- | --- |
| `receipt.json` | `c49ba95805b42a72142bbc3139039eeaa171d490f47e707384c653fa2dcdd48d` |
| `native.json` | `ac03303af38ab22f60db332df364059647d1789bb914a10ab14bdc24050087f7` |
| `native.log` | `df1f6c11d5b8a052b86c696bbf33e5efed5afe4485ea2ba92eef3fb632b6b479` |
| `native.mjs` | `d3ae754e996ccab60f8dec70b7a72376e07708a3f30dceb2cc40814da10244ee` |

## 5. 建議主責驗收命令（Pi 未執行）

先核對 execution root／VM、協作資源准入與上述 source SHA；使用新 output，不覆蓋前版證據。

```sh
# 最新 delta 成功路徑：每輪三引擎 × (414 normal + 自帶 390 reduce)。
node scripts/imap/e2e/run.mjs --fixtures heat-8 --browsers chromium,firefox,webkit --widths 414 --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-n58-smoke

# 完整本機矩陣＋fault suite，不縮減預設覆蓋。
node scripts/imap/e2e/run.mjs --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-n58-local-full
```

HTTPS 下式僅模板；缺已授權 fixture bundle SHA、既有 0600 auth 檔與 audit clock 實值，請主責核對，不從共享快照猜值：

```sh
node scripts/imap/e2e/run.mjs --fixture-base 'https://<已授權測試HOST>/industry-map-fixtures/<BUNDLE_SHA256>/' --auth-file '<既有0600-auth檔>' --clock '<已核對ISO_DATE_TIME>' --repeat 2 --page-concurrency 1 --out .tmp/imap-v32-resume2-n58-https-full
```

核對 `receipt.json`／兩輪 `results.json`：最新 sourceFiles、coverage、各輪 0 FAIL、repeatability PASS／完整 bytes 一致；正常 entry/reload 文案與明細、runtime／network 均不得放寬。regression 精確命令不在可讀包內，沿用原工單既定入口。若重跑 controlled guard，receipt 原命令為 `node .tmp/imap-v32-review/resume2-anchor-error-readback.mjs`，須先確認原腳本 SHA；封存 `native.mjs` 的相對 imports 是原 `.tmp/imap-v32-review/` 位置用的，不可直接在 evidence 目錄執行當成同一驗證。
