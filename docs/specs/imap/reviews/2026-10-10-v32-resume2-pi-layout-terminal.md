# IMAP v3.2 resume2 — Pi layout／native capture 靜態終局複核

- 日期：2026-10-10(Sat)；身份：Pi，與主責同模型，**僅 static review，不是獨立跨模型簽字**。
- 判定：**STATIC PASS（本報告所列修法範圍）**。上份 Pi **R1／R2 關閉**，Claude **N1 靜態關閉**；未發現此次修法新增的具體語意斷言放弱或阻擋性實作缺陷。**不給 native 矩陣／全 app／terminal 驗收 PASS**。
- 先讀 Claude 與 Pi 的 native-frame terminal 報告，再讀本包最新 checks、capture、new-discoveries、near-point、near-point.test、interaction.test、run、README；另讀 capture.test、workers 與批准的 final tools log。
- 僅讀批准包、僅寫本報告。未改 source、未 revert 他人工作、未跑 shell／browser／測試／安裝／部署／派工，未操作 staging／正式。

## 1. 範圍與來源界線

使用者指定 execution root 為 `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`；工具實際提供的是 manifest 檔案包。本 worker 無法執行 realpath、git 或 VM metadata 驗證，不把注入的主機現況當成自行驗證。

本 repo 規則檔、shared-context check 產物、最新 git HEAD、產品 renderer／engine／research 與新矩陣 receipt 不在可讀包內。缺上述資訊，故只判讀以下 source SHA 的測試修法，不能獨立證明工作樹／產品檔未變。產品未改是主責陳述，不是本 worker 的 diff 結論。Playwright originals 契約沿用前份 Claude 已查 installed 1.59.1 的來源判斷，未自行讀安裝目錄。

使用者提及的 `.tmp/imap-v32-resume2-layout-native-tools.log` 不在 read allowlist；本次實讀的是批准的 `.tmp/imap-v32-resume2-layout-native-tools-final.log`，不冒稱讀過另一檔，也不等待正在跑的矩陣。

## 2. 設計調整：layout task 不冒充 frame

### 非像素互動 setup — STATIC PASS

`settle(page)` 預設 `paint=false`：等待 `document.fonts.ready`，執行七次原始 `setTimeout(...,16)` task，三輪嘗試 finish 動畫；無法 finish 的動畫保留，沒有吞掉功能斷言。audit clock 註冊頁面若缺 originals 仍 fail closed；Date 仍由 `setFixedTime` 控制。

`clock.native-layout-source` 明確只要求 `PLAYWRIGHT_CLOCK_ORIGINAL_TASKS` 與七 callbacks。它不再宣稱取得七真幀，亦不證 compositor paint。相較上份方案，**真 RAF 前置門檻確實被撤除**；這是已明示的 setup 契約重定義，不是保留真幀名稱卻偷偷放寬。依本次工單「非像素事件語意不要求七真幀」的範圍，未見具體產品效果斷言因此被刪除。

`centerClick` 仍共用整段 3000ms：

1. DOM `scrollIntoView(center)` → layout tasks。
2. 再以兩次相隔 16ms 的 originals task 取得 actual rect，要求 x／y／width／height 完全一致。
3. 要求正尺寸、中心在 viewport、enabled、`elementFromPoint` 命中自身或子孫。
4. capability 讀回後送真 `mouse.click`／`touchscreen.tap`；無 force、retry 或增長期限。

輸入前各 await 後有取消 guard；失敗保留 stage／elapsed。兩次 rect 的穩定性是取樣契約，**不是期間連續靜止或 paint 的證明**。已在途協定命令不能取消是公開界線，不列成新 bug。

### 具體語意斷言 — STATIC PASS

| 路徑 | 最新 source 保留／補強內容 |
| --- | --- |
| `query.more` | 改同一 centerClick；仍要求 before=100、after=200，後續 filter-reset=100 未刪。 |
| `parallel.replay-selection` | 改同一 centerClick；選取前後線條 opacity／strokeWidth 強調檢查保留。picker／readout 證據並非新增完整等值斷言，這是既有範圍，未把它誇大成此次補強。 |
| `parallel.click` | 實際曲線點、viewport、所屬方向 g 命中、真 mouse input、3 秒區段與 picker 選中預期方向保留；setup 改用 layout tasks。 |
| 非互動 SVG scroll | 用 DOM scroll，不要求 locator 的 RAF stable 前提；仍做實際幾何／資料檢查，沒有移除圖元斷言。 |
| B1／C1／D1／E1／F3／G2 replay | 點前保存 SVG 首子 identity；點後要求 old detached 且 new first 不同，再要求圖元 count 不變與原 animationRestart／reduced／heat-0 條件。**reduced 也必須 redrawn**，不能只靠相同 count 的舊圖 PASS。 |
| details／anchor | centerClick 共用改進；展開／關閉、visible 與精確 hash URL 檢查保留。 |

