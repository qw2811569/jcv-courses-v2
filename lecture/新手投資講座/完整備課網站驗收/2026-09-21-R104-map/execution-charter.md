# R104-map 執行範圍

使用者授權繼續全市場產業地圖；講稿簡報已凍結R88、私人Artifact維持Version94。

只部署materials/market-observer.html。新增金融同日PB條件比較與金控全表，修正金融估值敘述；既有評分規則與19方向不變。來源：r103-financial-pb。當前VM baseline必須是651e03f9ffd6e4690b67570c9c6dfbb2b6b20d8aafb8ebcc1d7bd0b9f2ab1542。

順序：雙方靜態審查→本地生成與瀏覽器→VM原nginx設定隔離replay（含損坏bytes拒絕、404、current未變）→核准manifest hash→單頁原子切換→12路body回讀→registry登錄。任一步失敗停止live切換，先修正；未通過不登錄發布完成。

不得執行build-course-materials.mjs，不修改課堂主稿、完整備課、classroom、privateArtifact。部署會複製目前release，檔案邊界只容许market-observer與本次release receipt兩項差異。
