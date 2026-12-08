# IMAP-R028 靜態等價複核

## 結論：ACCEPT

已讀完本輪 allowlist 的七個來源檔；本報告原先不存在。未發現具體新阻擋。此結論限於檔案包靜態複核，沿用主責提供的 PR24 上輪 ACCEPT 與逐檔 SHA 等價結果，不是新的獨立跨模型簽字、測試通過證明或正式部署／發布驗收。

## 核對結果

- **cap40 保持**：`pipeline/finmind-budget.mjs` 明確為 `export const DAILY_LIMIT = 40`；工具回報 SHA256 與 brief 指定的 `d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750` 一致。每日計數仍在送出請求前持久化，包含 user_info 與失敗請求；本輪沒有修改。
- **臨時休市整筆 pin**：`pipeline/calendar.mjs` 以日期對應固定整筆 `sha256(canonicalJson(row))`，另核對來源 URL、原始 bytes 雜湊、完整年／星期標籤及重複日期；不是僅 pin 公告本文。修改名稱、日期、來源或自行重算本文 hash 仍需符合既有整筆 pin。Schema 保留必填欄位與禁止額外欄位；沒有由行情空回應推導休市的邏輯。
- **歷史 snapshot exact hash 相容**：`snapshotCalendar` 先接受當前日曆 exact canonical hash；不符時僅濾除 snapshot 交易日之後的新增休市，空陣列則刪除欄位，再要求歷史 canonical hash 完全相符，否則 G-CAL-01。沒有重寫 snapshot 或放寬為日期相符即可。`run-live.mjs` 的 early 分支以此日曆驗證 prior full market。
- **目標選日／scope**：依包內既有日曆與程式，`2026-10-24(Sat)` 的週六 scheduled 路徑不受平日早場 skip 條件攔截，scope 為 full；`expectedTradeDate` 回溯排除 `2026-10-23(Fri)` 臨時休市，選 `2026-10-22(Thu)`。這是既有受審輸入的程式行為判讀，沒有重新查證行情或公告真實性。
- **回歸測試內容**：`calendar-closures.test.mjs` 已包含上述週六選日／full、休市早場零 HTTP、整筆 pin 篡改拒絕、重複日期拒絕、歷史 snapshot bytes 不變及錯誤 hash／不相容日期拒絕。僅讀測試，未執行。

## 本輪讀取的 SHA256

以下路徑皆以 `lecture/新手投資講座/industry-map/` 為根；SHA 由讀檔工具提供。

| 檔案 | SHA256 |
|---|---|
| `pipeline/calendar-closures.test.mjs` | `df683b19f67fec44b54d5842bf575d71ba6e41400c43ba441ef7956bb0851a1d` |
| `pipeline/calendar.mjs` | `1d72b8c12f4e0fbf98217fbbb4ab1821b3202fd303f20325399bc7c102f73e5a` |
| `pipeline/run-live.mjs` | `8d9f1739bd052d379ef8a779512f6483d45a86fb71e6d9c9333df0aa6a7d434b` |
| `research/calendar/2026.json` | `a3bfd9f91eab39979fbc2f252a7248229813189e314e39f9b1ef07d7bf93ee73` |
| `schema/calendar-v1.schema.json` | `829775fec22349f685328c542732f5874de276db0b18f0c2193488325e9c81a3` |
| `pipeline/finmind-budget.mjs` | `d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750` |
| `pipeline/run-mode.mjs` | `4946885fdbed00b771ed0cdbbbaa71e8a812decd41cdeede363190da17a21392` |

## 沿用界線與未解風險

- 缺 PR24 原審查全文、source `2f500325`／最終 `54ecc9a6` 的原始比較物與 Git 差異收據；五檔相同、以 cap40 `c0cf221` 為基底且僅 cherry-pick 五檔，係沿用主責已驗結果，未獨立重作 Git／SHA 比較。
- 無執行工具，未重算內嵌公告／整筆 pin 的 hash，也未跑 schema、完整依賴或歷史 release 整合驗證。既有來源與雙證審查沿用原 ACCEPT，不宣稱本輪重新取得外部證據。
- 專用 VM 兩個 CI job 與正式環境行為仍待主責另交；cap40 靜態保持不等於 runtime counter 或 full 發布成功。

## 建議主責驗收

於完整 P4 repo、非正式主機執行：

```sh
node --test lecture/新手投資講座/industry-map/pipeline/calendar-closures.test.mjs
node --test lecture/新手投資講座/industry-map/pipeline/*.test.mjs
```

另保留五檔對 PR24、budget 對 cap40 的 exact SHA／限定 diff 收據，並取得同一候選 HEAD 的專用 VM 兩 job 成功證據；CI workflow 的確切呼叫命令未提供，不臆造。

本輪僅新增 `.tmp/r028-pi-review.md`；未修改程式、日曆、測試或其他協作者檔案，未執行測試、網路、部署或再派工。
