# R62 列印提詞與真實投影對照 gate

## 修改範圍

- 改 `check-runbook-slide-map.mjs`
- 新增 `lib/runbook-slide-evidence.mjs`
- 新增 `check-runbook-slide-map.test.mjs`

沒有修改主稿、列印generator、manifest、run-all或HTML。無新PDF／截圖。

## 實際驗證方式

使用parse5獨立解析現行列印HTML與classroom HTML，不import/call generator，也不以generator `--check`代替核對。

- 每個master section以標題找唯一列印段落，不用固定10段或11列。
- 每段都有非空第一句、參考節奏；參考時間與該section.time相符，不把它當硬停點。
- 每段列印頁數等於該section實際slide數量。
- 每頁pN必須存在、全表不重複、順序正確且同段連續；標題與classroom真實第N頁h2完全一致（只normalize空白）。
- 每頁提詞欄不得空白或「—／待補」；有story-keys的頁必須保留每個原key。
- 實際DOM中除lay-agenda導覽頁外，每一頁都有列印section落點。數量從DOM推得，沒有46頁固定門檻。

## 目前成品與測試

root補完14張無story-keys頁的fallback後重生列印版，本gate實跑PASS：46張投影、10段、45張內容頁全部逐頁有提詞。

`node check-runbook-slide-map.mjs`結果：`.tmp/course-r62-print/runbook-current-check.json`。

`node check-runbook-slide-map.test.mjs`：9個temp-filesystem fixture checks PASS，涵蓋动态2段/4頁、錯頁碼、錯標題、漏一段、漏一頁、漏opener、錯參考時間、空提詞、漏原story-key。fixture寫到專屬temp目錄後由fs讀回，finally只刪自身fixture。

結果：`.tmp/course-r62-print/runbook-mutations.json`。

## 對fallback的人工閱讀

逐一讀完45列提詞。先前14個「—」已消失；遊戲p2取到現行「你就是股民：買、賣、先看」而非過時點數規則；三張真K線有本人研究順序；W底有兩腳／頸線。沒有發現把別張slide的金融數字插進來。

可再改善但不冒充本gate已驗：p21–23三張事件頁目前提詞相同「新聞找到方向，價格檢查市場已經反映多少」，雖是各頁實際段落，對老師記憶不如兩例名稱＋數字有用；p46 fallback仍含完整market-observer URL及資料日說明，列印時較長。這些是內容取捨，gate只驗有可追溯落點及結構，不保證講師好背。時間表為參考，不驗講得完，也不替代現場彩排。
