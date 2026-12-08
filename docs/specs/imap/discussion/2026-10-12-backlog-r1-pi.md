# IMAP 待優化項目 第 1 輪：Pi 審查

- 日期：2026-10-12(Mon)。只寫討論報告，不是施工、合併、延長試跑或正式操作授權。
- **Pi 與 Codex 同模型；本報告不是獨立跨模型簽字。**仍需 Claude 複審與本人裁示。
- 本輪只用 `task_read` 讀下列四檔、用 `task_write` 寫本報告；**未執行任何命令、測試、網路查詢或正式操作**。未讀原始碼、journal、事故原件或 native receipt；Codex 的源碼與 live 查證均是其報告轉述，不冒充 Pi 重驗。

## 依據與證據邊界

| 已完整讀取的檔案 | SHA256 |
| --- | --- |
| `docs/specs/imap/discussion/2026-10-12-backlog-r1-claude.md` | `cfec8f99c1512625209934586ad1b9bb69192c1b22b4a631f32543c0b998f1a1` |
| `docs/specs/imap/discussion/2026-10-12-backlog-r1-codex.md` | `a900b9c6073934fed3ef45a52b42ed29c55903da570ec3ab127aa14cbc08901b` |
| `docs/specs/2026-10-08-industry-map-autoupdate.md` | `901bfcd7f6931b196c8d4ae17ade278335a1e1ab220d3a7f83abbbd86d96fcc4` |
| `migration/p4-release-readiness.md` | `ec37ca06d2fb0f89d36f2d286f85535a0c44ae36a15967f597224b80541fc0de` |

規格說明「應做什麼」，readiness 混有較早部署收據，Codex 提供較新的取樣；三者不能互換。Codex E03 所述 `2026-10-12(Mon) 22:40` full 成功，只能證明該次恢復，不能證明事故定因、19:30 準時率、通知送達、長期可靠度或行情雙證。本文不重發布任何股價／評分數字，也不自行換算時間戳。

## 總結

大方向同意 Codex：**先把失敗看得見、原件留得住、期限說得清楚，再接使用流程。**但兩處仍低估：

1. B14 的不合格 cache 若會困住重試，會直接破壞「重試能恢復」的假設；隔離驗證應列 P0，不等一般 P1。
2. B3 不能把「等 full 後 freeze」当作唯一方案。規格 §6.1／§8.1 已明定錄音日合格早版即可，17:15 刷新；full 晚到不等於早版不合格。是否本週使用可以問本人，**不能趁排程事故重開已裁示的錄音日收盤口徑**。

P0 的意思是先查證／先隔離驗證或使用前阻斷，並非未定因就直接改正式程式。

## 逐項立場（B1–B14）

### B1 全市場失敗、20:00 無 attempt

**同意 Codex；P0。**「沒有新 attempt」不等於 timer 沒觸發；晚間成功不等於早先是 FinMind 晚上架。需保留原 gate、不可變 run 歷史、lock busy／skip／unit-active 等觸發結果，分開 lastFailure 與 deadlineState；成功可結案但不刪事故歷史。

Claude 的先保留原因方向正確，但只增 status 欄位不夠，且不能先改時段。原 journal／歷史 run 取不到時就保持未定因。lastAttempt 單欄不足以判斷每個 scope 的進度，也不能拿當日晚版成功清掉當晚 deadline missed。

### B2 通知

**同意 Codex；P0。**既有 P3 Telegram 只是優先評估對象，不是 IMAP 已接通。採事件契約與可靠 outbox、重試去重、傳送收據、本人實收、工程 ACK；不搬 P3 credentials。deadline missed／earlyMismatch 不宜等兩次失敗。

補充：通知器故障要有可見的未送達／積壓狀態及承接者，不可通知系統靠自己宣稱健康。門檻按交易日、scope、試跑期限算；首次告警、重試、恢復與到期事件應可區分。`notificationPending=false` 不是送達證據。

