# P4 stability S3 — R2 修復 build-r4 Pi 交接

2026-10-22(Thu)。輸入 exact HEAD：`1ef3e776e63f8204370bbd2f55a6b9e8b9a1bbe8`。

**狀態：四檔 source/tests/docs 已回寫；本輪是修復，不是獨立審查，不簽工程 ACCEPT。** 先完整讀 `prior-pi-r2.md`，保留 R2 NO／NO2、NO3 歷史，不把修復另算審查。Pi 沒有 shell／Git／網路／browser／秘密／FinMind／Telegram／VM 工具，未執行任何測試、部署、自然timer或真送。下一輪交獨立 Pi 最後 R3；Pi/Codex 同模型亦不能代替 Claude 真跨模型複審。

## 四份交付

| 路徑 | 本輪修改 |
| --- | --- |
| `scripts/imap/production-monitor.mjs` | lifecycle 輸出合法 scheduled 非historical terminal STOP；per-attempt single-failure outbox，與既有 orphan 共用原 ID；安全原因、不讓 release snapshot／後續成功抹事故 |
| `scripts/imap/production-monitor.test.mjs` | 原回歸保留，僅修 STOP 全空斷言；補 inner/outer STOP、成功覆蓋、兩ID、壞snapshot、安全reason、重啟／跨午夜／rate、晚STOP去重、模式與retention真filesystem |
| `docs/specs/imap/2026-10-22-alert-acceptance.md` | 更新 STOP 契約、模式限制、原ID／active分離、修前負驗收與部署待辦 |
| `docs/specs/imap/reviews/2026-10-22-stability-s3-pi.md` | 本交接 |

未改 producer、unit、舊 monitor／測試、workflow/package、writer／計分／daily20／額度。未覆蓋他人清單外檔案、未再派工。無部署／啟timer／真送授權；本輪不需要本人先批准修 source。

寫回工具 SHA256（只證 bytes，非實跑或 native 收據）：

- source：`7789552400b8f3a0b6aa84ac57c97ed6645a8240ce2c145b931396ae03b0a3f7`
- tests：`079eb7a1b1397dbcc2242db30e37fe180b08e7b46813113e4e48cc8645eace17`
- acceptance：`f35e1631c5356c8e31e3bfdbed11722656297a46ea3279faaa569be2396625c6`

輸入 HEAD 僅為 brief／前審提供身分，不是本輪修改後 commit；主責須記整合後 exact commit。

## 依真 producer 修復，不只補 latest STOP

已讀 `CLAUDE.md`、真 `pipeline/run-live.mjs`（SHA256 `d59e2b5672943a1494f7f0dc9f8e20caa6a617c6b60606d54196765c3c2be4d6`）、`pipeline/publish.mjs`（SHA256 `7dfc689ac342eebc4e607c855901860fb8236e51e9beabd75dd88a1a509f9c27`）及兩份原交付文件。沒有讀 credentials 或外部行情。

`publishAttempted=true` 後 siteLock 未進 callback 的失敗，可留下內層 STOP/finish 而不更新舊健康 status；另一成功也能在首次 poll 前覆蓋 status/latest。本輪以 immutable start/finish 配對為證，而非檢查最後一份 STOP 字樣。

### Lifecycle

保留精確 filename/schema/UUID/date/time/shape/context/pair/readback/inventory 驗證，新增 `failed`：start.scheduled=true、historicalReplay=false、matching finish.report.status=STOP，帶 attemptId/startedAt/finishedAt/reasonCode。外層與內層 STOP 都適用。reasonCode 僅交 safeReason 白名單，不原樣送出；未知 status 仍 reader-unavailable，不猜成功。

terminal 不是 orphan，但 STOP 必通知。NO_EARLY_SESSION、EARLY_ALREADY_PUBLISHED、明確 PREVIEW_GATES_PASS_NOT_PUBLISHED、LOCAL_PUBLISHED、獨立 busy-not-started 不產生 terminal failure。publisher 開始後的 IMAP_PUBLISH_BUSY 則必報，與 run-lock busy-not-started 不同。

### 原 ID／active／snapshot

- 新 STOP 沿 `single-failure` 類型記 attemptId/start/finish/safe failureReason，持久 namespace/sequence/ID；兩次失敗各有 identity。
- outbox 對 terminal single-failure 與舊 attempt-unfinished 共用 attempt 索引。晚 STOP 若已有 orphan，只補安全 finish 證據；原 ID/type/text/createdAt/送達狀態/backoff 保持。不改成另一事件或盲重送。
- 已送 sent/mock-sent 不再送，dispatching→unconfirmed、既有 unconfirmed 不送，rate/BUSY 只到期重試原 ID；mock 跨非mock不當live接受。既有 v1 orphan與無attemptId的status-only single-failure繼續可讀。
- lifecycle 在 snapshot 前讀；status/latest/run/packet 壞件不能抹去本輪已驗 STOP。後續成功不刪未送 outbox；歷史 terminal STOP 不加永久 active。無 finish 的真 orphan 仍 active，不讓另一成功假完成它。
- 若當輪 snapshot.run.attemptId 明確綁同一 STOP，省去重複 aggregate single-failure 通知，但保留 stopped active；不能靠相近 timestamps/count 猜 attribution。無法綁 ID 的 legacy status-only告警及其他aggregate thresholds仍獨立，文件明載此界線。
- safeText 只說更新回報失敗／請查發布狀態，不再斷言「未把失敗資料發布」。訊息含白名單安全原因、事件建立時下一排程及完整年份星期。延遲送出不重寫舊文字。

## 模式限制：不可宣稱精確排除失敗 preview

