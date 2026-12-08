# IMAP-R026 early 首跑唯讀把關

PASS_EARLY_FIRST_NATURAL_PUBLISH_FULL_MIGRATION_PENDING。

2026-10-22(Thu)15:10:03–15:10:25 +0800，原 timer 自然執行 attempt `a372e6be-85cb-4894-8462-3773b58e4282`，service InvocationID `c2c8005bf9d14b7885bfb9dc86f02d8b`／exit0，發布 `20261022-1510-9c72fb63`。scope critical-early、行情2026-10-22(Thu)；full仍截至2026-10-15(Thu)，不構成8908=TWSE正式full驗收。

exact tar9ddea217／manifest79c7f8a8／PR13 source3b8e259，1352檔逐SHA通過。pinned reader latest/status/release/packet與native原件相符；packet89,583 bytes／SHA7fbcde6592814b956b40aaa1ea31aa0a3c39a5cd9ca74ab1d9dde32819cc1dad。完整journal publisher JSON與latest report相同、BUSY0。原始start/finish以現場mtime選出，本日凌晨full失敗與下午early成功分開保留，未在attempt補manifest欄。

status自然更新normal／consecutiveFailures0，但lastFailure仍保留原G-DATA-03、nextExpectedAt仍2026-10-22(Thu)19:30 +0800。FinMind自然early0、每日counter17/20；本輪手動user_info／資料端點／Telegram0。今晚quota失敗預期，不改每日20或重跑pipeline。

原helper／units／timers／nginx／selector／approval／P2檔SHA符合基線；兩timer enabled/active，有效timeout30min，P2health200/PID683/NRestarts0；run/publish/budget inode47637/52626/5537保留。未改program/config/timer、無回滾依據。IMAP未登入HTTP401/course200，只是route/auth讀回，沒有browser或登入驗收。只捕獲15:05既有自然watchdog，不宣稱early後watchdog新證據。

2026-10-22(Thu)15:29:53 +0800本次短效metadata project/instance absent、新SSH publickey denied、本機key pair刪除。關窗第一個validator在唯一ssh-keys item移除後，empty-string hash對absent item斷言失敗；原件及恢復檢查保留，前快照未落檔，不聲稱獨立metadata逐item前後SHA證明。CAS程式保留當下其他項目；正式檔案SHA、reader和P2驗證均通過。

未變更部署環境，不冒充新部署或refresh；shared-context check維持revision82。下一步照已授權2026-10-23(Fri)18:45／20:15排程驗full新release、8908=TWSE與受審migration provenance。PR13 exact保留、PR8未合併。
