# IMAP 三項決定的實作方法 第 1 輪：Pi 審查

- 日期：2026-10-13(Tue)；以下時間均為 Asia/Taipei，日期／星期沿用輸入文件，未另執行日期程式。
- 範圍：只讀 Claude 提案、Codex 回應、前輪整合與 v1.5 規格，新增本報告。**Pi 與 Codex 同模型，本報告不是獨立跨模型簽字。未執行命令、測試、查 live metadata、存取正式機、發 Telegram 或查外部行情。**
- 證據界線：規格語意可由本次讀檔複核；程式位置、reader 能力、linger、容量與憑證位置等，是 Codex 文件記載，Pi 未直接驗證。下列時間表與驗收均為建議，不是已完成收據。
- 本人已定常態每日更新、週三使用、Telegram；不重問，也不沿用前輪「再延長試跑」建議。

## 1. A／B／C 表態

| 項目 | 表態 | 理由與必補界線 |
| --- | --- | --- |
| A 常態化 | **同意 Codex 的修正版**；同意 Claude 最小改動方向，不同意全部 P0 延至下週 | 只移除五交易日發布限制，不取消 scheduled/scope 或其他 gate。B14 部分快取與 P-B3 公告 freshness 今天先離線查，可能直接阻斷明日包或錯放過新季報。優先週四上午，不選週三深夜。 |
| B 週三 Podcast | **同意 Codex**；同意 Claude 當日早版、同 SHA、不動週三 IMAP 正式版 | 17:15 是刷新 tick，不是 recording-ready。告警不能代替 P3 的 pre-consume／錄音前阻擋；已 consumed 不可直接換包。還須補「錄音後、發布前」處置與歷史 mismatch 不被恢復綠燈抹掉。 |
| C Telegram | **同意 Codex 的位置、sender 邊界、失敗收據方案**；對「摘要／同機檢查足以監督告警健康」**兩者都不同意** | 開發機 monitor 可解正式 publisher 共用鎖的盲點，但 monitor、P3 sender、preflight 同機仍有共同失效。摘要漏收不能自動定位，整機壞了也不會自行告警。本週須另有明確的人工作業與時間門檻，不能承諾全自動自監督。 |

### A：停更語意與候選拆分

1. **支持 Codex 對到期語意的更正。** 規格 §5.4 明列：因子／催化／必要來源到期，以及估值到期／更新季報，使分數保留、標原因、退出優先席；公告失敗或不明、規則失效才整版停更。approval 不合格的程式 gate 是 Codex 查證記載，本輪未讀程式。不可把「到期事件」一律等同整版停止。
2. 每日更新仍依核准交易日曆；休市不偽造新交易日。依 Codex 記載，2026 日曆、規則與 approval 年底期限仍是隱含停更點；前輪另記部分判斷 validUntil 為 2026-11-14。常態化工單需列續期 owner／提前盤點，不把研究到期自動延長。
3. B1 值得合併，但不是無上限擴 scope：attemptId 必須在鎖外建立，started／terminal 不可變、requested/actual scope 區分、deadline 與 lastFailure 分離；不能承諾未啟動的 timer tick 也有 attempt。SIGKILL／磁碟滿／current 已切換而 history 失敗，要留下未完成或 recovery-required，不能報完整成功。
4. **gate-only 備案只可拆掉尚未驗好的 B1，不能拆掉已重現的安全阻斷。** 若 B14 只證明可用性問題，可明列故障／延期與已驗修正；若 P-B3 重現公告錯放行，受影響包不得使用，也不能為趕週五而跳過 gate。拆版後 exact tar、manifest、回歸、Claude 複審與 O1 核准須重新綁定，不沿用合併版簽字。
5. 開發容量的 Codex 取樣不是正式容量證明。history、monitor outbox 與 journal 都會增加磁碟用量；部署前查 bytes/inodes、寫入權限與還原路徑。定好保留／封存責任，不臨時刪 release 引用 raw 或不可變原件。

### B：週四前就可能出事的使用閉環

