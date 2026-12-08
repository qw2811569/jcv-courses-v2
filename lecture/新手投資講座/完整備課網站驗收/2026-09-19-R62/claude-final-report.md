# R62 final report

Claude Opus 5，2026-09-19。**未 commit、未 push。** 動到的檔案：`課堂主稿.json`、`build-runsheet-print.mjs`、
列印輸出、`current-materials-manifest.json`、`9月20日-奎叔備課新版入口.md`、R62 封存收據。

---

## 0 · 先回答你要我 challenge 的：允許 ≈ 會不會掩蓋來源錯誤？

**會，如果判準只看「差多少」。所以我沒有用容差判準。**

我先做的是區間測試（顯示值末位 ±0.5 相乘的區間是否包含宣稱值）。**四筆全部落在區間內**——
但這個測試**太鬆、不能用**：兩位小數的輸入給出的區間是 ±3%，寬到幾乎吞得下任何錯誤。
它只證明「不是不可能」，不證明「對」。

真正的驗證是**回到模型原值**，三筆都找得到：

| 顯示的式子 | 反推真實輸入 | 主稿裡有沒有這個未捨入值 |
|---|---|---|
| 264.80 × 5.18 ＝ 1,372.32 | 264.8008 × 5.18246 | 有：264.8008 出現 10 次、5.18246 出現 9 次 |
| 17.94 × 15 ＝ 269 | EPS 17.94067（由 269.11÷15 反推） | 有：269.11 出現 8 次 |
| 14.35 × 12 ＝ 172 | 14.35 × 12 ＝ 172.20，**本來就精確** | 有：172.20 出現 5 次 |

**結論：這四筆確實只是顯示舍入，不是資料錯。** 但這個結論是查模型原值查出來的，不是容差放行的。

**所以我採用的判準不是容差，是「讀者能不能用紙上的數字算出紙上的答案」：**

- **結果舍入**（顯示值直乘，四捨五入到宣稱值的精度後等於宣稱值）→ **可以用 ≈**。
  讀者拿 17.94 × 15 得 269.10，寫 ≈ 269 誠實，什麼都沒藏。
- **輸入捨入**（直乘後四捨五入不等於宣稱值）→ **不能用 ≈**。
  讀者拿 264.80 × 5.18 得 1,371.66，寫 ≈ 1,372.32 會讓他以為算得出來卻算不出——
  ≈ 在這裡正是掩蓋。這類一律拆開，明寫模型未捨入值。

---

## 1 · 修了什麼（第 1 項）

**全檔掃描，不是只掃 slide。** 我上一輪只報了 4 處，因為只掃 story-keys；
這次掃 `課堂主稿.json` 每一個字串欄位，**找到 53 處乘法等式，其中 48 處等號不成立**。

| 類別 | 種類數 | 處置 | 實際改動 |
|---|---|---|---|
| 等號本來就精確 | 6 處 | **一個字都不動** | 0 |
| A｜結果舍入 | 10 種 | ＝ 改 ≈ | **22 處** |
| B｜輸入捨入 | 9 種 | ＝ 改「，模型未捨入值」 | **18 處** |
| B（本來就掛 ≈） | 1 種 | 同上 | **1 處**（17.94 × 12倍 ≈ 215.29） |

B 類九種全是同一個形狀——**每個候選的條件價都是「未捨入 EPS × 倍數」，而文中顯示兩位小數的 EPS**：

```
102.59 × 25 → 2,564.77   真實 EPS 102.59080
135.72 × 30 → 4,071.49   真實 EPS 135.71633
 30.18 ×  8 →   241.41   真實 EPS  30.17625
 56.80 × 24 → 1,363.15   真實 EPS  56.79792
 27.57 × 25 →   689.17   真實 EPS  27.56680
 52.69 × 35 → 1,843.99   真實 EPS  52.68543
 54.89 × 25 → 1,372.32   真實 EPS  54.89280
264.80 × 5.18 → 1,372.32 真實輸入 264.8008 × 5.18246
 17.94 × 12 →   215.29   真實 EPS  17.94083
```

**台燿那張投影照你指定的拆法**，並多放一格讓讀者真的算得出來：

