這份 2027 日曆是來源可回驗、尚未採用的提案；研究正本仍只有原有日曆。
本人須在 2027-01-04 第一個交易日前簽核本提案，並確認現行規則／判斷簽核續期另案完成；本提案不延長任何規則或批准。

`2027.json` 沿用 imap.calendar/v1，source-verified 只表示官方來源內容通過驗證，**不是本人已簽核或採用**。簽核狀態記於 `receipt.json`，目前是 open／requiredRole=owner。核准後的正本寫入與驗收另案處理，本目錄不被 defaultCalendar 自動載入。

- `twse-2027.raw.json`：curl 保存的原始 HTTP body，未重排、未正規化、未補換行。
- `2027.json`：由同一份原件產生的提案；source.bytes 重新編碼成 UTF-8 後必須與原件逐 byte 相同。
- `receipt.json`：來源 URL、查詢參數、取得時間、HTTP 結果、body SHA256、提案檔 bytes SHA256，以及本人待簽核的範圍與期限。
- `verify.mjs`：純離線回驗，讀取上述檔案與既有 2026 正本，不寫 research、不連外。

在 repo 根目錄執行：

```sh
node docs/specs/imap/proposals/2027-calendar/verify.mjs
```

預期 PASS_SOURCE_PROPOSAL_NOT_ADOPTED。驗證範圍含 HTTP body／提案來源 bytes／SHA 綁定、官方年份與日期、假日列表與星期、1/4 開市、跨年前一完成交易日、早版／完整版選擇，以及 60 日行情回看可同時使用兩年日曆。這不是正式行情或發布驗收。

取得方式：先以 Moli 確認公布，但其輸出只有序列化 HTML；經額外明確授權後，唯一一次 curl 原件由 **Assistant 主機代取**，取得時間為 **2026-11-16T01:00:36+08:00**，不帶 cookie／憑證／token。完整 response headers 保留在本工作樹 `.tmp/jc54/twse-2027.headers`，收據只記 HTTP 結果與 Content-Type／Date。之後不得以本驗證命令為理由再次抓取官方。

本機重算原件 SHA256 為 `5e534be7086049d6cfaa8ea949f32265cc8c58d4745571569d734059c7d038c8`，共 3463 bytes，與 Assistant 交付值一致。官方回覆 stat=ok、queryYear=2027、data／total=29；排除 3 筆交易日標記後，提案保留 26 筆休市資料。
