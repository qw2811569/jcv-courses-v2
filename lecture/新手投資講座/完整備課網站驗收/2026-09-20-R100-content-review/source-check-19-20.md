# R100 第 19–20 頁來源核對

本次只讀核對 R76 `research/raw/financial-qoq/` 的四份 MOPS Big5 XBRL HTML；未上網、未修改教材。SHA-256 為檔案當次讀取結果。

## 聯茂 6213：Q1／Q2 季度欄位與重算

來源：

- `mops-6213-2026Q1.big5.html` — SHA-256 `bd779ab0dd6245f25c1939294750474761da2a78bd9d98d0c158750b85923939`
- `mops-6213-2026Q2.big5.html` — SHA-256 `c42d27c97dc98c1893cd34f021b7925b2775605e76ab7908e46fa037ab85cdc6`

`2026Q1` 的季度 contextRef 是 `From20260101To20260331`；`2026Q2` 同時有季度 `From20260401To20260630` 與累計 `From20260101To20260630`。以下毛利率／營益率均使用季度 context，單位為 XBRL `TWD`、`scale="3"`，頁面數值以千元顯示。

| 季別 | 欄位（name） | contextRef | 原值 | 計算 | 結果 |
|---|---|---|---:|---:|---:|
| 2026 Q1 | `ifrs-full:Revenue` | `From20260101To20260331` | 9,143,071 | — | — |
| 2026 Q1 | `ifrs-full:GrossProfit` | `From20260101To20260331` | 1,044,251 | 1,044,251 ÷ 9,143,071 | **11.42%** |
| 2026 Q1 | `ifrs-full:ProfitLossFromOperatingActivities` | `From20260101To20260331` | 424,199 | 424,199 ÷ 9,143,071 | **4.64%** |
| 2026 Q2 | `ifrs-full:Revenue` | `From20260401To20260630` | 11,530,007 | — | — |
| 2026 Q2 | `ifrs-full:GrossProfit` | `From20260401To20260630` | 2,539,078 | 2,539,078 ÷ 11,530,007 | **22.02%** |
| 2026 Q2 | `ifrs-full:ProfitLossFromOperatingActivities` | `From20260401To20260630` | 1,848,093 | 1,848,093 ÷ 11,530,007 | **16.03%** |

結論：第 19 頁的聯茂毛利率 `11.42% → 22.02%`、營益率 `4.64% → 16.03%` 可由指定 MOPS 原件的季度 XBRL context 重算得到。Q2 累計 context `From20260101To20260630` 的營收 20,673,078、毛利 3,583,329、營益 2,272,292 不應拿來代替 Q2 單季欄位。

## 光聖 6442：Q1／Q2 毛利率與 H1 EPS

來源：

- `mops-6442-2026Q1.big5.html` — SHA-256 `27635b00b98ebc81b66c16f8d67af35ea6f1077eb18827a30830f02f645429b0`
- `mops-6442-2026Q2.big5.html` — SHA-256 `8529d77abf8dc9bb74a1bf629bca94f30b1c31c4df6fd4727307f32ee38a5e6f`

`2026Q1` 的季度 contextRef 是 `From20260101To20260331`；`2026Q2` 的季度 contextRef 是 `From20260401To20260630`，H1 累計 contextRef 是 `From20260101To20260630`。

| 期間 | 欄位（name） | contextRef | 原值 | 計算／讀法 | 結果 |
|---|---|---|---:|---|---:|
| 2026 Q1 | `ifrs-full:Revenue` | `From20260101To20260331` | 2,705,681 | — | — |
| 2026 Q1 | `ifrs-full:GrossProfit` | `From20260101To20260331` | 1,499,180 | 1,499,180 ÷ 2,705,681 | **55.41%** |
| 2026 Q1 | `ifrs-full:BasicEarningsLossPerShare` | `From20260101To20260331` | 7.82 | — | **7.82 元** |
| 2026 Q2 | `ifrs-full:Revenue` | `From20260401To20260630` | 3,680,968 | — | — |
| 2026 Q2 | `ifrs-full:GrossProfit` | `From20260401To20260630` | 2,301,025 | 2,301,025 ÷ 3,680,968 | **62.51%** |
| 2026 Q2 | `ifrs-full:BasicEarningsLossPerShare` | `From20260401To20260630` | 11.21 | — | **11.21 元** |
| 2026 H1 累計 | `ifrs-full:BasicEarningsLossPerShare` | `From20260101To20260630` | 19.07 | 直接讀累計 context | **19.07 元** |

結論：第 20 頁 H1 EPS `19.07 元` 有 MOPS XBRL 累計欄位直接支持；Q2 毛利率 `62.51%` 也可由季度欄位重算。Q1 季度 EPS 7.82 元與 Q2 季度 EPS 11.21 元是各自四捨五入後的季度呈現，兩者相加為 19.03 元，不能以此否定累計 context 的 19.07 元；差異原因僅憑這四份原件不能再拆成股數／加權平均股數或精度因素，故不作更強判定。

## 「毛利六成以上」說法

本次指定的四份 MOPS 原件支持光聖 Q2 毛利率 62.51%，但未在本次核對範圍內找到「公司稱目標維持六成以上毛利」這句公司目標的明確欄位或原件文字。該說法仍保留為未驗，不能由 Q2 已發生毛利率直接推成公司未來目標。


## Root 追加：展望來源已找到

後續已在既有 R91 封存找到 MoneyDJ 2026-09-14(Mon) 採訪（台視轉載），正文明寫「以未來毛利率站穩六成以上為努力目標」。路徑、原文定位與SHA見 source-check-20-outlook.json。故第20頁「目標」說法有公司受訪的媒體記錄支持，撤回來源未找到狀態；不升格為保證或公司官方財測。