README 最後一段明示取代前述互動真幀說明，與目前 source 一致。前文仍留舊術語可日後整併，但不構成本次新的未知缺陷。

## 3. 上份 findings 關閉

### R1／Claude NP-1、NP-2 — 靜態關閉

`nearPointClick` 在真輸入前掛 document capture listener 與 readout MutationObserver。listener 清掉點擊前排隊的 mutation records，要求此次 plot click 為 trusted；觀測窗內須有 readout childList／characterData 寫入。結果要求 `trusted && written`，所以「舊 readout 正確、這次 handler 沒寫」不能再單靠名稱過關。相同文字的合法 `textContent` 寫入仍可通過，沒有要求文字一定改變。

`new-discoveries.mjs` 從 fixture packet（target 時另讀 packet.json）獨立建立名稱對應的總分／估值；逐群驗 packet 值一致，組出完整「名稱（總分 X 分，估值空間 Y%）」字串，兩群皆須包含於 actual。不再只驗名稱，不以產品 aria-label 的同源值冒充獨立預期。實際中心仍需在 viewport 且 hit 到 B1 plot，未使用 force。

MutationObserver 證明的是可信點擊觀測窗內確有 DOM 寫入，不是 browser 對任意非同步因果的形式證明；本報告不誇大它。對上份具體 stale-correct／wrong-valuation 反例，修法與 guards 已對應。

### R2／Claude NP-3 — 靜態關閉

- mouse／tap await 後新增 `check()`，逾時後不再新派 readout evaluate。
- trusted／written／actual 讀回及完整 expected 比對都在同一 3000ms boundedTask 內。
- finally 移除可識別 listener、disconnect observer、刪全域 state；清理另限 500ms，成功／失敗都走此路徑。
- `near-point.test.mjs` 對應 late input 不續派 readout，以及 touch capability 失敗仍清理、不送 input。

3 秒主操作加最多 500ms cleanup 是已公開的兩段界線，沒有稱 cleanup 也包含於 3 秒。race rejection 不保證取消已在途命令，本次不重列此界線為未知缺陷。

### Claude N1 — 靜態關閉

`capture` 起始記錄 budget，外層 `boundedTask(...,20000)` 包含 scroll、settle、字型讀回、screenshot；`settle` 傳 `paint:true` 與剩餘預算，screenshot 也只拿剩餘 timeout。

因此攝影仍用 originals RAF 七 callbacks，再做真 screenshot；**同步＋攝影合計 20 秒，不是先 20 秒再 20 秒，也沒有舊 3 秒 RAF 前置門檻**。CaptureError 保留工具失敗分類，probeSuite 不以 fallback 成功降級一次攝影故障。capture.tests 主要驗錯誤傳遞，不能把它說成已獨立實測總 budget；總 budget 結論來自此版 source 靜態控制流。

Claude N2 的一般 case error 診斷亦已改善：`run.mjs` catch 保存 redact 後的 error.message。不把例外吞成 PASS。

## 4. 實跑證據與尚未驗收

### 本包實讀

`.tmp/imap-v32-resume2-layout-native-tools-final.log`：**38 tests／38 pass／0 fail／0 cancelled／0 skipped**。其中包含：

- originals RAF＋固定 Date、missing originals fail closed、noscript native RAF。
- center 真 trusted input、disabled／covered 拒絕、移動 rect 拒絕、scroll deadline guard。
- near-point stale-correct 拒絕、wrong valuation 拒絕、same-value update 接受。
- late-input guard、touch-failure cleanup，以及攝影／worker／工具契約 guards。

這是主責既有執行 log，不是本 worker 跑測試。log 本身沒有 sourceFiles／git HEAD 綁定；測試名稱與可讀 tests 對應，但不可僅靠名稱保證該 log 精確覆蓋下表全部 SHA，更不是 app matrix receipt。

### 工單提供、未在本包獨立讀取的 native 診斷

- 原 native-frame 單頁 12 case／輪，兩輪 FAIL 1／5。
- Date-only 隔離 5 case／輪，兩輪 FAIL 1／0，非驗收。
- LP_NUM_THREADS=2 診斷仍在第二 case 的 B1.replay frame timeout，受控停止，非驗收。

