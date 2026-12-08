# R91-map 發布前獨立複核（Claude）

2026-09-20(Sun)。範圍：map-only 單一資產發布。**我沒有執行 publish**，也沒有連線 VM。
本檔是 GO/NO-GO 意見，不是執行紀錄。

---

## 裁決：**GO**（條件見 §7）

| 軸 | 分數 | 方法論標籤 |
|---|---|---|
| Code Correctness | **10 / 10** | `static-diff` + **本機重建重現**（我自己跑） |
| Live-Readiness | **8 / 10** | `stale-tree`／二手：replay 與 browser 收據是 root 產出，**我未連 VM、未跑瀏覽器** |

依鐵律 8「無 live evidence 的 10/10 = 8/10-static」，Live-Readiness 我只能給 8，
理由不是發現問題，而是**我這一側沒有 live 證據**。兩軸皆 ≥ 8，可 ship。

---

## 1. 產物本身：**位元級可重現**（最強的一項）

我備份現檔後，直接重跑 `pipeline/build-observer.mjs`：

```
{"output":"…/market-observer.html","stocks":1975,"groups":60,"bytes":2052083,
 "sha256":"b97ac6862447c96318b0c0cecbb70e1cb6a2a958edc12d34acd8b50a06ff5526"}
```

- 重建前 sha = `b97ac686…ff5526`，重建後 sha = `b97ac686…ff5526`，**bytes 完全相同**（2,052,083）。
- 與 Root 宣稱的新檔 SHA **逐字相符**。
- 我先掃過 `build-observer.mjs` 找非決定性來源（`new Date()`／`Date.now`／`toISOString`／
  `Math.random`／`hrtime`）——**零命中**，所以這個重現不是碰巧。

**這一條把「發布的 bytes 是不是這些輸入產生的」從宣稱變成事實。**

## 2. 輸入鏈：建置真的吃了我核准的那份 policy

`score-impact-preview.json` 的 `source_hashes` 與現檔逐一比對：

| 來源 | preview 宣稱 | 現檔實算 |
|---|---|---|
| `evidence-rows-draft.json` | `59994e96…9baf25` | **相同** |
| `evidence-policy.json` | `139feeb8…7a29aa7` | **相同** |
| `r90-observer/observer-score-inputs.json` | `6fe63a0e…12b44d4` | **相同** |

所以 build 沒有讀到舊副本。`build-observer.mjs:26-27` 明確 gate：

```js
if (evidencePolicy.status !== 'APPROVED_FOR_OBSERVER') throw new Error('R91 evidence review not adopted');
```

**我第十五輪寫下的核准就是這道閘。** 同檔 `:20-24` 仍保留 R90 的 adoption hash gate。

## 3. 變更邊界：只有 catalyst，且只有四家動

`build-reviewed-scores.mjs:145-150` 有一道我認為最關鍵的守衛：
逐家把 `catalyst` 以外的欄位做 `sameJson` 比對，不同就 throw
（`Unexpected non-catalyst mutation`）。所以「估值、因子、權重全部沒動」不是宣稱，是程式擋住的。

`score-impact-preview.json` 的非零 delta 恰好四筆，與我前幾輪逐案裁決完全一致：

| 代號 | 舊 → 新 | delta | tier |
|---|---|---|---|
| 2345 智邦 | 14 → 0 | **−14** | `no_event`（事件在 Q3，撤銷） |
| 3017 奇鋐 | 14 → 20 | **+6** | `linked_research_bridge`（大和 20% 逐字入模型） |
| 6213 聯茂 | 14 → 20 | **+6** | `linked_research_bridge` |
| 3491 昇達科 | 0 → 14 | **+14** | `qualitative_only`（T/T/F，共識結論） |

6442、1560 本來就是 20 分不變；3231／6446／2883／1303 維持 14 分。**沒有意外項。**

## 4. 凍結三檔：未被碰

`2026-09-20-R88/teaching-freeze.json` 三個 sha 我逐一重算：

| 檔案 | 結果 |
|---|---|
| `課堂主稿.json` | **相符** |
| `奎叔完整備課-2026-09-15.html` | **相符** |
| `分享教材/classroom.html` | **相符** |

`分享教材/` 目錄裡只有 `market-observer.html` 的 mtime 是今天 16:00（我重建造成），
其餘全是 13:46–13:47。

## 5. 發布腳本：R90 的硬化全部保留，`baseline` 已替換

逐行讀過 `stage` / `publish` / `replay-remote`，R90 我要求過的機制都在：

- **replay 核准雜湊 gate**（`publish:27-36`）：檔案必須存在、長度 64、限 `[0-9a-f]`、
  且 `manifest_sha` 必須等於它，否則在**任何遠端變更之前**就 exit。
  我自己模擬 stage 重算：`materials/market-observer.html` 的 manifest 檔 sha =
  `c5556f33264f32010f531b015daaf5f7ba5469511ff084d15a593a20de1cede4`，
  與 `replay-approved-manifest.sha256` 的內容**相符**，也與 `replay.log` 的
  `manifest_sha256=` 相符。**三方對上。**
- **baseline 已替換為 R91 指定值**：`publish:53` 與 `replay-remote:5` 都硬性
  `test "$baseline" = 3cde9bfe5228ddc757d1a409c63f4164c5dc18d35f4595179db532700a11f836`。
