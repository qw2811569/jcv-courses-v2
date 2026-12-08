# IMAP P3b2 開發交付（待 Claude 工程複審）

分支 `feat/imap-p3b2-live`；基底 `cae2baeaf7768dbdcb092f30b6d235e91379a369`。沒有 PR，沒有正式／測試 VM 部署。主工作樹規格、本人裁示及 periodEnd 審查的 byte-identical 匯入見 `migration/industry-map/p3b2-import-receipt.json`。

## T1 簽核

依 Claude 已完成的 PASS 審查建立 b 的 adopted approval，綁判斷包與規則 bytes；2026-10-09(Fri) approval gate PASS。原始 open 提案保留供離線重現，另存 `research/proposals/2026-10-09-periodend-adopted.json` 作為採用紀錄，批准綁該份 bytes；沒有修改 b 判斷包。此簽核只採用 periodEnd，不能代替本次實作的 Claude 工程複審。

## T2 金鑰與額度

`finmind-credential.mjs` 逐 byte 比對 `FINMIND_TOKEN=`；其他行不解碼、不解析，取得該行立即停止。只有值留在記憶體並送入 HTTP Authorization header。任何傳輸／解析錯誤只輸出固定原因碼，不記錄原文。`user_info` 只保存 used/limit/remaining/reserve/checkedAt，沒有保存原始帳戶資料。

每次執行先查 user_info；最低剩餘門檻＝預估 16 次資料呼叫＋100 次 P1 保留額度。這是保守的開發預設，不代表掌握 P1 同時用量。所有 FinMind 呼叫（含 user_info、失敗、重試）在送出前持鎖寫入台北日期計數，20 次即停；不同程序共用。資料快取以完整資料集／日期／data_id 查詢為鍵，讀 CAS 解壓後驗 sha256；損壞即停，不重新下載補洞。無即時重試。官方端點不扣 FinMind 次數。

額度 API 依 FinMind 官方說明：<https://finmind.github.io/api_usage_count/>。舊 `run-core --live` 轉至受保護的預覽管線，不再留下直接 live 取價入口。

## T3 2026-10-08(Thu) 真實試算

**STOP：G-ENG-02，approval outside validity window。** 指定 evaluationDate 為 2026-10-08(Thu)，b 的 validFrom／decidedAt 都是 2026-10-09(Fri)。預檢先擋，不浪費 P1 共用額度。三次實跑（直接 CLI＋兩次真 systemd service，含最終 kernel flock）合計 3 次 user_info、0 次行情呼叫；每次 report actualCalls=1。最後 user_info 快照：used=30、limit=6000、remaining=5970；IMAP 當日計數=3/20。這是提供者當下額度快照，並非個股行情。

尚未進入行情擷取、官方對帳、財報快照、assembler 或 packet。沒有當日合格數字，因此六分項（轉／缺／漲／財／估值／催化）、名次、席位、空間、門檻價、seatExclusions、9/18 差異原因碼都不得用歷史／合成資料補上。以下所有列的日期皆為 **2026-10-08(Thu)**：

| 代碼 | 方向／代表股 | 總分 | 六分項 | 名次 | 席位 | 估值空間 | 門檻價／seatExclusions |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3231 | ODM／伺服器／緯創 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 2345 | 高速交換器／智邦 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 3017 | 散熱／奇鋐 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 2344 | NOR／一般DRAM／華邦電 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 6213 | CCL／聯茂 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 6442 | 光通訊／矽光子／光聖 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 3661 | ASIC／世芯-KY | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 6781 | BBU備援電源／AES-KY | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 1560 | 半導體製程耗材／中砂 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 2330 | 先進封裝／台積電 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 3037 | ABF載板／欣興 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 1519 | 重電／電網／華城 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 2404 | 先進製程廠務／漢唐 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 2327 | 被動元件／國巨 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 6446 | 藥品／CDMO／藥華藥 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 2883 | 金融／凱基金 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 3029 | 資訊服務／零壹 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 6782 | 醫材／隱形眼鏡／視陽 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 1303 | 塑化／南亞 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |
| 3491 | 低軌衛星／昇達科 | 未算 | 未算 | 未算 | 未判定 | 未算 | 未算 |

狀態及完整來源收據：`~/.local/share/jcv-imap/runs/latest.json`、`state/finmind-calls.json`、`site/status.json`。primary current 不存在；不能聲稱 10/8 新版已發布。

## T4 候選頁

實作 `render/candidate-page.mjs`，只讀 assembled 的白名單投影；兩時鐘、預設狀態不明、研究提醒、20 方向、六分項、選擇裁決、空間與所有可用估值的門檻價。無估值標未採用；無優先席呈現 §9.1 現金句。狀態讀取失敗、版本不合或逾期都不顯示正常。表格在手機改為逐列卡片，保留 th。