start 無 preview，STOP 也無 preview 標記。本輪明確選擇保守契約：**scheduled=true、非historical 的合法 STOP 一律報，失敗 scheduled-preview 同樣告警。** scheduled=false manual/preview及historical排除於attempt事故；明確preview成功可排除。無finish混合模式同樣不可辨，只報完成未確認。未猜欄位、未改producer；未來若要求精確排除失敗scheduled-preview，須另審producer可驗模式證據。

## Fake-only 測試增量（測試碼已寫，Pi 未跑）

保留兩份 scripts 原47項核心斷言與六原反例；舊 monitor 測試未改，production 測試原段僅改錯誤的 STOP 空事件／空delivery預期。terminal active=[]／非orphan、其他成功skip/preview全空仍保留。

新增八個 test 區塊：

1. 真filesystem inner STOP＋健康舊 current/status＋matching latest STOP：必一個 single-failure、無 orphan；安全原因、建立時排程、同poll及再poll原ID、producer status不變。
2. 同 STOP 後另一 ID 成功／status normal／latest成功，再首次poll：舊失敗仍必入outbox，之後不永久active／不複製。
3. outer＋inner兩個STOP；分別破壞status/latest/run/packet，仍兩個原ID；未知reason fallback，不洩漏report.message/path/error/canary；重複poll不再送。
4. stopped status與latest明確綁STOP：只建一個per-attempt failure，不再建aggregate第二ID。
5. terminal STOP rate-limit後另一成功、跨午夜、新Node程序：原ID／原文字／createdAt／排程不變，未到期不送，到期mock接受；不因成功清待送。
6. late STOP 補舊v1 orphan：fake journal涵蓋sent/mock-sent/unconfirmed/dispatching/rate/BUSY及mock→disabled；不產生第二ID，只有已知可重試才用原ID，不拿mock當live。
7. manual／historical completed STOP排除；無preview標記的scheduled失敗保守報；未知terminal不可當成功。原skip／busy／preview-success、毫秒與orphan正負例仍在。
8. retention真filesystem：保留舊合法成功finish/internal manifest，真刪舊served release；新current early＋previous full完整且active/events/delivery空，無誤報reader-unavailable。只模擬writer刪除結果，沒有import或執行writer。

保留原隔離子程序真SIGKILL及harness送SIGTERM模擬timeout；不把它們當actual publisher／native systemd timeout。新增測試皆合成市場／時間／收據，不查外部行情、不用真socket。

## 歷史收據與未解限制

- 已完整讀 `prior-pi-r2.md`（SHA256 `84700b414f26f82ab860551a85507699b8aeae36a8934c28337eb260da38352e`）：R2 NO，不能被修復自行撤銷。
- 已讀 `local-test-r3.log`（SHA256 `282bb97562eba474a7ee2ec09bc79b903de9e8bdbab2948d659b314e14b085f7`）：主責舊HEAD 47/47/0/0，約11.98s。不是本輪測試綠燈，也不是全repo CI、browser或native SLA。
- 前審引用R1 35/29/6負log與sparse缺frozen檔負log保留；該兩份原log不在本包，未自行核驗，不抹除或冒充新source失敗。
- 本輪沒有執行命令，尚缺新測試對舊HEAD的修前負log、修後完整log／exact commit、獨立R3／Claude簽字。
- 性能／容量／crash durability仍未證。8192 attempts×finish256KiB再讀回最壞很大；1024 releases、8MiB單檔、outbox16MiB讀門檻（不是寫前保證／保留策略）、不壓縮，不能宣稱180秒已驗。
- 可信祖先ACL／producer原子mutable與不可變release仍為前提；lstat/O_NOFOLLOW非openat沙箱，非跨檔交易，不保證ABA。
- calendar跨年／producer shape、模式或timeout改動須重核。daily20與full17估計未改，後者含quota非實測。
- 故障→偵測→接受1h仍未證：30min orphan＋10min poll＋180s約43min只是設計；terminal STOP下一poll只是預算。通道壞／backlog／限速／at-most-once可能破壞SLA，pending不算送達。
- **部署／native metadata、UID/group、readonly ACL含attempts、socket broker版本權限、node絕對入口／sandbox／完整import closure、有效publisher30min／自然timer、真送／手機實收、十交易日全部未證。** 不移動其他writer，不調unit/額度/計分。

## 建議主責驗收

只在開發 exact checkout：先把本輪新測試配舊HEAD source跑負例、留去敏完整log；再整合修後source重跑。保留原47核心斷言與歷史負log，不以重新定義成功讓測試變綠。若sparse import closure缺件，補exact HEAD唯讀依賴後另存重跑，不掩蓋缺件收據。

```bash
node --check scripts/imap/production-monitor.mjs
node --check scripts/imap/production-monitor.test.mjs
node --test --test-concurrency=1 scripts/imap/monitor.test.mjs scripts/imap/production-monitor.test.mjs
npm test
systemd-analyze calendar '*-*-* *:00/10:00 Asia/Taipei'
systemd-analyze verify scripts/imap/units/jcv-imap-monitor.service scripts/imap/units/jcv-imap-monitor.timer
```

`npm run test:imap` 完整browser驗收僅在既有CI執行，且核顯式scripts測試step實際跑完；它只選lecture不能替代上述兩份scripts。候選UID/node/opt入口缺件與systemd語法錯誤分開。另補接近attempt/release/outbox上限壓測；native部署窗才驗ACL/sandbox/import closure、有效timeout、180秒／自然poll。

**不要執行monitor CLI作smoke、不加live flags、不連正式socket、不啟timer、不去正式或staging安裝。** 本人另核部署／單一真送／手機回覆，再決定自然timer及十交易日；完整回退與驗收項目見 acceptance。獨立Pi最後R3應核完整attempt history路徑，不只latest STOP表面案例。
