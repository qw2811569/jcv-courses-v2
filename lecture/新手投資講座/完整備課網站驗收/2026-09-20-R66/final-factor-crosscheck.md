# Canonical 四因子最終交叉檢查

範圍：只讀目前的 `factor-status-data.json`、`factor-status-view.mjs`、`build-course-materials.mjs`、其實際消費的 `課堂主稿.json`，以及 `podcast/course-transfer-current.md`。未重查新行情。以下只列可由現有檔案直接確認的錯誤。

## 1. Builder 把 canonical 新表與舊敘述同時輸出，舊敘述沒有被取代

- 路徑：`docs/self-media/lecture/新手投資講座/build-course-materials.mjs:142`
- 實際行為：`all-sector-decisions` 先插入 `factorStatusHTML()`，隨後仍接上整段 `clean(x.html)`。因此 canonical 表正確不代表學員頁已一致。
- 具體衝突：
  - `docs/self-media/lecture/新手投資講座/課堂主稿.json:220` 的舊表仍寫「中砂……四因子看起來幾乎都齊」；canonical `/directions/9` 卻是「缺＝待驗、財＝待驗、轉／漲也只到公司展望或外部轉述」。
  - 同一段仍寫「藥華藥＝轉＋財」；canonical `/directions/15/factors/財` 明列「待驗：新增病患和銷售不等於費用扣完已多賺」。
- 建議：刪除舊 HTML 內的因子成立速記，或讓這些句子直接由 canonical 生成。至少加 build assertion，禁止 `all-sector-decisions` 的舊 HTML 再出現「四因子幾乎都齊」「藥華藥＝轉＋財」等與 canonical 相反的字串。

## 2. Podcast 仍用單季 EPS 當「財＝多賺」的成立例

- 路徑：`docs/self-media/podcast/course-transfer-current.md:85`、同檔事件表的「南亞科第一季每股賺 8.41 元」列。
- 錯誤：第 85 行先把「財」定義成「最後有多賺」，接著只給南亞科單季 EPS 8.41 元便稱為財。這與同檔第 31 行「有 EPS 數字，還要比較才知道有沒有變好」及 canonical `editorial_rule`「單期 EPS 不構成財因子改善」直接矛盾。
- 建議：把教學定義改成「財先分已有獲利與獲利改善」；若要示範「改善」，必須補同口徑比較期，否則將南亞科例標成「有實績，改善仍需比較」。事件研究的分類標籤也要同步，避免表格又把單季 EPS 呈現成已改善。

## 3. CCL 的「財＝待驗」漏掉已引用資料中的明確季比改善

- 路徑：`docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/factor-status-data.json:221-227`（`/directions/5/factors/財`）。
- 錯誤：canonical 說「還要確認毛利與淨利是否同步改善」，但它的研究來源 `q4-selection-20260917/iteq-common-window.md:11-16,28-31` 已列聯茂 Q2 毛利率 22.02%、營益率 16.03%，Q1 分別為 11.42%、4.64%，並明寫財已進入損益表。這不是只靠單期 EPS。
- 建議：財狀態改為「獲利已改善」，claim 使用上述 Q2 對 Q1 毛利率／營益率比較；另把現金流仍負、漲價能否蓋成本保留在限制與 next check，不要用未來仍需驗的項目抹掉已發生的季比改善。

## 4. 中砂的「財＝待驗」也漏掉已引用資料中的比較期

- 路徑：`docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/factor-status-data.json:400-411`（`/directions/9/factors/財` 與 `selection_reason`）。
- 錯誤：canonical 寫「尚無當期獲利核對」，但其引用的 `proof-extension/challengers-research.md:96` 已列 Q2 毛利率 40.05%、營益率 24.22%、EPS 3.49，並給 Q1 EPS 2.94；同檔第 104 行也明寫 Q2 毛利和 EPS 上升。至少 EPS 已有同口徑季比，不是單期數字。
- 建議：以可確定的 Q2 EPS 3.49 對 Q1 2.94 改為「獲利已改善」；若 Q1 毛利率／營益率的原件數值未在 canonical 證據鏈完整列出，就不要額外聲稱兩項比率也改善。同步改掉 `selection_reason` 的「尚無當期獲利核對」。