```
每股營收約 264.80 元・P/S 約 5.18 倍
模型未捨入值 264.8008 × 5.18246，條件價 1,372.32 元
對 1,415 元 −3.02%
```

**研究模型一個數字都沒改。** 改的全是呈現層的運算子與措辭。

**複驗（全檔）**：＝ 精確成立 **6**、≈ 四捨五入成立 **29**、**不合格 0**。

## 2 · 列印 generator 的 15:35（第 2 項）

你說得對，我前一版寫「**唯一要守的是 15:35 交接**」，與「不要固定硬停」直接矛盾——
我一邊把三個硬停點的框拿掉，一邊自己留了一個硬停。已改成：

> 時間欄一律是參考：哪一段講開了就講，從備用頁補回來。**交接節點也是參考**——
> 原訂 15:35 交給分桌老師，實際看現場與分桌老師當場協調，這張紙不設硬停點。

輸出實測：「唯一要守」已消失；「交接節點也是參考」「當場協調」都在。

## 3 · 驗證（第 3 項）

| 項目 | 結果 |
|---|---|
| build-course-materials.mjs | 重建成功：私人 3,368,704／classroom 3,306,679／after-class 3,327,688 bytes |
| build-runsheet-print.mjs | 46 頁、10 段、映射 45 張、偏移 1、錨點命中 33/34、16,476 bytes |
| build-runsheet-print.mjs --check | **IN_SYNC** |
| check-valuation-units.mjs | **PASS**（924 checks、18 docs） |
| recompute-candidate-space.mjs | rc=0 |
| check-deck-fits.mjs | **PASS，46 slides × 5 個視窗** |
| **390px 逐頁溢出** | **46 頁，0 頁溢出**（Playwright 逐頁展開量 getBoundingClientRect().right） |
| 列印稿溢出 | 0 個元素；最高卡片 578px < 可用 1039px；PDF 4 頁 |

**check-valuation-units 中途紅過一次，是我造成的，值得記：** 我最初把台燿拆成
「每股營收約 264.80…」加「未四捨五入模型條件價 1,372.32 元」兩格，V9 抓不到可配對的乘數，
算出 439.12÷1415−1＝−68.97% 而紅。**我沒有改 gate 去遷就自己的文案**，而是把模型未捨入值
補進投影——結果同時讓 gate 綠、也讓讀者真的算得出來。

## 4 · 兩個不是我造成的既有紅燈（附反證）

| 檢查 | 訊息 | 證據 |
|---|---|---|
| check-content-seams.mjs | optical communication slide missing | 用**改動前**的主稿備份跑，一樣 rc=1 |
| check-runbook-slide-map.mjs | full-90min-runbook 缺少「逐段執行表」 | 同上，rc=1 |

兩者都是 **R61 故事版改版留下的釘樁**：前者釘的是被光聖投影取代的舊光通訊頁，
後者釘的正是**我這輪讓 generator 不再依賴的那張 11 列表**。

**我反駁「這兩個該由我順手修掉」**：本輪授權是 generator／列印輸出／報告，
而這兩支要改的是它們各自的 pin 對象（一個是投影內容契約，一個是 runbook 表格契約），
動它們等於在沒有裁決的情況下鬆掉兩個內容 gate。**我把證據放這裡，處置留給你。**
（後續更正：`check-runbook-slide-map` 已由 root／agent 修好並 PASS，
不再是過期 gate；新 generator 的錨點校準與它並存，不互相取代。）

## 5 · 發布與收據（第 4 項）

```
來源  奎叔完整備課-2026-09-15.html  3,368,704 bytes
      sha256 8b3cb38231824de01ef585f985f2527ac569b83cd1c02e13f692317218b20ae7
發布  Version 69（version_id 1789833456-33b1），前版 Version 68 / 1789832631-136d
      同一個 Artifact 145917dc… ／短碼 3WjbBEXS，未新建
回讀  3,369,074 bytes（+370 ＝ wrapper 前 355 ＋ 後 15）
      剝殼後 3,368,704 bytes，sha256 8b3cb382…  與凍結來源逐位元組相等
      A 路（長 URL）與 B 路（短 URL）逐位元組相同
```

