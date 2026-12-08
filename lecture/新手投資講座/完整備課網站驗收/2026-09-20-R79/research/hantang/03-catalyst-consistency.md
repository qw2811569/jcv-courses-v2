# 03｜catalyst 來源等級的一致裁決提案（我不自行調分）

## 一、問題不在引擎，在輸入撰寫層

`score-engine.mjs` 對 catalyst 只有三條規則：

```js
if (catalyst.event !== true && (catalyst.dated === true || catalyst.profitLink === true)) throw …
if ((event||dated||profitLink) && !hasSources(catalyst.sources)) throw …
const catalystPoints = (event?8:0) + (dated?6:0) + (profitLink?6:0);
```

**沒有任何一條規定來源必須是什麼等級。** 只要 `sources` 非空陣列就通過。

**所以「聯茂的法人預期可以、漢唐的口頭摘要不行」這種判斷，目前發生在人寫輸入的時候，而且沒有成文標準。**
這才是不一致的根源——不是引擎寬鬆，是規範缺一條。

## 二、三個方向的實際來源（逐項核對 canonical）

| 方向 | event/dated/profitLink | sources 實際內容 |
|---|---|---|
| **藥華藥 6446** | true / true / false | `catalyst-mops-deck-kyi-20260825.json`、`catalyst-mops-deck-esun-20260812.json`（**公司法說簡報，MOPS 申報原件**）＋ 內部 evidence matrix |
| **聯茂 6213** | true / true / false | `https://money.udn.com/money/story/5607/9681787`（**具名媒體報導**）＋ 內部 iteq-common-window.md/json |
| **漢唐 2404** | false / false / false | 僅 `r18-direction-evidence-matrix-20260918.json`（內部彙整，無外部來源） |

**漢唐目前沒有任何外部 catalyst 來源**——我在 R78 提的那條（富果對 6/11 法說影音的 AI 摘要）
**從未寫進 canonical**，它只存在於我的研究檔。

## 三、提議的來源等級表（一次套用 20 個方向，不單獨調漢唐）

| 等級 | 定義 | 目前符合的例子 |
|---|---|---|
| **T1 公司書面申報原件** | MOPS 重訊、法說簡報 PDF、財報附註 | 藥華藥（法說簡報 p.16） |
| **T2 具名媒體報導的法人／公司說法** | 有發布者、有編輯責任、可回查原文 | 聯茂（UDN 報導） |
| **T3 第三方摘要／無官方逐字稿的轉述** | AI 摘要、部落格整理、無原文可對 | 漢唐（富果對法說影音的 AI 摘要） |

### 兩種可能的裁決，我列出來但不選

**選項 A：門檻定在 T2**（現狀的實際做法）
- 聯茂維持 true/true ✓、藥華藥維持 true/true ✓
- 漢唐**維持 false**（它只有 T3）→ **catalyst 0 分，重大缺口「缺Q4事件」保留**
- **對 20 個方向的影響**：需回頭檢查其餘 17 個方向有沒有靠 T3 拿分的，若有則要降。

**選項 B：門檻定在 T1**（只認公司書面原件）
- 藥華藥維持 true/true ✓
- **聯茂會掉到 false**（它是 T2）→ 聯茂 catalyst 由 14 降到 0，總分 66 → 52，**且新增重大缺口「缺Q4事件」→ 退出 eligible**
- 漢唐維持 false
- **這會改動目前的第一名，影響很大。**

**我不選，理由**：選項 B 會讓漢唐與第一名的差距縮小，而**我是提出漢唐研究的人**。
**對自己有利的標準不該由我拍板。**

## 四、我對漢唐的處置：維持 canonical，另列對照

`02-hantang-model.json` 的 `scoring` 同時列出：

- `total_with_canonical_catalyst`（catalyst 0）＝ **14 分**
- `total_if_catalyst_14`（假設 event+dated 被採納）＝ **28 分**

### ⚠ 撤回：前版這裡寫錯了，而且是事實錯誤不是措辭問題

前版寫「兩者都不足以進 eligible（目前合格比較名單最低 42、優先方向 cutoff 54）」。
**這句話錯。** R79 最終審 #4 指出 42 不是門檻，我去跑引擎確認，錯得比措辭更嚴重。

`score-engine.mjs` 裡 eligible 是**布林條件**，`!majorGaps.length && breakdown.valuation > 0`，
**分數根本不參與判定**。42 只是目前 eligible 名單裡分數最低那家（奇鋐 3017）的總分，是結果不是條件；
54 是 `topWithTies` 取前三含並列後的實際切點，管的是**優先方向席次**，也不是 eligible。

實跑（注入本研究估值 baseUpsidePct 11.31 / research，逐一開關 catalyst 欄位，**未寫回 canonical**）：

| catalyst | 催化分 | 總分 | majorGaps | eligible |
|---|---|---|---|---|
| event=F dated=F link=F（canonical 現況） | 0 | 14 | 缺Q4事件 | ❌ |
| event=T dated=F link=F | 8 | **22** | 無 | ✅ |
| event=T dated=T link=F | 14 | **28** | 無 | ✅ |
| event=T dated=T link=T | 20 | **34** | 無 | ✅ |

**決定性反例：漢唐 22 分就已經 eligible，而 22 < 42。** 若 42 是門檻，22 分不可能入選。
真正的分界是 `catalyst.event` 這個布林值——它一為 true，重大缺口「缺Q4事件」消失，
估值 4 分又 > 0，兩個條件同時成立就 eligible，**與總分無關**。

### 修正後仍然成立的部分

**漢唐在上述任何 catalyst 組合下都進不了優先方向**：最高 34 分，低於目前第四席的 54。
這句原本就對，保留。所以「我提一致性問題不是為了讓漢唐加分」這個立場不變，
但**理由要換掉**——不是「進不了 eligible」，而是「進不了優先方向席次」。

**而且我仍然維持 canonical 現況 event=false，不要求改它。**
我們不為評分好看填滿待驗因子；`event` 該不該是 true 是裁決者的事，不是我的。

## 五、若要採納漢唐的 T3 證據，必須一起標註的限制

（僅供裁決者參考，我不主張採納）

原文是 6/11 法說會**口頭問答**，經富果 AI 摘要：
> 美國 P2：完工進度已超過 50%，**預計在 2026 年底前可完成 80-90%**
> 新加坡專案：**預計將於 2026 年內認列完畢**
> 美國 P3：**完全取決於業主下單的速度** → 不可寫成 Q4 發包

限制：**沒有官方逐字稿、簡報 PDF 裡沒有這些話、公司未書面確認**；
且「2026 年底前」是**年度期限**不是 Q4 的某個時點。
**若採納，reason 必須寫明「法說口頭、第三方摘要、年度期限」，不得寫成公司公告。**
