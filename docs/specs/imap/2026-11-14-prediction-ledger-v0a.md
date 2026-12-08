# 預測帳本 v0a

每日旁路核對 F 門檻／估值算式與 G 有效期／新季報；A 二十日排名代理自 2026-11-14 起預設開啟，只收啟用後的新簽核採用，n<10 不下結論。本人不用操作；此處是程式預設與離線驗收，正式執行及未來樣本仍須另驗。

## 施工與驗收邊界

沿用 JC-42 草案 §3–7，不改原規格、判斷、發布與資料預算。

- U1：`schema/{prediction,reconciliation}-v1.schema.json`、`ledger/`：正式契約、規則白名單、單一 writer 與內容定址只追加事件；去重及 hash 負件。既有 approvals 是權威，不新增採用權限。
- U2：`ledger/`：簽核採用持久 outbox、獨立精確算式、每日三態結算、追加更正與盲點；早版／舊版／preview 拒收、禁網測試。只讀完整發布 manifest、凍結輸入及原始 CAS。
- U3：`pipeline/run-live.mjs`：採用後入佇列，機械層完成後旁路；帳本失敗不得改主流程結果。提供獨立每日 CLI，停更／假日也出報告。測試主流程失敗隔離。
- U4：離線 fixture、`npm test`、`npm run check:frozen`、`npm run test:imap`，再交 Herdr 同 head 獨立 review、proof、CI。正式排程與實際資料結算不在本票驗收。

復原：撤回本票程式及旁路呼叫即可，既有產品資料與發布清單不變；量測事件原件保留，不清除歷史。

## 讀寫與執行

`ledger/store.mjs` 提供 `readRecords`、`readPrediction`。檔案以內容 SHA 定址，先落暫存檔再以 hard link 原子新增，從不覆寫；同一 writer lock 串行處理登錄、結算與報告。更正以 `supersedes` 追加，報告保留首次結果與更正後結果；不以列數充當獨立樣本。

Git 裡的 judgment／rubric／approvals 仍是採用權威。帳本檔案是量測正本，SQLite 延後；沒有額外資料庫或 AI writer。未提供 runtime root 時，讀取函式的預設目錄為 repo 的 `docs/data/imap-prediction-ledger/`，由既有版本管理程序保存非秘密事件，不在執行期間自動 commit／push。主流程接受 `ledgerRoot`（CLI：`--ledger-root`）指定相同的版本管理目錄；未指定則隔離在資料根目錄的 `prediction-ledger/`。部署時兩個入口必須指定同一個 `IMAP_LEDGER_ROOT`，並把目錄納入 Git 保存；不把部署機的暫存檔誤稱已備份。原始行情仍引用既有 CAS，已驗 hash 的凍結輸入另存於帳本 snapshot 事件。

採用 gate 通過即捕捉 outbox。暫時不能取得 writer 時，在原資料根目錄保留逐件採用待辦，獨立每日程序重驗原 approval 並重試。相同批准範圍及相同 bundle 只捕捉一次，日期修訂不另增採用；完成的 outbox 有只追加的完成標記，不因往後批准日期變動重新驗舊工作；純行情更新不重新登錄。新來源但語意不變只加 adoption-link；F／G 可每日觀測，不增加預測獨立樣本。量測故障回傳 `ledger_failed`，並盡力同時寫帳本及 `runs/ledger-failures/` 備援；壞掉的單件採用待辦會列 ledger_failed，但其餘對帳繼續。整體帳本失敗仍盡力追加具日期的 daily 盲點及資料根目錄備援，未知計數為 null；緊急收據只有內容定址新增，不切換正常 writer 的任何索引。兩處都無法寫入時，呼叫端仍得到失敗狀態，無法宣稱已持久保存。

離線每日入口（不讀憑證、不抓資料）：

```sh
node lecture/新手投資講座/industry-map/ledger/daily.mjs --root /path/to/accepted-imap-data --ledger-root /path/to/git-managed-ledger
```

`--as-of-date YYYY-MM-DD` 可指定重播截點。沒有當日完整發布，仍出盲點報告；若當日已有完整發布、稍後嘗試失敗，會重新驗原件並保留該日有效觀測，同時列停更原因；F／G 每日觀測沿當日 00:00 至 23:59:59 的固定窗口，尚在寬限者 pending，超過當日寬限為無法判定；不沿用首次登錄日的截止時間。G 使用台北日曆檢查有效期含當日；新季報只比較同公司期末與原 EPS 基準，不預測獲利。F 使用獨立 BigInt 有理數算式，核對估值、正負空間門檻、精確等號分級、排名與單一變動敏感度。

`ledger/units/` 提供每日 00:05 使用 `--close-previous-day` 結前一日帳的獨立 service／timer 範本，即使主流程沒啟動也能報停更，並以 `PrivateNetwork=yes` 禁網。本票沒有安裝或啟動它；正式機與測試機均未操作。

## A 開關

`ledger/config.json` 的 `enableA` 預設 `true`；設為 `false` 時不登錄新 A 預測，準確度顯示「尚無樣本」，值為 null。F／G 另列機械一致性，不混進預測準確度。

