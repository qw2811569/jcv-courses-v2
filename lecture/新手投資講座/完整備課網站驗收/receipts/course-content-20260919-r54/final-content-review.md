# R54 內容終審（Claude · read-only）

2026-09-19 · Opus 5 · **本回合零寫入：沒有 commit／push／子代理，沒有發布 Artifact，沒有碰 VM，沒有改任何來源檔。**

## 結論

**BLOCKER-1 成立，已由 Codex 修掉並重建；發布仍 HOLD，等你放行。**

我在讀主稿 game 與三把尺逐步卡的最終 diff 時，發現第 8 個表面 `assets/pen-game-resources.json` 的前導段還留著 R54 要刪的死宣稱。你同一時間獨立確認同一項，指示列阻擋、我保持只讀、Codex 修 source 再給新 SHA。Codex 已交付，我做完只讀複驗：**十個表面全乾淨、新來源與新凍結 SHA 逐字元相符、四支 gate 全綠、公開 payload 位元不受影響。**

技術上已無阻擋。但你明講「先不要發布任何 Artifact 或 VM」，**撤回授權是你的決定不是我的**，所以我停在這裡等你一句話。

---

## BLOCKER-1（已解決）｜死宣稱活在沒有人看的第 8 個表面

### 它是什麼

`assets/pen-game-resources.json` 的 `game` 欄位前導段，修前原文：

> 起始持倉（印在投影上，讓他們看到我不是無限對手方）：主力4張卡／600點；每桌2張卡／400點。全場永遠12張卡、2,200點。我的卡買滿12張就沒得買，600點花完就不能再買；**沒貨那一輪要當場說「我沒貨了，你想買也買不到」**。

這是一句**主持人要照著唸出口的台詞**，而 R54 的 3^12 全枚舉（531,441 條路徑、`denied_paths === 0`、`minCash === 120`）已經證明那個情節在這份腳本裡**不可達**。所以它不是語氣問題，是叫老師在課堂上說一件在本場規則下永遠不會發生的事。

### 為什麼躲過了 R54 的整輪檢查

`sync-current-prep-game.mjs` 只重寫 `#pen-game-ops` 那個 `<details>` 附錄（`game` 欄位 offset 3885 之後）；出事的那段在 offset 2601，**在附錄上游，手工維護、沒有任何腳本會重生它**。

結果是矛盾被關進同一張卡裡：附錄那一段（從教案同步過來、已修好）寫「本場三輪已備足卡和點數，不比舉手快慢」，往上 1,300 bytes 的前導段同時寫「我沒貨了，你想買也買不到」。主持人在同一個 15 分鐘裡會讀到兩句互相打臉的指示。

而 `check-pen-market-game.mjs` 從頭到尾只開四個檔（教案 md、投影 html、archive 舊教案、`課堂主稿.json`）——`grep -c pen-game-resources check-pen-market-game.mjs` = **0**。**一個從來沒被打開的檔，不可能被斷言到。**

這就是鐵律 11 的 SURFACES 欄沒填全：上一輪 implementation-review 報「教案 0 處、投影 0 處、主稿 stageHtml 0 處」，三個數字都是真的，但表面清單本身少了一個，所以「class 已關」是假的。

### 消費者鏈（為什麼公開教材沒事）

`assets/pen-game-resources.json` → `build-course-materials.mjs:19` → 只渲染進 `private.html` → 寫出 `奎叔完整備課-2026-09-15.html`。同一支腳本產出的 `source-manifest.json` 自己寫了 audience：*"private game operations and browser notes are separately rendered only in the private page"*。

`分享教材/` 的 12 個公開檔走的是 `課堂主稿.json` 另一條路，而主稿 9 個 needle 全部歸零。**修前修後我各量一次 VM payload 的 12 個 sha256，兩次完全相同**（`after-class.html` 6a008682…、`pen-market-game.html` 627bad8e…、其餘 10 檔與 live R53 位元相同）——這不是推論，是量出來的：那個檔真的流不到公開頁。

