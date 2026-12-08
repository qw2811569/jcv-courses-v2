# N64 current Cache-Control 窄 delta 獨立靜態複審

## 結論

**STATIC HOLD（rollback 失敗處理待補）；不授予 runtime PASS。**

只讀檔案包、只寫本報告；未執行 shell、測試、瀏覽器、安裝、部署或再派工，未讀 secrets／另一模型意見。N63 歷史不重開；resume4 僅用來核對後續 gate，不重新裁定其歷史證據。brief 所述 fixtures 540×2、58797 checks／0 FAIL 與六個本機 tests PASS 是主責提供的結果，本輪沒有自行重跑或讀取結果檔。

## Finding 與 closure

### F1｜中／阻擋 STATIC PASS：rollback 不具 apply 同等的失敗恢復與失敗 receipt

來源：`scripts/imap/staging-current-cache.py`，`rollback()`（SHA 見下表）。

具體路徑：目前 target 為 AFTER → 寫 `ROLLING_BACK` → `atomic(TARGET, raw)` 將磁碟改回 BEFORE → `reload_nginx()`。若 `nginx -t`／reload 拋錯，函式直接離開；磁碟已是 BEFORE，但正在運作的 nginx 可能仍是 AFTER。若後置 `witness()`、neighbor 比較或最終 `save()` 失敗，同樣沒有分類失敗 receipt 或明確 recovery-required 訊息。持久化 receipt 停在 `ROLLING_BACK`，且 rollback 的前置 witness 僅在最後成功時才保存。

這不是指成功 rollback 有問題，也不是認定 runtime 已受損；是可由程式控制流直接確認的失敗分支缺口。相較之下，`apply()` 明確嘗試還原原始 bytes、重新載入、核對 witness，並區分 recovery／receipt 失敗。

**Closure：**主責補 rollback transaction：保存入口 target bytes／SHA 及 rollbackBefore，再對 atomic、test/reload、後置 witness、receipt persistence 分別處理失敗；失敗時嘗試恢復入口狀態並 reload，驗證成功後記錄失敗已恢復，否則以 backup 路徑及原始／恢復錯誤明確回報 recovery-required。成功 rollback 不得被失敗分支誤標 PASS。新增 rollback reload 失敗、後置 neighbor drift、恢復再失敗及 receipt 寫入失敗的故障注入測試。完成後交同一窄 delta 複審。

### G1｜驗收 gate：六項測試的證明範圍有限

來源：`scripts/imap/test-staging-current-cache.py`。

已看到六項測試：exact patch／preimage drift、apply→rollback→reapply、apply reload 失敗還原、apply neighbor drift 還原、apply 前 drift 無副作用、rollback 拒絕 target drift。這些測試直接呼叫函式並 mock witness／reload，**不證明** CLI identity、admin.lock、native metadata、真 nginx、真 P2／timer，也未覆蓋 F1。

**Closure gate：**主責重跑本機 tests 並補 F1 覆蓋；之後另做真 staging apply→rollback→reapply。不得以這六項 mock tests 代替 remote transaction 驗收。

### G2｜驗收 gate：內建 witness 不是完整 native baseline

來源：`scripts/imap/staging-current-cache.py` 的 `witness()`；resume4 的 native-final gates。

內建 witness 有 P2 MainPID／NRestarts／ActiveState／unit SHA、health 200、timer disabled/inactive、`/opt/jcv-imap-staging/current` readlink、status.json SHA。它未直接採樣 `/srv/jcv-imap-staging/site/current` 指向、舊 early files、IMAP service 結果／hardening、helper SHA；resume4 的外層 native gates 有部分補足。不能把內建 `before == after` 擴張成全服務或全部檔案未變。

**Closure gate：**每次 apply／rollback／reapply 附原生 baseline 與 snippet readback SHA；確認 site current pointer、status、P2、timer、IMAP service/helper、oldEarlyFiles，以及不相關 nginx 設定未變。資料缺口不得猜測為 unchanged。

## 可靜態確認的正向項目

- staging-only 限制：root＋hostname，並比對固定 instance name／id／project／zone／external IP；命令入口在 mutation 前做 identity，再持有固定 `admin.lock`。
- patch 必須匹配完整 BEFORE SHA；兩個 anchor 各僅一處，planned 必須匹配完整 AFTER SHA。提供的 nginx snippet 工具回傳 SHA 正是 AFTER。
- patch 控制流只新增兩行 current-route `Cache-Control: no-store always`；status header、release routes、auth、deny／traversal guards 不在 replace 範圍。無 renderer／e2e／timeout 修改。
- apply 先驗 target 非 symlink／為檔案，先建立私有 backup folder 與 PREPARED receipt，再 atomic replace；一般 apply 例外有復原 reload／witness 路徑，恢复失敗明確回報 backup 路徑。
- rollback 限固定 backup parent／UUID 名稱／非 symlink folder；receipt target／SHA 與 original bytes 均檢查；target 若非 BEFORE／AFTER 或為 symlink，會在改檔前拒絕。這項外部 drift 防護已有本機測試。
- verifier 不跟 redirect、以指定本地 CA 驗證 TLS、拒絕寬鬆 auth file 權限，新增 current entry／index／stocks 的 no-store gate；仍保留 HTTP status、auth、bytes／SHA、MIME、status／release 一致性及歷史日期檢查。

