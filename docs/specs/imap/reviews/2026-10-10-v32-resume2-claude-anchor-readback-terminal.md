# IMAP v3.2 resume2：Claude 跨模型靜態複審（N-58 delta：缺 `#status` 時保留 anchor 診斷）

- 日期：2026-10-10(Sat)，審閱快照時間 18:41 CST。複審者：Claude Opus 5.5（跨模型，唯讀）。
- 主機：jcv-code-dev（physical cwd `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`）。`shared-context.py check` 結果 PASS，revision 7，state SHA256 `d277946d…5685`。開工時 `/` 剩 32G。
- 範圍：只讀 source、diff、`resume2-anchor-error-readback` 證據（report、receipt、native.log／json／mjs），以及外部保留的前兩次注入 log／json。沒有跑 browser、測試或 smoke，沒有安裝、部署、派工，除本檔外沒有改任何檔案。同輪 Pi 的報告（含 `…-pi-anchor-network-terminal.md`）沒有開，也沒有參考；只對照我自己上一份 `2026-10-10-v32-resume2-claude-anchor-network-terminal.md`。
- 審閱對象：HEAD **`e689d2593b5ee713de04a3da12d341963c60a8d7`**（parent `10d5cb7`）。`git diff ff1870f HEAD -- scripts lecture` 只有 `scripts/imap/e2e/v32-checks.mjs`（+2／−1）。工作樹裡 `resume2-anchor-error-readback/receipt.json` 有未 commit 的修改，只多了 `executionRoot`／`command`／保留腳本路徑與 SHA 四個欄位；本文讀的是工作樹版本。

## 0. 判定

| 項目 | 判定 |
|---|---|
| 我上一份的 N-1（= N-58）：缺 `#status` 時 diagnostic 再丟錯、吃掉原 evidence | **已結清**（§1、§2） |
| 成功路徑：pass 條件、N-57 讀回等待、導航與展開斷言 | **不變**（§3） |
| `network.failed`、operation timeout、30s 輪詢、product renderer | **沒動**，雜湊已驗（§5） |
| 新的具體 bug | **沒有** |
| 非阻擋觀察 | O-3 reload 段的 evidence 分不出「卸載前等待超時」或「reload 後等待超時」；O-4 anchor 失敗後的錯誤頁上 `layout.after-interaction` 會空過（§4） |

**結論：N-58 delta 範圍內 STATIC PASS。** 這只代表「失敗時的診斷讀回」修好了，不代表完整驗收。三引擎 smoke 的收據（6 cases／651 checks／0 FAIL，兩輪 bytes 相同）用的是前一版 `2b8ada22…`，不是目前的 `bcf5f7da…`，本文**不挪用**；新版的三引擎 smoke、完整本機兩輪、HTTPS 和回歸都還沒看到收據。

## 1. 修法：對得上 N-1

- 修前（`2b8ada22…`）`v32-checks.mjs:46` 用 `page.locator('#status').innerText()`。locator，也就是 Playwright 會「等元素出現再讀」的讀法，在頁面沒有 `#status` 時會等滿 3000ms 再丟錯；而它是在 `catch` 裡面被呼叫的，所以錯誤一路丟到 `attempt` 外層（`:4`），evidence 被換成通用的 `{error:'interaction failed or timed out'}`，原本的錯誤和路徑全部不見。
- 修後（`bcf5f7da…`）`:46` 改成一次 `page.evaluate(()=>({readyState:document.readyState,statusText:document.getElementById('status')?.innerText??null}))`。evaluate 是直接在頁面裡跑一段程式、當下拿值，**不會等**；節點不存在時 `?.` 回 `undefined`，`??` 把它變成 `null`。節點存在但文字是空字串時，`??` 不會把 `''` 換掉，所以空字串和「沒有節點」分得開。
- 順帶的好處：`readyState` 和 `statusText` 現在是同一個瞬間讀的，不會有「讀 readyState 之後頁面換了才讀 status」的落差。
- 修後 `catch` 路徑裡剩下的呼叫：`d.count()` 不等；`page.evaluate` 不等；`page.url()` 是同步讀值，`about:blank` 也能被 `new URL()` 解析；`getAttribute` 和 `isVisible` 仍由 `count` 擋住。**原本 N-1 指的那個等待點已經沒有了。**
- pass 條件 `:59` 的 `/^正常/.test(evidence.statusText)` 沒動。`statusText` 為 `null` 時，`test` 會把它當字串 `"null"`，結果是 false，所以缺節點只會 FAIL，不會變成 PASS。
- 和其他讀 `#status` 的地方比：`statusReadback`（`:49`）本來就用 `getElementById`，這次 `:46` 和它一致。`checks.mjs:52` 的 `status.normal` 仍用 strict locator，如果頁面意外出現兩個 `#status` 會在那裡被抓到；`page-v3.mjs` 目前只有一處 `id="status"`。