### B3 Podcast 接線

**兩者都不同意其現行接線／時間前提；本週使用前為條件式 P0，否則 P1。**同意 P3 owner 承接與 P4 支援，但 Claude 的「合併與啟用」不是完整驗收；Codex 說 17:15 與 full 時段不相容，忽略規格增訂的早版解法，其「週三 full producer 後 freeze」不能取代 §8.1。

按現有裁示執行：週二 packet 僅預覽；週三取得錄音日收盤、全閘門通過的當日 packet，**critical-early 可用**；同版 release／manifest／status／coverage 驗證後，在 research prepare 前凍結，research、writing、consumed 綁同一 SHA。若既有 timer／工序不符合此契約，由 P3 owner 提工單修正；不從分支 ancestry 推定 timer 已啟用。

未取得合格當日包則明報延後排名主張，不用週二包補成當日，不手算、不降低 gate。SHA 與 reader 成功均不代替 editorial recheck／行情雙證／recording-ready。若要改 scope 或截止時間，須明列為變更既有裁示，另案批准。

### B4 早版取得時間

**同意 Codex；調時 P2，診斷記錄隨 B1 列 P0。**只可記「本次排程首次成功取得」或最後未就緒至首次成功的區間，不可宣稱官方精確上架時刻。需記官方來源、fetchedAt、完整回傳日期／星期、完整性與 gate，不额外無界探測。

15:40 比原起始 tick 晚不必然是資料錯誤；風險在於未能於錄音 cutoff 取得合格包。十交易日量測須先有 B13 的期限授權，不能默認目前五日試跑已涵蓋。

### B5 狀態用語

**同意 Codex；一般文案 P1，錯誤顯示正常／錯日／遮蔽 mismatch 的驗證屬 P0。**應分開「計分行情日」「全市場行情日」「判斷截至」，寫「全市場版尚未完成」；只有確知在跑才寫「更新中」。

不能用一個綠燈遮掉 full 延遲，也不應用整頁停更把合格早版說成舊分數。狀態讀不到、過期或與頁面 release 不符時顯示不明；earlyMismatch 與受影響用途顯著揭露。這是正確性契約，不只文案美化。

### B6 合併與 worktree

**同意 Codex；P1。**目標是目前預設分支，不假設有 main。hooks／Actions 為零只涵蓋該查證範圍，不能替代外部 integration 盤點。可 fast-forward 不代表 dirty／untracked 可直接覆蓋。

先保存差異與事故原件，做可審候選、乾淨 clone 重建與閉包驗證，再另案合併；確認部署 tar／程式 SHA 能回對候選，才考慮 worktree 回收。合併不等於部署，未追蹤不等於可刪。

### B7 財報季更新

**同意 Codex；P1；公告未知卻放行的檢查另列 P-B3／P0。**整包到年底是錯誤簡化；應逐股 inventory EPS 期別、最新公告、窗口、必要來源及有效期。新財報可早於 validUntil，情境 EPS 也不能直接視為 TTM。

維持分數／判斷提案制，按既有規則退出優先席並說明原因；未知不能解讀為「沒有新財報」。規格 §13 的完整提案產生器仍列後續期別，故須查當版實作與真實提案／簽核收據，不從規格推定已完成。

### B8 摘要白話

**同意 Codex；P2。**保留同窗、情境、品質、缺件與採用狀態的語義，未驗不可改寫成已驗。判斷包文字即使分數不變也須提案及有效簽核；不是所有文字都必須本人簽，依 §4.5 的 requiredRole／scope，且實際撰寫者不能自簽。

### B9 gcloud 重驗

**同意 Codex；共用環境 P1，非 IMAP 事故的已證根因。**當下 token 可用、Directory scope 不足都不能推論 T 設定是否完成，更不能稱「16 小時」已量測。需既有管理員非秘密讀回、已知 loginAt 與跨期收據，不新增 admin scope。

