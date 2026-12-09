# 雙卡歷史剪報遊戲：內容編輯指南（給 AI 助手與編修者）

這份說明專為「只拿到本文件與 `scenario-v2.json` 內容檔」的編輯者設計。你不需要看任何程式碼，照這份指南改好 `scenario-v2.json` 交回即可。

---

## 1. 遊戲怎麼玩與課堂順序（5 行看懂）

1. **這是開場遊戲**：整場課先玩這套「雙卡歷史剪報」互動遊戲，讓學員體驗看到消息後追價或觀望的反應。
2. **人數與分組**：約 16 人同場遊玩，**不分桌**，所有人看同一條被選中的歷史新聞時間線、各自操作自己的資金與持股。
3. **秘密主力**：開局抽出一位玩家當「主力」（有額外起始持股與現金，但遊戲過程中保密），每輪從好、壞兩張匿名剪報中挑一張給全班看。
4. **交易機制**：大家看完剪報與歷史開盤價後下單（買、賣或觀望），鎖單後以該輪開盤價全員同價成交，再以同日收盤價記帳。
5. **四因子只在揭曉後出現**：遊戲進行中絕不提股票名稱、年份、真實日期與「四因子」（轉、缺、漲、財）；全部輪次結束「揭曉」後，才一次公開公司名稱、主力身分、未選卡、真假查核、完整日 K 線與四因子判讀，接著回簡報講解四因子。

---

## 2. 能改什麼、不能改什麼

### 可以改的（都在 `scenario-v2.json` 裡面）
- **基本設定（`settings`）**：玩家起始現金、主力起始張數與現金、每輪下單倒數秒數。
- **介面文字（`text`）**：網頁標題、說明文字、階段名稱、按鈕文字、排行榜與揭曉圖解說明。
- **遊戲輪數與卡片（`rounds`）**：支援 **3 到 10 輪**（原本為 10 輪），可修改卡片文案、替換新聞、增減輪次。
- **政策與說明欄位**：`pricePolicy`、`corporateActionPolicy`、`costPolicy`、`revealBridge`（`rulesIntro`、`truthPolicy` 僅作內容檔案紀錄，遊戲畫面不顯示）。

### 不能改的（留在程式裡，或由系統鎖定）
- **留在程式裡的介面項目**（不能透過內容檔修改）：
  1. 伺服器回傳的錯誤訊息（例如「暱稱不合規」、「持股不足」、「目前不能下單」等）。
  2. 「重新開局」四個字的確認對話框與輸入驗證邏輯。
  3. 玩家畫面的單輪成交回條（`本輪買進／賣出：申請 X 股，成交 Y 股……`）與金額／股數單位格式（元、股、張）。
  4. 圖表與 QR code 的無障礙標籤（`aria-label`）。
- **不可動到的檔案與結構**：
  - 歷史股價檔 `ohlc-2615-v2.json`（程式有 SHA-256 指紋檢查，**絕對不能手改**）。
  - 本檔（`scenario-v2.json`）的 `schema` 必須維持 `"stock-game-branches/2"`，每張張數換算固定為 `1000` 股（`sharesPerLot`）。
  - 網址路徑、API 格式、登入驗證與存檔格式不透過內容檔修改。

---

## 3. 每個欄位說明、範例與限制

> **關於 `_說明` 鍵**：檔案中所有以底線 `_` 開頭的鍵（例如 `_說明`）都是給人看的中文備註，程式會自動忽略。你可以保留或閱讀它們，但**千萬不要在 JSON 裡寫 `//` 或 `/* */` 註解**。