## 2. 原生證據：第三次注入成立，前兩次不採認是對的

**第三次（採認）**：`native.json`（`ac03303a…87f7`）／`native.log`（`df1f6c11…b479`），和 `.tmp/` 原件逐位元相同；腳本 `native.mjs`（`d3ae754e…44ee`）也和 `.tmp/imap-v32-review/resume2-anchor-error-readback.mjs` 相同。`v32-checks.mjs` 的 mtime 是 18:28:33，比三次注入（18:30、18:32、18:32）都早，所以三次跑的都是 `bcf5f7da…`。

- 腳本 import 真的 `checkPage`、`setAuditClock`、`loadFixture('heat-8')`、`startServer`，Firefox，414 寬，status 回應延遲 500ms 後 `route.continue()`（不是假內容）。首頁 status 讀回完成（1789ms）之後才 arm（1801ms），之後只對 `/industry-map/current/` 的 navigation 請求回 403 HTML（沒有 `#status`、沒有 details）。
- 時間線：
  - 15377ms 到 `about:blank`，15394ms 請求 6 被受控回 403，15430ms 落地在 `/industry-map/current/#detail-1`。
  - 18476ms `details.direct-anchor-entry` FAIL。evidence：`actualPath`／`hash` 都是 `#detail-1`，`readyState:"complete"`，`statusText:null`，`detailCount:0`，`detailOpen:null`，`expandedVisible:false`，`error:"page.waitForFunction: Timeout 3000ms exceeded."`。
  - 15430 → 18476 差 3046ms：3000ms 是入站後 `statusReadback` 超時，剩下 46ms 是 `anchorState`。**如果還是舊版 locator，這裡會再多等約 3000ms**，時間本身就證明沒有走到等待。
  - 21488ms `details.direct-anchor-reload` FAIL，evidence 欄位同上。
  - 24492ms `keyboard.tab-focus` FAIL，24496ms guard PASS（兩條 anchor 都 FAIL、`statusText===null`、`detailCount===0`、`readyState==='complete'`、error 含原始 `Timeout 3000ms exceeded`）。
- guard 能分辨新舊版：舊版會把 evidence 換成 `{error:'interaction failed or timed out'}`，`statusText` 是 `undefined`，`undefined!==null` 會直接讓 guard 丟 `ANCHOR_FAILURE_EVIDENCE_GUARD_FAILED`。這是靜態推論，沒有拿舊版做反向實跑，報告也沒有這樣宣稱。
- 這個 harness 不是 `run.mjs`，所以 `failedRequests:[]` 只代表沒有 `requestfailed`。實際 matrix 裡，403 的 navigation 會被 `run.mjs:76` 的 `response ≥400` listener 記進 `badRequests`，`network.failed` 也會 FAIL，只會更紅。
- 收據 scope 寫的是 `CONTROLLED_403_NATIVE_ERROR_EVIDENCE_GUARD_NOT_ACCEPTANCE`、`PASS_EXPECTED_FAILURE_EVIDENCE_GUARD_ONLY`，報告也明寫錯誤頁 keyboard FAIL、不當正常 matrix PASS，描述屬實。

**前兩次（不採認）**：`~/.local/share/jcv-imap-v32-resume2-evidence/anchor-error-readback-{first,second}-injection.{log,json}`。兩次的 entry 都正常 PASS（`statusText:"正常：早版已核對"`），403 只打到 reload 的 navigation（請求 9），reload FAIL 的 evidence 一樣保留 `statusText:null`、`detailCount:0`、原始 timeout 訊息，最後 guard 照設計丟錯。報告說「請求計數只中 reload、guard FAIL 不採認」屬實。

- 補充：前兩次剛好真的走過「reload 後落地在沒有 `#status` 的頁面」這條路，第三次反而沒有（見 O-3）。但前兩次的腳本已被覆蓋改寫、trace 裡也沒有注入標記，所以只能當旁證，不能拿來補第三次。兩條路徑最後都進同一個 `anchorState`，靜態上沒有差別。

## 3. 成功路徑：不變

