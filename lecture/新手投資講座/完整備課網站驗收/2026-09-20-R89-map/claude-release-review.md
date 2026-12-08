# R89 全市場地圖單頁｜發布前複核

2026-09-20 · claude-opus-5 · **只讀複核。未改教材／manifest／Artifact／VM，未部署，未 commit／push。**
R88 講稿／簡報維持 V94 凍結，本輪完全沒碰。

## 裁決：**有阻擋，先不要發布。** 兩個 BLOCKER，我不自行修。

---

## BLOCKER 1｜7 張卡的標題與同一張卡的估值驗算互相矛盾（日期混淆，正是本輪要查的）

`headline` 是 9/16 那一版的字串，**reprice 只換了 `valuation`，沒有同步 headline**。
我比對 9/16 原輸入與 9/18 觀察輸入：**20/20 的 headline 一字未改**。

於是同一張卡上，摘要句印舊值、下面的估值驗算印新值：

```
公司           headline 說           估值驗算說      差
3231 緯創      基準估值空間 47.05%     44.29%
6446 藥華藥    base估值低於 9/16 現價   -3.06%      ← 日期本身是舊的
3661 世芯-KY   基準估值空間 14.4%      8.11%
2327 國巨      同窗情境估值空間 -10.36% -12.64%
2330 台積電    基準估值空間 16.73%     12.94%
2404 漢唐      同窗情境空間 11.31%      2.41%     ← 跨過 10% 計分級距
3029 零壹      同窗情境估值空間 3.98%   -0.59%    ← 正負號相反
```

**兩個特別嚴重：**
- **零壹 3029**：標題說「＋3.98%」，同一張卡的驗算是 **−0.59%**。正的變負的。
- **漢唐 2404**：標題說 11.31%，實際 2.41%。**11.31% 在 rubric 是有分數的級距（≥10 → 8分），2.41% 是 0 分**；
  它的估值分也的確從 4 掉到 0，所以標題與自己的分數也對不上。

頁首已經誠實寫了三個日期（底稿 9/15、估值 9/18、研究 9/16），
**但這 7 張卡把 9/16 的結論當成 9/18 的結論在講**。這就是 brief 要我特別查的「不同日期混淆」，而且它已經發生了。

**這是對外教材，不能帶著出去。** 處置（我不自行修）：headline 改由 `valuation.baseUpsidePct` 與
`priceDate` 產生，或把 headline 內的數字與日期整個拿掉，只留質性描述。
`視陽 28.11%` 不在此列——那是營益率不是估值空間，我核過。

---

## BLOCKER 2｜部署腳本**不是**只替換 market-observer

brief 要我確認「scripts 確實只替換 market-observer」。**答案是否。**

`publish-r89-map-vm.sh:39` 打包的是整個 `$STAGE`：

```bash
tar --no-xattrs -C "$STAGE" -cf - .
```

而 `$STAGE` 在打包前已經含有 `manifest.sha256`（`:19` 產生）與 `.payload-local.sha`
（`:40` 的 `tee >(… > "$STAGE/.payload-local.sha")`，process substitution 一展開就先把檔建好）。

**我在本機忠實重跑了同一條管線（不連線、不部署），連跑 10 次，結果穩定：**

```
payload.tar 內容：
  ./
  ./.payload-local.sha        ← 10/10 次都在
  ./course/  ./dashboard/  ./host/  ./signup/   ← 4 個空目錄
  ./manifest.sha256           ← 一定在
  ./materials/
  ./materials/market-observer.html
```

遠端 `:68` 是 `tar -xf "$stage/payload.tar" -C "$release"`，所以這些全部落進公開 release 根目錄。
`:69`／`:83` 的 `sha256sum -c manifest.sha256` **只驗那一個宣告的檔，從不斷言「其他檔沒動」**，
所以多出來的檔案不會讓任何檢查變紅。

而 `:77` 寫進 release 收據的是：

```json
"changed": ["materials/market-observer.html"]
```