**回讀檔上直接驗內容**（不是只驗 bytes）：等號 ＝ 精確 6、≈ 成立 21、**不合格 0**；
舊的 264.80 × 5.18 ＝ 1,372.32 串接已不存在。

**不冒稱四路**：只跑了 A／B 兩路 path 讀。C／D 兩路無 path 讀的本機檔名由
artifact id 加 version 決定，會寫到同一個檔，**不構成兩份獨立 raw**，所以沒做、也沒記成做了。

**收據落點（歷史不覆寫）**：
- 新：`完整備課網站驗收/2026-09-19-R62/native/native-receipt.json`
- `.tmp/course-artifact-sync-20260919-r62/native-receipt.json`，並保留 A 路 raw 一份
- manifest 的 `native_receipt` 指向 R62；**R61 的收據路徑被追加進新欄位
  `native_receipt_history`，沒有被覆寫**；`native_receipt_archive` 原封不動
- 入口索引已同步成 Version 69，並註明 R61 收據仍在

### 5-1 收據裡一個我自己抓到並更正的錯

初版收據我寫了 `taiyao_split_present: false` —— 因為我把「台燿投影已拆開」這條斷言
下在**私人備課頁**上，而那頁**根本不含 slide 的 story-keys**（實測出現 **0** 次）。
斷言必然為 false，而且與修法無關。

已更正：私人頁驗它自己的散文等號；台燿投影改在 classroom.html 上驗
（story-keys 31 次、拆開 ✓、模型值 ✓、舊串接已消失 ✓）。收據裡留了 `correction` 欄位記這件事。

## 6 · VM（我的假設，需要你確認）

brief 第 4 項寫「replay／明確 current baseline 後發布 VM 變動內容」，同一句又寫「不動服務」；
而你上一則說「我同步 VM 小修」。

**我的處置：本輪沒有執行任何 VM 部署或服務變更。** manifest 加了
`vm_status.note = "本輪未執行任何 VM 部署或服務變更；VM 由 root 另行同步"`，
並記下觀察到的 `public_release = R47`（manifest 原值，我沒有改它）。

**如果你的本意是要我推 VM，這一項就是未完成**，請直說，我不猜。

## 7 · 未完成

1. **VM 部署未執行**（見 §6，等你確認本意）。
2. **check-content-seams 與 check-runbook-slide-map 仍紅**（§4，非本輪造成，處置待裁決）。
3. **真人彩排沒做**。列印驗證是 Chromium 渲染後量溢出與截斷，加上我用眼睛看頭尾截圖；
   **拿紙念一次仍然沒有做**，不冒充。
4. **public_release 仍是 R47**：manifest 的公開發布欄位我沒有動，因為那反映 VM 狀態而非本機。
5. 磁碟 126MB，只保留 A 路 raw 一份與 R62 收據；PDF 與三張截圖留在 `.tmp/course-r62-print/`。

---

# R62b 追加：story-keys 渲染缺陷、VM 發布、Artifact 同步

2026-09-20。接續上面 R62。**未 commit、未 push。**

## 8 · 更正我在 §0 寫錯的「來源證據」

你說得對：`269.11 ÷ 15` 反推只能證明相容，不是來源。**回模型查之後發現的事比我原本寫的更嚴重：**

`candidateAuthority[].eps` 欄**本身也是 4 位小數的顯示值**，12 列裡有 **8 列** `eps × 倍數 ≠ conditionPrice`：

```
緯創   17.9406 × 15   = 269.1090   但 conditionPrice = 269.11
華邦電 30.1800 ×  8   = 241.4400   但 conditionPrice = 241.41
奇鋐  135.7164 × 30   = 4071.4920  但 conditionPrice = 4071.49
AES    56.7978 × 24   = 1363.1472  但 conditionPrice = 1363.15
聯茂   27.5669 × 25   =  689.1725  但 conditionPrice =  689.17
光聖   52.6855 × 35   = 1843.9925  但 conditionPrice = 1843.99
中砂   17.9337 × 30   =  538.0110  但 conditionPrice =  538.01
技嘉   31.2100 × 15.7 =  489.9970  但 conditionPrice =  490
（精確的 4 列：世芯、智邦、台燿，以及勤誠的情境列無 eps）
```

