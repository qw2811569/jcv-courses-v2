# IMAP v3.2 R2 F03／runner delta 靜態複審（Pi）

## 結論：FAIL（僅靜態）

**F03 已結清；前報 R2-01～07、F01／F02、N-01～16 的靜態結清沿用。本次 runner delta 尚有 F04／F05，不能宣告全部靜態未結為零。** 檔名依派工指定使用 `pi-pass.md`，不代表本文結論為 PASS。

不是把完整兩輪／staging pending 當成 bug；也沒有發現新的研究數值或排名錯誤。

## 範圍與證據界線

- 已讀前報 `docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-final.md`、唯一修正清單及下表最新 bytes。本次重點是 B1 圖註／新增斷言，以及 runner 截圖與跨 engine 中止控制。
- 只有 task_read／task_write，僅寫本文，未改程式。無 shell、Git diff、瀏覽器、live VM metadata；**未實跑測試、未部署、未驗 HTTP bytes**。
- 「499 單元工具」與「Firefox 邊界 1528 checks、0 FAIL」是主責回報，不是本 worker 的測試 receipt。
- WebKit 重現 JSON 的七筆皆記錄 `fonts.status=loaded`、Inter face `loaded`、`capture=PASS`；本 worker 只讀檔，沒有重現。該 JSON 沒有 source inventory、執行命令或 engine/version 欄位，不能泛化為完整矩陣或所有 capture 分支的證明。
- 完整本機／HTTPS 登入 staging 兩輪、像素複審與候選 manifest/readback 仍 pending。Pi／Codex 同模型，**不是獨立跨模型簽字**。
- 沒有查外部行情、手算時間戳或推翻研究結論；未重審 allowlist 外依賴。

## F03：PASS／靜態結清

`lecture/新手投資講座/industry-map/render/page-v3.mjs` 的 B1 圖註現在是：

> 同座標方向合併為一點；點選可讀完整成員。數字對應下方標示；空心表示負估值空間。參考線：總分 50、估值空間 10%；優先席另需可比、無重大缺口。

與 `page-v3-chart-data.mjs` 的同 total/upside 分組、`page-v3-charts.js` 的 `names.join('、')` 點讀值一致；B1 文字表仍逐 `data.scatter` 列完整成員。這兩個 runtime 檔及 fixtures 的 SHA256 與前報相同。

`new-discoveries.mjs::B1.grouped-point-copy` 已接入：

1. 分組 `names.length` 加總等於 `DATA.scatter.length`。
2. 每個分組成員名稱都存在 B1 完整文字表。
3. 找第一個多成員 hit circle，以 focus＋Enter 核對該組所有名稱在 readout。
4. 圖註包含新合併句，且不含舊「一點＝一方向」。

呼叫鏈仍為 `run → checkPage → v32Checks → newDiscoveries`。tie／all-zero／all-negative 的 fixture 分組來源未變。新增斷言只互動抽驗第一個多成員組；其他組的完整 readout 由同一未變 renderer 的 `names.join` 靜態支持，不能把這個斷言說成逐組實跑。

## runner delta：成立部分

- `checks.mjs::settle` 仍在 page.evaluate 的 main world 等 `document.fonts.ready`，以多輪 rAF／`a.finish()` 完成可完成動畫。
- 七圖 review capture 分支確實逐圖 `scrollIntoViewIfNeeded → settle → screenshot(animations:'allow')`。這條路徑沒有重新注入 disable/reset animation sheet，靜態上符合避免二次動畫 reset 的目的。
- `checks.mjs`、`v32-checks.mjs` 與 chart runtime SHA256 沒變；`font.loaded` 的 `fonts.check`＋Inter face loaded、原 CTM 字級檢查未被移除。所讀 runner 無 PW_TEST 或字型／CTM bypass flag。
- engine `Promise.allSettled` 後先查 rejected，再寫 results／receipt；若 worker rejection 正常傳至此處，本輪不會產生成功報告，外層 exitCode=2。FAIL checks 仍會使最終 exitCode=1。
- matrix 內 disk gate／launch／未吞掉的 capture 錯誤在 worker try 內時，會設定共享 `abortError`；其他 engine 的下一個 matrix gate 會退出。**這不是立即取消正在進行的 case，也未覆蓋所有 worker 故障，見 F04。**

## 新增未結

### F04｜中｜共享 abort 未涵蓋 worker 初始化／清理，且 probe suite 無中止 gate

位置：`scripts/imap/e2e/run.mjs` 的 `engines.map(async engine => …)`。

可搜尋原碼：

```js
const server=fixtures.size?await startServer(...):null;
let browser;
try { /* launch / matrix / probes */ }
catch(error){abortError??=error;throw error;}
finally{await browser?.close();await server?.close();}
```

**確定的控制流缺口：**

- `startServer` 位於 try 之前。它若 reject（例如 bind／資源故障），worker 雖 rejected，但完全不設 `abortError`。其他 engine 不會由共享 gate 停止；`allSettled` 必須等它們跑完才把故障交給外層。
- finally 中的 close reject 也不會進入前面的 catch。若 `browser.close()` reject，`server.close()` 更不會執行；若沒有先前錯誤，共享 abort 仍是 null。
- `if(fixtures.has('full'))` 的 probe suite 前沒有檢查 abort。其他 engine 在最後 case 中才得知同伴 disk/tool failure 時，仍可能繼續進入整個故障注入 suite，而非結束。

