地圖停在 10/30，是因為 10/31–11/14 現存 73 次執行全部 STOP（檢查未通過而中止）；同日基線誤擋已修，但最新官方財報仍缺三股，尚無可證實的恢復日期，也沒有證據支持金控或 KY 在來源中永遠抓不到。
你現在不用簽核更換代表股；先由 Assistant 確認文件提交後的檢查，再交審查，官方缺件則須靠後續正式收據確認是否補齊。
**目前已知：`7322426` 與原主線 `dc18af9` 的 118 個 G-DATA-03 檢查位置及條件相同，rebase 後的 `cc4c329` 也未修掉這兩個條件，不能只升版就宣稱恢復。本任務選 (c) 修同日基線選取，主機程式檢查已綠；財報只有來源確實補齊才成立 (a)。一般／第一上市公司的本季申報期限可推算到 11/16，金控依法可於 11/30 前補正，但這兩日不是 API 補齊或地圖恢復的保證。尚未證明三股有永久不涵蓋，故不把更換代表股的 (d) 當成已必要；若改缺件政策，仍須提案→簽核。證據到期另屬 (d) 的研究工作，不是這兩次 G-DATA-03 的原因。**

## 診斷範圍與目前可用證據

本文件完成 brief 第 1–4 項中可由現有原件確認的診斷，保留 118 個觸發位置與 15 組對照表，並新增正式原件的離線回歸。fixture 是測試用的固定輸入；本次使用原始官方回應與雜湊綁定的 admission（官方資料准入收據），不是先前的合成骨架。程式提交只改同日行情准入的基線選取與 run-live 接線，不改財報缺件政策、研究判斷或帳本；本次續補僅修改文件，查公開法規、公司公告與資料集說明，未呼叫資料來源 API，未把公開網頁當成正式資料已補齊的證明，也沒有部署或重跑正式流程。

| 項目 | 本次核對結果／界線 |
| --- | --- |
| 工作位置 | JC-51 worktree；分支 `task/51-10-30-g-data-03`；host 實際回報 `jcv-code-dev.asia-east1-b.c.serious-courage-498515-g0.internal` |
| 正式來源版本 | `7322426749e678205681b244a00ddad599c0d286`，下文簡寫 `7322426` |
| 主線比較點 | 初查點 `dc18af9fedd3cf6eff49e5e88b1a78b565ca1b35`；Assistant 已 rebase 至 `cc4c3293e117dcc2a499f142d0c34cd9d05ce2bb`，本次修正起點 HEAD 為 `2b33ebfed8d307d862bf6341470145bed715fe7c` |
| 落後數 | 初查 `7322426..dc18af9` 為 **132**；目前 `7322426..cc4c329` 為 **135**。這是提交圖的可達差集，含舊歷史與 merge，不是 135 次發布修正 |
| 正式機唯讀收據 | `/home/chenkuichen/.local/share/shepherdr/worktrees/jcv-ops/task-11-task/.tmp/ops11-native/20261115T074338Z-31ed98fd/stdout.txt`；本次只讀，SHA256 `6fc2eb12f56db094ed3ce92182566abef66e47b712133dad579dbd00708d14c8` |
| 上述收據證明 | `jcv-imap.service` 最近執行 11/14 10:00 台北，約 15 秒後 exit 2；`latest` 投影是 STOP／G-DATA-03／runDate 11/14／scope full；網站 current 為 `releases/20261030-2000-df56be70` |
| 上述收據未證明 | `latest.json` 全文、每次 attempt、具體 throw 訊息、哪支股票或事件、10/30 後是否曾發布再回退、網站內容日期；releaseId 的日期不能代替 `release.json` 的 marketTradeDate |
| 正式封包對應 | 同收據 `manifestMismatches=[]`，manifest SHA256 `dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78`；本次另核 repo 內原 manifest 的排程相關檔案雜湊均符合 `7322426`（見下） |
| 環境入口檢查 | 已讀 `AI_CONTEXT.md` revision 136；`shared-context.py check` 在 sandbox 回報 `Read-only file system: .../.shared-context.lock`，主機重試未取得結果而取消；**沒有 PASS**，不據此進行 VM／GCP／部署操作 |

原封包 manifest：[candidate-manifest.json](reviews/evidence/2026-10-30-r031-c1-full/candidate-manifest.json)。它的 12 個相關排程檔（下方有直接觸發點的檔案，扣除 run-core，再加 publish）逐檔 SHA256 都符合 `7322426`。`run-core.mjs` 不在 manifest，是開發用入口；不是正式排程缺檔。這次直接核對清單，不用過去報告取代本次比較。封包背景見 [原包備份報告](reviews/2026-11-12-prod-bundle-backup.md)。

本次圖索引 `jcv-courses` 的 generation 是 2026-10-08，指定八檔全為 `not_tracked`，沒有找到 runLive／runCore／publishRelease 節點。因此結構與完整性結論改以本次兩版 `git show`、原碼讀取及全目錄字串清查為據，沒有用圖索引的空結果宣稱程式不存在。

## 第三段原件定因與修正

### 原件完整性與重播界線

本次讀 Assistant 複製到本工作樹的 `.tmp/ops14-copy/`，沒有修改維運目錄或副本。第三段來源是 `native/20261115T171913Z-093222bb/files/`；`SHA256SUMS` 的 **663／663 個檔案**均核對符合，其中 656 份是抄回的資料原件，其餘為清單／探針等收據。維運記錄秘密掃描零命中；本任務未開 env 或憑證。

| 證據 | SHA256／界線 |
| --- | --- |
| 第三段 `SHA256SUMS` | `11f3d34c9052eb507253d433ee5245ca71049f2d66da2e4edf289996e7234c37` |
| `copy-manifest.json` | `7a167a739c989ceb7332a9b3ac0e0a77ea42e6a227ee91acfdeaca3b29a8ac55` |
| `third-source-map.csv` | `30fb925796d377b3dcb63d222f15f476d20374d6b2d1bd96d68027b4fc91b0d1`；511 筆 index 對應 |
| 未抄回的 `calculations/20261030-2000-df56be70/inputs.json` | 66,532,204 bytes，超過維運單檔上限；僅核 SHA `4a1b086994ddcccdf92285bae2b7f1a871ab98842dc5f4cbd26e38854ab8b2b8`，**沒有其全文** |
| 可持續重跑的測試原件 | [fixture manifest](../../../lecture/新手投資講座/industry-map/test/fixtures/gdata03-prod/manifest.json) 鎖 4 份完整 admission 的原始 decoded SHA，以及 14 份 raw 的 compressed／decoded SHA、URL、fetchedAt、index SHA；不把整個 `.tmp` 入庫 |

缺的完整 inputs 沒有用假資料補造。baseline market 及其立即前版可從後續 admission 的 `admissionPreimage.baseline` 找回，且由 `baselineLineageBinding.marketBaselineSha256` 綁定原始完整內容。離線測試先核原件 hash，再只把私有 evidenceRoot／contextRef 依真 writer 重建到新 tmp CAS；業務數值與官方 raw bytes 不變。這能證明特定產品函式舊敗新過，**不是完整正式 run、歷史 active selector、網站發布或正式／var/lib 原位讀回的證明**。

### C09：同日立即前版被誤當成跨日上市基線——選 (c)

10/31 attempt `b4ef2b0c-66af-464f-a652-65faca1e8171` 的時間範圍為 `02:00:01.551Z–02:00:07.175Z`，runDate=10/31、date=10/30、scope=full、scheduled=true、historicalReplay=false、cacheComplete=true，最終 STOP／G-DATA-03。範圍內四個 exact URL 各只有一份官方 index（時間 `02:00:06.778Z–02:00:07.064Z`），沒有財報 index；四份 raw SHA 如下，完整 URL 與 index SHA 見 fixture manifest。

| 10/30 行情原件 | raw SHA256 |
| --- | --- |
| TWSE 報價 | `2cfdd0b508f0174e0d296a8038c113fc0d943d04e01a0e69a3fe3de10f1aff2e` |
| TWSE 公司表 | `becda50abaec7b088093d463dd5a28fce333cba2375c256d96d9941dcc974bfd` |
| TPEx 報價 | `2bc3bc93be9671008a8a5216372601577fe2ac049f613c2b4b2c6f69cfe5872f` |
| TPEx 公司表 | `47538ea1f73297e554c08dc039ed35c04042be0ea49e9afbdffd025ae7c8b314` |

原件鏈為 `21d3bbb5…`（10/27）→ `de5db4da…`（10/30，前版 10/27）→ `2d7e82d1…`（10/30，前版仍為 10/30）。後續 `2c7a984e…` 的 opening 內保留網站基線及立即前版，兩者 tradeDate 都是 10/30；其完整 market hash 分別為 `3fdcd1efaf81cd7a6339663f4e8da456585c43cdfc97b333be9245b8d639d095` 與 `cf88f0f84bc14b2136f6b3119b5cc5755f368aab1a93feff575960921b643b23`。所有 admission 的完整 ref 在 manifest。

舊 run-live 把立即前版直接傳作 `baselineLineage.marketBaseline`。當評估日與這個立即前版同為 10/30，`market-ingest.mjs:159–160` 要求 `< tradeDate`，所以四份官方資料解析後，S3 在 **C09／`market baseline lineage invalid`** 中止；尚未到財報或 provider。這個 gate 本身沒有問題股票，問題在 controller 選取；相關上市價格證據是 **6825 和暢科技**。

本任務沒有把 `<` 改成 `<=`，也沒有取消上市價格驗證。新增 `market-lineage.mjs`：只在同日鏈上，逐筆重開 hash 有效的 admission opening、比對立即前版全文，並用真 `validateMarket` 驗每一跳與原件成員，直到找到評估日前一個交易日的市場（本件 10/27）。這份較早市場只給 producer 的 `admitOfficialMarket`／`ingestMarket` 判定當日上市資格；saved consumer、下次 calculation 的 baseline 與 fullMarketLineage 仍保留真實立即前版。較早日期的原有 caller 不變；缺 context、錯 root、未來日期、變造 parent 或 raw 仍拒絕。

同一官方 raw 與同一 market／lineage，舊參數重現 C09 STOP，修正後免費准入 PASS，保留 **6825 的 price-exception**，不捏造 listing／delisting／market-transfer。另以真 producer 產出的新 admission 建構「再重跑一次」測試狀態，驗 saved consumer 仍可只拿立即前版驗過，再重跑仍找到 10/27；這個追加狀態明標為測試衍生，不冒充歷史正式快照。

**確定範圍：程式缺陷與原件 component 重現已確認，與 10/31 取完四份官方資料便 STOP 的時間序相符；因缺該次完整 inputs／active calculation，不能把這當成整個 10/31 run 的逐步完整重播，更不能推論其後 54 次 G-DATA-03 都是 C09。** 評估日往後推進時，10/30 parent 已早於新資料日，這個同日條件本來就不一定再次成立。

### C11：11/14 官方季報缺 6781、2327、2883——維持 STOP，(a) 只在補齊後成立

11/14 attempt `1f75df27-9146-4257-886a-08ac02bfba57` 時間為 `02:00:01.445Z–02:00:15.648Z`，runDate=11/14、date=11/13、scope=full、scheduled=true、historicalReplay=false。三個指定財報 URL 在這個區間各只有一個 index，時間／raw SHA 如下；本次用 input-manifest 的 `2026-10-09-c`（SHA `52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c`）核代表股，不把現在 selector 當作所有歷史日的證明。

| 官方財報來源 | fetchedAt（UTC） | 筆數（10/30 正件 → 11/14） | 11/14 raw SHA256 |
| --- | --- | --- | --- |
| TWSE `t187ap06_L_ci` | `2026-11-14T02:00:14.485Z` | 1052 → 995 | `02b8b8317874010c10220317296eca663621b9b70fbfab490fac0e4df4f794d0` |
| TWSE `t187ap06_L_fh` | `2026-11-14T02:00:14.521Z` | 13 → 1 個空白佔位列，0 個有效公司列 | `61ff01cf693e1f1d5510bdea80173f15d5cc97e6d61f008e8af9b1815a77f1f5` |
| TPEx `mopsfin_t187ap06_O_ci` | `2026-11-14T02:00:15.602Z` | 889 → 640 | `988925531f60bd2fb0722c6c60b8e79c9c2616f7bcd47cb09df141e3730d36d7` |

