# IMAP v3.2 R2：keyboard 終點／details 實點工具靜態複核

## 結論

**STATIC PASS（限定 D1／K1／K2／K3，本輪確定的靜態未結項 0）。** 新終點符合本次明定的**頁面鍵盤**合同：固定 inventory 中全部 eligible HTML／SVG 控制都 visited，巡迴焦點可見且在 viewport，覆蓋前不得重複，節點／eligibility 不得漂移；完成覆蓋後另用真 Shift+Tab 驗證能移離最後控制。沒有發現此範圍內具體的假 PASS 控制流。

這不是完整矩陣 PASS、全專案 PASS0、根因結案或部署授權。brief 表示三引擎 null-value 桌機／手機兩輪小矩陣仍跑中、full matrix pending；本輪沒有其結果。Pi 與 Codex 同模型，**不是獨立跨模型簽字**。

僅以 `task_read` 讀下列七份來源全文，以 `task_write` 寫本新報告；未改 code、未執行命令／測試、未操作網路或部署。

## 來源

SHA256 均為 `task_read` 回傳，非本人執行 hash 命令。

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/e2e/checks.mjs` | `8b15ab84b481c8f41771cd35dbfdb95dafbecb32e69488992c16ef0c13db024f` |
| `scripts/imap/e2e/v32-checks.mjs` | `9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87` |
| `scripts/imap/e2e/run.mjs` | `b8b35e4ae4c446ee0c90da77b80ac8f6c1558647a2a7b332776aa727a54c6c5f` |
| `lecture/新手投資講座/industry-map/render/page-v3.mjs` | `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc` |
| `docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-keyboard-details.md` | `fed8ca752152203408c5ae1d93da758dd6dd23ee035cc6636878bb2fdaec0349` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/keyboard-native-end-diagnostic.json` | `64d3452a4864e19d58ef996023c9faccb4e3a8f5bda7338279e7839508c197d3` |
| `docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md` | `53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc` |

## D1：保留原錯誤，診斷 best-effort——結清

`details.expand` 內層 catch 先建立 `{stage,error}`。`detailOpen` 與 summary rect／hit 診斷分別包在自己的 try/catch；各自失敗只新增 `detailOpenError`／`summaryError`，另一個診斷仍可執行，最後仍 `return {pass:false,evidence}`。診斷的 Playwright timeout／evaluate error 不再把原錯誤送入外層 generic catch 並覆蓋掉。

stage 初始是 `open`，取得展開狀態後才變成 `close`，因此第二次準備／點擊／等待失敗仍保留 close 階段。沒有重試原 interaction，也沒有將診斷成功轉成 PASS。

### details 實點調整

`clickSummary()` 的路徑是：

1. 在目標直屬 summary 上用原生 `scrollIntoView({block:'center'})` 準備，再走既有 `settle(page)`。
2. 讀當下實際 rect 中心、`elementFromPoint`；中心必須在 viewport 內，且 hit 是 summary 本身或其子節點，否則 throw。
3. touch context 用 `page.touchscreen.tap(x,y)`，其他用 `page.mouse.click(x,y)`；不是設定 open 或 dispatchEvent。
4. 開啟後等 `.expanded` visible；關閉後等 hidden，再同時斷言 open attribute 不存在且 expanded 不可見。最終 PASS 仍為 `open && visible && closed`。

沒有 force、click retry、增加 timeout 或失敗後補開／補關。`run.mjs` 的 default timeout 是 3000 ms，故 visible／hidden waits 各為硬 3 秒；這不是整段準備、settle、兩次操作合計只耗 3 秒的保證。原生捲動準備不再依賴 Playwright 的 scroll-stable actionability 等待；以當下中心 hit guard 加真輸入維持實點要求，與既有圖元實際座標操作相容。

