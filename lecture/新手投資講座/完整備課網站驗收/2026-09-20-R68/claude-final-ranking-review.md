# R68 排名複審：算術、短文、借錯公司

範圍：`pipeline/direction-score-inputs.json`、`score-engine.mjs`、`score-rubric.json`、`score-view.mjs`，對照 `score-input-freeze.json` 與 `frozen-results.json`。

**算術全對。六項要修，全部是呈現與欄位型態，沒有一項會改變優先名單。**

## 先講結論：分數我獨立重算過，0 筆不符

我沒有呼叫 `score-engine.mjs`，而是直接讀 `score-rubric.json` 的權重與級距，用另一支程式把 20 檔重算一遍再逐格比對 `frozen-results.json`：

```
inputs 20 / frozen 20
mismatches 0        # total 與 breakdown 五格全部逐一相符
```

freeze 釘的三個檔的 SHA 與磁碟上的 `pipeline/` 完全相同（`direction-score-inputs.json` `1c416e51…`、`score-rubric.json` `34ce020f…`、`score-engine.mjs` `ae1d5d34…`）。

**優先名單依規則正確。** 可進榜條件是「無重大缺口 **且** 估值得分 > 0」：

| | 檔 | 分 | 估值分 | 重大缺口 | 進優先名單 |
|---|---|---|---|---|---|
| 1 | CCL／聯茂 | 66 | 8 | 無 | ✅ |
| 2 | NOR／華邦電 | 57 | 12 | **缺Q4事件** | ❌ |
| 3 | 高速交換器／智邦 | 56 | 12 | 無 | ✅ |
| 4 | 光通訊／光聖 | 54 | 4 | 無 | ✅ |
| 5 | 散熱／奇鋐 | 48 | 8 | 無 | （第四順位） |
| 6 | 耗材／中砂 | 47 | **0** | 無 | ❌ |
| 7 | ODM／緯創 | 44 | 20 | 無 | （第五順位） |

**華邦沒有被硬保。** 它分數第 2 卻不在優先名單，就是「全 20 榜照分、重大缺口不進名單」寫出來的樣子。我上一輪把它的 Q4 三格打成 0，這裡看到的結果與那個判斷一致。

**借錯公司：只有一處，而且已寫在 basis 裡。** 我把 20 檔的因子 reason、估值 basis、催化 reason、headline 全部掃過一遍找非代表股的公司名，只有 id16 金融／凱基金命中——它拿國泰金的 PB 去套凱基金。這不是偷渡，basis 原文就寫著算式。但它有另一個問題，見 B4。

---

## B1｜負的估值空間被寫成「基準空間未達更高級距」（要修，學員會看到）

`score-engine.mjs` 的扣分理由只有兩種：

```js
reason: direction.valuation?.comparable !== true || numberOrNull(...) === null
  ? '缺同窗估值' : '基準空間未達更高級距'
```

只要 `comparable === true`，**不管上檔是 +4% 還是 −60%，一律印「未達更高級距」**。實際落在這句的有五檔：

| 檔 | baseUpsidePct | 卡片上印的扣分理由 |
|---|---|---|
| 中砂 | **−27.39%** | −20：基準空間未達更高級距 |
| 華城 | **−33.32%** | −20：基準空間未達更高級距 |
| 欣興 | **−42.74%** | −20：基準空間未達更高級距 |
| 昇達科 | **−60.88%** | −20：基準空間未達更高級距 |
| 凱基金 | +4.72% | −20：基準空間未達更高級距 |

「未達更高級距」的字面意思是**空間有，只是不夠大**。但前四檔的真實狀況是**模型算出來的基準價低於現價**——照這套模型，現在買是貴的。而且 20 分是全卡最大的一筆扣分，`score-view.mjs:108` 取前三大扣分顯示，所以**這句一定會印出來**。

更糟的是它跟同一張卡的 headline 直接打架：中砂的 headline 寫「但基準估值為負」，下面的扣分卻寫「未達更高級距」。**同一張卡上兩種說法，學員只會記住比較好聽的那個。**

改法（engine 一行）：`upside < 0` → `'基準估值已低於現價'`；`0 ≤ upside < 10` → `'基準空間不足 10%'`；其餘維持原句。

## B2｜估值 0 分沒有被算成重大缺口，中砂卡片印「無重大缺口」