真 `filingsFromResponses` 以 observedOn=11/14 重播，S3 在 `filings.mjs:42` 的 **C11／`filing missing/ambiguous representative`** 停下，第一支是 **6781 AES-KY**。逐股掃三份原件後，**2327 國巨、2883 凱基金**同樣 found.length=0；其餘 17 支恰有一筆，不是多期重複造成歧義。2883 採 PB，沒有 EPS 本來就合法，不能把它誤判成 C12／EPS periodEnd 缺項。10/30 三份原件在 observedOn=10/30 為 20／20 通過，11/14 三份為 17／20，已留同一測試的控制組。

這是現有三個官方來源內確實缺列，不是程式把存在的資料丟掉。本任務不能證明其他官方 endpoint 是否另有完整資料、來源何時補齊或企業是否尚未申報；不把缺列猜成停牌、下市或申報違規。[自動更新規格 §4.2](../2026-10-08-industry-map-autoupdate.md) 明定「擷取失敗或結果不明」整版停更，不可當成沒有新季報。因此**不改產品 gate、不拿 10 月 Q2 舊件偽裝 11 月新件、不改代表股以繞過缺漏**。修正 C09 對本件無效；若三來源後續補齊且其他 gate 全過，才屬 (a)。目前沒有這份恢復收據，(a) 不能寫成「下次一定會過」；若要更換財報來源，須有該來源真原件及覆蓋／期別回歸再定另一個 (c)，目前不擅自做。

### 三股是否會自己補齊：期限、來源與修法分開判斷（11/16 補查）

**結論：沒有查到三股被既有來源永久排除的證據，現有原件反而證明三股均曾被同一程式成功讀入；但是也沒有三股本季一定會在某日進入 API 的保證，因此本報告不給「預計恢復日期」。** 法定申報義務、公司公布財報、公開資訊觀測站的格式化申報完成，以及官方資料集匯出，是不同的證據。前面一項成立，不能代替最後一項。