- **週二先查 B14／P-B3，不能只先演正常路徑。** 非空不完整 cache 可能讓週三四次 attempt 都吃同一份缺件；公告抓取失敗被當成「無新季報」則是錯誤內容，不只是晚到。用 injected fetch／封存原件驗，不能未定因清正式 cache，也不加 FinMind 探測。
- **週二預覽不得變週三錄音來源。** P3 今日正常早版即驗 reader→原 bytes→當集 registry→research/writing/consumed；週三驗 expectedMarketTradeDate、固定 releaseId、同版 manifest/SHA、全 coverage 與必要情境。早間 lane 若已 consumed 舊包，只能開新 revision，不能 17:15 覆寫成新 SHA。
- **16:45 欠件不等於第四次已失敗。** 16:40 attempt 可能仍在跑；专門 16:45 check 訊息只能說「截至目前未取得合格當日早版」。17:15 刷新後仍須完成研究、寫稿與 editorial recheck；P3 owner 確認實際錄音與 recording-ready 時刻。規格曾記 17:30 截止，須核對本集 runtime，不把舊目標冒充本集已驗承諾。
- **mismatch 必須綁被凍結的早版，不只查目前綠燈。** 下一次 full 成功、隔日 early 或 status 重建可能覆蓋 latest 的狀態；「現在 earlyMismatch=false」不能證明昨天已用早版從未遭否定。建議 producer 保留去敏的 earlyReleaseId／fullReleaseId／對帳結果與 incidentId，P3 依凍結 ID 查處置狀態。這是契約需求，現有 reader 是否已能提供尚未驗證；不能假定已具備。
- **處置分三段**：消費前拒受影響主張；已 consumed／錄音前保留原件、阻止受影響排名並由 P3 開 revision 重審；錄音後由 P3 owner 承接發布前校核／修稿或已發布更正。當日晚間對帳未完成只可標「待確認」，不能寫成不一致或已確認。本週若無持久按 ID 查詢，P4/P3 人工保留當日對帳收據並逐集交接，明列它不能證明取樣間沒有瞬時事故。
- **早版不代表全市場資料全是當日。** 代表股分數與 full 市場統計日期分開說；一個 early 綠燈不能消除 19:30 full deadline 告警。

### C：告警系統壞了，要如何被發現

建議將四種健康狀態分開記錄，不能合併成一個「正常」：

1. **publisher**：當日 early/full 是否達成、具體 run gate、對帳／到期狀態。
2. **observer**：最後嘗試／成功取樣、reader timeout／認證／JSON 失敗、latest/status 是否一致。切版競態只做一次有界重讀，仍不一致記 unknown，不拼接成正常。健康門檻建議最後成功取樣逾 20 分鐘標不明，實際上限須連同 20 秒 SSH 期限與有限重試驗證。
3. **sender**：結構化 outcome、sent/pending/failed、最舊待送事件時間與 API 收據；exit 0、空陣列、disabled 都不是已發送。
4. **承接**：誰看見、誰處理、incident 是否關閉。API sent 不等於本人實收，也不等於有人處理。

本週最低可行保障：

- monitor 非阻塞自鎖、有限 retry／退避；避免一次 hung reader 讓後續全跳過。unit enable、linger、重啟／漏 tick 恢復須實驗；Persistent=true 不會補齊全部錯過取樣。
- outbox stable eventId 不放每次取樣時間；只有明確 sender 成功收據才標 sent。送出後、落收據前 crash 可能重送：接受同 eventId 可辨識的重複，**不承諾 exactly-once**；不能先標 sent 以避免重複而造成永久漏送。每輪數量有界，控制 sender 既有去重與重試，避免告警風暴。
- 故障與恢復都保留；只在持續問題已達恢復條件才送一次 recovery。人工／P3 preflight 不得因 Telegram 沒告警就放行，仍驗原來源。
- **指定非同機自動工作的人工值班角色，建議由 O1 統籌、P3 承接內容事故。** 2026-10-14(Wed) 至 2026-10-16(Fri) 在 14:30、16:45、19:35 主動核对最後取樣、outbox 收據與來源 deadline；週三另有錄音前與當日晚版後交接。14:30 先找出監看已死，避免到 16:45 才知道。值班者從自己的工作入口確認；若開發機不可達，直接判監看不可用，以既有對話聯繫本人並由 O1 用核准入口查來源，不依賴壞掉的 P3 lane／同一 bot 來證明健康。這是待落實的排班，不是已存在獨立監控。
- 每日摘要不是既定事件告警授權。可選 23:00 發截至當時的摘要；22:40 attempt 未完就標待處理。即使本人同意，也只是可讀回執，不取代上面的人工檢查。下階段再提獨立失聯偵測；本週不暗自新增第二台服務或搬憑證。

**殘餘界線：**若沒有按時的人工作業或異機外部監督，整台開發機／網路／Telegram 同時故障仍可能完全靜默。重複發測試與收到一次訊息均不能消除此風險。

## 2. 建議最終時間表與部署窗口

以下是交付門檻；施工與正式變更仍須具體授權。所有未完成項目以真收據更新，不以工時估算宣稱 PASS。