**收據宣告 1 個檔，實際寫 3 個檔加 4 個目錄。** 內容本身沒有秘密（都是雜湊字串），
但這是未宣告的公開目錄變更，而且 `.payload-local.sha` 是純內部中繼檔，不該出現在公開 release 裡。

處置（擇一，我不自行修）：`tar -cf - ./materials/market-observer.html`；
或 `--exclude=manifest.sha256 --exclude=.payload-local.sha`；
或把 `.payload-local.sha` 寫到 `$STAGE` 之外。**另外建議遠端加一條「除 manifest 宣告外無新增／異動檔」的斷言**，
否則同一個破口下次換別的中繼檔還會再穿過去。

---

## 觀察 3｜瀏覽器與版面證據綁到了另一個檔

不是阻擋，但會讓人以為驗過的是要出貨的那一頁。

```
preview-layout.json.html_sha256 = 88f1abe2b519793b…
   observer-preview.html        = 88f1abe2b519793b…   ← 相符（研究預覽頁）
   market-observer.html         = bf2d6ad5c8ef0267…   ← 這才是要部署的檔，不是它
```

`r89-map-browser.json` 的內容是：

```json
{"searched":"6213","sameDateValue":"36.47%","dims":{"client":390,"scroll":390},"errors":[]}
```

**沒有被測頁面的 sha、沒有卡片或評分列的計數。** 所以 brief 說的「20評分 browser PASS」這一項，
在這份收據裡查不到對應欄位；`390px` 與 `搜尋6213` 有，但綁不到具體檔案。

`adoption.json` 的 5 個 sourcehash 我自己重算**全部相符**，但它 pin 的是研究輸入
（`direction-score-inputs.json`、`r72-…json`、`observer-score-inputs.json`、`build-comparison.mjs`、`review.md`），
**沒有 pin 真正要出貨的 `分享教材/market-observer.html`。**

處置：瀏覽器收據加上被測檔的 sha256 與 `scoreRows` 計數；adoption 或 replay 收據把出貨檔一起 pin。

---

## 通過的部分（我自己驗的）

**F1–F4／C／D1／D2 在出貨頁上都看得到落地：**

```
'價格基準：2026-09-18(Fri)'      1 次
'價格基準：2026-09-16（Wed）'     0 次      ← D1 修好了
'取符合條件的前3名'               1 次      ← D2/F5 修好了
originalBasis 洩到頁面            0 次
score-table 列數                 20
6213 與 36.47% 同時存在           是
```

**日期分層在頁首是誠實的，而且是資料驅動不是寫死**（`build-observer.mjs:92`）：

```
市場底稿行情截至 2026-09-15（星期二）；20方向估值空間採 2026-09-18(Fri) 收盤；研究整理於 2026-09-16（星期三）。
這是固定快照，並非即時行情。
```

三個日期各自標明是什麼，來源分別是 `manifest.as_of` / `scoreInput.price_date` / `manifest.research_date`。
`:38` 也把 `valuationPriceDate` 帶到個股列。**這一層做得對**——問題只出在 headline 沒跟上（BLOCKER 1）。

`build-observer.mjs:23` 讀的確實是已審的
`q4-selection-20260917/proof-extension/r89-observer/observer-score-inputs.json`，不是未審的原輸入。

**部署腳本其他部分是穩的**：`:53` 釘 baseline
`28c9db4471efbd4402f347ebf36817621da97a03f4e702edbb668e72ceaaab49`（與 brief 一致）；
`:63-64` 先確認 release 與 next 都不存在才動手；`:67` 先整份複製現行 release 再覆蓋；
`:80-81` 用 `ln -s` + `mv -Tf` 原子換版；`:82-83` 換版後再驗一次；
`:27-36` 要求 replay 核准雜湊存在、長度 64、只含 hex、且與本次 restage 相同——**restage 漂移會在任何遠端寫入前就擋掉**。
`replay-remote.sh` 有 corrupt-copy 反例（`:15-17` 故意讓損壞副本通過就 FAIL）與 nginx replay，並用 `trap … EXIT` 收掉 nginx。

---

## 一個建議（非阻擋）

