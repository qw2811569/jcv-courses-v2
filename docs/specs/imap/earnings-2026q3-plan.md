# IMAP 2026 Q3 財報季逐家更新計畫

狀態：Codex 準備稿，待 Claude 複審；不是已採用提案、判斷包或部署核准。

查核日：2026-10-13(Tue)，Asia/Taipei；環境 readback：13:59:44 +0800。

## 結論與範圍

20 家中，取得官方 Q3 財務發布／預定財報法說日期 **2 家**，其餘 **18 家未知**。最早為 **1303 南亞，2026-10-12(Mon) 13:30:56，已公告自結合併損益**；2330 台積電預定 **2026-10-15(Thu) 14:00 財報法說**。自結公告、預定法說、董事會通過、核閱季報申報是不同事件；本次沒有確認任何一家完整 Q3 核閱季報的實際申報日期，該欄 20 家均列未知。未知不等於公司未公告。

現行程式能辨識較新的季報期別、證據到期、席位排除與差異原因，已有 proposal schema 和逐欄簽核閘門；**尚無完整的財報／月營收／到期事件→每週 `imap.proposal/v1` 產生器**。此外，既有到期閘門不會在 2026-11-13(Fri) 自動執行 R019 截止處理，須於截止前完成具名提案、Claude 審核及後續交付。

本次只新增本計畫。未改判斷包、規則、程式，未呼叫 FinMind、未跑瀏覽器、未操作測試或正式服務，也未執行未來週二批次。所有計算均以 `nice -n 19` 單一程序執行；既有測試只在自己的暫存測資目錄寫入並清除。

## 依據與工作樹

- 主工作樹：`/home/chenkuichen/app/jcv-courses`，分支 `migration/standalone-20261007`，讀取時 HEAD `2c542fa`；原有 dirty／untracked material 保留。
- 現行程式與 c 判斷包：`/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3`，分支 `feat/imap-v33-continuous`，讀取時 HEAD `05e73f0`。以下程式路徑以此 worktree 為根；不宣稱與正式主機程式 bytes 相同。
- 共用頁 `shared-context.py check`：PASS，revision 18，state SHA256 `5ba00815a378bf3678027bb124aa003b37e1b60c528598cdb9f27b4436c3be02`。metadata readback：instance `jcv-code-dev`、project `serious-courage-498515-g0`；physical cwd 為 P4 主工作樹。
- 本人裁示以主工作樹 `lecture/新手投資講座/industry-map/research/decisions/owner-rulings.jsonl:17–19` 的 IMAP-R017～R019 為準。R019：財報季逐家更新、每週二依 §4.5 審核；2026-11-13(Fri) 前未完成者標「待新財報」並退出優先席，不展延舊證據。
- 主規格 `docs/specs/2026-10-08-industry-map-autoupdate.md:218–230`：§4.5 角色與提案→簽核；「財報、月營收、到期的完整提案產生器」實際在 **§13 的 P5 列，第 538 行**。§11 是測試與驗收，第 493 行起。此處釐清定位，不改規格。
- c bytes SHA256：`52f78cfe2105177691e7e1c4b1fed60dd1893e2ed7bcca95fd253ca0ef6c4c9c`。逐欄讀回：100 筆 validUntil 為 2026-11-14(Sat)，是 20 家各四因子＋估值；另 20 筆催化為 2026-12-31(Thu)。不能把 Q3 更新當成所有證據一併續期。
- `codebase-memory` 索引 generation 為 `2026-10-08T07:36:22Z`；worktree 在索引 project 外，scripts 有 excluded subtree，主工作樹相關新增檔 freshness 為 not_tracked。圖查詢的零結果不能證明不存在；本計畫以 scoped `rg`、原始碼與實跑測試作證，沒有重建索引。

## 逐檔時間表

日期一律由 Python `datetime.date` 或專案 `weekdayLabel()` 驗算年份與星期。民國 115 年轉為西元 2026 年；搜尋得到的民國 114 年／2025 年歷史資料全部不拿來推估本季日期。未以法律期限或過去法說節奏補值。