### Codex 的修法（我複驗過）

新的前導段：

> 起始持倉：主力4張卡／600點；每桌2張卡／400點。全場永遠12張卡、2,200點。本場三輪已備足卡和點數，不比舉手快慢。先聽報價，每桌正式表態一次；成交後才記持倉增減。

方向對：拿掉不可達的缺貨情節，把「正式手勢≠已成交」的順序補進同一句，而且沒有把 600／2,200／4張 這些算術數字動掉。

### 複驗證據（全部只讀）

| 項目 | 結果 |
|---|---|
| 9 needle × 10 表面重掃 | **0 命中**（教案／投影／主稿／resources／備課頁／after-class／pen-market-game ×2／classroom／course-hub） |
| 新來源凍結 | 2,260,140 bytes · `5d1fe754…b791c5b` — 與更新後 brief **逐字元相符** |
| `check-pen-market-game.mjs` | PASS (rc=0) |
| `sync-current-prep-game.mjs`（check 模式，來源平價） | `{"ok":true,"mode":"check"}` |
| `sync-pen-projection.mjs`（check 模式） | `{"ok":true}` |
| `check-valuation-units.mjs` | PASS (rc=0) |
| VM 12 檔 payload hash | 修前＝修後，**公開面零影響** |

---

## 仍然開著的洞（不擋發布，但別當它關了）

**那一句可以明天被寫回去，不會有任何東西響。**

死宣稱刪掉了，但 `assets/pen-game-resources.json` 依然**不在任何 gate 的讀取清單裡**。`check-pen-market-game.mjs` 開的還是原本那四個檔。按鐵律 11「每關一個 class 留一支 `check:*` gate」，這個 class 現在是「這一次清乾淨了」，不是「關起來了」。

建議（我沒有做，超出只讀）：把 `assets/pen-game-resources.json` 的 `game` 與 `projection` 兩欄加進 `check-pen-market-game.mjs` 既有的字串契約掃描，然後用「把舊句子貼回去」當 mutation 驗它真的會紅。

誠實邊界：上面「gate 讀不到那個檔」是**語法型證據**（`grep -c` = 0，一個沒被 `readFileSync` 的檔無從斷言），**不是 mutation 實證**——我沒有把死宣稱寫回去跑一次，因為你要我保持只讀。要當成 tooth 證據的話，這一步得由 Codex 補。

---

## Codex 兩項修正：我的裁決

### 1 · 「docs/self-media 沒有版控」——我錯了，撤回

上一輪我寫「`/docs/self-media/` 在 `.gitignore:81`，這 4 個檔完全不受版控」，並且拿它當「禁止 commit 自動成立」的驗收理由。**這是錯的。**

`git -C docs/self-media rev-parse --show-toplevel` → `/Users/chenkuichen/app/test/docs/self-media`。它是**獨立的 git repo**。主 repo 忽略一個路徑，跟那個路徑沒有版控，是兩回事——我把前者讀成了後者。本輪所有 diff 都是用 `git -C docs/self-media diff` 實讀出來的，不是靠檔案時間戳猜的。Codex 抓對了，這條不辯。

### 2 · 「正式手勢＝成交紀錄」不精確——同意，而且我原本的寫法更糟

我上一輪寫的是「手勢一亮就是成交紀錄」。Codex 指出同向與觀望本來就無成交，所以**正式手勢是決定，成交才改持倉**。

同意，而且我要把話講得比 Codex 更重一點：我那句話會直接教錯。整場遊戲的唯一結論是「看我的持倉增加還是減少」；如果學員把「比了手勢」當成「持倉動了」，那同向不成交那一拍就會被讀成「持倉動了但沒記到」，整個吸籌／派籌的判讀基礎就歪了。這不是措辭精不精確，是把動作冒充結果。