readiness 記專用 status／sync 路徑使用 SSH、不依賴 gcloud；不把操作員登入與正式 publisher 混為同一故障鏈。若無本人／管理員摘要，留在既有環境工單，不卡離線可靠度審查。

### B10 頁面小瑕疵

**同意 Codex；映射為 P2（本報告只用 P0／P1／P2／延後）。**重現 viewport 與 scope 後再改，保留必要版本／情境操作；未有新 browser 證據就不稱本輪已重現。

### B11 sessions 容量

**同意 Codex；清理政策延後至獨立環境工單。**七天不是安全刪除依據。先辨識活躍對話、事故原件與已交接內容，提出冷壓縮／還原方案、取得刪除批准。Codex 的容量讀回只是當時開發 VM 快照，不能推論正式 raw／site 安全；IMAP 容量保護另見 P-B5。

### B12 販售前置

**同意 Codex；實作延後，保留依賴清單。**會員、網域、撤銷、資料再散布權利與支援責任均未驗。spec D12 記電話口頭模板授權，不等於書面授權／第三方元件／資料權利都完成；也不重新要求署名去推翻既有裁示。不實作會員系統，更不提前免帳密公開。

### B13 試跑到期（Codex 新增）

**同意 Codex；P0。**readiness 與 Codex 都記 scheduled window 截止 `2026-10-15(Thu)`；timer active 不等於之後可發布。先列五日結案證據、成功／失敗／skip、早晚對帳、通知與 P3 真消費，明示到期狀態，再決定是否另案延長；不默認授權十日或長期常態。

結案不能只看每日最後成功：需保留早版於錄音截止前是否可用、full 是否於 19:30 前完成、當晚超時以及告警是否承接。五日樣本不宣稱達成長期「≥95%」SLO；也不為滿足指標推遲 deadline 而不記契約變更。

### B14 延遲資料、cache、預算（Codex 新增）

**同意 Codex 的風險與隔離驗證方案；但驗證升為 P0，必要修復依結果。**其源碼轉述提示：非空／200 回應可先入 cache，語義 gate 後驗，cache 無 freshness。這不是事故根因證明，卻足以優先排除「第一次不完整資料永遠困住後續重試」。

離線重播部分資料→拒收→來源補齊→第二次 attempt，並證明同日已合格 raw 不變、過日不混用、重試有界、P1 額度保留、timeout／user_info 計次。不得以清正式 cache、提高上限或降低完整性 gate 當解法。若需讓未合格結果有界重新抓取，還要核對規格 §10「同日同資料集只抓一次」的例外／政策變更，明列並依既有授權流程辦理，不能悄悄改。

## 兩方未單獨列入的項目（P-B）

以下是 backlog 的新增驗收工作，不宣稱現行程式已有漏洞；規格已有部分要求，不等於當版已實測。

### P-B1 監督與被監督者的共同失效：P0

Codex B1 已指出 watchdog 與 publisher 共用 run lock，但未把**卡住時看門狗也無法更新／告警**列為獨立驗收。需檢查 service timeout、上次觸發結果、鎖忙多久，以及無需等待同一鎖的只讀期限／heartbeat 監督。不可為解決可見度讓 watchdog 無鎖修改 publisher 的狀態。

驗收：持續持鎖、unit 卡住、publisher timer 停止、watchdog 停止，各能被另一有效監督點識別並承接；監督不能只讀最後成功而漏掉截止時間。缺 O1 的歷史 unit／lock 證據，不能定因。

### P-B2 切版、狀態及已消費早版的完整故障鏈：P0

B2 提出通知、B3 提出同 SHA，兩方未列**已凍結早版之後發現 mismatch 的閉環**，也未列切版與狀態寫入之間中斷的當版破壞驗收。規格 §6.1、§8.1、§9.4 已要求對帳、revision 與狀態不明。

