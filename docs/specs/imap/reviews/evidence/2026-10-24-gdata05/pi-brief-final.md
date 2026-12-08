你是唯讀靜態工程審查者，只寫 .tmp/gdata05-pi-review-final.md。你不是唯一協作者，不覆蓋他人修改；不執行shell、測試、網路、部署或再派工。讀manifest全部8檔後，獨立給ACCEPT/REJECT及具體阻擋，不能只信主責描述。這是最終候選，請涵蓋生命周期而非只看單次ingest。
問題：R028 full 2026-10-22(Thu)被G-DATA-05擋，唯一超幅2249湧盛；2026-10-21(Wed)興櫃close77.8→初上櫃close68.2，raw close-to-close=-12.33933162%。櫃買官方profile DateOfListing=20261022與當日收盤原件、當日新聞確認終止興櫃/初上櫃。不是8908轉上市、颱風選日或未知資料源缺漏。原件信任沿原受控CAS；靜態review不當真實行情證明。
最終程式只改market-ingest與ingest.test，閾值仍±10%、有限值與daily原式保留。3種路徑：
1. 首次producer：要有較早baseline、該code不在基線上市櫃全集、官方DateOfListing等於tradeDate，才生成原生listing與price-exception。
2. 保存full在run-live/publish由早版無舊baseline重驗：validator只允許market精確profile URL、原件hash/record/code/date完全驗證，source.rawSha256[universe-market]==event.rawSha256，universe.added有同bytes/hash/record的原生listing證明。不是任意profile即授權。
3. 後續同日full重跑：baseline.tradeDate==date、同股同market，且舊baseline已有上述自足官方例外鏈才可重建本輪listing/price-exception；validator亦檢查舊鏈。helper遞迴只以baseline=null檢查舊證明，沒有無限遞迴。既有普通股/跨市場且無舊證明、較晚baseline、非首日、無原件、無matching added/source都拒絕。producer無baseline仍不授權。後四日/其他事件不推廣。
TWSE/TPEx兩新ingest test各內含多反例，並涵蓋首次full→無baseline保存snapshot重驗→同日full重跑、舊證據移除仍拒絕。既有G-DATA-03新增股listing證明與8908審定遷移保持。請看run-live/publish保存快照consumer是否相容，也留意非首日與baseline/市場的保護。
主責將保存CAS離線重播三路徑、真專用CI整版跑完。你只給靜態結論，不當作實跑/獨立跨模型簽字。
執行偏差透明：主責早期誤跑整檔ingest測試，其中合成publish會在開發機啟動Chromium，違反限制，已告知本人並存負紀錄；後續僅跑name-filter兩個無publish測試、純ingest/validate離線重播，完整browser只在CI。此偏差不由你宣告不存在。