期限依目前可讀的[證券交易法第 36 條及第 165-1 條](https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0400001)計算：一般上市公司的第一、三季為季末後 45 日，第一上市外國公司亦準用。AES-KY 是第一上市公司，不能套用第二上市公司的例外，身分見[證交所第一上市審議公告](https://www.twse.com.tw/staticFiles/news/news/tsecnews/ff80808175da13c201760400788b006a.pdf)。金控另依[金管銀法字第 10110002230 號令第四點](https://law.fsc.gov.tw/LawContent.aspx?id=GL000473)，45 日內申報，作業不及者在 60 日內補正；不能把「金控最晚補正」誤寫成所有公司都可等 60 日。

以本季 9/30 為季末，45 日落在 **2026-11-14（六）**，60 日落在 **2026-11-29（日）**；依[行政程序法第 48 條的期間末日規則](https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=A0030055)順延，日期分別為 **11/16（一）**與 **11/30（一）**。這是現行規則的日期推算，不冒充已取得 115 年度總覽公告或公司個別展延核准；星期六順延涉及其次星期一上午的規定，亦不能把當日 15:10 排程當成法定收件截止時點或 API 已更新的承諾。

| 公司 | 本季適用申報期限 | 既有來源／格式會不會根本讀不到 | 「會自己補齊」的逐股判斷 |
| --- | --- | --- | --- |
| **6781 AES-KY** | 第一上市、非金控：45 日期限順延至 **11/16** | 10/30 `L_ci` 原件已有 115 年第 2 季的 `公司代號=6781, 公司名稱=AES-KY`；11/14 同一 `L_ci` 也有 3661 世芯-KY 的本季資料，所以不是一律不收 KY，也不是程式不認 KY 格式 | **有自然補齊的可能，尚無日期保證。** 11/14 10:00 的抄件早於上述期限，不能據此判申報違規；本次未取得 AES-KY 本季格式化申報完成時間或 API 納入時間，不能斷言只要等到 11/16 就會過 |
| **2327 國巨** | 本國非金控：45 日期限順延至 **11/16** | 10/30 同一 `L_ci` 有 `公司代號=2327, 公司名稱=國巨*` 的第 2 季；程式以代號匹配，名稱星號不會讓這筆被丟掉。11/14 原件則是整筆缺席，不是名稱或季度欄位解析失敗 | **不能歸成「公司尚未公布，等期限就好」。** 國巨官方已在 **10/29** 公布本季成果，但公告不證明格式化申報或本 API 匯出完成；即使公司已公布仍可能持續缺列，尚不能確認會自補或指定恢復日 |
| **2883 凱基金** | 45 日初報日期為 **11/16**；作業不及時，60 日補正日期順延至 **11/30** | 對應的是現有 `L_fh`（金控業），不是漏接一個尚未使用的金融業來源；10/30 原件有 `公司代號=2883, 公司名稱=凱基金` 的第 2 季。11/14 的一筆其實是空白佔位列，`年度/季別/公司代號/公司名稱` 全空，不能當成已有一家公司本季財報 | **可因後續金控申報／補正與匯出而自然出現，但不能保證。** 11/14 還不能據此判永久缺件；11/30 是補正日期觀察點，不是 API 或地圖恢復日。不能拿凱基銀行或凱基證券的本季報表冒充 2883 母公司合併報表 |

上表「曾讀到」均出自前節鎖定的正式原件：10/30 一般業 raw `e4ed3839…`、金控業 raw `bc0f83c7…`；世芯-KY 的本季列與金控空白佔位分別在 11/14 raw `02b8b831…`、`61ff01cf…`。金控空白佔位使回應仍為非空陣列，故程式不是停在 `filings source missing/empty`，而是略過空代號後，在代表股 `found.length=0` 的 C11 停下；沒有新發現一個可放寬的格式問題。

國巨公告日期來自[國巨官方 2026Q3 成果公告](https://yageogroup.com/SalesResources/ResourceLibrary/item/19447/en)，不是媒體或法定期限推測。凱基金控[官方投資人頁面](https://kgi.irpro.co/tw/)可讀內容仍列母公司 2026Q2，銀行與證券子公司則列 2026Q3；這僅為頁面讀取時的展示，不代表母公司尚未向主管機關申報，也不能用子公司資料解除母公司 gate。AES-KY [官網財務資訊頁](https://www.advancedenergysolution.com.tw/download.php?lang=tw&tb=3)未取得可核驗的 2026Q3 申報完成日期；頁面沒有顯示也不等於未申報。

已讀的官方資料集說明將一般業與金控業分開，且有共同的年度、季別、公司代號等欄位；資料資源與本程式的 `L_ci`／`L_fh` 分類一致，未標示 KY 全面排除或金控不提供。[一般業資料集](https://data.gov.tw/dataset/91998)、[金控業資料集](https://data.gov.tw/dataset/91999)的更新頻率標示為「每3月」，**沒有承諾公司申報後幾小時、次日哪一時刻進入 API**；也不能把這個標示反過來猜成必須再等三個月。故「11/16 一般公司到期」或「11/30 金控補正到期」均不足推導三股會在同一天補齊。

#### 恢復判準與 (d) 提案的具體欄位

後續應用同一次自然排程的來源收據核對三股是否各有唯一有效期別，並通過其餘代表股、來源時效、行情與發布 gate；有三股合法本季列後，C11 才能按 (a) 記為資料自然恢復。**11/16 與 11/30／下一個排程只是核對節點，沒有已證實的預計恢復日；若仍缺，維持 STOP 並查格式化申報對匯出的落差，不自動延後另一個「一定會好」日期。** 本節未呼叫財報 API、未連正式機，所以也不能把現在看到的公司網頁當成 11/14 正式回應已改變。

目前不因這三股缺列直接改選 (d)：已有格式可讀的反證，尚未證實任一股結構上永遠無法涵蓋。若後續證明必要財報永遠不會進入准許來源，或本人決定不接受每次跨季可能因一股缺件而整版停更，**更換代表股或改缺件政策均屬 (d)，必須 IMAP-R003 提案→簽核，不可用 (a) 無限等待或當成本次程式小修**。提案須明列下列影響，這裡只定位欄位，沒有選新股票或修改判斷：

| 提案選項 | 要改的判斷／契約位置（以 direction id 定位，不是陣列下標） |
| --- | --- |
| 更換 AES-KY | `directions[id=8].representative.code/name`；同步重審該代表股的 `valuation.eps`、`valuation.multiple`、`valuation.sources` 及對應 `factors/catalyst` 證據，不能把 AES-KY 的估值與證據貼給新代號 |
| 更換國巨 | `directions[id=14].representative.code/name`；同樣重審 EPS／multiple、估值來源與該方向中與代表股綁定的證據 |
| 更換凱基金 | `directions[id=16].representative.code/name`；重審 `valuation.bvps`、`valuation.pb`、`valuation.sources` 與相關證據，不能拿銀行子公司或他股 BVPS 代替 |
| 改「缺一股就整版停更」政策 | 現有 judgment 頂層只有 `schema/bundleId/rubricVersion/basedOn/directions`，**沒有可直接改的缺件政策欄位**。需在提案中明改規格 §4.2、財報資料契約與對應 gate 行為，再決定需新增的受簽核政策欄位／schema；不能假稱改 `valuation.eps.periodEnd` 或延長 `validUntil` 就能解除 source 缺列 |

若實際只是官方仍提供合法列、現有 parser 卻讀錯，屬 (c) 的來源解析問題，並不需要為此換代表股；這次 11/14 原件則未發現該條件。來源補齊與判斷證據到期是分開的事，JC-55 的研究更新仍照下一節處理。

本節查核於 2026-11-16；Moli 1.1.19 首輪 Brave／DuckDuckGo／Yahoo 公開搜尋因 sandbox DNS 失敗，權限重試未返回後停止等待，改用唯讀網頁工具讀上述官方來源。銀行局 `recordNo` 動態查詢頁有索引與實際條文不符，已改核金管會 **GL000473** 固定法規頁；沒有引用錯條文或用 114 年公告冒充 115 年原件。公開資料只補公告期限／來源涵蓋判讀，沒有覆蓋 OPS-14 失敗原件。

### JC-55：11/14 到期是另一件 (d) 工作，不是本次 G-DATA-03

四個 judgment bundle `2026-10-08-legacy929`、`2026-10-09-a/b/c` 各有 120 筆 validUntil，其中 100 筆為 11/14、20 筆為 12/31。真 `expiredPaths` 用 **evaluationDate > validUntil**；資料日 10/30、11/13，甚至 11/14 都尚未過期，11/16 才各有 100 筆過期。`assemble.mjs:73–77` 把它們列成 `seatExclusions=['expiredEvidence']`（不進優先席的原因），不會 throw G-DATA-03。

所以這批到期不能解釋 10/31 或最新 11/14 的 STOP；但即使官方財報補齊、程式修好，11/16 的證據仍需另外更新，才符合授課時越來越準的目標。判斷內容更新屬 **(d)，走提案→簽核 IMAP-R003**，由 JC-55／研究負責人處理，本任務沒有延長日期或改任何研究數字。這也不等於允許用舊 EPS 直接跟新季報假裝同窗。

## OPS-14 歷史執行分布與第二段收據

以下第二段收據只記大類碼，定位股票靠上方第三段原件重播，兩者互補。

Assistant 於 11/15 轉交的原始唯讀目錄：

`/home/chenkuichen/.local/share/shepherdr/worktrees/jcv-ops/task-14-g-data-03-p4/.tmp/ops14/native/20261115T140916Z-cdfa1810`

本次沒有執行其中的 operator／probe，也沒有改寫該目錄。只讀 `SHA256SUMS`、JSON 與探針原碼；清單 SHA256 是 **`1e77d6c65317473907dbff186e2e9a20d21a2d5289237449401d178ee838b39d`**，符合 Assistant 給的前綴，列出的 **10／10 檔案雜湊全部符合**。`stdout.json` 記錄的 native 身分為 jcv-dev／jcv-dev-joyce-20260605／instance `6713727124463636319`，擷取時間 `2026-11-15T14:09:17.962751+00:00`；這是維運當次原生收據，不是本任務自行連正式機驗證。

### 10/30 之後是不是每次都 STOP

匯出 `runCoverage` 依固定 allowlist 檢查 328 個 attempt 檔案，以每個 finish 代表一個 run，讀取 164 次，排除 84 次早於 10/30 的紀錄，留下 **80 次**。本次核對 `run-list.json` 與 `stdout.json#/runRows` 完全相同、檔名唯一；當日排序是 `(runDate, filename)`，**不能據此推定同日執行先後**。

| runDate（台北執行日） | 現存執行數 | STOP／G-DATA-03 | STOP／G-CAL-01 | STOP／IMAP_EARLY_NOT_AVAILABLE_EMPTY | LOCAL_PUBLISHED | EARLY_ALREADY_PUBLISHED |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-10-30 | 7 | 1 | 0 | 0 | 3 | 3 |
| 2026-10-31 | 1 | 1 | 0 | 0 | 0 | 0 |
| 2026-11-02 | 7 | 7 | 0 | 0 | 0 | 0 |
| 2026-11-03 | 7 | 4 | 2 | 1 | 0 | 0 |
| 2026-11-04 | 7 | 4 | 1 | 2 | 0 | 0 |
| 2026-11-05 | 7 | 6 | 1 | 0 | 0 | 0 |
| 2026-11-06 | 7 | 3 | 3 | 1 | 0 | 0 |
| 2026-11-07 | 1 | 1 | 0 | 0 | 0 | 0 |
| 2026-11-09 | 7 | 4 | 2 | 1 | 0 | 0 |
| 2026-11-10 | 7 | 6 | 1 | 0 | 0 | 0 |
| 2026-11-11 | 7 | 7 | 0 | 0 | 0 | 0 |
| 2026-11-12 | 7 | 5 | 2 | 0 | 0 | 0 |
| 2026-11-13 | 7 | 5 | 2 | 0 | 0 | 0 |
| 2026-11-14 | 1 | 1 | 0 | 0 | 0 | 0 |
| 含 10/30 合計 | **80** | **55** | **14** | **5** | **3** | **3** |
| 10/31–11/14 小計 | **73** | **54** | **14** | **5** | **0** | **0** |

因此能確定的是：**10/31 起現存 73／73 次都是 STOP，並非每次都因 G-DATA-03；10/30 當天仍有三次 LOCAL_PUBLISHED，所以「含 10/30 當天每次都 STOP」不成立。** G-CAL-01 與早版官方資料未就緒也各有失敗紀錄，不能一律歸成同一個 G-DATA-03 根因。匯出只包含上述日期的 status／reasonCode／runDate／filename，沒有各次的 scope、資料日或精確時間；不能宣稱所有 54 次 G-DATA-03 都是同一組、同一股票。

六筆沒有 reasonCode 的紀錄恰是三次 LOCAL_PUBLISHED 與三次 EARLY_ALREADY_PUBLISHED；這與既有成功分支的回傳格式相容，不把 null 當成另一個失敗碼。11/1、11/8 等沒有列出的日期不補造 run。匯出未證明已刪 run 或輪替 journal 的歷史完整性，也沒有重驗網站 pointer／payload／source commit，因此仍沿用 OPS-11 的 10/30 網站版本快照，不能宣稱從未短暫切版再回退。

### journal 不能當成更多次執行或參數錯誤根因

`journal-endings.json` 有 87 列，實際是 **29 次程序退出 × 每次三列 systemd 訊息**；不是 87 次 run。可見期間是 11/10–11/14，各日程序 exit 數為 7、7、7、7、1，全部 exit 2。其 `applicationOutputExported=false`，查詢固定 `_PID=1, _COMM=systemd`，只含 systemd 結束訊息，沒有應用程式的 stack／內部錯誤訊息。

`status=2/INVALIDARGUMENT` 是 systemd 對 exit 2 的符號標籤；run-live 本來就會在 STOP 時自行 exit 2，**不能把這行解讀成已找到 CLI 參數錯誤**。早於 11/10 的 journal 未在這批結束列中出現，不拿缺列宣稱當時沒執行。

### 最新一次能認出什麼、還認不出什麼

`latest.json` 原件 SHA256 仍是 `d1c2401fc5d98c547e0b0d134c8a6894c88c8e62f48a3bd2774d8d80ac34a7b2`，與 OPS-11 相同。內容如下：

| 欄位 | 原件值 | 能得出的結論 |
| --- | --- | --- |
| attemptId | `1f75df27-9146-4257-886a-08ac02bfba57` | 對應 11/14 的 finish 檔，沒有股票身分含義 |
| runDate／date | `2026-11-14`／`2026-11-13` | 週六執行，評估週五資料；不能把 runDate 當成行情日 |
| status／reasonCode | `STOP`／`G-DATA-03` | 只確認大類，無法唯一對到 C01–C14 |
| scope／historicalReplay | `full`／`false` | 排除 C15 的歷史重播解釋；不是 early ingest 的直接失敗，但仍可能在 full consumer 驗舊快照 |
| cacheComplete／endpoints | `false`／`null` | 不足排除 C14：內部檢查可能在 cacheComplete 賦值前 throw |
| finmind.actualCalls／cacheHits／quota | `0`／`0`／`null` | 沒有回報計量或已掛入 budget 的快取消費；仍無法在免費資料准入、財報、快取內部等候選間唯一定位 |

`gdata03-details.json` **明確回報** `gate=null, code=null, subcase=null, affectedStockCodes=null`，`missingReason=FIELDS_ABSENT_IN_OBSERVED_NOV14_FINISH_AND_LATEST`，並註明 `reasonCodeIsNotCode=true`。這些 null 是欄位不存在，**不是「沒有受影響股票」**。探針 `probe.py:226–236` 也以預期 key 結構核對後才回報缺欄，並沒有解析到一個被隱去的已知子類。

第二段本身只能排除 C15，不能定位股票。第三段已補 input-manifest、兩次 start／finish、官方 raw／index 與 admission，才得到上方 C09／C11 結果；不是從 finmind=0 或相同大類碼猜出。第三段仍未取得 66 MB 完整 inputs，歷史完整 active selector／全流程與所有失敗次數的個別根因仍未證明。

| 本次實際使用的原件（相對 OPS-14 目錄） | SHA256 |
| --- | --- |
| `stdout.json` | `1868e04cdca638b938c7ec7d4e188287ba4f1528ef7bdd36d1a26e2898f4d6c2` |
| `run-list.json` | `5050db12a54fdaf78d269d119697d7b372689072cc9ff0b3dda09f49aa0d9ee4` |
| `gdata03-details.json` | `7f0a7b621d1647116ba2e1295d39aa45d4a9873766238ecbaa0e5064eee98363` |
| `latest.json` | `d1c2401fc5d98c547e0b0d134c8a6894c88c8e62f48a3bd2774d8d80ac34a7b2` |
| `journal-endings.json` | `7b963a1ebc7c04fed16a965cdb1f78d8eb1182ff350634f869627376b748486d` |

只有 `source-sha256.json` 裡的原生檔案雜湊，沒有該檔內容，不能當成原件已可離線使用。本次沒有執行正式探針，也沒有讀任何正式憑證；OPS-14 的環境 check／SSH exit 0 是維運提供的收據，不冒充本任務親跑。

## 排程實際走的路徑

以下行號除特別註明外，以 `dc18af9` 為準；檔名均在 `lecture/新手投資講座/industry-map/` 下。S1–S6 只是本文件流程順序，不是新增產品狀態。

| 步驟 | 排程 live 流程 | G-DATA-03 關係 |
| --- | --- | --- |
| S1 入口與 scope | OPS-11 收據中的 wrapper 直接呼叫 `pipeline/run-live.mjs --scheduled --run-date ... --root /var/lib/jcv-imap --judgment-bundle-id ...`；`runLive` 取 run.lock、記 attempt；`run-mode.mjs:8–15` 決定 full／critical-early／skip | 不經 run-core。星期六 10:00 走 full；平日 15:10–16:40 通常走 critical-early，18:30 後走 full；仍以日曆與 evaluationDate 為準 |
| S2 簽核、baseline、cache | `run-live.mjs:148–198`（舊版 136–179）讀判斷／rubric、驗簽核、載 active calculation、選完整 cache replay | `boundedReplay:29–58` 的直接 G-DATA-03 在兩版相同行。`admitBaseline` 也會計算舊方向，但將非既定 baseline 錯誤轉為 G-DIFF-01（`baseline-admission.mjs:15–33`），不能把 helper 的 G-DATA-03 都視作能從此步直接傳出 |
| S3 免費官方資料准入 | `run-live.mjs:194–196`（舊版 175–177）→ `admitOfficialMarket` → 官方報價／公司清單 → `resolveOfficialUniverseChanges` → 必要事件／profile reconciliation；接著 `ingestFilings`、`validateFilings` | full 在建立付費 budget 前就能 STOP。免費來源仍先載入憑證；本任務未執行此入口、未讀憑證。股票集合無變動不抓事件；只有新增股票通常靠 profile；轉市或移除會抓完整事件來源；8908 有限歷史特例另用 pin |
| S4 行情或早版 | full：`ingestMarket` 驗 admission、抓 FinMind 價格／調整價；early：先驗前一 full，再 `ingestEarlyMarket` 只抓官方關鍵股，取財報 | full 有 provider 重複代號檢查；early 有集合／市場／跨市重複檢查。`early-market.mjs:91–92` 會把報價 parser 的錯誤改成 `IMAP_EARLY_NOT_AVAILABLE_*`；不是每個 parser 的 G-DATA-03 都原樣傳出 |
| S5 組裝與差異 | `run-live.mjs:215–225`（舊版 196–206）→ `assemble` → `validateMarket`／`validateFilings`／`calculateDirections`；重算 baseline 與反事實 | 財報身分、EPS periodEnd、官方事件與原件的 consumer 驗證都可能擋；原件驗證 helper 有些會 catch 後回 false，再由上層 matching-receipt gate 擋 |
| S6 發布 | `run-live.mjs:230`（舊版 211）→ `publish.mjs:159–204`（舊版 137–182）重新 assemble；早版還會重新驗前一 full | publish 沒有自寫 G-DATA-03 predicate，但是會傳遞 validateMarket／assemble 的 G-DATA-03；之後還有渲染、瀏覽器、檔案完整性與 current 原子切換等其他 gate |

`run-core.mjs:24` 的 historical quarter gate 是 developer historical-replay，不在正式 wrapper 呼叫鏈。`run-live.mjs:43,57` 的「historical replay action closure missing」只有 historicalReplay=true 才會 throw；排程同時開 historicalReplay 會先被 `IMAP_HISTORICAL_REPLAY_FORBIDDEN` 擋下，不能拿它解釋這次 scheduled full。

## 對照表：依資料條件辨認與選修法

118 個位置已依資料條件分成下列 15 組，原逐項清單最後一欄標出所屬組；每個位置恰好歸一組，合計仍是 118。**組別不是正式原因的結論**；先認出實際資料條件，再依「資料本身不完整／合法資料被程式誤判／判斷檔缺項」分流。

讀欄位時，`latest.json` 用根層欄位；`runs/attempts/*-finish.json` 則讀 `report.<欄位>`，開始時間另看 attempt 的 startedAt。所有組都可能只留下 `status=STOP, reasonCode=G-DATA-03`，這兩個值**不能唯一辨認任何一組**。舊版沒有 stage、內部 message、stack、股票代碼或事件欄位可直接查；缺欄位也不能自行當成 false 或推定階段。

| 可用欄位／值 | 能判斷到哪裡 | 不能推論的事 |
| --- | --- | --- |
| `scope=full`／`critical-early`，以及 `date`／`runDate` | 分開 full 與早版、評估資料日與實際執行日；early 仍會驗前一 full，所以能遇到 full snapshot 的 consumer gate | 不能用 scope 單獨辨認是哪個 helper throw |
| `marketMetrics` 存在 | full 的 ingestMarket 已返回，後面仍可能在 assemble／publish 再驗資料時 STOP | 不能把它當成已發布；缺少它也不能分辨所有前段 gate |
| `finmind.actualCalls>0` 或 `finmind.cacheHits>0` | 有計量請求或快取消費活動，可配 exact URL／index 判斷資料走向 | cacheHits 含官方快取，不只 provider；零次也不能唯一定位 gate |
| `cacheComplete=true` | boundedReplay 已成功返回完整快取，控制器已完成賦值 | **`cacheComplete=false` 不能排除 C14**：run-live 先 await boundedReplay，之後才賦值；若在內部第 35／49 行 throw，報告仍留下初始 false |
| `historicalReplay=true`；attempt start 的 `scheduled=true` | 可排除或另查不屬正常排程的重播；原生 scheduled＋historicalReplay 應先被其他 reasonCode 擋下 | latest 沒有 scheduled 欄不代表非排程；要用 attempt start 與 journal |
| `status=LOCAL_PUBLISHED`、`releaseId`、`path`、`gates` | 已走過 publish 的網站切換與 status finally；應改查後面的「成功卻沒新版」分支 | 不能繼續把這個 attempt 歸成某個 G-DATA-03 組；也不能把計算成功或 exit 0 都當成此狀態 |

以下「確診」欄是正式收據需要提供的內容；欄位不足時，查表的結果就是缺哪份原件，不能猜一個組。若拿到的 journal 仍只有舊版安全投影 JSON，也不會多出這些資訊。某些 helper 錯誤會被上層改碼或變成 receipt 驗證失敗，必須連同真呼叫路徑確認。

| 條件組／位置數 | 觸發的資料條件 | latest／run 紀錄的辨認線索，及唯一確診還缺什麼 | 認出後的修法類別與理由 | 離線準備 |
| --- | --- | --- | --- | --- |
| C01／7 | 官方報價或公司集合重複、缺 critical、缺市場、公司／產業身分欄位非法 | full 前段可相容 `marketMetrics` 缺席；early 可遇跨市場重複。紀錄無欄位能唯一辨認；需選定的官方兩市場 profile／quote bytes，逐 code 查重、覆蓋與型別 | 完整官方來源後來恢復才可能 (a)；官方新格式／合法身分被 parser 誤判才 (c)。原件真的壞不能改 gate 放行；本比較點無 (b) 修補 | C01 正件公司清單→產業欄位型別改變→真 admitOfficialMarket STOP |
| C02／3 | 必要官方事件來源或 TPEx 分頁不可用 | full 宇宙有移除／轉市才需要事件；run 沒有失敗 endpoint／HTTP status。需該次 exact URL、HTTP／transport 結果及必要來源清單；不能只憑呼叫數是零判斷 outage | 暫時 outage 且原件已恢復才 (a)；官方合法 endpoint 已換而程式仍打舊位址才 (c)。不能把所有 unavailable 都當會自癒 | C02 固定離線來源正常／503，真 action collector 轉成具名 STOP |
| C03／11 | 事件請求日期、年度、欄位、分頁筆數、唯一性或生效年度不合 | full，可能先在 replay 計畫或後在 fetch collector。紀錄無年度／頁碼欄；需 baseline.tradeDate、date 與 TPEx 根回應、每頁 bytes／totalCount／欄位／URL | 完整資料補齊可 (a)；合法日期／官方新 schema 被 parser 誤判才 (c)。若 controller 生成錯日期也屬 (c)，不改判斷 | C03 正確年度→回應年度不合→真 collector STOP |
| C04／11 | 官方事件身分／日期／備註語意不支援，或同股票官方事件衝突 | 可在 S3 或 consumer 再驗；無唯一 report 欄。需整份事件／profile 原件，因為 parser 先解析整份再按目標 code/date 過濾；不可只交最後被比對那支股票 | 官方原件暫錯後恢復才 (a)；新增合法備註／事件型別或衝突判定程式誤擋才 (c)。語意不能靠放寬全部事件過關；不是 (d) | C04 可接受 listing→不在允許集合的合成備註→真 parser STOP |
| C05／8 | 宇宙新增、移除、轉市缺唯一有效官方事件，或事件未消費／重複 | full producer 或任一 scope 的前一 full consumer 皆可能。report 不含問題股票；需新舊 code→market 清單差集、baseline.tradeDate、事件日期／kind／name 與官方來源成員，再離線重走 resolution／claim | 官方延遲公告恢復可 (a)；合法異動無法由現有 parser／matching 規則解釋才 (c)。目前無 (b)；不能改研究判斷假造事件 | C05 不變宇宙正件→新增代號缺事件→真 validateMarket STOP |
| C06／10 | market／critical snapshot 的 scope、schema、代號集合、市場數量或雜湊不合 | `scope` 可選市場 consumer，但不能唯一定位；需 `runs/market.json` 或該次 saved market、所選前一 full，以及計算得到的 code 集合／n／universeSha256。可有 marketMetrics，表示後段再驗才失敗 | 官方輸入修復後重新生成可 (a)；合法資料經 producer 產生自相矛盾快照才 (c)。手改快照不算修法 | C06 完整快照正件→n 不符→真 consumer STOP |
| C07／10 | 上市首日價格例外的 market、來源、日期、成員或唯一性不合，或轉市冒用 IPO 例外 | report 無例外股票／listing proof 欄；需當日 listing／transfer、profile 上市日期、price-exception、admission opening，以及真實 code/market/date | 官方資料補齊可 (a)；合法上市／轉市被誤分類或 producer/consumer 綁錯才 (c)。不能直接把轉市當 IPO；不是 (d) | C07 真 migration receipt→合法例外正件／非法 market STOP；其餘 consumer 位置待原件補回歸 |
| C08／12 | 補解釋歷史公司表遺漏時，歷史選取、profile 缺席、上市日、code/name/close 或 context 不合 | report 無 reconciliation 欄，且 helper 可能被上層 C05 的 matching-receipt gate 吸收；需 baseline admission 與其選定的舊 profile／舊 quote，再加新 profile／新 quote 的三方證據鏈 | 歷史原件缺失先交維運恢復；合法歷史遺漏／更名／上市日期被既有比對誤擋才 (c)。同一壞 baseline 不會靠新排程自動補好 | C08 真 admission/CAS 正件→當日 quote 名稱不符（仍經 CAS 入庫）→真 reconciliation STOP |
| C09／24 | 受控來源、pin、JSON、admission／context／baseline lineage／opening 選取綁定不符 | 所有 scope 都可能在 consumer 再驗，report 無 contextRef／source membership 診斷欄；需選定原件 URL/SHA256/fetchedAt、indices、admission opening、baseline 與 lineage，不可拿同一天的另一份來源代替 | 原件缺失先由維運恢復；原件正確但 producer／consumer 生成或選取錯誤才 (c)。不直接選 (a)/(b)，也不變更 (d) 判斷 | C09 真官方 admission＋完整離線 ingest 正件→選取欄位與 opening 不合→真 ingest STOP |
| C10／3 | raw 實體路徑落 repo、同雜湊 raw 檔內容不同，或同 contextRef 有不同 bytes | report 無檔案損壞欄，需 root realpath、raw／index 的檔名與解壓 SHA256、重名 admission bytes；repo 內的測試副本不代替正式檔案證據 | 設定／原件損壞是維運恢復依賴，不能硬稱 (a) 自癒；若證明是程式寫出錯誤身分／內容才 (c)。不是改 (d) 判斷，也無 (b) 修補 | C10 僅在新建 tmp root 的真 CAS 正件→該 tmp 原件被破壞→真 storeRaw STOP |
| C11／10 | 財報來源空缺、代表股缺列／多期多列、期別／來源不合或 schema 不符 | full 可在 FinMind 前 STOP，early 也需財報；沒有唯一 report 欄。需三個指定財報來源的 bytes／URL／SHA256、observedOn／date 與代表股集合，列出每股 found.length 及所有期別 | 官方填報後完整可 (a)；合法跨期資料被「必須恰好一筆」等程式規則誤判，確認需求後才 (c)。不能先認定多期就一定該挑最新；真正判斷 EPS 缺項屬 C12 | C11 單期正件→相同代表股增加另一有效期別→真 filingsFromResponses STOP，是否誤擋待確認 |
| C12／3 | 判斷檔 EPS 缺 periodEnd，或 critical 代碼集合本身非法 | report 不含缺項股票；需 input-manifest 的 judgmentBundleId、實際批准 bundle bytes／SHA256 與該欄位。不能僅憑過期 EPS 推論缺 periodEnd | 若 canonical 本身缺項，選 (d) 提案→簽核；(a)/(b) 不會補內容。若原件完整而程式取值錯，重新歸 C06／C09 的 (c)，不改 canonical | 無程式誤擋樣本；只留判斷原件輸入位置，不生成簽核或修改研究檔 |
| C13／1 | 任一請求日（含歷史窗口端點）的 provider 價格／調整價有重複 stock_id | 必須是 full ingest；計量／快取活動僅是線索。需該次 dataset、start_date/end_date、原始 response bytes 與重複 stock_id/date 列；不拿彙總 cacheHits 當確診 | 官方／provider 回應後續正常才 (a)；合法列身分被現有 key 規則誤判才 (c)，不能任意去重丟資料；無 (b) | C13 完整真 ingest 離線正件→一份 provider response 重複列→真 ingest STOP |
| C14／2 | 完整 replay 的 profile 非陣列或 TPEx action root 年度／data／totalCount 不符 | report 可仍是 `cacheComplete=false`，不能因此排除。需已選用 indices、驗證狀態、exact URL cache bytes 與 root 年度；無內部 message 時需離線重現，不先清 cache | 無效舊原件先交維運；合法來源 schema／cache 選取方式被誤判才 (c)，也要同時對照 C01／C03；只有自然改用完整正確輸入後才可選 (a) | C14 已備完整 cache 與真 action consumer 的 STOP；**沒有直接跑私有 boundedReplay:35/49**，避免為測它而載入憑證或跑 runLive；詳見測試界線 |
| C15／3 | developer historical quarter 缺資料，或 historical replay action closure 缺件 | `historicalReplay=true` 加 actual argv 才有關；run-core 不在正式 manifest。scheduled true 會先被不同 gate 擋；11/14 full 收據 historicalReplay=false 不支持此組 | 不選 (a)–(d) 作正式修法，先排除非排程或錯誤收據來源；不能用它解釋正式 STOP | 不新增這組測試，因為它不是本次 scheduled live 的可達原因 |

**(b) 的共同規則：**在本次 `7322426..dc18af9` 比較範圍內，沒有一組有已改掉的 predicate，因此沒有任何組能光憑「升版本」選 (b)。後續若主線另有新修補，仍需明確 hunk 加同一原件舊敗新過才能重新判定。C10 之類的維運恢復依賴若不屬這四種，不勉強貼成 (a)。

## 兩版所有直接檢查位置

本次逐項核對 **118 個位置／12 檔，兩版都是 118 個且位置、訊息與條件相同**：114 個 `requireGate`／`GateError` 呼叫，加 4 個把失敗碼指定為 G-DATA-03 的 `validateSnapshot` 呼叫。包括同一行的不同檢查，也包括離線或被上層轉碼的 helper；不是 118 種已發生的正式故障。`publish.mjs:34` 是顯示字典、assembled／market 的 gates 陣列是成功清單、run-core 的 productionBlockers 是說明，均不算 throw。

下表兩個行號欄分別是 `7322426` 與 `dc18af9` 的獨立清查結果；行號落在傳入 G-DATA-03 的那行，多行條件往前接到同一呼叫。schema gate 的實作是 `lib/snapshot-validation.mjs:7–9`（舊版）／`:11–13`（主線），失敗訊息為 `<kind> schema invalid`；market／critical-market／filings 三份 schema 本次比較內容完全相同。

重跑分類的意思如下。這是對固定輸入的判斷，**沒有任何一項可在沒有正式收據時保證下次排程會過**。

| 分類 | 重跑能不能解除／需要什麼 |
| --- | --- |
| 暫態 | 官方來源或分頁恢復後有機會重跑即過；同樣不可用的回應仍會擋。要有失敗來源與後續恢復的正式證據，才可選 (a) |
| 資料 | 新的完整官方回應可能恢復；同一份缺漏／矛盾資料不會因重跑變正確。若是合法資料被既有程式誤判，需要 (c) 的離線正負件；若官方原件本身錯誤，不能靠放寬檢查假裝成功 |
| 快取 | 重用相同完整 cache 會重現；下一資料日換 URL 或真的重新收集有效官方輸入才可能解除。不能逕自清正式 cache；先查 cacheComplete、indices、validation 收據 |
| 語意 | 相同官方備註必然再擋；若是新增的合法官方事件語意，要 (c) 支援並留負件；不是直接改研究判斷。`parseOfficialMigrations` 先解析整份來源才按股票／日期過濾，因此無關股票的壞列也可能擋 |
| 歷史 | 同一個缺失／不一致的既有 baseline、CAS 或 admission 不會靠取得今天資料補回。先由維運核對／恢復已驗證原件；若 producer／consumer 邏輯有誤才做 (c)。CAS 是用內容雜湊存原件的資料庫；本案不清除或改寫它 |
| 一致 | 控制器參數或程式產出的身分／綁定不合，原樣重跑通常不會變好；查實際輸入與生成路徑，程式錯誤走 (c)，操作設定問題交維運，不弱化 gate |
| 判斷 | 若實際 canonical 判斷缺 periodEnd 或 critical 股票代碼不合法，原樣重跑無效；判斷內容變更走 (d) 提案→簽核（IMAP-R003），不能當程式修補 |
| 離線 | 非正常 scheduled live 可達原因；不拿此處的失敗建議正式機重跑 |

<!-- JC51_TRIGGER_TABLES_BEGIN -->
### `pipeline/assemble.mjs`

流程：S5 組裝／S6 再驗；舊 baseline 與反事實也會計算。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 75 | 75 | `representative filing unknown`：代表股找不到有 periodEnd 的財報列 | 資料 | C11 |
| 158 | 158 | `filings schema invalid`：財報快照不符 filings-v1.schema.json；含必填欄、唯一性、日期標籤及來源結構 | 資料 | C11 |
| 159 | 159 | `filings unavailable/unknown`：財報不是 complete，或 observedOn 早於評估日 | 資料 | C11 |
| 160 | 160 | `filings coverage missing/duplicate`：財報筆數不等於方向數，或代碼重複 | 資料 | C11 |
| 163 | 163 | `filing period/source unknown`：財報期末晚於評估日，或來源 URL／SHA256 格式缺失 | 資料 | C11 |
| 166 | 166 | `EPS periodEnd unknown; cannot evaluate filings`：判斷檔有 EPS，但未填 periodEnd | 判斷 | C12 |

### `pipeline/critical-codes.mjs`

流程：S2–S6 取代表股＋估值同業集合。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 9 | 9 | `invalid critical set`：代表股與同業集合為空，或含非四碼代號 | 判斷 | C12 |

### `pipeline/early-market.mjs`

流程：S4 早版／S5 consumer。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 62 | 62 | `critical scope/schema mismatch`：早版 consumer 的 scope 或 schema 不符 | 一致 | C06 |
| 68 | 68 | `critical coverage/identity incomplete`：早版股票集合不等於完整 criticalCodes，或有重複 | 資料 | C06 |
| 70 | 70 | `critical market invalid`：早版列 market 不是 TWSE／TPEx | 一致 | C06 |
| 80 | 80 | `critical-market schema invalid`：早版快照不符 critical-market-v1.schema.json | 一致 | C06 |
| 96 | 96 | `official cross-market duplicate`：兩市場早版有效報價合併後有重複代碼 | 資料 | C01 |

### `pipeline/filings.mjs`

流程：S3 full 預取；S4 early 取財報。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 19 | 19 | `filings market coverage unknown`：回應個數不等於三個指定財報來源 | 資料 | C11 |
| 23 | 23 | `filings source missing/empty`：指定財報來源不是非空陣列 | 資料 | C11 |
| 28 | 28 | `filing period unknown`：代表股財報年度不是 >=2000 整數，或季度不在 1–4 | 資料 | C11 |
| 37 | 37 | `filing missing/ambiguous representative`：某代表股跨三來源合計不是恰好一筆；即使多筆期別可排序仍擋 | 資料 | C11 |
| 38 | 38 | `EPS periodEnd unknown; filing comparison unavailable`：判斷檔有 EPS，但未填 periodEnd | 判斷 | C12 |
| 42 | 42 | `filings schema invalid`：財報快照不符 filings-v1.schema.json；含必填欄、唯一性、日期標籤及來源結構 | 資料 | C11 |

### `pipeline/market-ingest.mjs`

流程：S3 官方准入／S4 行情／S5–S6 consumer。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 61 | 61 | `official market invalid`：報價 parser 收到非法 market | 一致 | C01 |
| 77 | 77 | `duplicate official code`：同市場有效正收盤價列有重複四碼代號 | 資料 | C01 |
| 131 | 131 | `empty/duplicate official universe`：官方公司清單過濾後為空或跨市場代碼重複 | 資料 | C01 |
| 132 | 132 | `missing official market`：官方公司清單缺 TWSE 或 TPEx | 資料 | C01 |
| 135 | 135 | `official profile identity invalid`：公司簡稱／產業代碼為空或非字串，或原產業欄位非字串 | 資料 | C01 |
| 145 | 145 | `missing critical official profile/close`：任一代表股或估值同業缺官方公司列或有效官方收盤價 | 資料 | C01 |
| 160 | 160 | `market baseline lineage invalid`：有 lineage 時，baseline 缺失、前一 market schema 不符或日期不早於本次 | 歷史 | C09 |
| 170 | 170 | `same-day listing eligibility requires controller lineage`：同日 baseline 遇上市日為當日的公司，卻無可驗的前一市場 lineage | 歷史 | C09 |
| 176 | 176 | `listing price proof market missing`：當日 listing 找不到所屬市場 | 一致 | C07 |
| 201 | 201 | `invalid market scope`：consumer scope 既非早版也非 full | 一致 | C06 |
| 209 | 209 | `empty/duplicate universe`：market.stocks 不是非空陣列，或代號重複 | 資料 | C06 |
| 210 | 210 | `missing/illegal market`：stocks 有非法市場，或沒有同時涵蓋兩市場 | 資料 | C06 |
| 213 | 213 | `universe identity/count mismatch`：universe 的 SHA256／總數／上市數／上櫃數與 stocks 不符 | 一致 | C06 |
| 214 | 214 | `missing representative/peer`：stocks 缺任一代表股或估值同業 | 資料 | C06 |
| 262 | 262 | `live market baseline required`：snapshot 帶官方 context 卻未提供 baseline | 歷史 | C09 |
| 263 | 263 | `live market context stripped`：snapshot 指定官方 admission，卻缺 context | 歷史 | C09 |
| 269 | 269 | `market transfer requires explicit migration`：無 context 的比較遇跨市，但無合格明示轉市收據 | 資料 | C05 |
| 270 | 270 | `unexplained addition`：無 context 的新代號缺 baseline 後至本次的官方上市事件 | 資料 | C05 |
| 272 | 272 | `unexplained removal`：無 context 的消失代號缺區間內官方下市或停牌事件 | 資料 | C05 |
| 276 | 276 | `official validation context mismatch`：context schema／日期／baseline 身分雜湊／context 雜湊不合 | 歷史 | C09 |
| 277 | 277 | `live market evidence root required`：有 context 卻沒有 evidenceRoot | 歷史 | C09 |
| 281 | 281 | `official context absent from trusted admission ledger`：受控 admission 不存在、context 不合，或任一來源原件驗證失敗 | 歷史 | C09 |
| 292 | 292 | `official admission opening binding mismatch`：opening 的日期／日曆／代表股／critical／baseline／lineage／來源集合綁定不合 | 歷史 | C09 |
| 295 | 295 | `official admission opening selection mismatch`：snapshot 來源雜湊或抽樣身分與 opening 不合 | 歷史 | C09 |
| 299 | 299 | `official admission opening profile mismatch`：股票公司身分／產業欄位集合與 opening 不合 | 歷史 | C09 |
| 307 | 307 | `official admission opening close mismatch`：抽樣收盤價或合法 null 與 sealed 官方報價不合 | 歷史 | C09 |
| 333 | 333 | `duplicate listing price proof`：上市首日價格例外的 code/date 重複 | 一致 | C07 |
| 336 | 336 | `listing price proof requires admission opening`：上市首日例外缺 admission opening | 歷史 | C07 |
| 337 | 337 | `listing price proof outside admission closure`：例外股票不存在、非當日或來源不在 admission 成員集合 | 歷史 | C07 |
| 343 | 343 | `listing price proof disagrees with selected universe source`：例外 rawSha256 不等於選定市場公司清單雜湊 | 歷史 | C07 |
| 349 | 349 | `market transfer cannot claim listing price exception`：同一股票有轉市事件卻申請上市首日價格例外 | 一致 | C07 |
| 352 | 352 | `listing price proof mismatch`：無可匹配的當日上市事件，或重建的價格例外不符 | 資料 | C07 |
| 354 | 354 | `listing price proof absent or duplicate in admission opening`：同一價格例外在 opening 不是恰好一筆 | 歷史 | C07 |
| 361 | 361 | `listing price proof current profile/date mismatch`：受控公司清單原件缺精確 officialRow，或上市日不是本次日期 | 歷史 | C07 |
| 376 | 376 | `${kind} requires one matching official receipt`：listing／delisting／market-transfer 的候選不唯一，或官方／reconciliation／8908 pin 驗證不過 | 資料 | C05 |
| 381 | 381 | `unmatched or duplicate migration receipt`：快照事件有未消費或重複的上市／下市／轉市收據 | 一致 | C05 |
| 389 | 389 | `market schema invalid`：全市場快照不符 market-v1.schema.json | 一致 | C06 |
| 404 | 404 | `controlled official admission context missing`：有 baseline 與來源成員卻沒有 validationContext | 歷史 | C09 |
| 411 | 411 | `official admission lineage binding mismatch`：producer 所綁 lineage 與 consumer 實際 lineage 不同 | 歷史 | C09 |
| 415 | 415 | `official inputs absent from trusted admission`：admission 不存在，或輸入 preimage／context 不合受控記錄 | 歷史 | C09 |
| 416 | 416 | `official source membership missing`：已有 context 卻沒有 sourceReceipts | 歷史 | C09 |
| 417 | 417 | `official source absent from controlled CAS`：來源 URL／SHA256／時間／原件不符合受控 raw 與 index | 歷史 | C09 |
| 432 | 432 | `provider duplicate stock`：任一 FinMind 當日價格或調整價資料有重複 stock_id | 資料 | C13 |

### `pipeline/market-migrations.mjs`

流程：S3 事件解析；S5 consumer 也會驗收據。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 20 | 20 | `migration source endpoint invalid`：事件收據不是允許的官方 endpoint | 一致 | C09 |
| 21 | 21 | `migration source bytes changed`：事件 sourceBytes 不符 rawSha256，或內建 pin 原件不符固定雜湊 | 歷史 | C09 |
| 22 | 22 | `migration pinned digest mismatch`：沒有受控 provenance 的 pin 收據雜湊不合，或不應帶 fetchedAt | 歷史 | C09 |
| 23 | 23 | `migration provenance invalid`：provenance 不是 controlled-cas/v1，或 fetchedAt 非有效時間 | 歷史 | C09 |
| 24 | 24 | `migration source JSON invalid`：事件 sourceBytes 不能解析成 JSON | 資料 | C09 |
| 26 | 26 | `migration official columns missing`：找不到完整指定欄位且 data 為陣列的官方表格 | 資料 | C04 |
| 27 | 27 | `official migration identity/date invalid`：解析後事件代號非四碼，或生效日期缺失 | 資料 | C04 |
| 28 | 28 | `profile migration schema invalid`：用來解析上市日的公司清單不是陣列 | 資料 | C04 |
| 33 | 33 | `TWSE delisting schema invalid`：TWSE 下市來源不是陣列 | 資料 | C04 |
| 36 | 36 | `official migration date invalid`：TWSE 新上市表某四碼股票的上市日不能解析 | 資料 | C04 |
| 36 | 36 | `unknown official migration semantics`：TWSE 新上市表備註不在允許語意；櫃轉市只接受櫃轉市／科技事業 token | 語意 | C04 |
| 38 | 38 | `migration source bytes changed`：事件 sourceBytes 不符 rawSha256，或內建 pin 原件不符固定雜湊 | 歷史 | C09 |
| 43 | 43 | `conflicting official migrations`：同股票有效區間內有互斥事件、轉市／上市日期不合、同日 kind 衝突，或反向轉市配對不唯一 | 資料 | C04 |
| 46 | 46 | `conflicting official migrations`：同股票有效區間內有互斥事件、轉市／上市日期不合、同日 kind 衝突，或反向轉市配對不唯一 | 資料 | C04 |
| 48 | 48 | `conflicting official migrations`：同股票有效區間內有互斥事件、轉市／上市日期不合、同日 kind 衝突，或反向轉市配對不唯一 | 資料 | C04 |
| 52 | 52 | `conflicting official migrations`：同股票有效區間內有互斥事件、轉市／上市日期不合、同日 kind 衝突，或反向轉市配對不唯一 | 資料 | C04 |
| 53 | 53 | `conflicting official migrations`：同股票有效區間內有互斥事件、轉市／上市日期不合、同日 kind 衝突，或反向轉市配對不唯一 | 資料 | C04 |
| 58 | 58 | `listing price proof invalid`：價格例外輸入不是 listing，缺 officialRow，或市場非法 | 一致 | C07 |

### `pipeline/official-actions.mjs`

流程：S2 replay 計畫／S3 轉市或移除才抓事件。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 6 | 6 | `official action trade date invalid`：tradeDate 非 YYYY-MM-DD | 一致 | C03 |
| 7 | 7 | `official action baseline date invalid`：baselineDate 格式錯誤或晚於 tradeDate | 一致 | C03 |
| 8 | 8 | `official action civil date invalid`：tradeDate 或 baselineDate 無法通過日期函式 | 一致 | C03 |
| 21 | 21 | `required official action source unavailable`：必要事件來源抓取失敗；預設 allowPartial=false，三類來源任何一個失敗都擋 | 暫態 | C02 |
| 24 | 24 | `all official action sources unavailable`：未收集任何事件來源（含 allowPartial 路徑） | 暫態 | C02 |
| 27 | 27 | `TPEx delisting schema invalid`：TPEx 下市根回應首表缺 fields/data 陣列 | 資料 | C03 |
| 29 | 29 | `TPEx delisting response incomplete`：totalCount 非整數／小於首表筆數，或回應年度不等請求年度 | 資料 | C03 |
| 31 | 31 | `TPEx delisting official columns missing`：TPEx 根表缺股票代號或終止上櫃日期欄 | 資料 | C03 |
| 34 | 34 | `TPEx delisting row malformed`：TPEx 下市列非完整陣列，或代號非四碼 | 資料 | C03 |
| 36 | 36 | `TPEx delisting effective year invalid`：TPEx 下市生效日無效，或不屬於請求年度 | 資料 | C03 |
| 38 | 38 | `TPEx delisting duplicate identity`：同年度跨頁有重複 code/date | 資料 | C03 |
| 47 | 47 | `TPEx delisting page unavailable`：必要 TPEx 下市分頁抓取失敗 | 暫態 | C02 |
| 50 | 50 | `TPEx delisting page schema/year invalid`：分頁年度／totalCount 不合根回應，data 非陣列或錯帶 tables | 資料 | C03 |
| 51 | 51 | `TPEx delisting page incomplete`：分頁筆數不等於 min(10, total-offset) | 資料 | C03 |

### `pipeline/official-universe.mjs`

流程：S2 replay 依賴／S3 宇宙差異解釋。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 30 | 30 | `reviewed migration pin outside effective interval`：8908 特例選中後找不到區間內合格 pin 事件 | 歷史 | C05 |
| 40 | 40 | `official source absent from controlled CAS`：來源 URL／SHA256／時間／原件不符合受控 raw 與 index | 歷史 | C09 |
| 47 | 47 | `profile reconciliation current CAS unavailable`：補解釋時當日官方報價缺受控原件 | 歷史 | C08 |
| 57 | 57 | `official universe change lacks effective announcement`：新代號或轉市缺有效官方事件；新增代號也無法以 reconciliation 解釋 | 資料 | C05 |
| 59 | 59 | `official universe removal lacks effective announcement`：baseline 某代號消失，但缺同身分、同市場且區間內生效的官方下市事件 | 資料 | C05 |

### `pipeline/profile-reconciliation.mjs`

流程：S3 舊公司表遺漏補證／S5 consumer。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 16 | 16 | `profile reconciliation quote endpoint mismatch`：歷史或當日報價 URL 不符市場與日期 | 歷史 | C08 |
| 24 | 24 | `profile reconciliation quote identity/close mismatch`：報價非唯一同 code/name 列，或沒有有效正收盤價 | 資料 | C08 |
| 43 | 43 | `profile reconciliation baseline selection mismatch`：baseline、歷史 opening／context、日曆／來源雜湊或公司集合不是原選定內容 | 歷史 | C08 |
| 47 | 47 | `profile reconciliation baseline receipt ambiguous`：歷史公司清單或報價在原 admission 不是恰好一個匹配來源 | 歷史 | C08 |
| 49 | 49 | `profile reconciliation baseline CAS unavailable`：原選定歷史公司清單或報價原件無法讀回 | 歷史 | C08 |
| 59 | 59 | `profile reconciliation is addition-only`：不是合法市場的新代號，或 baseline 日期不早於本次 | 一致 | C08 |
| 63 | 63 | `profile reconciliation historical selection changed`：交入的歷史 URL／SHA256／時間／bytes 不是原選定來源 | 歷史 | C08 |
| 67 | 67 | `profile reconciliation baseline source mismatch`：不是恰好三個來源，或公司清單／歷史報價雜湊與 baseline 不合 | 歷史 | C08 |
| 71 | 71 | `profile reconciliation profile identity/absence mismatch`：舊公司表已有該代號，或新表不是唯一同 code/name 公司 | 資料 | C08 |
| 74 | 74 | `profile reconciliation listing date ambiguous/future`：找不到唯一同 code/name、市場的上市日，或上市日晚於 baseline | 資料 | C08 |
| 76 | 76 | `profile reconciliation context mismatch`：公司表或三個證據來源 provenance／contextSha256 不合 | 歷史 | C08 |

### `pipeline/raw-store.mjs`

流程：S2–S4 原件儲存／S3 admission。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 18 | 18 | `raw storage root must be outside repository`：raw root 的實體路徑落在程式 repo 內 | 一致 | C10 |
| 31 | 31 | `raw CAS corruption`：同雜湊既有壓縮檔解開後與待存 bytes 不同 | 歷史 | C10 |
| 88 | 88 | `official admission opening hash mismatch`：opening 缺失或其 canonical SHA256 不等 admissionSha256 | 一致 | C09 |
| 97 | 97 | `official admission ledger collision`：同 contextRef 已存在檔案，bytes 卻不同 | 歷史 | C10 |

### `pipeline/run-core.mjs`

流程：不在排程鏈；developer historical-replay。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 24 | 24 | `historical quarter missing`：離線歷史重播缺任一代表股 2026-06-30 季資料 | 離線 | C15 |

### `pipeline/run-live.mjs`

流程：S2 boundedReplay。

| `7322426` 行 | `dc18af9` 行 | 錯誤訊息／觸發條件 | 重跑分類 | 條件組 |
| --- | --- | --- | --- | --- |
| 35 | 35 | `cached official profile schema invalid`：完整 cache replay 的官方公司表不是陣列 | 快取 | C14 |
| 43 | 43 | `historical replay action closure missing`：historicalReplay 的必要事件根回應或分頁 cache 不完整 | 離線 | C15 |
| 49 | 49 | `cached action root invalid`：完整 cache 的 TPEx 根表年度／data／totalCount 不合 | 快取 | C14 |
| 57 | 57 | `historical replay action closure missing`：historicalReplay 的必要事件根回應或分頁 cache 不完整 | 離線 | C15 |

<!-- JC51_TRIGGER_TABLES_END -->

### 沒有直接 throw 的 publish

兩版 `publish` 都會在早版分支重新 `validateMarket` 舊 full，接著 `assemble` 全部輸入；參見上方 S6。它 catch 後保留 gate code，但把訊息改為 `publication stopped`。主線新增的 publicFailureMessage 也只顯示「資料完整性檢查未通過」，不提供 throw 行號或股票。這是傳播位置，不能增加成另一種資料條件。

### 本任務新增的 C09 防護位置

上述 118 列是 `7322426`／`dc18af9`／`cc4c329` 的歷史清查；本任務另新增 `pipeline/market-lineage.mjs:11` 一個 G-DATA-03 呼叫位置，沿用 C09 的 `market baseline lineage invalid`。它在 S3 檢查 root、同日日期、context 是否缺失／循環、opening parent 的 schema／日期，以及第一跳 parent 全文是否等於 caller 選定的立即前版；其後再交既有 `validateMarket` 驗原件與快照。這不是第 119 種正式故障，而是修正 selector 時防止接受壞鏈的新防護；相同壞鏈不會靠原樣重跑解除。對照表的 15 組與位置數保留歷史比較口徑，C09 在本任務產品 HEAD 額外增加這一個呼叫位置。

## 版本差異：初查 132、目前 135 個提交不等於已有修法

本次執行 brief 指定的 `git log 7322426..origin/migration/standalone-20261007 -- lecture/新手投資講座/industry-map/`，再按檔案 `git diff` 及逐提交 `git show` 核對。下表先記原比較點 `7322426..dc18af9`，rebase 後三個提交另列。**沒有找到主線已修掉的 G-DATA-03 資料准入誤擋**；原比較範圍的 predicate／上游官方資料解析、事件補證與既有資料 schema 的最終內容都沒變。只因版本落後就選 (b)，現階段沒有證據支持。

| commit／群組 | 實際改動 | 對 G-DATA-03 的影響 |
| --- | --- | --- |
| `9c81f5b`、`e8f8190`、`6764fae` | run-live 傳 failureMessage 給 publish 的 status；publish 的公用訊息改成封閉字典；補測試 | 改顯示與讀取安全，不改 gate，也不保留精確內部 throw 到 latest；`safeFailure` 兩版都只回 STOP／reasonCode |
| `af2ec0a` | `finmind-credential.mjs` 移除跨 repo 的預設憑證檔，要求顯式 IMAP_FINMIND_ENV_FILE；加測試 | 正式 wrapper 已顯式設定 `/etc/jcv-imap.env`。不是 G-DATA-03 修正；本次只讀程式與非秘密設定名稱，沒有讀該檔 |
| `01b424c` | run-live 加判斷採用登錄與 run 後 ledger sidecar；snapshot-validation 加 date/date-time formats；新增帳本程式／schema | 不變更 G-DATA-03 predicate；既有三份資料 schema 無 format，新增 formats 不改它們的驗證。sidecar 是帳本後處理，不能修前面已 STOP 的資料；**不可整包帶去部署並觸碰 OPS-11 帳本工作** |
| `acb4ef1` | run-live 的 pending 採用收據加 asOfDate，帳本開啟已簽核量測 | 不影響地圖資料 gate |
| `1fa36f3`、`e1f016b`、`dc18af9` | 帳本唯讀投影、收件與 readback 完整性 | 不在地圖官方准入 producer 路徑；不以這些新增功能解釋或修復舊版 STOP |
| `86550d4`、`fa30409` | page-v3-client 到期狀態、回退後歷史錯誤訊息顯示 | 改畫面狀態，不讓資料 gate 通過，也不自行發布 |
| `fdf0b82`、`ae4627b`、`f44c156`、`ca10245`、`68574d7`、`e53fb47`、`c1183e4` 等 merge，以及其餘文件／裁示／圖片保存 | 補入既有歷史與部署文件；另有 `d858219` 等原件保留工作 | commit 日期可能早於來源，但先前不在其祖先內；以最終 blob 比較確認，不能只看提交標題推定修復 |

`assemble`、`critical-codes`、`early-market`、`filings`、`market-ingest`、`market-migrations`、`official-actions`、`official-universe`、`profile-reconciliation`、`raw-store`、`run-core` 兩版 blob 完全相同。run-live 的最終差異限帳本與 failureMessage 傳遞，publish 的最終差異限錯誤顯示／status 欄位；因此直接觸發清單兩版相同。這是靜態結論，不宣稱新版本在正式輸入上已實跑通過。

### rebase 後新增的三個主線提交

| commit | 影響與本案結論 |
| --- | --- |
| `34b1d71`／JC-52 | 新增 stop-detail／stop-checks 與安全欄位 metadata，離線能標出 C09／C11；沒有改掉其 predicate。原版安全投影沒保存的細節不會因新程式而補回歷史檔 |
| `e5180a0`／JC-53 | 補正式監看、長期 STOP／current 過舊／heartbeat 警報及六欄安全診斷讀取；不發布地圖、不補財報或修同日 lineage |
| `cc4c329`／JC-54 | 多年日曆、已審查臨時休市與跨年預警；可能改 G-CAL-01／交易日窗口相關行為，但未改本件 C09／C11，也不提供缺漏季報。沒有把 14 次 G-CAL-01 一律歸因或宣稱已解 |

因此 118 位置表仍保留**原比較點的行號**供重做；目前主線插入 metadata 導致行號位移。產品修正只在本任務新增的 selector 與兩處 lineage 接線，不把 JC-52 的診斷改進當作已解正式阻擋。

### 另外核對：有執行成功卻沒看到新版的相關改動

這裡的「成功」要先辨別：`LOCAL_PUBLISHED` 是網站 publish 已完成；`PREVIEW_GATES_PASS_NOT_PUBLISHED` 是預覽驗證通過；`EARLY_ALREADY_PUBLISHED`／`NO_EARLY_SESSION` 是免再發布；monitor `checked` 是監看檢查完成。這幾種都可能沒有 STOP，但不代表同一件事。

| 比較對象與改動 commit | 兩版實際差異 | 若正式收據顯示成功，該怎麼判讀 |
| --- | --- | --- |
| `run-mode.mjs`、publish 的 payload 寫入／verify／switchCurrent、`rollback.mjs`、`watchdog.mjs`、`run-lock.mjs` | run-mode／rollback／watchdog／run-lock blob 相同；publish 的 staging、不可覆寫檔案、manifest、verifyRelease、retention、switchCurrent 主路徑未改；沒有新增內容去重 | **未找到主線新增「成功但不發新版」或修掉這種行為的核心改動。** 對 LOCAL_PUBLISHED 需核 releaseId/path、site pointer 與對外 route；對其他成功狀態依原分支查，不拿整套升版當答案 |
| run-live／publish：`9c81f5b`、`e8f8190`、`6764fae` | 增加安全 failureMessage 與 status.lastFailure.message，並封閉可對外顯示的訊息；沒有移動 switchCurrent | 可改變畫面顯示的停更原因，不改實際網站版本。還要區分兩版都已有的邊界：switchCurrent 後 finally 寫 status 若失敗，能出現 pointer 已切但最終 STOP；單看 exit 不能取代 pointer／manifest |
| run-live 帳本：`01b424c`、`acb4ef1` | captureAdoption 在資料處理前，失敗另存 pending；ledgerSidecar 在 run 的 finish 收據之後，失敗另存 ledger-module-failure，維持原 report 回傳 | LOCAL_PUBLISHED 與 ledger_failed 可同時存在，不能把帳本失敗當成沒有發布地圖。若 service exit 與 finish report 不合，要對時間序與帳本獨立收據；不能順便部署帳本來試 |
| `render/page-v3-client.js`：`9c81f5b`、`e8f8190`、`86550d4`、`fa30409` | 只改 stopped/stale/deadline 與回退後 lastFailure 的文字選取（最終差異在 `refreshStatus:11–16`） | 能解釋「狀態看起來不同」，不會切網站 pointer。若 payload 已新但畫面舊，查 route／HTTP bytes／瀏覽器狀態；不能用這項解釋 native current 本身仍為 10/30 |
| `scripts/imap/imap-admin`：`393cb24`、`9c81f5b` | `atomlink/release_pointer/current_program:31–44` 統一 **program** pointer 的絕對／相對格式；runtime status/readback 改低權限且有限大小／期限的讀取；rebuild 的 selector readback 也改走該 reader | 這是有實質影響的**維運部署／sync／失敗恢復與程式指標**修正；不是排程 publish 的網站 payload pointer 修正。若「成功」指維運命令，需 deploy-audit、program pointer、selector/readback 與該命令結果，再判斷；不能因為有此修補就推為 G-DATA-03 的 (b) |
| `scripts/imap/production-monitor.mjs`／`run-monitor-isolated.mjs`：`0294c0f`、`87e3f73` | outbox 寫前加 16 MiB 上限；isolated monitor 有 notificationPending 時保留 exit 2 | 影響告警持久化與監看 exit，不發布網站。`status=checked` 或 monitor exit 0 不能證明主流程成功；需要主流程 attempt 和網站收據 |
| `scripts/imap/staging-admin.py`／`staging.py`：`295e4c1`、`9a4adc3` | 測試機低權限 runtime JSON reader、P4 自己的 staging SSH 預設位置 | 不在正式 wrapper 的 scheduled live 路徑；不能用測試機成功代替正式發布證據 |
| `finmind-credential.mjs`／`scripts/imap/install-development-timers.sh`：`af2ec0a` | 顯式憑證路徑與開發機 user timer 設定；正式 wrapper 仍顯式給原設定名稱 | 可能改開發機的執行前置條件，但不是正式 LOCAL_PUBLISHED 後不換版的邏輯 |

以上另外查了 `scripts/imap` 的 final diff 與相關 commit，不把 `migration/industry-map` 新保存的歷史部署收據當成這次已執行變更。`imap-admin` 等封包外工具本次沒有正式安裝雜湊讀回，**不宣稱正式機尚未或已經安裝上述修補**；若走維運命令分支，要由其原生收據確認。

## 10/30 後沒有新版的可能路徑與所需證據

OPS-14 已確認 10/31–11/14 現存 73 次全為 STOP；OPS-11 的網站 pointer 快照為 10/30。下表保留程式可能路徑與排除方法；除已取得的執行狀態外，不把其他分支或精確資料根因當成已發生事件。

| 可能路徑 | 程式依據 | 正式機還需的唯讀證據 |
| --- | --- | --- |
| 10/31 後現存嘗試全為 STOP：已確認 73／73 | 任一資料 gate 可在 publish 前停止；publish 自己也可能失敗；CLI 遇 STOP exit 2 | 已有每次 status／reasonCode／runDate 投影；仍需當次完整 start／finish 與輸入原件定位具體 gate。匯出沒有所有次數的 scope／資料日／時間，亦未排除已刪 run；不能把 54 次相同大類碼當同一原因 |
| 部分排程未開始、被鎖擋或非交易日跳過 | runLive 外層 run.lock busy 另存 `-busy.json`，不一定更新 latest；runScope skip 回 NO_EARLY_SESSION；早版同日已有版回 EARLY_ALREADY_PUBLISHED | start／busy／finish 完整目錄及 journal invocation 清單、timer 觸發紀錄；start 無 finish 另查 timeout／signal／服務 exit。`Persistent=no` 不會補跑停機錯過的排程 |
| 成功，但因內容相同所以不產新版 | **兩版都沒有這種去重分支**；`run-mode.mjs:17–18` releaseId 含執行台北日期／分鐘及 assembled 雜湊；不同排程時間會有不同 id。相同分鐘相同輸入可重用同 id，publish 仍驗證、切 current 並回 LOCAL_PUBLISHED | 若聲稱 LOCAL_PUBLISHED 但無新版，需該 report 的 releaseId、manifest、release.json 與 calculation；不能用「分數不變」解釋跨日仍為 10/30。EARLY_ALREADY_PUBLISHED 是另一個有明確 status 的分支 |
| 算完或預覽通過，但是沒有正式發布 | `run-live:220–225` 先存 calculation；publish 還有其他 gate；preview 回 PREVIEW_GATES_PASS_NOT_PUBLISHED | calculations 與 staging／manifests／site/releases 逐項 inventory，報告 status，實際 ExecStart／argv；計算檔存在不等於發布。OPS-11 當前 wrapper 沒有 --preview，還需歷史 invocation 才能排除手動預覽 |
| 曾有新版，後來回退到 10/30 | `rollback.mjs:13–18` 可把 current 切回 previousReleaseId；program pointer 與網站 payload pointer 是兩回事 | `site/status.json` 的 active／previousReleaseId／rollbackAt、完整 release manifests 的 tradeDate 與 scope、網站 releases inventory、維運部署／rollback 收據與 journal；保留新舊 calculation／manifest，即使 payload 已過 retention 也查內部收據 |
| pipeline 指向的資料 root 與對外網站 pointer 不一致 | `publish.mjs` 只操作 root/site；native wrapper root 是 `/var/lib/jcv-imap`，OPS-11 讀的是 `/srv/jcv-imap/site/current` | 兩個 site 目錄與 current 的 realpath／readlink／mount 對應、兩處 manifest／release.json 雜湊及 nginx 實際 route 的維運唯讀投影；若同一實體就排除此分支，不猜兩路是同一處 |
| current 指向新內容但瀏覽器仍顯示舊內容 | 快取或 route 可影響畫面；不能解釋目前 native pointer 本身仍指向 10/30 | 需有新 pointer 的正式收據後，再由維運提供受權保護 route 的回應 payload 雜湊與 header；本任務不打正式網址，也不以本機畫面代替正式證明 |

watchdog 會寫 `site/status.json` 為 stale／IMAP_DEADLINE_MISSED，但是不切 current，也不改 `runs/latest.json`（`watchdog.mjs:9–18`）。因此 site/status 與 latest 的原因碼不同不一定互相矛盾；需要時間序與同一 attempt 交叉核對。

## 修法定案與維運交接（本任務不部署）

| 問題 | 類別／決定 | 還需要什麼才可宣稱恢復 |
| --- | --- | --- |
| 同日基線選取誤擋 C09 | **(c)**；本任務已修 selector 與 producer 接線，同原件保留舊 STOP／新 PASS | Assistant 同 HEAD 主機檢查、獨立 review／CI，之後另案核准限定部署；正式自然排程與網站讀回仍未做 |
| 11/14 財報缺三股 C11 | 維持 STOP；只有來源確實補齊才成立 **(a)**，不是已必要的 (d)。若永久涵蓋不了而改代表股／缺件政策，另走 **(d)** | 三來源同一次完整官方回應、代表股 20／20、其餘 gate 及正式發布收據。期限觀察日為一般／第一上市 11/16、金控補正 11/30，無 API 補齊日或地圖恢復日保證；不能只升舊主線選 (b) |
| 四版本證據到期 | 與 STOP 分開的 **(d)** | JC-55／研究另走提案→簽核，不改 validUntil 繞過 |
| 其餘 G-CAL-01、early unavailable 與各次未定位 G-DATA-03 | 尚未逐件定因 | 保留 73 次清單與缺證界線；不把一個修補宣稱解掉整段歷史 |

### 限定部署的準備與執行步驟

以下給維運另案採用，**不是本任務的部署授權，也不是現在可直接把整條主線上正式機**。主線 run-live 已串 `captureAdoption`／`ledgerSidecar`，整包升版會碰到 OPS-11 帳本部署；因此只 backport（把這次小修補帶回舊程式）兩個檔案，部署候選的啟動鏈須與原 `7322426` 一樣不含帳本。本任務只離線產生／核對 backport 差異，不切任何正式 pointer。

1. 主機全檢、review 與 CI 通過後，在隔離組包目錄取已驗證的 `7322426` 正式封包。基準原 tar SHA `7ac2b61667b36be241ae4e14e2e7503c12a8d74a496e106fbc8cb236a5365291`，manifest SHA `dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78`；來源與下載核對程序見 [備份報告](reviews/2026-11-12-prod-bundle-backup.md)。勿以主線新包取代這個基準。
2. **只新增**本報告同一提交的 `pipeline/market-lineage.mjs`，並在原包的 `pipeline/run-live.mjs` 做五個局部接線：匯入 `admissionLineage`；在 `officialInputs` 旁宣告 `fullAdmissionLineage=fullMarketLineage`；full 的 `admitOfficialMarket` 前呼叫 selector；admit 與 ingest 的 `baselineLineage` 改傳該結果。原 `fullMarketBaseline`、early consumer 的 immediate lineage、input 的 saved baseline／fullMarketLineage 全部保留。不要複製主線整份 run-live，也不帶本次測試原件到 production runtime。
3. 重建候選的封閉 manifest，逐檔與原包比對：只允許上述兩個程式檔與 manifest／source metadata 改變。列出基準 commit、JC-51 修補 commit、兩檔 hash、tar hash、manifest hash與全部檔案差集，重跑同原件離線測試；候選掃描不得出現 `captureAdoption`、`ledgerSidecar`、`prediction-ledger` 的新增啟動呼叫。**新包 SHA 尚未產生／簽核，不能拿 branch HEAD 冒充可部署 tar 的 SHA。**
4. 交 OPS-11 核對沒有帳本啟動鏈、ledger 檔／目錄、unit、timer、wrapper、憑證、selector 或對外網站設定變更，再由本人核准這一個限定候選。保留原 program pointer、active judgment、網站 current／previousReleaseId、manifest hash 與鎖／timer 狀態的唯讀前照；若現況已非原包先停，不覆蓋維運其他任務的新部署。
5. 核准後由維運使用既有 deployment lock／approved-bundles／imap-deploy-gate 與封包接收流程。既有 `imap-admin deploy-bundle <sha>` **會切 program 並立刻 rebuild**（`imap-admin:212–222`），不是只放包；目前財報缺件尚未證明恢復，會再次 STOP，所以在來源仍缺漏時不要盲跑這個命令，也不要略過 gate 手切指標。若須改成只安裝待排程，應由維運另案提供／核准該作業程序，本任務不修改管理工具。
6. 部署與自然排程後，維運核對 source／manifest／兩檔 hash、原件與判斷 selector 不變、帳本相關檔／unit／timer hash 不變，再查 start／finish、gates、current release.json／marketTradeDate 與受保護 route payload。只有資料 gate 與網站讀回都通過才稱「恢復更新」；C11 缺件時保留舊網站並回報缺件，不能以免費准入 PASS 冒充已發布。

### 回退步驟與帳本保證的界線

若候選安裝／重建失敗，既有 deploy-bundle 的 catch 會把 **program pointer** 切回 old；維運須實際 readback 證明，不只看命令 exit。不得清 raw／admissions／calculation、不得改判斷或 ledger 來讓 gate 過。若已發布而需回退網站，用既有 `imap-admin rollback` 與 deployment lock，核 activeReleaseId 回到事前記錄的 previousReleaseId，並保留兩版 manifests；**這個 rollback 只回退網站，不是回退程式**。程式復原用已保留且核准的原 tar，按既有 deploy-bundle 流程；它仍會 rebuild，若官方資料仍缺必須如實保留 STOP，不宣稱完整回復成功。部署前後若無法確認 program／payload 分別正確，停止後續動作並交維運處理，不用裸 symlink 操作繞過鎖。

本次實作與限定 backport 不新增帳本模組／資料寫入，run-live 的帳本段落差異為零；正式包若符合上方兩檔差集契約，才有「不碰帳本部署」的保證。**整包主線不符合契約，未組包／未做正式 hash readback 也不能宣稱正式帳本已驗證未受影響。**

## 第一階段驗證與尚未證明

第一階段只有報告，準備階段新增合成骨架；第三段原件到後，本次新增 native fixture／測試與 selector，並修改 run-live 的兩處 producer lineage 接線。靜態檢查輸出留在工作樹 `.tmp/jc51/`，不 commit proof 或收據副本。可重做的核心命令：

```sh
git rev-parse 7322426 origin/migration/standalone-20261007
git rev-list --count 7322426..origin/migration/standalone-20261007
git log 7322426..origin/migration/standalone-20261007 -- lecture/新手投資講座/industry-map/
git diff 7322426 dc18af9 -- lecture/新手投資講座/industry-map/pipeline/ lecture/新手投資講座/industry-map/lib/ lecture/新手投資講座/industry-map/schema/
git grep -n G-DATA-03 7322426 -- lecture/新手投資講座/industry-map/
git grep -n G-DATA-03 dc18af9 -- lecture/新手投資講座/industry-map/
```

- 已做：兩版全部 literal 清查、118 位置與錯誤訊息逐項對照、指定八檔與額外 producer／consumer 原碼讀取、原 manifest 相關檔案 SHA256 比對、OPS-11 原收據只讀雜湊。
- 已通過：118 列在兩個 pinned ref 的行號／訊息核對、報告相對連結存在、12 個排程檔符合原 manifest；`git diff --no-index --check /dev/null <本報告>` exit 0；`npm run check:frozen` PASS（105 檔、failures 為空）。
- OPS-14 本次已通過：manifest SHA256 與 10／10 檔案核對；latest 原文與 stdout 內原文 bytes 相同；run-list 與 stdout 的 80 筆 runRows 相同且檔名唯一；73 筆後續 STOP 與 14 個日期／各原因統計相符；87 列 journal 正確歸為 29 次程序退出；gdata03-details 明確缺四項細節。分析輸出 `.tmp/jc51/ops14-analysis.json`，不 commit 原始收據或其副本；文件相對連結、118 列保留、`git diff --check` 與 10 個原件雜湊未變檢查均通過。
- 未做：正式／測試機連線、SSH、部署、正式重跑、imap:preview／imap:live、行情／財報資料 API 呼叫、憑證或 env 讀取；未改限制清單中的檔案。11/16 的文件續補只查公開法規／公告／資料集說明。
- 第三段已確認：同原件 C09 的舊參數 STOP／selector 後免費准入 PASS，以及 C11 缺 6781／2327／2883；只修 C09，C11 保留 STOP。
- 尚未證明：73 次 STOP 各自根因、54 次是否同一觸發點、10/31 歷史 active selector／整個 run、已刪 run／輪替 journal 的完整性、缺漏官方財報已恢復、正式新版本成功、網站畫面已更新。
- 尚未做：獨立 review、recipe proof、PR CI、ready；主機程式檢查已通過，文件新 HEAD 的確認見文末，不把部分 commit 當整項驗收完成。

### 新增離線骨架的驗收界線

- [fixture 骨架](../../../lecture/新手投資講座/industry-map/test/gdata03-preparation-fixtures.mjs) 的 `preparationCases` 以條件組編號命名；`officialDocuments`、`marketFixture`、exact-URL offlineFetch 與受控 CAS 寫入提供後續替換原件的位置。`preparationEvidence` 明訂 `source=synthetic, productionReceipt=null, confirmedMisblock=false`。
- [單檔測試](../../../lecture/新手投資講座/industry-map/pipeline/gdata03-preparation.test.mjs) 針對 C01–C11、C13–C14 共 13 組，各先跑一個可接受的合成正件，再用真產品函式驗證一個具名 GateError／G-DATA-03。**這是每組代表條件的骨架，不是 118 個位置都各自重現，更不是 13 個正式誤擋。** C12 是 canonical 判斷缺項，C15 不在正常排程，沒有先造出程式修法。
- C07 目前只到真 migration receipt／listingPriceException constructor，不代表該組所有 downstream consumer 位置已跑過；C14 先把完整受控 cache 交給真 official-action consumer，得到同類資料條件的 G-DATA-03，**並未直接重現 run-live 私有 boundedReplay 第 35／49 行**。真正控制器呼叫鏈須等正式原件與可行的隔離測試邊界再補；不以它聲稱正式 cached STOP 已定位。
- 所有新測試都封鎖未注入的 global fetch；provider 資料也只來自 exact-URL 合成 response，從未連 FinMind 或官方站。只使用新建 tmp root，沒有載入憑證、env、runLive、publish、server 或 browser，也沒有生成／改寫研究判斷或簽核。
- 第三段原件已另外放入 native fixture，沒有把這 13 組合成骨架改稱正式證據；C09／C11 的原件回歸與其限制見上方。

準備階段的單檔命令如下；第三段新增的單檔命令列在後面，沒有在 sandbox 跑全套 npm test／test:games／test:imap：

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map/pipeline/gdata03-preparation.test.mjs
```

工作樹原缺 ajv／playwright；準備階段已依 brief 只在此 worktree 執行 `npm ci --ignore-scripts`（45 packages），沒有改 package.json／lock 或主 checkout。準備階段上述單檔命令 exit 0：**13 pass／0 fail／0 skipped／0 todo**，每個案例含一個正件與一個預期 STOP；未注入網路呼叫計數為零的 after hook 通過。分組覆蓋檢查也通過：118 個位置各歸一組、15 組計數相符、13 個骨架組別與對照表相符；相對連結存在、`git diff --check` 通過。原始測試輸出留 `.tmp/jc51/preparation-test-result.json`，不 commit。第二段只有文件修訂；第三段正式原件測試另列，不把準備骨架冒充正式重現。

### 第三段同原件回歸與待主機檢查

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map/pipeline/gdata03-prod.test.mjs
```

測試先以舊 selector 語意執行，得到 C09／`market baseline lineage invalid` 真失敗，再實作修正。單檔包含原件同日重播、衍生連續重跑、較早日期原參數不變、錯 root／parent／未來日期／缺 admission／缺 context／原 raw 毀損六種應拒絕負件、財報缺件與 20 股控制組、四版本到期邊界。global fetch 封鎖，只有注入的本機原件 response；不呼叫 runLive、credential loader、server 或 publish。最終單檔 **10 pass／0 fail／0 skipped／0 todo**，82.2 秒；原始輸出 `.tmp/jc51/native-test.stdout.txt`。另用 loader 注入舊 controller「直接傳立即前版」的選取語意，同一個測試 **0 pass／1 fail**，明確在 market-ingest 的 lineage guard 拋 C09，輸出 `.tmp/jc51/native-red.stdout.txt`；這不是執行整個舊正式包，也沒有改產品檔來假造失敗。

本次重核三個 pinned ref 各 118 個位置、訊息與順序相同，歷史分組表仍為 118 列／15 組；fixture 壓縮原件共 10,529,075 bytes。第三段原件 663／663 檔 hash 再核相同，`npm run check:frozen` PASS（105 檔、failures 空）。限定 backport 的本機差異與 hash 收據在 `.tmp/jc51/prod-backport-check.json`／`prod-backport.patch`：只有原 run-live 加接線及新 helper，零帳本新增呼叫，原 saved lineage 保留；這些不是已簽核的 deployment bundle，也未部署。

另選跑既有 `s2-regressions.test.mjs` 的 `ruling8 listing persistence same-day retry|root ruling8 saved same-day consumer` 四個案例：sandbox 為 **0 pass／4 fail**，四次都在未修改的 `freshConsumer:878–883` 子程序 setup 報 `spawnSync ... ETIMEDOUT`（每次 30 秒），不是產品 gate 回傳；同 sandbox 的最小 child-ok spawnSync 探針亦回 `EPERM`。這個 sandbox 結果不能記成通過，也沒有重試整套或放寬測試；主機結果另列下一段。輸出 `.tmp/jc51/s2-lineage.stdout.txt`，與已通過的十項 native component 回歸分開。

Assistant 已代跑程式提交 **`9b1ec645003cb81827e831fb353f472d38fae705`** 的主機檢查：`npm test` **64／64**、`check:frozen` failures 空、`test:imap` **1145／1145、0 skipped**，三者 exit 0；包含前述 sandbox 逾時的四例，未放寬測試。原始輸出位於 `.tmp/host-checks/`；這是 Assistant 的主機收據，不冒充本任務在 sandbox 跑的全套測試。本次續補只改本文件，不改程式／fixture，由 Assistant 對文件提交後的新 HEAD 再確認 `npm test` 與 `check:frozen`。

U1–U2a（觸發清查／發布分支／分組與合成骨架）、U3（原件 component 定因、到期與三股期限／來源分流）、U4a（同日基線誤擋修正）已完成並保留完整 inputs 缺件界線。U5 的程式同 HEAD 主機檢查已綠；文件提交後的檢查確認、獨立 review、recipe proof、PR CI／ready 待後續。依 Assistant 指示，本次 commit 後交最終 HEAD，不 ready、不部署。

JC-60 已另備[(d) 財報季交界「缺件沿用上季」政策提案](proposals/2026-11-filing-season-carry-forward/README.md)及預設關閉的程式，供本人決定是否簽核方案 A 與寬限天數。沒有有效的本人簽核政策檔，仍維持本報告既有 STOP 結論；這個提案不等於正式資料已恢復、已啟用或已部署，也不解除 JC-55 的研究證據更新需求。
