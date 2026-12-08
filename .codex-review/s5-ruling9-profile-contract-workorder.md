# WO-PROFILE-IDENTITY-CONTRACT — 待 Claude 裁定，禁止自動套用

在做什麼：v3.5 S5 裁定9 R2修補。PR23@2e5c0d90與PR27@9138b82c未改；PR28原正式R1 NO1/3、歷史NO2保留。本工單不重設計數，不改測試斷言。

已確認：原CI40135972154兩個wrong-code assertion真RED獨立於稍後shutdown；本輪在R2修補上重跑原斷言仍兩RED。Cloud report-only task_e_6add35645cf08323bbbb9065c3986134 的+92/-0原件已核，僅advisory；總管另以exact source及原生診斷核值，不當作正式YES。來源見round62-intake.json、round62-controls.json、round62-profile-identity.json及其逐檔SHA。

具體歧義：s2-regressions.test.mjs:2282-2303的fixture先把該90xx從2026-10-08(Thu) baseline移除，2026-10-12(Mon)官方profile有首日日期，再把native profile code整體改9999。admitOfficialMarket由改過的官方profile建立current universe；resolveOfficialUniverseChanges及findOfficialMigration也從同一profile推導9999上市與price-exception。舊90xx官方close仍有、9999官方close沒有；非關鍵個股缺值本來允許。採樣也由current universe算，無獨立expected code可判斷9999一定是錯字。這是admission-only觀測，不代表9999 full ingest可成功。

總管修正Cloud敘述：此fixture是addition-only，officialUniverseDependencies.actionSources=false，並未額外抓TWSE新上市action作雙源確認；不能把「來源候選存在」說成「這輪實抓」。這也不證明C globally impossible。

請 Claude 決定一個具名契約，未裁定前保持原兩斷言RED：

A（建議，最小）：兩例要測的是「已綁定proof中code被改」。明確核准修改/重分類現有兩例（目前immutable223536bytes內，不能總管自行改prefix），先真admit合法profile，再只改sealed proof單一identity leaf，要求第一個provider前typedG-DATA-03且0FinMind。保留合法不同newlisting與ordinary missingrow/nullcell正控；不新增runtime來源或public/schema介面。

B：若確實要在free admission拒絕「整份官方profile一致換成另一個合法code」，需指定獨立的官方listing identity權威與雙市場對稱規則：來源endpoint、CAS membership、code/date/market binding、缺資料/矛盾行為。TWSE現有newlisting可做候選不等於TPEx有同義獨立入口；不能用FinMind、input.market、名稱相同、100% close coverage或每個quote一定在profile來猜。此契約超出既有C/B/P scope，須Claude先核exact producer/consumer/interface/write scope。未核准不實作。

Owner：Claude裁定契約；原Cloud owner做核准runtime/fixture修補；Pi原owner做獨立append-only測試（若A需明確放行原兩例prefix變更）；Codex總管驗收/push。不是重新研判行情/研究/計分。

必測：雙市場untouched listing、firstfull/retry、合法sampled null2形式、sealed positive偽造null、sealed proof wrongcode負控、若B則真獨立source矛盾負控與coherent different listing正控。核每個Subtest實際命中、typedgate/phase與0FinMind；新exactHEAD正式Pi及專用CI完整綠，既有兩RED不可skip或降斷言。CI上輪shutdown原因仍需環境owner解釋，不改runner/VM也不以重跑掩蓋assertion。

Done：Claude明確核A/B與exact scope，原owner修補後PiYES+同HEAD nativeCI完整完成，再依原recipe純整合PR27到PR23，更新首日案例staging計畫。兩monitor部署STOP與dynamicfull→early acceptedUNRUN/真送/手機≤1h/十交易日界線保留。

拒收：猜獨立expected identity；修改prefix或放寬斷言未核准；把admission通過當full成功；把fixture診斷PASS當原RED已修；同模型Pi當跨模型簽字；缺完整CI/checkout/cleanup。

回退：只撤本工單核准的新binding/fixture變動；獨立sampled-null R2修補及原PiNO/CI負收據不可抹除。候選PR23與PR27原件繼續保全；不部署/merge/開測試機/真送/真FinMind。
