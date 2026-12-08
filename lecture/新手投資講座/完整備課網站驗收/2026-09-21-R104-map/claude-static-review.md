# R104-map 靜態覆核（actual Claude · 2026-09-21(Mon) 00:40 CST）

範圍：只讀，未改任何檔、未 build、未 commit/push/部署。教學 R88／Version 94 不在本輪。

## 結論

- **static GO（code＋數字＋腳本）：允許本地 build 與 VM 隔離 replay，但先修 B1。**
- **live-readiness：目前為零。** 無 replay 收據、無 `replay-approved-manifest.sha256`、`observer-approval.json` 仍 `PENDING_REVIEW`（刻意等審，不算缺陷；實測真 policy 現在會 throw `Financial PB not approved`，gate 有牙）。
- 分數／排名：本機以 fixture 重算，20 方向總分與 rank 全同 policy-check.json；金融維持 24 分、rank 14。

## 數字（獨立重算，非引用 comparison.json）

從 `raw-new/twse-financial-holding-balance.json`（sha 3e01dd59…）＋`twse-20260918-live.json`（sha 47f5b976…）以 Decimal 重算：12 家 PB 與 upside 與 comparison.json 逐列相符（誤差 <1e-12）。門檻 55.02 元／2.1764 倍正確。四家 115Q2、live 財報季 115/2 一致。approval 內兩個 sha（comparison 99ed3af0…、policy 9d14d07d…）與現檔相符。

## 阻擋項

**B1（本地 build 前必修）— 金融評分卡的 basis 會被印成算不攏的等式。**
`pipeline/score-view.mjs:92` 把 basis 內 ≥3 位小數一律 `toFixed(2)`。新 basis（`observer-policy.mjs:16`）含 `1.5929` 兩處，畫面會變成「25.28 × 1.59 ≈ 40.27元」，而 25.28×1.59＝40.20。這是「錯誤數值印給使用者」類；`verify-policy.mjs` 只斷言 policy 原字串（`includes('110.50')`），沒經過 score-view，所以 fixture 全綠看不到。全 20 方向裡只有金融這條 basis 帶 ≥3 位小數（我掃過），是本輪新造的。修法：basis 不要出現 4 位倍數（例：「國泰金110.50 ÷ 69.37（未捨入）→ 凱基金25.28 × 該倍數 ≈ 40.27元」），或用兩位倍數並讓乘積一致；改完重算 approval 兩個 sha。Witness：build 後抓金融卡 `估值驗算` 文字，解析「a × b ≈ c」斷言 |a·b−c|≤0.01；改回原字串必須紅。

**B2（核准 manifest 前必補）— 「分數不變」是同業選擇的結果，不是獨立事實，頁面要說出來。**
同一份 12 家表：4 家 PB 高於 2.1764、中位數 1.89；國泰金是 12 家第 3 低。評分只採國泰金 → 估值 0 分、留「估值空間不足10%」重大缺口。我在記憶體改 peer 實測：台新新光 +5.16% → 仍 24／rank 14；富邦 +19.19% → 28／rank 13 且**重大缺口消失**；中信 +27.77% → 32／rank 12。沿用國泰是 r72 連續性、偏保守，不算往上 cherry-pick；但新段落與 README 都沒交代「為何國泰而非富邦」。要求在 `renderFinancialPb` 加一句：評分列採國泰金（三家保險型最低）；改採富邦金估值分為 8。否則讀者會把「三組都不到 40%」讀成方向已被否定——這正是 root-review 自己列的禁用宣稱。

## 非阻擋（P3，可與 B1 同 PR）

- 「展開另12家金控」：12 家含上表 3 家，讀者會以為 15 家。改「全部12家（含上表三家）」。
- `26.71元` 出處是 `raw-new/kgi-h1-results.html`（公司新聞稿），新段落沒引；補來源或刪數字。
- 新 valuation.sources 用 market-wide 相對路徑（`raw-new/…`），其他方向用 repo 相對路徑；score-view 只顯示文字不做連結，無破鏈，但口徑不一。

## 發布腳本（比 R101）

stage／publish／replay／verify／register 五支 diff 只有：R101→R104 字串、baseline `db8a0148…`→`651e03f9…`、verify 的 old 目錄改 R101。邏輯零變動，R101 同邏輯已真 VM 通過。baseline 與 `current-materials-manifest.json` 的 `public_release_id` 一致；register 的 `baseline_release==old_release` 斷言可過。register 第 47 行會把「現行」段所有 `R101-map` 字樣覆寫成 R104（含 R101 邊界收據那行），與 R101 對 R97 的做法相同，留意不是 append。

**Replay 前要補的本地邊界收據**：R104 改到的 bytes 不只兩段——(a) 金融評分卡 basis／空間 4.3%→2.5%；(b) 新 `#financial-pb-comparison` 段；(c) 內嵌 payload JSON 中 2883 的 `valuationSpace`。R101 式 `local-boundary.json` 的 `only_changed_section` 要列這三區，否則會被迫放寬。

## registry 會不會改到教學

不會：`build-observer.mjs:151` 唯一 writeFileSync 是 `分享教材/market-observer.html`；register 只動 manifest＋三個索引 md，且斷言 `private_artifact` 序列化前後相等、frozen 三檔 sha 不變。教學 R88 安全。

## 對照 brief 兩個反駁

- 12 家表本身無 cherry-pick（全列、含兩家負值、按代碼排序、獨立重算相符）；風險在評分只用其中最保守一家而未揭露（B2）。
- 「達 40%」暗示：段落文字已寫「三組比較還不到這裡」「不能直接搬來當目標價」，沒有暗示達標；但 B1 的算不攏等式會削弱整段可信度。
