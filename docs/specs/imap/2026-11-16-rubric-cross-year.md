評分規則的格式檢查現在能接受跨年期限，因為只把固定年底改為日期格式，日期合法性、起訖先後、效期、簽核與內容指紋檢查仍照原規則拒收。
本人不用動手；續期內容的研究重審與簽核仍走 JC-55，本案不產生正式續期或採用紀錄。

## 範圍與選擇

本案以 [JC-55「下一步」](2026-11-16-renewal.md#下一步另案跨年相容任務可直接引用) 的五條驗收條件為規格。直接更新兩份既有 schema 的 `effectiveTo`：由 `const: 2026-12-31` 改為字串與 `YYYY-MM-DD` 格式。既有正本不需改 bytes 或版本，仍能驗證，因此不新增要求重寫研究輸入的 schema 版本。權重、季度、其他規則及 `effectiveFrom` 的常數均保留。

`lib/judgment-validation.mjs` 保留原本的真實曆日、證據／來源期限與時間先後檢查，並明確檢查 `effectiveFrom <= effectiveTo`；原先兩端都是常數，本來就無法表達顛倒區間，現在把同一拒收要求寫明。沒有改 assemble、run-live、approval、calendar、baseline gate 或 reasonCode。

| 施工單位 | 檔案邊界與前提 | 驗收與復原 |
| --- | --- | --- |
| U1 | `test/renewal.test.mjs`；先在 OS 暫存副本套 JC-55 日期候選 | 先保留兩份規則格式錯誤／G-ENG-01 的實跑失敗，再用相同測試驗證修正；撤回本任務 commit 即復原 |
| U2 | 兩份 rubric schema 與 `lib/judgment-validation.mjs` | 只接受合法期限；錯誤日期、顛倒區間、其他規則變更仍拒收；研究正本不改 |
| U3 | `verify.mjs`、續期測試與本說明 | 計分相同、負件同碼、來源 hashes 不變；主機全套與 PR CI 分開留收據，不以本機單檔代替 |

## 五條條件的離線驗證

1. **先失敗、後通過。** 新測試先在原契約實跑，legacy929 與 negval 都重現 `effectiveTo must be equal to constant`，相同 covered-date assemble 均為 G-ENG-01。修正後，同一測試與輸入通過；候選期限是 2027-06-30，2027-01-04 位於區間內，兩份 `validateRubric` 都接受。所有候選寫入均在新建 OS 暫存副本，SYNTHETIC 閉包只測程式契約，不代表任何人批准。
2. **邊界與負件。** 2027-06-30 通過規則效期預檢，前進到未提供 2027 日曆的 G-CAL-01；2027-07-01 與各規則起日前一天仍 G-ENG-03。合法閏日與同日起訖可驗證；不存在的日期、格式／型別錯誤與顛倒區間仍拒收，計算入口仍回 G-ENG-01。approval 的起日、期限、晚於 runDate 的 decidedAt、rubric／bundle／review exact SHA、祖先起日／期限／決定日、supersedes SHA 及祖先原件 SHA，逐項故障注入仍 G-ENG-02。
3. **數值與研究效期。** b／c 分別代表兩份 rubric；相同判斷、價格、財報在 2026-10-12 組裝的全部 directions 完全相同，涵蓋分項、總分、名次、估值、席位。2027 評估的 20 個方向仍全部標記 expiredEvidence；較新申報期末 fixture 下，18 個 EPS 方向仍 epsWindowStale。研究判斷、validUntil、periodEnd 均未續寫。
4. **其他阻擋保留。** JC-55 的 G-CAL-01、G-DATA-01～05 前後仍同碼拒收；新規則 SHA 對既有 c baseline 仍 G-DIFF-01。沒有移除 baseline、改歷史簽核或把 SYNTHETIC 審查當真批准，也沒有宣稱完整 2027 assemble 通過。
5. **同一 HEAD 的檢查分層。** 本機只跑離線單檔與 `check:frozen`；主機 `npm test`、`npm run check:frozen`、`npm run test:imap` 由 Assistant 在最終 HEAD 代跑，PR CI 另驗，結果與正本完整性收據放任務 proof。不能把本文件當作尚未收到的主機／CI 通過收據。

## JC-55 歷史收據與現行工具

JC-55 原報告、manifest 與 candidate hashes 保留原樣；其中「日期常數造成 G-ENG-01」是修改前的真實診斷。`verify.mjs` 與 `renewal.test.mjs` 現在依 JC-56 契約重新實跑，covered-date candidate assemble 由預期 STOP 改為 PASS，輸出 `PASS_FORMAT_COMPATIBLE_RENEWAL_BLOCKED`。這是**契約更新與新驗證**，不是重標舊收據。

工具另列 `historicalSchemaBlocker` 保存 manifest 的舊原因；現行 `notProven` 仍列研究重審、真實新 review、可回查的續期採用鏈、核准遷移基準與跨年日曆等未解依賴。candidate hashes 必須與 JC-55 完全相同，不能重算後覆寫成「已批准」。

重跑指令：

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map/test/renewal.test.mjs
node docs/specs/imap/proposals/2027-renewal/verify.mjs
```

尚未證明：研究內容在 2027 有效、真實新裁示／exact-bytes 審查、正式續期採用鏈、核准遷移基準、日曆採用、完整跨年發布與部署。共用環境 check 在 sandbox 因唯讀 lock 失敗，提權重跑未回傳結果並已停止等待；本案未做環境操作，不宣稱環境檢查 PASS。