驗收覆蓋：切 current 前／後 crash、status 寫入失敗／舊檔、reader 在切換中讀取、full 與早版不一致。readiness 所稱回滾 PASS 不代替這組測試。P3 保存原 bytes，收到含 early/full release 與 SHA、受影響欄位的事件；未錄音時阻止受影響排名主張，已消費時由 P3 owner 開 correction／新 revision 並 ACK，不能只通知 P4、也不能覆寫已消費副本。未知狀態不報 recording-ready。

### P-B3 公告 freshness 與規則有效性不是附屬研究工作：P0 查證，P1 補流程

B7 談研究更新，但兩方沒有要求證明**每日早版與 full 的公告檢查失敗也確實 fail-closed**。需確認兩個 scope 使用當次有效公告快照／適用的期別政策，不把缺 snapshot／空回應／舊 cache 當「無新財報」。20 檔最新季報、來源有效期、EPS 窗口與規則有效期均需可回溯。

用封存 fixture 驗：公告抓取失敗、未知／過期 snapshot、新季報早於估值 validUntil、來源先到期、規則到期。未知／規則到期不切新版；已知新公告／證據到期按既有規則標記、退出優先席與開提案，不自動改研究。若當版無法證明，不能承諾當日包合格；本輪不推定已失敗。

### P-B4 建立「當版契約／驗收差異表」：P1；數字閘門核對 P0

附帶規格本身有可讀出的不同步：§5.2 v2 總分範圍為 −20～100，但 §7 G-ENG-01／§11 性質測試仍寫 0～100；§6 起始重試表與 §6.1／readiness 的 22:40 不同；§8.1 寫 HTTPS，而 Codex E04 報告用 SSH reader。這些不能直接當當版程式錯誤，也不能任選有利版本宣稱通過。

主責列 rubric／judgment／程式 bundle／reader 契約／unit／截止時間與各自批准出處、對應測試；先驗當版負分邊界與狀態邏輯，禁止藉修文件改規則。Claude 修訂規格、Codex 核對実作，解釋歷史欄位後保留版本線索。文件完成度與正式／staging／fixture PASS 範圍分開標註。

### P-B5 raw／release／outbox 的容量與還原：P1；使用前檢查容量

B6／B11 都是開發工作樹或 sessions，未覆盖正式 raw、release、接受候選、run history、outbox 成長。規格 §4.1 要求被 release 引用的 raw 不刪，§6 只說公開版本保留 60 交易日；不能把兩者當同一 GC 規則。新不可變歷史與可靠 outbox 也增加容量。

需 live 容量／inode／reserve、引用清單、保留與復原政策，及隔離備份還原：能由已批准程式、判斷／簽核、manifest、raw 重建相同 payload，P3 當集副本仍可驗 SHA。磁碟滿、inode 用盡、原子寫失敗時不得切半版或顯示正常。不得為騰空間刪事故原件或 release 引用 raw。已有較早的備份／重建 PASS 不能證明現行 v3.2 狀態可還原。

## 建議最終優先序

| 優先 | 項目 | 出場門檻 |
| --- | --- | --- |
| **P0：立即查證／隔離驗證** | B1、B2、B13、B14；P-B1／P-B2／P-B3；B5 錯誤健康狀態、P-B4 數字 gate 核對 | 原因未知照實保留；不合格資料／狀態不可冒充正常；重試可恢復且預算有界；告警送達與承接可證；試跑期限清楚。正式修改仍另案批准。 |
| **P0：本週使用前** | B3；涉及凍結／mismatch 的 P-B2 | P3 owner 指定 EP 與工序，當日合格包、同 SHA 與 editorial recheck 收據齊備；缺件延後排名主張。 |
| **P1** | B5 分層 UI、B6 整合候選、B7 研究流程、P-B4 文件／契約整合、P-B5 容量還原；B3 若非本週；B9 留既有環境工單 | 有可審候選與真實閉環證據；分開研究、環境、部署權限，不讓合併／gcloud 阻塞 P0 離線查證。 |
| **P2** | B4 有授權後量測／調時、B8 白話提案、B10 UI 小瑕疵 | 正確性契約不變，診斷記錄已先隨 B1 補。 |
| **延後** | B11 刪除／搬移政策另案；B12 販售實作 | 保留依賴與決策清單；不提前刪資料、開會員系統或解除帳密。 |