四個表面現在都帶這個順序（`成交才改持倉` 教案／投影／主稿 stageHtml／resources 各 1 處，備課頁渲染後 3 處＋`成交後才記持倉增減` 1 處），撮合規則也一致：「跟我同方向、或你沒有卡／沒有點數 → 本輪無成交」。**無異議。**

---

## 估值三項文字修正：逐項查證

### ① PS 期間拆成主例與防錯另例 — ✅ 照做且做對

欄位 ② 現在明寫：主例 `2026H2–2027H1 四季研究預估`／另例 `2026上半年（H1）實績，只有半年，用來練習辨別期間`。

內文也把兩者的地位分清楚了：主例 810.62614 億 ÷ 3.0612676 億股 = 每股營收 264.8008 元 × 5.18246 倍 = 1,372.32 元，對 1,415 元是 −3.02%；另例 243.55 億 ÷ 299,460,093 股 ≈ 81.33 元 × 5 倍 ≈ 407 元，並且當場說明「**它遠低於 1,415 元現價，代表期間與倍數沒有接好，不能把 407 讀成台燿合理價。留它當防錯例，不當主示範**」。

而且多補了一句我覺得是這張卡最有價值的一句：5.18246 倍是 25 倍本益比 × 淨利率 20.73% 換過來的，「**同一組假設換一把尺，不是第二份獨立證據**」。這正面擋掉「三把尺互相印證」的誤讀。無異議。

### ② PE 297 vs 269 的差不可全歸「市場願付未來獲利」 — ✅ 照做，而且三處一致

內文：「不能把 28 元的差距全歸因於市場願不願意提前付錢」。
⑦ 列：「差在兩件事：獲利期間不同（已賺到的近四季 vs 預估的未來四季），分母股數也不同（Yahoo 自己那一版 vs 研究的 36.78 億股）」。
收尾段又完整重述一次，並補上關鍵限制：「**Yahoo 沒有給原始的歸母淨利分子，所以 19.81 元換不到 36.78 億股上再比**」。

這一句是真的解釋了「為什麼不能自己換算回去」，而不是只宣布「不能換算」。算術對：19.81 × 15 = 297.15，17.94 × 15 = 269.1，差 28.05 元。無異議。

### ③ 條件價／現價分類 — ⚠️ 落地形態與 brief 字面不同，但我認為現在這版比較好

brief 寫的是「補上 1.2–1.4，不再稱 1–1.2 必然合理」。實際落地的是**三段**，不是四段：

> 先算「條件價格÷現價」，**這是本課程的操作門檻，不是市場定律**：低於 1 代表這組假設仍低於市場現價；1 到未滿 1.4 代表這組假設算出的價格高於現價，但**價差未達本課程 40% 門檻**；1.4 以上才達到本課程 40% 門檻。

目的達成了：`1–1.2` 不再被稱為合理，整個 `1–1.4` 區間都被講成「未達門檻」。而且它比 brief 的四段版更乾淨——`1.2` 那個切點本來就沒有依據，現在每一個切點都綁在課程自己的 40% 門檻上（1.4 = +40%，算術對），還當場聲明那是操作門檻不是市場定律。

**我不同意照 brief 字面補回 1.2–1.4**，理由是那會重新引進一個講不出依據的切點。這一條記在這裡，不盲從，但也不擋發布。

---

## 我沒有證據的事（別當成已驗）

1. **沒有真人彩排。**30 秒窗口內分桌老師各收兩桌正式手勢來不來得及、互嗆收尾改成「先聽報價」會不會冷場、三輪 90 秒守不守得住——只有彩排能答，算術代替不了。教案 §十三 的彩排收工條件仍是 OPEN。
2. **沒有跑全 runner**（只跑了 8 支，見下節）。`run-all-checks.mjs` 我沒跑，所以不知道剩下的步驟裡還有沒有別的 needle 釘住這次刪掉的句子。
3. **沒有讀 Artifact Version 60。**你叫停的時候我還沒讀，之後就沒讀了。所以我**不知道**目前線上那一版長什麼樣、是不是 private、有沒有帶著這句死宣稱。
4. **沒有 mutation 實證** 證明「gate 讀不到 resources」——見上一節的誠實邊界。
5. **3^12 枚舉的權重是路徑覆蓋，不是人類行為機率。**它證明「拒絕不可達」，不證明「學員會怎麼玩」。

