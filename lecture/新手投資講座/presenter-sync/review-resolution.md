# 9/29 講者同步：Claude R2 發現後的修正

2026-09-29(Tue)。保留 `claude-review-r2.md` 原文作為獨立審查紀錄；此檔記錄後續處置。

- P1-7（兩個講者分頁心跳互搶頁碼）：`deck-client.js` 的心跳先 GET 伺服器頁碼；若與本分頁停留頁不同，停止該次 PUT。使用者在該分頁實際換頁才會接手。以本機真 server、兩個獨立 Playwright browser context 加一個平板 context 驗證：A 第 10 頁維持超過一輪心跳，B 隨後切第 11 頁也維持超過一輪；平板未跳回舊頁。此機制不替代單一講者分頁的現場操作習慣。
- P2-12（開啟後才加書籤會失去金鑰）：`README.md` 改為保存原始私人連結到私人備忘錄；平板等待畫面與錯誤文案同步改正。
- P2-11（產生簡報時接點靜默失效）：`build-deck.mjs` 對每個替換接點要求恰好出現一次，否則停止產出。
- 平板時鐘偏差：`notes.html` 改以本機收到 revision 更新的時間判斷 30 秒失聯。VM 上以平板時鐘快 25 秒實測，連線中不再誤報。

最後驗證：`node --test presenter-sync/server.test.mjs` 8/8；筆電與平板獨立瀏覽器在 VM 換頁到第 17 頁，無 pageerror；VM 的 `deck.html`、`notes.html` SHA256 與本機一致；未持憑證的 `/api/notes` 回 403。真 iPad 與會場網路仍須現場操作驗證。