上述數字保留主責口徑與來源界線；三組 evidence 目錄不在本包，未自行讀 receipt。**Date 與 raster cap 都未證根因修復；此次 layout 設計調整亦不是 WPE 底層 rendering 停頓的唯一根因證明或修復證明。**

主責正在跑的 WebKit signed-top／all-negative／null-value 兩輪小矩陣尚無本包 results／receipt；不寫其完成數、FAIL 數或 repeatability PASS。舊證據 null-value 曾有 pairs>0，不等於新 near-point helper 已在新矩陣覆蓋。Claude NP-4（native 覆蓋）仍待取得新 SHA 綁定且實際 pairs>0 的結果；全矩陣、HTTPS、回歸／視覺驗收仍各有獨立界線。

## 5. 最新批准包 SHA256

均為本次 `task_read` 回傳的檔案 SHA256，**不是 git commit SHA**；最新 HEAD 缺資訊，不挪用舊報告 HEAD 當新版。

| 路徑 | SHA256 |
| --- | --- |
| scripts/imap/e2e/checks.mjs | 8ea6db1e3cdb5d8d1ecab17f78e3fe476d056495bf6ef165543176e515df2061 |
| scripts/imap/e2e/capture.mjs | a91cab76230e81c03f42d9a6a91020f7f01ae4967feac0c20feef658f372de63 |
| scripts/imap/e2e/new-discoveries.mjs | 5a04ff27161f6ae22e85a4ee783657e4577f69eb5f887662c79f0afe09c888d3 |
| scripts/imap/e2e/near-point.mjs | 3e7614b924f3ba92e985c8e8948263b5145b8ae189984458de182138c59b4dc8 |
| scripts/imap/e2e/near-point.test.mjs | f9139480c1e54dc87d42d38e71c8d6d46b07d03c5dfc83b529b95cf1f73e9577 |
| scripts/imap/e2e/interaction.test.mjs | 26dd7bbc0e23ef29bcf421dd8618ac95821c7094e8a204f5c21572de19f4b18a |
| scripts/imap/e2e/capture.test.mjs | 582abd6ccdb484fedcabe92e53c9592bb9e50a14d53e58b7b8a0ea3ebf8181b5 |
| scripts/imap/e2e/run.mjs | 50af36d07079fa7f5c5711fd206217775f54e302666268b92d79250e91719ff2 |
| scripts/imap/e2e/workers.mjs | 171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388 |
| scripts/imap/e2e/README.md | 8f18fbe91c2e5992ebf0701291f10d10bcb34fc2d42f5a737f6a9cc9f24555ff |
| .tmp/imap-v32-resume2-layout-native-tools-final.log | 522ed7c8b4b2d99a635887da7a24d0f88c62606b74a152fd535b56476b87ea0c |

前份報告指紋：Claude native-frame terminal `3d7e006225d68047c90f6852a66b7e5c69a80c7b3a40f6496a0f139d9835c621`；Pi native-frame terminal `3452feed414e611eca3bae1b2d240dd84adc0e480212d672e4f2e54266014def`。

## 6. 主責驗收建議（本 worker 未執行）

1. 先收正在跑的小矩陣完整兩輪 results／receipt，不另開競爭矩陣；核對 sourceFiles 與本報告 SHA、FAIL 詳細證據、兩輪指紋，並確認 null-value **實際 pairs>0**、reduced 的 redrawn=true。精確小矩陣 CLI 未提供，沿用主責已記錄命令，不猜 widths／結果。
2. 若 source 再變，重跑並保存 SHA 綁定工具證據：

   ```sh
   node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs scripts/imap/e2e/interaction.test.mjs scripts/imap/e2e/near-point.test.mjs
   ```

3. 主責依資源 gate 排程完整離線兩輪與稽核：

   ```sh
   node scripts/imap/e2e/run.mjs --out .tmp/imap-v32-matrix --repeat 2
   node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-matrix .tmp/imap-v32-dimension-audit.json
   ```

4. 核對最新 HEAD、repo/shared check、產品 diff 與 receipt sourceFiles；HTTPS／current 及獨立 Claude 視覺複審另依既有授權安排，不能用此 static report 或 38 guards 代替。

**未解風險：新 native 小矩陣與完整矩陣尚未取得、near-point 真 fixture 覆蓋未證、WPE 停頓根因未證、HEAD／產品 diff／live metadata 不在本 worker 可驗範圍。上述是驗收／來源邊界，不重開已修閉的 R1／R2。**
