# Q4 具名事件查核：華邦電 2344／世芯-KY 3661／AES-KY 6781

任務範圍：檢查三檔在 catalyst=0 是否誤殺公司自己發布的 Q4 2026 具名事件。只讀 repo 內已存檔的公司原件／模型研究檔；不讀我方課堂主稿；不上網抓新資料。

---

## 1. 華邦電 2344（NOR／一般DRAM）

**event: no｜dated: no（僅Q3/2027，非Q4 2026）｜profitLink: no（無Q4 2026具名毛利/報價指引）**

- 直接來源（法說會，2026-08-06公司召開）：
  > 「陳沛銘表示，目前DRAM市場仍處於『很緊、很緊』的狀態，第三季進入8月後，價格仍持續向上……陳沛銘更認為，2027年DRAM供給可能比2026年更加緊張」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/winbond-sources/cnyes-20260806-management.html:26`
  → 公司總座親口談的是 **Q3展望**與**2027年**供需，唯獨跳過 Q4 2026。
- 中央社同場法說（2026-08-06）：
  > 「記憶體市場持續缺貨，第3季產品平均售價將再攀升，預期2027年供需將比今年更吃緊。華邦電決定啟動高雄廠模組B計畫，預計明年1月動工，2029年量產。」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/winbond-sources/cna-20260806-outlook.html:3`
  → 高雄廠擴建是具名事件，但動工在**明年（2027）1月**、量產在 **2029**，跟 Q4 2026 無關。
- 英飛凌 NOR Flash／F-RAM 收購案（2026-09-16 公司新聞稿，公司自己的頁面）：
  > 「本交易預計於 2027 年下半年完成」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/winbond-sources/winbond-acquisition-20260916.html:511`（Infineon 官方稿同款用語見 `infineon-acquisition-20260916.html:20141`「the parties currently target closing the transaction in the second half of 2027」）
  → 這是貨真價實的公司具名事件（董事會已核准、有交易金額 US$1.12B），但**交割日期落在 2027H2**，不在 Q4 2026 視窗內，且對 2026 年度損益無揭露連結。
- 唯一提到「Q4」字樣的段落全部是**我方研究模型自己排出的季度**，不是公司揭露：
  > 「Q4產品量／ASP：−5%／−12%（熊）…+3%／+5%（牛）」「這條路徑不是獲利無限加速…共同四季EPS30.176由四季加總」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/winbond-common-window.md:76,86`；同款警語見 `winbond-forward-model.md:45`「基準 Q4 的 10–12% 混合 ASP 上升……**維持高檔整年仍是最有爭議、最該被挑戰的假設**」。
- TrendForce（2026-09-14）是外部研究機構對 2H26 高容量 NOR 的預測（90–110%漲幅），非公司揭露，且模型檔本身已標註「**沒有把TrendForce高容量NOR的H2漲90–110%當成整家公司Q4漲幅**」`winbond-common-window.md:39`。

**反證（對 catalyst=0 的最強挑戰）**：若把「法說會提到 2027 年供給比 2026 更緊」讀成隱含 Q4 2026 已進入緊張軌道的起點，也可以主張有一個模糊的方向性指引；但公司自己只具名承諾到 Q3，2027 的措辭是展望而非事件，且沒有給任何 Q4 2026 的量／價/認證/新客戶字眼。維持 catalyst=0 站得住。

---

## 2. 世芯-KY 3661（ASIC）

**event: yes（有限度）｜dated: yes（法說會明確講 Q4）｜profitLink: yes（毛利率指引，但方向是下滑）**

- 法說會摘要（Yahoo Finance 轉述，2026-08-20 法說；**本檔僅有轉述文字，原始 Yahoo Finance HTML 未存檔於 repo，見下方「反證」**）：
  > 「公司說 Q3 創新高、Q4 再季增、GM 降到『20% 出頭』」
  > 「CFO：Q3–Q4「20%-something」、全年 low-to-mid 20s；N2 年底 tape-out」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r18-unmodeled-directions-20260918.md:136,163`
- 同檔四格摘要：
  > 「需求｜北美單一CSP自研AI加速器（N3）5月底量產、6月出貨；公司說Q3營收與獲利創新高、Q4再季增，成長動能3–4年；N2專案年底tape-out、2027年底量產（2026-08-20法說）。」
  `.../r18-unmodeled-directions-20260918.md:140`
- Q4 可回查事件（供未來驗證用，非既成事實）：
  > 「10/10前9月營收（Q3是否≥240億）、11月中Q3財報GM是否落在21–27%、N2 tape-out是否年底完成、Q4月營收是否續增。」
  `.../r18-unmodeled-directions-20260918.md:143`
- 估值：以 25 倍研究折讓倍數計算的四季EPS 191.36 元對應上檔 **+43.02%**（正落在 40–50%），但該檔明確標記為 `CONDITIONAL_MODEL_40_ONLY_AT_STATED_MULTIPLE`——跨線與否**完全取決於 25 倍這個倍數是否被採認**（`.../r18-unmodeled-directions-20260918.md:39,136`：「跨線與否完全取決於這個倍數，這一格 Codex 必須對決」）。用 20 倍（研究預設保守值）只剩 **+14.4%**，這也是 `direction-score-inputs.json` id=7 實際登記的 `baseUpsidePct: 14.4`（見 pipeline/direction-score-inputs.json）。
- 同一份文件也點名這是本輪唯一具名 Q4 事件的 ASIC 代表，但原表只列創意3443：
  > 「該列只列創意為評分代表、世芯標『Q2官方簡報本輪查不到』。世芯2026-08-26公司新聞稿與2026-08-20法說摘要都可取得」
  `.../r18-unmodeled-directions-20260918.md:384`

**反證（對「有 Q4 事件」的最強挑戰）**：
1. **來源未落地**：CFO 對 Q4 的評論只有轉述（Yahoo Finance 摘要），globenewswire 2026-08-26 新聞稿與 Yahoo Finance 2026-08-20 法說摘要的原始 HTML **都沒有存進 repo**（`find` 全庫查不到 alchip/globenewswire 檔案），只能引用研究檔裡的二手轉述，不是本任務規則允許的「公司原件」逐字引用。若要嚴格套用「company-issued statement」門檻，這條證據等級應打折。
2. **毛利率指引方向是下滑，不是提高**：「GM降到20%出頭」是從 Q2 的 34.84% 掉到 20% 出頭，profitLink 存在（公司自己給了毛利率數字並連結營收），但屬於**稀釋性**指引，不是「獲利改善」型的催化劑；若催化劑分數隱含正向獲利驅動，這條證據的定性会有爭議。
3. **40–50% 上檔完全綁定一個尚未被市場證實採認的倍數（25x研究折讓 vs FactSet隱含43.2倍、trailing 46.4倍）**，不是可重算模型的既定基準；官方登記的 `baseUpsidePct` 用 20 倍算出僅 +14.4%。

---

## 3. AES-KY 6781（BBU備援電源）

**event: no｜dated: no｜profitLink: no**

- 8月營收新聞（鉅亨網 2026-09-04）：
  > 「隨著出貨動能維持高檔，法人預期2027年BBU的營收比重將進一步攀升……且除了現有主要雲端服務大客戶AWS之外，**2027年**可望持續納入新客戶，持續增添營運動能。」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/6781/20260904-cnyes.html`（JSON-LD `articleBody` 欄位）
  → 這是**法人（分析師）預期**，不是公司揭露；且新客戶窗口講的是 **2027年**，不是 Q4 2026。
