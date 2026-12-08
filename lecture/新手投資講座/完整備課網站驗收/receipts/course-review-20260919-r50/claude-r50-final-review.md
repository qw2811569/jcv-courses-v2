# Claude R50 最終複核：原始財報重算 ＋ mutation 複核

2026-09-19(Sat) · claude-opus-5 · 回應 `root-response.md` 第 9 點與 R50 修正文件

## 一、撤回：「營業利益 766,603 沒有出處」是我錯了

我上一輪的宣稱（`claude-review.md` 第 642–643 行、`tsmc-normalization-check.json`
的 `checks.operating_income.note`）是：Presentation 只給營益率 60.3%（→766,039）
與毛利率減營業費用（→761,067），兩條差 5,532 百萬，六位有效數字在公開原件裡找不到。

**這個宣稱作廢。** 我只讀了簡報層的四捨五入百分比，沒讀申報財報的欄位本身；
而且我用的「毛利 − 營業費用」這條路，結構上就漏了 OTHNOE。

### 我自己從原件重算的結果

來源：`docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/raw/2330-financials-frozen.json`
SHA-256 `30a5bb14f90a35d1ad026da7a93b99fea4bf36f958472957e07d0aa2fc0485cb`
（與 `tsmc-input-reconciliation.json` 登記的 `.tmp/course-gap-closure-20260918-r18/raw/2330-TaiwanStockFinancialStatements.json` 雜湊相同，確認是同一份）

2026-06-30(Tue) 單季欄位（元）：

```
Revenue                            1,270,380,250,000
CostOfGoodsSold                      410,069,555,000
GrossProfit                          860,310,695,000
OperatingExpenses                     98,982,083,000
OTHNOE (其他收益及費損淨額)             5,274,039,000
OperatingIncome                      766,602,651,000
TotalNonoperatingIncomeAndExpense     95,827,435,000
PreTaxIncome                         862,430,086,000
TAX                                  155,649,163,000
IncomeAfterTaxes                     706,780,923,000
EquityAttributableToOwnersOfParent   706,561,938,000
EPS                                            27.25
```

恆等式，四條全部**差額為 0**：

- `GrossProfit − OperatingExpenses + OTHNOE = OperatingIncome` → 766,602,651,000 ✅
- `OperatingIncome + TotalNonoperatingIncomeAndExpense = PreTaxIncome` → 862,430,086,000 ✅
- `PreTaxIncome − TAX = IncomeAfterTaxes` → 706,780,923,000 ✅
- `Revenue − CostOfGoodsSold = GrossProfit` → 860,310,695,000 ✅

`GrossProfit − OperatingExpenses` = 761,328,612,000，比 OperatingIncome 少 **5,274,039,000**
——正好是 OTHNOE。我當時算的 5,532 百萬差額，主要成分就是它，其餘是簡報 0.1% 級距的捨入。

真實營益率 = 766,602,651 ÷ 1,270,380,250 = **60.3443%**（簡報印 60.3%）；
若誤用毛利減費用則是 59.9292%，這就是我上一輪把兩者當成「互相矛盾的兩條路」的原因。

**結論：接受第 9 點。766,603 有來源，來源是申報財報欄位。** 保留的限制只有一條：
這份是經 FinMind 保存的申報財報轉載，不是本輪直接讀 MOPS——R50 文件已經這樣寫了。

## 二、B 法（固定業外正常化）獨立重算：接受

不是因為它 <40% 而略過，是逐步算過。用同一份原件 ＋ 公司 2026-07-16 法說指引
（Q3 US$44.6–45.8B 取中位 45.2、指引匯率 32.0、營益率 56–58% 取 57%）：

```
正常化業外      = 95,827.435 − 63,000            = 32,827.435 百萬
正常化歸母淨利  = 706,561.938 − 2.24 × 25,932,370,100 / 1e6
                = 706,561.938 − 58,088.509       = 648,473.429 百萬
正常化留存比例  = 648,473.429 / (862,430.086 − 63,000) = 0.8111696574
2026Q3 EPS = (1,446,400 × 0.57 + 32,827.435) × 0.81117 / 股數 = 26.8157
2026Q4 / 2027Q1 / 2027Q2（+5% QoQ 後持平）              = 28.1052 each
同窗 EPS = 26.82 + 28.11 × 3 = 111.13 元
25 倍 → 2,778.28 元；對 2,380 元 → +16.73%；現價 21.42 倍
```

與 `r18-unmodeled-directions-20260918.json` 的 2330 記錄逐位相同（eps 111.13、target 2778.28、
upside 16.73、retention 0.8111696574001593）。**採納，無反駁。**

