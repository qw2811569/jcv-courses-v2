# U37／U41／U67 本機排練驗收

驗收日期：**2026-09-21(Mon)**。這份收據只關閉可由本機重現的版面、狀態機與規則契約；不把 Chromium viewport 冒充 iPhone Safari，不把固定螢幕尺寸冒充 D 教室投影，也不把程式模擬冒充真人彩排。

| 驗收面 | 結果 | 證據 | 能證明什麼 |
|---|---|---|---|
| 55頁課堂投影 | PASS | [deck-fixed-viewports.json](deck-fixed-viewports.json) | 1024×768、1280×800、1440×900、1280×720、1920×1080 全頁無垂直溢位；內文字級下限18px |
| 六個公開頁手機版面 | PASS | [mobile-emulation.json](mobile-emulation.json) | 390×844 Chromium 模擬無水平溢位、圖片破損或 page error |
| 遊戲規則與現行主稿契約 | PASS | [game-contract.json](game-contract.json) | 兩頁規則、五輪、四次動作、開場1,000元、成交價由人員輸入、無固定價格路徑 |
| 1／7／19人規則模擬 | PASS | [game-rule-simulation.json](game-rule-simulation.json) | 不分組、不計點、每人買／賣／觀望；任意現場成交價可走完五輪 |
| 遊戲API狀態機 | 9/9 PASS | [game-server-tests.txt](game-server-tests.txt) | 消息先公布、成交價後填、錯誤價格拒絕、revision衝突、五輪後雙面揭曉、重啟保存與重設 |
| 遊戲投影響應式 | PASS | [game-responsive.json](game-responsive.json) | 1920×1080、1280×720、375×812 無水平溢位，三份投影來源一致 |
| 私人教案資源接線 | PASS | [game-build-parity.json](game-build-parity.json) | 私人教案資源仍由五輪資料與 live projection 生成，沒有靜態副本漂移 |

重跑命令：

```bash
cd /Users/chenkuichen/app/test/docs/self-media
node lecture/新手投資講座/check-deck-fits.mjs
node lecture/新手投資講座/verify-local-surface-emulation.mjs
node lecture/新手投資講座/check-pen-market-game.mjs
node lecture/新手投資講座/rehearse-pen-market-game.mjs
node --test lecture/新手投資講座/game-live/server.test.mjs
node lecture/新手投資講座/build-story-game.mjs

cd /Users/chenkuichen/app/test
node docs/self-media/lecture/新手投資講座/verify-pen-market-projection.cjs
```

仍須外部補證：

- D教室實體投影的亮度、色偏與最後一排可讀性。
- 實際 iPhone Safari 的觸控、字級與圖片載入。
- 非發布帳號對私人 Artifact 的實際可見性。
- 真人是否在兩頁規則後理解玩法、五輪節奏是否順、是否自然互動。

因此 U37、U41、U67 都維持「部分完成」；本機驗收完成不等於外部邊界關閉。