每日收據應分列 early/full 成功、skip、原失敗、deadline missed、資料日、對帳結果、通知送達／ACK。恢復成功不抹去當日未準時；到期／休市與來源故障分開。不得把封存重播、五日試跑或一個晚間成功稱為十日 live／常態 ≥95% 已驗收。

## 需要本人決定的事（最多三條）

1. **本週用途與試跑結案／延長**：本週三是否必須使用 IMAP；P3 owner 先確認具體 EP。沿既有「錄音日收盤、合格早版即可」契約，未合格則延後排名主張。`2026-10-15(Thu)` 結案後是否另案延長，以三方提出的驗收表及期限定案；不默认十日量測或長期授權。
2. **通知管道與承接者**：是否沿用既有 P3 Telegram，哪位工程 owner 承接 IMAP incident；安排一次本人實收與承接 ACK 驗收，不只測 API。
3. **後續正式施工範圍**：三方提出 P0 離線驗證結果與最小候選後，再核准必要的診斷／outbox／監督修正與 O1 操作範圍；若需額外管理入口，限定唯讀資料、期限及撤銷。調時、清 cache、延長試跑、合併／部署不打包默許。B9 非秘密讀回沿既有 T 工單補，不另占 IMAP 使用決策。

本人尚未決定不妨礙交付本審查，故本輪無需寫 `PI-BLOCKED.json`。

## 未解風險／缺什麼

- 缺原失敗 journal、歷史 run／lock／unit 觸發證據與當日來源可取區間：B1 仍未定因。
- 缺當版源碼／測試收據：不能確認 B14 cache、P-B1 共同鎖盲點、P-B2 中斷／糾錯、P-B3 公告 gate 已有或不存在。
- 缺 IMAP 通知實收／ACK、P3 EP／timer／凍結與後續 correction 收據、試跑延長批准。
- 缺當版契約對照、外部 GitHub integration 盤點、正式容量及當版還原收據；T 設定讀回仍屬管理員證據缺口。
- Claude／Codex／規格的較早部署 facts 不作本輪 live 身分或版本證明；本 worker 沒有 metadata 能力，僅知檔案包與明確 write scope。

## 建議主責驗收（Pi 未執行）

先在 **jcv-code-dev 的 P4 隔離候選**核對 physical cwd、host／metadata、候選 SHA 與測試範圍；不要在正式機 build/test。來源文件已列出的基線命令：

```bash
npm test
npm run check:frozen
node --test
```

主責需確認最後一條實際涵蓋 IMAP 測試，補指定測試清單並留收據；本包沒有 package.json／測試檔，不能提供或假裝知道新專項測試命令。`npm run imap:preview` 是規格約定，先核對候選 script 存在且只產本機候選，再使用。

新增專項由主責提供實際命令：B14 兩次 attempt／預算；P-B1 持鎖／卡住／timer 停止；P-B2 切版中斷／狀態錯版／早晚 mismatch 到 P3 ACK；P-B3 公告未知／新季報／過期；v2 正負邊界；容量滿／還原。全部先封存 fixture／隔離根、**FinMind 0 呼叫**，維持 fail-closed；不為驗收清正式 lock/cache。

經既有唯讀入口及適用授權，主責可用文件記載的 `bash scripts/imap/remote-status.sh` 取樣 release／SHA／scope／timer／期限，**不以此代替歷史 journal**。通知实收、P3 真 consumer 與正式／staging native 驗收需各 owner 另留收據；本報告不建議執行 enable、deploy、sync、rollback 或其他正式變更命令。
