# R72 發布範圍

只發布既有課程路由12檔，來源freeze.json與stage manifest；同一私人Artifact更新。基準R71 e523d4180cc8c85c465abe45d78f438f4407d3f9f05666b795b96b781e4be9e4。

先在VM隔離路徑複製基準並置換12檔，原nginx location/worker身份重播18972，hash負向破壞驗證與404驗證。任一步失敗停止，live current維持R71。通過後僅原子切current，不改nginx或重啟服務；再HTTP7+5實際bytes核對。私人Artifact raw核心需等於來源。互審內容見claude-review.md/root-review-response.md，研究未閉合項保留，不宣稱全市場完成估值或三檔達40%。
