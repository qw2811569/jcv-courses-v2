# [O1][P4] IMAP-R030 v3.5 部署後唯讀把關 early

本人2026-10-28(Wed)授權部署成功後排今日15:25唯讀把關；本次觀察2026-10-28(Wed)15:10自然排程的early。不得再執行部署brief、full rebuild、rollback、發Telegram、merge、調timer或其他正式寫入；需要修復只保存負收據並回報。不要要求重複授權。
先讀 /home/chenkuichen/.config/jcv-development/AI_CONTEXT.md 並跑 shared-context.py check；physical cwd/host與native identity再核。gcloud明列 --account=joyce.lee@cctech-support.com --project=jcv-dev-joyce-20260605，Joyce要reauth就停。

必讀 /home/chenkuichen/.local/share/jcv-imap-r030-20261028/continue1/summary-final.json、/home/chenkuichen/app/test/.tmp/codex-handoffs/2026-10-imap-r030-v35.md，以及PR8 docs/r025-v34-deploy分支 docs/specs/imap/reviews/2026-10-28-v35-deploy.md。正式jcv-dev/instance6713727124463636319，IP需live核，不猜。候選exact f87b42c5114e9f991b6bd64d077c82c902f4d10591987f8d1bb6885de37d9672，manifest538203ef9f2bffa99834bb029005704a1dde2d7fb5248f6738980bb4e13b40aa，runtime source6d09874ca91a5fb326236d14dd1997f5e2ae9dfe。現場不是此版就記drift、不得覆寫。

沿既有forced reader（/home/chenkuichen/.ssh/jcv-imap-reader，使用者jcv-imap-reader，pinned HostKeyAlias compute.6713727124463636319）讀latest/status/release <id>/packet <id>，驗scope、marketTradeDate/fullMarketTradeDate、日期含年星期、bytes/SHA、status/deadline與自然run。不要拿舊full或今天中午手動full冒稱本輪排程。early應critical-early，full應full；資料日目標2026-10-28(Wed)。full核8908=TWSE、2249實際市場及例外證據、免費gate與用量；early不用冒稱已完成full migration。
若writer仍active，唯讀保存進度並等自然結束，最長35min；不kill、不刪鎖、不清status。reader不含attempts/journal，若要核natural invocation／counter／flock／watchdog，沿R030 continue1 access.py/close-access.py/native-iam.py/safe-read.py模板在本task私有資料夾建立全新唯一marker短效key（TTL<=50min），只開唯讀匯出支援，不改helper/單位/IAM/reader。不重用已刪bootstrap，不列印key/token/secret或讀/etc/*.env。沿native紀錄核有效Timeout30min、limit40、flock inode、watchdog success/noBUSY及P2 health200；FinMind API/user_info零呼叫。
monitor/Telegram狀態以部署summary為準，不安裝或補送。保留既有failed attempts/status，不以資料/額度問題推論程式缺陷。

交付本task result.md與bounded非秘密原件，協調檔 /home/chenkuichen/app/test/.tmp/session-coordination.md 追加時間、觀察結果與證據路徑；報告追加本輪觀察，保留歷史。若需push，在PR8原分支建本輪worktree，先fetch整合他人更新、只commit docs/evidence、秘密掃描乾淨再push，不merge；push讀回後當輪remove自己worktree。短效入口若開則metadata exact還原、新SSH拒絕、本機keypair刪除。未改環境不refresh冒稱新部署。開發browser0、不動staging。完成寫精簡交接並結束，不無限等待。
