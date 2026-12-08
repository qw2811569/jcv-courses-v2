# R55 項數 gate 後續 · Claude 完整回覆

2026-09-19 · Opus 5 · 獨占範圍：`check-doc-counts.mjs`、`check-current-course-sync.mjs`、`2026-09-18-U01-U70逐項對照.md`。**沒有 commit、沒有 push、沒有改教材、沒有再發布、沒有跑 root 的 runner。** `git add` 只對我獨占的三個檔、用明確路徑（理由見 §5）。

---

## 0 · 先更正一條出處歸屬

先前 `final-review.md` 有兩處寫成「用戶的裁決／用戶同向裁決」（標題與數值的字級關係、表格與圖解各有任務）。**那是 Codex 在 R55 brief 裡的編輯決定，經我轉述後誤標成用戶的新指示，不是用戶的原話。** 結論本身我仍然同意、我自己的兩條主張仍然收回，但出處必須歸給 Codex——把一方的編輯判斷寫成用戶裁決，等於幫它擋掉下一輪的質疑。`final-review.md` 已在檔頭加更正框，並逐處改寫成「brief 同向要求」。

---

## 1 · 兩支 gate 到底壞在哪

### 1-1 · `check-doc-counts.mjs`：有**兩處**，不是一處

**第一處（line 64，你點名的）** 是 `.exec()`——非 global，只回傳全檔**第一筆** `run-all-checks.mjs N/M`。最終清單第 8 行的第一筆是「上一份完整綠燈為 **R53 41/41 PASS**」，一筆歷史紀錄。於是分母被讀成 41，拿去跟現行 42 比就紅。

同一個 `.exec()` 還有第二層後果：那份文件其實有**三筆**（第 8、35、56 行），另外兩筆**從來沒有被檢查過**。不是通過，是零覆蓋。

**第二處（原 line 210，我找的時候才浮出來）** 才是真正的「先宣稱 PASS」：它要求**每一份受檢文件**的每一筆宣稱都等於 `42/42`。也就是說，所有文件都得先寫「全部通過」，這支 gate 才會綠——綠的理由是文件自己的宣稱。R55 首跑實際 39/42，照舊規則只剩「寫一個沒發生的 PASS」或「整支紅」兩條路。

只修 line 64 會留著這一處，所以兩處一起修。

### 1-2 · `check-current-course-sync.mjs` line 71

`matrix.includes(\`${vmRelease} ${runAllSteps}/${runAllSteps} PASS\`)`——矩陣必須逐字含有 `R55 42/42 PASS`。同樣是把「先宣稱全過」當成通過前提。

---

## 2 · 改成什麼

一句話：**宣告「幾項」，不宣告「過了沒」；而且逐處比對，不取樣。**

| | 改前 | 改後 |
|---|---|---|
| 期望值來源 | 數 `run-all-checks.mjs` 原始碼 `^ ['` 列數 | `import {STEPS}` 的 `STEPS.length`（並保留與原始碼列數的一致性斷言） |
| 宣告值來源 | 文件裡的 `N/M PASS` | 文件裡人手寫的 `本輪檢查項數：**N**` ／ `R55 檢查項數 N 項` |
| 比對範圍 | `.exec()`／`includes()`＝第一筆或任一筆 | `matchAll`＝**每一筆**都要對 |
| 對 `N/M` 的處置 | 必須等於 `42/42` | 只驗有效範圍 `M>0 且 0<=N<=M` |

兩個來源是獨立的：期望值由 runner 匯出，宣告值是人手寫進文件的數字、不會被自動重算。**漏改就紅，所以它是真的 pin。**

### 你指出的那條，我照做了

我原本另外加了「分母等於現行步數一律拒絕」（`assert.notEqual(steps, expectedRunAll)`、`denominator === expectedRunAll` 拒絕、以及 matrix 的 `does not pre-declare`）。**你說得對，那是我造的新缺陷**：它會把稍後真的跑出 42/42 的紀錄也一併禁掉，而且「分母不同就自動當歷史」是用數字猜語意，不是明確標籤。三條全部移除，並加了正向對照證明現在放行（§3 的 P1／P2）。本輪也**沒有**擴建任何執行收據 gate。

