# R85｜七個「未建同窗」方向的真實缺口

盤點日：2026-09-20(Sun)。只使用 repo 內既有資料，不取新數據。研究價格基準沿用 `2026-09-16(Wed)`；盈利窗口沿用 `2026Q3–2027Q2`／`2026H2–2027H1`。

## 可直接執行的結論

`research-model-manifest.json` 的七個 `unmodeled_directions` 已經落後於研究 corpus。七個方向不能再視為同一種缺口：

- **可用既有模型接線：先進封裝（日月光 3711）**。R82 新模型已取代舊 19.96 原型，基準稀釋 EPS 是 **20.93**；目前缺 manifest contract 與比較列，不缺模型。
- **已有季度條件橋、但模型品質／代表性仍有限：ABF 載板（欣興 3037）、重電／電網（華城 1519）、低軌衛星（昇達科 3491）**。可先如實接成 `conditional bridge`，不能改寫成已完成的公司指引型預估模型。
- **已有估值路徑，但不等於營運模型：金融（凱基金 2883）**。PB 比較已完成，且 manifest 本來就允許金融「有分數、無同窗營運模型」。沒有必要為了湊模型數硬建 EPS×PE。
- **已有年度預估橋，仍缺季度營運假設：醫材／隱形眼鏡（視陽 6782）**。同窗 EPS 與倍數敏感度都已算出，但分子來自兩家具名券商年度估計的窗口拆分，尚非可由營收、毛利、費用、稅與股數逐季重算的營運模型。
- **真正缺模型：塑化（南亞 1303）**。指定 corpus 只有方向敘述，沒有可重算同窗分子；個人歷史報酬不能代替未來盈利證據。

所以最小完成順序應是：**先接 3711 → 把 3037／1519／3491 明確登記為條件橋 → 保留金融 PB 例外 → 補 6782 季度營運橋 → 最後才新建 1303**。若產品只要求「20 方向都有可解釋評分」，金融已完成，視陽也已有足以判定 `<40%` 的估值橋；不應把「七方向全都要等 Q3 財報」設成共同阻擋條件。

## 逐方向盤點

