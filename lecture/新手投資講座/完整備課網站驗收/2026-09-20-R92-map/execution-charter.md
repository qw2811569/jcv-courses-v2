# R92 單頁發布範圍

沿用使用者授權的VM課程資料更新，這次只改materials/market-observer.html的南亞研究說明。R88主稿、簡報、私人稿及Version94 Artifact凍結；所有評分與估值表不變。

順序：核對R91 live baseline → 單檔stage → VM實際nginx設定副本replay與破壞雜湊反證 → static reviewer GO → 原子切換 → 12路回讀與單檔邊界核對 → 登記metadata。

預期零服務停機。Rollback目標：4e6725df1031664e383e54d3849ad284745b88c3017a6d8b7cdb26deac08fcd9，必要時3分鐘內原子切回；不重啟正式nginx、不動遊戲狀態。

唯一停點：baseline／manifest／受審檔或來源不符、出現範圍外變動、回讀失敗或rollback失敗。遇到任何一項即停止往前，不用新的手寫命令繞過驗證。