### A. 最外層基本欄位
| 欄位 | 意思 | 範例 | 限制 |
| :--- | :--- | :--- | :--- |
| `schema` | 資料格式版本 | `"stock-game-branches/2"` | 固定值，不可修改 |
| `id` | 題庫代號 | `"wanhai-2615-2021-twenty-cards"` | 非空字串 |
| `ticker` | 股票代號 | `"2615"` | 須與股價檔一致 |
| `name` | 公司名稱 | `"萬海"` | 非空字串；揭曉前文字不可出現此字 |
| `currency` | 幣別 | `"TWD"` | 字串 |
| `timezone` | 時區 | `"Asia/Taipei"` | 字串 |
| `initialMark` | 遊戲起始基準收盤 | `{"date": "2021-05-07", "close": 92.3}` | 必須是股價檔內交易日且早於第 1 輪所有卡片 `publishedAt`；`close` 須與股價檔相符 |
| `finalMark` | 遊戲終局評價基準收盤 | `{"date": "2021-08-09", "close": 229}` | 須為最後一輪兩張卡較晚成交日之後的下一交易日（或更晚）；`close` 須與股價檔相符 |
| `pricePolicy` | 價格規則說明 | `"盤前或盤中報導用..."` | 必填非空字串（只作說明文字，**不展開** `{輪數}` 佔位；增減輪次時若內文寫到「第十輪」請手動同步或改寫為「最後一輪」） |
| `corporateActionPolicy` | 除權息政策說明 | `"所有執行日..."` | 必填非空字串（只作說明文字，**不展開** `{輪數}` 佔位；增減輪次時若內文寫到「第十輪」請手動同步或改寫為「最後一輪」） |
| `costPolicy` | 交易成本說明 | `"教學模擬不計手續費..."` | 必填非空字串 |
| `revealBridge` | 揭曉收尾橋接句 | `"消息有真、有片面...；{輪數中文}輪好壞..."` | 選填非空字串；只可用 `{輪數}`、`{輪數中文}` |

### B. `settings`（遊戲數值設定）
| 欄位 | 意思 | 預設值 | 限制 |
| :--- | :--- | :--- | :--- |
| `playerCash` | 一般玩家起始現金（元） | `1000000` | 大於 0 的數字 |
| `mainLots` | 主力起始持股（張，1 張 = 1000 股） | `10` | 大於等於 1 的整數 |
| `mainCash` | 主力起始現金（元） | `100000` | 大於等於 0 的數字 |
| `orderSeconds` | 每輪下單倒數秒數 | `30` | 大於等於 1 的整數 |

### C. `text`（畫面文字設定）
`text` 分成五段：**`common`**、**`player`**、**`host`**、**`projection`**、**`reveal`**。
- 所有鍵都必須是非空字串，不可刪除鍵、不可新增未定義的鍵（`_` 開頭除外）。
- 會變動的數字使用 `{佔位名稱}` 表示。**每個欄位只允許使用表格列出的佔位符**，不要自己發明新的 `{...}`，也不要把「十輪」寫死，請用 `{輪數}`（顯示 `10`）或 `{輪數中文}`（顯示 `十`）。
- **揭曉前禁字規則**：`common`、`player`、`host`、`projection` 四段文字會在遊戲結束前給學員或投影看到，**絕對不可出現**：股票名稱（如「萬海」）、股票代號（如「2615」）、4 位數年份或 `YYYY-MM-DD` 日期、網址、`四因子`、以及**主力**起始張數或金額（如 `10 張`、`十張`、`10,000 股`、`100000`、`10 萬`、`十萬`；一般玩家起始現金 `playerCash` 不在此限，可於揭曉後榜單說明顯示）。