官方查詢包含公司名稱／代號搭配「2026／115、第三季、財報、董事會、法說」，並限定 TWSE、TPEx 或公司官網；另少量讀取公司 IR 頁與 TWSE OpenAPI 最新重大訊息。下表未知列的連結是**後續查核入口**，不是該公司未公告的證據。TWSE 資訊揭露頁的無瀏覽器 open 部分只回空表骨架，AES／凱基金頁只取得較早期資料；官方搜尋無命中也不代表未公告。TPEx 本次一個查詢端點回非 JSON，記未知，沒有以空回應認定未公告。

| directionId／方向 | 代表股 | Q3 發布／預定財報法說日期 | 事件口徑、官方證據或查核入口 | Q3 核閱季報申報日／入批條件 |
| --- | --- | --- | --- | --- |
| 1 ODM／伺服器 | 3231 緯創 | 未知 | [TWSE 資訊揭露](https://wwwc.twse.com.tw/IIH2/zh/company/information.html?code=3231)；未取得本季官方日期 | 未知；取得原件後進最近週二 |
| 2 高速交換器 | 2345 智邦 | 未知 | [TWSE 資訊揭露](https://wwwc.twse.com.tw/IIH2/zh/company/information.html?code=2345)；未取得本季官方日期 | 未知；取得原件後進最近週二 |
| 3 散熱 | 3017 奇鋐 | 未知 | [TWSE 資訊揭露](https://wwwc.twse.com.tw/IIH2/zh/company/information.html?code=3017)；第三方在 Q3 開會的分類不能證明公布 Q3 財報 | 未知；取得原件後進最近週二 |
| 4 NOR／一般DRAM | 2344 華邦電 | 未知 | [TWSE 資訊揭露](https://wwwc.twse.com.tw/IIH2/zh/company/information.html?code=2344)；未採第三方推估日期 | 未知；取得原件後進最近週二 |
| 5 CCL | 6213 聯茂 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 6213、年度 115）；限定官方搜尋未取得日期 | 未知；取得原件後進最近週二 |
| 6 光通訊／矽光子 | 6442 光聖 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 6442、年度 115）；限定官方搜尋未取得日期 | 未知；取得原件後進最近週二 |
| 7 ASIC | 3661 世芯-KY | 未知 | [公司新聞中心](https://www.alchip.com/en/Newsroom)；取得 Q2 資料，未取得 Q3 日期 | 未知；取得原件後進最近週二 |
| 8 BBU備援電源 | 6781 AES-KY | 未知 | [公司法人說明會](https://www.advancedenergysolution.com.tw/download.php?lang=tw&tb=6)；所得歷史資料不補本季日期 | 未知；取得原件後進最近週二 |
| 9 半導體製程耗材 | 1560 中砂 | 未知 | [公司法說會資料](https://www.kinik.com.tw/zh-tw/Investor/Conference.html)；無瀏覽器回傳未提供日期 | 未知；取得原件後進最近週二 |
| 10 先進封裝 | 2330 台積電 | **2026-10-15(Thu) 14:00，預定** | [官方 Financial Calendar](https://investor.tsmc.com/english/financial-calendar)列 3Q'26 Results；[官方活動頁](https://pr.tsmc.com/chinese/events/investor-meetings)列同日法說 | 未知；2026-10-20(Tue) 首批，須取得實際發布原件 |
| 11 ABF載板 | 3037 欣興 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 3037、年度 115）；未取得 Q3 官方日期 | 未知；取得原件後進最近週二 |
| 12 重電／電網 | 1519 華城 | 未知 | [公司重大訊息](https://www.fortune.com.tw/tw/Investor_news.aspx)；所得 Q1／歷史 Q3 不能作本季日期 | 未知；取得原件後進最近週二 |
| 13 先進製程廠務 | 2404 漢唐 | 未知 | [公司投資人入口](https://www.uisco.com.tw/left.htm)；未取得本季官方日期 | 未知；取得原件後進最近週二 |
| 14 被動元件 | 2327 國巨 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 2327、年度 115）；Q3 期間召開的法說不是 Q3 財報發布證明 | 未知；取得原件後進最近週二 |
| 15 藥品／CDMO | 6446 藥華藥 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 6446、年度 115）；未取得本季財報日期 | 未知；取得原件後進最近週二 |
| 16 金融 | 2883 凱基金 | 未知 | [公司 IR](https://kgi.irpro.co/tw/index.php)；頁面取得 Q2 財報／法說，未取得 Q3 日期 | 未知；另人工核 BVPS／同日同業 PB，不能依賴 EPS stale |
| 17 資訊服務 | 3029 零壹 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 3029、年度 115）；未取得本季官方日期 | 未知；取得原件後進最近週二 |
| 18 醫材／隱形眼鏡 | 6782 視陽 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 6782、年度 115）；未取得本季官方日期 | 未知；取得原件後進最近週二 |
| 19 塑化 | 1303 南亞 | **2026-10-12(Mon) 13:30:56，已公告** | [TWSE 官方重大訊息 OpenAPI](https://openapi.twse.com.tw/v1/opendata/t187ap04_L)：公司 1303，主旨「公告本公司2026年第3季自結合併損益」；自結，非完整核閱季報 | 未知；2026-10-20(Tue) 首批交自結原件與季報待補清單，不宣稱窗口已更新 |
| 20 低軌衛星 | 3491 昇達科 | 未知 | [MOPS](https://mops.twse.com.tw/)（代號 3491、年度 115）；未取得本季官方日期 | 未知；無 EPS 模型，另人工追財報與缺口 |

南亞公告的官方出表日是 2026-10-13(Tue)，發言／事實發生日是 2026-10-12(Mon)；不能把出表日當首次公告日。原始 HTTP JSON bytes SHA256：`675e8514dcc3f16772ee03c5d2c830ea7eb46255bbab18c9bb491d5909d5293d`，本次小量官方查讀兩次 hash 相同；本任務未另存 raw 檔。日期與口徑另由 [當日中央社報導](https://www.cna.com.tw/news/afe/202610120197.aspx)及 [當日 MoneyDJ 轉載重大訊息](https://www.moneydj.com/kmdj/news/newsviewer.aspx?a=c27a3ae3-ec0b-492a-b1f9-e6a5e43d7f58)核對。只採日期／自結口徑，不在本計畫採用獲利數字。

台積電預定日另由 [2026-10-13(Tue) 聯合新聞網／今周刊報導](https://udn.com/news/story/6839/9811299?from=udn-relatednews_ch1015)交叉確認。法說前不能填入實際季報公告日；日後公司改期時須以新官方公告修正私有時間表。1303 南亞與 2408 南亞科不可混用；後者不是這份 c 判斷包的代表股。

## 現行 pipeline 的實際行為

### 觸發、席位、頁面與 packet

| 機制 | 原始碼與實際條件 | 席位／分數影響 | 頁面／packet |
| --- | --- | --- | --- |
| 季報偵測 | `pipeline/filings.mjs:5–46` 讀 TWSE 一般業、金控、TPEx 財務彙總三來源；以公司代號、年度、季別得 periodEnd。`run-live.mjs` 正常執行重新讀官方公告，只有 explicit historical replay 才走歷史公告快取 | 未讀重大訊息自結、董事會預告、IR 法說日曆；官方彙總端點尚未換期時不觸發。沒有「法說一開就自動 stale」功能 | snapshot 留期別、出表日、來源 URL／raw hash；packet 不直接輸出季報行事曆或自結狀態 |
| `epsWindowStale` | `filings.mjs:37`、`assemble.mjs:76`：有 `valuation.eps.periodEnd` 且 filing.periodEnd **大於**模型 periodEnd。assembler 重算，不直接信任 snapshot 的布林值 | 依現行 `excludeIf` 排除 priority；總分 ≥40 才為 watch，否則 none。估值／因子／催化分、合理價不因 stale 自動改寫。c 有 EPS 的 18 家目前 periodEnd 都是 2026-06-30(Tue)，包括 normalized／core／情境窗口，也照此比較 | packet 保留 `expiry.epsWindowStale`、`seatExclusions`；v3 表格／明細顯示「估值窗口待更新」 |
| PB／none 漏口 | 同一判斷式只檢查 EPS。2883 是 PB、3491 是 none，沒有 EPS periodEnd | 新 Q3 不會令這兩家的 epsWindowStale=true。PB 的 BVPS 與 peer BVPS 沒有對應 stale gate；須人工追新財報，不代表已刷新 | 不會因新季報自動顯示 EPS 窗口排除原因 |
| `expiredEvidence` | `assemble.mjs:21–35,75–83` 遞迴檢查 factors／valuation／catalyst 及內層 source：`evaluationDate > validUntil`，含到期當日有效 | 任一到期路徑即列排除原因；只排 priority，不自動歸零、刪方向或改分數。未必一律降 watch，仍有總分門檻 | packet 留 `expiry.expired` 路徑及 exclusion；v3 顯示「證據到期」、計入過期／待更新方向數 |
| `new-filing` | `assemble.mjs:114–143,185–191` 在有可重現 baseline 時，將新 filings 單獨帶入舊判斷／行情／日期做反事實比較；tracked 含 scores／seat／seatExclusions／expiry | 首次 false→true 即使分數不動或本來是 none，也能產生此原因碼。它是**差異歸因**，不是持續待更新旗標或提案。下一版 stale 仍 true 且 tracked 未再變，就不保證再出現；無 baseline 的首版 reasons=[] | packet `diff.reasons`；頁面今日變化譯為「新財報待更新」。持續狀態應看 expiry／exclusions，不能只看今日原因碼 |
| 公告資料不明 | `filings.mjs` 空來源、漏代表股、重複／歧義、錯季別、未來年、過期出表等拒收；`assemble.mjs:149–163` 要完整 coverage、observedOn、periodEnd／source | 整版停止，保留上一版；不得以「沒有新財報」替代。沒有成功發布新 packet 的證據時，不能宣稱逐家標記已上頁 | `run-live.mjs` 寫 STOP／停更 status；頁面和 packet 維持最後成功版，須同時讀 status |

入口：`run-live.mjs` → `ingestFilings()` → `assemble()` → `calculateDirections()`／`applyDiff()` → `projectPacket()` → `publish()`。`publish.mjs:11,51` 使用 `renderPageV3()`，頁面和 packet 來自同一次 assembled result。`lib/packet-projector.mjs:11–15,202–221` 白名單投影上述旗標；內部來源仍過濾。

正常執行以 `runDate` 擷取公告，以行情 `evaluationDate` 算到期。公告出表日需位於 observedOn 同月、periodEnd 不得晚於 sourceAsOf；missing／ambiguous 會 fail closed。此官方彙總源是否已上架 Q3，仍須逐家讀回，不能只看自結新聞。

目前 publisher **沒有「待新財報」專用狀態或自動文案**；既有 v3 是「估值窗口待更新／新財報待更新／證據到期」。研究更新須提案補明文字；不得自行新增 judgment.status（現有只收 scored／provisional／initial）。

### 已實跑的本地證據

在 `imap-charts-v3` worktree 執行以下限定測試；單一 worker、無瀏覽器，選中之測試沒有實際 HTTP／FinMind 呼叫：

```bash
nice -n 19 node --test --test-concurrency=1 \
  --test-name-pattern='expiry inclusive|new announced quarter|three-way expiry|three-way new-filing|G-DATA-03 missing filings|official filings adapter|filings unknown|missing canonical EPS|filings endpoint failure' \
  lecture/新手投資講座/industry-map/pipeline/core.test.mjs \
  lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs
```

結果：**12 tests／12 pass／0 fail，約 11.94 秒**。覆蓋含當日有效、分數保留但席位排除、expiry／new-filing 歸因、公告錯年與缺漏／端點失敗。原始測試 `core.test.mjs:81–95,127–140`、`ingest.test.mjs:109–137` 可回查。

另以 `nice -n 19 node --input-type=module` 執行唯讀 inline assertion（沒有新增 script／fixture）：

- 讀真 c 判斷包＋規則 v2，價格只取 `test/fixtures/legacy-929-prices-0918.json`，合成 Q2／Q3 filing 比較；18 家 epsWindowStale=true、2883／3491=false，20 家總分前後一致，PASS。此為合成資料證明程式語意，不是當日行情或本季實際財報驗收。
- 對 c 第一方向，以 `expiredPaths()` 驗 2026-11-13(Fri) 與 2026-11-14(Sat) 均 0 路徑、2026-11-16(Mon) 5 路徑，PASS；也讀回全 c 的 100／20 到期欄位分布。
- 在既有凍結 packet 的緯創列注入 expiry／stale／diff 原因，經 `projectPacket()` 重投影，再跑 **v3 SSR**：保留旗標、HTML 出現「證據到期／估值窗口待更新／新財報待更新／條件追蹤席」，「待新財報」字串不存在，PASS。無瀏覽器、未寫頁面；不宣稱遠端視覺或正式驗收。

這些驗證沒有執行整套 UI／發布測試；本計畫也沒有代 Claude 簽核。

## 完整產生器還缺什麼

現行檔案閉包已查：`pipeline/`、`lib/`、`schema/`、`scripts/imap/`，並核 run-live／publisher 的實際呼叫路徑。歷史 `archive/`／`research/legacy-929/` 裡的 build-proposal 腳本不作現行入口。

| 層次 | 已有 | 逐週交付的缺口／準備方式 |
| --- | --- | --- |
| 事件輸入 | 最新季報期別＋來源 raw hash；expiry 遞迴掃描 | 未收月營收、重大訊息自結／更正、董事會預告／法說事件；缺首次公告時點、再公告／重編識別。先人工逐家封存官方原件，日期未知保持 null／未知 |
| 判斷計算 | 沿用已簽核因子／估值機械計分、窗口標記與反事實歸因 | 未擷取財務報表明細、未算 Q3 單季／近四季／normalized／核心口徑、未更新情境假設／PB；缺因素與催化的來源判讀。不能把季報較新等同 level 必須改 |
| proposal 物件 | `schema/proposal-v1.schema.json`、既有手製採用包；`approval-gate.mjs:94–105` 按 exact field/from/to、role、status、proposalIds／scope 查對 | 沒有事件轉換器、固定 ID／去重／週批切分、逐欄差異產生、open→review→adopted／revoked 台帳、整合 CLI／排程 |
| 證據承載 | 判斷 sources 可含 private internalRef，approval 可 hash-bound proposals／reviews | 現行 proposal schema 要 `{schema, changes:[...]}`；change 必填 schema/id/author/requiredRole/field/from/to/status，additionalProperties=false。**不能照規格範例直接塞 evidence／generator／directionId／validUntil**，也不能用單筆規格示例冒充可驗包。先沿用可通過的 changes 結構，把原件、口徑橋接與 hash 對照放獨立私有 evidence index／審查檔在既有 hash-bound 審查檔內列明索引／原件 hash，透過 approval.reviews 綁定；將來若加欄位，要另作契約實作與複審 |
| adoption | 判斷 bytes／規則 bytes／proposal／review hash 檢查與禁止自簽 | 尚缺每批產生候選包、完整 changed-field coverage、不可變 evidence manifest、schema 驗證、累積採用與關閉舊 open 案的一鍵流程；approved fields 要與候選包 from/to 完全一致 |
| 運行交付 | runtime 可選 bundleId；production wrapper 讀 active-judgment-id | source commit 不自動變更 accepted bundle 或重建服務；候選包須經核准交 O1，active id／SHA／rebuild／packet/status bytes 要另案 readback。未切換時須記「已審、未採用到服務」 |

`approval-gate.mjs:84` 對非 ruleOnly 的新包另要求 `role: claude`、`scope: mechanical-migration`、`baseBundleSha256 === basedOn.sha256` 的 review reference；不只要逐欄 scope。每週候選採用流程須處理這個既有基底審查欄位，不可重用綁舊 base 的簽核。若其 migration 命名／契約要調整，另案工程複審；本次不改 gate。

`scripts/imap/monitor.mjs:32–44,57–80` 的 outbox 是 missing-early／missing-full／summary／reader 等**監控通知**，物件為事件與 delivery state，並非 `imap.proposal/v1`；不能拿它證明研究提案產生器存在。

每週可先依現行 schema **人工形成**可審 changes 包，不必等待全自動化；Codex 整理證據及提案、Claude 審。產生器工程另案，不在本次計畫擴張為實作。P5 完成仍要真 2026 Q3 原件跑出至少一輪提案並完成真簽核，合成測試不能抵銷。

## 每家更新時必交的證據與提案

每家一份私有證據索引：company code／directionId、季別、首次官方公告與 raw 擷取時間、來源 URL、原件 bytes SHA256、採用時間、資料口徑（合併／個體、累計／單季、歸母／整體、本業／業外、自結／核閱）、第二來源及當日新聞、未知／待補欄位、預期事件、推翻條件。新聞與原件矛盾先重驗，不以敘事解釋；不推翻已驗數字而不列證據。

| 類別 | 要交的候選欄位／證據 | 審核角色與限制 |
| --- | --- | --- |
| 四因子 | 逐一保留／更新 level、gapStatus、reason、sources、observedAt、validUntil；財報不能證明的調價／供不應求／新業務利潤拆分維持未知或原有證據狀態；changed field 一項一提案 | Codex 提、Claude 審；分數不變的文字／日期／來源變更也要提案 |
| 催化 | event／dated／profitLink、窗口、reason、sources、validUntil；具名事件和獲利傳導分開舉證 | Claude 審；Q4 規則不因新季報自動延長 |
| EPS／估值窗口 | value、periodEnd、window、basisNote／模型 SHA、multiple 依據、quality、comparable、reason／sources／validUntil、模型分支與敏感度 | Claude 審；不能只把 periodEnd 換成 Q3 就消旗標。近四季須正確滾動；normalized／核心／情境照原核准方法重作橋接；合理價由 engine 算 |
| 特殊公司 | 華邦電採用稀釋分支；欣興核心同窗；台積電 normalized；漢唐／國巨／藥華藥／零壹／視陽／南亞情境假設；凱基金 BVPS 與 2882 國泰金 peer BVPS 同口徑／同季（2882 為估值依賴，不新增代表股）；昇達科仍未採估值時列理由 | 延續原方法的證據與判斷更新走 Claude；改代表股／方向／規則走本人，不能以季報更換算法 |
| 到期／維持 | 新證據能支持哪些欄位，就只更新那些欄位；列未更新欄位及其最早必要來源到期日。若無任何變更，交具名維持理由、證據索引與審查摘要，不造空的 adopted change | Claude 審；同公司有新財報，不代表五項研究證據都變新。validUntil 不得晚於必要來源最早到期日 |

**財因子規則的真例外**：現行 `research/rubric/2026-10-09-negval.json:76–82` 明定 financialFactor.periods 為 **2026Q1→2026Q2**，文字也寫 Q2 比 Q1。若想讓「財」改以 **2026Q2→2026Q3** 得分，須另提本人規則案並確認 engine／簽核遷移支援；不是普通 evidence refresh。未核准前，Q3 財務可放新證據與私有橋接，但不得把「財」偷偷換成新的比較窗口。現有 ruleOnly migration 還限定 legacy929→negval，下一版規則的完整支持也是工程待辦，不可只改 rubric JSON。

## 每週二審核批次

共通節奏：週一 Codex 整理原件與缺口；週二 17:00 前交 Claude 欄位提案＋候選 bytes＋證據索引，17:00 簽核節點、21:00 預覽讀回依規格 §8.1。以下時間是**交付目標**；服務同步、重建與部署仍交既有 owner／O1 流程，本任務不執行。截止後才取得的公告進下一批，不能預填實際季報申報日。

| Claude 批次 | 來源截點／納入公司 | Codex 必交 | 批次接受條件 |
| --- | --- | --- | --- |
| **2026-10-20(Tue)** | 2026-10-19(Mon) 已取得的原件＋週二截點前補件；優先 1303 自結與 2330 預定法說的實際原件，其他 18 家有新證據者才納入 | 全 20 家時間表／缺口更新；逐家公司 open changes；c→候選包差異；18 EPS／PB／none 口徑清單；若要滾動「財」，另交本人規則選項；首版到期撤席處理提案設計 | 真實 Q3 資料／日期雙證、不是合成資料；Claude 不審自己寫的判斷；已採用／未採用／待核閱／未公告日期分開 |
| **2026-10-27(Tue)** | 2026-10-26(Mon) 原件＋截點前補件；新發布、核閱季報補齊或更正的公司，不預測名單 | 同樣逐欄包；自結→核閱差異表、期別與 EPS 橋接；上批 adopted/open/revoked 追蹤；首次 stale 的 baseline 比較 | 每筆新增／改動對 exact from/to 與 bytes；只維持分數的 evidence／文字案也審；無新證據不硬湊變動 |
| **2026-11-03(Tue)** | 2026-11-02(Mon) 原件＋截點前補件；優先未更新五項到期欄位、PB／none 人工列管 | 20 方向×五項的完成矩陣，來源到期與推翻條件；新財報／月營收／催化提案；截止待新財報候選欄位清單 | 已刷新 EPS 但其它證據未刷新仍標部分完成；新月營收不當成獲利證明；未取得原件者維持未知 |
| **2026-11-10(Tue)** | 2026-11-09(Mon) 原件＋截點前補件；處理所有剩餘方向；若當日新增月營收或季報，先確認可驗原件再納入 | 最終週二研究包＋R019 截止處理包；逐欄有效期／首個排除日；未完成方向與「待新財報」文字；late-filing 待辦；完成／未完成驗收表 | Claude 簽研究與截止處理 exact 候選 bytes；本人只簽真正的代表股／方向／規則例外；留足 2026-11-12(Thu) 前採用／readback 時間 |

任何一批都要有：base bundle/rubric SHA、proposal IDs、作者／requiredRole、欄位範圍、候選 SHA、具名 Claude 結論、原件索引與 hash、採用日期／狀態、20 家未完成清單。規格 §4.5 拒收 missing／矛盾／撤回／超 scope／hash 不一致；編輯者不能自簽。審查通過但未完成服務採用者仍在未完成欄，不靠 source 檔存在宣稱生效。

若完整產生器未就緒，每批照 schema 人工做同一套候選資料包／證據索引，明確標 `manual` 準備方式於私有索引，不在 schema 未允許處新增欄位。不得自行跳過簽核、展延 evidence 或用通知 outbox 替代提案。

## 2026-11-13(Fri) 截止處理

1. **完成判準逐欄算**：有新原件、口徑／模型正確、所有改動 Claude 或適當 owner 簽核、候選 bytes adopted，並能讀回被採用的頁面／packet／status。只公告、只更新 EPS periodEnd、只改 validUntil、只 source commit 或只取得 review，不算完整更新。仍有任何必要證據待補的方向列未完成。
2. **不能等自然到期**：既有 c 在 2026-11-13(Fri) 還沒過期，2026-11-14(Sat) 也有效；下一個交易日 2026-11-16(Mon) 才會因這 100 欄位過期而排除 priority。`evaluationDate` 固定於交易日，即使週末重跑且沿用週五行情也不能當成已到期。
3. **沿用現有閘門的候選做法，先交 Claude**：在 2026-11-10(Tue) 批次提出未完成方向的逐欄「提前退役」案：將必要的到期欄位 validUntil **縮短至 2026-11-12(Thu)**，令 2026-11-13(Fri) evaluationDate 觸發既有 expiredEvidence；在 `headlineTemplate` 等既有可顯示文字欄位寫「待新財報」並說明未完成項。不得自創 status、改 excludeIf 或增設席位。本案是依 R019 的**待審執行提案**，本計畫未採用它；日期只能縮短，不能憑裁示替舊證據續期。
4. **在 2026-11-12(Thu) 前交付截止包**：Claude 綁 exact pending direction set／from/to／candidate SHA。若不同版本／成員使截止名單變化，重新形成差異與審查，不用未簽的條件程式改判斷包。交 O1 後，最遲 2026-11-13(Fri) 最後成功發布版須讀回未完成者均非 priority、頁面有「待新財報」、packet 有對應 exclusion／expiry、分數沒有因退役案被改寫，status 正常或如實停更。源資料／發布失敗時須報「截止未完成」，不能拿舊頁或 fixture 作驗收。
5. **late filing 不延舊證據**：最後週二後到 2026-11-13(Fri) 才公告／未及簽核者，依截止包退出優先席，2026-11-17(Tue) 再審新證據；不為保留席位臨時續期。不額外增加週中研究審核批次。已具新證據但未被採用仍標待辦；重返席位依新簽核與既有門檻，非單純換日期。
6. **保留完整審核痕跡**：20 方向都交「完成／部分完成／待新財報」清單；後兩類記 missing fields、官方公告日或未知、最早到期、禁止 priority 的原因與下一批。保留原 c bytes／來源與 baseline，不改 archive。

此截止候選使用普通判斷欄位與既有排除規則，應由 Claude 依 §4.5 審；若 Claude 認為需改成全域日期閘門、PB 通用 stale gate 或新增判斷 status，才另提**本人規則案**。本次不實作替代閘門，也不把計畫文字當成系統已自動遵守截止。

## 需要本人簽的例外與交付終點

只在以下實際提出改動時交本人，不把一般證據更新、文字、估值窗口或截止退役案轉成每週請示：

- **代表股**：變更 representative（含因資料不足換代表股）。
- **方向**：改 direction/id／方向清單／members，或擴張、合併、刪除方向。
- **規則**：Q1→Q2 改為 Q2→Q3 財因子認定／金融業口徑、催化季別／有效期、評分／席位門檻、排除原因、新狀態或採用新的通用到期政策。送 exact diff、影響、選項與審查，既有作者不能冒名記錄 owner-ruling。

本計畫交付終點：一份日期不推估、程式行為有本地實證、每週審核包與截止處理可執行的準備稿，交 Claude 審查。後續工程、自動排程、判斷採用、服務同步與正式驗收各自保留明確待辦；本次不開放式延伸開發。

## 程式 bytes 查核錨點

以下 SHA256 為本次讀取的 worktree bytes；若下次有變，先重讀觸發與角色條件，不把本計畫當成 live 程式保證。

| 路徑（相對 industry-map） | SHA256 |
| --- | --- |
| `pipeline/assemble.mjs` | `99e788c0340239dc1eee7581821e72432a3d3a5ae940a7379f2c5076e898ad5c` |
| `pipeline/filings.mjs` | `6e797e84e11f2cd96ae2febe269bd8956e01f6a8e99a3eea848ed031dfa3caf6` |
| `pipeline/run-live.mjs` | `df206c9321ec0cd495ac146773cebe2316d9e1c84df65595e543f67a4c80ac70` |
| `pipeline/approval-gate.mjs` | `1fddec6709da37fae7affca2d07899d847997316470d9db79ae289559cd98eaa` |
| `pipeline/publish.mjs` | `9ada9e40f7614362db8d78b84c8aaa969012c80a77b4e859e7ec40a1a189a8dd` |
| `schema/proposal-v1.schema.json` | `766b8f8e3c19e129182780a93e7a7569a962624e3f52f846f8bbe0f753e64e0a` |
| `render/page-v3.mjs` | `b2a38b9f5068c87897d6a570b24ce7887ed394c5981d5e325c0ed8c4b14587cc` |
