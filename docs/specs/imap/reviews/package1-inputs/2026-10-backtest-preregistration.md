# IMAP 機械代理研究方法預登記 v1（IMAP-R018 第一包）

本計畫在任何本次風險、候選、代理或績效輸出被讀取前凍結並單獨 commit；commit SHA、UTC 時刻及檔案 SHA256 寫入獨立 receipt。研究 owner 為本人，執行為 Codex，跨模型複審為 Claude；第二包須待第一包複審通過後另派。日期均由 `datetime` 產生完整西元年與星期；JSON 同時保留 ISO date 與 `dateLabel`。本文件是私有研究方案，不是交易建議或規則採用。

依據：主工作樹 `lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl` IMAP-R018；`docs/specs/imap/discussion/2026-10-13-strategy-r2-{synthesis,codex,pi}.md`，尤其 Pi §2.1～2.3。receipt 保留這四份原件 hash；主工作樹與既有 imap-charts-v3 的 dirty files 不改、不清。

## 1. 研究問題、證據分層與禁區

問題是：已知的機械財務代理與往後 20／60 交易日相對市場表現的關係，以及五組固定權重的差異。代理不重建完整現行 100 分：不回填人工「轉」、缺貨、同品漲價、Q4 催化、當時研究 EPS、合理價、研究扣分或席位。

主表固定分開：`timingVerifiedFirstVintage`（公布時間與原始版本成對驗證）、`timingApproximation`（保守時點近似）、`revisionUnknown`（修订未知）。後兩者不得升格為嚴格 PIT。第一包僅算歷史風險、行情候選及局部代理流程；不讀／產生 forward 報酬標記、權重績效或檢查段績效。已知後段市場事件，因此第二包是回溯檢查，不是盲測。

本次結果一律私有；不改 rubric、judgment、方向／代表股、排序／席位、criticalCodes、packet、P3、排程或正式服務。產物不接 publish pipeline。三項風險僅描述指定面向；近期漲幅不是高估、波動小不是無永久損失、成交值不是可成交保證。

## 2. 時點與版本契約

每筆記錄 `periodEnd`（會計期間）、`sourcePublishedAt`、`versionEffectiveAt`、`fetchedAt`、`availableAfter`、`availabilityBasis`、`sourceHash`、`vintageId`、`timingApproximation`、`revisionUnknown`，另存原始 date 的語意。缺欄位用 null 及原因，不以擷取／出表日期冒充公告日。

訊號日 s 取該市場當日 18:00 Asia/Taipei 的 `signalAsOf`；所有輸入須 `availableAfter <= signalAsOf`，價格必須是 s 或以前的原始價格。已驗精確公告／版本時間：`availableAfter=max(sourcePublishedAt,versionEffectiveAt)`；只有公告日期：保守設次一市場交易日 18:00（而非當日上午）。盤後訊號進場最早為次一市場交易日開盤；不得按同日收盤買入。修訂版只自修訂公開時間可用，原始與修訂版分存，不覆寫。

僅有法定期限時，不自動填日期。第二包先做版本化年度／市場／業別／假日／例外期限表，附每列官方法源 URL／hash；沒有法源列或遲報／例外未知者，`availableAfter=null`，不入已驗主樣本。近似列須有該表適用列，固定延遲 5 個市場交易日，設其 18:00，並另跑固定 10 日延遲敏感度。這仍不能排除事後更正值洩漏，主表明列 `revisionUnknown`。月營收不一律假定每月 10 日已知。

第一包的 P1 cache 沒有原始公告／first-vintage 證據時，僅為帶明確假設日期的 `plumbingOnly` 計算測試；不聲稱 historical available，不算任何 forward 績效。不得使用 P1 `announcedAt` 欄名作公告證明。

## 3. 母體、缺件與公司行動

第一包 A4 截點固定 `2026-09-15(Tue)`，最多讀到這一天的 price／adj；封存可能有之後檔案，一律不入計算。universe 只作該封存普通股快照（TWSE／TPEx），不當多年歷史母體；記 universe 建立時間與上市日，若建立時間晚於截點，主表明列 `snapshotNotHistoricalPIT`，不宣稱當時完整母體。ETF、權證、特別股、興櫃等非普通股排除，逐證券別保存排除數。不能僅靠今日四位代碼判定歷史普通股。

