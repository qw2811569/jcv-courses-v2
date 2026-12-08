# IMAP v3.2 N-57 三引擎錨點複核

heat-8 × chromium/firefox/webkit × 414 normal／390 reduce；兩輪各6cases／651checks，0FAIL，完整results bytes相同，總208秒。每輪12個entry/reload正常狀態讀回及6個network.failed均通過。fingerprint `14e02c95b0c44bcf19a6d73e863b0b9a21c50f85ad35e488da19edc5e3b29f44`。

範圍僅小矩陣；full fault helper來源未改，其較早43tools與18case smoke證據保留，不把它當本輪完整驗收。完整local／HTTPS／實際full和早版仍待驗。

[收據](evidence/2026-10-10-v32/resume2-anchor-smoke/receipt.json)；[錨點與網路覆蓋](evidence/2026-10-10-v32/resume2-anchor-smoke/coverage.json)。