影響是故障時持續跑大型矩陣／probe 或未可靠釋放 server，**不是 rejected worker 被寫成 PASS**；後者已有 rejected gate 防住。這仍不符合本次「任一工具故障／磁碟 gate 使其他 engine 關閉」的要求。

最小修法：將初始化納入 worker 的統一錯誤／清理邊界；清理兩項資源各自保證嘗試，清理失敗也發布共享 abort；在 probe 前加入中止 gate。保持 allSettled 後 rejected 必拒絕落成功報告。

主責補驗：注入單一 engine 的 startServer／launch／browser.close／server.close 失敗與 disk gate 失敗；包含同伴正處最後 case 的時序。驗其他 worker 到安全邊界停止、兩類資源皆嘗試關閉、exit 2，且未完成 iteration 不產生成功 results／receipt。

### F05｜低｜改 animations:allow 後，「每次 capture 都先 settle」未由 runner 保證

位置：同檔的 FAIL chart capture 與 probe capture 分支。

FAIL chart 分支直接：

```js
await page.locator('#'+chart).screenshot({...,animations:'allow',timeout:20000});
```

它沒有 review 分支的 `scrollIntoViewIfNeeded → settle`。probe `add` 的失敗截圖只有 scroll，接著 screenshot；probe suite 最後的 screenshot 也沒有 runner 層 settle。

**不能以 checkPage 開頭的 settle 代替 capture 前 settle：** `v32Checks::details.direct-anchor` 在後段 `goto`＋`reload` 重建頁面；checkPage 最後還有鍵盤操作。截圖 locator 自動捲動又可能觸發 lazy reveal。先前頁面／先前視口已完成的動畫，不保證這些新動畫已完成。`animations:'allow'` 不再提供原 disable 模式的動畫完成處理。

因此七圖重現 PASS 足以支持「已 settle 的 capture 可用 allow」，不足以證明其他分支也在完成態取圖。本項是**截圖證據穩定性缺口**，不宣稱已實測到空白或字型卡死；也不主張恢復 animations:disable。

最小修法：統一 capture helper，所有 element capture 先明確 scroll、再 await settle；page capture 在最後可能觸發 reveal 的 scroll 後 settle。字型／settle／capture 工具失敗不要當成成功 capture。probe 呼叫端也走同 helper，而不是假定上游曾等待即可。

主責補驗：在 reload 後／未 reveal 卡片上強制一項 chart FAIL；另在 probe 重建頁面後強制失敗。驗 capture 前 Inter loaded、有限動畫均非 running/pending，保留 allow，並核對產出 PNG／截圖路徑；三引擎兩輪驗證一致性。

## 來源 SHA256（任務檔案包，非 Git／部署 SHA）

| 路徑 | SHA256 |
| --- | --- |
| lecture/新手投資講座/industry-map/render/page-v3.mjs | b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc |
| lecture/新手投資講座/industry-map/render/page-v3-chart-data.mjs | 8e201dc2a53ff2e1b5d42da07b268399b6fa1fe86cfd7119ded21d83851f94fa |
| lecture/新手投資講座/industry-map/render/page-v3-charts.js | 60c41a9ba53d4229d7c3d34325ff62085c2588ec1c78773cb9e6196f2413e0f0 |
| scripts/imap/e2e/new-discoveries.mjs | 8a7f480187fc29949a2597572ba839d988c0a2ad158dd2cc495a6010cc57472c |
| scripts/imap/e2e/run.mjs | 0daf7d6b33f5eb5fd7899059e7f4bd54aba46d7a1fe12b3219adf2aafcd7a62f |
| scripts/imap/e2e/checks.mjs | 63e67c73e894e8346101d90f365890e2f911bad6bcb541c4450ef76c4c902357 |
| scripts/imap/e2e/v32-checks.mjs | 182633d12dd6d907fa045888addee06d3801df77f76d5d77ee7f545326e5dc00 |
| scripts/imap/e2e/fixtures.mjs | 10ac5e5ecf0ac0c1e63faf05629f506b0e60a7b505363818f40985b60fa7a1c5 |
| docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-final.md | fa21f4ec07c5a312af713196077ffac8cf5c25bf0ce5b605cb002b72b9d6502f |
| docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md | 53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc |
| docs/specs/imap/reviews/evidence/2026-10-10-v32/webkit-screenshot-repro.json | 7a8ae4c203fc3e93e7ae91d6aeae0d4a9a8648ebce9dc4881453f13c014803e5 |

## 建議主責驗收（本 worker 未執行）

先修並補上述 fault/capture 分支驗收；再跑：

```sh
node --test scripts/imap/e2e/tool.test.mjs
node scripts/imap/e2e/run.mjs --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-local-auth
```

候選 export/install、full＋早版 raw/cache 重播與 SHA64 namespace 驗證後：

```sh
node scripts/imap/e2e/run.mjs --fixture-base "https://35-206-219-205.sslip.io:8443/industry-map-fixtures/${CANDIDATE_SHA256}/" --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-staging-fixtures
node scripts/imap/e2e/run.mjs --url https://35-206-219-205.sslip.io:8443/industry-map/ --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-final-staging-current
```

私有 auth 路徑為占位，使用既有 0600 檔，不輸出秘密。保留三引擎、九寬度＋390 reduced-motion、18 fixtures、兩輪 0 FAIL／fingerprint 一致，以及前報的登入、CTM、字型、列印、anchor、noscript 和 Claude 視覺 gate。current 僅驗 target，不取代 fixture matrix。

尚缺完整 receipts、最終 candidate/source inventory、HTTP readback 與 Claude 新簽字；本報不授完整功能、像素、staging 或正式部署 PASS。
