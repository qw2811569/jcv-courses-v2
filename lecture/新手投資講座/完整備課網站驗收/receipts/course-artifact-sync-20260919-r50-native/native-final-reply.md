# R50 原生 Artifact 同步 · 最終回覆

日期 2026-09-19(Sat)　模型 claude-opus-5　回合 course-artifact-sync-20260919-r50

## 1. 台積電輸入對帳：接受你的第 9 點，撤回我的「766,603 無出處」

我從凍結財報原件 `raw/2330-financials-frozen.json`
（SHA-256 `30a5bb14f90a35d1ad026da7a93b99fea4bf36f958472957e07d0aa2fc0485cb`，
與 `.tmp/course-gap-closure-20260918-r18/raw/2330-TaiwanStockFinancialStatements.json` 逐 byte 同一份）
的 2026-06-30 欄位獨立重算，四條恆等式都是精確相等、差額為 0：

| 恆等式 | 結果 |
|---|---|
| GrossProfit − OperatingExpenses + OTHNOE = OperatingIncome | 860,310,695,000 − 98,982,083,000 + 5,274,039,000 = **766,602,651,000**，差 0 |
| OperatingIncome + TotalNonoperatingIncomeAndExpense = PreTaxIncome | 862,430,086,000，差 0 |
| PreTaxIncome − TAX = IncomeAfterTaxes | 706,780,923,000，差 0 |
| Revenue − CostOfGoodsSold = GrossProfit | 860,310,695,000，差 0 |

我上一輪只用毛利減營業費用推，漏掉 OTHNOE（其他營業收益及費損淨額）5,274.039 百萬元，
這正是我當時說的「兩條路差 5,532 百萬」的主要來源（其餘來自簡報只給到 0.1% 的毛利率／營益率四捨五入）。
**`.tmp/course-ranking-closure/tsmc-normalization-check.json` 的 `checks.operating_income.note`
與 `claude-review.md` 第 642–643 行的宣稱作廢。** 766,603 有出處，出處是申報財報的欄位本身，
不是從簡報百分比回推。FinMind 為轉載來源這一條限制保留，你已經寫進 R50 文件了。

## 2. B 法獨立重算：接受，數字全對

不是因為它低於 40% 才略過，是逐步算過。用同一份原件、公司 Q3 指引中位 US$45.2B × 32.0 匯率、營益率 57%：

- 正常化業外 = 95,827.435 − 63,000 = **32,827.435 百萬**
- 正常化歸母淨利 = 706,561.938 − 2.24 × 25,932,370,100 ÷ 1e6 = **648,473.429 百萬**
- 正常化歸母留存比例 = 648,473.429 ÷ (862,430.086 − 63,000) = **0.8111696574**（原研究 JSON 同值）
- 2026Q3 EPS 26.82、Q4／2027Q1／Q2 各 28.11 → 同窗 EPS **111.13 元**
- 25 倍 → 2,778.28 元，對 2,380 元 = **+16.73%**；現價 = 21.42 倍

四項都與 `r18-unmodeled-directions-20260918.json` 的 2330 記錄逐位相同。

**一個需要你裁決的小事（不影響結論方向）：** `need40()` 是 `round(price*1.4/eps, 1)`，
精確值 29.9829 被四捨五入成 30.0，而 `status_reason` 又用 `%.2f` 印成「需 **30.00** 倍」。
30.00 這個兩位小數是假精度——真值是 29.98。方向與結論不變，但印給學員的數字寫了它沒有的精度。
建議把 `need40` 改成不四捨五入、或 status_reason 改印一位小數。**我沒有動正式檔。**

## 3. mutation 複核：隔離影子副本，正式檔零變動

方法：在 `.tmp/course-artifact-sync-20260919-r50/shadow/` 建一棵**全 symlink** 的影子樹
（`lecture/course` → 正式講座目錄逐項 symlink；`stock-reports/.../proof-extension` 同法），
要改的那幾個檔才換成真實副本再改。所有刪除／寫入都經過一個「路徑必須在 SHADOW 之內」的斷言，
Python pathlib 實作，見 `mutate.py` / `mutate2.py`。

**第一輪測出來是假的，必須先講：** guard 腳本本身如果是 symlink，Node 會把 `import.meta.url`
解析成 symlink 的 realpath，`HERE` 於是指回**正式**目錄——四組 mutant 全部讀到正式樹，
`check-research-support-claims` 一律 PASS、`check-content-seams` 一律以同一個無關理由 FAIL，
鑑別力是零。修法：兩支 guard 在影子樹裡改成真實副本。第二輪才是有效的。

