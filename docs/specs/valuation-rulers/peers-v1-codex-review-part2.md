# 估值同業名單 v1：Codex 核對第 2/4 批

核對日：2026-10-14(Wed)。僅核對指定 8 組；本檔為建議，未修改 `peers-v1-draft.json`。

**建議移除 4 家、新增 6 家；`semi-consumables`、`abf` 仍不足 3 家；`adv-packaging` 不可供台積電取同業平均，亦應顯示「資料不足」。** 封測組保留產業分類名單，但否決其對台積電的 `usedBy` 映射；這項映射調整不計入移除公司數。

依 [STANDARD-v1.md](STANDARD-v1.md) §5／附錄第 4 點，排除自己後至少需 3 家。以下家數為**業務可比候選上限**，尚未檢查評估日各公司的主尺及有效倍數；實算若再排除虧損、無有效倍數或口徑不合者而不足 3 家，仍須顯示「資料不足」。不同主尺的倍數不得混算。

來源方法：逐家公司直接查 MOPS 公司基本資料「主要經營業務」（`ajax_t05st03`、`step=1`、`firstin=1`、`co_id=公司代號`），並以公司官方產品／業務頁及法說資料釐清登記文字過於籠統之處。表內「MOPS」均連到對應公司查詢；若直連受網站限制，可在[公司基本資料入口](https://mopsov.twse.com.tw/mops/web/t05st03)輸入該代號查詢。保留／移除屬本次研究判斷，並非公司或交易所認定的估值同業。直接請求採串行、完成後間隔至少 1.2 秒，本機研究程式以 `nice -n 19` 執行；未呼叫 FinMind、未讀 secrets、未查行情或預估財務數字。

## 1. battery-pack｜電池模組

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 6121 新普 | 鋰電池模組研發、製造與組裝，涵蓋筆電等資訊產品；與本組同為電池模組製造商。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6121)、[官方主業](https://www.simplo.com.tw/article.php?cid=12&id=360&lang=tw&ot=all&tb=3) |
| 保留 | 3211 順達 | 製造資訊產品、儲能及備用電源電池模組；與新普、加百裕有直接產品重疊。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3211)、[資訊產品](https://www.dynapack.com.tw/h/DataDetail?cont=7638&key=iczce)、[備用電源](https://www.dynapack.com.tw/h/DataDetail?cont=7632&key=iczce) |
| 保留 | 3323 加百裕 | 研發製造鋰電池模組；與同組的模組設計、電芯採購及組裝模式相近。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3323)、[官方業務](https://zh-tw.celxpert.com.tw/) |
| 保留 | 4931 新盛力 | 製造儲能、輕型交通工具與電動工具用鋰電池模組；應用組合與筆電模組不同，但核心產品相同，可作較廣義模組同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=4931)、[官方法說](https://www.stl-tech.com/upload/ckeditor/files/2025-EarningsCallMaterial.pdf) |
| **新增** | **3625 西勝（TPEx）** | 主業明列鋰電池模組研發、製造及銷售，與本組直接可比；加入業務池，是否有有效 PE 另依評估日處理。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3625)、[公司投資人入口](https://www.c-techone.com/tw/investor/shareholder) |

補查 **6781 AES-KY（TWSE）**：也是動力與工業儲能鋰電池模組廠，但官方確認為新普集團子公司；本版已有新普，建議暫不將兩者同時等權納入，以免重複反映同一集團業務。這是本次名單取捨，不另新增標準鐵律。[MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6781)、[公司簡介](https://www.advancedenergysolution.com.tw/article.php?lang=tw&tb=1)、[集團關係](https://www.advancedenergysolution.com.tw/article.php?cid=250&lang=tw&tb=4)。

定稿建議 5 家；加百裕扣除自己後 4 家。

## 2. semi-consumables｜建議收斂為「再生晶圓」

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 8028 昇陽半導體 | 晶圓再生與晶圓薄化代工；與中砂的再生晶圓服務直接重疊，但不是中砂鑽石碟業務的完整替代同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=8028)、[官方業務](https://www.psi.com.tw/index.asp) |
| **移除** | **3680 家登** | 主做光罩／晶圓傳載解決方案及相關設備；載具製造與晶圓再生加工不是相同產品，不能僅因都服務半導體就取平均。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3680)、[官方業務](https://esg.gudeng.com/Value) |
| **移除** | **3010 華立** | 供應半導體、資通訊、顯示器及 PCB 材料設備，官網明列材料通路本業；通路商與再生晶圓／研磨耗材製造服務的獲利結構不同。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3010)、[官方業務](https://www.wahlee.com/zh-TW/about) |
| **新增** | **1560 中砂（TWSE）** | 製造研磨品、切削刀具並提供再生晶圓；補入代表股本身，讓名單可對稱使用，算中砂時仍須排除它。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=1560)、[再生晶圓](https://www.kinik.com.tw/zh-tw/Products/ReclaimedWafer.html)、[鑽石碟](https://www.kinik.com.tw/zh-tw/Products/CMPDiamondDisk.html) |
| **新增** | **3583 辛耘（TWSE）** | 主業含半導體設備代理、自製設備與晶圓再生服務；有與中砂、昇陽直接相同的再生服務，可列部分可比候選，但須保留設備業務差異。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3583)、[官方再生服務](https://www.scientech.com.tw/zh-hant/Products/Scientech/WaferReclaim) |

收斂後為 3 家、扣除自己後 2 家，**資料不足**。這只是再生晶圓方向的候選池，不能稱為涵蓋中砂全部業務的可用平均；本次未確認可合理補足的第四家，不以載具商、材料通路商硬補。

## 3. adv-packaging｜封測分類保留，台積電映射移除

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留作封測分類 | 3711 日月光投控 | 控股旗下封裝、測試與電子製造服務（EMS）；可作廣義封測參照，但合併倍數含 EMS，並非純先進封裝倍數。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3711)、[公司官方財報公告（SEC）](https://www.sec.gov/Archives/edgar/data/1122411/000095010326001661/dp241159_6k.htm) |
| 保留作封測分類 | 6239 力成 | 晶圓針測、封裝、成品測試等服務，以記憶體封測為重要核心；與其他封測廠有業務重疊，與台積電整體不可直接類比。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6239)、[官方業務](https://www.pti.com.tw/en/about/about) |
| 保留作封測分類 | 2449 京元電子 | 核心為晶圓與成品測試、預燒及系統級測試；屬測試服務商，不是與台積電同型的晶圓製造或完整先進封裝廠。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2449)、[官方業務](https://www.kyec.com.tw/zh-tw/About/公司簡介) |
| 保留作封測分類 | 6147 頎邦 | 凸塊、晶圓測試及 COF／COG 等封裝，核心包含顯示驅動 IC 封測；有封測共同性，但產品週期與高階運算封裝不同。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6147)、[官方業務](https://www.chipbond.com.tw/en/html/about-chipbond) |
| 保留作封測分類 | 3374 精材 | 晶圓級尺寸封裝、後護層封裝及測試，涉及感測器與客製化晶圓結構；屬利基晶圓級封裝，不能代表台積電整體獲利結構。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3374)、[官方業務](https://www.xintec.com.tw/chi/CCD/AX_Introduction.html) |

**移除 `usedBy: IMAP 10 台積電2330` 這條估值映射；不建議以本組平均乘台積電 EPS。** 台積電主業為專業晶圓代工，另提供 CoWoS／InFO／SoIC 等先進封裝；有共同封裝技術不等於整家公司可比。[台積電 MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2330)、[最新完整年度年報：2025 年度](https://investor.tsmc.com/static/annualReports/2025/english/index.html)。

5 家可留作「封測產業參照」分類，**本次不核准它們互取「純先進封裝」平均**。對現有使用者台積電，核准可比家數為 0，顯示「資料不足」；不為此用途再補其他封測廠，也不跨批展開晶圓代工名單。

## 4. abf｜ABF 載板

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 8046 南電 | 製造 ABF／PP 載板及一般 PCB；有實際 ABF 產品，與本組直接可比。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=8046)、[官方主要業務](https://www.nanyapcb.com.tw/nypcb/english/AboutNanYaPCB/CompanyProfile/Company) |
| 保留 | 3189 景碩 | 製造 IC 載板，產品包含高階 FCBGA／ABF 與 SiP 載板；與南電、欣興有直接產品重疊。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3189)、[官方業務說明](https://www.kinsus.com.tw/en/html/message_from_the_chairman/index) |
| 保留 | 3037 欣興 | 製造 PCB 與 IC 載板，產品含覆晶載板；與同組有載板製造共同本業，但整體倍數也受其他 PCB 產品影響，不是 ABF 單一部門估值。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3037)、[官方 2025 年度年報（2026 年股東會版本）](https://www.unimicron.com/files/money/Shareholders_Meeting/115%E5%B9%B4%E8%82%A1%E6%9D%B1%E6%9C%83%E5%B9%B4%E5%A0%B1.pdf)、[覆晶載板產品](https://www.unimicron.com/product_FCBGA.html) |

補查 **4958 臻鼎-KY（TWSE）**：確有 IC／ABF 載板布局，不能說它「沒有 ABF」；但整體產品還涵蓋 FPC、SLP、HDI、硬板等。本次未取得足以認定整體獲利結構與三家成熟載板廠相近的依據，**暫不新增**，不可僅憑 ABF 擴產題材湊數。[MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=4958)、[官方業務／年報摘要](https://www.zdtco.com/tw/investor/qa)、[官方投資人簡報](https://www.zdtco.com/download/upload2026_03_12220260312171743qh8z9ncpr1pdf)。

維持 3 家；欣興扣除自己後 2 家，**資料不足**。本批未確認適合直接補入的第四家台灣上市櫃整體公司；海外同業不在本次台股名單補查範圍。

## 5. heavy-electric｜建議明定為「輸配電設備」

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 1503 士電 | 重電、電器機器等製造，具變壓器及高低壓配電盤產品；可與本組比較輸配電需求，但也含車用與工控業務。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=1503)、[重電事業](https://en.seec.com.tw/Content/Messagess/contents.aspx?MSID=655607561252543643&MmmID=655355404315571636&SiteID=10) |
| **移除** | **1504 東元** | 多元經營馬達／機電自動化、能源工程與空調等；雖已進入變壓器市場，整體公司仍不宜直接當成輸配電設備製造商的等權同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=1504)、[官方業務與併購說明](https://www.teco.com.tw/zh-tw/press/news/20250603-1) |
| 保留 | 1513 中興電 | 輸配電設備與工程，核心產品包含 GIS，另有空調、發電及氫能業務；與本組同屬電網設備供應，須註明不是變壓器純同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=1513)、[官方業務](https://www.chem.com.tw/tc/about.aspx) |
| 保留 | 1514 亞力 | 配電盤、輸配電器材、變壓器及電力電子產品；與本組有直接設備產品重疊。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=1514)、[官方業務](https://www.allis.com.tw/zh-tw) |
| 保留 | 1519 華城 | 製造變壓器、配電盤與配電器材，並承接統包工程；與士電、亞力在輸配電設備上可比。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=1519)、[官方投資人資料](https://www.fortune.com.tw/tw/Investor_information.aspx) |

建議保留 4 家；士電、華城扣除自己後各 3 家，無須再為家數補公司。此為輸配電設備的較廣義同業池，不稱為純變壓器組。

## 6. fab-facility｜廠務工程

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 6139 亞翔 | 工業機電整合、無塵室及製程管線的設計建造；與同組共享高科技廠房統包／工程承攬模式。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6139) |
| 保留 | 6196 帆宣 | 廠務自動化與整合系統，另有設備材料銷售及客製設備製造；有實際廠務統包業務，可保留但註記多事業差異。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6196)、[官方業務](https://www.micb2b.com/about/introduction/) |
| 保留 | 5536 聖暉* | 高科技產業無塵室、機電及製程設施設計建造，另提供節能整合；與本組直接可比。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=5536) |
| 保留 | 6691 洋基工程 | 高科技廠房無塵室、機電空調統包及節能服務；與同組的工程交付、專案認列模式相近。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6691) |
| 保留 | 2404 漢唐 | 半導體與光電廠房、無塵室、機電及特殊製程系統的規劃建造與維護；為本組直接同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2404) |

