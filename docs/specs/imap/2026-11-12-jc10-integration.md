# 產業地圖段 2 整合紀錄

已依序合入 v3.5 穩定性程式與裁示／部署歷史，程式來源及既有保護的比對通過。本人目前不用動手；完成測試與獨立審查後再交付驗收。

## 細節

基準、來源與兩次一般合併如下；一般合併保留兩邊的提交歷史，供下一段接續。

| 項目 | 完整提交 |
| --- | --- |
| 段 1 基準 | `68574d7338fe2621fe92103dedf3947c9785ba7b` |
| 原 #23 來源 | `d91b4f82f3de08cc0ee9061abf75c32885e203c2` |
| 合入 #23 的 merge commit | `ca10245ca934c4f7a4b9c2f8b59de02223b894f3` |
| 原 #8 來源 | `5854d2e9365e6bb483b573021b378f8ef48af934` |
| 合入 #8 的 merge commit | `f44c156b39635692c779f4c329886dc284dd1c09` |

開工 fetch 後，來源分支與上述提交相符；工作目錄位於本票分支，主 checkout 僅作規則入口。沒有另合 B 類舊分支，也沒有合 #25 的 CI 見證分支。

### 手解衝突逐檔說明

- `lecture/新手投資講座/industry-map/render/page-v3.test.mjs`：取 #23 整份原件。差異只有同一組 import 的排列與暫存目錄前綴；兩邊都將測試收據留在隔離暫存目錄並清除，所有斷言不變。

其他檔案由 Git 自動合併。`pipeline/live.test.mjs` 精確等於 #23 原件加上段 1 的 `fs`／`syncBuiltinESMExports` import 與兩個未改寫的憑證測試，所以同時保留憑證隔離與每日 40 次上限。#8 子步驟沒有衝突，只增加文件／收據與八行裁示。

### 來源與保全

- 兩次歷史合併共改變 551 檔；550 檔的 mode 與 blob（Git 儲存的檔案原件）完全符合來源提交；唯一組合檔是上述 `live.test.mjs`。逐檔來源及 SHA256 見 [整合清單](jc10-integration-inventory.json)。原 `v35-stability-source-inventory.json` 保留為歷史收據，不回寫成這次驗收。
- `run-live.mjs`、`market-ingest.mjs`、`publish.mjs` 與 `market-v1.schema.json` 都與 #23 原件完全相同，沒有另寫執行行為。
- `CLAUDE.md`、`AGENTS.md`、憑證 loader、開發 timer installer 與其路徑測試完整保留段 1 bytes。產生區塊、JC-7 新增段、P4 預設憑證路徑與反斜線／雙引號／百分號 escaping 均未改。
- 研究 `judgment/`、`rubric/` 與 `archive/` 無差異。日曆採用原 #23 已審增量，不更改研究判斷或權重。
- 原 #9 相對共同來源的七個獨有提交，其 139 份文件／收據逐檔與段 1 基準 bytes 相同，包括 R026 安全停點、失敗與部署紀錄。
- `owner-rulings.jsonl` 只附加 #8 原有八行；基準前綴與 #8 的 R001–R024 原文 bytes 相同，#8 全部裁示原行也保留。
- `git diff --check` 提醒來源歷史收據有行尾空白及末尾空行；保留來源原件，沒有為了消除格式提示改寫收據。

### 測試

本票工作目錄內執行 `npm ci --ignore-scripts` 與 `npx --no-install playwright install chromium`。基準與整合候選使用相同 `package-lock.json`、同一份安裝依賴、Node `v24.13.1` 與 Chromium；沒有借用或修改主 checkout 的依賴。

基準 `68574d7` 的 `npm run test:imap`：539 pass、0 fail。整合候選結果與正負控清單列於本票 proof；測試均離線使用 fixture（合成測試輸入或封存資料），不是正式資料源或正式發布驗收。

原 #23 的 S1／S2／S3 分別涵蓋付費資料前的守門、官方掛牌變動的可信資料契約，以及告警工程；裁定 12 涵蓋後續既有修補的整合來源。新 head 仍須 Claude 依實際差異確認，舊審查與舊綠燈不直接當作本票簽字。

### 第一輪審查後的整合修正

Claude 在 `9c35b8d` 確認上述程式整合成立，但指出兩個 major：預設 CI 的八分鐘外層時間預算未承接原 #23 的十五分鐘預算，以及原 #23 的 55 項 monitor 測試沒有接回有效 CI。本輪將 `p4-ci.yml` 的產業地圖工作時間預算對齊原 #23，並在完整產業地圖測試之後接回原有 monitor 指令；測試內容、瀏覽器斷言與個別測試時間限制皆不變。

因本票先指向段 1，既有僅接預設分支的 `pull_request` filter 也加入本票指定的 `task/9-imap-1-v3-4-9`，讓堆疊 PR 實際觸發原檢查；其餘目標不擴張。這些是歷史合併之後的整合修正，來源及清單另記於 inventory 的 `integrationFollowups`，不回寫原 #23 的歷史清單。

遠端手動 hosted 入口實跑已確認既有 `ubuntu-latest` 目前選到 Ubuntu 26.04，而鎖定的 Playwright 1.59.1 不支援該平台；失敗發生在安裝 Chromium，產業地圖測試未執行。原有 runner 選項的相容修補未納入本次修正，原失敗輸出保留。專用執行器曾無登錄而排隊，同樣不冒稱通過。

本機完整對照已取得：基準 539/539（120.1 秒），整合程式 989/989（1472.7 秒），增加 450 項，兩次均零失敗。首次長測試以 exit 143 中止、沒有結束摘要；原件保留，不與重跑結果混用。整合程式與測試自該次重跑後沒有修改；後續新 head 的實際 CI 與審查狀態以本票 proof 為準。第一輪額度已用完，新提交未取得新的同 head Claude 審查前不能交付 Ready。

### R025 待決

R025 原文缺少 `evidence`、`status`、`supersedes`、`superseded_by`、`recorded_by`、`schema_version`，保留 #8 原始 bytes。額外離線負控證明：既有 synthetic approval 可通過；approval schema 缺必要欄位會拒絕；只將 owner basis 指向原 R025 會以 `G-ENG-02: owner ruling/source missing` 拒收；恢復原測試核准後再次通過。

合法補記方式仍待 Claude／裁示 owner 決定，不能自行補寫或回寫舊行。本票不把 R025 視為可用的新核准依據。

## Not proven

- 尚未合併 PR，也沒有部署、操作正式機／測試機、變更 systemd 或讀取實際金鑰。
- 未跑 `imap:preview`／`imap:live`，沒有真 FinMind 或 Telegram 呼叫、手機實收、一小時告警或連續十個交易日證據。
- 原 #23 已接受的動態 full→early 完整 consumer coverage 限制仍在；局部哨兵測試不等於完整發布。兩個 monitor 的原部署 STOP 條件保留：`production-monitor.mjs` 仍要求每日上限 20，預算模組已採 40，直接部署會將計數檔判為無效；本票不修改該執行行為。
- #8 的較新部署文件只作歷史記錄，不表示本票已採用下一段 v3.5.1 程式，也不表示本票已完成正式驗收。
- R025 合法補記與本票的新 head Claude 確認、遠端 CI 證據，以 proof 最新狀態為準。