`publish-r89-map-vm.sh` **沒有 `trap rollback ERR`**（`grep -c trap` = 0），
而同專案的 `deploy-manual-price.sh` 有。`:81` 之後若有任何一步失敗，`current` 已經指向新 release，
`set -e` 只會讓腳本停住、不會復原。建議比照補上回滾。

---

## 結論

- **BLOCKER 1（教材內容自相矛盾）與 BLOCKER 2（部署不只換一個檔）都要先修，我沒有自行修。**
- 觀察 3 建議一併補，否則「browser PASS」與出貨檔之間缺一條綁定。
- 修好之後要重跑的最小集合：重建 `market-observer.html` → 重跑瀏覽器收據（含頁面 sha 與列數）→
  replay（含 corrupt-copy 反例）→ 才走 publish。
- root 規劃的「真 VM 隔離 nginx replay + corrupt-copy negative 之後才發布」順序是對的；
  但 BLOCKER 1 是內容問題，replay 驗不到它，必須在重建頁面那一步解掉。

## 我的邊界

- **未部署、未連線 VM**。BLOCKER 2 的證據是我在本機忠實重跑同一條 tar 管線得到的（10/10 穩定），
  不是在 VM 上觀察到的。
- **未用瀏覽器開** `market-observer.html`；20 列、6213、36.47% 是我從 HTML 原始碼數出來的，
  不是渲染後量的。390px 的實際渲染我沒有看過。
- 未執行 `build-observer.mjs`，驗的是它已經寫出來的輸出。
- 未改任何檔、未 commit／push、未碰 Artifact 與 VM。

---

# 追加複核（第二輪）｜2026-09-20 · claude-opus-5

只讀。未部署、未連線 VM、未改任何檔、未 commit／push。R88／V94 維持凍結。

## 裁決：**BLOCKER 1、2 都解除；但出現 BLOCKER 3，仍不可發布。**

---

## BLOCKER 1 ✅ 解除

7 張卡我逐一重配對，**全部相符，0 不一致**：

```
公司          headline     估值驗算
3231 緯創      44.29%  =  44.29%
3661 世芯      8.11%   =  8.11%
2327 國巨      -12.64% =  -12.64%
2330 台積電    12.94%  =  12.94%
2404 漢唐      2.41%   =  2.41%
3029 零壹      -0.59%  =  -0.59%
6446 藥華藥    「base估值低於 9/18 收盤價」   （舊的 9/16 已改掉）
```

而且每個數字後面都加了「（9/18）」的日期戳，**比我原本要求的更明確**——
讀者不必回頭找頁首就知道這個百分比屬於哪一天。
零壹從「＋3.98%」改成「−0.59%」、漢唐從 11.31% 改成 2.41%，兩個會誤導的都正過來了。

**沒有數字的那些 headline 我也一併檢查了質性宣稱有沒有隨換日失效**：
中砂「基準估值為負」（−39.95）、華城／欣興／昇達科「基準估值低於現價」（−40.64／−43.91／−64.01）——
換成 9/18 之後**仍然成立**。視陽的 28.11% 是營益率不是估值空間，不在此列（我核過）。

## BLOCKER 2 ✅ 解除（兩道都補上了）

**payload 這道**：`:39` 改成 `tar -C "$STAGE" -cf - materials/market-observer.html`。
我在本機忠實重跑同一條管線，**tar 內容只剩一個項目**：

```
materials/market-observer.html
```

`manifest.sha256`、`.payload-local.sha`、4 個空目錄**全部不再進 payload**。
`stage-r89-map-vm.sh:25` 也同步改了，兩支腳本一致。

**邊界這道（新增，而且做得比我建議的好）**：`:80-90` 在 **`ln -s`／`mv -Tf` 之前**跑

```python
def inventory(p):
 return {str(f.relative_to(p)):hashlib.sha256(f.read_bytes()).hexdigest() for f in p.rglob('*') if f.is_file()}
changed={k for k in a.keys()|b.keys() if a.get(k)!=b.get(k)}
assert changed=={'materials/market-observer.html','.jcv-r89-map-release.json'},changed
```

