# IMAP v3.2 resume2：Claude 跨模型靜態複審（最終來源 delta：revealChart 共用、replay observer 清理、L1～L3）

- 日期：2026-10-10(Sat)，審閱快照時間 15:28 CST。複審者：Claude Opus 5.5（跨模型，唯讀）。
- 主機：jcv-code-dev（physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`）。`shared-context.py check` 結果 PASS，revision 6。開工時 `/` 剩 29G。
- 範圍：只讀 source、tool log／receipt、已落地證據、smoke log。沒有跑 browser、測試或 matrix，沒有安裝、部署或派工，除本檔外沒有改任何檔案。同輪 Pi report 沒有參考。
- 前文：`2026-10-10-v32-resume2-claude-layout-terminal.md`（P-1、NP-4、L-1～L-3）。
- 審閱對象：開審時是 HEAD `9f93ec90d09cb9a347a929cde10cab65b7f41550` 加上工作樹 delta（`checks.mjs`、`probes.mjs`、`near-point.mjs`、`interaction.test.mjs`、`run.mjs`、`README.md` 修改；`replay-mutation.mjs`、`replay-mutation.test.mjs` 新增）。審閱期間主責在 15:25:53 把它 commit 成 **`900d473a8ef8f275ecbd52a1b394da4b9d013e43`**。我在 15:28 重算過，9 個 source 雜湊和我審的版本完全相同，所以本文結論直接適用於 `900d473`。除了本檔，工作樹是乾淨的。雜湊見 §8。

## 0. 判定

| 項目 | 判定 |
|---|---|
| P-1 `charts.isolated-failure` 的 lazy draw 前提 | **CLOSED（靜態）** |
| replay observer 清理（Pi N51）：`replayMutation` helper | **STATIC PASS** |
| L-1 near-point 清理錯誤蓋掉主要結果 | **CLOSED** |
| L-2 README 前後矛盾 | **CLOSED** |
| L-3 預設 timer 路徑缺正向測試 | **CLOSED**（另加 WebKit replay 清理 guard，以及 3 條 node-only 測試） |
| NP-4 near-point 新路徑的 native 覆蓋 | **CLOSED，但只限 9f93ec9 那版 source、只有 WebKit**（§7） |
| 新的具體 bug | **沒有**。O-1～O-3 是非阻擋的觀察（§6） |

**結論：delta 範圍內 STATIC PASS。這不是整體 native PASS。** 三引擎兩輪 smoke 還在跑，本文沒有看到它的 receipt。完整 540 本機／HTTPS 也還沒驗。

## 1. P-1：CLOSED

- `checks.mjs:21-25` 新增 export `revealChart(page,id)`，做三件事：用 DOM `scrollIntoView({block:'center'})` 捲動實際圖表節點；以 `waitForFunction`（`polling:25`、`timeout:3000`）等「出現 `.chart-error`」或「A3 已有 svg／F3 有 `revealed`／其他圖 `childElementCount>0`」；最後 `settle`。條件式和 9f93ec9 inline 版逐字相同，只是抽成函式。
- 共用的地方有三個：geometry 盤點（`checks.mjs:42`）、keyboard 盤點（`:106`）、`probes.mjs:59` 的 C1／D1／E1／F3／G2。probe 原本用 `scrollIntoViewIfNeeded` 加 `settle` 就馬上計數，現在改成先等自然 lazy draw 完成才計數，前文 P-1 的競態因此消失。
- 沒有注入 render，也沒有 dispatch 事件。helper 只做捲動、等待、settle，`IntersectionObserver` 仍由瀏覽器自己的 rendering update 觸發。斷言 `svg path,line,circle` 數量大於 0 沒變。
- 失敗方向是 fail-closed，也就是出錯時判 FAIL、不會放行。假如某張圖畫失敗，`failed()` 會換掉 `.chart-body`，等待條件因 `.chart-error` 成立，但計數為 0，所以 `other=false`。如果失敗發生在捲動之前，`#X-chart` 已經不存在，locator 會等 3s 後丟錯，`probeSuite` 再記成 `probes.completed` FAIL。這個錯不是 `CaptureError`，所以不會被誤判成工具故障。兩條路都不會產生假 PASS。
- B1 故障頁（`probes.mjs:57`）改成 DOM 捲動 `#B1-chart`，再 `waitFor('#B1 .chart-error')`，等的是 IO 觸發、`go()` 丟錯、`failed()` 寫出的真正錯誤卡。renderer 的 `go()` 會 try/catch 每張圖的 `fn(n)`（`page-v3-charts.js:170`），每張圖也各有一個 IO（`:173`）。注入點 `const X0=48` 在 B1 繪圖函式內（`:184`），所以「只有 B1 壞、其他圖照常」在 renderer 結構上成立。
- 目前 e2e 非測試檔已經沒有 `scrollIntoViewIfNeeded`（grep 0 筆），和 README「非互動 SVG 不靠 locator RAF 前提」一致。

