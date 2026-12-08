# R54 VM 發布器複審（Claude · read-only）

2026-09-19 · Opus 5 · **我不執行 VM，不寫 VM，本回合未發布任何東西。**

## 裁決

**發布器與基線：GO。整體發布：HOLD——由用戶 2026-09-19 指令暫停（見 `final-content-review.md` BLOCKER-1）。**

發布器本身沒有缺陷，live 基線與 R53 收據逐檔相符。停的理由不在 VM 這一側，是用戶要求在私人 source resource 修好並重建、給出新 SHA 之前，**Artifact 與 VM 都不發**。所以下面的 GO 是「這支發布器可以用」，不是「現在可以按下去」。

## 證據與 methodology tag

### 1 · static-diff：R53 → R54 發布器

`diff 2026-09-19-R53-VM-publish/publish-r53-vm.sh 2026-09-19-R54-VM-publish/publish-r54-vm.sh`

7 個 hunk，**全部是 R53→R54 批次字樣**，零邏輯改動：

| 行 | 改動 |
|---|---|
| 4 | 註解 `R53 files` → `R54 files` |
| 10–11 | `PAYLOAD`／`STAGE` 本機 tmp 路徑批次名 |
| 13 | `REMOTE_STAGE=/tmp/course-r5{3,4}-public-stage` |
| 56 | `next="$root/current.next-r5{3,4}"` |
| 65 | release marker 檔名 `.jcv-r5{3,4}-release.json` |
| 109 | 收尾 printf `VM_R5{3,4}_PUBLISH_PASS` |

兩支都是 5016 bytes。normalized diff（把兩邊批次號都折成 `RNN`）**完全相同**——原子切換流程、12 檔 manifest、`test ! -e` 前置檢查、逐檔 hash 驗證、回讀不符回指基線這些控制流一個字沒動。

- methodology tag：**static-diff**

### 2 · live-ssh：jcv-dev 基線回讀（read-only，沒有任何寫入指令）

```
readlink -f /var/www/invest-class-public/current
→ /var/www/invest-class-public/releases/c6e6abd7f27751f8156ca65634da3ab53694cefa52c13c23be6854f8a1a7908f
```

**與 brief 指定的基線逐字元相符。**

現場 12 檔 `sha256sum` 對 R53 `remote-publish.json` 的 `local_manifest`：**12/12 全等**，包含 brief 點名的兩項——

- `materials/classroom.html` = `525ded8282151e636ebbae8874e034c4bab5f6de9fa56ba4ef91e7560a0fdbf6` ✅
- `materials/after-class.html`（afterhash）= `aed186468290890df90d472088e2c7b30507f650debf55db5d1c4509eafce748` ✅

`current/` 下有 `.jcv-r53-release.json`，內容的 `release_id`／`baseline_release`／`payload_sha256`／`manifest_sha256` 與本機 `remote-publish.json` 四欄全等，證明現場那一版確實是 R53 這支發布器切過去的，不是別的路徑塞進來的。

- methodology tag：**live-ssh**

### 3 · 本輪 payload 會動幾檔（本機 stage 來源 vs live）

把發布器 `cp` 的 12 個本機來源逐檔 sha256，跟現場比：

| staged path | vs R53 live | 缺貨死宣稱掃描 |
|---|---|---|
| `materials/after-class.html` | **CHANGED** `6a008682…f66f2b` | clean |
| `materials/pen-market-game.html` | **CHANGED** `627bad8e…c4be71` | clean |
| 其餘 10 檔 | SAME（byte-identical） | clean／(binary) |

**只有 2 檔會動**，正是 charter 宣稱的兩件事（遊戲規則、估值逐步卡）。其餘 10 檔位元不動，所以這一輪的 blast radius 是可枚舉的，不是「重建整包再說」。

死宣稱掃描用 9 個 needle（`我沒貨了`／`會用完`／`卡最多買回到`／`主力沒貨`／`按舉手先後成交`／`只記最後一個`/`假手勢`/`就沒得買`/`花完就不能再買`）掃全部 12 檔：**公開 payload 零命中**。

- methodology tag：**static-diff**（本機檔）＋ **live-ssh**（對照組）

### 4 · 為什麼 VM 側乾淨、私人頁卻中招

`assets/pen-game-resources.json` 只有一個 consumer 會把它印進網頁：`build-course-materials.mjs:19`，而它的 `source-manifest.json` 自己寫了 audience —— *"private game operations and browser notes are separately rendered only in the private page"*。也就是說那個檔只流進 `奎叔完整備課-2026-09-15.html`，**流不到 `分享教材/`**。公開 12 檔是從 `課堂主稿.json` 走另一條路生的，而 `課堂主稿.json` 的 9 個 needle 全部歸零。

所以 BLOCKER-1 與 VM payload 在資料流上真的不相交——但**用戶已指示兩邊一起停**，我照辦。

## 我沒有證據的事

