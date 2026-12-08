# 課程地圖離線收件檢查

12 月地圖到件時，P4 用這支指令先在本機比對檔案和收據，分成課堂版和受保護站台版兩種，結果不能互相代用。本人現在不用動手；工具只回答「離線比對是否相符」，核准和簽收仍由相應 owner 回原處查。

- 課堂版：12/19 上課要用的 P5 新地圖檔。看的是出檔日、12/11 收盤資料截止、P5 研究版本、來源包、當月重產收據，以及這些是否對回本件成品的逐檔雜湊（SHA256，檔案指紋）。
- 受保護站台版：要接到正式 `/industry-map/` 的快照。看的是批准收據、快照身分，以及逐檔雜湊是否剛好對上 `site-config.json` 的 `map.files`。

本工具不做的事：不重做 P5 RS-71，不把 9/29 產生鏈修復當 12 月交件，不改 `site-install.json` 的 `mapRoot`，不新增路由，不連網，不查價，不產生 QR，不發布，不寫任何檔。

## 指令

```sh
node scripts/course-map-intake/intake.mjs --mode classroom <收件目錄>
node scripts/course-map-intake/intake.mjs --mode site <收件目錄>
node --test scripts/course-map-intake/intake.test.mjs   # 合成正反例
```

標準輸出是 `p4.course-map-intake-receipt/v1` JSON 收據。同一個收件目錄、同一版檢查器，收據逐 byte 相同，也不含收件目錄的絕對路徑。結論和退出碼沿用 `docs/specs/imap/2026-11-21-rotation-research-intake.md` 的分法：

| 結論 | 退出碼 | 意思 |
| --- | --- | --- |
| `MATCH` | 0 | 檔案、雜湊、欄位都對得上。不是核准或簽收；`ownerChecks` 列的人還要回原處查。 |
| `MATCH_PENDING` | 3 | 待補：已讀到的部分沒有矛盾，但缺欄位、證據、獨立確認或批准收據。照 `pending` 補齊前，不當交付或上線依據。 |
| `RETURN` | 1 | 資料矛盾或不合格（雜湊不符、收據對不回同一版、歷史件、用錯模式、連結檔），照 `reasons` 修正後重交。 |
| 參數錯誤 | 2 | 模式不對、目錄不存在、目錄本身是連結、目錄落在正式 runtime 或 repo 內（repo 只接受 `.tmp/`）。 |

## 讀檔順序與界線

收件目錄放在 SSD 的暫存位置，例如任務 worktree 的 `.tmp/` 或 `/Volumes/JCV-Projects/.task-tmp/`。工具拒讀 `/Volumes/JCV-Projects/runtime/`。

1. 先只用目錄清單盤點收件目錄，不跟隨連結、不開任何檔。
2. 盤點到任何符號連結、FIFO、裝置檔，或連結形式的子目錄，就直接 `RETURN`（`SYMLINK_OR_SPECIAL`），manifest 也不讀，收據的 `manifestSha256` 為 `null`。
3. 之後只開「盤點過的包內一般檔」：manifest、`files` 列出的檔、重產收據或批准收據。開檔用 `O_NOFOLLOW`，開了再確認仍是一般檔。列出的路徑不在盤點清單（缺檔或是目錄）就記 `FILE_MISSING`，不開。
4. 目錄裡多出未列入 manifest 的檔會退回（`UNLISTED_FILE`），所以不要把研究私稿放進來。來源包只記定位和雜湊，工具不讀包外內容。

## 收件目錄格式

根目錄放 `intake-manifest.json`，`schema` 為 `p4.course-map-intake/v1`。雜湊一律依原始 bytes 算，64 位小寫十六進位。路徑是收件目錄內的相對路徑，不可有 `..`。檔案清單照 9/29 `RESTORE-MANIFEST.json` 的 `{path, sha256}` 寫法，`bytes` 可省略，填了就核對。

### 兩種模式共用