- 正常頁面上 `#status` 一定存在。`getElementById('status').innerText` 和 Playwright `locator.innerText()` 讀的是同一個 DOM 屬性，值一樣；而且在成功路徑上，`statusReadback` 已經確認節點和 `.ok` 都在，舊版 locator 本來也不會等。所以 pass／fail 結果和 `2b8ada22…` 相同。
- N-57 的兩次 `statusReadback`、`goto('about:blank')`＋完整 `goto`、`page.reload()`、`waitForURL`、`.expanded` visible、`page.url()===anchorUrl.href`、`detailOpen!==null`、`expandedVisible` 全部沒改。
- 這是靜態等價，不是實跑。新版的成功路徑仍要等主責跑完新的三引擎 smoke 才算數。

## 4. 新 bug：沒有；非阻擋觀察

- **O-3 reload 段 evidence 分不出失敗在哪一步**：第三次的 reload 其實**沒有重新整理**。18476 → 21488 之間沒有任何請求或 navigation，差 3012ms，剛好是「卸載前 `statusReadback`」在 403 頁上等滿 3s。這就是我上一份 O-2 說的情況，現在有原生證據。問題是：卸載前等待超時、reload 後等待超時，兩者的 error 字串、`actualPath`、`readyState` 完全一樣，只看 reload 這一條 evidence 判斷不出 reload 有沒有發生。entry 段沒有這個問題，因為卸載前失敗時 `actualPath` 還是原頁、沒有 `#detail-1`。目前可以用 entry 的結果反推：entry FAIL 時，reload 的 FAIL 多半是被連帶拖垮。結果仍然是 FAIL，不會產生假 PASS，所以不阻擋。想更好查的話，可以在 `attempt` 裡加一個 `step` 變數（`pre-unload`／`navigate`／`post-readback`／`url`／`expanded`），每個 await 前更新，再放進 `anchorState` 的 evidence。要不要做由主責決定。
- **O-4 錯誤頁上的 `layout.after-interaction` 是空過**：第三次在 403 頁上 `keyboard.tab-focus` FAIL，但 `layout.after-interaction` PASS，因為一頁只有一個 `<h1>`，本來就不會橫向溢出。這是 `checks.mjs:104-141` 原本的順序造成的，不是這次 delta 引入的；case 整體已經 FAIL，不會產生假 PASS。只是看單條統計時要知道：anchor 失敗之後的 PASS 不代表正常頁的版面驗過。
- 殘留（原本就有，不是 delta）：如果 `goto` 因 15s navigation timeout 而丟錯，但導航還在背景進行，`anchorState` 裡的 `page.evaluate` 可能剛好碰到頁面切換，丟出 execution context destroyed；或是 `count` 讀到 1 之後元素消失，`getAttribute` 等 3s 再丟錯。這兩種都會再被 `attempt` 外層吃掉 evidence，但需要毫秒級的時機巧合，而且仍然判 FAIL。修前同樣存在（修前 `readyState` 也是 evaluate），這次 delta 只是少了一個等待點，沒有讓情況變差。

## 5. 宣稱逐條核對

- 「只修失敗診斷讀回」：屬實，source 只動 `v32-checks.mjs:46-47`。
- 「product renderer、`network.failed`、operation timeout、polling、direct-anchor 導航與展開條件均未改」：屬實。`run.mjs`、`checks.mjs`、`new-discoveries.mjs`、`probes.mjs`、`fixtures.mjs`、`workers.mjs`、`page-v3-client.js`、`page-v3.mjs` 的 SHA256 都和我上一份記錄相同；`server.mjs` 和 anchor-smoke 收據記錄的相同。`git diff --quiet HEAD -- scripts lecture` 乾淨。
- 「N-57 成功路徑等待仍保留」：屬實（§3）。
- 「新 delta static、三引擎 smoke、完整 local／HTTPS 與回歸仍待驗」：屬實。anchor-smoke 收據裡 `v32-checks.mjs` 的 SHA 是 `2b8ada22…`，不是 `bcf5f7da…`（grep：前者 1 筆、後者 0 筆）。`.tmp/` 下另有 18:37 開始的 `imap-v32-resume2-anchor-terminal-smoke`，那是主責的工作，本文沒有讀它，也不把它算進來。

## 6. 待驗（本文不代替）

新版 `bcf5f7da…` 的三引擎 smoke、完整本機 540＋3 fault 兩輪、HTTPS、回歸。在這些收據出來之前，N-57／N-58 的整體狀態是「第一輪 PASS、第二輪受控停止、N-57 修法兩模型 STATIC PASS、N-58 修法 STATIC PASS 加原生失敗診斷 guard PASS」，不是兩輪 PASS。

