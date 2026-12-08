# P4 v3.5-stability 測試機驗收計畫（待 Claude，不執行）

日期：2026-10-22(Thu)。施工交付目標為2026-10-29(Thu)前各線待Claude；連續10個交易日的觀察期必須在實際部署後起算，不能在此期限內冒稱已完成。

## 進場條件與責任

- Codex整合者：S1／S2／S3 draft PR的exact HEAD、真Cloud task/status/full diff行數、Pi原報告與native packet SHA、jcv-ci-1-p4 CI job/runner/run/checkout provenance全部齊。依Claude裁定2／3，S1縮小版與S2已Pi R3 YES＋native CI綠並獲Claude確認；歷史NO完整保留，S5候選另外同版Pi與CI，最多3次NO。S3 PR18 @237bc7d3工程已確認，不重開工程審。S4是文件，以現有證據完成並標無資料，不阻程式。
- 依裁定3／4，S1／S2／S3候選已獲確認，再整合PR20 cap40與PR24臨時休市；清單列每筆commit/SHA，衝突保留兩側已審契約，由Cloud提出有限組合、總管逐byte核實，不另加功能。market-ingest衝突退回owner交修正版再審，不由整合者另寫新邏輯。CI實際checkout必記錄；依上述裁定，只差R026部署文件的wholeTreeExact=false可接受，但仍需逐路徑證sourceScopeExact=true；不得把此例外套用runtime差異。
- Claude最後確認候選與計畫；測試機開機／正式部署／Telegram真送各需本人另外核准窗口。本輪不開機、不部署。
- 共用環境AI_CONTEXT＋check必PASS；維運於窗口即時查native metadata/IAM/IP/quota，gcloud明確account/project。staging預設TERMINATED；開發機不啟browser。
- 磁碟在每個建包/測試階段前驗/mnt/data>=10GiB且/>=15GiB；最多2棵本任務worktree，push後即remove，保留他人工作。

## 開機前 closure（IMAP-R024／第六輪）

1. 凍結exact candidate source、實際tar SHA、manifest inventory及逐bytes/SHA，驗所有relative imports/dependencies、renderer/font/ECharts、selector、calendar/approval/schema、systemd units/timeout/鎖契約；所有新preflight/migration/alert模組必在closure內。測試報告不是tar閉包證明。既有build-v3-release-bundle.py主要替換industry-map與既有template路徑，不能假設會納入新增scripts/imap/production-monitor.mjs或monitor units；窗口前須列出S3獨立精確封包／安裝與回復方式及import closure，缺任一項STOP。本輪只交純整合候選，未修改builder或安裝工具。
2. 在本機離線驗bundle，保留秘密掃描與root helper窄介面測試、rollback exact包及SHA。禁止在bundle或brief放token/chat id/auth/env_file內容；沿原staging dummy credential及raw/cache，不搬正式憑證。
3. 判斷baseline／官方fixtures與CAS closure完整：8908轉市成功樣本、另一新code的雙向上市櫃轉市/IPO/下市、矛盾/非法日期/原bytes改寫反例。更名功能與更名驗收案例依Claude裁定延後v3.6，不列本版矩陣。未知schema必STOP但不能默認靠人做正常migration。
4. 開機前另核guest root helper：維運比對實際 `/opt/jcv-imap-staging/bin/staging-admin.py` SHA與核准source，必須支持本版 `prepare-current-full` 契約。candidate deploy或三檔tools包不會更新該helper；不符時需另案核准精確安裝／備份／回復步驟，否則STOP，不進E2E。實際guest SHA留窗口讀回，不猜值。
5. 先準備guest關機保險（維運核原第六輪安裝方式/期限，確認loaded timer與Native shutdown出口），計畫寫清預算與截止；缺保險不開機。不猜新unit名稱或自行發明sudo入口。
6. 維運確認staging獨立8443 route、Basic Auth、自簽TLS驗證、P2健康/單元SHA/PID/NRestarts基線；staging publisher timer仍disabled/inactive。

## 核准窗口內的 staging 執行順序

