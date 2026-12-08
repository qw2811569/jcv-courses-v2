# IMAP 盤後早版開發交付

結論：**DEVELOPMENT_PASS_NOT_DEPLOYED**。指定 worktree `imap-early-run`／分支 `feat/imap-early-run` 從 `164d801` 開發，未更換任何正式程式／timer，未 SSH 正式機，未開 PR。GitHub native hooks list＝0。

## 歷史乾跑

行情日 **2026-10-08(Thu)**；實際擷取與判斷驗證在 **2026-10-09(Fri)**。`--now 2026-10-08T15:10:00+08:00` 是歷史模式模擬，不是 15:10 資料上架量測。官方上架時間仍需下一交易日開始量測。

正式比較基準 `20261008-0000-d5024cee`，packet SHA256 `6be166798e40a95300cb2120da29e4d7ce2c932f5988349fb78e2e0b0a4db2bb`，取自已保存的 native readback。重新驗證該 packet bytes SHA，並確認本機全市場輸入投影的 stocks bytes SHA `1c45f434c3e9fdf3ac29b194041806d8fb8fc94e26b5dee3602e030a08e30b6b` 與 native release manifest 完全相同。僅在隔離目錄建立本機 full replay baseline；不冒稱它是原正式 payload。

早版 `20261008-1510-5d76aed3`，packet SHA256 `31311924abbab4de8e079383aa918265e6b7feb475b121c73c467e43517e36b3`；20 方向全部重價、`notRepriced: []`。分項／總分／名次、席位／排除原因、全部門檻精確值與顯示值、收盤字串／日期均逐筆比較，**全部 0 差異**。估值同業 2882 另與 native stocks bytes 所綁定的收盤及原官方 anchor 比較，差異 0。這是工程重算對帳，不替代 P3 的 editorial recheck 或當日新聞雙證。

| 行情日 | 代號 | 方向 | 收盤差異 | 分數差異 | 席位差異 | 門檻差異 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 2026-10-08(Thu) | 3231 | ODM／伺服器 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 2345 | 高速交換器 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 3017 | 散熱 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 2344 | NOR／一般DRAM | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 6213 | CCL | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 6442 | 光通訊／矽光子 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 3661 | ASIC | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 6781 | BBU備援電源 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 1560 | 半導體製程耗材 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 2330 | 先進封裝 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 3037 | ABF載板 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 1519 | 重電／電網 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 2404 | 先進製程廠務 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 2327 | 被動元件 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 6446 | 藥品／CDMO | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 2883 | 金融 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 3029 | 資訊服務 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 6782 | 醫材／隱形眼鏡 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 1303 | 塑化 | 0 | 0 | 0 | 0 |
| 2026-10-08(Thu) | 3491 | 低軌衛星 | 0 | 0 | 0 | 0 |

| 合計 | 收盤 | 分數（含名次與分項） | 席位 | 席位排除 | 門檻 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 差異數 | 0 | 0 | 0 | 0 | 0 |

## 官方擷取

| 目標日 | 市場 | bytes | 解析有效四碼收盤筆數 |
| --- | --- | ---: | ---: |
| 2026-10-08(Thu) | TWSE | 247,290 | 1,091 |
| 2026-10-08(Thu) | TPEx | 1,841,812 | 867 |

- TWSE：[https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date=20261008&type=ALLBUT0999](https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date=20261008&type=ALLBUT0999)；raw SHA256 `9582cdb07999aa1ea15292f54720a79a6944ae2aefaa2835e4608302b9393a8d`。
- TPEx：[https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=2026/10/08&response=json](https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=2026/10/08&response=json)；raw SHA256 `65023a6204cb68246085e2a4a6fe6b81f5b9bec19d88422f8953e44c1772b15a`。

各收盤端點一次，共兩次；另有三次既有官方公告檢查。FinMind 實際請求 **0**，無讀取 FinMind credential、quota query 或 dataset request。解析計數排除非四碼代號及無有效正收盤的列，不是官方母體股數。完整 URL／bytes／raw SHA／request ledger 在 [dry-run-receipt.json](dry-run-receipt.json)，raw CAS 留隔離目錄，沒有推送整份市場 raw。