| 方向／代表 | 真實狀態 | 現有檔案 | 可完成的最小動作 | 真外部依賴 | 「等 Q3 財報」裁決 |
|---|---|---|---|---|---|
| **先進封裝／日月光投控 3711** | **模型已完成、尚未接線**。R82 四季模型以公司 Q3 指引錨定，已列 Q4–2027H1 假設、業外、稅、NCI、稀釋分子、股數與 CB 敏感度。guide-mid 基準 EPS **20.9316**；舊 inventory 的 **19.96** 是已過期 prototype。模型仍未選定前瞻 PE，所以可宣稱「同窗盈利模型已建」，不可宣稱估值完成。 | `R82/research/ase/ase-model-output.json`；`ase-model-story.md`；`build-ase-model.py`；`source-manifest.json`；原始官方檔在 `ase/raw/`。舊原型在 `proof-extension/3711/root-scenario-recalculation.json` 與 `claude-research-reviewed-20260919.md`。 | 在 manifest 增列 3711 contract，cases key=`scenarios`、quoted case=`guide-mid`、EPS key=`four_quarter_eps_diluted_q2_share_basis`；將來源改指 R82 新模型並以 `build-ase-model.py --verify` 作算術驗證。若要列估值空間，另立可辯護 PE contract；沒有 PE 時照創意模式標示「有盈利模型，無可靠前瞻倍數」。 | **接線無外部依賴。** 若要把研究假設更新成實績，才需要未來 Q3 財報；若要印報酬率，需一個可辯護的前瞻倍數裁決。 | **過度門檻。** Q3 財報是事後驗證與更新，不是建立四季研究模型的先決條件。只有 CB 會計分類的精確 IAS 33 處理與 Q3 實際 bridge 拆解要等正式揭露；現模型已用敏感度誠實處理。 |
| **ABF 載板／欣興 3037** | **已有單一代表的季度條件橋、未接線**。R18 已逐季列 2026Q3、Q4、2027Q1、Q2，正常化 Q2 一次性業外，EPS 22.01、25x、空間 −42.74%。這足以解釋「目前不進 40% 候選」，但主要營運輸入多為法說外部轉述與研究假設；南電 8046、景碩 3189仍無同窗模型。 | `proof-extension/r18-unmodeled-directions-20260918.{json,md}`（3037 model/bridge）；`r18-direction-evidence-matrix-20260918.{json,md}`。指定 proof-extension 目錄未見 3037 官方法說／季報原件封存。 | 若方向評分只需一個代表：把 3037 登記為 `conditional_model`，contract 明列四季 EPS 合計與 25x 是研究假設，並把「單一代表、非全族完備」寫入狀態。若要求族群可比性：先補 8046、3189，而不是重算已有 3037。 | 要把證據升級為正式營運模型，需保存 3037 公司法說／Q2 財報原件，並取得 8046、3189 同口徑官方季報、股數與公司展望。Q3 實績不是建立 3037 bridge 的必要資料。 | **對 3037 是過度門檻；對三家公司實績比較不是。** 現有 Q2、7–8 月營收與明示假設已可建研究橋。Q3 財報只會驗證毛利／產品組合，不能被寫成「目前完全無法建模」。 |
| **重電／電網／華城 1519** | **已有單一代表條件橋、未接線**。R18 有 Q3、Q4、2027H1 分子，EPS 14.27、30x、空間 −39.38%；Q3/Q4 的淨利率與營收認列是研究假設。中興電 1513、亞力 1514仍未建同窗。R82 inventory 寫 14.27，方向矩陣另寫 15.69，兩個數字不一致；接線前須以結構化 JSON 為準並查清矩陣 stale 值。 | `proof-extension/r18-unmodeled-directions-20260918.{json,md}`（1519 model/bridge）；`r18-direction-evidence-matrix-20260918.{json,md}`；`R82/research/challenger-model-gap-inventory.md`。 | 先重跑既有 R18 builder／核對 JSON 與 markdown，固定 14.27 或產生明文 supersede；之後以 `conditional_model` 接 1519。不要等三家公司都完成才讓方向有可解釋分數。第二步才補 1513／1514。 | 正式族群模型需要三家公司官方 backlog、出貨／驗收口徑、Q2 財報與增資後股數原件。Q3 財報能提高工程認列精度，但不是列假設橋的必要依賴。 | **把 Q3 財報當起跑線是過度門檻。** 工程認列本來就需用情境而非假裝確定；現在可先完成 bridge 與失效條件。若要宣稱「Q4 實際毛利／認列已確認」，才必須等財報。 |
| **金融／凱基金 2883** | **評分與估值路徑已完成；營運模型刻意未建**。現有 PB 同口徑約 +5%～+23%，R82 review 亦以凱基金 +4.72% 作 comparable 例。金融以每股淨值、ROE、信用成本、OCI、併表與股數解釋，比硬套 EPS×PE 更合適。manifest 已明列 `scored_without_model_allowed: [金融]`。 | `research-model-manifest.json` 的金融例外；`proof-extension/r18-direction-evidence-matrix-20260918.{json,md}`；`R82/research/claude-admission-standard-review.md`。本輪指定資料未見一個獨立、可重跑的 2883 PB contract 檔。 | 不新增假 EPS 模型。把現有 PB 算式整理為獨立 contract（price、BVPS／PB range、併表與股數說明、敏感度），接進方向評分；模型計數仍明確排除金融。 | 若現有 PB 算式沒有封存輸入，需取得／封存 2883 最新官方每股淨值、股數與併表條款。月獲利可作趨勢檢查，不必等 Q3 財報才給方向分數。 | **過度門檻。** PB 路徑本就不需先等 Q3 EPS。只有要聲稱 Q3 ROE、信用成本或併表後 BVPS 已實現時才需新揭露。 |
| **醫材／隱形眼鏡／視陽 6782** | **已有年度預估橋與估值比較，仍缺逐季營運模型**。兩個同窗 EPS 是 19.3973（元大橋）／20.9847（永豐橋）；同業精華 1565 的 9/16 TTM PE 11.93 已補，推得 −0.04%／+8.14%；既有 11–14x 敏感度最高 +26.91%。這足以說「現有證據不支持 40%」，但不能宣稱公司營運模型已完成。 | `proof-extension/r84-visco/comparison.json`、`r84-visco/README.md`、`r84-visco/tpex-1565-pe-20260916.json`；R82 的 `research/raw/bwibbu-6782-202609.json`；`claude-admission-standard-review.md`（其中「缺 TPEx PE」段落已被 r84 supersede）。 | 建一份可重跑的 6782 quarterly bridge：把兩家年度估計各自拆成 Q3/Q4/2027Q1/Q2，逐季列營收、毛利、費用、稅、股數與新產能假設；保留兩條情境，不平均。完成前可接為 `annual-estimate bridge`，不能計入「公司營運模型」數量。 | 若 repo 內券商副本只有摘要，需原始報告或公司法說／Q2 財報原件來釘年度分子與擴產時程。沒有未來 Q3 財報也能以現有年度估計建立明示假設的季度橋。 | **等待 Q3 才能開始是過度門檻。** Q3 是驗證新產能與毛利的 checkpoint；建模可先做。若要求完全不用券商預估、只用公司實績，才會形成真外部依賴。 |
| **塑化／南亞 1303** | **真缺模型與可重算分子**。指定 corpus 只有方向敘述：「個人過往交易案例不是本輪未來 EPS 證據」。未見 1303 的同窗 EPS、產品利差／營收／毛利季度假設、股數 contract 或估值敏感度。 | `proof-extension/r18-unmodeled-directions-20260918.{json,md}` 的方向列；`r18-direction-evidence-matrix-20260918.{json,md}` 第 19 方向。 | 先定一個代表（若仍為 1303），以既有最近季實績為基底，拆電子材料、塑膠／化工與權益法，建立四季 bear/base/bull；每季至少列產品價差／利用率、營收、毛利或營益、業外正常化、稅與股數。再建立同業／歷史週期倍數敏感度。這是七方向中唯一需要從營運分子開始的新建工作。 | 需要 1303 官方最近季財報／法說、7–8 月營收、股數，以及足以支持主要產品價差與利用率假設的原件；指定 corpus 目前沒有這套封存輸入。Q3 財報可改善週期轉折判讀，但不必等它才建情境。 | **「一定要等 Q3」仍是過度門檻，但這裡確有原件缺口。** 應先用 Q2 基底建立可失效的情境模型；只有要把轉機寫成已進報表，才必須等 Q3。 |
| **低軌衛星／昇達科 3491** | **已有條件橋、未接線**。R18 有 Q3、Q4、2027H1，EPS 16.09、35x、空間 −60.88%；但 8 月年增含巨頻併表，Q2 EPS 含備料補償與業外，橋尚未完整拆有機營收、NCI 與併購後股數。因此它能支持「目前遠離 40%」，不能冒充完成的併購後公司模型。 | `proof-extension/r18-unmodeled-directions-20260918.{json,md}`（3491 model/bridge）；`r18-direction-evidence-matrix-20260918.{json,md}`；`R82/research/challenger-model-gap-inventory.md`；官方價格 `proof-extension/raw/3491-prices.json`。 | 先把既有結果登記為 `conditional bridge` 並明列三個未解項：有機／併表收入、NCI、實際股數。若要升格營運模型，補一個 acquisition bridge，把巨頻損益與少數股權逐季列出；不用重做題材敘述。 | 升格需公司併購／法說原件、巨頻併表分部、實際股數與少數股權資訊。指定 corpus 目前主要依公司轉述與 FinMind 財報資料，證據層級仍有限。 | **對條件橋是過度門檻；對併購後精準模型有真依賴。** 可以現在誠實建／接 conditional bridge；Q3 財報才可能提供有機與併表拆分，屆時再升級。 |