註解已縮成「原因一兩句」，沒有把對話寫進程式碼。

### 我自己犯了一次同一個 class，記在這裡

第一版我把 sync 的檢查寫成 `matrix.includes(\`R55 檢查項數 42 項\`)`。校準時把第 5 行的 42 改成 41，**gate 照樣綠（M1 SURVIVED）**——因為第 91 行還有一處命中。`includes` 只證明「至少有一處對」，對其他出現位置零覆蓋，正是我這一輪在 `check-doc-counts` 修掉的 `.exec()` 只讀第一筆，換個位置再犯一次。改成 `matchAll` 逐處比對後 M1 才被殺。`check-doc-counts` 的 `本輪檢查項數` 我也同步改成逐處比對。

---

## 3 · 校準（每一條都實跑，還原用 `cp`，並驗檔案真的變了）

基準線先全綠才下 mutant；每支先確認檔案內容真的改變（`MUTATION_DID_NOT_APPLY` 會直接 exit 9），跑完還原並比 sha。

**負向——應該要紅：**

| # | 突變 | rc | 翻紅的斷言 |
|---|---|---:|---|
| C1 | 清單 `本輪檢查項數：**42**` → `**41**` | 1 | `最終清單宣告本輪 41 項，runner 的 STEPS 是 42 項` |
| C3 | 清單整行刪掉 | 1 | `最終清單必須宣告本輪檢查項數`（fail-closed，不是 skip） |
| C4 | 歷史筆 `R53 41/41` → `R53 45/41` | 1 | `不是有效的通過數／步驟數` |
| M1 | 矩陣**第 5 行** 42 → 41 | 1 | `matrix declares this round's step count at every mention` |
| M1b | 矩陣**第 91 行** 42 → 41 | 1 | 同上（證明第二處也有覆蓋） |
| M2 | 矩陣兩處宣告都拿掉 | 1 | 同上 |
| M3b | 矩陣 `R55／內容 R47` → `R99` | 1 | `matrix carries the current release and native Artifact labels` |
| M4 | 矩陣 `Version 62` → `Version 61` | 1 | 同上 |
| M5 | 矩陣 version id 換成 V61 的 | 1 | 同上 |

M3b／M4／M5 是為了證明**我沒有在拿掉 PASS 條件時順手弱化同一行的其他實質斷言**——release 標籤、Artifact 標籤、version id 三個都還咬得住。

**正向對照——應該要放行（這是你要我修掉的缺陷）：**

| # | 情境 | rc |
|---|---|---:|
| P1 | 清單寫入真實的 `run-all-checks.mjs 42/42 PASS（runner log）` | **0** |
| P2 | 矩陣寫入真實的 `R55 42/42 PASS（runner log）` | **0** |

> 一次自我更正：我原本跑的 `M3` 是把 `R55 VM／內容 R47` 改掉，結果 rc=0。那**不是 gate 的洞，是我打歪了**——那條檢查讀的字串是 `R55／內容 R47`（中間沒有 "VM"），我改的是它從來不讀的另一個字串。重瞄成 M3b 後就紅了。沒有實際擾動到被測物的 mutant 不能算證據。

還原後 `2026-09-18-最終清單複核.md` 與矩陣都逐 byte 相同（sha 比對），受害 gate 回到 rc=0。

---

## 4 · 兩支 gate 現況

```
check-doc-counts.mjs                    rc=0
check-current-course-sync.mjs           rc=0
```

順手確認沒有波及鄰居（它們讀同一批文件）：

```
check-content-seams.mjs                 rc=0
check-final-checklist.mjs               rc=0
check-user-requirements-consistency.mjs rc=0
check-shipped-materials.mjs             rc=0
```

矩陣我只動兩行，都是你說的「必要的項數宣告」：

- 第 5 行加上 `R55 檢查項數 42 項（run-all-checks.mjs 的 STEPS 長度）；**項數不是結果**，本輪完整執行的實際通過數以 runner 收據為準，不在本表預先宣告。`
- 第 91 行（U68）原本寫 `R55 41/41 PASS` —— 那既是對本輪的 PASS 預先宣稱，41 也不是這支 runner 的步數。改成 `R55 檢查項數 42 項……完整執行結果待 runner 收據，不在此預先宣告`。

