> **封存：12/19 不用，只供測試與歷史參考。**（2026-12-09，JC-125）
> 12/19 開場遊戲是十輪雙卡主力版 `../v2-mode/`（`/invest-class/game-929/real-v2/`）。這個版本仍由 8794 的六輪服務一起提供（`/invest-class/game-929/live/`，見 `../server.mjs`），所以正式機上可能打得開，但講者入口不連這個版本；不要開給學員。

# 一支筆線上五輪（live mode）

虛構的「一支筆公司」五輪：老師每輪選好／壞消息並輸入成交價，學員用手機選全買、買 1/4、全賣、賣 1/4 或觀望。消息與起始價在 `news.json`。

測試：`node --test live-mode/server.test.mjs live-mode/ui.test.mjs`（在 `stock-game-929/` 下執行）。
