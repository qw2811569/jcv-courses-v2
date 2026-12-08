# 產業地圖離線部署候選包（JC-96）

候選包已打好並存進保全區。離線重播確認，櫃買收盤下載卡住後會再試，4562 穎漢除權日的收盤也能用官方表查驗。整包 SHA256 為 `a4e37f46602fff233f9ceae7db9175cb7179c275119b8eefeecf883b3b8acb4b`。
本人目前不用動手。維運核完封包與接收條件後，會用選項卡請本人決定是否部署。

## 封包身分與回退

SHA256 是檔案內容指紋。manifest 列出封包內的檔案路徑、大小和內容指紋。打包用主線 `bc52a60090878faab23e60632e8a429f38e628d4`（JC-95），其歷史包含 JC-94 的 `c8a405c5cb9e2b0391846202e20fb15d5e2d89b7`。

| 項目 | JC-96 候選 | JC-93 現役包與回退目標 |
| --- | --- | --- |
| 來源 commit | `bc52a60090878faab23e60632e8a429f38e628d4` | `a08f985ecc0e6804f4fd360342c4299da32de6f1` |
| tar SHA256 | `a4e37f46602fff233f9ceae7db9175cb7179c275119b8eefeecf883b3b8acb4b` | `1185d3fdcc27581c97f7ac44b45ba51314a2a899f102d158137ef5d1fec61afa` |
| manifest SHA256 | `9160071283636671b78c2807c12986011c4f9ac8a8832d3ad5289abfa3b51bc9` | `985e99192c4ef0e360d4f66f9f31f44feb0fa2ff1380926ba9011ae2bfd9fbf0` |
| manifest 檔數 | 1,416 | 1,415 |
| tar 成員數（含 manifest ＋兩個 npm symlink） | 1,419 | 1,418 |
| tar 大小（bytes） | 21,954,560 | 21,944,320 |

保全根目錄為 `/home/chenkuichen/.local/share/jcv-imap-candidates-20261116/`。候選是 `jc96-bc52a60/mainline-ledger/code.tar`。若需回退，沿維運既有程序使用同一保全根下的 `jc93-a08f985/mainline-ledger/code.tar`，先核對表內的 `1185d3fd` 完整指紋，再保留原本的資料根、帳本和已安裝的財報沿用政策。回退後仍可能遇到本次重現的兩種停更。

打包沿用 [JC-93 的固定輸入](2026-11-20-next-deploy-candidate.md) `original-7322426.tar`、`c09/code.tar` 和 `old-ledger-51baaa55.tar`。比較包為上表的 JC-93 tar。Assistant 將工作樹 `.tmp/candidates/jc96-bc52a60/` 代存，工作樹與保全區再次比對 `mainline-ledger/`、`monitor/`、`audit/`、`preflight/`、`proof/` 和 `rebuild-receipt.json`，共 2,375 個檔案逐 byte 相同。`monitor/program.tar` 是獨立監看包，SHA256 為 `ba3d34a3da3d2207c34b8fa49baad361825e95f547a84782a998d146dca7e45c`，共有 564 個列入檔案。

## 總掃描與接收例外

工作樹副本以 `python3 -B scripts/imap/preflight-candidate.py` 跑兩次，Assistant 再用保全副本跑兩次，皆以 `jc93-a08f985/mainline-ledger/code.tar` 為 `--baseline`。四次都通過五段檢查，涵蓋乾淨解包的程式相依與帳本採用、政策綁定、封包驗證、repo 端接收規則掃描和逐檔差集。兩套副本的 `receipt.json` 和 `rejects.txt` 各自對照皆逐 byte 相同，`--verify-receipt` 重算相符。

| 收據 | SHA256 |
| --- | --- |
| `preflight/receipt.json` 檔案 | `377012416f8fecc3d84c13088f6a84902f38efe769d6b4cb699a68e43a826995` |
| `preflight/receipt.json` 內的自驗指紋 | `d167ec3ec2fa912f58a4cb29177b043b9a5be661a8dcf09d501cff6994bd7ed5` |
| `preflight/rejects.txt` 檔案 | `e950868752d474846dc7efea7f72a90074c7c988eac01bbd47e60fa950eb900c` |

`rejects.txt` 和 JC-93 已放行的 27 條逐 byte 相同。新增 0 條、移除 0 條，路徑、SHA256 和分類均相同。新增執行檔 `lecture/新手投資講座/industry-map/pipeline/ex-rights.mjs` 的 SHA256 為 `423aae165e8e90b2df0bfc8e9424672d01f0d8b737fb2125a2e5f7bd669b9935`。它未列入 `rejects.txt`，且 `market-ingest.mjs` 直接匯入它來取得與驗證官方除權息表，封包須包含這個檔案。這份清單由 repo 的 `imap-admin` 規則算出，正式接收 helper 的結果待維運核對。

## 逐檔差集

與 JC-93 tar 相比，新增 1、修改 5、刪除 0。下表含 manifest，`I/` 代表 `lecture/新手投資講座/industry-map/`。各檔的前後指紋在 `audit/currentLedger-to-mainline.csv` 與總掃描收據第 5 段。

