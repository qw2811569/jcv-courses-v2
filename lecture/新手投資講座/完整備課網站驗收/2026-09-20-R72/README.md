# R72：33檔候選價格比較與研究排序

2026-09-20(Sun)。已發布VM R72、同一私人Artifact Version78。

- 課後包與私人講稿新增 #friday-reprice：33家公司、20個價格試算、13個缺模型；基準9列、其他條件/PB/外部11列分開。
- 原模型輸入固定，用2026-09-18(Fri)官方收盤重算；資料涵蓋20方向代表、原A/B八檔及R18十一模型，代碼去重。緯創44.29%是這批固定輸入唯一達40%。這不是全市場1975家皆已完成估值。
- 全市場觀察器預設研究總分排序；20家已評分、14家估值可比、1955家未評分分開顯示。原始行情快照9/15；課程9/16模型與新附錄9/18明確區分。
- 課程總入口新增33檔直達連結；講師產業段補可直接問學員的提問。
- 同源生成新附錄：reprice-comparison.mjs讀研究JSON，表與關鍵散文共用輸入。原件hash收入公開source-manifest。

## 實際驗證

- replay.log：VM原nginx配置隔離重播；破壞副本遭拒、404正常、live current未改。
- live-http-r72-reread.json + service-http-r72-reread.json：7教材+5服務全部HTTP200，回讀原文與本機相同；raw gzip保留。
- live-browser.json：真實VM課後附錄1280/390視窗，點開附錄與13檔區，33列及重要數字核對、頁面不溢出。
- native/native-receipt.json：Version78；raw核心逐byte等於4062900-byte source，SHA ac34b79f6e643975a99a334175be10bdfe55ac0a4a5802444b73505ad211bf44。
- observer-independent-review.md：本機observer排序/數量/手機寬度。seams-mutation-review.md：issuer selector與關鍵原料限制的負向變異。

互審原文claude-review.md、claude-final-review.md、root-review-response.md。國巨與零壹未驗完研究只封存在research-review-only，沒有加入主稿模型或分數。check-content-seams完整複查找到投影PS缺25倍×20.73%=5.18倍橋接（閱讀稿有、投影漏）；下一輪需修投影，詳content-seams-full-review.md；不宣稱全runner通過或整體10/10。現場真人與跨帳號Artifact viewer未驗。

Podcast course-transfer-current.md已補R72日期與價格比較；EP57前向兩階段綁定fixture單測通過，見podcast-test.log。不代表已建立新一集。