1. **`text.common`**（所有畫面共用）
   - `phases`（物件，不可用佔位）：`lobby`（`"等待加入"`）、`choose`（`"主力選卡中"`）、`order`（`"下單中"`）、`locked`（`"已鎖單"`）、`settled`（`"本輪已結算"`）、`finished`（`"已揭曉"`）
   - `statusLine`（可用 `{階段}`、`{人數}`）：`"{階段}｜{人數} 人"`
   - `roundWaiting`（無佔位）：`"等待加入"`
   - `roundProgress`（可用 `{輪次}`、`{輪數}`）：`"第 {輪次} / {輪數} 輪"`
   - `newsHeading`（無佔位）：`"本輪剪報"`
   - `intradayWarning`（無佔位）：`"⚠️ 此開盤價早於盤中消息，僅供歷史回看。"`
   - `priceBase`（可用 `{交易日}`、`{開盤價}`、`{前收盤}`）：`"下單時提供{交易日}開盤價 {開盤價} 元；上一個已知收盤 {前收盤} 元。"`
   - `priceGap`（可用 `{間隔交易日}`、`{上輪收盤}`、`{前收盤}`）：`"距上輪收盤 {間隔交易日} 個交易日：{上輪收盤} → {前收盤} 元。"`
   - `priceNote`（無佔位）：`"此價是歷史情境提示，盤中發文時開盤已過，盤後發文時次日開盤尚未發生。"`
   - `settledResult`（可用 `{交易日}`、`{開盤價}`、`{收盤價}`）：`"本輪全員同價成交：{交易日}開盤 {開盤價} 元；同日收盤記帳 {收盤價} 元。"`

2. **`text.player`**（玩家手機頁）
   - `pageTitle`、`heading`、`intro`（可用 `{輪數}`、`{輪數中文}`）
   - `joinHeading`、`nicknameLabel`、`joinButton`、`roleMain`、`rolePlayer`（無佔位）
   - `accountLine`（可用 `{暱稱}`、`{身分}`、`{現金}`、`{持股}`、`{總資產}`、`{成交次數}`）
   - `choicesHeading`、`choicesIntro`（無佔位）
   - `choiceGood`、`choiceBad`（可用 `{層級}`）
   - `actionLabel`、`actionHold`、`actionBuyQuarter`、`actionSellQuarter`、`actionBuy`、`actionSell`、`lotsLabel`、`orderHint`、`orderHelpSummary`、`orderHelpBody`、`submitButton`、`submittedReceipt`、`rejoinNotice`（無佔位）

3. **`text.host`**（老師平板主持頁）
   - `pageTitle`、`heading`（可用 `{輪數}`、`{輪數中文}`）
   - `helpHeading`、`helpBody`、`noToken`（無佔位）
   - `lobbyNeedPlayers`（可用 `{人數}`）
   - `lobbyMainDrawn`（無佔位）
   - `orderCount`（可用 `{已下單}`、`{人數}`）
   - `btnDraw`、`btnStart`、`btnLockAndSettle`、`btnLock`、`btnSettle`、`btnNext`、`btnFinish`、`btnReset`（無佔位）
   - `btnProxyGood`、`btnProxyBad`（可用 `{層級}`）
   - `lockAndSettleError`（可用 `{錯誤}`）

4. **`text.projection`**（現場投影頁）
   - `pageTitle`、`heading`、`intro`（可用 `{輪數}`、`{輪數中文}`）
   - `joinHeading`、`joinLink`（無佔位）
   - `orderCount`（可用 `{已下單}`、`{人數}`）
   - `orderSeconds`（可用 `{秒數}`）
   - `orderTimeout`（無佔位）

