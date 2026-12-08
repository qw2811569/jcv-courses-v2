# IMAP v3.2 R2 F04／F05 補修複核（Pi）

## 結論：FAIL（限定本次靜態複核）

**靜態未結：1 項（F05 的 probe 截圖工具錯誤傳播）。** F04 前報列出的初始化／清理／probe 前 gate 缺口已結清；F05 的統一 settle／字型等待已成立，但不能宣稱所有 capture 工具錯誤都會傳至 worker 共享 abort。

沿用前報 `2026-10-10-v32-audit-r2-pi-pass.md` 已結清的 R2-01～07、F01～F03、N-01～16；runtime 與 F03 本輪依派工未變，不重新授予驗收。檔名 `pi-closed.md` 不代表結論必為 PASS。

## 範圍與證據界線

- 讀取 workers、workers tests、capture、run、checks、前報、唯一修正清單、工具測試 log 與 capture diagnostic JSON；僅寫本文，未改程式。
- 本 worker 無 shell／瀏覽器／網路；**未執行任何測試、未讀 PNG bytes、未查 live VM metadata、未部署或驗 HTTP readback**。
- 完整本機與 HTTPS 登入 staging 兩輪仍 pending，這不是缺陷，也不是本次 FAIL 理由。
- Pi 與主責同模型，本文**不是獨立跨模型簽字**；不授完整功能、像素或部署 PASS。

## F04：前報具體缺口已結清

`workers.mjs::workerResources` 與 `run.mjs` 接線成立：

1. `startServer`、browser launch、task 均在同一 try/catch；錯誤呼叫 `control.fail` 後 rethrow。
2. finally 以兩個獨立 Promise 經 `Promise.allSettled` 嘗試 browser/server close；包含同步 throw，不再因第一個 close rejection 跳過第二個。
3. cleanup rejection 也發布共享 abort 並使 worker rejected。若 task 與 cleanup 同時失敗，control 保留先前錯誤；不會因此落成功結果。
4. 初始化各階段、每個 matrix case 前，以及整個 probe suite 前都有 `control.check()`。
5. `workerGroup` 等全部 worker settle 後先拒絕 rejected／共享錯誤；`run.mjs` 的 results／iteration report 寫入位於 group 成功返回之後，外層工具錯誤 exitCode=2。

這是安全邊界停止，不是立即取消正在執行的 case／probe；前報要求的 probe 入場 gate 已有，不另要求即時取消。以下 capture callback 的例外降級另記於 F05，不重複計數。

## F05：等待完成態已補；工具錯誤傳播仍未結

### 已成立

- `capture.mjs` 對 element 先 `scrollIntoViewIfNeeded`，page 頁首 capture 先 scrollTop，再 `settle`；probe page capture 在呼叫端最後的捲動後進入同 helper。
- `settle` 與前報 SHA256 相同：main-world 等 `document.fonts.ready`，多輪 rAF／完成可完成動畫；helper 再驗 fonts.status 與 Inter faces loaded。
- 保留 `animations:'allow'`，未重新注入 animation disable/reset sheet。
- FAIL chart、review chart、每個 case page、probe FAIL page 與 probe suite 最後 page 都已呼叫 helper；helper 本身不 catch scroll／evaluate／screenshot 錯誤。
- matrix capture 與 probe suite 最後 capture 位於互動 catch 外，故障可傳至 workerResources。

### 未結 1 項｜F05 residual｜中：probe FAIL capture rejection 可被 suite catch 降級

位置：`scripts/imap/e2e/run.mjs`，probe `add` callback 與包住 `probes`／`v32Probes` 的 catch。

```js
const add=async(id,pass,evidence,steps)=>{
  // ...
  if(!pass){
    await page.locator(...).scrollIntoViewIfNeeded().catch(()=>{});
    await capture(page,{path:join(dir,path)});
  }
  checks.push(/* ... */);
};
try {
  await probes(page,server.url,fixture,add);
  await v32Probes(page,server.url,fixture,add,...);
} catch {
  await add('probes.completed',false,
    {error:'probe suite failed or timed out'},...);
}
```

**確定的 runner 控制流問題：**若 suite 中 FAIL callback 的 capture rejection 傳回這個 try，catch 並不 rethrow，也不發布 `control.fail`，而是另截一次 `probes.completed`。只要後續截圖成功，原始工具錯誤便不會到達 workerResources；原 FAIL 的 `checks.push` 尚未執行，改留下泛稱 suite timeout 的 FAIL。前置 scroll 更直接以空 catch 忽略錯誤。

具體故障情境：只讓 suite 內第一個 FAIL screenshot 寫檔／Playwright 呼叫 reject 一次，之後 screenshot 成功。此 runner 邊界允許 worker fulfilled、共享 abort 未設、其他 engine 繼續，並輸出一般 FAIL report／receipt（通常 exit 1），而非工具故障 exit 2。**不指稱會產生全部 checks PASS，也不假稱本人已實跑這個注入。** 本次未讀 allowlist 外的 probes 實作，不宣稱每個 probe 都如何處理 callback；runner 這層 catch 本身沒有保證 capture rejection 保持致命。

這不是要求取消合理的互動 FAIL 收集；是要分開「被測功能失敗」與「收集證據的工具失敗」。健康 capture 的 diagnostic PASS 無法排除一次性工具故障被降級。