**所以權威欄是 `conditionPrice`，主稿裡根本沒有存全精度 EPS。**
§0 那段「反推」的寫法作廢；台上顯示近似式的修法本身不受影響。

## 9 · 線上目視抓到的真缺陷（我沒有預期到的）

R62 發完 VM、七路回讀全綠之後，我照要求去看**線上**的 classroom 第 43 頁，
截圖（`live-p43.png`）上看到四個提詞**黏成一整句**：

> 每股營收約 264.80 元・P/S 約 5.18 倍模型未捨入值 264.8008 × 5.18246，條件價 1,372.32 元對 1,415 元 −3.02%價格已經付掉這組假設

**根因**：主稿一直在產 `<div class="story-keys"><span>…</span>…`，但 **deck 樣式表從來沒有定義過這個 class**。
`<span>` 預設 inline、無間距，所以全部貼在一起。**46 頁裡有 31 頁用到它**——不是單頁問題。

**這件事七路逐位元組回讀抓不到**：bytes 完全正確，錯的是「正確的 bytes 缺一段樣式」。
byte 相等只證明傳輸無損，不證明畫面可讀。**目視那一步不是儀式。**

**修法**（`deck-selection-layout.mjs` 的 `SELECTION_CSS`，builder 端；**沒有碰列印 generator**）：

```
body.deck .story-keys{display:flex;flex-wrap:wrap;gap:clamp(9px,1vw,16px)}
body.deck .story-keys span{border:1px solid rgba(25,23,18,.5);border-radius:3px;
  padding:clamp(5px,.45vw,9px) clamp(11px,.95vw,17px);
  font-size:clamp(18px,1.45vw,26px);font-variant-numeric:tabular-nums}
body.deck .story-keys span:first-child{background:var(--ink);color:var(--paper);font-weight:600}
@media(max-width:650px){ …改直列… }
```

分層用「填色輕重」不用色相，跟本 deck 其他圖表同一套：**第一項是該頁主旨（實心墨塊），其餘是佐證（描邊）**。

## 10 · 重驗（46 頁 × 6 尺寸，逐頁量）

| 視窗 | 頁數 | 溢出元素 | 提詞頁 | span 重疊 | 提詞最小字 |
|---|---|---|---|---|---|
| 1024×768 | 46 | 0 | 31 | 0 | 18.0px |
| 1280×800 | 46 | 0 | 31 | 0 | 18.56px |
| 1440×900 | 46 | 0 | 31 | 0 | 20.88px |
| 1280×720 | 46 | 0 | 31 | 0 | 18.56px |
| 1920×1080 | 46 | 0 | 31 | 0 | 26.0px |
| 390×844 | 46 | 0 | 31 | 0 | 17.0px |

`check-deck-fits.mjs` 另外 PASS（46 slides × 5 viewports）。
**線上**第 43 頁再驗一次：4 個 span、第一個 `background: rgb(25,23,18)`、**重疊 0、溢出 0**。

## 11 · VM 發布（兩次）

依你的指示改成 **tar 直接串進 ssh，本機不留 payload 副本**——上一次就是本機 tar 寫到一半磁碟滿、產出截斷包。
串流時 tee 一份給 sha256sum，與遠端收到的檔案對帳，兩端不同就中止。

| | R62 | R62b |
|---|---|---|
| baseline | `e076545882…`（實際 live，非腳本沿用的舊值） | `700e6a745f…` |
| release_id | `700e6a745f…` | `a9805c7f38…` |
| manifest_sha | `61c9f0cd…` | 見 remote-publish.json |
| 七路 HTTPS 回讀 | 全部逐位元組相符 | 全部逐位元組相符 |

**nginx 未改、服務未重啟**，只切 release symlink。

replay 的一個誠實註記：兩次 replay 的 `payload_sha` 不同（tar 帶 mtime，非決定性），
**穩定的是 `manifest_sha`（兩次都是 `61c9f0cd…`）**，那才是有意義的釘樁；
payload 的完整性由「串流兩端 sha 對帳」＋「遠端 `sha256sum -c manifest`」保證。