| 欄位 | 內容 |
| --- | --- |
| `mode` | `classroom` 或 `site`，必須和指令的 `--mode` 相同。另一模式的專屬欄位出現就退回（`FOREIGN_FIELD`）。 |
| `files` | 地圖檔清單 `[{path, sha256, bytes?}]`，至少一筆。 |
| `submittedBy` | 提出者 `{party, actor, at}`。課堂版通常是 P5 研究端交件的人，站台版通常是打包快照的 P4 或 HA。 |
| `independentCheck` | 獨立確認者 `{party, actor, at, ref}`，`ref` 指向確認紀錄（審查檔、PR 留言、HA 卡段落）。尚無就填 `null`，結論是 `MATCH_PENDING`。`actor` 跟提出者相同也算沒有獨立確認。 |

manifest 裡的 `approved`、`status`、`ownerRuling`、`authorized`、`signedOff` 只記成 `SELF_CLAIM_IGNORED`，不影響結論。工具只核對「欄位有填、彼此一致」；重產收據、確認紀錄是否屬實，由下一節的 owner 查。提出者自己附的收據不當簽收。

### 課堂版（`--mode classroom`）

| 欄位 | 內容 | 缺了 | 填錯 |
| --- | --- | --- | --- |
| `courseDate` | 本次課程日 `2026-12-19`。 | 退回 | 退回 `COURSE_DATE` |
| `editionDate` | 出檔日 `YYYY-MM-DD`，須落在資料截止 `2026-12-11` 到 `2026-12-19` 之間（含兩端）。 | 退回 `EDITION_DATE` | 退回 `HISTORICAL_EDITION` |
| `dataCutoff` | 資料截止日，必須是 `2026-12-11`（台北收盤 13:30，D4／T06）。實際時點在重產收據裡核，見下。改期須本人裁決並改 `baseline.json`。 | 待補 | 退回 `DATA_CUTOFF` |
| `research` | `{repo, commit, version}`；`repo` 須為 `qw2811569/jcv-self-media`，`commit` 是 40 位完整 Git commit。等於 #113 合併提交 `157ca1f6…` 會退回。 | 待補 | 退回 `RESEARCH_VERSION`／`HISTORICAL_RESEARCH` |
| `sourcePackage` | P5 來源包 `{locator, sha256}`。`locator` 寫 P5 端可回查的位置；工具不讀它，只核格式並和重產收據互對。 | 待補 | 退回 `BAD_REF` |
| `regenReceipt` | 當月重產收據 `{path, sha256}`，檔案放在收件目錄裡。P5 用什麼格式都可以。 | 待補 | 退回 `SHA_MISMATCH` 等 |
| `regenBinding` | P4 收件人填的對照表，用 JSON Pointer 指出重產收據裡哪裡放 `researchCommit`、`dataCutoff`、`sourcePackageSha256`，以及 `outputs`（`{成品檔名: JSON Pointer}`）。不需要 P5 改格式。 | 待補 | 見下 |

`regenBinding` 範例（指向的是 P5 收據自己的欄位位置）：

```json
{
  "researchCommit": "/research/commit",
  "dataCutoff": "/data/cutoff",
  "sourcePackageSha256": "/source/sha256",
  "outputs": {"classroom-2026-12-14.html": "/outputs/0/sha256"}
}
```

工具照對照表從重產收據取值，和 manifest 的 `research.commit`、`sourcePackage.sha256`、每個成品的實算雜湊，以及 `baseline.json` 的 `dataCutoffAt`（`2026-12-11T13:30:00+08:00`）比較：

- 值不同，或 `outputs` 指向本件沒有的檔：資料矛盾，`RETURN`（`REGEN_CONTRADICTION`）。
- 收據在該位置沒有這個欄位，或明確留白（`null`、空字串）：待補（`REGEN_FIELD_MISSING`），不算矛盾。
- 收據不是 JSON、沒有 `regenBinding`、某成品沒綁：待補（`REGEN_BINDING_UNVERIFIED`），要人工對照。

資料截止核的是實際時點，不是日期字串：

