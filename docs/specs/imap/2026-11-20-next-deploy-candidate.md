# 產業地圖離線部署候選包（JC-93）

候選包已打好，離線驗證確認新版會採認永冠-KY 在基準日生效的下市公告。整包 SHA256 為 `1185d3fdcc27581c97f7ac44b45ba51314a2a899f102d158137ef5d1fec61afa`。
本人目前不用動手。維運核完封包與接收條件後，會用選項卡請本人決定是否部署。

## 封包身分與回退

SHA256 是檔案內容指紋。manifest 是逐檔路徑、大小與指紋清單。打包來源是主線 `a08f985ecc0e6804f4fd360342c4299da32de6f1`（JC-92），其歷史包含 `968123e648c455639fadaecc30a411d4dbf00726`（JC-91）。

| 項目 | JC-93 候選 | JC-84 比較包與回退目標 |
| --- | --- | --- |
| 來源 commit | `a08f985ecc0e6804f4fd360342c4299da32de6f1` | `33a720c6124cfe6d0f8cf52d2e3b2c4e169e5366` |
| tar SHA256 | `1185d3fdcc27581c97f7ac44b45ba51314a2a899f102d158137ef5d1fec61afa` | `c6095094c303c293b3cbd0862ac691198bba1b1aa6b257c6a9dbcc85dbff801f` |
| manifest SHA256 | `985e99192c4ef0e360d4f66f9f31f44feb0fa2ff1380926ba9011ae2bfd9fbf0` | `304313f4da31e4115cc6204e36fff2178c18aa2a96bd4a7ebc8ed627544771ee` |
| manifest 檔數 | 1,415 | 1,415 |
| tar 大小 | 21,944,320 bytes | 21,934,080 bytes |

`mainline-ledger/code.tar` 是本次地圖交接檔。tar 另含 manifest 及兩個相同的 npm symlink，共 1,418 個成員。唯讀探針 `scripts/imap/probe-universe-removal.mjs` 隨 JC-91、JC-92 保留在 repo，builder 的地圖封包收錄兩張票的執行程式修正。同行輸出的 `monitor/` 是獨立監看包。

保全根目錄為 `/home/chenkuichen/.local/share/jcv-imap-candidates-20261116/`。新包路徑為 `jc93-a08f985/mainline-ledger/code.tar`，工作樹輸出為 `.tmp/candidates/jc93-a08f985/`。保全區對 sandbox 唯讀，由 Assistant 代複製，副本的 SHA256 以本票 Proof 的保全讀回結果為準。

回退取同一保全根下的 `jc84-33a720c/mainline-ledger/code.tar`，SHA256 如表。依維運既有程序保留資料根、帳本與已安裝的財報沿用政策。回退會恢復舊包行為，遇到同一組 1589 資料時仍可能停在 C05。

## 離線總掃描與接收例外

打包沿用 [JC-84 做法](2026-11-19-next-deploy-candidate.md) 的三份固定輸入 `original-7322426.tar`、`c09/code.tar`、`old-ledger-51baaa55.tar`。以表內完整主線 commit 做 `--source-commit`，以 JC-84 的 tar 與完整 SHA256 做 `--comparison-tar` 和 `--comparison-tar-sha256`。Builder 收據為 `rebuild-receipt.json`。

以 JC-84 的 tar 為 `--baseline`，連續兩次執行 `python3 -B scripts/imap/preflight-candidate.py`。兩次均五段 PASS，涵蓋乾淨解包後的程式相依與帳本採用、政策綁定、封包驗證、repo 接收規則盤點、逐檔差集。兩次 `receipt.json` 和兩次 `rejects.txt` 各自通過 `cmp` 逐 byte 比對，`--verify-receipt` 也重算相符。

| 收據 | SHA256 |
| --- | --- |
| `preflight/receipt.json` 檔案 | `97d2ed433d8fa462ed7af31ad5737ce87a4068959052eb3af2bac4afe6438565` |
| `preflight/receipt.json` 內的自驗指紋 | `4f9b4424c2741cfdb407b6731d118f635610b1d4bf05d1abcff274caf8d8b82f` |
| `preflight/rejects.txt` 檔案 | `e950868752d474846dc7efea7f72a90074c7c988eac01bbd47e60fa950eb900c` |

新 `rejects.txt` 與 `jc84-33a720c/preflight/rejects.txt` 完全相同，共 27 條。新增 0、刪除 0，既有路徑的 SHA256 和分類變動均為 0。這份清單由 repo 的 `imap-admin` 算出，包含 2 條依賴精確 SHA 放行的祖先資料。正式接收仍由維運核對已安裝 helper 是否保留 JC-84 的 27 條例外。

## 逐檔差集

相較 JC-84 原包，新增 0、修改 4、刪除 0。下表含 manifest，`I/` 代表 `lecture/新手投資講座/industry-map/`。每檔前後 SHA 在 `audit/currentLedger-to-mainline.csv` 與總掃描收據第 5 段。