1. 維運開機後核native身分、shared revision/SHA，再驗原guest關機保險有效；不是只看網站可開。
2. 依既有staging.py deploy/tools/fixtures入口安裝exact候選。完整重播僅使用封存CAS，sandbox禁外網、FinMind真呼叫0，保留raw/cache原件。full與early均須經真runLive/assemble/publish gate及原來HTTP bytes/SHA驗證；合成fixture不當新行情。
3. S1（縮小版）：逐一注入calendar/official未上架/日期/市場變動/filings/baseline失敗，證明第一個FinMind呼叫之前即停止，FinMind transport含user_info/quota=0；保存每URL request ledger。benchmark URL、provider刷新與一般retry快取重用已依裁定2延至v3.6，不列本版驗收。日期/hash與CAS provenance原驗證仍不得放寬。
4. S2：8908及未hardcode新code、TWSE→TPEx與TPEx→TWSE、IPO/下市以官方原bytes+URL+有效日期+SHA與受控CAS provenance自動生event，full正常發布；更名不列本版案例。雙市場同code、來源/日期/方向矛盾、不支援結構先STOP並進S3告警。不得改研究、rubric或baseline原件。
5. S3：fake AF_UNIX sender驗單次失敗1小時內、2連失敗、full落後1交易日、daily/account quota不足、reader故障，訊息含安全白話原因+下一排程；持久outbox/restart/timeout/rate_limited/deduped prior_status=sent vs claimed/error皆驗。此步真Telegram=0。
6. 瀏覽器驗收只在核准測試/CI環境，沿第六輪核定完整矩陣與page concurrency=1，不平行開頁。開跑前與每次admission，該實際browser host的 `/` 必須滿足既有E2E工具>=20GiB；一般建包的10/15GiB門檻不能取代此較嚴條件，不能降低工具閾值或移回開發機跑browser。保存full release ID；early驗完，先執行既有prepare-current-full SAVED_FULL_RELEASE --clock <核定simulationClock>，再讀回full/normal/OK及2099測試期限。E2E傳相同clock；過期/等於deadline/讀失敗必INVALID_SETUP，不能重播full取代該步。
7. 驗early→full自然排程/失敗保留上版/nextExpectedAt不洗白/鎖BUSY與timeout、HTTP auth路由、既有遊戲與frozen研究SHA不變。每輪stage與CI證據保留scope；CI綠不代替native排程與瀏覽器矩陣。
8. 回滾先由維運依核准順序drain writer並驗idle，保留flock inode；逐一盤點本輪改動面。program用原rollback-program但它會立即replay full，須先證舊版replay/import/state migration閉包與資料相容性；payload/status需按核准saved release另切與逐bytes讀回，不假定rollback-program可還原原payload/status。tools套用必保存本次transaction backup，成功／PREPARED／部分安裝皆沿該backup執行 `tools-rollback BACKUP`，復核adapter／獨立8443 include原bytes、nginx驗證與program指標。若另案改root helper或unit，沿各自核准備份精確還原。順序須進窗前預審，不臨時發明sudo入口；回復後program/payload/status/units/timer原狀與P2 health200/PID/NRestarts/unitSHA均另存讀回。保留fixtures/raw/cache/研究/歷史原件與負收據，不刪或replace鎖。
9. 窗口結束由維運stop並以native readback確認TERMINATED，保存guest保險是否觸發、spend stop、固定IP仍附掛；未關機不結案。

## 真送一次與十交易日正式觀察（另窗）

- S3工程通過不代表送達驗收。真送一次依S3交付的alert-acceptance.md，本人核准部署窗才做：先核P3原設定/socket/不同UID ACL與import closure，不列印秘密；只發一個可辨識event ID，保存transport accepted與本人手機實收兩種證據。error/claimed不確定不可自動換ID重送；失敗保留負收據、停新timer並回復候選設定。
- ≤1h須另存故障發生、監看辨識、原event ID入outbox、transport送出與本人手機實收時間；由故障起算，不能從status落盤後才算。核准窗口注入publisher SIGKILL/timeout、配對STOP後先成功再poll、mixed journal/積壓及容量場景，保留負收據；安全白話訊息包含原因與下一排程。工程fake測試與transport accepted不能代替手機實收或自然排程證據。
- 正式部署另案。以已驗官方calendar列10個實際交易日，逐日記錄早版15:10起各重試/full18:30與後續重試、發布時刻/release/date/SHA/判斷版本、人工介入=0、所有失敗偵測/送達延遲<=1h。每一日早版/完整版都須符合既有核定deadline；不能只挑最後成功一輪。
- 任何人工修補/資料錯日/缺早或full/逾deadline/告警逾1h，觀察標RED並由Claude裁定恢復起點；不刪負收據、不把靜態安裝或單次成功當連續10日完成。