舊報告保留 generic `details.expand` failure；brief 另回報 WebKit close 階段 scroll-stable timeout。此次批准來源沒有該次新 details 原始 log／snapshot，**不能由 brief 或失敗後 viewport／hit 快照證明舊 root cause**，也不能靜態宣稱新流程已在 WebKit 實跑修復。

## K1：真鍵盤模式與驗真起點——結清

snapshot 後先以固定首個 HTML node focus，送真 `Tab`、settle，再 focus 同一個固定 node、settle。真 Tab 已建立鍵盤模式；不是把 `.focus()` 成功返回當作 visited。

起始 `readFocus()` 先核對 inventory 漂移，再讀真 `document.activeElement` 的 Map key、`:focus-visible` 加 outline／boxShadow，以及水平、垂直 viewport 相交。只有 `start.key === inventory.first`、visible、inView、無 drift 才建立 `seen = new Set([start.key])`。focus 不落在指定 node、不可見或不在 viewport 都直接 FAIL，沒有假記起點。

## K2：固定身分與每步漂移檢查——結清

`window.__imapKeyboardInventory` 保存 actual nodes 陣列、node→key Map、eligible 函式及原 native／controls 順序。起點不使用重新查詢的 `.nth()`；焦點 key 不使用新 selector 陣列的 `indexOf()`。

每次 `readFocus()` 重查並比較：

- 全部 candidate 數量、逐項 node identity 與 DOM order；
- eligible HTML 清單數量、身分與順序；
- eligible HTML＋SVG controls 清單數量、身分與順序。

插入、移除、替換、重排或 eligible membership 改變都回傳 drift；start、forward、reverse 路徑均不能以 drift 成功。snapshot 寫在 window 上，不新增 DOM attribute、tabindex 或替換 app node。前面的關閉 details／捲動繪圖是既有測試準備，不是 snapshot 藉改 DOM 偷改 inventory。

## K3：closed details／eligible 與全控制覆蓋——結清

selector 已含 textarea、contenteditable 與既有 HTML／SVG tabindex=0 控制。eligible 沿祖先排除 inert；使用 `:disabled`，可辨識 fieldset 等繼承停用狀態；同時要求非零 rect、非 hidden／none 及 `tabIndex >= 0`。

對每一個 closed details 祖先，只有該 details 的直屬 summary 所包含的子樹可通過；其餘內容排除。nested details 的 summary 即使自身屬於 summary，仍須通過外層 closed details 判斷，不會僅因有 rect 就誤納。`page-v3.mjs` 確實包含桌機／手機兩套 details、巢狀技術附註及方法區技術附註，此判斷與該結構相符。

`native` 現為 HTML 子集診斷；真正成功門檻用 `inventory.controls`，**HTML 與 SVG 都必須 visited**。`missingControls` 必須為空，並未只要求 missingNative 為空，也未刪除不穩定控制。

## 新終點：不是僅憑 seen 全滿就 PASS

forward 每步先真 Tab，focus-move 及 focus-visible／inView 各用 3000 ms wait；接著 `readFocus()` 補驗固定身分、實際焦點樣式及 viewport。bad 不會被丟棄。任何已 seen key 若在全覆蓋之前再遇到，就 `unexpectedCycle` 並 FAIL。

只有在這次焦點驗證及 seen 更新後，全部 controls 已 visited，才設 `completedCoverage=true` 並停止追加 forward Tab。接著：

- 真 `Shift+Tab`；
- 3 秒內 activeElement 必須不同於固定最後 node；
- 3 秒內焦點必須 focus-visible 且在 viewport；
- 再 `readFocus()`，要求無 drift、Map key 非負、不同於最後 key、visible／inView，才設 `reverseMove=true`。

最終仍要求：無 bad、無 missingControls、無 unexpectedCycle、無 drift、completedCoverage、reverseMove，且 seen.size > 1。body、離開 document、迴圈或達到 cap 本身都不能讓尚未完成覆蓋的巡迴 PASS。起點、readFocus 同步採樣不做失敗重試；forward／reverse 條件等待各硬 3 秒，沒有延長期限或重送按鍵。

