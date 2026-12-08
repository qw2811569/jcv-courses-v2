# CANDIDATE／離線測試用

本目錄的 rubric、judgment 都是候選樣本，不是 RS 交件。判斷內明寫測試用，數值沿舊包只供工程驗證；日期與窗口是測試假設，不代表已取得任何新財報、事件或研究批准。`PENDING_OWNER_RULING` 是待件標記，不是本人裁示。

`legacy-golden.json` 在引擎與 renderer 修改前，以 `3ee1c71` 的程式和既有 core fixture 記錄完整 directions 與三種 HTML 的 byte length／SHA256。測試逐一重算並要求相同指紋，涵蓋分項、總分、名次、估值、席位、來源與所有呈現文字。

`legacy-ledger-contracts.json` 由主線 `3b0a86d` 的唯讀 Git archive 取得兩份既有實作 SHA 與 A／F／G 規則 SHA，不是新批准。它防止新增版本支援改到已簽帳本契約；新 2027 F 使用額外實作與自己的指紋。

假設已簽的批准與 review 只由 `adoption-2027-fixtures.mjs` 在新建 OS 暫存測試 root 內建立，並明寫 CANDIDATE TEST ASSUMPTION。它們不是真實本人批准或模型審查，不會由總工具產生，不可匯入研究正本。總工具只輸出 open proposal／approval 和 PENDING review，不提供假簽核模式。