三個地方值得點名：
- **是 path＋hash，不是只比檔名**——所以覆寫也抓得到，不是只抓新增／刪除。
- **取兩邊 key 的聯集**，刪檔也會現形。
- **用 `==` 精確集合相等，不是子集**——多一個檔就紅。
- 位置在換 symlink **之前**，所以擋得住而不只是事後發現。

## BLOCKER 3 🔴 新增｜replay 核准的是**修正前**的頁面

這是本輪最重要的發現。`replay-approved-manifest.sha256` 的值是 `b3fd2394…`。
我把它反推回去，它對應的 manifest 內容是：

```
bf2d6ad5c8ef02670036d4a70e3122b61e51e40c6f69570ac10e5c4d2fea35f9  materials/market-observer.html
```

`bf2d6ad5…` 是**修正前**那一份 market-observer.html——就是帶著 7 張矛盾卡片的那一版。
現行檔案是 `ec1038e8…`。`replay.log` 記的 `manifest_sha256=b3fd2394…` 也是同一份。

**檔案時間戳直接證實順序：**

```
replay-approved-manifest.sha256   14:05:00   ← replay 核准
replay.log                        14:05:00
publish-r89-map-vm.sh             14:06:37
分享教材/market-observer.html       14:06:37   ← 修好的頁面，比 replay 晚 1 分 37 秒
```

**replay 跑在修正之前，之後頁面才被重建。** 訊息說「已重新 stage/replay」，
但這兩個產物的內容與時間都指向舊 bytes，**沒有一份證據顯示 replay 對 `ec1038e8…` 跑過**。

**好消息是閘門是 fail-closed 的**：`publish-r89-map-vm.sh:23` 會用現行檔重算 manifest
（我算出來是 `49ee2777…`），`:35-36` 拿去比 `b3fd2394…` 不相等就

```
restage內容漂移：replay=b3fd2394… restage=49ee2777…
```

**在任何遠端寫入之前就 exit 1。** 所以現在跑 publish 不會弄髒 VM，只會失敗。
但這代表**目前的狀態不是「可以發布」，而是「會被自己的閘門擋下來」**。

處置：對 `ec1038e8…` 重跑 replay（含 corrupt-copy 反例），
讓 `replay-approved-manifest.sha256` 更新成 `49ee2777…`，`replay.log` 一併重生。
在那之前 **publish 不要跑**——不是因為危險，是因為它一定失敗。

---

## 觀察 4｜`assert` 在 `PYTHONOPTIMIZE` 下會整條消失，而且仍然印 PASS

遠端邊界檢查（`:88`）與 `verify-live.py`（`:8, :23, :25, :28`）都用 `assert` 當閘門。
`python3 -` 沒帶 `-O`，但**只要環境有 `PYTHONOPTIMIZE=1`，所有 assert 會被剝掉**，
而下一行的 `print('RELEASE_FILE_BOUNDARY_PASS')`／`print('BOUNDARY_PASS: …')` **照印不誤**。

也就是說：閘門失效時的輸出，跟閘門通過時**一模一樣**。
處置：改成 `if not …: raise SystemExit('...')`，或在腳本開頭加
`assert __debug__ or sys.exit('PYTHONOPTIMIZE disables this gate')`。

## 觀察 5｜BOUNDARY_PASS 沒有留在收據裡

遠端印出的 `RELEASE_FILE_BOUNDARY_PASS` 走 stdout，被 `remote_json` 一起吃進去；
本機 `:93` 的 `raw = …splitlines()[-1]` **只取最後一行的 JSON**，前面那行就此丟掉。
`remote-publish.json` 裡因此**看不到邊界檢查跑過**。
處置：把它併進 JSON（例如 `data['file_boundary']='PASS'`），否則收據無法自證這一關。

## 觀察 6｜`verify-live.py:30` 的「1 changed, 11 unchanged」是寫死的字串