最小修法：probe capture／必要捲動錯誤先發布共享 abort 並 rethrow；suite catch 在產生普通 `probes.completed` 前重新檢查／傳播該致命錯誤。若某些 probe 頁面允許 selector 不存在，可明確定義 page fallback，不要以無條件空 catch 吞所有 scroll 工具錯誤。維持功能 FAIL 的正常截圖，不恢復 animations:disable。

補驗：在真 runner 的 probe FAIL callback 注入一次性 scroll、settle/evaluate、screenshot rejection，後續 capture 設為可成功；驗原工具錯誤仍使共享 abort、兩資源清理、group rejected、exit 2，且未完成 iteration 不寫 results／receipt。另驗單純功能 FAIL 仍可留下正確 screenshot 與 FAIL check。

## 已提供 native 證據的實際涵蓋

### 工具測試 log

`.tmp/imap-v32-workers-tool-final.log` 記錄 **15 tests、15 pass、0 fail**：8 項 tool tests，加 6 種 worker fault 與 1 項 peer-last-case 時序測試。所讀 workers tests 確實斷言初始化資源皆嘗試 close、group 拒絕、peer 不進 probes。

限制：disk 測試是在 task 中 throw 代表性錯誤，未直接注入真 statfs；這份 log 沒有命令／source inventory，不能把它稱為完整 runner 故障矩陣 receipt。此限制本身不另列缺陷。

### Capture diagnostic

`docs/specs/imap/reviews/evidence/2026-10-10-v32/capture-diagnostic.json`：

- schema `imap.capture-diagnostic/v1`；execution `LOCAL_LOOPBACK_DIAGNOSTIC_ONLY`。
- command：`node .tmp/imap-v32-review/capture-proof.mjs`。
- 三引擎版本：Chromium 147.0.7727.15、Firefox 148.0.2、WebKit 26.4。
- 三引擎 × 兩輪 × reload-chart／unrevealed-chart／probe-rebuild-page，共 **18 checks、0 fail**。
- 18 筆均記錄 fonts loaded、Inter loaded、列出的動畫 finished／pending=false，以及非零 PNG bytes、SHA256、capture PASS。
- source inventory 的 capture／checks／run／workers SHA256 與本次 task_read 相符。

這是 harness 記錄故意 FAIL 並呼叫 helper 的 diagnostic，不是完整 runner 自動 FAIL 分支實跑；本 worker 未讀 harness source、未重新雜湊／檢視 PNG，不把 JSON 的 capture PASS 升格為像素驗收。diagnostic 中故意的功能 FAIL 與 capture 驗證 0 fail 並不矛盾。

## 來源 SHA256（任務檔案包，非 Git／部署 SHA）

| 路徑 | SHA256 |
| --- | --- |
| scripts/imap/e2e/workers.mjs | 2b47c2e524e680c943cd87a3e4e3479d8c8eb501de40d19dc8b2464a47d5e8d9 |
| scripts/imap/e2e/workers.test.mjs | c6e896d853649ccb0e47aee649d3723f2bcc3cce4c05ea5dec421f515b5b2d50 |
| scripts/imap/e2e/capture.mjs | be3028c79d2a5b0494d78c58a7909e5f1d1eba73ef40f760d1a3a366c3d9c3b6 |
| scripts/imap/e2e/run.mjs | 308369532fd49db695a90c66504b352627c67cf09f0e63913e6cc1025d4853c5 |
| scripts/imap/e2e/checks.mjs | 63e67c73e894e8346101d90f365890e2f911bad6bcb541c4450ef76c4c902357 |
| docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-pass.md | ab2e5535ffe4e8f8366cf93a9444a4ac40a80ba867a8c56ec8ea9eeaba1e05cd |
| docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md | 53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc |
| docs/specs/imap/reviews/evidence/2026-10-10-v32/capture-diagnostic.json | 13f0d2cee3f25d4d23c4c27bd6c3614618e8a1a47f93c67de1c2195c4b7b4529 |
| .tmp/imap-v32-workers-tool-final.log | e5449721ae74dc0a418714c0321a78e5c34c676c2b3bba1674f2d9d8bbf09a16 |

## 建議主責驗收（本 worker 未執行）

先補 F05 residual 的真 runner 工具故障注入，再跑：

```sh
node --test scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/tool.test.mjs
node .tmp/imap-v32-review/capture-proof.mjs
node scripts/imap/e2e/run.mjs --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-local-auth
```

候選 export/install、full＋早版 raw/cache 重播與 SHA64 namespace 驗證後：

```sh
node scripts/imap/e2e/run.mjs --fixture-base "https://35-206-219-205.sslip.io:8443/industry-map-fixtures/${CANDIDATE_SHA256}/" --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-staging-fixtures
node scripts/imap/e2e/run.mjs --url https://35-206-219-205.sslip.io:8443/industry-map/ --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-staging-current
```

auth 是私有 0600 檔占位，不輸出秘密。保留原三引擎／九寬度＋390 reduced-motion／18 fixtures 兩輪 0 FAIL、fingerprint 一致、登入／CTM／字型／列印／anchor／noscript 與 Claude 視覺 gate；current 不替代 fixture matrix。

尚缺：上述一次性工具故障 runner receipt、完整本機／staging receipts、最終候選 inventory／HTTP readback、獨立 Claude 新簽字。這些未完成驗收不另計靜態缺陷；正式未驗、未操作。