第 60 行（U37）的 `run-all 41/41 PASS` 是 R47 時期的真實歷史紀錄，**沒有動**。

---

## 5 · `check-run-all-wiring-mutation.mjs`：跑了，但它拒絕出判決

跑了，`rc=1`，而且**失敗的理由不是 42→41 那條**：

```
Error: tracked-assets baseline is already red, so every mutant would look killed:
  validation assets are reachable from the runner but a clean checkout of
  .../docs/self-media would not reproduce them:
  tracked, but the staged blob is not the file this round ran:
    lecture/新手投資講座/完整備課原生網站-驗收紀錄.md
```

它在基準線紅的時候拒絕產出結論（「every mutant would look killed」）。**這個行為是對的，不是 bug**，所以我沒有繞過它。

第一次跑的時候這個清單有四個檔：我改的兩支 gate、矩陣，加上 `完整備課原生網站-驗收紀錄.md`。原因是這支 gate 比的是 **staged blob**，不是工作樹——沒 `git add` 就等於「跑的檔 ≠ 版控裡的檔」。我把**我獨占的三個**用明確路徑 `git add`（不是 `-A`，避免掃進別人的檔），三個都已 `staged == worktree`。

**剩下的 `完整備課原生網站-驗收紀錄.md` 是你的主稿 SHA 修正，還沒 stage。那是你的檔，我沒有動它**——把別人進行中的編輯替他 stage，可能把他還沒想 commit 的狀態折進去。你 `git add` 那一個檔之後這支就能跑完。

### 42→41 我用等價實驗驗了

那支 gate 的 count mutation 實際做的事（line 99-110）是：把最終清單的 `本輪檢查項數：**42**` 換成 `**41**`，斷言 `check-user-requirements-consistency.mjs` 翻紅且訊息含 `does not state the current run-all step count`，然後還原。我手跑同一件事：

| 階段 | 結果 |
|---|---|
| M0 基準線 | consistency / content-seams / final-checklist / doc-counts 四支 **全 rc=0** |
| 42→41 後 | consistency **rc=1**，理由 `does not state the current run-all step count`（**與那支 gate 要找的字串相同**） |
| | content-seams rc=1（`declare 42 checks independently`） |
| | final-checklist rc=1（`checklist current gate matches run-all step count`） |
| | doc-counts rc=1（`最終清單宣告本輪 41 項，runner 的 STEPS 是 42 項`）← 本輪新增的牙 |
| 還原 | 清單 sha `6395554aa6e51496…` 前後完全相同；consistency 回到 **rc=0** |

**所以「count 42→41 會真的失敗、而且還原得回去」這件事成立**；缺的只是由那支 harness 自己從程序外再跑一次，那要等你 stage 完 `完整備課原生網站-驗收紀錄.md`。

跑那一輪時 `run-all-checks.mjs` 的 sha 前後都是 `bad4010f628340e0`，它沒有留下任何殘骸。

---

## 6 · 我沒做的（別當成已驗）

1. **沒有 commit、沒有 push。** 只有 `git add` 我獨占的三個檔，理由在 §5。
2. **沒有跑完整 42 步 runner**，也沒有建任何執行收據 gate（依你指示，真實結果由你連結 runner log）。
3. **`check-run-all-wiring-mutation.mjs` 沒有跑完**——被它自己的 tracked-assets 前置擋住，缺 root 的一個檔 stage。§5 的等價實驗是我手跑的，不能代替那支 harness 從程序外的觀察。
4. **沒有動教材、沒有再發布、沒有動任何研究數值。**
5. **沒有評估第 60 行那筆 R47 歷史紀錄的真偽**，只確認它不是對本輪的宣稱。
6. 現在的規則**不阻止**任何人寫下不實的 `N/M PASS`（只驗 `0<=N<=M`）。這是你這一輪的明確取捨：真實結果由 runner log 承載，不在受檢文件裡靠 gate 反推。

### 備份與還原證據

`.tmp/course-r55-design/count-followup-bak/`：兩支 gate 與矩陣的**編輯前**原檔、以及校準用的清單／矩陣快照。所有 mutation 都用 `cp` 還原並比過 sha。
