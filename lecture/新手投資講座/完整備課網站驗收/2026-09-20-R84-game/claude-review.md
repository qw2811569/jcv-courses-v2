# 五輪選消息遊戲：設計階段反駁（實作前）

寫於檔案完成前。**這一節只談節奏與規則矛盾**；後端 hiddenNews 保密、平板同步、五輪結尾與顯示內容的
獨立 review 等 `game-live/` 檔案完成後另寫第二節。我沒有動任何實作檔。

底下每一條都對得上主稿現有內容，不是憑空的偏好。

---

## 一、最硬的一條：15 分鐘是已經被鎖住的，不是可以商量的

`課堂主稿.json` 的 `timing[0]`：**14:00–14:15，15 分鐘**。
而上半場是 **15+6+7+7+5＝40 分**——這個「正好 40 分」是 R81 當成 MUST 修過的，不是估算。
遊戲超時不是「晚幾分鐘」，是**把一個已經修好的約束再弄壞一次**，後面每一段都要往後推。

現行 15 分鐘裡面**已經裝了三樣東西**（都在 `sections[0]`）：

1. `stageHtml` 明寫「**兩頁規則**後發新聞」；
2. 三則新聞的互動（含 coach 要的「兩位老師互嗆暖場」＋「邀 1–2 位自願學員各說一句」）；
3. `reviewSlide`：玩完翻到**群創真實日 K**，要「先讓大家指哪一段最想買、哪一段最想跑，再從左到右講」。

新設計要在同樣 15 分鐘內多塞：**五輪（不是三則）**、**紙卡書寫**、**四次動作的規則**、
**結尾揭露已選與未選的全部新聞**、以及**每人自己算損益**。

粗估（每一項都取樂觀值）：

| 項目 | 樂觀估計 |
|---|---|
| 規則（兩頁＋紙卡填法＋四次動作＋能不能賣） | 2.5–3 分 |
| 五輪 ×（平板點選 5s ＋ 唸新聞 25s ＋ 決定並**寫字** 30s） | 5–6 分 |
| 結尾揭露 10 則新聞（5 輪 × 好/壞） | 2 分 |
| 每人自己結算損益 | 2–3 分 |
| 群創 K 線收尾（現有內容） | 2–3 分 |
| **合計** | **13.5–17 分，且沒有任何互動緩衝** |

**而且超時的兩項正好是現場最不能壓縮的**：個人書寫與個人算術。
講者可以把自己的話講快，沒辦法把二十個人的筆速講快。

舊設計之所以塞得下，原因寫在主稿裡：
**「手勢是你現在的想法，不是實際成交；不用計票、不記帳。」**
新設計等於把這句話刪掉。刪掉它，時間就不夠——這是同一件事的兩面。

**建議**：要嘛把 `timing` 一起改（但那會動到 40 分 MUST，牽連整個上半場，我不建議在活動前一天做），
要嘛照第三節把記帳量砍到「兩個格子、一次減法」。

---

## 二、規則矛盾：四個沒有定義的地方，每一個都會在現場被學員問

brief 與 root 的流程裡，下面四件事都沒有寫，而**每一件都會讓兩個學員算出不同答案**：

**（1）手上沒股票能不能按「賣」？**
沒定義的話，第一輪就有人賣。若允許＝放空，紙上要記負部位，結算變兩段減法；
若不允許，那「賣」這個動作對還沒買的人是灰的，規則要講，又多 15 秒。

**（2）一次買多少？**
沒有部位大小，**損益根本算不出來**。一股？全押？可以買兩次變兩股嗎？
四次動作若允許「買、買、賣、賣」，紙上就出現均價計算——那是整場最難的算術，
而它出現在課程第 15 分鐘，在任何估值內容之前。

**（3）四次動作幾乎不會咬人。**
五輪、四次額度、觀望不扣。真正會用滿的只有每輪都想動的人。
對其他人來說這條規則**從頭到尾沒有發生作用**，但每個人都得先聽懂它。
**花時間解釋一條不會生效的限制，是這 15 分鐘裡最貴的支出。**

**（4）沒有人能驗證任何人的紙卡。**
不分組、不用手機、不計票（主稿現況）。所以四次額度**不可稽核**，
brief 又明確說不要加點數。一條沒人查、也沒有後果的規則，
在現場會變成「有人偷偷多做一次」然後旁邊的人發現——那是扣分不是加分。

---

## 三、最易懂的流程：把「四次動作」改成「各一次」

不加點數、不加角色、不動平板與投影的前提下，改一個地方就能同時解掉上面四條：

> **每人只有一次買、一次賣。紙卡只有兩格：「我在第幾輪買」「我在第幾輪賣」。**

- 部位問題消失（永遠是一股）。
- 放空問題消失（沒買過就不能賣，而且只有一次機會，很好講）。
- 均價計算消失。
- 結算變成**一次減法**：賣價 − 買價。全場二十個人二十秒算完，不用等。
- 規則從「四次動作、買賣各扣一次、觀望不扣」四句話，縮成一句：
  **「整場只能買一次、賣一次，其他時候就是看著。」**

**而且它更貼主稿**：主稿本來就有一頁叫**「買在故事，賣在實現」**。
「你在哪一則新聞買、在哪一則新聞賣」就是那一頁的現場版，
比「你用掉幾次動作」更接近這門課要教的東西。

如果堅持要保留「額度」的感覺，次數請設 **2**（買一賣一）而不是 4——
2 會咬人，4 不會。

---

## 四、價格與新聞的先後：兩種排法都會壞，壞的方式不一樣

brief 問的重點在這裡。root 的設定是「價格場景固定，與消息選擇獨立，新聞不直接決定股價」。
在這個前提下：

**排法甲：先公布新聞 → 學員決策 → 揭新價。**
學員會（很合理地）用新聞去猜價格。但價格是預先排好的，
所以大約有一半的輪次，價格會和新聞唱反調。
**五輪下來，學員學到的結論是「新聞沒用、股價隨機」——正好是這門課要反對的那句話。**

**排法乙：先公布價格 → 學員決策 → 才公布新聞。**
那新聞就是講評，不影響任何決定。
於是**老師平板上的選擇對現場沒有任何作用**，第三輪就會被看穿；
結尾揭露「沒選的那一則」也就沒有重量，因為本來就沒有東西押在上面。

**兩種排法的共同病灶：只要價格與新聞獨立，老師的選擇就是裝飾的。**
這是規則層的矛盾，不是文案能繞過去的。

### 建議：不要藏這件事，把它變成結尾的那一刀

每輪固定三拍，**價 → 聞 → 決定**，中間不再插「揭新價」那一拍
（下一輪的開盤價就是結果，少一拍等於五輪省下約 1 分鐘）：

1. 投影出「第 N 輪價格」。
2. 老師在平板選一則公布，投影同步。
3. 學員決定：買／賣／看著。

第六個價格在最後出現，當結算價。

**結尾揭露改成三行對照**（同一張投影，不加機制、不加角色）：

```
第1輪   第2輪   第3輪   第4輪   第5輪   結算
價格     …       …       …       …       …      …
你看到的新聞   好      壞      好      好      壞
沒公布的那一則 壞      好      壞      壞      好
（每股獲利）   …       …       …       …       …      …
```

最後一行是關鍵：**價格跟著獲利走，從頭到尾沒有跟著新聞走。**
這樣一來：

- 「新聞不決定價格」不是穿幫，是**被設計出來要被發現的結論**；
- 它直接接到 14:55 的本益比那一段（價格＝每股獲利×倍數），
  也接到主稿投影第 39 頁「價格會動，是因為獲利或倍數其中一個變了」；
- 「沒公布的那一則」有了重量：**你的買賣點是被「你剛好看到哪一則」帶著走的**。

