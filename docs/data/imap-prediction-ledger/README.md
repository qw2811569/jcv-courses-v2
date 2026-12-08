# 預測帳本匯出備份

這裡保存正式預測帳本的每日匯出事件、原始清單及 P4 收件收據，供私人 GitHub 備份與日後核對。
本人不用動手；Assistant 每天開小任務收件、送 PR，合併後再下載驗證。

事件是內部量測正本，只能進私人 `qw2811569/jcv-courses`，不送外部 AI。本目錄不在 `migration/p4-release-readiness.md` §2 的公開清單，也不加入網站或發布封包。只完成本機收件或 commit，還不能稱為 GitHub 備份成功。更正只能新增帶 `supersedes` 引用的事件，保留原件。

## 每日收件

維運每天 00:15 匯出，開發機既有排程於 00:40 唯讀拉到收件匣；這兩項排程由維運管理，本工具不連正式機、不啟停服務，也不動收件匣。

Assistant 在當日小任務的獨立工作樹執行：

```bash
node scripts/imap/ledger-export-intake.mjs \
  --inbox /home/chenkuichen/.local/share/jcv-imap-ledger-inbox
```

也可以把 `--inbox` 指到單一 `batch-…` 目錄；`--dest` 可指定隔離目的地，預設為本工作樹的 `docs/data/imap-prediction-ledger/`。全收模式依批次原名排序，逐批核對；前批已收後若後批失敗，保留前批成果，修正來源問題後可安全重跑。已收批次仍核對原 bytes，沒有變更就回傳 `already_received`，不重寫收據。

工具會核對原始 manifest 的 SHA256（內容指紋）與維運收據、每檔 bytes（檔案大小）及內容指紋、檔名與內容一致、既有事件 schema（資料格式）及更正鏈。只收 readiness 列的事件及三種 `runs/` 故障收據；拒絕額外檔案、`.writer`、點開頭項目、符號連結及秘密樣式。原始 JSON bytes 與解析後字串都掃描，避免重複欄位藏住秘密。任一檔不合格就整批拒收，錯誤只印安全代碼，不印來源內容或路徑。

- `events/<種類>/<內容SHA256>.json`：保留原始 bytes，舊檔絕不覆寫。同名不同 bytes 整批拒收。
- `manifests/<批次原名>.json`：保留維運匯出的原始清單，供重新核對 manifest SHA。
- `receipts/<批次原名>.json`：記收件日期、批次名、事件數、bytes、manifest SHA、維運收據 SHA、目的地清單與清單 SHA。空批仍各留一份收據，不建立空事件檔。

既有 `readRecords`／投影 CLI 也能從本目錄讀取 `events/`；仍支援舊的平鋪事件目錄，同一內容指紋只讀一次。這項相容只改讀取端，不改帳本 writer 的落點或行為。

寫入前先核完整批次與舊資料，寫入時用排他鎖及只建立新檔的模式。追加與錯誤撤回期間，也持有既有投影會辨識的 `.writer` 鎖，所以投影不會接受半批事件；來源批次含 `.writer` 仍直接拒收。寫入錯誤若能正常撤回，會移除本輪新增檔並釋放鎖；撤回本身失敗時保留兩把鎖，阻擋投影及後續收件。斷電或程序被強制終止也可能留下鎖或部分新檔，應保留現場並由 Assistant 核對處理，不自動刪鎖或清理事件。

確認 CLI 成功、核收據後，只 commit 當日新增事件、清單及收據，沿 Herdr 分支／PR 與檢查程序合併。不改 ledger 寫入邏輯、研究原件、維運排程或公開清單。舊的[通用收件說明](../../specs/imap/2026-11-14-prediction-ledger-intake.md)適用平鋪匯出；本頁的批次入口處理維運收件匣的 `manifest.json`、`receipt.json`、`events/` 格式，收據與清單採本頁所列位置。

## 合併後從 GitHub 讀回

Assistant 在已更新到合併 commit、資料與該 commit 相同的工作樹執行以下命令。`<合併commit完整SHA>` 必須是完整的 40 字元 commit SHA；需要既有 `gh` 私人 repo 讀取權限，工具不取得或輸出秘密。

```bash
node scripts/imap/ledger-export-intake.mjs \
  --readback <合併commit完整SHA> \
  --output .tmp/imap-ledger-readback.json
```

此模式會確認 GitHub repo 為 private，直接經 GitHub API 下載指定 commit 的收據、清單與事件，核 Git blob、逐檔 SHA256、件數、bytes、更正鏈與目的地清單 SHA，並與本機預期的完整集合逐檔比較。任何缺檔、多檔、內容改變或收據不一致都失敗，不會退回讀本機 Git 物件。包含零事件批次的收據也要一致；只有全部通過才輸出 `transport=github`、`backupSuccessful=true` 及遠端 commit／位置。

讀回結果放在指定的工作證據檔，不回寫舊收件收據，避免為記自己的 commit 造成循環。由 Assistant 把讀回結果附到當日任務的 proof；輸出檔已存在時拒絕覆寫，改用新的檔名。測試用 mock 只會標成 `mock-github-api`，不算實際備份成功。

## 離線驗證

```bash
node --test --test-isolation=none \
  lecture/新手投資講座/industry-map/test/ledger-export-intake.test.mjs
node --test --test-isolation=none \
  lecture/新手投資講座/industry-map/test/ledger-export-cli.test.mjs
```

合成樣本只放 `test/fixtures/imap-ledger-export/`。本測試涵蓋一事件、空批、冪等、損壞 SHA／bytes／schema、更正鏈、衝突、隱藏項目、秘密樣式、寫入撤回及 mock GitHub 讀回；真實 GitHub 讀回及乾淨主機還原須另留實測收據。

命令列測試以假的 `gh` 回傳合成樣本，並設定 `IMAP_READBACK_MOCK_GITHUB_API=1`，讓輸出維持 `transport=mock-github-api`、`backupSuccessful=false`；此標記不提供資料，也不略過驗證。測試另核對絕對 symlink 入口的錯參數拒收；`--help` 沿用既有的 `invalid_arguments` 回應。
