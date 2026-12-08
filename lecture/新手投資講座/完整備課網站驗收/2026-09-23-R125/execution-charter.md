# R125 執行章程

**範圍**：只更新 `materials/course-hub.html` 的三個課後資源標示，明確寫出「免帳密」。課後分享包、全市場觀察器、三把尺教材本體與 Claude 私人講稿都不改。

**GO 評估**：Code Correctness 9/10（建置器斷言、生成一致性與本機 HTTP replay 通過）；Live-Readiness 9/10（目前 VM 匿名回讀四條路由均為 HTTP 200、無 `WWW-Authenticate`／`Set-Cookie`；R124 目前版本及路由雜湊已以 live SSH 核對）。Reviewer methodology：Codex `live-ssh` + Claude Code `static-diff`；Claude 對差異給 PASS，並要求匿名實測，已完成。

**核准步驟**：建置、重播；將單一入口 HTML 發布到新的不可變 VM release；匿名回讀入口與三個課後頁；更新 manifest 與收據。

**唯一停點**：如果 VM baseline 不是 R124 的 `f13ef2f65e6741eed76bda712b1daf8d06cd5aa8e6aa33f492832c7348b38d55`、本地重播與核准雜湊不一致、課後頁位元組意外改變、匿名回讀失敗或回滾失敗，停止且保留原 release。回滾指向 R124，不改課程內容或 Artifact 權限。沒有預期停機時間。

## R125 發布後完整回讀

實際部署收據：release `6330dd1296ba00fcb05356f45a25a9d92e94c321ef6f4e4055e5921fe42bf9ab`，R124 release 保留為回滾點。發布後以不帶 Cookie／認證標頭的請求，重新讀取 7 條教材路由與 5 條服務路由；12 條全部 HTTP 200、無 `WWW-Authenticate`／`Set-Cookie`，回傳內容逐 byte 等於本機檔案。證據分別在 `live-http-r125-reread.json`、`service-http-r125-reread.json`；`check-current-course-sync.mjs` 後續 54 項全通過。這份補記擴大的是回讀覆蓋，不代表其餘教學內容被重新發布。