| 收據寫的截止值 | 結果 |
| --- | --- |
| 帶時區、換算後等於台北 12/11 13:30，例如 `2026-12-11T13:30:00+08:00`、`2026-12-11T05:30:00Z` | 相符 |
| 帶時區、早於 12/11 13:30（盤中，例如 `2026-12-11T12:00:00+08:00`），或換算後不是 12/11 | 資料矛盾，退回（`REGEN_CONTRADICTION`） |
| 只有日期但不是 `2026-12-11` | 資料矛盾，退回 |
| 只有日期 `2026-12-11`、沒有時區的時間、晚於 13:30 的時點、看不懂的寫法 | 待核（`CUTOFF_UNVERIFIED`），不能證明是收盤資料 |

晚於收盤的時點列待核，是因為那常是取件時間。12/11 晚上 20:05 的 FinMind 正式收集是取件，不是資料截止。

其他會退回的情況：

- 任何 `.html` 地圖頁的檔名沒帶出檔日。允許的寫法只有三種：`2026-12-14`、`20261214`、`1214`。D11 要求 12 月另出新檔。檔名裡有完整日期（`YYYY-MM-DD` 或獨立 8 位數字）時，每個完整日期都要等於出檔日，年月日都核；完整日期的末四碼不算獨立的 `MMDD`，所以 `classroom-20251214.html` 會退回。只有沒有完整日期時，才接受獨立 4 位數字的 `1214`。
- 檔名或內容雜湊等於下列任一歷史成品，改名也一樣退回。兩份都只能當歷史教材：
  - 9/29 凍結版 `market-observer-929.html`，`7a6950e37cee2118c77f1b1c2a72bbbb017c35f7ecf2b48fad8c6f3c823ee16c`。
  - 9/29 隔離重產版 `market-observer-929-rebuild.html`（P5 #113 產生鏈修復，只比凍結版多 66 bytes 來源註記），`67df2c14bb923e7dccb684629c7a3952bddd3e7a7a779eb2931a046be30955e6`。
- manifest 只寫 `sourcePr`（例如 #113 已合併），卻沒有地圖檔或重產收據（`PR_MERGE_NOT_DELIVERY`）。PR 合併只代表程式改好，不等於本月重產過。

### 受保護站台版（`--mode site`）

檔名清單直接讀現行 `scripts/course-live/site/site-config.json`：`map.realm` 是登入範圍，`map.files` 是「公開路由 → `mapRoot` 底下相對檔名」。工具取 `map.files` 的值去重後當允許清單，manifest 的 `files` 必須剛好是這份清單，少一個或多一個都退回。寫這份文件時（`d4c4ad97`）清單是 `index.html`、`status.json`、`assets/fonts/InterVariable.woff2`、`assets/fonts/OFL.txt`；之後 `site-config.json` 改了，工具跟著改，收據會記當次的清單和 `site-config.json` 雜湊。

| 欄位 | 內容 |
| --- | --- |
| `snapshot` | 快照身分 `{id, createdAt}`。 |
| `approval` | 批准收據 `{path, sha256}`，檔案放在收件目錄裡。尚無就填 `null`，結論是 `MATCH_PENDING`。 |

批准收據是 P4 本地基準格式 `p4.course-map-site-approval/v1`（目前沒有現成格式可沿用）。下列欄位全部必填，缺任一欄退回（`APPROVAL_INVALID`）：

| 欄位 | 內容 |
| --- | --- |
| `scope` | 固定 `industry-map-site`。課堂用途的簽收不能拿來代替。 |
| `snapshotId` | 必須等於 manifest 的 `snapshot.id`。 |
| `files` | `{檔名: sha256}`，必須和本次快照逐檔一致。 |
| `approver` | 批准者 `{party, actor}`，不可和提出者相同。 |
| `approvedAt` | 批准時間。 |
| `relayedBy` | 轉達者，例如 HA。 |
| `sourceRef` | 可回查的原始批准紀錄位置。 |

