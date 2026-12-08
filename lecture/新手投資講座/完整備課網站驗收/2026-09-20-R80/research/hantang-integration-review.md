# R80 漢唐模型獨立整合審查

審查快照：2026-09-20(Sun)。結論依 canonical `r80-hantang-model.json`、`r80-hantang-story.md`、producer、R79 frozen raw 與現有 consumer；沒有把 `.tmp` 反駁稿當成權威來源。

## 結論

模型可作為**明列假設的同窗情境估值**接入，不能寫成公司指引、確定預測或保守基準。獨立重算為：EPS 62.3090945147 × 18.49 倍＝1,152.10 元；相對 2026-09-16(Wed) 收盤 1,035 元為 +11.31%。接入後漢唐由 10 分升為 14 分，重大缺口只剩「缺Q4事件」，`eligible=false`，聯茂 66、智邦 56、緯創 54、光聖 54 的優先順位不變。

不應為了入選改催化或抬高倍數。即使假設催化三項全滿，漢唐最高 34 分，仍低於第四席 54；本模型只關閉「缺同窗估值」。

## 算術、來源與假設

- producer 在 `Q/proof-extension/build-r80-hantang.py`；`python3 -m py_compile` 通過。輸出列出的 30 個 input SHA-256／bytes 全部吻合，target 與 upside 可由未四捨五入 EPS 重算。
- R80 producer 是封裝、重定價與一致性層：它直接讀 `R79/research/hantang/02-hantang-model.json`；真正 raw-to-model 計算在 `R79/research/hantang/r79-hantang-model.py`。兩層都要保留，不能說單支 R80 producer 從 PDF／HTML 重建全部數字。
- 三期比率的正確分母日已修為：2025H1 用 2024-12-31(Tue)、2025H2 用 2025-06-30(Mon)、2026H1 用 2025-12-31(Wed)。producer 現由 observation 的 `opening_date` 產生標籤並防止誤寫成期末。
- 23.62% 是「半年營收 ÷ 期初已簽約未認列餘額」的最低觀測值，不是原合約的實際消耗率。更新版已撤回前推必然高估的斷言，明示未來誤差方向不確定。
- base 並不保守：營益率採 2026H1 的 19.788%，在近六季 13.879%–19.958% 區間上緣；歸母淨利／營業利益採 74.589%，近六季介於 51.02%–94.89%。後者未建模且是最大風險；新增敏感度顯示單改這一項，空間約由 -23.9% 到 +41.6%。
- 18.49 倍只能標 `research`。9/16 個股 PE 是官方同日數據，但七家公司、主業分類、是否含漢唐及採中位數都是研究選擇。去除漢唐後中位數為 19.725；採最低 14.24 倍時空間為 -14.27%。
- 190,586,698 股由實收資本額 ÷ 面額推得，以 2026Q2 與 2026-09-19(Sat) 快照夾擠，不是價格日直接股數快照。`derived_not_read` 與「若低估逾 1.2%，估值分歸零」應保留。
- 更新版故事已不再把業務限於特定客戶新廠，也改成「先假設工程按什麼速度變成營收，再估能留下多少獲利」，並補業外／稅／少數股權檢查點。語意可用。

## 仍有的可重現性限制

- `build-r80-hantang.py` 仍以當下 UTC 寫 `produced_at`，所以 producer 不是 byte-idempotent。正式 build 若要自動重跑，應改固定研究時間、`SOURCE_DATE_EPOCH` 或 `--check`；目前可把已凍結 R80 JSON 當輸入。
- `sources.research_debate` 與 producer 自身未列入 output input hashes；若將前者稱為 provenance，應一併 pin。
- R80 story 只列內部 JSON 路徑。教材顯示時應沿用 `map-2nm` 的官方 MOPS 法說 URL，另補官方財報、股價與 PE 的讀者可點來源；不要把 `docs/.../raw/...` 工程路徑直接印給學員。

## 已完成的接線

新增 `Q/pipeline/sync-r80-hantang.mjs`，由 R80 model 產生 deterministic `Q/proof-extension/r80-hantang-contract.json`，並同步三個 canonical consumer：

1. `research-model-manifest.json`
   - 漢唐登記為「先進製程廠務」模型，指向 contract adapter。
   - contract 以 numeric `price`、`price_date`、`cases.base.forward_eps`、`cases.base.pe` 配合既有 checker，沒有修改或放寬 checker。
   - 從 `unmodeled_directions` 移除先進製程廠務；現為 12 家、11 個方向、11 家有可比倍數。
2. `proof-extension/latest-comparison.json`
   - 新增 2404：price 1035、forward EPS 62.30909451474612、PE 18.49、未四捨五入 value 1152.0951575776558、gap 11.313541794942594%。
   - `multiple_quality=research`，並 pin R80 model 與 adapter SHA。
3. `pipeline/direction-score-inputs.json`
   - `baseUpsidePct=11.31`、`comparable=true`、`multipleQuality=research`、`priceDate=2026-09-16(Wed)`。
   - 四因子維持 0／0／0／1；catalyst 三個布林維持 false；來源列到 R80 model、官方 9/16 收盤與同業 PE raw。

依授權先以已接線 score input 重跑 R80 producer，再跑 sync；模型目前記錄 post-integration canonical snapshot：14 分、`major_gaps=["缺Q4事件"]`、valuation 4。30 個 input pins 再驗全部吻合。sync 隨後連跑第二次，四個輸出 byte-identical。

`check-research-support-claims.mjs` 共 370 checks，漢唐 model／contract／comparison／score 的算術綁定均通過；唯一 failure 是主稿仍寫「11家」，而 manifest 已是 12 家，這是 root 已接手的主稿更新。`check-direction-scores.mjs` 目前只因 private／after-class／observer 尚未重建而報三個 consumer mismatch；不是評分算術失敗，root 重建後再跑即可。

## root 尚需接入的 consumer

- `課堂主稿.json` 的 `map-2nm`、研究覆蓋數字與表格：使用 12 家／11方向／11可比，並保留本模型限制。root 已接手。
- `factor-status-view.mjs`、`build-course-materials.mjs`、`pipeline/build-observer.mjs` 不需直接讀 R80；它們已有共同入口 `direction-score-inputs.json`，重建即可。
- `r72-fixed-model-reprice-20260918.json` 若繼續宣稱涵蓋所有已採模型，應補漢唐；同一 target 對 9/18 收盤 1,125 元的空間是 **2.4089%**，不可沿用 9/16 的 +11.31%。
- `course-transfer-current.md` 現仍說沒有替漢唐前瞻模型加分，接線後應改成「已補明列假設的同窗情境，Q4事件仍缺」。這是靜態 handoff，不會由 build 自動更新。

## 尚未關閉的研究缺口

- 2026Q4 具名、定日且連到獲利的公司事件仍缺，必須保留重大缺口。
- 歸母淨利／營業利益的波動原因未拆解，對 EPS 的影響大於認列比率選擇。
- 同業集合的「主業為廠務／無塵室」仍是人工分類；官方產業碼不能證明這個質性分類。
- 股數不是 9/16 當日直接快照。