5. **`text.reveal`**（只在揭曉後送給前端，可提及公司名、代號、四因子與主力資源）
   - `leaderboardHeading`、`heading`、`noReplayRounds`、`mainPathHeading`、`mainPathGood`、`mainPathBad`、`mainPathNote`、`chosenBadge`、`altBadge`、`chosenTag`、`altTag`、`goodImpression`、`badImpression`、`simulationNote`、`altPublicBefore`、`altNotPublicBefore`、`mediaTimeNote`、`sourceLinkReal`、`sourceLinkSimulation`、`chartCaption`（無佔位）
   - `rankRow`（可用 `{名次}`、`{暱稱}`、`{期末資產}`、`{報酬率}`、`{起始資產}`、`{持股}`）
   - `rankingNote`（可用 `{輪數}`、`{輪數中文}`、`{主力張數}`、`{主力現金}`、`{玩家現金}`）
   - `summary`（可用 `{公司名}`、`{代號}`、`{主力暱稱}`、`{輪數}`、`{輪數中文}`、`{終值日}`、`{終值收盤}`）
   - `replayRounds`（可用 `{輪次清單}`）
   - `mainPathRound`（可用 `{輪次}`）
   - `roundHeadingGood`、`roundHeadingBad`（可用 `{輪次}`、`{標題}`）
   - `factorReadPrefix`（可用 `{判讀}`）
   - `cardDetailLine`（可用 `{選取標籤}`、`{印象}`、`{標題}`、`{類別}`、`{四因子}`、`{時點說明}`、`{發布時間}`、`{查核}`、`{開盤價}`、`{收盤價}`）
   - `defaultBridge`（可用 `{輪數}`、`{輪數中文}`）
   - `chartPeriod`（可用 `{開始日}`、`{結束日}`、`{交易日數}`）
   - `selectedDatesHeading`（可用 `{輪數}`、`{輪數中文}`）
   - `selectedDateItem`（可用 `{輪次}`、`{發布日}`、`{標題}`、`{成交日}`、`{開盤價}`、`{收盤價}`）
   - `priceDetailSummary`（可用 `{交易日數}`）
   - `priceDetailRow`（可用 `{日期}`、`{開盤價}`、`{最高價}`、`{最低價}`、`{收盤價}`、`{成交股數}`）

### D. `rounds`（每輪兩張卡片）
`rounds` 是一個長度 **3 到 10** 的陣列。每個元素包含 `id` 與 `cards: { good: {...}, bad: {...} }`。每張卡欄位如下：
- `id`：全場唯一的識別碼（如 `"r1-good"`）。
- `direction`：好卡填 `"good"`，壞卡填 `"bad"`。
- `levelLabel`：選卡時給主力看的匿名標籤（如 `"公司・偏好"`、`"產業・偏壞"`），格式可自由編寫，只要求非空且不觸犯揭曉前禁字規則（不必與 `category` 完全同字）。
- `playHeadline`：卡面標題（給全班看）。**揭曉前可見，遵守禁字規則**。
- `playBody`：卡面內文（給全班看）。**揭曉前可見，遵守禁字規則**（注意：不可寫西元年份或 `YYYY-MM-DD`，也不可以出現股票名稱／代號／網址／四因子／主力資源）。
- `category`：分類，例 `"公司"`、`"產業"`、`"籌碼"`、`"價量"`、`"傳聞"`。
- `truthStatus`：**必填**。例如 `"真"`、`"片面"`、`"真但片面"`、`"真但影響未明"`、`"假"`。
- `factorTag`：**必填**。只能是以下 9 個值之一：`"轉"`、`"缺"`、`"漲"`、`"財"`、`"轉？"`、`"缺？"`、`"漲？"`、`"財？"`、`"非四因子"`。
- `factors`：選填陣列。僅在有實證對應時填寫（元素限用 `"轉"`、`"缺"`、`"漲"`、`"財"`，不可重複）；沒有對應可省略。
- `factorRead`：**必填**。揭曉時顯示的四因子判讀說明。
- `publishedAt`：**必填**。媒體原發文時間，必須是台灣時區 `+08:00` 結尾的 ISO 時間（例 `"2021-05-11T19:32:00+08:00"`），且日期必須是股價檔裡的真實交易日。
  - 若時間在 `13:30`（含）之後，為盤後消息：`reference` 取當日收盤，`execution` 取**下一個交易日**開／收盤。
  - 若時間在 `13:30` 之前，為盤前或盤中消息：`reference` 取**前一個交易日**收盤，`execution` 取**當日**開／收盤。
