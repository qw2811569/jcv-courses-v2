# IMAP v3.2 staging isolated tools 靜態複審（Pi）

## 結論

**NOT PASS：3 項程式控制流缺口，另有 1 項文件修正。** 本報告只看新增 staging tools／isolated fixtures／early replay 與呼叫鏈；不重開已結清的 renderer／runner R2。

這是同模型 Pi 靜態檢查，**不是獨立跨模型簽字**。只有 task_read／task_write，未執行命令、測試、HTTP、native metadata 或部署。未把尚未部署／尚未 native 驗收視為 bug。

## 未結項

### S-01｜中｜fixture include 的插入不是限定單一 8443 server

- 檔案：`scripts/imap/staging-v32-tools.py`，`apply()`。
- 證據：`STAGING_SERVER_SCOPE` 只計算整份文字中 `listen 8443 ssl;` 與既有 industry-map include 各出現一次；接著對整份 SERVER 使用 `server.replace(' location / { return 404; }', INCLUDE + ...)`，沒有 replacement 次數限制，也沒有辨認 server block。
- 可由程式直接推得的反例：同一檔案包含一個 8443 server（含既有 include）及另一個不同 port 的 server，兩者都有該 root-location 字串。兩項 count gate 仍通過，replace 卻在兩個 server 都加 fixture include；`nginx -t` 只檢語法，不會拒絕這個跨 server 安裝。
- 影響：updater 的「只增加獨立 8443 route」界線沒有被 scope gate 實際保證。未讀 native SERVER，**不主張目前測試機已發生跨 server 修改**；缺口在於程式會接受並修改上述配置。
- 修法：在修改前驗證受管理 server 的完整結構或固定 preimage SHA，且只在已驗的 8443 block 內插入一次。至少拒絕多個插入錨點及非預期 server block，驗證其他 block 的 bytes 不變；不要只將全域 replace 改為 count=1（仍可能先命中別的 block）。
- 驗收：單一受管理 server 正常安裝；加入第二 server／第二錨點後 fail closed，SERVER 與三個 target 原件均不得改變。

### S-02｜中｜backup／receipt 生命週期讓重裝及失敗復原不可重入

- 檔案：`scripts/imap/staging-v32-tools.py`，`apply()`、`restore()`、`rollback()`。
- 正常流程即可重現：apply(T) → rollback(T) → 再 apply(T)。第二次 apply 的 include 檢查已通過，但 `backups/v32-tools-<T>` 仍存在，`mkdir(..., exist_ok=False)` 必然失敗。沒有新的 transaction ID，也沒有文件化的安全重試入口。
- 失敗流程：apply 在異動前只持久化 `status=PREPARED`／`beforeFiles`，成功後才寫 `afterFiles`。若安裝後異常且自動 `restore()` 本身也失敗，公開 `tools-rollback` 會先存取不存在的 `receipt['afterFiles']`，尚未還原就 KeyError。rollback 自身若只還原部分檔案後失敗，下一次 rollback 又會因原本的 afterFiles SHA 與已還原部分不符而拒絕。這不是把 pending 部署當 bug，而是錯誤路徑沒有可用的重入狀態。
- 影響：正常回滾後不能以相同已凍結工具包再裝；失敗復原可能只能靠手動介入，與文件提供的 tools-rollback 路徑不一致。
- 修法：每次 apply 使用唯一 transaction backup（保留 tools tar SHA 作 provenance），並持久化安裝／還原進度及 ROLLED_BACK 狀態。復原應允許受管理檔案處於已知 before 或 planned-after bytes／缺檔狀態，拒絕第三種 drift；PREPARED 也應可安全 restore。復原異常須保留原始異常、backup 位置與可執行的恢復入口；不要以刪除 backup 作為日常重試方式。
- 驗收：同一 tar apply→rollback→apply 可成功且保留兩次收據；在 target 寫入、nginx test／reload、restore 中途注入失敗後，可用入口完成恢復，其他檔案漂移仍會被拒絕。

### S-03｜中｜既存 candidate fixture 不驗 manifest／完整落地 inventory

