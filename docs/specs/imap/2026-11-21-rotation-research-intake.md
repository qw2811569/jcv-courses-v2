# 輪替研究資料唯讀收件規格

RS-33 可用 v2 交件。收件器會核對逐欄的官方原件、代理分數和同方向同業倍數，並產生可重跑的收據。本人現在不用動手。收據供後續影子準備與簽核核對使用，影子開跑、簽核、啟用和發布各依原授權。

- v1 收件器與外層 schema 原版固定於 `54ed2aef69950832958e317ac00fa23aa66042aa`。RS-54 原包繼續走 v1，原收據 SHA256（檔案指紋）為 `276ad3c513fdbb078d99163756eb5666e39faa0e99a9dc92e9142a78da4054f1`。
- 既有 v1 輪替契約與 v2 判斷欄位格式固定於 `bc52a60090878faab23e60632e8a429f38e628d4`，收據記為 `contractCommit`。研究交件時另填 `researchCommit`，也就是凍結逐股研究切片的完整 40 位 Git commit。
- RS-53 的政策提案範圍是 Q1 rubric 的適用範圍。下表的 `rotation-policy.json` 是既有 v1 的待簽交件資料。財因子、新代表、試點、carry、簽核與 runtime 守門都沿用原規則。

## v1 交件目錄

使用一個平面目錄，內含以下九份 UTF-8 JSON 一般檔案。把七份資料與待補清單全部定稿後再產生 manifest。每個 SHA 都按原始 bytes 算，空白、鍵順序或換行變動也要重算。收據另算 `manifest.json` 自身的 SHA。

| 檔名 | 格式與必查內容 |
| --- | --- |
| `manifest.json` | `imap.rotation-research-intake/v1`。填 `version: 1`、`provenance: "RESEARCH_CANDIDATE"`、`status: "pending"`、`ownerRuling: null`、`researchCommit`、固定時間 `asOf` 和 `files`。後者是其餘八份檔名對 SHA256 的物件。 |
| `rotation-policy.json` | 既有 `imap.rotation-policy/v1`。用 `RESEARCH_CANDIDATE` 和 `pending`，`ownerRuling`、`approvedAt` 置 null。R1～R9 的簽核欄位保留 pending，Q 欄位可記研究建議。輪替授權 `validFrom`、`validUntil` 未核准可填 null，逐欄列待補。以 `poolRef`、`baselineRef` 指向本包檔名和 SHA。 |
| `candidate-library.json` | 既有 `imap.rotation-pool/v1`。用 `RESEARCH_CANDIDATE`。依 R1 交 directionId 1～20，每方向兩股。收件會核對固定名單中的方向、代碼和市場，逐筆列出缺少或多出的股票。沿用 v1 的 `ownerPoolRuling: {"status":"pending","ref":null}`，方向的競爭保持未開。每個 `seedRef` 指向 seed 建議整檔，`seed.baselineRef` 指向 baseline 建議整檔。 |
| `rotation-seed.json` | `imap.rotation-seed-proposal/v1`。20 列 `directions[]`，每列 `directionId`、`code`、`market`、`effectiveFrom`。初始代表須是 R1 固定名單的 `originalRepresentativeCode`，並和 pool、baseline、state 對齊。頂層用 `version: 1`、`RESEARCH_CANDIDATE`、`pending`、`ownerRuling: null`。 |
| `rotation-baseline.json` | `imap.rotation-baseline-proposal/v1`。頂層待簽標記同 seed，提供正式入選前的基準 `date` 和官方日曆候選 `calendarRef`。基準日未核准可填 null 並列待補。20 列 `directions[]`，每列 `directionId`、`code`、`market`、`sourceRef`。原代表同 seed，已知的基準日與輪替授權有效期互核。既有 U4 的 baseline 計算及重播留在它自己的流程。 |
| `rotation-state.json` | 既有 `imap.rotation-state/v1`。用 `RESEARCH_CANDIDATE`。`policySha`、`poolSha` 綁該兩份原始檔，`seedRef` 綁 seed 建議，`calendarRef` 同 baseline。20 列現任與 seed 對齊，已知的 `lastEvaluatedDate` 對齊 baseline。無前一份 state、selection、挑戰者、連勝、pin 或待生效決定。已知兩個日期時須依同一份日曆核對持有交易日數。 |
| `field-evidence.json` | `imap.rotation-field-evidence/v1`、`version: 1`、`RESEARCH_CANDIDATE`、`rows`。有證據列時須另附同檔的 `sources` 原件索引。每列欄位見下節。 |
| `missing-evidence.json` | `imap.rotation-missing-evidence/v1`、`version: 1`、`RESEARCH_CANDIDATE`、`rows`。逐列填 `directionId`、`code`、`field`、`reason` 和非空 `detail`。原因可用 `missing-source`、`missing-value`、`missing-review`、`missing-validity`、`other`。全齊交空陣列。 |
| `pending-fields.json` | `imap.rotation-pending-fields/v1`、`version: 1`、`RESEARCH_CANDIDATE`、`rows`。逐欄填 `file`、`jsonPointer`、`reason`、`owner`（研究／本人／P4）、`expectedBy`（已知日期或可確認的補件條件）。全齊交空陣列。 |

