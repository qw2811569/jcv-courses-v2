# R54 原生發布回報（Claude）

2026-09-19 · Opus 5 · 同一 private Artifact `145917dc-6c65-412d-a76b-b6b77d9a988a` · **Version 60 → 61**

**12/12 檢查全過。**沒有新 ID、沒有改分享、沒有 commit／push、沒有派子代理、沒有寫 VM（VM 只 read-only ssh 複審）。

---

## 1 · 發布了什麼

| | |
|---|---|
| 來源 | `/Users/chenkuichen/app/test/docs/self-media/lecture/新手投資講座/奎叔完整備課-2026-09-15.html` |
| bytes | **2,260,140** |
| sha256 | **`5d1fe75409d8d745b6c89c7367aa438ae08f2ee1d4954f4af0e9401ceb791c5b`** |
| 對新凍結 brief | **逐字元相符** |
| 舊 `9a22a74e…`／2,260,211 | **沒有發布**（它仍帶著不可達的缺貨台詞） |

四路讀完之後我重新 hash 過來源，**本輪中途沒有變動**。

---

## 2 · 四路原生讀回

四路：長網址+`path=index.html`、短網址+`path=index.html`、長網址無 path、短網址無 path。

| | 值 |
|---|---|
| 四路 raw bytes | 2,260,510（全部相同） |
| 四路 raw sha256 | `c47cf0ed3ebb6201540e1e08d7e65c8234794fc430bc8119c065f1420b58f4fe`（全部相同） |
| 去 wrapper 後 sha256 | `5d1fe754…b791c5b` = **來源本身** |
| wrapper | 前 **355** bytes ＋ 後 **15** bytes ＝ 370 |
| 算術 | 2,260,140 ＋ 355 ＋ 15 ＝ 2,260,510 ✅ |
| 來源在每一路出現次數 | **恰好 1 次**（不是「包含」，是唯一且連續） |
| artifact id / version id | 四路 header 都印 `145917dc-…-d9a988a` / `1789820736-6983` |

四份 raw 與四份 dewrap 都存成獨立檔（`*-raw.html`／`*-dewrap.html`），Codex 可直接逐 byte 核對。**dewrap 檔是從 raw 切出來的位元，不是任何 normalized 欄位。**

### 無 path 兩路：排除本機 cache 重用

兩路無 path 讀會落在**同一個本機檔**，檔名只由 artifact id ＋ version id 決定。所以「第二次真的去拿了」不能用檔案存在來證明——只能在中間把它刪掉。

```
long_nopath  寫入     mtime = 1789820750  (2026-09-19T20:25:50)
             刪除     path_absent = true（實測 ls 回 No such file）
short_nopath 重新建立  mtime = 1789820763  (2026-09-19T20:26:03)
             delta   = +13 秒，嚴格遞增
```

**誠實邊界：**這證明的是「本機檔在刪除後被重新抓回來寫出」，**不證明服務端沒有自己的上游 cache**——那一層我在這裡觀察不到。

---

## 3 · 線上真的變好了（對照組是 V60，不是本機樹）

發布前我讀了 Version 60。它**不是**任何一份凍結來源——raw 2,258,604 / dewrap 2,258,234 bytes / `fd062ac5…b942d9eb`，是更早的一個 build。

拿同一組 9 個死宣稱 needle 去掃兩版：

| needle | V60（發布前線上） | V61（現在線上） |
|---|---|---|
| 我沒貨了 | **6** | 0 |
| 買滿12張就沒得買 | **1** | 0 |
| 只記最後一個 | **2** | 0 |
| 按舉手先後成交 | **1** | 0 |
| 我的卡和點數會用完 | **1** | 0 |
| **合計** | **11** | **0** |

這是本輪唯一重要的那個數字：**不是「本機樹乾淨了」，是那些會被主持人唸出口的句子真的從線上頁面消失了。**V61 的 seg-game 卡現在寫的是——