## 本輪狀態

依Claude裁定3／4建立 feat/imap-v35-stability 純整合候選：S2已含exact S1，再接S3，追加PR24（已含PR20 cap40）的既有修正；本計畫沿PR17受審版修訂scope，候選同版Pi／jcv-ci-1 CI另收。未跑staging、未真送、未開始十交易日觀察。S4文件不擋程式；真送／手機實收／≤1h／十交易日仍屬部署後驗收。各線最新狀態以p4-stability-board.md與exact收據為準。

已知限制（裁定3接受）：S2動態full→early完整consumer正負控coverage尚未補驗；既有focused／persisted／fresh-node測試不當作該動態鏈證明。核准測試窗口須保存完整full→early鏈正負控收據；未執行明列UNRUN，不能由單一元件綠推論完整驗收。

額度邊界：另案R027已靜態部署cap40；本候選依裁定4納入PR20同版cap40，未操作或更改正式設定。部署前由維運核當時正式exact source／設定並另外處理版本對齊，不能覆蓋另案cap40或拿本候選當成正式額度讀回。S3原受審monitor仍以daily20契約驗calls；若正式已產生limit40，不能聲稱此候選可直接部署並正常判讀。需Claude／維運另裁定exact來源對齊與回歸，未解決前部署STOP，總管不在純整合補runtime。

修訂：2026-10-22(Thu)依Pi R1 NO補上B1 helper能力/獨立安裝gate、B2各變更面回復與drain/舊版replay閉包、B3 browser host既有20GiB admission；未執行上述窗口操作。

修訂：2026-10-23(Fri)依Claude裁定2／3排除更名與retry快取案例，明列S2 full→early動態coverage限制；未執行測試機／正式操作。

## 裁定4追加矩陣：cap40與臨時休市（均UNRUN，待本人核准測試窗）

- 凍結PR24 `54ecc9a67c74fa2592e2eeb192d62752eb8cf847` 的calendar/schema/research calendar原bytes，及其官方來源SHA／reviewedClosures pin；不能以空行情response自動推定休市。PR20 `c0cf2211b806c2332cd08ba188b6558902c4c884` 與PR24所含cap40三檔需逐byte對照，部署包DAILY_LIMIT必讀回40，但不做真FinMind。
- 固定clock `2026-10-23(Fri)` 15:10／18:30（Asia/Taipei）：expectedTradeDate應為 `2026-10-22(Thu)`，休市日不做early；明確要求休市日為evaluationDate時G-CAL-01，含user_info的FinMind transport=0、counter不增、既有release保全。日期輸入給程式使用YYYY-MM-DD／ISO offset，收據必附完整年及weekday。
- 固定clock `2026-10-24(Sat)` 10:00：原週六full排程保留，使用 `2026-10-22(Thu)` 為最近完成交易日；不把週六多排成early，也不改既有週六full時刻。nextSchedule、nextExpectedAt、full stale tradeLag均應跳過已核休市日；以真工具／fake sender保留計算結果，手機實收仍UNRUN。
- 正控：以加入未來extraClosure前的原full snapshot，snapshotCalendar只移除snapshot.tradeDate之後新增的closure後，calendar hash exact吻合才可沿用；S2原baseline/evidenceRoot必保留。反控：任改snapshot calendar SHA、來源bytes／pin／日期／重複closure或非未來變更，都須拒絕，不拿前置fixture錯誤當有效負控。
- 以上日期為本版凍結fixture契約，沒有在此輪重新證實外部行情或自然排程；完整runLive→assemble→publish→HTTP bytes與動態full→early跨日正負控仍須核准測試窗補證，元件測試不代替全鏈。
- monitor原daily20仍為既知部署STOP：本輪僅整合已審來源，不改寫S3 cap契約或訊息；limit40 counter的判讀／告警回歸，以及monitor獨立封包/import/UID/group/ACL/socket/自有狀態與rollback閉包，均另案完成後才可部署。

修訂：2026-10-24(Sat)依Claude裁定4納入PR20/24與臨時休市矩陣；候選需新同HEAD Pi／專用CI，不沿用舊16607936綠燈。未開測試機、未部署、未真送。


