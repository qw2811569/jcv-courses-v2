# R76 full run initial failure summary

執行時間：2026-09-20（本機）
命令：`node docs/self-media/lecture/新手投資講座/run-all-checks.mjs`
結果：46 steps，29 PASS，17 FAIL，exit 1。

完整原始輸出：[full-run-initial.log](./full-run-initial.log)

## 真內容／真功能／真交付風險

| gate | 判定 | 證據 |
|---|---|---|
| `check-pen-market-game.mjs` | 真內容契約 | 實際教案缺「學員只有一個身份：股民」；與最新遊戲規則直接相關。 |
| `check-deck-fits.mjs` | 真版面功能 | 1024×768 第34–37頁溢出3px；1280×800 第25–32頁溢出4或34px，第34–36頁溢出71px。 |
| `check-doc-counts.mjs` | 真來源 schema 缺口 | 35張 extensions 中 `friday-reprice` 沒有 `audience`，不是 checker 虛構。 |
| `check-valuation-units.mjs` | 真內容算式風險，夾有解析噪音 | 輸出包含 CB 句「30.176×8=241.41」卻列235.42的實際矛盾；另有表格 HTML 被句法解析器誤切的噪音，需拆分處理。 |
| `check-cross-doc-facts.mjs` | 真內容缺漏 | 主稿 original-eight 缺「862→1,180元未還原+36.89%」官方目前口徑；跨文件 gate 因此失敗。 |
| `check-native-receipt-evidence.mjs` | 真收據證據風險 | current evidence 回報 `core equality receipt mismatch`；不能當成文字 fixture。 |
| `check-tracked-validation-assets.mjs` | 真交付／追蹤風險 | 多個現行 gate、game builder、asset 與 lib 檔在 clean checkout 不被追蹤；新 checkout 無法重現驗證。 |

## 過時 fixture／checker schema

| gate | 判定 | 證據 |
|---|---|---|
| `check-shipped-materials.mjs` | 舊 exact-string fixture | 依賴舊順位、籌碼措辭及舊 PS 文案；目前成品已有語義等價的新版本，不能直接視為內容全缺。 |
| `check-conditional-surface-mutation.mjs` | 舊 mutation anchor | 找不到 classroom 的固定「3661 conditional block」；基線語義 gate 已 PASS。 |
| `check-final-checklist.mjs` | 舊 receipt schema | 以 `course-artifact-sync-YYYYMMDD-rN` 當 native receipt round，但現行 manifest 使用 R75 native receipt 目錄；另需獨立重接 schema。 |
| `check-recompute-surface-mutation.mjs` | 舊 mutation anchor | 主稿找不到固定 JSON note 字串；不是 recompute baseline failure。 |
| `check-research-support-claims.mjs` | 舊表格 selector | 解析到0張20方向表（R0）；現行表結構／欄位已重排，需更新 selector。 |
| `verify-pen-market-projection.cjs` | 舊遊戲頁 verifier | 以舊 static page counter 判定，實際投影 deck 已是7個 section，檢查器期待的 `01 / N` 標記不存在。 |
| `check-interaction-time.mjs` | 舊 exact wording | 正文已有「簡短互動（參考30秒）」及可執行問題；coach 已改成直接提問，缺的是舊「選擇問答0.5分鐘」字串。 |
| `check-owner-status-behavior.mjs` | 舊 no-guarantee marker | mutation 只接受精確「不是報酬保證」；目前 classroom 措辭已改版，需改成現行語義錨點後再測 mutation。 |
| `check-run-all-wiring-mutation.mjs` | 被前置 baseline 阻塞 | baseline 先因入口 R75 rebuild label mismatch 失敗，mutation 結果不可解讀。 |
| `check-user-requirements-consistency.mjs` | 被前置文件 label 阻塞 | 同一個入口缺少符合 manifest local release 的「本輪 R75 重建」字串；U46 動態內容修正本身已通過獨立檢查。 |

## 需主責另判的混合／尚未足夠證據

- `check-shipped-materials.mjs` 的 exact strings 不能直接當真缺內容；需以現行主稿語義與必要錨點重寫 fixture。
- `check-valuation-units.mjs` 同時有真算式矛盾與 parser 誤報，應先把兩者分開。
- `check-native-receipt-evidence.mjs` 是現行收據 core mismatch，必須讀 receipt/raw bytes 定位，不能用改 assertion 處理。

本次未修改任何教材、gate 或 fixture；只有本 log 與本摘要。