`majorGaps` 只在這個條件下推入「缺同窗估值」：

```js
if (valuation === 0 && (comparable !== true || upside === null || quality 不合法)) majorGaps.push('缺同窗估值');
```

中砂 `comparable: true`、`multipleQuality: "research"`、`upside: -27.39` → 估值 **0 分**，但 `majorGaps: []`。卡片上印的是 `#6　47/100`、重大缺口**空的**。

排名結果沒有錯——中砂本來就被「估值得分 > 0」那一腿擋在優先名單外。錯的是**顯示**：一張自家模型說貴 27% 的卡，缺口欄是空的。

這兩個 flag 現在混在一起講不同的事：`缺同窗估值` 是「沒做估值」，而中砂是「做了，結論是貴」。建議分開，新增第三種 `估值為負` 或 `空間不足`，不要讓「有估值」自動等於「沒缺口」。

## B3｜奇鋐 profitLink 不成立（結論保留），但我第一版的兩條證據都錯（root 指正，接受）

**先更正我自己。** 我寫「公司原件裡沒有 Q4，Q4 依據只有 Daiwa 摘要」——**兩句都是錯的。**

1. **公司 8/12 法說訪談就有 Q4 具名量產。** `cooling-common-window.md:29` 原文：

   > 公司 2026-08-12(Wed) 法說訪談表示，GPU 新產品從 Q3 末逐步放量，**ASIC 水冷產品於 Q4 大批量生產**；因此 Q4 不是泛稱「AI 總會成長」，而是新產品開始交貨的季度。[鉅亨現場報導](https://gfemobile.cnyes.com/news/id/6573281)

   有公司、有日期、有 Q4、有現場報導連結。**`event` 與 `dated` 完全站得住，我不該質疑 `dated`。**

   我怎麼漏的：我搜了 `cooling-sources/3017-20260812-presentation.txt` 和 `cooling-common-window.json`，**唯獨沒開就在旁邊的同名 `cooling-common-window.md`**。證據一直在，是我的搜尋面不全。

2. **「limited Q4 recovery」是熊情境參數，不是這份檔案的結論。** 它的 key path 是：

   ```
   /assumptions/bear/reason
   → "September below August: deliveries slip; limited Q4 recovery; Q1 seasonality; material/ramp cost pressure; multiple discount 20% from 30."
   ```

   那是模型三情境裡**用來壓低估值的悲觀假設**。我把情境輸入當成檔案立場，還拿它去說公司證據自相矛盾。這個引用整條撤回。

**結論仍是 `profitLink: false`（48 → 42），但理由只剩一條，而且與聯茂同一條。** 公司訪談講的是「ASIC 水冷 Q4 **大批量生產**」——這是**數量端**。catalyst reason 寫「產品組合**連到毛利**」，但公司那句沒有講毛利，`3017-20260812-presentation.txt` 給的 32.57% 是**已發生的 Q2 毛利率**，不是 Q4 傳導。毛利那一段是我們自己接上去的。

對照三檔，界線是一致的：

| | 來源層級 | Q4 具名 | 公司自己的獲利語句 | profitLink |
|---|---|---|---|---|
| 中砂 | 公司 8/11 法說原件 | `:325` Q4 產能目標 7 萬顆以上 | `:330`「高階產品組合比重將持續提高，**以提升營收及毛利率**」 | ✅ true |
| 奇鋐 | 公司 8/12 法說訪談 | ASIC 水冷 Q4 大批量生產 | **無**（只有已發生的 Q2 毛利率） | ❌ false |
| 聯茂 | 媒體引述法人判斷 | 法人推估 Q4 | **無**（只有產能與稼動率） | ❌ false |

奇鋐比聯茂強在來源層級與 Q4 具名（所以 `event`／`dated` 各拿滿），但**兩者都缺公司自己把 Q4 接到毛利的那句話**，所以 profitLink 同樣不給。中砂是唯一三項都齊的。

## B4｜凱基金標成 `anchored`，但那是我們自己算的 PB

id16 的 `multipleQuality: "anchored"`，basis 是「9/16 國泰金 112.50 ÷ Q2 每股淨值 69.37 ＝ 1.62174 倍；凱基金 25.28 × 1.62174 ＝ 40.99 元」。

`anchored` 在這套規則裡是「有具名外部機構定價」（緯創的 anchored 指的是美銀 15 倍這種具名倍數），差別是 **research 要扣 4 分**。但凱基金這個 1.62174 倍**沒有任何機構講過**，是我們拿國泰金的 PB 除出來再套到凱基金身上——**那是我們的算術，不是別人的方法**。

本輪不影響分數（4.72% < 10 → 估值 0，扣不扣 4 都是 0）。但欄位型態是錯的，**而且是會自動生效的那種錯**：凱基金只要跌到上檔 ≥ 10%，它就會以 anchored 身分免掉那 4 分的扣減，沒有人會再回來看一次。建議現在就改成 `research`。

## B5｜rubric 宣告「同分同名次」，engine 給的是連號

`score-rubric.json` 寫 `"ties": "same score same rank; original numeric id orders display"`，但 engine 是 `.map((result, index) => ({ ...result, rank: index + 1 }))`——**同分拿到不同 rank**。

實際有兩組並列：**10 分四檔**（凱基金、零壹、視陽、昇達科）印成 #14／#15／#16／#17，**0 分三檔**（漢唐、國巨、南亞）印成 #18／#19／#20。`score-view.mjs:112` 就是直接印 `#${rank}`。

落在榜尾，對優先名單零影響。但這是**已凍結的規則檔對自己的引擎講了不實的話**，兩者要挑一個改：engine 改成同分同名次，或 rubric 那行改成「同分依 id 連號顯示」。

## B6｜`score-view.mjs` 不在 freeze 裡，而且兩份副本不一樣

freeze 只釘了 inputs／rubric／engine 三個檔。**產生學員實際看到的卡片與短文的 `score-view.mjs` 沒有被釘。** 而且現在磁碟上有兩份不同的：

```
pipeline/score-view.mjs   cae4a1501c9f7b27…
.tmp/course-r68-score/score-view.mjs   1b3e302a406578d5…
```

（`score-engine.mjs` 兩份相同、`direction-score-inputs.json` 兩份不同但 freeze 釘的是 `pipeline/` 那份，正確。）

分數凍結了，**呈現沒凍結**——扣分理由的文案、前三大扣分的取法、缺口欄怎麼印，全在這支沒被釘的檔裡，而 B1／B2 要改的正好就是這些。建議把 `score-view.mjs` 加進 freeze，並確認 build 讀的是 `pipeline/` 那份，不是 `.tmp/` 的副本。

---

## 我確認沒問題的部分

- **20 檔逐格算術**：獨立重算 0 筆不符。權重 20/16/14/10 ＋ 估值 20 ＋ 催化 8/6/6 ＝ 100，與 `max: 100` 一致。
- **catalyst 的 fail-closed**：`event !== true` 卻給 `dated/profitLink` 會 throw；任一格為 true 而沒有 sources 也 throw。這兩道是對的，而且擋得住我上一輪擔心的那種借用。
- **光聖 profitLink 成立**：`optical-common-window.md:13`（9/12 時報引述公司「年底訂單大致在手」）＋ `:14`（9/14 MoneyDJ 採訪，公司稱成本已向客戶反映、客戶協助安排上游供貨份額）。有公司、有日期、有毛利。
  **但一格要收**：原文是公司「**努力**把毛利維持在六成以上」，catalyst reason 寫成「約六成毛利**可核查**」。「努力維持」是目標，「可核查」是已成立，已採：reason 改成「公司稱目標維持六成以上毛利」。不動分數。
- **借錯公司**：全 20 檔掃過，只有 id16 一處，且 basis 已寫明算式（另見 B4）。

## 對排名的實際影響

| 修法 | 分數變化 | 優先名單 |
|---|---|---|
| B1／B2／B5／B6 | 無 | 不變 |
| B3 奇鋐 profitLink → false（`event`／`dated` 維持 true） | 48 → 42（掉到緯創 44 之後） | 不變（CCL／智邦／光聖） |
| B4 凱基金 anchored → research | 無（估值仍 0） | 不變 |

**六項全部修完，優先名單還是 CCL／智邦／光聖。** 我沒有找到任何一項會把誰救進或擠出前三，也沒有替華邦找理由——它的問題就是缺 Q4 公司具名事件。