---

## 補跑：另外 4 支 gate 的實際狀態

寫完上面之後我又跑了 4 支（全部只讀，沒有改任何檔）。**三紅一綠**，而且三支紅的都不在內容這條線上。

| gate | 結果 | 斷言 |
|---|---|---|
| `check-doc-counts.mjs` | **PASS** | — |
| `check-shipped-materials.mjs` | **FAIL** | `驗收紀錄沒有記到 課堂主稿（課堂主稿.json）目前的 SHA 54fa6cad3c20ca2d…：那份紀錄的雜湊已經過期` |
| `check-current-course-sync.mjs:55` | **FAIL** | `current receipt carries exact local hashes` |
| `check-content-seams.mjs:85` | **FAIL** | `manifest declares publish drift but the entry page never warns the lecturer` |

### 先講一件好消息

上一輪 implementation-review §5.3 點名 `check-shipped-materials.mjs` 的 `REQUIRED['遊戲投影']` 清單裡釘著 `我的卡和點數會用完`——**正是這次要刪的死宣稱**，等於那句話被自己的 gate 站崗，刪了就紅。

Codex 已經換掉了。現在 `check-shipped-materials.mjs:127` 釘的是 `'不比舉手快慢','正式手勢記決定，成交才改持倉'`——新契約，兩句都在投影上。所以它現在紅的是**另一條、比較後面的斷言**（驗收紀錄的 SHA pin 過期），不是同一個問題。

### 這三支紅代表什麼

同一類：**宣告型 hash pin 在內容變動後過期，等人重新具名簽一次。**

**⚠️ 這段我原本寫錯了，下面是更正後的版本。**

我原本寫「兩支是既有紅，不是本輪造成的」，依據是 R51 `native-receipt.json` 的 `guard_state` 欄記過同樣兩條斷言。**這個推論不成立，Codex 抓對了。**

我實查了 R53 的原始 run-all 輸出（`完整備課網站驗收/receipts/course-content-20260919-r53/run-all-r53.log`）：

```
"ran": 41    PASS 41    FAIL 0
 7:PASS  check-shipped-materials.mjs
17:PASS  check-content-seams.mjs
37:PASS  check-current-course-sync.mjs
```

**R53 基線是 41/41 全綠，三支都在裡面。**R51 那次的紅在 R53 已經關掉了；我拿一份兩輪之前的 log 去斷言「現在的基線就是紅的」，等於用歷史狀態冒充當前狀態。

所以三支全部是**本輪新紅**，成因是同一件事：**本輪內容真的變了（`課堂主稿.json` SHA 現在是 `54fa6cad…`），而且還沒發布**，所以帳本 pin 與入口頁的發布漂移敘述都落後於樹。`check-content-seams.mjs:85` 尤其明顯——它要求 manifest 宣告 `publish_drift` 時入口頁必須警告講師，而我們此刻確實處在「本機領先線上」這個狀態。

這個差異要記下來，因為兩種說法會導向完全相反的處置：「既有紅」意味著可以忽略，「本輪新紅」意味著發布後必須用實際回讀把它收掉。**是後者。**

**這是 pin 在正常工作，不是 bug。**pin 的價值就在於它不會自動跟著內容走——會自動重算的 pin 等於沒有 pin。內容一改它就紅，逼人回來重新具名一次；如果它自己跟著改，這道檢查做完之後就不存在任何輸入能讓它變紅了。

