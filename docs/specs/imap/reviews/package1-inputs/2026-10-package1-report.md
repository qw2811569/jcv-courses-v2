# IMAP-R018 第一包交付：預登記、歷史風險、候選試作與局部代理流程

第一包私有計算與本機 readback 完成，**待 Claude 複審，第二包尚未啟動**。截點一律為 **2026-09-15(Tue)**，不代表今日行情。FinMind、官方行情網路端點及 webhook 呼叫均為 **0**；GitHub 查讀／branch 推送另記交付收據。沒有回測績效、規則／判斷／packet／P3 變更或部署。

## 方法先凍結

- 預登記：[2026-10-backtest-preregistration.md](2026-10-backtest-preregistration.md)。方法 commit：`f3d26587f263f984529be733b05d498186a88b81`。
- 凍結時間：2026-10-13(Tue) 06:19:42 UTC；方法 SHA256：`711fb44bb5ad3e882d5824cf90c04ff64f67602e39a3cc5a7f4d6a6f03a23c51`。見 [freeze 收據](2026-10-package1-freeze-receipt.md)。
- 研究 worktree：`/mnt/data/worktrees/jcv-courses-research`；branch `research/imap-backtest`；base `05e73f0f55131013d75b18df6bcfe248c8045eb0`，是建立當刻 `feat/imap-v33-continuous` 的 commit。其他 agent 後來推進該 branch，不影響本研究已記錄的基底。
- 先用 `--no-checkout` 僅寫方法文件與 Git metadata；指定 `v33r4/done.txt` 出現且 `exit=0` 後才落地程式、開始計算。共用環境先 revision21 PASS，依賴收尾後重讀 revision22 PASS，均在 native jcv-code-dev／P4；測試／正式主機沒有操作。
- Pi R2 §2.1～2.3 已納入：五組權重的 exact raw weights／歸一化／去因子門檻、代理與業別口徑、availableAfter／版本、更正與退出、20／60 日、兩市場基準、成本與不可成交、唯一主判定及區塊不確定性、開發切點與60日 purge／embargo、檢查段開閱紀錄。已知後段行情事件，不稱盲測。
- R2 三份依據與 IMAP-R018 單筆原文／source hash 在 [authority-manifest.json](evidence/package1/authority-manifest.json)；不修改主工作樹 canonical 或舊工作樹。新的 code 只在 `scripts/imap/research/`，不匯入 live pipeline。

## 三指標與 coverage

A4 原件唯讀入口為 `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3/lecture/新手投資講座/industry-map/archive/legacy-929`。TWSE／TPEx calendar 分開讀後確認61個交易日完全相同，為 2026-06-22(Mon)～2026-09-15(Tue)；只讀截至截點的61份 price＋61份 adj，不使用 2026-09-16(Wed) 日行情。

20日報酬取21個完整有效 raw／還原價點，起點2026-08-18(Tue)；60日波動取61點／60個 simple returns、樣本標準差×√252；20日平均成交值取2026-08-19(Wed)起20個市場交易日的 `Trading_money`（元）÷20，已知0保留、缺列不補。還原價僅為 `providerAdjustedNotEventVerified`，不冒充逐事件已驗的投資人總報酬。

| 母體 | 檔數 | 20日報酬 | 60日年化波動 | 20日平均成交值 | 三項齊全 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 全市場普通股快照 | 1,975 | 1,797（90.99%） | 1,729（87.54%） | 1,957（99.09%） | 1,729 |
| TWSE | 1,084 | 1,054（97.23%） | 1,032（95.20%） | 1,076（99.26%） | 1,032 |
| TPEx | 891 | 743（83.39%） | 697（78.23%） | 881（98.88%） | 697 |
| 20代表股 | 20 | 20（100%） | 19（95%） | 20（100%） | 19 |

封存 universe 共1,976檔，CFI `ES*` 普通股且上市日<=截點後為1,975；2938上市日較晚，明列 `notYetListedAtCutoff`。非普通股排除原件 `raw/excluded-securities.json` 一併保存 hash 與完整快照。universe 是2026-09-16(Wed)觀察快照再按上市日篩選，**不是歷史 PIT 全市場保證**；下市／轉市場仍須第二包重建。

| 缺件原因（公司數可重疊） | 20日報酬 | 60日波動 | 20日成交值 |
| --- | ---: | ---: | ---: |
| 無有效原始收盤價 | 159 | 213 | — |
| 明確無成交價點 | 66 | 118 | 0不刪除 |
| 缺還原價列 | 21 | 27 | — |
| 缺原始行情列 | 18 | 24 | 18 |
| 上市暖機不足 | 3 | 12 | 不以缺行情補0 |
| 任一原因缺件總檔數 | 178 | 246 | 18 |

