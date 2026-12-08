# IMAP v3.2 N60：早版種子目錄的 setgid 複製

2026-10-10(Sat) 14:10:20 UTC。候選fee08f27…de965的deploy→HTTP→program rollback→HTTP→deploy均通過；replay early的真systemd service在Node cp/chmod EPERM停止。native證據：歷史seed/data為owner995/group33/mode2750；service User=jcv-imap-staging、Group=www-data、RestrictSUIDSGID=yes、NoNewPrivileges=yes。cp嘗試複製setgid模式，被既有沙箱拒絕。不是解除沙箱的理由。

scripts/imap/staging-replay.mjs改用copyReplayTree：mkdir新目錄0700；lstat只接受目錄及無special bits的regular file；copyFile EXCL＋chmod0600，只複製內容，不複製目錄特權模式；symlink/special file/privileged file mode拒絕、existing destination拒絕。seed與完成early的calculations/manifest都用同一複製契約；verifyRelease前後及原wx collision checks保留；不改既有release、renderer、engine、research、FinMind/no-network限制。

真staging transient unit用相同User/Group/RestrictSUIDSGID/NoNewPrivileges/ProtectSystem/ReadWritePaths，tiny owned setgid seed：舊cp必須EPERM chmod；實際新function逐字取自source，新copy需同bytes、目錄0700/檔案0600、原seed2750保持；symlink、special regular-file mode、既有destination皆拒絕。原生六項guard exit0，unit已collect。這只證明helper沙箱契約，不代替完整early service或HTTPS矩陣。最早guard driver的文字placeholder替換造成preflight SyntaxError（未執行unit），不採認，原件另存；修正並compile後才得到此成功收據。

staging tools交易測試13項PASS，node --check PASS。完整本機e2e source未變，兩輪58797checks各0FAIL、results SHA cf2d4d22…a5895仍有效。P2 native PID9354/NRestarts0/health200、timer disabled/inactive、舊early bytes保持。新版tools複審/apply/rollback/reapply與完整early/HTTPS尚待結清。

[原生helper guard](evidence/2026-10-10-v32/resume2-staging-copy/native-copy-guard.json)；[失敗journal](evidence/2026-10-10-v32/resume2-staging-copy/native-journal.log)；[沙箱](evidence/2026-10-10-v32/resume2-staging-copy/native-sandbox.log)；[tools tests](evidence/2026-10-10-v32/resume2-staging-copy/tools-tests.log)。
