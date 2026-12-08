# IMAP v3.2 N-58：缺狀態節點時保留導航失敗診斷

Claude N-57 複審指出具體 N-1/P3：錯誤頁沒有 #status 時，anchorState 的 locator.innerText 再等3秒拋錯，原始導航／status錯誤被外層 generic evidence 吃掉。本輪改成與 readyState 同一次 DOM evaluate 取 statusText，節點缺席為 null；原 /^正常/ 條件仍為 false，沒有改成 PASS。

原生單頁 Firefox 的首次入站受控403 HTML沒有status／details。兩個 anchor stage 都正確 FAIL，evidence 保留實際path/hash、readyState complete、detailCount0、statusText null與原始 page.waitForFunction: Timeout 3000ms exceeded.；expected-failure guard PASS，24496ms完成。錯誤頁的keyboard檢查也FAIL，沒有冒充正常頁面驗收。前兩次注入靠導航請求計數，只命中reload，guard FAIL不採認；原logs/traces保留外部證據根，改為首載後明確arm才覆蓋entry。

來源 v32-checks SHA256 `bcf5f7daaee9591c3463ef7866442e3e245e5d73bbad3764ac0d1ae923a45b9e`。產品renderer、network.failed、operation timeout、polling、direct-anchor導航與展開條件均未改。N-57成功路徑等待仍保留；只修補失敗診斷讀回。新delta static、三引擎smoke、完整local/HTTPS與回歸仍待驗。

[原生guard收據](evidence/2026-10-10-v32/resume2-anchor-error-readback/receipt.json)。