## 2. replay observer 清理（`replay-mutation.mjs`）：STATIC PASS

- 順序：設 `installed=true`，然後安裝 observer（同一節點若有殘留舊 observer，先 disconnect），接著執行真 `centerClick`，再讀回 `records＋takeRecords()`，最後在 `finally` 用 500ms 上限 disconnect 並刪除 WeakMap 項目。`installed` 在安裝 evaluate 之前就設好，所以安裝本身丟錯也會嘗試清理。
- 「本次寫入」的語意沒變：observer 在 click 前一刻才 observe，只會收到之後的 childList、style、class 寫入。前文 §2 已確認 renderer 沒有 hover 或 interval 寫入。IO 在第一次觸發後就 `disconnect`（`:173`），所以 centerClick 捲動不會再觸發繪圖，不會被誤當成 redrawn。
- 錯誤語意，三種情況都成立：
  - 輸入或讀回丟錯：保留原錯誤，清理照跑，不會進到讀回 PASS。
  - 成功但清理失敗：`finally` 丟出清理錯誤，蓋掉 `return true`，所以 `${id}.replay` 判 FAIL。清理錯誤不會變成 PASS。
  - 兩者都失敗：訊息是 `原訊息; cleanup: 清理訊息`，`cause` 是 `AggregateError([原錯誤, 清理錯誤])`。
- `checks.mjs:99-101` 的斷言（`redrawn`、before／after count、`active`／reduced／heat-0 例外）一字未改。
- 測試：
  - `interaction.test.mjs` 用真 WebKit，把 `page.mouse.click` 換成丟錯，確認 `__imapReplayBefore.has(n)===false`。如果 observer 根本沒安裝，WeakMap 不存在，這行會丟 TypeError，所以這條測試同時證明了「有安裝」和「有清掉」。
  - `replay-mutation.test.mjs` 的 3 條 node-only 測試涵蓋：輸入失敗時呼叫 2 次、不讀回、會清理；讀回失敗時會清理；清理失敗時 reject。我核對過 `String(fn).includes('takeRecords')` 和 `'?.delete'` 這兩個特徵字串，各自只出現在讀回和清理函式裡，不會誤配。

## 3. L-1 near-point：CLOSED

- `near-point.mjs:18-21` 改成和 replay 相同的模式：catch 時記下 `failure`；`finally` 裡的清理錯誤若有原錯誤就合併，沒有就直接丟出。
- 原本的問題是 3s 期限錯誤（含 stage）會被清理逾時蓋掉，現在保留了。成功但清理逾時時判 FAIL，訊息寫的是清理逾時。這是準確的 fail-closed：listener 或 observer 可能殘留，不能當 PASS。主要讀值在這種情況下不會進 evidence，但訊息不會誤導診斷方向，所以接受。
- 成功路徑的邏輯（trusted、fresh write、packet 完整群組）沒變。

## 4. L-2 README：CLOSED