**代價**：價格路徑不能真的亂走，要事先配一條「事後說得出口」的獲利序列。
這是設計時多花十分鐘的事，不是現場成本，也不新增任何學員要懂的東西。

---

## 五、兩個結尾在搶同一個位置

主稿現有的 `reviewSlide` 是「玩完翻到**群創真實日 K**」，而且有明確的帶法
（先讓大家指哪一段最想買、哪一段最想跑）。新設計又要一個「揭露全部新聞」的結尾。

**兩個都放，15 分鐘一定爆；只留一個，要決定留哪個。**

我的看法：**留新的三行對照，群創那張往後挪到 14:28 的「轉缺漲財」那一段**——
那一段本來就在講「8 個可核對事件，新聞之後三個月怎麼走」，群創的真實 K 線放在那裡
比放在遊戲結尾更合身，而且那一段的內容原本就是同一個主題。

但這會動到 `timing[3]` 的內容密度，**屬於要有人拍板的事，我不自己決定**。
如果決定兩個都留，那第一節的時間帳就必須先解決。

---

## 六、給實作的三個提醒（趁還沒寫，比事後 review 便宜）

1. **沒公布的新聞不能出現在前端。**
   若 `rounds.json` 整包送到 `projection.html`／`controller.html`，
   那「沒選的那一則」在檢視原始碼或 devtools 裡就看得到，投影機接的又是同一台機器。
   **保密要在 server 端**：`server.mjs` 只吐已公布的那一則，
   結尾揭露時才由 server 送出全部。這是我第二節一定會測的第一件事。
2. **平板斷線要能自己回到正確的輪次。**
   不分組、沒有備援人力，controller 重新整理後若回到第 1 輪，現場沒有救援方式。
   輪次狀態要放 server，不放 controller 的記憶體。
3. **投影要顯示「現在是第幾輪、還有幾輪」。**
   五輪對台下是感覺不到邊界的；有進度就不會有人問「還要玩多久」。

---

## 七、這一節沒做什麼

- **沒有看任何實作檔**（`game-live/` 尚未建立，我確認過）。
  後端保密、同步、結尾與顯示內容的 review 等檔案完成後另寫。
- 沒有改主稿、`timing`、`pen-market-game.html` 或任何投影檔。
- 第一節的時間估算是**我的估計**，不是現場實測；若已經有彩排計時，以實測為準。
- 第五節的「把群創挪去 14:28」會動到另一段的密度，**需要拍板，我沒有自己決定**。

---

# 第二節：實作審查（已讀 actual code、實際跑過）

審查對象：`docs/self-media/lecture/新手投資講座/game-live/` 的
`server.mjs` `rounds.json` `controller.html` `projection.html` `server.test.mjs` `deploy/*`。
我**沒有改任何實作檔**。所有結論都來自實際執行，不是讀碼推測。

前一節的設計反駁**已依裁定作廢**：四次單獨動作、最多持 1 單位、先買才賣、末價帳面、
保留遊戲後真 K 線、時間彈性、價格為虛構預排（不加 EPS 序列）、流程 publish→決策→settle→下一輪。
下面只談實作。

執行環境：本機 node v24，`GAME_ADMIN_TOKEN=testtok`，state 寫在 `mktemp -d` 的沙箱，
埠由 `net` 動態取得（先前固定 8799 撞到 EADDRINUSE，已改）。

---

## 先講做對的部分（這是最難的一塊，而且做對了）

**保密是這一版最紮實的地方，而且我用對照組確認過檢查不是空的。**

我第一次測保密**測錯時點**——在 `reveal` 之後去檢查，當然全部「外洩」，那是設計要的。
重測改成遊戲進行中逐階段檢查：

```
reset 後 ready 階段   兩則都露出的輪次: []
第1輪  news=[]  settled=[]
第2輪  news=[]  settled=[]
第3輪  news=[]  settled=[]
第4輪  news=[]  settled=[]
第5輪  news=[]  settled=[]
對照組：reveal 之後應該全露 → [1,2,3,4,5]
```

**對照組全露、遊戲中全不露**，所以這個檢查有鑑別力，不是兩邊都綠的裝飾。

其餘通過項（皆實測或由既有測試涵蓋）：

- `GET /api/pen-game/control` 無 token → **401**；帶 token 才拿得到含 `bad` 的 `options`。
- revision 樂觀鎖：stale revision → 409（既有測試涵蓋，我重跑過）。
- 輪次狀態在 server、寫檔用 `rename` 原子替換、重啟後存活；`reset` 會推進 revision（不能重放）。
- 同源檢查、16KB body 上限、`content-type` 檢查、`no-store`。
- 動作處理從 revision 比對到 `state=next` 全程同步，`await` 只在讀 body，**沒有交錯窗口**。
- nginx `proxy_set_header Host $host` → 同源比對不會被反向代理打壞（這是我上一節擔心的，已處理）。
- CSP、systemd 硬化（`NoNewPrivileges` / `ProtectSystem=strict` / `StateDirectory`）。
- **既有 5 支測試全過**，我重跑確認。

---

## P0：現場會開天窗的四個（照現況，這個遊戲跑不起來）

### P0-1　老師按不下「確認公布消息」——遊戲無法開始

`controller.html`：

```js
$('#publish').disabled = !choice||busy||s.phase!=='idle';
$('#choiceBox').hidden = s.phase!=='idle' && s.phase!=='news';
```

但 `server.mjs` 只會產生四種 phase：**`ready` / `news` / `settled` / `revealed`**，
**從來不會產生 `idle`**（我 grep 過：controller 出現 `'idle'` 2 次，server 出現 0 次）。

後果：
- 開場 phase=`ready` → `#choiceBox` 被隱藏（ready 既不是 idle 也不是 news），**選項根本看不到**；
- 就算看得到，`#publish` 的 disabled 條件恆真，**每一輪都按不下去**。

**第一輪就卡死，五輪一輪都發不出去。**

### P0-2　按一次動作之後，controller 的狀態被換成錯的形狀，再按就 400

`act()` 把 API 回應直接餵給 `render()`：

```js
const d=await api('/api/pen-game/action',{...});
render(d);          // ← d 是 controlState，不是 public state
```

實測 `POST /action` 的回應頂層是：

```
keys: state,options,disclaimer,resetRequiresFrontendConfirmation
d.revision        = undefined
d.state.revision  = 24        ← 真正的 revision 在裡面一層
```

`render()` 會 `state=s`，於是 `state.revision` 變 `undefined`。下一個動作送出
`expectedRevision: undefined`，實測：

```
status: 400 {"error":"expectedRevision must be an integer"}
```

**1 秒後的輪詢會把 state 蓋回正確值，所以它是「按快兩下就壞」的間歇故障**——
現場最難 debug 的那一種。同一秒內畫面還會顯示 `undefined / 5 · revision —`。

### P0-3　老師看不到自己要公布的消息全文

`controller.html` 的 `poll()` 打的是 **`/api/pen-game/state`（公開端點）**，不是 `/control`。
而 `options` 這個字在 `controller.html` 出現 **0 次**。

畫面上只有兩顆按鈕「好消息」「壞消息」，**沒有任何地方顯示那兩則到底寫什麼**
（`#choiceNote` 這個 slot 存在，但從頭到尾沒被寫入）。

→ 老師只能**盲選**，或者自己另外開一份 `rounds.json` 對照。
這直接違反 brief 的核心設定（老師平板選每輪好/壞消息）。

### P0-4 + P0-5　投影：揭曉畫面永遠不出現，而且全程不顯示消息內容

**(a) phase 名稱不符。** server 送 `'revealed'`，`projection.html` 判斷 `'reveal'`（出現 4 次，
`'revealed'` 出現 0 次）。三元運算全部落到最後的 fallback：

> 五輪跑完、老師按下「揭曉五輪」之後，投影上顯示的是**「等待老師公布消息」**，
> 而且 `#news` 區塊（「按目前價格決定：買／賣／觀望」）還留在畫面上沒有隱藏。