- 檔案：`scripts/imap/staging-fixture-admin.py`，`install()` 的 `if target.exists()` 分支。
- 證據：新 tar 的 manifest／inventory 有驗；但既存 `/srv/jcv-imap-staging/fixtures/<candidate>` 只逐一檢查本次 rows 的檔案 SHA，不檢查落地 `fixtures-manifest.json`，也不比較完整既存檔案集合。
- 可重現流程：先安裝合法包 A；再安裝同 candidate、同 sourceCommit／sourceFiles、同 payload bytes，但更改 fixture metadata 或 generatorSha256 的合法包 B。B 的 tar SHA 不同，所有現有檢查仍通過，回傳 `INSTALLED_TEST_FIXTURES`／B 的 fixtureTarSha256，落地 manifest 卻仍是 A。B 若只保留 A 的部分 fixtures，也會通過，其他可路由 fixture 仍留在該 candidate 目錄。
- 影響：immutable collision 沒有覆蓋整份 fixture artifact；成功回報不等於 B 的 manifest／inventory 已落地。`verify-staging-fixtures.py` 使用本機 manifest 驗所列 HTTP bytes，沒有讀取落地 manifest，不能補上這個差異。
- 修法：既存 target 只允許整份 artifact 相同的冪等安裝；比較 manifest 原始 bytes／SHA，並比對完整檔案集合（含 manifest、檔案類型），任何 metadata／inventory 差異均以 immutable collision 拒絕。若要支援同 candidate 的多個 fixture artifact，須另加入 fixture artifact SHA 命名空間與對應路由，不覆蓋舊目錄。
- 驗收：完全相同包可重裝；只改 manifest metadata、縮減 fixture 集合、加入額外落地檔案都必須拒絕，且原目錄不變。

### D-01｜低｜STAGING 的舊 early 操作段仍與 v3.2 路徑相反

- 檔案：`scripts/imap/STAGING.md`，rollback 指令區之後的說明。
- 舊段仍說 `replay early` 遇既存 early 會回 `EARLY_ALREADY_PUBLISHED`、應以 switch 查看；最後 v3.2 append 及目前 `staging-replay.mjs` 則會建立隔離 root，生成／匯入新的 candidate early。
- 本複審依最後 v3.2 實作，**不把舊行為當成現行程式缺口**。文件應把舊段明確標為 v3.1 歷史，或改寫為現行流程；同步補上 S-02 修正後的 backup／恢復操作。

## 已確認的顯式控制流與界線

以下是靜態核對結果，不是 native PASS：

- **target/account/project**：`staging.py target()` 固定 account `joyce.lee@cctech-support.com`、project `jcv-code-dev-20261005`、zone、VM name／ID／RUNNING，SSH strict known-host checking；remote admin／updater／fixture admin 再驗 hostname、metadata name／project 及 root。沒有可把目標改成正式的 CLI 參數。
- **current／P2／timer**：tools updater 的 target paths 是兩個 staging bin、fixture snippet 及指定 server 檔；不切 program 或 site current。共用 admin.lock 序列化；witness 比較 P2 MainPID／NRestarts／ActiveState／unit SHA、timer disabled/inactive、program current 前後相同。fixture installer 也使用同一 lock，不寫 current。witness 不是 P2 health HTTP 驗證。
- **SHA／tar／source**：上傳及 remote 工具 tar 都驗 SHA；工具 tar 僅准三個固定 regular members。fixture tar 拒絕絕對／非正規／上層路徑、重複及非 regular member；驗候選 current、sourceCommit、industry-map source inventory 與候選實際 source bytes，逐 fixture 固定七檔及逐檔 bytes／SHA。既存落地 artifact 的缺口見 S-03。
- **old early preservation**：early 在新的 candidate-early root 執行，驗 full seed，再驗隔離 release；匯入公開檔使用 wx，既有檔案僅在 bytes 相同時接受。calculation／manifest 複製禁止覆蓋；未見直接改寫既有 early bytes 的路徑。匯入、current switch、status 寫入在 siteLock 內。
- **cache-only／0 FinMind**：adapter 先要求 prepareCacheReplay 完整、將 global fetch 改為 rejecting fetch、設定 staging dummy env、傳入 cache.fetch，並要求結果 LOCAL_PUBLISHED、指定 scope、finmindCalls===0 才继续。未讀 raw-store／run-live 實作，不能獨立證明其內部 cache 計數或所有 network 行為；systemd sandbox 也不在本包，需主責 native 驗收。這個資訊界線不另報為 bug。
- **nginx route**：fixture regex 的 JSON／index 副檔名有 escape，SHA／fixture／檔名有 allowlist；alias 使用對應 captures，沒有研究／raw route。外層 prefix 有測試 Basic Auth，entry 經 try_files 後才進 named redirect；current/index internal redirect 仍由明確 regex 接住。JSON／HTML／woff2／txt MIME 及內容 route no-store 有顯式設定，未見可由本碼支持的 auth bypass 或任意 alias path。安裝 server scope 缺口見 S-01。
- **HTTP verifier**：固定 staging URL、信任本機 staging cert、拒绝自動 redirect、核對 post-auth 302 Location、逐檔 bytes／SHA／MIME／no-store，含無帳密／錯帳密及非法 route probes。它只證明輸入 manifest 所列 artifact 的 HTTP 行為，不證明原 current／P2／timer 完整邊界。