真實候選頁尚不存在。明標合成的 UI 示範：`~/.local/share/jcv-imap/demos/synthetic-only/index.html`；**不是 10/8 行情，不能用於研究或發布**。Playwright 1280／390／375 無 pageerror、無 document 水平溢位；全部 served bytes 的私有路徑、私有檔名、秘密 canary、https 外連與大小檢查皆有故意破壞測試。此最小版未做 §9 的熱度地圖、個股搜尋、版本紀錄 UI。

## T5 本機發布、回滾

S0 kernel flock → approved input 再組裝 → S5 固定四個 staged files → 重讀 staged bytes 做 S6 → 複製到 releases 重驗 → rename current。四個 served files 只有 index.html、data/stocks.json、packet.json、release.json；完整輸入、程式閉包（含 schema／research inputs）、內部 manifest、receipt 都在 site 之外。保留最近 60 個交易日的 served 版本，保護 current 與可回滾前版；內部收據保留。

S8 不論前置日曆／輸入／輸出閘門成功失敗都原子寫狀態；失敗不覆蓋上一版的回滾指標。連續兩次失敗寫本機 notification queue；通知外送通道由 O1 另案指定。watchdog 每 30 分鐘檢查版本與期限，未知或逾期顯示 stale。遇中斷留下 budget/publish mkdir lock 會停更，不盲目刪鎖；確認沒有相關程序後才能清理該把鎖。

合成演練在 `~/.local/share/jcv-imap/evidence/synthetic-publish-drill/`；兩版真檔案複製、原子切換與回滾，回滾 14 ms（≤60秒）；receipt=`~/.local/share/jcv-imap/evidence/rollback-drill.json`。故意弄壞價格、輸出 canary 或已發布雜湊，確認 current 不誤切。**這只是合成的本機流程證據，沒有真行情發布／回滾驗收。**

回滾：`node "lecture/新手投資講座/industry-map/pipeline/rollback.mjs"`（實際 primary 目前沒有前版，會照實拒絕）。

## T6 開發 VM user timer

live metadata 已核對 instance=jcv-code-dev、project=serious-courage-498515-g0；shared-context revision 2 check PASS。linger 原已 yes，沒有 enable-linger。兩 timer enabled/active，18:30／20:00／22:00 weekday、Saturday 10:00、watchdog 每 30 分鐘，皆 Asia/Taipei。

本輪用核准交易日曆限定前五個市場日：2026-10-08(Thu)、2026-10-12(Mon)、2026-10-13(Tue)、2026-10-14(Wed)、2026-10-15(Thu)。日曆排程日期範圍為 2026-10-09..15（10/8 首次是在 10/9 執行）；15 日後沒有自動續跑。10/9 官方休市，會以 10/8 最新已完成交易日重試，仍被簽核生效日擋住。第二批五日需另行延伸排程，不能把尚未經過的五日／十日試跑報成已驗收。

真 watchdog service Result=success/exit 0；真 live service Result=exit-code/exit 2（G-ENG-02）。排程器能啟動流程，不等於行情流程已 PASS。P1 批次時段未由 O1 提供，**尚未驗證避開 P1**；目前依本 brief 明示時間做有限開發試跑。

停用：

```bash
systemctl --user disable --now jcv-imap.timer jcv-imap-watchdog.timer
systemctl --user stop jcv-imap.service jcv-imap-watchdog.service
```

重建 user units：`bash scripts/imap/install-development-timers.sh`；安裝程式只允許本開發 VM、來源 check PASS 且 linger=yes，否則停下。

## 驗證與待辦

`npm run test:imap` 303/303 PASS；`npm test` 64/64＋frozen PASS；`npm run check:frozen` 105 檔 PASS；`npm run verify:build` PASS。byte-identical import、archive／legacy、frozen inputs 的原件守門仍通過。圖譜索引屬主工作樹的舊世代，IMAP 來源路徑缺錄，已逐檔讀來源而未以圖譜不存在推定程式不存在。

待 Claude：本次工程跨模型複審、明確決定 10/8 市場日與 10/9 簽核日的語意如何處理（需要新提案／簽核，不能由實作者回填）、讀真實行情及官方對帳後再給 20 方向表與實際候選頁／packet；完成前五日與後五日的真試跑、O1 P1 批次時段確認及通知外送。整體交付狀態是 **IMPLEMENTED_WITH_LIVE_GATE_STOP / PENDING_CLAUDE_REVIEW**。