## 驗證與版本

- 新增早版測試 21；原 IMAP 459，現 **480/480 PASS**。包含前一日／錯年份／空回應／缺代表股／缺估值同業、±10% 無官方事件、違規 FinMind 呼叫在 transport 前阻擋、full mismatch 仍發布並排 pending 通知、scope 不得繞 full 閘門、公告不明整包不發、同日三次重試零 HTTP、休市早版觸發零呼叫，以及 v2 全市場日期標示。
- `npm test`：遊戲 server 回歸 64/64；frozen-inputs 105 檔 PASS。`scripts/imap/test-deploy-scope.py` PASS（forced command 拒絕 7 種）；僅本機隔離測試。
- 早版歷史乾跑實際經 17 個 gate：G-CAL-01、G-DATA-01、G-DATA-02、G-DATA-03、G-DATA-04、G-DATA-05、G-ENG-01、G-ENG-02、G-ENG-03、G-DET-01、G-DIFF-01、G-REND-02、G-REND-03、G-REND-04、G-PROV-01、G-REND-01、G-PUB-01。G-REND-01 包含 1280／390／375 寬度、JS error 與溢位檢查。
- run-live 產生實際台北執行日期／HHMM；例如同日 `20261008-1510-… < 20261008-1830-…`，依契約前 13 字元 full 嚴格較新。週六補跑用當日日期前綴，也排在週五之後。純 assembler 的固定輸入測試 fallback `0000` 保留，實際 runner 一定提供時間 ID。
- 同分鐘不同 hash 依 isNewer 契約仍無法排序，不宣稱較新；排程早／全市場時間不同，同日早版成功後不重發。
- mismatch 只證明本機通知佇列 pending；沒有送訊息、沒有宣稱外部已送達。

## 交付與合併

- [timer](../../../scripts/imap/units/jcv-imap.timer)：八個 OnCalendar，unit verify 與每條 calendar 解析 PASS，[驗證收據](timer-validation.json)；未安裝。
- [O1 runbook](../../p4-release-readiness.md)：IMAP「盤後早版 v1.5」段，列 timer、approved-bundles allowlist、root release、驗證與回滾。與頁面 v2 合併後，部署另案授權；既有五交易日試跑截止不延長。
- 頁面修改只涉及日期標示／舊全市場日期 guard；未改 charts.mjs、CSS、研究判斷或規則。現行 publish 仍用既有 candidate-page renderer，另傳 fullMarketTradeDate；v2 renderer 增 scope option。頁面 owner 合併正式 v2 渲染時，需將 `input.fullMarket` 的 summary 和 `input.scope` 傳入，不能拿 critical-market 算全市場 KPI。
- 規格 v1.5 byte-identical SHA256：`901bfcd7f6931b196c8d4ae17ade278335a1e1ab220d3a7f83abbbd86d96fcc4`。

## 重跑

隔離 root 必須為全新空目錄；只允許開發主機。下一次換新 root 名稱，命令：

```bash
node scripts/imap/dry-run-early.mjs \
  --root /home/chenkuichen/.local/share/jcv-imap-early-dry-accepted-20261008 \
  --out migration/industry-map/early-run \
  --baseline-input /home/chenkuichen/.local/share/jcv-imap/calculations/20261008-0000-989c3048/inputs.json \
  --expected 2026-10-08 --run-date 2026-10-09 \
  --now 2026-10-08T15:10:00+08:00
```

## 環境

共用 revision 5 check PASS；physical root `/home/chenkuichen/app/jcv-courses.worktrees/imap-early-run`，host `jcv-code-dev.asia-east1-b.c.serious-courage-498515-g0.internal`。

開工 `df -h /`：`/dev/root 242G 212G 30G 88% /`；交付：

```text
Filesystem      Size  Used Avail Use% Mounted on
/dev/root       242G  210G   32G  87% /
```

收據：[validation-receipt.json](validation-receipt.json)。