JC-44 的 t64 已確認量測契約獲批；確認收件時間保留在 `ledger/measurement-approval.json`，不是推測原始批准時刻。JC-45 依本人 2026-11-14 批准啟用，並補上研究層來源。`config.json` 綁定批准原件的 SHA 與固定檔名。

核准原件為 `imap.measurement-approval/v1`、`role=owner`、`status=adopted`，含 `decidedAt`、固定 `ruleSha256` 及 `allowRepeat`；bytes／SHA／規則不符仍不登錄。採用當下只有開關已開且量測批准有效，才在採用收據記下 `aMeasurementApprovalSha256`；缺少標記的舊收據及關閉期間的採用，不因每日重跑或重新開啟而補登錄。簽核日也必須不早於 `aEffectiveFrom`，所以首次執行才讀到的歷史判斷仍不成正式樣本。已有活動窗口只加採用連結，日常更新不自動再開新窗口。

## A 類已開啟

- 批准來源：本人經 app space Assistant 轉述，於 2026-11-14 同意研究層 v2 定稿 §12 三題；本次依 JC-45 啟用第 2 題。研究正本為 `jcv-self-media` 分支 `research/entry-20261112` 的 `research/docs/harness-evolution/v2-final-design.md`，commit `432ab0319febbb7e694d94996896b7dd66113ca7`。
- 生效日：2026-11-14（台北日期）；`aEffectiveFrom=2026-11-14T00:00:00+08:00` 是最早簽核日的界線，還必須有開關開啟當下捕捉的新採用標記。日期本身不授權回填。既有簽核只有日精度，沿用該格式，採用當下的開關狀態則另存收據。
- 限定意義：20 個交易日、代表股對所屬市場含息報酬 >0，僅作研究排序與後續相對表現關聯的代理量測，不能當交易訊號。每筆 A 預測的 `measurementApprovalSha256` 連到帳本 `measurement` 事件保存的批准原件，原件含研究路徑、完整 commit 與 `ownerApprovedOn=2026-11-14`，可驗 hash 後查回依據。
- 少量樣本：n=0 顯示「尚無樣本」；0<n<10 顯示「樣本不足，不下結論」，數值為 null。n 依不交疊的共同窗口計數，不把同一窗口的方向列數當獨立樣本。
- 怎麼關：把 `ledger/config.json` 的 `enableA` 設為 `false`；保留既有事件及結算原件，不刪除歷史。關閉期間的新採用不補登錄；重新開啟後仍只收當時的新採用。
- 歷史處理：本實作沒有歷史影子重播入口，`historicalReplay` 發布收據拒收；若讀到已存在的 `backfill=historical-shadow`，準確度排除，僅作「影子，不計入準確度」。
- 延遲重試：新採用在取得 writer 前，先以原子、只追加的 `adoption-intent` 待辦保存採用當下的 A 批准 SHA、時間與重驗所需的最小輸入；它只代表待處理，正式採用、預測與結算仍由單一 writer 執行。每日先重驗並恢復待辦，因此暫時遇到 writer 鎖也能沿原資格登錄。相同採用取最早的待辦，關閉期間的失敗採用不因重試時開關打開而升格。
- 舊 `runs/ledger-adoptions/` 若沒有對應的新待辦，仍不能推測當時開關，只登錄 F／G；對生效日後資格不明的採用，每日以 `a_registration_unknown` 明列盲點並標示 interrupted。若連待辦都無法寫入，仍不能保證保存 A 資格，必須保留故障／未知證據，不能補成正式樣本。
- 正常主流程的 JC-44 帳本呼叫點也傳入 runtime `root`，建立新意向前先讀取該資料目錄的既有待辦。相同 bundle 若有未完成、且沒有原始意向可核對的待辦，即保留未知資格，不以現在的開關升格；這也適用自訂 `ledgerRoot`。未提供 runtime `root` 的直接呼叫同樣不能證明資格，因此排除 A，不猜待辦在哪裡。

baseline 是實際登錄台北日期之後首交易日，target 是其後第二十交易日；日曆不足就不編造日期。窗口結束後必須有新採用事件，且契約允許再觀測。結算須有保留的 baseline 與 target 完整快照，精確 start／end、所屬市場與還原口徑相符；兩報酬相等為不中。n 按共同窗口去重並排除交疊，n<10 不下結論。A 預測結果與 F／G 的機械一致性計數分開。同日期有更正版時，依首次接受該版的 observedAt 選最新快照，不依 CAS hash 排序挑原件；更正結果追加並串 supersedes，跨日補件也接回該預測原結案。主統計先從所有角色選同方向開盤前最後版本，再按該版本角色篩 primary，避免殘留舊版本。

## 還沒做

- 第三段：可攜包白名單投影、防外洩與跨 App 驗收；內部帳本不可直接打包公開。
- SQLite 查詢層、語意索引、信心校準、版本退化警示與 Spearman 排序相關，均未提供。
- 程式已預設開啟 A；正式採用事件、正式每日排程、Git 備份作業與真實未來樣本，尚未驗證；本票證據全部是離線合成 fixture。
- B–E 的財務／事件直接目標未支援，覆蓋清單明列缺契約及缺指標；不補抓資料。
