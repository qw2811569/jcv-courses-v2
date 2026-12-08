# R55 原生 Artifact 同步 · 完整回覆

2026-09-19 · Claude Opus 5 · 同一個私人 Artifact，**沒有新建 ID、沒有改分享設定、沒有 commit／push、沒有動任何來源檔**。

---

## 一句話

`奎叔完整備課-2026-09-15.html` 的 R55 凍結 bytes 已經發布到既有的私人 Artifact（Version 61 → **Version 62**），四路回讀全部逐 byte 對得上來源，**沒有一條 read 失敗**。

---

## 1 · 發布前先驗 source hash（不是發完才驗）

`.tmp/course-r55-design/frozen-source.json` 宣告的：

```
path   .../奎叔完整備課-2026-09-15.html
sha256 263d790a2a797a8d3c2db583dcbe3786e9483ae3a0e211229b4d2bc7c4533e45
bytes  2272040
```

磁碟上實測 **完全相同**。發布前驗一次、四路回讀跑完再驗一次，中途沒有變。

> **更正我上一輪的版控說法。** 我在 `main-implementation.md` 寫過「`docs/self-media/` 整個在 `.gitignore:81` 裡，沒有版控可以還原」。**這是錯的。**`git -C docs/self-media rev-parse --show-toplevel` 回 `/Users/chenkuichen/app/test/docs/self-media`——它是一個獨立的 git repo，主 repo 的 ignore 不等於它裡面沒有版控。`git -C docs/self-media status --porcelain` 也確實看得到 `課堂主稿.json`、`deck-selection-layout.mjs`、`一支筆市場遊戲-投影版.html` 三個檔的狀態。Codex 這條更正成立，我採納，不再沿用舊說法。

## 2 · 發布前的線上狀態（改進要對著它量，不是對著本機量）

| | 值 |
|---|---|
| version | 61（`1789820736-6983`） |
| raw bytes | 2,260,510 |
| 去 wrapper bytes | 2,260,140 |
| 去 wrapper sha256 | `5d1fe754…b791c5b` |
| 私密性 | private，owned by you |

V61 就是 R54 那一版。本輪的線上 delta = **+11,900 bytes**。

## 3 · 發布

同一個 `url`（長網址）＋ 同一個本機 source path。**沒有帶 `icon`、沒有帶 `title`、沒有帶 `capabilities`、沒有帶 `contract`、沒有帶 `label`。**

結果：Version **62**，version id `1789823195-1c1d`，artifact id 仍是 `145917dc-6c65-412d-a76b-b6b77d9a988a`，仍是 private。

## 4 · 四路原生回讀

| lane | URL | path | raw bytes | raw sha256（前16） | source 出現次數 | 去 wrapper == source |
|---|---|---|---:|---|---:|---|
| long_path_index | 長 | `index.html` | 2,272,410 | `b8cc511b3d2ba0d6` | 1 | ✅ |
| short_path_index | 短 | `index.html` | 2,272,410 | `b8cc511b3d2ba0d6` | 1 | ✅ |
| long_nopath | 長 | 無 | 2,272,410 | `b8cc511b3d2ba0d6` | 1 | ✅ |
| short_nopath | 短 | 無 | 2,272,410 | `b8cc511b3d2ba0d6` | 1 | ✅ |

四路 raw 完全同一個 sha；四路去 wrapper 後都是 `263d790a…4533e45`，**與來源逐 byte 相同**。

四路的 header 都印同一個 artifact id、同一個 version id `1789823195-1c1d`、都寫 private。**長短網址是同一個 Artifact，這是四份 header 原文的一致，不是我推論的。**

### wrapper 只有 355 + 15

```
2272040 (source) + 355 (prefix) + 15 (suffix) = 2272410 (raw)
```

source 在每一路的 byte offset 都正好是 355，且在整份 raw 裡**只出現一次**。所以 wrapper 是純包覆，來源一個 byte 都沒被改寫。

### 兩個 path lane 是兩個真的檔

Artifact 純讀的本機檔名只由 `artifact id + version id` 決定，所以長短兩路無 `path` 的讀會寫進**同一個檔**。這一輪：

- 兩個 `path` lane 各給了自己的 `out_dir`（`lane-long-path/` 與 `lane-short-path/`），所以它們是磁碟上兩個獨立檔，不是一個檔被讀兩次。
- 兩個 no-path lane 共用 `…/tool-results/artifact-145917dc-1789823195-1c1d.html`，所以中間**真的把它刪掉**：

| | epoch | 檔在不在 |
|---|---:|---|
| long_nopath 讀完 | 1789823215 | 在 |
| 刪除後 | — | 已確認不存在 |
| short_nopath 讀完 | 1789823224 | 重建 |

mtime 嚴格遞增 9 秒，檔案被重新抓下來重寫。

> **誠實邊界：** 這只證明本機檔被重新抓取重寫，**不證明服務端沒有自己的上游 cache**——那一層我這邊觀察不到。

## 5 · 存檔

`.tmp/course-artifact-sync-20260919-r55/`，沿用 R54 schema：

```
native-receipt.json      lane-verify.json        lane-bytes.json
long_path_index-raw.html  short_path_index-raw.html
long_nopath-raw.html      short_nopath-raw.html
（另附四路 -dewrap.html、prepublish-v61-raw/dewrap.html、四個 lane-*/ 目錄）
```

原生結果一律原樣存，**沒有 normalize**。

## 6 · 本輪沒做的（別當成已驗）

1. **沒有發 VM。** Codex 執行；我只 ssh 唯讀驗證，見 `.tmp/course-r55-design/vm-review.md`。
2. **沒有 commit、沒有 push、沒有動任何來源檔。**
3. **沒有跑完整 42 步 runner。** 依用戶指示，真實同步之後才跑。
4. **沒有真人彩排、沒有真投影機、沒有 Windows 字型堆疊。**
5. **這一輪驗的是 bytes，不是這個私人頁在瀏覽器裡的渲染。**
6. 一個要寫清楚的邊界：這份私人備課頁**內嵌了第24／26頁的新 CSS（`profit-walk` ×20、`price-ruler` ×7），但頁面本身沒有任何 `class="profit-walk"` / `class="price-ruler"` 標記（各 0 次）**。新圖解活在出貨的 `分享教材/classroom.html`，不在這一頁；這頁帶的那段 CSS 是不會生效的。這不是缺陷，但**不能拿這一頁當成「新圖解會渲染」的證據**。