先定稿 baseline，再定稿 seed、pool、policy、state，manifest 最後寫。pool v1 沒有 `policyRef`，因此以 policy 的 `poolRef`、state 的兩份 SHA 及 manifest 的逐檔 SHA 核對同一組 bytes。`{path,sha256}` 指向本包檔名時會比對實際 SHA。官方日曆候選引用、初始 `inputRefs` 的格式和 SHA 照常核對，state 與 baseline 的日曆引用須一致。R1 批准原件由研究端在自己的 sidecar 綁定。包外引用只驗格式及 SHA 欄位，留供後續原件比對。收件包的簽核狀態保持 pending。

固定名單來源為 `qw2811569/jcv-self-media` commit `b5c7005494933289973dd400322a1d121eb79e1e` 的 `research/docs/imap/rotation/pools/candidates.json`，原件 SHA256 為 `d4f43cb95ac44b416261e4f2048b3458f2bed4f344f4651929925aa207936792`，見同目錄 `R1-SIGNOFF.md`。收件器核對方向、代碼、市場和原代表。即使 pool、seed、baseline、state 都改成同一名候選，與 R1 原代表不符也會退回。

## 證據與待補欄位

每股依 U4 的四欄 `factors`、`valuation`、`catalyst`、`headlineTemplate` 逐列交，共 160 個 `directionId`＋`code`＋`field` 組合。`value` 沿既有 v2 判斷的同名欄位形狀。每列另填原件 `sourceUrl`（HTTP 或 HTTPS，可帶頁面定位）、原件 `sourceSha256`、`fetchedAt`、`validFrom`、`validUntil`。時間含時區，日期型效期截止於台北時間當日末秒。

pool 的 `research.fieldEvidence` 和證據表須逐筆對應。pool 多出任何一筆、或有任一筆對不上證據表，收據會逐筆退回，並標出 pool 裡的位置。細項可放在四組證據的 `value` 內。每組須提供同股同欄的 `jsonPointer`（如 `/factors`）、原件 SHA、取得時間和效期。每筆欄位 locator 要綁同一 research slice 的 repo、manifest 的 `researchCommit`、slice 檔案路徑與 SHA。欄位 locator 的完整 JSON Pointer 由 slice locator 的 JSON Pointer 接上欄位的 `jsonPointer`。例如切片位在 `/directions/0`，因子組的完整位置是 `/directions/0/factors`。review refs 也須對上 pool。