維持 5 家；漢唐、亞翔扣除自己後各 4 家。不同案場／地區與設備銷售占比會影響利潤，但不因此否定其廠務工程共同本業；本批無必要新增。

## 7. passive｜被動元件

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 2492 華新科 | 製造 MLCC、晶片電阻及其他被動元件；與國巨、信昌電及禾伸堂的被動元件產品重疊。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2492) |
| 保留 | 2375 凱美 | 製造鋁電解電容、電阻及馬達風扇；可列廣義被動元件同業，但不能稱為純 MLCC 公司。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2375)、[官方法說](https://jamicon.teapo.com/upload/InvestorConference/202508271747400.pdf) |
| 保留 | 2472 立隆電 | 鋁電解電容研發製造，並向鋁箔等上游整合；與凱美更直接可比，對其他成員則屬廣義被動元件參照。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2472)、[官方業務](https://www.lelon.com.tw/en/about2.php) |
| 保留 | 6173 信昌電 | 製造晶片電容、晶片電阻與介電瓷粉；有直接被動元件本業，與華新科、國巨的產品重疊。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6173) |
| 保留 | 3026 禾伸堂 | 自製 MLCC，並經營主動／被動元件通路與其他元件業務；可保留作混合型被動元件同業，整體倍數含通路，應明示差異。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3026)、[官方業務](https://www.holystone.com.tw/page_list.php?mlevel1=6&mlevel2=32) |
| 保留 | 2327 國巨* | 電阻、電容及磁性等多元被動元件製造；可作本組綜合型代表，但並非各細分產品純同業。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2327)、[官方年報](https://yageogroup.com/content/Resource%20Library/Financial/Yageo%202025%20Annual%20Report_c.pdf) |
| **新增** | **2478 大毅（TWSE）** | 晶片電阻、電阻網路及保護元件的研發製造；補足電阻製造商，比純元件通路商更適合加入本組。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=2478)、[官方業務](https://www.tai.com.tw/TAI_ESG/about2) |

建議 7 家；國巨、禾伸堂扣除自己後各 6 家。**保留的前提是組名維持「廣義被動元件」**，不得把這個平均標成「MLCC 同業平均」；若日後改為 MLCC 專組，須重新剔除鋁電解／純電阻公司並重算家數。禾伸堂正確代號確認為 **3026**；不在本批修改 P1 資料。

## 8. inductor｜電感／磁性元件

| 建議 | 公司 | 主要業務與可比性 | 官方來源 |
| --- | --- | --- | --- |
| 保留 | 3236 千如 | 電感、濾波器、變壓器及 LTCC 等磁性元件製造；核心電感業務與三集瑞直接重疊。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3236)、[官方業務](https://www.atec-group.com/tw/about-abc) |
| **移除** | **6284 佳邦** | 研製天線模組、電感、濾波與保護元件，整體為多元射頻／保護元件組合；本次未取得電感足以代表整體獲利的依據，不納入專門電感組的等權平均。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6284)、[官方產品業務](https://www.inpaqgp.com/cn/index.php) |
| 保留 | 6862 三集瑞-KY | 主業為電感，產品含一體成型與組裝式功率電感；適合作本組核心成員，簡稱應保留 `-KY`。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6862)、[官方法說](https://zh-tw.trio.com.tw/uploadfiles/378/News/Investor-Conference/1130926簡報.pdf) |
| **新增** | **3357 臺慶科（TPEx）** | 專注磁性材料及電感元件，產品有一體成型功率電感、繞線電感、磁珠與網路變壓器；與千如、三集瑞產品直接重疊，官方簡稱為「臺慶科」。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=3357)、[官方業務](https://www.tai-tech.com.tw/data-aboutus) |
| **新增** | **6155 鈞寶（TWSE）** | 製造磁芯、電感晶片、磁珠及共模線圈等電感／EMI 元件；屬磁性元件製造商，可補入，但與三集瑞的功率電感產品組合仍有差別。 | [MOPS](https://mopsov.twse.com.tw/mops/web/ajax_t05st03?step=1&firstin=1&co_id=6155)、[官方業務](https://www.kingcore.com/) |

建議 4 家；三集瑞扣除自己後 3 家。此組口徑為電感／磁性元件製造，不宣稱四家都是純一體成型功率電感公司。

## 該批建議定稿表

| group ID | 建議名單（代號／官方簡稱） | 移除／新增 | 排除自己後／現有使用者 | 建議狀態 |
| --- | --- | --- | --- | --- |
| battery-pack | 6121 新普、3211 順達、3323 加百裕、4931 新盛力、3625 西勝 | 移除 0／新增 1 | 組內各 4；加百裕 4 | 業務池足額，標明應用差異 |
| semi-consumables | 8028 昇陽半導體、1560 中砂、3583 辛耘 | 移除 2／新增 2 | 組內各 2；中砂 2 | **資料不足**；收斂為再生晶圓候選池 |
| adv-packaging | 3711 日月光投控、6239 力成、2449 京元電子、6147 頎邦、3374 精材（僅分類參照） | 成員不變；移除台積電估值映射 | 分類名單雖有 5 家，台積電合格可比者 0 | **台積電：資料不足**；不啟用本組估值平均 |
| abf | 8046 南電、3189 景碩、3037 欣興 | 移除 0／新增 0 | 組內各 2；欣興 2 | **資料不足** |
| heavy-electric | 1503 士電、1513 中興電、1514 亞力、1519 華城 | 移除 1／新增 0 | 組內各 3；士電、華城各 3 | 業務池足額；口徑為輸配電設備 |
| fab-facility | 6139 亞翔、6196 帆宣、5536 聖暉*、6691 洋基工程、2404 漢唐 | 移除 0／新增 0 | 組內各 4；亞翔、漢唐各 4 | 業務池足額，保留帆宣多事業註記 |
| passive | 2492 華新科、2375 凱美、2472 立隆電、6173 信昌電、3026 禾伸堂、2327 國巨*、2478 大毅 | 移除 0／新增 1 | 組內各 6；國巨、禾伸堂各 6 | 業務池足額；僅廣義被動元件平均 |
| inductor | 3236 千如、6862 三集瑞-KY、3357 臺慶科、6155 鈞寶 | 移除 1／新增 2 | 組內各 3；三集瑞 3 | 業務池足額；口徑為電感／磁性元件 |

成員調整合計：**移除 4 家**（家登、華立、東元、佳邦），**新增 6 家**（西勝、中砂、辛耘、大毅、臺慶科、鈞寶）。建議名單共 36 個組內席位，其中封測的 5 席僅供分類參照；名單足額不等於當日有效倍數已足額。

輸入 draft SHA-256（核對前）：`e77891cde5cd7e36332561519b7c30cc47e49421c531baa6c172fedd48930142`。