20日成交值窗有63家公司出現已知零成交；這是20日金額窗，與21個價點窗的66家不是同一分母。61日內有同日停牌通報的公司7家；恢復日期空白一律 `suspensionOpenEndUnknown`，不推定持續停牌、不把缺列自動叫停牌。代表股3491在2026-07-15(Wed)有無成交／無有效原價與同日停牌通報，所以60日波動缺件；20日報酬與成交值仍可算。沒有補價、跳日或重排代表股。

代表股取已採用 `2026-10-09-c.json` bundle，核對 approval hash，依 directionId 1～20 原序完整列欄。這是事後現行代表股的歷史描述，不稱2026-09-15(Tue)前已選定名單，也不拿它做無存活偏誤回測。

## 候選試作

凍結條件為 meanMoney20>=NT$10,000,000，且 A `abs(return20)>=15%` 或 B `最近5日meanMoney／其前20日meanMoney>=2`；負報酬同樣掃描。B的兩窗不重疊，共25交易日；波動不作資格或排序。先排代表股、必要缺件／無有效端點與未達門檻，再依「雙路達標、成交值比、絕對價變、market/code」固定排序。

全母體1,975筆逐一留條件／理由快照，**eligible 155筆，2026-W38 上限選10筆，其餘145筆標 `weeklyCap`**。本研究初始週台帳為空、同週同公司去重函式有測試；這是一次靜態試作，不啟用週更或正式 queue。若將來另派增量掃描，須輸入／保留原週台帳，不拿空台帳當去重證明。沒有達標就空清單，不硬湊10。

所有selected只標「非代表股待分類」／`pendingResearch`，理由僅為行情／流動性變化；不判研究方向、缺貨、新題材或推薦。代表股排除20筆、20日報酬缺件178筆、成交值缺件18筆、流動性未達957筆、無任一路條件1693筆；理由可重疊，不加總成母體。

## 局部代理流程與做不到的

P1 `/home/chenkuichen/app/test/data/finmind-cache` 僅唯讀既有 range-cache，不呼叫 P1 API、不觸發 cache miss 或 FinMind。來源保留 `payload.fetchedAt`、原欄位與 hash；`announcedAt` 不作原始公告證明。

| 來源 | 檔案／代碼 | 原列數 | 去重期間數 | 矛盾期間數 |
| --- | --- | ---: | ---: | ---: |
| financials | 19／7 | 200 | 88 | 0 |
| revenue | 139／31 | 2,201 | 608 | 0 |
| balanceSheet | 10／3 | 75 | 24 | 22 |

financials 依明示 cached period mode 做單季轉換；不按 EPS／營收形狀猜。累計減前累計、H2減可驗Q3的流程有邊界測試；mode仍是P1的解讀，未當作官方 first-vintage。相鄰單季 F 改善與 G 毛利差各有6檔可算（財報7代碼）；R 的連續6個月YoY加速有23檔可算（營收31代碼）。聯集母體31，逐股保留缺件與期間。balanceSheet有22個期間出現不同 cache 版本，全部保留 variants 並排除，不悄選最新。

**V／R／G 同業百分位未產出，TTM EPS未採用，時點正確 eligible=0，績效=未計算。** 原因為首次版／原公告時間、EPS股數基準、十檔以上可比當期同業母體均未驗；金融淨收益／淨利映射亦沒有擅自套一般公司公式。算術可跑通不等於PIT、全市場財務coverage或五組權重已驗。程式中的availableAfter gate與未知／未到時點案例通過測試；資料缺時保留null，沒有以法定期限或擷取日偽裝實際可用日。

## 驗收、失敗與開閱紀錄

