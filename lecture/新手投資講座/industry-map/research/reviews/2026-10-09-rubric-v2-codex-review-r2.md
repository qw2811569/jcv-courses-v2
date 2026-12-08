# 規則 v2 第二輪反向審查（Codex）

審查日期：2026-10-09(Fri)。結論：**PASS**。

作者為 Claude；本次依使用者修訂標準重審，未修改規則內容。受審 SHA256：`a8dedafa389b69bcbd1ef42ac447cb53c6d47ad6c929b8d7f28a77dddd78e633`。v1 SHA256：`00a522e7c6a0027e2346e49ee4153b605114b3056354d9066d8ff75b90314ad5`。依據為 IMAP-R011、規格 v1.4 §5.2／§15 D11，以及本次「changesFromPrevious 之外逐欄相同」要求。第一輪 FAIL 審查保留不改。

| 檢查 | 結果與依據 |
| --- | --- |
| 負級距、邊界、不分品質 | PASS；兩份負級距皆為 −10/−8、−20/−12、−30/−16、−40/−20，與 RUBRIC_V2 相同；anchored/research 的 24 個邊界上下及等值案例以程式核對。嚴格 u < e，等值屬較好一級，符合 IMAP-R011。 |
| 不可比／無模型 | PASS；0 分及「缺同窗估值」，符合 §5.2。 |
| majorGapRule、總分 | PASS；可比 u < 10 即列缺口，u < 0 用「基準估值低於現價」；總分 −20～100，負分下限 −20。 |
| effectiveFrom、interpretation | PASS；皆明確自 2026-10-08 行情日起，符合本次指定重算。 |
| 原來源鏈 | PASS；basedOn 的 path、sha256、turnDefinitionSource 與 v1 完全相同；derivedFrom 路徑、版本與 v1 檔案 sha256 實測一致。 |
| 未宣告欄位 | PASS；程式遞迴比對 13 個差異路径，與 changesFromPrevious 的 13 項完全對應，未宣告差異為 0；因子、催化、席位、同分、財因子、正級距與 research 扣分等均保持相同。 |

## changesFromPrevious 逐項理由核對

- `version`：新版本識別，與 IMAP-R011 指定一致。
- `derivedFrom`：增補 v1 血緣，保留既有 basedOn，不改分數。
- `effectiveFrom`：2026-10-08 起，符合本次工單明示重算目前上線行情。
- `valuation.basis`：v1 歷史版用 9/18 收盤；v2 每日重算用當日收盤與已採用判斷包，符合 §5.2；文字保留 legacy 規則版本，無改歷史模型。
- `valuation.min`：−20 下限，符合 IMAP-R011。
- `valuation.negativeBands`：負級距，符合 IMAP-R011 表。
- `valuation.negativeRule`：嚴格小於負邊界、不分品質、不可比為 0，符合 IMAP-R011。
- `negativeValuationBands`：頂層同一負級距，與內層和純函式一致。
- `majorGapRule`：負分後改以 u < 10 判斷，符合 §5.2，不以「估值分等於 0」代替。
- `totalRange`：−20～100，符合 §5.2。
- `ownerRuling`：引用 IMAP-R011，符合 owner 專屬規則變更來源。
- `interpretation`：說明負分與行情日起點，與 effectiveFrom 一致。
- `changesFromPrevious`：本次要求的完整差異清單；自身新增已宣告。

匯入追加收據：`migration/industry-map/rubric-v2-import-receipt.json`；差異證據：`migration/industry-map/rubric-v2-review-evidence-r2.json`。本 PASS 解鎖 T2–T4，不代表引擎、approval gate 或正式部署已驗收。圖索引工具本輪不可呼叫，採原始 JSON／規格與純函式程式核對。