即使結論是 `MATCH`，HA 仍要回本人的原始批准紀錄，核對批准的就是收據 `ownerChecks` 寫出的 `snapshot.id`，逐檔雜湊也和收據 `files` 的 `actualSha256` 相同。離線收據彼此對得上，不能代替這一步。

## 誰提出、誰確認、誰核准

| 角色 | 課堂版 | 站台版 |
| --- | --- | --- |
| 提出者 `submittedBy` | P5 研究端交件的人 | 打包快照的 P4 或 HA |
| 獨立確認 `independentCheck` | P5 研究簽收或獨立重算者，不是交件的人 | HA 或指定 owner，回原處查批准來源 |
| 核准 | 研究結果由 P5 簽收；P4 只決定要不要放進課堂教材 | 本人批准，經 HA 轉達；接上 `mapRoot` 屬正式部署，另寫 prod-request |

工具不會因為輸入寫了「已核准」就放行，也不提供可以充當正式驗收的核准檔。測試裡的收據全是臨時合成檔，跑完即刪。

## 待 P5／HA 交件的部分

下面幾項是 P4 先定的本地基準，研究結果不由 P4 決定：

- 收件目錄和 manifest 格式。P5 若已有固定的交件 manifest，可以另外放一份 P4 manifest 指向它，不必改 P5 canonical。
- `scripts/course-map-intake/baseline.json` 的 `courseDate`、`dataCutoff`、`dataCutoffAt`、歷史成品與歷史研究 commit。改動走 PR。
- 重產收據的內容格式。RS-71 的 12 月版交件後，由 P4 收件人照 P5 實際欄位填 `regenBinding`；填不出來就維持待補，不當已比對。
- 站台批准收據的格式。HA 若已有本人批准的固定紀錄方式，照那份改 `p4.course-map-site-approval/v1` 欄位，同樣走 PR。
- 正式 `/industry-map/` 目前沒有核准快照，`mapRoot` 是 null，gateway 回 503（`scripts/course-live/site/gateway.mjs:103-105`）。這個狀態本票不動。

## 合成測試涵蓋

`scripts/course-map-intake/intake.test.mjs` 只用 `os.tmpdir()` 底下的臨時檔：

- 兩種模式各一個齊全正例；三種檔名日期寫法都收，其他寫法退回；完整日期錯年（含混用 `1214` 與錯年完整日期）退回。
- 課堂包當站台版、站台包當課堂版、課堂簽收當站台批准，都退回。
- 9/29 凍結版和隔離重產版：原檔名退回；以合成 bytes 代表的兩份歷史件改成 12 月檔名也退回。9/29 場次日期、#113 合併提交當研究版本、單有 #113 合併，都不算本月交付。
- 資料截止不符、出檔日早於截止退回；缺資料截止、研究版本、來源包、重產收據、對照表、收據缺欄或以 `null`／空字串留白、收據非 JSON，都是待補；收據的研究 commit、來源包雜湊或成品雜湊對不上，是資料矛盾。
- 資料截止：等值的不同時區寫法相符；同日盤中、前一日、隔日退回；只有日期、沒時區、20:05 取件時點、看不懂的寫法待核。
- 缺檔、錯雜湊、多檔、批准收據缺 `relayedBy`、快照或雜湊不符，都退回。
- 地圖檔、重產收據、manifest、子目錄是連結，或包裡有未引用的連結：用注入的讀檔紀錄確認一個檔都沒開，收據不含包外合成檔的雜湊。正常包只開 manifest、列出的檔和收據。
- 缺獨立確認、確認者等於提出者、站台版缺批准收據，結論是 `MATCH_PENDING`；manifest 自稱已核准不改結論。
- 工具不改收件目錄、兩次輸出逐 byte 相同、拒讀正式 runtime、repo 內路徑和連結形式的收件目錄；原始碼不含網路、子程序、寫檔或改 `mapRoot` 的呼叫。

這支測試沒有掛進 `npm test`：本票授權只新增 `scripts/course-map-intake/` 和本文件，不改 `package.json`。要納入 CI 另開票。