**(b) 消息文字根本沒有被渲染過。** `projection.html` 裡
`.message` 0 次、`published` 0 次、`revealedRounds` 0 次。
標題會變成「消息已公布」，但**公布的內容不存在於畫面上**。
HTML 也沒有任何一個 id 可以放它——`#news` 區塊裡只有兩句寫死的提示。

這是整個遊戲的核心功能（投影即時同步公布消息），目前是空的。

---

## P1：欄位名對照表（修的時候一次改完，不要逐個踩）

| projection.html 讀的 | server 公開端點實際給的 | 實測值 |
|---|---|---|
| `s.history` | `s.published` | `history` 欄位**不存在** |
| `h.settledPrice` | `h.settlementPrice` | 永遠 undefined |
| `h.choice` | （public payload 沒有） | 揭曉前不應該有，**揭曉資料在 `revealedRounds`**|
| `h.price` | （沒有這個欄位） | 各輪的決策價要自己由前一輪 `settlementPrice` 推 |
| `phase==='reveal'` | `'revealed'` | 永不相等 |
| — | `s.revealedRounds[]` | **完全沒被使用**，內含 `chosen`/`unchosen` |

`revealedRounds` 實測長這樣（server 這邊是對的）：

```json
{"round":1,
 "chosen":{"choice":"good","message":"通路回報試用人數增加，部分門市開始追加展示。"},
 "unchosen":{"choice":"bad","message":"首批退貨率高於原先內部估計，售後成本正在上升。"},
 "settlementPrice":8}
```

`controller.html` 的 `render()` 也讀 `s.history` / `x.price` / `x.settledPrice`，
所以「已結算輪次」那一區**永遠顯示「尚無」**。

---

## P1-7　測試的守備範圍比它看起來的保證小

5 支測試全過，而且測得很實在（含保密、401、409、重啟、CORS、body 上限）。
但 `server.test.mjs` 裡 **`projection` / `controller` / `.html` 出現次數都是 0**。

**所以上面 P0-1 到 P0-5 全部落在測試的守備範圍外，而測試是全綠的。**
綠燈在這裡的意思是「後端契約沒問題」，不是「這個遊戲能玩」。

建議補一支**契約測試**，不需要瀏覽器：把兩個 html 讀進來，斷言
（a）前端字串裡出現的 phase 名稱集合 ⊆ server 產生的 phase 集合；
（b）前端讀取的 payload 欄位名都存在於 `publicState()` 的實際輸出。
這支測試會同時抓到 P0-1 與 P0-4，而且以後改欄位名會自己紅。

---

## P2：部署與版面（root 處理 deploy，但這三件要先知道）

**P2-8　`STATE_FILE` 沒設對的話服務起不來。**
`pen-game.service` 是 `ProtectSystem=strict` + `ReadWritePaths=/var/lib/pen-game`，
而 `server.mjs` 的預設是 `path.join(here,'state.json')` → `/opt/pen-game/current/state.json`，
**不在可寫路徑內**。啟動時 `atomicWrite` 會直接丟例外 → `Restart=on-failure` 無限重啟。
`/etc/pen-game.env` 不在 repo 裡（正確，裡面有 token），所以這條只能列成部署檢查項：
**`STATE_FILE=/var/lib/pen-game/state.json` 必須在 env 檔裡。**

**P2-9　nginx 會讓 manifest 的 `game_projection` route hash 變紅。**
`deploy/pen-game-location.conf` 把
`/invest-class/materials/pen-market-game.html` alias 到 `projection.html`：

```
manifest 釘的 game_projection      906654b4675c93d9  （= 分享教材/pen-market-game.html）
nginx 之後這個網址實際會送出       9ff45c1466e970ff  （= game-live/projection.html）
```

不是錯誤，是**刻意取代**，但 `canonical_sha256.game_projection`、
`vm_route_sha256.game_projection` 與 `vm_status.local_manifest` 三處都還釘著舊檔，
部署後路由雜湊比對會紅。要嘛換路徑、要嘛同批更新 manifest。

**P2-10　揭曉版面在 1280×720 會溢出。**
`#history` 是 `<br>` 串接、沒有捲動，字級 `clamp(20px,2vw,34px)` 在 1280 寬是 25.6px、
`line-height:1.7` → 每行約 43.5px。揭曉要放 5 輪 × （已選＋未選）＝ 10 則，
加上 header（`h1` 最大 76.8px）與進度點，**超過 720px 的可視高度**。
修 P0-4 時版面要一起設計，不能只把文字塞進現有的 `#history`。

**CSS 其餘（可接受，列出來備查）**
- controller 按鈕約 50px 高（`font-size:20px` + `padding:12px 15px`），過觸控 44px 下限 ✓
- `@media(max-width:700px)` **不會**在 iPad 直立（768–834px）觸發，`.grid` 維持兩欄；
  這不算 bug，但要知道平板走的是桌面版面
- `button:disabled{opacity:.4}` 配上 P0-1，老師看到的是一顆**永遠灰掉的主按鈕**
- 修 P0-3 時 controller 需要新增消息全文的版位，目前沒有

---

## 修好之後我會重驗的四件事

1. 從 `ready` 開始，用 controller 實際走完五輪 → 揭曉，中途不重新整理。
2. 連按兩下 publish / settle，確認不會出現 400 或 `undefined`。
3. 逐階段重跑保密檢查（含 reveal 後的對照組），確認仍然 `[]` 對 `[1,2,3,4,5]`。
4. 1280×720 與平板寬度各截一張圖**用眼睛看**，不只看斷言。

## 這一節的界線

- 沒有改任何實作檔、沒有 commit／push、沒有動 VM、沒有部署。
- **沒有用瀏覽器開過兩個頁面**，但 P0-1／P0-4 不是推論：我把兩個前端的判斷式原樣抽出來，
  餵 server 實際輸出的 payload 去跑，結果如下——

  ```
  projection，phase="revealed"（server 實際值）：
    title       = "等待老師公布消息"      ← 不是「五輪揭曉」
    #news 隱藏  = false                   ← 決策提示還留在畫面上
    #settled 顯示= false                  ← 揭曉區塊不會出現
    history 末筆 = {}                     ← 欄位不存在

  controller，逐一餵 server 會產生的四種 phase：
    phase=ready      choiceBox顯示=false  publish可按=false
    phase=news       choiceBox顯示=true   publish可按=false
    phase=settled    choiceBox顯示=false  publish可按=false
    phase=revealed   choiceBox顯示=false  publish可按=false
  ```

  **四種 phase 全部 publish 可按=false**，所以「遊戲無法開始」是算出來的，不是看碼猜的。
  仍未實際開瀏覽器的部分是**視覺呈現**（字級、溢出、觸控），那要靠截圖。
- 版面溢出（P2-10）是依字級與行高估算，**未實際截圖量測**。
- `/etc/pen-game.env` 不在 repo，P2-8 無法在本機驗證，只能列為部署檢查項。

---

# 第三節：部署審查（remote-deploy.sh ／ deploy/*.conf ／ *.service）

範圍限部署。前端 stub 不再審（重寫中）。只列實際問題。

---

## D1（擋）　bundle 的 rounds.json 是舊的，而且所有 gate 都看不到

`.tmp/pen-game-live/bundle/` 與 repo 現況逐檔比對，**七個檔裡只有 rounds.json 不同**：

```
server.mjs                    bundle:f0db8892aa864665  repo:f0db8892aa864665  同
rounds.json                   bundle:65b7d691ca6eb4f2  repo:54aa781a243ed96e  不同
controller.html               同   projection.html 同   server.test.mjs 同
deploy/pen-game.service       同   deploy/pen-game-location.conf 同
```

差在哪——**正好就是你說 root 改的那三處，全部不在 bundle 裡**：

