# 五輪遊戲交付
使用者已授權平板控制頁、五輪同步投影與VM部署。只新增獨立127.0.0.1:8793服務、專屬兩HTML/API routes；既有應用與資料庫不改。公共靜態版本另建不可變release，原current作rollback。
static：Node tests、前後端兩context、五輪/reload/不洩未公開內容/未授權寫入。
replay：VM真Node執行測試；nginx以live配置替換preview片段nginx -t；systemd-analyze verify。
mutate：檔案SHA封存後deploy，nginx -t過才reload，HTTP readback與跨context驗證。
停點：路由與baseline衝突、replay失敗、scope外修改。rollback還原nginx備份與static symlink、停止新增service。允許downtime=0，預算60秒內rollback。
