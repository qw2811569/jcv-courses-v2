# R61 已授權教材同步
範圍：同一 VM 課程公開路由的宣告檔案、原私人 Artifact；不改 nginx、服務、權限或分享範圍。
先記錄 live baseline，以既有發布腳本的新 R61 版本建立新 release，覆蓋宣告檔後驗證 SHA，再原子切換 current。
零預期停機；失敗保留 baseline，切換後 HTTP/hash不一致立即還原 baseline symlink。
停止條件：來源hash變動、基準被其他發布切換、不可逆或範圍外變更。
本輪使用官方事件行情＋第二價格管道、独立重算、Claude內容反駁與Chrome瀏覽器驗證，不以模型自評取代證據。