- **pre-switch path+hash 盤點**（`publish:80-90`）：切換前列舉舊／新 release 的每個檔案 sha，
  `assert changed == {'materials/market-observer.html', '.jcv-r91-map-release.json'}`，
  通過才印 `RELEASE_FILE_BOUNDARY_PASS`。
- **原子切換**：`ln -s` → `mv -Tf` → `readlink -f` 驗證 → 再跑一次 `sha256sum -c`。
- **完整遠端輸出落檔**（`:100`）並 `grep -Fx 'RELEASE_FILE_BOUNDARY_PASS'`（`:101`），
  JSON 另存 `release_file_boundary_pass` 並 `assert`（`:109-110`）。這是 R90 我最後補強的那一項，保留。
- **payload 串流兩端對帳**：`tee` 出本機 sha 與遠端 `sha256sum` 比對（`:42-45`）。
- **拒絕既有目錄**：`test ! -e "$release" && test ! -L "$release"`（`:63-64`）。

`replay-remote.sh` 的隔離品質我也認可：用 VM 真 nginx 二進位與 `www-data` UID、
只把 alias 指向隔離 release、HTTP 取回後 `cmp` 對照本地 bytes、
**負向控制**（污染副本 → `sha256sum -c` 必須失敗，否則 `exit 1`）、404 控制、
前後各驗一次 `current` 未變。`replay.log` 的 `corrupt_copy_rejected=true current_unchanged=true`
與腳本邏輯對得上。

## 6. 後置驗證腳本：邊界是被 assert 的，不是被描述的

- `verify-live.py:25`：`assert changed == ('market-observer.html' in b['local_path'])`
  ——12 條公開路由裡**恰好一條**改變，而且必須是 map。`:28` 再重算凍結三檔。
- `register-single-asset.py`：`assert m[field]=='R88'`、`Version 94`、
  `version_id=='1789883290-ce5b'`、`frozen_teaching_files_unchanged is True`、
  `len(public_routes)==12`、`[changed]==['market_observer']`、
  逐檔重算凍結 sha，最後還 assert `private_artifact` 區塊寫入前後**字串完全相同**。

## 7. GO 的條件與我的方法論限制

**條件（執行時必須成立，我無法代驗）：**

1. `publish` 必須在遠端 `current` 仍為 `3cde9bfe…0a11f836` 時執行（腳本自己會擋，但若擋下請停，不要改 baseline 重試）。
2. `remote-publish.log` 必須含 `RELEASE_FILE_BOUNDARY_PASS` 那一行；`grep -Fx` 失敗即 STOP。
3. 發布後跑 `verify-live.py` 與 `register-single-asset.py`，任一 assert 失敗即 STOP 並回滾。
4. **發布前不要再改 `分享教材/market-observer.html`**。我為了重現重跑過 build，
   產出 bytes 相同（sha 未變），但任何後續改動都會讓 `replay-approved-manifest.sha256` 的
   gate 擋下——那是設計上正確的行為，不要繞過。

**我的限制（誠實標示）：**

- **replay 是二手的。** 我讀的是 `replay.log` 一行文字與腳本原始碼，**沒有連 VM**，
  無法證明那次 replay 真的在那台機器上跑過。方法論標籤 `stale-tree`。
- **瀏覽器收據也是二手的。** `browser.json` 我讀了、`check-browser.mjs` 我讀了
  （selector `.score-card`、`pageerror` 收集、`horizontalOverflow`、rect>0 可見性），
  但**我沒有自己開瀏覽器**。
- `scoreCardsVisible` 用 `getBoundingClientRect().width/height > 0` 判定。
  這種幾何斷言對「已渲染但被摺疊／被覆蓋」的元素鑑別力有限，
  建議之後改用 `checkVisibility()`。**本輪非阻擋**，因為卡片數與我靜態數出來的一致（見下）。

**一個容易誤讀的數字（非缺陷）：** `browser.json` 的 `scoreCardCount: 27` 不是 27 個方向。
我從 HTML 靜態數：`class` token 含 `score-card` 的 `<article>` 共 **27** 個，
其中帶 `score-rank` 的是 **20** 個（即 20 個方向，含並列名次），
另外 7 個是不排名的估值註記卡（`條件試算`／`淨值估價`／`年度預估換算`／`待建盈利模型`）。
瀏覽器數到 27 與靜態一致，但收據的欄位名會讓人以為方向數是 27，建議改名或加註。

## 8. 我上一輪的錯誤

第十五輪 §BJ3 我寫「3231 仍帶著 `inputs`／`earnings`」——**錯的**。
我重讀 `evidence-rows-draft.json`（mtime 15:53），3231 **根本沒有這兩個欄位**。
那是我沿用第十三輪對舊版草稿的閱讀，沒有對新版重查。Root 指正正確，**不影響核准**
（我當時的 `row_sha256` 是從現檔即時計算的，而且核准後用寫好的 policy 重跑 20/20 通過）。

這是今天第九次同一家族的錯誤，形狀換成了「**用舊版讀數描述新版檔案**」。
本輪我因此對每個要下結論的檔案都重讀了一次——也因此在 `replay-approved-manifest.sha256`
上避免了第十次：我 15:59 列目錄時它不存在，16:00 再查就有了（root 剛寫入），
如果我照第一次的結果寫「缺 replay 核准雜湊，NO-GO」，就會是一個假阻擋。
