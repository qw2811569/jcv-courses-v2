# R72 observer 獨立審核

檢查時間：2026-09-20（本機生成頁）

## 結論

目前 observer 的預設排序與「已評分／估值可比」語意沒有把 R72 新增的 33 檔重估表混進 20 方向評分。observer 仍取 `direction-score-inputs.json` 經 `score-engine.mjs` 的 20 家代表股；R72 `r72-fixed-model-reprice-20260918.json` 是 2026-09-18 價格重估／課後附錄資料，沒有被 observer 的 `observer-data` 取用。

## 證據

- R72 proof-extension JSON `models` 為 33 列，研究日 `2026-09-20(Sun)`、價格日 `2026-09-18(Fri)`；其中 6213 聯茂新空間為 `+36.47%`，3231 緯創為 `+44.29%`。
- observer 首列仍是 `6213 聯茂`、`66.00/100`；其 observer score 是 `valuationSpace: 25.3`、valuation 8 分、催化 14 分。這是原 9/16 教學模型的 score input，沒有冒充 R72 的 +36.47% 重估。
- observer coverage 顯示 `20 已評分代表股`、`14 估值可比`，文字明確寫分數只代表代表股，不代表官方分類、同方向所有股票或全族群。
- 390px DOM 統計顯示 `1975 檔／20 家已評分／1955 家未評分`，預設 `score-desc`，首列為聯茂；頁面 `scrollWidth=390`、`innerWidth=390`。
- R72 中 33 檔含原 A/B 八檔、r18 十一列及較晚模型；其中多數不是 observer 的 20 家代表股，且有外部 target、conditional sensitivity、未選定 base 等不同模型種類，不能拿來替換方向 score。

## 來源與日期邊界

R72 proof 明確保留原 9/16 教學模型日期，另以 9/18 收盤做 33 檔重估。observer 的方向 score 與估值空間仍是原研究輸入；本頁沒有聲稱使用 R72 的 9/18 重估空間。若未來要把 R72 新空間放進 observer，必須另做資料版本與日期標示，不能只替換數字。

## 反例檢查

- 不能以 R72 的 6213 `+36.47%` 反推 observer 應顯示 36.47%；observer 現在顯示 25.30% 是日期／模型邊界一致的結果。
- 不能以 R72 33 檔的 9/18 新空間重新排序 observer 的 20 個方向；目前首列 66 分是 score engine 排名，並非 33 檔重估報酬排名。
- 不能把 20 家已評分寫成 20 家都有估值模型；目前另列 14 家估值可比，且股票表對已評分但缺估值顯示「缺估值」。
- 390px 無頁面水平溢出；股票表的長欄位仍在既有局部資料表／卡片呈現範圍內。

本輪只做讀取與瀏覽器驗證，未修改主稿、評分資料或 R72 proof-extension。
