# IMAP-R026：20:00 full 未通過，唯讀把關完成

**FULL_NOT_ACCEPTED_FINMIND_RESPONSE_INVALID_COUNTER40_VERIFIED**。

2026-10-23(Fri)20:00:01–20:00:14 +0800，原timer full attempt `ef4a4197-19c3-46ea-916d-be32b0ec357a` 自然結束，InvocationID `39811f11c15947deab666ae099866d23`，exit2／`FINMIND_RESPONSE_INVALID`。18:45把關已確認18:30 full同碼未通過，因此本task按授權驗20:00原排程。沒有新full release，8908=TWSE migration發布仍未驗收。服務MainPID0，無工作中的writer，不必等待或干預；未kill、手動full或重試資料。

現行cap40 exact tar `25ab136625cce2fed7453bd69707945a8b89a81e49d0776cfe67ac234d74f0be`／manifest `47c7a9a5dcfcee552714c6e04414ceb1ddcb58d6fb6e7f4c503126b8d9c5306b`／PR20 source `c0cf2211b806c2332cd08ba188b6558902c4c884`，1352 installed項逐SHA通過。本full自然FinMind4／cacheHits6；當日counter為2026-10-23(Fri)calls14/limit40，較18:45讀回10/40自然增加4。本task手動user_info／資料端點／Telegram均0，沒有改counter或cache。

Pinned reader latest/status/release/packet與native原件相符。release仍 `20261022-1510-9c72fb63` critical-early，marketTradeDate2026-10-22(Thu)、fullMarketTradeDate2026-10-15(Thu)；packet89,583bytes／SHA `7fbcde6592814b956b40aaa1ea31aa0a3c39a5cd9ca74ab1d9dde32819cc1dad`。公開stocks8908仍是2026-10-15(Thu)TPEx，沒有當日本次full市場快照／TWSE migration發布證據。舊early或module import不算驗收。

今日四輪early與18:30、20:00兩輪full的12份start/finish原件均保留，按runDate/scope/mtime及時窗選出本次。attempt原件沒有manifest欄且未補寫；installed manifest／exact來源與service InvocationID、開始結束時間交叉綁定。完整--all journal的publisher JSON等於本次finish.report與runs/latest.json。不是只看最後一輪推測前輪。

現有錯誤原件只有reasonCode，沒有失敗response body／stack。source gate可因非JSON或provider status/data不合格回此碼，收據不足以判定失敗endpoint及根因；不宣稱已確證quota／資料未上架／網路或程式錯誤。只讀匯出20:00時窗既有indices/cache/validation摘要與SHA，未發新請求，未重試空query。沒有證明R027 cap40或R026 migration／程式缺陷，故不回滾或改payload，保留所有負收據與原raw/cache/attempts/accepted。

helpers／units／timers／nginx／selector／approval／P2檔SHA及program/payload pointers與R027安全基線完全相同；Timeout30min，兩timer enabled/active，P2health200/PID683/NRestarts0。原run/publish/budget kernel flock inode47637/52626/5537保持。20:05:00–20:05:01自然watchdog success/exit0，InvocationID `3b25981bf6784b9f9e291e0aa97facdc`，完整journal BUSY0。status原件保留stale／failures9／lastFailure FINMIND_RESPONSE_INVALID／reasonCode IMAP_DEADLINE_MISSED／nextExpectedAt2026-10-22(Thu)19:30 +0800，沒有清洗。

2026-10-23(Fri)20:18:19 +0800短效入口關閉：project/instance marker absent、project metadata逐item SHA與開工前完全相同，新pinned SSH publickey denied，本機keypair刪除。第一次匯出在metadata傳播前被SSH publickey拒絕，保留空observation-1.json；重做唯讀匯出成功，未發pipeline。fresh正式instance6713727124463636319／project／IP與IAM通過；所在主機native metadata確認為開發jcv-code-dev。未reauth或讀取secret檔。

本task只做唯讀把關與授權短效控制面入口，沒有program/config/timer/rollback變更；shared-context revision84/check PASS，無部署refresh。PR13 exact工作樹保持乾淨，PR8 OPEN未合併；未開staging、browser、發訊息或新增排程。40min窗口內完成，沒有繼續等待或開發。下一步如需修復，應另立有界任務先釐清失敗response/gate證據缺口；本task不擴大觀測或重跑full。
