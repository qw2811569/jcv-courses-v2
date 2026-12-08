# IMAP v3.2 N59：從固定 tar 重建候選模板目錄

2026-10-10(Sat) 13:56:15 UTC。本機兩輪各540矩陣＋3fault、58797 checks、0 FAIL，results SHA `cf2d4d22f17c0c6d3cccc3b29df1caacf0ebfb8289ca469d1f6146e11caa5895`；早版／full offline browser gate也通過後，builder因模板未展開而停止。模板僅保存code.tar、manifest與收據，1345個manifest檔案皆未展開，並非renderer回歸。

固定archive SHA `956a5f3c336932d9196a132eeb355b984a0c093eb2307bd2e0289333a7ffeb18`、manifest SHA `c9aba62793a96d4e5aed1c82eacb5bd92d24667fcef3ba81f855575eaa130e9e`均重驗吻合。用原deploy receive的member/type/scope/size/hash gate，在開發機新建獨立完整模板目錄；1345檔及兩個allowlist symlink、manifest bytes、copy後closure再次驗證。原模板與tar保留，不更改固定hash或builder斷言。

只重建封裝輸入並修改ignored續跑工作台；e2e/renderer/engine/research來源未變，完整矩陣來源hash逐檔重驗。原失敗logs/progress另存；續跑先核對先前已成功步驟log SHA，再從builder接續，避免重做已通過矩陣與offline產物。此收據只證明模板復原，候選tar與測試機驗收仍待完成。

[重建收據](evidence/2026-10-10-v32/resume2-template-rehydrate/receipt.json)；[原build失敗](evidence/2026-10-10-v32/resume2-template-rehydrate/imap-v32-resume2-build.log)；[原步驟收據](evidence/2026-10-10-v32/resume2-template-rehydrate/imap-v32-resume2-post-local-progress.json)。
