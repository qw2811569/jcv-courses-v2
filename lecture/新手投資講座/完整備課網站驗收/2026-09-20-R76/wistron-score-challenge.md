# R76｜緯創財因子反證與20方向零分複核

查證日：2026-09-20(Sun)。本報告只檢查 `direction-score-inputs.json` 中「財」目前為0的五家公司，不修改評分輸入、主稿或成品。

## 判定

**緯創3231的「財=0、缺獲利改善數據」不成立，應改為 `level: 1`。** 現行rubric明定滿分條件是「具名產品或公司已發生、財需同口徑本業改善」。緯創官方每季財務摘要列示：

- 2026Q1（截至2026-03-31(Tue)）：營收846,303百萬元、營業淨利29,137百萬元、營益率3.44%、EPS 3.06元。
- 2026Q2（截至2026-06-30(Tue)）：營收895,443百萬元、營業淨利33,447百萬元、營益率3.74%、EPS 4.72元。
- 營業淨利季增14.79%，營益率增加0.29個百分點，EPS也上升；不是只拿單季EPS水準判分。

緯創2026-08-04(Tue)董事會新聞同時確認Q2營收8,954.43億元、營業淨利334.47億元、EPS 4.72元，以及H1營收1.74兆元、營業淨利625.85億元、EPS 7.78元。既有 `wistron-forward-model.json` 的 `actual_ratios` 也已保存Q1營益率0.0344289、Q2營益率0.0373528，原輸入實際上引用了含有反證的檔案。

建議替換欄位：

```json
{
  "level": 1,
  "reason": "Q1→Q2營益率3.44%→3.74%，EPS亦升。",
  "sources": [
    "https://www.wistron.com/ch/Investors/Financials/QuarterlyFinancialSummary",
    "https://www.wistron.com/ch/Newsroom/2026-08-04",
    "docs/self-media/lecture/新手投資講座/完整備課網站驗收/2026-09-20-R76/research/raw/mops-3231-2026Q1.big5.html",
    "docs/self-media/lecture/新手投資講座/完整備課網站驗收/2026-09-20-R76/research/raw/mops-3231-2026Q2.big5.html",
    "docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/wistron-forward-model.json"
  ]
}
```

「財」權重為10，因此只修本格會使緯創總分增加10分；順位與重大缺口須交由既有engine重算，不能手改結果。

## 其餘四筆財=0

| 代表股 | 官方Q1 → Q2同口徑本業 | EPS | 判定與精確建議 |
|---|---|---|---|
| 欣興3037 | 營業利益2,756.634→6,651.152百萬元；營益率7.36%→15.51% | 3.28→8.45；Q2含大額業外 | **0→1。** 業外不能年化，但不會抹掉營業利益及營益率已改善的事實。reason：`Q1→Q2營益率7.36%→15.51%，營益倍增。` |
| 華城1519 | 營業利益1,008.294→1,206.081百萬元；營益率21.20%→22.11% | 3.29→3.23 | **0→1。** 原reason只看EPS變弱，與rubric要求的同口徑本業不符。reason：`Q1→Q2營益10.08→12.06億，營益率亦升。` |
| 藥華藥6446 | 營業利益2,087.077→3,155.413百萬元；營益率40.75%→46.03% | 5.79→6.13 | **0→1。** 「病患與淨銷售尚未接成改善」已被實際損益表的本業改善反證。reason：`Q1→Q2營益20.87→31.55億，營益率亦升。` |
| 昇達科3491 | 營業利益313.644→241.443百萬元；營益率30.74%→26.77% | 3.68→4.47；Q2含補償與業外 | **維持0。** EPS上升沒有同口徑本業支持。reason：`Q2營益與營益率皆較Q1下滑。` |

因此五筆零分中，**緯創、欣興、華城、藥華藥四筆應改為1；只有昇達科維持0。** 每筆0→1各增加10分。這是依既有rubric修漏判，不是更改規則。

## 原文與來源釘選

評分規則與現行輸入：

- `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-rubric.json`：version `2026-09-20-R68`；財滿分條件為「財需同口徑本業改善」。
- `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/direction-score-inputs.json`：查證時財=0只有3231、3037、1519、6446、3491。

緯創公司原文：

- [緯創每季財務摘要](https://www.wistron.com/ch/Investors/Financials/QuarterlyFinancialSummary)，頁面資料年度115年；2026-09-20(Sun)實讀。
- [緯創2026-08-04董事會通過115年上半年財報](https://www.wistron.com/ch/Newsroom/2026-08-04)，原文日期2026-08-04(Tue)。
- 官方MOPS iXBRL本地原文：`mops-3231-2026Q1.big5.html` SHA-256 `8bea16bbd8946111434abda044404df7dca8212a8cf6012ed78355beccbe4225`；`mops-3231-2026Q2.big5.html` SHA-256 `acda605ce1d229d1d79c73e7c84a9121808eebb26d1ae9d3bc69705df6011ade`。

其餘公司官方MOPS原文端點（2026-09-20(Sun)實讀；Q1／Q2報表期間分別截至2026-03-31(Tue)／2026-06-30(Tue)）：

- 欣興3037：[Q1](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=3037&SYEAR=2026&SSEASON=1&REPORT_ID=C) SHA-256 `06a10527f524d6bc3d080f03e7d3187ef8dc7782dad4012f0dc2699a849c999a`；[Q2](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=3037&SYEAR=2026&SSEASON=2&REPORT_ID=C) SHA-256 `b1667c9306cdb3307bad5f9fd178d90515f014a687181b2123b3987f431a3693`。
- 華城1519：[Q1](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=1519&SYEAR=2026&SSEASON=1&REPORT_ID=C) SHA-256 `b456179a15f022d19bf1bfcad6cc11e47fdbdc426592f0f2b17cbc8bc393bce8`；[Q2](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=1519&SYEAR=2026&SSEASON=2&REPORT_ID=C) SHA-256 `58d8ef191cfff5d312f4d1c44de944dd967703d1656c65a6bbc0bf441c7f8553`。
- 藥華藥6446：[Q1](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=6446&SYEAR=2026&SSEASON=1&REPORT_ID=C)；本地原文SHA-256 `9f6318b5ff3d2ae9879991995f55606b2f70102401f248804595934de3d3ab09`。[Q2](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=6446&SYEAR=2026&SSEASON=2&REPORT_ID=C)；本地原文SHA-256 `21c7165133d3c549d639caa5e61b9ad5112abb25811d97a7ce699fcb9fcef2d1`。
- 昇達科3491：[Q1](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=3491&SYEAR=2026&SSEASON=1&REPORT_ID=C) SHA-256 `8bc6cb5ca16dfdae6658efe4a02895a28ec7655bc963885f0cf322800282225e`；[Q2](https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=3491&SYEAR=2026&SSEASON=2&REPORT_ID=C) SHA-256 `c2c5b8531435447ef30a62a24fafd1825a2083daf330488749e102327409757b`。

上述MOPS數值均取各季單季欄，不以H1累計欄冒充Q2。金額單位為新台幣千元；表中為可讀性換算成百萬元，營益率用同季營業利益÷營業收入重算。
