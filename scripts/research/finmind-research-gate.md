# P4 研究入口接共用閘

只涵蓋 `lecture/新手投資講座/assets/factor-event-study/` 的
`review-event-prices.py` 與 `review-event-prices-929.py`。
兩支 script 共用同目錄 `finmind_research_gate.py`，每個 point 自行啟動一次
P3 JSON CLI `send`；CLI 自送 HTTP，不把 permit 交回 Python。
批次依序送，第一次拒絕即退出，沒有排隊中的 worker 或自動 retry。

- `GATE_CLI` 預設 `/home/chenkuichen/app/jcv-podcast/podcast/tools/finmind-research-gate.mjs`。
- `JCV_FINMIND_GATE_CLI` 可覆寫 CLI，`JCV_FINMIND_GATE_NODE` 可覆寫 Node executable。
  測試使用 P3 PR #33 的受審 worktree；不代表主 checkout 已裝上該 CLI。
- entry ID 為 `P4:<repo-relative-script-path>`；每次傳 source SHA、程序固定 runId、
  唯一 attemptId、retry、URL、GET 與 timeout，JSON stdin/stdout 不經 shell。
- 42／43 原碼退出、明講不重試；CLI 缺漏、timeout 或不可信回傳也停止。
  HTTP 非 2xx 拒絕，redirect 不跟隨；若未來 caller 明訂 retry，必須重新呼叫 adapter、
  傳遞 retry 序號，每次取得新 attemptId 並重新扣帳。現有兩支入口沒有 retry。
- adapter 不讀 token/env 檔、不 init、activate 或另建帳本；正式實送沿 P3 固定的
  `~/.local/state/jcv-finmind-research/`。entry/sourcePath/SHA 的批准清單與 activation
  由整合工單處理。缺依賴／未批准／未啟用都不能送出。
- 中途失敗可能保留已取 raw 與上次完成的 receipt；本輪成功必須看本輪 exit 0，
  不可僅因舊 receipt 存在就判成功。

離線驗證（必須另外採用 loopback-only namespace，僅 synthetic credentials）：

```bash
JCV_FINMIND_GATE_CLI=/reviewed/P3/podcast/tools/finmind-research-gate.mjs npm run test:research-gate
JCV_FINMIND_GATE_CLI=/reviewed/P3/podcast/tools/finmind-research-gate.mjs python3 scripts/research/test_finmind_research_gate_mutations.py
```

parent receiver 逐筆對 descriptor／entry／attempt debit、實收與 CLI invocation；
mutation 在隔離副本批准 mutant SHA，讓它直接送 loopback，由原 success oracle 真正測紅。
覆寫 CLI 屬工程測試介面，不能作為同 user 惡意繞過的安全隔離。

## 分類與殘留

inventory 的五支 Python 中，以上兩支為非封存研究入口，本輪接線。
其餘三支位於 `lecture/新手投資講座/industry-map/archive/legacy-929/`：

- `pipeline/collect-market.py`：歷史全市場研究，含 data 與 user_info 直接呼叫。
- `q4-selection-20260917/fetch-comparison-flow.py`：歷史籌碼研究，直接 urlopen。
- `q4-selection-20260917/proof-extension/fetch-prices.py`：歷史價格研究，含 data 與 user_info。

P4 規則禁止改寫 archive，故保留原件，三支都列 `KNOWN_RESIDUAL / NOT_APPROVED /
NOT_COVERED`；仍能以 interpreter 執行，不等於已停用。本輪不宣稱全 P4 收口。
`migration/**` payload、frozen-inputs 與既有沙箱副本亦不在接線範圍。
正式 `industry-map/pipeline/**`（run-live、market-ingest、finmind-budget、raw-store 等）
是正式 consumer，本 lite 工單明確排除，不能一律套上研究錄音日 guard。
