# 估值同業名單 v1 核對：第 4／4 批

核對日：2026-10-14(Wed)。範圍僅 `chassis`、`foundry-mature`、`motion-control`、`pcb-equipment`、`machine-tool`、`distribution`、`display-tv`、`construction`，以及 unresolved 三項中的四家公司；未修改 draft。

**建議移除 5 家、新增 5 家；茂矽另列候選，不計新增。成熟製程與顯示器／電視代工仍不足 3 家。** unresolved 四家公司均提出業務分類，暫不建立可計算的同業平均。

依 [STANDARD-v1.md](STANDARD-v1.md) §4、§5 與附錄第 4 條，家數均排除自己。下表是業務名單建議，並未查當日 PE／PB／PS、近四季財務或 240 個有效交易日；**名單家數達標不等於當日有效倍數家數達標**，實算還要排除無效值，且只平均同一把尺。保留公司仍須注意各表所列產品組合差異。

每家公司均逐筆查 MOPS「主要經營業務」；登記文字較概括時，補公司官方產品／投資人資料。MOPS 查詢串行，請求之間休息至少 1.1 秒，擷取與整理使用 `nice -n 19`，未呼叫 FinMind、未讀 secrets、未跑重運算。查詢欄位與時間收據：`.tmp/peers-v1-review-part4/mops-targeted.json`。以下「可比／不可比」是依官方業務作出的本次審查判斷。