第二包逐截點重建當時普通股母體與代碼生命週期：上市／上櫃／轉市場／停牌／下市／更名及合併，包含後來退出者；暖機不足、新上市與缺件公司留原母體分母。今日行業／研究方向不倒灌歷史。金融業按當期官方分類，非金融與金融分表；跨業 EPS／營益口徑不得混用。

收益用公司行動處理序列，訊號估值用當時原始价格與同股數基準 EPS／BVPS，禁止未來還原價倒灌估值。驗除權息、分割、減資、合併與價格／EPS／BVPS 股數基準；provider 還原價尚未逐事件雙證時，標 `providerAdjustedNotEventVerified`，稱「供應商還原價變動」而非已驗總報酬。不把零／非有限／負價當有效收盤，不跨市場休市日補點。

每指標與截點分開報原母體、可計算數、coverage、缺件原因與原因可重疊計数、退出／上市不足／停牌／無成交數。未知不填零或低分。價點窗口不得跳過缺日再向前拉長；流動性明確無成交的金額 0 保留，資料缺漏不能當 0。停牌須有事件證據，不能由缺列或零價自行推定；無事件庫時保留 `suspensionUnknown` 與 `missingRow`／`noTrade`。

第二包全市場有效性主張的最低 coverage 為：每市場每訊號日 >=80%，且 >=80% 的預定訊號日達此值；退出對價未知權重 <=1%。未達仍交全部負結果與缺件，但限稱可計算子樣本。金融因子組另報，不以缺 R／G 填 0 混入共同主樣本。資料越齊公司不自動視為較佳。

退出與不可成交持倉留隊列：現金對價／合併換股按公告與實際支付日；停牌暫沿用最後已驗價格標 stale（不視作可賣出），復牌重新估值。退出對價未知者報權重，事前損失敏感度固定為最後已驗市值的 0%、50%、100% 損失三種；0% 僅為上界假設，不是零報酬填補。不得刪股或假定最後一天可賣。退出／小公司缺件偏重時不作全市場有效性結論。

## 4. 代理精確定義

同一截點先取 available 的累計報表轉單季：Q1=Q1 累計；Q2=H1−Q1；Q3=9M−H1；Q4=FY−9M。金額與 margin 使用同一合併／個體、幣別與單位版本，不混合口徑；EPS 原則取原始单季值，累計 EPS 相減只在股數基準一致且原件證明可比時可用，否則 `epsShareBasisUnknown`。TTM 四單季缺一不可。

`V`：非金融用 `earningsYield=TTM_EPS / rawClose`，EPS <=0 或缺件為不適用（另報排除及全母體敏感度，不偷填 0）；金融用 `bookYield=BVPS / rawClose`，BVPS <=0 不適用。價格與會計基準要可比。於同市場、當時官方細行業的合格同業做 midrank 百分位 `100*(rankAverage-0.5)/n`（ascending，高 yield 高分）；n>=10，不足不臨時合併業別救值。PE 與 PB 分表，不平均／取交集成公平價。

`F`：非金融同口徑相鄰單季營業利益後季>前季為 100，否則 0；金融同口徑淨收益與本期淨利後季均>前季才 100，否则 0，缺任一為 null。營益率與 EPS 另列、不作 F 得分必要條件。這是滾動機械代理，不用現行固定 2026Q1/Q2 的研究 level 回填。

`R`：非金融最近 6 個已 available 月份且每月有上年同月收入，前提上年收入>0；`YoY_m=rev_m/rev_(m−12)−1`，`acceleration=mean(YoY 最近期3月)−mean(YoY 前3月)`，按同市場當期行業 midrank 轉為 0～100（n>=10）。月份為會計月份，不是原始 date 所在月就自動視為公告月。金融 R 不適用。營收加速不是缺貨證據。

`G`：非金融相鄰單季 grossMargin=`grossProfit/revenue`，revenue>0，`deltaMargin=後季−前季`，同市場當期行業 midrank 0～100（n>=10）；金融不適用。毛利改善不等於同品漲價。grossProfit／revenue 及 F 的 operatingIncome 沒有 canonical component mapping 時保留缺件，不以名稱近似猜值。