| 時間 | 主責與門檻 |
| --- | --- |
| 2026-10-13(Tue) 上午～14:30 | Codex 建隔離候選並先離線查 B14/P-B3；P3 確認本集 lane、17:30 舊截止與實際錄音安排、mismatch 處置／sender adapter；O1/P3 定值班與聯繫人。Claude 複核契約，不等下週才查 P0。 |
| 2026-10-13(Tue) 15:10～16:45、晚間 | 現有正式版正常排程；early 首次成功即交 P3 唯讀 bytes 做預演，晚間補對帳。經授權且 mock PASS 的 monitor/sender 才裝開發機，做一次有 eventId 的實收測試。不能預寫今日已成功。 |
| 2026-10-14(Wed) 上午～14:30 | P3 完成接線與錯包／已 consumed／mismatch fixture、runtime 收據；Codex 跑候選回歸與 staging。14:30 確認 observer/sender 可用或啟用人工替代。**IMAP 正式全天不部署。** |
| 2026-10-14(Wed) 15:10～17:15、實際錄音前 | 16:45 專門 deadline check，17:15 refresh；凍結當日合格包後走 research/writing 與 recording preflight。缺件延後排名主張，非 IMAP 製作照 P3 流程。 |
| 2026-10-14(Wed) 晚間 | 按凍結 early ID 交接 full 對帳／未完成狀態；P3 承接錄音後事故。凍結翌日 exact tar、manifest、Claude 複審與 staging／rollback 收據。 |
| **2026-10-15(Thu) 09:00～10:30；最晚 12:00 收窗** | 首選 O1 正式窗口，至少 60～90 分鐘。先核 live identity、容量、publisher/deploy 不在跑、有效管理入口、備份與 exact SHA 白名單；部署/readback/回滾核對、原服務基線與撤權。全部出場門檻 PASS 才操作。 |
| 2026-10-15(Thu) 15:10～16:45、18:30～22:40 後 | 驗新程式自然 early/full、對帳與失敗／恢復可觀測；19:30 full 欠件獨立報。上午 rebuild 是歷史日重播，不能替代此段驗收。 |
| **2026-10-16(Fri) 09:00～11:00 備援；14:00 確認截止** | 若週四未完成，僅對已驗且另授權的安全候選開救援窗；14:00 前核正式 SHA 與試跑限制移除，15:10 起驗真自然排程。未過門檻立刻明報 deadline 風險，不帶紅燈硬上。 |
| 下週起 | 完整持久事件／收件游標、按 release 的歷史對帳契約、共用鎖查證後修正、B5 分層文案、保留／容量／還原、有效期盤點與獨立失聯監督。不得將本週重現的安全問題挪入延後清單。 |

部署 helper 可能觸發 live rebuild：按 Codex 記載，上午可能重建前一交易日 full。窗口須先確認 raw/cache 可重播；聲稱 FinMind 0 呼叫時必須實際封鎖 cache miss 並留收據，不能把 miss 默認成允許抓取。不順便改 nginx、timer、計分或 packet schema。

## 3. 本人需要決定／配合的事（僅 2 條）

1. **正式最小候選授權與窗口配合**：候選 exact SHA、manifest、測試／Claude 複審與回滾計畫齊備後，請核准具體範圍，預留 2026-10-15(Thu) 09:00；只有 O1 查明沒有有效入口才請當時登入。週五救援若要使用，另具體確認，不把預留當已授權。
2. **Telegram 實收與選配摘要**：P3 owner 同意 sender 邊界並驗好後，請回覆唯一測試訊息是否收到；同時只需決定是否加每日 23:00 摘要（建議選配）。這不是重問 Telegram 管道，也不是讓本人承擔自動監控值班。

其餘缺資訊由工程 owner 補證：本集實際 lane/錄音時間、可按 frozen ID 讀的歷史對帳能力、值班具名承接、sender 結構化收據、候選實測結果與窗口當時授權狀態。它們不阻止本次報告交付，但阻止相應施工／使用宣稱完成；不猜答案，無需另寫 PI-BLOCKED.json。

## 4. 建議主責驗收（Pi 未執行）

- 在實際候選隔離工作樹執行 `node --test lecture/新手投資講座/industry-map/pipeline/*.test.mjs`；既有 repo 檢查 `npm test`、`npm run check:frozen`。先確認目前 HEAD、目錄與測試清單；glob 不代表所有新增或 P3 測試已涵蓋。
- 必验 scheduled 真 runner：2026-10-16(Fri)、2026-10-19(Mon) early/full；規則/approval 到期仍擋、證據到期/新財報退出優先席、公告空/錯日期/過舊仍擋、current 不變；B14 部分 cache→完整來源重試；history busy/STOP/watchdog/success/kill/寫檔失敗與秘密 canary。
- staging full/early 各 30 組 × 2 輪，封存 raw/cache、timer disabled、0-call 收據，加切換/回滾/HTTP bytes與基線；120 組是子集，不冒充完整矩陣或連續交易日試跑。
- P3 由 owner 提供實際測試命令：同 SHA／錯日期／已 consumed 換版／晚到 mismatch／後續 status 綠燈仍不能抹除歷史事故／錄音後承接。Pi 未獲 P3 package/test 檔，不編造命令。
- 開發機由主責用 `systemctl --user list-timers --all`、`loginctl show-user chenkuichen -p Linger -p State` 核基礎，再依實際 unit 名做 enable/重啟/timeout/漏 tick 與 outbox crash 演練；unit 名與 sender 驗收 CLI 未提供，不猜。mock 全過後才做本人實收。
- 正式由 O1 在授權窗口核准 exact SHA、native readback與回滾；部署後分別保留週四自然日、週五跨試跑截止的 early/full/對帳/告警收據。文件或 fixture PASS 不是正式驗收。
