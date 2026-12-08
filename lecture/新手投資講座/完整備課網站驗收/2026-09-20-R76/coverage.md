# R76 33檔／20方向 coverage 盤點（只讀）

本版分開保存 score input（2026-09-16）與 R72 reprice（2026-09-18）；不把舊 score upside 當新重算。R73 國巨／零壹／視陽均已納入；R73 模型狀態與是否可作 base 另列。

|ID|方向／代表股|coverage|score input（9/16）|R72 reprice（9/18）|R73／模型狀態|主要缺口|
|---:|---|---|---:|---:|---|---|
|1|ODM／伺服器／3231 緯創|base同窗|47.05%|44.29453655031978%|R72 same_window_base|缺: 缺成品供不應求數據；財: 缺獲利改善數據；缺獲利傳導|
|2|高速交換器／2345 智邦|base同窗|39.39%|38.26254191117553%|R72 same_window_base|缺: 缺成品供不應求數據；缺獲利傳導|
|3|散熱／3017 奇鋐|base同窗|28.24%|18.70239803797724%|R72 same_window_base|缺: 缺產品缺貨數據；缺獲利傳導|
|4|NOR／一般DRAM／2344 華邦電|base同窗|39.3%|31.154595364431657%|R72 same_window_cb_low|缺Q4事件；缺事件日期；缺獲利傳導|
|5|CCL／6213 聯茂|base同窗|25.3%|36.46989555587887%|R72 same_window_base|缺: 原料到料風險不是CCL缺貨；缺獲利傳導|
|6|光通訊／矽光子／6442 光聖|base同窗|17.08%|17.078962402226793%|R72 same_window_base|缺: 原料短缺卡出貨，屬反作用|
|7|ASIC／3661 世芯-KY|條件／敏感度模型|14.4%|8.112994350282477%|R72 conditional_multiple_base|缺: 投片風險未證服務缺貨；缺Q4事件；缺事件日期|
|8|BBU備援電源／6781 AES-KY|base同窗|35.64%|34.96502115275986%|R72 same_window_base|缺: 認證障礙不是產品缺貨；缺Q4事件；缺事件日期|
|9|半導體製程耗材／1560 中砂|base同窗|-27.39%|-39.95426007999999%|R72 same_window_base|缺: 滿載目標不等於客戶買不到|
|10|先進封裝／2330 台積電|條件／敏感度模型|16.73%|12.93821138211384%|R72 r18_conditional_model|轉: 長期需求未證本季新增訂單；缺: 未提供當期缺口量或交期；缺Q4事件|
|11|ABF載板／3037 欣興|條件／敏感度模型|-42.74%|-43.908256880733944%|R72 r18_conditional_model|缺: 原料壓力是反作用；財: Q2 EPS含大額業外；本業改善缺可比數字。；缺Q4事件|
|12|重電／電網／1519 華城|條件／敏感度模型|-33.32%|-34.70457697642164%|R72 r18_conditional_model|財: Q2獲利較Q1轉弱；缺Q4事件；缺事件日期|
|13|先進製程廠務／2404 漢唐|未建可採用估值|None%|None%|R72 direction_representative_no_target|轉: 在手訂單尚未接成當期轉機；缺: 未證廠務供給缺口；缺同窗估值／目前無可採用 base target|
|14|被動元件／2327 國巨|條件／敏感度模型|None%|None%|R72 direction_representative_no_target；R73 REVIEWED_RESEARCH_SENSITIVITY base價 480.49|R73 已有同窗口情境敏感度，但 target=null／ranking_eligible=false；不可稱 base同窗 target；轉: 品項升級尚未落到具名實績；缺: 產能題材未證產品缺貨|
|15|藥品／CDMO／6446 藥華藥|未建可採用估值|None%|None%|R72 direction_representative_no_target|缺: 未證供給缺口；財: 病患與淨銷售尚未接成改善；缺同窗估值／目前無可採用 base target|
|16|金融／2883 凱基金|條件／敏感度模型|4.72%|4.319464053251343%|R72 pb_comparable_base|轉: 未見具名Q4營運轉折；缺: 金融業不直接適用缺貨；缺Q4事件|
|17|資訊服務／3029 零壹|條件／敏感度模型|None%|None%|R72 direction_representative_no_target；R73 REVIEWED_RESEARCH_SENSITIVITY base價 124.26|R73 已有同窗口情境敏感度，但 target=null／ranking_eligible=false；不可稱 base同窗 target；轉: 缺具名新產品或新客戶；缺: 缺服務供給缺口數據|
|18|醫材／隱形眼鏡／6782 視陽|R73年度橋（待審）|None%|None%|R72 direction_representative_no_target；R73 REVIEWED_RESEARCH_SENSITIVITY base價 None|R73 已建 2026H2–2027H1 bridge，但 REVIEW_PENDING、無 selected base target；R73 bridge 為 REVIEW_PENDING；券商原始報告未全數取得／部分為媒體轉述；尚無具名 Q4 事件與獲利傳導|
|19|塑化／1303 南亞|未建可採用估值|None%|None%|R72 direction_representative_no_target|轉: 缺本期新轉機數據；缺: 缺產品缺貨數據；缺同窗估值／目前無可採用 base target|
|20|低軌衛星／3491 昇達科|條件／敏感度模型|-60.88%|-64.00511182108626%|R72 r18_conditional_model|缺: 缺產品缺貨數據；財: Q2 EPS含補償與業外；本業改善缺可比數字。；缺Q4事件|

## 分類口徑

- **base同窗**：R72 `same_window_base`／明確 target；R72 新報酬一律讀 `new_upside_pct`（9/18）。
- **條件／敏感度模型**：條件估值、未選定 base，或 R73 國巨／零壹的情境敏感度；不升格為正式 base target。
- **R73 視陽**：已有年度 bridge，狀態 `REVIEW_PENDING`，不列未建，也不列為已採用 base。
- `score input` 的 9/16 upside 與 R72 9/18 reprice 是兩個時間點，不能互換。
- 「漲」欄為 0 是 score input 的證據狀態，不自動列為研究缺陷，也不要求補 ASP。

## 研究缺口判斷

不把「漲」欄為 0 當成必須補的缺口；四因子是證據分類，不要求每格都非零。若後續要補一項最有決策價值的研究，優先確認智邦新品出貨量如何傳到同窗口獲利，但這是研究目的選擇，不是因為缺 ASP 就不合格。
