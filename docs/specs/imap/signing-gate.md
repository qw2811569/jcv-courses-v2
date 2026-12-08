# 簽核前空欄檢查

先用草稿模式查看缺件和負責人，送簽前再用 `--stage sign` 檢查。指令接受一份或多份草稿 JSON，原檔只讀，收據寫到 stdout。

```sh
node scripts/imap/signing-gate.mjs --stage draft \
  docs/specs/imap/2026-11-18-q7b-r9-signing-draft.json \
  docs/specs/imap/proposals/2027-annual-season-carry-v2/signing-draft.json

node scripts/imap/signing-gate.mjs --stage sign docs/specs/imap/2026-11-18-q7b-r9-signing-draft.json
```

輪替取證口徑目前只有 [Markdown 草稿](proposals/2026-11-rotation-disclosure-limits/signing-draft.md)，等有配套 JSON 再把它加進指令。

## 收據怎麼讀

- 每份草稿有 `path`、原始檔案的 `sha256`、空欄總數 `emptyCount`、會擋送簽的 `blockingCount` 和 `conclusion`。同一批檔案以相同階段和順序重跑，收據逐位元組相同。
- `emptyFields` 逐欄列出 `pointer`（欄位在 JSON 裡的位置，陣列索引從 0 起算）、`section`（第一層鍵名）、`owner`、`reason` 和 `blocksSigning`。檢查巢狀的 `null`、空白字串、空物件、空陣列，以及單獨或開頭寫 `pending` 的標記。狀態欄、Q7-B 的主機檢查、CI 與獨立審查欄，以及年報的審查收據欄也檢查句尾的待補標記。明示已無待辦時可以通過。
- Q7-B 的 `r9Missing` 要保留原有九列 `item` 名稱，再逐列更新 `status`。可以調整順序，缺列會在 `missingItems` 列出。`engineering.pendingConsumers` 還有項目時會擋送簽，清空代表工程待辦已清除。
- 草稿模式回 `REPORT` 和 exit 0。簽核模式下，每份均可讀且只剩簽核當下才填的空欄，才回 `PASS` 和 exit 0。任一份還有要補的欄位或無法讀取，整批回 `BLOCKED` 和 exit 1。
- 檔案讀不到、JSON 格式錯誤或最外層不是物件，該份回 `UNAVAILABLE`，原因在 `issue`，空欄數回 `null`。命令參數錯誤回 exit 2。已知草稿也檢查待補表對應的必要欄位，漏鍵標為 `missing`。引用的原件、正式格式和簽核效力仍依既有規格驗證。

## 誰補哪一欄

- [Q7-B／R9 待補表](2026-11-18-q7b-r9-signing-draft.md#r9-現在還缺什麼)與 [年報沿用待補表](proposals/2027-annual-season-carry-v2/signing-draft.md#待補欄位)是欄位對照依據。逐股研究與法源由 `RS` 補，官方日曆、舊 A 原件及正式採用歷程由 `OPS` 補，工程原件及重算由 `P4` 補。無法定出單一負責人或只有 Assistant、獨立審查者等角色時，列 `unknown`，送簽前仍須補齊。
- 年報的 `selectedOption`、`signedScope`、`scopeSha256` 和 `ruling` 內的 `ownerRuling`、`ownerWords`、`decidedAt`、`ownerEvidenceRef` 都在簽核當下記錄。Q7-B 的 `decision.approvalReceiptRef` 引用簽核收據，當下才會有。Q7-B 的 `ownerRef` 與決策日期等混合待補欄位仍需先釐清。豁免只適用這兩份格式列出的路徑。已展開的條款或證據物件仍會逐欄檢查，其他格式的空欄一律列 `unknown`。
- 下次修訂草稿時，可考慮附上以 JSON Pointer 為鍵的 `fieldOwners`，每筆標明 `owner` 和 `fillAt`（送簽前或簽核當下）。Q7-B 可先標清決策原件與日期、父鏈、上季來源及跨組驗收。年報的續期引用及兩個指紋由 Assistant 在簽核前彙整，現版列 `unknown`。最終提案指紋和審查收據也可標明負責人。輪替取證可在新增 JSON 時標明選項、研究證據及維運欄位。現版以程式內的對照為準。