## 檢閱檔案（本次讀取 SHA256）

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/staging.py` | `7d4601b48c408ce3d2ba89a5ed35129a08f3f8bf41acb3e64f9dcb54fcffaf5c` |
| `scripts/imap/staging-admin.py` | `9b8e4e246d7a58891d04a8ed81aa991c90edc8b664f10153fd8753e6d6264b58` |
| `scripts/imap/staging-v32-tools.py` | `4b7d470bea5e539995ac1877318cecba8fcf91d7ec90a7bbfbb2c22486ca2186` |
| `scripts/imap/staging-fixture-admin.py` | `445fb23b75a1eae79ef892c0a08d6d8c460c91a86e6afa9c8994a65ff40a9fc9` |
| `scripts/imap/staging-replay.mjs` | `de0b1cfaadb90f0527b61746ae28750ffcb8bc6c134abc5e22d763ad590022f8` |
| `scripts/imap/staging-fixtures.conf` | `b1cb581b2f1b468944312d34917a255955aa55428ecb3d1be9ca8ade243273f9` |
| `scripts/imap/verify-staging-fixtures.py` | `d705fb56c6a8959dcedb5a1cd2429db4e5f1aa0deb5c4053b4ca8cd4f46aa4be` |
| `scripts/imap/e2e/export-fixtures.mjs` | `1f3c993e27d42c361ef829e273dbd85e8773d4b518260c5a0a65c448e7343fd1` |
| `scripts/imap/STAGING.md` | `c7e809561eafb82cbc2db2392609ba44b3349d3e65b26249ac7c8e6131fdaa75` |
| `docs/specs/imap/reviews/2026-10-10-v31-fixlist-r1.md` | `53a09a2157aa96bff03391640c7673121450d7bc92e71ef99af4d6de8718bedc` |

## 建議主責驗收

先在隔離測試環境補 S-01～03 的回歸及 failure injection，不在正式機做。修正、凍結新 tar SHA 後，在開發 VM 使用受控入口：

```sh
python3 scripts/imap/staging.py status
python3 scripts/imap/staging.py tools-apply /absolute/path/tools.tar --sha256 <TOOLS_SHA>
python3 scripts/imap/staging.py install-fixtures /absolute/path/fixtures.tar --sha256 <FIXTURES_SHA>
python3 scripts/imap/verify-staging-fixtures.py /absolute/path/fixtures-manifest.json /absolute/path/fixture-http-receipt.json
python3 scripts/imap/staging.py replay full
python3 scripts/imap/staging.py replay early
python3 scripts/imap/staging.py status
python3 scripts/imap/staging.py tools-rollback <本次回傳的backup路徑>
```

應在測試機受控操作中跑 `sudo nginx -t`、核對 `sudo nginx -T` 的 include 僅位於 8443 server；不要將完整 config／認證內容貼入對話。另留 P2 `http://127.0.0.1:9528/api/health` 的 HTTP code、unit/PID/restart、timer、program pointer、原 site current/status／old early bytes 的前後證據。early 允許切新 payload，但 old early bytes 必須不變；tools／fixture 安裝不應切原 payload。測試機 HTTPS 矩陣仍由既有 runner 主責執行，本包未讀 runner，故不猜其參數。

缺少的 native 證據：實際 server block 配置、sandbox／permissions 設定、上述 failure-injection 與重入結果、early 完整 pipeline 及 HTTPS bytes 收據。本次不要求猜補，也不把這些 pending 本身列為缺陷。
