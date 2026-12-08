# R55 VM 發布 · Claude 唯讀複驗與 GO

2026-09-19 · Claude Opus 5 · **零寫入 VM**：全程 ssh 唯讀與本機 diff，沒有跑 `publish-r55-vm.sh`、沒有改 `current`、沒有重啟服務、沒有改權限。

依鐵律 8，三層分開給依據；每層各自標 methodology tag。

---

## 第一層 · static（methodology: static-diff）

讀了 `完整備課網站驗收/2026-09-19-R55-VM-publish/execution-charter.md` 與 `publish-r55-vm.sh` 全文。

**發布器與 R54 的差異只有批次標籤。** 我把兩支都做同一組 normalize（`r5[0-9]`→`rNN`、`R5[0-9]`→`RNN`）再 diff：

```
diff -u <(normalize publish-r54-vm.sh) <(normalize publish-r55-vm.sh)
→ NORMALIZED_IDENTICAL
```

原始 diff 只有 7 行，全部是標籤：

```
-# Publish only the R54 files ...          +# Publish only the R55 files ...
-course-r54-public-payload.tar             +course-r55-public-payload.tar
-course-r54-public-stage                   +course-r55-public-stage
-REMOTE_STAGE="/tmp/course-r54-public-stage" +".../course-r55-public-stage"
-next="$root/current.next-r54"             +next="$root/current.next-r55"
-.jcv-r54-release.json                     +.jcv-r55-release.json
-VM_R54_PUBLISH_PASS                       +VM_R55_PUBLISH_PASS
```

**零邏輯變更**，跟 charter 寫的「發布器只批次標籤替換，凍結內容」一致。

流程本身我也逐段讀過，三個結構性保護在：

1. `test ! -e "$release" && test ! -L "$release"` 與同樣對 `next` 的檢查 — 不覆寫既有 release、不踩到半完成的指標。
2. `cp -a "$current/." "$release/"` 後才 `tar -xf` 疊 payload，再 `sha256sum -c` — 新 release 是**現行 release 的完整副本 + 宣告的 12 檔**，不是重建。
3. `ln -s` + `mv -Tf` 原子切換，切完**再 `sha256sum -c` 一次**，並 `test "$(readlink -f current)" = "$release"`。

`set -euo pipefail` 在檔頭，遠端那段 heredoc 自己也有一行 `set -euo pipefail`。

**static 層依據充分。**

---

## 第二層 · replay（methodology: live-ssh，對隔離副本）

`.tmp/course-r55-design/replay-live.log` 宣稱 12 檔 OK、`pointer_unchanged=true`、隔離目錄 `/tmp/course-r55-replay.JM5cuV`。我不引用它，自己重算。

**(a) 12 檔 SHA 逐一對帳。** 本機算 12 個 payload 來源檔的 sha256，映射到發布器宣告的遠端路徑，再 ssh 去隔離副本 `sha256sum` 同樣 12 個路徑：

**12/12 完全相同。** 例如 `materials/classroom.html` = `4b540b036ee17c2f725f778680897cbd30f9e33502fc925362cab39e9e75a05e`（本機與隔離副本一致）、`materials/pen-market-game.html` = `8df6e9685d139ba7282e8e12205831ceee1a76ef7d504ba5b928c514c059df3d`。

**(b) 整棵樹的檔案集合沒有增減。** 對 `current` 與隔離副本各跑一次 `find . -type f | sort`：

```
diff → SAME_FILE_SET      （38 個檔）
```

**(c) 真正會變的只有 4 個檔。** 對 38 個檔逐一算 sha256 再 join 比對，內容不同的是：

```
./manifest.sha256                    ← payload 清單本身，預期會變
./materials/after-class.html
./materials/classroom.html
./materials/pen-market-game.html
```

所以 12 個宣告的 payload 檔裡，**9 個與 current 逐 byte 相同（重放是 no-op），只有 3 個是真的內容變更**。這比「12 檔都 OK」更有資訊量：上線後要盯的就是這 3 個。

**(d) 一個要講的雜訊。** `/tmp` 底下有**兩個** replay 目錄，不是一個：

| 目錄 | mtime | 狀態 |
|---|---|---|
| `/tmp/course-r55-replay.49Olgx` | 12:38 | **舊的**——它的 classroom.html 是 `525ded82…`、pen-market-game 是 `51b0ec3c…`，正是 R55 編輯**之前**的 bytes |
| `/tmp/course-r55-replay.JM5cuV` | 13:00 | 本輪，log 指的就是這個 |

不影響本次發布（發布器不讀 replay 目錄），但**下一個人用 glob `/tmp/course-r55-replay.*` 去驗會拿到兩個答案**。列為交付後清理項，不是阻擋。

---

## 第三層 · live-ssh（methodology: live-ssh，對正式環境）

| 檢查 | 實測 |
|---|---|
| `readlink -f /var/www/invest-class-public/current` | `…/releases/70e153613dd95902b34b9e960b2c07541106be509e2a13631209c34bacfc3b47` |
| 與 charter 宣告的 baseline 相同？ | **是**，逐字相同 |
| `current.next-r55` 是否殘留 | **不存在**（`No such file or directory`）——沒有半完成的切換 |
| nginx 從哪裡讀 | `/etc/nginx/snippets/invest-class-location.conf:10` `alias /var/www/invest-class-public/current/;`，前綴 `^~ /invest-class/` |
| 線上實際供應的 classroom.html | HTTP 200、2,115,156 bytes、sha `525ded8282151e63…` |
| 線上實際供應的 pen-market-game.html | HTTP 200、35,852 bytes、sha `627bad8eeda3c26a…` |

線上那份 classroom 的 sha `525ded82…` 正是我在 `claude-review.md` 量測的**改版前** bytes。**所以線上目前確實還沒吃到 R55，發布之後的回讀有一個乾淨的前後對照。**

---

## 明文 GO

**GO。** 三層都有各自的證據，沒有互相代替：

- static：發布器 normalize 後與 R54 逐字相同，只有批次標籤；流程有不覆寫、完整複製、原子切換、切後再驗四道。
- replay：隔離副本 12/12 SHA 與本機 payload 相同；38 檔集合不變；真 delta 是 3 個內容檔 + manifest。
- live-ssh：`current` 仍是 baseline `70e15361…`、`current.next-r55` 不存在、nginx 確實從 `current` 供應、線上仍是改版前 bytes。

**沒有真阻擋。** 下面兩條是交付後的清理，不擋這次切換：

1. `/tmp/course-r55-replay.49Olgx` 是 12:38 的舊 stage，請一併移除，避免下一輪用 glob 驗到兩個答案。
2. 發布後回讀請直接鎖那 3 個真變更檔（after-class / classroom / pen-market-game）的 sha，比「12 檔 OK」更有鑑別力。

### 我沒有驗、不要當成已驗

1. **沒有跑過 `publish-r55-vm.sh`**，static 層是讀碼＋normalize diff，不是執行。
2. **沒有量 HTTPS 那一路**（`34-80-207-76.sslip.io`）；上面的 200 是在 VM 本機對 `localhost` 帶 Host 標頭取的。
3. **沒有驗 webhook／deep-scan `blocksDeploy` gate**——這條路徑是手動 publisher，不走 webhook，但我沒有獨立確認這一點。
4. **沒有驗 bigstock**（2026-05-21 起擱置）。
5. **沒有真人彩排、沒有真投影機。**
6. 過期 receipt 不拿來擋新 source：本輪所有數字都量在目前這棵樹上，上面每個 sha 都是這一輪現算的。