`check-content-seams.mjs:85` 這條還特別值得指出來，因為它抓的是真的：manifest 自己宣告 `publish_drift`（本機內容走在線上前面），gate 要求入口頁必須把這件事寫給講師看到——不能只有 manifest 裡一個沒人讀的欄位。現在本機確實領先線上（我們還沒發布），入口頁確實沒有「發布漂移」字樣。**發布之後 drift 消失，這條大概率自己就綠了**；但那是推論，我沒有驗過，別當成已驗。

### 我的處置

**不碰，但不是因為它們無關——是因為它們要用發布後的實際回讀來收，不是用手改 pin 去湊。**

這三支屬 manifest／驗收紀錄／入口頁的 publishing-metadata lane（Codex 的工作）。發布前硬把 pin 改成相符，正是「自動維護 pin ＝ 廢掉 pin」那個反模式：pin 的價值就在於內容一改它就紅、逼人回來重新具名一次；會自己跟著改的 pin，做完之後就不存在任何輸入能讓它變紅了。

**本輪放行的依據是 source frozen ＋ replay PASS ＋ 內容 gate 全綠，不是「那三支紅可以忽略」。**發布之後 drift 消失，Codex 用實際回讀更新 manifest 與入口頁，那時候三支才算真的收掉。

它們也**不影響要發布的位元**：`check-pen-market-game.mjs`、`sync-current-prep-game.mjs`、`sync-pen-projection.mjs`、`check-valuation-units.mjs`、`check-doc-counts.mjs` 全綠，10 個內容表面 9 needle 零命中，來源 SHA 與新凍結值逐字元相符。紅的是帳本對樹的漂移，不是樹本身。

---

## 閉環（2026-09-19 · Codex 修完後的獨立複驗）

BLOCKER-1 **CLOSED**。Codex 從 canonical 來源 `assets/pen-game-resources.json` 刪掉舊句並重建，另在 `check-shipped-materials.mjs` 加了 3 個 retired guard 涵蓋生成物。下面是我自己重跑的，不是引用它的交付說明。

### 8 個 consumer × 9 個 needle：0 命中

`一支筆市場遊戲-15分鐘教案.md`／`一支筆市場遊戲-投影版.html`／`課堂主稿.json`／`assets/pen-game-resources.json`／`奎叔完整備課-2026-09-15.html`／`分享教材/after-class.html`／`分享教材/pen-market-game.html`／`分享教材/classroom.html` —— **dirty 0/8**。

needle：`我沒貨了`・`會用完`・`卡最多買回到`・`主力沒貨`・`按舉手先後成交`・`只記最後一個`・`假手勢`・`就沒得買`・`花完就不能再買`。

### 前導新文案（canonical 原文）

> 起始持倉：主力4張卡／600點；每桌2張卡／400點。全場永遠12張卡、2,200點。本場三輪已備足卡和點數，不比舉手快慢。先聽報價，每桌正式表態一次；成交後才記持倉增減。

四件事一次到位：拿掉不可達的缺貨情節、接上「不比舉手快慢」（因為 3^12 全枚舉證明拒絕不可達，所以不需要優先序）、把「正式手勢＝決定、成交才改持倉」的順序寫進同一句、600／2,200／4張 這些算術數字一個沒動。

### 來源凍結重核

`2,260,140` bytes · `5d1fe75409d8d745b6c89c7367aa438ae08f2ee1d4954f4af0e9401ceb791c5b` —— 與 `resource-closure.md`／`frozen-source.json`／更新後 `native-brief.md` 三處**逐字元相符**。

**舊的 `9a22a74e…b358e47d`／2,260,211 bytes 作廢，本輪不得發布。**

### 內容裁決

**GO。**

（`check-shipped-materials.mjs`／`check-current-course-sync.mjs:55`／`check-content-seams.mjs:85` 三支紅的處置不變，見上一節：manifest 與入口頁的 publishing-metadata lane，不在內容線上，也不改變要發布的位元。）
