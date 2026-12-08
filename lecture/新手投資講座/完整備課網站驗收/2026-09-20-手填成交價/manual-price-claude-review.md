# 現場輸入價格｜只讀審查（claude-opus-5）

2026-09-20 · 只讀。未改任何檔、未跑測試、未動 VM、未 commit／push。
審的是 repo 工作樹 `docs/self-media/lecture/新手投資講座/game-live/`。

---

## 四個問題的直接答案

| 問題 | 結果 | 錨點 |
|---|---|---|
| settle 是否從 `body.settlementPrice` | **是** | `server.mjs:127-128` |
| reveal／history 是否實際值 | **是** | `server.mjs:81-82` |
| restart 保留 | **程序重啟保留；`reset` 整局回 10 可重設——已裁決為現行行為** | `server.mjs:98` / `server.mjs:137` |
| 平板空值禁公布 | **成交價：是。開場價：擋得住，但擋法不同** | `controller.html:4` |

---

## 1. settle 只吃 body（乾淨）

```js
// server.mjs:127-128
if(!validPrice(body.settlementPrice))return json(res,400,{error:'請填寫大於零的成交價'},cors);
next.phase='settled';next.currentPrice=body.settlementPrice;next.history.at(-1).settlementPrice=body.settlementPrice;
```

沒有任何 fallback 到劇本價。而且 **repo 的 `rounds.json` 裡 `settlementPrice` 出現 0 次**——來源被清乾淨了，不是靠程式閃避。

`validPrice`（`:18`）要求 `typeof==='number' && isFinite && >0`，字串 `'12'` 也擋。測試逐一涵蓋 `undefined/null/0/-1/'12'/NaN/Infinity` 七種，且斷言被拒後 `revision` 不前進（`server.test.mjs:95`）。

殘留（無害）：`server.mjs:89` 仍在 `const {settlementPrice,...current}=rounds.rounds[state.round]` 把該欄從控制台 payload 解構掉。現在 rounds.json 沒有這個欄，所以是死碼，但留著當防呆也行。

## 2. reveal／history 都是實際值

`publicState`（`:81-82`）的 `published[]` 與 `revealedRounds[]` 都直接讀 `state.history[i].settlementPrice`，而 history 只有 settle 那一行寫得進去。投影頁 `projection.html` 的收盤價與揭曉表也是讀這兩個欄位。**沒有第二個價格來源。**

`assertState:38` 額外保證 settled／revealed 一定有當輪價，`reveal` 又要求 `round===5 && phase==='settled'`（`:134`），所以揭曉時五輪都有實際成交價。

## 3. restart：兩件事要分開看

**程序重啟 → 保留。** 狀態原子寫入檔案（`atomicWrite:48`），啟動時讀回並驗證（`:98-99`）。測試真的關掉 server 再開，斷言 13.75 與 revision 都還在（`server.test.mjs:115`）。

**`reset` 動作 → 不保留手動設定的開場價。**

```js
// server.mjs:137
Object.assign(next,freshState(rounds.initialPrice));   // ← rounds.json 的 10，不是 state.initialPrice
```

老師若在現場用 `setOpeningPrice` 把開場價設成 12，按「重新開始五輪」之後會回到 **10**，不是 12。
之後 `phase` 回到 `ready`，開場價輸入框會再出現，所以可以重新輸入——**但不是自動保留。**

**裁決（root，2026-09-20）：維持現行——整局重開就回到 10，老師再重新設定。**
因為 `reset` 後 `phase` 回 `ready`、開場價輸入框會再出現（`controller.html:4` 的 `#openingBox`），
所以「回 10」不是遺失資料，是重設流程的一部分。此點結案，不列缺陷。

留一個測試面的事實（不是要求）：`server.test.mjs:128` 斷言 reset 後 `currentPrice:10`，
但該案例從頭沒設過開場價，**所以它對「回 10 還是沿用 12」兩種設計都會綠**。
這條語意目前沒有能反證它的測試；B 節那批補測若順手加一條，就把裁決釘住了。

## 4. 平板空值：成交價擋得紮實，開場價擋法不一致

**成交價（按鈕停用）：**
```js
$('#settle').disabled=busy||!Number.isFinite(Number($(...).value))||Number($(...).value)<=0;
```
空字串 → `Number('')===0` → `0<=0` → 停用 ✓；空白、`abc` → NaN → 停用 ✓；負數／0 → 停用 ✓。
綁在 `oninput` 上即時重算，而且換輪時清空（`if(previousRound!==state.round)$('#settlementPrice').value=''`），不會把上一輪的數字留在框裡誤送。

