# R62／R62b：估值提詞、列印稿、投影排版修正

教材沿用[課程總入口](https://34-80-207-76.sslip.io/invest-class/materials/course-hub.html)。精確版本見[manifest](../../current-materials-manifest.json)。原生最終為同一 Artifact Version 70；本目錄 native 是 Version 69 歷史原件，最新原件在 [R62b native](../2026-09-19-R62b-VM-publish/native/native-receipt.json)。

- 估值顯示舍入與模型精確值分開，研究模型未改。
- 列印稿由現行主稿與投影生成，10 段／45 內容頁全部有提詞。root-print-layout.json 記錄無橫向溢出；runbook-current-check.json 記錄頁碼、標題、第一句與參考時間對應。
- 31 張關鍵詞頁補分隔與層級。本機及 VM、桌機及手機逐頁獨立覆核，见 story-keys-review.md。實體投影後排仍未驗。
- root-native-final.json 直接驗 Version 70 來源在保留 raw 中恰好一次，包含版本、ID、SHA、bytes、wrapper；只宣稱一路 raw 重驗，不宣稱四路或 viewer 互動。
- 紙本 gate、native helper 與隔離反例接入既有 runner；目前 44 步，不代表 44 項均通過。

root-review.md 保留相互反駁。Claude 原文完整存於 claude-final-report.md；歷史段落與最後追加結論分開看。完整未完需求見[目前交付狀態](../2026-09-19-完整清單收口回報.md)。本輪不宣稱完整課程 10/10 或選股研究目標已完成。
