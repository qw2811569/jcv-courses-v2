# IMAP P3c-0／P3c-1 跨模型複審（Claude）

- 日期：2026-10-09(Fri)
- 受審：P3c-0 `feat/imap-p3c0-approval-dates` @ `40beec37545c74b774bfe20f9a92127c96243f5e`；P3c-1 `feat/imap-p3c1-data-tiers` @ `bcdb3def9a4a61c0dbdbff5602c2cd476042d918`
- 實作者：Codex；審查者：Claude（claude-opus-5-5）
- 結論：**PASS**，可部署正式主機（IMAP-R009）

## 結果：第一次真實自動計算

- 執行日 2026-10-09(Fri)、行情日 2026-10-08(Thu)；本機 release `20261008-0000-989c3048`，packet sha256 `6b7a8370919c915c296f437f9a78cb475a8e8ff35ea0a87baad356708d63cb0f`（Claude 讀檔重算一致）。
- FinMind 0 次（23 份內容雜湊快取全命中）；代表股官方對帳 41／41；全市場有效收盤 1,950／1,982＝98.39%。

## 獨立驗證

| 項目 | 結果 |
| --- | --- |
| 19 方向（pe／conditional／none）估值空間 display、估值分、六分項加總 | Claude 以 Python oracle 從判斷包組成與 packet 收盤重算：0 不符 |
| 2883 凱基金（同日 PB） | 由空間 6.75% 與收盤 37.55 反推國泰金收盤約 110.0，合理 |
| 席位 | 優先＝3231；條件追蹤＝1303、6213、1560、3017；與 seatRule 一致（1303、6213、1560 因估值低於現價列重大缺口，不得進優先） |
| packet 隱私 | 無 `internalRef`、`legacy-929`、`notes-private`、`奎叔完整備課`、`/home/`、`.env`、`FINMIND` |
| 測試 | Codex 回報 `test:imap` 317／317（含 G-DATA-02 分兩層的三項破壞測試、簽核日期三項破壞測試） |

## 規格變更（本輪由 Claude 決定並已寫入規格）

- 簽核日期：`decidedAt ≤ runDate`；`validFrom`／`validUntil` 是行情日範圍。
- G-DATA-02 分兩層：計分關鍵集嚴格停更；其他個股無成交記 `null`＋原因碼，有效率 < 95% 才停更（沿用舊 `build-market.py` 語意）。
