# S2-ruling-r2 施工報告

- 起點：`c8fcc62dd66fd1055e0cf816172c16291fd98375`。
- 報告日期：`2026-10-23(Fri)`（由 Python `date.fromisoformat`／`strftime` 產生）。
- 結論：**部分實作；S2 整體仍為 BLOCKED，不是 formal review、YES 或 PR16 signoff。**

## 已實作

- `admitOfficialMarket` 在既有 S1 免費 admission 內，以同一批已抓取 profile bytes 解出 membership delta；沒有再抓 profile，且修掉同一 profile listing 產生兩張相同 receipt 的重複 loop。
- 新 listing 會先驗 exact profile URL/raw SHA-256/fetchedAt/index/raw bytes，再由 admission controller 建立獨立 `official-admissions` ledger membership。snapshot 帶穩定 `contextRef`；direct ingest、JSON snapshot validator、assemble 與 publish consumer 必須由外部 evidence root 找回相同 ledger record，caller 自製 context/self-hash/storeRaw index 不能自行取得 membership。
- admitted inputs 額外綁 trade date、完整 baseline identity、profiles、official close maps 與 sample；跨日、換 baseline 或修改 admitted maps/rows/sample 會在第一個 FinMind request 前拒絕。
- legacy 無 context 的原 core listing 與 pinned 8908 保留既有語意驗證路徑；live context 一旦存在便不能靠刪欄位降級（membership delta 仍由 baseline 驗證）。name-only change 不抓 action、不阻擋。
- `civilDate` 接受經官方 profile 使用的 compact YYYYMMDD／ROC 日期以及原有 separator 格式，仍做完整 civil-date round trip。

## BLOCKED／未冒稱完成

- **TWSE→TPEx、一般 TPEx→TWSE、TWSE/TPEx delisting：BLOCKED。** `2026-10-23(Fri)` 由環境對四個 credential-free 官方 URL 實查，皆在 CONNECT tunnel 被 403 阻擋，curl 回 `HTTP 000 bytes 0`；沒有取得可確認方向、effective date、年度或 paging 的新原件。因此 admission 對這些 subcase 在任何 action HTTP 前以 `G-DATA-03` fail closed；沒有拿 profile observation、reason 或猜測欄位補洞。既有 pinned 8908 相容路徑不受影響。
- **TPEx multi-page／multi-year closure：BLOCKED。** 沒有已確認 page/cursor/total contract，不宣稱單頁 self-count 等於完整母體。
- **historical replay action closure：BLOCKED。** 未將未確認 action URLs 加入既有 S1 replay plan，也不允許 plan 外 HTTP。
- ledger 是可信本機 controller／檔案權限邊界，不是 HTTPS 簽章；不宣稱抵抗完全控制同一 UID 與 trusted state 的攻擊者。

## 官方 HTTP 實查（不含行情數值）

於 `2026-10-23(Fri)` 嘗試：

- `https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O`
- `https://www.tpex.org.tw/www/zh-tw/company/deListed?date=2026&response=json`
- `https://openapi.twse.com.tw/v1/company/suspendListingCsvAndHtml`
- `https://www.twse.com.tw/rwd/zh/company/newlisting?response=json`

四者均為 `curl: (56) CONNECT tunnel failed, response 403`／`HTTP 000 bytes 0`。沒有 response bytes 可合法封存，故未新增 fixture、未推導 schema，也未輸出任何行情值。

## 測試狀態

- 首次 focused 191 tests：187 pass／4 fail。三個 fail 是尚未保留 S1「unsupported action 不發 plan 外 HTTP」契約；一個是 compact listing date parser 尚未接通。均在施工中修正，不能當作最終綠。
- 修正後針對七個 transition/listing tests：7/7 pass。
- 最終 focused：191/191 pass；selected ingest：5/5 pass；四個 touched modules `node --check` 與 `git diff --check` pass。
- 未跑 browser、aggregate `test:imap`、真 FinMind、Telegram、production/staging/VM/deploy。