> 起始持倉：主力4張卡／600點；每桌2張卡／400點。全場永遠12張卡、2,200點。本場三輪已備足卡和點數，不比舉手快慢。先聽報價，每桌正式表態一次；成交後才記持倉增減。

---

## 4 · 這一輪抓到的阻擋（已關）

`assets/pen-game-resources.json` 的 `game` **前導段**還留著「我的卡買滿12張就沒得買，600點花完就不能再買；沒貨那一輪要當場說『我沒貨了，你想買也買不到』」。

躲過整輪檢查的原因：`sync-current-prep-game.mjs` 只重寫 `#pen-game-ops` 那個 `<details>` 附錄（offset 3885 之後），出事的那段在 offset 2601、在附錄上游、手工維護、沒有任何腳本會重生它；而 `check-pen-market-game.mjs` 從頭到尾只開四個檔，`grep -c pen-game-resources` = **0**——**一個從來沒被打開的檔，不可能被斷言到**。

結果是矛盾被關進同一張卡：附錄說「已備足卡和點數，不比舉手快慢」，往上 1,300 bytes 說「我沒貨了」。而 3^12 全枚舉（531,441 條路徑、`denied_paths=0`、`minCash=120`）已經證明缺貨在本場**不可達**。

我列阻擋 → 你同時獨立確認並喊停 → Codex 從 canonical 來源修掉並重建 → 我只讀複驗 8 個 consumer × 9 needle **dirty 0/8**、4 支內容 gate 全綠 → 放行。

---

## 5 · 還沒關的（別當它關了）

1. **那句話可以明天被寫回去，不會有任何東西響。**`assets/pen-game-resources.json` 依然不在任何 gate 的讀取清單裡。這個 class 現在是「這一次清乾淨了」，不是「關起來了」。建議把它的 `game`／`projection` 兩欄加進 `check-pen-market-game.mjs` 的字串契約，再用「把舊句子貼回去」當 mutation 驗它真的會紅。
2. **三支 gate 紅**：`check-shipped-materials.mjs`、`check-current-course-sync.mjs:55`、`check-content-seams.mjs:85`。全部是本輪內容變更＋當時尚未發布造成的 publishing-metadata 漂移（R53 基線是 41/41 全綠，我先前誤引 R51 舊 log 說成「既有紅」，已在 `final-content-review.md` 更正）。**現在已經發布，drift 條件變了，Codex 用實際回讀更新 manifest 與入口頁即可收掉。**
3. **VM 尚未發布。**發布器 GO、基線 GO、replay GO（我 read-only 複驗過 pointer 未動、隔離目錄存在且內含 R54 兩檔的 hash、`current/` 無 `.jcv-r54-release.json`）。執行交 Codex。
4. **真人彩排完全沒有。**30 秒窗口收得完嗎、互嗆改成「先聽報價」會不會冷場、三輪 90 秒守不守得住——只有彩排能答。
5. **舊凍結 `9a22a74e…` 的完整 digest 本輪無法重新導出**，因為那個 build 已被 Codex 重建覆寫；我這輪只實測過它的 bytes（2,260,211）。收據裡照這樣標記，沒有把記憶中的數字寫成量測值。

---

## 6 · 檔案位置

`/Users/chenkuichen/app/test/.tmp/course-artifact-sync-20260919-r54/`

- `{long_path_index,short_path_index,long_nopath,short_nopath}-raw.html` — 四路原始 body（含 wrapper）
- 同名 `-dewrap.html` — 去 wrapper 後的位元，四份應與來源 byte-identical
- `native-receipt.json` · `lane-verify.json` · `lane-bytes.json` · `native-final-reply.md`
- `lane-*/` 子目錄保留各路落地檔與 mtime

複審在 `/Users/chenkuichen/app/test/.tmp/course-r54-game/`：`final-content-review.md`（內容終審＋閉環＋我的更正）、`vm-review.md`（VM GO ＋ replay 複驗）。