- `sourceUrl`：**必填**。必須是合法的 `https://...` 真實新聞或公告網址。
- `sourceType`：**必填**。來源說明（例 `"中央社當時報導"`）。
- `sourceHeadline`：當時原始新聞標題（供紀錄與揭曉對照）。
- `verificationResult`：**必填**。事後查核說明。若裡面有寫到「`開 X、收 Y`」（例如 `開 93.80、收 88.90`），`X` 與 `Y` **必須等於該卡 `execution.open` 與 `execution.close`**，否則檢查會報錯。
- `reference`：`{"date": "YYYY-MM-DD", "close": 數字}`（必須與股價檔完全一致）。
- `execution`：`{"date": "YYYY-MM-DD", "open": 數字, "close": 數字}`（必須與股價檔完全一致；且同一輪 `good.execution.date` 與 `bad.execution.date` **不能同一天**）。
- **假卡特別規定（當 `truthStatus === "假"` 時，三項缺一不可）**：
  1. `playHeadline` 或 `playBody` 必須包含 **`未經查證`**。
  2. `sourceType` 必須包含 **`課堂模擬`**。
  3. `verificationResult` 必須包含 **`課堂加工`**。

---

## 4. 常見修改步驟

### 改一張卡（文案或換新聞）
- **只改卡面文字／查核**：改 `playHeadline`、`playBody`、`levelLabel`、`factorTag`、`factorRead`、`verificationResult` 等，確認揭曉前欄位沒觸犯禁字規則；若改了 `verificationResult` 中的 `開 X、收 Y`，須與該卡 `execution` 一致。
- **換一篇新日期的新聞**：改 `publishedAt`（須為股價檔範圍 `2020-09-25` 至 `2021-08-09` 內的交易日，且 `execution.date` 須嚴格晚於上一輪兩張卡的 `execution.date`、嚴格早於下一輪兩張卡的 `publishedAt` 對應成交日，且同輪好壞卡不可落在同一成交日）。若你手邊沒有 `ohlc-2615-v2.json` 的股價數字，請寫好 `publishedAt` 後通知維運／助教執行 `--fill-prices` 自動補齊 `reference` 與 `execution`（若自己修改了 `verificationResult` 裡的開收盤，也要同步對齊）。

### 刪一輪
1. 從 `rounds` 陣列移除那一輪的整個 `{ "id": ..., "cards": ... }` 物件（剩餘輪數須維持 **3–10 輪**）。各輪物件的 `id`（如 `"r1"`、`"new-A"`）與卡片 `id` 只需保持唯一，**不需重新編號**；`pricePolicy` 中如「R4 壞卡」等文字若有引用原卡片可維持或改為對應描述。
2. **檢查首尾基準與政策文字**：
   - 若刪的是第 1 輪，確認 `initialMark.date` 仍早於新的第 1 輪所有卡片 `publishedAt`（原本 `2021-05-07` 早於之後所有卡，通常仍符合）。
   - 若刪的是最後一輪，確認 `finalMark` 仍等於或晚於新的最後一輪較晚 `execution.date` 的下一交易日（原本 `2021-08-09` 晚於前面所有輪次，通常仍符合；若想把終局日提早到新最後一輪後一天，需一併更新 `finalMark` 為該交易日與其收盤價）。
   - `pricePolicy` 與 `corporateActionPolicy` 不會展開 `{輪數}`，若裡面寫死「第十輪」，請一併手動改成對應輪數或「最後一輪」。
3. 確認 `text` 中沒有寫死原本輪數（保留 `{輪數}`／`{輪數中文}` 佔位即可自動變成「九輪」或「七輪」）。若需要重新產生 repo 裡的備課教材網頁（`update-prep-929-route.mjs`），請注意該備課腳本目前假設 10 輪與 `r4` 壞卡。

### 加一輪
1. 在 `rounds` 適當位置插入一個含 `id` 與 `cards.good`、`cards.bad` 的新輪物件（總輪數不可超過 **10 輪**）。
2. 確認新卡片 `id` 沒有跟其他輪重複。
3. 確認時間順序單調遞增：新一輪兩張卡的 `publishedAt` 與 `execution.date` 都必須嚴格晚於上一輪兩張卡的 `execution.date`，且早於下一輪兩張卡（若加在最後，其 `execution.date` 之後在股價檔內還要至少有一個交易日，且 `finalMark.date` 不得早於該下一交易日）。
4. 同一輪 `good` 與 `bad` 的 `execution.date` 不可相同。