- 我方研究檔明確做出區分、避免誤植：
  > 「[2026-09-04(Fri)鉅亨] 與 [2026-09-10(Thu)工商] 支持BBU出貨與結構變化，新增客戶的主要窗口是**2027年**。**同篇順達的『Q4新增CSP』不能放在AES頭上。**」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/challengers-research.md:78`
  → 這句話本身就是「不要把姊妹方向（順達3211）的Q4事件誤扣到AES」的反機制證據，直接對應任務要避免的風險——本查核確認這個防呆有守住。
- 順達（同方向、非本任務目標公司）才有公司法說列的 Q4 事件：
  > 「公司Q2法說列Q4新增CSP、8kW／12kW機種」
  `docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/q4-selection-20260917/proof-extension/r18-unmodeled-directions-20260918.md:350`（H1 EPS 3.40元來自「公司法說2026-07-29原件」，見同檔:346）
  → 但順達的 baseUpsidePct 是 **−52.3%（以AES的24倍）／用自己毛利率橋只有 −52.34%**，低於40%門檻，且它不是本任務三檔之一。
- AES 自己的 Q2 財報（2026Q2.txt）逐段查無 Q4／2027／新客戶／認證字樣的管理層評論，只有 IFRS 準則生效日期含「2027年1月1日」字樣（無關業務指引）。

**反證（對 catalyst=0 的最強挑戰）**：AES 8月營收本身確實續創新高、年增26.64%，若把「出貨動能維持高檔」這句法人評論寬鬆讀成隱含 Q4 動能延續，也能主張有方向性支撐；但這仍是分析師推測而非公司具名指引，且沒有任何 Q4 2026 的具體事件（新客戶認證通過、新機種出貨、調價）被公司自己講出來。catalyst=0 判斷成立。

---

## 估值 40–50% 上檔覆核（`proof-extension/latest-comparison.json` 凍結價基準 2026-09-16(Wed)）

| 公司 | baseUpsidePct（登記於 direction-score-inputs.json） | 是否落在40–50% | 備註 |
|---|---:|---|---|
| 華邦電 2344 | 39.30%（假設轉換價150元） | 差一點（39.30–40.41%視CB轉換價假設而定） | `proof-extension/latest-comparison.json` → `winbond_new_cb.rows`：轉換價220元時gap_pct=40.41%，但CB「發行日、價格、轉換條件未定」`status`欄位明載 |
| 世芯-KY 3661 | 14.4%（官方登記，20倍保守） | 官方登記值不在區間；43.02%在區間但屬未裁決的25倍情境 | `.../r18-unmodeled-directions-20260918.md:39` |
| AES-KY 6781 | 35.64%（24倍） | 不在區間 | `direction-score-inputs.json` id=8 `valuation.baseUpsidePct` |

---

## 未解決事項

| 項目 | 狀態 | 需要誰裁決 |
|---|---|---|
| 世芯-KY 25倍研究折讓倍數是否可採認（決定+43.0%是否成立） | 待決，研究檔自己標記需要跨模型對決 | 非本任務範圍；`r18-unmodeled-directions-20260918.md:136`已寫「這一格Codex必須對決」 |
| 世芯-KY Q4 CFO 指引的原始英文逐字稿未存檔（Yahoo Finance HTML缺失） | 若要更嚴格核實逐字語句，需要真正的公司法說原件或transcript | 需另外去補archive；本查核只能引用二手轉述 |
| 華邦電 CB（可轉債）發行細節（金額18億上限、轉換價、發行日）均未定案 | 純屬董事會上限授權，非已完成事件 | 待華邦公告實際條款 |
| AES-KY 是否有法說會原件（非8月營收新聞稿）可查Q4展望 | 本輪corpus只存了8月營收新聞與歷史PE，未見AES自己的法說逐字稿 | 若要補強需另外調閱AES法說簡報/transcript |

（不涉及分數或權重調整，僅供評分方參考。）
