# JC-51 正式原件離線回歸

來源是 OPS-14 第三段唯讀抄件 `20261115T171913Z-093222bb`；packet 的 `SHA256SUMS` 雜湊為 `11f3d34c9052eb507253d433ee5245ca71049f2d66da2e4edf289996e7234c37`。維運已秘密掃描，這裡不含憑證／env。詳見 [診斷報告](../../../../../../docs/specs/imap/2026-11-15-prod-stale-gdata03-diagnosis.md)。

`manifest.json` 鎖四份原始 admission JSON（僅 gzip，解壓 bytes 與原件完全相同）及十四份原始 gzip raw。每檔核 compressed SHA、decoded SHA 與 decoded 大小；使用的官方回應另鎖 URL、fetchedAt、index SHA，沒有移植全部生產資料庫。

`test/gdata03-native-fixtures.mjs` 先核這些原件，再由真 storeRaw／recordOfficialAdmission 在新建 tmp root 重建受控 CAS。只重綁私有 evidenceRoot、contextRef 及其雜湊；行情／公司／事件／季報業務內容與官方 raw bytes 不變。原始 admission bytes 另行保留並驗證，不冒充正式 `/var/lib` 原位讀回。

`pipeline/gdata03-prod.test.mjs` 驗同日 C09 的舊參數 STOP／新 selector PASS，保留 6825 上市價格證據，並驗錯 root／parent／日期／原件仍 STOP。追加的連續重跑快照是由真 producer 的新 admission 與原生行情數值建構的測試衍生狀態，不是歷史正式快照。C11 使用 11/14 三份原始季報，仍因 6781 缺列 STOP；同時核 2327／2883 缺列與 10/30 的 20 股完整控制組。四版本到期走獨立測試，不修改 research。

未取得的 66,532,204-byte `calculations/20261030-2000-df56be70/inputs.json` 只有 SHA，沒有重建或偽造。這套回歸證明 component 的行為，不能證明完整正式 run、每次歷史 selector、財報已恢復、網站發布或部署成功。測試封鎖未注入網路，只執行單檔：

```sh
node --test --test-isolation=none lecture/新手投資講座/industry-map/pipeline/gdata03-prod.test.mjs
```