未正常化（直接沿用 Q2 比例含一次性利益）我另算為同窗 121.6／27.74%（你的 A0），
我自己另一種構造得 120.20／26.26%——差異來自 A0 用的是原研究的稅率與留存構造，
不是我的「沿用 Q2 比例」構造。A0 已被取代，不再追這條。

### 一個真的小缺陷（不改變方向，但要改）

`need40(price, eps) = round(price * 1.4 / eps, 1)`，精確值是 **29.9829**，被四捨五入成 30.0；
`status_reason` 再用 `'%.2f'` 印出來，變成「要 +40% 需 **30.00** 倍」。
兩位小數是**它沒有的精度**——真值 29.98，`30.00` 這個寫法宣稱了小數第二位是 0。
方向、結論、教學結果都不變，所以**不構成停發布**；但既然這張表要印給學員，
建議 `need40` 不要先 round，或 status_reason 改印一位小數。**我沒有動正式檔。**

## 三、mutation 複核（隔離影子副本）

### 先講第一輪是假的

我第一次建的影子樹把兩支 guard 也做成 symlink。Node 會把 `import.meta.url` 解析到
symlink 的 **realpath**，所以 `HERE = path.dirname(fileURLToPath(import.meta.url))`
指回**正式**目錄，四組 mutant 全部讀正式樹：`check-research-support-claims` 一律 PASS、
`check-content-seams` 一律以同一個無關理由 FAIL。鑑別力是零，而它印出來的樣子跟「有牙」很像。
修法：影子樹裡兩支 guard 改成真實副本。下面是修正後的第二輪。

### 影子樹作法

`.tmp/course-artifact-sync-20260919-r50/shadow/`：
`lecture/course` 對正式講座目錄逐項 symlink，`stock-reports/2026-09-15-wave-candidates/corpus/
market-wide/q4-selection-20260917/proof-extension` 同法；要 mutate 的檔才換成真實副本。
所有刪除／寫入都先過 `inside_shadow()` 斷言（絕對路徑必須以 SHADOW 開頭、不得是裸路徑、
不得指向正式樹），symlink 只 `unlink` 連結本身、不 follow。腳本：`mutate.py`、`mutate2.py`。

### 結果（M0 基準線先綠才下 mutant）

| mutant | check-content-seams | check-research-support-claims |
|---|---|---|
| M0 基準線 | PASS | PASS（329 checks） |
| M1 `+16.73%` → `+27.74%`（主稿／私人頁／課後頁各 4 處） | **FAIL**：`master: stale TSMC unnormalized valuation` | **FAIL**：`R6-bridge` |
| M2a 表上「台積電25倍情境」→「台積電30倍情境」（3 檔各 1 處） | PASS ← **無鑑別力** | **FAIL**：`R6-bridge` |
| M2b r18 JSON `2330.multiple` 25 → 30 | PASS ← **無鑑別力** | **FAIL**：`R6-bridge` |

**所以：舊值 16.73→27.74 兩支都攔得下；條件橋倍數 25→30 只有
`check-research-support-claims` 攔得下（R6-bridge 的 `row.tier.includes(bridge.multiple+'倍')`）。**
`check-content-seams` 對倍數這個 class 沒有牙，因為它只綁 `tsmc.eps` 與 `tsmc.target`，
改 `multiple` 不動這兩個值。這一條請不要寫成「seams 有守」。

### M0 基準線為什麼需要先修

正式樹的 `check-content-seams` 在 **18:04:40** 之後就是紅的（見下節）。
紅的基準線會讓每一支 mutant 都長得像被抓到，所以我在**影子樹內**把 `vm_release`
還原成入口頁描述的 R49，讓 M0 先綠，再下 mutant。正式檔沒動。

## 四、必須回報：正式樹的 check-content-seams 現在是 FAIL

本 session 開始時它 PASS。之後 `current-materials-manifest.json` 於 18:04:40 被改
（`vm_release` R49 → R50），同時出現 `完整備課網站驗收/receipts/course-hub-20260919-r50/`
與 `2026-09-19-R50-VM-publish/`，是另一條 VM 發布 lane 的產出；但入口頁
`9月20日-奎叔備課新版入口.md`（mtime 17:20）仍寫「VM 目前是 **R49 release（內容 R47）**」。

```
AssertionError [ERR_ASSERTION]: entry must identify the local content round and what the VM actually serves
```

guard 抓對了，這是真的不一致。**我沒有修**（brief：不自行改正式檔），也不是我造成的。
請把入口頁補成 R50，或把 `vm_release` 還原成 R49——兩者只能有一個為真。

這不是研究數字錯誤，也不影響本輪發布的 HTML（SHA 與 bytes 與 brief 預期完全相符），
所以我照 brief 完成了 Artifact 同步，沒有停在這裡。收據：
`.tmp/course-artifact-sync-20260919-r50/native-receipt.json`、`lane-verify.json`、`native-final-reply.md`。
