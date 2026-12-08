# 估值同業名單 v1：Codex 第 3b/4 批核對

核對日：2026-10-14(Wed)。範圍僅 `petrochem`、`leo-rf`、`pcb`、`pcb-materials`；依 [STANDARD-v1.md](STANDARD-v1.md) §4、§5 及附錄第 4 點。以下為審查建議，未修改 draft。

**建議移除 6 筆組內成員、新增 3 家。** `leo-rf`、`pcb-materials` 拆組後仍資料不足；`petrochem` 整理出的樹脂同業也不能套用原指定對象南亞。華通只從 `leo-rf` 移除，仍保留於 `pcb`。

來源以逐家公司查得的公開資訊觀測站（下稱 MOPS）「主要經營業務」為主；代號、簡稱、上市／上櫃也依同次公司基本資料核對。官網產品頁及年報只補充 MOPS 過於概括的欄位。事實與「保留／移除」的研究判斷分列，不把產品有交集當成全公司完全可比。

## 1. petrochem：改為大宗石化／樹脂參考組，解除南亞適用

| 公司 | 主要業務與判斷 | 建議 | 官方來源 |
| --- | --- | --- | --- |
| 1301 台塑（上市） | 生產 PVC、PE、PP 等塑膠原料及化學品；與其他石化／樹脂廠有本業交集。 | 保留；屬廣義石化參考，非單一樹脂純同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1301) |
| 1326 台化（上市） | 生產 PTA、SM、PS、ABS、PP、芳香烴及合成纖維；與本組石化／樹脂業務重疊。 | 保留；纖維及產品組合差異須標示。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1326) |
| 6505 台塑化（上市） | 主要經營石化基本原料製造，官方分類為油電燃氣業；其上游原料定位與聚合樹脂廠不同。 | 移除；不將上游原料與下游樹脂全公司倍數混平均。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=6505) |
| 1304 台聚（上市） | 製造、加工及銷售塑膠原料，亦有電子材料業務；與本組樹脂本業有交集。 | 保留；電子材料與轉投資差異使其僅屬廣義參考。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1304) |
| 1308 亞聚（上市） | 生產 LDPE、EVA 樹脂，並銷售其他聚乙烯原料；與台塑、台聚的塑膠原料業務可作廣義比較。 | 保留。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1308) |
| 1303 南亞（上市） | 經營塑膠加工、電子材料與聚酯纖維；當期公司概況明列電子產品及材料為營收最高的業務。 | 移除；公司整體不宜直接套用大宗樹脂平均，也不因此直接改套單一電子材料組。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1303)、[公司概況](https://www.npc.com.tw/j2npc/zhtw/company_highlights.jsp) |
| 1312 國喬（上市） | 製造石化原料及合成樹脂，官網列 SM、ABS、PS、SAN、尼龍；與台化的 SM／ABS／PS 重疊，屬明顯可補的石化樹脂廠。 | 新增。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1312)、[產品介紹](https://www.gppc.com.tw/gppc/product.asp) |

新組共 5 家，成員扣除自己剩 4 家，僅通過名單家數門檻。**原 `usedBy` 是南亞 1303，不能沿用此平均：對南亞尚未建立適用的整體公司同業名單，應顯示「資料不足」。** 本批未找到可直接補足南亞可比性缺口的公司，不以同集團或共享部分原料替代。

## 2. leo-rf：題材供應鏈不等於昇達科同業

| 公司 | 主要業務與判斷 | 建議 | 官方來源 |
| --- | --- | --- | --- |
| 2313 華通（上市） | 主要製造多層 PCB；即使產品進入衛星設備，仍屬板廠，與微波濾波器／雙工器製造不同。 | 移除；留在 `pcb`。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=2313) |
| 6285 啟碁（上市） | 經營網路通訊系列產品及進出口；屬設備產品模式，與昇達科的微波被動元件不同。 | 移除。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=6285) |
| 2314 台揚（上市） | 經營衛星及地面微波通訊系統與器材；應用有交集，但系統／器材層級與元件廠不同。 | 移除；不能只憑衛星題材納入平均。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=2314) |
| 3491 昇達科（上櫃） | 設計製造低軌衛星及微波高頻元件，包括濾波器、雙工器、天線及其他被動元件；這才是本組指定對象的產品層級。 | 保留為待補名單的定位錨點；單股名單不能啟用平均。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=3491) |