上述檔案型別檢查仍依賴受信任 root-owned parent 及其他管理者遵守同一 lock；不是抵抗並行 root 修改的完整 TOCTOU 防護。backup／rename 的目錄 fsync、程序被殺／斷電後恢復亦未由這六項測試證明，不宣稱 crash-safe transaction。

## 主責後續驗收

1. F1 closure 前不要將本報告當作 apply 放行。修正後先跑：
   ```sh
   python3 -I scripts/imap/test-staging-current-cache.py
   ```
2. 另案既有授權下，由主責核對 live staging identity／權限／baseline／來源 SHA，部署固定 updater；在 **jcv-staging** 以固定絕對安裝路徑執行 apply→rollback `<本次 receipt.backup>`→reapply。套用讀回 AFTER，回滾讀回 BEFORE，再套用讀回 AFTER；每次均留 receipt、nginx test/reload 及 native witness，不只檢查 exit code。本包沒有 updater remote 安裝路徑／派送命令，故不猜具體 sudo／SSH 指令。
3. 回滾階段只驗 BEFORE 與原生狀態恢復；舊版缺 header 是已知問題，不應要求它通過新的 no-store 正向 gate。reapply 後才做完整 HTTP 正向驗收。
4. 按既有 switch 流程取得 current early／full，兩者各跑原版完整 30 cases×2；不改 source、斷言、timeout，也不只重跑兩個 cache checks。沿用 resume4 中的 `--url https://35-206-219-205.sslip.io:8443/industry-map/ --auth-file <既有本地設定> --clock 2026-10-10T04:00:00Z --repeat 2 --page-concurrency 4`，兩組使用分開的新 evidence 目錄，驗 0 FAIL、30 cases、repeatability、results fingerprint 及 source SHA。不在日誌輸出 credentials。
5. full 恢復後跑：
   ```sh
   python3 scripts/imap/verify-staging.py .tmp/imap-v32-review/cache-delta/http-final.json
   ```
   並按既有主責流程跑 native-final、fixtures gate／維度稽核與回歸：
   ```sh
   python3 .tmp/imap-v32-review/resume2-regressions.py
   ```
   native-witness／regressions／e2e source 與 runtime evidence 不在本輪 allowlist；以上只是從 resume4 讀到的建議命令，不表示本輪已審其內容或執行結果。
6. resume4 會重播完整 fixtures 與既有歷史工具來源 gates；是否可直接重跑，需主責依 N64 accepted source manifest 與 evidence 策略確認，不將舊 receipt 自動當作新 source 的驗收。N63 已揭露 context log／兩份不採認 JSON 遺失不在本輪重新審理。

## Source SHA256（task_read 原生回傳；未自行執行 hash）

| 檔案 | SHA256 |
|---|---|
| `scripts/imap/staging-current-cache.py` | `d0e077b88dc9068607fe7688f8cc223c2cd21ef1eccfdf2130f68a3c9da68ec0` |
| `scripts/imap/staging-nginx-location.conf` | `125192c9238d662b15f447ea3d763148ce69b16aeb6ca6c1cb9bac5848bf939a` |
| `scripts/imap/verify-staging.py` | `ffb272c0a3a9f54c89f04e0cb42d9663f1d6b3e0ebdd17c44f6ec5db8b924607` |
| `scripts/imap/test-staging-current-cache.py` | `ed39e1a87833d4620d5f70ab7f0782a9ba0014df636123cbe08c2a631db6217c` |
| `.tmp/imap-v32-review/resume4-staging-matrix-resume.py` | `550da95addb9a0a19efa6838f3b0760d32f41624f7306e29ac013be07d7d66a7` |

Updater 宣告的 preimage SHA：`cab285ab5aa1b38db2d5fc729c3f52154c8fbcd87c9634704cbe3ddc1e7f2f85`；本輪未取得 live preimage，亦未執行測試中的還原計算。

allowlist 七個路徑均已 task_read；本報告與 `PI-BLOCKED.json` 在讀取時均不存在。未有無法完成本輪報告的澄清／本人批准事項，故不建立 PI-BLOCKED。缺少的 runtime/native receipts、baseline e2e hashes、remote 安裝路徑及完整 manifest JSON 由主責後續 gate 補足；本輪不可據此授 runtime PASS。
