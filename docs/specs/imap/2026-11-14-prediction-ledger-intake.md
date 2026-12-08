# 預測帳本每日收件與合併後讀回

收件工具會擋下內容指紋不符、schema 不合、秘密樣式、缺更正原件及同名不同 bytes，整批通過才追加事件。本人不用每天操作；P4 值班者接維運匯出、開一般 PR，再用合併 commit 從 GitHub 讀回，留下通過收據才算備份成功。

本工具承接 [維運交接單](../../../migration/p4-release-readiness.md#預測帳本imap-ledger) 的「收什麼／怎麼收／怎樣算備份成功」，不改 runtime 事件格式，不安裝排程、不連正式機、不自動 commit／push，也不代替 O1 的來源穩定性檢查。SHA256 是檔案 bytes 的內容指紋；schema 是資料必備欄位與型別的規則。測試只用合成資料與本機 git，尚未證明正式每日匯出或真正 GitHub 備份。

## 匯出包與清單合約

O1 先在 writer 空檔唯讀複製，確認複製前後集合與 hash 相同；集合變動就重試，不移除 `.writer`。交付目錄不得包含秘密、憑證、symlink 或特殊檔。P4 不把遠端原件掛進工作樹，也不修改來源。

事件相對路徑為 `<kind>/<內容SHA256>.json`，kind 包含 `adoption`、`adoption-intent`、`adoption-link`、`prediction`、`reconciliation`、`coverage`、`daily`、`failure`、`snapshot`、`outbox-completed`、`measurement`。保留完整原始 bytes，包含空白與換行，不重新 serialize JSON。清單是 UTF-8 JSON，例如：

```json
{
  "schema": "imap.ledger-export/v1",
  "date": "2026-11-14",
  "files": [
    {
      "path": "failure/<64位內容SHA256>.json",
      "sha256": "<同一個64位內容SHA256>",
      "bytes": 152
    }
  ]
}
```

範例 SHA 與 bytes 是格式說明，實際值必須重算。清單可放目錄外，或用 `--manifest` 指向匯出目錄內的清單；該清單本身不計事件數。每個未排除的檔案必須恰有一筆清單；多檔、漏檔、重複 path 都拒收。`.writer` 與點開頭暫存檔不收、不計數；`.env` 等秘密檔名優先拒收，不能藉暫存排除藏進匯出包。

輔助原件也要保全，使用下表的**匯出包路徑**；只換封裝檔名，原件 bytes 不改，並在清單每筆加上 `sourcePath`。因為 `ledger-adoptions` 的舊檔名是採用 key、module failure 是可變檔名，未必等於內容 SHA，所以不能直接當內容指紋。每版按內容 SHA 追加，歷史不覆寫。

| 原始來源 | 匯出包／收件目的的相對路徑 | sourcePath |
| --- | --- | --- |
| `runs/ledger-adoptions/<原採用key>.json` | `runs/ledger-adoptions/<內容SHA>.json` | 原始相對路徑 |
| `runs/ledger-failures/<原SHA>.json` | `runs/ledger-failures/<內容SHA>.json` | 原始相對路徑 |
| `runs/ledger-module-failure.json` | `runs/ledger-module-failure/<內容SHA>.json` | `runs/ledger-module-failure.json` |

`prediction`／`reconciliation` 沿用 `industry-map/schema/*-v1.schema.json`；daily 與其餘種類目前沒有獨立 schema，工具的 `ledger/intake-contracts.mjs` 依現有 producer 建立收件 envelope schema，核對必備欄位、型別、日期、狀態等，不更改事件。`measurement` 保留 producer 的 `{sha256, bytes}`，另驗內嵌批准原文的 SHA；舊版 `adoption` 沒有 A 類資格欄位仍可收件，缺欄不補值、不改寫成有資格。更正的 `supersedes` 必須指向同種類、同一預測或採用的既有事件，可在本批或已收歷史。秘密掃描先檢查原始 bytes 的 JSON 字串，再核解析後資料，包含重複欄位中被遮住的值、Unicode 逸出欄名、內嵌 JSON 及 URL 編碼；拒收收據只留固定原因碼，不回顯可疑值。這是樣式防線，不能保證識別所有未知秘密，來源仍須確保只交非秘密資料。

## 每日步驟

1. **收件。** P4 在本任務的獨立工作樹保存 O1 匯出與原始清單，例如 `.tmp/imap-ledger-export/2026-11-14/`。先核日期、來源、O1 匯出穩定性收據與非秘密聲明；資料不完整就退回 O1。不要改原始清單或原件去湊 hash。
2. **跑 intake。** 下列路徑是操作範例；收據檔名每次唯一，既有收據不覆寫。

   ```sh
   node lecture/新手投資講座/industry-map/ledger/intake.mjs \
     --export .tmp/imap-ledger-export/2026-11-14/events \
     --manifest .tmp/imap-ledger-export/2026-11-14/manifest.json \
     --dest docs/data/imap-prediction-ledger \
     --receipt docs/data/imap-prediction-ledger-receipts/2026-11-14-intake.json
   ```

   exit 0 且 `status=accepted` 才可提交。收據記台北收件日期、匯出日期、事件件數／bytes、原始清單 SHA、清單來源路徑、新增／已存在／拒收數與原因，以及目的目錄完整事件清單。任何驗證不合，一件事件都不新增；一般寫入錯誤會撤回本批新增。既有事件絕不覆寫。同一包重跑會得到新增 0、已存在為該批件數；仍產出新收據。

   **空批次。** 當天沒有新事件、匯出清單 `files: []` 且匯出目錄也沒有事件時，收件仍產出 `status: "accepted"`、`added: 0`、`existing: 0`、`rejected: 0`、`eventCount: 0`、`bytes: 0`、`files: []`、`reasons: []` 的收據。`inventory` 保留目的目錄既有事件；沒有歷史事件才是空陣列。這表示已確認當天沒有新件，`backupSuccessful` 仍為 `false`；保存本次收據供值班核對後就結束，**空批次不開 PR、不跑讀回**，也不宣稱當天新增備份成功。不要只憑 `added: 0` 判斷空批次，因為非空包重跑也可能新增 0 件，須看匯出清單 `files` 是否為空。
3. **開一般 PR。** 核對 diff 只含新事件、收據及必要清單；把 O1 原始 manifest 一併保存在收據旁的唯一檔名（例如 `2026-11-14-export-manifest.json`），方便重算收據中的清單 SHA。不要把 `.tmp` 匯出、秘密、writer 或其他未提交修改帶上。沿既有 Herdr／CI／review 程序提交；工具不替人做 git 操作。此時 `receivingCommit`、`remote` 留空，`backupSuccessful=false`，因為收到或本機提交不代表已備份。
4. **合併後讀回。** 在一般開發／值班環境，用既有 `gh` 登入私人 repo；不要在正式機加 GitHub 憑證。完整 commit SHA 必須是 GitHub 已合併的版本，不能給 `HEAD`、分支名或短 SHA。

   ```sh
   node lecture/新手投資講座/industry-map/ledger/readback.mjs \
     --receipt docs/data/imap-prediction-ledger-receipts/2026-11-14-intake.json \
     --repo qw2811569/jcv-courses \
     --commit <完整合併commitSHA> \
     --directory docs/data/imap-prediction-ledger \
     --output docs/data/imap-prediction-ledger-receipts/2026-11-14-readback.json
   ```

   指令先確認 repo 為 private，再依 commit 取得 tree 與原始 blob；不使用工作樹、branch 最新內容或本機 commit 冒充遠端。截斷 tree、缺件、多件、symlink、hash／bytes／schema／更正引用不合都失敗。檢查包含 intake 時已有的歷史，不能只驗新增檔而漏掉舊事件被刪。目的目錄只容許事件與 `README.md`；收據放目錄外。tree 必須包含與 `--directory` 完全相同路徑的目錄項目，而且收據 `inventory` 至少有一件事件；只有 `README.md` 不算事件，零件對零件也不能通過。

   exit 0、`status=passed`、`transport=github`、`backupSuccessful=true` 必須同時成立，才算該批備份成功。讀回收據綁 intake 收據 SHA、匯出清單 SHA、完整接收 commit、repo／遠端目錄與實際驗回件數／bytes。再沿一般 PR 保存讀回收據；事件不因這一步再改。請針對收件時的精確合併 commit 讀回，較晚 commit 若多了其他批次，完整清單比較會拒絕。

沒有指定 `--receipt`／`--output` 時，預設在 `.tmp/imap-ledger-receipts/{intake,readback}/<唯一ID>.json`；這只適合試跑，值班必須明確指定私人 repo 的收據落點。拒收也保存收據；如果連收據路徑都不能寫，stdout 與非零 exit 是最後證據，不得視為成功。

## 失敗處理與限制

- `destination_conflict`：保留舊事件和本批匯出，立即列異常；不要覆寫、刪除或改名舊歷史來通過。先查哪一側被改。
- `sha_mismatch`／`bytes_mismatch`／`manifest_set_mismatch`：請 O1 從穩定來源重新匯出；不要修清單指紋掩蓋不一致。
- `schema_invalid`／`supersedes_missing`／`supersedes_invalid`：補齊原件或回報產生端；需要改事件格式就另案處理。更正引用的是內容 SHA，不是 prediction ID。
- `secret_pattern`：整包隔離，不 commit、不貼內容到聊天或外部 AI；由 O1 重新交付非秘密原件。收據只寫原因碼／清單序號。
- `intake_busy`：另一收件者持有目的目錄旁的 `.intake-lock`。等它正常結束；不自動搶鎖或刪鎖。異常中斷須先由值班確認沒有存活 writer，核對本批與歷史後才處理本工具的鎖，絕不碰 runtime `.writer`。
- `readback_directory_missing`：指定 commit 的 tree 沒有該目錄項目；本機 fixture 的 `ls-tree` 失敗也用此碼。先確認完整合併 commit 與 `--directory`，核對事件是否真的已提交到該版本，再用新收據重試；不要建立空目錄或只補 README 來湊備份成功。
- `readback_empty_inventory`：收件收據的 `inventory` 為 0 件，即使目錄存在、只有 README 也失敗。空批次應在收件後結束，不開 PR、不跑讀回；若原應有事件，請查明匯出／收件缺件並重新收件，不手改收據。以上兩碼皆回傳 `status: "failed"`、`backupSuccessful: false`，CLI exit 1；目錄與清單同時為空時，先回報目錄不存在。
- 讀回失敗／`backupSuccessful=false`：當日仍算未備份，保留來源與失敗收據，確認 merge commit、網路、`gh` 權限或內容異常後重試，不能拿本機 commit 代替。
- 一般例外會回滾本批新增，但跨多個檔案的突然斷電／SIGKILL 不是資料庫交易。這類中斷後先核對來源與目的，再重跑同一批去重；不刪歷史，不能僅依中斷前的訊息稱已收妥。工具使用記憶體核全批；正式 snapshot 大量成長時的記憶體、GitHub API 大檔與 tree 截斷限制需值班量測，超限失敗不放寬檢查。

## 離線驗證

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map/ledger/intake.test.mjs
```

此檔已被既有 `npm run test:imap` 的 glob 納入。測試使用本機臨時 git repo 的精確 commit，透過 `--fixture-repo` 取代 `--repo`；讀回收據固定 `transport=local-git-fixture`、`backupSuccessful=false`。GitHub 下載程式存在，但本任務不呼叫 GitHub、不連 VM、不讀 `.env` 或 FinMind 憑證。完整主機檢查交 Assistant 執行 `npm test`、`npm run check:frozen`、`npm run test:imap`；sandbox 不跑這些全套。未證明正式收件、GitHub 下載、排程、每日人力承接或乾淨主機復原。
