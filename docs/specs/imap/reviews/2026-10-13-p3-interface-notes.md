# P3 介面紀錄（2026-10-13，P3 jcv-podcast-39 提供；供 v3.3 監看實作）

## P3 sender CLI（P3 持有，憑證不外露；P4 不讀 P3 憑證檔）

- `node /home/chenkuichen/app/jcv-podcast/podcast/tools/send-imap-alert.mjs --event-id <id> --text-file <abs path>`（或 `--stdin`）；先 `--check`／`--dry-run`。
- eventId：1–160 ASCII，英數開頭，可含 `_:.-`；同 ID 永久只嘗試一次。
- 文字：純 UTF-8、≤3893 字；自動加前綴「【產業地圖】」。
- stdout 一行 JSON；exit 0＝sent／deduped／dry_run，2＝error，3＝disabled，4＝rate_limited（每小時 6、每日 30，跨所有 IMAP 事件）。sent 只代表 Telegram 接受，不等於本人已讀。
- 本人實收測試由 P3 在本人同意後發。

## P3 取件與 mismatch 閉環（P3 commit 7b7236f）

- 週三 research 前 freeze；判準：status normal、statusReleaseId==releaseId、marketTradeDate==air_date、schema、20 方向、judgment `52f78cfe…`／rubric `a8dedafa…`。16:45 前無合格包回 IMAP_NOT_YET（post-close 15:01／16:00／17:00 重試）；16:45 後仍無則 deferred。
- 錄音 gate：讀 `status`／`release <frozenId>`，以 `earlyComparison.earlyReleaseId` 對凍結版，`state==earlyMismatch` 才算。

## P3 提出的缺口與 P4 解法

- 缺口：reader 無歷史查詢；status 被隔日覆蓋後，舊 mismatch 查不回。
- 現況：full release 的 `release.json` 已含 `earlyComparison`（`release <fullId>` 可讀，保留 60 交易日），缺的是「由早版 ID 找到同日 full ID」。
- **v3.3 監看解法（不改正式機）**：開發機監看每次輪詢把 `latest`＋`status`（含 earlyComparison）append 到 `/home/chenkuichen/.local/share/jcv-imap-monitor/status-history.jsonl`（只追加、權限 0644、無秘密），另維護 `early-to-full.json` 對照（earlyReleaseId → fullReleaseId、state）。P3 錄音 gate 可讀此檔；正式 reader 不變。