因此這是**完成頁面覆蓋後，以頁內反向移離作為終點驗證**，不是以最後一個 stale activeElement 當作成功。它不證明末端 forward Tab 已離開頁面、不測不可見 browser chrome，也不聲稱所有反向順序都驗過；這些不在本次合同內，不能反過來擴為 Chrome／Firefox 瀏覽器 UI 驗收。

### diagnostic 的可用結論

提供的 JSON 明載 `DIAGNOSTIC_ONLY_NOT_ACCEPTED`：兩次桌機記錄 seen 107／expectedControls 107、兩次 390 reduce 記錄 87／87，missingControls 均空；最後 key 225 為「技術附註」summary，visible／inView／documentFocused 均 true，追加 Tab 的 focus-move 仍 timeout 3000 ms。

這證明的只是該診斷記錄中的完整 eligible 覆蓋及額外 forward Tab 保留最後 activeElement。**不證明 Firefox bug，也不證明 browser chrome 真正獲焦。** 該檔沒有新 reverse 終點結果，因此不能直接拿它當新工具 PASS receipt。

## 不變的驗收與未解風險

- `run.mjs` 仍將完整 report bytes 做 SHA256 兩輪比較；不同即 repeatability FAIL／exit 1。未刪 count、uniqueLabels、rect、seen 或任何不穩定數字；每輪仍重驗 sourceFiles，SOURCE_DRIFT 會中止。
- `v32-checks.mjs` 的 direct-anchor entry／reload 未變；本輪不把其中其他 catch 擴成新的 D1 範圍。
- `page-v3.mjs` 已全文讀取；但未提供完整 app／CSS／client 的前後 SHA 與 Claude 簽核。本輪只記錄當前批准檔 SHA；brief 的「app 全不變、Claude 視覺同 SHA」不由此重新簽證。
- 缺本次小矩陣兩輪 JSON／receipt、完整本機與 authenticated staging matrix、原／新 details 原始 log／截圖、完整來源 lineage 及獨立跨模型複審。這些是**實測／整體結案缺項**，不重新開本輪已結清的四個靜態項。
- 舊報告、failure 與 diagnostic 應保留；不能覆蓋成已修、把跑中當完成，或由局部 STATIC PASS 推導正式部署。

## 建議主責驗收命令（本輪未執行）

在主責確認正確 repo／VM、live 磁碟至少 20 GiB 且有餘裕後执行；已在跑的小矩陣先保存其結果，不為取得好結果而盲目追加重跑。

```sh
node --check scripts/imap/e2e/checks.mjs
node --check scripts/imap/e2e/v32-checks.mjs
node --check scripts/imap/e2e/run.mjs

# null-value 三引擎桌機／手機兩輪；runner 另加 390 reduce。
node scripts/imap/e2e/run.mjs --fixtures null-value --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --out .tmp/imap-v32-r2-terminal-small

# 保留全部預設 fixtures、三引擎、九寬度、reduce、fault probes、两輪完整指紋比較。
node scripts/imap/e2e/run.mjs --repeat 2 --out .tmp/imap-v32-r2-terminal-full
```

第一個 browser 命令按目前 runner 為每輪 6 個 normal＋3 個 reduce case，共兩輪 18 個 matrix case；不能以「small6」誤報為完整矩陣。檢查 keyboard 的 completedCoverage／reverseMove、missingControls／bad／drift／unexpectedCycle，以及 details 的 open／visible／closed；任何 FAIL 保留原 error、stage、截圖與 log，兩輪 0 FAIL 仍須 fingerprint 相同。

authenticated staging 的完整矩陣仍依既有主責流程另驗；本輪缺實際候選 fixture-base、auth 路徑與該次 clock，故不猜遠端命令、不操作外部服務。`v31-fixlist-r1.md` 的其餘完美 gate 仍全部有效。