| | bundle（會被部署） | repo（root 改過的） |
|---|---|---|
| R3 `goodFactors` | `["財"]` | `["轉"]` |
| R4 `good` | 海外客戶簽下年度框架合約，需求能見度延長。 | 新合約同一款筆的售價調高，客戶已接受新報價。 |
| R4 `bad` | 塑膠與墨水供應商宣布漲價，公司下季也要調高部分筆款售價。 | 墨水原料漲價，先前簽好的舊訂單暫時還不能加價。 |
| R4 `goodFactors` | `["轉"]` | `["漲"]` |
| R5 `good` | 新品獲得媒體高度關注，官網詢問量創下新高。 | 新一期財報公布：營收創新高，每股獲利也比去年增加。 |
| R5 `goodFactors` | `["轉"]` | `["財"]` |

**`manifest.sha256` 釘的就是舊的那一份（`65b7d691…`），所以 `sha256sum -c` 會通過。**
內容定址在這裡只保證「bundle 內部自洽」，不保證「bundle 等於你要出的版本」——
腳本裡每一道 gate（sha 驗證、node --test、systemd-analyze、nginx -t）**對這個落差全部是綠的**。

價格序列兩邊都是 `[8,12,20,16,10]`，所以 `assertRounds` 不會擋；
服務會正常啟動，然後在現場公布**舊的消息文字與舊的因子標記**。

**處置**：重打 bundle（含重算 manifest），或至少把 rounds.json 換掉後重算 `manifest.sha256`。
建議在腳本裡加一道：部署前比對 bundle 與 repo `game-live/` 的逐檔雜湊，不同就停。

---

## D2（現場最容易出事）　路由只會裝進 :443 那個 server block

`remote-deploy.sh` 的插入點是
`  include /etc/nginx/snippets/invest-class-location.conf;` 這一行的後面。

repo 的 `deploy/nginx-jcv-https.conf` 有兩個 server block：

```
block 1: listen 80 default_server;  server_name 34-80-207-76.sslip.io 34.80.207.76 _;
         有 invest-class include? False   有 301 轉址? False   location 數 2
block 2: listen 443 ssl http2;      server_name 34-80-207-76.sslip.io
         有 invest-class include? True    location 數 10
```

所以 pen-game 的三個 location 只會出現在 **:443**。而 :80 那個 block
**既沒有這個 include，也沒有 301 轉 HTTPS**。

後果：投影機與老師平板**必須**用
`https://34-80-207-76.sslip.io/invest-class/materials/pen-market-game.html`（與 `…/pen-game-control.html`）。
若照 `CLAUDE.md` 記的 jcv-dev 主位址打 `http://34.80.207.76/…`，會落到 :80 default_server 的 2 個 location → **404**。

**這是課前把網址寫在紙上時最容易寫錯的一條。**

界線：我讀的是 repo 的 `deploy/nginx-jcv-https.conf`，腳本讀的是線上
`/etc/nginx/sites-enabled/jcv-dev.conf`。兩者若不同，腳本自己的
`assert s.count(needle)==1` 會先擋下來（縮排或出現次數不符就 abort），不會靜默裝錯地方。

---

## D3　腳本從頭到尾沒有驗過「公開路由真的打得開」

唯一的健康檢查是第 42 行：

```bash
curl -fsS http://127.0.0.1:8793/api/pen-game/state > replay-state.json
```

它打的是 **loopback 直連**，而且發生在 nginx 路由安裝（43–44 行）**之前**。
`systemctl reload nginx` 之後沒有任何 curl。

→ **真正要用的三個網址一次都沒被證明可達**：投影頁、控制頁、經 nginx 的 `/api/pen-game/state`。
`nginx -t` 只證明設定檔語法正確，不證明 alias 的檔案存在、權限可讀、或 location 沒被別的規則吃掉。

**建議**：reload 之後補三條 curl（`-fsS`，檢查 200 與非空），任何一條失敗就走既有的回滾路徑。
這是這支腳本目前最大的空白——前面所有 replay gate 都很紮實，唯獨結尾沒有收口。

---

## D4　`/etc/pen-game.env` 一旦存在就永遠不會更新

```bash
if ! sudo test -f /etc/pen-game.env; then
  sudo install -m 600 service.env /etc/pen-game.env
fi
```

之後要換 token、改 PORT 或改 STATE_FILE，這支腳本**不會套用**，
服務照樣起得來、但吃的是舊值——失敗模式是安靜的。
至少在跑完後把 `/etc/pen-game.env` 的雜湊印進收據，讓人看得出用的是哪一版。

---

## D5　nginx 有回滾，service 與 symlink 沒有

第 45–48 行在 `nginx -t` 失敗時會還原 site conf 並 `exit 1`。
但此時 `/opt/pen-game/current` 已經指向新 release（36 行），service 也已 `enable --now`（39–40 行）。

不會影響線上（路由沒生效），但結束狀態不一致，而且 `deployed-hash.txt`（50 行）不會寫，
所以**操作者看到失敗，機器上卻是半套新版**。建議失敗分支一併還原 symlink，或把 symlink 切換移到 nginx 驗證通過之後。

---

## D6　baseline 到覆寫之間有一個 TOCTOU 窗

第 16 行抓 `/etc/nginx/sites-enabled/jcv-dev.conf` 當 baseline，
第 44 行用它衍生出來的 `site-candidate.conf` **整檔覆蓋**同一個檔案。

這台 VM 有 webhook 自動部署。若這段期間有別的流程改過 jcv-dev.conf，
那些改動會被**靜默還原**，而且不會有任何 gate 發現（baseline 是自己抓的，比對對象也是自己）。

窗口很窄，但這支腳本是手動在現場前跑的，中間還夾著 `node --test` 與 `nginx -t`，
實際上是**數十秒等級**，不是毫秒。建議覆寫前重抓一次並比對雜湊。

---

## D7　`sleep 1` 是固定等待，不是就緒檢查

第 41 行固定睡 1 秒就 curl。node 冷啟動（首次讀 `/opt` 頁面未快取）若超過 1 秒，
會得到一次失敗並因 `set -e` 中止——**把「還沒起來」誤判成「部署失敗」**。
改成重試迴圈（例如 10 次 × 0.3 秒）即可，成本為零。

---

## D8　`service.env` 是唯一沒被 content-addressed 驗證就寫進系統的檔

`manifest.sha256` 釘了 8 個檔（含 `remote-deploy.sh` 自己），**唯獨沒有 `service.env`**，
而它會被 `install -m 600` 寫到 `/etc/pen-game.env`。
放雜湊不會洩漏內容，建議補進 manifest。

---

## 確認過沒問題的（列出來，免得重複查）

- **PORT 三處一致**：`service.env` 的 `PORT=8793`、nginx `proxy_pass http://127.0.0.1:8793`、
  健康檢查的 `curl …:8793`，三邊相同。
- **STATE_FILE 對了**：`/var/lib/pen-game/state.json`，落在 `StateDirectory=pen-game`
  與 `ReadWritePaths=/var/lib/pen-game` 之內。
  **我上一節的 P2-8（服務起不來）解除。**
- **manifest 涵蓋 `cp` 的四個檔**：server.mjs / rounds.json / controller.html / projection.html 皆在。
- **location 不會撞**：`nginx-invest-class.conf` 只定義 `location = /invest-class` 與
  `location ^~ /invest-class/`，沒有 pen-game 的兩個路徑；而 `=` 精確匹配在 nginx 裡
  勝過 `^~`，所以新加的兩個頁面路徑會正確生效，也不會 duplicate location。
- **同源比對不會被代理打壞**：`proxy_set_header Host $host` 讓 `Origin` 的 host 與
  `req.headers.host` 一致。
- **部署前的 replay 很紮實**：`node --test`（真的跑測試）、`systemd-analyze verify`、
  以及用預覽主設定檔跑 `nginx -t -c`，三道都在啟用路由之前。
