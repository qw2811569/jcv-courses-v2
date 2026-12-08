# R80｜研究落地與現行文字一致性

本輪新增漢唐的明列假設同窗模型，接入20方向評分、比較表、講稿與課後包；補入比較表漏掉的藥華藥，華邦比較列改用新CB低緣。問答刪除舊「不給總分／五維」說法，改為現行轉20、缺16、漲14、財10、估值20、Q4催化20。

漢唐：2026H2–2027H1情境EPS62.3090945、研究倍數18.49，2026-09-16(Wed)價格1035下空間11.31%，總分14，重大缺口保留Q4事件。未進優先名單；本輪未湊出3–5檔40–50%核心模型。

- `research/hantang-integration-review.md`：subagent算術、來源與接線審查。
- `native/content-review.md`：Claude逐點反駁與查核。第一份凍結稿被退回，因9/18價格比較表仍寫漢唐與藥華藥缺模型；修正後需另留複核。
- `screenshots/`：實際展開課後內容的桌面／手機尺寸截圖，非手機真機或現場投影證據。
- `replay.log`：隔離VM測試；不等於已切換線上版本。

發布與原生版本以實際生成的 HTTP／Artifact 收據及 current-materials-manifest.json 為準。未產生收據前不宣稱發布完成。

## 實際發布核對

- VM R80：`1e4b29fefc7577575b47355fd466d55d1e16dfa8df4e5059dff6c3719734a4c2`；7教材＋5服務路由HTTP200且body與本機一致。
- 原生Artifact：Version 87（`1789865218-6ab2`）；root重新驗證raw核心等於frozen與current，bytes 2498258。
- `native/content-review.md`保留初次退件與修正後複核；兩筆9/18比較已由canonical模型重算（漢唐+2.41%、藥華藥−3.06%）。
- 370項模型合約／算術檢查通過；20方向評分與跨文件事實檢查通過。這些不等於預測報酬、真機或現場驗收。

## 最後整體檢查

`full-checks-final.log`：46 項全部通過。涵蓋建置、數字一致性、條件情境反例、55 頁五種視窗尺寸、版本同步與驗證入口接線；不代表市場預測或真人上課結果。

`final-three-consumers-readback.json`：總入口、課堂簡報、課後分享包再次 HTTP 200，三份線上內容與本機逐 byte 相同。原生維持 Version 87。

驗證依賴的 137 個檔案已同步至 nested repo index，原 index 備份於 `.tmp/course-r79/self-media-index-before-r80-closure`；未 commit 或 push。

圖像沿用 R79 已逐圖互審的七張線描；Claude 明列的小標籤、部分圖內留白、LED 畫法與伺服器兩側設備辨識度仍是非阻擋改善項，未宣稱視覺 10/10。
