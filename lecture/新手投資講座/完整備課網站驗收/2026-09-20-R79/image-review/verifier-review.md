# R79 verifier 修正審查

## 結論

- `check-shipped-materials.mjs` 不再要求教材出現「候選籃子已完成」，改驗實際存在的「40–50%估值門檻案例」。
- `check-owner-requirements.mjs` 已移除舊 `lane-verify.json`／四路檔案／`four_lane_readback` 強制條件，改由 `lib/native-receipt-evidence.mjs` 重算 current consumer、receipt 與 retained raw。
- U04/U28 的關閉條件重新綁回真正的 `奎叔完整備課-2026-09-15.html`。R78 frozen source 另列為歷史發布證據，不能替目前 HTML 關閉狀態。

## 目前正確狀態

- Current consumer 與 R78 receipt：**FAIL／U04-U28 OPEN**。目前私人 HTML 為 2,496,024 bytes、SHA-256 `217ac795c387ab14d076c3359561838e6d58a383fc60659189bc0de921da08c9`，不等於 R78 receipt source pin。
- R78 historical publish：**PASS**。Version 84（`1789859992-d947`）的 frozen source 與 retained raw 仍可逐 byte 重驗。
- 兩者分開呈現；舊 receipt＋舊 manifest 一致不再讓已改動的 current HTML false CLOSED。

## R78 歷史原始位元重驗

- Artifact ID：`145917dc-6c65-412d-a76b-b6b77d9a988a`
- frozen source：2,495,637 bytes，SHA-256 `2e05f76477f709a2579bd2440f21726628e9dfced4ecf8133de2c9f44213bcb4`
- retained raw：2,496,007 bytes，SHA-256 `b66f30804635ddd125d1faf2b84884af2e9ee39760f9a57af10baa28c6528cc9`
- source 在 raw 中恰好出現一次；prefix 355 bytes、suffix 15 bytes；切除 wrapper 後逐 byte 相等。
- 實際執行 lane 為 A 一路；不再用舊 schema 強迫四路。

## 隔離副本負測

`check-native-receipt-evidence.mjs` 新增真 R78 收據副本測試：

1. 建立獨立 temp course root。
2. 複製 R78 `native-receipt.json`、`readback.html`，並以 R78 frozen source 建立副本 current consumer。
3. 未修改時 `readNativeReceiptEvidence()` PASS。
4. 只在 temp current HTML 追加 `CURRENT_CONSUMER_MUTATION`。
5. 同一 receipt、manifest、raw 不變時，驗證以 `receipt source SHA mismatch` fail closed。
6. temp 目錄刪除；共享 master／HTML／receipt／raw 均未寫入。

原有負測仍涵蓋：污染 raw、截短 raw、缺 raw、錯 version、錯 Artifact ID、錯 manifest source pin、錯 wrapper offset、raw 含兩份 source，以及只有 PASS 布林而無 retained raw。Fixture 共 22 checks、14 mutation checks，全部 PASS。

## 實跑結果

- 四支 verifier `node --check`：PASS。
- `node check-native-receipt-evidence.mjs --fixtures-only`：PASS，含隔離 R78 current mutation。
- `node check-native-receipt-evidence.mjs`：如預期 exit 1；`current_evidence=FAIL`、`published_historical_evidence=PASS`。
- `node check-owner-requirements.mjs --report-only`：U04/U28 OPEN，並明示 R78 historical raw 仍有效。
- `node check-shipped-materials.mjs`：PASS。
- 未跑會暫改共享 `classroom.html` 的完整 behavior harness；phone/deck agent 仍在工作，沒有碰 live HTML。

## 變更邊界

只改 verifier／test harness 與本報告；未改 master、HTML、評分、manifest 或發布資料，未執行 build、發布或部署。