- 原本第 52、54 行「互動用 originals RAF 七次、真幀同步／兩幀 rect」已直接改寫，不再靠追加段落覆蓋舊說法。現在分成五段：`setFixedTime` 與 originals 契約、`settle` 只是 layout setup 加 `revealChart` 前提（明寫 geometry、keyboard、isolated-failure 共用）、`centerClick` 3s、`capture` 才用 RAF 加 20s、replay／near-point 的 fresh write 與 500ms 清理（含雙錯保留）。
- 和 source 對照，沒有找到新矛盾。工具契約指令已補上 `interaction.test.mjs`、`near-point.test.mjs`、`replay-mutation.test.mjs`。
- 第 49 行「捲動／字型等待／攝影例外由 CaptureError」講的是 `capture()` 內部的捲動，不是 `revealChart`。依 `probeSuite`，`revealChart` 丟錯會記成 `probes.completed` FAIL，兩者不衝突。

## 5. L-3：CLOSED

- `interaction.test.mjs` 新增預設路徑的正向測試：同時破壞 main-world 的 `requestAnimationFrame` 和 `setTimeout`，`settle(page)` 仍然回傳 `{frameSource:'PLAYWRIGHT_CLOCK_ORIGINAL_TASKS',nativeCallbacks:7}`，而且 Date 仍固定在 `2026-10-10T04:00:00.000Z`。只要 settle 有任何一處誤用全域 timer，這條測試就會 FAIL。

## 6. 非阻擋觀察（不是新 bug）

- **O-1：B1 捲動目標就是被替換的節點。** `probes.mjs:57` 捲動的 `#B1-chart`，正是 `failed()` 會用 `innerHTML` 換掉的 svg（`page-v3-charts.js:165`）。假如 B1 svg 在首屏就有 30% 以上可見，IO 可能在 `goto` 之後、捲動 locator 解析之前就觸發，selector 永遠等不到，3s 後判 `probes.completed` FAIL，`v32Probes` 也會被跳過。目前到不了這條路：probe context 固定 1280×900、full fixture，而 smoke 的頂部截圖 `full-chromium-1280-normal.png`（`1e2408dc…f257`）顯示首屏只到「一眼看懂」標題，B1 卡在 900px 以下，IO 不可能先觸發。而且就算觸發，方向也是 FAIL。如果之後改版面或 probe 寬度，可以把捲動目標改成 `#B1` 卡片，就不受影響。
- **O-2：`active` 取樣時點往後移。** 以前是 click 之後立刻取樣；現在中間多了讀回和清理（上限 500ms）兩次往返。renderer 動畫最短是 `pop .5s`，`draw 1s`、`fade .9s` 都是 `both`，正常往返只有幾毫秒，影響極小。就算有影響，也只會變成 `animationRestart:false` 的 FAIL，不會變成假 PASS。之後 native 若零星出現這個 FAIL，先從這裡查。
- **O-3：雙錯分支沒有直接測試。** replay 和 near-point 的「原錯誤加清理錯誤」合併訊息都沒有單元測試（`near-point.test.mjs` 雜湊仍是 `f9139480…`，沒有改）。程式只有一行，靜態上正確。合併後的 Error 會丟掉原本的 `name`，但 `attempt` 只記 `error.message`，而這兩個 helper 都不呼叫 `capture()`，所以 `probeSuite` 的 `instanceof CaptureError` 分類不受影響。要不要補測試可自行決定。

## 7. 證據（只讀，不是驗收）