我數了 R88 的 reread：`live-http` 7 routes ＋ `service-http` 5 routes ＝ **12**，
所以這輪「1 改 11 不改」剛好是對的。但那句話是字面值、不是從 `boundary` 算出來的，
route 數一變它就會說謊。處置：改成 f-string 由實際計數產生。

---

## 通過的部分（我自己驗的）

- **browser 收據已綁上出貨檔**：`r89-map-browser.json` 的
  `html_sha256 = ec1038e86177bc54…`，與現行 `market-observer.html` **逐字相符**。
  `searched:"6213"`、`sameDateValue:"36.47%"`、`dims{client:390,scroll:390}`、`errors:[]`。
  觀察 3 解除。（仍然沒有 `scoreRows` 計數欄，但檔案綁定這件事已經成立。）
- **凍結教材未動**：`teaching-freeze.json` 的 3 個檔
  （`課堂主稿.json`、`奎叔完整備課-2026-09-15.html`、`分享教材/classroom.html`）
  我自己重算 sha256，**3/3 相符**。R88 教學凍結完好。
- `verify-live.py:25` 的 `assert changed==('market-observer.html' in b['local_path'])`
  是逐 route 的精確邊界（不是「至少有一個改」），方向正確。
- baseline 仍釘 `28c9db4471efbd4402f347ebf36817621da97a03f4e702edbb668e72ceaaab49`，
  `:63-64` 先確認 release／next 不存在，`:80-81` 原子換版，`:82-83` 換版後再驗——這些都沒退化。

---

## 結論

| 項目 | 狀態 |
|---|---|
| BLOCKER 1 headline 與估值矛盾 | **解除** |
| BLOCKER 2 payload 不只一個檔 | **解除**（payload ＋ 換版前 inventory 斷言） |
| 觀察 3 browser 證據沒綁出貨檔 | **解除** |
| **BLOCKER 3 replay 核准的是修正前頁面** | **未解除，不可發布** |
| 觀察 4 assert 在 PYTHONOPTIMIZE 下靜默失效 | 建議修 |
| 觀察 5 BOUNDARY_PASS 未進收據 | 建議修 |
| 觀察 6 「1 changed, 11 unchanged」寫死 | 建議修 |
| 缺 rollback trap（第一輪提的） | 仍未補，建議 |

**發布前唯一必做**：對 `ec1038e8…` 重跑 replay（含 corrupt-copy 反例），
更新 `replay-approved-manifest.sha256` 至 `49ee2777…` 並重生 `replay.log`。
其餘四項是韌性改善，不擋這一次。

## 我的邊界

- **未部署、未連線 VM。** BLOCKER 3 是從 `replay-approved-manifest.sha256` 反推 manifest 內容
  ＋ 檔案 mtime 推得的，不是在 VM 上觀察到的。
- **未用瀏覽器開** `market-observer.html`；headline 與估值的配對是我從 HTML 原始碼解析出來的，
  390px 的實際渲染我沒看過（browser 收據說 PASS，但那是 root 跑的，我只核了它綁的 sha）。
- 未執行 `build-observer.mjs`、未跑任何部署腳本；tar 內容是我在本機忠實重跑同一條管線得到的。
- 未改任何檔、未 commit／push、未碰 Artifact 與 VM。

---

# 追加複核（第三輪）｜B3 結案｜2026-09-20 · claude-opus-5

只讀。未部署、未連線 VM、未改任何檔、未 commit／push。R88／V94 維持凍結。

## B3 ✅ 結案 — 我自己推導過，不是採信回報的數字

我沒有拿 `49ee2777…` 當既成事實，而是從現行檔案重新推一次 manifest：

```
現行 market-observer.html            sha256 = ec1038e86177bc54166e5cafbba452e1366fa50531ee1f00aeb6b04e31524aff
組出 manifest 內容 'ec1038e8…  materials/market-observer.html\n'
sha256(manifest)                            = 49ee277748410004922efc294191284b01e513cc44498605be24525fc07721eb
replay-approved-manifest.sha256             = 49ee277748410004922efc294191284b01e513cc44498605be24525fc07721eb   MATCH
replay.log 的 manifest_sha256                = 49ee277748410004922efc294191284b01e513cc44498605be24525fc07721eb   MATCH
```

