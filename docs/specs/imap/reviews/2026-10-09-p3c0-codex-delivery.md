# IMAP P3c-0 開發交付

日期：2026-10-09(Fri)。分支 `feat/imap-p3c0-approval-dates`，基底 `cd09ac2`。日期修正完成；真實管線 **STOP / G-DATA-02**，沒有新候選頁、packet 或 current。未開 PR，未操作測試／正式 VM。

簽核閘門要求明示 runDate，採 `decidedAt ≤ runDate` 與 `validFrom ≤ evaluationDate ≤ validUntil`；缺 decidedAt／validUntil 停更。assembler 不讀時鐘。run-live／run-core 的 live 入口接受 `--run-date`，run input manifest 在網路擷取前落盤；完整 inputs 與發布 manifest 同樣攜帶 runDate。systemd wrapper 在呼叫端以 `TZ=Asia/Taipei date +%F` 注入日期；已安裝的開發 service 接本 worktree，verify／daemon-reload PASS，未重新啟動 service、未改 timers。

a 的 12 句標題：Codex 依本人本次授權以原審核者身分重發日期紀錄。b：依派工中 Claude 明示授權重發。兩者 decidedAt=2026-10-09(Fri)、validFrom=2026-10-08(Thu)、validUntil=2026-12-31(Thu)，其餘原內容保留，新增 supersedes 綁舊檔路徑與 sha256。舊檔 bytes 未改；日期取代若變更角色／scope／proposal／bundle payload、hash 不符、分叉或沒有唯一現行紀錄，仍停更。gate 依賴的 adopted approvals 只有 a／b，沒有其他同類簽核需改。rubric effectiveFrom=2026-09-27(Sun) 已涵蓋目標日，未更動。

主工作樹 Claude P3b2 review 已 byte-identical 帶入；此舊複審不等於本次 P3c0 工程已由 Claude 複審。

實跑：`node 'lecture/新手投資講座/industry-map/pipeline/run-live.mjs' --run-date 2026-10-09 --evaluation-date 2026-10-08`。簽核通過；FinMind 17 次（user_info 1、資料 16）、cacheHits 0，包含 5 日端點全市場 raw／adjusted 價格、下市／停牌資料與兩市場指數。官方兩市場收盤及公司清單原始資料已保存，但 market snapshot 尚未完成、官方抽樣對帳尚未通過，不能稱為全部行情／對帳驗收。

離線用已保存且核對 hash 的來源重現 `G-DATA-02: window endpoint nonpositive`，沒有增加外部呼叫。第一個觸發是富林-KY 1341 的 2026-10-07(Wed) close 非正，導致對 2026-10-08(Thu) 日報酬計算中止。另有多檔非正端點，詳 `p3c0-market-diagnostic.json`。未把非正值改成前收、排除標的或替換來源，亦未修改市場閘門。財報快照、assembler、六分項、名次、席位、估值空間、seatExclusions、門檻價及 2026-09-18(Fri) 差異均未產生。

額度：預檢台北時間 2026-10-09(Fri) 03:04:14，used=143／limit=6000／remaining=5857／reserve=100；其後 16 次資料呼叫的帳面推估 remaining=5841，未再次查提供者，非即時剩餘證明。IMAP 當日原有 3 次＋本次 17 次＝20／20，未重設計數、未再發 FinMind 請求。

真實 run report：`/home/chenkuichen/.local/share/jcv-imap/runs/latest.json`。input manifest：同目錄 `input-manifest.json`。狀態：`/home/chenkuichen/.local/share/jcv-imap/site/status.json`（stopped、activeReleaseId=null）。候選頁／packet 路徑與 packet sha256：未產生。詳細收據：`migration/industry-map/p3c0-verification-receipt.json`。

`npm run test:imap`：310／310 PASS，含缺 decidedAt、未來 decidedAt、行情日早於 validFrom／晚於 validUntil、缺 runDate／validUntil、取代雜湊／scope 破壞、重複取代、手動 CLI 不帶日期零呼叫，以及原歷史／輸出／發布回歸。圖譜是主工作樹舊世代，IMAP paths missing，scripts excluded，已直接讀來源，不以索引缺錄推論不存在。

下一步須處理「全市場 raw close 非正／無成交時的口徑」，走官方資料及規格審核；不能由本次日期修正自行放寬 gate。今日額度已滿，保留 raw CAS 供離線分析；下一次 live 仍走完整預檢。日期修正不代表真行情發布成功。