| 變動 | tar 內路徑 | 用途 |
| --- | --- | --- |
| 新增 | `I/pipeline/ex-rights.mjs` | 讀取上市、上櫃官方除權息表，核對當日收盤與漲跌停區間，並讀回除權息證明。 |
| 修改 | `bundle-manifest.json` | 記錄新來源 commit、檔數和逐檔指紋。 |
| 修改 | `I/pipeline/early-market.mjs` | 官方 GET 每次嘗試分別計時，送出至讀完成功回應每次最多 45 秒。 |
| 修改 | `I/pipeline/market-ingest.mjs` | 為缺價格例外的股票查驗除權息表，將 `price-exception` 事件和官方原件寫入新的市場收據。 |
| 修改 | `I/pipeline/run-lock.mjs` | 用本輪持鎖期間新增的嘗試收據辨認重跑模式，讓歷史回放維持只讀。 |
| 修改 | `I/pipeline/stop-checks.mjs` | 讓停更收據識別價格例外未通過、除權息收據無效及證明重複。 |

## 政策與包內行為驗證

從新舊 tar 各自解包，逐 byte 比對 `pipeline/filing-carry-policy.mjs` 綁定的 17 檔，並加比政策提案與六份帳本量測檔案。`filingPolicyBindings()`、`makeRule()` 與 `measurementApprovalSha256` 也分別從各自解包目錄求值。兩包均得到下列指紋。

| 指紋 | 兩包相同的 SHA256 |
| --- | --- |
| `implementationSha256` | `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae` |
| `proposalSha256` | `bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165` |
| A rule | `2e2b35cb9cc198747833fa401c99df2670f2ae9e89f3c0df9310187c52d356a6` |
| F rule | `abc9f802fba625c3485fcaaa50832713eaa6ed4e35f50279a485271d4f1bdd23` |
| G rule | `61c86f182030c2675770dea18b34a4071d9b9cbf66ea4b85e27376f959bb763d` |
| `measurementApprovalSha256` | `42e60673a662f10da153a28bc6c14adcb793e57a73718731979e12536f69635e` |

- **櫃買下載**。用假計時器讓第一次回應的資料一直讀不到，第二次回傳可讀資料。同一組輸入在 JC-93 模擬到第 35 秒只試一次，重現 S3 的 `G-CAL-01 / SOURCE_RESPONSE_BODY_UNAVAILABLE`。JC-96 在模擬第 45 秒結束第一次嘗試，第 46 秒用第二次嘗試取回原始資料，存入的 bytes 與回應相符。
- **4562 進入完整版**。兩包都用 `test/fixtures/jc95/` 的 2026-11-20 官方除權表和收盤摘錄。前收 25.65 元、當日收 22.80 元，日漲跌為 -11.11%。JC-93 重現 S4 的 `G-DATA-05`。JC-96 核對當日收盤等於官方跌停價，產生 `price-exception`（`basis: ex-rights`），從已保存的官方原件重新驗證通過。
- **c 鏈帳本採用**。`release-bundle-adoption-probe.mjs` 在候選包以合成資料驗證 `2026-10-09-c`，簽核、收據與重試都通過，重跑後仍只有一筆採用和一筆完成紀錄。
- **1589 下市**。2026-11-18 合成基準快照含 1589，2026-11-19 公司清單缺 1589。TWSE 事件列 `{DelistingDate: '115/11/18', Company: '永冠-KY', Code: '1589'}` 產生唯一一筆 2026-11-18 生效的下市事件，重讀證明也通過。拿掉公告仍會停在 `G-DATA-03 / C05`。

執行程式和依賴從各自的 tar 載入，外部輸入只用合成傳輸與上述 fixture，測試輸出留在獨立暫存目錄。跑完比對兩個解包目錄的檔案、symlink 與原 tar 完全相同。細節在保全區 `proof/` 的 `protected-bytes.json`、`retry-*.log`、`ex-rights-*.log`、`adoption-candidate.log` 及 `universe-candidate.log`。`npm run check:frozen` 核對 105 個凍結檔案通過。

## 維運上線前後驗收

1. **上線前**由維運讀回保全區，核對候選與回退的 tar、manifest 指紋、檔數和逐檔差集。沿 JC-58 既有程序驗證這一個候選包實際路徑上的程式入口正、負件。核對正式 helper 對既有 27 條例外的支援。正式端若額外拒收，先核實拒收路徑和檔案指紋，再補必要的精確例外。完成後用選項卡取得本人部署授權。
2. **上線後**讀回自然排程的完整版收據與網站，確認當天成功發布，S3 沒有 `SOURCE_RESPONSE_BODY_UNAVAILABLE`，並在有官方證明的除權息案例確認日漲跌即使以前收算超過 10%，也能通過 S4。確認 1589 的移除仍有 2026-11-18 生效的下市事件可查。
3. **財報與帳本**。2883 凱基金在仍缺新季財報時，到 2026-12-03 仍標「財報：上季（新季尚未公布）」。6781 和 2327 都用 2026Q3，帳本收據顯示 `adoptionRetryFailed=false`。

正式接收、部署、回退演練、排程發布和網站讀回均待維運驗證。本票完成開發機離線打包與保全讀回。
