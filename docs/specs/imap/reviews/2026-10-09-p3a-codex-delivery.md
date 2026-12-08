# P3a Codex 交付（2026-10-09(Fri)）

狀態：**實作交付，待 Claude 跨模型複審；T10 正式 assembled／即時試算未通過，不能放行 P3b。**

分支 `feat/imap-p3a-core`；base `03f664076647a84d59f585be4ceca4f2990e8baf`。worktree `/home/chenkuichen/app/jcv-courses.worktrees/imap-p3a`。所有修改與 commit 都在這棵 worktree。沒有 PR、合併、發布、current 切換、排程、SSH、正式主機操作或 Pi 呼叫。

## T0–T10

| 工作 | 實際結果 |
| --- | --- |
| T0 | 主工作樹新增／更新檔 byte-identical 匯入；Schema 與裁示原已相同者重新核對。`migration/industry-map/p3a-import-receipt.json` 逐檔記 SHA；T9 另記採用依據。 |
| T1 | 12 句 Claude 標題提案→Codex 反向審查全部 PASS→`2026-10-09-a.json`→簽核 SHA 綁定。未變更其餘研究欄位或原 8 句。 |
| T2 | 環境 FINMIND_TOKEN=false；指定 `.env.local` 有 FINMIND_TOKEN 行=true；未載入、印值、搬移或落盤。 |
| T3 | FinMind、TWSE／TPEx 對帳、21 必查＋20 雜湊抽樣、CAS raw 與索引、fixture 轉接器完成。端點契約用 synthetic fixtures 測試；真 FinMind 未試跑。9/16、9/18 archive 轉接器如實回 `source.status=incomplete`，正式 gate 不接受。 |
| T4 | 官方 2026 日曆已取得，含 URL／取得日／原始 bytes SHA。日曆及未知狀態測試通過；2026-10-09(Fri) 休市，最近交易日 2026-10-08(Thu)。 |
| T5 | 官方一般業、金控、上櫃財報 API 接妥；真快照 CAS 讀回涵蓋 20 檔。18 筆 EPS 缺 periodEnd，故窗口比較整版 STOP G-DATA-03，不產生「未過時」假結論。 |
| T6 | assembler、R119 席位／排除、到期路徑、標題、精確估值、thresholds、單一變動排名敏感度、三組 diff、雙次確定性完成。可用 synthetic 已簽核測資完整產出 assembled＋packet；實際 canonical 包尚不能出場。 |
| T7 | 11 閘門 fail-closed；本包 65 個明確破壞測試，外加 raw CAS 腐敗等保護測試。失敗不回傳 assembled／bytes／packet。 |
| T8 | adopted 判斷 SHA、規則 SHA、祖先 SHA、逐欄提案、role／scope、裁示有效狀態、review PASS 與 review SHA 檢查完成。部分取代但未有可機器確認 activeScopes 的引用拒收；本版只引用 current 的 R006。只驗紀錄，不宣稱驗身分。 |
| T9 | Pi B2 的 Claude PASS 出現後，按審查 SHA 原樣帶入兩檔；assembler 呼叫 projectPacket；packet Schema 與獨立 Python oracle 驗證通過。未自行實作投影、未呼叫 Pi。 |
| T10 | 歷史純計算：20 總分／六分項／名次／majorGaps／factorGaps 與 golden 全同，優先 3231、6213；同輸入 assembled／packet bytes 相同的 synthetic 驗收通過。**實際 9/18 assembled 與真即時試算仍未完成**，理由見下方。四項回歸全通過。 |

## 驗證

- `npm run test:imap`：281/281；P3a 新增 86，Pi B 採用 44，原有 151。
- `npm test`：64/64＋凍結檢查 PASS。
- `npm run check:frozen`：105 檔 PASS。
- `npm run verify:build`：隔離 outdir PASS；課堂與私人出貨頁原有 byte 差異只有資訊欄，沒有改寫原頁。
- archive、frozen-inputs、凍結引擎、valuation-math 相對 base 無修改。
- 無新依賴；沿用固定的 `ajv@8.20.0`。Node v24.13.1（契約 ≥22）。

收據 `migration/industry-map/p3a-verification-receipt.json` 包含 code／Schema／輸入閉包 SHA、測試數、65 個破壞測試名稱與 log SHA。

## 尚未完成／規格衝突

1. 18 個 EPS 模型缺 `valuation.eps.periodEnd`（Schema 只要求 value／window）；T5 的新財報比較要求此欄。沒有從窗口名稱、文件日期或模型 validUntil 猜。需 Claude 提案、具名審查與簽核補齊；現有 `2026-10-09-a` 只採用標題。
2. T10 要 `evaluationDate=2026-09-18`，但既有規則 effectiveFrom=2026-09-27，簽核 validFrom=2026-10-09。正式 assemble 保留 G-ENG-03／G-ENG-02。歷史驗算另標 `imap.historical-replay/v1`，不是 assembled、不是放行。需派工者接受此驗收區分，或另案核准可回溯規則／簽核；未偷偷延長有效期。
3. 指定 `archive/legacy-929/raw/` 的 2026-09-16 還原價 data=[]，沒有 9/18 的 FinMind 全市場、還原與窗口封包。9/18 官方收盤原件實在 `q4-selection-20260917/proof-extension/r89-observer/raw/`；轉接器明列來源，與既有 21 檔 fixture 逐股一致。缺歷史 5／20／60 視窗時回 null，並保持 incomplete，不能假造 market gate PASS。
4. 最近交易日 2026-10-08(Thu) 還早於新簽核 validFrom=2026-10-09；就算載入 token，仍須處理此歷史 admission 問題和 EPS 期末日。FINMIND_TOKEN 目前未在 caller environment；沒有讀取 env 值。
5. 真 FinMind 對帳、母體生命週期與單日價格例外尚未 native 驗收。上市新增可用原始公司基本資料的上市日綁 bytes；下市／停牌／價格例外要有官方 byte-bound record 才接受，缺官方原件就停，不把 FinMind 標籤當官方證明。端點上架時機與供應商缺新上市 60 日資料也會 fail-closed，未宣稱全市場 live 可用。

## 本機結果與重跑入口

`pipeline/run-core.mjs --historical-replay` 可重做 2026-09-18(Fri) 歷史驗算。`--live [--root 外部資料根] [--now YYYY-MM-DDTHH:mm:ss+08:00] [--release-id ID]` 是本機計算命令，缺件 exit 2，只回原因碼；不發布。root 預設 `~/.local/share/jcv-imap`，raw 拒絕存進 repo。

- 歷史 receipt：`/home/chenkuichen/.local/share/jcv-imap/historical-replay-20260918.json`（REPLAY_PASS_NOT_ASSEMBLED）；優先 3231、6213；條件追蹤 1303、1560、3017。
- 官方財報 native readback：`/home/chenkuichen/.local/share/jcv-imap/filings-native-probe.json`，20 檔來源與原件 SHA；窗口比較 STOP。
- live 預檢：`/home/chenkuichen/.local/share/jcv-imap/live-preflight-stop.json`，STOP G-DATA-03。沒有即時 20 方向總分／席位／相對 9/18 原因碼，因此不以歷史值冒充。
- 歷史首版 diff reasons=[]、before=null；這不是 live 與 9/18 的比較。

下一步：Claude 對本 commit 跨模型複審；補 EPS 期末日與歷史驗收決定；呼叫端供 token 後再真擷取／重價驗收。本包工程與新 Schema 不由 Codex 自審放行。