`replay.log` 現在是：

```
materials/market-observer.html: OK
materials/market-observer.html: OK
REPLAY_PASS path=/tmp/course-r89-map-hub-replay.qKsJj5
            baseline=…/releases/28c9db4471efbd4402f347ebf36817621da97a03f4e702edbb668e72ceaaab49
            manifest_sha256=49ee2777…  corrupt_copy_rejected=true  current_unchanged=true
```

路徑換成 `qKsJj5`（上一份是 `zwhkX9`），baseline 未變，負測 `corrupt_copy_rejected=true`，
`current_unchanged=true` 表示 replay 沒有動到線上。

**時間順序也反過來了**：

```
分享教材/market-observer.html       14:06:37   ← 修好的頁面
replay-approved-manifest.sha256   14:07:43   ← 現在晚 1 分 06 秒
replay.log                        14:07:43
```

**replay 現在確實跑在修正之後、對的是出貨的那一份 bytes。B3 解除。**

### 關於「我讀到舊檔」這件事，講清楚就好

我第二輪讀到的那個狀態是真的：當時 `replay-approved-manifest.sha256` 的內容是 `b3fd2394…`，
我反推出它對應 `bf2d6ad5…`（修正前那版），而且當時 replay 產物（14:05:00）確實早於頁面（14:06:37）。
**那個快照下的結論是對的。** root 對修正版的 replay 在 14:07:43 落檔，晚於我的讀取，所以現在被取代了。

值得留下的是：**這個差異之所以看得出來，正因為核准檔是 hash-pinned 而不是一句「已 replay」。**
內容比對加 mtime 兩邊都指向同一個結論，換成現在也同樣兩邊都指向「已對齊」。這個設計兩個方向都有鑑別力。
而且就算沒有人發現，`publish-r89-map-vm.sh:35-36` 也會在任何遠端寫入前把不一致擋下來——
root 說的「部署本身仍強制 restage hash 相同才可換 symlink」我核過，屬實。

## 發布裁決：**阻擋全部解除，可以發布。**

| 項目 | 狀態 |
|---|---|
| BLOCKER 1 headline 與估值矛盾 | **解除**（7/7 相符，含「（9/18）」日期戳） |
| BLOCKER 2 payload 不只一個檔 | **解除**（payload 單檔 ＋ 換版前 path+hash inventory 斷言） |
| BLOCKER 3 replay 核准舊頁面 | **解除**（49ee2777… 我自己推導相符；replay 晚於修正） |
| 觀察 3 browser 證據沒綁出貨檔 | **解除**（html_sha256 = ec1038e8… 相符） |

**沒有未解除的阻擋項。**

## 仍然建議（都不擋這一次，留給下一輪）

1. **`assert` 在 `PYTHONOPTIMIZE` 下靜默失效，而且照印 PASS**（遠端邊界檢查、`verify-live.py`）。
   閘門失效時的輸出與通過時一模一樣，這是四項裡唯一有「假綠」風險的。
2. `RELEASE_FILE_BOUNDARY_PASS` 被 `splitlines()[-1]` 丟掉，沒進 `remote-publish.json`。
3. `verify-live.py:30` 的「1 changed, 11 unchanged」是寫死字串（現行 12 routes 剛好對）。
4. `publish-r89-map-vm.sh` 仍無 `trap rollback ERR`。

## 我的邊界

- **未部署、未連線 VM。** replay 是否真的在 VM 上跑過、nginx 是否真的用同一個 binary／UID 起來，
  我看到的只有 `replay.log` 的文字與雜湊；**我沒有在 VM 上觀察到那個 replay**。
  我能自己證明的是：核准雜湊確實對應現行出貨檔，且時間晚於修正。
- **未用瀏覽器開** `market-observer.html`；390px 與搜尋 6213 的渲染我沒看過，
  只核了 browser 收據綁的 sha 與現行檔相符。
- 未改任何檔、未執行任何部署腳本、未 commit／push、未碰 Artifact 與 VM。