補查 **3152 璟德（上櫃）**：官方業務為高頻整合元件、模組及高頻晶片陶瓷元件；**3221 台嘉碩（上櫃）**：為通訊零組件、系統設備及積體電路製造封裝。兩者均有 RF 交集，但本次取得的官方資料不足以證明與昇達科的低軌衛星／微波元件業務重心相近，**不新增、不計家數**。[璟德 MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=3152)、[台嘉碩 MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=3221)。

指定對象昇達科扣除自己剩 **0 家**，顯示「資料不足」。這是本批未找到足夠可驗證同業，不是宣稱市場上不存在同業。

## 3. pcb：保留廣義 PCB 製造組

| 公司 | 主要業務與判斷 | 建議 | 官方來源 |
| --- | --- | --- | --- |
| 3044 健鼎（上市） | 主要業務包含 PCB 製造，另列工業自動化機械及電子收銀機；與華通同屬電路板製造層級。 | 保留；不宣稱客戶或產品組合相同。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=3044) |
| 2368 金像電（上市） | 製造加工雙層、多層 PCB；與華通的多層板業務直接重疊。 | 保留。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=2368) |
| 4958 臻鼎-KY（上市） | 集團製造 PCB；2025 年度年報列軟板、硬板、HDI、IC 載板等產品線，與華通有硬板／HDI 交集。 | 保留於廣義 PCB 組；軟板及載板差異須標示，不能稱純伺服器板同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=4958)、[2025 年度年報](https://www.zdtco.com/download/2025AnnualReport_CH) |
| 8155 博智（上櫃） | MOPS 業務欄為電子零組件製造；官網進一步確認產品為多層硬板及 HDI，與華通同一製造層級。 | 保留。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=8155)、[公司簡介](https://www.accl.com.tw/en/modules/news/article.php?storyid=1) |
| 2313 華通（上市） | 主要製造多層 PCB；可與本組板廠比較，計算自己的參考時排除自己。 | 保留。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=2313) |

共 5 家，華通扣除自己剩 **4 家**；本批無必須新增的缺口。建議定稿定位為「廣義 PCB 製造參考」，保留產品組合差異，不能寫成純伺服器／純硬板同業；家數達標不代表獲利、成長或倍數完全可比。

## 4. pcb-materials：拆成樹脂、電子玻纖、銅箔，禁止跨子組平均

| 公司 | 主要業務與判斷 | 建議 | 官方來源 |
| --- | --- | --- | --- |
| 4722 國精化（上市） | 製造工業合成樹脂及相關化學品，亦列玻纖強化塑膠；可作長興的廣義樹脂候選，不能與玻纖布／銅箔廠混算。 | 保留至「工業合成樹脂」子組；未證明是相同 PCB 樹脂產品組合。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=4722) |
| 1802 台玻（上市） | 經營平板玻璃、玻纖布／束及玻璃器皿；有電子玻纖業務，但整體公司含不同市場的玻璃產品。 | 移除全公司倍數同業；不能把玻纖部門當成整家公司。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1802) |
| 5475 德宏（上櫃） | 製造加工 PCB 基層板用玻璃布及相關材料；與富喬電子玻纖同屬玻纖材料鏈。 | 保留至「電子玻纖／玻纖布」子組。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=5475) |
| 8358 金居（上櫃） | MOPS 列電子零組件及煉銅業，官網確認製造供 CCL／PCB 使用的電解銅箔；與樹脂、玻纖的產品及成本機制不同。 | 保留至「電解銅箔」子組。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=8358)、[公司簡介](https://www.co-tech.com/tw/about/info) |
| 1717 長興（上市） | 產銷工業合成樹脂、印刷電路基板／光阻材料與特殊化學品；不是玻纖布或銅箔廠。 | 保留至「工業合成樹脂」子組；與國精化僅能作廣義候選。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1717) |
| 1815 富喬（上櫃） | 主要經營電子級玻璃纖維；與德宏、建榮同屬電子玻纖材料範圍。 | 保留至「電子玻纖／玻纖布」子組；仍有紗／布製程與等級差異。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=1815) |
| 5340 建榮（上櫃） | 製造加工 PCB 基層板用玻璃布及相關原材料；可補電子玻纖／玻纖布子組。 | 新增至玻纖子組。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=5340) |
| 4989 榮科（上市） | 主要製造及銷售電解銅箔，與金居產品層級相同；市場別核對為上市。 | 新增至銅箔子組。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?TYPEK=all&step=1&firstin=1&co_id=4989) |

