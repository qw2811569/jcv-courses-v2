# Pi R2：page-v3 測試收據隔離靜態審查

## 結論：ACCEPT

本次測試隔離差異無阻擋項。只接受所給候選的隔離／清理設計與保留驗證；不代表新候選 CI、完整發布或正式部署已通過。未重審 R1 已接受且主責聲明未變的 migration runtime。

## 審查結果

比對 `.tmp/imap-8908/page-v3-before.txt` 與 `lecture/新手投資講座/industry-map/render/page-v3.test.mjs`，差異僅為：

- 新增 `mkdtemp`、`rm`、`tmpdir`、`join` imports。
- 五組 browser boundary callback 接收測試 context `t`，各自建立 `mkdtemp(join(tmpdir(), 'imap-v3-boundary-'))`。
- 建目錄成功後立即註冊 `t.after(() => rm(receiptDir, { recursive: true, force: true }))`。
- 收據輸出由歷史目錄改至該測試獨有的暫存目錄；檔名、canonical JSON 與收據內容不變。

### 隔離與清理正確

`mkdtemp` 為每次測試配置不同目錄，並行或重跑不共用固定路徑；清理只針對本測試取得的目錄。`t.after` 在 fixture、render、browser 驗證與寫檔之前註冊，所以後續 assertion／驗證／寫入失敗仍會觸發清理。callback 回傳 `rm` Promise，Node 測試框架會等待完成；未以 catch 吞掉清理失敗。

`verifyPageV3Files(files)` 仍未傳入 `out`，且 `screenshots` 預設為 false。所給 verifier 的檔案輸出皆受這些選項控制，故此呼叫不會另寫歷史 browser 收據或截圖。原 browser／HTTP server 的 finally 清理流程亦未因本差異改動。

### 原五組驗證及 assertion 保留

`zero-priority`、`all-negative`、`null-value`、`tie`、`early` 五組均保留，沒有新增 skip、mock 或提前 return。fixture、filesFor、early 日期 assertion、真正的 `await verifyPageV3Files(files)`、jsErrors／externalRequests 零長度 assertion 均未變，其餘測試內容亦未變。

verifier 仍執行原有三種寬度、圖表／字體／可讀性／互動／查詢、resize、reduced-motion 與故障隔離檢查；本次只是搬移外層測試產出的收據，未削弱 browser 驗證。

### CI guard 未被繞掉

`.github/workflows/imap-market-migration.yml` 仍先執行 `npm test` 與 `npm run test:imap`，最後的 `Preserve historical boundary receipts` 使用 `if: always()` 及：

```sh
git diff --exit-code HEAD -- 'migration/industry-map/page-v3-preview/boundary-*-receipt.json'
```

未見取消 guard、忽略 exit code、重設／還原歷史檔案或改寫索引的步驟。候選測試直接停止寫入歷史路徑，而不是寫完後清除 diff。guard 仍會拒絕受追蹤歷史收據相對 HEAD 的差異。

## 證據與未解界線

- 僅使用 task_read／task_write；未執行測試、命令、網路、部署或再派工，未改 code／歷史原件。
- run `39646986141` 的 64/64、551/551 及最後 guard FAIL 為使用者與所給評估文件的記載；未取得原生 log，本人未獨立驗證。舊 run 不是新候選通過證據。
- 一般測試收尾可清理成功或失敗個案；SIGKILL／主機中止不保證執行 after hook，可能殘留系統暫存目錄，不構成歷史原件回寫。
- 既有 guard 限於指定的受追蹤收據差異，不是整個 repo 或未追蹤檔案的完整不可變性證明。
- 最終候選的實際 browser 執行與 guard 成功仍待專用 CI；本包沒有原歷史收據 bytes／完整工作樹，不能獨立證明所有歷史原件或 runtime SHA 均未變。

## 建議主責驗收

僅在已授權的專用 CI 執行，勿在開發機啟 browser：

```sh
npm test
npm run test:imap
git diff --exit-code HEAD -- 'migration/industry-map/page-v3-preview/boundary-*-receipt.json'
```

保存最終候選 checkout SHA、runner/job、兩套測試及原件 guard 的原生結果；確認五組 boundary 全數執行而非 skip。保留原 workflow 的 always guard，不以舊 run 或本靜態 ACCEPT 代替最終綠燈。

## 審查指紋

以下 SHA256 來自 task_read metadata：

- 原測試 `.tmp/imap-8908/page-v3-before.txt`：`c59cab7ac5bcd2a1d64606b05b99461f6325081c622a7442716d7ec6a7d87976`
- 候選 `lecture/新手投資講座/industry-map/render/page-v3.test.mjs`：`4a0d78be76c70d857dfa679c406bf4e86817bf7f00f133f2065f74f0de7aef72`
- verifier `lecture/新手投資講座/industry-map/render/verify-page-v3-preview.mjs`：`207c3dd03ea0b279fc1a9df4abacb6c430ac3e281e78975984da7b799e0c72bd`
- workflow `.github/workflows/imap-market-migration.yml`：`a56b854d779e964c7da8e0f2d823836aac01d416db2106c4067c7ab20a49df6f`