- **systemd 硬化與 atomicWrite 相容**：`PrivateTmp=true` 不影響，因為暫存檔寫在
  `STATE_FILE` 的同目錄（`${file}.tmp-${pid}`），不是 `/tmp`。

## 順帶：保密結論已用現行版本重驗（上一節那次是舊 server）

`server.mjs` 已經加了 factors，所以我第二節的保密 PASS 是舊版的結論，不能沿用。
用**現行 server.mjs ＋ 現行 rounds.json** 重跑：

```
ready                bad 文字外洩 []
R1–R5  news / settled  bad 文字外洩 全部 []
對照組 reveal 後        [1,2,3,4,5]
published[0]  = {"round":1,"message":"…","factors":["轉"],"settlementPrice":8}
revealedRounds[0].unchosen = {"choice":"bad","message":"…","factors":["財"]}
```

**通過**：未公布那一側的文字在遊戲進行中完全不出現，reveal 後才全部出現（對照組證明檢查有牙）。

**要講我自己的一個誤判**：我另外寫了一個「因子外洩」偵測，在第 5 輪報了 `[1,3]`。
那是**我的偵測器沒有鑑別力**，不是外洩——factor 值是 `["財"]` 這種短字串且跨輪重複，
第 5 輪公布的 good factors 剛好是 `["財"]`，子字串比對就誤中第 1、3 輪的 badFactors。
結構上 `publicState` 在 reveal 前只帶「已公布那一側」的 factors，沒有欄位放未公布側。
**長而唯一的訊息文字才是可靠訊號，那個全程是 `[]`。**

## 這一節沒做什麼

- 沒有連上 VM，沒有執行 `remote-deploy.sh`，沒有動任何部署檔。
- D2 的結論來自 repo 的 `deploy/nginx-jcv-https.conf`；**線上 `/etc/nginx/sites-enabled/jcv-dev.conf`
  我沒看過**，兩者若不同以線上為準（腳本的 assert 會先擋）。
- `/etc/pen-game.env` 線上實際內容未驗；我只看了 bundle 裡的 `service.env` 的鍵與 PORT／STATE_FILE 值，
  沒有讀 token。
- 前端重寫版尚未交付，未審。

---

# 第四節：部署 review 收尾（核對最終版 remote-deploy.sh）

## 先撤回 D2 —— 那條是我錯的

**線上 baseline 的 :80 block 有 catch-all 308，我說「打 http 會 404」是錯的。**

`vm-baseline.txt` 第 17–32 行：

```nginx
server {
  listen 80 default_server;
  server_name 34-80-207-76.sslip.io 34.80.207.76 _;
  location ^~ /.well-known/acme-challenge/ { ... }   # certbot 留在 HTTP
  location / { return 308 https://34-80-207-76.sslip.io$request_uri; }
}
```

`location /` 是 catch-all，`$request_uri` 保留路徑，而且 **308 會保留 method 與 body**
（不像 301／302 可能被改成 GET）。所以 `http://34.80.207.76/invest-class/materials/pen-market-game.html`
會被正確導到 HTTPS 同一路徑，**不是 404**。連 POST `/api/pen-game/action` 也安全。

**錯在哪**：我用 `re.search(r'return\s+30[12]', blk)` 去判斷「這個 block 有沒有轉址」——
**pattern 只涵蓋 301 和 302，而實際在用的是 308**。偵測器沒中，我卻把「沒中」當成「沒有」寫進結論。
而且 repo 的 `deploy/nginx-jcv-https.conf` 第 30 行本來就有那個 308，我自己那次 grep 也看得到，
是我的判斷式先把它濾掉了。

D2 作廢。網址不需要特別叮嚀，兩種打法都會到。

## D1／D3／D4／D5／D6 核對結果

| | 狀態 | 依據 |
|---|---|---|
| D1 bundle 舊 rounds | **流程受理** | 你說 bundle 標 pending freeze、最終會重包並逐檔比對 |
| D3 沒驗公開路由 | **已修** | 55–63 行三條 HTTPS curl ＋ 失敗回滾 |
| D4 既有 env 不更新 | **已修** | 34–38 行：存在且 `cmp -s` 不同就 `exit 1` |
| D5 service/symlink 無回滾 | **已修** | 9 行記 `PREVIOUS`；59 行還原或 `disable --now` |
| D6 baseline TOCTOU | **已修** | 48 行覆寫前 `cmp -s` baseline 與線上，drift 就停 |

另外注意到一個沒被列為修正、但確實變好的地方：
39–40 行改成 `ln -sfn … next` ＋ `mv -Tf next current`，這是**原子換符號連結**，
比原本直接 `ln -sfn current` 安全（後者對既有目錄連結不是原子的）。

## 仍然存在的四項（兩個是新修帶進來的，兩個是先前沒被處理的）

**R1（新，D3 修正的殘留）　空回應會跳過回滾。**

```bash
 if ! curl -fsS "https://…$route" -o /tmp/pen-game-route-check; then
  …回滾…
  exit 1
 fi
 test -s /tmp/pen-game-route-check      # ← 在 if 外面
```

`curl` 拿到 200 但 body 是空的時候，`curl` 成功、`test -s` 失敗，
`set -e` 直接中止——**回滾那段不會跑**。這正好是 alias 指到空檔或被截斷時的樣子。
把 `test -s` 併進同一個判斷即可（`curl … && test -s … || { 回滾; exit 1; }`）。

**R2（新，D5 修正的殘留）　`PREVIOUS` 在 GNU 上可能是「非空但不存在」。**

```bash
PREVIOUS=$(readlink -f "$BASE/current" || true)
```

GNU coreutils 的 `readlink -f` 在**最後一段不存在**時仍會印出正規化路徑並 exit 0。
所以「`/opt/pen-game` 已存在但 `current` 還沒建立」這個狀態下，
`PREVIOUS` 會是 `/opt/pen-game/current` 本身（非空），
回滾就會執行 `ln -sfn /opt/pen-game/current /opt/pen-game/current` —— **自我指向的連結**。

我在本機實測了這個後果（確實會建出自指連結）：

```
current -> /var/folders/…/pen-game/current
```

但**本機是 BSD readlink，行為不同**：`current` 不存在時 exit 1、不印東西，
所以 `PREVIOUS` 是空的、走安全分支。**VM 是 GNU，要用一行確認**：

```bash
readlink -f /opt/pen-game/current   # current 不存在時，會印出路徑嗎？
```

會印就要改成先判斷 `[ -L "$BASE/current" ]` 再取值。
觸發條件很窄（第一次部署失敗後再跑第二次），但那正好是**已經在救火的時候**。

**R3（原 D7，未處理）** 45 行仍是 `sleep 1` 固定等待。node 冷啟動超過 1 秒會把
「還沒起來」誤判成部署失敗。改成重試迴圈成本為零。

**R4（原 D8，未處理）** `service.env` 仍不在 `manifest.sha256` 的 8 個檔裡，
卻會被 `install -m 600` 寫進 `/etc/pen-game.env`。它是唯一沒經內容定址驗證就進系統的檔。

## 一個跟 D1 直接相關的具體提醒

**bundle 裡的 `remote-deploy.sh` 還是修正前的舊版：**

```
.tmp/pen-game-live/remote-deploy.sh          a279f46a7b45d9f5   ← 有 D3/D4/D5/D6 修正
.tmp/pen-game-live/bundle/remote-deploy.sh   3fb871db20e46192   ← manifest 釘的是這個
```

`manifest.sha256` 釘的是舊腳本。重包時要連 `remote-deploy.sh` 一起換掉並重算 manifest，
否則到 VM 上跑的會是**沒有那四項修正的版本**——而且 `sha256sum -c` 一樣會通過。

