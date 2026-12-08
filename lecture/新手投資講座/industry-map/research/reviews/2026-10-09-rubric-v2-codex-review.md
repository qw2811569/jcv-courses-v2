# 規則 v2 反向審查（Codex）

審查日期：2026-10-09(Fri)。結論：**FAIL**。負分計算規則符合 IMAP-R011，但規則檔的生效敘述互相矛盾，且未滿足 brief「其餘欄位與 v1 相同」的要求。依 T1 gate 停止，不自行修改 Claude 撰寫的規則。

## 受審版本與依據

- 受審：`research/rubric/2026-10-09-negval.json`；SHA256 見 `migration/industry-map/rubric-v2-import-receipt.json`。
- v1 比較基準：`research/rubric/2026-09-27-legacy929.json`，來自 `feat/imap-p3c1-data-tiers` 的 `bcdb3def9a4a61c0dbdbff5602c2cd476042d918`。
- 主工作樹規格 v1.4 §5.2、§15 D11；`research/decisions/owner-rulings.jsonl` 的 IMAP-R011（完整匯入 12 筆）。
- 純函式契約 v3、Claude A3 PASS、v2 fixtures 與 Python oracle，均由主工作樹 byte-identical 匯入。
- `lib/valuation-math.mjs` SHA256：`7ffb1dcc711369c0d68c1655c0220e6effd81ae6bd4894b98caf0cb1bf2b440e`。
- `lib/valuation-math.test.mjs` SHA256：`833139d79d40abe61f087adc519b8bfbafce454835021ce0e293dc95716af4b0`。

## 逐項結論

| 檢查 | 結果 | 證據 |
| --- | --- | --- |
| 負級距 | PASS | 頂層 `negativeValuationBands` 與 `valuation.negativeBands` 均為 `[[-10,-8],[-20,-12],[-30,-16],[-40,-20]]`，與 `RUBRIC_V2` 一致。 |
| 邊界歸屬 | PASS | `u < e`，最負的成立邊界決定分數；u = −10／−20／−30／−40 分別為 0／−8／−12／−16。四個邊界上下與恰等值、兩種 quality 共 24 次程式核對通過。 |
| 負分不分 anchored／research | PASS | 24 次邊界核對中兩種 quality 結果一致；負分不再扣 researchDeduction。 |
| 不可比／無模型為 0 | PASS | 兩種 quality 不可比與 method none 均為 0，並列「缺同窗估值」。 |
| 正級距／research 扣 4 | PASS | 頂層與內層正級距、researchDeduction 與 v1 相同。 |
| majorGapRule | PASS | 可比且 u < 10 即列缺口；u < 0 用「基準估值低於現價」，否則「估值空間不足10%」；不可比／無模型用「缺同窗估值」。負分邊界用純函式核對亦保留缺口。 |
| effectiveFrom | PASS（欄位）／FAIL（整體一致性） | 欄位為 `2026-10-08`；`interpretation` 卻宣告「2026-10-09 起負估值空間扣分」，與指定重算生效日衝突。 |
| 總分範圍 | PASS（宣告） | `totalRange: [-20,100]`，`valuation.min: -20`。未進入 T2，未宣稱引擎已支援。 |
| 席位、因子、催化、同分等 | PASS | `factorWeights`、`levels`、`catalyst`、`priority`、`ties`、`majorGaps`、`financialFactor`、`effectiveTo`、`catalystQuarter`、`turnLevels`、`valuationBands`、`researchDeduction`、`precision`、`seatRule` 均以程式 deepStrictEqual 核對相同。 |
| 其餘欄位與 v1 相同 | FAIL | 除規則 v2 必要增修外，`valuation.basis` 被改寫、`interpretation` 被追加、`basedOn` 的三項來源資訊被刪除並改成只有 version。完整逐欄差異見 review evidence。 |

## 作者需處理的差異

1. **生效日敘述矛盾**：`effectiveFrom` 為 `2026-10-08`，`interpretation` 則寫 `2026-10-09 起`。應由作者修正，不由審查者默認其中一個敘述無效。
2. **既有欄位漂移**：`valuation.basis` 從「歷史重現用 2026-09-18(Fri) 收盤；EPS 與倍數沿用已採用模型。」變成「每日行情收盤；EPS 與倍數取已採用判斷包。」這段適用每日重算的動機可以理解，但 brief 明定其餘欄位相同；作者應恢復或取得明確例外裁示。
3. **來源鏈縮減**：`basedOn.path`、`basedOn.sha256`、`basedOn.turnDefinitionSource` 全部移除，改成 `{ "version": "2026-09-27-legacy929" }`。這是來源 metadata 改動，並非負級距必要計分改動；應保留既有來源資訊，或明確定義並核准 v2 的來源契約。

第 2、3 點沒有證據顯示會改變負分結果；FAIL 是依任務的欄位保留要求與生效日一致性作出，不宣称 IMAP-R011 的負分表有誤。

現有 `rubric-v1.schema.json` 僅接受凍結 v1，不能拿其拒絕 v2 當作負分規則錯誤。v2 schema／validator 的支援應於作者修正、T1 PASS 後整合；本次未藉 schema 放寬上述差異。

## 驗證與交付界線

- byte-identical 匯入 9 檔、owner-rulings 12 筆，收據：`migration/industry-map/rubric-v2-import-receipt.json`。
- `node --test lecture/新手投資講座/industry-map/lib/valuation-math.test.mjs`：**168／168 PASS**。這是現有 Pi 純函式的測試，並非引擎 v2 或正式部署驗收。
- 額外核對規則 JSON 的負邊界 24 次、不可比／無模型、既有核心欄位：PASS；完整差異：`migration/industry-map/rubric-v2-review-evidence.json`。
- 測試紀錄：`migration/industry-map/rubric-v2-valuation-test.log`。
- 未查外部行情、未重算 20 方向、未建立引擎 v2、判斷包 c 或簽核，未執行 `npm run test:imap`，未部署、發布或改正式白名單。
- 未建立 commit、未推送、未開 PR。規則作者需修正後重新送 T1；T2–T4 必須仍由 T1 PASS 解鎖。
- `imap-p3c0` 移除前 git status clean，`/proc` cwd/root/fd/cmdline 未發現使用者；已回收該 worktree，保留 `feat/imap-p3c0-approval-dates` 分支。新 worktree：`/home/chenkuichen/app/jcv-courses.worktrees/imap-rubric-v2`。
- `df -h /` 開工：242G／Used 210G／Avail 32G／87%；回收並新建後：242G／Used 210G／Avail 32G／88%。只報檔案系統實測，不宣稱已淨回收容量。