極端值不事後刪：合法有限數值以 midrank 抑制影響；零／負分母、非有限、重複矛盾值、異常股數口徑列缺件，保留原列與原因。所有 primary 比較只在同一四因子完整非金融樣本，另報各組 available 的樣本敏感度；不能把後者的母體差異解釋成權重改善。

## 5. 五組固定比較與門檻

每項代理都在 0～100；組合 `score=Σ(w_i*factor_i)/Σw_i`，缺有權重因子為 null，不把剩餘項自動重新歸一化。以下為精確 raw weight；表列分數使用有理數，顯示才四捨五入。

| 版本 | V | F | R | G | denominator | normalized percentages |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| W1 偏好對齊機械代理 | 20 | 10 | 16 | 14 | 60 | 100/3, 50/3, 80/3, 70/3 |
| W2 等權 | 1 | 1 | 1 | 1 | 4 | 25, 25, 25, 25 |
| W3 去估值 | 0 | 10 | 16 | 14 | 40 | 0, 25, 40, 35 |
| W4 去財改善 | 20 | 0 | 16 | 14 | 50 | 40, 0, 32, 28 |
| W5 估值＋財 | 20 | 10 | 0 | 0 | 30 | 200/3, 100/3, 0, 0 |

W1 對齊現行可代理部分的相對最大權重，不是現行 100 分。R／G 對缺／漲的替代只是研究假設；轉與催化不納入。金融只做 W5 附表，不拿五組非金融主比較外推金融／人工層。

主排序不使用現行 50／40 分席位門檻。固定每市場 score 的 top 10%（`ceil(n*0.1)`）與 bottom 10% 標記對照，n>=50；同分以當期代碼生命週期 ID 升序決定固定組數，另揭露邊界同分數。附錄固定 normalized score>=60 的門檻敏感度，縮滿分仍同 0～100，比較同共同完整樣本。去因子不沿用未歸一化 50 分門檻。沒有達標就空組，不為湊人數降低 60 門檻。

不做第一包風險扣分。第二包也不從結果挑扣分值：只附固定兩個探索敏感度（W1 減 10 分 iff annualVol60>60%；W1 減 10 分 iff moneyMean20<NT$10,000,000），不自動採用；所有負結果一起報。

## 6. 第一包風險與候選（先凍結再算）

交易日按 A4 calendar 在 TWSE／TPEx 分別核對，日檔列 date 必須等於檔名及目標年／日；若 calendar 只有共同市場，明列共同日曆假設並用兩市場有列日交叉核對，不把週末當交易日。

- 20 日報酬：s 含 21 個市場價格點，`adjustedClose_s/adjustedClose_(s−20)−1`。完整 21 點都需有效 raw 與 adjustedClose，上市早於起點，任何缺點顯示 null 及原因。這是完整窗口政策，避免端點雖有值但中間異常無揭露。
- 60 日年化波動：61 個合格原始／還原價點產生 60 个相鄰 simple 日報酬；樣本標準差（ddof=1）×√252。不得用 60 價點產生 59 報酬，或跳缺日接成相鄰日。
- 20 日平均成交值：s 含最近 20 市場交易日原件 `Trading_money`（元）和除以 20。明確無成交的 0 保留，缺列／非有限／負值不補，缺一即 null。不以 close×volume 冒充成交值。

全市場與 20 代表股各一份私有表；代表股沿已採用 bundle 的原順序取 code，仅作當前參照名單，不稱在截點前已選定；固定全欄同序、不依風險重排、不加紅綠／安全危險燈。每列附 as-of、窗口起訖、有效點數、狀態、來源與缺件。

候選試作一次（不是啟用週更）。先排代表股、上市暖機不足、任何必要價格／成交值缺件、明確無成交或停牌端點。最低 meanMoney20>=NT$10,000,000。兩路條件 OR：A `abs(return20)>=0.15`（正負都掃）；B `meanMoney5/meanMoneyPrevious20>=2.0`（分母>0，前20是 s−24～s−5，最近5是 s−4～s；共25交易日，零成交保留）。波動不作資格／優先排序，避免 60 日缺件阻擋可算20日候選。