這和 D1 是同一個結構問題：**內容定址只證明「bundle 內部自洽」，證明不了「bundle 是最新的」。**
建議把「bundle 逐檔 vs repo `game-live/` 雜湊比對」做成腳本的第一道 gate，
而不是留在人工重包的步驟裡——這樣 staleness 就有人看得見。

## 部署 review 結論

- **擋的只剩一件**：重包 bundle（rounds.json ＋ remote-deploy.sh 都要換，manifest 重算）。
- R1、R2 建議修（各一行），R3、R4 可選。
- D2 由我撤回。D3–D6 已確認修好，我逐行核對過最終版。
- **不等前端，deploy review 到此關閉。** 前端凍結版交付後另開一節，只審前端。

### 界線

- 沒有連上 VM、沒有執行這支腳本、沒有改任何檔。
- R2 的 GNU 行為**未在 VM 上驗證**，只驗了「PREVIOUS 非空時會建出自指連結」這半段。
- 線上 `/etc/nginx/sites-enabled/jcv-dev.conf` 我看的是你提供的 `vm-baseline.txt` 快照，
  不是當下的線上檔；腳本的 48 行 `cmp -s` 會在覆寫前自己再確認一次。

---

# 第五節：前端凍結版審查（controller.html／projection.html）

審的是凍結版，不是先前的 stub：

```
controller.html  stub f87083bf… → 現行 7db6e4dd…
projection.html  stub 9f85462d… → 現行 3f69e185…
```

方法：把兩個前端的判斷式原樣抽出來，接真的 server（動態埠、`mktemp -d` 沙箱）跑完整五輪。
沒有改任何檔。

---

## 第二節的五個 P0 全部修好了，我逐一驗過

**controller 真的能從頭走到尾。** 照它自己的判斷式跑 ready → 五輪 → 揭曉：

```
開場        phase=ready     canPublish=true   choiceBox顯示  roundLabel "1 / 5"
R1 選好消息  choiceNote = "通路回報試用人數增加，部分門市開始追加展"…   ← 老師看得到全文
R1 publish  phase=news      settleBox顯示     settle可按
R1 settle   phase=settled   canPublish=true   ← 下一輪可以發
…
R5 settle   phase=settled   round=5           revealBox顯示=true
reveal      phase=revealed  全部按鈕收起
history 5 筆，首筆含 factors:["轉"] 與 settlementPrice:8
```

- **P0-1（publish 永遠 disabled）已修**：改用 `['ready','settled'].includes(s.phase)`，不再找不存在的 `'idle'`。
- **P0-2（動作後 400）已修**：`unpack(p){state=p.state||p}` 同時吃 public 與 control 兩種形狀，
  `state.revision` 不會再變 undefined。五輪連續動作沒有出現一次 400。
- **P0-3（老師盲選）已修**：`poll()` 改打 `/api/pen-game/control`，`#choiceNote` 會印
  `esc(selected)` 加因子標籤。`options[s.round]` 的索引與 server 的 `rounds.rounds[state.round]` 對齊，
  五輪抓到的都是正確那一則。
- **P0-4（揭曉畫面不出現）已修**：改用 `'revealed'`，實測標題為「原來，另一則消息是這樣」。
- **P0-5（不顯示消息）已修**：news／settled 走 `published.at(-1)`，揭曉走 `revealedRounds`。
  實測揭曉表 **15 個 cell（5 輪 × 3 欄）**，五輪的未公布訊息與因子標籤**全部在內**。

另外驗過：`esc()` 抽出來實跑，`<img src=x onerror=alert(1)>` 正確轉成 `&lt;img …&gt;`，
`& " '` 三個也都對；訊息與因子都有經過它。controller 的「已結算輪次」現在讀的是
`controlState.state.history`（有這個欄位），因子與結算價都印得出來。

---

## 實際問題

### F1　投影規則頁有一個簡體字

`projection.html` 規則第 1 頁：

> 每**轮**只選一個動作；手上最多一單位，不借股票來賣。

`轮` 應為 `輪`。全檔掃描：projection 1 個、controller 0 個。
這頁會投在牆上給學員看，一個字的修正。

### F2　controller 的輪次標示在 news 階段差一輪

`$('#round').textContent = Math.min(s.round+1,5) + ' / 5'`。實測：

| 當下 | 實際輪次 | 面板顯示 |
|---|---|---|
| R1 news（第 1 輪消息剛公布） | 1 | **2 / 5** |
| R2 news | 2 | **3 / 5** |
| R4 news | 4 | **5 / 5** |
| R5 news | 5 | 5 / 5（被 `Math.min` 封頂，剛好對） |

`settled` 顯示「下一輪」說得通，但 **`news` 階段那一輪正在進行中**，
老師照面板報「現在第二輪」就報錯了。建議 news 用 `s.round`、其餘用 `s.round+1`。

### F3　「已結算輪次」會列出還沒結算的那一輪

controller 的 `#history` 直接印 `s.history` 全部，而 `history` 在 **publish 時就 push 了**，
`settlementPrice` 要 settle 才補上。`esc(undefined)` 會變空字串，所以 news 階段那一列長這樣：

```
第3輪　好消息　轉　　 元        ← 價格是空的，而區塊標題寫「已結算輪次」
```

每一輪都會出現一次。把未結算那筆濾掉，或標成「進行中」。

### F4　投影在揭曉時價格列仍寫「本輪結算價格」

實測 `revealed` 階段：`10 元／本輪結算價格`。
揭曉頁已經不屬於任何一輪，這行要嘛改成「收盤價」，要嘛在揭曉時隱藏。
本身很小，但**揭曉是全場最後一張、也是最可能被拍照的一張**。

### F5　免責聲明只出現在規則第 2 頁

`rounds.json` 的 disclaimer 寫得完整（「全為虛構教學情境…不影射真實公司或證券」），
但投影只在**規則第 2 頁**放了縮寫版「全為虛構教學情境。」（`.small`）。

兩個後果：老師如果沒翻到第 2 頁就開場，全場不會出現免責；
而揭曉頁——十則虛構公司消息同時攤開、最像真新聞的那一張——**完全沒有**。
建議揭曉頁也帶一行。

### F6（操作面）　規則頁只在 ready 階段存在，開場後回不去

`rules()` 只在 `phase==='ready'` 渲染。第 1 輪消息一發，投影就再也顯示不了規則，
除非 `reset`（會清掉整場）。學員中途問「觀望要不要扣格」時，台上沒有畫面可以調回。
不一定要改，但主持稿要知道——規則得用嘴巴重述。

---

## 量過但沒問題的（免得之後再被問）

**揭曉版面在 1280×720 放得下。** 用真的十則訊息算：

```
訊息欄寬 ≈ 552px，字級 clamp(17px,1.65vw,24px) → 1280 時 21.1px → 每行約 26 字
十則訊息最長 25 字（R5 good），最短 20 字 → 每列 1 行
表格 6 列（表頭＋5 輪）≈ 316px
header/padding/summary/progress/gap ≈ 215px
合計 ≈ 531px  vs 可視 720px
```

`body.revealed` 有專門把 h1 縮到 32px、price 縮到 38px、gap 縮到 10px，
是有為這一頁設計過的。

**但餘裕是靠字數卡著的**：`.reveal .tags{float:right}` 會吃掉第一行約 2 字的寬度，
所以 24–25 字的那兩則（R2 good、R5 good）實際會折成兩行。
每列多一行 ≈ +31px，五列 +150px，仍在 720 內。
**結論：現在安全，但文案別再加長**——每則超過約 26 字就開始吃餘裕。

其他確認：ready 階段 `published` 是空陣列，而 `published.at(-1)` 只在 news/settled 分支用到，
不會炸；五個階段跑下來沒有任何例外；`fetch` 帶 `cache:'no-store'`；
規則頁按鈕雖然每次 render 都重新 `addEventListener`，但 `innerHTML` 會先把舊按鈕整個換掉，
不會累積監聽器。