### 改資金、張數或倒數秒數
- 直接改 `settings.playerCash`、`settings.mainLots`、`settings.mainCash`、`settings.orderSeconds`。
- 注意：如果你改了 `mainLots` 或 `mainCash`（例如改成主力 `5` 張、`200000` 元），記得確認揭曉前文字（卡片與 `text.common`/`player`/`host`/`projection`）沒有不小心寫到新的**主力**張數或金額。

### 改畫面說明文字
- 到 `text` 對應段落修改字串即可，保留原本需要的 `{...}` 佔位符，不要加進「禁字」。

---

## 5. 主力路徑是現場選出來的，不用填

遊戲沒有預設劇本路線。每輪開打時，由現場抽中的「主力」玩家在手機上二選一（或老師平板代理選卡），系統會即時記錄實際走過的路徑並在終局畫出紅線與對照虛線。內容檔只要把每一輪的 `good` 與 `bad` 兩張卡寫好即可，**不需要也不應該**填寫任何「主力必選哪一張」的欄位。

---

## 6. 交件方式

- 修改完成後，請直接回傳**完整、合法的 JSON 全文**（可存成 `scenario-v2.json`）。
- **禁止使用省略號**（如 `...`、`// 其餘略`）。
- **禁止加入 JSON 註解**（`//` 或 `/* */`），所有中文說明請放在 `_說明` 鍵裡。
- 建議使用 2 格空白縮排、UTF-8 編碼、結尾保留一個換行。

---

## 7. 檢查指令

若你在擁有本 repo 的環境工作，交件前可執行以下指令（純 Node 內建模組即可執行，不需 `node_modules`）：

- 檢查預設內容檔（含格式、寫作檢查、禁字、假卡規定與全路徑模擬）：
  `npm run check:game`
- 檢查其他路徑的內容檔（例如下載回來的修改檔）：
  `npm run check:game -- /路徑/到/你的-scenario-v2.json`
- 依 `publishedAt` 自動從股價檔重算 `reference`、`execution` 與兩個 mark 的收盤價並寫回（日期不對會停下報錯，不會猜測）：
  `npm run check:game -- --fill-prices`
- 用暫存資料與隨機本機埠開一場預覽（不影響正式機 8793–8798 埠）：
  `npm run check:game -- --preview`

> 若你是一般對話介面裡的 AI（沒有終端機或跑不了指令），請依本指南檢查後直接交回完整 JSON，由我們在 repo 內跑 `npm run check:game` 驗收。

---

## 8. 改完內容要「重新開局」才算數

- 伺服器只在**啟動時**讀取一次 `scenario-v2.json`。更換新版內容檔後，必須重啟遊戲服務，並在主持控制台執行「**重新開局**」，新輪數、新文字與新資金設定才會套用到新一局。
- 如果重啟時舊的存檔（state 檔）和新的內容檔對不上（例如原本玩到第 9 輪，新版內容改成 7 輪，或舊存檔選過的卡片 `id` 已不存在），系統會自動把舊存檔改名成 `<原檔名>.stale-<時間>` 保留在原目錄、記錄一行提示，並自動開啟全新的大廳，不會刪掉舊紀錄也不會啟動失敗。

---

## 9. 誠實規則（內容編修紅線）

1. **不可編造新聞、網址與股價**：每張真實或片面卡都必須對應真實發布過的新聞與可查證的 `https://` 網址；股價數字必須來自封存的真實交易日線，不能手改或猜測。
2. **查不到就寫查不到**：對報導細節或後續影響無法從公開資料確認時，在 `verificationResult` 與 `factorRead` 坦白寫明待查或未證實，不可腦補不存在的財報或法說數據。
3. **不可說某則消息「造成」漲跌**：歷史價量反映的是整體市場交易，不同輪次的分支甚至是不同歷史日期的片段。`playBody`、`verificationResult` 與 `factorRead` 只能呈現事實查核與訊號分類，**不可寫成「因為這則消息所以隔天大漲／大跌」**的因果歸因。