## 裁定5有限相容修補（2026-10-24(Sat)；staging操作仍UNRUN）

WO-1只改monitor四個calendar fixture區塊，保留原stale交易日門檻、historical activation、跨程序event ID/text/schedule及rate-limit斷言；補休市健康無事件、真失敗仍告警、兩個實際交易日後stale與nextSchedule正負控。monitor runtime、daily20契約不改，limit40 reader/message仍為已知部署STOP。

WO-2只在publish舊full的validateMarket caller改用snapshotCalendar，保留baseline/evidenceRoot與所有lineage/hash gate；當日新full/early仍使用input.calendar。離線有限真consumer測試：合法舊full先過歷史assemble及early輸入建立，再走publish到指定的G-DATA-02後段sentinel，尚未到renderer/browser。以相同新測試搭舊source，必須在舊full驗證得到G-CAL-01。另驗新full/early hash拒絕、錯舊hash、非未來closure及baseline/filings/approval拒絕；這些不等同完整發布成功或CAS migration全鏈。窗口仍須補完整runLive→publish→HTTP bytes及動態full→early正負控。不得將有限sentinel測試當新release G-CAL-01豁免。

裁定5本輪開啟正式review epoch0/3，歷史NO2與負收據保全；新sameHEAD Pi及jcv-ci-1 CI另收，大型focused只交CI。測試機開機、部署、真FinMind、真Telegram、手機實收、≤1h及十交易日均未執行，既有封包/import/UID/ACL/socket/rollback閉包與cap40 monitor STOP不自動解除。


## 裁定6～12：新上市首日與已審 admission opening（2026-10-27(Tue)，全數 staging UNRUN）

候選先納PR28 exact f40b2df14e9feac9df23741d5a6cbb9d8f14b160（Claude裁定12確認PiR2 YES＋CI40155642694 attempt2、job121830135216完整通過），再整合PR27 exact9138b82c3ed81d5614b67a419f920c18438b4c31。保留裁定7～11已審契約，候選自身Pi與完整CI另收；未沿用修補分支綠燈。S5 NO1/3與歷史NO2保留，不另開epoch。

- 新股首日超過±10%：TWSE、TPEx各驗真admission→ingest→saved direct／JSON loader／fresh Node／assemble，官方profile bytes、URL／日期／SHA在受控CAS與ledger中一致；canonical listing proof與唯一price-exception納入seal，opening P的canonical hash等於admissionSha256。任一免費gate失敗（含市場／官方日期／來源矛盾）必在quota/user_info及首個FinMind前拒絕、transport0。只用凍結或合成資料，不查新行情。
- 同日retry：從已保存full與controller fullMarketLineage重推當次profile bytes＋tradeDate；零新增listing／transfer／delisting及零add/remove，保留唯一當次price proof。缺baseline/evidenceRoot、prior proof、current proof或opening不得取得新價格豁免；不能套用PR27舊baseline:null的live豁免正控。
- 竄改負控：合法admit正控先通，再只改sealed proof單一identity leaf，typed G-DATA-03且FinMind0；與可信官方整份profile在seal前一致換code的合法admission正控分列。wrong date／market／URL／route／raw SHA／native row／transition hash／來源membership／coherent selfhash forgery／duplicate proof／移除opening分別拒絕，不用hookFailed或fixture失敗代替產品負控。
- legacy：無opening的舊ledger保留原bytes，不回填；普通≤10%路徑正控可過，超過10%的新豁免拒絕。ordinary及雙向transfer與同日transfer不能借新股profile取豁免。
- 首日邊界：listing日等於目標且距baseline超過10個日曆日仍依官方事實判定；listing日在目標之前／之後／缺值均拒絕。第二檔股票超過10%而無其專屬proof必拒絕。NaN／Infinity／非正收盤價保留既有數值gate；合法sampled reasoned-null依已審契約處理，不放寬critical／95%完整度。
- 以上與前節臨時休市矩陣、開機前closure、prepare-current-full、page concurrency1、guest關機保險及native TERMINATED全部同時保留。正式十交易日觀察／真Telegram／手機實收／≤1h仍待本人核准窗口；monitor daily20對cap40及monitor獨立封包兩項部署STOP未解除，dynamic full→early完整coverage仍是裁定3接受UNRUN。
