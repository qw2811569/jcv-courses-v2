# 現場手填成交價

已正式上線。老師控制頁新增本輪現場成交價必填欄；後端不再使用五輪預設價。公開history與揭曉表均取已輸入價格。開場價可於首輪前修改。部署未重置現有遊戲，保留revision59 ready。正式兩頁HTTPS回讀與source一致。

本機雙瀏覽器完成5輪，使用7.5、11.25、18、14.6、22.75，final與第一輪值均驗證正確，JavaScript錯誤0，1280×720無頁面溢出。這不是實體平板驗證，未在正式遊戲注入假交易。

部署只更新/opt/pen-game/current與重啟pen-game.service；未修改nginx或其他服務。回滾來源保留於服務release目錄，狀態備份在/var/lib/pen-game/state.pre-manual-price.json。

Claude審查指出的舊bundle與本次不同；本次使用manual-bundle與deploy-manual-price.sh，正式receipt已證明新頁。開場價四類測試已補齊，root重跑9/9通過，詳tests.txt。R85全包收據仍為歷史凍結，本次遊戲路由以這裡的回讀為準。