`field-evidence.json` 的 `sources` 每個原件路徑列一筆 `{path,sha256,url}`。每列證據以 pool 的 `rawRef.path` 查索引，索引 SHA 須與 `rawRef.sha256` 及 `sourceSha256` 一致，且 `sourceUrl` 須對上同一筆索引。證據在固定 `asOf` 時已取得且有效。原件 URL 與檔案內容仍由後續讀回驗證，收件器只核對所交資料能否對得上。

每個組合只能出現在證據表或缺證表一次，合計必須覆蓋所有必要欄位。缺證表有任何一列就退回。兩表都漏掉的組合也逐筆列成 `MISSING_EVIDENCE`，放在收據的 `reasons`，`detail` 記為 `uncovered`。原件與值仍然有證據、只有核對或初始狀態欄位待補時，使用 `pending-fields.json`。包內任何欄位名或字串帶 `TEST` 或 `SYNTHETIC` 標記都退回。

如果 40 股的四組研究證據全缺，逐股保留 `research.status: "pending"`，在 `missingFields` 寫缺哪幾組。研究 locator、欄位 refs、產出時間尚無真值可依 v1 填 null，`fieldEvidence` 用空陣列。`reviewRefs` 尚無真值則填 null 並列入待補清單。收件可讀入這種草稿，逐股逐組列出 160 筆 `MISSING_EVIDENCE`，結果為 `RETURN`。已有業務細項和已核財報留在研究端的固定 sidecar，等相應組別的證據齊備再交該組。

草稿模式只容許下列欄位填 null。每個 null 要逐筆列入 sidecar，路徑是該檔內的 JSON Pointer，陣列從 0 起算。路徑未列、列到已有值、欄位不存在、路徑重複或不在清單都退回。原本 schema 所容許的待簽 null，例如 `ownerRuling`、`priorStateRef`，維持原規則。

- pool `/directions/{i}/candidates/{j}/validity`、`reviewRefs`（整欄或單個元素），及候選 `research/fieldEvidence/{k}/reviewRef`。獨立審查未齊時，`research.status` 填 `pending`，在 `missingFields` 說明。`research/reviewAvailableAt` 和 `research/availableAt` 欄位留 null 時各列入 sidecar。候選與逐欄的審查引用全缺時，兩個時間也必須都是 null。
- state `/directions/{i}/selectedAt`（seed 生效日）和 `/directions/{i}/lastEvaluatedDate`。如果同一個 seed 日期在 pool 的 `/directions/{i}/seed/effectiveFrom` 和 seed 檔的 `/directions/{i}/effectiveFrom` 也未知，兩處各填 null 並逐項列出。任一狀態日期待定，該列 `eligibleHoldingSessions` 也填 null 並列入 sidecar。日期都已確定時，使用 checkout 裡已存的官方交易日曆或 2027 日曆候選，先比對 `calendarRef` 的 SHA，再從選定日次日算到最後評估日。日曆無法讀回或計數不合就退回。
- policy 的 `/validFrom`、`/validUntil` 和 baseline 的 `/date`。輪替授權效期或基準日還沒有真值就填 null，各自列入 sidecar。

例如 pool 的第 1 方向第 1 股尚無效期時，該候選的 `validity` 填 null，sidecar 加一列。

```json
{"file":"candidate-library.json","jsonPointer":"/directions/0/candidates/0/validity","reason":"待核原件的有效區間","owner":"研究","expectedBy":"取得原件效期後"}
```

## 收據

```sh
node scripts/imap/rotation-research-intake.mjs /path/to/rs53-package
```

標準輸出是 `imap.rotation-research-intake-receipt/v1` JSON。它包含 `result`、結果含意 `meaning`、`contractCommit`、`r1Source`、`researchCommit`、`asOf`、`schemas`、實算的 `files`、`roster`、`missingEvidence.byReason`／`uncovered`、`pendingFields` 和 `reasons`。退回原因包含代碼、檔名、位置及可用的細節。當檔案或表格讀不出來，無法計算的 SHA 或數字記 null。同一份檔案包、同一版檢查器的收據逐 byte 相同。