| 變動 | tar 內路徑 | 用途 |
| --- | --- | --- |
| 修改 | `bundle-manifest.json` | 更新來源 commit 和檔案指紋。 |
| 修改 | `I/pipeline/market-migrations.mjs` | 下市公告可用基準快照的簡稱或公司全名比對。有效區間納入基準日，優先沿用原本基準日之後的有效下市公告。 |
| 修改 | `I/pipeline/market-ingest.mjs` | 快照讀回承認同基準日的下市。若採用基準日公告，會跨已採信的公告分頁重算，確認挑的仍是同一筆。 |
| 修改 | `source-metadata/package.json` | 保存主線更新後的測試指令。執行用 `package.json` 與 npm 依賴 bytes 維持原包。 |

## 政策指紋與包內行為

新舊 tar 各解到獨立暫存目錄。比對 `pipeline/filing-carry-policy.mjs:11–16` 指定的 17 檔，全部 bytes 相同。另比對政策提案及六份量測相關檔案，並分別從解包結果呼叫 `filingPolicyBindings()`、`makeRule()` 及讀取 `measurementApprovalSha256`。兩包都得到以下值，所以已安裝政策的程式與提案綁定可沿用原指紋。

| 指紋 | 兩包相同的 SHA256 |
| --- | --- |
| filingPolicyBindings implementationSha256 | `c7c194e712be5064bf7dc94eb8babcce4165d7e92ee822fe0e60ed4af72beaae` |
| filingPolicyBindings proposalSha256 | `bb2177828c688bb9cc9b2a941121201f92e60b1fe86f56c21b3753f921b0f165` |
| A rule | `2e2b35cb9cc198747833fa401c99df2670f2ae9e89f3c0df9310187c52d356a6` |
| F rule | `abc9f802fba625c3485fcaaa50832713eaa6ed4e35f50279a485271d4f1bdd23` |
| G rule | `61c86f182030c2675770dea18b34a4071d9b9cbf66ea4b85e27376f959bb763d` |
| measurementApprovalSha256 | `42e60673a662f10da153a28bc6c14adcb793e57a73718731979e12536f69635e` |

兩包以相同的合成輸入執行包內 `admitOfficialMarket()`。2026-11-18 基準快照含 1589，2026-11-19 的公司清單缺 1589，證交所下市列為 `{DelistingDate: '115/11/18', Company: '永冠-KY', Code: '1589'}`。

- **JC-84** 重現 `G-DATA-03 / C05`，訊息為 `official universe removal lacks effective announcement`，影響代號為 1589。
- **JC-93** 接受唯一一筆 `1589 / delisting / 2026-11-18`，`verifyMigrationReceipt()` 驗證通過。把公告名稱改成基準快照的公司全名也通過。拿掉下市公告後仍會停在 C05。
- **帳本採用**執行 `release-bundle-adoption-probe.mjs`，合成的 c 鏈簽核與採用重試均 PASS。重試兩次後仍只有 1 筆採用、1 筆完成，沒有重複寫入。
- **解包完整性** 在探針結束後檢查兩個包根目錄的檔案與 symlink 集合及內容，全部與原 tar 相符。探針與合成資料寫在包根外。

收據位於 `proof/protected-bytes.json`、`proof/package-verification.log` 及 `proof/adoption-candidate.log`。另跑 `python3 -B scripts/imap/test-preflight-candidate.py` 8/8 通過、`npm run check:frozen` 105 檔通過。單檔測試使用候選 tar 裡既有的五個離線依賴，sandbox 未跑 `npm test` 或 `test:imap` 全套。

## 維運上線前後驗收

1. 上線前由維運讀回保全檔，核對兩個包的 tar／manifest SHA256、1,415 檔與差集。沿既有 JC-58 程序核對經實際路徑進入程式入口的正、負件。
2. 核對正式 helper 上的 27 條既有路徑與固定 SHA。若正式端另有拒收，先核對實際拒收的路徑和 SHA，確認真的需要才補精確例外。前置完成後用選項卡取得本人部署授權。
3. 部署後讀回自然排程的完整版私人收據，確認 1589 不再因找不到下市公告而停在 C05，且 `universe.removed` 以 2026-11-18 生效的下市事件列入 1589。再核網站是否跟上自然完整版發布。
4. 確認 2883 凱基金若仍缺新季資料，於現有政策期限 2026-12-03 內仍顯示「財報：上季（新季尚未公布）」。若已有新季資料則核新期別。6781 或 2327 在原期限後仍缺件時，屬獨立的財報檢查，應照既有政策判定。

上述正式接收、已安裝政策、自然完整版發布、網站讀回與回退均待維運驗證。本票實跑範圍到開發機離線打包及驗證。
