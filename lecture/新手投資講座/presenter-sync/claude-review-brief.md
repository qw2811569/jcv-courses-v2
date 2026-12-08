# 請在同一個 Claude session 獨立審查 9/29 講者備稿同步

使用者要在筆電投影 44 頁現場簡報時，平板自動顯示該頁講稿；本輪已做新獨立服務，請先看實際檔案，不要只根據描述打分。

檔案都在 `docs/self-media/lecture/新手投資講座/presenter-sync/`：`server.mjs`、`server.test.mjs`、`build-deck.mjs`、`deck.html`、`notes.html`、`build-notes.mjs`、`notes-private.json`。原簡報為 `分享教材/classroom-929-route.html`，原備稿為 `奎叔完整備課-2026-09-15.html`。

目前本機 Playwright 已驗證兩個獨立 browser context：筆電 1→2→3 頁，平板在 900ms 輪詢後正確顯示 1→2→3，無 pageerror。服務 8 項單元測試通過。未完成 VM 實測，請勿視為通過。

請著重反駁與找漏：
1. 私人備稿是否可能被未獲邀請者讀到？`PRESENTER_INVITE` 首次 claim、room/key 留在 fragment、Nginx 代理與 log、CSP 是否真的成立？
2. 44 頁每頁口條是否與現場簡報一對一，是否把 9/16 的舊價格錯套到 9/24 估值？第 2–4 頁遊戲口徑、估值 33–39、最後課後兩網址是否一致？
3. 筆電連按換頁、刷新、平板休眠恢復、服務重啟、無網路時會怎樣？使用者是否能容易取得平板連結？
4. 講者版是否傷到既有投影片外觀、相對網址、投影操作或 44 頁頁碼？

請把發現寫進同目錄 `claude-review.md`，逐項標 P0/P1/P2 與具體檔案/行號。你可以建議修法，但先不要直接改檔或新開 session。請完整回覆，最後明確說可否現場使用、還缺哪一項實測。
