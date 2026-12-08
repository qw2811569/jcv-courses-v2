# 9/29 講者頁碼同步服務

這支 Node HTTP service 只綁定 `127.0.0.1:8798`，由同站反向代理提供 `/invest-class/presenter-sync/`。筆電簡報每次換頁時送 `PUT /api/state`；平板定時讀 `GET /api/state`，依頁碼顯示 `GET /api/notes` 取得的私人講稿。各 room 的頁碼寫在 `STATE_FILE`，服務重啟可恢復。

現場使用：筆電開私下交付的固定房間講者連結，平板開配對的備稿連結；把原始兩條連結存到私人備忘錄，勿在頁面開啟後才加入書籤，因為網址列會清掉金鑰。筆電換頁、按 G 跳頁或重整，平板都跟著同一房間；手動上一頁／下一頁只改平板，按「跟隨筆電」回現場頁。筆電每 10 秒送一次心跳，心跳前先核對伺服器頁碼，避免舊簡報分頁搶回頁碼；平板超過 30 秒沒有心跳就顯示失聯。私人邀請碼與固定金鑰不放在公開課程入口或此檔。

## 啟動

```sh
STATE_FILE=/var/lib/presenter-sync/state.json \
NOTES_FILE=/var/lib/presenter-sync/notes.json \
DECK_FILE=/var/www/private-presenter/deck.html \
SHELL_FILE=/var/www/private-presenter/notes.html \
PRESENTER_INVITE='<32 random bytes encoded as base64url>' \
node lecture/新手投資講座/presenter-sync/server.mjs
```

`NOTES_FILE` 必須是 JSON 物件，放在不公開的 release 目錄，不能放進公開教材目錄。`DECK_FILE` 是簡報 HTML；`SHELL_FILE` 是沒有內嵌講稿的平板外殼 HTML。服務只在驗證金鑰後傳送講稿 JSON。五個環境變數都必填；講稿檔不存在、JSON 錯誤或邀請碼格式不合時服務不啟動。講稿檔更新後，下次合法讀取會取得新內容。

反向代理須保留完整 `/invest-class/presenter-sync/…` path，並傳遞原始 `Host` 與 `X-Forwarded-Proto`（HTTPS 時設 `https`），供同源檢查使用。`DECK_FILE`、`SHELL_FILE` 可放在 release 私有目錄；兩者只有指定路徑會被送出。`NOTES_FILE` 和 `STATE_FILE` 不得映射成靜態檔案路徑。

## API

所有請求使用同站路徑，不能把 room 或 key 放在 query。客戶端可用 `crypto.getRandomValues` 各產生 **32 bytes** 的 `roomId` 與 `writeKey`，編成 43 字元 base64url；現場採事先固定的一組。初次連結的 `#` fragment 不送到伺服器，載入後轉入各裝置的 `sessionStorage` 並從網址列清除。每次 API 請求都帶：

```http
X-Presenter-Room: <roomId>
X-Presenter-Key: <writeKey>
```

首次建立某個 room 的 `PUT` 還必須帶 `X-Presenter-Invite: <PRESENTER_INVITE>`。邀請碼由部署者生成 32 random bytes base64url，透過私下交付給講者的連結 `#` fragment 帶進筆電；公開的 `deck.html` 不得內嵌它。服務只比較邀請碼 SHA-256，不回傳或寫入邀請碼。房間建立後的 PUT 和 GET 只需原 room/key；即使公開訪客自選 room/key，沒有邀請碼仍無法建立房間或讀取私人講稿。

| 方法與路徑 | 行為 |
| --- | --- |
| `PUT /invest-class/presenter-sync/api/state` | JSON body 僅 `{ "slide": 1 }`；合法頁碼為整數 1–44。第一次 PUT 須帶 server 邀請碼以初始化該 room；之後只有原 room/key 能更新。成功回傳頁碼狀態欄位。 |
| `GET /invest-class/presenter-sync/api/state` | 驗證 room/key 後回 `{ "slide": 1, "revision": 1, "updatedAt": "…" }`。客戶端可每 0.5–1 秒短輪詢；`revision` 每次合法 PUT 遞增。 |
| `GET /invest-class/presenter-sync/api/notes` | 驗證 room/key 後回 `NOTES_FILE` 的 JSON。 |
| `GET /invest-class/presenter-sync/deck.html` | 提供簡報 HTML，CSP 允許 `connect-src 'self'`。 |
| `GET /invest-class/presenter-sync/notes.html` | 提供平板外殼 HTML，CSP 允許 `connect-src 'self'`。 |

API 以 `403` 拒絕缺少或錯誤的憑證，`400` 拒絕不合法頁碼或 query，`413` 拒絕超過 256 bytes 的 PUT body。最多保留 16 個 room；24 小時未換頁的 room 會在下次請求或啟動時清除，滿額時新 room 回 `429`。所有回應 `Cache-Control: no-store`；HTML 另設 `Referrer-Policy: no-referrer`。沒有跨來源 CORS 授權，帶 `Origin` 的跨站請求直接拒絕。state 檔只存 room ID、key 的 SHA-256 摘要、頁碼、revision、updatedAt；任何 GET 都不回傳 key 或 hash。

## 驗證

```sh
node --test lecture/新手投資講座/presenter-sync/server.test.mjs
```