| 結論 | CLI 退出碼 | 可以做什麼 |
| --- | --- | --- |
| `PASS` | 0 | 格式、檔案綁定和證據齊全，可交後續影子準備與簽核流程核對。批准、啟用仍待另外授權。 |
| `PASS_PENDING` | 3 | 格式、檔案綁定和證據通過，有逐欄列出的待補項。可做影子準備，補齊前不得進簽核或啟用。 |
| `RETURN` | 1 | 依 `reasons` 補件或修正，重算 manifest 後再交。 |

呼叫指令的參數錯誤退出 2。收件器獨立執行。要撤回本票，移除新入口與其格式文件即可，既有執行流程無須切換。

## 影子驗收的 qualified 股日

下列 file:line 指向固定的既有契約 commit。各路徑以 repo 根目錄為準。

| 對照 | 固定規則與程式實際行為 |
| --- | --- |
| 分母 120 | R1 名單涵蓋 20 方向各兩股，影子只取方向 1／3／11 各兩股。六股乘固定 20 個交易日等於 120 股日。60 日暖身和更早的價格端點留給計算窗口。缺一整日仍保留六個股日，重試同日同份收據只算一次。見 [R1 名單與範圍](2026-11-17-rotation-engineering-plan.md#L48-L49)、[影子規格](2026-11-18-rotation-u8-shadow.md#L25-L34)、[shadow.mjs:7–24](../../../lecture/新手投資講座/industry-map-rotation/rotation/shadow.mjs#L7-L24) 和 [shadow.mjs:30–42、66–77](../../../lecture/新手投資講座/industry-map-rotation/rotation/shadow.mjs#L30-L42)。 |
| 分子至少 114 | `validateShadowMetrics` 收一份已彙總的 `qualifiedCandidateDays` 和六個 `perCandidateDays`。分子要等於六股各自通過的天數之和，至少 114／120（95%）；每股另須達 18／20，也要有 20 個成功 full 日。現有程式碼中，這個函式檢查傳入的數字。見 [exact.mjs:66–72](../../../lecture/新手投資講座/industry-map-rotation/rotation/exact.mjs#L66-L72)。 |
| 單股單日的選股判定 | `select.mjs` 用同方向、股票、市場的行情與申報，檢查資料是否在當天截止前可用、逐股研究和效期、必要 peer、20／60 日窗口。carry 會加上 `ROTATION_CARRY_BLOCKED`，缺件或過期也會留下原因，只有沒有排除原因時輸出 `status: "qualified"`。缺整份候選資格或行情／申報的身分不合時會直接拒絕該次輸入。見 [select.mjs:41–85](../../../lecture/新手投資講座/industry-map-rotation/rotation/select.mjs#L41-L85) 和 [select.mjs:86–99](../../../lecture/新手投資講座/industry-map-rotation/rotation/select.mjs#L86-L99)。 |
| 財因子為 0 | 財因子門檻固定為 0.5。財因子 0 會讓 `newWinnerEligible` 為 false。估值可比、合理空間至少 0、EPS 時窗和 filing 資格也屬這一關。單看財因子 0 無法判定當日的 `status`，因為 `qualified` 先依資料與研究有效性算出。見 [policy schema:159–175](../../../lecture/新手投資講座/industry-map-rotation/schema/rotation-policy-v1.schema.json#L159-L175) 和 [select.mjs:86–99](../../../lecture/新手投資講座/industry-map-rotation/rotation/select.mjs#L86-L99)。 |
| 每日收據如何變成分子 | 目前找不到把 `status: "qualified"` 或 `newWinnerEligible` 轉成 `qualifiedCandidateDays` 的程式接線。離線 `shadowReport` 收的是 `active`／`pending`／`carried`，會把整日缺件算入待補並對未查驗的 carry 退回。它沒有產生或交叉驗證 114 的分子。財因子 0 對 114／120 的實際影響仍須等彙總接線明定，現階段可以確認的是新代表資格會被擋。見 [shadow.mjs:47–55](../../../lecture/新手投資講座/industry-map-rotation/rotation/shadow.mjs#L47-L55) 和 [shadow.mjs:66–81](../../../lecture/新手投資講座/industry-map-rotation/rotation/shadow.mjs#L66-L81)。 |

## 已知限制

- pool 有重複的逐欄證據時，整包會 `RETURN`。v1 驗證攔下時，收據只列一筆 `ROTATION_IDENTITY`。下一輪要列出每筆重複證據在 pool 裡的 JSON Pointer。[v1 驗證與收據](../../../scripts/imap/rotation-research-intake.mjs#L477)
- 定位或來源不符時，整包會 `RETURN`，收據會標出證據表的欄位。下一輪要一併列出對應證據在 pool 裡的 JSON Pointer，方便研究端查找兩邊的值。[定位與來源核對](../../../scripts/imap/rotation-research-intake.mjs#L372-L382)
- 證交所按產業篩選的 JSON 如明載非 `ALL` 的 `selectType`，即使其中已有該股列，收件仍會退回。請改附同日全市場 JSON。

## 給 RS-53 的 v1 交件說明

> 請依本頁交 9 份 JSON，manifest 填研究 commit、固定時間和其他 8 檔的 SHA。
> 依本頁固定的 R1 名單交 20 方向各 2 股，初始代表沿用 R1 的原代表。每股交四組證據，附值、原件 URL／SHA、取得時間、效期及 sources 原件索引。pool 和證據表須逐筆對應。
> 欄值或原件缺證寫進 missing-evidence。候選效期、審查引用、初始日期、policy 授權起迄和 baseline 基準日沒有真值就填 null，逐欄列進 pending-fields，寫補件人與預計何時補。
> 四組證據全缺可依 v1 留 pending，收據會列 160 筆 MISSING_EVIDENCE 退回。已有細粒度業務資料和已核財報留在研究端固定的 sidecar。
> 任一狀態日期待定時，持有日數也填 null 並列入待補。審查引用全缺時，兩個審查時間同樣留 null 並各列待補。
> PASS 可交下一步核對。PASS_PENDING 可做影子準備，補齊前不得進簽核或啟用。
> 120 是試點六股乘固定 20 個交易日，114 是至少要達成的股日合計，每股另須 18 日。
> 財因子 0 會擋新代表資格。現有帳務工具沒有從每日選股欄位算出 114 分子的接線，無法確認這個 0 對分子的影響。
> 政策提案只涵蓋 Q1 rubric 適用範圍。原有 runtime、影子開跑、簽核、啟用與發布門照舊。

## v2 交件目錄

依本人 2026-11-21 10:20 台北時間選定的四欄 A 案交件。收件檔請放在地圖目錄之外。格式見 [v2 schema](../../../scripts/imap/rotation-research-intake-v2.schema.json)，證據門檻見 [11/21 裁示所據提案](proposals/2026-11-rotation-disclosure-limits/README.md)。

1. 沿用九份 JSON、檔名和逐檔 SHA256。只把 `manifest.json`、`field-evidence.json` 的 `schema` 尾碼和 `version` 都改為 v2／2。兩個 sidecar 繼續用 v1 格式，照原條件回 `PASS`、`PASS_PENDING` 或 `RETURN`。
2. manifest 加 `researchQuarter`（例如 `2027-Q1`）、`valuationCutoff`（研究鎖定時間 T，含時區）、`valuationDate`（觀察日 D）和 `valuationCalendars`（一或兩份官方日曆的 `{path,sha256}`）。同一份包的所有本益比使用同一組 T 和 D。D 是截至 T、台北時間 13:30 已收盤的最近交易日，跨年時可附前一年日曆。收件從 checkout 讀回地圖既存日曆或 `docs/specs/imap/proposals/2027-calendar/2027.json`，比對指紋後重算 D。
3. `field-evidence.json` 保留原本的 `rows` 和 `sources`，加 `marketObservations`。在 `sources` 按原件版本填 `{path,sha256,url,publishedAt,firstObservedAt,fetchedAt,validUntil,invalidatedAt}`。公告時間未知可填 `publishedAt: null`，以首次觀測時間為準。未作廢填 `invalidatedAt: null`。同一個 URL 如果保存多個版本，在判斷欄位的 `sources[].internalRef` 填對應索引的 `path`。
4. 把索引裡每份原件的原始 bytes 存成 `originals/<sha256>.bin`。同一份附件可共用一檔，來源索引仍可各保留實際 URL。需要指到某一頁或表列時，用 `{path,sha256,location}`，前兩欄對到 `sources`。原件含官方查詢結果、附件、公告、財報及官方日表。有證據才列索引，收件會逐檔重算 SHA256。發生更正、新公告或到期時，重查後交新版。

### 獨立覆核收據

覆核人逐股讀原頁，核對每個入口的查詢條件與結果、品項或事件、公告版本、日表日期、市場、公司、公布精度及財報期別與轉錄，再輸出 JSON 收據。收件器驗收據檔案指紋、身分、時間和欄位指紋，並重算數值。換了日表、原件版本或數值就須重覆核。

- 收據格式為 `{schema:"imap.rotation-intake-independent-review/v2",reviewer,reviewedAt,directionId,code,market,researchCommit,sliceSha256,groups}`。 `reviewer` 填獨立覆核人，`reviewedAt` 填實際覆核完成時間，`sliceSha256` 對到該股 pool 的 `researchSliceRef.sha256`。
- `groups` 以 `factors`、`valuation`、`catalyst` 或 `headlineTemplate` 為鍵，值用下方指令重算。一份收據可覆核同股多組。收件會把整列、引用的原件版本和估值時同方向的兩份觀察值綁在一起。
- 把獨立覆核人輸出的收據原始 bytes 放進 `originals/<sha256>.bin`，以既有 `reviewRef: {path,sha256}` 綁至候選與整組證據。覆核時須已有同版研究切片及原件。未揭露和可比倍數另須完成候選覆核引用與總彙時間的綁定。一般證據的候選覆核清單、覆核時間或個別欄位引用如仍待彙整，照原規格列入 sidecar，已取得的逐組收據仍會驗。

先定稿 manifest 的研究季和時間，再定稿 `field-evidence` 的欄值、來源和觀察值。以下在 repo 根目錄對一份包列出待覆核的逐組指紋。這條指令只算欄位指紋，覆核人完成逐頁核對後才發出收據，研究端最後回填引用並重算 manifest。

```sh
node --input-type=module - /path/to/package <<'JS'
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { intakeV2ReviewDigest } from './scripts/imap/rotation-research-intake.mjs';
const root = process.argv[2];
const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const manifest = read('manifest.json'), evidence = read('field-evidence.json');
for (const row of evidence.rows) {
  console.log(row.directionId, row.code, row.field, intakeV2ReviewDigest(manifest, evidence, row));
}
JS
```

### 漲、缺、獲利連結

`factors` 列新增 `disclosures.漲` 和 `disclosures.缺`，`catalyst` 列新增 `disclosures.profitLink`。既有 `value` 形狀照舊。直接證據填 `{status:"direct",originals:[…]}`，原件須能對上該子欄的 `value.sources`，照原分計。轉、財仍各要交值和原件，標題與事件／日期按原門檻交件。

官方原件未揭露時填 `status: "official-not-disclosed"`、`reason`、`scope`（R1 具名產品／產線或同一個事件）、`issuerHost`（公司官網網域）、`queries`、`reviewRef`、`recheck: {date,trigger}`，及 `proxy` 或 `null`。獲利連結另填 `eventAnnouncement` 指向第一份具名事件公告，並由既有催化欄保留該事件與日期證據。

| 欄位 | 每項必查入口各交一筆 | 查詢起點 |
| --- | --- | --- |
| 漲、缺 | `mops-conference` 法說及附件、`mops-material` 重大訊息、`issuer-conference` 官網法說原簡報、`issuer-product` 產品或產線公告 | 前一研究季的季初。均價比較用了更早基期時，延伸到該基期季初。 |
| 獲利連結 | `mops-material` 重大訊息、`mops-conference` 法說及附件、`mops-financial` 最新可用財報附註、`issuer-conference` 官網法說、`issuer-event` 同案合約或交付／驗收／認列公告 | 第一份具名事件公告日。 |

每筆查詢填 `{entrance,from,through,queriedAt,conditions,result,readback,originals}`。 `from`、`through` 用台北日期，`through` 填 `asOf` 當天。各入口在同一天查到收件固定截止，`queriedAt` 填實際完成時間且不晚於 `asOf`。獨立覆核收據會綁住候選、入口、日期區間、查詢條件和讀回。收件比對查詢網址時會去掉片段並排序查詢參數，比對回覆指紋時會略過空白與換行。任何一項重複都退回，原始檔仍照原 bytes 綁 SHA256。遇到多個入口回相同的「查無資料」本文，請各存實際請求與回覆紀錄，並使用實際回傳各查詢結果的網址。 `read` 要在 `originals` 列讀到的附件或正文。跨入口的同份附件可共用檔案指紋。取件錯誤、版本不明、附件未讀回或到期都退回。請把下一次財報、法說或事件重查寫入 `recheck`，子欄效期最晚到重查日。

`proxy` 填 `{kind,formula,original,periodStart,periodEnd,unit,inputs,result}`。原件須來自相應的已讀入口，指到具名產品、產線或事件的頁／列。小數用字串保存，數字重算結果用最簡分數字串，例如 `"10/1"`。

| `kind` | `formula`、原始值和結果 |
| --- | --- |
| `asp-change` | `percent-change`。填 `previous`、`current`、`baseStart`、`baseEnd` 及原幣別／單位。以前期大於零的同口徑均價計 `100 × (current / previous − 1)`，正值才得 7 分。 |
| `asp-rise`、`announced-increase` | `asp-rise` 用 `official-statement`，填已發生的具名均價上升原句 `text`，結果 `"increase"`。`announced-increase` 用 `as-published`，單位 `%`，填公告正值 `percent`，結果是該幅度。合格得 7 分。 |
| `lead-time-delta`、`lead-time-extension` | 前者用 `difference-in-weeks`，單位 `week`，填 `previousWeeks` 和 `currentWeeks`，差值須為正。後者用 `official-statement`，填公司明示同產線實際交期延長的 `text`，結果 `"extended"`。合格得 8 分。 |
| `full-utilization`、`full-capacity` | 前者用 `as-published`，單位 `%`，填 `percent: "100"` 和分母 `capacityBasis`，結果 `"100/1"`。後者用 `official-statement`，填公司明列同線滿載的 `text`，結果 `"full"`。合格得 8 分，同一子欄只計一次。 |
| `event-milestone` | `as-published`，單位 `date`。填 `milestone`（`shipment`、`acceptance` 或 `recognition`）、`timing`（`planned` 或 `actual`）、原精度的 `date`（年、季、月或日）。認列另填 `recognitionBasis`（`revenue` 或 `profit`），其他階段填 null。結果保留原日期，獲利連結得 0 分。 |

漲與缺有合格代理時，對應 `value` 的 `level` 填 0.5。查齊但沒有合格代理就交 `proxy: null`，`level` 填 0，收據記「已查官方原件，未見所需資訊」。獲利連結採任一未揭露路徑時 `value.profitLink` 為 false，事件及日期依自己的原件保留原值。

### 可比倍數

每個非金融股的估值列附 `comparison: {peerCode,peerMarket,businessComparable,reason,reviewRef}`。只能用固定 R1 名單同一方向的另一股。依產品與業務曝險、營運和盈餘口徑填可比判斷及理由，保留覆核引用。同一對股票的兩列須給出相同的可比判定。

`marketObservations` 逐股交一筆，兩個估值列共用同一對觀察值。

- `directionId`、`code`、`market`、`date` 定位當日官方日表。 `dailyTable` 指證交所 `BWIBBU_d` 或櫃買 `peQryDate` 的本益比日表，附官方回覆的 UTF-8 JSON 或 HTML 原件。收件從原件核對日期、代號欄及本益比欄，重算 `rowsFound` 並比對實際公布值。日表明列數值時，申報缺值會退回。引用填 `{path,sha256,location,date,code,column:"pe"}`，定位到該股的本益比欄或查無該股列的位置。 `closeOriginal` 引用同日官方收盤原件。 `rowsFound` 缺列填 0，重複會退回。 `multiple`、`close` 用十進位字串保留公布的小數位數，千分位逗號去掉。日表欄位確實缺值時填 null，原始狀況寫入 `missingReason`。
- 申報缺列時須由原件證明查的是全市場。證交所 HTML 表頭沒列查詢範圍，須附 `selectType: "ALL"` 的官方 JSON。櫃買可附 `stkCategory: "全部產業"` 的官方 JSON，或表頭明列「產業類別：全部產業」的 HTML。部分產業的表可核對已列個股的實際數值或明載缺值。證交所依產業查詢的 JSON 適用[已知限制](#已知限制)。
- `denominator` 用 `rules` 引用交易所適用規則，用 `appliedWindow` 引用實際採用期別的證據。填 `periodEnd`、`scope`（`consolidated` 或 `standalone`）、`epsBasis`（`basic` 或 `fully-diluted`）、`companyActions`（留公司行動造成的口徑或調整說明）、`decimals` 和 `rounding`（`half-up`、`half-even` 或 `truncate`）。 `quarters` 由舊到新交四筆 `{periodEnd,eps,eligibleFrom,original}`，每筆須是官方採用口徑的可比分季 EPS。收件加總 EPS，拿官方收盤除以重建的分母，再按原精度與捨入規則比對。日表或收盤確實缺值，可附缺值原件和原因，分母填 null。已有正倍數與正收盤時，須交足分母證據才收件。
- 兩股都符合才有 1 家有效樣本。同方向、同一天、同截止季近四季，合併與每股盈餘口徑須可比。用對手官方倍數原字串填 `value.multiple.value`，以自己的同窗 EPS 填 `value.eps`，`window: "four-quarter"` 並寫 `periodEnd` 和 `dilution`。 `method: "pe"`、`comparable: true`、`quality: "research"`，倍數原值照用。收據以最簡分數留基準價與觀察日空間，供後續核對。
- 真實缺倍數、收盤或可用 EPS，且可回查原件或查無結果時，交 `method: "none"`、`comparable: false`、`quality: null` 及原因，收據記 0 家、0 分、空間缺值。整組缺證、日表日期或 EPS 窗口對不上會退回。金融方向 16 走既有 `pb` 或有證據的 `none`，附原件即可。

同一條 CLI 可收 v1 或 v2。v2 收據使用 `imap.rotation-research-intake-receipt/v2`，多 `disclosures` 和 `valuations`，以 `方向/代碼` 查結果。先看整包結論，依 `reasons` 所列位置補件。收件輸出到標準輸出，原包只讀。

## 可轉給 RS-33

> 12/1 起用本頁 v2 格式交件。沿用原本九份 JSON，另附存好的官方原件與逐股獨立覆核收據。漲、缺、獲利連結若官方未揭露，每個必查入口各附查詢結果和重查日。查齊沒有合格代理可交 0 分。估值請交 R1 同方向另一股的同日官方日表及同截止季四季 EPS，保留公布倍數原值。日表確實缺值時請留原件和原因，列為不可比。其餘缺件照原 sidecar 填。