---

## 這一節的界線

- **沒有開瀏覽器**。我是把兩個前端的判斷式與模板原樣抽出來，接真 server 的實際 payload 執行，
  所以「顯示什麼字」「有沒有例外」「幾個 cell」是實測；
  **「看起來如何」仍未驗**——字級、對比、實際換行、平板觸控都要截圖或真機。
- F5 的版面數字是依 CSS 與真實字串**算**出來的，不是量出來的；
  結論是「放得下」，但要確定請在 1280×720 截一張。
- 沒有改任何檔、沒有 commit／push、沒有部署。
- 本節只審前端兩個檔；server.mjs／rounds.json 見第二、三節，部署見第四節（已關閉）。

---

# 第六節：symlink 事故修法 ＋ 前端修正收尾

## 一、entry-point guard 事故：修法正確，我用對照組驗過

原本：`path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)`。
systemd 跑的是 `/opt/pen-game/current/server.mjs`（symlink），
但 Node 預設會把模組路徑走 realpath，所以 `import.meta.url` 是
`/opt/pen-game/releases/<hash>/server.mjs`。**兩邊不相等 → 不進 listen → 直接結束。**

我在真實 symlink 佈局下跑了修正版與修正前兩組：

```
沙箱 current -> <sandbox>/releases/abc123
指令：node $BASE/current/server.mjs        （與 systemd ExecStart 同形）

fixed（fs.realpathSync）   端口有在聽：是   process 還活著：是   log：pen-game server listening on …
修正前（path.resolve）     端口有在聽：否   process 還活著：否   log：（空）   exit code：0
```

**對照組完整重現了事故**，所以修法不是「看起來對」，是量得出差別。

### 但這個事故還有一半沒被關掉

**失敗時 exit code 是 0。** 而 `pen-game.service` 是 `Restart=on-failure`——
**exit 0 不算 failure，systemd 不會重啟、不會告警**，狀態只是 `inactive (dead)`。
也就是說「行程結束了但沒有在聽」這一整類問題，systemd 這一層永遠看不到。

建議兩條，任一即可：
- `Restart=always`（至少會持續重啟，現場看得到不對勁）；
- 或在 unit 加 `Type=notify` 之外的簡單做法：讓健康檢查成為部署的必經關卡（已有，見下）。

**另外要講的是：抓到這次事故的正是第三節 D3 要求補的健康檢查。**
`nginx -t`、`systemd-analyze verify` 全部 PASS，唯一發現問題的是「真的去打一次」。

### 一個仍未關的缺口（與這次事故直接相關）

腳本第 46 行的 loopback curl **沒有回滾分支**：

```bash
curl -fsS http://127.0.0.1:8793/api/pen-game/state > replay-state.json
```

失敗時 `set -e` 直接中止，而此時 `current` 已指向新 release、service 也已 enable。
**這次事故就是停在這一步**（路由還沒裝，所以沒有「路由要回滾」，但 symlink 與 service 留在新版）。
55–63 行的路由檢查有完整回滾，第 46 行應該比照辦理。

### symlink regression 測試：目前還不存在

我查過：`server.test.mjs` mtime 11:04 未變動，
`symlink` / `child_process` / `spawn` 三個關鍵字在裡面出現 **0 次**，
`game-live/` 底下也沒有第二支測試檔。

**所以「第二次部署會 replay 此測試」目前沒有東西可以 replay。**
測試本身不難寫——我上面那組沙箱就是它的形狀：
建 `releases/<x>/` ＋ `current` symlink → `spawn` `node current/server.mjs` →
**從行程外**打一次 HTTP 確認有在聽。
關鍵是要**留對照組**：把判斷式換回 `path.resolve` 必須變紅，否則那支測試沒有牙。

---

## 二、前端六條逐一複驗（對現行 hash）

檔案在我審查期間仍在變動，所以先釘版本：

```
controller.html  38ddf734c57eed5e  11:18:03
projection.html  20c8d6c4dfa8d4a9  11:18:03
server.mjs       e7b9834000dd195f  11:17:03
```

（F3 我報的時候 controller 是 `7db6e4dd`，當時確實沒有 filter；
`38ddf734` 才加上。不是我看錯，是檔案在中途換了版。）

| | 狀態 | 依據 |
|---|---|---|
| F1 簡體字「轮」 | **已修** | 全檔簡體字掃描：0 |
| F2 輪次差一 | **已修** | `(phase==='news'\|\|phase==='revealed') ? s.round : Math.min(s.round+1,5)` |
| F3 列出未結算輪次 | **已修** | `.filter(x=>x.settlementPrice!==undefined)` |
| F4 揭曉仍寫「本輪結算價格」 | **程式已改，但被 CSS 蓋掉**（見下） | `phase==='revealed'?'收盤價':…` |
| F5 免責只在規則頁 | **已修，但揭曉頁反而看不到**（見下） | header eyebrow 加了 `<span class="caption">｜虛構情境</span>` |
| F6 規則只在 ready | **已解**（免加功能） | 每個 news 頁都印「買、賣各扣一格；觀望不扣。每人最多四次動作。」截圖可見 |

---

## 三、新發現（現行版本，實際問題）

### N1　`body.revealed .caption{display:none}` 把免責聲明一起關掉了

`.caption` 這個 class 同時掛在兩個地方：

```html
<div class="eyebrow">股市小劇場 · 一支筆 <span class="caption">｜虛構情境</span></div>
…
<div id="priceCaption" class="caption">目前交易價格</div>
```

而揭曉頁為了省高度加了：

```css
body.revealed .caption{display:none}
```

**這條規則的目的是藏掉價格說明，結果連免責聲明一起藏掉。**
截圖可以直接對照：

- `projection-news.png` 的 header：`股市小劇場 · 一支筆 ｜虛構情境`
- `projection-revealed.png` 的 header：`股市小劇場 · 一支筆`（**沒有虛構情境**）

問題在於，揭曉頁正是**十則虛構公司消息同時攤開**、而且最可能被學員拍照外流的那一張——
**唯獨那一張沒有免責。** 這跟我 F5 原本擔心的是同一件事，只是換了位置出現。

順帶，F4 的修法（`revealed → '收盤價'`）因為同一條 CSS 而**不會顯示**，等於白改。

**一行可修**：把 `body.revealed .caption` 縮成 `body.revealed #priceCaption`。
高度帳也還付得起——745→720 主要是靠 `body.revealed main{padding:22px}`
（上下各省 16px，共 32px），只要 25px 就夠，不需要再靠藏 caption 來湊。

### N2　揭曉 720px 的截圖還不存在，`.tmp` 裡只有 745 那張

```
projection-ready.png      1280x720   11:18:23
projection-news.png       1280x720   11:18:30
projection-revealed.png   1280x745   11:15:15   ← 修 padding 之前那張
controller-ready.png      1024x1099  11:18:23
```

揭曉那張的 mtime **早於** 11:18 的修正，尺寸也還是 745。
`padding:22px` 的算術我核過（745−32＝713，過關），
但**「已驗 720」目前沒有對應的截圖收據**。補一張 1280×720 的揭曉圖即可收尾。

### N3（觀察，非缺陷）　R5 那列會折成兩行，而它就是 745 的來源

揭曉截圖裡只有第 5 輪的「新一期財報公布：營收創新高，每股獲利也比去年增加。」
折到第二行（「加。」單獨一行），其餘九則都是一行。
這和我第五節算的一致：`.reveal .tags{float:right}` 吃掉第一行約 2 字，
24–25 字的那則就會折。**那一行就是超出的 25px。**
現在靠 padding 吸收掉了，但文案只要再長一點就會有第二列跟著折。

---

## 四、用眼睛看過的截圖

