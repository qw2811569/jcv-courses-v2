# Claude Code 唯讀複核

- 模型：`haiku`，effort `low`；僅提供入口建置器與生成頁的差異，未授予寫入操作。
- 靜態結論：標籤與檢查斷言一致，沒有差異層級問題。
- Claude 指出須以匿名請求驗證實際訪問狀態；R125 前後均以無 Cookie、無認證標頭的 HTTP 請求實測，四頁回 200，沒有 `WWW-Authenticate` 或 `Set-Cookie`。結果見 `live-http-r125-reread.json`。
- 初次以 Opus 高 effort 嘗試時，CLI 回報設定的 USD 0.25 預算不足，未產生審查；因此改由低成本 Haiku 只複核此範圍有限的文案差異。

## Round 2：R125 完整匿名收據（2026-09-23）

- 由同一 Claude CLI session 使用 `--continue` 接續，未另開 session；Haiku、low effort，只讀複核。
- 前輪要求以匿名 HTTP GET 證明可存取，Claude 確認已滿足：12 條路由皆 HTTP 200，`final_url` 等於請求網址，沒有 `WWW-Authenticate`／`Set-Cookie`，回應 body 與本機逐 byte 相同；沒有學員存取或收據失真的 blocker。
- Claude 隨後實際核對 `current-materials-manifest.json`：release ID 與兩份 R125 收據相同；`vm_route_sha256` 的 7 個頁面及 `service_routes_sha256` 的 5 個路由皆逐一吻合。
- 評分：correctness 10/10、regression-safety 10/10、coverage 10/10；LGTM。
