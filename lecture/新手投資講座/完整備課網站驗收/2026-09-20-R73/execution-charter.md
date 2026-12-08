# R73 發布範圍

既有課程路由12檔，來源freeze.json；同一私人Artifact更新，不改分享權限。基準R72 5299177f7a0e95e1a67bf89a302d9a00cea342a11496a69d320f81315439f33a。

本輪交付PS完整圖解、視陽/國巨/零壹研究敏感度。正式排名與40%合格數沒有調高。先在VM隔離路徑複製基準、原nginx location/worker重播18973、hash負向破壞和404驗證。通過後凍結manifest；publish restage須與核准hash一致，才原子切current。不改nginx、不重啟服務。任一步失敗停在原版本；發布後HTTP7+5 bytes核對。Artifact回讀core須等於freeze來源。