**開場價（按鈕沒停用）：**
```js
$('#setOpeningPrice').disabled=busy;      // ← 只看 busy，不看輸入值
```
按鈕在空值時仍可按，靠 onclick 內的 `if(isFinite&&>0) ... else 顯示「請填寫大於零的開場價」` 攔下來，伺服器 `:131` 再擋一次。

**結論：空值不會被公布**（兩道都擋得住），但兩個輸入框的擋法不一致——一個是停用按鈕，一個是按下去才報錯。現場老師會遇到兩種不同手感。建議統一成停用，屬 UX 一致性，不是安全缺口。

---

## 兩個超出提問、但會影響現場的發現

### A（已關閉）部署 bundle ——**我上一版的裁決不成立，撤回**

我查的是 `bundle/`（11:24–11:29 的歷史產物）。本輪實際用的是 `manual-bundle/` ＋ `deploy-manual-price.sh`。
逐項核實如下，**A 關閉**：

```
manual-bundle/{server.mjs,controller.html,projection.html,rounds.json,server.test.mjs}
  vs repo game-live/ 同名檔 sha256 —— 5/5 SAME
manual-bundle 內 `shasum -a 256 -c manifest.sha256` —— 5/5 OK
sha256(manifest.sha256) = ce0e0f858dc6db1ca4582cbb440fc3dc787f7aa8c5087803e5cfc56a78848737
  = manual-deploy.log:52 的 release 目錄名，逐字相符
```

`manual-deploy.log` 是 VM 側實跑輸出，不是本機轉述：
- 1–5 行：`sha256sum -c` 在 VM 上 5/5 OK——上傳的就是這份 bundle。
- 6–50 行：`node --test server.test.mjs` 在 VM 上 **7/7 pass、fail 0**（TAP 原始輸出）。
  **所以「7/7」我不再需要採信回報，這一條已有 VM 側證據。**
- 51 行：flip ＋ `systemctl restart` 之後 API 有回應 `{"round":0,"phase":"ready","revision":59,...}`。
- 52 行：`MANUAL_PRICE_RELEASE /opt/pen-game/releases/manual-ce0e0f85…`。

部署腳本本身也守得住：先 `sha256sum -c` 再跑測試才動（:4-5）、備份 state 不重置現場（:15）、
`ln -sfn` ＋ `mv -Tf` 原子換版（:18-19）、`trap rollback ERR` 失敗自動回滾（:16-17）。

`manual-live-readback.json` 兩頁的 sha256 與 manifest 的 controller/projection 逐字相同、`byte_equal: true`：
```
pen-game-control.html   4c55359a672b5bb0…  = manifest controller.html
pen-market-game.html    9d86ab4ad99e68e8…  = manifest projection.html
```

**仍然誠實的一點（不是 blocker）：** 這兩頁的 readback 走的是
`/invest-class/materials/`，證明的是**靜態頁**已換新；`server.mjs` 的部分由
「release 目錄建立 ＋ VM 側 7/7 ＋ restart 後 API 有回應」支撐。
API 那一行本身不具鑑別力——舊版 server 也會回一樣的 `ready/10`。
要一擊證明跑的是新 server，最短的 witness 是對 live API 打一次
`setOpeningPrice`：舊版回 `{"error":"unknown action"}`（`server.mjs:138`），新版不會。
**本輪只讀且不動 VM，我沒有打這一發**，所以這句留著當事實陳述，不是要求。

### B（已交辦，保留紀錄）新動作 `setOpeningPrice` 零測試覆蓋

`server.test.mjs` 裡：

```
setOpeningPrice   0 次
initialPrice      0 次
settlementPrice  22 次
```

**7/7 綠與這個洞不衝突——測試根本沒碰這個動作**（VM 側那份 TAP 也是同一組 7 支，所以在 VM 上跑過也不改變這個結論）。**已交由 agent 補測，本節保留作紀錄。** 沒有任何案例驗證：
非 `ready` 階段設開場價要 409（`:130`）、空／負／字串開場價要 400（`:131`）、設定後 `currentPrice` 要跟著變（`:132`）、以及第 3 節那個 reset 語意。
建議至少補這四條；第四條同時就是 root 對 reset 語意的明文裁決。

---

## 邊界

- **我本機沒跑測試**；7/7 的證據來自 `manual-deploy.log:43-46` 的 VM 側 TAP 原始輸出，不是口頭回報。
- 未在真平板或 375px 開過控制頁，UI 行為是讀 `controller.html` 的程式碼推的，不是看到的。
- 未動 VM、未重建 bundle、未改任何來源檔；本輪只更新本審查檔。
- 未對 live API 打 `setOpeningPrice` 探針（見 A 節末段），所以「跑的是新 server.mjs」是由部署鏈推得，不是直接觀測到的。
- 只審這四個檔＋測試檔；`deploy/` 下的 service／nginx 設定本輪未看。