- **`projection-news.png`**：消息字級很大、因子標籤（缺）在右上、
  「現在決定：買／賣／觀望。買賣者在紙卡記下 8 元。」與扣格規則都在，進度點 2/5 正確。
  下方約有 200px 留白（`#progress` 在 `<footer>` 裡，不是 `main` 的直接子元素，
  所以 `margin-top:auto` 推不到底）。**不影響閱讀，不列為缺陷。**
- **`projection-revealed.png`**：三欄對照清楚，十則訊息與因子標籤都讀得出來，
  每列左側有輪次與結算價。內容層面沒有錯誤。問題只有 N1 的免責與 N2 的高度收據。
- **`controller-ready.png`**（1024×1099，平板直立）：另計，見下。

---

## 五、部署與前端的結論

- symlink 修法**正確且經對照組驗證**；但 `Restart=on-failure` 對 exit 0 無效這一半仍開著。
- symlink regression **尚未存在**，「第二次部署會 replay」目前沒有標的。
- 前端 F1–F6 **五條已修**，F4 被 CSS 蓋掉屬於 N1 的一部分。
- **建議落地前必修：N1（一行）。** N2 補一張截圖即可。
- 其餘（`sleep 1`、`service.env` 不在 manifest、第 46 行無回滾）維持先前建議。

### 界線

- 我沒有連 VM、沒有跑部署、沒有改任何檔。
- symlink 對照組是在**本機沙箱**用同形指令重現，不是在 VM 上；
  VM 上的 realpath 行為與本機一致的前提未另外驗證。
- N2 只指出截圖不存在，**沒有斷言 720 不成立**——算術是過的。
- 私人講稿的同 Artifact 更新我已接手，**等 root 明確通知 build 凍結才發布，現在不發。**

---

# 第七節：免控制碼版審查（server.mjs ／ controller.html）

版本：`server.mjs 1e0269d6`（11:22）、`controller.html 2f7ee2fb`（11:23）、
`server.test.mjs dc31c14e`（11:22）。`projection.html 20c8d6c4` 未變。

**控制碼規則已由使用者裁定移除，我不回加、不重提。** 下面只審實作與可查證的事實。

---

## 一、免登入改得乾淨

- `createPenGameServer({stateFile,roundsFile})`——`token` 參數與 `authorized()` 整個移除，
  `/control` 與 `/action` 都不再有 gate。
- `controller.html` 殘留檢查：`token` 0、`Bearer` 0、`Authorization` 0、
  `sessionStorage` 0、「控制碼」0。**輸入框與儲存流程都拿乾淨了**，不是留在畫面上不用。
- 端到端實測（完全不帶任何標頭）：

```
GET /control            200   options 5 筆
五輪 publish + settle    全程 200
reveal                  200   公開端點 phase=revealed、revealedRounds 5
```

- 按鈕現在真的帶內容：`b.innerHTML = <span class="choice-factor">因子</span>
  <span class="choice-label">好消息/壞消息</span> + esc(全文)`，與「兩則全文＋右上因子」相符。
- 測試名也一起改了（`teacher control and actions work without a login or bearer token`），
  不是留著一支測不到東西的舊 401 斷言。

---

## 二、Origin 403 的根因與這次改動對不上

宣稱是「之前函式只允許 http」。**但舊版根本沒有 protocol 檢查**：

```js
// 舊
const p=new URL(origin); if(p.host!==req.headers.host) return null;
// 新
const p=new URL(origin); if(!['http:','https:'].includes(p.protocol)||p.host!==req.headers.host) return null;
```

新版是在舊版上**多加**一個白名單。多加限制只會讓更多請求被擋，
**不可能把一個 403 變成 200**。我跑了七個案例的對照：

```
案例                       舊版   新版   差異
同源 HTTPS（正式）          PASS   PASS   —
同源 HTTP                  PASS   PASS   —
同源 HTTPS 帶埠             PASS   PASS   —
異源                       403    403    —
無 Origin                  PASS   PASS   —
Host 帶埠                  403    403    —
file:// Origin             403    403    —
```

**七個案例零差異。**

### 校準：新測試對這個改動沒有鑑別力

我把 protocol 白名單還原成舊版，再跑現行測試檔：

```
tests 6  pass 6  fail 0
```

**6/6 全過。** 所以「HTTPS 同源＋異源 6/6 PASS」證明的是同源規則本身沒壞，
**不證明那個改動修好了 403**——把改動整個拿掉，同一組測試還是全綠。

### 唯一符合「只有 HTTPS 會 403」形狀的是 Host 帶埠，而它現在仍然 403

上表裡兩版都會擋的同源案例只有一個：
`Origin: https://34-80-207-76.sslip.io` 對 `Host: 34-80-207-76.sslip.io:443`。
瀏覽器的 Origin 會省略預設埠，反向代理若把埠一起轉過來就對不上——
**這正好會表現成「HTTP 好好的、HTTPS 一律 403」。**

現行 `deploy/pen-game-location.conf` 用的是 `proxy_set_header Host $host`（不含埠），
所以**目前不會踩到**。但這代表：

- 真正讓 403 消失的可能是部署那一側，不是這次的程式改動；
- 若哪天改成 `$http_host` 或前面多一層代理，**同一個 403 會原樣回來**，
  而現在的測試抓不到。

**建議（一行）**：比 `parsed.hostname` 而不是 `parsed.host`，或把預設埠正規化後再比；
並補一個 `Host: <host>:443` 的測試案例，把這個形狀釘住。

**我看不到 VM，所以不能斷言當時的 403 到底是什麼。** 我能證明的是：
這次的程式改動在七個案例上與舊版行為完全相同，而測試對它零鑑別力。

---

## 三、一個事實，不是重提規則：`/control` 現在是公開的，而它會先把答案全講完

`/api/pen-game/control` 不再有 gate，而 `controlState` 回的是 `rounds.rounds` 全部五筆。
**在第 1 輪還沒開始（round 0）時打一次，就拿到：**

```
options 5 筆，每筆含 round / settlementPrice / good / goodFactors / bad / badFactors
五輪結算價一次全露：8 → 12 → 20 → 16 → 10
第 5 輪的兩則消息也都在
```

也就是說，任何能連到那個網址的人——包含現場學員——
**在開局前就知道完整價格路徑與每一輪沒被公布的那一面**。
遊戲的前提（你只看得到老師選的那一面）在那一刻就不存在了。

使用者的裁定是「老師不必輸入控制碼」，**沒有**說學員可以預先讀到後面幾輪。
這兩件事可以同時成立，改法也不用加任何登入：

> `/control` 只回**當前輪次**的兩個選項（`rounds.rounds[state.round]`），
> 五輪全貌僅在 `phase==='revealed'` 之後才給。

老師端完全無感（他本來就只需要當下這一輪的兩則），而預讀就不成立了。
要不要做由你決定，我只是把「現在會發生什麼」量出來。

附帶一提：`location ^~ /api/pen-game/` 目前**沒有套 `limit_req`**，
雖然主設定檔裡有定義 `jcv_dev_rate` zone。

---

## 四、projection 未變，第六節的 N1 仍然開著

`projection.html` 還是 `20c8d6c4`，所以：

```css
body.revealed .caption{display:none}
```
```html
<span class="caption">｜虛構情境</span>
```

**揭曉頁的免責聲明仍然被這條規則一起關掉。** 修法一行：改成 `body.revealed #priceCaption`。

---

## 五、界線

- 沒有改任何檔、沒有 commit／push、沒有部署、沒有連 VM。
- 第二節的 Origin 對照是**本機重現兩個版本的函式**，不是在 VM 上重放當時的請求；
  當時 403 的真正成因我沒有證據，只證明了「這次改動不會造成差異」。
- 端到端是在本機以動態埠、`mktemp -d` 沙箱跑的，沒有經過 nginx。
- 第三節只陳述 `/control` 現在回什麼，不重提已被裁定的控制碼規則。