- **工具測試**：`.tmp/imap-v32-resume2-terminal-tools-final.log`（`723c312f…e82f`）是 `tests 43 / pass 43 / fail 0`，log 裡有本輪新增的 5 條：預設 timer、WebKit replay 清理、3 條 replay node-only。`.tmp/imap-v32-resume2-terminal-tools-receipt.json`（`54cc4ce9…340f`，`PASS_TOOLS_ONLY`）列了 16 個 source 雜湊，我逐一重算，和目前工作樹全部一致。這只證明工具和 helper 契約，不證明 browser 矩陣。
- **9f93ec9 checkpoint**：`evidence/2026-10-10-v32/resume2-layout-reveal-checkpoint/`（receipt `62d83701…1350`）。run-1 和 run-2 的 results 雜湊都是 `cbb06831…2923`，bytes 完全相同，每輪 18 case、1962 checks、0 FAIL，只跑 WebKit 的 signed-top、all-negative、null-value，`repeatability: PASS`，`elapsedSeconds 676`。null-value 的 `B1.near-points-readout` 共 12 筆（6 case × 2 輪），每筆都是 `pairs=1`、`bad=[]`、PASS，NP-4 因此關閉。receipt 綁的是舊 source（`checks.mjs c115d09f…`、`near-point.mjs 3e7614b9…`、`probes.mjs 9765ca7c…`），而且沒有 full fixture，所以不能挪來證明本輪 helper、probe 或全 app。
- **最新 source smoke**：`.tmp/imap-v32-resume2-terminal-smoke.log` 在 15:27 快照時有 18 行（`e7cb9acb…c6dc`），三引擎 run-1 的 18 個矩陣 case 都是 0 FAIL；`run-2/` 目錄已建立。probe suite 不會印 console 行，所以這份 log 看不到 `charts.isolated-failure`、`probes.completed` 或 fault suites 的結果。依指示，我沒有打開 `run-1/results.json`，也沒有等待。**這不是 receipt，也不是兩輪 PASS。** 主責要從完成後的 results 確認三引擎 probe 的 `charts.isolated-failure` 和 `probes.completed`，P-1 才算有 native 覆蓋。

## 8. SHA256（commit 900d473，15:28 CST 重算）

- `scripts/imap/e2e/checks.mjs` `a26c3cb7be6e944463e58ff527e5fbbea9896511c4a477a1fa583c406cf06bb1`
- `scripts/imap/e2e/probes.mjs` `d2cd65195fd198cf59e7af510f25868c2b08144e8417271eff8ade12d4fb0839`
- `scripts/imap/e2e/near-point.mjs` `008202d1d002ced8fd6d5bbe46638fc9d8c5bce51ab7995c8f7325130b681fac`
- `scripts/imap/e2e/replay-mutation.mjs` `147471bfd44e61f94d099fc13671df9d65204a3de9cb01f23218466fb65b25a5`
- `scripts/imap/e2e/replay-mutation.test.mjs` `604a351a84343970e03063e1e9058ed423d0083f05bbff5a88f171a8040f2d37`
- `scripts/imap/e2e/interaction.test.mjs` `c658118071e52a37023b2664d536d732a79d9159a3bb109aaaa8b0ec00bd71ce`
- `scripts/imap/e2e/run.mjs` `a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a`（`sourcePaths` 已納入 `replay-mutation.mjs`）
- `scripts/imap/e2e/README.md` `ad78cbcd782b5f69ac14fe1e33a5e5d6b5ccc8efdd602907b9cb3d5da78b1e74`
- `scripts/imap/e2e/capture.mjs` `a91cab76230e81c03f42d9a6a91020f7f01ae4967feac0c20feef658f372de63`（未改）
- 以上和 tools receipt 全部一致。`git diff --quiet 38a5e1c HEAD -- lecture/` 成立，工作樹的 `lecture/` 也沒有改動，所以 renderer、engine、research 都沒動。

## 9. 結論

這輪 delta 把 P-1、L-1、L-2、L-3 都結清了，replay observer 也改成在成功、失敗、雙錯三種情況都會清理、而且 fail-closed 的 helper。沒有任何互動或繪圖斷言被放寬，也沒有注入 render 或事件。我沒有找到新的具體 bug，O-1～O-3 只是觀察。

**判定：delta 範圍內 STATIC PASS。** 不能據此宣稱整體 native PASS。還沒完成的有：三引擎兩輪 smoke 的 receipt，以及其中 probe／fault suite 的結果；完整 540 本機與 HTTPS 兩輪；回歸；Claude 視覺複審和本人實機。WPE 停頓的底層唯一根因仍然未知，但本工單不要求證明，以實際功能與像素矩陣驗收。staging 和正式環境都沒有操作。