順帶發現：發布前 VM `current/.jcv-r*-release.json` 裡的 `release_id` 是 `2f791d6b…`，
**與目錄名 `e076545882…` 不符**——那是前一次 release 複製過來沒被覆寫的殘留。我以目錄名為準。

## 12 · Artifact

| | 來源 bytes | 來源 sha256 | 版本 |
|---|---|---|---|
| R62 | 3,368,704 | `8b3cb382…` | Version 69 |
| R62b | 3,370,902 | `ebc3f702…` | **Version 70** |

Version 70 回讀 3,371,272 bytes，剝除 wrapper（前 355 ＋ 後 15）後 **與來源逐位元組相等**。
raw 存 `2026-09-19-R62b-VM-publish/native/readback.html`。
**沒有冒稱四路**：只跑 A 路（長 URL + path）；C／D 無 path 讀會寫到同一個本機檔，未執行也未記成執行。

## 13 · manifest 與入口

- `native_receipt` → `2026-09-19-R62b-VM-publish/native/native-receipt.json`
- **`native_receipt_archive` → 同目錄**（不再指 R57）
- `native_receipt_history` 累積 2 筆（R61、R62），**歷史未被覆寫**
- `vm_status` 記了 release_id／baseline／manifest_sha／7 路回讀／`nginx_changed:false`／`service_restarted:false`
- `public_release` → **R62b**；`public_classroom_sha256` = `31721180…`
  （**HTTP 回讀、本機檔、manifest 三者相同**）
- 入口索引同步成 Version 70

## 14 · 仍然未完成

1. **四個既有紅燈不是本輪造成**：`check-deck-diagram-scale`、`check-figures-render`、`check-flow-layout`、
   `check-content-seams`（皆 rc=1）。
   **反證**：用加 CSS 前的 `deck-selection-layout.mjs` 備份重建後跑，同樣 rc=1。處置待裁決。
   **更正**：`check-runbook-slide-map` 已由 root／agent 修好，實測 **rc=0 PASS**，
   我先前把它列進失敗清單是過期資訊，撤回。
2. **真人彩排沒做。** 我做的是 Chromium 渲染量測加上用眼睛看截圖；拿紙念一次仍然沒有。
3. 磁碟 129MB。


## 15 · 收據 schema 更正與 helper 驗證（追加）

我在 R62b 的第一版收據**改掉了 V69 的結構並漏掉 `artifact.id`**，
`check-native-receipt-evidence.mjs` 因此正確 FAIL（artifact ID mismatch）。**這是我的錯，不是 helper 太嚴。**

已改回 V69 結構，四個必要欄位全部用**本輪真實 Artifact 工具回應**的值填：

```
artifact.id      145917dc-6c65-412d-a76b-b6b77d9a988a（short 3WjbBEXSTA64UWSrJWL1Qm）
                 Version 70 / 1789834029-674b（前版 Version 69 / 1789833456-33b1）
source           3,370,902 bytes  ebc3f7023f4b762e0e8886cedc9396726dfd9cb15337a25bd956c79b07925897
readback[0]      lane A  3,371,272 bytes  33b37f55da4c542473baf676dd994f0d1e06c13d20259679f1a9c44db252be53  file_kept: true
byte_equality    source_bytes 3,370,902 / published_bytes 3,371,272 / delta 370
                 wrapper "prefix 355 + suffix 15 = 370"
                 core_sha256 = ebc3f702…（與 source 相同）/ core_equals_source true
```

**Version 70 只跑了 A 路，所以只記 A**；B 與 C/D 標 `executed: false`，不補記未做的路。
raw 保留在 `native/readback.html`。

**helper 實測**：`node check-native-receipt-evidence.mjs` → **rc=0**，
16 項 `checks_detail` 全數 `pass: true`，`current_evidence.status: PASS`、
`artifact_id` 與 `version_id` 相符、`executed_body_reads: 1`、`retained_raw_reverified: 1`。
**沒有放寬 helper。**