1. **沒有 replay。**我只做了 static-diff 與 live 基線回讀，**沒有**跑過 dry-run／stage-only replay。鐵律 8 說「無 replay evidence 不得授權 live mutation」——所以本檔的 GO 只覆蓋「發布器與基線」，**不構成 live mutation 授權**。真要按下去，Codex 要先補 replay 證據。
2. **沒有驗過 R54 切換後的結果**，因為沒切。`release_id` 是 remote 端用 `baseline+payload_sha+manifest_sha` 現算的，我算不出來也不該猜。
3. **沒有真人彩排、沒有現場計時。**本檔全部是檔案與 hash，不涉及教室。
4. 上面的 2-檔 delta 我在 Codex 修 `pen-game-resources.json` 並重建**之後又重量了一次**：12 個 sha256 與修前完全相同（`after-class.html` `6a008682…f66f2b`、`pen-market-game.html` `627bad8e…c4be71`，其餘 10 檔仍與 live R53 位元相同）。所以那個私人資源檔流不進公開 payload，這是量出來的，不是推論的。
5. **本機另有三支 gate 是紅的**（`check-shipped-materials.mjs`、`check-current-course-sync.mjs:55`、`check-content-seams.mjs:85`），全部是 manifest／驗收紀錄／入口頁的 hash pin 過期，屬 publishing-metadata lane。其中兩支在 R51 的 `guard_state` 已逐字記錄為既有紅。詳見 `final-content-review.md` 末節。它們不改變上面 12 檔的位元，但**在按下發布前，owner 要決定是先重新具名 pin 還是發完再收**。

---

## 補：replay 證據（Codex 執行，我只讀複驗）

上面「我沒有證據的事」第 1 點（**沒有 replay**）已由 Codex 補上，我獨立回讀確認。

### Codex 交付（`replay-live.log`）

現場把 live release clone 到隔離目錄，覆寫本輪 12 檔，逐檔 sha 驗證：12 檔全 `OK`，收尾

```
REPLAY_PASS baseline=/var/www/invest-class-public/releases/c6e6abd7f27751f8156ca65634da3ab53694cefa52c13c23be6854f8a1a7908f isolated=/tmp/course-r54-replay.ypprxi pointer_unchanged=true
```

### 我的獨立回讀（read-only ssh，四個彼此獨立的證據）

| 問的問題 | 實測 |
|---|---|
| live pointer 動了嗎？ | `readlink -f current` → `releases/c6e6abd7…a7908f`，**與 replay 前逐字元相同** |
| 隔離目錄真的存在嗎？ | `/tmp/course-r54-replay.ypprxi` 在 |
| 隔離目錄裡真的是 R54 內容嗎？ | `after-class.html` = `6a008682…f66f2b`、`pen-market-game.html` = `627bad8e…c4be71`（本輪要換的兩檔），`classroom.html` = `525ded82…0fdbf6`（不動的那 10 檔之一，仍是 R53 值） |
| 切換有沒有偷偷發生？ | `current/` 下 `.jcv-r54-release.json` 命中數 **0**；`releases/` 仍 77 個 |

`pointer_unchanged=true` 這個宣稱**沒有只靠腳本自己印的那一行**——我從被測程序外面量了 pointer 與 release marker，兩邊都說沒動。

### 更新後的 VM 裁決

**發布器 GO · 基線 GO · replay GO。**三層 GO（static → replay → mutate）前兩層齊了，live mutation 的授權條件成立。

- Code Correctness：發布器與 R53 normalized 相同，控制流零改動，12 檔 manifest ＋ 原子切換 ＋ 回讀不符回指基線都在。
- Live-Readiness：live 基線 12/12 逐檔相符、隔離 replay 覆寫全過、pointer 未動。

methodology tag：**static-diff ＋ live-ssh ＋ replay（由 Codex 執行，本 lane 只讀複驗）**。

**執行仍交 Codex，我不寫 VM。**

---

## 補二：Codex 已執行 VM 發布（我 read-only 複驗）

本檔上面寫的「pointer 未動」是**寫作當下**的狀態，現在已經過期——Codex 在我寫原生收據期間執行了發布。以下是我事後從被測程序外面量的。

| 項目 | 實測 |
|---|---|
| `current` 指向 | `releases/70e153613dd95902b34b9e960b2c07541106be509e2a13631209c34bacfc3b47`（**已從 c6e6abd7… 切走**） |
| `.jcv-r54-release.json` | 存在（count=1） |
| marker `baseline_release` | `c6e6abd7f27751f8156ca65634da3ab53694cefa52c13c23be6854f8a1a7908f` — **正是我複審時核對過的那個基線**，代表它是從我驗過的那一版切過去的，不是別的樹 |
| marker `payload_sha256` | `a6bd58bf6a1b9d0eadaeb063dde50ae5ec8f62cb71e3e7ed46d322abe94455d1` |
| marker `manifest_sha256` | `94a87c5938b61826e402443b8d0365a54bd8af34f9ce2fffe8b106fc8ed83103` |
| 現場 `after-class.html` | `6a0086822e0d7841e27c37d04357ca8011ef7f88861ed32059b636f42af66f2b` = **我本機量到的值** ✅ |
| 現場 `pen-market-game.html` | `627bad8eeda3c26a87bb2cd58a734ec25c13e156085f04296c4e3c92edc4be71` = **我本機量到的值** ✅ |
| 現場 `classroom.html` | `525ded82…0fdbf6` — 不變的那 10 檔之一，仍是 R53 值 ✅ |

換句話說：**本輪實際換上線的位元，與我複審時在本機量到的位元逐字元相同**，而且 delta 仍然只有那 2 檔。

### 還沒清的

`/tmp/course-r54-replay.ypprxi` 這個隔離 replay 目錄**還留在 VM 上**。它不影響服務（不在 `releases/` 也不在 `current` 路徑上），但屬於派工殘留，Codex 收尾時該清掉。我不寫 VM，所以沒清。
