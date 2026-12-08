# IMAP v3.2 最終來源 smoke 檢查點

本輪來源與Claude／Pi final-layout terminal SHA逐檔相符。三引擎 full/null-value × 320/1280/390reduce，各兩輪18組＋3本機fault suites、2079checks、0FAIL；JSON指紋同為 `57ef6e4f374274e54d983c48302a08ff1b5ecb9adfbefa388e9814bff918d0c1`，777秒。六個fault suite之charts.isolated-failure均PASS、沒有任何probe FAIL；每輪9個null-value cases實際pairs=1、全部PASS。

這是smoke＋工具／來源修法結清，不替代完整540本機／HTTPS及回歸。完整本機矩陣已開始；測試機尚未操作，正式未操作。收據見 [receipt](evidence/2026-10-10-v32/resume2-terminal-smoke/receipt.json)／[分支覆蓋](evidence/2026-10-10-v32/resume2-terminal-smoke/assertion-coverage.json)。
