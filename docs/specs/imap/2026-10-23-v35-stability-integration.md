# v3.5-stability 純整合候選

依Claude裁定3（2026-10-23(Fri)21:49:35 +0800），候選feat/imap-v35-stability只合已審S1＋S2＋S3。

- PR13 base：`3b8e259a5d03faaef5c5eeb070b5ccc3a74424f0`。
- S1 PR19：`f399f82cf4a3b7dd4f089ab2ea565aa7fa14d6e8`，Pi R3 YES、nativeCI39866914460，Claude確認；NO2與歷史保留。
- S2 PR21：`c1e669f140448c0870c705a575538be428aec5dc`，已含S1，Pi R3 YES、nativeCI39956060684，Claude確認；NO2與歷史保留。
- S3 PR18：`237bc7d39d8d63be7cd51e034166cf06279d4817`，Pi R3 YES、nativeCI39742426906，Claude確認工程；NO2保留。
- 計畫來源PR17：`002363344820d92942c38815f3b18808aa0405f5`，Pi YES_PLAN。修訂僅依最新裁定移除更名／retry快取驗收，加入已接受coverage限制。

從exact S2接S3無衝突，不另改runtime；全部整合檔逐bytes比對原HEAD。逐檔SHA與來源見同目錄v35-stability-source-inventory.json。候選同HEAD Pi及jcv-ci-1-p4 CI／真checkout provenance另收，舊線綠不當新候選綠。

S2動態full→early完整consumer正負控仍是已知coverage限制，Claude裁定3接受；部署窗口須保存完整鏈收據，目前UNRUN。更名、benchmark URL、provider刷新、一般retry快取延至v3.6。

未開staging／未部署／未真FinMind／未真Telegram／未啟browser／未合併PR／未改上限或研究評分。cap40屬另案R027，候選沿PR13不改上限，部署前另做exact source與設定對齊。真送、手機實收、≤1h及連續10個交易日皆未驗收。

部署前STOP條件：既有bundle builder不保證納新增monitor scripts/units，須獨立exact封包、imports、UID/ACL與rollback閉包；S3原monitor daily20與另案正式cap40亦待exact版本對齊。本輪不改builder／monitor／上限，不宣稱部署就緒。

## 裁定4純整合增量（2026-10-24(Sat)）

舊S5候選166079366c141ae0001342e8ae668a33eef54263已由Claude確認；本輪追加PR24 `54ecc9a67c74fa2592e2eeb192d62752eb8cf847`，內含PR20 `c0cf2211b806c2332cd08ba188b6558902c4c884` 相同cap40三檔。保留原分線與NO紀錄，不合併GitHub PR。

Git唯一衝突在run-live舊full的validateMarket呼叫；Cloud task `task_e_6adb9c982a1c8323baf1693d55ecf253` 提供有限組合，總管核完整檔等於舊候選加snapshotCalendar import與calendar option兩處替換，S2 baseline/evidenceRoot原樣。不是整份檔與任一parent byte-identical，不冒稱無衝突；其餘incoming原件逐bytes exact，cap40三檔對PR20 exact，研究判斷／評分原樣。

原source-inventory收據保留為previousIntegration，現行files重建標示每檔來源或明確兩處組合配方。新增僅本整合紀錄、inventory與測試機計畫；日曆來源bytes及reviewed pin不改。新增臨時休市／週六full／歷史snapshot／竄改負控矩陣，全部staging操作UNRUN；新同HEAD Pi及jcv-ci-1 CI另收，不能沿用舊候選綠。

本輪僅納入既有cap40，沒有改正式設定。S3 monitor仍daily20，limit40判讀／告警及獨立monitor封包/import/UID/group/ACL/socket/自有狀態/rollback閉包仍部署STOP，純整合不順便補runtime。十交易日／手機／≤1h與動態full→early完整coverage仍未驗。上文裁定3的「未改上限」是歷史候選說明，本版以本節為準。


## 裁定5有限修補（2026-10-24(Sat)）

在exact input `08eb2330bd6120b5342b30c241eb9e7fd23cc872` 上接兩份原task交付。WO-2 Cloud `task_e_6adbaabe7df48323a43b4ee37311c202` 僅新增snapshotCalendar import及publish舊full calendar option，完整檔與兩處配方byteexact，baseline/evidenceRoot與當日assemble皆原樣。新增publish-calendar-compat.test.mjs為Cloud原件；Cloud自報測試僅實作者自證，總管另跑並保存舊source負控。WO-1 Pi `p4-stability-s5-ruling5-monitor-build-20261024` 的native receipt、12輸入/11Git與outputSHA核對；僅四個具名test區塊變更，共享helpers及其餘測試逐bytes原樣。

本輪不是純整合例外自推；兩項均由Claude裁定5明確授權。總管未另寫runtime或放寬測試，僅整合與更新inventory/計畫。本機只跑有限無browser測試；大型focused交新sameHEAD專用CI。Pi新epoch0/3、歷史NO與所有負收據保全，候選保持draft交Claude。新候選未取得Pi/CI前不能沿用16607936綠。

已知部署STOP及動態full→early完整coverage限制保留；此修補的有限consumer sentinel不代表完整發布。未開staging、未部署、未真送、未開始十交易日。


## 裁定12原件整合（2026-10-27(Tue)）

PR28 exact f40b2df14e9feac9df23741d5a6cbb9d8f14b160 已由Claude確認有限修補PiR2 YES及完整專用CI；本次候選以該HEAD為第一parent、PR27 exact9138b82c3ed81d5614b67a419f920c18438b4c31為第二parent，候選自己的Pi／CI未收前仍PENDING。S5 NO1/3與歷史NO2原樣。

原Cloud配方task_e_6add288cd47c8323811cb9a866f2f5d2僅advisory，總管本輪以真PR27物件重核：merge-base為PR13；僅market-ingest及run-live衝突。run-live incoming只有snapshotCalendar import及舊full calendar option，已在已審PR28內；整份market-ingest／run-live／ingest.test取PR28 exact blob。PR27舊baseline:null首日豁免測試不符合裁定7～11，採已審S2更嚴producer／digest／opening／CAS／saved consumers契約替代；未手改runtime或測試。其他39份incoming文件／歷史收據全為PR27 exact模式與blob，不能當作本候選新驗收。incoming test意圖對照見本輪coordinator報告及原Cloud配方；未宣稱PR27的所有source bytes原樣。

新上市首日、同日零transition、legacy／opening／source identity正負控、臨時休市與既有staging lifecycle已列計畫；UNRUN分清。inventory重建目前所有相對PR13變更檔，標來源HEAD／SHA；三份整合文件不自含hash，避免循環。runtime／test全與已審PR28 exact，sourceScope可逐檔比較；GitHub PR仍draft、不合併default。不開staging、不部署、不真FinMind／Telegram、不啟browser；兩monitor部署STOP與十交易日未開始仍有效。