固定條件來源排序：兩路都達標優先，接著 moneyRatio5toPrevious20 降序、abs(return20)降序、market、code 升序；無 B 比值記 null，排序當最後，不填 0。候選每 ISO 週最多10、同公司／市場轉換生命周期同週只留一次；先保留所有 eligible 再 cap，超額記 `weeklyCap`。第一個試作既有本研究候選台帳為空；未來同週重跑讀原始台帳而非清空去重。無達標留空。日期由程式算 ISO week（含年）。理由只稱行情／流動性變化，欄位分類固定「非代表股待分類」，不判方向或新題材。

每次保存全部原母體條件值、bool、去重／排除原因、eligible、selected、未採用／待處理狀態。候選以後跌了或代表股變更也不可刪舊快照。候選來源與正式 bundle 分離，不加席位、不寫 judgment、不進 P3 推薦榜。

## 7. 第二包窗口、基準、成本與績效命名

原始多年資料目標 `2018-01-01(Mon)`～`2026-09-15(Tue)`，必要暖機最大 trailing5年可另列既有資料，但不在第一包取得；不足按規定 null，不临時縮窗。每市場每週最後交易日 18:00 訊號，標記每筆同股 20／60「市場交易日」而非個股有成交日；尾端沒有完整未來20／60標記則 immature，各窗分開計。

兩市場基準固定 TWSE TAIEX／TPEx OTC Index，各按股票 signal 時所屬市場。主標記口徑採股票經事件驗證總報酬與市場 total-return index；僅有價格指數時另做股票原始價格與同市場 price-index 對照，不混 adjusted/price 為主超額報酬。封存還原價非總報酬已驗時不能叫 benchmark-adjusted 總報酬；可交限制明列的 provider-adjusted 附錄。

訊號後標記 `labelReturnH=TR_close_(s+H)/TR_close_s−1` 只描述關聯，不是可成交組合。交易模擬次日開盤才進場；主交易組合每市場 top10% 內最多20股、等權，每週重平衡（週後次日開盤），相同持股沿用，不以標記 horizon 假定每週20／60日獨立持倉。20與60日標記均報；另外 20／60日定期持有隊列只為預定探索附錄，各一 sleeve 等權，不外推主交易 NAV。

每方向手續費14.25bps（買／賣），賣方證交稅30bps，滑價每方向10bps；roundtrip 78.5bps。不採當沖稅或佣金折扣；成本敏感度固定50%／100%／200% base，跟踪換手。NT$10,000,000 的研究组合 notional，每日買賣各 <=前20日平均成交值1%；不足僅部分成交、剩餘資金现金，不能把平均額保證为執行能力。缺 open／volume、停牌、無成交、開盤即漲停不能買／跌停不能賣時不成交；需官方限價／成交證據，不以有 close 假定可執行。訂單最多等待3市場日後買单取消、卖单保留 pending 及 stale，回撤／退出权重照報，不能抹掉不利持倉。

歷史倍數分位僅附錄敏感度：訊號日前 trailing5年同口徑日倍數，有效樣本至少1008交易日且日历跨度>=4年；PE>0且<=200、PB>0且<=30，排除比例必報。不臨時改值界救樣本。25／50／75分位用線性 type7（h=(n−1)p）固定算法；PE×同窗TTM EPS，PB×BVPS，各自分列，不替代合理價；forward EPS 未有當時預測版本證據不使用。

## 8. 主判定、護欄與不確定性

唯一主效果：檢查段 60 日總報酬標記的 top10% 對 bottom10% 的同市場超額差（百分點），在五組共同完整樣本上比較 W1 對 W2 的每週差的平均，先每市場每週等權，再兩市場各50%。報所有W1～W5、20／60窗口、原始均值、樣本與95%區間，W3～W5及20日都是預定次要項，不能選最高一組代替主問題。主效果若benchmark/公司行動/coverage gate不足則 `notEvaluable`，不換另一較好指標。

不確定性採同步時間區塊 bootstrap：每塊13週（>=60交易日），兩市場／全部股／全部版本同塊抽，1000 replicates，seed=18013；不得將 stock-day 當獨立試驗。至少8個完整13週塊才報区间，否則報樣本不足。所有版本／窗口構成同一次試驗family，次要推論用 Holm校正（alpha .05）；年度、業別、流動性、規模、新上市／退出按固定分组報描述性結果，不靠最好的子組宣稱改善。