## 1. chassis：改稱「伺服器機殼／機構平台」

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 勤誠 8210（上市） | 設計製造伺服器、儲存及 PC 機殼，提供機構整合方案。與機殼廠可比，但含準系統整合，不能視為純鈑金加工。 | [MOPS][m8210]、[公司簡介](https://www.chenbro.com/zh-TW/about) |
| **移除** | 川湖 2059（上市） | 研發製造伺服器導軌、鉸鏈及滑軌。核心是導軌零組件，產品功能與競爭門檻不同，建議另列「伺服器滑軌」，不混入機殼平均。 | [MOPS][m2059] |
| 保留 | 營邦 3693（上櫃） | 製造產業電腦／伺服器機箱、存儲平台及系統平台。可作機構平台同業；自有品牌與系統平台組合不同，屬較寬口徑參考。 | [MOPS][m3693]、[公司簡介](https://www.aicipc.com/tw/about/) |
| 保留 | 迎廣 6117（上市） | 製造電腦機殼及週邊設備，產品包含伺服器。與機殼／機構平台可比，須留意消費型 PC 機殼與伺服器組合。 | [MOPS][m6117]、[官方法說](https://in-win.com/uploads/Investor/conference/2025%E8%BF%8E%E5%BB%A3%E7%A7%91%E6%8A%80%E5%85%AC%E5%8F%B8%E6%B3%95%E4%BA%BA%E8%AA%AA%E6%98%8E%E6%9C%832020528-%E4%B8%AD%E6%96%87%E7%89%88_s.pdf) |
| 保留 | 晟銘電 3013（上市） | 製造 PC、NB、Server 等機構件，從事沖壓、射出及組裝。核心機構製造可比，另有 MIM 零組件事業。 | [MOPS][m3013]、[公司簡介](https://www.uneec.com/tw/about) |

移除川湖後留 4 家，排除自己剩 3 家；不再把這組描述為「純機殼」，本批不另新增。

## 2. foundry-mature：成熟製程晶圓代工

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 聯電 2303（上市） | 提供邏輯與特殊製程晶圓代工，包含成熟製程。商業模式可比，但產品與製程組合不等同其他兩家。 | [MOPS][m2303]、[製程技術](https://www.umc.com/zh-TW/Product/technologies/Index/logic) |
| 保留 | 世界 5347（上櫃） | 依客戶訂單與設計製造積體電路，並提供相關光罩、封測與設計技術服務。屬客戶委託製造，可留在晶圓代工組。 | [MOPS][m5347] |
| 保留 | 力積電 6770（上市） | 提供記憶體、客製化邏輯及分離式元件晶圓代工。可留，但記憶體曝險與聯電／世界不同。 | [MOPS][m6770]、[公司簡介](https://www.powerchip.com/zh-tw/staticpage/company-profile) |
| **候選，暫不新增** | 茂矽 2342（上市） | 聚焦功率半導體與電源管理 IC 晶圓製造，產品含 MOSFET、IGBT、類比 IC 及二極體。確有代工業務，但主要製程／產品組合差異較大，本批未核得足以支持整家公司平均的營收分項，先列「功率／特色晶圓代工」候選。 | [MOPS][m2342]、[公司簡介](https://www.mosel.com.tw/about_1.html)、[晶圓代工服務入口](https://www.mosel.com.tw/silicon_2.aspx) |

已查可補候選茂矽，未為湊家數直接納入。主名單維持 3 家，排除自己只剩 2 家：**資料不足**。若後續明確採較廣的「成熟／特色晶圓代工」定義，再審茂矽。

## 3. motion-control：縮窄為「精密傳動／電機運動控制」

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 上銀 2049（上市） | 研製滾珠螺桿、線性滑軌、減速機及機器人等精密傳動產品。與同層的精密傳動及運動控制供應商可比。 | [MOPS][m2049]、[主要產品與服務](https://esg.hiwin.tw/ch3/ch3_1.aspx) |
| **移除** | 亞德客-KY 1590（上市） | MOPS 主業為氣動控制、執行、氣源處理及輔助元件，官方亦列線性滑軌。因主業重心是氣動系統，建議另列「氣動元件」，不能寫成沒有線性產品或不屬運動控制。 | [MOPS][m1590]、[集團簡介](https://wwww.airtac.com/about.aspx?c_kind2=1) |
| 保留 | 直得 1597（上市） | 研製線性滑軌、螺桿、線性模組與高性能電機等產品。與上銀、全球傳動的線性產品及大銀的控制／定位產品有交集。 | [MOPS][m1597]、[產品總覽](https://chieftek.com/zh-hant/products/) |
| 保留 | 大銀微系統 4576（上市） | 研製精密運動控制元件及微米／奈米定位系統。可留在電機運動控制組，須留意半導體高精度定位需求差異。 | [MOPS][m4576]、[產品介紹](https://www.hiwinmikro.tw/zh/product/overview) |
| 保留 | 台灣精銳 4583（上市） | 製造精密減速機、齒輪齒條等傳動產品，另有客房／餐飲服務。與同層精密傳動供應商可作參考，旋轉傳動與線性傳動不應解讀為完全同質。 | [MOPS][m4583]、[官方產品](https://www.apexdyna.com/zh-tw) |
| **新增** | 全球傳動 4540（上市） | 製造銷售滾珠螺桿、線性滑軌與滾珠花鍵。與上銀、直得直接重疊，是比氣動主業公司更貼近的補項。 | [MOPS][m4540]、[代號／投資人資料](https://www.tbimotion.com.tw/investors/investors-01) |

建議 5 家，排除自己剩 4 家；定義採精密傳動／電機運動控制，不泛稱所有自動化元件。上銀與大銀的集團關聯亦應揭露。

## 4. pcb-equipment：PCB／IC 載板設備

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 牧德 3563（上市） | 製造非接觸機械視覺檢測設備，涵蓋 PCB、HDI 與 IC 載板 AOI／AVI。屬同一客戶資本支出鏈，但檢測設備與加工設備產品不同。 | [MOPS][m3563]、[公司介紹](https://www.machvision.com.tw/about/) |
| 保留 | 群翊 6664（上櫃） | 提供 PCB／FPC／載板塗佈、乾燥、壓膜等製程與自動化設備。可比同為板廠製程設備供應商。 | [MOPS][m6664]、[官方產品](https://gp-line.com/) |
| 保留 | 志聖 2467（上市） | 提供 PCB 貼膜、撕膜、熱製程、電鍍前處理及先進封裝設備。PCB 業務可比，半導體設備組合須另註。 | [MOPS][m2467]、[產品／公司簡介](https://www.csun.com.tw/) |
| 保留 | 大量 3167（上市） | 提供 PCB 鑽孔／成型設備及半導體檢測、量測設備。可留，但不能把全公司視為單一 PCB 鑽孔業務。 | [MOPS][m3167]、[官方產品](https://www.taliang.com/) |
| **新增** | 迅得 6438（上市） | 製造 PCB／IC 載板自動化設備及半導體搬運、倉儲系統。與板廠設備投資週期相關，可補入較廣的 PCB／載板設備組，須揭露半導體業務差異。 | [MOPS][m6438]、[產品範圍](https://www.saa-symtek.com/zh_tw/PRODUCTS/products.html) |

建議 5 家，排除自己剩 4 家；這是板廠製程、檢測與自動化設備參考組，並非相同機型的製造商集合。

## 5. machine-tool：工具機／金屬加工設備

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 亞崴 1530（上市） | 設計製造 CNC 加工中心及自動化設備，涵蓋立式、臥式、龍門與五軸機。與切削工具機廠可比。 | [MOPS][m1530]、[公司沿革／產品](https://www.awea.com/awea_tw/company_profile/) |
| 保留 | 東台 4526（上市） | 製造工作母機、CNC 車床及切削中心機。核心為金屬加工整機，與同組可比。 | [MOPS][m4526] |
| 保留 | 程泰 1583（上市） | 製造 CNC 車床、自動化機械與工作母機。可留；與亞崴同集團，不能把兩者當成完全獨立的景氣樣本。 | [MOPS][m1583]、[集團官方消息](https://www.awea.com/awea_tw/news/index.php?pageNum_RecNews=0&totalRows_RecNews=34) |
| 保留 | 穎漢 4562（上市） | 提供全自動設備與工具機，核心產品包括彎管／管端成形；官方集團亦有嘉賀 CNC 車銑設備。留在較廣的金屬加工設備組，不能稱為純 CNC 切削廠。 | [MOPS][m4562]、[集團業務](https://www.ylm.com.tw/en/page/about-us.html) |
| **新增** | 高鋒 4510（**上櫃**） | 製造工作母機，產品涵蓋立式、臥式、龍門與鑽孔攻牙加工中心。與亞崴等直接同業可比，代號及市場均已核對。 | [MOPS][m4510]、[公司／產品簡介](https://www.kafo.com.tw/tw/About) |

建議 5 家，排除自己剩 4 家；穎漢是成形／切削綜合參考。若對程泰或亞崴另排除集團內另一家公司，名單仍剩 3 家，實際倍數有效性另檢。

## 6. distribution：縮窄為「半導體／電子零組件通路」

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 文曄 3036（上市） | 代理全球半導體原廠產品，提供電子零組件通路服務。與 IC 通路商可比，跨國併購與融資結構差異須另註。 | [MOPS][m3036]、[官方營運概況](https://esg.wtmec.com/wp-content/article/additional-post/operations-profile) |
| 保留 | 大聯大 3702（上市） | MOPS 本體為產業控股公司，集團核心是半導體零組件代理與通路。應看合併營運，不能因本體登記「投資業」誤分類。 | [MOPS][m3702]、[集團概況](https://www.wpgholdings.com/about/info/zhtw/wpg-add-value) |
| 保留 | 增你強 3028（上市） | 代理半導體元件，另有記憶卡、3C 零售商品。核心零組件通路可比，附註零售組合差異。 | [MOPS][m3028]、[投資人業務概述](https://www.zenitron.com.tw/tw/investor-relations) |
| **移除** | 聯強 2347（上市） | 經營商用加值、消費、通訊與半導體產品綜合通路及維修服務。雖有半導體通路，整家公司組合較不同，建議另列「資訊／3C 綜合通路」。 | [MOPS][m2347]、[公司簡介](https://www.synnex-grp.com/en/company-profile) |
| 保留 | 擎亞 8096（上櫃） | 提供半導體電子零組件採購與配銷服務。與零組件通路商可比，供應商與行動裝置曝險集中度須另註。 | [MOPS][m8096]、[官方業務說明](https://www.coasiaelec.com/wp-content/uploads/mangboard/2025/08/20/F358_CoAsia_2024_ESG_Report.pdf) |
| **新增** | 威健 3033（上市） | 代理電子零組件及週邊設備，核心包含 IC 半導體零組件代理經銷。可補同層通路參考，另有週邊設備業務。 | [MOPS][m3033]、[官方業務說明](https://weikeng.com/content.php?no=54) |
| **新增** | 益登 3048（上市） | 代理銷售半導體零組件並提供相關研發／技術支援。與文曄、大聯大等通路模式直接可比。 | [MOPS][m3048]、[公司概述](https://www.edomtech.com/zh-tw/investor/article/profile/) |

建議 6 家，排除自己剩 5 家；比較的是零組件通路，不把各公司不同代理線當成完全同質。

## 7. display-tv：顯示器／電視整機代工

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留為寬口徑參考 | 佳世達 2352（上市） | 設計製造液晶顯示器、投影機，合併公司另有醫療與其他事業。有整機製造交集，但多角化使全公司倍數無法代表單獨顯示器業務，不當成瑞軒的純電視同業。 | [MOPS][m2352]、[顯示器業務](https://www.qisda.com/tw/products/displays)、[醫療事業](https://www.qisda.com/tw/products/medical-equipment) |
| **移除** | 友達 2409（上市） | 研製 TFT-LCD 面板及其系統，並提供場域／智慧移動方案。雖有系統業務，面板製造資產與產品經濟特徵不同，建議另列「面板」，不混整機代工平均。 | [MOPS][m2409]、[主要產品說明](https://csr.auo.com/tw/environment/product/materials) |
| **移除** | 群創 3481（上市） | 製造 LCD 面板及模組，並有系統整合產品。核心面板製造與瑞軒整機代工不同，建議另列「面板」，不因有電視產品即納入。 | [MOPS][m3481]、[官方公司介紹](https://hrrecruit.innolux.com/globalweb_s/en/about.html) |
| 保留 | 瑞軒 2489（上市） | 設計、製造與銷售 TFT-LCD 顯示器及 LCD TV。是本組電視／顯示器整機業務最直接的成員。 | [MOPS][m2489] |

查補結果：中光電 5371 的 MOPS 登記包含液晶顯示器／電視、投射系統及背光裝置；官方產品頁亦確認投影與背光業務。本批未核得 LCD 電視整機代工的營收比重，**暫不新增**，不能把登記有電視直接等同主要是電視代工，也不能宣稱它完全沒有電視業務（[MOPS][m5371]、[官方投影產品](https://www.coretronic.com/product/vsbg/large-venue)、[背光／觸控模組](https://www.coretronic.com/product/xZBzZ2/detail)）。

寬口徑剩 2 家，排除自己僅 1 家；若嚴格採瑞軒純電視代工，連佳世達也只能列旁註，已核直接同業為 0 家。兩種口徑均為**資料不足**，不拿面板廠補滿。

## 8. construction：營造承攬工程

| 建議 | 公司 | 主要業務與理由 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 根基 2546（上市） | 承攬土木、建築、水利、基礎、橋樑與隧道工程。與營造承攬商可比。 | [MOPS][m2546] |
| 保留 | 潤弘 2597（上市） | 承攬建築／土木工程並生產預鑄梁柱、樓板、外牆等。可留，但預鑄製造與建築工程組合不同。 | [MOPS][m2597] |
| 保留 | 工信 5521（上市） | 承攬道路、橋樑、隧道、碼頭、捷運及房屋建築工程。公共土木工程與皇昌較有交集。 | [MOPS][m5521] |
| 保留 | 達欣工 2535（上市） | 承攬住宅／商辦、高科技廠房及交通工程。屬營造承包同業，廠房／建築案組合須另註。 | [MOPS][m2535] |
| 保留 | 皇昌 2543（上市） | 承攬土木建築工程。與承攬型營造商可比，不能混入以售屋認列收入的建商平均。 | [MOPS][m2543] |

維持 5 家，排除自己剩 4 家；無明顯必補項。本組應稱營造承攬，避免「營建」被解讀為含房地產開發商。

## unresolved：分類建議，暫不計同業平均

| 公司 | 查明業務／建議分組 | 資料不足的原因 | 官方來源 |
| --- | --- | --- | --- |
| 鉅橡 8074（上櫃） | MOPS 登記含印刷電路基板、絕緣材料；官方產品明列 PCB 鑽孔蓋板、墊板與電木板。建議另列「PCB 鑽孔耗材／絕緣材料」，不加入 PCB 設備，也不僅憑「基板」二字當成一般 PCB／CCL 製造商。 | 本批未核滿同類業務的三家同業，暫標資料不足；分類本身已有官方依據。 | [MOPS][m8074]、[官方產品](https://www.aurona.com.tw/)、[官方產品簡報](https://www.aurona.com.tw/picture/investor_service/694a2abaa74e2.pdf) |
| 金聯成 7865（興櫃） | 回收、分解廢鉛酸蓄電池，冶煉再生鉛錠。建議另列「再生鉛／廢鉛酸電池回收」，不以一般垃圾處理或資源回收商直接充作同業。 | 代號正確；MOPS 興櫃日為 **2025-10-02(Thu)**，已超過日曆一年。興櫃的同口徑主尺／240 有效日尚未驗，本批亦未核滿三家同業，暫標資料不足；不能宣稱必然未滿一年。 | [MOPS][m7865]、[公司簡介／代號](https://www.jlc-ycle.com/intro) |
| 易威 1799（上櫃） | 開發製造通用醫藥成分與產品；官方包含高難度學名藥及 505(b)(2) 改良劑型新藥。建議另列「學名藥／改良劑型」，不把它等同純原創新藥研發公司。 | 本批未核滿同類三家同業，暫標資料不足；它也不是「完全沒有新藥業務」。 | [MOPS][m1799]、[藥物開發業務](https://www.easywellbio.com/zh-tw/goods.php?assets_id=5&id=48) |
| 禾榮科 7799（**上市**） | 開發 AB-BNCT 治療設備、檢測／治療用藥及維修服務。建議另列「BNCT 放射治療平台（設備＋藥物）」，不硬混一般醫材或純新藥公司。 | MOPS 上市日為 **2025-09-15(Mon)**，已非興櫃且超過日曆一年。本批未核滿同類三家同業，暫標資料不足；240 有效日仍須實算，不能以新上市名稱直接判定年限不足。 | [MOPS][m7799]、[官方治療平台](https://www.heron-neutron.com/)、[上市沿革](https://www.heron-neutron.com/en/about-History) |

Pi 本輪僅複核提供的業務與判斷，未獨立查證官方來源；採納其對茂矽候選、佳世達多角化與有效家數的提醒。複核 thread：`3605c425-ad57-4436-bcf9-3df7a0b659fa`；原文在 `.tmp/peers-v1-review-part4/pi-semantic-review.md`。

## 該批建議定稿表

下表為建議名單，未回寫 draft。「扣自己後家數」只算業務名單；候選、旁註與當日無效倍數不得充數。

| group ID | 建議名單（代號／簡稱） | 移除 | 新增 | 扣自己後家數 | 本批結論 |
| --- | --- | --- | --- | --- | --- |
| chassis | 8210 勤誠、3693 營邦、6117 迎廣、3013 晟銘電 | 2059 川湖 | 無 | 3 | 名單家數達標；採機殼／機構平台寬口徑 |
| foundry-mature | 2303 聯電、5347 世界、6770 力積電 | 無 | 無；2342 茂矽僅候選 | 2 | **資料不足** |
| motion-control | 2049 上銀、1597 直得、4576 大銀微系統、4583 台灣精銳、4540 全球傳動 | 1590 亞德客-KY | 4540 全球傳動 | 4 | 名單家數達標；縮窄精密傳動／電機運動控制 |
| pcb-equipment | 3563 牧德、6664 群翊、2467 志聖、3167 大量、6438 迅得 | 無 | 6438 迅得 | 4 | 名單家數達標；含製程、檢測、自動化設備 |
| machine-tool | 1530 亞崴、4526 東台、1583 程泰、4562 穎漢、4510 高鋒 | 無 | 4510 高鋒 | 4 | 名單家數達標；穎漢為綜合設備，揭露集團關聯 |
| distribution | 3036 文曄、3702 大聯大、3028 增你強、8096 擎亞、3033 威健、3048 益登 | 2347 聯強 | 3033 威健、3048 益登 | 5 | 名單家數達標；限零組件通路 |
| display-tv | 2489 瑞軒；2352 佳世達僅寬口徑製造參考 | 2409 友達、3481 群創 | 無 | 寬口徑 1；純 TV 0 | **資料不足**；佳世達非純電視平均樣本 |
| construction | 2546 根基、2597 潤弘、5521 工信、2535 達欣工、2543 皇昌 | 無 | 無 | 4 | 名單家數達標；限營造承攬 |

<!-- 以下逐筆公司基本資料連結均於核對日實際查詢；GET 可直接回傳主要經營業務。 -->

[m1530]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=1530
[m1583]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=1583
[m1590]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=1590
[m1597]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=1597
[m1799]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=otc&co_id=1799
[m2049]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2049
[m2059]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2059
[m2303]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2303
[m2342]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2342
[m2347]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2347
[m2352]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2352
[m2409]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2409
[m2467]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2467
[m2489]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2489
[m2535]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2535
[m2543]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2543
[m2546]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2546
[m2597]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=2597
[m3013]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3013
[m3028]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3028
[m3033]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3033
[m3036]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3036
[m3048]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3048
[m3167]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3167
[m3481]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3481
[m3563]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3563
[m3693]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=otc&co_id=3693
[m3702]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=3702
[m4510]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=otc&co_id=4510
[m4526]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=4526
[m4540]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=4540
[m4562]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=4562
[m4576]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=4576
[m4583]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=4583
[m5347]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=otc&co_id=5347
[m5521]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=5521
[m6117]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=6117
[m6438]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=6438
[m6664]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=otc&co_id=6664
[m6770]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=6770
[m7799]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=7799
[m7865]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=rotc&co_id=7865
[m8074]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=otc&co_id=8074
[m8096]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=otc&co_id=8096
[m8210]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=sii&co_id=8210

[m5371]: https://mopsov.twse.com.tw/mops/web/ajax_t05st03?encodeURIComponent=1&step=1&firstin=1&off=1&TYPEK=all&co_id=5371
