# Claude 審查：IMAP-R018 第一包（預登記＋歷史風險＋候選試作）

- 日期：2026-10-13(Tue)
- 審查對象：`/mnt/data/worktrees/jcv-courses-research`，branch `research/imap-backtest` `06bbc7e`；預登記 `f3d26587…`（凍結 2026-10-13 06:19:42 UTC，早於任何結果）；報告 `docs/specs/imap/research/2026-10-package1-report.md`
- 結論：**第一包 PASS；第二包可以開始收資料，但算任何績效前，預登記必須先補 v1.1（見下）。**

## 通過的理由

- 方法先凍結並單獨 commit，再算結果；Pi R2 §2.1～2.3 的防線（availableAfter、版本、退出、成本、唯一主判定、區塊 bootstrap、開發／檢查段 purge／embargo、開閱台帳）都已寫入。
- 風險三指標 coverage 照實報：全市場 20 日報酬 90.99%、60 日波動 87.54%、20 日成交值 99.09%；TPEx 60 日波動只有 78.23%，報告自己點出這可能讓第二包的 80% coverage 門檻不過，沒有事先保證。
- 不冒充時點正確：P1 cache 只當流程測試，`announcedAt` 不當公告證明；balance sheet 22 個期間版本矛盾全部保留並排除。
- 與官方封存逐筆比對 mismatch 0；獨立覆算通過；失敗與修正都留紀錄。

## 預登記 v1.1：第二包算績效前必須補

1. **加一組預登記的「財」年增版本**（W6）：W1 不變，只把 F 換成「本季營業利益 > 去年同季」（金融：淨收益與本期淨利都 > 去年同季）。理由：本人已被告知「財」相鄰季比較的季節性問題要等第二包結果再談；沒有預登記這組，結果出來後再加就變成事後挑選。列為次要比較，納入同一試驗 family 與 Holm 校正，不改主判定（W1 vs W2）。
2. v1.1 以獨立 commit 修訂，寫明修訂時間、理由，並記在開閱台帳上「修訂時尚未看過任何績效」；Pi 對預登記的審查意見若有必要修正，一併併入 v1.1。

## 候選掃描的發現（不影響 PASS）

- 前 10 名幾乎都是 20 日內大漲的小型股（例：8227 巨有科技 +66.9%、2305 全友 +62.9%、7772 耀穎 +44.8%）。**只看量價的掃描會撈到短線炒作，不是新題材。**
- 下一版掃描（標「探索 v2」，舊版快照保留）：加入月營收加速（R 代理）作為必要條件或第一排序鍵，成交值下限另做敏感度。在 v2 之前，本次 10 筆不進研究佇列。

## 第二包派工條件

- 先確認 FinMind 帳號實際限額與正式每日 20 次的保留方式；研究呼叫上限 180 次，超出即停。
- 資料只放 `/mnt/data/jcv-imap-research/`，上限 20 GiB；工程 2～3 週，超出即停下回報。
- 開發機安靜時段：2026-10-14(Wed) 00:15～06:30 不得有任何研究程序在跑（v3.3 WebKit 驗收需要 load1<8；nice 不會降低 load average）；週三 16:00～18:00 Podcast 時段不跑重運算。
- 在 v1.1 commit 與 Claude 確認前，只收資料、建母體與時點表，不算任何 forward 報酬或權重績效。

## 補充：Pi 預登記審查後的 v1.1 定案（Claude）

Pi 審查 `2026-10-13-preregistration-pi-review.md` 提出 C1～C8。Claude 逐條確認，**全部採納為 v1.1 必改**，建議文字照 Pi §4 原文落地：

- C1 W6（F 改年增）與配對樣本：取代本文上方第 1 點的簡述，以 C1 為準。
- C2 單因子描述表＋固定 29 項 Holm family；C3 A／B／C 證據層互斥、主檢定只在 A 層；C4 coverage／labelUnavailable／退出權重／notEvaluable 規則；C5 16 週同步 moving-block bootstrap；C6 固定分組；C7 資金與交易護欄操作化；C8 修訂與開閱證據。
- 預期：A 層（嚴格時點正確）很可能樣本不足而 notEvaluable，主要可用結果會是 B／C 層的「近似」研究結果。這是誠實結果，不為了得到主檢定而降低 A 層標準；給本人的結論要寫清楚是哪一層。
- 落地方式：Codex 下一次執行先以獨立 commit 寫 v1.1（附 UTC 凍結 receipt、逐 actor 開閱台帳），Claude 確認後才可產生任何 forward 標記或績效。

## v1.1 確認（Claude，2026-10-13 18:3x）

`research/imap-backtest` commit `5022136`（`2026-10-backtest-preregistration-v1.1.md`，凍結 2026-10-13 08:17:15 UTC，早於任何績效）逐節核對：C1～C8 照 Pi §4 原文落地、W6 在 C1、29 項 Holm family、16 週 moving-block bootstrap（seed 18013）、各 actor 開閱揭露均在。**PASS。**第二包可以在資料齊備後產生 forward 標記與績效；仍受本文「第二包派工條件」約束（安靜時段、FinMind ≤180、≤20 GiB、超出即停）。