## 7. 所讀原件與 SHA256

| 路徑 | SHA256 |
|---|---|
| `scripts/imap/e2e/v32-checks.mjs`（**最新**，HEAD `e689d25`，工作樹相同） | `bcf5f7daaee9591c3463ef7866442e3e245e5d73bbad3764ac0d1ae923a45b9e` |
| `scripts/imap/e2e/v32-checks.mjs`（修前，`ff1870f`） | `2b8ada221061d9467f39296e2167294d4f2d1c38bf4386bfd60b59347b0411f1` |
| `scripts/imap/e2e/run.mjs` | `a795133bb7819403aaedb501e9b706a3840d199907132f3988c3debc0216fe0a` |
| `scripts/imap/e2e/checks.mjs` | `a26c3cb7be6e944463e58ff527e5fbbea9896511c4a477a1fa583c406cf06bb1` |
| `scripts/imap/e2e/new-discoveries.mjs` | `5a04ff27161f6ae22e85a4ee783657e4577f69eb5f887662c79f0afe09c888d3` |
| `scripts/imap/e2e/probes.mjs` | `d2cd65195fd198cf59e7af510f25868c2b08144e8417271eff8ade12d4fb0839` |
| `scripts/imap/e2e/fixtures.mjs` | `10ac5e5ecf0ac0c1e63faf05629f506b0e60a7b505363818f40985b60fa7a1c5` |
| `scripts/imap/e2e/workers.mjs` | `171b5533b582962484212a25d7676ad62f53cad59d5a247c0fe59966babca388` |
| `scripts/imap/e2e/server.mjs` | `6c277f8540f92937b0dd123b9d950122eb0d200f9f34d09f1a500d654e23e0be` |
| `lecture/新手投資講座/industry-map/render/page-v3-client.js` | `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5` |
| `lecture/新手投資講座/industry-map/render/page-v3.mjs` | `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-anchor-error-readback.md` | `a59cfa5e127129eb71fb794401cd6aba403eb99e49a6f65896bd8a3c37af1945` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-resource-findings.md` | `5565ac1687bdb572c8d776ff410cc990850f65dae3ffffe03e322d980933ea79` |
| `docs/specs/imap/reviews/2026-10-10-v32-resume2-anchor-smoke.md` | `f4c39cfd10343b88ed21b10ec8b967de983cc83be7a216fafd731295f59a7b44` |
| `…/resume2-anchor-error-readback/receipt.json`（工作樹，未 commit） | `c49ba95805b42a72142bbc3139039eeaa171d490f47e707384c653fa2dcdd48d` |
| `…/resume2-anchor-error-readback/receipt.json`（HEAD） | `b41031360d70120a66a8a2fc53d2bb385faba4ee6642a0e1636541e8e8e9b17f` |
| `…/resume2-anchor-error-readback/native.json`（＝`.tmp/imap-v32-resume2-anchor-error-readback.json`） | `ac03303af38ab22f60db332df364059647d1789bb914a10ab14bdc24050087f7` |
| `…/resume2-anchor-error-readback/native.log`（＝`.tmp/…anchor-error-readback.log`，cmp 相同） | `df1f6c11d5b8a052b86c696bbf33e5efed5afe4485ea2ba92eef3fb632b6b479` |
| `…/resume2-anchor-error-readback/native.mjs`（＝`.tmp/imap-v32-review/resume2-anchor-error-readback.mjs`） | `d3ae754e996ccab60f8dec70b7a72376e07708a3f30dceb2cc40814da10244ee` |
| `…/resume2-anchor-smoke/receipt.json`（記錄 `v32-checks` 為 `2b8ada22…`） | `0461fa71cb1d5afd9d8c25d0968466b667a4f2a8639b69e1ee44777b73b1e70e` |
| `~/.local/share/jcv-imap-v32-resume2-evidence/anchor-error-readback-first-injection.json` | `42ef2473b00ac7c428522b534e0db3b29292c219e9c4395143d575890a6c7af1` |
| `…/anchor-error-readback-first-injection.log` | `5af394efc06b947c443856f2d04fb24f7a7312dffe8b0230a89529d937ba4ee9` |
| `…/anchor-error-readback-second-injection.json` | `eb9d48d9f283beb9cce58b714c59bbbe30a96f11d1fb949beb6edb9032194d3f` |
| `…/anchor-error-readback-second-injection.log` | `505c9887e2f55a9a9d33a491de735a6bff3b4f6f6d7705101f4b53d809996587` |