## 5. 華邦「缺＝事件／產品已確認」把研究待查的瓶頸升格成已發生事實

- 路徑：`docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/factor-status-data.json:161-168`（`/directions/4/factors/缺`）。
- 錯誤：claim 是「華邦高容量 NOR 合格供給受良率與認證限制」，但所列 evidence matrix 只把「新產能良率、客戶認證」列為 bottleneck／後續風險；`winbond-common-window.json` 沒有這個已發生主張。所附 TrendForce 是產業／產品供需來源，也不能單獨證成「華邦供給目前正被良率與認證卡住」。
- 建議：若沒有具名原件，狀態降為「公司展望或外部轉述」或「待驗」，claim 改成已能證明的特定 NOR 供需；把良率／認證移到 next check。若要保留「事件已確認」，需補能直接支持華邦、該產品與該限制的精確來源。

## 6. 聯茂「漲」的 claim 比引用來源更具體

- 路徑：`docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/factor-status-data.json:213-219`（`/directions/5/factors/漲`）。
- 錯誤：canonical 寫「一般伺服器用較低階材料調價」，但目前 source array 只有 evidence matrix 與 `iteq-common-window.json`。可核對的公司申報原句是「受惠於漲價效應和 AI 相關需求成長」，能支持公司層級漲價效應，不能直接支持「一般伺服器用」「較低階材料」兩個限定。精確版本若來自媒體或投顧，該原文沒有掛在這格。
- 建議：claim 收斂為「聯茂公司申報稱受惠漲價效應；品項與成本轉嫁仍待拆」，並直接引用 `iteq-sources/frozen-stock-row.json` 對應原句；若保留品項限定，補上實際支持該限定的原文 URL 與來源層級。

## 7. 光通訊「缺＝反作用」判斷正確，但該格沒有把實際證據交給 renderer

- 路徑：`factor-status-data.json` 的 `/directions/6/factors/缺`；實際證據在 `q4-selection-20260917/optical-common-window.md:13-14`。
- 錯誤：canonical 該格 source 只有三個 repo 內部路徑，未含第 13 行「公司稱可出貨量受光纖原料分配制約」的採訪 URL。`factor-status-view.mjs:14-15` 只把 `https://` 項目做成連結，因此學員看到「光纖原料短缺會卡交貨」時沒有可點的直接證據。
- 建議：把第 13 行實際採訪 URL 放進「缺」這一格；第 14 行成本轉嫁採訪應依其支持的格子另行掛載，不要只靠同方向其他格的來源讓讀者猜。

## 8. BBU 複合 claim 的唯一外部連結只屬 AES，卻被 renderer 掛在包含順達的整句下

- 路徑：`factor-status-data.json:327-335`（`/directions/8/factors/轉`）、`factor-status-view.mjs:14-17`。
- 錯誤：claim 前半是「順達新 CSP 與高功率機種」，後半是「AES 既有 BBU 需求」；唯一 `https` 來源 `news/id/6597559` 的本地封存標題明確是 AES-KY。順達官方原件 `https://mopsov.twse.com.tw/nas/STR/321120260729M001.pdf` 只支持 H2／Non-IT 展望；Q4 新 CSP 與 8kW／12kW 的現有來源是工商／IEK 採訪 `nsl_id=494bc9f8dae84a5eae8c70ccfcc8b572`。`r18-unmodeled-directions-20260918.json` 反而把 AES URL 錯標成順達 Q4 來源，不能沿用。renderer 目前只顯示無公司名的「原文1」，視覺上等同讓 AES 新聞替整個順達＋AES 複合主張背書。
- 建議：拆成公司別 claim，或把 source 改成帶 `label/company/claim_scope/url` 的結構；至少補順達官方簡報可點連結，並把連結文字改成「AES BBU 需求」「順達 H2／產品展望」，不再使用無法辨認歸屬的「原文1」。