不以主均值單獨改權重：還須 W1 相對 W2 的扣成本交易收益方向一致、最大回撤不惡化超過5pp、年化波動不惡化超過5pp、coverage達門檻、退出未知權重<=1%；這些是提案護欄，不是自動採用。嚴格／近似／修訂未知三類各報，若方向不一致稱資料敏感；成本與退出敏感度、換手、缺件、不可成交、樣本數及所有負結果同表。另需未參與調整的前瞻驗證；人工層用真正前瞻台帳，不回填。

## 9. 開發／檢查切點與防偷看

開發 signal 範圍 `2018-01-01(Mon)`～`2022-12-30(Fri)`，但開發標記20／60均不得跨過 `2022-12-30(Fri)`；對無法成熟的末60市場交易日 signal 做 purge。固定 calendar boundary=`2023-01-01(Sun)`；每市場自 boundary 起前60個市場交易日完全隔離（embargo，不产生檢查 signal），第61個才可作檢查 signal。實際第60／61日由驗收市場calendar算並寫 receipt，不手猜日期。檢查止 `2026-09-15(Tue)`；未成熟尾部各窗不算。特徵可用訊號前已 available 的開發／隔離資料暖機，未來標記不准暖機。

開發段先完成日期、口徑、公告、更正、生命周期、公司行動與不可成交測試。檢查段不參與挑選分位算法、門檻／樣本政策／扣分。權重五組全部預先固定；不先挑開發最好組才報它。開發過程新增版本也登記探索，不混預定family。

`inspection-access.jsonl` 為append-only開閱台帳：`actor`、`provider/model`、UTC時刻、`purpose`、`datasetScope`、`resultType`、`artifactPath`、SHA256、`preregistrationCommit`、`knownMarketHistory`、`hasSeenInspectionPerformance`、`changesAfterAccess`。凍結前先記 Codex 已讀R2討論／現行rubric與既知2023～2026事件，但未看本次任何風險／候選／代理／績效結果；第一包讀歷史風險／候選會記 `resultType=package1Descriptive`（屬檢查期間資料接觸），不虛稱檢查段完全未看。

首次第二包績效解封以原件hash/方法SHA記錄由誰何時看過；任何 agent 的檢查段績效開閱也算。解封後改權重、因子、window、缺件／排除、threshold 或修bug都留下舊方法／結果與理由、試驗總數；新版本標探索，原檢查段不再當獨立驗證。程式bug修正不得悄悄抹掉不利結果。

## 10. 執行、資料與下一包預算

done.txt 出現前只讀檔／寫文件；其後計算、檢查、checkout 用 `nice -n 19`，單一worker，`RLIMIT_AS<=2GiB`，native BLAS threads=1。程式／文件 worktree `/mnt/data/worktrees/jcv-courses-research`，branch `research/imap-backtest`，base為建立當刻 `feat/imap-v33-continuous` commit，記精確SHA。資料／中間／manifest／receipts只在 `/mnt/data/jcv-imap-research/`；第一包優先原件唯讀與串流，不重複搬大archive，不向P1服務觸發回填。網路行情、官方資料端點與FinMind本包0呼叫；不取多年資料，不讀secrets。

第二包預估 D=2250市場日、Q=36季、M=108月：官方價格约2D=4500请求、營收若走官方约2M=216请求；FinMind僅損益表／月營收 Q+M=144成功calls，含BVPS balance为2Q+M=180成功calls。首次版本、歷史母體／退出、公司行動、基準／期限表另列官方來源矩陣；這不是已證明全資料只需144～180。重試、metadata、權限不符或逐公司回填不藏在估數內，若總額超180、2～3週工程、20GiB研究資料上限就停下回報，不自動超額。正式每日20次不挪用；同帳號共享限額須先驗，研究獨立計數器不等於平台新額度。

第一包報告回覆實測coverage／候選數／代理缺件，第二包預算是否仍成立；不因本包缺件就獲多年取數或第二包授權。交付方法commit＋code/report commit並推private branch，0 webhook；保留完整manifest、測試／負載／環境receipt供Claude另案複審。