原指定對象長興扣除自己，樹脂候選只剩 **1 家**；富喬扣除自己，電子玻纖子組即使補建榮也只剩 **2 家**。銅箔共 2 家，成員扣除自己剩 **1 家**。全部仍「資料不足」；不補入不同產品的化學品、CCL 或板廠湊數，也不將這三條材料鏈再合併平均。

## 核對紀錄

- MOPS 公司欄位在 2026-10-14(Wed) 逐筆取得，核對回傳代號與簡稱；官方請求串行，每次請求前間隔至少 1.2 秒，所有本機查取／解析以 `nice -n 19` 執行。未呼叫 FinMind、未讀 secrets、未跑重運算。
- 來源 URL 使用同一 `ajax_t05st03` 查詢的 GET 形式；已以 3491 實取驗證可回傳公司業務。這是公司業務核對，未抓行情、時間序列或計算估值倍數；表內家數為本次建議名單計數。
- Pi 已在本回合唯讀複核所提供業務摘要與排除自身的計數邏輯；未獨立查證官方資料。採納其提醒：南亞不能沿用改組後平均，候選未證明可比性不計入有效同業。
- 「家數足夠」只表示名單門檻；實算時仍須用同一日期、同一把尺的有效倍數，排除自己及無效值後若不足 3 家，仍顯示「資料不足」。未查當日倍數，因此未聲稱任何組今日已可計算。

## 該批建議定稿表

| 原組／建議範圍 | 建議名單（代號／簡稱） | 移除／新增 | 排除自己後家數與使用結論 |
| --- | --- | --- | --- |
| `petrochem` → 大宗石化／樹脂廣義參考 | 1301 台塑、1326 台化、1304 台聚、1308 亞聚、1312 國喬 | 移除 6505 台塑化、1303 南亞；新增 1312 國喬 | 成員各剩 4 家；**原指定南亞不適用，南亞顯示資料不足**。不可沿用原 `usedBy`。 |
| `leo-rf` → 昇達科微波／衛星元件待補組 | 3491 昇達科（定位錨點，停用平均） | 移除 2313 華通、6285 啟碁、2314 台揚；不新增 | 昇達科剩 0 家，**資料不足**。 |
| `pcb` → 廣義 PCB 製造參考 | 3044 健鼎、2368 金像電、4958 臻鼎-KY、8155 博智、2313 華通 | 不移除、不新增 | 華通剩 4 家，名單門檻足夠；保留軟硬板／載板組合差異。 |
| `pcb-materials`／工業合成樹脂候選 | 4722 國精化、1717 長興 | 原混組停止平均；移除 1802 台玻 | 長興剩 1 家，**資料不足**；未證明相同 PCB 樹脂營收重心。 |
| `pcb-materials`／電子玻纖、玻纖布 | 5475 德宏、1815 富喬、5340 建榮 | 新增 5340 建榮 | 富喬剩 2 家，**資料不足**。 |
| `pcb-materials`／電解銅箔 | 8358 金居、4989 榮科 | 新增 4989 榮科 | 成員各剩 1 家，**資料不足**。 |