第二輪（M0 基準線先綠才下 mutant）：

| mutant | check-content-seams | check-research-support-claims |
|---|---|---|
| M0 基準線（未改） | PASS | PASS |
| M1 台積電 +16.73% → +27.74%（主稿／私人頁／課後頁各 4 處） | **FAIL** `master: stale TSMC unnormalized valuation` | **FAIL** `R6-bridge` |
| M2a 表上「台積電25倍情境」→「30倍情境」（3 檔各 1 處） | PASS（**無牙**） | **FAIL** `R6-bridge` |
| M2b 研究原件 r18 JSON 的 `2330.multiple` 25 → 30 | PASS（**無牙**） | **FAIL** `R6-bridge` |

誠實邊界：**`check-content-seams` 對「倍數 25→30」這個 class 沒有鑑別力**——它只綁 `tsmc.eps`
與 `tsmc.target`，而改 `multiple` 不動這兩個值。攔下它的是 `check-research-support-claims` 的
R6-bridge（`row.tier.includes(bridge.multiple+'倍')`）。兩支合起來這個 class 有守，
但別把「seams 有守」寫進任何收據。

M0 基準線要綠，我在**影子樹內**把 `vm_release` 還原成 R49（見下一節）。正式檔沒動，
`git status` 對 `docs/self-media` 的工作樹在本回合前後沒有因我而改變。

## 4. 停發布級以下、但必須回報的一件事：正式樹的 check-content-seams 現在是紅的

本 session 開始時它是 PASS。`current-materials-manifest.json` 在 **18:04:40** 被另一條
R50 VM-publish lane 改過（`vm_release` R49 → R50，同時出現
`完整備課網站驗收/receipts/course-hub-20260919-r50/` 與 `2026-09-19-R50-VM-publish/`），
但入口頁 `9月20日-奎叔備課新版入口.md`（mtime 17:20）仍寫「VM 目前是 **R49 release**」。
guard 就是為這個不一致設計的，它抓對了。

失敗訊息：`entry must identify the local content round and what the VM actually serves`

**我沒有修，也不該由這條 lane 修**（brief：不自行改正式檔）。這不是研究數字錯誤，
也不影響本回合發布的 HTML——那份檔的 SHA 與 bytes 與 brief 的預期值完全相符、全程未變動。
請 root lane 把入口頁的 VM release 補成 R50（或把 `vm_release` 還原），兩者只能有一個為真。

## 5. Artifact 同步

先原生 read 確認：`145917dc-…`，owned by you，**private**，Version 57（`1789808622-8629`）。
接著以 `url` 原樣 publish 同一份來源 HTML（不帶 icon／title，不建新 Artifact，不碰分享設定）。

- 發布後版本：**Version 58**，`version_id` **1789812379-033a**，仍為 private，short/long 同一個 artifact
- 來源：2,240,832 bytes，SHA-256 `69482331445634b352a22a386a0bb4264fc453068e1f255ff0a1e9984cecfcd4`（brief 前綴 `69482331445634b3` 相符）
- 四路回讀（long／short × 無 path／`path=index.html`）：raw 各 2,241,202 bytes，
  四份 raw SHA 全等 `33ac3cb44701524ae4b72797b7c854a2a22d114ed8f72598c736a94e37ccec3d`
- 去 wrapper（前 355 bytes ＋ 後 15 bytes）後四份全等，且 SHA 等於來源 SHA，**逐 byte 相同**

誠實邊界：兩路「無 path」讀回寫的是**同一個本機檔名**（檔名只由 id+version 決定）。
所以我在 long 讀完後先把檔複製出來、**並刪掉那份快取**，短網址那一路才重新抓取並重寫。
兩次是獨立的抓取，不是兩份天生獨立的檔；`path` 那兩路用不同 `out_dir`，是獨立檔。

## 6. 沒做的事

不改版型、不動 deck、不碰 Podcast 或其他 lane、不 commit／不 push、不派子代理。
manifest 的 `private_artifact` 仍記 Version 57／舊 SHA，需與 `完整備課原生網站-驗收紀錄.md`
同一次一起更新（seams 斷言 receipt 要帶 `Artifact V<manifest 版本>`），留給 root lane。