## 接線時必守的標籤

為避免把「有數字」誤報成「預估模型已實現」，建議 manifest／比較器至少區分：

1. `operating_model`：可由季度營收、利潤、業外、稅、股數重算；3711 屬此類。
2. `conditional_bridge`：有明示季度假設與同窗 EPS，但官方原件、族群覆蓋或併購拆分仍弱；3037、1519、3491 屬此類。
3. `annual_estimate_bridge`：把外部年度估計轉成同窗；6782 目前屬此類，不能計入 operating model 數量。
4. `alternate_valuation`：非 EPS×PE；2883 的 PB 路徑屬此類，允許評分但不增加營運模型數量。
5. `unmodeled`：連可重算分子都沒有；1303 目前屬此類。

在這個口徑下，七方向的即時狀態為：**1 個 operating model、3 個 conditional bridges、1 個 annual-estimate bridge、1 個 alternate valuation、1 個真 unmodeled**。這比「七方向未建模」更能直接安排研究工序，也不會把預估橋抬成已完成模型。

## 舊資料與衝突清單

- `challenger-model-gap-inventory.md` 的日月光基準 EPS 19.96 已被 R82 `ase-model-output.json` 的 20.93 supersede；後續不可再引用 19.96 作現行 inventory。
- `r18-direction-evidence-matrix-20260918.md` 寫華城 EPS 15.69；R18 結構化 JSON 與 R82 inventory 寫 14.27。接線前必須由既有 builder／算式裁決，不能任選一個。
- `claude-admission-standard-review.md` 多處寫視陽缺 TPEx 9/16 個股 PE；`r84-visco/` 已補到精華 1565 的 11.93x，該缺口已關閉。但 11.93x 是同業歷史 TTM 錨，不是視陽前瞻合理倍數。
- 「模型已存在」與「應列入波段候選」是兩個判斷。3711 接線後仍缺可靠前瞻倍數；3037、1519、3491 即使接線，現有條件橋仍低於 40%；6782 現有敏感度也未達 40%。
