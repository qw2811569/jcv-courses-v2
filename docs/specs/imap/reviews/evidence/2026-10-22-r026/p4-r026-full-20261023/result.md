# IMAP-R026：18:30 full 未通過，cap40 自然計數已驗

**FULL_NOT_ACCEPTED_FINMIND_RESPONSE_INVALID_COUNTER40_VERIFIED**。

2026-10-23(Fri) 18:30:01–18:30:23 +0800，原 timer 的 full attempt `de942842-b61f-4ef8-a74b-5a055a803766` 自然結束，InvocationID `871c950d599c4e4bbdf5dc79fc7b9b70`，exit2／`FINMIND_RESPONSE_INVALID`。本次沒有新 full release，8908 migration 發布未驗收。不是仍在工作的 writer；讀回 MainPID0，未 kill／手動 full／重試資料。

現行 cap40 exact tar `25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be`／manifest `47c7a9a5dcfcee552714c6e04414ceb1ddcb58d6fb6e7f4c503126b8d9c5306b`／source PR20 `c0cf2211b806c2332cd08ba188b6558902c4c884`，1352 manifest 項逐 SHA 通過。正式 counter 已由自然 full 寫成 `date=2026-10-23(Fri), calls=10, limit=40`；本 attempt 自然 FinMind10。這是當日計數，沒有沿用昨天20/20。本 task 手動 user_info／資料端點／Telegram 均0。

Pinned reader latest/status/release/packet 與 native 原件相符，仍是 `20261022-1510-9c72fb63`、critical-early；marketTradeDate2026-10-22(Thu)，fullMarketTradeDate2026-10-15(Thu)。packet89,583 bytes／SHA `7fbcde6592814b956b40aaa1ea31aa0a3c39a5cd9ca74ab1d9dde32819cc1dad`。公開 stocks 原檔8908仍是2026-10-15(Thu)的TPEx，未把舊資料或 module import 當作TWSE full成功。

今日四輪 early 的 start/finish 與本次 full 原件一併保留，按時窗／runDate／scope／mtime交叉選取；attempt沒有manifest欄且未補寫。完整 --all journal publisher JSON 等於 full finish.report 與 runs/latest.json。已核 installed manifest、exact來源與 service InvocationID/時窗，沒有只看最後一輪猜歷史。

錯誤碼可來自budget wire的非JSON回應，或provider dataset status/data gate。既存收據未保留失敗回應本文或stack，因此無法確定失敗endpoint及底層原因；不冒稱已確證資料未上架、quota或程式bug。成功回應的既存 indices/cache/validation摘要與SHA已保留；沒有新資料請求。沒有證明R027 cap40或R026 migration／程式缺陷，故不回滾，不修改payload或counter/cache/baseline/研究。

原helpers／units／timers／nginx／selector／approval／P2檔SHA及program/payload pointers與R027收窗基線相同；Timeout30min，兩timer enabled/active，P2 health200/PID683/NRestarts0。kernel flock inode run47637／publish52626／budget5537保留。18:35:00–18:35:01自然watchdog success/exit0，InvocationID `6b262f745a734ebca5b3c46537dffe29`，完整journal BUSY0。status原件仍stale、failures8、lastFailure FINMIND_RESPONSE_INVALID、reasonCode IMAP_DEADLINE_MISSED、nextExpectedAt2026-10-22(Thu)19:30 +0800；未清洗或重設。

2026-10-23(Fri)18:49:20 +0800短效key關窗：project/instance marker absent、project metadata各item SHA與開工前完全一致，新 pinned SSH publickey denied，本機key pair刪除。fresh native instance6713727124463636319／project／IP與IAM預檢通過，未reauth。共用context revision84/check PASS；本次只有唯讀與已授權短效入口，未做部署refresh。

下一步沿既有2026-10-23(Fri)20:15排程觀察20:00自然full；已讀回timer active且時間正確，未新增或改排程。未開staging/browser、未merge或發訊息，PR13 exact工作樹保留。本task結果、redacted transcript與有界收據在同名evidence；完整原始journal與匯出保留本task私有ops。