- 14項 synthetic 邊界測試 PASS，含CSV全母體匯出回歸；實測紀錄 [package1-tests.txt](evidence/package1/package1-tests.txt)。不跑遊戲／UI／部署或不相關全repo測試。
- native run2 完成於2026-10-13(Tue) 06:43:46 UTC，nice19／worker1、RLIMIT_AS=2,147,483,648 bytes，peak RSS585,600KiB（約572MiB）。計算、獨立覆算均nice19、單一計算程序，不安裝依賴。資料／中間產物約0.11GB，在 `/mnt/data/jcv-imap-research/`，低於20GiB。
- 304個source檔在讀入前後／全流程結束hash一致；[input-manifest.json](evidence/package1/input-manifest.json)與[output-manifest.json](evidence/package1/output-manifest.json)。新程式沒有網路行情呼叫入口。
- 獨立程式以Decimal／不同方差算法核對2330、3324、5904、4747、2882、3491，含分割／金融／缺件陰性案例，數值或null皆符合；coverage、順序、candidate cap／代表股排除及全部output hash回讀通過。
- 原封存官方2026-09-15(Tue) raw close／volume／money與provider比對：TWSE1,077、TPEx868可比且一致，mismatch0；另有無可解析／缺provider列TWSE3、TPEx19，以及普通股母體未見官方截點列各4。詳 [readback-final.json](evidence/package1/package1-readback-final.json)。**未完成全窗口官方雙來源、逐事件還原或當日新聞雙證；這些數值只供私有研究，不作外部發布稿。**
- 首跑在候選CSV匯出因欄位不一致失敗；修正僅加所有列的 `selectionOrder=null`，不改方法／權重／門檻／窗口。失敗目錄與log保留，兩跑risk JSON／CSV bytes相同；eligible／selected語意同樣核對。首次獨立覆算又因誤要求缺件樣本全61點而中止，改為核對既定缺件政策，沒有刪掉不利樣本。見 [failure-and-change-receipt.json](evidence/package1/failure-and-change-receipt.json)。
- 首跑、重跑的逐artifact程式開閱台帳與Codex新鮮readback台帳分存；schema抽讀發生在凍結後／done後／首跑前，但當時沒有精確記時，明列有界區間而不捏造時刻。已接觸2023～2026檢查期間的描述性資料，`hasSeenInspectionPerformance=false`；不聲稱檢查段完全未看。後續看績效或改方法仍須追加台帳，解封後新版本算探索。
- 所有完整原始結果包含失敗版本都在資料root；Git只交程式、文件與約1.2MB私有review evidence，不把39MB逐日window audit或整份raw塞入repo。完整 audit 可由下表路徑查讀。Git review CSV僅將CRLF轉為LF，所有parsed fields逐格相同；native資料未改，[格式轉換收據](evidence/package1/csv-review-format-receipt.json)保留兩種hash。既有rubric／judgment／packet與舊worktree無本任務寫入。

## 第二包資料預算

**估算維持144～180個FinMind成功calls，不在本包執行或保證齊備。** 按原R2的完整9年保守估數 Q=36、M=108，損益＋營收 Q+M=144；加BVPS balance為2Q+M=180。實際截止2026-09-15(Tue)的可用季／月較少，但不因此先縮減預算或忽略修訂／遲報。P1局部cache不足以證明可以免補全市場，balance矛盾反而需明確版本來源。

官方行情優先約2D=4,500請求（D=2,250估數），官方營收若採用約216請求；申報／first-vintage、歷史普通股生命周期與退出對價、公司行動、兩市場總報酬基準／年度業別期限表須另列來源矩陣。144～180不含無上限重試、逐公司版本／metadata補抓；本包沒有核對token方案或shared provider實際限額，不把獨立研究計數器當新增平台額度。

第二包仍待Claude複審通過後另派，先驗權限、研究時段與正式每日20次保留額度。預算>180、資料>20GiB或工程>2～3週即停下具體回報。TPEx本截點60日coverage僅78.23%，也不能據此預先許諾多年全市場主判定的80% coverage門檻會通過。

## 私有交付入口

| 產物 | 完整本機位置／Git review副本 |
| --- | --- |
| 全市場／20代表股風險 | `/mnt/data/jcv-imap-research/package1-run2/risk-{all,representatives}.{json,csv}`；[全市場CSV](evidence/package1/risk-all.csv)、[代表股CSV](evidence/package1/risk-representatives.csv) |
| 逐日有效點與缺件 | `/mnt/data/jcv-imap-research/package1-run2/risk-window-audit.json` |
| 全條件／eligible／selected | `/mnt/data/jcv-imap-research/package1-run2/candidate-{snapshot,eligible,selected}.json`；[snapshot CSV](evidence/package1/candidate-snapshot.csv)、[selected JSON](evidence/package1/candidate-selected.json) |
| 代理原列／矛盾variants／算術 | `/mnt/data/jcv-imap-research/package1-run2/proxy-plumbing.{json,csv}`；[CSV](evidence/package1/proxy-plumbing.csv) |
| 總結／sources／outputs／負載 | `package1-run2/{summary,input-manifest,output-manifest,runtime}.json`；[summary](evidence/package1/summary.json) |
| 停牌／非普通股完整理由 | `package1-run2/{suspension-policy,universe-exclusions}.json` |
| 開閱台帳 | `package1-run{1,2}/inspection-access.jsonl`＋`/mnt/data/jcv-imap-research/inspection-access.jsonl`；[human台帳](evidence/package1/human-inspection-access.jsonl) |
| 失敗與驗收 | `/mnt/data/jcv-imap-research/receipts/`；[readback](evidence/package1/package1-readback-final.json) |

重算用 `scripts/imap/research/package1.py --help` 指定唯讀A4、P1 cache、judgment／approval與**新**out目錄；必須nice19，既有out拒絕覆寫。完整命令在run2 time收據。`verify_package1.py`做獨立覆算／官方封存比對。這些腳本只供第一包靜態重現；未接排程／發布。

交付commit、private remote readback與0-webhook確認另見 `/mnt/data/jcv-imap-research/receipts/git-delivery-receipt.json`（commit後產生，不納入自我引用commit）。Claude可依 [package1-acceptance.md](package1-acceptance.md)及上述原件複審；此報告沒有替Claude簽字，也沒有授權進入第二包。
